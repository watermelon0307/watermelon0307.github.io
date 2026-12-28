// Public built-in JSON only. Measure decoding separately from UI startup.
import {localBrowser} from './browser-fixture.mjs'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const source=await readFile(new URL('../../index.app.js',import.meta.url),'utf8')
const names=['angel','dates','dressup','health','home','jobs','life','neon-actions','netizens',
  'news','npcs','providers','reading','relationship-events','room3d','shop','shops',
  'sound','stocks','story','tuning','world-neon'].map(n=>n+'.json')
const {page,base,browser,srv}=await localBrowser()
const errors=[]
page.on('pageerror',e=>errors.push(e.name))
try {
  await page.addInitScript(()=>{
    if (window!==top) return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_resources',login:'test',nick:'小松'}))
    localStorage.setItem('warmth.ost','{"on":false}')
    for (const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1')
    sessionStorage.setItem('warmth.intro.session','1')
  })
  await page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',
    body:source+'\nwindow.localPayloads={read:Bn,home:OAA,room:wc,providers:qUA};'}))
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.WarmthOS?.homeReady&&window.__yuwenLocal?.ok&&window.localPayloads,null,{timeout:45000})
  const {times,rows,independent,shared}=await page.evaluate(names=>{
    const {read,home,room,providers}=localPayloads
    const expected=names.map(name=>read(name))
    const refs=expected.map((o,i)=>o===null||typeof o!=='object'||read(names[i])!==o)
    const shared=[home,room,providers].map((get,i)=>get()===get() &&
      JSON.stringify(get())===JSON.stringify(read(['home.json','room3d.json','providers.json'][i])))
    const times=[]
    for(let i=0;i<9;i++){
      const start=performance.now()
      const rows=names.map(name=>read(name))
      times.push(+(performance.now()-start).toFixed(2))
      if (JSON.stringify(rows)!==JSON.stringify(expected)) throw Error('inconsistent catalog read')
    }
    return {rows:expected,independent:refs.every(Boolean),shared,times}
  },names)
  assert.equal(independent,true)
  assert.deepEqual(shared,[true,true,true])
  if(process.env.BUILTINS_BASE){
    const {resolve}=await import('node:path')
    const old=await readFile(resolve(process.env.BUILTINS_BASE,'index.app.js'),'utf8')
    for(const [i,name] of names.entries()){
      const key=JSON.stringify('../data/'+name)+': '
      assert.ok(old.includes(key))
      const symbol=old.split(key)[1].match(/^[\w$]+/)[0]
      const token=symbol+' = "data:application/json;base64,'
      assert.ok(old.includes(token))
      const oldText=Buffer.from(old.split(token)[1].split('"')[0],'base64').toString('utf8')
      assert.deepEqual(rows[i],JSON.parse(oldText),name)
    }
  }
  assert.deepEqual(errors,[])
  console.log('✓',rows.length,'local documents, independent reads, identical cached views. Decode times in ms',JSON.stringify(times))
} finally {await browser.close();srv.close()}
