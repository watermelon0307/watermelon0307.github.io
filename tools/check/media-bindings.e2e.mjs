// Exercise actual templates and renderers. The only attachment is the local
// application icon. No forum upload or external connection is made.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {localBrowser} from './browser-fixture.mjs';

const {page,base,browser,srv}=await localBrowser();
const templateUrls=[],errors=[];
page.setDefaultTimeout(20000);
page.on('request',req=>{
  const url=new URL(req.url());
  if(url.origin===base && /%7b%7b|\{\{/i.test(url.pathname))templateUrls.push(decodeURIComponent(url.pathname));
});
page.on('pageerror',e=>errors.push(e.message));
async function open(name){
  await page.goto(base+'/os/'+name+'.dc.html',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>!!window.WOS?.instance?.());
}
async function imageAt(selector) {
  const img=page.locator(selector).first();
  await img.waitFor({state:'attached'});
  await img.scrollIntoViewIfNeeded();
  const size=await img.evaluate(async el=>{
    await el.decode();
    return [el.naturalWidth,el.naturalHeight];
  });
  assert.ok(size[0]>0 && size[1]>0,selector);
}
try {
  await open('Forum');
  await page.evaluate(()=>WOS.instance().openCompose());
  await page.locator('#atcphoto').setInputFiles(fileURLToPath(new URL('../../icons/icon-192.png',import.meta.url)));
  await imageAt('img[alt="要附上的圖片"]');
  await page.evaluate(()=>WOS.instance().renderVals().togglePreview());
  await imageAt('img[alt="預覽附圖"]');
  await page.evaluate(()=>{
    const i=WOS.instance(), photo=i.state.cimg;
    const post={id:'local',board:'daily',created_at:new Date().toISOString(),title:'照片',body:'本機檢查',...photo};
    i.setState({compose:false,tab:'home',posts:[post],err:null,loading:false,open:post.id,det:{post,comments:[]}});
  });
  await page.waitForFunction(()=>document.querySelectorAll('img[alt="貼文附圖"]').length===2);
  assert.ok(await page.evaluate(async()=>{
    const [card,detail]=document.querySelectorAll('img[alt="貼文附圖"]');
    const {thumb,image}=WOS.instance().state.cimg;
    await Promise.all([card.decode(),detail.decode()]);
    return card.src===thumb && detail.src===image && card.naturalWidth && detail.naturalWidth;
  }));
  console.log('✓ Forum attachment, preview, feed thumbnail, full photo');

  // 「材質」分頁拿掉了：以前按過「用在介面玻璃」的設定原封不動，也不再載入那些位移貼圖；舊連結 #material 開到「配色」。
  await open('Studio');
  const old=await page.evaluate(()=>{
    const i=WOS.instance(), tok=JSON.parse(JSON.stringify(i.state.tok));
    tok.mat='liquid';
    tok.lens={blur:1.2,distort:40,disp:20,bevel:24,tint:12,hi:55,ang:120,thick:.7,backend:'svg'};
    localStorage.setItem('warmth.tokens',JSON.stringify(tok));
    return tok.lens;
  });
  await page.goto(base+'/os/Studio.dc.html?old=1#material',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WOS?.instance?.()?.state.applied && document.getElementById('sdtone'));
  const kept=await page.evaluate(()=>{
    const i=WOS.instance();
    i.apply();
    const saved=JSON.parse(localStorage.getItem('warmth.tokens'));
    return {mat:i.state.tok.mat,lens:saved.lens,savedMat:saved.mat,surface:i.T().bf,maps:document.querySelectorAll('feImage,#sdLensF').length,label:/玻璃實驗室|折射/.test(document.body.innerText)};
  });
  assert.equal(kept.mat,'liquid'); assert.equal(kept.savedMat,'liquid'); assert.deepEqual(kept.lens,old);
  assert.match(kept.surface,/blur/); assert.equal(kept.maps,0); assert.equal(kept.label,false);
  console.log('✓ Studio keeps saved glass settings without the material lab');

  await open('Main');
  const id=await page.evaluate(()=>{
    const i=WOS.instance(), sticker=i.stkAll()[0];
    i.setState({stkDet:{who:'yan',id:sticker.id}});
    return sticker.id;
  });
  await imageAt('.stkdv img');
  await page.evaluate(id=>WOS.instance().setState({stkEd:id}),id);
  await imageAt('.skev img');
  console.log('✓ Main sticker viewer and editor');
  assert.deepEqual(errors,[]);
  assert.deepEqual(templateUrls,[]);
  console.log('✓ No network requests for template variables');
} finally {
  await browser.close();
  srv.close();
}
