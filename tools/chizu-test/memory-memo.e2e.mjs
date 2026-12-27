import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';

await withAngel(async p=>{
  p.setDefaultTimeout(45000);
  const frame=async anchor=>{
    let f=p.frames().find(t=>t.url().includes('/'+anchor));
    if(!f)f=await p.waitForEvent('framenavigated',r=>r.url().includes('/'+anchor));
    return f;
  };
  await p.evaluate(()=>{
    const draft=(id,title,v,more={})=>({id,title,folder:'',tags:[],at:Date.now(),made:Date.now(),order:0,del:0,
      blocks:[{id:'b'+id,t:'p',v}],decos:[],share:{},...more});
    const notes=[draft('a','設計資料','用米黃色'),draft('b','藏起來','密語所屬',{lock:true}),draft('c','手帳','不分享',{private:true})];
    localStorage.setItem('warmth.notes',JSON.stringify({v:2,folders:[],tags:[],notes,tpls:[],sort:{},view:'grid',sampleV:1}));
    WarmthOS.nav('Chizu.html');
  });
  const f=await frame('Chizu.html');
  await f.waitForFunction(()=>!!window.WOS?.chizu);
  await f.evaluate(()=>WOS.chizu.open('#/settings/jar'));
  const c=await frame('chizu/index.html');
  const b=(name,root=c)=>root.getByRole('button',{name,exact:true}).last();
  const menu=async label=>{
    await b('記憶管理').click();
    await c.getByText(label,{exact:true}).last().click();
  };
  await b('記憶管理').waitFor();
  const list=c.locator('.se-memory-pick').last();
  await menu('從餘溫備忘錄加入');
  await list.waitFor();
  assert.doesNotMatch(await list.innerText(),/藏起來|密語所屬|手帳|不分享/);
  await b('設計資料',list).click();
  await list.getByRole('checkbox',{name:/用米黃色/}).click();
  await b('核對所選',list).click();
  await b('匯入所選',list).click();
  await c.locator('.se-memory-pick').first().waitFor({state:'detached'});
  const imported=await c.evaluate(async()=>{
    const M=await import('/chizu/ai/memory.mjs');
    const item=M.memories()[0];
    M.putMemory({text:'字體偏大',private:true});
    M.putMemory({text:'內部設定',noShare:true});
    M.putMemory({text:'標題用簡短詞句',key:'保留在芝芝的主題',tags:['在地標籤']});
    return item;
  });
  assert.ok(imported.off&&imported.text==='用米黃色');
  const notes=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('warmth.notes')).notes);
  await menu('複製到餘溫備忘錄');
  await list.waitFor();
  assert.doesNotMatch(await list.innerText(),/用米黃色|字體偏大|內部設定|在地標籤|保留在芝芝的主題/);
  await list.getByRole('checkbox',{name:/標題用簡短詞句/}).click();
  await b('核對所選',list).click();
  assert.equal((await notes()).length,3);
  await b('建立備忘錄',list).click();
  await list.waitFor({state:'detached'});
  const db=await notes();
  assert.equal(db.length,4);
  assert.deepEqual(db[0].blocks.map(x=>x.v),['標題用簡短詞句']);
  assert.doesNotMatch(JSON.stringify(db[0]),/字體偏大|內部設定|在地標籤|保留在芝芝的主題/);
  console.log('餘溫實際內嵌起司罐，指定備忘段落、停用匯入、逐條預覽與複製副本');
},{width:390,height:844});
