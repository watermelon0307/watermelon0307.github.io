// Trigger a slow first-run notice while actually opening a local group.
// Requires only disposable loopback accounts. Nothing is sent to the room.
import assert from 'node:assert/strict';
import {account,openPeer,running} from './isolated.mjs';

const wk=process.env.TABLE_WEBKIT==='1';
let release;
const pending=new Promise(done=>{release=done;});
try{
  const a=await account('松葉'),b=await account('星石');
  await b.rpc('request',{p_code:a.me.code});
  const friend=(await a.rpc('requests')).incoming[0];
  await a.rpc('respond',{p_id:friend.id,p_accept:true});
  const {room}=await a.rpc('group_create',{p_name:'晨間小組',p_ids:[b.me.id]});
  const page=await openPeer(a,wk?390:1024);
  const close=page.locator('#ywn footer [data-n="close"]');
  await page.removeLocatorHandler(close);
  // A new visit on this test-only origin. Hold a real request, then let
  // it finish normally. The shell has its own built-in release notes.
  await page.evaluate(()=>{
    sessionStorage.removeItem('warmth.notice.shown');
    localStorage.removeItem('warmth.notice.seen');
  });
  const path=process.env.LOCAL_SUPABASE_URL+'/functions/v1/llm/notices';
  assert.equal(new URL(path).hostname,'127.0.0.1');
  let count=0;
  await page.route(path,async route=>{
    count++;await pending;await route.continue();
  });
  const started=page.waitForRequest(path,{timeout:22000});
  await page.reload({waitUntil:'domcontentloaded'});
  await started;
  const response=page.waitForResponse(path,{timeout:11000});
  const calls=[];
  page.on('request',req=>{if(req.url().endsWith('/rpc/warmth_link_send'))calls.push(1);});
  await page.evaluate(()=>WarmthOS.nav('Link.html',{}));
  const chat=page.frameLocator('iframe[src*="Link.html"]').last();
  await chat.locator('#lk-home .lk-row.room[data-id="'+room+'"]').tap();
  const input=chat.locator('#lk-in');
  await input.fill('NEVER_SEND_THIS_NOTE');
  const plus=chat.locator('#lkroot [data-p=plus]');
  await plus.waitFor();
  await plus.tap();
  const station=chat.locator('[data-a=group-coast]');
  await station.waitFor();
  release();
  await (await response).finished();
  await page.waitForTimeout(850);
  const evidence=await page.evaluate(()=>({depth:WarmthOS.depth,top:WarmthOS.current,
    interrupted:!!document.querySelector('#ywn'),seen:!!sessionStorage.getItem('warmth.notice.shown')}));
  console.log('on delayed arrival',evidence);
  assert(!evidence.interrupted&&!evidence.seen,'notice interrupted a group in the foreground');
  assert.equal(await plus.getAttribute('aria-expanded'),'true');
  assert.equal(await input.inputValue(),'NEVER_SEND_THIS_NOTE');
  await station.tap();
  const trip=page.frameLocator('iframe[src*="Voyage.html"]').last();
  await trip.locator('[data-selected=true]').waitFor({timeout:13000});
  assert.equal(await page.locator('#ywn').count(),0);
  await page.evaluate(()=>WarmthOS.home());
  await close.waitFor({timeout:11000});
  assert.equal(count,1);assert.equal(calls.length,0);
  await close.tap();
  assert.equal(await page.locator('#ywn').count(),0);
  await page.evaluate(()=>WarmthOS.nav('Link.html',{}));
  await chat.locator('#lkroot').waitFor();
  await page.evaluate(()=>WarmthOS.home());
  await page.waitForTimeout(1700);
  assert.equal(await page.locator('#ywn').count(),0);
  await page.evaluate(()=>YWNotice.open('update'));
  await close.waitFor();
  await close.tap();
  assert.equal(a.errors,0);
  console.log('kept group draft, allowed station entry, deferred one notice until home, manual updates available');
}finally{
  release();
  await Promise.all(running.map(b=>b.close()));
}
