import assert from 'node:assert/strict'
import {localBrowser} from '../check/browser-fixture.mjs'
const {page,browser,srv,base}=await localBrowser({width:390,height:844})
const errors=[]
page.on('pageerror',e=>errors.push(e.name))
try {
  await page.addInitScript(origin=>{
    if(location.origin!==origin)return
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}})
    if(window!==top)return
    sessionStorage.setItem('warmth.intro.session','1')
    for(const [key,v] of Object.entries({'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'home_role_probe',login:'test',nick:'測試'})
    }))localStorage.setItem(key,v)
  },new URL(base).origin)
  const open=async()=>{await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady,null,{timeout:75000})}
  await open()
  const proof=await page.evaluate(async()=>{
    const {db}=YWVecMemApp
    const now=Date.now()
    const total=640
    db.setSetting('angel:sim',false)
    db.setSetting('yw:initMode','none')
    const profile='角色'.repeat(960),avatar='local-image-'.padEnd(16384,'x')
    function character(id,data,kind='custom'){
      db.run('INSERT INTO characters(id,name,kind,avatar,data,created_at,updated_at) VALUES(?,?,?,?,?,?,?)',
        id,id,kind,avatar,typeof data==='string'?data:JSON.stringify({...data,persona:profile,proactiveOff:true}),now,now)
    }
    function room(id,members,type='direct',stamp=now,read=0) {
      db.run('INSERT INTO conversations(id,type,members,last_message_at,last_read_at,created_at) VALUES(?,?,?,?,?,?)',
        id,type,typeof members==='string'?members:JSON.stringify(members),stamp,read,now)
    }
    let seq=0
    function message(id,{sender='actor',kind='text',turn=null,variant=0,deleted=false}={}){
      db.run("INSERT INTO messages(id,conversation_id,turn_id,variant,sender,kind,content,created_at,deleted_at) VALUES(?,?,?,?,?,?,'測試',?,?)",
        'badge_'+(++seq),id,turn,variant,sender,kind,now,deleted?now:null)
    }
    const hits=[]
    let sql
    async function verify(want){
      const get=db.get
      db.get=function(s,...args) {
        if(s.includes('AS chat FROM conversations'))sql=s
        return get.call(this,s,...args)
      }
      try{
        const res=await fetch('/api/home/badges')
        if(!res.ok)throw Error('badge request '+res.status)
        const {chat}=await res.json()
        hits.push(chat)
        if(chat!==want)throw Error('unread '+chat+', expected '+want)
      }finally{db.get=get}
    }
    db.tx(()=>{
      for(let i=0;i<total;i++){
        const id='role_'+i
        character(id,{})
        room('room_'+i,[id],'direct',now,now)
        message('room_'+i,{sender:id})
      }
    })
    await verify(0)
    const plan=db.all('EXPLAIN QUERY PLAN '+sql).map(r=>r.detail)
    const json=db.all('EXPLAIN '+sql).some(r=>String(r.p4).includes('json_type('))
    const times=[]
    for(let i=0;i<9;i++){
      const t=performance.now()
      if(db.get(sql).chat!==0)throw Error('unexpected badge')
      times.push(performance.now()-t)
    }
    db.run('UPDATE conversations SET last_read_at=0')
    await verify(total)
    const flag=(i,k,v)=>db.run('UPDATE characters SET data=json_set(data,?,json(?)) WHERE id=?','$.rel.'+k,JSON.stringify(v),'role_'+i)
    db.tx(()=>{
      flag(0,'mute',true)
      flag(1,'hidden',true)
      flag(2,'unfriend',true)
      flag(3,'mute',false)
      flag(4,'mute',1)
      flag(5,'hidden','true')
    })
    await verify(total-3)
    try{
      db.tx(()=>{
        flag(0,'mute',false)
        if(db.get(sql).chat!==total-2)throw Error('stale during edit')
        throw Error('undo')
      })
    }catch(e){if(e.message!=='undo')throw e}
    await verify(total-3)
    db.tx(()=>{
      flag(2,'unfriend',false)
      db.run("DELETE FROM characters WHERE id='role_1'")
      character('npc_actor',{rel:{mute:true}},'npc')
      character('legacy','bad json')
      for(const [id,members,type,stamp] of [
        ['team',['role_0','role_4'],'group'],['branch',['role_0']],['npc',['npc_actor']],
        ['story',['role_4'],'story',0],['story_live',['role_4'],'story'],
        ['broken','[bad'],['missing',['no_such_id']],['legacy_dm',['legacy']]
      ]){room(id,members,type,stamp);message(id)}
      room('turn',['role_4'])
      db.run("INSERT INTO turns(id,conversation_id,active_variant,created_at) VALUES('t','turn',1,?)",now)
      for(const options of [{kind:'thinking'},{sender:'user'},{kind:'tool'},{kind:'system'},{deleted:true},
        {turn:'t',variant:0},{turn:'t',variant:1}])message('turn',options)
    })
    await verify(total-1+6+1)
    flag(0,'mute',false)
    await verify(total+6+1+1)
    return {hits,index:plan.some(d=>d.includes('idx_role_silent')),messages:plan.some(d=>d.includes('idx_messages_conv')),
      json,medianMs:+times.sort((a,b)=>a-b)[4].toFixed(2)}
  })
  console.log(JSON.stringify(proof))
  assert.ok(proof.index && proof.messages && !proof.json)
  assert.deepEqual(errors,[])
}finally{await browser.close();srv.close()}
