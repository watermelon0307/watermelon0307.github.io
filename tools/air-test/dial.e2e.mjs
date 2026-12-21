import assert from 'node:assert/strict';
import {join} from 'node:path';
import {localBrowser} from '../check/browser-fixture.mjs';
import {storyServer,width,viewport} from './story-fixture.mjs';
import {dialAt,dialStep,dialURL} from '../../os/air/dial-plan.mjs';
import {storyList} from '../../os/air/letters.mjs';

const audio=storyServer();
const {page,browser,context,base,srv}=await localBrowser(viewport,[],audio);
const issues=[],requests=[];
const origin=Date.UTC(2026,11,21,12);
const q=key=>page.locator('[data-dial-'+key+']'),tap=key=>q(key).tap();
const state=name=>page.locator('.af-dial[data-state='+name+']').waitFor();
const choose=id=>page.locator('[data-band='+id+']').tap();
async function inspect(name){
  const bad=await page.evaluate(()=>[...document.querySelectorAll('body,main,.af-dial,li,p,button,summary,select,input,a,h2,div')]
    .filter(el=>el.clientWidth&&(el.scrollWidth>el.clientWidth+2||el.getBoundingClientRect().right>innerWidth+1||
      el.matches('button,summary,select,input,a')&&el.getBoundingClientRect().height<43.5))
    .map(el=>[el.tagName,el.className,el.textContent.slice(0,27),el.clientWidth,el.scrollWidth]));
  if(process.env.FM_SHOTS)await page.screenshot({path:join(process.env.FM_SHOTS,'dial-'+width+'-'+name+'.png'),scale:'css'});
  assert.deepEqual(bad,[]);
}
const setTime=ms=>page.evaluate(ms=>setDialTime(ms),origin+ms);
const signal=async()=>{
  await page.waitForFunction(()=>{
    const a=window.outputTap;
    if(a?.context.state!=='running')return false;
    const data=new Float32Array(a.fftSize);
    a.getFloatTimeDomainData(data);
    return data.some(x=>Math.abs(x)>.0001);
  });
};
const closed=()=>page.waitForFunction(()=>!window.outputTap||window.outputTap.context.state==='closed');
try{
  page.on('pageerror',e=>issues.push(e.message));
  page.on('request',r=>requests.push(r.url()));
  if(process.env.AIR_DARK)await page.emulateMedia({colorScheme:'dark'});
  await page.addInitScript(origin=>{
    // Inject the local clock only. Listen to real samples at the final
    // connection and retain the native audio device and scheduling path.
    const now=Date.now;
    let offset=origin-now();
    window.setDialTime=ms=>{offset=ms-now();};
    Date.now=()=>now()+offset;
    const connect=AudioNode.prototype.connect;
    AudioNode.prototype.connect=function(node,...rest){
      if(node===this.context.destination){
        const tap=this.context.createAnalyser();
        connect.call(this,tap);
        connect.call(tap,this.context.destination);
        window.outputTap=tap;
        return node;
      }
      return connect.call(this,node,...rest);
    };
  },origin);
  await page.goto(base+'/docs/angel-fm-dial.html#station=tide&group=private');
  await state('idle');
  await inspect('home');
  assert.equal(await q('link').inputValue(),dialURL('sun'));
  assert.equal(await q('title').textContent(),dialAt('sun',origin).title);
  assert.equal(await q('queue').locator('li').count(),7);
  await choose('tide');await state('idle');
  await page.locator('.fd-link summary').tap();
  assert.equal(await q('link').inputValue(),dialURL('tide'));
  await tap('copy');
  await q('result').filter({hasText:/已複製|長按/}).waitFor();
  assert(!page.url().includes('group'));
  await page.locator('.fd-link summary').tap();
  await page.evaluate(()=>window.scrollTo(0,0));
  assert.equal(audio.requests.length,0);
  assert.equal(await page.evaluate(()=>!!window.outputTap),false);
  await setTime(2100);
  await tap('toggle');await state('playing');
  await signal();
  const books=storyList();
  await q('caption').filter({hasText:books[0].cues[0].text}).waitFor();
  await inspect('voice');
  assert.deepEqual(audio.editions,['tide1']);
  await tap('toggle');await state('paused');await closed();
  const paused=await q('progress').evaluate(p=>p.value);
  await setTime(dialStep+4400);
  await q('queue').locator('li').first().filter({hasText:books[1].title}).waitFor();
  assert.equal(await q('progress').evaluate(p=>p.value),paused);
  await tap('toggle');await state('playing');await signal();
  await inspect('rewind');
  assert.equal(await q('title').textContent(),books[0].title);
  assert.deepEqual(audio.editions,['tide1']);
  await tap('now');await state('playing');await signal();
  assert.equal(await q('title').textContent(),books[1].title);
  await setTime(dialStep+191000);
  await q('meta').filter({hasText:'原創配樂'}).waitFor();
  await signal();
  await tap('prev');await state('playing');
  assert.equal(await q('title').textContent(),books[1].title);
  await tap('end');await state('idle');await closed();
  await setTime(2*dialStep+6500);
  await tap('start');await state('playing');await signal();
  assert.deepEqual(audio.editions,['tide1','tide2','tide3']);
  assert.equal(await q('title').textContent(),books[2].title);
  assert((await q('progress').evaluate(p=>p.value))<4000);
  await choose('sun');await state('idle');await closed();
  await setTime(46000);
  await q('timer').selectOption('0');
  await tap('toggle');await state('playing');await signal();
  await state('finished');await closed();
  await q('timer').selectOption('8');
  await tap('toggle');await state('playing');
  await signal();
  await setTime(490000);
  await inspect('music');
  await setTime(600000);
  await state('finished');await closed();
  await choose('tide');
  await setTime(12111);
  audio.fail=true;
  await tap('toggle');await state('network');await closed();
  await inspect('network');
  audio.fail=false;
  await tap('toggle');await state('playing');await signal();
  await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
  await state('paused');await closed();
  assert.equal(audio.requests.length,5);
  assert(requests.every(src=>src.startsWith(base+'/docs/angel-fm-dial.html')||
    books.some(b=>src===base+'/os/air/'+b.src)));
  assert.deepEqual(issues,[]);
  console.log('Real score and 3 decoded MP3 signals, schedule, rejoin, captions, timers, replay, network recovery',width);
}catch(error){
  console.log(issues,audio.editions,await page.locator('main').innerText().catch(()=>'?'));
  throw error;
}finally{await browser.close();srv.close();}
