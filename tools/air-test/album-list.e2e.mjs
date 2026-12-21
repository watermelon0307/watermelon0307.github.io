import assert from 'node:assert/strict';
import {join} from 'node:path';
import {readFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';
import {width,viewport} from './story-fixture.mjs';
import {trackNames} from '../../os/air/music.mjs';
import {packet,validPacket} from '../../os/air/program-file.mjs';
import {listText} from '../../os/air/album-list.mjs';

const {browser,base,page,srv,context}=await localBrowser(viewport,[],{mobileTouch:true});
const q=s=>page.locator(s),panel=q('.af-arrange'),entry=k=>panel.locator('[data-'+k+']');
const tap=k=>entry(k).tap(),record=k=>q('[data-record="'+k+'"]'),pick=k=>record(k).tap();
const failures=[],sent=[];
const labels=()=>q('[data-track]:visible').evaluateAll(xs=>xs.map(x=>x.dataset.track));
const draft=()=>entry('songs').locator('[data-edit=remove]').evaluateAll(xs=>xs.map(x=>x.dataset.key));
const add=async k=>{await entry('song').selectOption(k);await tap('add');};
const edit=(k,op)=>panel.locator('[data-key="'+k+'"][data-edit='+op+']').tap();
const inspect=async label=>{
  const bad=await panel.evaluate(p=>[p,...p.querySelectorAll('a,button,select,summary,input,textarea,p,[data-songs]>div')].filter(b=>
    b.clientWidth&&(b.scrollWidth>b.clientWidth+2||b.matches('[data-link]')&&b.scrollHeight>b.clientHeight+2||
    b.getBoundingClientRect().right>innerWidth+1||
    b.matches('button,select,a,summary')&&b.getBoundingClientRect().height<43.5)).map(b=>[b.tagName,b.textContent.slice(0,16),b.clientWidth,b.scrollWidth]));
  if(process.env.FM_SHOTS)await page.screenshot({path:join(process.env.FM_SHOTS,'album-list-'+width+'-'+label+'.png'),scale:'css'});
  assert.deepEqual(bad,[]);
};
const open=async()=>{
  await panel.locator('summary').tap();
  await entry('song').waitFor();
};
const loadFile=(name,body)=>entry('file').setInputFiles({name,mimeType:'application/json',buffer:Buffer.from(body)});
const fail=hasText=>entry('list-error').filter({hasText}).waitFor();
const current=k=>q('[data-track="'+k+'"].sounding').waitFor();
try{
  page.setDefaultTimeout(19000);
  page.on('pageerror',e=>failures.push(e.message));
  await page.goto(base+'/docs/angel-fm.html');
  await q('[data-record=like]:enabled').waitFor();
  page.on('request',r=>{if(/^https?:/.test(r.url()))sent.push(r.url());});
  await context.setOffline(true);
  await pick('like');
  const before=await page.evaluate(()=>JSON.stringify(localStorage));
  await open();
  await add('midnight');await add('sunrise');await tap('favourites');
  assert.deepEqual(await draft(),['midnight','sunrise','rain']);
  await edit('rain','up');await edit('midnight','down');await edit('rain','remove');
  await inspect('order');
  assert.deepEqual(await draft(),['midnight','sunrise']);
  const wire=packet({title:'PRIVATE',parts:[
    {score:'signal',text:'<b>PRIVATE</b>'},{score:'',text:'PRIVATE'},{score:'paper',text:'PRIVATE'},
    {score:'signal',text:''},{score:'sunrise',text:''}]});
  // WebKit's offline emulation can refuse a readable File with
  // NotReadableError. Keep testing while offline via code and pasted JSON.
  await loadFile('list.fm.json',JSON.stringify(wire));
  await page.waitForFunction(()=>!document.querySelector('[data-review]').hidden||
    !!document.querySelector('[data-list-error]').textContent);
  if(await entry('review').isVisible())await tap('decline');
  else await fail('改貼歌單碼');
  assert.deepEqual(await draft(),['midnight','sunrise']);
  await tap('paste');await entry('pasted').fill('FM1-099');await tap('decode');await fail('只能用一次');
  await entry('pasted').fill(JSON.stringify(wire));await tap('decode');
  await entry('review').waitFor();
  assert.match(await entry('reviewed').innerText(),/海岸訊號.*紙飛機/);
  await tap('decline');
  await tap('paste');await entry('pasted').fill('FM1-91');await tap('decode');
  await entry('review').waitFor();
  assert.match(await entry('reviewed').innerText(),/海岸訊號.*雨巷散步/);
  await tap('decline');
  // Disable HTTP in both engines, including during the file chooser tests.
  // An OS Blob read on WebKit needs its local network process to be running.
  await context.route(/^https?:/i,route=>route.abort());
  if(process.env.CHECK_WEBKIT==='1')await context.setOffline(false);
  await loadFile('list.json',JSON.stringify(wire));await fail('64 KB');
  await loadFile('list.fm.json','{');await fail('64 KB');
  await loadFile('list.fm.json',JSON.stringify({...wire,parts:[{score:'',text:'PRIVATE'}]}));await fail('只有文字');
  await loadFile('list.fm.json',JSON.stringify(wire));
  await entry('review').waitFor();
  assert.match(await entry('reviewed').innerText(),/海岸訊號.*紙飛機.*第一班晨車.*1 首重複曲.*1 段純文字/);
  assert(!(await panel.innerText()).includes('PRIVATE'));
  assert(await entry('listen').isHidden());
  await inspect('review');
  await tap('decline');
  assert.deepEqual(await draft(),['midnight','sunrise']);
  await loadFile('list.fm.json',JSON.stringify(wire));
  await entry('review').waitFor();await tap('accept');
  assert.deepEqual(await draft(),['midnight','sunrise','signal','paper']);
  assert.equal(await q('.sounding').count(),0);
  await tap('export');
  assert.equal(await entry('code').inputValue(),'FM1-5298');
  const link=await entry('link').inputValue();
  assert.equal(link,'https://watermelon0307.github.io/docs/angel-fm.html#mix=FM1-5298');
  await inspect('code');
  const [download]=await Promise.all([page.waitForEvent('download'),tap('desktop-download')]);
  assert.match(download.suggestedFilename(),/\.fm\.json$/);
  const body=await readFile(await download.path(),'utf8');
  assert.equal(body,listText(await draft()));
  assert(validPacket(JSON.parse(body)));
  assert(!body.includes('PRIVATE'));
  await edit('sunrise','remove');await edit('paper','remove');
  assert(await entry('desktop-download').isHidden());
  assert.equal(await entry('desktop-download').getAttribute('href'),null);
  assert.equal(await entry('code').inputValue(),'');
  assert.equal(await entry('link').inputValue(),'');
  await context.setOffline(true);
  await tap('use');
  assert.deepEqual(await labels(),['midnight','signal']);
  assert.equal(await record('custom').getAttribute('aria-pressed'),'true');
  assert.equal(await q('.sounding').count(),0);
  await pick('toggle');await current('midnight');
  await q('[data-seek]').evaluate(r=>{r.value='47300';r.dispatchEvent(new Event('change'));});
  await current('signal');
  await pick('toggle');
  await pick('filter');
  assert.deepEqual(await labels(),['rain']);
  await pick('all');assert.deepEqual(await labels(),Object.keys(trackNames));
  await pick('custom');assert.deepEqual(await labels(),['midnight','signal']);
  assert.equal(await page.evaluate(()=>JSON.stringify(localStorage)),before);
  assert.deepEqual(sent,[]);
  // Follow a selection in a new local reader. It cannot alter favourites,
  // start playback, or apply the shared set without a deliberate action.
  const reader=await browser.newContext({viewport,locale:'zh-TW',hasTouch:true,isMobile:true});
  try{
    const p=await reader.newPage();
    await reader.route('**/*',r=>r.request().url().startsWith(base+'/docs/angel-fm.html')?r.continue():r.abort());
    await p.goto(base+'/docs/angel-fm.html'+new URL(link).hash);
    const preview=p.locator('[data-reviewed]');
    await preview.waitFor();
    assert.match(await preview.innerText(),/午夜留聲機.*第一班晨車.*海岸訊號.*紙飛機/);
    assert.equal(await p.locator('.sounding').count(),0);
    assert.equal(await p.locator('[data-track]:visible').count(),9);
    assert.deepEqual(await p.evaluate(()=>Object.keys(localStorage)),[]);
    await p.locator('[data-listen]').tap();
    await p.locator('[data-track=midnight].sounding').waitFor();
    await p.locator('[data-record=toggle]').tap();
    assert.deepEqual(await p.locator('[data-track]:visible').evaluateAll(xs=>xs.map(x=>x.dataset.track)),
      ['midnight','sunrise','signal','paper']);
    assert.equal(await p.locator('.sounding').count(),0);
  }finally{await reader.close();}
  assert.deepEqual(failures,[]);
  console.log('Offline set list, imports, private caption filtering, copy, playback and no storage changes',width);
}catch(e){
  console.log('Album',await draft().catch(()=>[]),await panel.innerText({timeout:600}).catch(()=>'-'),failures,sent);
  throw e;
}finally{await browser.close();srv.close();}
