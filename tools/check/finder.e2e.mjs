// A real, disposable SQLite save with direct rooms, alternate takes,
// character re-creation, aliases, document moves, and a long message history.
import assert from 'node:assert/strict'
import {withAngel} from './angel-fixture.mjs'
const size=Number(process.env.FIND_ROWS||10000)
await withAngel(async page=>{
 page.setDefaultTimeout(20000)
 const outcomes=await page.evaluate(async({count,timing,mixed})=>{
   const db=YWVecMemApp.db
   sim.now=Date.now()-86400000
   const at=sim.now,apiFind=(body,signal)=>fetch('/api/core/find',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal})
   const send=async body=>{
     const r=await apiFind(body)
     if(!r.ok)throw Error(JSON.stringify([r.status,body,await r.text()]))
     return r.json()
   }
   const status=async body=>(await apiFind(body)).status
   const search=(group,q,after)=>send({op:'search',group,q,after})
   const open=ticket=>send({op:'open',ticket})
   const take=x=>send({op:'take',...x})
   const results={}
   const room=(id,person,settings={},type='direct')=>db.run("INSERT INTO conversations(id,type,title,members,created_at,last_message_at,settings) VALUES(?,?,?,?,?,?,?)",id,type,'潮汐',JSON.stringify([person]),at,at,JSON.stringify(settings))
   const write=(id,room,text,opts={})=>db.run("INSERT INTO messages(id,conversation_id,turn_id,variant,sender,kind,content,meta,created_at,deleted_at) VALUES(?,?,?,?,?,?,?,?,?,?)",id,room,opts.turn||null,opts.variant||0,opts.author||'user',opts.kind||'text',text,JSON.stringify(opts.meta||{}),opts.at||at+400,opts.removed?at:null)
   const names=[
     ['main',{}],['alias',{}],['quiet',{}],['blocked',{blocked:{at:at-1000}}],
     ['hidden',{rel:{hidden:true}}],['lost',{rel:{unfriend:true}}],['masked',{sandbox:true}],
     ['paused',{rel:{pause:{until:at+60000}}}],['without',{rel:{restrict:{dm:false}}}],
     ['sealed',{}],['blockedMe',{blockedMe:{at:at-1000}}],
     ['legacyBlock',{blocked:true}],['legacyBy',{blockedMe:{reason:'舊資料'}}]
   ]
   for(const [id,data] of names){
      angelAdd(id,{...data,persona:'PRIVATE_PERSONA',proactiveOff:true})
      db.run("UPDATE characters SET name=? WHERE id=?",['main','alias'].includes(id)?'波音 Ｂｌｕｅ':'隔離'+id,id)
      room(id+'_room',id,id==='quiet'?{quiet:true}:id==='sealed'?{sealAt:at+500}:{})
      if(!['main','alias'].includes(id))write('locked_'+id,id+'_room','海風_PRIVATE_'+id)
   }
   room('group_room','main',{},'group')
   room('branch','main',{branchOf:'main_room'})
   write('party','group_room','海風_PRIVATE_GROUP')
   write('before','main_room','原始カタカナ ✈︎ 海風')
   for(const [id,opts] of Object.entries({
     deleted:{removed:true},speaker:{author:'alias'},system:{author:'system'},image:{kind:'image'},
     recalled:{meta:{recalled:true}},hidden:{meta:{hidden:true}},quiet:{meta:{noMem:true}},
     rejected:{meta:{rejected:true}},private:{meta:{private:true}},unknown:{turn:'none'},
     first:{turn:'take1',variant:0}
   }))write('skip_'+id,'main_room','海風_PRIVATE_'+id,opts)
   write('think','main_room','<think>海風_PRIVATE_CHAIN</think>等一下')
   db.run("INSERT INTO turns(id,conversation_id,active_variant,variant_count,created_at) VALUES('take1','main_room',1,2,?)",at)
   write('other','main_room','海風與分支',{author:'main',turn:'take1',variant:1})
   write('voice','branch','上傳的語音',{author:'main',kind:'voice',
     meta:{transcript:'我們說的海風 [[工具 只有原始資料才有]]'}})
   write('phone','main_room','沒事 [[手機 檢查=私人標記]]',{author:'main'})
   write('malformed','main_room','早安 [[記帳 私人標記',{author:'main'})
   write('verylong','main_room','⛵️'.repeat(200)+'秘密'.repeat(50)+'海風'+'.'.repeat(400),{meta:{inner:'PRIVATE_META'}})
   const file=async(kind,title,parent='')=>api('core/files',{op:'create',kind,title,id:crypto.randomUUID(),parent,text:kind==='text'?'PRIVATE_FILE 海風':''})
   const folder=await file('folder','遠行')
   const first=await file('text','白いカモメ',folder.id)
   const flags=await apiFind({op:'search',group:'roles',q:'ＢＬＵＥ'})
   results.cache=flags.headers.get('cache-control')?.includes('no-store')
   const namesPage=await flags.json()
   results.same=namesPage.items?.length===2&&namesPage.items.every(x=>x.title==='波音 Ｂｌｕｅ')
   results.duplicate=namesPage.items?.map(x=>x.ordinal).join(' ')==='1 2'
   const invisible=await search('roles','隔離')
   results.hidden=invisible.items.length===3&&!/PRIVATE/.test(JSON.stringify(namesPage))
   const vis=await search('files','かもめ')
   results.dir=vis.items.length===1&&vis.items[0].parent==='遠行'&&!(await search('files','海風')).items.length
   results.noFile=!JSON.stringify(vis).includes(first.id)&&!JSON.stringify(vis).includes('PRIVATE')
   const inspect=await open(vis.items[0].ticket)
   const info=await take(inspect)
   results.visit=inspect.page==='Files'&&info.id===first.id&&info.rev===first.rev&&Object.keys(info).length===4
   results.once=(await status({op:'take',...inspect}))===409
   const next=await open(vis.items[0].ticket)
   await api('core/files',{op:'trash',id:folder.id,rev:folder.rev})
   results.trash=(await status({op:'open',ticket:vis.items[0].ticket}))===409&&
     (await status({op:'take',...next}))===409&&!(await search('files','かもめ')).items.length
   const w=await search('messages','海風')
   results.visible=w.items.length===4&&!JSON.stringify(w).includes('PRIVATE')
   results.excerpt=w.items[0].text.includes('海風')&&w.items[0].text.length<=200
   results.safe=!JSON.stringify(w).includes('main_room')&&w.items[1].branch==='潮汐'
   const use=await open(w.items[1].ticket)
   results.wrongPage=(await status({op:'take',...use,page:'Files'}))===409
   const m=await take(use)
   results.target=use.page==='Main'&&m.mid==='voice'&&m.id==='branch'
   results.transcript=w.items[1].text==='我們說的海風'&&
     !(await search('messages','上傳的語音')).items.length&&
     !(await search('messages','只有原始資料')).items.length&&
     !(await search('messages','私人標記')).items.length
   const original=await send({op:'source',token:m.review,full:true})
   results.speech=original.text==='我們說的海風'&&original.id==='voice'&&
     await status({op:'source',token:m.review,full:true})===409
   results.script=(await search('messages','かたかな')).items.length===1
   const changed=await open(w.items[0].ticket)
   db.run("UPDATE messages SET content='已編輯' WHERE id='verylong'")
   results.updated=!(await send({op:'check',tokens:[w.review]})).current&&
      await status({op:'take',...changed})===409&&await status({op:'open',ticket:w.items[0].ticket})===409
   await send({op:'release',batch:w.batch})
   results.released=await status({op:'open',ticket:w.items[1].ticket})===409
   db.run(`WITH RECURSIVE sequence(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM sequence WHERE n<?)
     INSERT INTO messages(id,conversation_id,sender,kind,content,created_at)
     SELECT 'testmsg_'||n,'main_room','user','text','今天是航行的第'||n||'天。測試短句和重複的時間。',? FROM sequence`,count,at+600)
   if(mixed){
     // Mix role turns, read markers, voice transcripts and long replies.
     // Preserve the original searchable sentence, order and timestamp.
     db.run(`INSERT INTO turns(id,conversation_id,active_variant,variant_count,created_at)
       SELECT 'tr_'||id,conversation_id,0,1,created_at FROM messages
       WHERE id LIKE 'testmsg_%' AND rowid%2=1`)
     db.run(`UPDATE messages SET
       turn_id=CASE WHEN rowid%2=1 THEN 'tr_'||id END,
       sender=CASE WHEN rowid%2=1 THEN 'main' ELSE 'user' END,
       meta=CASE WHEN rowid%7=0 THEN '{"read":true}' ELSE '{}' END
       WHERE id LIKE 'testmsg_%'`)
     db.run(`UPDATE messages SET kind='voice',meta=json_object('transcript',content),content='隱藏語音檔'
       WHERE id LIKE 'testmsg_%' AND rowid%29=0`)
     db.run(`UPDATE messages SET content=content||? WHERE id LIKE 'testmsg_%' AND rowid%53=0 AND kind='text'`,
       '遠方'.repeat(200))
   }
   let n=0
   const timer=setInterval(()=>n++,5)
   const start=performance.now()
   const old=await search('messages','原始かたかな')
   const elapsed=Math.round(performance.now()-start)
   clearInterval(timer)
   const settled=[]
   if(timing){
     await __yuwenLocal.flush()
     for(let i=0;i<3;i++){
       const t=performance.now()
       const hit=await search('messages','原始かたかな')
       settled.push(Math.round(performance.now()-t))
       if(hit.items.length!==1)throw Error('wrong old item after save')
     }
   }
   results.long=old.items.length===1&&n>0
   db.run("UPDATE messages SET meta='{' WHERE id='voice'")
   db.run("UPDATE conversations SET settings='{' WHERE id='branch'")
   db.run("UPDATE characters SET data='[' WHERE id='quiet'")
   db.run("UPDATE messages SET meta='[]' WHERE id='verylong'")
   results.malformed=(await search('messages','海風')).items.length===2
   const page1=await search('messages','航行')
   const page2=await search('messages','航行',page1.more)
   results.keyset=page1.items.length===12&&page2.items.length===12&&
      new Set([...page1.items,...page2.items].map(r=>r.text)).size===24&&page2.items[0].text.includes('第'+(count-12)+'天')
   const page3=await search('messages','航行',page2.more)
   const back2=await search('messages','航行',page3.back)
   const back1=await search('messages','航行',back2.back)
   const texts=p=>p.items.map(x=>x.text).join(',')
   results.back=!page1.back&&texts(page2)===texts(back2)&&texts(back1)===texts(page1)&&!back1.back
   results.query=await status({op:'search',group:'messages',q:'另一個',after:page1.more})===409
   const abort=new AbortController()
   const promise=apiFind({op:'search',group:'messages',q:'不存在的訊息'},abort.signal)
   setTimeout(()=>abort.abort(),5)
   results.aborted=await promise.then(r=>r.status===409,e=>e.name==='AbortError')
   db.run("UPDATE turns SET active_variant=0 WHERE id='take1'")
   results.outdated=await status({op:'search',group:'messages',q:'航行',after:page1.more})===409
   const latest=await search('roles','Blue')
   const destination=await open(latest.items[0].ticket)
   const role=await take(destination)
   const stale=await open(latest.items[0].ticket)
   await api('characters/'+role.id,{},'DELETE')
   db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom','{}',?,?)",role.id,'波音 Ｂｌｕｅ',at,at)
   results.identity=await status({op:'take',...stale})===409
   results.invalid=await status({op:'search',group:'bad',q:'aa'})===400&&
     await status({op:'search',group:'files',q:'  '})===400&&
     await status({op:'open',ticket:'before'})===409
   return {results,ms:elapsed,ticks:n,calls:sim.calls,settled}
 },{count:size,timing:process.env.FIND_TIMING==='1',mixed:process.env.FIND_MIXED==='1'})
 const failed=Object.keys(outcomes.results).filter(k=>outcomes.results[k]!==true)
 if(outcomes.settled.length)console.log('after flush (ms)',outcomes.settled)
 console.log('local finder',size,'messages',outcomes.ms,'ms',outcomes.ticks,'timer ticks',Object.keys(outcomes.results).length,'checks',failed)
 assert.deepEqual(failed,[])
 assert.equal(outcomes.calls,0)
})
