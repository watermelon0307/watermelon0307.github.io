// Exercise a *real* pair of partially completed rounds across a missing course.
// All saves live in an isolated browser context. No account or purchases.
import {localBrowser} from '../check/browser-fixture.mjs';
import assert from 'node:assert/strict';
const wk=process.env.CHECK_WEBKIT==='1';
const {browser,page,base,srv}=await localBrowser({width:360,height:740});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const q=s=>page.locator(s);
const button=(name,value)=>'[data-a="'+name+'"]'+(value?'[data-v="'+value+'"]':'');
const press=async(name,v)=>{
  const b=q(button(name,v)).first();
  return wk?b.tap():b.click();
};
const getState=()=>page.evaluate(()=>JSON.parse(JSON.stringify(WarmthAcademy.P())));
const pair=async()=>{
  const left=q(button('g-ml'));
  const first=await left.first().getAttribute('data-v');
  await press('g-ml',first);
  await press('g-mr',first);
  await press('g-pause');
  await q(button('g-continue')).waitFor();
  return first;
};
const saves='warmth.academy.v1';
let boot=0;
const launch=async offline=>{
  await page.goto(base+'/os/Academy.html?boot='+(++boot)+'#zh');
  if(offline)await press('starter');
  await q('.ac-path').waitFor();
};
try{
  page.setDefaultTimeout(8000);
  await launch(false);
  await press('ch','CY1');await press('cards','new');
  await press('flip');await press('rate','2');
  const word=await q('.ac-stage .fr .w').textContent();
  await press('back');await press('back');await press('games');
  await press('game','match');
  const full=await pair();
  const original=await getState();
  assert.equal(original.gameSave.score,10);
  assert.equal(original.practice.done,1);
  assert(/^zh-CY1-/.test(full));
  await page.route('**/os/academy/zh.json',r=>r.abort());
  await launch(true);
  assert.equal(await q(button('resume')).count(),0);
  assert.match(await q('#acview').textContent(),/上次練習已保留/);
  await press('ch','zh-idiom');await press('quiz','vocab');
  const stem=await q('.ac-qq').textContent();
  await press('pick','0');await q(button('next')).waitFor();await press('back');await press('back');
  await press('games');
  assert.equal(await q(button('continueGame')).count(),0);
  assert.match(await q('#acview').textContent(),/上次遊戲已保留/);
  await press('game','match');
  const trial=await pair();
  assert(/^zh-idiom:/.test(trial));
  let p=await getState();
  assert.deepEqual(p.practice,original.practice);
  assert.deepEqual(p.gameSave,original.gameSave);
  assert.equal(p.starterPractice.answers.length,1);
  assert.equal(p.starterGame.score,10);
  await launch(true);
  await press('resume','starter');assert.equal(await q('.ac-qq').textContent(),stem);
  await q(button('next')).waitFor();await press('back');
  await page.unroute('**/os/academy/zh.json');
  await launch(false);
  assert.equal(await q(button('resume')).count(),2);
  await press('resume');assert.equal(await q('.ac-stage .fr .w').textContent(),word);
  await press('back');await press('resume','starter');
  assert.equal(await q('.ac-qq').textContent(),stem);
  await press('next');await press('back');
  assert.equal((await getState()).starterPractice.i,1);
  await press('games');
  assert.equal(await q(button('continueGame')).count(),2);
  await press('continueGame','starter');await press('g-pause');await press('back');
  await press('continueGame');await press('g-pause');
  p=await getState();
  assert.deepEqual(p.practice,original.practice);
  assert.equal(p.starterGame.got[trial],1);
  assert.equal(p.gameSave.got[full],1);
  assert.equal(p.starterGame.got[full],undefined);
  await press('back');await press('dropGame','starter');await press('dropGame','starter');
  await press('back');await press('skipPractice','starter');await press('skipPractice','starter');
  await page.waitForFunction(k=>{
    const value=JSON.parse(localStorage.getItem(k)).L.zh;
    return value.practice&&value.gameSave&&!value.starterGame&&!value.starterPractice;
  },saves);
  await page.reload();
  await press('resume');assert.equal(await q('.ac-stage .fr .w').textContent(),word);
  assert.equal((await getState()).gameSave.got[full],1);
  assert.deepEqual(errors,[]);
  console.log('PASS',wk?'WebKit':'Chromium','interrupted starter and course rounds resume independently, remove only trial round');
}catch(e){
  console.error(errors,(await q('#acview').innerText().catch(()=>'' )).slice(0,320));
  throw e;
}finally{await browser.close();srv.close();}
