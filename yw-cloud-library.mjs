// Compare active, unbound entries in the World Library. The only output
// is selected plain text in Files. Never evaluate a rule or enable a book.
import {reviewExcerpts} from './yw-cloud-merge.mjs'
import {valid,body,expectSave} from './yw-cloud-text.mjs'

const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u.test(x)
const none=x=>x===undefined||x===null||x===''
const title=x=>valid(x)&&body(x)&&x.trim()===x
function open(x){
  if(x.enabled!==true||!title(x.title))return false
  for(const key of ['deleted','imported','private','hidden','locked','removed','archived']){
    if(Object.hasOwn(x,key)&&x[key]!==false)return false
  }
  return ['character','conversation','dream','dreamKind','line','scope'].every(k=>none(x[k]))
}
function readLibrary(db){
  const schema=db.all("SELECT type,sql FROM sqlite_master WHERE name='settings' COLLATE NOCASE")
  expectSave(schema.length===1&&schema[0].type==='table'&&/^CREATE TABLE\s/i.test(schema[0].sql))
  const fields=db.all('PRAGMA table_xinfo(settings)')
  expectSave(fields.every(f=>!f.hidden&&f.pk===(f.name==='key'?1:0))&&
    ['key','value'].every(name=>fields.some(f=>f.name===name)))
  const table=" FROM settings WHERE key='world.studio' COLLATE BINARY"
  const sizes=db.all("SELECT typeof(value) kind,length(CAST(value AS BLOB)) bytes"+table)
  if(!sizes.length)return null
  expectSave(sizes.length===1&&sizes[0].kind==='text','SAVE_CORRUPT')
  expectSave(sizes[0].bytes<=24000000,'SAVE_MERGE_LIMIT')
  const raw=db.all("SELECT value"+table)[0]?.value
  expectSave(typeof raw==='string','SAVE_CORRUPT')
  expectSave(raw.length<=8000000,'SAVE_MERGE_LIMIT')
  let library
  try{library=JSON.parse(raw)}catch{expectSave(false,'SAVE_CORRUPT')}
  expectSave(object(library)&&Array.isArray(library.books)&&
    Number.isSafeInteger(library.revision)&&library.revision>=0,'SAVE_CORRUPT')
  return library
}

function active(db,host,required,mode){
  const library=readLibrary(db),rows=new Map()
  if(!library)return rows
  const {revision,books}=library
  // Account for ambiguous IDs before filtering discarded or restricted
  // entries. A disabled duplicate must not authorize a different entry.
  const seen=new Set(),ambiguous=new Set()
  const count=id=>{
    if(seen.has(id))ambiguous.add(id)
    seen.add(id)
  }
  let total=0
  for(const b of books){
    expectSave(object(b)&&Array.isArray(b.entries),'SAVE_CORRUPT')
    total+=1+b.entries.length
    expectSave(total<=20000,'SAVE_MERGE_LIMIT')
    count(b.id)
    for(const e of b.entries){
      expectSave(object(e),'SAVE_CORRUPT')
      count(e.id)
    }
  }
  for(const b of books){
    if(!uuid(b.id)||ambiguous.has(b.id)||!open(b))continue
    for(const e of b.entries){
      if(!uuid(e.id)||ambiguous.has(e.id)||!open(e))continue
      if(!none(e.chapter)&&e.chapter!==0)continue
      if(![e.place,e.weather,e.after].every(none))continue
      const key=b.id+'/'+e.id
      if(required&&!required.has(key))continue
      if(!body(e.content))continue
      const label=b.title+' · '+e.title
      if(!host.allow(b.title)||!host.allow(e.title)||!host.allow(e.content))continue
      // Do not retain old labels, keywords, test cases or trigger settings.
      if(mode==='head')rows.set(key,true)
      else if(mode==='past')rows.set(key,e.content)
      else rows.set(key,{title:label,text:e.content,revision})
    }
  }
  return rows
}

export function libraryScope(host,latest){
  expectSave(host.current(),'SAVE_STALE')
  return new Set(active(latest,host,null,'head').keys())
}

export function compareLibrary(host,earlier,rev,scope){
  expectSave(host.current(),'SAVE_STALE')
  expectSave(scope instanceof Set)
  const live=()=>active(host.db,host,scope,'live')
  let initial=live()
  const past=active(earlier,host,initial,'past')
  return reviewExcerpts(host,rev,()=>{
    const now=initial||live()
    initial=null
    const records=[]
    for(const [key,text] of past){
      const local=now.get(key)
      if(!local||local.text===text||!host.allow(text))continue
      const {title}=local
      const stamp=host.hash(JSON.stringify(['world-library-v1',key,text]))
      const fingerprint=host.hash(JSON.stringify([key,local.revision,title,local.text]))
      records.push({stamp,key,remote:{stamp,title,kind:'text',text},
        local:{stamp:fingerprint,title,kind:'text',text:local.text}})
    }
    records.sort((a,b)=>a.remote.title.localeCompare(b.remote.title,'zh-Hant')||a.key.localeCompare(b.key))
    return records.map(({key,...record},i)=>({...record,name:'Worldbook '+String(i+1).padStart(3,'0')+'.txt'}))
  })
}
