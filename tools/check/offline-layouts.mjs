// Optional chat layouts that are already in the previous cache. An
// unrelated, untouched image must not be requested during an upgrade.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'

const root=new URL('../../os/chat-styles/',import.meta.url)
const dir='os/chat-styles/'
const looks=['curtain','snow','street','grove','chapel','custard','pocket','soda']
const sheets=['chapel','curtain','custard','grove','pocket','scene','snow','soda','street']
const sample=['img/curtain-day-p.webp','img/chapel-night-w.webp']
const other='img/grove-night-b.webp'
export const edited=dir+'pocket.css'
export const required=sheets.map(key=>dir+key+'.css')

// Keep the old file valid CSS. Its bytes do not belong to the new release.
export function previous(path,body) {
  return path===edited?Buffer.concat([body,Buffer.from('\n/* prior layout */')]):body
}
export async function prepare(page){
  const names=sample.map(p=>'/'+dir+p)
  await page.evaluate(files=>Promise.all(files.map(async path=>{
    const node=new Image()
    node.src=path
    await node.decode()
    if(!node.naturalWidth)throw Error('image not decoded')
  })),names)
  await page.waitForFunction(async paths=>{
    for(const path of paths)if(!(await caches.match(path))?.ok)return false
    return true
  },names,{timeout:25000})
  assert(!await page.evaluate(async path=>!!(await caches.match(path)),'/'+dir+other))
}
export async function verify(frame,current){
  const result=await frame.evaluate(async({dir,looks,sample,other})=>{
    const start=WCS.get(),before=document.documentElement.dataset.chatStyle,loaded=[]
    for(const id of looks){
      if(!await WCS.need(id)||!WCS.set(id))continue
      loaded.push([id,WCS.get(),document.documentElement.dataset.chatStyle])
    }
    const links=[...document.querySelectorAll('link[data-wcs]')].filter(n=>n.sheet?.cssRules?.length)
    const images=await Promise.all(sample.map(async file=>{
      const img=new Image()
      img.src='/'+dir+file
      await img.decode()
      return img.naturalWidth
    }))
    const hashes={}
    for(const file of [...links.map(n=>n.dataset.wcs+'.css'),...sample]){
      const hit=await caches.match('/'+dir+file)
      if(!hit?.ok)throw Error('missing offline layout asset '+file)
      const bytes=await crypto.subtle.digest('SHA-256',await hit.arrayBuffer())
      hashes[file]=[...new Uint8Array(bytes)].map(v=>v.toString(16).padStart(2,'0')).join('')
    }
    const unseen=!!await caches.match('/'+dir+other)
    return {online:navigator.onLine,start,before,loaded,images,sheets:links.map(n=>n.dataset.wcs).sort(),hashes,unseen}
  },{dir,looks,sample,other})
  assert.equal(result.online,false)
  assert.deepEqual(result.loaded,looks.map(id=>[id,id,id]))
  assert.deepEqual(result.sheets,sheets)
  assert(result.images.every(width=>width>0))
  assert.equal(result.unseen,false)
  if(current){
    assert.deepEqual([result.start,result.before],['soda','soda'])
    for(const [file,digest] of Object.entries(result.hashes)){
      assert.equal(digest,createHash('sha256').update(await readFile(new URL(file,root))).digest('hex'),file)
    }
  }
}
export function requests(rows){
  const updates=rows.filter(({name})=>name.startsWith(dir))
  assert.deepEqual(updates.map(x=>[x.name,x.status]),[[edited,200]])
  return updates
}
