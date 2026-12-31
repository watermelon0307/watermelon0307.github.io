// Full desktop, throwaway SQLite, local requests only. Keep a real pointer
// down while independent messages arrive and verify subsequent privacy changes.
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
      yowen_session:JSON.stringify({id:'u_notify_list',login:'fixture',nick:'測試'})}))localStorage.setItem(k,v)
  })
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.WarmthOS?.homeReady&&WarmthOS.visible&&window.WarmthNotify&&
    window.WarmthIsland&&window.__yuwenLocal?.ok&&window.YWVecMemApp?.db,null,{timeout:45000})
  await page.evaluate(()=>{
    YWPreferences.save({notify:true,preview:'full',dnd:false})
    const {db,bus,now}=YWVecMemApp,at=now().getTime()
    const data=window.notices={queries:[],at}
    db.tx(()=>{
      db.setSetting('yw:initMode','none')
      db.setSetting('angel:sim',false)
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES('fixture','小晴','custom',?,?,?)",
        JSON.stringify({proactiveOff:true}),at,at)
      const intro='不應該讀取的背景設定'.repeat(76)
      for(let i=0;i<500;i++){
        const group=i<80
        const branch=i===81
        db.run("INSERT INTO conversations(id,type,title,members,settings,last_message_at,last_read_at,pinned,created_at) VALUES(?,?,?,?,?,?,?,?,?)",
          'room'+i,group?'group':'direct',group?'討論 '+i:'私人對話 '+i,
          JSON.stringify(group?['fixture','other']:i<=81?['fixture']:['who'+i]),
          JSON.stringify({intro,...(branch?{branchOf:'room80'}:{})}),at-i,0,+branch,at-i)
        db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,'fixture','text',?,?)",
          'line'+i,'room'+i,'原始訊息 '+i,at-i)
      }
    })
    const fetchLocal=window.fetch
    window.fetch=async(input,init)=>{
      if(typeof input!=='string'||!input.startsWith('/api/conversations'))return fetchLocal(input,init)
      const then=performance.now()
      const res=await fetchLocal(input,init)
      const ms=performance.now()-then
      const body=await res.clone().text()
      data.queries.push({url:input,ms:Math.round(ms),bytes:new TextEncoder().encode(body).length,
        private:/原始訊息|不應該讀取|私人對話/.test(body),count:JSON.parse(body).length})
      return res
    }
    data.say=(i,id='line'+i,createdAt=at-i,type='message')=>bus.publish({type,message:{
      id,conversationId:'room'+i,sender:'fixture',kind:'text',content:'提示 '+id,createdAt
    }})
    for(let i=39;i>=0;i--)data.say(i)
  })
  const wait=fn=>page.waitForFunction(fn,null,{timeout:20000})
  const frame=()=>page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))))
  await wait(()=>WarmthNotify.total()===40)
  await page.evaluate(()=>WarmthNotify.open('n'))
  await wait(()=>document.querySelectorAll('.wos-nc-card').length===40&&
    document.querySelector('.wos-nc-card b').textContent==='小晴 · 討論 0')
  await page.evaluate(async()=>{await Promise.allSettled(document.getAnimations()
    .filter(a=>a.effect?.target?.matches('.wos-nc-sheet')).map(a=>a.finished))})
  const view=page.locator('.wos-nc-card')
  const btn=view.nth(1).locator('[data-a="open"]')
  await btn.focus()
  await page.evaluate(()=>{
    const d=notices
    d.rows=[...document.querySelectorAll('.wos-nc-card')]
    d.target=d.rows[1]
    d.focus=document.activeElement
    d.churn=0
    d.observe=new MutationObserver(records=>{
      for(const record of records)for(const node of record.removedNodes)
        if(node.nodeType===1)d.churn+=Number(node.matches('.wos-nc-card'))+node.querySelectorAll('.wos-nc-card').length
    })
    d.observe.observe(document.getElementById('wos-nc'),{subtree:true,childList:true})
  })
  const box=await btn.boundingBox()
  const x=box.x+box.width*.82,y=box.y+box.height*.5
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x-60,y,{steps:3})
  await wait(()=>notices.target.classList.contains('drag'))
  await page.evaluate(()=>{
    for(let i=0;i<12;i++)notices.say(30,'update'+i,notices.at+100+i)
  })
  await wait(()=>document.querySelector('.wos-nc-card .wos-nc-p')?.textContent==='提示 update11')
  await frame()
  const state=await page.evaluate(()=>({
    retained:notices.rows.filter(n=>n.isConnected).length,stable:notices.target.isConnected,
    focus:notices.focus.isConnected,removed:notices.churn,queries:notices.queries.slice(0,2)
  }))
  await page.mouse.move(x-170,y,{steps:4})
  await page.mouse.up()
  await page.evaluate(async()=>{await Promise.allSettled(document.getAnimations()
    .filter(a=>a.effect?.target?.matches('.wos-nc-card')).map(a=>a.finished))})
  await frame()
  console.log('40 notifications and 12 replacements',state,'remaining',await view.count())
  assert.equal(state.retained,39)
  assert.equal(state.stable,true)
  assert.equal(state.focus,true)
  assert.ok(state.removed<=12)
  assert.equal(await view.count(),39)
  assert.equal(await page.locator('.wos-nc-card .wos-nc-p').filter({hasText:/^提示 line1$/}).count(),0)
  assert.equal(state.queries.length,1)
  assert.equal(state.queries[0].private,false)
  assert.equal(state.queries[0].count,40)
  assert.ok(state.queries[0].bytes<6500)
  assert.equal(state.queries[0].url,'/api/conversations?view=notices')
  // A newer delivery to the same grouped conversation must not inherit a
  // swipe directed at the old notification, even at the same timestamp.
  const topBox=await view.first().locator('[data-a="open"]').boundingBox()
  const tx=topBox.x+topBox.width*.82,ty=topBox.y+topBox.height/2
  await page.mouse.move(tx,ty)
  await page.mouse.down()
  await page.mouse.move(tx-140,ty,{steps:4})
  await wait(()=>document.querySelector('.wos-nc-card')?.classList.contains('drag'))
  await page.evaluate(()=>notices.say(30,'replaced',notices.at+111))
  await wait(()=>document.querySelector('.wos-nc-card .wos-nc-p')?.textContent==='提示 replaced')
  await page.mouse.up()
  await frame()
  assert.equal(await view.count(),39)
  assert.equal(await page.evaluate(()=>WarmthNotify.isOpen()),true)
  // Redact already-rendered cards and their accessibility text. Restoring
  // previews later cannot bring back previously scrubbed text.
  await page.evaluate(()=>YWPreferences.save({preview:'name'}))
  await wait(()=>!document.querySelector('#wos-nc-pn').outerHTML.includes('提示 '))
  assert.equal(await view.count(),39)
  await page.evaluate(()=>YWPreferences.save({preview:'full'}))
  await frame()
  assert.equal(await page.evaluate(()=>document.querySelector('#wos-nc-pn').outerHTML.includes('提示 ')),false)

  await page.evaluate(()=>WarmthNotify.open('c'))
  await wait(()=>document.querySelector('#wos-nc-pc [data-a=pause]')?.disabled===false)
  assert.deepEqual(await page.evaluate(()=>{
    const tile=document.querySelector('#wos-nc-pc [data-a=dnd]')
    tile.focus()
    const before=WarmthNotify.total()
    WarmthNotify.timer()
    return [tile.isConnected,tile===document.activeElement,WarmthNotify.total()-before,
      document.querySelector('.wos-nc-cnt').textContent]
  }),[true,true,1,'40'])
  await page.evaluate(()=>WarmthNotify.close(true))
  const scope=await page.evaluate(async()=>{
    const {db}=YWVecMemApp
    db.tx(()=>{
      db.run(`UPDATE conversations SET members='[ "fixture" ]' WHERE id='room80'`)
      db.run("UPDATE conversations SET type='story',last_message_at=0 WHERE id='room82'")
      db.run("UPDATE messages SET kind='thinking' WHERE id='line83'")
      db.run("UPDATE messages SET deleted_at=created_at WHERE id='line84'")
      db.run("UPDATE messages SET sender='user' WHERE id='line85'")
      db.run("UPDATE conversations SET last_read_at=last_message_at WHERE id='room86'")
      db.run("INSERT INTO turns(id,conversation_id,active_variant,variant_count,created_at) VALUES('t','room87',1,2,1)")
      db.run("UPDATE messages SET turn_id='t' WHERE id='line87'")
      db.run("UPDATE messages SET kind='tool' WHERE id='line88'")
    })
    const request=async keys=>{
      const headers=keys===null?{}:{'x-yw-notices':typeof keys==='number'?'%':encodeURIComponent(JSON.stringify(keys))}
      const r=await fetch('/api/conversations?view=notices',{cache:'no-store',headers})
      return [r.status,r.headers.get('cache-control'),await r.json()]
    }
    const [status,cache,direct]=await request('fixture')
    const ids=Array.from({length:10},(_,i)=>'room'+(80+i))
    const rows=(await request(ids.concat('room80')))[2]
    const legacy=(await (await fetch('/api/conversations',{cache:'no-store'})).json()).filter(row=>ids.includes(row.id))
    const parity=legacy.every(r=>rows.find(v=>v.id===r.id)?.unread===Number(r.unread>0))
    const invalid=[]
    for(const k of [null,0,{},[''],[true],Array(101).fill('room2')]) invalid.push((await request(k))[0])
    db.run("UPDATE turns SET active_variant=0 WHERE id='t'")
    return {status,cache,direct,parity,count:rows.length,fields:Object.keys(rows[0]).sort(),invalid,
      active:(await request(['room87']))[2][0].unread,unread:rows.filter(v=>v.unread).map(v=>v.id).sort()}
  })
  console.log('notice scope and inbox parity',scope)
  assert.deepEqual(scope,{status:200,cache:'private, no-store',direct:{id:'room80'},parity:true,count:9,
    fields:['id','lastMessageAt','title','type','unread'],invalid:Array(6).fill(400),active:1,unread:['room80','room81','room89']})
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
  srv.close()
}
