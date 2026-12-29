import assert from 'node:assert/strict';
import { withBrowser, overflow } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const p = await open({ path: '/chizu/#/chat', size:'phone', reduced:true });
  p.setDefaultTimeout(30000);
  const ready = () => p.locator('html[data-ready]').waitFor({state:'attached'});
  const btn = name => p.getByRole('button',{name,exact:true}).first();
  const input = p.locator('.ch-in textarea'), preview = p.locator('.ch-th img');
  const files = () => p.evaluate(async () => {
    const {blobs} = await import('./core/blobs.mjs');
    return (await blobs.all()).map(r => [r.name,r.private,r.mime]);
  });
  const chatCount = () => p.evaluate(async () => (await import('./core/store.mjs')).store.count('chat'));
  await ready();
  const png = await p.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 21; canvas.height = 14;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ecb72d'; ctx.fillRect(1,1,19,12);
    return canvas.toDataURL().split(',')[1];
  });
  const image = { name:'週末照片.png', mimeType:'image/png', buffer:Buffer.from(png,'base64') };
  const add = async () => {
    await btn('附上東西').click();
    const [picker] = await Promise.all([p.waitForEvent('filechooser'),p.getByRole('menuitem',{name:'圖片',exact:true}).click()]);
    await picker.setFiles(image);
    await preview.waitFor();
    await p.waitForFunction(()=>document.querySelector('.ch-th img')?.naturalWidth===21);
  };
  await add();
  await btn('移除圖片').click();
  await preview.waitFor({state:'detached'});
  assert.deepEqual(await files(),[]);
  await input.fill('旅行照片');
  await add();
  assert.deepEqual(await files(),[]);
  await btn('開新對話').click();
  assert.equal(await preview.count(),0);
  await btn('之前的對話').click();
  await p.locator('.ch-record').filter({hasText:'旅行照片'}).locator('button').first().click();
  await preview.waitFor();
  assert.equal(await input.inputValue(),'旅行照片');
  assert.deepEqual(await files(),[]);
  console.log('✓ 移除圖片不留檔，切換對話後能找回本頁尚未送出的預覽');

  await p.evaluate(async()=>{
    const {blobs}=await import('./core/blobs.mjs');
    const orig=blobs.addPrivate, remove=blobs.remove;
    blobs.remove=async (...args)=>{
      blobs.remove=remove;
      await remove(...args);
      window.removedPicture=true;
    };
    blobs.addPrivate = async (...args) => {
      blobs.addPrivate=orig;
      await orig(...args);
      await new Promise(done=>{window.releasePicture=done;});
    };
  });
  await btn('送出').click();
  await p.waitForFunction(()=>!!window.releasePicture);
  await btn('開新對話').click();
  await p.evaluate(()=>window.releasePicture());
  await p.waitForFunction(()=>window.removedPicture===true);
  assert.deepEqual(await files(),[]);
  assert.equal(await chatCount(),0);
  await btn('之前的對話').click();
  await p.locator('.ch-record').filter({hasText:'旅行照片'}).locator('button').first().click();
  await preview.waitFor();
  await btn('送出').evaluate(b=>{b.click();b.click();});
  await p.locator('.ch-u .ch-imgs img').waitFor();
  await p.locator('.ch-f [aria-label="送出"]').waitFor();
  assert.deepEqual(await files(),[['對話圖片',true,'image/png']]);
  assert.equal(await chatCount(),1);
  assert.equal(await input.inputValue(),'');
  await p.evaluate(async()=> (await import('./core/store.mjs')).flush());
  await p.reload(); await ready();
  await p.waitForFunction(()=>document.querySelector('.ch-imgs img')?.naturalWidth===21);
  assert.equal(await p.locator('.ch-u').count(),1);
  assert.equal(await input.inputValue(),'');
  console.log('✓ 圖片送出途中切換對話會撤回暫存，重複點擊只建立一份私有圖片，重新開啟可讀');

  await input.fill('待補充');
  await p.locator('.ch-u').getByRole('button',{name:'圖片取字'}).click();
  const photo=p.locator('.is-photo-text');
  await p.waitForFunction(()=>document.querySelector('.ch-photo-original img')?.naturalWidth===21);
  await photo.locator('textarea').fill('週末出遊');
  await photo.getByRole('button',{name:'放入輸入列'}).click();
  await photo.waitFor({state:'detached'});
  assert.equal(await input.inputValue(),'待補充\n週末出遊');
  assert.equal(await p.locator('.ch-u .ch-imgs img').count(),1);
  assert.equal(await p.locator('.ch-u p').innerText(),'旅行照片');
  assert.equal(await p.locator('.ch-u').count(),1);
  assert.equal(await preview.count(),0);
  assert.deepEqual(await files(),[['對話圖片',true,'image/png']]);
  console.log('✓ 已送出的照片可補取文字，只會接在現有草稿後方，原圖和訊息保持不變');

  // 快速建立附上文件，讀得出內容才交給芝芝。原始檔不會留在一般檔案庫。
  await btn('開新對話').click();
  await p.evaluate(async()=>{(await import('./shell/capture.mjs')).openCapture();});
  const cap = p.locator('.sh-cap');
  const [picker] = await Promise.all([p.waitForEvent('filechooser'),cap.locator('[aria-label="檔案"]').first().click()]);
  await picker.setFiles({name:'旅行物品.txt', mimeType:'text/plain',buffer:Buffer.from('小熊吊飾和兩張明信片')});
  await cap.locator('textarea').fill('整理旅行紀錄');
  await cap.getByRole('radio',{name:'芝芝',exact:true}).click();
  await cap.getByRole('button',{name:'交給芝芝'}).click();
  await cap.waitFor({state:'detached'});
  await p.locator('.ch-u').filter({hasText:'旅行物品.txt'}).waitFor();
  const sent = await p.evaluate(async()=>{
    const s=(await import('./modules/chat/session.mjs')).session();
    return s.messages.peek()[0]?.files?.map(f=>[f.name,f.text]);
  });
  assert.deepEqual(sent,[['旅行物品.txt','小熊吊飾和兩張明信片']]);
  assert.deepEqual(await files(),[['對話圖片',true,'image/png']]);
  assert.deepEqual(await overflow(p),[]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 快速建立可把所選文件內容交給芝芝，不留下額外副本');
});
