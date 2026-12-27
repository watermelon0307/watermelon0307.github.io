import assert from 'node:assert/strict';
import { withBrowser,overflow } from './browser.mjs';
import { action,describe } from '../../chizu/modules/focus/study-room.mjs';

assert.deepEqual(['read','code','work','music','study','draw'].map(a=>action('focus',a)),['read','type','type','listen','write','draw']);
assert.equal(describe({kind:'focus',act:'draw',from:null}),'芝芝也跟著暫停了');
assert.equal(describe({kind:'over',act:'draw',from:null}),'芝芝收好東西了');
await withBrowser(async({open})=>{
  const p=await open({size:'phone',path:'/chizu/#/focus/scene',reduced:true});
  p.setDefaultTimeout(45000);
  const studio=p.locator('.fo-reading');
  await studio.waitFor();
  assert.equal(await studio.locator('canvas').count(),0);
  await p.getByRole('button',{name:'用「芝芝的書房」'}).click();
  await p.evaluate(async()=>{
    window.timer=await import('/chizu/modules/focus/clock.mjs');
    timer.start({minutes:25,act:'read',title:'讀書'});
    location.hash='#/focus';
  });
  const desk=p.locator('.fo-view .fo-reading');
  await p.waitForSelector('.fo-view .fo-reading[data-state=ready][data-act=read]');
  const task=await p.evaluate(()=>timer.now().id);
  await p.evaluate(()=>timer.pause());
  await p.waitForSelector('.fo-view .fo-reading[data-paused=true]');
  await p.getByText('芝芝也跟著暫停了',{exact:true}).first().waitFor();
  await p.evaluate(()=>timer.resume());
  await p.waitForSelector('.fo-view .fo-reading[data-paused=false]');
  assert.equal(await p.evaluate(()=>timer.now().id),task);
  for(const [act,view] of [['work','type'],['draw','draw'],['music','listen'],['study','write'],['break','rest']]){
    await p.evaluate(a=>{if(a==='break')timer.rest(5);else timer.start({minutes:1,act:a});},act);
    await p.waitForFunction(val=>document.querySelector('.fo-view .fo-reading')?.dataset.act===val,view);
  }
  assert.equal(await desk.getAttribute('data-state'),'ready');
  await p.getByRole('button',{name:'沉浸畫面',exact:true}).first().click();
  await p.waitForSelector('.fo-room .fo-reading[data-state=ready][data-act=rest]');
  assert.deepEqual(await overflow(p),[]);
  await p.getByRole('button',{name:'離開沉浸畫面'}).click();
  await p.waitForSelector('.fo-view .fo-reading[data-state=ready]');
  await desk.locator('canvas').evaluate(c=>c.dispatchEvent(new Event('webglcontextlost')));
  await p.waitForSelector('.fo-view .fo-reading[data-state=flat]');
  assert.equal(await p.evaluate(()=>timer.now().kind),'break');
  assert.deepEqual(p.errors,[]);
});
