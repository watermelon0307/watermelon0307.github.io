// Local, owner-scoped queries from the Home app library. The only state that
// outlives a query is a bounded set of short-lived opaque result references.
// No independent text index, request on page load or conversation reads.
import {roster as groupRoster} from '../group-turns.mjs'

const LIMIT=12, BATCH=192, TTL=120000, MAX_TICKETS=300
const GROUPS=['roles','files','messages','groups','tasks']
const target={roles:'LifeFile',files:'Files',messages:'Main',groups:'Group',tasks:'Workspace'}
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
function leading(text){
  if(text.length<=96)return text
  const part=[...text.slice(0,196)].slice(0,96).join('')
  return part.length===text.length?text:part+'…'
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
          '$.rel.hidden','$.rel.unfriend','$.rel.pause','$.rel.restrict.dm','$.rel.restrict.group')
      END AS flags
    FROM characters WHERE kind<>'npc' ${one?'AND id=?':''}
    ORDER BY pinned DESC,kind='official',created_at,id`,...(one?[one]:[]))
  const result=new Map()
  for(const row of rows){
    const flags=parse(row.flags)
    if(!Array.isArray(flags)||!validId(row.id)||!safe(row.name)||!plain(row.name)||!at(row.created_at))continue
    const [sandbox,until,hidden,lost,pause,dm,group]=flags
    if(sandbox||row.blocked||row.blocked_by&&!(until>0&&until<=now)||hidden||lost||
       pause&&(pause.autoResume===false||!(pause.until>0&&pause.until<=now)))continue
    result.set(row.id,{id:row.id,name:row.name,created:row.created_at,kind:row.kind,dm:dm!==false&&dm!==0,group:group!==false&&group!==0})
  }
  numberDuplicates(result.values(),actor=>plain(actor.name))
  return result
}
function numberDuplicates(entries,title){
  const records=[...entries]
  const counts=new Map()
  for(const actor of records){
    const name=title(actor)
    counts.set(name,(counts.get(name)||0)+1)
  }
  const seen=new Map()
  for(const actor of records){
    const name=title(actor)
    if(counts.get(name)>1){
      actor.ordinal=(seen.get(name)||0)+1
      seen.set(name,actor.ordinal)
    }
  }
}
function rooms(db,people,primaryOnly=false){
  const found=new Map(),main=new Set()
  // Primary-room history checks do not need conversation titles, including hidden ones.
  for(const row of db.all(`SELECT id,members,created_at,${primaryOnly?'NULL':'title'} AS title,
      CASE WHEN json_type(CASE WHEN json_valid(settings) THEN settings END)='object' THEN
        json_extract(settings,'$.branchOf','$.quiet','$.sealAt','$.hidden','$.locked','$.archived','$.deleted','$.mode')
      END AS flags
      FROM conversations WHERE type='direct' ORDER BY pinned DESC,last_message_at DESC,rowid`)){
    const members=parse(row.members),flags=parse(row.flags)
    if(!at(row.created_at)||!Array.isArray(members)||members.length!==1||!Array.isArray(flags)||!validId(row.id))continue
    const actor=people.get(members[0])
    if(!actor?.dm)continue
    const [branch,quiet,seal,hidden,locked,archived,deleted,mode]=flags
    if(primaryOnly&&branch!=null)continue
    // The inbox exposes only one primary direct room for a character.
    if(!branch){
      if(main.has(actor.id))continue
      main.add(actor.id)
    }
    if(primaryOnly&&(archived||deleted||mode==='novel'))continue
    if(quiet||hidden||locked||seal!=null&&!at(seal))continue
    found.set(row.id,{id:row.id,actor,born:row.created_at,seal:seal??0,
      branch:branch&&safe(row.title)?plain(row.title):''})
  }
  return found
}

// Historical copies follow exactly the same person, room and pause
// restrictions as Home search. Do not offer an alternate world line.
export function primaryChannels(db,now,only){
  return rooms(db,actors(db,now,only),true)
}

// Local AI group rooms live in the same SQLite store as direct messages.
// An omitted or unavailable member can still be mentioned in anyone's text.
// Withhold the whole room instead of leaking its label, roster or excerpts.
function groupRooms(db,people,only){
  const result=new Map()
  for(const row of db.all(`SELECT id,members,created_at,title,
      CASE WHEN json_type(CASE WHEN json_valid(settings) THEN settings END)='object' THEN
        json_extract(settings,'$.quiet','$.sealAt','$.hidden','$.locked','$.archived','$.deleted','$.nicknames','$.myNick')
      END AS flags
      FROM conversations WHERE type='group' ORDER BY pinned DESC,last_message_at DESC,rowid`)){
    const ids=parse(row.members),flags=parse(row.flags)
    if(!validId(row.id)||!at(row.created_at)||!Array.isArray(ids)||ids.length<2||ids.length>12||
       new Set(ids).size!==ids.length||!Array.isArray(flags)||typeof row.title!=='string'||
       !plain(row.title)||row.title.length>256)continue
    const [quiet,seal,hidden,locked,archived,deleted,aliases,myNick]=flags
    if(quiet||hidden||locked||archived||deleted||seal!=null&&!at(seal))continue
    const members=new Map(ids.map(id=>[id,people.get(id)]))
    if(ids.some(id=>id==='user'||id==='system'||!members.get(id)?.group))continue
    const names=Object.create(null)
    for(const id of ids)if(typeof aliases?.[id]==='string')names[id]=aliases[id]
    result.set(row.id,{id:row.id,born:row.created_at,seal:seal??0,members,title:plain(row.title),
      names,user:typeof myNick==='string'&&myNick||'你'})
  }
  numberDuplicates(result.values(),room=>room.title)
  if(!only)return result
  const chosen=result.get(only)
  if(!chosen)throw denied()
  return new Map([[only,chosen]])
}

// Use the same group aliases, collision handling and member order as @mentions.
// Do not disclose other members' aliases in the message card.
function senderName(room,id){
  room.labels??=groupRoster([...room.members.values()],room.names,room.user)
  return plain(room.labels.mentionLabel(id))
}

// Interpret the selected day on this device. The next midnight need not be
// exactly 24 hours later (daylight saving and historic time zone changes).
export function localRange(day){
  check(typeof day==='string'&&/^\d{4}-\d\d-\d\d$/.test(day))
  const [year,month,date]=day.split('-').map(Number)
  const start=new Date(year,month-1,date),end=new Date(year,month-1,date+1)
  check(year>=1970&&start.getFullYear()===year&&start.getMonth()===month-1&&
    start.getDate()===date&&end>start)
  return [+start,+end]
}

// Voice bubbles prefer a supplied transcript to the transport placeholder.
// Guard JSON decoding independently since SQLite can reorder predicates.
const body=`CASE WHEN m.kind='voice' THEN CASE WHEN json_valid(m.meta) THEN
  CASE WHEN json_type(m.meta,'$.transcript')='text'
    THEN coalesce(nullif(json_extract(m.meta,'$.transcript'),''),m.content)
    WHEN coalesce(json_type(m.meta,'$.transcript'),'null')='null' THEN m.content END END
  ELSE m.content END`
const columns=(scan=false,term=false)=>`m.rowid AS pos,m.id,m.conversation_id AS room,m.sender,m.created_at AS sent,
  CASE WHEN m.kind IN ('text','voice') AND m.deleted_at IS NULL AND (m.turn_id IS NULL OR
      (t.conversation_id=m.conversation_id AND m.variant=t.active_variant))
      AND length(CAST(${body} AS BLOB))<=65536
      ${term?'AND instr(yw_fold('+body+'),?)>0':''}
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

// The in-room view follows the room's chronology. A bounded SELECT on
// (conversation_id, created_at, rowid) skips other rooms and other dates.
// Put the text match inside CASE so LIMIT bounds the number scanned even
// on a miss. Non-hits cross the SQLite bridge with a null body only.
function timeline(db,id,range,term,start){
  const [from,until]=range||[0,Number.MAX_SAFE_INTEGER]
  const sql=`SELECT ${columns(false,term)}
    WHERE m.conversation_id=? AND m.created_at>=? AND (m.created_at,m.rowid)<(?,?)
      AND typeof(m.created_at)='integer'
    ORDER BY m.created_at DESC,m.rowid DESC LIMIT ?`
  const size=term?BATCH:LIMIT+1
  const params=term?[term,id,from]:[id,from]
  let cursor=start?.before||[until,Number.MIN_SAFE_INTEGER]
  return ()=>{
    const rows=db.all(sql,...params,...cursor,size)
    const last=rows.at(-1)
    if(last){
      if(!at(last.sent)||!Number.isSafeInteger(last.pos)||last.sent>cursor[0]||
          last.sent===cursor[0]&&last.pos>=cursor[1])throw denied()
      cursor=[last.sent,last.pos]
    }
    return {rows,more:rows.length===size}
  }
}

function acrossRooms(db,channels,term,start){
  let cursor=typeof start==='number'&&start?start:Number.MAX_SAFE_INTEGER
  const allowed=JSON.stringify([...channels.keys()])
  return ()=>{
    const {n,first}=db.get(boundary,cursor,BATCH)
    if(!n)return {rows:[]}
    if(!Number.isSafeInteger(first)||first>=cursor)throw denied()
    const rows=db.all(scanSQL,first,cursor,allowed,term)
    cursor=first
    return {rows,more:n===BATCH}
  }
}

// Keep hidden action payloads out of excerpts, full-card reads and quotes.
// Treat a truncated action at the end as private as well.
export function displayed(source){
  const control=/\[\[\s*(?:手機|手机|記帳|记账|付款|查崗|查岗|代購|代购|美團|美团|工具|工作區|工作区)/gu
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
     row.sender!=='user'&&!(room.members?room.members.has(row.sender):row.sender===room.actor.id)||typeof row.body!=='string'||
     /<\/?(?:think|thinking|reasoning|tool_call|tool_result)\b/i.test(row.body))return
  const visible=displayed(row.body),text=plain(visible)
  if(text)return {room,text,visible}
}

// Personal task lookup only reads the title and dates. An opaque visit
// opens the same record reader as the calendar editor, after a user action.
const taskProjection=`SELECT rowid AS pos,id,title,created_at AS created,due_at AS due,done_at AS done
  FROM todos WHERE created_by='user' AND length(CAST(title AS BLOB))<=480
  AND length(CAST(id AS BLOB))<=640`
const taskDate=n=>at(n)&&n<=8640000000000000
function validTask(item){
  return item&&safe(item.id)&&!/[\p{Cc}\p{Cs}]/u.test(item.id)&&safe(item.title)&&
    Number.isSafeInteger(item.pos)&&taskDate(item.created)&&
    (item.due===null||taskDate(item.due))&&(item.done===null||taskDate(item.done))
}
function titleMatcher(host,needle){
  const {fold}=host
  // Compare both the stored title and the text shown by the simplified
  // interface. Never convert an identifier, an editor value or a receipt.
  const convert=/\p{Script=Han}/u.test(needle)&&host.displayHans
  const alternative=convert&&fold(convert(needle))
  return title=>{
    const key=fold(title)
    if(key.includes(needle))return true
    if(!alternative)return false
    const shown=fold(convert(key))
    return shown.includes(needle)||shown.includes(alternative)
  }
}

async function scanTasks(host,request,start,needle,matches,checkCurrent){
  const {db}=host
  const titleMatches=titleMatcher(host,needle)
  // Walk by rowid within each completion state, including imported lists.
  // No OFFSET or sort of the archive and no retained copy of the text.
  let done=start?.done??request.status==='done',before=start?.before
  let beat=host.clock(),chunks=0
  for(;;){
    const rows=db.all(taskProjection+(done?' AND done_at IS NOT NULL':' AND done_at IS NULL')+
      (before==null?'':' AND rowid<=?')+' ORDER BY rowid DESC LIMIT '+BATCH,...(before==null?[]:[before]))
    for(const item of rows){
      if(!validTask(item))continue
      const title=plain(item.title)
      if(!titleMatches(title))continue
      if(matches.length===LIMIT)return {done,before:item.pos}
      matches.push({id:item.id,item,view:{kind:'task',title,done,due:item.due,at:item.done??item.created}})
    }
    if(rows.length<BATCH){
      if(done||request.status==='open')break
      before=null
      done=true
    }else{
      const last=rows.at(-1).pos
      if(!Number.isSafeInteger(last)||last<=Number.MIN_SAFE_INTEGER)throw denied()
      before=last-1
    }
    if(host.clock()-beat>=5||++chunks>=8){
      await host.yield()
      checkCurrent()
      beat=host.clock()
      chunks=0
    }
  }
  return null
}

export function openFinder(host){
  const {db,fold,hash,stamp,token}=host
  const tickets=new Map()
  const revision=group=>group==='agenda'?host.agendaRevision():
    group==='tasks'?db.raw.taskFindRevision:db.raw.findRevision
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
  // Cache a roster only on this particular read. Each open, take and
  // original-text request gets a new projection and fresh identity stamps.
  function roster(room) {
    return room.fingerprint??=hash(key('room',room.id,[room.title,room.born,room.seal,room.user,room.names,
      Array.from(room.members.values(),identity)]))
  }
  function proof(group,entry) {
    if(group==='tasks')return hash(key(group,entry.id,[entry.pos,entry.title,entry.due,entry.done,entry.created,revision(group)]))
    if(group==='roles')return hash(key(group,entry.id,identity(entry)))
    if(group==='files')return hash(key(group,entry.id,[entry.kind,entry.rev,entry.title,entry.parent,entry.dir]))
    const {row,room}=entry
    if(group==='groups'){
      if(!row)return roster(room)
      return hash(key(group,row.id,[roster(room),row.pos,row.sent,row.sender,row.body]))
    }
    return hash(key(group,row.id,[row.pos,row.sent,row.sender,room.id,room.born,room.branch,identity(room.actor),row.body]))
  }
  function resolve(entry,original=false){
    const {group,id,fingerprint}=entry
    let row,match,payload
    if(group==='roles'){
      match=actors(db,host.now(),id).get(id)
      payload={id}
    }else if(group==='tasks'){
      const item=db.get(taskProjection+' AND id=?',id)
      if(validTask(item))match=item
      payload={id}
    }else if(group==='files'){
      match=host.titles(id)[0]
      if(match)payload={id,kind:match.kind,parent:match.parent,rev:match.rev}
    }else{
      const people=actors(db,host.now())
      const channels=group==='groups'?groupRooms(db,people):rooms(db,people)
      if(group==='groups'&&entry.roomOnly){
        const room=channels.get(id)
        if(room)match={room}
        payload={id}
      }else{
        row=db.get('SELECT '+columns()+' WHERE m.id=?',id)
        const active=textRow(row,channels)
        if(active){
          match={row,...active}
          payload=original?{id,conversationId:row.room,sender:row.sender,text:active.visible,createdAt:row.sent}:{id:row.room,mid:id}
        }
      }
    }
    if(!match||proof(group,match)!==fingerprint)throw denied()
    return payload
  }
  // Search just the dated entries already visible in the owner's week.
  // Never ask for character schedules, notes or an ICS subscription. Filter
  // before paging so a busy day cannot hide later days from title search.
  const sources=['todo','plan','reminder','date','birthday','anniversary','event']
  function calendar(from,to,source){
    const src=source==='all'?sources:[source]
    const result=host.calendar({from,to,src})
    if(result.status===400)throw denied('invalid_request',400)
    if(!Array.isArray(result.items)||result.total!==result.items.length)throw denied('unavailable',503)
    return result.items
  }
  const caption=it=>plain(String(it.title??''))
  const proofOfItem=it=>hash(key('agenda',it.id,[it.src,it.gen,it.title,it.at,it.end,it.date,it.time,
    it.done,it.editable,it.event,it.ref]))
  function agendaView(it){
    const src=it.src,ref=it.ref,event=it.event
    const action=src==='todo'&&it.editable&&ref?.todo&&it.id==='todo:'+ref.todo?'edit':
      src==='event'&&(ref?.post||ref?.community&&(ref?.book||ref?.event)||event?.origin==='world'&&ref?.event)?'event':null
    const title=caption(it)
    return {src,gen:it.gen,date:it.date,time:it.time,title:title.length>512?title.slice(0,511)+'…':title,
      done:!!it.done,continued:!!event?.continued,action}
  }
  async function agenda({from,to,source,q,after},signal){
    check(typeof q==='string'&&q.length<=96&&(source==='all'||sources.includes(source)))
    for(const d of [from,to])check(typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d))
    check(from<=to&&Date.parse(to)-Date.parse(from)<=30*864e5)
    const group='agenda',rev=revision(group),needle=fold(plain(q))
    const fingerprint=hash(key(group,source,[from,to,needle]))
    let start=0
    if(after!=null){
      const ref=take(after,'agenda-page')
      if(ref.rev!==rev||ref.fingerprint!==fingerprint)throw denied()
      start=ref.start
    }
    const current=()=>{
      cancel(signal)
      if(revision(group)!==rev)throw denied()
    }
    const matches=titleMatcher(host,needle)
    const list=calendar(from,to,source)
    const visible=[]
    let total=0,beat=host.clock()
    for(let i=0;i<list.length;i++){
      if(i&&i%BATCH===0&&host.clock()-beat>=5){
        await host.yield()
        current()
        beat=host.clock()
      }
      const it=list[i]
      if(!sources.includes(it.src)||source!=='all'&&it.src!==source||it.date<from||it.date>to)continue
      if(needle&&!matches(caption(it)))continue
      if(total>=start&&visible.length<LIMIT)visible.push(it)
      total++
    }
    current()
    if(start&&!visible.length)throw denied()
    const batch=token()
    const items=visible.map(it=>{
      const view=agendaView(it)
      if(view.action)view.ticket=keep({type:'agenda-view',rev,batch,from,to,src:it.src,
        id:it.id,proof:proofOfItem(it)})
      return view
    })
    const cursor=start=>keep({type:'agenda-page',rev,batch,start,fingerprint})
    return {items,total,start,batch,review:keep({type:'check',batch,rev,group}),
      back:start?cursor(start-LIMIT):null,more:start+LIMIT<total?cursor(start+LIMIT):null}
  }
  function agendaOpen(ticket){
    const ref=take(ticket,'agenda-view')
    const valid=()=>ref.rev===revision('agenda')
    if(!valid())throw denied()
    const found=calendar(ref.from,ref.to,ref.src).filter(it=>it.src===ref.src&&it.id===ref.id)
    if(found.length!==1||proofOfItem(found[0])!==ref.proof||!valid())throw denied()
    const it=found[0]
    if(!agendaView(it).action)throw denied()
    // Only disclose the navigation fields required by TodoCore after a
    // fresh permission check, never the event body or private reminder.
    return {id:it.id,src:it.src,editable:!!it.editable,ref:it.ref,event:{origin:it.event?.origin}}
  }
  async function search(request,signal){
    const {group,q,after,room:only,day}=request
    const multi=group==='groups'
    check(GROUPS.includes(group)&&typeof q==='string'&&q.length<=96)
    check(only==null||multi&&validId(only))
    check(day==null||!!only)
    check(request.status===undefined||group==='tasks'&&['open','done'].includes(request.status))
    const range=day==null?null:localRange(day)
    const needle=fold(plain(q))
    check((range||needle.length>0)&&needle.length<=120)
    const fingerprint=hash(key('query',group,[needle,only,range,request.status]))
    let start=0,history=null
    if(after!=null){
      const ref=take(after,'next')
      if(ref.fingerprint!==fingerprint||ref.rev!==revision(group))throw denied()
      start=ref.start
      history=ref.history
    }
    const rev=revision(group)
    const checkCurrent=()=>{
      cancel(signal)
      if(rev!==revision(group))throw denied()
    }
    const matches=[]
    let next=null
    if(group==='tasks'){
      next=await scanTasks(host,request,start,needle,matches,checkCurrent)
    }else if(!multi&&group!=='messages'){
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
      const people=actors(db,host.now())
      const channels=multi?groupRooms(db,people,only):rooms(db,people)
      // Room names precede message results. A continuation is either an
      // offset in this short list or a keyset boundary in the message log.
      if(multi&&!only&&(!start||start.titles)){
        const groups=[...channels.values()]
        for(let i=start?.titles||0;i<groups.length;i++){
          const room=groups[i]
          if(!fold(room.title).includes(needle))continue
          if(matches.length===LIMIT){next={titles:i};break}
          matches.push({id:room.id,item:{room},roomOnly:true,view:{kind:'room',
            title:room.title,at:room.born,ordinal:room.ordinal,members:room.members.size}})
        }
      }
      const part=needle.split(' ').sort((a,b)=>b.length-a.length)[0]
      const read=only?timeline(db,only,range,part,start):acrossRooms(db,channels,part,start)
      let beat=now(),chunks=0
      // Separate keyset reads bound CPU and allocation even for a query
      // with no results. Keep only the current batch and one page of hits.
      while(channels.size&&next===null){
        const {rows,more}=read()
        for(const row of rows){
          const active=textRow(row,channels)
          if(!active)continue
          const clip=needle?excerpt(active.text,needle,fold):leading(active.text)
          if(!clip)continue
          if(matches.length===LIMIT){
            next=only?{before:[row.sent,row.pos+1]}:row.pos+1
            break
          }
          const {room}=active
          const actor=room.members?.get(row.sender)
          const view=multi?
            {title:room.title,kind:'group',ordinal:room.ordinal,author:actor?senderName(room,actor.id):undefined}:
            {title:plain(room.actor.name),kind:'message',branch:room.branch,ordinal:room.actor.ordinal}
          matches.push({id:row.id,item:{row,...active},view:{...view,me:row.sender==='user',text:clip,at:row.sent}})
        }
        if(next!==null||!more)break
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
    const items=matches.map(({id,item,view,roomOnly})=>({...view,
      ticket:keep({type:'row',group,id,roomOnly,batch,fingerprint:proof(group,item)})}))
    // Previous pages remember a boundary, never the query or any text.
    const page=(start,history)=>keep({type:'next',batch,rev,fingerprint,start,history})
    const more=next===null?null:page(next,{start,history})
    const back=history?page(history.start,history.history):null
    return {items,batch,more,back,review:keep({type:'check',batch,rev,group})}
  }
  return async function find(body,signal){
    cancel(signal)
    purge()
    switch(body?.op){
      case 'shortcuts':{
        // The keyboard palette opens a direct chat. A generic name list
        // includes people whose conversations must not be discoverable.
        check(Object.keys(body).every(k=>k==='op'||k==='id'))
        if('id' in body)check(validId(body.id))
        const when=host.now()
        const directory=primaryChannels(db,when,body.id)
        const items=[]
        for(const {id,actor} of directory.values()){
          items.push({room:id,id:actor.id,name:plain(actor.name)})
        }
        return {items}
      }
      case 'agenda':return agenda(body,signal)
      case 'agenda-open':return agendaOpen(body.ticket)
      case 'search':return search(body,signal)
      case 'release':{
        check(typeof body.batch==='string'&&body.batch.length<100)
        for(const [k,v] of tickets)if(v.batch===body.batch)tickets.delete(k)
        return {released:true}
      }
      case 'check':{
        check(Array.isArray(body.tokens)&&body.tokens.length>=1&&body.tokens.length<=GROUPS.length)
        return {current:body.tokens.every(k=>{
          const ref=take(k,'check')
          return ref.rev===revision(ref.group)
        })}
      }
      case 'open':{
        const ref=take(body.ticket,'row')
        resolve(ref)
        const page=target[ref.group]
        return {page,token:keep({type:'visit',id:ref.id,group:ref.group,roomOnly:ref.roomOnly,fingerprint:ref.fingerprint},30000)}
      }
      case 'take':{
        const ref=take(body.token,'visit')
        if(body.page!==target[ref.group])throw denied()
        tickets.delete(body.token)
        const intent=resolve(ref)
        if(ref.group==='groups'||ref.group==='tasks')
          intent.ready=keep({type:'check',group:ref.group,rev:revision(ref.group)},30000)
        if(intent.mid){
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
