// Only published catalog data and isolated browser profiles. No model calls.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {encodeRoles,ywRoleJSON} from './archive-codec.mjs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {readLibrary,storeLibrary} from './library.mjs'
import {localBrowser} from '../check/browser-fixture.mjs'

const source=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8')
const packed=readLibrary(source)
assert.equal(packed.encoding,'gzip')
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
assert.equal(storeLibrary(source,packed,packed.bytes),source)
const row='[{"id":"sample","name":"本機 • 테스트"}]'
const legacy='const $x = "data:application/json;base64,'+Buffer.from(row).toString('base64')+'"; const files={"../data/official-characters.json":$x}'
const upgraded=storeLibrary(legacy,readLibrary(legacy),row)
assert.throws(()=>readLibrary(source.replace(/const ywRoleArchiveHash="[0-9a-f]{64}"/,'const ywRoleArchiveHash="'+'0'.repeat(64)+'"')),/fingerprint/)
assert.equal(readLibrary(upgraded).bytes.toString(),row)
assert.equal(readLibrary(upgraded).encoding,'gzip')
assert.equal(readLibrary(storeLibrary(upgraded,readLibrary(upgraded),row.replace('sample','changed'))).cards[0].id,'changed')
assert.throws(()=>storeLibrary(legacy,packed,row))
assert.throws(()=>readLibrary(legacy.replace('base64,','base64,#')))
const truncated=gzipSync(row).subarray(0,-5).toString('base64')
assert.throws(()=>readLibrary(upgraded.replace(/gzip;base64,[^"]+/,()=> 'gzip;base64,'+truncated)))
// Shipping the same reader in the client and in catalog jobs is part of
// the file format. A legacy tool/client pair must never receive a WRP file.
assert.ok(source.includes(ywRoleJSON.toString()),'Embedded role decoder drift')
const multilingual='繁體與简体／かな／한글／e\u0301／👩🏽‍🎨／🙂'
for(const count of [257,4500,7800]){
  const chars=Array.from({length:count},(_,i)=>String.fromCharCode(0x4e00+i)).join('')
  const item={name:multilingual,info:chars.repeat(5)}
  const value='[\n '+JSON.stringify(item)+', '+JSON.stringify(item)+'\n]\n'
  const plain=Buffer.from(value)
  const code=encodeRoles(plain)
  assert.ok(code.length<plain.length)
  assert.deepEqual([...code.subarray(0,4)],[87,82,80,1])
  const shifted=Buffer.concat([Buffer.alloc(5),code,Buffer.alloc(3)]).subarray(5,5+code.length)
  assert.equal(ywRoleJSON(shifted),value)
  assert.equal(ywRoleJSON(plain),value)
  const changed=storeLibrary(upgraded,readLibrary(upgraded),plain)
  assert.ok(readLibrary(changed).bytes.equals(plain))
  assert.ok(gunzipSync(Buffer.from(readLibrary(changed).url.split(',')[1],'base64')).equals(plain))
  assert.throws(()=>ywRoleJSON(code.slice(0,3)),/Invalid role/)
  assert.throws(()=>ywRoleJSON(code.slice(0,-1)),/Invalid role/)
  assert.throws(()=>ywRoleJSON(Buffer.concat([code,Buffer.of(0)])),/Invalid role/)
  for(const [at,n] of [[3,2],[5,1],[7,255],[11,255],[code.length-1,255]]){
    const broken=code.slice()
    broken[at]=n
    if(at===code.length-1)broken[at-1]=255
    assert.throws(()=>ywRoleJSON(broken),/Invalid role/)
  }
}
// Preserve any UTF-8 BOM in earlier catalogs byte-for-byte.
const withMark=Buffer.from('\ufeff'+JSON.stringify([{name:multilingual.repeat(512)}]))
assert.equal(encodeRoles(withMark),withMark)
assert.ok(readLibrary(storeLibrary(source,packed,withMark)).bytes.equals(withMark))
assert.throws(()=>encodeRoles(Buffer.of(0xff)))
console.log('PASS legacy and dictionary interchange, non-BMP text, duplicate rows and corrupt archives')
const hash=digest(JSON.stringify(packed.cards))
console.log('PASS deterministic repack, legacy migration, malformed input,',packed.cards.length,'roles')
async function run(mode) {
  const damaged=mode==='corrupt'||mode==='different'
  let badLoads=damaged?2:0
  const {page,base,browser,srv}=await localBrowser(undefined,[],{serve(req,res,path){
    if (path!=='index.app.js')return false
    if (req.url.includes('recover-roles')){
      if(mode!=='different')return false
      res.writeHead(200,{'content-type':'text/javascript','cache-control':'no-store'})
      res.end(upgraded.replace('$x','ZdA')+';window.__ranDownload=true;')
      return true
    }
    if (!badLoads)return false
    badLoads--

    res.writeHead(200,{'content-type':'text/javascript','cache-control':'no-store','x-qa':'bad'})
    res.end(source.replace(packed.url,'data:application/gzip;base64,'+truncated))
    return true
  }})
  const errors=[],files=[],repairs=[]
  page.on('pageerror',e=>errors.push(e.name))
  page.on('request',r=>{
    const url=new URL(r.url())
    if(url.origin===base&&url.searchParams.has('recover-roles'))repairs.push(r)
    if(url.origin===base&&url.pathname==='/vendor/fflate/fflate.umd.js')files.push(url.pathname)
  })
  await page.addInitScript(fallback=>{
    if(window!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {}},set(){}})
    if(fallback){
      Object.defineProperty(window,'DecompressionStream',{value:undefined,configurable:true})
      Object.defineProperty(Uint8Array,'fromBase64',{value:undefined,configurable:true})
    }
    sessionStorage.setItem('warmth.intro.session','1')
    if(!localStorage.getItem('yowen_session')){
      const items={'warmth.beta.welcome.v1':1,'warmth.intro.v2':1,'warmth.intro.seen':1,
        'warmth.guide.offer.v1':1,'warmth.create.auto':'off','warmth.localDraft.42':'未送出的訊息',
        yowen_supabase_auth_v1:JSON.stringify({refresh_token:'local-fixture',user:{id:'u_test'}}),
        yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})}
      for(const [k,v] of Object.entries(items))localStorage.setItem(k,v)
    }
  },mode==='fallback')
  const url=base+'/index.html?from=intro'
  try {
    if(damaged) {
      // Valid JS, invalid archive. A blank library must never be treated as a new save.
      await page.goto(url,{waitUntil:'domcontentloaded'})
      await page.waitForFunction(()=>document.getElementById('boot')?.dataset.startupFailed==='yes')
      const failed=await page.evaluate(()=>[document.getElementById('boot')?.dataset.startupStage,
        document.querySelector('#boot [role=alert]')?.textContent,!!window.YWVecMemApp])
      assert.equal(failed[0],'library')
      assert.match(failed[1],/角色庫/)
      assert.equal(failed[2],false)
      await Promise.all([page.waitForEvent('domcontentloaded'),page.locator('#wos-stuck button.go').click()])
    }else await page.goto(url,{waitUntil:'domcontentloaded'})
    if(mode==='different') {
      await page.waitForFunction(()=>document.getElementById('boot')?.dataset.startupFailed==='yes')
      assert.equal(repairs.length,1)
      assert.deepEqual(await page.evaluate(()=>[!!window.__ranDownload,!!window.YWVecMemApp,localStorage.getItem('warmth.localDraft.42')]),[false,false,'未送出的訊息'])
      assert.deepEqual(errors,[])
      console.log('PASS refused another release without running its source or writing to a profile')
      return
    }
    await page.waitForFunction(()=>window.WarmthOS?.homeReady&&window.__yuwenLocal?.ok&&window.YWVecMemApp?.db,null,{timeout:40000})
    const data=await page.evaluate(async()=>{
      const rows=window.YWVecMemApp.data.officials
      const raw=new TextEncoder().encode(JSON.stringify(rows))
      return {digest:[...new Uint8Array(await crypto.subtle.digest('SHA-256',raw))]
        .map(n=>n.toString(16).padStart(2,'0')).join(''),count:rows.length,
        draft:localStorage.getItem('warmth.localDraft.42'),fallback:typeof window.fflate?.gunzipSync==='function'}
    })
    assert.equal(data.count,packed.cards.length)
    assert.equal(data.digest,hash)
    assert.equal(data.draft,'未送出的訊息')
    if(mode==='fallback') {assert.ok(data.fallback);assert.equal(files.length,1)}
    if(mode==='native'&&await page.evaluate(()=>typeof DecompressionStream==='function'))assert.equal(files.length,0)
    assert.equal(repairs.length,mode==='corrupt'?1:0)
    for (const request of repairs) {
      assert.equal(request.resourceType(),'fetch')
      const h=await request.allHeaders()
      assert.ok(!h.authorization&&!h.cookie&&!h.referer)
    }
    assert.deepEqual(errors,[])
    console.log('PASS',mode,data.count,'identical boot records, fallback downloads',files.length)
  }finally{await browser.close();srv.close()}
}
for (const mode of ['native','fallback','corrupt','different']) await run(mode)
