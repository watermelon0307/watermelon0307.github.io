// Verify the signed-in side of the guest split against every declared tag.
// A missing script or an unexpected descriptor must not silently pass even
// if the desktop can open without that particular app.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {localBrowser} from '../check/browser-fixture.mjs'

const index=await readFile(new URL('../../index.html',import.meta.url),'utf8')
const blocks=Array.from(index.matchAll(/<template data-wos-launch>([\s\S]*?)<\/template>\s*<script>installWarmthTags\(\)<\/script>/g))
assert.ok(blocks.length>0)
const clean=s=>s.replace(/<!--[\s\S]*?-->/g,'')
const urls=source=>Array.from(clean(source).matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="(\.\/[^"]+)"/g),m=>m[1])
const expected=blocks.flatMap(([,s])=>urls(s))
assert.ok(expected.includes('./theme-studio/bootstrap.mjs'))
assert.ok(expected.some(name=>name.startsWith('./index.app.js?v=')))
assert.equal(expected.length,new Set(expected).size)
assert.deepEqual(urls(index).filter(x=>/\.(?:m?js|css)(?:$|\?)/.test(x)),expected)
const {page,browser,base,srv}=await localBrowser({width:390,height:844},[],{
  mobileTouch:true,
  // Even the earliest style must take effect before deferred scripts hand
  // control to the desktop. Throttle just the sheet, not the rest of boot.
  async serve(req,res,file) {
    if(file==='os/character-theme.css')await new Promise(resolve=>setTimeout(resolve,1700))
  },
})
const errors=[]
const sheets=expected.filter(link=>/\.css(?:\?|$)/.test(link))
const requested=new Map()
page.on('request',req=>{
  if(req.resourceType()!=='stylesheet'||req.frame()!==page.mainFrame())return
  requested.set(req.url(),(requested.get(req.url())||0)+1)
})
try {
  page.on('pageerror',e=>errors.push(e.name))
  await page.addInitScript(()=>{
    if(window!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_fixture',login:'test',nick:'測試'}))
    for(const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])localStorage.setItem(k,'1')
    const tags=()=>Array.from(document.querySelectorAll('script[src],link[rel=stylesheet]'),
      el=>el.getAttribute(el.localName==='link'?'href':'src'))
    addEventListener('DOMContentLoaded',async()=>{
      // DOMContentLoaded is allowed to reveal the inline cover while
      // styles are still downloading. All scripts must remain in order,
      // and neither the account nor desktop can open during that wait.
      const early={len:typeof window.YWLen?.get,hans:typeof window.YWHans?.conv,
        issuer:!!window.YowenID,root:!!window.WarmthOS};
      const active=()=>!!window.__yuwenLocal || !!window.WarmthOS?.homeReady ||
        !!document.querySelector('#root input,iframe');
      const pending=window.wosStylesReady;
      const unsafe=pending && active();
      if(pending)await pending;
      window.entrySnapshot={tags:tags(),early,unsafe:!!(unsafe || pending && active()),len:typeof window.YWLen?.get,hans:typeof window.YWHans?.conv,
        ready:Array.from(document.querySelectorAll('link[rel=stylesheet]')).filter(node=>node.sheet&&!node.disabled)
          .map(node=>node.getAttribute('href')),
        pending:document.querySelectorAll('link[data-wos-sheet]').length,issuer:!!window.YowenID,root:!!window.WarmthOS,
        templates:document.querySelectorAll('[data-wos-launch]').length,
        modules:document.querySelectorAll('script[type=module][src^="./index.app.js"]').length}
    },{once:true})
  })
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.WarmthOS?.visible&&WarmthOS.homeReady&&window.__yuwenLocal?.ok,
    null,{timeout:60000})
  const {tags,ready,...state}=await page.evaluate(()=>window.entrySnapshot)
  assert.deepEqual(state.early,{len:'function',hans:'function',issuer:true,root:true})
  assert.equal(state.unsafe,false)
  delete state.early
  delete state.unsafe
  assert.deepEqual(ready.filter(x=>sheets.includes(x)),sheets)
  for(const sheet of sheets)assert.equal(requested.get(new URL(sheet,base+'/').href),1,sheet)
  assert.deepEqual(state,{pending:0,len:'function',hans:'function',issuer:true,root:true,templates:0,modules:1})
  assert.deepEqual(tags.filter(x=>expected.includes(x)),expected)
  assert.deepEqual(errors,[])
  console.log('✓ signed-in page preserved',expected.length,'desktop resources in order, one module and no inert groups left')
}finally{
  await browser.close()
  srv.close()
}
