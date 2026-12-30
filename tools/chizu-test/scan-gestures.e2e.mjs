import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/scan',size:'small',reduced:true});
  p.setDefaultTimeout(28000);
  const app=p.locator('.im-wrap'),editor=p.locator('.im-form'),box=editor.locator('.im-bounds');
  const btn=(name,el=app)=>el.getByRole('button',{name,exact:true});
  const decode=async()=>app.locator('.im-view img').evaluate(async img=>{
    await img.decode();
    // WebKit 的 decode 可能在新圖片畫出前完成。等實際繪製後再一次檢查所有像素。
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
    const g=document.createElement('canvas').getContext('2d');
    const w=g.canvas.width=img.naturalWidth,h=g.canvas.height=img.naturalHeight;
    g.drawImage(img,0,0);
    return {w,h,points:[[.05,.05],[.28,.29],[.50,.55],[.68,.69],[.95,.95]].map(([x,y])=>
      Array.from(g.getImageData(Math.floor(w*x),Math.floor(h*y),1,1).data))};
  });
  async function drag(){
    const el=box.locator('img');
    await el.evaluate(img=>img.decode());
    await box.scrollIntoViewIfNeeded();
    const bounds=await box.boundingBox(),image=await el.boundingBox();
    for(const k of ['width','height','x','y'])assert.ok(Math.abs(bounds[k]-image[k])<1,k+' '+JSON.stringify({bounds,image}));
    const {x,y,width:w,height:h}=bounds;
    const move=(a,b)=>p.mouse.move(x+w*a,y+h*b,{steps:5});
    await move(.79,.81);await p.mouse.down();await move(.2,.18);await p.mouse.up();
    const values=()=>editor.locator('input[type="range"]').evaluateAll(inputs=>inputs.map(n=>Number(n.value)/10));
    const v=await values();
    assert.ok(v.every((x,i)=>Math.abs(x-[20,79,18,81][i])<2.5),JSON.stringify(v));
    await editor.getByRole('slider',{name:'左邊'}).press('ArrowRight');
    const next=await values();
    assert.equal(Math.round((next[0]-v[0])*10),1);
    assert.deepEqual(await overflow(p),[]);
    return next;
  }
  await app.waitFor();
  const pictures=await p.evaluate(()=>[[460,1380],[1440,540]].map(([width,height])=>{
    const c=Object.assign(document.createElement('canvas'),{width,height});
    const g=c.getContext('2d');
    g.fillStyle='#30b5c0';g.fillRect(0,0,width,height);
    g.fillStyle='#ffd13c';g.fillRect(width*.26,height*.26,width*.47,height*.47);
    return c.toDataURL().split(',')[1];
  }));
  const picker=p.waitForEvent('filechooser');
  await app.locator('.im-choices button').first().click();
  await (await picker).setFiles(pictures.map((src,i)=>({name:'test'+i+'.png',mimeType:'image/png',buffer:Buffer.from(src,'base64')})));
  await app.locator('.im-thumb').nth(1).waitFor();
  for(const i of [0,1]){
    await app.locator('.im-thumb button:first-child').nth(i).click();
    const orig=await decode();
    assert.deepEqual(orig.points[2],[255,209,60,255]);
    await btn('遮蔽').click();await drag();
    await btn('套用遮蔽',editor).click();
    await editor.waitFor({state:'detached'});
    await app.getByText('已遮蔽',{exact:true}).waitFor();
    const marked=await decode();
    for(const j of [1,2,3])assert.deepEqual(marked.points[j],[23,25,27,255]);
    for(const j of [0,4])assert.deepEqual(marked.points[j],orig.points[j]);
    await btn('裁切').click();const [l,r,t,b]=await drag();
    await btn('套用裁切',editor).click();
    await editor.waitFor({state:'detached'});
    const kept=await decode();
    assert.equal(kept.w,Math.floor(orig.w*r/100)-Math.ceil(orig.w*l/100));
    assert.equal(kept.h,Math.floor(orig.h*b/100)-Math.ceil(orig.h*t/100));
    assert.deepEqual(kept.points[2],[23,25,27,255]);
  }
  assert.deepEqual(p.errors,[]);
  console.log('✓ 直橫圖片反向拖曳與鍵盤調整，確認邊界、遮罩像素、裁切大小');
});
