import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
import {makeScenes} from './stitch-scenes.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/#/scan?tool=stitch',size:'phone',reduced:true});
  const desk=p.locator('.ls-page'),panel=p.locator('.ls-form'),ask=p.locator('.cz-ask');
  const btn=(name,root=desk)=>root.getByRole('button',{name,exact:true}).last();
  const tap=(name,root)=>btn(name,root).click();
  const ready=()=>desk.locator('.ls-art canvas:not([hidden])').first().waitFor();
  const select=async values=>{
    const detail=desk.locator('.ls-fine');
    if(!await detail.evaluate(el=>el.open))await detail.locator('summary').click();
    for(const [label,value] of Object.entries(values)){
      const field=detail.getByLabel(label,{exact:true});
      await field.fill(String(value));await field.press('Enter');
    }
    await detail.locator('summary').click();
  };
  const inView=async root=>{
    const dims=await root.locator('.ls-scroll-photo').evaluate(el=>{
      const host=el.getBoundingClientRect(),box=el.querySelector('.ls-box').getBoundingClientRect();
      return [box.left-host.left,host.right-box.right,box.top-host.top,host.bottom-box.bottom];
    });
    assert.ok(dims.every(v=>v>=-1),JSON.stringify(dims));
  };
  const requests=[];
  p.on('request',r=>{if(r.method()!=='GET'||new URL(r.url()).protocol.startsWith('http')&&new URL(r.url()).origin!==new URL(p.url()).origin)requests.push(r.method());});
  p.setDefaultTimeout(20000);
  await desk.locator('.ls-start').waitFor();
  await p.evaluate(makeScenes);
  await p.evaluate(()=>{
    const e=new Event('paste',{bubbles:true,cancelable:true});
    Object.defineProperty(e,'clipboardData',{value:{files:stitchScene.files}});
    document.body.dispatchEvent(e);
  });
  await ready();
  assert.equal(await desk.locator('.ls-size small').innerText(),'366 × 1294');
  await tap('隱私');
  // 12px 小遮罩的四個觸控區會重疊。輕點不改尺寸，中央仍可移動，外緣調整最近的角。
  const box=desk.locator('.ls-box');
  const rect=()=>box.evaluate(n=>{
    const px=(s,d)=>Math.round(parseFloat(s)*d/100);
    return [px(n.style.left,366),px(n.style.top,620),px(n.style.width,366),px(n.style.height,620)];
  });
  const drag=async(x,y,dx,dy)=>{
    const b=await box.boundingBox();
    const cx=b.x+b.width*x,cy=b.y+b.height*y;
    await p.mouse.move(cx,cy);
    await p.mouse.down();
    await p.mouse.move(cx+dx,cy+dy,{steps:4});
    await p.mouse.up();
  };
  await select({X:84,Y:234,寬度:12,高度:12});
  await drag(0,0,0,0);
  assert.deepEqual(await rect(),[84,234,12,12]);
  await drag(.5,.5,12,16);
  let [x,y,w,h]=await rect();
  assert.ok(x>84&&y>234&&w===12&&h===12,JSON.stringify([x,y,w,h]));
  await drag(0,0,-10,-11);
  const [left,top,width,height]=await rect();
  assert.ok(left<x&&top<y&&left+width===x+w&&top+height===y+h,JSON.stringify([left,top,width,height]));
  await box.focus();await p.keyboard.press('Shift+ArrowRight');await p.keyboard.press('ArrowUp');
  await p.keyboard.press('Alt+ArrowDown');await p.keyboard.press('Alt+ArrowLeft');
  assert.deepEqual(await rect(),[left+10,top-1,width-1,height+1]);
  await p.keyboard.press('Enter');
  await p.waitForFunction(()=>document.querySelector('.ls-box')?.getBoundingClientRect().width>100);
  await inView(desk);
  await tap('符合視窗');
  await desk.locator('.ls-fine summary').click();
  await tap('聚焦選區');
  await desk.locator('.ls-fine summary').click();
  await p.waitForFunction(()=>document.querySelector('.ls-box')?.getBoundingClientRect().width>100);
  await inView(desk);
  await tap('符合視窗');
  // 同一綠色圖案出現在三個來源位置，末兩個是相鄰截圖重複拍到的同一則訊息。
  await select({X:12,Y:234,寬度:38,高度:38});
  await tap('找相同圖案');
  const check=panel.getByRole('checkbox',{name:'加入遮罩'});
  await check.waitFor();
  assert.equal(await check.getAttribute('aria-checked'),'false');
  assert.equal(await btn('套用遮罩 · 0',panel).isDisabled(),true);
  assert.match(await panel.innerText(),/1\s*\/\s*2/);
  await tap('下一個',panel);
  await panel.getByText('相同圖案',{exact:true}).waitFor();
  assert.deepEqual(await overflow(p),[]);
  await inView(panel);
  await p.keyboard.press('Escape');await panel.waitFor({state:'detached'});
  assert.equal(await desk.locator('.ls-covered').count(),0);
  await tap('找相同圖案');await tap('全選',panel);await tap('套用遮罩 · 2',panel);
  await panel.waitFor({state:'detached'});await ready();
  await tap('隱私');
  await tap('調整遮罩 · 2');
  const summary=desk.locator('.ls-drawer .ls-arrows');
  assert.match(await summary.innerText(),/1\s*\/\s*2/);
  await tap('下一個');
  assert.match(await desk.locator('.ls-drawer').innerText(),/連動 2 處/);
  await inView(desk);
  await tap('移除遮罩');await tap('取消',ask);await ask.waitFor({state:'detached'});
  await select({X:10,寬度:42});
  await tap('上一個');await ask.getByText('放棄遮罩調整？').waitFor();
  await tap('取消',ask);await ask.waitFor({state:'detached'});
  assert.match(await summary.innerText(),/2\s*\/\s*2/);
  assert.equal((await rect())[0],10);
  await tap('更新遮罩');await ready();
  await tap('隱私');
  assert.equal(await desk.locator('.ls-covered').count(),1);
  await tap('下一個');
  const pos=await desk.locator('.ls-covered').evaluate(el=>[el.style.left,el.style.width].map(n=>Math.round(parseFloat(n)*3.66)));
  assert.deepEqual(pos,[10,42]);
  await tap('調整遮罩 · 2');
  await tap('移除遮罩');await tap('移除',ask);
  await btn('調整遮罩 · 1').waitFor();
  await tap('復原');await ready();
  await tap('儲存');
  const file=p.waitForEvent('download');await tap('下載 PNG',panel);
  const bytes=await readFile(await (await file).path());
  const colors=await p.evaluate(async base64=>{
    const image=new Image();image.src='data:image/png;base64,'+base64;
    await image.decode();
    const g=stitchScene.canvas(image.width,image.height).getContext('2d');
    g.drawImage(image,0,0);
    return [[18,249],[11,868],[24,99],[23,420]].map(([x,y])=>[...g.getImageData(x,y,1,1).data]);
  },bytes.toString('base64'));
  const solid=[27,30,35,255];
  assert.deepEqual(colors.slice(0,2),[solid,solid]);
  assert.ok(colors.slice(2).every(v=>v.join()!==solid.join()));
  assert.deepEqual(requests,[]);assert.deepEqual(await overflow(p),[]);
  console.log('✓ 框選圖案、核對與取消、去重、逐組調整、移除、復原與成品像素');
});
