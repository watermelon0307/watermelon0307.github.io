// Exercise real profile storage with synthetic metadata and empty media only.
// No audio provider, real account, model or third-party service is used.
import assert from 'node:assert/strict'
import {localBrowser} from '../check/browser-fixture.mjs'
const {base,page,srv,browser}=await localBrowser({width:390,height:844},[],{
  persistentWebKit:true,
  serve(req,res,path){
    if(!['store','empty'].includes(path))return
    res.writeHead(200,{'content-type':'text/html;charset=utf-8','cache-control':'no-store'})
    res.end('<!doctype html><meta charset="utf-8"><body>'+(path==='empty'?'':[
      'yw-music-account','yw-audio','yw-music-core','yw-music-companion'
    ].map(f=>'<script src="/'+f+'.js"></script>').join('')))
    return true
  }
})
const errors=[]
page.on('pageerror',e=>errors.push(e.name))
try{
  await page.addInitScript(()=>{
    {
      window.YowenID={session:()=>({id:'test',mode:'demo'})}
      const set=Storage.prototype.setItem, later=window.setTimeout, repeat=window.setInterval
      const clear=window.clearTimeout,live=window.triggers=new Set()
      window.clearTimeout=function(id){live.delete(id);return clear(id)}
      const counts=window.observed={writes:0,timers:0,polls:0,mutations:0}
      Storage.prototype.setItem=function(k,...rest) {
        if(k.startsWith('yw_audio_v1:account:'))counts.writes++
        return set.call(this,k,...rest)
      }
      window.setTimeout=function(fn,ms,...rest){
        if ([100,250].includes(ms))counts.timers++
        const id=later(fn,ms,...rest)
        if(ms>=60000)live.add(id)
        return id
      }
      window.setInterval=function(fn,ms,...rest){
        if(ms===60000)counts.polls++
        return repeat(fn,ms,...rest)
      }
    }
  })
  await page.goto(base+'/store#/chat/fixture')
  await page.evaluate(async()=>{
    const host=document.createElement('div')
    host.id='root'
    host.innerHTML='<div class="composer"><button class="cbtn plus"></button></div>'
    document.body.append(host)
    __ywAudio.openPanel('now')
  })
  await page.waitForSelector('#ywcBar',{state:'attached'})
  await page.waitForTimeout(810)
  await page.evaluate(()=>{
    observed.timers=observed.writes=0
    new MutationObserver(changes=>observed.mutations+=changes.length)
      .observe(document.querySelector('.ywc-status'),{subtree:true,childList:true})
  })
  await page.waitForTimeout(1480)
  assert.deepEqual(await page.evaluate(()=>observed),{writes:0,timers:0,polls:0,mutations:0})
  assert.equal(await page.locator('.ywa-chat-btn').count(),1)
  const actions=await page.evaluate(async()=>{
    const assertSignal=async ok=>{for(let n=0;n<160&&!ok();n++)await new Promise(r=>setTimeout(r,15));if(!ok())throw Error('signal timeout')}
    const checks=[],posts=[], outcomes=[]
    const media=__ywAudio, api=__ywMusicCompanion, L=YWMusicAccount.library
    const json=obj=>new Response(JSON.stringify(obj),{headers:{'content-type':'application/json'}})
    const set=(name,value)=>{
      const el=document.querySelector('[data-ywc-setting='+name+']')
      el.checked=value;el.dispatchEvent(new Event('change',{bubbles:true}))
    }
    let hold, paused=true
    window.fetch=async(url,init)=>{
      if(String(url)==='/api/autonomy/pause'){
        checks.push(init.signal)
        if(hold)return hold.promise
        if(paused==='fail')throw new TypeError('offline')
        if(paused==='bad')return json({})
        return json({paused})
      }
      if(/music-nudge$/.test(url)){posts.push(url);return json({})}
      throw new Error('unexpected endpoint')
    }
    await L.put({id:'a',name:'test',source:'local',createdAt:1})
    media.audioEl.dispatchEvent(new Event('play'))
    outcomes.push(api.settings.proactive,await api.maybeNudge(),checks.length)
    set('proactive',true)
    const timerCount=[triggers.size]
    const descriptor={configurable:true}
    for (const hidden of [true,false]){
      Object.defineProperty(document,'hidden',{...descriptor,value:hidden})
      document.dispatchEvent(new Event('visibilitychange'))
      timerCount.push(triggers.size)
    }
    outcomes.push(await api.maybeNudge(),posts.length)
    paused='fail'
    outcomes.push(await api.maybeNudge(),posts.length)
    paused='bad'
    outcomes.push(await api.maybeNudge(),posts.length)
    hold=Promise.withResolvers()
    const waiting=api.maybeNudge()
    await assertSignal(()=>checks.length===4)
    set('quiet',true)
    hold.resolve(json({paused:false}))
    outcomes.push(checks.at(-1).aborted,await waiting,posts.length)
    set('quiet',false)
    hold=Promise.withResolvers()
    const pending=api.maybeNudge()
    await assertSignal(()=>checks.length===5)
    history.replaceState(null,'','#/chat/elsewhere')
    window.dispatchEvent(new Event('wos:chat-route'))
    hold.resolve(json({paused:false}))
    outcomes.push(checks.at(-1).aborted,await pending,posts.length)
    hold=null;paused=false
    const results=await Promise.all(Array.from({length:8},()=>api.maybeNudge()))
    outcomes.push(results.filter(Boolean).length,posts.slice(),await api.maybeNudge(),checks.length)
    media.audioEl.dispatchEvent(new Event('pause'))
    timerCount.push(triggers.size)
    outcomes.push(timerCount)
    // The React host may be replaced after the URL change.
    history.replaceState(null,'','#/call/local')
    window.dispatchEvent(new Event('wos:call-route'))
    document.querySelector('#root').innerHTML='<div class="call"><div class="top"></div></div>'
    await assertSignal(()=>document.querySelector('.ywa-callviz'))
    const first=document.querySelector('.call')
    first.outerHTML='<div class="call"><div class="top"></div></div>'
    await assertSignal(()=>document.querySelector('.ywa-callviz'))
    history.replaceState(null,'','#/chat/elsewhere')
    window.dispatchEvent(new Event('wos:call-route'))
    document.querySelector('#root').innerHTML='<div class="composer"></div>'
    await assertSignal(()=>document.querySelector('.ywa-chat-btn'))
    return outcomes
  })
  assert.deepEqual(actions,[false,false,0,false,0,false,0,false,0,true,false,0,true,false,0,
    1,['/api/conversations/elsewhere/music-nudge'],false,6,[1,0,1,0]])
  console.log('✓ idle playback, zero observer loop, view replacement, interrupted or denied permission, one dispatch and cooldown')
  assert.deepEqual(errors,[])
}finally{await browser.close();srv.close()}
