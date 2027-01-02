import { readFileSync, existsSync, mkdirSync, createReadStream, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname,resolve,join,sep } from 'node:path'
import assert from 'node:assert/strict'
import { chromium,webkit } from 'playwright'
// The offline room must use the current avatar, bubbles and composer.
import './build-first-chat.mjs'
const browserName=process.env.FIRST_BROWSER||'chromium'
const ROOT=resolve('.')
const dir=process.env.TUT_SHOTS||''
if(dir)mkdirSync(dir,{recursive:true})
const MIME={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.html':'text/html','.woff2':'font/woff2','.wasm':'application/wasm'}
const server=createServer((req,res)=>{
  let path
  try{path=decodeURIComponent(new URL(req.url,'http://localhost/').pathname)}catch{return res.writeHead(400).end()}
  let f=resolve(ROOT,'.'+path)
  if(f!==ROOT&&!f.startsWith(ROOT+sep))return res.writeHead(403).end()
  if(!existsSync(f))return res.writeHead(404).end()
  if(statSync(f).isDirectory())f=join(f,'index.html')
  if(!existsSync(f)||!statSync(f).isFile())return res.writeHead(404).end()
  res.writeHead(200,{'content-type':MIME[extname(f)]||'application/octet-stream','content-length':statSync(f).size})
  if(req.method==='HEAD')res.end()
  else createReadStream(f).pipe(res)
})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const base='http://127.0.0.1:'+server.address().port
const browser=await ({chromium,webkit})[browserName].launch({headless:true})
const intro=JSON.parse(readFileSync('os/first-chat.json','utf8'))
async function boot(width=390,height=844,locale='zh-Hant',direct=false,reduce=false,dark=false){
  const ctx=await browser.newContext({viewport:{width,height},locale,hasTouch:width<1000||process.env.FIRST_TOUCH==='1',serviceWorkers:'block',colorScheme:dark?'dark':'light',reducedMotion:reduce?'reduce':'no-preference'})
  const errors=[],requests=[]
  await ctx.route('**/*',r=>{const u=r.request().url();if(!u.startsWith(base+'/'))return r.abort();return r.continue()})
  const p=await ctx.newPage()
  p.setDefaultTimeout(10000)
  p.on('pageerror',e=>{errors.push(e.message);console.log('PAGEERR',e.message.substring(0,254))})
  p.on('request',r=>{if(r.frame().url().includes('FirstChat'))requests.push([r.method(),r.url().split('/').pop().slice(0,110)])})
  if(process.env.LESSON_FIT_TEST==='legacy')await p.addInitScript(()=>{
    const supports=CSS.supports.bind(CSS)
    CSS.supports=(...args)=>args[0]==='field-sizing'?false:supports(...args)
    if(!location.pathname.endsWith('/FirstChat.dc.html'))return
    document.addEventListener('DOMContentLoaded',()=>{
      const fixed=document.createElement('style')
      fixed.textContent='[data-wos-root="FirstChat"] textarea#draft {field-sizing:fixed!important}'
      document.head.append(fixed)
    },{once:true})
  })
  const account=process.env.FIRST_MODE==='account'
  const deliveries=[]
  if(account){
    // Exercise the signed-in chat subscriber against local-only fixtures.
    // The real chat after the lesson is a positive control for this test.
    await p.route('**/yowen-supabase.js*',r=>r.fulfill({contentType:'application/javascript',body:`
      window.YowenSupabaseAuth={create:()=>({
        restore:async()=>JSON.parse(localStorage.getItem('yowen_session')),
        subscribe:async()=>{},accessToken:async()=>'local-fixture'
      })}
    `}))
    await p.route(base+'/functions/v1/**',r=>{
      const path=new URL(r.request().url()).pathname
      if(path==='/functions/v1/llm/chat/sync'){
        const {items}=r.request().postDataJSON()
        deliveries.push(...items)
        return r.fulfill({json:{ok:true,n:items.length}})
      }
      if(path==='/functions/v1/llm/gifts')return r.fulfill({json:{list:[]}})
      return r.fulfill({status:404,json:{error:'offline test'}})
    })
  }
  await p.addInitScript(({locale,dark,account,base})=>{
    try{
      if(window.top===window){
        const ls={'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.create.auto':'off','warmth.guide.offer.v1':location.search.includes('first')?'':'1','warmth.beta.welcome.v1':'1','warmth.lang':locale,
          yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})}
        if(account)ls.yowen_supabase_auth_v1=JSON.stringify({user:{id:'u_test'},access_token:'local-fixture'})
        if(dark)ls['warmth.ui.tone']='night'
        if(!sessionStorage.getItem('__seeded')){
          for(const k in ls)localStorage.setItem(k,ls[k])
          sessionStorage.setItem('__seeded','1')
        }
        sessionStorage.setItem('warmth.intro.session','1')
      }
      const config=account?{provider:'supabase',supabaseUrl:base,chatMonitorNotice:true}:{}
      Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return config},set(){},configurable:false})
    }catch{}
  },{locale,dark,account,base})
  await p.goto(base+(direct?'/os/FirstChat.dc.html':'/index.html?from=intro'+(process.env.FIRST_OFFER?'&first':'')),{waitUntil:'domcontentloaded'})
  if(!direct)await p.waitForFunction(()=>window.__yuwenLocal&&window.WarmthOS&&window.YWTutorial&&WarmthOS.current==='Home',null,{timeout:50000})
  return {ctx,p,errors,requests,account,deliveries}
}
async function shot(p,name){
  if(dir)await p.screenshot({path:join(dir,name+'.png')})
}
async function getFrame(p,name){
  await p.waitForFunction(n=>WarmthOS.current===n,name)
  const f=await p.locator('.wos-win.top iframe').first().elementHandle()
  const fr=await f.contentFrame()
  await fr.waitForFunction(n=>window.WOS?.page===n,name)
  return fr
}
async function launch(p,restart=false){
  assert.ok(await p.evaluate(restart=>YWTutorial.startChat({restart}),restart))
  const fr=await getFrame(p,'FirstChat')
  await fr.locator('.cr-send,.fc-start').first().waitFor()
  return fr
}

const KEY='warmth.local.first-chat'
async function protectedState(p){
  return p.evaluate(async()=>{
    const result={}
    for (const k of ['warmth.coins','warmth.coinlog','warmth.tutorial','warmth.memories'])result[k]=localStorage.getItem(k)
    result.draft=sessionStorage.getItem('warmth.localDraft.chat')
    const read=async path=>{
      const r=await fetch(path)
      if(!r.ok)throw Error(path+' '+r.status)
      return r.json()
    }
    result.roles=await read('/api/characters')
    result.rooms=await read('/api/conversations')
    return result
  })
}
async function checkpoint(p){
  return p.evaluate(key=>JSON.parse(localStorage.getItem(key)||'null'),KEY)
}
async function layout(f,tag){
  const result=await f.evaluate(()=>{
    const root=document.querySelector('[data-wos-root="FirstChat"]')
    const row=root.getBoundingClientRect(),bad=[]
    if(root.scrollWidth>root.clientWidth+2)bad.push('root')
    const list=document.getElementById('msglist')
    if(list.scrollWidth>list.clientWidth+2)bad.push('list')
    for(const target of root.querySelectorAll('button,.cr-input,.xp-bub,.fc-card')){
      if(!target.offsetWidth)continue
      const r=target.getBoundingClientRect()
      if(r.left<row.left-1||r.right>row.right+1)bad.push(target.className+' overflow')
      if(target.tagName==='BUTTON'&&(target.offsetHeight<44||target.offsetWidth<44))bad.push(target.className+' size')
      if(target.id==='draft'&&target.scrollHeight>target.clientHeight+3)bad.push('clipped input')
    }
    // Both the centre and the bottom of each target must belong to the
    // room. A tap intercepted by the shell can look like a successful
    // return to Home while skipping the lesson's actual finish handler.
    const frame=window.frameElement
    const rect=frame.getBoundingClientRect()
    for(const el of root.querySelectorAll('.cr-send,.fc-again,.fc-start,.fc-reveal,.cr-back,.fc-skip')){
      const box=el.getBoundingClientRect()
      if(!box.width) continue
      for(const x of [box.left+6,box.left+box.width/2,box.right-6]){
        for(const y of [box.top+box.height/2,box.bottom-2]){
          const hit=frame.ownerDocument.elementFromPoint(rect.left+x,rect.top+y)
          if(hit!==frame)bad.push(el.className+' covered by '+hit?.className)
        }
      }
    }
    return bad
  })
  assert.deepEqual(result,[],tag)
}
async function at(f,ui,i){
  await f.waitForFunction(value=>document.querySelector('#draft')?.value===value,ui.lines[i][0])
  assert.equal(await f.locator('#draft').evaluate(el=>el.readOnly&&el.inputMode==='none'),true)
  assert.ok((await f.locator('.cr-who-s').innerText()).includes((i+1)+'/9'))
  // The send command announces the actual preset even if the user
  // reached the button directly. The input stays read-only.
  assert.equal(await f.locator('.cr-send').evaluate(button=>{
    const el=document.getElementById(button.getAttribute('aria-describedby'))
    return el?.textContent
  }),ui.lines[i][0])
  assert.equal(await f.locator('.cr-mine').count(),i)
  const progress=f.getByRole('progressbar',{name:ui.title})
  assert.equal(await progress.getAttribute('aria-valuenow'),String(i))
  assert.equal(await progress.getAttribute('aria-valuemax'),String(intro.ids.length))
  const locale=Object.keys(intro.locales).find(key=>intro.locales[key]===ui)
  assert.equal(await f.locator('html').getAttribute('lang'),locale)
  assert.equal(await f.locator('.cr-their .xs-orig').count(),i+1)
}
async function turn(f,ui,i,slow=false){
  await at(f,ui,i)
  // Start looking before dispatch. A real touch can take longer to return
  // from the driver than the 300ms typing phase in a busy mobile renderer.
  await f.evaluate(({skip,reply})=>{
    window.sawFirstPrefix=false
    // The first stream can finish while the driver is checking the sent
    // bubble. Observe actual rendered text before dispatch, just like the
    // typing indicator. A completed response alone never counts.
    if(!skip){
      const selector='.cr-their .xp-bub[aria-hidden="true"] .xs-orig'
      const stream=new MutationObserver(()=>{
        const el=document.querySelector(selector)
        if(!el||!el.getClientRects().length||getComputedStyle(el).visibility==='hidden')return
        const text=el.innerText
        if(text && text.length<reply.length && reply.startsWith(text)){
          window.sawFirstPrefix=true
          stream.disconnect()
        }
      })
      stream.observe(document.getElementById('msglist'),{childList:true,subtree:true,characterData:true})
    }
    window.sawFirstTyping=false
    window.earlyReveal=false
    const detector=new MutationObserver(()=>{
      const node=document.querySelector('.cr-typing')
      if(!node||!node.getClientRects().length||getComputedStyle(node).visibility==='hidden')return
      window.sawFirstTyping=true
      detector.disconnect()
      // The control disappears at the end of a normal answer. Check the
      // painted hit area in the frame that draws it, before the automation
      // client has to read the user bubble in a separate round trip.
      if(skip)requestAnimationFrame(()=>{
        const button=document.querySelector('.fc-reveal')
        if(!button)return
        const r=button.getBoundingClientRect()
        if(!button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))return
        const frame=window.frameElement, box=frame.getBoundingClientRect()
        if(frame.ownerDocument.elementFromPoint(box.x+r.x+6, box.y+r.y+r.height/2)!==frame)return
        window.earlyReveal=true
        button.click()
      })
    })
    detector.observe(document.getElementById('msglist'),{childList:true,subtree:true})
  },{skip:!slow,reply:ui.lines[i][1]})
  if(process.env.FIRST_TOUCH==='1'||process.env.FIRST_MOUSE==='1'){
    // On small screens scroll-to-control, keyboard focus and the next
    // physical tap must all agree on where the send button is.
    const send=f.locator('.cr-send')
    const stable=await send.evaluate(async (button,i)=>{
      if(i===2)button.focus()
      if(i===4||i===7)button.scrollIntoView({block:'center',inline:'nearest'})
      const bar=document.querySelector('.cr-top')
      const hittable=()=>{
        const r=button.getBoundingClientRect()
        return bar.getBoundingClientRect().top>=-1&&
          button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
      }
      if(!hittable())return false
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
      return hittable()
    },i)
    assert.ok(stable,'send button covered at turn '+(i+1))
    if(process.env.FIRST_TOUCH==='1')await send.tap()
    else await send.click()
  }else{
    // Synchronous repeats and an attempted DOM edit must never alter the script.
    await f.evaluate(()=>{
      const input=document.querySelector('#draft')
      input.value='unscripted text'
      input.dispatchEvent(new Event('input',{bubbles:true}))
      const b=document.querySelector('.cr-send')
      for(let k=0;k<6;k++)b.click()
    })
  }
  await f.waitForFunction(()=>window.sawFirstTyping===true,null,{timeout:10000}).catch(async e=>{
    console.error('Missed typing at turn',i+1,await f.evaluate(()=>({
      count:document.querySelectorAll('.cr-mine').length,
      blocked:document.querySelector('.cr-send')?.getAttribute('aria-disabled'),
      writing:!!document.querySelector('.fc-reveal')
    })))
    throw e
  })
  assert.equal(await f.locator('.cr-mine').count(),i+1)
  assert.equal((await f.locator('.cr-mine .xp-bub').last().innerText()).trim(),ui.lines[i][0])
  if(slow){
    await f.waitForFunction(()=>window.sawFirstPrefix===true,null,{timeout:10000})
    await f.locator('.cr-their .xp-bub').last().click()
  }else{
    await f.waitForFunction(()=>window.earlyReveal,null,{timeout:5000})
  }
  await f.waitForFunction(label=>[...document.querySelectorAll('.cr-their .xs-orig')].at(-1)?.textContent===label,ui.lines[i][1])
  assert.equal(await f.locator('.cr-typing').count(),0)
  assert.equal(await f.locator('.cr-mine').count(),i+1)
  await f.waitForTimeout(296)
}
async function firstRealMessage(p,deliveries){
  assert.deepEqual(await p.evaluate(()=>[
    YWChatSync.active(),YWChatSync.noticeOn(),YWChatSync.pending(),
    localStorage.getItem('warmth.chatnotice.v1'),localStorage.getItem('warmth.local.chatsync.v2'),
    !!document.getElementById('ywcn')
  ]),[true,true,0,null,null,false])
  assert.deepEqual(deliveries,[])
  const label='正式對話測試'
  const room=await p.evaluate(async text=>{
    const post=async(path,body)=>{
      const response=await fetch(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)})
      if(!response.ok)throw Error(path+' '+response.status)
      return response.json()
    }
    const rooms=await (await fetch('/api/conversations')).json()
    const id=rooms.find(r=>r.type==='direct')?.id ||
      (await post('/api/officials/official_shenyan/add',{})).conversationId
    if(!id)throw Error('no conversation')
    const path='/api/conversations/'+encodeURIComponent(id)+'/messages'
    await post(path,{text:'離線刪除測試'})
    await post(path,{text})
    return id
  },label)
  await p.locator('#ywcn').waitFor()
  assert.equal(await p.evaluate(()=>YWChatSync.flush()),false)
  assert.deepEqual(deliveries,[])
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('warmth.local.chatsync.v2'))?.items
    .filter(row=>row.sender==='user').length===2)
  await p.context().setOffline(true)
  const remaining=await p.evaluate(async room=>{
    const read=()=>JSON.parse(localStorage.getItem('warmth.local.chatsync.v2')).items
    const item=read().find(row=>row.conv===room&&row.text==='離線刪除測試')
    const res=await fetch('/api/messages/'+encodeURIComponent(item.msg),{method:'DELETE'})
    if(!res.ok)throw Error('delete '+res.status)
    return read().filter(row=>row.sender==='user').map(row=>row.text)
  },room)
  assert.deepEqual(remaining,[label])
  await p.locator('#ywcn [data-cn="ok"]').click()
  assert.deepEqual(deliveries,[])
  await p.context().setOffline(false)
  await p.waitForFunction(()=>!document.getElementById('ywcn')&&!YWChatSync.pending())
  assert.deepEqual(deliveries.filter(row=>row.sender==='user').map(row=>row.text),[label])
  assert.equal((await checkpoint(p)).done,9)
}
async function full(){
  const width=Number(process.env.FIRST_WIDTH||390),height=Number(process.env.FIRST_HEIGHT||844)
  const lang=process.env.FIRST_LANG||'zh-Hant'
  const ui=intro.locales[lang]
  const {p,ctx,errors,requests,account,deliveries}=await boot(width,height,lang,false,false,!!process.env.FIRST_DARK)
  try{
    await p.waitForFunction(()=>WarmthOS.homeReady&&__yuwenLocal.ok)
    await p.evaluate(()=>{
      sessionStorage.setItem('warmth.localDraft.chat','勿修改')
      window.lessonCalls=[]
      window.lessonEvents=[]
      window.WarmthOS.subscribe(ev=>{
        if(WarmthOS.current==='FirstChat'&&['message','messages_removed'].includes(ev?.type))window.lessonEvents.push(ev.type)
      })
      window.cues=[]
      const fetchApp=window.fetch,wrap=window.YWCores.chatCue
      window.fetch=function(url,opt={}){
        const path=typeof url==='string'?url:url?.url||''
        // The host may refresh its own read-only agenda. A disabled
        // notification scheduler also clears
        // its local push receipts on boot. Exempt only its empty reset.
        const name=new URL(path,location.href).pathname
        const method=(opt.method||url?.method||'GET').toUpperCase()
        if(method==='POST'&&name==='/api/push/promise'&&opt.body==='{"promise":{}}')return fetchApp.apply(this,arguments)
        if(WarmthOS.current==='FirstChat' &&
          (/llm|wallet|gifts|quota|\/messages|\/memory/.test(name) ||
           (!['GET','HEAD'].includes(method)&&!(method==='POST'&&name==='/api/todos/query'))))
          window.lessonCalls.push([method,name])
        return fetchApp.apply(this,arguments)
      }
      window.YWCores.chatCue=kind=>{window.cues.push(kind);wrap(kind)}
    })
    const before=await protectedState(p)
    assert.equal(await p.evaluate(()=>YWTutorial.start('ch01')),true)
    const f=await getFrame(p,'FirstChat')
    await at(f,ui,0)
    await p.waitForTimeout(500)
    await layout(f,'intro')
    assert.equal(await p.locator('.wos-win.top .wos-crumb:visible').count(),0)
    assert.equal((await f.locator('.cr-their .xs-orig').first().innerText()).trim(),ui.intro)
    await shot(p,'first')
    await ctx.setOffline(true)
    const loadCount=requests.length
    for(let i=0;i<9;i++){
      await turn(f,ui,i,i===0||i===5)
      const cursor=await checkpoint(p)
      assert.equal(cursor.done,i+1)
      assert.equal(cursor.pending,false)
      assert.deepEqual(Object.keys(cursor).sort(),['attempt','done','last','pending','skipped','version'])
      if(i===6){
        await f.locator('.fc-demo').click()
        await f.locator('.fc-mini.merged').waitFor()
        await f.waitForTimeout(1440)
        await shot(p,'demo')
        await layout(f,'demo')
        if(width>=568&&height>=320&&height<=440) {
          const area=await f.evaluate(()=>{
            const box=selector=>document.querySelector(selector).getBoundingClientRect()
            const list=box('#msglist'),card=box('.fc-card[data-tip="folder"]')
            const last=[...document.querySelectorAll('.cr-their .xp-bub')].at(-1).getBoundingClientRect()
            return {reply:Math.round(last.top-list.top),card:Math.round(list.bottom-card.bottom)}
          })
          assert.ok(area.reply>=-1&&area.card>=-1,'keep the folder explanation and controls visible '+JSON.stringify(area))
        }
      }
    }
    assert.equal(await f.locator('.fc-card').count(),4)
    assert.equal(await f.locator('.cr-row').count(),19)
    assert.equal(await f.locator('.cr-send,#draft').count(),0)
    assert.equal(await f.locator('.fc-start').textContent(),ui.start)
    await layout(f,'complete')
    await shot(p,'complete')
    assert.deepEqual(await p.evaluate(()=>window.lessonCalls),[])
    assert.deepEqual(await p.evaluate(()=>window.lessonEvents),[])
    assert.deepEqual(await p.evaluate(()=>window.cues),Array.from({length:9},()=>['sent','received']).flat())
    assert.deepEqual(requests.slice(loadCount),[],'after initial load there are no requests from this room')
    assert.ok(!requests.some(([method,file])=>method!=='GET'||/adapters|llm|wallet|audio|voice|chat-live|yw-official/.test(file)))
    const finish=f.locator('.fc-start')
    if(process.env.FIRST_TOUCH==='1')await finish.tap()
    else await finish.click()
    await p.waitForFunction(()=>WarmthOS.current==='Home'&&!document.querySelector('iframe[src*="FirstChat"]'))
    assert.deepEqual(await protectedState(p),before)
    assert.deepEqual(errors,[])
    if(account){
      await ctx.setOffline(false)
      await firstRealMessage(p,deliveries)
      assert.deepEqual(errors,[])
      console.log('PASS',browserName,'signed-in lesson stayed out of the chat queue and left notice confirmation to the first real message')
    }
    console.log('PASS',browserName,width,height,lang,'offline 9/9, only the local cursor changed, no model, role, conversation, draft, reward or wallet change')
  }finally{await shot(p,'last');await ctx.close()}
}
async function resume(){
  const {p,ctx,errors}=await boot(390,844)
  const ui=intro.locales['zh-Hant']
  try{
    const f=await launch(p)
    await turn(f,ui,0)
    await f.locator('.cr-send').click()
    await f.locator('.cr-typing').waitFor()
    assert.equal((await checkpoint(p)).pending,true)
    await p.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
    await p.waitForFunction(()=>window.YWTutorial&&window.WarmthOS?.homeReady&&WarmthOS.current==='Home')
    await p.evaluate(()=>WarmthOS.nav('Settings.dc.html#help'))
    const settings=await getFrame(p,'Settings')
    await settings.locator('[data-wos="firstchat"]').click()
    const again=await getFrame(p,'FirstChat')
    await at(again,ui,2)
    await turn(again,ui,2)
    await again.locator('.fc-skip').click()
    await p.waitForFunction(()=>WarmthOS.current==='Home'&&!document.querySelector('iframe[src*="FirstChat"]'))
    assert.equal((await checkpoint(p)).skipped,true)
    assert.equal((await checkpoint(p)).done,3)
    await p.evaluate(()=>WarmthOS.nav('Help.html'))
    const help=await getFrame(p,'Help')
    await help.locator('[data-h="first-chat"]').click()
    const part=await getFrame(p,'FirstChat')
    await at(part,ui,3)
    await part.locator('.cr-back').click()
    await p.waitForFunction(()=>WarmthOS.current==='Help')
    await p.evaluate(()=>WarmthOS.nav('Settings.dc.html#help'))
    const reset=await getFrame(p,'Settings')
    await reset.locator('[data-wos="firstreplay"]').click()
    await at(await getFrame(p,'FirstChat'),ui,0)
    assert.equal((await checkpoint(p)).done,0)
    assert.deepEqual(errors,[])
    console.log('PASS resume after reload in typing, skip, Help, back, fresh replay via Settings')
  }finally{await shot(p,'last');await ctx.close()}
}
async function edgeCases(){
  const ui=intro.locales['zh-Hant']
  const {p,ctx,errors}=await boot(375,667,'zh-Hant',false,true)
  try{
    await p.waitForFunction(()=>WarmthOS.homeReady)
    p.setDefaultTimeout(22000)
    async function leave(f) {
      await f.locator('.fc-skip').click()
      await p.waitForFunction(()=>WarmthOS.current==='Home'&&!document.querySelector('iframe[src*="FirstChat"]'))
    }
    if(process.env.FIRST_OFFER){
      // FIRST_FOCUS accepts the invitation early in its entrance, without
      // waiting for a network notice or the button to finish moving.
      const early=process.env.FIRST_FOCUS==='1'
      if(early)await p.evaluate(()=>{
        sessionStorage.setItem('warmth.notice.shown','1')
        window.__dismissedFocus=[]
        document.addEventListener('focusin',event=>{
          if(event.target.closest('.wos-beta.off'))window.__dismissedFocus.push(event.target.className)
        },true)
      })
      await p.locator('.wos-beta [data-b=tour]').waitFor({timeout:48000})
      await shot(p,'welcome')
      const tour=p.locator('.wos-beta [data-b=tour]')
      if(early)await tour.evaluate(el=>el.click())
      else await tour.click()
      const f=await getFrame(p,'FirstChat')
      await at(f,ui,0)
      if(early){
        await f.locator('#draft').focus()
        await p.locator('.wos-beta').waitFor({state:'detached'})
        assert.deepEqual(await p.evaluate(()=>window.__dismissedFocus),[],'dismissed offer must not take focus back')
        assert.equal(await f.evaluate(()=>document.hasFocus()&&document.activeElement?.id==='draft'),true)
        await p.keyboard.press('Enter')
      }else await f.locator('#draft').press('Enter')
      await at(f,ui,1)
      await f.locator('.cr-send').click()
      await f.locator('.fc-skip').click()
      await p.waitForFunction(()=>WarmthOS.current==='Home')
      const saved=await checkpoint(p)
      assert.ok(saved.skipped)
      const again=await launch(p)
      await at(again,ui,2)
      assert.equal((await checkpoint(p)).pending,false)
      console.log('PASS first time offer, keyboard, skip while pending, resume once')
    }else{
      const f=await launch(p)
      await at(f,ui,0)
      await f.evaluate(()=>{
        document.querySelector('.cr-send').click()
        document.querySelector('.cr-send').click()
        window.WarmthI18n.setLang('en')
      })
      await at(f,intro.locales.en,1)
      await f.waitForTimeout(480)
      assert.equal((await checkpoint(p)).done,1)
      await f.evaluate(()=>window.WarmthI18n.setLang('zh-Hant'))
      await f.locator('#draft').press('Enter')
      await at(f,ui,2)
      await f.waitForTimeout(320)
      await f.evaluate(()=>{
        document.querySelector('#draft').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',repeat:true,bubbles:true}))
        document.querySelector('#draft').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true}))
        const field=document.querySelector('#draft')
        // Safari may report a composition confirmation as a plain
        // Enter with the process key code, after compositionend.
        field.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',keyCode:229,bubbles:true,cancelable:true}))
        const consumed=new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true})
        consumed.preventDefault()
        field.dispatchEvent(consumed)
      })
      await f.waitForTimeout(400)
      await at(f,ui,2)
      console.log('PASS reduced motion keyboard input, language switch, key repeat & composing ignored')
      await leave(f)
      async function checkpointSeed(obj) {
        await p.evaluate(({key,data})=>localStorage.setItem(key,data),{key:KEY,data:typeof obj==='string'?obj:JSON.stringify(obj)})
        return launch(p)
      }
      const prev={attempt:'abc123',version:intro.version-1,done:3,last:intro.ids[2]}
      const g=await checkpointSeed(prev)
      await at(g,ui,3)
      await g.locator('#draft').press('Enter')
      await at(g,ui,4)
      assert.equal((await checkpoint(p)).version,intro.version)
      assert.equal((await checkpoint(p)).done,4)
      await leave(g)
      const interrupted=await checkpointSeed({...prev,pending:true,skipped:true})
      await at(interrupted,ui,4)
      const resumed=await checkpoint(p)
      assert.equal(resumed.attempt,prev.attempt)
      assert.deepEqual([resumed.version,resumed.pending,resumed.done],[intro.version,false,4])
      await leave(interrupted)
      const h=await checkpointSeed({...prev,last:intro.ids[6]})
      await at(h,ui,0)
      await leave(h)
      const bad=await checkpointSeed('{"done":')
      await at(bad,ui,0)
      await leave(bad)
      const future={...prev,version:intro.version+1}
      const i=await checkpointSeed(future)
      await i.locator('.fc-notice').waitFor()
      await i.locator('#draft').press('Enter')
      await at(i,ui,1)
      await leave(i)
      assert.deepEqual(await checkpoint(p),future)
      console.log('PASS version migration, invalid cursor recovery and newer client protection')
      const last=await checkpointSeed({attempt:'final',version:intro.version,done:8,last:intro.ids[7],pending:true})
      await last.locator('.fc-again').click()
      await at(last,ui,0)
      assert.notEqual((await checkpoint(p)).attempt,'final')
      await leave(last)
      await p.addInitScript(key=>{
        if(window.top===window)return
        const set=Storage.prototype.setItem
        Storage.prototype.setItem=function(k,v){
          if(String(k).endsWith(key))throw new DOMException('Quota full','QuotaExceededError')
          return set.call(this,k,v)
        }
      },KEY)
      const readOnly=await launch(p,true)
      await at(readOnly,ui,0)
      await readOnly.locator('.fc-notice').waitFor()
      await readOnly.locator('#draft').press('Enter')
      await at(readOnly,ui,1)
      await layout(readOnly,'storage failure')
      const original=await checkpoint(p)
      assert.equal(original.skipped,true)
      await ctx.setOffline(true)
      for(let k=1;k<intro.ids.length;k++){
        await readOnly.locator('#draft').press('Enter')
        if(k+1===intro.ids.length)await readOnly.locator('.fc-start').waitFor()
        else await at(readOnly,ui,k+1)
      }
      assert.equal(await readOnly.locator('.cr-mine').count(),9)
      assert.deepEqual(await checkpoint(p),original)
      await readOnly.locator('.fc-again').click()
      await at(readOnly,ui,0)
      assert.deepEqual(await checkpoint(p),original)
      console.log('PASS quota full: offline 9/9 and replay in memory, existing checkpoint retained')
    }
    assert.deepEqual(errors,[])
  }finally{await ctx.close()}
}
// Rotate a real, partially completed room. Count scroll writes in the
// lesson list itself, including writes that don't move the view at all.
async function motion(){
  const {p,ctx,errors,requests}=await boot(850,445,'en',false,false,true)
  const ui=intro.locales.en
  try{
    await p.waitForFunction(()=>WarmthOS.homeReady&&__yuwenLocal.ok)
    const cursor={version:intro.version,attempt:'fit',done:5,last:intro.ids[4]}
    await p.evaluate(([key,cursor])=>localStorage.setItem(key,JSON.stringify(cursor)),[KEY,cursor])
    const f=await launch(p)
    await at(f,ui,5)
    async function fit(label,expectBottom=true){
      await f.waitForFunction(bottom=>{
        const list=document.getElementById('msglist'), input=document.getElementById('draft')
        if (input.scrollHeight>input.clientHeight+2) return false
        if (bottom && list.scrollHeight-list.clientHeight-list.scrollTop>2) return false
        return [...document.querySelectorAll('button')].every(btn=>{
          const r=btn.getBoundingClientRect()
          return (!r.width&&!r.height)||(r.height>=43.99&&r.width>=43.99&&r.left>=-1&&r.right<=innerWidth+1)
        })
      },expectBottom).catch(async error=>{
        console.warn('CLIPPED',label,await f.evaluate(()=>{
          const x=document.getElementById('draft'),l=document.getElementById('msglist')
          return {
            frame:[innerWidth,innerHeight],
            draft:[x.scrollHeight,x.clientHeight,x.clientWidth,x.style.height],
            list:[l.scrollHeight,l.clientHeight,l.scrollTop, l.scrollHeight-l.clientHeight-l.scrollTop],
            footer:document.documentElement.style.getPropertyValue('--fc-bar')
          }
        }))
        throw error
      })
      await layout(f,label)
      await shot(p,label)
    }
    await fit('wide')
    await p.setViewportSize({width:320,height:588})
    await f.waitForFunction(()=>innerWidth<=320)
    await fit('portrait')
    // WebKit can report a temporary bottom in between width and height
    // changes. Alternate phone, tablet and split-view widths repeatedly.
    for(let i=0;i<18;i++) {
      const width=[568,320,734,360,598,615][i%6]
      const height=width>=560?320:568
      await p.setViewportSize({width,height})
      await f.waitForFunction(w=>innerWidth===w,width)
      await f.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))
      await fit('turn'+i)
    }
    await p.setViewportSize({width:320,height:588})
    await f.waitForFunction(()=>innerWidth<=320)
    await fit('portrait2')
    // Enlarge just the reading surfaces and the preset. Keep a real
    // narrow shell and a real text area, including the browser's wrap.
    const large=await f.addStyleTag({content:
      'html body .cr-room #draft, html body .cr-room .xp-bub {font-size:22px!important;line-height:1.45!important}'})
    await f.evaluate(()=>window.dispatchEvent(new Event('resize')))
    await fit('large')
    assert.equal(await f.locator('#draft').evaluate(el=>getComputedStyle(el).fontSize),'22px')
    await large.evaluate(el=>el.remove())
    await f.evaluate(()=>window.dispatchEvent(new Event('resize')))
    await fit('restored')
    const n=requests.length
    await ctx.setOffline(true)
    await f.evaluate(()=>{
      const list=document.getElementById('msglist')
      const pos=Object.getOwnPropertyDescriptor(Element.prototype,'scrollTop')
      const writes=window.measurePin={calls:0,same:0}
      const area=document.querySelector('#draft')
      const scrollHeight=Object.getOwnPropertyDescriptor(Element.prototype,'scrollHeight')
      window.inputReads=0
      Object.defineProperty(area,'scrollHeight',{configurable:true,get(){
        window.inputReads++
        return scrollHeight.get.call(this)
      }})
      Object.defineProperty(list,'scrollTop',{configurable:true,get(){return pos.get.call(this)},set(input){
        const y=pos.get.call(this)
        pos.set.call(this,input)
        writes.calls++
        if(pos.get.call(this)===y) writes.same++
      }})
    })
    await f.locator('.cr-send').click()
    await f.locator('.cr-typing').waitFor()
    await at(f,ui,6)
    const reads=await f.evaluate(()=>{
      const count=window.inputReads
      delete document.querySelector('#draft').scrollHeight
      return {count,native:CSS.supports('field-sizing','content')}
    })
    if(reads.native)assert.equal(reads.count,0,'no JS remeasurement when the browser sizes the preset')
    else assert.ok(reads.count>0,'measure the wrapped preset when native fitting is unavailable')
    console.log('Preset sizing',reads)
    await fit('received')
    const writes=await f.evaluate(()=>measurePin)
    console.log('One reply with line wraps',browserName,writes)
    assert.ok(writes.calls>0 && writes.calls<18 && writes.same<=2)
    await f.locator('.cr-send').click()
    await f.waitForFunction(()=>document.querySelector('.cr-their .xp-bub[aria-hidden="true"] .xs-orig')?.innerText.length>2)
    await f.evaluate(()=>{
      const list=document.getElementById('msglist')
      list.scrollTop=21
      list.dispatchEvent(new Event('scroll'))
    })
    await at(f,ui,7)
    assert.equal(await f.evaluate(()=>document.getElementById('msglist').scrollTop),21)
    await f.locator('.fc-demo').click()
    await f.waitForFunction(()=>[...document.querySelectorAll('.fc-mini i')].some(el=>el.getAnimations().some(a=>a.playState==='running')))
    await p.emulateMedia({reducedMotion:'reduce'})
    await f.waitForFunction(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)
    await f.waitForTimeout(180)
    assert.equal(await f.evaluate(()=>document.querySelector('.fc-mini i').getAnimations().length),0)
    await p.setViewportSize({width:734,height:360})
    await f.waitForFunction(()=>innerWidth>=700 && innerHeight<=360)
    await fit('landscape',false)
    // Simulate extra space taken by host UI that the child frame's own
    // safe-area env() doesn't include. A rotation alone isn't enough.
    await p.locator('.wos-win.top .wos-homebar').evaluate(el=>el.style.height='54px')
    await f.waitForFunction(()=>document.documentElement.style.getPropertyValue('--fc-bar')==='54px')
    await fit('inset',false)
    assert.equal(await f.evaluate(()=>{
      const button=document.querySelector('.cr-send')
      for(const el of [button,document.querySelector('.fc-skip')]){
        if(el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',keyCode:229,bubbles:true,cancelable:true})))return false
      }
      return ['Enter',' '].every(key=>!button.dispatchEvent(new KeyboardEvent('keydown',{key,repeat:true,bubbles:true,cancelable:true})))
    }),true)
    await at(f,ui,7)
    assert.equal((await checkpoint(p)).done,7)
    assert.deepEqual(requests.slice(n),[])
    assert.deepEqual(errors,[])
    console.log('PASS responsive controls, offline reply, history position, reduced animation and key repeat')
  } finally{await ctx.close()}
}
// Independent raw frames use the production owner namespace and real
// StorageEvent path. The only input is the bundled script.
async function peers(){
  const {ctx,p:a,errors}=await boot(390,844,'zh-Hant',true)
  const ui=intro.locales['zh-Hant']
  async function open(as){
    const tab=await ctx.newPage()
    tab.on('pageerror',e=>errors.push(e.message))
    if(as)await tab.addInitScript(id=>{
      localStorage.setItem('yowen_session',JSON.stringify({id,login:id,nick:'測試'}))
    },as)
    await tab.goto(base+'/os/FirstChat.dc.html',{waitUntil:'domcontentloaded'})
    return tab
  }
  async function completeStep(f){
    await f.bringToFront()
    const prior=(await checkpoint(f)).done
    await f.evaluate(()=>{
      const button=document.querySelector('.cr-send')
      for(let i=0;i<5;i++)button.click()
    })
    await f.waitForFunction(([key,done])=>{
      const state=JSON.parse(localStorage.getItem(key))
      return state.done===done+1 && !state.pending
    },[KEY,prior])
  }
  try{
    await at(a,ui,0)
    const b=await open()
    await at(b,ui,0)
    await completeStep(a)
    await at(a,ui,1)
    await at(b,ui,1)
    assert.deepEqual(await checkpoint(b),await checkpoint(a))
    await b.waitForTimeout(330)
    await completeStep(b)
    await at(a,ui,2)
    const before=await checkpoint(b)
    assert.equal(before.done,2)
    assert.equal(before.pending,false)
    await a.close()
    await b.close()
    const other=await open('u_other')
    await at(other,ui,0)
    await completeStep(other)
    await at(other,ui,1)
    assert.notEqual((await checkpoint(other)).attempt,before.attempt)
    await other.close()
    const back=await open('u_test')
    await at(back,ui,2)
    assert.deepEqual(await checkpoint(back),before)
    assert.deepEqual(errors,[])
    console.log('PASS shared progress for the current identity and independent cursors across sign-ins')
  }finally{await ctx.close()}
}
// Another tab can already have accepted the next fixed prompt while
// this one is displaying its earlier typing animation. Deliver its storage
// event after the old animation finishes, as with a suspended tab.
async function overlap(){
  const {ctx,p,errors,requests}=await boot(390,844,'zh-Hant',true)
  const ui=intro.locales['zh-Hant']
  try{
    await at(p,ui,0)
    await ctx.setOffline(true)
    const n=requests.length
    const {newer,stored}=await p.evaluate(([key,last])=>{
      document.querySelector('.cr-send').click()
      const first=JSON.parse(localStorage.getItem(key))
      if(!first.pending||first.done!==0)throw Error('pending fixture')
      const newer={...first,done:1,last,pending:true}
      localStorage.setItem(key,JSON.stringify(newer))
      document.getElementById('msglist').click()
      const stored=JSON.parse(localStorage.getItem(key))
      window.dispatchEvent(new StorageEvent('storage',{key,newValue:JSON.stringify(newer)}))
      return {newer,stored}
    },[KEY,intro.ids[0]])
    assert.deepEqual(stored,newer,'late completion overwrote the next send')
    await at(p,ui,2)
    assert.deepEqual(requests.slice(n),[])
    await ctx.setOffline(false)
    await p.reload({waitUntil:'domcontentloaded'})
    await at(p,ui,2)
    const saved=await checkpoint(p)
    assert.equal(saved.done,2)
    assert.equal(saved.pending,false)
    assert.deepEqual(errors,[])
    console.log('PASS a late animation preserves the next pending send across offline exit and reload')
  }finally{await ctx.close()}
}
// A failed read doesn't mean this account has an empty checkpoint.
// A transient write error should not disable later saves for this lesson.
// Exercise a locally updated script, including a refresh between the tap
// and the last animation frame. Keep all requests on disposable loopback.
async function upgrades(){
  const {ctx,p,errors}=await boot(390,844,'zh-Hant',true,true)
  try{
    const ui=intro.locales['zh-Hant']
    await at(p,ui,0)
    const page=readFileSync('os/FirstChat.dc.html','utf8')
    const original=JSON.stringify(intro).replaceAll('<','\\u003c')
    assert.equal(page.split(original).length,2)
    let next
    const api=[]
    p.on('request',r=>{if(r.url().includes('/api/'))api.push(r.method())})
    await p.route('**/os/FirstChat.dc.html',r=>r.fulfill({contentType:'text/html; charset=utf-8',
      body:page.replace(original,()=>JSON.stringify(next).replaceAll('<','\\u003c'))}))
    const prior={attempt:'upgrade',version:intro.version,skipped:true,pending:true}
    async function load(done,extra={}){
      await p.evaluate(([key,record])=>localStorage.setItem(key,JSON.stringify(record)),
        [KEY,{...prior,done,last:intro.ids[done-1]||'',...extra}])
      await p.reload({waitUntil:'domcontentloaded'})
      await p.locator('.cr-send,.fc-start').first().waitFor()
      return checkpoint(p)
    }
    next={...intro,version:intro.version+1,previous:{...intro.previous,[intro.version]:intro.ids}}
    for (const i of [0,3,8]){
      const saved=await load(i)
      assert.deepEqual([saved.attempt,saved.done,saved.pending,saved.last],['upgrade',i+1,false,intro.ids[i]])
      if (i===8) await p.locator('.fc-start').waitFor()
      else await at(p,ui,i+1)
    }
    // Two earlier topics change places, but the last completed ID and
    // position still match. Only the first unchanged step can be restored.
    next.ids=[...intro.ids]
    ;[next.ids[1],next.ids[2]]=[next.ids[2],next.ids[1]]
    assert.equal((await load(5,{pending:false})).done,1)
    await at(p,ui,1)
    await ctx.setOffline(true)
    await p.locator('.cr-send').click()
    await at(p,ui,2)
    assert.deepEqual(api,[])
    assert.deepEqual(errors,[])
    console.log('PASS pending first/middle/final tap, reordered earlier steps, offline continuation')
  }finally{await ctx.close()}
}

// A frozen page may miss the storage event entirely. Drive the other
// document through the real send command. Returning is read-only when
// another tab made progress, including an unfinished typing animation.
async function foreground(){
  const {ctx,p,errors,requests}=await boot(390,844,'zh-Hant',true,true)
  const ui=intro.locales['zh-Hant']
  try{
    await at(p,ui,0)
    await p.addInitScript(key=>{
      // Install before the identity adapter wraps StorageEvents.
      const block=event=>{
        if(event.key?.endsWith(key))event.stopImmediatePropagation()
      }
      window.addEventListener('storage',block,true)
      window.acceptLessonEvents=()=>window.removeEventListener('storage',block,true)
    },KEY)
    await p.reload({waitUntil:'domcontentloaded'})
    await at(p,ui,0)
    const b=await ctx.newPage()
    b.on('pageerror',e=>errors.push(e.message))
    await b.goto(base+'/os/FirstChat.dc.html',{waitUntil:'domcontentloaded'})
    await at(b,ui,0)
    await ctx.setOffline(true)
    const before=requests.length
    await p.evaluate(key=>{
      const write=Storage.prototype.setItem
      window.lessonWrites=0
      Storage.prototype.setItem=function(k,v){
        if(k===key)lessonWrites++
        return write.apply(this,arguments)
      }
      window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))
    },KEY)
    await b.evaluate(()=>document.querySelector('.cr-send').click())
    await at(b,ui,1)
    const saved=await checkpoint(b)
    assert.equal(saved.done,1)
    // WebKit mirrors the write into the other process asynchronously.
    // Simulate a lost notification after the data itself has arrived.
    await p.waitForFunction(key=>JSON.parse(localStorage.getItem(key))?.done===1,KEY)
    assert.equal(await p.locator('#draft').inputValue(),ui.lines[0][0])
    await p.bringToFront()
    await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})))
    await at(p,ui,1)
    assert.deepEqual(await checkpoint(p),saved)
    assert.equal(await p.evaluate(()=>lessonWrites),0)
    // Simulate the sibling pausing after the checkpoint, then restarting.
    await b.evaluate(key=>{
      const next={...JSON.parse(localStorage.getItem(key)),pending:true}
      localStorage.setItem(key,JSON.stringify(next))
    },KEY)
    await p.waitForFunction(key=>JSON.parse(localStorage.getItem(key))?.pending===true,KEY)
    assert.equal(await p.locator('#draft').inputValue(),ui.lines[1][0])
    await p.evaluate(()=>document.dispatchEvent(new Event('wos:uncovered')))
    await at(p,ui,2)
    assert.equal((await checkpoint(p)).pending,true)
    await b.evaluate(key=>localStorage.removeItem(key),KEY)
    await p.waitForFunction(key=>localStorage.getItem(key)===null,KEY)
    assert.equal(await p.locator('#draft').inputValue(),ui.lines[2][0])
    await p.evaluate(()=>document.dispatchEvent(new Event('wos:shown')))
    await at(p,ui,0)
    assert.equal(await checkpoint(p),null)
    // The reverse ordering also matters. If a change arrives after
    // resuming, continue to follow ordinary live storage events.
    await p.evaluate(()=>{
      acceptLessonEvents()
      document.dispatchEvent(new Event('wos:uncovered'))
    })
    await b.evaluate(([key,cursor])=>localStorage.setItem(key,JSON.stringify(cursor)),[KEY,saved])
    await at(p,ui,1)
    assert.equal(await p.evaluate(()=>lessonWrites),0)
    assert.deepEqual(requests.slice(before),[])
    assert.deepEqual(errors,[])
    console.log('PASS offline return after missed peer sends, pending reply and progress removal')
  }finally{await ctx.close()}
}
async function recovery(){
  const {ctx,p,errors,requests}=await boot(390,844,'zh-Hant',true,true)
  const ui=intro.locales['zh-Hant']
  try{
    await at(p,ui,0)
    const saved={...await checkpoint(p),done:4,last:intro.ids[3]}
    await p.evaluate(([key,obj])=>localStorage.setItem(key,JSON.stringify(obj)),[KEY,saved])
    await p.addInitScript(key=>{
      const get=Storage.prototype.getItem, set=Storage.prototype.setItem
      const fault=window.learnIO={read:true,write:false,calls:0}
      Storage.prototype.getItem=function(k){
        if(fault.read && k===key)throw new DOMException('Temporary interruption','SecurityError')
        return get.apply(this,arguments)
      }
      Storage.prototype.setItem=function(k){
        if(k===key){
          ++fault.calls
          if(fault.write)throw new DOMException('Quota full','QuotaExceededError')
        }
        return set.apply(this,arguments)
      }
    },KEY)
    await p.reload()
    await at(p,ui,0)
    await p.locator('#draft').press('Enter')
    await at(p,ui,1)
    assert.equal(await p.evaluate(()=>learnIO.calls),0,'An unreadable lesson checkpoint is not a blank account')
    await p.locator('.fc-notice').waitFor()
    await p.evaluate(()=>{learnIO.read=false})
    assert.deepEqual(await checkpoint(p),saved)
    await p.locator('#draft').press('Enter')
    await at(p,ui,4)
    assert.deepEqual(await checkpoint(p),saved)
    await p.locator('.fc-notice').waitFor({state:'hidden'})
    await p.evaluate(key=>localStorage.removeItem(key),KEY)
    await p.reload()
    await at(p,ui,0)
    await ctx.setOffline(true)
    await p.evaluate(()=>{learnIO.read=false;learnIO.write=true})
    await p.locator('#draft').press('Enter')
    await at(p,ui,1)
    await p.locator('.fc-notice').waitFor()
    assert.equal(await checkpoint(p),null)
    await p.evaluate(()=>{learnIO.write=false})
    await p.locator('#draft').press('Enter')
    await at(p,ui,2)
    assert.equal((await checkpoint(p))?.done,2,'A successful write recovers offline progress')
    await p.locator('.fc-notice').waitFor({state:'hidden'})
    await p.evaluate(()=>{learnIO.write=true})
    await p.locator('#draft').press('Enter')
    await at(p,ui,3)
    await p.locator('.fc-notice').waitFor()
    assert.equal((await checkpoint(p)).done,2)
    await p.evaluate(()=>{learnIO.write=false})
    await p.locator('#draft').press('Enter')
    await at(p,ui,4)
    await p.locator('.fc-notice').waitFor({state:'hidden'})
    assert.equal((await checkpoint(p)).done,4)
    // If space returns while the lesson is hidden, retry the accepted
    // checkpoint on return. Do not require or synthesize a sixth send.
    await p.evaluate(()=>{learnIO.write=true})
    await p.locator('#draft').press('Enter')
    await at(p,ui,5)
    await p.locator('.fc-notice').waitFor()
    await p.evaluate(()=>document.dispatchEvent(new Event('wos:covered')))
    assert.equal((await checkpoint(p)).done,4)
    const priorCalls=await p.evaluate(()=>learnIO.calls)
    await p.evaluate(()=>{
      learnIO.write=false
      document.dispatchEvent(new Event('wos:shown'))
      document.dispatchEvent(new Event('wos:uncovered'))
    })
    await p.locator('.fc-notice').waitFor({state:'hidden'})
    assert.equal((await checkpoint(p)).done,5)
    assert.equal(await p.evaluate(()=>learnIO.calls),priorCalls+1)
    await at(p,ui,5)
    assert.deepEqual(errors,[])
    assert.equal(requests.filter(([method])=>method!=='GET').length,0)
    console.log('PASS unreadable checkpoints protected, in-memory sends resaved after quota recovery')

    // Restarting must not depend on quota being available on the exact tap.
    // Give the lesson a real completed cursor without waiting eight more turns.
    async function blockedReplay(){
      const previous={...await checkpoint(p),pending:false,done:intro.ids.length,last:intro.ids.at(-1)}
      await p.evaluate(([key,obj])=>{
        const newValue=JSON.stringify(obj)
        localStorage.setItem(key,newValue)
        window.dispatchEvent(new StorageEvent('storage',{key,newValue}))
        learnIO.write=true
      },[KEY,previous])
      await p.locator('.fc-again').click()
      await at(p,ui,0)
      await p.locator('#draft').press('Enter')
      await at(p,ui,1)
      await p.locator('.fc-notice').waitFor()
      assert.deepEqual(await checkpoint(p),previous)
      await p.evaluate(()=>{learnIO.write=false})
      return previous
    }
    const old=await blockedReplay()
    await p.locator('#draft').press('Enter')
    await at(p,ui,2)
    const newer=await checkpoint(p)
    assert.equal(newer.done,2,'Save the replay when quota returns during the next turn')
    assert.notEqual(newer.attempt,old.attempt)
    await p.locator('.fc-notice').waitFor({state:'hidden'})

    const stale=await blockedReplay()
    // Simulate a newer replay winning the race with a delayed storage event.
    const remote={...stale,attempt:'othertab',done:5,last:intro.ids[4]}
    await p.evaluate(([key,obj])=>localStorage.setItem(key,JSON.stringify(obj)),[KEY,remote])
    await p.locator('#draft').press('Enter')
    await at(p,ui,5)
    assert.deepEqual(await checkpoint(p),remote)
    await p.locator('.fc-notice').waitFor({state:'hidden'})

    await blockedReplay()
    await p.evaluate(key=>localStorage.removeItem(key),KEY)
    await p.evaluate(()=>document.dispatchEvent(new Event('wos:covered')))
    await at(p,ui,0)
    assert.equal(await checkpoint(p),null,'A deleted checkpoint must not be recreated')

    await p.locator('#draft').press('Enter')
    await at(p,ui,1)
    const beforeHide=await blockedReplay()
    await p.evaluate(()=>document.dispatchEvent(new Event('wos:covered')))
    const afterHide=await checkpoint(p)
    assert.notEqual(afterHide.attempt,beforeHide.attempt)
    assert.equal(afterHide.done,1,'Save on leaving even without a new tap')
    await p.locator('.fc-notice').waitFor({state:'hidden'})

    const older=await blockedReplay()
    const future={...older,version:intro.version+1}
    await p.evaluate(([key,obj])=>localStorage.setItem(key,JSON.stringify(obj)),[KEY,future])
    await p.locator('#draft').press('Enter')
    await at(p,ui,2)
    await p.locator('.fc-notice').waitFor()
    assert.deepEqual(await checkpoint(p),future)
    await p.evaluate(([key,obj])=>{
      localStorage.setItem(key,JSON.stringify(obj))
      window.dispatchEvent(new StorageEvent('storage',{key}))
    },[KEY,remote])
    await at(p,ui,5)
    await p.locator('.fc-notice').waitFor({state:'hidden'})
    assert.deepEqual(errors,[])
    assert.equal(requests.filter(([method])=>method!=='GET').length,0)
    console.log('PASS offline replay quota recovery, concurrent restart guard and suspend flush')
  }finally{await ctx.close()}
}
// Click the next preset the instant it is presented as available. In reduced
// motion, a host policy refresh can land during typing. An explicit reveal
// can also finish well inside the double-tap guard.
async function readyPreset(){
  const ui=intro.locales['zh-Hant']
  const {p,ctx,requests,errors}=await boot(375,667,'zh-Hant',false,true)
  try{
    await p.waitForFunction(()=>WarmthOS.homeReady&&__yuwenLocal.ok)
    const before=await protectedState(p), f=await launch(p,true)
    await at(f,ui,0)
    await ctx.setOffline(true)
    const n=requests.length
    const accepted=await f.evaluate(async lines=>{
      const send=()=>document.querySelector('.cr-send')
      const input=()=>document.getElementById('draft')
      const sent=()=>document.querySelectorAll('.cr-mine').length
      const result=[]
      for(const [i,kind] of ['refresh','reveal','cover','language'].entries()){
        const start=performance.now()
        const next=await new Promise(resolve=>{
          let when,answered=false,activated=false
          const observer=new MutationObserver(check)
          function settle(ok){
            clearTimeout(timeout)
            observer.disconnect()
            result.push({kind,ok,when,sent:sent()})
            resolve(ok)
          }
          function check(){
            if(!answered && document.querySelector('.fc-reveal')){
              answered=true
              if(kind==='refresh')window.dispatchEvent(new Event('wos:fluid'))
              if(kind==='reveal')document.querySelector('.fc-reveal').click()
              if(kind==='cover'){
                document.dispatchEvent(new Event('wos:covered'))
                document.dispatchEvent(new Event('wos:shown'))
              }
              if(kind==='language'){
                window.WarmthI18n.setLang('en')
                window.WarmthI18n.setLang('zh-Hant')
              }
              return
            }
            if(sent()>2*i+1){
              settle(activated && sent()===2*i+2)
              return
            }
            if(!answered || activated || input().value!==lines[2*i+1][0] ||
                send().getAttribute('aria-disabled')!=='false')return
            activated=true
            when=Math.round(performance.now()-start)
            if(i%2)send().click()
            else input().dispatchEvent(new KeyboardEvent('keydown',
              {key:'Enter',bubbles:true,cancelable:true}))
          }
          const timeout=setTimeout(()=>settle(false),3000)
          observer.observe(document.body,{childList:true,subtree:true,attributes:true})
          // Two clicks from one gesture, before the first paint.
          send().click()
          send().click()
        })
        if(!next)break
        const end=performance.now()+4500
        while(input().value!==lines[2*i+2][0] && performance.now()<end)
          await new Promise(r=>requestAnimationFrame(r))
      }
      return result
    },ui.lines)
    console.log('Available presets',browserName,JSON.stringify(accepted))
    assert.deepEqual(accepted.map(x=>x.ok),[true,true,true,true])
    await at(f,ui,8)
    assert.equal((await checkpoint(p)).done,8)
    assert.equal(requests.length,n)
    assert.deepEqual(await protectedState(p),before)
    assert.deepEqual(errors,[])
  }finally{await ctx.close()}
}
async function revealEdges(){
  const {p,ctx,requests,errors}=await boot(820,1180,'ja')
  try{
    const ui=intro.locales.ja
    await p.waitForFunction(()=>WarmthOS.homeReady&&__yuwenLocal.ok)
    const before=await protectedState(p),f=await launch(p,true)
    await at(f,ui,0)
    await ctx.setOffline(true)
    const n=requests.length
    for(const [i,when] of ['typing','writing','automatic','late'].entries()){
      await at(f,ui,i)
      const seen=await f.evaluate(({when,reply})=>new Promise((resolve,reject)=>{
        // Watch real renders inside the document. An external automation
        // client can lose its target if the fixed reply ends mid-click.
        let active,typing=false,stream=false,clicks=0,stable=true,old,fw=0
        const stop=setTimeout(()=>{observer.disconnect();reject(Error('reveal '+when))},9000)
        function check(){
          const current=document.querySelector('.fc-reveal')
          const writing=document.querySelector('.cr-their .xp-bub[aria-hidden="true"] .xs-orig')
          if(current){
            if(active && active!==current)stable=false
            active=current
            typing ||= !!document.querySelector('.cr-typing')
            stream ||= !!writing?.textContent
            if(when==='late'&&!old){
              old=current
              current.focus({preventScroll:true})
            }
            if(!clicks && (when==='typing'&&typing || when==='writing'&&stream)){
              const r=current.getBoundingClientRect()
              if(!current.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))return
              clicks++
              current.click()
              current.click()
            }
            return
          }
          if(!active)return
          const text=Array.from(document.querySelectorAll('.cr-their .xs-orig')).at(-1)?.textContent
          if(text!==reply){fw++;return}
          observer.disconnect()
          clearTimeout(stop)
          if(old)old.click()
          resolve({typing,stream,stable,clicks,fw,returned:!old||document.activeElement?.matches('.cr-send')})
        }
        const observer=new MutationObserver(check)
        observer.observe(document.body,{subtree:true,childList:true,characterData:true})
        document.querySelector('.cr-send').click()
      }),{when,reply:ui.lines[i][1]})
      console.log('reveal',when,JSON.stringify(seen))
      assert.ok(seen.typing&&seen.stable&&seen.fw===0,when)
      if(when!=='typing')assert.ok(seen.stream,when)
      assert.equal(seen.clicks,i<2?1:0)
      assert.equal(seen.returned,true)
      await f.waitForTimeout(305)
      await at(f,ui,i+1)
      const cursor=await checkpoint(p)
      assert.ok(cursor.done===i+1 && !cursor.pending)
    }
    assert.equal(requests.length,n)
    assert.deepEqual(await protectedState(p),before)
    assert.deepEqual(errors,[])
  }finally{await ctx.close()}
}
// A busy main thread can consume a typing timer before the first paint.
// Observe inside the frame so the driver cannot miss a brief display.
async function busyPaint(){
  const {p,ctx,requests,errors}=await boot(844,390,'en')
  try{
    const ui=intro.locales.en
    await p.waitForFunction(()=>WarmthOS.homeReady&&__yuwenLocal.ok)
    const before=await protectedState(p),f=await launch(p,true)
    await at(f,ui,0)
    await ctx.setOffline(true)
    const n=requests.length
    const seen=await f.evaluate(()=>new Promise((resolve,reject)=>{
      let first, paints=0
      const timeout=setTimeout(()=>reject(Error('Missing first reply')),9000)
      function sample(){
        const el=document.querySelector('.cr-typing')
        if(el?.getBoundingClientRect().height && getComputedStyle(el).visibility==='visible'){
          first ??= performance.now()
          ++paints
        }
        id=requestAnimationFrame(sample)
      }
      let id
      function check(){
        if(!document.querySelector('.cr-their .xp-bub[aria-hidden="true"] .xs-orig')?.textContent)return
        clearTimeout(timeout)
        observer.disconnect()
        cancelAnimationFrame(id)
        const shown=first==null?0:performance.now()-first
        document.querySelector('.fc-reveal').click()
        resolve({paints,shown})
      }
      const observer=new MutationObserver(check)
      observer.observe(document.body,{subtree:true,childList:true,characterData:true})
      document.querySelector('.cr-send').click()
      const until=performance.now()+355
      while(performance.now()<until){} // simulate other synchronous work in this one tap
      id=requestAnimationFrame(sample)
    }))
    console.log('typing paint under load',browserName,seen)
    await at(f,ui,1)
    const cursor=await checkpoint(p)
    assert.equal(cursor.done,1)
    assert.equal(cursor.pending,false)
    assert.equal(requests.length,n)
    assert.deepEqual(await protectedState(p),before)
    assert.deepEqual(errors,[])
    assert.ok(seen.paints>=1 && seen.shown>=235)
  }finally{await ctx.close()}
}
// Hidden views suspend on a visibility event. Some embedded views stop
// delivering frames even while visible. Progress must still settle once.
async function stalledFrames(){
  const {p,ctx,requests,errors}=await boot(390,844)
  try{
    const ui=intro.locales['zh-Hant']
    await p.waitForFunction(()=>WarmthOS.homeReady&&__yuwenLocal.ok)
    const before=await protectedState(p),f=await launch(p,true)
    await at(f,ui,0)
    await ctx.setOffline(true)
    const n=requests.length
    for(const [i,phase] of ['typing','writing'].entries()){
      const seen=await f.evaluate(({phase,reply})=>new Promise((resolve,reject)=>{
        const raf=window.requestAnimationFrame
        let stopped=false,typing=false,stream=false
        function cleanup(){
          observer.disconnect()
          clearTimeout(guard)
          window.requestAnimationFrame=raf
        }
        const guard=setTimeout(()=>{cleanup();reject(Error('stalled '+phase))},6500)
        window.requestAnimationFrame=function(cb){
          return raf.call(this,t=>{if(!stopped)cb(t)})
        }
        const observer=new MutationObserver(()=>{
          typing ||= !!document.querySelector('.cr-typing')
          stream ||= !!document.querySelector('.cr-their .xp-bub[aria-hidden="true"] .xs-orig')?.textContent
          if(phase==='typing'?typing:stream)stopped=true
          if(document.querySelector('.fc-reveal'))return
          if([...document.querySelectorAll('.cr-their .xs-orig')].at(-1)?.textContent!==reply)return
          cleanup()
          resolve({typing,stream,stopped})
        })
        observer.observe(document.body,{subtree:true,childList:true,characterData:true})
        const send=document.querySelector('.cr-send')
        send.click()
        send.click()
      }),{phase,reply:ui.lines[i][1]})
      console.log('stalled',browserName,phase,seen)
      assert.deepEqual(seen,{typing:true,stream:i===1,stopped:true})
      await at(f,ui,i+1)
      const cursor=await checkpoint(p)
      assert.equal(cursor.done,i+1)
      assert.equal(cursor.pending,false)
    }
    // Restoring frames must not revive a stale typing timer or text stream.
    await turn(f,ui,2)
    await at(f,ui,3)
    assert.equal(requests.length,n)
    assert.deepEqual(await protectedState(p),before)
    assert.deepEqual(errors,[])
  }finally{await ctx.close()}
}
try{
  const mode=process.env.FIRST_MODE
  if(mode==='busy')await busyPaint()
  if(mode==='stalled')await stalledFrames()
  if(mode==='reveal')await revealEdges()
  if(!mode||mode==='ready')await readyPreset()
  if(!mode||mode==='update')await upgrades()
  if(!mode||mode==='foreground')await foreground()
  if(!mode||mode==='recovery')await recovery()
  if(!mode||mode==='overlap'||mode==='peers')await overlap()
  if(mode==='motion')await motion()
  if(mode==='peers')await peers()
  if(!mode||mode==='full'||mode==='account')await full()
  if(!mode||mode==='resume')await resume()
  if(!mode||mode==='edge')await edgeCases()
}finally{
  await browser.close()
  server.close()
}
