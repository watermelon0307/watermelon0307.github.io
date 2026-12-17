// Exercise production save, download, reload and vault hydration across three
// isolated browser profiles on the same simulated cloud identity. Loopback only.
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {localBrowser} from '../check/browser-fixture.mjs';
import {cloud} from './local-cloud.mjs';
import {chooseCloud,device,sync} from './local-app.mjs';

const world=await localBrowser(), server=cloud(), errors=[];
const open=name=>device(world,errors,server,name);
const check=(result,label)=>{assert.ok(result,label);console.log('✓',label);};
function settings(){
  const ls=server.meta.manifest.ls;
  const blob=server.blobs.get(ls.h+(ls.z?'.gz':''));
  return JSON.parse((ls.z?gunzipSync(blob):blob).toString());
}
async function seed(d,label){
  return d.page.evaluate(async label=>{
    const set=(key,value)=>localStorage.setItem(key,JSON.stringify(value));
    const secret='DeviceFixtureOnly'+label;
    localStorage.setItem('shared-note','book-'+label);
    localStorage.setItem('yw.device.id',secret+'ID');
    set('yw.push.v1',{items:[secret+'Push']});
    set('yw.android.notifApps',[secret+'App']);
    set('yw.screen.v1',{exclude:[secret+'Exclude'],consent:label==='A'?2:0});
    set('yw.screen.pending',[secret+'Pending']);
    set('yw_phone_v1',{confirm:label==='A'?'auto':'ask',chars:{},log:[{text:secret+'Local'}]});
    set('warmth.gallery.pin',secret+'Gallery');
    set('warmth.archive.lock.v1',{salt:secret+'Archive'});
    set('warmth.ocr',{when:label==='A'?'need':'tap',mode:'auto',server:'https://ocr.invalid/'+secret,key:secret+'OCR'});
    set('warmth.ncm.cloud',{base:label==='A'?'https://music.invalid/api':'https://MUSIC.invalid:443/api/',token:secret+'Music'});
    set('warmth.sing.server',{url:'https://sing-'+label.toLowerCase()+'.invalid/jobs',token:secret+'Sing'});
    await WMCPVault.ready;
    const row=await WMCP.saveSecure({id:'books',on:label==='A',name:'book-'+label,
      url:'https://shelf.invalid/mcp-'+secret+'/mcp?key='+secret+'Param',
      via:'direct',transport:'http',authType:'bearer',auth:secret+'Auth',session:secret+'Session'});
    return row.vaultRef;
  },label);
}
async function restore(d,ref){
  assert.equal(await sync(d.page),'wait');
  await chooseCloud(d);
  const state=await d.page.evaluate(async ref=>{
    await WMCPVault.ready;
    const get=k=>JSON.parse(localStorage.getItem(k)||'null');
    const secret='DeviceFixtureOnlyB', c=get('warmth.ocr'), m=get('warmth.ncm.cloud'), s=get('warmth.sing.server');
    const row=WMCP.server('books');
    return {
      note:localStorage.getItem('shared-note')==='book-A',
      settings:c.when==='need' && m.base==='https://music.invalid/api' && s.url==='https://sing-a.invalid/jobs',
      ocr:ref?c.server==='https://ocr.invalid/'+secret && c.key===secret+'OCR':!c.key&&!c.server,
      music:ref?m.token===secret+'Music':!m.token,
      sing:!s.token,
      tool:ref?row.vaultRef===ref && row.auth===secret+'Auth' && !row.on &&
        row.url.endsWith(secret+'/mcp?key='+secret+'Param') && row.session===secret+'Session':
        !row.on && !row.vaultRef && !row.auth && row.url.includes('~device-key~'),
      local:ref?localStorage.getItem('yw.device.id')===secret+'ID' && get('yw.push.v1')?.items?.[0]===secret+'Push' &&
        get('yw.android.notifApps')?.[0]===secret+'App' && get('yw.screen.v1')?.consent===0 &&
        get('yw.screen.pending')?.[0]===secret+'Pending' && get('yw_phone_v1').confirm==='ask' && get('warmth.gallery.pin')===secret+'Gallery' &&
        get('warmth.archive.lock.v1')?.salt===secret+'Archive':
        !get('yw.screen.v1')?.consent && !get('warmth.archive.lock.v1') && !get('warmth.gallery.pin') && get('yw_phone_v1')?.confirm!=='auto'
    };
  },ref);
  assert.deepEqual(state,{note:true,settings:true,ocr:true,music:true,sing:true,tool:true,local:true});
}
try{
  const a=await open('A'), refA=await seed(a,'A');
  assert.ok(refA);
  assert.equal(await sync(a.page),'idle');
  assert.equal(server.commits,1);
  const data=settings(), bytes=JSON.stringify(data);
  assert.equal(data['shared-note'],'book-A');
  const privateKeys=['yw.android.notifApps','yw.screen.v1','yw.screen.pending','yw.device.id','yw.push.v1','yw_phone_v1','warmth.gallery.pin','warmth.archive.lock.v1'];
  assert.deepEqual(privateKeys.filter(k=>Object.hasOwn(data,k)),[]);
  check(!bytes.includes(refA) && !bytes.includes('DeviceFixtureOnly'),
    '實際壓縮設定不含服務金鑰、密文參照、裝置代號、手機授權與本機驗證值');
  const before=[server.uploads,server.commits,server.meta.rev];
  for(const fault of ['list','read','module']){
    const status=await a.page.evaluate(async fault=>{
      const enumerate=YWIdn.keys, read=Storage.prototype.getItem, vault=window.WMCPVault;
      try{
        localStorage.setItem('shared-note','book-B');
        if(fault==='list')YWIdn.keys=()=>{throw Error('unavailable');};
        if(fault==='read')Storage.prototype.getItem=function(k){
          if(k==='shared-note')throw new DOMException('denied','SecurityError');
          return read.call(this,k);
        };
        if(fault==='module')delete window.WMCPVault;
        await YWCloud.syncNow();
        return YWCloud.status().state;
      } finally {
        YWIdn.keys=enumerate;
        Storage.prototype.getItem=read;
        window.WMCPVault=vault;
      }
    },fault);
    assert.equal(status,'error',fault);
    assert.deepEqual([server.uploads,server.commits,server.meta.rev],before);
    assert.equal(settings()['shared-note'],'book-A');
  }
  console.log('✓ 列舉失敗、單筆拒讀、憑證模組未載入時都沒有上傳或覆蓋原版本');
  await a.page.evaluate(()=>localStorage.setItem('shared-note','book-A'));
  assert.equal(await sync(a.page),'idle');
  const b=await open('B'), refB=await seed(b,'B');
  assert.ok(refB && refB!==refA);
  await restore(b,refB);
  console.log('✓ 原裝置還原後沿用同一服務的本機憑證，改址後不會帶走舊憑證和手機授權');
  const c=await open('C');
  await restore(c,null);
  console.log('✓ 新裝置取得一般設定，未取得密碼、手機授權或啟用需要補填金鑰的工具');
  assert.deepEqual(errors,[]);
} finally {
  await world.browser.close();
  world.srv.close();
}
