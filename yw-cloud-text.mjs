// Recover selected versions of the owner's plain, edited messages. Keep
// old and current saves separate. Only the selected text (no chat record)
// can enter Files, through the same review and commit as other copies.
import {primaryChannels} from './os/finder/catalog.mjs'
import {reviewExcerpts} from './yw-cloud-merge.mjs'

// Shared bounds and schema checks for private text that may become an excerpt.
export {stampTime,valid,body,require as expectSave,checkTables}
const columns={
  characters:'id kind name data pinned created_at',
  conversations:'id type members settings title created_at pinned last_message_at',
  messages:'id sender kind meta turn_id variant conversation_id content created_at deleted_at'
}
const stampTime=n=>Number.isSafeInteger(n)&&n>0&&n<8640000000000000
const valid=s=>typeof s==='string'&&s.length>0&&s.length<=256&&!/[\u0000-\u001f\u007f\p{Cs}]/u.test(s)
const body=s=>typeof s==='string'&&s.length<=4000&&!!s.trim()&&
  !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069\p{Cs}]/u.test(s)
function require(ok,code='SAVE_OLD'){
  if(!ok)throw Object.assign(new Error(code),{code})
}
function checkTables(db){
  const schema=db.all("SELECT type,name,sql FROM sqlite_schema WHERE name IN ('messages','characters','conversations') AND type IN ('table','view')")
  for(const [name,list] of Object.entries(columns)){
    const row=schema.find(r=>r.name===name)
    require(row?.type==='table'&&/^CREATE TABLE\s/i.test(row.sql))
    const fields=db.all('PRAGMA table_xinfo('+name+')')
    require(fields.every(r=>!r.hidden&&r.pk===(r.name==='id'?1:0))&&
      list.split(' ').every(w=>fields.some(r=>r.name===w)))
  }
  // Bound roster projections before parsing names, members or flags.
  for(const [table,fields] of [['characters',['id','name','kind']],['conversations',['id','title','members']]]){
    const sizes=fields.map(k=>'coalesce(length(CAST('+k+' AS BLOB)),0)').join('+')
    const [r]=db.all('SELECT count(*) AS n,coalesce(sum('+sizes+'),0) AS bytes FROM '+table)
    require(r.n<=5000&&r.bytes<=4194304,'SAVE_MERGE_LIMIT')
  }
}
const eligible=`m.sender='user' AND m.kind='text' AND m.deleted_at IS NULL
  AND m.turn_id IS NULL AND m.variant=0 AND typeof(m.content)='text'
  AND length(CAST(m.content AS BLOB)) BETWEEN 1 AND 16000
  AND typeof(m.meta)='text' AND length(CAST(m.meta AS BLOB))<=32768
  AND CASE WHEN json_valid(m.meta) THEN json_type(m.meta)='object'
    AND NOT EXISTS (
      SELECT 1 FROM json_each(m.meta) x
      WHERE x.key NOT IN ('edited','original','manual','minor','cid','operationId')
         OR x.type IN ('object','array') GROUP BY x.key
    )
    AND NOT EXISTS (SELECT 1 FROM json_each(m.meta) x GROUP BY x.key HAVING count(*)>1)
  END`

// Start with the local edit history. Never export a list of all users'
// messages to JavaScript, including on old saves with long threads.
function edited(db){
  checkTables(db)
  const rows=db.all(`SELECT m.id FROM messages m WHERE m.sender='user'
    AND m.kind='text' AND m.deleted_at IS NULL AND m.turn_id IS NULL
    AND CASE WHEN json_valid(m.meta) THEN json_type(m.meta,'$.edited')='integer' END
    LIMIT 2001`)
  require(rows.length<=2000,'SAVE_MERGE_LIMIT')
  return rows.map(r=>r.id).filter(valid)
}
// First check the envelope against the visible roster and both versions.
// SQL.js must never hand the page a hidden or unverified body. The current
// cloud save is used only to test access. Its text need not leave SQLite.
function envelopes(db,ids,now,local,expected){
  checkTables(db)
  const out=new Map()
  if(!ids.length)return out
  const channels=primaryChannels(db,now)
  if(!channels.size)return out
  const query=`SELECT m.id,m.conversation_id AS room,m.created_at AS sent,
    json_extract(m.meta,'$.edited') AS edited
    FROM json_each(?) ids CROSS JOIN messages m ON m.id=ids.value
    WHERE ${eligible} LIMIT 2001`
  const wanted=new Set(ids)
  for(let i=0;i<ids.length;i+=100){
    for(const row of db.all(query,JSON.stringify(ids.slice(i,i+100)))){
      const channel=channels.get(row.room)
      if(!channel||!wanted.has(row.id)||!stampTime(row.sent)||row.sent<=channel.seal||
         !stampTime(channel.born)||!stampTime(channel.actor.created)||
         row.edited!=null&&!stampTime(row.edited)||local&&!row.edited)continue
      const a=channel.actor
      if(!valid(channel.id)||!valid(a.id)||!valid(a.kind))continue
      const identity=JSON.stringify([channel.id,channel.born,a.id,a.created,a.kind,row.sent])
      if(expected&&expected.get(row.id)!==identity)continue
      require(!out.has(row.id),'SAVE_CORRUPT')
      out.set(row.id,{identity,sent:row.sent,edit:row.edited||0,
        author:local?a.name+(a.ordinal?' · '+a.ordinal:''):''})
    }
  }
  return out
}
function content(db,allowed,allow){
  const ids=[...allowed.keys()],out=new Map()
  const query=`SELECT m.id,m.content AS text FROM json_each(?) ids
    CROSS JOIN messages m ON m.id=ids.value LIMIT 101`
  for(let i=0;i<ids.length;i+=100){
    for(const {id,text} of db.all(query,JSON.stringify(ids.slice(i,i+100)))){
      const entry=allowed.get(id)
      if(!entry||!body(text)||!allow(text))continue
      require(!out.has(id),'SAVE_CORRUPT')
      out.set(id,{...entry,text})
    }
  }
  return out
}
const identities=records=>new Map([...records].map(([id,r])=>[id,r.identity]))
export function messageScope(host,latest){
  require(host.current(),'SAVE_STALE')
  const ids=edited(host.db)
  const local=identities(envelopes(host.db,ids,host.now(),true))
  return identities(envelopes(latest,[...local.keys()],host.now(),false,local))
}
export function compareMessages(host,older,rev,scope){
  require(host.current(),'SAVE_STALE')
  const past=envelopes(older,[...scope.keys()],host.now(),false,scope)
  function recheck(){
    const visible=envelopes(host.db,[...past.keys()],host.now(),true,scope)
    for(const [id,r] of visible){
      if(r.edit<=past.get(id).edit||!valid(r.author)||!host.allow(r.author))visible.delete(id)
    }
    return content(host.db,visible,host.allow)
  }
  // All three permission checks have completed, including a second read
  // of the live store after downloading the older version.
  let initial=recheck()
  for(const id of past.keys())if(!initial.has(id))past.delete(id)
  const prior=content(older,past,host.allow)
  function rows(){
    const live=initial||recheck()
    initial=null
    const records=[]
    for(const [id,old] of prior){
      const cur=live.get(id)
      if(!cur||old.text===cur.text)continue
      const {author,sent,identity}=cur
      const d=new Date(sent),pad=v=>String(v).padStart(2,'0')
      const date=[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')
      const time=[pad(d.getHours()),pad(d.getMinutes()),pad(d.getSeconds())]
      const name='Message '+date+' '+time.join('.')+'.txt'
      const title=author+' · '+date+' '+time.join(':')
      const stamp=host.hash(JSON.stringify(['private-message-v1',identity,id,old.text]))
      const liveStamp=host.hash(JSON.stringify([identity,id,title,cur.edit,cur.text]))
      records.push({name,stamp,sent,remote:{kind:'text',stamp,title,text:old.text},
        local:{kind:'text',stamp:liveStamp,title,text:cur.text}})
    }
    return records.sort((a,b)=>b.sent-a.sent||a.stamp.localeCompare(b.stamp))
  }
  return reviewExcerpts(host,rev,rows)
}
