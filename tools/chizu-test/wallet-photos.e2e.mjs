// 舊帳本的照片沒有保存長寬比。取景應沿用預覽，關閉編輯器不在記憶體保留相片。
import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';
await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger/bank',size:'small'});
  p.setDefaultTimeout(25000);
  await p.waitForSelector('.le-bank-page, .le');
  const info=await p.evaluate(async()=>{
    const {blobs}=await import('/chizu/core/blobs.mjs');
    const L=await import('/chizu/modules/ledger/data.mjs');
    const c=document.createElement('canvas');
    c.width=300;c.height=150;
    c.getContext('2d').fillRect(0,0,90,150);
    const blob=await new Promise(ok=>c.toBlob(ok,'image/jpeg'));
    const img=await blobs.put(blob,{private:true,name:'舊照片.jpg'});
    const create=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL);
    window.photos=new Set();
    URL.createObjectURL=file=>{
      const u=create(file);
      if(file.type==='image/jpeg')window.photos.add(u);
      return u;
    };
    URL.revokeObjectURL=u=>{window.photos.delete(u);revoke(u);};
    const a=L.saveAcc(null,{title:'舊卡',type:'bank',now:100,look:{img,finish:'matte',zoom:1.5,x:24,y:77,turn:1,mirror:true}});
    return {id:a.id,img};
  });
  const card=p.locator('.le-card-track .le-wallet-face');
  const editor=p.locator('.le-card-form');
  const photo=editor.locator('.le-card-preview img');
  const btn=name=>editor.getByRole('button',{name,exact:true});
  await card.locator('img').evaluate(im=>im.decode());
  await p.waitForFunction(()=>document.querySelector('.le-card-track img')?.style.transform.includes('rotate(90deg)'));
  const crop=()=>card.locator('img').evaluate(im=>[im.style.width,im.style.left,im.style.top,im.style.transform]);
  const before=await crop();
  await card.click();
  await photo.evaluate(im=>im.decode());
  await p.waitForFunction(()=>document.querySelector('.le-card-preview img')?.style.width);
  assert.equal(await editor.getByLabel('照片縮放').inputValue(),'150');
  assert.equal(await p.evaluate(()=>window.photos.size),2);
  await btn('儲存卡面').click();
  await editor.waitFor({state:'detached'});
  const saved=await p.evaluate(async id=>(await import('/chizu/core/store.mjs')).store.peek(id).look,info.id);
  assert.equal(saved.ratio,2);
  assert.equal(saved.img,info.img);
  assert.equal(saved.finish,'matte');
  assert.equal(saved.zoom,1.5);
  assert.deepEqual([saved.x,saved.y,saved.turn,saved.mirror],[24,77,1,true]);
  assert.deepEqual(await crop(),before);
  await p.waitForFunction(()=>window.photos.size===1);
  const count=await p.evaluate(async img=>{
    const {blobs}=await import('/chizu/core/blobs.mjs');
    const blob=await blobs.blob(img);
    window.restorePhoto=async bytes=>{
      if(bytes)await blobs.put(bytes==='bad'?new Blob(['bad'],{type:'image/jpeg'}):blob,{id:img,private:true});
      else await blobs.remove(img);
      window.dispatchEvent(new Event('chizu:blobs'));
    };
    return (await blobs.keys()).filter(x=>x===img).length;
  },info.img);
  assert.equal(count,1);
  await card.click();
  await photo.evaluate(im=>im.decode());
  assert.equal(await editor.getByLabel('照片縮放').inputValue(),'150');
  const warning=editor.getByRole('alert');
  for(const kind of ['bad',null]){
    await p.evaluate(x=>window.restorePhoto(x),kind);
    await warning.filter({hasText:'找不到原照片'}).waitFor();
    assert.equal(await btn('立體預覽').isDisabled(),true);
    assert.equal(await btn('更換照片').isEnabled(),true);
    assert.deepEqual(await overflow(p),[]);
    await p.evaluate(()=>window.restorePhoto('ok'));
    await warning.waitFor({state:'detached'});
    await photo.evaluate(im=>im.decode());
    assert.equal(await btn('立體預覽').isEnabled(),true);
  }
  await btn('取消').click();
  await editor.waitFor({state:'detached'});
  await p.getByRole('tab',{name:'列表',exact:true}).click();
  await p.waitForFunction(()=>window.photos.size===0);
  console.log('✓ 舊卡取景、照片缺失提示、復原與離開後釋放照片');
});
