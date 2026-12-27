import assert from 'node:assert/strict';
import {withBrowser,overflow} from './browser.mjs';

await withBrowser(async({open})=>{
  const p=await open({path:'/chizu/money.html#/ledger/books',size:'small'});
  p.setDefaultTimeout(60000);
  const button=(name,root=p)=>root.getByRole('button',{name,exact:true}).first();
  const studio=p.locator('.le-jacket-studio'),count=()=>p.evaluate(async()=>(await(await import('/chizu/core/blobs.mjs')).blobs.keys()).length);
  await button('開個人帳本').click();
  const kind=p.getByRole('tablist',{name:'帳本類型'});
  assert.equal(await kind.getByRole('tab',{name:'個人帳本'}).getAttribute('aria-selected'),'true');
  await kind.getByRole('tab',{name:'共同帳本'}).click();
  await p.getByRole('textbox',{name:'我的名字'}).fill('共同甲');
  await p.getByRole('textbox',{name:'第 1 個人'}).fill('共同乙');
  await kind.getByRole('tab',{name:'個人帳本'}).click();
  await button('旅行').click();
  const file=await p.evaluate(()=>{
    const c=document.createElement('canvas');c.width=480;c.height=810;
    const g=c.getContext('2d');g.fillStyle='#b3e1cc';g.fillRect(0,0,c.width,c.height);
    return c.toDataURL().split(',')[1];
  });
  const change=async()=>{
    await button('設計封面').click();
    const wait=p.waitForEvent('filechooser');
    await button('匯入照片',studio).click();
    await (await wait).setFiles({name:'私人照片.png',mimeType:'image/png',buffer:Buffer.from(file,'base64')});
    await studio.locator('.le-bound img').waitFor();
    const scale=studio.getByRole('slider',{name:'照片縮放'});
    await scale.press('End');
    await button('薄荷茶',studio).click();
    assert.deepEqual(await overflow(p),[]);
  };
  await change();await p.keyboard.press('Escape');await studio.waitFor({state:'detached'});
  assert.equal(await count(),0);
  await change();await button('套用封面',studio).click();
  await button('更換封面').waitFor();
  assert.equal(await count(),0);
  await button('開始記').click();
  const cover=p.locator('.le-swatch .le-bound-book img');
  await cover.waitFor();assert.equal(await count(),1);
  assert.match(await p.locator('.le-bound-book').innerText(),/旅行帳本/);
  const c=await p.evaluate(async()=>{
    const [S,B,Z,X]=await Promise.all(['core/store','core/blobs','modules/ledger/safe','modules/ledger/book-exchange'].map(k=>import('/chizu/'+k+'.mjs')));
    const b=S.store.all('lbook')[0],look=b.jacket.look,pic=await B.blobs.get(look.img);
    const backup=await Z.openAll(await Z.sealAll('cover-test',{photos:true}),'cover-test');
    S.store.update(b.id,{solo:false,members:[...b.members,{id:'friend',name:'小川'}]});
    const shared=X.packBook(b.id,'view','friend');
    return {solo:b.solo,names:b.members.map(m=>m.name),theme:b.jacket.paper,zoom:look.zoom,file:pic.name,private:pic.private,mime:pic.mime,
      backed:backup.files.length===1&&backup.files[0].id===look.img,shared:JSON.stringify(shared)};
  });
  assert.equal(c.solo,true);assert.deepEqual(c.names,['我']);
  assert.equal(c.theme,'mint');assert.equal(c.zoom,4);
  assert.equal(c.file,'帳本封面.jpg');assert.equal(c.private,true);assert.equal(c.mime,'image/jpeg');
  assert.equal(c.backed,true);assert.doesNotMatch(c.shared,/jacket|blob_|私人照片/);
  await p.evaluate(()=>{location.hash='#/ledger/books';});
  await p.locator('.le-books .le-bound img').waitFor();
  assert.equal(await p.locator('.le-cheese .le-books').count(),1);
  await p.reload();await p.locator('.le-books .le-bound img').waitFor();
  assert.deepEqual(await overflow(p),[]);
  await p.evaluate(async()=>{
    const {store}=await import('/chizu/core/store.mjs');
    store.create('lbook',{title:'週末散步',members:[{id:'a',name:'自己'}],me:'a',solo:true,currency:'CNY',
      jacket:{paper:'lake',shape:'frame',look:{art:5}}});
  });
  const shelf=p.locator('.le-books');
  await button('改用清單').click();
  await p.locator('.le-books.is-list').waitFor();
  await p.getByRole('tab',{name:'個人',exact:true}).click();
  assert.match(await shelf.innerText(),/週末散步/);
  assert.doesNotMatch(await shelf.innerText(),/旅行帳本|CN¥/);
  await p.getByRole('tab',{name:'全部',exact:true}).click();
  await p.getByPlaceholder('找帳本、幣別或成員').fill('小川');
  assert.match(await shelf.innerText(),/旅行帳本/);
  assert.doesNotMatch(await shelf.innerText(),/週末散步/);
  await button('顯示封面').click();await shelf.locator('.le-bound img').waitFor();
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
  console.log('帳本封面取景、取消、重載、獨立主題、加密備份與交換範圍通過');
});
