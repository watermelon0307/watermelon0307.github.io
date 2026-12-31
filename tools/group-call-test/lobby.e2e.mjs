// A cold group call must not read the entire inbox or roster. Delay a
// successful response across an actual foreground switch and owner change.
// Only the loopback desktop, local synthetic data and simulated audio input run.
import assert from 'node:assert/strict'
import {localBrowser} from '../check/browser-fixture.mjs'

const {page,browser,base,srv}=await localBrowser({width:390,height:844})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.setDefaultTimeout(16000)
const prep='warmth.gcall.conv'
const active=page.frameLocator('.wos-win.top[data-page="GroupCall"] iframe').first()
const lobby=active.locator('.gc-lobby')
const next=async id=>{
  await page.evaluate(()=>WarmthOS.nav('Notes.dc.html'))
  await page.waitForFunction(()=>WarmthOS.current==='Notes'&&!!document.querySelector('.top.ready[data-page="Notes"]'))
  await page.evaluate(([key,id])=>{
    sessionStorage.setItem(key,id)
    WarmthOS.back()
  },[prep,id])
  await page.waitForFunction(()=>WarmthOS.current==='GroupCall')
}
try{
  await page.addInitScript(()=>{
    if(window!==top)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [k,v]of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'gc_lobby',login:'test',nick:'測試'})
    }))localStorage.setItem(k,v)
  })
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady,null,{timeout:65000})
  await page.evaluate(({key,legacy})=>{
    const {db}=YWVecMemApp,now=Date.now()-86400000
    const secret='not-for-lobby'
    const role=(id,data={})=>db.run(
      'INSERT INTO characters(id,name,avatar,data,created_at,updated_at) VALUES(?,?,?,?,?,?)',
      id,'角色'+id,'',JSON.stringify({proactiveOff:true,occupation:secret,...data}),now,now)
    const room=(id,title,who,settings={},direct=false)=>db.run(
      'INSERT INTO conversations(id,type,title,members,settings,created_at,last_message_at) VALUES(?,?,?,?,?,?,?)',
      id,direct?'direct':'group',title,JSON.stringify(who),JSON.stringify(settings),now,now)
    db.tx(()=>{
      db.setSetting('yw:initMode','none')
      for(const id of ['a','b','c'])role(id)
      role('away',{blocked:{at:now}})
      room('call_one','觀星',['a','b','away'],{myNick:'我',nicknames:{a:'甲',other:secret},muted:['b','other'],
        quietMembers:['b'],quiet:true,speakerOrder:'parallel',parallelism:3,privateNote:secret})
      room('call_two','讀書',['c'])
      room('main','一對一',['a'],{vnArt:{normal:'/avatars/aetheran.webp',happy:secret},privateNote:secret},true)
      db.run('UPDATE conversations SET members=? WHERE id=?',' [ "a" ] ','main')
      room('branch','分支',['a'],{vnArt:{normal:secret},branchOf:'main'},true)
      room('blocked','離線',['away'],{vnArt:{normal:secret}},true)
      const noise=secret+'.'.repeat(4096)
      for(let i=0;i<240;i++){
        const id='extra'+i
        role(id,{occupation:secret})
        room('direct'+i,secret,[id],{note:noise,vnArt:{normal:secret}},true)
      }
    })
    if(legacy)delete __yuwenLocal.groupCallLobby
    sessionStorage.setItem(key,'call_one')
    const original=fetch
    const probe=window.lobbyProbe={rows:[],armed:false,held:false,aborted:0,checks:0}
    window.fetch=async function(path,init){
      const resp=await original.apply(window,arguments)
      const url=String(path)
      if(!['/api/conversations','/api/characters?view=group'].includes(url)&&
          !url.endsWith('?view=call-lobby'))return resp
      const body=await resp.clone().text()
      probe.rows.push({url,status:resp.status,bytes:new TextEncoder().encode(body).length,
        noStore:resp.headers.get('cache-control')?.includes('no-store'),private:body.includes(secret)})
      if(probe.armed&&url.startsWith('/api/conversations')){
        probe.armed=false
        await new Promise(resolve=>{
          probe.held=true
          probe.resume=()=>{probe.held=false;resolve()}
          init?.signal?.addEventListener('abort',()=>probe.aborted++,{once:true})
        })
      }
      return resp
    }
    WarmthOS.nav('GroupCall.html')
  },{key:prep,legacy:process.env.LOBBY_LEGACY==='1'})
  await lobby.locator('h1').getByText('觀星').waitFor()
  const log=await page.evaluate(()=>lobbyProbe.rows)
  console.log('lobby queries',log.length,'bytes',log.reduce((n,row)=>n+row.bytes,0),'unrelated data',log.some(r=>r.private))
  if(process.env.LOBBY_LEGACY==='1'){
    assert.ok(log.some(r=>r.url==='/api/conversations'))
    assert.ok(log.some(r=>r.url==='/api/characters?view=group'))
  } else {
    assert.deepEqual(log.map(r=>r.url),['/api/conversations/call_one?view=call-lobby'])
    assert.ok(log[0].noStore&&!log[0].private&&log[0].bytes<1800)
    const result=await page.evaluate(async()=>{
      const read=id=>fetch('/api/conversations/'+id+'?view=call-lobby')
      const first=await (await read('call_one')).json()
      const invalid=await read('main')
      return {first,invalid:invalid.status}
    })
    const {room,people,art}=result.first
    assert.deepEqual(people.map(c=>c.id).sort(),['a','b'])
    assert.deepEqual(room.members,['a','b'])
    assert.equal(room.settings.nicknames.a,'甲')
    assert.deepEqual(room.settings.muted,['b'])
    assert.deepEqual(room.settings.quietMembers,['b'])
    assert.equal(room.settings.quiet,true)
    assert.equal(room.settings.speakerOrder,'parallel')
    assert.equal(room.settings.parallelism,3)
    assert.deepEqual(art,{a:'/avatars/aetheran.webp'})
    assert.equal(result.invalid,404)
  }
  // Delay the transport AFTER the previous card has reached local SQLite.
  // Going to another app must invalidate the old click, even if we return
  // to the same lobby before that transport resolves.
  const start=active.locator('[data-c=start]')
  const hang=active.locator('[data-c=hang]')
  const receipt=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.gcall.open')))
  await page.waitForFunction(()=>window.YWSTT)
  await page.evaluate(()=>{
    const p=lobbyProbe
    p.listen=0
    p.ended=[]
    p.endDelayed=true
    p.busy=false
    Object.defineProperty(YWSTT,'canListen',{configurable:true,get:()=>true})
    YWSTT.auto=()=>{p.listen++;return ()=>{}}
    const send=fetch
    window.fetch=async function(path,init){
      const result=await send.apply(this,arguments)
      if(String(path).endsWith('/group-call/end')){
        p.ended.push({url:String(path),status:result.status})
        if(p.endDelayed){
          p.endDelayed=false
          await new Promise(resolve=>{
            p.busy=true
            p.release=()=>{p.busy=false;resolve()}
          })
        }
      }
      return result
    }
    localStorage.setItem('warmth.gcall.open',JSON.stringify({
      conv:'call_two',id:'gc_old_paused',tab:'other',held:true,at:Date.now(),seconds:13
    }))
  })
  const release=()=>page.evaluate(async()=>{
    lobbyProbe.release()
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))
  })
  await start.click()
  await page.waitForFunction(()=>lobbyProbe.busy)
  await next('call_one')
  await lobby.waitFor()
  await release()
  assert.equal(await page.evaluate(()=>lobbyProbe.listen),0,'leaving cancels the original microphone request')
  assert.equal(await receipt(),null)
  await start.click()
  await hang.waitFor()
  const first=await receipt()
  assert.equal(first.conv,'call_one')
  assert.equal(await page.evaluate(()=>lobbyProbe.listen),1)
  await page.evaluate(()=>{lobbyProbe.endDelayed=true})
  await hang.click()
  await page.waitForFunction(()=>lobbyProbe.busy)
  await next('call_two')
  await lobby.locator('h1').getByText('讀書').waitFor()
  // Another tab has a new recovery pointer while the older POST is in flight.
  await page.evaluate(()=>{
    localStorage.setItem('warmth.gcall.open',JSON.stringify({
      conv:'call_two',id:'gc_new_paused',tab:'other',held:true,at:Date.now(),seconds:71
    }))
  })
  await release()
  assert.equal((await receipt())?.id,'gc_new_paused','an old end response cannot forget a newer call')
  await start.click()
  await active.locator('[data-c=back]').waitFor()
  assert.equal(await page.evaluate(()=>lobbyProbe.listen),1,'re-open paused calls without device input')
  await hang.click()
  await active.locator('.gc-over [data-c=leave]:enabled').waitFor()
  assert.equal(await receipt(),null)
  assert.ok(await page.evaluate(()=>lobbyProbe.ended.every(r=>r.status===200)))
  await next('call_one')
  await lobby.locator('h1').getByText('觀星').waitFor()
  // A delayed duplicate hang-up in the SAME room must not stop the
  // turn that belongs to the new call. Stay entirely in the local provider.
  if(process.env.LOBBY_LEGACY!=='1'){
    await page.evaluate(async()=>{
      const p=lobbyProbe,app=YWVecMemApp
      app.llm.providerStatus=()=>({active:{provider:'mock'}})
      app.llm.get=()=>({name:'probe',ywSrc:{official:true},stream:async input=>{
        if(input.purpose!=='chat')return ''
        p.current=input.signal
        await new Promise(resolve=>{
          p.releaseTurn=resolve
          input.signal.addEventListener('abort',resolve,{once:true})
        })
        return ''
      }})
      p.post=(path,body)=>fetch('/api/'+path,{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
      })
      const res=await p.post('conversations/call_one/group-call/round',{call:{id:'gc_active_now',max:1}})
      if(!res.ok)throw Error('cannot queue group turn '+res.status)
    })
    await page.waitForFunction(()=>!!lobbyProbe.releaseTurn)
    const late=await page.evaluate(async id=>{
      const p=lobbyProbe
      const end=await (await p.post('conversations/call_one/group-call/end',{id,seconds:10})).json()
      const stopped=await (await p.post('generation/stop',{conversationId:'call_one',groupCallId:id})).json()
      return {aborted:p.current.aborted,duplicate:end.duplicate,stopped:stopped.stopped}
    },first.id)
    assert.deepEqual(late,{aborted:false,duplicate:true,stopped:0},'older hang-up does not cancel a newer turn')
    const stopped=await page.evaluate(async()=>{
      const p=lobbyProbe
      const res=await p.post('generation/stop',{conversationId:'call_one',groupCallId:'gc_active_now'})
      return {stopped:(await res.json()).stopped,aborted:p.current.aborted}
    })
    assert.deepEqual(stopped,{stopped:1,aborted:true},'own group call is still cancellable')
  }
  // A stale hang-up banner has no authority over a replacement receipt.
  await page.evaluate(()=>{
    const p=lobbyProbe
    p.replaceOpen=id=>localStorage.setItem('warmth.gcall.open',JSON.stringify({
      conv:'call_one',id,tab:'previous',held:true,at:Date.now(),seconds:10
    }))
    p.replaceOpen('gc_strip_old')
    sessionStorage.setItem('warmth.group.open','call_one')
    WarmthOS.nav('Group.html')
  })
  const group=page.frameLocator('.wos-win.top[data-page="Group"] iframe').first()
  const banner=group.locator('.g-callbar [data-gcall=end]')
  await banner.waitFor()
  const n=await page.evaluate(()=>lobbyProbe.ended.length)
  await banner.evaluate(b=>{
    top.lobbyProbe.replaceOpen('gc_strip_new')
    b.click()
  })
  await banner.waitFor({state:'hidden'})
  assert.equal((await receipt())?.id,'gc_strip_new')
  assert.equal(await page.evaluate(()=>lobbyProbe.ended.length),n,'cannot hang up a different call')
  await page.evaluate(()=>{
    localStorage.removeItem('warmth.gcall.open')
    WarmthOS.back()
  })
  await lobby.locator('h1').getByText('觀星').waitFor()
  await page.evaluate(()=>{lobbyProbe.armed=true})
  await next('call_two')
  await page.waitForFunction(()=>lobbyProbe.held)
  await next('call_one')
  await page.evaluate(()=>lobbyProbe.resume())
  await lobby.locator('h1').getByText('觀星').waitFor()
  assert.equal(await page.evaluate(()=>lobbyProbe.aborted),1,'the previous lobby was cancelled')
  await page.evaluate(()=>{lobbyProbe.armed=true})
  await next('call_two')
  await page.waitForFunction(()=>lobbyProbe.held)
  await page.evaluate(()=>{
    document.dispatchEvent(new Event('yowen:logout'))
    window.dispatchEvent(new Event('yowen:logout'))
    lobbyProbe.resume()
  })
  await page.waitForFunction(()=>lobbyProbe.aborted===2)
  assert.equal(await lobby.count(),0)
  assert.deepEqual(errors,[])
  console.log('PASS group lobby, filtered roles, cancelled reads and account isolation')
} finally {
  await browser.close()
  srv.close()
}
