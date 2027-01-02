// Local, owner-scoped queries from the Home app library. The only state that
// outlives a query is a bounded set of short-lived opaque result references.
// No independent text index, request on page load or conversation reads.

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
const ROLE_BATCH=512
function actorRows(db,one,page=false,cursor,selected){
  // Each character sheet can be large. Validate its JSON and top-level
  // shape once, before extracting flags. Keep blocked values in SQL.
  // Quick results take their order from the rooms, not the role index.
  const order=page?' ORDER BY rowid LIMIT '+ROLE_BATCH:
    !one&&!selected?" ORDER BY pinned DESC,kind='official',created_at,id":''
  const where=selected?' AND id IN (SELECT value FROM json_each(?))':
    cursor!=null?' AND rowid>CAST(? AS INTEGER)':one?' AND id=?':''
  return db.all(`SELECT id,name,created_at,kind,${page?'CAST(rowid AS TEXT) AS atRow,':''}
      json_type(data,'$.blocked') NOT IN ('null','false') AS blocked,
      json_type(data,'$.blockedMe') NOT IN ('null','false') AS blocked_by,
      json_extract(data,'$.sandbox','$.blockedMe.until',
        '$.rel.hidden','$.rel.unfriend','$.rel.pause','$.rel.restrict.dm','$.rel.restrict.group') AS flags
    FROM characters WHERE kind<>'npc'${where}
      AND CASE WHEN json_valid(data) THEN json_type(data)='object' ELSE 0 END${order}`,
    ...(where?[selected??cursor??one]:[]))
}
function addActors(result,rows,now){
  let timed=false
  for(const row of rows){
    const flags=parse(row.flags)
    if(!Array.isArray(flags)||!validId(row.id)||!safe(row.name)||!plain(row.name)||!at(row.created_at))continue
    const [sandbox,until,hidden,lost,pause,dm,group]=flags
    if(row.blocked_by||pause)timed=true
    if(sandbox||row.blocked||row.blocked_by&&!(until>0&&until<=now)||hidden||lost||
       pause&&(pause.autoResume===false||!(pause.until>0&&pause.until<=now)))continue
    result.set(row.id,{id:row.id,name:row.name,created:row.created_at,kind:row.kind,dm:dm!==false&&dm!==0,group:group!==false&&group!==0})
  }
  return timed
}
function actors(db,now,one,shared){
  if(shared?.people)return shared.people
  const result=new Map()
  const timed=addActors(result,shared?.rows??actorRows(db,one),now)
  // A temporary block or a paused chat can expire without a database
  // write. Re-evaluate time-sensitive rows on each consumer's own clock.
  if(shared&&!timed)shared.people=result
  if(!one)numberDuplicates(result.values(),actor=>plain(actor.name))
  return result
}
function numberDuplicates(entries,title){
  const last=new Map()
  for(const item of entries){
    const name=title(item)
    const previous=last.get(name)
    if(previous){
      previous.ordinal??=1
      item.ordinal=previous.ordinal+1
    }
    last.set(name,item)
  }
}
function rooms(db,people,primaryOnly=false,only,requested){
  const where=only?" AND CASE WHEN json_valid(members) THEN json_extract(members,'$[0]')=? ELSE 0 END":
    requested?" AND CASE WHEN json_valid(members) THEN json_extract(members,'$[0]') END IN (SELECT value FROM json_each(?))":''
  const args=only?[only]:requested?[JSON.stringify([...people.keys()])]:[]
  const found=new Map(),main=new Set()
  // Primary-room history checks do not need conversation titles, including hidden ones.
  for(const row of db.all(`SELECT id,members,created_at,${primaryOnly||requested?'NULL':'title'} AS title,
      CASE WHEN settings='{}' THEN '' WHEN json_type(CASE WHEN json_valid(settings) THEN settings END)='object' THEN
        json_extract(settings,'$.branchOf','$.quiet','$.sealAt','$.hidden','$.locked','$.archived','$.deleted','$.mode')
      END AS flags
      FROM conversations WHERE type='direct'${where}
      ORDER BY pinned DESC,last_message_at DESC,rowid`,...args)){
    const members=parse(row.members),flags=row.flags===''?[]:parse(row.flags)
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
    if(requested&&(!requested.has(row.id)||archived||deleted))continue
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
  const people=actors(db,now,only)
  return people.size?rooms(db,people,true,only):new Map()
}

// Reuse only evidence that an ordered page cannot contain a term. Public
// response shapes, snapshots, saved databases and the worker never receive
// these hints. Keep at most 1.25 MiB of bitsets across all direct rooms.
const MAX_PAGES=320;
const previewState=new WeakMap();
function previewPages(owner) {
  if (previewState.has(owner)) return previewState.get(owner);
  owner.previewPages?.release();
  const pages=new Map();
  const release=()=>{
    clearTimeout(timer);
    pages.clear();
    if (previewState.get(owner)===pages) previewState.delete(owner);
    if (owner.previewPages===handle) delete owner.previewPages;
  };
  const handle={release,get size(){return pages.size;}},timer=setTimeout(release,90000);
  owner.previewPages=handle;
  previewState.set(owner,pages);
  return pages;
}

// Accessors recheck the same live revision, including after a canceled
// focus job. Never hold a released directory in an outstanding request.
export function previewDirectory(owner,current) {
  return {
    read(key) { if (current()) return previewState.get(owner)?.get(key); },
    save(key,bits,last) {
      if (!current()) return;
      const pages=previewPages(owner);
      if (pages.size>=MAX_PAGES) pages.delete(pages.keys().next().value);
      pages.set(key,{bits,last});
    }
  };
}

// Keys encode the current rooms, actors and erase boundaries only. As for
// long transcripts, there is never a positive result in the directory.
function inboxHint(directory,rooms,needle,read,prepare) {
  const format=globalThis.WarmthSearch?.blocks;
  const use=()=>format?.format===1 && format.missesPage && (prepare || needle.length>=2) &&
    !globalThis.document?.hidden && !(globalThis.navigator?.deviceMemory<=2) &&
    globalThis.WarmthFluid?.policy?.preload===true;
  if (!use()) return prepare ? new Map() : read(false);
  const key=JSON.stringify(["inbox",rooms]);
  const saved=directory.read(key);
  if (prepare && saved) return new Map();
  const skip=!!(saved && format.missesPage(saved.bits,needle));
  if (!prepare) globalThis.WarmthFluid?.countSearchPage?.(skip);
  if (skip) {
    return new Map(rooms.map(([id])=>[id,{rows:[],amount:0}]));
  }
  const out=read(!saved);
  if (!saved && rooms.every(([id])=>out.get(id)?.bits) && use()) {
    const bits=new Uint32Array(format.WORDS);
    for (const {bits:part} of out.values()) {
      for (let i=0;i<bits.length;i++) bits[i]|=part[i];
    }
    directory.save(key,bits);
  }
  return out;
}

// Bound each correlated lookup to one short transcript. The covering
// index excludes long rooms without visiting their bodies. A long value,
// unavailable function or older database uses the ordinary reader.
function readShort(db,rooms,plan,directory) {
  if (!rooms.length || rooms.length>6) return new Map();
  const {line,where,needle,prepare}=plan;
  if ((!prepare && !needle) || needle.includes("\0")) return new Map();
  function read(remember) {
    const out=new Map();
    const rows=db.all(`WITH batch AS MATERIALIZED (
        SELECT json_extract(value,'$[0]') AS id,json_extract(value,'$[1]') AS actor,
          json_extract(value,'$[2]') AS seal FROM json_each(?)
      )
      SELECT r.id, CASE WHEN NOT EXISTS(
        SELECT 1 FROM messages WHERE conversation_id=r.id AND created_at>r.seal LIMIT 1 OFFSET 383
      ) THEN (
        SELECT yw_inbox_page(count(*),group_concat(COALESCE(body,char(2)),char(31)),
          ${prepare?"NULL":"group_concat(pos)"},?,?) FROM (
          SELECT m.rowid AS pos, CASE WHEN typeof(m.content)='text'
            AND length(CAST(m.content AS BLOB))<=1024
            AND (m.meta IS NULL OR length(CAST(m.meta AS BLOB))<=2048) THEN ${line} END AS body
          FROM messages m LEFT JOIN turns t ON t.id=m.turn_id
          WHERE ${where.join(" AND ")}
          ORDER BY m.created_at DESC,m.rowid DESC LIMIT 383
        )
      ) END AS result FROM batch r`,JSON.stringify(rooms),needle,remember?1:0);
    for (const {id,result} of rows) {
      if (result instanceof Uint8Array && result.byteLength===globalThis.WarmthSearch?.blocks?.WORDS*4)
        out.set(id,{amount:0,rows:[],bits:new Uint32Array(result.slice().buffer)});
      else if (typeof result==="string") out.set(id,JSON.parse(result));
    }
    // Match bodies and integer positions travel separately. Resolve only
    // the first three excerpts per room here, before yielding, against the
    // same SQLite revision. At most 18 rows per lookup. Room ownership is
    // checked again and rowids never leave this function.
    const selected=new Map();
    for (const [room,{rows}] of out) {
      for (const row of rows) {
        if (selected.has(row.pos)) return new Map();
        selected.set(row.pos,{room,row});
      }
    }
    if (selected.size) {
      const details=db.all(`SELECT rowid AS pos, conversation_id AS room, sender, created_at AS ts,
          CASE WHEN typeof(id)='text' AND length(CAST(id AS BLOB))<=1024 THEN id END AS id
        FROM messages WHERE rowid IN (SELECT value FROM json_each(?))`,JSON.stringify([...selected.keys()]));
      for (const {pos,id,room,sender,ts} of details) {
        const ref=selected.get(pos);
        if (!ref || ref.room!==room || typeof id!=="string" || id.includes("\0")) return new Map();
        Object.assign(ref.row,{id,sender,createdAt:ts});
        selected.delete(pos);
      }
      if (selected.size) return new Map();
    }
    return out;
  }
  try {
    return inboxHint(directory,rooms,needle,read,prepare);
  } catch { return new Map(); }
}

// A local, cancellable negative index for a focused inbox. There is no
// result list here: even a possible match still uses the normal authorized
// reader. Keep exactly the query's batch boundaries, including absent rooms.
export async function prepareShort({db,roster,initial,current,clock,projection}) {
  if (!Array.isArray(roster) || roster.length<3 || roster.length>256 || !current()) return;
  const now=()=>performance.now();
  const start=now(), directory=previewDirectory(db.raw,current);
  const plan={...projection,needle:"",prepare:true};
  let since=start;
  const more=()=>now()-start<800 && current();
  for (let i=0;i<roster.length && more();i+=32) {
    const selected=roster.slice(i,i+32);
    if (selected.length<3) break;
    const allowed=i ? previewChannels(db,selected,clock()) : initial;
    for(let slot=0;slot<selected.length;slot+=6) {
      if(now()-since>=4) {
        if(globalThis.scheduler?.postTask) await scheduler.postTask(()=>{}, {priority:"background"});
        else await new Promise(resolve=>setTimeout(resolve,0));
        since=now();
      }
      if(!more())return;
      const chunk=shortChannels(selected,allowed,slot);
      readShort(db,chunk,plan,directory);
    }
  }
}

function shortChannels(requested,allowed,slot) {
  const chunk=[];
  for(const [room,member] of requested.slice(slot,slot+6)){
    const entry=allowed.get(room);
    if(entry?.actor.id===member)chunk.push([room,member,entry.seal]);
  }
  return chunk;
}

// Recheck the actor, membership and seal before warming or querying.
export function previewChannels(db,requested,now){
  const unique=new Set()
  for(const pair of requested){
    if(!Array.isArray(pair)||pair.length!==2||!pair.every(validId)||unique.has(pair[0]))throw denied('invalid_search',400)
    unique.add(pair[0])
  }
  // Only these actors can match the requested pairs. Still resolve all
  // their direct rooms together to reject a shadowed primary room.
  const people=new Map()
  const selected=JSON.stringify([...new Set(requested.map(pair=>pair[1]))])
  addActors(people,actorRows(db,null,false,null,selected),now)
  return people.size?rooms(db,people,false,null,unique):new Map()
}

// Only the chat drawer and the inbox request these previews. This never
// grants Spotlight or a model access to the transcript. Bind results to
// request positions, not titles, actor IDs or attachment metadata.
export async function chatPreviews({db,input,current,now,kinds,read,yieldTask,batch}){
  const bad=()=>denied('invalid_search',400)
  // The inbox needs one count and the first few matches per room. It
  // never accepts caller-supplied visibility, sorting or paging rules.
  const grouped=input?.v===2
  const fields=grouped?['v','rooms','q','kind','expand']:['v','rooms','q','kind','after','until']
  if(!input||(!grouped&&input.v!==1)||!Array.isArray(input.rooms)||!input.rooms.length||
    input.rooms.length>(grouped?32:256)||Object.keys(input).some(k=>!fields.includes(k)))throw bad()
  if(grouped&&(input.kind!=='' || input.expand!==undefined &&
    (input.expand!==true||input.rooms.length!==1)))throw bad()
  const {q,kind,after,until}=input
  const day=after!==undefined||until!==undefined
  if(typeof q!=='string'||q.length>240||typeof kind!=='string'||kind&&!Object.hasOwn(kinds,kind)||
    !kind&&!q.trim()&&!day||day&&(!Number.isSafeInteger(after)||!Number.isSafeInteger(until)||after>=until))throw bad()
  const guard=()=>{if(!current())throw denied()}
  guard()
  const allowed=previewChannels(db,input.rooms,now)
  const directory=previewDirectory(db.raw,current)
  const plan=grouped&&!input.expand&&input.rooms.length>=3&&batch?.(q)
  const options={q,kind,after,until,visibleOnly:'1',preview:'1',indexed:'0'}
  const query=k=>options[k]
  const hits=[],groups=[]
  let failed=0,since=performance.now(),short
  for(const [slot,[id,actor]] of input.rooms.entries()){
    if(performance.now()-since>5){await yieldTask();since=performance.now()}
    guard()
    if(plan && slot%6===0){
      short=readShort(db,shortChannels(input.rooms,allowed,slot),plan,directory)
      guard()
    }
    const channel=allowed.get(id)
    if(!channel||channel.actor.id!==actor){++failed;continue}
    // Stable sorting favours every earlier slot at the boundary. A later
    // room can only displace a result with a strictly newer visible row.
    const cutoff=hits.length===60 && at(hits[59].createdAt)?hits[59].createdAt:0
    const items=short?.get(id)??await read(id,{actor,directory,seal:Math.max(channel.seal,cutoff)},query)
    guard()
    if(grouped){
      const {amount,rows}=items
      if(!Array.isArray(rows)||!Number.isSafeInteger(amount)||amount<0||amount>51||
         rows.length!==Math.min(amount,input.expand?50:3)||
         rows.some(item=>!item.text || !validId(item.id) || !at(item.createdAt)))throw bad()
      if(rows.length)groups.push({
        slot,total:Math.min(amount,50),capped:amount>50,
        hits:rows.map(({id,text,clip,sender,createdAt})=>
          ({id,text,clip,sender:sender==='user'?'user':'role',createdAt}))
      })
      continue
    }
    if(!Array.isArray(items))throw bad()
    for(const {id,text,clip,sender,createdAt} of items){
      if(text)hits.push({slot,id,text,clip,sender:sender==='user'?'user':'role',createdAt})
    }
    if(items.length){
      // Stable ties retain room order, then the original SQLite rowid order.
      hits.sort((a,b)=>b.createdAt-a.createdAt)
      if(hits.length>60)hits.length=60
    }
  }
  guard()
  return grouped?{v:2,groups,failed}:{v:1,hits,failed}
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
function senderName(room,id,groupRoster){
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
const shareable=`CASE WHEN m.meta='{}' THEN 1
  WHEN json_type(CASE WHEN json_valid(m.meta) THEN m.meta END)='object' THEN
    NOT COALESCE(json_extract(m.meta,'$.recalled'),0)
    AND NOT COALESCE(json_extract(m.meta,'$.hidden'),0)
    AND NOT COALESCE(json_extract(m.meta,'$.rejected'),0)
    AND NOT COALESCE(json_extract(m.meta,'$.noMem'),0)
    AND NOT COALESCE(json_extract(m.meta,'$.private'),0)
  END`
const columns=(scan=false,term=false)=>`m.rowid AS pos,m.id,m.conversation_id AS room,m.sender,m.created_at AS sent,
  CASE WHEN m.kind IN ('text','voice') AND m.deleted_at IS NULL AND (m.turn_id IS NULL OR
      (t.conversation_id=m.conversation_id AND m.variant=t.active_variant))
      AND length(CAST(${body} AS BLOB))<=65536
      ${term?'AND instr(yw_fold('+body+'),?)>0':''}
    THEN CASE WHEN ${shareable} THEN ${body} END
    END AS body
  FROM messages m ${scan?'NOT INDEXED':''} LEFT JOIN turns t ON t.id=m.turn_id`

// Look for candidates inside SQLite. Never send complete threads across the
// WASM bridge. The range query bounds work for a common term, gaps after a
// purge, a last-page hit and the no-match case.
// Fast negative test for pages of short, ordinary text. Normalize once
// per bounded page instead of crossing the SQLite/JS boundary for every
// message. A newline prevents adjacent strings from combining. char(1)
// always forces the complete query (including a literal control byte).
// Never return this scratch text, a positive result, or a row id as a hit.
// Only older engines need the per-row NUL guard. Counted callbacks
// already see every byte in a page. Use the same byte budget for a
// transcript and a text bubble. Long rows still use the exact predicate.
// ?1 is the normalized term bound by pageMatch.
const pieceSQL=(db,value)=>`CASE
  WHEN typeof(${value})='text' AND length(CAST(${value} AS BLOB))<=1024
    ${db.raw?.countedSearchText?'':'AND instr('+value+',char(0))=0'} THEN ${value}
  WHEN length(CAST(${value} AS BLOB))<=65536 AND instr(yw_fold(${value}),?1)>0 THEN char(1)
  END`
const pagePiece=db=>`CASE WHEN ${shareable} AND (m.turn_id IS NULL OR EXISTS (
      SELECT 1 FROM turns t WHERE t.id=m.turn_id
      AND t.conversation_id=m.conversation_id AND t.active_variant=m.variant
    )) THEN
    CASE WHEN m.kind='voice' THEN ${pieceSQL(db,body)}
      ELSE ${pieceSQL(db,'m.content')} END END`
const pageMatch=`CASE WHEN sample IS NOT NULL THEN yw_page_match(sample,?) ELSE 0 END AS possible`
const scanBoundary=piece=>`SELECT first,n,${pageMatch}
  FROM (SELECT min(pos) AS first,count(*) AS n,group_concat(piece,char(10)) AS sample FROM (
    SELECT rowid AS pos,CASE WHEN deleted_at IS NULL AND kind IN ('text','voice')
        AND conversation_id IN (SELECT value FROM json_each(?)) THEN ${piece} END AS piece
      FROM messages m WHERE rowid<? ORDER BY rowid DESC LIMIT ?
  ))`
// Force the rowid range. The per-room index otherwise sorts a whole
// conversation for each batch and becomes quadratic on long histories.
const scanSQL=`SELECT ${columns(true)}
  WHERE m.rowid>=? AND m.rowid<? AND m.deleted_at IS NULL AND m.kind IN ('text','voice')
  AND m.conversation_id IN (SELECT value FROM json_each(?))
  AND length(CAST(${body} AS BLOB))<=65536 AND instr(yw_fold(${body}),?)>0
  ORDER BY m.rowid DESC`

// Limit reads by room and local date on idx_messages_conv. A compound
// (created_at,rowid)<(?,?) comparison can rescan an entire timestamp on
// every page of a bulk import. Seek into the tied millisecond by rowid,
// then continue with strictly older times (even on an empty tied page).
function timeline(db,id,range,term,start){
  const piece=term&&pagePiece(db)
  const [from,until]=range||[0,Number.MAX_SAFE_INTEGER]
  const size=term?BATCH:LIMIT+1
  let [time,pos]=start?.before||[until,null]
  let inspect=0
  function advance(last){
    if(!at(last?.sent)||last.sent<from||!Number.isSafeInteger(last.pos)||
        (pos==null?last.sent>=time:last.sent!==time||last.pos>=pos))throw denied()
    time=last.sent
    pos=last.pos
  }
  return ()=>{
    const tied=pos!=null
    const bound=tied?'m.created_at=? AND m.rowid<?':'m.created_at>=? AND m.created_at<?'
    const args=tied?[id,time,pos]:[id,from,time]
    const where=`WHERE m.conversation_id=? AND ${bound} AND typeof(m.created_at)='integer'
      ORDER BY m.created_at DESC,m.rowid DESC`
    if(term&&!inspect){
      const {n,possible}=db.get(`SELECT n,${pageMatch}
        FROM (SELECT count(*) AS n,group_concat(piece,char(10)) AS sample FROM (
          SELECT CASE WHEN deleted_at IS NULL AND kind IN ('text','voice') THEN ${piece} END AS piece
          FROM messages m ${where} LIMIT ?
        ))`,term,...args,SCAN_WINDOW)
      if(!possible){
        if(n<SCAN_WINDOW){
          pos=null
          return {rows:[],more:tied}
        }
        // Covering index only. Do not materialize message contents to
        // advance the cursor over an entirely negative page.
        advance(db.get(`SELECT m.created_at AS sent,m.rowid AS pos FROM messages m
          ${where} LIMIT 1 OFFSET ?`,...args,n-1))
        return {rows:[],more:true}
      }
      inspect=Math.ceil(n/size)
    }
    // Keep the full, per-message visibility query for every possible hit.
    const rows=db.all(`SELECT ${columns(false,term)} ${where} LIMIT ?`,
      ...(term?[term]:[]),...args,size)
    if(inspect)inspect--
    if(rows.length===size){
      advance(rows.at(-1))
      return {rows,more:true}
    }
    pos=null
    return {rows,more:tied}
  }
}

// Probe a larger range on a negative search. For a possible match,
// keep the original small page bound (including long voice transcripts).
const SCAN_WINDOW=6*BATCH
const cut=`SELECT min(rowid) AS first,count(*) AS n FROM
  (SELECT rowid FROM messages WHERE rowid<? ORDER BY rowid DESC LIMIT ?)`
function acrossRooms(db,channels,term,start){
  const boundary=scanBoundary(pagePiece(db))
  let cursor=typeof start==='number'&&start?start:Number.MAX_SAFE_INTEGER
  const allowed=JSON.stringify([...channels.keys()])
  let inspectUntil=null
  return ()=>{
    if(inspectUntil==null){
      const {n,first,possible}=db.get(boundary,term,allowed,cursor,SCAN_WINDOW)
      if(!n)return {rows:[]}
      if(!Number.isSafeInteger(first)||first>=cursor)throw denied()
      if(!possible){
        cursor=first
        return {rows:[],more:n===SCAN_WINDOW}
      }
      inspectUntil=first
    }
    const {first,n}=db.get(cut,cursor,BATCH)
    if(!n||!Number.isSafeInteger(first)||first>=cursor||first<inspectUntil)throw denied()
    const rows=db.all(scanSQL,first,cursor,allowed,term)
    cursor=first
    if(cursor===inspectUntil)inspectUntil=null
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
  const {db,fold,hash,stamp,token,nameMatcher=globalThis.WarmthSearch?.nameMatcher}=host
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
  // The Home "All" tab launches three independent lookups on the same
  // profile. Project the roster once for that burst only. Each consumer
  // still evaluates its own pauses, membership and message permissions.
  // This projection is never used to open or resolve a result.
  let projection
  function sharedRows(bundle,group,rev){
    if(typeof bundle!=='string'||bundle.length!==36||rev==null||
       !['roles','groups','messages'].includes(group))return
    if(!projection||projection.id!==bundle||projection.rev!==rev||projection.used.has(group)){
      const next={id:bundle,rev,used:new Set(),rows:actorRows(db)}
      projection=next
      setTimeout(()=>{if(projection===next)projection=null},0)
    }
    const read=projection
    read.used.add(group)
    if(read.used.size===3)projection=null
    return read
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
    let start=0,history=null,phonetic
    if(after!=null){
      const ref=take(after,'next')
      if(ref.fingerprint!==fingerprint||ref.rev!==revision(group))throw denied()
      start=ref.start
      history=ref.history
      phonetic=ref.phonetic
    }
    const rev=revision(group)
    const checkCurrent=()=>{
      cancel(signal)
      if(rev!==revision(group))throw denied()
    }
    // Pin literal-only pages if the optional dictionary was unavailable.
    // Mixing search modes mid-cursor would change the title offsets.
    const titles=group==='roles'||(multi&&!only)
    const shared=!after&&!only?sharedRows(request.bundle,group,rev):undefined
    const spell=titles&&phonetic!==false&&nameMatcher?await nameMatcher(needle):null
    checkCurrent()
    if(phonetic&&!spell)throw denied()
    const matches=[]
    let next=null
    if(group==='tasks'){
      next=await scanTasks(host,request,start,needle,matches,checkCurrent)
    }else if(!multi&&group!=='messages'){
      const entries=group==='roles'?[...actors(db,host.now(),undefined,shared).values()]:host.titles()
      for(let i=start;i<entries.length;i++){
        const item=entries[i],title=plain(item.name??item.title)
        if(!fold(title).includes(needle)&&!(group==='roles'&&spell?.(title)))continue
        if(matches.length===LIMIT){next=i;break}
        const view=group==='roles'?
          {title,kind:'role',at:item.created,ordinal:item.ordinal}:
          {title,kind:item.kind,parent:item.dir,at:item.updated}
        matches.push({item,id:item.id,view})
      }
    }else{
      const people=actors(db,host.now(),undefined,shared)
      const channels=multi?groupRooms(db,people,only):rooms(db,people)
      // Labels are only needed for a speaker in a matching group message.
      // A missing group module cannot prevent looking up a direct chat.
      let groupRoster
      // Room names precede message results. A continuation is either an
      // offset in this short list or a keyset boundary in the message log.
      if(multi&&!only&&(!start||start.titles)){
        const groups=[...channels.values()]
        for(let i=start?.titles||0;i<groups.length;i++){
          const room=groups[i]
          if(!fold(room.title).includes(needle)&&!spell?.(room.title))continue
          if(matches.length===LIMIT){next={titles:i};break}
          matches.push({id:room.id,item:{room},roomOnly:true,view:{kind:'room',
            title:room.title,at:room.born,ordinal:room.ordinal,members:room.members.size}})
        }
      }
      const part=needle.split(' ').sort((a,b)=>b.length-a.length)[0]
      const read=only?timeline(db,only,range,part,start):acrossRooms(db,channels,part,start)
      let beat=now(),timerDue=0,chunks=0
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
          if(actor&&!groupRoster){
            groupRoster=(await import('../group-turns.mjs')).roster
            checkCurrent()
          }
          const view=multi?
            {title:room.title,kind:'group',ordinal:room.ordinal,author:actor?senderName(room,actor.id,groupRoster):undefined}:
            {title:plain(room.actor.name),kind:'message',branch:room.branch,ordinal:room.actor.ordinal}
          matches.push({id:row.id,item:{row,...active},view:{...view,me:row.sender==='user',text:clip,at:row.sent}})
        }
        const end=now(),done=next!==null||!more
        if(end-beat>=5||(!done&&++chunks>=8)){
          // Include expensive final batches. A queued cancellation or a
          // changed profile must win before we mint navigation tickets.
          const fast=!done&&end<timerDue
          await host.yield(fast,done||!timerDue)
          checkCurrent()
          beat=now()
          if(!fast)timerDue=beat+16
          chunks=0
        }
        if(done)break
      }
    }
    checkCurrent()
    const batch=token()
    const items=matches.map(({id,item,view,roomOnly})=>({...view,
      ticket:keep({type:'row',group,id,roomOnly,batch,fingerprint:proof(group,item)})}))
    // Previous pages remember a boundary, never the query or any text.
    const page=(start,history)=>keep({type:'next',batch,rev,fingerprint,start,history,phonetic:!!spell})
    const more=next===null?null:page(next,{start,history})
    const back=history?page(history.start,history.history):null
    return {items,batch,more,back,review:keep({type:'check',batch,rev,group})}
  }
  // Release every SQLite statement before yielding to input. Discard a
  // partially built index on a lock, rename, account switch or cancellation.
  async function shortcutRooms(when,signal){
    const people=new Map()
    let dirty=false, cursor, beat=now(), slices=0
    const stop=db.raw.watchDirectory?.(()=>{dirty=true})
    try{
      for(;;){
        const batch=actorRows(db,null,true,cursor)
        addActors(people,batch,when)
        if(now()-beat>=6){
          // Bound high-priority continuations. Timers, e.g. abort signals,
          // can otherwise starve when the scheduler always prefers yield().
          await host.yield(++slices%3!==0)
          cancel(signal)
          if(dirty)throw denied()
          beat=now()
        }
        if(batch.length<ROLE_BATCH)break
        const next=batch.at(-1).atRow
        if(!/^-?\d+$/.test(next)||next===cursor)throw denied()
        cursor=next
      }
      return people.size?rooms(db,people,true):new Map()
    }finally{stop?.()}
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
        const directory=body.id?primaryChannels(db,when,body.id):await shortcutRooms(when,signal)
        cancel(signal)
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
