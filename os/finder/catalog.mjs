// Local, owner-scoped queries from the Home app library. The only state that
// outlives a query is a bounded set of short-lived opaque result references.
// No independent text index, request on page load or conversation reads.
const LIMIT=12, BATCH=192, TTL=120000, MAX_TICKETS=300
const GROUPS=['roles','files','messages']
const target={roles:'LifeFile',files:'Files',messages:'Main'}
const validId=id=>typeof id==='string' && id.length>0 && id.length<=256
const safe=value=>typeof value==='string' && value.length<=160 && value.trim().length>0
const at=n=>Number.isSafeInteger(n)&&n>=0
const denied=(reason='find_changed',status=409)=>Object.assign(new Error(reason),{status})
function check(condition) {
  if(!condition)throw denied('invalid_request',400)
}
function parse(raw) {
  try {return JSON.parse(raw)}catch{return null}
}
function key(group,id,extra) {
  return JSON.stringify([group,id,extra])
}
function plain(text){
  return text.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu,' ').replace(/\s+/gu,' ').trim()
}
// Preserve the original spelling around the hit. Normalizing individual
// code points gives wrong offsets after e.g. halfwidth voiced kana, Latin
// combining marks or Hangul Jamo. Work on whole prefixes, with bounded
// iterations, instead of normalizing one character for every code point.
function sourceIndex(text,position,fold){
  let first=0,last=text.length
  while(last-first>1){
    const mid=first+Math.floor((last-first)/2)
    if(fold(text.slice(0,mid)).length<=position)first=mid
    else last=mid
  }
  // A prefix ending between surrogate halves can look one unit shorter.
  if(first>0&&/[\uDC00-\uDFFF]/.test(text[first]))first--
  return first
}
export function excerpt(text,needle,fold){
  const offset=fold(text).indexOf(needle)
  if(offset<0||!needle)return null
  if(text.length<=96)return text
  const start=sourceIndex(text,offset,fold)
  const before=[...text.slice(Math.max(0,start-52),start)]
  const right=[...text.slice(start,start+196)]
  const context=Math.min(26,before.length,Math.max(0,96-needle.length))
  const left=before.slice(before.length-context).join('')
  const after=right.slice(0,96-context).join('')
  return (left.length<start?'…':'')+left+after+(start+after.length<text.length?'…':'')
}

// Compact projections avoid sending character sheets, pictures, messages'
// metadata or private settings through the page API.
function actors(db,now,one){
  const rows=db.all(`SELECT id,name,created_at,kind,
      CASE WHEN json_valid(data) THEN json_type(data,'$.blocked') NOT IN ('null','false') END AS blocked,
      CASE WHEN json_valid(data) THEN json_type(data,'$.blockedMe') NOT IN ('null','false') END AS blocked_by,
      CASE WHEN json_type(CASE WHEN json_valid(data) THEN data END)='object' THEN
        json_extract(data,'$.sandbox','$.blockedMe.until',
          '$.rel.hidden','$.rel.unfriend','$.rel.pause','$.rel.restrict.dm')
      END AS flags
    FROM characters WHERE kind<>'npc' ${one?'AND id=?':''}
    ORDER BY pinned DESC,kind='official',created_at,id`,...(one?[one]:[]))
  const result=new Map()
  for(const row of rows){
    const flags=parse(row.flags)
    if(!Array.isArray(flags)||!validId(row.id)||!safe(row.name)||!plain(row.name)||!at(row.created_at))continue
    const [sandbox,until,hidden,lost,pause,dm]=flags
    if(sandbox||row.blocked||row.blocked_by&&!(until>0&&until<=now)||hidden||lost||
       pause&&(pause.autoResume===false||!(pause.until>0&&pause.until<=now)))continue
    result.set(row.id,{id:row.id,name:row.name,created:row.created_at,kind:row.kind,dm:dm!==false&&dm!==0})
  }
  const counts=new Map()
  for(const actor of result.values()){
    const name=plain(actor.name)
    counts.set(name,(counts.get(name)||0)+1)
  }
  const seen=new Map()
  for(const actor of result.values()){
    const name=plain(actor.name)
    if(counts.get(name)>1){
      actor.ordinal=(seen.get(name)||0)+1
      seen.set(name,actor.ordinal)
    }
  }
  return result
}
function rooms(db,people){
  const found=new Map(),main=new Set()
  for(const row of db.all(`SELECT id,members,created_at,title,
      CASE WHEN json_type(CASE WHEN json_valid(settings) THEN settings END)='object' THEN
        json_extract(settings,'$.branchOf','$.quiet','$.sealAt','$.hidden','$.locked')
      END AS flags
      FROM conversations WHERE type='direct' ORDER BY pinned DESC,last_message_at DESC,rowid`)){
    const members=parse(row.members),flags=parse(row.flags)
    if(!at(row.created_at)||!Array.isArray(members)||members.length!==1||!Array.isArray(flags)||!validId(row.id))continue
    const actor=people.get(members[0])
    if(!actor?.dm)continue
    const [branch,quiet,seal,hidden,locked]=flags
    // The inbox exposes only one primary direct room for a character.
    if(!branch){
      if(main.has(actor.id))continue
      main.add(actor.id)
    }
    if(quiet||hidden||locked||seal!=null&&!at(seal))continue
    found.set(row.id,{id:row.id,actor,born:row.created_at,seal:seal??0,
      branch:branch&&safe(row.title)?plain(row.title):''})
  }
  return found
}

// Voice bubbles prefer a supplied transcript to the transport placeholder.
// Guard JSON decoding independently since SQLite can reorder predicates.
const body=`CASE WHEN m.kind='voice' THEN CASE WHEN json_valid(m.meta) THEN
  CASE WHEN json_type(m.meta,'$.transcript')='text'
    THEN coalesce(nullif(json_extract(m.meta,'$.transcript'),''),m.content)
    WHEN coalesce(json_type(m.meta,'$.transcript'),'null')='null' THEN m.content END END
  ELSE m.content END`
const columns=(scan=false)=>`m.rowid AS pos,m.id,m.conversation_id AS room,m.sender,m.created_at AS sent,
  CASE WHEN m.kind IN ('text','voice') AND m.deleted_at IS NULL AND (m.turn_id IS NULL OR
      (t.conversation_id=m.conversation_id AND m.variant=t.active_variant))
      AND length(CAST(${body} AS BLOB))<=65536
    THEN CASE WHEN json_type(CASE WHEN json_valid(m.meta) THEN m.meta END)='object' THEN
      CASE WHEN NOT COALESCE(json_extract(m.meta,'$.recalled'),0)
      AND NOT COALESCE(json_extract(m.meta,'$.hidden'),0)
      AND NOT COALESCE(json_extract(m.meta,'$.rejected'),0)
      AND NOT COALESCE(json_extract(m.meta,'$.noMem'),0)
      AND NOT COALESCE(json_extract(m.meta,'$.private'),0)
      THEN ${body} END END
    END AS body
  FROM messages m ${scan?'NOT INDEXED':''} LEFT JOIN turns t ON t.id=m.turn_id`

// Look for candidates inside SQLite. Never send complete threads across the
// WASM bridge. The range query bounds work for a common term, gaps after a
// purge, a last-page hit and the no-match case.
const boundary=`SELECT min(rowid) AS first,count(*) AS n FROM
  (SELECT rowid FROM messages WHERE rowid<? ORDER BY rowid DESC LIMIT ?)`
// Force the rowid range. The per-room index otherwise sorts a whole
// conversation for each batch and becomes quadratic on long histories.
const scanSQL=`SELECT ${columns(true)}
  WHERE m.rowid>=? AND m.rowid<? AND m.deleted_at IS NULL AND m.kind IN ('text','voice')
  AND m.conversation_id IN (SELECT value FROM json_each(?))
  AND length(CAST(${body} AS BLOB))<=65536 AND instr(yw_fold(${body}),?)>0
  ORDER BY m.rowid DESC`

// Keep hidden action payloads out of excerpts, full-card reads and quotes.
// Treat a truncated action at the end as private as well.
export function displayed(source){
  const control=/\[\[\s*(?:手機|手机|記帳|记账|查崗|查岗|代購|代购|美團|美团|工具)/gu
  let text='',start=0,match
  while((match=control.exec(source))){
    text+=source.slice(start,match.index)
    const end=source.indexOf(']]',control.lastIndex)
    // Nested command payloads may include a second closing pair. Do not
    // turn the tail of an ambiguous JSON value into visible room text.
    if(end<0||source.slice(control.lastIndex,end).includes('[[')){
      start=source.length
      break
    }
    start=control.lastIndex=end+2
  }
  if(start&&source.slice(start).includes(']]'))start=source.length
  text=(text+source.slice(start)).replace(/[ \t]+/g,(run,i,s)=>s[i+run.length]==='\n'?'':run).trim()
  const fx=globalThis.YWVfx
  return fx?.has(text)?fx.display(text):text
}

function textRow(row,channels){
  const room=channels.get(row?.room)
  if(!room||!validId(row.id)||!at(row.sent)||row.sent<=room.seal||
     row.sender!=='user'&&row.sender!==room.actor.id||typeof row.body!=='string'||
     /<\/?(?:think|thinking|reasoning|tool_call|tool_result)\b/i.test(row.body))return
  const visible=displayed(row.body),text=plain(visible)
  if(text)return {room,text,visible}
}

export function openFinder(host){
  const {db,fold,hash,stamp,token}=host
  const tickets=new Map()
  const revision=()=>db.raw.findRevision
  const now=()=>host.clock()
  const purge=()=>{
    const t=now()
    for(const [k,v] of tickets)if(v.until<=t)tickets.delete(k)
  }
  const keep=(state,ms=TTL)=>{
    if(tickets.size>=MAX_TICKETS)tickets.delete(tickets.keys().next().value)
    const id=token()
    tickets.set(id,{...state,until:now()+ms})
    return id
  }
  const take=(id,type)=>{
    const entry=tickets.get(id)
    if(!entry||entry.type!==type||entry.until<=now())throw denied()
    return entry
  }
  const cancel=signal=>{
    if(!host.current()||signal?.aborted)throw denied()
  }
  const identity=actor=>{
    const scope=stamp(actor.id)
    if(!scope||scope.born!==actor.created)throw denied()
    return [actor.id,actor.name,actor.kind,scope]
  }
  function proof(group,entry) {
    if(group==='roles')return hash(key(group,entry.id,identity(entry)))
    if(group==='files')return hash(key(group,entry.id,[entry.kind,entry.rev,entry.title,entry.parent,entry.dir]))
    const {row,room}=entry
    return hash(key(group,row.id,[row.pos,row.sent,row.sender,room.id,room.born,room.branch,identity(room.actor),row.body]))
  }
  function resolve(entry,original=false){
    const {group,id,fingerprint}=entry
    let row,match,payload
    if(group==='roles'){
      match=actors(db,host.now(),id).get(id)
      payload={id}
    }else if(group==='files'){
      match=host.titles(id)[0]
      if(match)payload={id,kind:match.kind,parent:match.parent,rev:match.rev}
    }else{
      row=db.get('SELECT '+columns()+' WHERE m.id=?',id)
      const active=textRow(row,rooms(db,actors(db,host.now())))
      if(active){
        match={row,...active}
        payload=original?{id,conversationId:row.room,sender:row.sender,text:active.visible,createdAt:row.sent}:{id:row.room,mid:id}
      }
    }
    if(!match||proof(group,match)!==fingerprint)throw denied()
    return payload
  }
  async function search(request,signal){
    const {group,q,after}=request
    check(GROUPS.includes(group)&&typeof q==='string'&&q.length<=96)
    const needle=fold(plain(q))
    check(needle.length>0&&needle.length<=120)
    const fingerprint=hash(key('query',group,needle))
    let start=0,history=null
    if(after!=null){
      const ref=take(after,'next')
      if(ref.fingerprint!==fingerprint||ref.rev!==revision())throw denied()
      start=ref.start
      history=ref.history
    }
    const rev=revision()
    const checkCurrent=()=>{
      cancel(signal)
      if(rev!==revision())throw denied()
    }
    const matches=[]
    let next=null
    if(group!=='messages'){
      const entries=group==='roles'?[...actors(db,host.now()).values()]:host.titles()
      for(let i=start;i<entries.length;i++){
        const item=entries[i],title=plain(item.name??item.title)
        if(!fold(title).includes(needle))continue
        if(matches.length===LIMIT){next=i;break}
        const view=group==='roles'?
          {title,kind:'role',at:item.created,ordinal:item.ordinal}:
          {title,kind:item.kind,parent:item.dir,at:item.updated}
        matches.push({item,id:item.id,view})
      }
    }else{
      const channels=rooms(db,actors(db,host.now()))
      const allowed=JSON.stringify([...channels.keys()])
      const part=needle.split(' ').sort((a,b)=>b.length-a.length)[0]
      let cursor=start||Number.MAX_SAFE_INTEGER,beat=now(),chunks=0
      // Separate keyset reads bound CPU and allocation even for a query
      // with no results. Keep only the current batch and one page of hits.
      while(channels.size){
        const {n,first}=db.get(boundary,cursor,BATCH)
        if(!n)break
        const batch=db.all(scanSQL,first,cursor,allowed,part)
        for(const row of batch){
          const active=textRow(row,channels)
          if(!active)continue
          const clip=excerpt(active.text,needle,fold)
          if(!clip)continue
          if(matches.length===LIMIT){next=row.pos+1;break}
          const {room}=active
          matches.push({id:row.id,item:{row,...active},view:{
            title:plain(room.actor.name),kind:'message',branch:room.branch,ordinal:room.actor.ordinal,
            me:row.sender==='user',text:clip,at:row.sent
          }})
        }
        if(next!==null||n<BATCH)break
        const last=first
        if(!Number.isSafeInteger(last)||last>=cursor)throw denied()
        cursor=last
        if(now()-beat>=5||++chunks>=8){
          await host.yield()
          checkCurrent()
          beat=now()
          chunks=0
        }
      }
    }
    checkCurrent()
    const batch=token()
    const items=matches.map(({id,item,view})=>({...view,
      ticket:keep({type:'row',group,id,batch,fingerprint:proof(group,item)})}))
    // Previous pages remember a boundary, never the query or any text.
    const page=(start,history)=>keep({type:'next',batch,rev,fingerprint,start,history})
    const more=next===null?null:page(next,{start,history})
    const back=history?page(history.start,history.history):null
    return {items,batch,more,back,review:keep({type:'check',batch,rev})}
  }
  return async function find(body,signal){
    cancel(signal)
    purge()
    switch(body?.op){
      case 'search':return search(body,signal)
      case 'release':{
        check(typeof body.batch==='string'&&body.batch.length<100)
        for(const [k,v] of tickets)if(v.batch===body.batch)tickets.delete(k)
        return {released:true}
      }
      case 'check':{
        check(Array.isArray(body.tokens)&&body.tokens.length>=1&&body.tokens.length<=3)
        return {current:body.tokens.every(k=>take(k,'check').rev===revision())}
      }
      case 'open':{
        const ref=take(body.ticket,'row')
        resolve(ref)
        const page=target[ref.group]
        return {page,token:keep({type:'visit',id:ref.id,group:ref.group,fingerprint:ref.fingerprint},30000)}
      }
      case 'take':{
        const ref=take(body.token,'visit')
        if(body.page!==target[ref.group])throw denied()
        tickets.delete(body.token)
        const intent=resolve(ref)
        if(ref.group==='messages'){
          intent.review=keep({type:'source',group:ref.group,id:ref.id,fingerprint:ref.fingerprint},30000)
        }
        return intent
      }
      case 'source':{
        const ref=take(body.token,'source')
        const value=resolve(ref,true)
        if(!body.full)return {mid:value.id,id:value.conversationId}
        tickets.delete(body.token)
        return {...value,review:keep({type:'check',rev:revision()})}
      }
      default:throw denied('invalid_request',400)
    }
  }
}
