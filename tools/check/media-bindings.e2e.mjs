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

  await open('Studio');
  await page.evaluate(()=>WOS.instance().setMode('creator'));
  await page.waitForFunction(()=>WOS.instance().state.mode==='creator');
  await page.evaluate(()=>WOS.instance().goTab('material'));
  await page.waitForFunction(()=>{
    const url=WOS.instance().state.mt.map;
    return url?.startsWith('data:image/png') && document.querySelector('#sdLensF feImage')?.getAttribute('href')===url;
  });
  const lens=await page.evaluate(async()=>{
    const f=document.querySelector('#sdLensF feImage');
    const bitmap=new Image();
    bitmap.src=f.getAttribute('href');
    await bitmap.decode();
    return {w:bitmap.naturalWidth,h:bitmap.naturalHeight,namespace:f.namespaceURI};
  });
  assert.equal(lens.namespace,'http://www.w3.org/2000/svg');
  assert.ok(lens.w>1 && lens.h>1);
  assert.deepEqual([lens.w,lens.h],[210,120]);
  await page.evaluate(()=>{
    const i=WOS.instance(), gen=i.genMap.bind(i);
    window.mapCount=0;
    i.genMap=()=>{++window.mapCount;return gen();};
    window.dispatchEvent(new Event('wos:cover'));
    i.setMt({shape:'circle'});
  });
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(()=>window.mapCount),0);
  await page.evaluate(()=>window.dispatchEvent(new Event('wos:uncover')));
  await page.waitForFunction(()=>window.mapCount===1 && document.querySelector('#sdLensF feImage')?.getAttribute('href')===WOS.instance().state.mt.map);
  const circle=await page.evaluate(async()=>{
    const pic=new Image();
    pic.src=WOS.instance().state.mt.map;
    await pic.decode();
    return [pic.naturalWidth,pic.naturalHeight];
  });
  assert.deepEqual(circle,[140,140]);
  await page.evaluate(()=>WOS.instance().setMt({x:24,y:32,blur:1.2}));
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(()=>window.mapCount),1);
  console.log('✓ Studio SVG displacement map, background pause and single regeneration',lens.w,lens.h);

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
