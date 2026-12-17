// Exercise the actual config download/upload, including a failed batch.
// Credentials and servers are fixtures. Never connect a real account or tool.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';

const {page,base,browser,srv}=await localBrowser();
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const action=a=>page.locator('[data-a="'+a+'"]').first().click();
const records=()=>page.evaluate(()=>localStorage.getItem('warmth.connect.servers'));
const open=async()=>{
  if (page.url().startsWith(base+'/os/Connect.html')) await page.reload();
  else await page.goto(base+'/os/Connect.html#mcp');
  await page.evaluate(()=>WMCPVault.ready);
  await page.locator('[data-a="config-export"]').first().waitFor();
};
try{
  await open();
  await page.evaluate(async()=>{
    await WMCP.saveSecure({id:'song',name:'我的音樂',url:'https://songs.invalid/mcp-TemporaryMusicFixture/mcp',
      via:'direct',transport:'http',authType:'bearer',auth:'TemporaryBearerFixture',
      session:'TemporarySessionFixture',memSrc:true,memWrite:true,tools:[{name:'readShelf'}],on:false});
    await WMCP.saveSecure({id:'library',name:'書架',url:'https://reader:TemporaryLoginFixture@book.invalid/one?token=TemporaryQueryFixture&lang=zh',
      via:'relay',transport:'http',authType:'none',tools:[],on:false});
  });
  const before=await records();
  assert.ok(!before.includes('Temporary'));
  const [download]=await Promise.all([page.waitForEvent('download'),action('config-export')]);
  assert.equal(download.suggestedFilename(),'warmth-connect.json');
  const text=(await readFile(await download.path())).toString();
  assert.ok(!/Temporary|reader:|vaultRef|memWrite|memSrc|session|tools|connectionId|readShelf|\?/.test(text));
  const expected=JSON.parse(text);
  assert.deepEqual(expected.servers.map(row=>row.url),['https://songs.invalid/mcp-~device-key~/mcp','https://book.invalid/one']);
  assert.ok(before===await records());
  console.log('✓ 真正下載的 JSON 排除網址內帳密、查詢參數、路徑金鑰、工作階段與工具授權');
  const upload=async data=>{
    await action('config-import');
    await page.locator('#import-json').fill(data);
    await action('import-save');
  };
  const invalid=structuredClone(expected);
  invalid.servers[1].url='https://books.invalid/mcp/TemporaryPathFixture';
  await upload(JSON.stringify(invalid));
  assert.ok(await records()===before);
  await open();
  await page.evaluate(()=>{
    window.writeAttempts=0;
    const write=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(k==='warmth.connect.servers'){
        window.writeAttempts++;
        throw new DOMException('quota','QuotaExceededError');
      }
      return write.call(this,k,v);
    };
  });
  await upload(text);
  assert.equal(await page.evaluate(()=>writeAttempts),1);
  assert.ok(await records()===before);
  console.log('✓ 第二筆含密碼、空間不足都沒有殘留半份設定');
  await open();
  const safe=await page.evaluate(async()=>{
    const raw=Storage.prototype.getItem, key='warmth.connect.servers';
    const initial=raw.call(localStorage,key);
    try{
      for(const fail of ['denied','malformed']){
        Storage.prototype.getItem=function(k){
          if(k!==key)return raw.call(this,k);
          if(fail==='denied')throw new DOMException('denied','SecurityError');
          return '{invalid';
        };
        const publicRow={id:'new',name:'另一台',url:'https://new.invalid/public',on:false,tools:[]};
        let aborted=0;
        try { WMCP.exportPublicServers(); } catch (_) {aborted++;}
        try { await WMCP.saveSecure(publicRow); } catch (_) {aborted++;}
        try { WMCP.importPublicServers([publicRow]); } catch (_) {aborted++;}
        if(aborted!==3 || WMCP.putServer(publicRow) || WMCP.delServer('song'))return false;
        if(raw.call(localStorage,key)!==initial)return false;
      }
      return true;
    }finally{Storage.prototype.getItem=raw;}
  });
  assert.ok(safe,'no partial export or write after a settings read error');
  await open();
  await upload(text);
  const rows=JSON.parse(await records());
  assert.equal(rows.length,4);
  assert.equal(new Set(rows.map(r=>r.id)).size,4);
  for(const row of rows.slice(2)){
    assert.equal(row.on,false);
    assert.deepEqual(row.tools,[]);
    assert.ok(!row.vaultRef&&!row.auth&&!row.session&&!row.memSrc&&!row.memWrite);
  }
  assert.deepEqual(rows.slice(0,2),JSON.parse(before));
  await open();
  assert.ok(await page.evaluate(()=>{
    const originals=[WMCP.server('song'),WMCP.server('library')];
    const copies=WMCP.servers().filter(s=>!originals.some(a=>a.id===s.id));
    return originals.every(s=>s.url.includes('Temporary') && !s.locked) &&
      copies.length===2 && copies.every(s=>!s.on) && !!WMCP.credentialError(copies[0]);
  }));
  console.log('✓ 拒讀或格式損毀時停止寫入，恢復後整批匯入停用項目，原機憑證仍可解鎖');
  assert.deepEqual(errors,[]);
}finally{
  await browser.close();
  srv.close();
}
