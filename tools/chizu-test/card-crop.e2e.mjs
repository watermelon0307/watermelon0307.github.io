// 只存取景時，未裁切的相片不能進入 blob 儲存區，取消編輯也不留下照片。
import {withBrowser,overflow} from './browser.mjs';
import assert from 'node:assert/strict';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger',size:'small',reduced:true});
  p.setDefaultTimeout(60000);
  await p.waitForSelector('.le-wallet');
  const {png,id,existing}=await p.evaluate(async()=>{
    const c=document.createElement('canvas');c.width=480;c.height=960;
    const g=c.getContext('2d');
    g.fillStyle='#e30000';g.fillRect(0,0,c.width,c.height);
    g.fillStyle='#355ade';g.fillRect(100,290,280,190);
    g.fillStyle='#ffb547';g.fillRect(100,480,280,190);
    const {blobs}=await import('/chizu/core/blobs.mjs');
    const L=await import('/chizu/modules/ledger/data.mjs');
    const a=L.saveAcc(null,{type:'cash',title:'旅費',now:800,look:{art:4}});
    return {png:c.toDataURL().split(',')[1],id:a.id,existing:await blobs.keys()};
  });
  const form=p.locator('.le-card-form');
  const b=name=>form.getByRole('button',{name,exact:true});
  const option=form.getByRole('checkbox',{name:'只保留取景範圍',exact:true});
  const show=async()=>{
    await p.evaluate(async id=>{(await import('/chizu/modules/ledger/card-editor.mjs')).openCard(id);},id);
    await form.waitFor();
  };
  const prepare=async()=>{
    await show();
    const wait=p.waitForEvent('filechooser');
    await b('匯入照片').click();
    await (await wait).setFiles({name:'do-not-keep-source.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
    await form.locator('.le-card-preview img').waitFor();
    assert.equal(await option.isChecked(),false);
    await b('向右旋轉照片').click();
    await b('水平翻轉照片').click();
    await form.getByRole('slider',{name:'照片縮放'}).fill('250');
    await option.check();
    await form.getByText('儲存後無法再向外移動取景。',{exact:true}).waitFor();
    assert.deepEqual(await overflow(p),[]);
  };
  const files=()=>p.evaluate(async()=>await(await import('/chizu/core/blobs.mjs')).blobs.keys());
  await prepare();
  await b('取消').click();
  await form.waitFor({state:'hidden'});
  assert.deepEqual(await files(),existing);
  await prepare();
  await form.getByRole('tab',{name:'霧面'}).click();
  await b('儲存卡面').click();
  await form.waitFor({state:'hidden'});
  const saved=await p.evaluate(async id=>{
    const L=await import('/chizu/modules/ledger/data.mjs');
    const {blobs}=await import('/chizu/core/blobs.mjs');
    const account=L.accOf(id),{look}=account;
    const file=await blobs.get(look.img);
    const src=URL.createObjectURL(file.blob);
    try{
      const img=new Image();img.src=src;await img.decode();
      const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;
      const g=c.getContext('2d');g.drawImage(img,0,0);
      const pixels=g.getImageData(0,0,c.width,c.height).data;
      let red=0;
      for(let j=0;j<pixels.length;j+=4)if(pixels[j]>180&&pixels[j+1]<85&&pixels[j+2]<85)red++;
      const sample=x=>[...g.getImageData(Math.round(c.width*x),Math.round(c.height/2),1,1).data];
      return {size:[c.width,c.height],red,left:sample(.25),right:sample(.75),
        look,amount:L.balance(account),name:file.name,privacy:file.private};
    }finally{URL.revokeObjectURL(src);}
  },id);
  assert.deepEqual([saved.size,saved.red,saved.amount,saved.name,saved.privacy],[[1264,800],0,800,'錢包卡面.jpg',true]);
  assert.ok(saved.left[2]>190&&saved.left[0]<90);
  assert.ok(saved.right[0]>210&&saved.right[1]>135&&saved.right[2]<115);
  assert.deepEqual(saved.look,{img:saved.look.img,ratio:1.58,x:50,y:50,zoom:1,finish:'matte'});
  assert.deepEqual((await files()).filter(k=>!existing.includes(k)),[saved.look.img]);
  await show();
  await form.locator('.le-card-preview img').waitFor();
  assert.equal(await option.count(),0);
  await b('重設取景').click();
  assert.equal(await form.getByRole('slider',{name:'照片縮放'}).inputValue(),'100');
  await b('取消').click();
  assert.deepEqual(p.errors,[]);
  console.log('✓ 只留取景 · 旋轉、鏡像、取消、實存內容、重新開啟');
});
