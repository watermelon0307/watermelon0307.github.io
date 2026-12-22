// Switch apps while an actual video is loading, playing or being exported.
// No test-only hooks into the controller. OS visibility, source and playback
// state are observed through the same windows a user opens.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';
import {inputs} from './reel-fixture.mjs';

const data=inputs(),wk=process.env.CHECK_WEBKIT==='1';
await withAngel(async page=>{
  const f=page.frameLocator('iframe[src*="Quill.html"]').last(),q=s=>f.locator(s);
  const ready=()=>q('#reel-controls[aria-busy=false]').waitFor();
  const btn=(op,k)=>q('[data-reel="'+op+'"]'+(k==null?'':'[data-value="'+k+'"]'));
  const click=el=>wk?el.tap():el.click();
  const stable=()=>page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(()=>WarmthOS.nav('Quill.html',{}));
  await click(q('[data-act=reel]'));await ready();
  await q('[name=title]').fill('Transit');
  await click(q('[data-cut=create] [type=submit]'));await ready();
  const [chooser]=await Promise.all([page.waitForEvent('filechooser'),click(btn('pick','video'))]);
  await chooser.setFiles({name:'clip.webm',mimeType:'video/webm',buffer:Buffer.from(data.video,'base64')});
  await ready();
  await q('[name=from]').fill('0.7');
  await q('[name=volume]').fill('66');
  await click(q('[data-cut=clip] [type=submit]'));await ready();
  // Send successive seeks just past the editor's debounce. Some of the
  // previous reads and decoded frames will still be completing.
  const pos=q('[data-scrub]');
  await pos.evaluate(async el=>{
    for(let i=0;i<24;i++){
      el.value=[1,15,8][i%3];
      el.dispatchEvent(new Event('input',{bubbles:true}));
      await new Promise(done=>setTimeout(done,72+(i%5)*6));
    }
  });
  const color=await q('.monitor canvas').evaluate(async el=>{
    const ctx=el.getContext('2d');
    for(let n=0;n<120;n++){
      await new Promise(done=>requestAnimationFrame(done));
      const rgb=ctx.getImageData(400,240,1,1).data;
      if(document.querySelectorAll('video[src]').length<=1&&n>=10&&rgb[2]>190)return Array.from(rgb);
    }
    return [];
  });
  assert(color[2]>190&&color[0]<60&&color[1]<60,'Final seek must show the selected blue frame');
  assert.equal(await pos.inputValue(),'8');
  assert.equal(await q('#reel-error').isVisible(),false);
  console.log('24 seeks. Final frame matched the selected time.');
  for(let n=0;n<10;n++){
    console.log(n,'begin',n%2?'export':'preview');
    await stable();
    if(n%2){
      await click(btn('tab','output'));await ready();
      await click(btn('export','movie'));
    }else{
      await click(btn('choose','0'));await ready();
      await click(btn('play'));
    }
    if(n%3===2)await q('video[src]').first().waitFor({state:'attached'});
    if(n%3===1)await q('#reel-status span').filter({hasText:/播放中|逐格輸出中/}).waitFor();
    await btn('stop').waitFor();
    console.log(n,'cover');
    await page.evaluate(()=>WarmthOS.nav('Files.html',{}));
    await q('#reel[hidden]').waitFor({state:'attached'});
    assert.equal(await q('video[src],.reel-result [download]').count(),0);
    console.log(n,'return');
    await page.evaluate(()=>WarmthOS.back());
    await q('#reel:not([hidden])').waitFor();await ready();
    assert.equal(await q('#reel-error').isVisible(),false);
    assert.equal(await btn('stop').count(),0);
    assert.equal(await btn('choose').count(),1);
  }
  await stable();
  await click(btn('choose','0'));await ready();
  const [image]=await Promise.all([page.waitForEvent('filechooser'),click(btn('pick','photo'))]);
  await image.setFiles({name:'photo.png',mimeType:'image/png',buffer:Buffer.from(data.photo,'base64')});
  await ready();
  assert.equal(await btn('choose').count(),2);
  // Cross media boundaries before decoding has settled, ending on a photo.
  const result=await pos.evaluate(async el=>{
    const w=el.ownerDocument.defaultView;
    let peak=0;
    for(let i=0;i<24;i++){
      el.value=i%2?31:i;
      el.dispatchEvent(new Event('input',{bubbles:true}));
      peak=Math.max(peak,document.querySelectorAll('video[src]').length);
      await new Promise(done=>setTimeout(done,8+(i%6)*5));
    }
    const ctx=document.querySelector('canvas').getContext('2d');
    for(let i=0;i<120;i++){
      await new Promise(done=>w.requestAnimationFrame(done));
      const rgb=ctx.getImageData(640,240,1,1).data;
      if(!document.querySelector('video[src]')&&i>8&&rgb[0]>190&&rgb[1]>190&&rgb[2]<60)return {yellow:true,peak};
    }
    return {yellow:false,peak};
  });
  assert(result.peak<=1);assert(result.yellow);
  assert.equal(await q('#reel-error').isVisible(),false);
  console.log('24 source switches. Photo matched and all video decoders released.');
  await click(btn('back'));await ready();
  assert.equal(await btn('open').count(),1);
  console.log('10 interruptions. No leaked sources or downloads. Project retained.');
},{width:390,height:844});
