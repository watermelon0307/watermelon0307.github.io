// 相簿素材快捷選單
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,context,page,base,srv}=await localBrowser({width:390,height:844},
  ['--autoplay-policy=no-user-gesture-required'],{desktopWebKit:true});
try {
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
  await open()
  await menu.getByText('加入珍藏').click()
  await page.waitForFunction(()=>WarmthFavorites.count()===1)
  const saved=await page.evaluate(()=>WarmthFavorites.list()[0])
  assert.equal(saved.photoId,id)
  assert.doesNotMatch(JSON.stringify(saved),/spring.png|data:image|blob:/)
  const archive=await page.context().newPage()
  archive.setDefaultTimeout(6000)
  archive.on('pageerror',e=>errors.push(e.message))
  await archive.goto(base+'/os/Favorites.html')
  await archive.evaluate(()=>WarmthFavorites.add({text:'一般訊息'}))
  await archive.click('#ar-open')
  await archive.click('#ar-views [data-view=album]')
  assert.equal(await archive.locator('#ar-list article').count(),1)
  const thumb=archive.locator('.ar-photo img')
  await thumb.waitFor()
  const landscape=wide=>archive.waitForFunction(wide=>{
    const img=document.querySelector('.ar-photo img')
    return img?.naturalWidth && (img.naturalWidth>img.naturalHeight)===wide
  },wide)
  await landscape(true)
  const replace=async()=>{
    await page.bringToFront()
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
  await landscape(false)
  await page.evaluate(id=>WarmthAlbum.patch(id,p=>p.priv=true),id)
  await thumb.waitFor({state:'detached'})
  await archive.getByText('圖片暫時無法顯示').waitFor()
  await page.evaluate(async id=>{
    await WarmthAlbum.setLock('621847')
    await WarmthAlbum.patch(id,p=>p.priv=false)
  },id)
  await landscape(false)
  await page.evaluate(id=>WarmthAlbum.trash([id]),id)
  await thumb.waitFor({state:'detached'})
  await page.evaluate(id=>WarmthAlbum.restore([id]),id)
  await landscape(false)
  await archive.close()
  await page.bringToFront()
  console.log('✓ archive reference, album filter, replacement, private, trash and restore')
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
  const [download]=await Promise.all([page.waitForEvent('download'),menu.getByText('匯出').click()])
  assert.deepEqual(await readFile(await download.path()),Buffer.from(bytes))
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
