// A read-only comparison of manual corrections, never an insertion into
// recall. Only a selected, previously active text may be copied to Files.
import {primaryChannels} from './os/finder/catalog.mjs'
import {reviewExcerpts} from './yw-cloud-merge.mjs'
import {stampTime,valid,body,expectSave,checkTables} from './yw-cloud-text.mjs'

const policyKey='warmth.mem.meta.'
const record=o=>o&&typeof o==='object'&&!Array.isArray(o)
export function memorySettings(data){
  const result=new Map()
  for(const k of Object.keys(data))if(k.startsWith(policyKey))result.set(k.slice(policyKey.length),data[k])
  return result
}
// Manual corrections transfer expiry to the next id. Reject the entire
// chain if any id is locked or timed, even before its expiration date.
function retention(raw){
  if(raw==null)return ()=>true
  if(typeof raw!=='string'||raw.length>512*1024)return null
  try{
    const m=JSON.parse(raw)
    if(!record(m)||('locks' in m&&!record(m.locks))||('exp' in m&&!record(m.exp))||
       ('defExp' in m&&m.defExp!==0))return null
    return id=>!Object.hasOwn(m.locks||{},id)&&!Object.hasOwn(m.exp||{},id)
  }catch{return null}
}

function checkMemory(db){
  checkTables(db)
  for(const [table,pk,columns] of [
    ['memories',['id'],'character_id created_at content source kind state card source_message_id source_quote retracted_at superseded_by fixed_at fix_kind fix_quote'],
    ['memory_inputs',['memory_id','message_id'],'conversation_id sent_at edited_at']
  ]){
    const [row]=db.all('SELECT type,sql FROM sqlite_schema WHERE name=? AND type IN (\'table\',\'view\')',table)
    expectSave(row?.type==='table'&&/^CREATE TABLE\s/i.test(row.sql))
    const fields=db.all('PRAGMA table_xinfo('+table+')')
    expectSave(fields.every(r=>!r.hidden&&r.pk===pk.indexOf(r.name)+1)&&
      [...pk,...columns.split(' ')].every(k=>fields.some(r=>r.name===k)))
  }
  const [sizes]=db.all(`SELECT count(*) AS n,coalesce(sum(length(CAST(id AS BLOB))+length(CAST(character_id AS BLOB))+
    coalesce(length(CAST(superseded_by AS BLOB)),0)),0) AS bytes FROM memories
    WHERE source='user' OR superseded_by IS NOT NULL`)
  expectSave(sizes.n<=20000&&sizes.bytes<=4194304,'SAVE_MERGE_LIMIT')
}

// Also collect links from non-manual and hidden rows so a replacement,
// merge or source-linked note cannot masquerade as a new manual record.
// No memory content or source quotation is selected here.
function eligible(db,now,readMeta,required){
  checkMemory(db)
  const home=new Map([...primaryChannels(db,now).values()].map(r=>[r.actor.id,r]))
  const prefs=new Map()
  for(const r of db.all(`SELECT id,CASE WHEN json_valid(data) THEN
      (coalesce(json_type(data,'$.memoryPrefs'),'object')='object'
       AND coalesce(json_type(data,'$.memoryPrefs.longTerm'),'true')='true'
       AND coalesce(json_type(data,'$.memoryPrefs.trace'),'true')='true') END AS allowed,
      CASE WHEN json_valid(data) THEN coalesce(json_type(data,'$.memoryPrefs.prefs'),'true')='true' END AS prefs
    FROM characters`)){
    if(r.allowed&&home.has(r.id))prefs.set(r.id,r.prefs)
  }
  const rows=db.all(`SELECT id,character_id AS cid,created_at AS born,superseded_by AS next,
      CASE WHEN kind IN ('event','fact','preference','promise') THEN kind END AS kind,
      source='user' AND source_message_id IS NULL AND source_quote IS NULL
        AND card IS NULL AND fix_quote IS NULL AND typeof(state)='text' AND state<>'待你同意'
        AND typeof(content)='text' AND length(CAST(content AS BLOB)) BETWEEN 1 AND 2000
        AND NOT EXISTS (SELECT 1 FROM memory_inputs i WHERE i.memory_id=m.id)
        AND ((superseded_by IS NULL AND retracted_at IS NULL AND fix_kind IS NULL AND fixed_at IS NULL)
          OR (superseded_by IS NOT NULL AND retracted_at IS NOT NULL AND fix_kind='user'
            AND fixed_at=retracted_at AND fixed_at>=created_at)) AS ok
    FROM memories m WHERE source='user' OR superseded_by IS NOT NULL`)
  const byId=new Map(),incoming=new Map(),rules=new Map(),out=new Map()
  for(const row of rows){
    expectSave(!byId.has(row.id),'SAVE_CORRUPT')
    byId.set(row.id,row)
    if(row.next!=null)incoming.set(row.next,(incoming.get(row.next)||0)+1)
  }
  for(const root of rows){
    const {cid,kind}=root
    if(incoming.has(root.id)||!kind||!prefs.has(cid)||kind==='preference'&&!prefs.get(cid))continue
    const room=home.get(cid),a=room.actor
    if(!stampTime(room.born)||!stampTime(a.created)||!valid(a.kind)||!valid(a.id)||!valid(room.id))continue
    if(!rules.has(cid))rules.set(cid,retention(readMeta(cid)))
    const permitted=rules.get(cid)
    if(!permitted)continue
    const family=[]
    for(let r=root;r&&family.length<64;r=byId.get(r.next)){
      if(!r.ok||!stampTime(r.born)||r.born<=room.seal||r.cid!==cid||r.kind!==kind||
         !valid(r.id)||!r.id.startsWith('mem_')||!permitted(r.id))break
      family.push(r)
      if(r.next===null){
        for(const ancestor of family){
          const {id,born}=ancestor
          const identity=JSON.stringify([room.id,room.born,cid,a.created,a.kind,root.id,root.born,kind,id,born])
          if(required&&required.get(id)!==identity)continue
          out.set(id,{identity,leaf:r.id,born,when:r.born,author:a.name+(a.ordinal?' · '+a.ordinal:'')})
        }
        break
      }
      if(incoming.get(r.next)!==1)break
    }
  }
  expectSave(out.size<=5000,'SAVE_MERGE_LIMIT')
  return out
}

const ids=rows=>new Map([...rows].map(([id,r])=>[id,r.identity]))
export function memoryScope(host,latest,settings){
  expectSave(host.current(),'SAVE_STALE')
  const local=eligible(host.db,host.now(),host.memoryMeta)
  for(const [id,r] of local)if(id===r.leaf)local.delete(id)
  const remote=eligible(latest,host.now(),id=>settings.get(id),ids(local))
  return ids(remote)
}

function excerpts(db,keys,allow){
  const result=new Map(),list=[...new Set(keys)]
  for(let i=0;i<list.length;i+=100){
    for(const r of db.all(`SELECT m.id,m.content FROM json_each(?) x
       CROSS JOIN memories m ON m.id=x.value LIMIT 101`,JSON.stringify(list.slice(i,i+100)))){
      if(body(r.content)&&r.content.length<=500&&allow(r.content))result.set(r.id,r.content)
    }
  }
  return result
}

export function compareMemories(host,older,settings,rev,scope){
  expectSave(host.current(),'SAVE_STALE')
  const past=eligible(older,host.now(),id=>settings.get(id),scope)
  // Only the note active at this particular saved revision. Neither
  // deleted entries nor arbitrary predecessors from that backup qualify.
  for(const [id,r] of past)if(id!==r.leaf)past.delete(id)
  function recheck(){
    const live=eligible(host.db,host.now(),host.memoryMeta,ids(past))
    for(const [id,r] of live){
      if(r.leaf===id||!valid(r.author)||!host.allow(r.author))live.delete(id)
    }
    const text=excerpts(host.db,[...live.values()].map(r=>r.leaf),host.allow)
    for(const [id,r] of live){
      if(!text.has(r.leaf))live.delete(id)
      else r.text=text.get(r.leaf)
    }
    return live
  }
  let initial=recheck()
  const prior=excerpts(older,initial.keys(),host.allow)
  return reviewExcerpts(host,rev,()=>{
    const current=initial||recheck()
    initial=null
    const records=[]
    for(const [id,text] of prior){
      const r=current.get(id)
      if(!r||text===r.text)continue
      const date=new Date(r.born),pad=n=>String(n).padStart(2,'0')
      const day=[date.getFullYear(),pad(date.getMonth()+1),pad(date.getDate())].join('-')
      const time=[pad(date.getHours()),pad(date.getMinutes()),pad(date.getSeconds())]
      const title=r.author+' · '+day+' '+time.join(':')
      const stamp=host.hash(JSON.stringify(['manual-memory-v1',r.identity,text]))
      const local=host.hash(JSON.stringify([r.identity,r.leaf,r.when,title,r.text]))
      records.push({stamp,born:r.born,name:'Memory '+day+' '+time.join('.')+'.txt',
        remote:{kind:'text',stamp,title,text},local:{kind:'text',stamp:local,title,text:r.text}})
    }
    return records.sort((a,b)=>b.born-a.born||a.stamp.localeCompare(b.stamp))
  })
}
