// Chromium + WebKit. Fresh local profile, owned post, standalone document,
// real file picker, OfflineAudioContext, click-to-preview and downloaded PCM.
import {createRequire} from 'node:module';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';
import {station} from './library-data.mjs';
import {wavFormat} from '../../os/air/wav.mjs';
const {chromium,webkit}=createRequire(import.meta.url)('playwright');
const wk=process.env.CHECK_WEBKIT==='1',width=+process.env.AIR_WIDTH||390;
const viewport={width,height:844};
const format=wavFormat(true);
const notes={title:'兩道聲音',parts:[{text:'港口的早晨',score:'rain'},{text:'一封信',score:''}]};
const plain={title:'紙條',parts:[{text:'午後微風',score:''}]};
const renderTone=ms=>{
  const bytes=Buffer.alloc(format.bytes(ms));
  for(let i=0;i<bytes.length/2;i++)bytes.writeInt16LE(Math.round(12500*Math.sin(i*440*2*Math.PI/24000)),2*i);
  return Buffer.concat([Buffer.from(format.header(ms)),bytes]);
};
const sample=renderTone(500);
const openFile=async(page,button,buffer,wav=true)=>{
  const picker=page.waitForEvent('filechooser');
  await button.tap();
  await (await picker).setFiles({name:'本機的私密檔名.'+(wav?'wav':'fm.json'),
    mimeType:wav?'audio/wav':'application/json',buffer});
};
const download=async(page,button)=>{
  const p=page.waitForEvent('download',{timeout:18500});
  await button.tap();
  const result=await p;
  assert.equal(await result.failure(),null);
  assert(!result.suggestedFilename().includes('私密'));
  const bytes=await readFile(await result.path());
  await result.delete();
  return bytes;
};
const inspect=async(page,box,stage)=>{
  const overflow=await box.evaluate(root=>[root,...root.querySelectorAll('.af-takes,button,select,input,summary')]
    .filter(n=>n.clientWidth&&(n.scrollWidth>n.clientWidth+2||n.getBoundingClientRect().right>innerWidth+1||
      n.getBoundingClientRect().left< -1||n.matches('button,select,input:not([type=file])')&&n.offsetHeight<44))
    .map(n=>[n.tagName,n.className,n.id,n.clientWidth,n.scrollWidth,n.offsetHeight]));
  assert.deepEqual(overflow,[],stage);
  if(process.env.FM_SHOTS)await page.screenshot({path:join(process.env.FM_SHOTS,'voice-'+width+'-'+stage+'.png'),scale:'css'});
};
async function project(page,box,owner,textOnly){
  const ctrl=k=>box.locator('[data-'+k+']'),pick=ctrl('pick');
  const btn=(name,id)=>box.locator(owner?'[data-record="'+name+'"]':'#'+id);
  const build=btn('render','prepare'),wav=btn('wav','download'),hear=btn('preview','hear');
  const stage=(owner?'live':'file')+(textOnly?'-voice':'-music');
  await box.locator('.af-takes summary').tap();
  assert(await ctrl('remove').isHidden());
  assert.equal(await build.isHidden(),textOnly);
  assert.equal(await ctrl('segment').inputValue(),'0');
  const good=async n=>{
    await openFile(page,pick,sample);
    await ctrl('take-note').filter({hasText:'已替 '+n+' /'}).waitFor();
    assert.equal(await ctrl('take').inputValue(),'');
  };
  if(textOnly){
    await openFile(page,pick,renderTone(3501));
    await ctrl('take-error').filter({hasText:'超過'}).waitFor();
    assert(await build.isHidden());
  }
  await good(1);
  assert.equal(await ctrl('back').isHidden(),textOnly);
  if(!textOnly)await ctrl('under').selectOption('0');
  await ctrl('delay').evaluate(n=>{
    n.value='1200';n.dispatchEvent(new Event('input',{bubbles:true}));
  });
  assert.equal(await ctrl('delay').getAttribute('aria-valuetext'),'段落開始後 1.2 秒');
  await openFile(page,pick,Buffer.alloc(144));
  await ctrl('take-error').filter({hasText:'原旁白已保留'}).waitFor();
  assert.equal(await ctrl('delay').inputValue(),'1200');
  if(!textOnly){
    await ctrl('segment').selectOption('1');assert(await ctrl('remove').isHidden());
    await good(2);
    assert(await ctrl('back').isHidden());
    await ctrl('segment').selectOption('0');
    assert.equal(await ctrl('under').inputValue(),'0');
    assert.equal(await ctrl('delay').inputValue(),'1200');
  }
  assert(!(await box.textContent()).includes('私密檔名'));
  await pick.scrollIntoViewIfNeeded();await inspect(page,box,stage+'-mix');
  assert.equal(await build.innerText(),'準備含旁白的 WAV');
  const trial=ctrl('take-build'),entry=btn('entry','entry');
  await trial.tap();
  await entry.waitFor({timeout:24000});
  assert.equal(await hear.innerText(),'試聽本段');
  assert.equal(await ctrl('take-error').textContent(),'');
  assert.match(await ctrl('trial-label').textContent(),/第 1 段試聽.*1.2 秒/);
  assert(await wav.isHidden());
  assert(await build.isVisible());
  assert.equal(await ctrl('seek').getAttribute('max'),textOnly?'3500':'48000');
  assert.equal(await ctrl('seek').inputValue(),'200');
  await hear.tap();
  await box.evaluate(root=>new Promise((resolve,reject)=>{
    const seek=root.querySelector('[data-seek]');
    const stop=setTimeout(()=>{clearInterval(t);reject(Error('part paused'));},10500);
    const t=setInterval(()=>{
      if(+seek.value>1300){clearInterval(t);clearTimeout(stop);resolve();}
    },60);
  }));
  await entry.tap();
  assert.equal(await ctrl('seek').inputValue(),'200');
  assert(await wav.isHidden());
  await inspect(page,box,stage+'-section');
  if(!textOnly){
    await ctrl('segment').selectOption('1');
    await entry.waitFor({state:'hidden'});
    await trial.tap();await entry.waitFor();
    assert.match(await ctrl('trial-label').textContent(),/第 2 段試聽/);
    assert.equal(await ctrl('seek').getAttribute('max'),'3500');
    assert.equal(await ctrl('subtitle').textContent(),'一封信');
    await ctrl('segment').selectOption('0');
    assert(await hear.isHidden());
  }
  await build.tap();
  await wav.waitFor({timeout:25000});
  assert(await entry.isHidden());
  assert(await trial.isHidden());
  await hear.tap();
  await hear.filter({hasText:'暫停試聽'}).waitFor();
  await box.evaluate(root=>new Promise((resolve,reject)=>{
    const seek=root.querySelector('[data-seek]');
    const stop=setTimeout(()=>{clearInterval(t);reject(Error('preview stalled'));},9000);
    const t=setInterval(()=>{
      if(+seek.value>150){clearInterval(t);clearTimeout(stop);resolve();}
    },80);
  }));
  await hear.tap();
  await hear.filter({hasText:'繼續試聽'}).waitFor();
  assert.match(await ctrl('subtitle').textContent(),textOnly?/午後微風/:/港口的早晨/);
  await inspect(page,box,stage+'-ready');
  const file=await download(page,wav);
  const at=ms=>44+format.bytes(ms);
  assert.equal(file.length,at(textOnly?3500:51500));
  assert(file.subarray(0,44).equals(Buffer.from(format.header(textOnly?3500:51500))));
  // No residual score allowed in the muted interval. Compare raw 16-bit values.
  assert(file.subarray(at(1220),at(1680)).equals(sample.subarray(at(20),at(480))));
  if(textOnly){
    assert(!file.subarray(44,at(1200)).some(Boolean));
    assert(!file.subarray(at(1700)).some(Boolean));
  }else{
    assert(file.subarray(at(2500),at(3800)).some(Boolean));
    assert(file.subarray(at(48020),at(48480)).equals(sample.subarray(at(20),at(480))));
    assert(!file.subarray(at(48500)).some(Boolean));
  }
  await ctrl('remove').tap();
  assert(await wav.isHidden());assert(await hear.isHidden());
  assert.equal(await build.isHidden(),textOnly);
  if(!textOnly){
    await ctrl('segment').selectOption('1');
    assert(await ctrl('remove').isVisible());
    await ctrl('remove').tap();
    assert.equal(await build.innerText(),'準備 WAV 音檔');
  }
  await good(1);
  console.log('Checked',stage,width,'px',file.length,'bytes, exact samples, local preview and replacement');
}

async function standalone(){
  const browser=await (wk?webkit:chromium).launch(wk?{}:{executablePath:process.env.CHROMIUM_PATH});
  try{
    const ctx=await browser.newContext({viewport,locale:'zh-TW',isMobile:true,hasTouch:true,
      colorScheme:process.env.AIR_DARK?'dark':'light',offline:!wk,acceptDownloads:true});
    const page=await ctx.newPage(),errors=[],network=[];
    page.setDefaultTimeout(11000);
    page.on('pageerror',e=>errors.push(e.message));
    const url='http://127.0.0.1:19021/docs/angel-fm-player.html';
    const file=await readFile(new URL('../../docs/angel-fm-player.html',import.meta.url));
    await ctx.route('**/*',route=>{
      if(route.request().url()===url&&route.request().isNavigationRequest())
        return route.fulfill({contentType:'text/html; charset=utf-8',body:file});
      network.push(route.request().url());return route.abort();
    });
    await page.goto(url);
    const box=page.locator('#recording');
    const q=k=>page.locator('#'+k);
    if(width===390){
      const dir=new URL('../../docs/angel-fm-takes/',import.meta.url);
      await box.locator(':scope > summary').tap();
      await box.locator('.af-takes summary').tap();
      for(let n=0;n<4;n++){
        await box.locator('[data-segment]').selectOption(String(n));
        await openFile(page,box.locator('[data-pick]'),await readFile(new URL('letter-'+(n+1)+'.wav',dir)));
        await box.locator('[data-take-note]').filter({hasText:'已替 '+(n+1)+' /'}).waitFor();
      }
      await inspect(page,box,'letters');
      await q('prepare').tap();await q('download').waitFor({timeout:30000});
      const actual=await download(page,q('download'));
      assert.equal(actual.length,44+format.bytes(192000));
      const out=process.env.AIR_TAKES_OUT;
      if(out)await writeFile(join(out,'reader-'+(wk?'wk':'chromium')+'.wav'),actual);
      console.log('Full spoken example',actual.length,'bytes');
    }
    for(const data of [plain,notes]){
      const packet={type:'warmth.fm.program',version:1,...data};
      await openFile(page,q('open'),Buffer.from(JSON.stringify(packet)),false);
      await q('title').filter({hasText:data.title}).waitFor();
      await box.locator(':scope > summary').tap();
      await project(page,box,false,data===plain);
      const bytes=await download(page,q('save'));
      assert.deepEqual(JSON.parse(bytes),packet,'no local file or settings in saved programme');
      await q('example').tap();
      assert.match(await box.locator('[data-take-note]').textContent(),/尚未/);
      assert(await q('download').isHidden());
    }
    assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0]);
    assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
  }finally{await browser.close();}
}
async function owned(){
  await withAngel(async page=>{
    const st=await station(page);
    const ids=await page.evaluate(async ({path,works})=>{
      const ids=[],studio=path+'/studio';
      for(const draft of works){
        const {rev,stationAt}=await api(studio);
        const {rev:next}=await api(studio,{v:1,stationAt,op:'save',rev,draft});
        ids.push((await api(studio,{op:'finish',v:1,stationAt,rev:next})).episode);
      }
      return ids;
    },{path:st.path,works:[plain,notes]});
    await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
    const q=k=>page.frameLocator('iframe[src*="Angel.html"]').last().locator(k);
    await q('#annav [data-tab=live]').tap();
    await q('#anmain [data-sub=fm]').tap();
    await q('#anmain [data-a=fm-open][data-id="'+st.id+'"]').tap();
    const box=q('.fm-recording');
    const open=async id=>{
      await q('.an-fm [data-a=fm-recording][data-sid="'+id+'"]').tap();
      await box.waitFor();
    };
    const leave=async ()=>{
      await q('#ansheet .an-sh-h [data-a=close]').tap();
      await box.waitFor({state:'detached'});
    };
    for(const id of ids){
      await open(id);
      await project(page,box,true,id===ids[0]);
      if(id===ids[0]){
        await leave();await open(id);
        assert.match(await box.locator('[data-take-note]').textContent(),/尚未/);
        assert(await box.locator('[data-record=render]').isHidden());
      }else{
        await box.locator('[data-take-build]').tap();
        await box.locator('[data-record=entry]').waitFor();
        await page.evaluate(id=>YWVecMemApp.db.run("UPDATE an_shows SET title='新版' WHERE id=?",id),id);
        await box.locator('[data-record=preview]').tap();
        await box.locator('[data-issue]').filter({hasText:'變更'}).waitFor();
        assert.equal(await box.locator('[data-take]').count(),0);
        assert(await box.locator('[data-record=wav]').isHidden());
      }
      await leave();
    }
    assert.equal(await page.evaluate(()=>sim.calls),0);
  },viewport,null,{mobileTouch:true});
}
if(!process.env.AIR_ACCOUNT_ONLY)await standalone();
if(!process.env.AIR_READER_ONLY)await owned();
