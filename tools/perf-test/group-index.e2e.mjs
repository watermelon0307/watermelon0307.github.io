// Measure the real in-page SQLite path through response decoding and the
// fields the inbox renders. No internet, model call or user data needed.
// Interleave query order. Report timings without hardware-specific limits.
import {withAngel} from '../check/angel-fixture.mjs'
import assert from 'node:assert/strict'
await withAngel(async page=>{
 const sample=await page.evaluate(async({count,big,repeats})=>{
   const {db}=YWVecMemApp
   const t=Date.now()-3600000
   const roleContent=JSON.stringify({persona:'你好，今天從哪裡出發？'.repeat(big),relation:'舊友',occupation:'攝影',nativeLang:'zh-Hant',memory:{longTerm:true},proactiveOff:true})
   db.tx(()=>{
    for(let i=0;i<count;i++){
     const id='viewer'+i
     db.run('INSERT INTO characters (id,kind,name,data,created_at,updated_at) VALUES(?,?,?,?,?,?)',id,'custom','本地角色'+i,roleContent,t,t)
     db.run('INSERT INTO conversations(id,type,members,settings,created_at,last_message_at) VALUES(?,?,?,?,?,?)',
       'person_'+i,'direct',JSON.stringify([id]),JSON.stringify({theme:'淡綠',notes:'不顯示'.repeat(63)}),t,t+2000)
     db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,?,'text',?,?)",
       'p_'+i,'person_'+i,id,'私人內容'.repeat(125),t+2000)
    }
    for(let i=0;i<10;i++){
     const id='list'+i
     db.run('INSERT INTO conversations(id,type,title,members,settings,pinned,created_at,last_message_at) VALUES(?,?,?,?,?,?,?,?)',
       id,'group','我的讀書會 '+i,JSON.stringify(['viewer1','viewer2']),JSON.stringify({notice:'讀書會筆記'.repeat(40),dnd:i===0}),Number(i===9),t,t+i+10)
     db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,?,'text',?,?)",
       'm_'+i,id,'viewer1','明天看海 '+i,t+i+10)
    }
   })
   const paths=['conversations','conversations?view=groups','conversations?view=group-cards','characters?view=group']
   const stats=paths.map(path=>({path,times:[]}))
   let proof='',shape
   for(let i=-1;i<repeats;i++){
    for(let k=0;k<paths.length;k++){
      const j=i%2?k:paths.length-1-k
      const start=performance.now()
      const res=await fetch('/api/'+paths[j])
      if(!res.ok)throw Error('unexpected '+res.status)
      const raw=await res.text()
      const rows=JSON.parse(raw)
      const data=j===3?rows:rows.filter(c=>c.type==='group').map(({id,title,pinned,unread,preview,lastMessageAt,settings})=>[id,title,pinned,(settings?.dnd||settings?.mute)?0:unread,preview,lastMessageAt])
      const dt=performance.now()-start
      if(j!==3){
        const s=JSON.stringify(data)
        if(proof && s!==proof)throw Error('mismatch')
        proof=s
      }else{
        shape=data.every(p=>p.available && p.data.occupation==='攝影' && !('persona' in p.data))
        if(data.length!==count)throw Error('missing profiles')
      }
      if(i!==-1)stats[j].times.push(Math.round(dt*100)/100)
      stats[j].bytes=new TextEncoder().encode(raw).length
      stats[j].n=rows.length
    }
   }
   return {stats,shape}
 },{count:500,big:235,repeats:16})
 for(const stat of sample.stats){
  const a=stat.times.sort((a,b)=>a-b)
  console.log(JSON.stringify({query:stat.path,rows:stat.n,bytes:stat.bytes,runs:a.length,p50:a[Math.ceil(a.length*.5)-1],p75:a[Math.ceil(a.length*.75)-1],p95:a[Math.ceil(a.length*.95)-1]}))
 }
 assert.equal(sample.shape,true)
 assert.deepEqual(sample.stats.map(row=>row.n),[510,10,10,500])
 const [full,groups,cards]=sample.stats
 assert.ok(cards.bytes<groups.bytes && groups.bytes<full.bytes/10,'unexpected group index payload')
})
