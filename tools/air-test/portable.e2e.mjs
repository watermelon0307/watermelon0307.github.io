// Give the disconnected browser only the document bytes. No server or asset requests.
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const {chromium,webkit}=createRequire(import.meta.url)('playwright');
const wk=process.env.CHECK_WEBKIT==='1',width=+process.env.AIR_WIDTH||390;
const browser=await (wk?webkit:chromium).launch(wk?{}:{executablePath:process.env.CHROMIUM_PATH});
try{
  const ctx=await browser.newContext({viewport:{width,height:844},locale:'zh-TW',isMobile:true,hasTouch:true,
    colorScheme:process.env.AIR_DARK?'dark':'light',offline:!wk,acceptDownloads:true});
  const page=await ctx.newPage(),errors=[],network=[];
  page.setDefaultTimeout(8500);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,112));});
  const url='http://127.0.0.1:19021/docs/angel-fm.html';
  const file=await readFile(new URL('../../docs/angel-fm.html',import.meta.url));
  await ctx.route('**/*',route=>{
    if(route.request().url()===url&&route.request().isNavigationRequest())
      return route.fulfill({contentType:'text/html; charset=utf-8',body:file});
    network.push(route.request().url());return route.abort();
  });
  const q=k=>page.locator(k),btn=k=>q('[data-record="'+k+'"]');
  const tap=k=>btn(k).tap();
  const choose=k=>q('[data-track="'+k+'"] button').tap();
  const title=t=>q('[data-title]').filter({hasText:t}).waitFor();
  const at=async()=>+await q('[data-seek]').inputValue();
  const inspect=async stage=>{
    const bad=await page.evaluate(()=>{
      const out=[...document.querySelectorAll('.af-records,.af-records button,.af-deck,.af-list,.af-rail,.af-main,.af-modes,.af-foot,.af-level')];
      return out.filter(n=>n.clientWidth&&(n.scrollWidth>n.clientWidth+1||n.getBoundingClientRect().right>innerWidth+1||
        n.tagName==='BUTTON'&&(n.clientWidth<44||n.clientHeight<44))).map(n=>[n.className,n.dataset.record,n.clientWidth,n.scrollWidth]);
    });
    if(process.env.FM_SHOTS)await page.screenshot({path:join(process.env.FM_SHOTS,'radio-'+width+'-'+stage+'.png'),fullPage:true,scale:'css'});
    assert.deepEqual(bad,[]);
  };
  await page.goto(url);
  if(wk)await ctx.setOffline(true);
  await title('雨巷散步');
  await inspect('open');
  assert.equal(await q('[data-track]').count(),9);
  assert.equal(await q('[data-remember]').isChecked(),false);
  assert.equal(await at(),0);
  await tap('toggle');
  await page.waitForFunction(()=>Number(document.querySelector('[data-seek]').value)>390);
  await tap('toggle');
  const paused=await at();
  assert(paused>=390);
  await q('[data-seek]').press('ArrowRight');
  assert.equal(await at(),paused+5000);
  await tap('next');await title('第一班晨車');
  await choose('midnight');await title('午夜留聲機');
  await tap('like');await tap('filter');
  assert.equal(await q('[data-track]:visible').count(),1);
  await tap('all');
  await choose('kite');await title('風箏越過山');
  await tap('like');
  await tap('next');await title('午夜留聲機');
  await tap('next');await title('植物睡前');
  await tap('filter');await tap('previous');await title('午夜留聲機');
  await tap('next');await title('風箏越過山');
  await tap('like');
  await tap('next');await title('午夜留聲機');
  await tap('like');
  assert.equal(await btn('next').isDisabled(),true);
  await tap('like');await tap('all');
  await choose('kite');await title('風箏越過山');
  await q('[data-vol]').press('ArrowLeft');
  assert.equal(await q('[data-percent]').innerText(),'47%');
  await q('[data-remember]').check();
  await inspect('playing');
  await tap('toggle');
  assert.equal(await q('[data-issue]').innerText(),'');
  const stop=await at();
  if(wk)await ctx.setOffline(false); // WebKit rejects even the intercepted main document in offline mode.
  await page.reload();
  if(wk)await ctx.setOffline(true);
  await title('風箏越過山');
  assert.equal(await at(),stop);
  assert.equal(await q('[data-remember]').isChecked(),true);
  assert.match(await btn('filter').textContent(),/1/);
  await q('[data-remember]').uncheck();
  await tap('toggle');
  const seekNearEnd=()=>q('[data-seek]').evaluate(el=>{el.value=47000;el.dispatchEvent(new Event('change'));});
  await seekNearEnd();await title('午夜留聲機');
  await q('[data-timer]').selectOption('song');
  await seekNearEnd();
  await q('[data-status]').filter({hasText:'定時已到'}).waitFor();
  await title('午夜留聲機');
  await q('[data-mode]').selectOption('single');
  await tap('toggle');await seekNearEnd();
  await page.waitForFunction(()=>{const v=Number(document.querySelector('[data-seek]').value);return v>200&&v<4000;});
  await title('午夜留聲機');
  await page.evaluate(()=>dispatchEvent(new Event('pagehide')));
  assert.equal(await btn('toggle').getAttribute('aria-label'),'播放');
  console.log('Offline playback, seek, freeze, opt-in, reload, consecutive songs, repeat and timer passed.');
  await tap('render');
  const link=q('[data-ready] a');
  await link.waitFor({timeout:35000});
  await inspect('save');
  {
    const wait=page.waitForEvent('download');
    await link.tap();
    const download=await wait;
    assert.match(download.suggestedFilename(),/午夜留聲機\.wav$/);
    const audio=await readFile(await download.path());
    assert.equal(audio.length,44+44100*48*4);
    assert.equal(audio.toString('ascii',0,4),'RIFF');
    assert.equal(audio.readUInt32LE(24),44100);
    assert.equal(audio.readUInt16LE(22),2);
    assert.equal(audio.readUInt16LE(34),16);
    let peak=0,sum=0;
    for(let i=44;i<audio.length;i+=2){
      const n=audio.readInt16LE(i);peak=Math.max(peak,Math.abs(n));sum+=n*n;
    }
    assert(peak<32767&&peak>=2000&&Math.sqrt(sum/(2*48*44100))>500);
    if(!wk&&process.env.FM_WAV)await download.saveAs(process.env.FM_WAV);
    console.log('Real download sample peak',peak);
  }
  assert.deepEqual(network,[]);assert.deepEqual(errors,[]);
  console.log('Document bytes without network. 9 tracks, WAV measured as 48s stereo. Browser',browser.version(),width);
}finally{await browser.close();}
