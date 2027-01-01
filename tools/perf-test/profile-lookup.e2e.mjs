// Measure real SQLite reads at the public API. No account, network model,
// recorder or remote database is used. This browser owns a disposable save.
import {localBrowser} from '../check/browser-fixture.mjs'
import assert from 'node:assert/strict'
const {page,browser,srv,base}=await localBrowser({width:390,height:844})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
try {
  await page.addInitScript(origin=>{
    if(location.origin!==origin)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    if(window!==top)return
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [key,v]of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'profile_check',login:'test',nick:'測試'})
    }))localStorage.setItem(key,v)
  },new URL(base).origin)
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.WarmthOS?.homeReady &&
    WarmthOS.visible && !document.querySelector('#wos-splash,.yid-gate'),null,{timeout:50000})
  const sample=await page.evaluate(async()=>{
    const {db}=YWVecMemApp
    const original=db.getSetting('user',{}),read=db.get
    const marker='SYNTHETIC_PROFILE_SENTINEL'
    const avatar='data:image/png;base64,'+'A'.repeat(1048576)
    const sample={name:'阿青',nickname:'雪\u0000月',about:'社團 #3 🪁',birthday:'11-30',gender:null,
      occupation:'手作',personality:['細心','體貼'],onboarded:true,avatar,privateNote:marker,
      chatBackground:'B'.repeat(256*1024)}
    let active,compat=false
    db.get=function(sql,...args){
      const watch=active && /\bfrom\s+settings\b/i.test(sql) && args[0]==='user'
      if(watch&&compat&&sql.includes('->'))throw Error('legacy reader')
      const row=read.call(this,sql,...args)
      if(watch){
        active.reads++
        const fields=Object.values(row||{})
        active.units+=fields.reduce((n,v)=>n+(typeof v==='string'?v.length:0),0)
        if(fields.some(v=>typeof v==='string' && v.includes(marker))) active.secret=true
      }
      return row
    }
    const results={}
    async function ask(view,tag=view){
      const metric=active={reads:0,units:0,secret:false}
      const start=performance.now()
      const response=await fetch('/api/home/summary?view='+encodeURIComponent(view))
      const body=await response.json()
      metric.ms=performance.now()-start
      active=null
      if(JSON.stringify(body).includes(marker))throw Error('private profile data escaped')
      if(body.user?.avatar){
        if(body.user.avatar!==avatar)throw Error('wrong portrait')
        body.user.avatar='verified'
      }
      results[tag]={body,metric,status:response.status,policy:response.headers.get('cache-control')}
    }
    const before=localStorage.getItem('yowen_session')
    try{
      db.setSetting('user',sample)
      for(const view of ['start','names','identity','cloud','avatar','profile','all'])await ask(view)
      await ask('__proto__','unrecognized')
      compat=true
      await ask('identity','legacy')
      compat=false
      db.setSetting('user',{name:null,nickname:'',onboarded:false,about:false})
      await ask('identity','empty')
      await ask('start','newstart')
      try{
        db.tx(()=>{db.setSetting('user',{name:'撤回'});throw Error('undo')})
      }catch(e){if(e.message!=='undo')throw e}
      await ask('names','rollback')
      db.setSetting('user',{name:'新名字',nickname:'第二次'})
      await ask('names','changed')
      const switched=JSON.parse(before)
      switched.id='second_local_profile'
      localStorage.setItem('yowen_session',JSON.stringify(switched))
      await ask('names','switched')
      return results
    }finally{
      if(before===null)localStorage.removeItem('yowen_session')
      else localStorage.setItem('yowen_session',before)
      db.get=read
      db.setSetting('user',original)
    }
  })
  const rows=['start','names','identity','cloud','avatar','profile']
  console.log('Profile reads',JSON.stringify(rows.map(view=>[view,sample[view].metric])))
  const who={name:'阿青',nickname:'雪\u0000月'}
  const biography={...who,gender:null,birthday:'11-30',occupation:'手作',personality:['細心','體貼'],about:'社團 #3 🪁'}
  assert.deepEqual(sample.names.body,{user:who})
  assert.deepEqual(sample.identity.body,{user:biography})
  assert.deepEqual(sample.legacy.body,sample.identity.body)
  assert.deepEqual(sample.profile.body,{user:{...who,avatar:'verified',about:biography.about}})
  assert.deepEqual(sample.avatar.body,{user:{...who,avatar:'verified'}})
  assert.deepEqual(sample.empty.body,{user:{name:null,nickname:'',gender:'',birthday:'',about:false}})
  assert.deepEqual(sample.start.body,{user:{onboarded:true}})
  assert.deepEqual(sample.newstart.body,{user:{onboarded:false}})
  assert.deepEqual(sample.rollback.body,{user:{name:null,nickname:''}})
  assert.deepEqual(sample.changed.body,{user:{name:'新名字',nickname:'第二次'}})
  assert.equal(sample.cloud.body.fresh,false)
  assert.deepEqual(Object.keys(sample.cloud.body).sort(),['chars','convs','fresh','last'])
  for(const view of ['all','unrecognized','switched']){
    assert.equal(sample[view].status,view==='switched'?409:400)
    assert.equal(sample[view].metric.reads,0,view)
  }
  for(const view of rows){
    const {metric,status,policy}=sample[view]
    assert.equal(status,200,view)
    assert.equal(metric.reads,1,view)
    assert.equal(metric.secret,false,view)
    assert.ok(metric.units<(['avatar','profile'].includes(view)?1049000:512),view)
    assert.match(policy||'',/private.*no-store/,view)
  }
  assert.deepEqual(errors,[])
  console.log('✓ Scoped profile queries, explicit portraits, legacy JSON, rollback and account changes')
}finally{await browser.close();srv.close()}
