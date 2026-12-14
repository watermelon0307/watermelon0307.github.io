// 相簿素材快捷選單
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const types = {".webp":"image/webp",'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.wasm':'application/wasm','.json':'application/json'};
const srv = createServer(async (req, res) => {
  const path = resolve(root, '.' + new URL(req.url,'http://localhost').pathname);
  if (!path.startsWith(root)) return res.writeHead(403).end();
  try {
    const data = await readFile(path);
    res.writeHead(200, {'content-type':types[extname(path)] || 'application/octet-stream'}).end(data);
  } catch { res.writeHead(404).end(); }
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--autoplay-policy=no-user-gesture-required']});
await new Promise(ok => srv.listen(0,'127.0.0.1',ok));
try {
  const base = 'http://127.0.0.1:' + srv.address().port;
  const page = await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
  page.setDefaultTimeout(5500)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(base+'/os/Album.html')
  const {id,bytes}=await page.evaluate(async()=>{
    const db=window.WarmthAlbum
    await db.all()
    const album=await db.mkAlbum('春日')
    const canvas=document.createElement('canvas')
    const png=()=>new Promise(resolve=>canvas.toBlob(resolve))
    const p=await db.add(await png(),{albums:[album.id],name:'spring.png'})
    album.cover=p.id
    await db.saveAlbums([album])
    canvas.width=42
    return {id:p.id,bytes:[...new Uint8Array(await (await png()).arrayBuffer())]}
  })
  const tile=page.locator('.th[data-id="'+id+'"]:visible').first()
  const menu=page.locator('.warmth-context')
  await tile.press('Shift+F10')
  await menu.getByText('查看引用').click()
  await page.getByText(/春日（封面）/).waitFor()
  await page.locator('.sheet.on button').click()
  const open=()=>tile.dispatchEvent('contextmenu')
  const replace=async()=>{
    await open()
    const chooser=page.waitForEvent('filechooser')
    await menu.getByText('替換').click()
    await (await chooser).setFiles({name:'next.png',mimeType:'image/png',buffer:Buffer.from(bytes)})
  }
  await replace()
  await page.locator('.sheet.on [data-x="0"]').click()
  assert.equal(await page.evaluate(id=>!!WarmthAlbum.byId(id).edited,id),false)
  await replace()
  await page.locator('.sheet.on [data-x="1"]').click()
  await page.waitForFunction(id=>WarmthAlbum.byId(id).edited===1,id)
  await page.reload()
  await tile.waitFor()
  assert.deepEqual(await page.evaluate(async id=>{
    const db=WarmthAlbum, a=(await db.albums())[0], p=db.byId(id)
    const width=async()=> (await db.loadImg(await db.fullBlob(id))).im.naturalWidth
    const w=await width()
    let rejected=false
    try {await db.replaceImage(id,await db.fullBlob(id),p.mt-1)} catch {rejected=true}
    return [a.cover===id,p.albums.includes(a.id),w,rejected]
  },id),[true,true,42,true])
  await open()
  const download=page.waitForEvent('download')
  await menu.getByText('匯出').click()
  assert.deepEqual(await readFile(await (await download).path()),Buffer.from(bytes))
  await open()
  await menu.getByText('預覽').click()
  await page.locator('.vw').waitFor()
  assert.equal(await page.evaluate(async id=>{
    await WarmthAlbum.revert(id)
    return (await WarmthAlbum.loadImg(await WarmthAlbum.fullBlob(id))).im.naturalWidth
  },id),300)
  await page.reload()
  await tile.waitFor()
  await open()
  await menu.getByText('多選').click()
  assert.equal(await page.evaluate(id=>AL.S.sel.ids.has(id),id),true)
  assert.deepEqual(errors,[])
  console.log('✓ multi-select, references, cancel, replace, reload, stale write, export, preview, restore')
}finally{await browser.close();srv.close()}
