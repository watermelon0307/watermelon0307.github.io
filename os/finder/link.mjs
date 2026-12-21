// Search authorized text projections, never attachment blobs or cached messages.
// No query string, index, drafts, clipboard, persistent state or model calls.
import {excerpt,localRange} from './catalog.mjs'

const PAGE=12, REMOTE=100, CHUNKS=3
const clean=value=>String(value??'').replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu,' ').replace(/\s+/gu,' ').trim()
const positive=value=>Number.isSafeInteger(value)&&value>0
const stale=()=>Object.assign(Error('訊息或閱讀範圍已變動，請重新搜尋。'),{code:'STALE'})
// Postgres has microsecond precision. Comparing milliseconds alone would
// miss an edit that happened within the same JavaScript clock tick.
const micros=t=>(String(t).match(/:\d\d\.(\d+)/)?.[1]||'').padEnd(6,'0').slice(3)
const sameTime=(a,b)=>a==null&&b==null||Date.parse(a)===Date.parse(b)&&micros(a)===micros(b)

// The legacy projection has the same membership and visibility checks, but
// cannot identify which member brought a guest. Fall back only on the one
// explicit response for a missing RPC during an incremental deployment.
export function lookupReader(rpc){
  let legacy=false
  return async (args,signal)=>{
    if(!legacy){
      try{return await rpc('history_page',args,signal)}
      catch(e){
        if(e?.code!=='LOOKUP_MISSING'||signal?.aborted)throw e
        legacy=true
      }
    }
    return {rows:await rpc('history',args,signal),legacy:true}
  }
}

function preview(m,needle,fold,summary){
  const filename=clean(m.filename)
  const body=clean(m.body)
  if(needle){
    const clip=excerpt(body,needle,fold)||excerpt(filename,needle,fold)
    if(clip)return clip
    // Old history also searches the displayed AI name.
    if(m.kind!=='bot'||!fold(clean(m.author).replace(/^AI · /,'')).includes(needle))return
  }
  const text=body||filename||clean(summary(m))
  const start=[...text.slice(0,194)].slice(0,96).join('')
  return start.length<text.length?start+'…':start
}

export async function searchPage({read,room,fold,summary,signal,term,day,filter,sender='',before=null,seat=null}){
  if(!room||typeof term!=='string'||term.length>80||!['all','images','files','bot','human'].includes(filter)||
     before!==null&&!positive(before))throw stale()
  const needle=fold(clean(term))
  const range=day?localRange(day):null
  const filterBy=filter==='images'||filter==='files'?filter:'all'
  const hits=[]
  let scanned=0
  for(let i=0;i<CHUNKS;i++){
    if(signal?.aborted)throw signal.reason||stale()
    const result=await read({p_room:room,p_before:before,p_filter:filterBy,
      p_since:range?new Date(range[0]).toISOString():null,
      p_until:range?new Date(range[1]).toISOString():null},signal)
    if(signal?.aborted)throw signal.reason||stale()
    const rows=result?.rows
    if(!Array.isArray(rows)||rows.length>REMOTE)throw stale()
    if(result.legacy&&sender)throw Object.assign(Error('無成員資料'),{code:'NO_MEMBER'})
    const stamp=result.legacy?'legacy':JSON.stringify([result.joined,result.cleared])
    if(!result.legacy&&(!result.joined||!Number.isSafeInteger(result.cleared)||result.cleared<0))throw stale()
    if(seat!==null&&seat!==stamp)throw stale()
    seat=stamp
    for(const m of rows){
      if(!positive(m?.id)||before!==null&&m.id>=before||m.recalled||!Number.isFinite(Date.parse(m.at)))throw stale()
      before=m.id
      scanned++
      if(sender&&sender!==m.sender)continue
      if(filter==='bot'&&m.kind!=='bot'||filter==='human'&&!['text','voice'].includes(m.kind))continue
      const text=preview(m,needle,fold,summary)
      if(!text)continue
      // There can be more matches in this server page. Resume from the
      // last displayed hit, rather than skipping its undisplayed suffix.
      if(hits.length===PAGE)return {hits,seat,next:hits.at(-1).id,scanned:scanned-1}
      hits.push({id:m.id,kind:m.kind,at:m.at,edited:m.edited||null,text,
        author:clean(m.author),sender:m.sender||null})
    }
    if(rows.length<REMOTE)return {hits,seat,next:null,scanned}
    if(hits.length>=PAGE)break
  }
  return {hits,seat,next:before,scanned}
}

export function verifyOriginal(row,m,room){
  if(!m||m.id!==row.id||m.room!==room||m.recalled||m.kind!==row.kind||
      row.sender&&row.sender!==m.sender||!sameTime(m.at,row.at)||!sameTime(m.edited,row.edited))throw stale()
  return m
}
