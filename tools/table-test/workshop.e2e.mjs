import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';

const {page:p,base,srv,browser,context}=await localBrowser({width:360,height:780},[],{mobileTouch:true});
const errors=[],seen=[];
p.on('pageerror',e=>{errors.push(e.message);console.warn(e.message);});
p.on('request',r=>seen.push(new URL(r.url()).pathname));
const act=(k,i)=>p.locator('[data-act="'+k+'"]'+(i===undefined?'':'[data-id="'+i+'"]')).first();
const tap=async(k,i)=>{await act(k,i).tap();await p.locator('#table[aria-busy="false"]').waitFor({state:'attached'});};
const checkWidth=async()=>assert.ok(await p.evaluate(()=>['#table','#view','#stage'].every(sel=>{
  const e=document.querySelector(sel);
  return e.scrollWidth<=e.clientWidth+1;
})));
const fill=(text,value,index=0)=>p.getByLabel(text,{exact:true}).nth(index).fill(value);
const file=async(source,name='test.json')=>{
  await p.locator('#file').setInputFiles({name,mimeType:'application/json',buffer:Buffer.from(source)});
  await p.locator('#table[aria-busy="false"]').waitFor({state:'attached'});
};
const read=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('warmth.trpg.mods')||'[]'));
try {
  await p.goto(base+'/os/Table.html');
  await tap('connect');
  await p.locator('#notice').filter({hasText:/無法|登入/}).waitFor();
  await tap('workshop');
  await checkWidth();
  const before=await read();
  await context.setOffline(true);
  await file('{"title":');
  const pasted=p.locator('textarea[name=pasted]');
  const blocked=await pasted.isVisible();
  if(blocked){
    assert.equal(process.env.CHECK_WEBKIT,'1');
    assert.match(await p.locator('dialog[open] [role=alert]:visible').innerText(),/裝置讀不到/);
    await pasted.fill('{"title":');
    await tap('checkText');
    assert.match(await p.locator('#sheetMsg').innerText(),/無法解析/);
    await tap('close');
  }else assert.match(await p.locator('#notice').textContent(),/無法解析/);
  const source=':: 雪地\n看一看 [[尋找船票->碼頭]]\n:: 碼頭\n小船到了。';
  if(blocked) {
    await tap('pasteDoc');await pasted.fill(source);await tap('checkText');
  }else await file(source,'snow.twee');
  await tap('yes');
  await fill('模組名稱','船票</h2><img src=x onerror=alert(1)>');
  await tap('section','npcs');
  await tap('add','npcs');
  await fill('名稱','站務員');
  await fill('秘密 · 僅限主持人','站台劇透');
  await tap('section','clues');
  await tap('add','clues');
  await fill('名稱','信封');
  await fill('公開後的內容','船票在東邊。');
  await tap('section','scenes');
  await p.locator('input[type=checkbox]').first().check();
  await tap('add','spots');
  await fill('調查選項','在門口看看');
  await p.getByLabel('檢定屬性').selectOption('wit');
  for(const name of ['成功','有代價','未通過']) {
    const details=p.locator('details').filter({has:p.getByText(name,{exact:true})}).first();
    await details.locator('summary').first().tap();
    await details.locator('textarea').fill('看向船的方向。');
    if(name==='成功') await details.locator('select').selectOption({index:1});
  }
  await checkWidth();
  await tap('section','info');
  await tap('saveModule');
  const rows=await read();
  assert.equal(rows.length,before.length+1);
  const m=rows[0];
  assert.equal(m.scenes[0].spots[0].check.full.clue,m.clues[0].id);
  assert.equal(m.npcs[0].secret,'站台劇透');
  assert.ok(!await p.locator('img[src=x]').count());
  assert.ok(!await p.getByText('站台劇透').count());
  const index=await p.locator('button[data-act=copy]').count()-1;
  await tap('download',index);
  assert.equal(await p.locator('dialog textarea').count(),0);
  await tap('showText');
  const out=p.locator('dialog textarea[readonly]');
  const data=await out.inputValue(),payload=JSON.parse(data);
  assert.equal(payload.module.title,m.title);
  assert.equal(payload.module.npcs[0].secret,'站台劇透');
  await tap('selectText');
  assert.equal(await out.evaluate(el=>el.selectionEnd-el.selectionStart),data.length);
  await tap('close');
  assert.equal(await p.locator('dialog textarea').count(),0);
  const roundTrip=async index=>{
    await tap('download',index);
    const [download]=await Promise.all([p.waitForEvent('download'),tap('yes')]);
    const content=await readFile(await download.path(),'utf8');
    assert.deepEqual(JSON.parse(content),payload);
    await file(content);
    await act('yes').waitFor();
  };
  if(!blocked){await roundTrip(index);await tap('close');}
  await tap('pasteDoc');
  await pasted.fill('中'.repeat(66000));
  await tap('checkText');
  assert.match(await p.locator('#sheetMsg').innerText(),/192 KiB/);
  assert.equal((await pasted.inputValue()).length,66000);
  assert.deepEqual(await read(),rows);
  await pasted.fill(data);
  await tap('checkText');
  await tap('yes');
  await tap('saveModule');
  const next=await read();
  assert.equal(next.length,rows.length+1);
  assert.notEqual(next[0].id,next[1].id);
  assert.deepEqual(next[1],m);
  await tap('write');
  await fill('模組名稱','放晴');
  await tap('section','endings');
  await tap('add','endings');
  await fill('名稱','到站');
  await fill('公開後的內容','另一端是海。');
  await tap('section','scenes');
  await fill('場景名稱','傍晚');
  await tap('add','finale');
  await fill('選項','下車');
  await p.getByLabel('目的地').selectOption({index:1});
  await tap('saveModule');
  const finished=await read();
  assert.equal(finished.length,3);
  assert.equal(finished[0].title,'放晴');
  await context.setOffline(false);
  if(blocked){
    await roundTrip(await p.locator('button[data-act=copy]').count()-1);
    await tap('close');
    assert.deepEqual(await read(),finished);
    console.log('Offline File reads unavailable in WebKit. Verified text exchange offline and real file exchange after reconnecting.');
  }
  await p.reload();
  await tap('workshop');
  await p.getByText('放晴',{exact:true}).waitFor();
  await checkWidth();
  await p.goto(base+'/os/TrpgClub.html#shelf');
  await p.getByText('放晴',{exact:true}).first().waitFor();
  for (const [lang,heading] of [['en','Write your story'],['zh-Hans','编写自己的故事'],['ja','自分の物語を書く'],['ko','나만의 이야기 쓰기']]) {
    await p.evaluate(lang=>localStorage.setItem('warmth.lang',lang),lang);
    await p.goto(base+'/os/Table.html');
    await tap('workshop');
    await p.getByText(heading,{exact:true}).first().waitFor({timeout:2800});
    await checkWidth();
    await tap('write');
    await checkWidth();
  }
  assert.equal(errors.length,0);
  assert.deepEqual(seen.filter(x=>/^(\/rest\/|\/api\/ai\/)/.test(x)),[]);
  console.log('PASS workshop offline, Twee → JSON → library, graph/NPC/roll branches, no private preview, storage preserved, narrow viewport, original shelf');
} catch(e) {
  console.log((await p.locator('body').innerText()).slice(-450));
  throw e;
} finally {
  await browser.close();
  srv.close();
}
