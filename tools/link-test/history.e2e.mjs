// End-to-end with local Auth, PostgreSQL, PostgREST and Realtime only.
// All participants, role profiles, messages and membership changes are disposable.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {account,openPeer,running} from './isolated.mjs'

const width=Number(process.env.DIRECT_WIDTH||390)
const shots=process.env.PRACTICE_SHOTS
const mode=process.env.PRACTICE_MODE||'search'
const label=(process.env.TABLE_WEBKIT?'wk':'c')+width+'-'+mode
const secret='NEVER_SEND_LOOKUP_'+randomUUID()
const client=()=>randomUUID()

async function main(){
  const host=await account('晴光'), reader=await account('小文'), peer=await account('小文')
  for(const u of [reader,peer]){
    await host.rpc('request',{p_code:u.me.code})
    await u.rpc('respond',{p_id:(await u.rpc('requests')).incoming[0].id,p_accept:true})
  }
  const {room}=await host.rpc('group_create',{p_name:'週末攝影社',p_ids:[reader.me.id,peer.me.id]})
  const arm={p_room:room}
  const send=(u,p_body,p_kind='text',p_meta={})=>u.rpc('send',{...arm,p_kind,p_body,p_meta,p_client_id:client()})
  for(const u of [reader,peer])await u.rpc('guest_set',{...arm,p_name:'青禾',p_key:'light'})
  const {epoch}=await host.rpc('ai',arm)
  for(const u of [host,reader,peer])await u.rpc('ai',{...arm,p_consent:true,p_expected:epoch})
  const old=await send(host,'出發前再確認，原定集合地點在西側入口。')
  const archive=await send(host,'','asset',{name:'plan.txt',mime:'text/plain',data:Buffer.from('PRIVATE_CALENDAR_TEXT').toString('base64')})
  const voice=await send(host,'語音筆記，記得帶乾淨的拭鏡布。','voice')
  const lines=[]
  for(let i=0;i<42;i++)lines.push(await send(i%2?peer:reader,'底片攝影筆記，第 '+(i+1)+' 張'))
  const f=await send(reader,'','asset',{name:'film.txt',mime:'text/plain',data:Buffer.from('PRIVATE_ATTACHMENT_TEXT').toString('base64')})
  const mine=await send(reader,'先拍海面倒影，再找個地方曬照片。','bot',{epoch})
  const theirs=await send(peer,'逆光也可以拍！用手擋一下鏡頭上緣。','bot',{epoch})
  const recent=await send(host,'把觀察寫下來。'.repeat(26)+'昨日的ﾌｨﾙﾑ與全形 ＡＢＣ <mark>文字</mark> 都在這。')
  const change=await send(host,'再看一次這張試拍的照片')
  const side=await reader.rpc('direct',{p_friend:host.me.id})
  const dm=await host.rpc('send',{p_room:side.room,p_kind:'text',p_body:'只給你看的練習照',p_client_id:client()})
  const p=await openPeer(reader,width,{exactViewport:true})
  p.setDefaultTimeout(13000)
  const lookup=[],other=[]
  let leaked=false,downloads=0
  p.on('request',r=>{
    if(r.url().includes(secret)||r.postData()?.includes(secret))leaked=true
    if(r.method()!=='POST')return
    const name=/\/rpc\/warmth_link_(\w+)$/.exec(r.url())?.[1]
    if(name==='asset')downloads++
    if(name==='history_page'||name==='history')lookup.push({name,args:r.postDataJSON()})
    if(['send','send_turn','begin_turn','guest_set','direct_guest'].includes(name)||r.url().includes('/functions/v1/llm'))other.push(name)
  })
  const frame=p.frameLocator('iframe[src*="Link.html"]').last()
  const q=s=>frame.locator(s)
  const input=q('#lk-q'),out=q('#lk-sr'),type=q('select[aria-label=訊息類型]')
  const row=id=>out.locator('[data-id="'+id+'"]')
  const waitText=s=>out.getByText(s,{exact:false}).first().waitFor()
  const tap=a=>q('[data-a="'+a+'"]').first().tap()
  const shot=async(name)=>{
    await q('#lkroot').evaluate(async n=>{
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
      await document.fonts.ready
      n.querySelectorAll(':scope *').forEach(x=>x.getAnimations().forEach(a=>{
        if(a.playState==='running'&&a.effect?.getComputedTiming().endTime<1800)a.finish()
      }))
    })
    const bad=await q('#lkmain').evaluate(n=>[n,...n.querySelectorAll('.lk-body,.lk-list,.lk-tx,.lk-inrow')].filter(x=>x.scrollWidth>x.clientWidth+2).map(x=>x.className))
    assert.deepEqual(bad,[])
    if(shots){await mkdir(shots,{recursive:true});await p.screenshot({path:join(shots,'lookup-'+label+'-'+name+'.png')})}
  }
  const open=async()=>{
    await tap('info')
    await tap('search')
    await out.getByText('顯示近期訊息').waitFor()
  }
  const find=async(s,r)=>{
    await input.fill(s)
    await input.press('Enter')
    await row(r.id).waitFor()
  }
  await p.evaluate(()=>WarmthOS.nav('Link.html',{}))
  await q('#lk-home .lk-row.room[data-id="'+room+'"]').tap()
  await q('#lk-msgs .lk-msg[data-id="'+change.id+'"]').waitFor()
  const draft='還沒送出的私人筆記'
  await q('#lk-in').fill(draft)
  if(mode==='search'){
    const safe=await q('#lk-in').evaluate(el=>{
      // Keep the touch-enabled browser for the other steps but exercise
      // the desktop Enter shortcut here as if a fine pointer was attached.
      const media=window.matchMedia
      window.matchMedia=function(query){
        return query==='(hover: hover) and (pointer: fine)'?{matches:true}:media.call(window,query)
      }
      try{
        const held=new KeyboardEvent('keydown',{key:'Enter',repeat:true,bubbles:true,cancelable:true})
        const consumed=new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true})
        consumed.preventDefault()
        el.dispatchEvent(held)
        el.dispatchEvent(consumed)
        return {blocked:held.defaultPrevented,kept:el.value}
      }finally{window.matchMedia=media}
    })
    assert.deepEqual(safe,{blocked:true,kept:draft})
  }
  await open()
  assert.equal(lookup.length,0)
  if(mode==='search'){
    await input.fill(secret)
    await waitText('沒有符合的可見訊息')
    assert.equal(lookup.length,1)
    const busy=await input.evaluate(el=>{
      const flag=k=>document.querySelector('#lk-sr').getAttribute(k)
      const held=new KeyboardEvent('keydown',{key:'Enter',repeat:true,bubbles:true,cancelable:true})
      el.dispatchEvent(held)
      return {prevented:held.defaultPrevented,busy:flag('aria-busy')}
    })
    await p.waitForTimeout(250)
    console.log('Search with held Enter',busy,'reads',lookup.length)
    assert.deepEqual(busy,{prevented:true,busy:null})
    assert.equal(lookup.length,1)
    assert.equal(await input.evaluate((el,secret)=>[localStorage,sessionStorage].some(s=>JSON.stringify(s).includes(secret)),secret),false)
    await input.fill('')
    await type.selectOption('bot')
    await row(mine.id).waitFor()
    await row(theirs.id).waitFor()
    assert.equal(await out.locator('.lk-row').count(),2)
    assert.match(await row(mine.id).innerText(),/青禾.*由 你 帶來/)
    assert.match(await row(theirs.id).innerText(),/青禾.*由 小文.* 帶來/)
    await shot('roles')
    const member=q('.lk-lookup-person')
    await member.selectOption(peer.me.id)
    await row(theirs.id).waitFor()
    assert.equal(await row(mine.id).count(),0)
    assert.equal(lookup.some(r=>JSON.stringify(r.args).includes(peer.me.id)),false)
    await shot('member')
    await member.selectOption(reader.me.id)
    await find('青禾',mine)
    assert.equal(await row(theirs.id).count(),0)
    await member.selectOption('')
    await input.fill('')
    await type.selectOption('human')
    await row(recent.id).waitFor()
    assert.equal(await row(theirs.id).count(),0)
    await type.selectOption('files')
    await find('film',f)
    assert.match(await row(f.id).innerText(),/film\.txt/)
    assert.doesNotMatch(await out.innerText(),/PRIVATE_ATTACHMENT_TEXT/)
    await type.selectOption('all')
    await find('底片攝影',lines.at(-1))
    await out.getByText('更早的訊息').scrollIntoViewIfNeeded()
    await shot('pages')
    assert.equal(await out.locator('.lk-row').count(),12)
    await out.getByText('更早的訊息').tap()
    await row(lines.at(-13).id).waitFor()
    assert.equal(await row(lines.at(-12).id).count(),0)
    await out.getByText('上一頁').tap()
    await row(lines.at(-1).id).waitFor()
    const date=q('input[type=date]')
    await date.fill('2001-03-17')
    await waitText('沒有符合的可見訊息')
    await date.fill('')
    await find('原定集合',old)
    await shot('line')
    await row(old.id).tap()
    await q('#lksheet.on').getByText(/原訊息/).waitFor()
    assert.match(await q('#lksheet').innerText(),/西側入口/)
    await shot('old')
    await tap('sheet-close')
    await q('#lksheet').waitFor({state:'hidden'})
    await find('ふぃるむ',recent)
    assert.equal(await row(recent.id).locator('mark').innerText(),'ﾌｨﾙﾑ')
    assert.match(await row(recent.id).innerText(),/<mark>文字<\/mark>/)
    await shot('recent')
    await row(recent.id).tap()
    await q('.lk-msg.hi[data-id="'+recent.id+'"]').waitFor()
    assert.equal(await q('#lk-in').inputValue(),draft)
  }else if(mode==='privacy'){
    await find('再看一次',change)
    await host.rpc('manage',{p_id:change.id,p_action:'edit',p_body:'拍攝時間有更動'})
    await waitText('重新搜尋')
    assert.doesNotMatch(await out.innerText(),/再看一次/)
    await shot('updated')
    await find('時間有更動',change)
    await host.rpc('recall',{p_id:change.id})
    await waitText('重新搜尋')
    assert.doesNotMatch(await out.innerText(),/時間有更動/)
    await find('原定集合',old)
    await row(old.id).tap()
    await q('#lksheet').getByText(/原訊息/).waitFor()
    await reader.rpc('clear',arm)
    await q('#lksheet').waitFor({state:'hidden'})
    await waitText('重新搜尋')
    assert.doesNotMatch(await out.innerText(),/西側入口/)
    await out.getByRole('button',{name:'重新搜尋'}).tap()
    await waitText('沒有符合的可見訊息')
    const after=await send(peer,'從天橋上也看得到河堤')
    await find('河堤',after)
    await host.rpc('remove',{...arm,p_user:reader.me.id})
    await out.waitFor({state:'detached'})
    assert.equal(await q('#lkroot').getByText(/從天橋上/).count(),0)
  }else if(mode==='direct'){
    await find('試拍的照片',change)
    await tap('back')
    await q('.v-info').waitFor()
    await tap('back')
    await q('.v-chat').waitFor()
    await tap('back')
    await q('#lk-home .lk-row.room[data-id="'+side.room+'"]').tap()
    await q('#lk-msgs .lk-msg[data-id="'+dm.id+'"]').waitFor()
    await open()
    assert.equal(await input.inputValue(),'')
    assert.equal(await out.locator('.lk-row').count(),0)
    assert.equal(await q('.lk-lookup-person').count(),0)
    assert.equal(await type.locator('option[value=bot]').count(),0)
    await input.fill('試拍的照片')
    await waitText('沒有符合的可見訊息')
    await find('練習照',dm)
    await row(dm.id).tap()
    await q('.lk-msg.hi[data-id="'+dm.id+'"]').waitFor()
    assert.equal(await q('#lk-in').inputValue(),'')
    assert.equal(lookup[0].args.p_room,room)
    assert.ok(lookup.slice(1).every(x=>x.args.p_room===side.room))
    assert.equal(downloads,0)
  }else if(mode==='archive'){
    await find('語音筆記',voice)
    await row(voice.id).tap()
    await q('#lksheet.on').getByText(/記得帶乾淨的拭鏡布/).waitFor()
    await tap('sheet-close')
    await q('#lksheet').waitFor({state:'hidden'})
    await find('plan',archive)
    assert.equal(downloads,0)
    await row(archive.id).tap()
    await q('#lksheet.on').getByText('plan.txt').waitFor()
    assert.equal(downloads,0)
    await q('#lksheet').getByText('載入附件').tap()
    await q('#lksheet.on .lk-media a').waitFor()
    assert.equal(downloads,1)
    const blob=await q('#lksheet .lk-media a').evaluate(async a=>({name:a.download,body:await (await fetch(a.href)).text()}))
    assert.deepEqual(blob,{name:'plan.txt',body:'PRIVATE_CALENDAR_TEXT'})
    await host.rpc('recall',{p_id:archive.id})
    await q('#lksheet').waitFor({state:'hidden'})
    await waitText('重新搜尋')
    assert.equal(await q('#lksheet .lk-media').count(),0)
    assert.equal(await row(archive.id).count(),0)
    await find('原定集合',old)
    await p.evaluate(()=>WarmthOS.home())
    await p.locator('.wos-win.top[data-page=Home] iframe').first().waitFor()
    await p.waitForFunction(()=>{
      const link=document.querySelector('.wos-win[data-page=Link] iframe')
      return !link||link.contentWindow.WarmthLink?.hidden()
    })
    if(await input.count()){
      assert.equal(await input.inputValue(),'')
      assert.equal(await out.locator('.lk-row').count(),0)
    }
  }else if(mode==='legacy'){
    // Run against the prior schema, without the optional projection RPC.
    await find('青禾',mine)
    assert.deepEqual(lookup.map(x=>x.name),['history_page','history'])
    assert.equal(await q('.lk-lookup-person').isVisible(),false)
    await find('原定集合',old)
    assert.equal(lookup.at(-1).name,'history')
    await row(old.id).tap()
    await q('#lksheet.on').getByText(/原訊息/).waitFor()
    assert.match(await q('#lksheet').innerText(),/西側入口/)
  }else if(mode==='race'){
    // Hold only a real, authorized loopback response, never manufacture one.
    async function delay(name){
      let ready,release,retired
      const fetched=new Promise(resolve=>{ready=resolve})
      const gate=new Promise(resolve=>{release=resolve})
      const done=new Promise(resolve=>{retired=resolve})
      const endpoint=process.env.LOCAL_SUPABASE_URL+'/rest/v1/rpc/warmth_link_'+name
      await p.route(endpoint,async route=>{
        try{
          const response=await route.fetch()
          assert.ok(response.ok())
          ready()
          await gate
          await route.fulfill({response}).catch(()=>{})
        }finally{retired()}
      },{times:1})
      return {fetched,async drain(){
        release();await done
        await q('#lkmain').evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
      }}
    }
    const page=await delay('history_page')
    await input.fill('原定集合')
    await input.press('Enter')
    await page.fetched
    await find('試拍的照片',change)
    await page.drain()
    assert.equal(await row(old.id).count(),0)
    assert.equal(await row(change.id).count(),1)
    await find('原定集合',old)
    const load=await delay('manage')
    await row(old.id).tap()
    await load.fetched
    await tap('back')
    await q('.v-info').waitFor()
    await load.drain()
    assert.equal(await q('#lksheet:visible').count(),0)
    assert.equal(await out.count(),0)
    await tap('search')
    await find('底片攝影',lines.at(-1))
    await p.context().setOffline(true)
    await waitText('連線後重試')
    assert.equal(await out.locator('.lk-row').count(),0)
    await p.context().setOffline(false)
    await out.getByRole('button',{name:'重新搜尋'}).tap()
    await row(lines.at(-1).id).waitFor()
    await p.evaluate(()=>WarmthOS.nav('Notes.dc.html',{}))
    await p.locator('.wos-win.top[data-page=Notes] iframe').first().waitFor()
    await p.waitForFunction(()=>{
      const link=document.querySelector('.wos-win[data-page=Link] iframe')
      return !link||link.contentWindow.WarmthLink?.hidden()
    })
    if(await input.count()){
      assert.equal(await input.inputValue(),'')
      assert.equal(await out.locator('.lk-row').count(),0)
    }
  }else throw Error('Unknown lookup test')
  assert.ok(lookup.length>0)
  assert.ok(lookup.every(r=>(mode==='legacy'||r.name==='history_page')&&!Object.hasOwn(r.args,'p_query')&&(r.args.p_room===room||mode==='direct'&&r.args.p_room===side.room)))
  assert.deepEqual(other,[])
  assert.equal(leaked,false)
  assert.equal(reader.errors,0)
  console.log('PASS '+label+' real membership, private terms, scoped history, '+lookup.length+' reads')
}

try{await main()}finally{await Promise.allSettled(running.map(b=>b.close()))}
