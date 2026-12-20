// Native offline import of real M4A and MPEG Layer III recordings. Mix the
// files into a chapter of exactly the same duration and compare waveforms.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';
import {station} from './library-data.mjs';
import {encode,duration,reference,samples} from './encoded-samples.mjs';
const {chromium,webkit}=createRequire(import.meta.url)('playwright');
const wk=process.env.CHECK_WEBKIT==='1',width=+process.env.AIR_WIDTH||390;
const viewport={width,height:844};
const story='雨停之前，老街的信箱響了一聲。郵差聽見雨滴落在一封舊信上面。';
const draft={title:'一封信',parts:[{text:story,score:''}]};
assert.equal(story.length*230,duration);
const items=samples.map(s=>({...s,data:encode(s)}));
function compare(pcm){
  assert.equal(pcm.length,44+48*duration);
  assert.equal(pcm.readUInt32LE(24),24000);
  assert.equal(pcm.readUInt16LE(22),1);
  assert(!pcm.includes('private audio metadata'));
  const mono=pcm.subarray(44);
  const regions=[[480,1340],[1350,2640],[2650,4450]];
  return regions.map(([from,to])=>{
    let ab=0,aa=0,bb=0;
    for(let p=from*48;p<to*48;p+=2){
      const x=reference.readInt16LE(p),y=mono.readInt16LE(p);
      aa+=x*x;bb+=y*y;ab+=x*y;
    }
    return +(ab/Math.sqrt(aa*bb)).toFixed(3);
  });
}
async function verify(page,box,inApp){
  const q=s=>box.locator(s);
  const build=q(inApp?'[data-record=render]':'#prepare');
  const wav=q(inApp?'[data-record=wav]':'#download');
  const picker=q('[data-pick]'),notice=q('[data-take-error]');
  await q('.af-takes summary').tap();
  assert(await build.isHidden());
  const load=async(ext,buffer)=>{
    const event=page.waitForEvent('filechooser');
    await picker.tap();
    await(await event).setFiles({name:'本機音樂測試.'+ext,mimeType:ext==='mp3'?'audio/mpeg':'audio/mp4',buffer});
    await q('[data-take]').evaluate(input=>new Promise((resolve,reject)=>{
      let n=0;
      const t=setInterval(()=>{
        if(!input.disabled){clearInterval(t);resolve();}
        else if(n++>200){clearInterval(t);reject(Error('decode timed out'));}
      },40);
    }));
  };
  for(const {rate,channels,ext,data} of (inApp?items.slice(0,2):items)){
    await load(ext,data);
    const valid=await notice.textContent();
    assert.equal(valid,'',rate+' '+ext+' '+valid);
    const span=await q('[data-span]').textContent();
    assert(span.endsWith(ext.toUpperCase()+' 旁白 6.9 秒'),span);
    assert(await q('[data-delay]').isDisabled());
    assert.equal(await q('[data-take]').inputValue(),'');
    assert(!(await box.textContent()).includes('本機音樂測試'));
    assert(await wav.isHidden());
    await build.tap();
    await wav.waitFor();
    const d=page.waitForEvent('download');await wav.tap();const file=await d;
    const correlation=compare(await readFile(await file.path()));
    console.log(wk?'WebKit':'Chromium',inApp?'app':'offline',width,ext,rate,channels,correlation);
    assert(correlation.every(x=>x>.90),'speech timing differs');
    await file.delete();
    if(process.env.FM_SHOTS&&rate===48000&&ext==='m4a'){
      await picker.scrollIntoViewIfNeeded();
      await page.screenshot({path:join(process.env.FM_SHOTS,'m4a-'+(inApp?'app':'file')+'-'+width+'.png'),scale:'css'});
    }
  }
  // Hold the first real file read past cancellation and finish it only
  // after a newer choice has been installed.
  await box.evaluate(root=>{
    const w=root.ownerDocument.defaultView,proto=w.File.prototype,native=proto.arrayBuffer;
    proto.arrayBuffer=function(){
      proto.arrayBuffer=native;
      const read=native.call(this);
      return new Promise(ok=>{w.finishRead=()=>ok(read);});
    };
  });
  const event=page.waitForEvent('filechooser');
  await picker.tap();
  await(await event).setFiles({name:'稍候.m4a',mimeType:'audio/mp4',buffer:items[0].data});
  await q('[data-abort-import]').tap();
  assert.match(await notice.innerText(),/已取消讀取。 原旁白已保留/);
  await load('mp3',items[1].data);
  await box.evaluate(root=>root.ownerDocument.defaultView.finishRead());
  await q('[data-span]').filter({hasText:'MP3 旁白'}).waitFor();
  assert.equal(await notice.textContent(),'');
  await load('m4a',Buffer.from('not an audio file'.repeat(20)));
  assert.match(await notice.innerText(),/原旁白已保留/);
  assert.match(await q('[data-span]').innerText(),/MP3 旁白/);
  assert(await wav.isHidden());assert(await build.isVisible());
  assert.equal(await q('[data-segment]').inputValue(),'0');
  await q('[data-remove]').tap();
  assert(await build.isHidden());
}

const browser=await(wk?webkit:chromium).launch(wk?{}:{executablePath:process.env.CHROMIUM_PATH});
try{
  const ctx=await browser.newContext({viewport,locale:'zh-TW',isMobile:true,hasTouch:true,
    colorScheme:width===320?'dark':'light',offline:!wk,acceptDownloads:true});
  const page=await ctx.newPage(),errors=[],network=[];
  page.setDefaultTimeout(12000);
  page.on('pageerror',e=>errors.push(e.message));
  const url='http://127.0.0.1:19021/docs/angel-fm-player.html';
  const file=await readFile(new URL('../../docs/angel-fm-player.html',import.meta.url));
  await ctx.route('**/*',route=>{
    if(route.request().url()===url&&route.request().isNavigationRequest())
      return route.fulfill({contentType:'text/html; charset=utf-8',body:file});
    network.push(route.request().url());return route.abort();
  });
  await page.goto(url);
  const packet={type:'warmth.fm.program',version:1,...draft};
  await page.locator('#file').setInputFiles({name:'一封信.fm.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(packet))});
  await page.locator('#title').filter({hasText:'一封信'}).waitFor();
  const box=page.locator('#recording');
  await box.locator(':scope > summary').tap();
  await verify(page,box,false);
  assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
}finally{await browser.close();}

if(!process.env.AIR_READER_ONLY)await withAngel(async page=>{
  const st=await station(page);
  const id=await page.evaluate(async({path,draft})=>{
    const studio=path+'/studio';
    const {rev,stationAt}=await api(studio);
    const {rev:next}=await api(studio,{v:1,stationAt,op:'save',rev,draft});
    return (await api(studio,{op:'finish',v:1,stationAt,rev:next})).episode;
  },{path:st.path,draft});
  await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
  const q=k=>page.frameLocator('iframe[src*="Angel.html"]').last().locator(k);
  await q('#annav [data-tab=live]').tap();
  await q('#anmain [data-sub=fm]').tap();
  await q('#anmain [data-a=fm-open][data-id="'+st.id+'"]').tap();
  await q('.an-fm [data-a=fm-recording][data-sid="'+id+'"]').tap();
  await verify(page,q('.fm-recording'),true);
  assert.equal(await page.evaluate(()=>sim.calls),0);
},viewport,null,{mobileTouch:true});
