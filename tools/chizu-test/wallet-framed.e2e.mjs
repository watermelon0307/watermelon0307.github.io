// 直式照片的上下兩端均能入鏡。儲存的排版、立體預覽和 GLB 封面的取景需一致。
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger',size:'small',reduced:true});
  p.setDefaultTimeout(60000);
  await p.waitForSelector('.le-wallet');
  const data=await p.evaluate(async()=>{
    const c=document.createElement('canvas');c.width=400;c.height=800;
    const g=c.getContext('2d');
    for(const [i,color] of ['#f31f24','#228b43','#383144','#1952ed'].entries()){
      g.fillStyle=color;g.fillRect(0,i*200,400,200);
    }
    const L=await import('/chizu/modules/ledger/data.mjs');
    const a=L.saveAcc(null,{type:'bank',title:'PRIVATE-FRAME',bank:{issuer:'PRIVATE-ISSUER',last4:'6288'},now:890,look:{art:4}});
    return {png:c.toDataURL().split(',')[1],id:a.id};
  });
  const editor=p.locator('.le-card-form'),proof=p.locator('.le-card-model');
  const b=(name,root=editor)=>root.getByRole('button',{name,exact:true}).first();
  const tab=name=>editor.getByRole('tab',{name,exact:true});
  const checked=name=>editor.getByRole('tab',{name,exact:true,selected:true}).waitFor();
  const openCard=async()=>{
    await p.evaluate(async id=>{(await import('/chizu/modules/ledger/card-editor.mjs')).openCard(id);},data.id);
    await editor.waitFor();
  };
  const img=editor.locator('.le-card-preview img');
  const box=async()=>img.evaluate(async el=>{
    await el.decode();
    // 等待本次操作觸發的版面更新與 ResizeObserver，避免量到上一個角度的尺寸。
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
    const a=el.getBoundingClientRect(),r=el.parentElement.getBoundingClientRect();
    return {padding:Math.min(a.left-r.left,a.top-r.top,r.right-a.right,r.bottom-a.bottom),
      ratio:a.width/a.height,width:a.width,height:a.height,x:(a.left+a.right-r.left-r.right)/2};
  });
  const zoom=editor.getByRole('slider',{name:'照片縮放'});
  const account=()=>p.evaluate(async id=>{
    const {accOf,balance}=await import('/chizu/modules/ledger/data.mjs');
    const {cardLook}=await import('/chizu/modules/ledger/account-fields.mjs');
    const a=accOf(id);
    return {look:a.look,backup:cardLook(a.look),amount:balance(a)};
  },data.id);
  await openCard();
  const wait=p.waitForEvent('filechooser');
  await b('匯入照片').click();
  await (await wait).setFiles({name:'PRIVATE-PHOTO.png',mimeType:'image/png',buffer:Buffer.from(data.png,'base64')});
  await checked('滿版');
  assert.ok((await box()).padding<0);
  await tab('珠光').click();
  await tab('相框').click();await checked('相框');
  const fit=await box();
  assert.ok(fit.padding>2&&Math.abs(fit.ratio-.5)<.01,JSON.stringify(fit));
  await b('復原取景').click();await checked('滿版');
  await b('重做取景').click();await checked('相框');
  const preview=editor.locator('.le-card-preview');
  await preview.press('Shift+ArrowRight');
  assert.ok((await box()).x>8);
  await b('靠右上角').click();
  const corner=await box();
  assert.ok(corner.padding>2&&corner.x>fit.width*.6);
  await b('照片置中').click();
  assert.ok(Math.abs((await box()).x)<1);
  await b('向右旋轉照片').click();await b('水平翻轉照片').click();
  await zoom.fill('160');
  const rotated=await box();
  assert.ok(rotated.padding<0&&Math.abs(rotated.ratio-2)<.01,JSON.stringify(rotated));
  await tab('滿版').click();await checked('滿版');
  assert.equal(await zoom.inputValue(),'100');
  await b('復原取景').click();await checked('相框');
  assert.equal(await zoom.inputValue(),'160');
  await b('重設取景').click();
  await checked('相框');await checked('珠光');
  assert.equal(await zoom.inputValue(),'100');
  assert.deepEqual(await overflow(p),[]);
  await b('儲存卡面').click();
  await editor.waitFor({state:'hidden'});
  const saved=await account();
  assert.equal(saved.amount,890);
  assert.deepEqual(saved.look,{img:saved.look.img,ratio:.5,finish:'foil',x:50,y:50,zoom:1,framed:true});
  assert.deepEqual(saved.backup,saved.look);

  await openCard();await checked('相框');
  assert.ok((await box()).padding>2);
  await b('立體預覽').click();
  await proof.locator('.le-proof-stage[data-engine][aria-busy=false]').waitFor();
  const exportFile=async ext=>{
    await b(ext==='PNG'?'卡面 PNG':'模型 GLB',proof).click();
    const [dl]=await Promise.all([p.waitForEvent('download'),b('匯出 '+ext,p).click()]);
    const bytes=await readFile(await dl.path());
    assert.ok(!bytes.includes('PRIVATE-'));
    return bytes;
  };
  const png=await exportFile('PNG'),glb=await exportFile('GLB');
  const size=glb.readUInt32LE(12),model=JSON.parse(glb.subarray(20,20+size).toString());
  const item=model.bufferViews[model.images[0].bufferView],begin=28+size+item.byteOffset;
  assert.ok(png.equals(glb.subarray(begin,begin+item.byteLength)));
  const [top,bottom,mat,base]=await p.evaluate(async raw=>{
    const image=new Image();image.src='data:image/png;base64,'+raw;await image.decode();
    const c=document.createElement('canvas');c.width=image.width;c.height=image.height;
    const g=c.getContext('2d');g.drawImage(image,0,0);
    return [[632,92],[632,708],[632,57],[225,370]].map(([x,y])=>[...g.getImageData(x,y,1,1).data]);
  },png.toString('base64'));
  assert.ok(top[0]>200&&top[2]<70&&bottom[2]>200&&bottom[0]<60);
  assert.ok(mat[2]>225&&base[0]>220&&base[2]<205);
  await b('返回',proof).click();await proof.waitFor({state:'hidden'});
  await tab('滿版').click();await checked('滿版');
  await b('儲存卡面').click();await editor.waitFor({state:'hidden'});
  const full=await account();
  assert.ok(!full.look.framed&&!full.backup.framed);
  assert.equal(full.look.img,saved.look.img);
  await openCard();await checked('滿版');
  assert.ok((await box()).padding<0);
  await b('取消').click();
  assert.deepEqual(p.errors,[]);
  console.log('✓ 相框及滿版 · 手勢與重設、復原重做、儲存重開、備份欄位、PNG 與雙面 GLB');
});
