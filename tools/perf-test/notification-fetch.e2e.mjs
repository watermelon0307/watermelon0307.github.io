// Real app, throwaway IndexedDB. Delay only the return of selected reads,
// never synthesize character names or notification records.
import assert from 'node:assert/strict'
import {localBrowser} from '../check/browser-fixture.mjs'
const {browser,page,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true})
const errors=[]
page.on('pageerror',error=>errors.push(error.name))
try {
  await page.addInitScript(()=>{
    if(window!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    for(const [k,v] of Object.entries({'warmth.intro.v2':'1','warmth.intro.seen':'1',
      'warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_test_notices',login:'fixture',nick:'測試'})}))localStorage.setItem(k,v)
  })
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.WarmthOS?.homeReady&&WarmthOS.visible&&window.WarmthNotify&&
    window.WarmthIsland&&window.__yuwenLocal?.ok&&window.YWVecMemApp?.db,null,{timeout:45000})
  await page.evaluate(()=>{
    YWPreferences.save({notify:true,preview:'full',dnd:false})
    const {db,bus,now}=YWVecMemApp,at=now().getTime()
    const add=(id,name)=>db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
      id,name,JSON.stringify({proactiveOff:true}),at,at)
    for(const [id,name] of Object.entries({one:'晴天',two:'有風',three:'下雨',four:'放晴',five:'日出'}))add(id,name)
    const original=window.fetch
    const q=window.testNotices={requests:[],gates:new Map(),signals:new Map()}
    q.hold=id=>q.gates.set(id,null)
    window.fetch=async(input,opts)=>{
      if(typeof input==='string'&&input.startsWith('/api/characters?view=island&who=')){
        const id=new URL(input,location.href).searchParams.get('who')
        q.requests.push(id)
        const r=await original(input,opts)
        if(q.gates.get(id)===null){
          q.signals.set(id,opts.signal)
          await new Promise(resolve=>q.gates.set(id,resolve))
        }
        return r
      }
      return original(input,opts)
    }
    q.say=(sender,id,words,conv='testGroup')=>bus.publish({type:'message',message:{
      id,conversationId:conv,sender,kind:'text',meta:{sub:words},content:words,createdAt:Date.now()
    }})
    q.saved=()=>JSON.parse(localStorage.getItem('warmth.local.notify.v1')||'{}').list?.find(e=>e.key==='msg:testGroup')
    q.banner=()=>[document.querySelector('#wos-island .isl')?.getAttribute('aria-label'),
      document.querySelector('#wos-island')?.textContent,document.querySelector('.isl-live')?.textContent].join('|')
    q.hold('one')
    q.say('one','a','暫存一')
    q.say('one','b','暫存二')
  })
  const wait=fn=>page.waitForFunction(fn,null,{timeout:15000})
  const frame=()=>page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))))
  await wait(()=>testNotices.gates.get('one'))
  assert.deepEqual(await page.evaluate(()=>testNotices.requests),['one'])
  await page.evaluate(()=>{
    YWVecMemApp.db.run("UPDATE characters SET name='新稱呼' WHERE id='one'")
    YWVecMemApp.bus.publish({type:'refresh',scope:'characters:one'})
  })
  await wait(()=>testNotices.requests.length===2&&testNotices.signals.get('one').aborted)
  await page.evaluate(()=>testNotices.gates.get('one')())
  await wait(()=>testNotices.saved()?.name==='新稱呼'&&testNotices.banner().includes('新稱呼：暫存二'))
  assert.deepEqual(await page.evaluate(()=>testNotices.requests),['one','one'])
  console.log('PASS one notification reader, one replacement after a rename, no stale winner')
  await page.evaluate(()=>{
    testNotices.hold('two')
    testNotices.say('two','c','早到')
  })
  await wait(()=>testNotices.gates.get('two'))
  await page.evaluate(()=>testNotices.say('three','d','晚到'))
  await wait(()=>testNotices.saved()?.name==='下雨')
  await page.evaluate(()=>testNotices.gates.get('two')())
  await frame()
  assert.equal(await page.evaluate(()=>testNotices.saved().name),'下雨')
  assert.doesNotMatch(await page.evaluate(()=>testNotices.banner()),/早到/)
  console.log('PASS a slow sender does not overwrite a later group notification')
  await page.evaluate(()=>YWPreferences.save({preview:'name'}))
  await frame()
  assert.doesNotMatch(await page.evaluate(()=>testNotices.banner()+JSON.stringify(testNotices.saved())),/暫存|早到|晚到/)
  await page.evaluate(()=>testNotices.say('three','e','隱私字串'))
  await wait(()=>testNotices.banner().includes('下雨')&&testNotices.saved()?.mid==='e')
  assert.doesNotMatch(await page.evaluate(()=>testNotices.banner()+JSON.stringify(testNotices.saved())),/隱私字串/)
  console.log('PASS name-only mode clears outgoing animations, labels, live text and saved previews')
  await page.evaluate(()=>{
    YWPreferences.save({preview:'full'})
    testNotices.hold('four')
    testNotices.say('four','f','通知關閉測試')
  })
  await wait(()=>testNotices.gates.get('four'))
  await page.evaluate(()=>{
    YWPreferences.save({notify:false})
    testNotices.gates.get('four')()
    testNotices.say('five','g','停用後')
  })
  await frame()
  assert.ok(!await page.evaluate(()=>testNotices.requests.includes('five')))
  assert.doesNotMatch(await page.evaluate(()=>testNotices.banner()),/通知關閉測試|停用後/)
  await page.evaluate(()=>{
    YWPreferences.save({notify:true})
    testNotices.hold('five')
    testNotices.say('five','h','離開前')
  })
  await wait(()=>testNotices.gates.get('five'))
  await page.evaluate(()=>{
    document.dispatchEvent(new CustomEvent('yw:owner-leaving'))
    testNotices.gates.get('five')()
  })
  await frame()
  assert.deepEqual(await page.evaluate(()=>[testNotices.signals.get('five').aborted,WarmthNotify.total(),
    testNotices.banner().includes('離開前')]),[true,0,false])
  assert.deepEqual(errors,[])
  console.log('PASS disabled and retired notifications cannot populate a new profile')
} finally {await browser.close();srv.close()}
