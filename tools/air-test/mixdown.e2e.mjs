import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {localBrowser} from '../check/browser-fixture.mjs';
import {width,viewport} from './story-fixture.mjs';
import {mixSrt,mixPlan} from '../../os/air/mixdown.mjs';
import {fromCode} from '../../os/air/album-list.mjs';
import {trackNames} from '../../os/air/music.mjs';

const wk=process.env.CHECK_WEBKIT==='1';
const {page,browser,context,base,srv}=await localBrowser(viewport,[],{mobileTouch:true});
const q=s=>page.locator(s),panel=q('.af-mixdown'),el=k=>panel.locator('[data-mix-'+k+']');
const click=k=>el(k).tap(),status=hasText=>el('status').filter({hasText}).waitFor({timeout:54000});
const code=width===768?'FM1-987654321':'FM1-91';
const fade=width===320?4:width===390?2:0,compact=width!==390;
const plan=mixPlan(fromCode(code),fade,compact);
const network=[],faults=[];
const inspect=async label=>{
  const bad=await panel.evaluate(p=>[p,...p.querySelectorAll('button,a,label,select,summary,input,p,strong,time,section')].filter(b=>
    b.clientWidth&&(b.scrollWidth>b.clientWidth+2||b.getBoundingClientRect().right>innerWidth+1||
      b.matches('button,select,a,summary,input')&&b.getBoundingClientRect().height<43.5))
      .map(b=>[b.tagName,b.textContent.slice(0,15),b.clientWidth,b.scrollWidth,b.clientHeight]));
  if(process.env.FM_SHOTS)await page.screenshot({path:join(process.env.FM_SHOTS,'mixdown-'+width+'-'+label+'.png'),scale:'css'});
  assert.deepEqual(bad,[]);
};
const download=async key=>{
  const [d]=await Promise.all([page.waitForEvent('download'),click(key)]);
  assert(d.suggestedFilename().includes(code));
  return readFile(await d.path());
};
try{
  page.setDefaultTimeout(17000);
  page.on('pageerror',e=>faults.push(e.message));
  await page.goto(base+'/docs/angel-fm.html#mix='+code);
  await q('[data-accept]').tap();await q('[data-use]').tap();
  await q('[data-record=custom][aria-pressed=true]').waitFor();
  await context.route(/^https?:/i,r=>{network.push(r.request().url());return r.abort();});
  await context.setOffline(true);
  await panel.locator('summary').tap();
  await el('fade').selectOption(String(fade));
  await el('format').selectOption(compact?'phone':'full');
  assert((await el('size').innerText()).includes((plan.bytes/1e6).toFixed(1)+' MB'));
  await inspect('select');
  const before=await page.evaluate(()=>JSON.stringify(localStorage));
  // Cancel after a real synth has started, before its PCM can publish.
  await panel.evaluate(p=>{
    const original=OfflineAudioContext.prototype.startRendering;
    OfflineAudioContext.prototype.startRendering=function(...args){
      OfflineAudioContext.prototype.startRendering=original;
      const real=original.apply(this,args);
      p.querySelector('[data-mix-abort]').click();
      return real;
    };
  });
  await click('start');await status('已取消製作');
  assert(await el('output').isHidden());
  assert.equal(await el('audio').getAttribute('href'),null);
  await click('start');await status('已完成');
  await el('audio').waitFor();
  assert.equal(await el('title').innerText(),trackNames[plan.tracks[0]]);
  assert.equal(await panel.locator('[data-transition]').count(),plan.tracks.length);
  const link=await el('audio').getAttribute('href');
  assert(link.startsWith('blob:'));
  await inspect('ready');

  const audio=await download('audio');
  assert.equal(audio.length,plan.bytes);
  assert.equal(audio.toString('ascii',0,4),'RIFF');
  assert.equal(audio.readUInt32LE(4),audio.length-8);
  assert.equal(audio.readUInt32LE(40),audio.length-44);
  const rate=audio.readUInt32LE(24),channels=audio.readUInt16LE(22);
  assert.equal(channels,compact?1:2);assert.equal(rate,compact?24000:44100);
  const text=await download('caption');
  assert.equal(text.toString('utf8'),mixSrt(plan));
  // Read every actual output frame including centre points of the fades.
  let peak=0;
  for(let start=44;start<audio.length;start+=rate*channels*2){
    let energy=0;
    for(let n=start;n<start+rate*channels*2;n+=2){
      const s=audio.readInt16LE(n);
      peak=Math.max(peak,Math.abs(s));energy+=s*s;
    }
    assert(Math.sqrt(energy/(rate*channels))>18,'unexpected silent second '+start);
  }
  assert(peak<32767&&peak>3000);
  if(process.env.FM_WAV_DIR&&!wk){
    for(const [extension,file] of [['wav',audio],['srt',text]])
      await writeFile(join(process.env.FM_WAV_DIR,code+'-'+fade+'.'+extension),file);
  }
  // The local network process in WebKit also serves Blob reads. Keep all
  // HTTP traffic blocked while letting that process handle the PCM preview.
  if(wk)await context.setOffline(false);
  const next=plan.chapters[1];
  await panel.locator('[data-transition="'+next.score+'"]').tap();
  await el('preview').filter({hasText:'暫停試聽'}).waitFor();
  await el('title').filter({hasText:trackNames[next.score]}).waitFor();
  await click('preview');
  assert(+await el('seek').inputValue()>=next.from);
  await inspect('play');
  await click('preview');
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{value:true,configurable:true});
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  assert.equal(await el('preview').innerText(),'繼續試聽');
  assert.equal(await el('audio').getAttribute('href'),link);
  await q('[data-record=all]').tap();
  assert.equal(await el('audio').getAttribute('href'),null);
  assert.equal(await el('caption').getAttribute('href'),null);
  assert(await el('output').isHidden());
  assert.equal(before,await page.evaluate(()=>JSON.stringify(localStorage)));
  assert.deepEqual(network,[]);
  assert.deepEqual(faults,[]);
  console.log('Verified full offline WAV download',width,plan.total,channels,rate,peak,audio.length,plan.tracks.length,'chapters and preview');
}catch(e){
  console.log('Export',await panel.innerText({timeout:700}).catch(()=>'-'),network,faults);
  throw e;
}finally{await browser.close();srv.close();}
