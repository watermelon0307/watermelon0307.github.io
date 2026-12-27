import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/cards',size:'small',dark:true});
  p.setDefaultTimeout(40000);
  const b=(name,s=p)=>s.getByRole('button',{name,exact:true}).last();
  const db=fn=>p.evaluate(`Promise.all(['modules/cards/data','core/store','core/registry'].map(k=>import('/chizu/'+k+'.mjs'))).then(([D,{store:S},R])=>(${fn})({D,S,R}))`);
  await p.waitForSelector('.fc-intro');
  const ids=await db(async({D,S,R})=>{
    document.documentElement.style.fontSize='130%';
    const d=(await R.runTool('create_deck',{title:'圖書館與校園會話'.repeat(9),perDay:5})).data;
    const row=i=>({front:'單字'+i,back:'釋義'+i,hint:'提示'+i});
    for(let i=0;i<3;i++)await R.runTool('add_flashcards',{deckId:d.id,cards:Array.from({length:90},(_,j)=>row(i*90+j))});
    const set=D.shelf()[0];
    return [set.deck.id,set.cards.length,set.due.length];
  });
  assert.deepEqual(ids.slice(1),[270,5]);
  const fits=async()=>assert.deepEqual(await overflow(p),[]);
  await fits();
  await p.locator('.fc-deck').tap();await p.locator('.fc-list').waitFor();await fits();
  assert.equal(await p.locator('.fc-list .lv-open').count(),40);
  await b('顯示更多').tap();assert.equal(await p.locator('.fc-list .lv-open').count(),80);
  await p.getByPlaceholder('搜尋正面、背面或提示').fill('提示268');
  await p.locator('.fc-list .lv-open').tap();await b('暫停複習').tap();await b('恢復複習').waitFor();
  await b('編輯卡片').tap();
  await p.locator('.lv-form').getByRole('textbox',{name:'背面'}).fill('城市與森林的關係'.repeat(120));
  await b('儲存卡片').tap();await p.locator('.lv-form').waitFor({state:'detached'});await fits();
  await b('標星').tap();await b('取消標星').waitFor();
  const r=await db(({D,S,R})=>{
    const deck=D.getDeck(S.all('deck')[0].id);
    const c=S.all('card').find(c=>c.pinned);
    const state=[c.back.length,c.suspended];
    const old=S.all('card').length;
    let duplicate=false;
    try{D.addCards(deck,[{front:'new',back:'new'},c]);}catch{duplicate=true;}
    if(S.all('card').length!==old)throw Error('重複的批次留下部分卡片');
    D.trash(deck);state.push(duplicate,S.all('card').length,S.all('deck').length);
    S.undo();state.push(D.shelf()[0].cards.length);
    return state;
  });
  assert.deepEqual(r,[960,true,true,0,0,270]);
  await p.reload();await p.locator('.fc-source,.fc-face').first().waitFor();await fits();
  await b('移除卡片').tap();await b('移到垃圾桶').tap();await p.locator('.fc-list').waitFor();
  assert.equal(await db(({S})=>S.all('card').length),269);
  assert.deepEqual(p.errors,[]);
  const q=await open({path:'/chizu/#/cards',size:'phone',language:'en'});
  await q.waitForSelector('.fc-intro',{timeout:45000});
  await q.evaluate(async()=>{
    const D=await import('/chizu/modules/cards/data.mjs');
    D.addCards(D.saveDeck({title:'生日'}),[{front:'今天',back:'明天'}]);
  });
  await q.locator('.fc-deck').tap();await q.locator('.fc-list .lv-open').first().tap();
  assert.equal(await q.locator('.fc-front').innerText(),'今天');
  assert.equal(await q.locator('.fc-answer p').innerText(),'明天');
  assert.deepEqual(await overflow(q),[]);assert.deepEqual(q.errors,[]);
  console.log('✓ 270 張卡、多筆復原、搜尋長標題、130% 字級、觸控編輯刪除、切換語言仍保留題目原文');
});
