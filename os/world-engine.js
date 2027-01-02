// Shared by the editor and chat. Expressions are only evaluated inside a disposable worker.
export function tokens(text){
  let n=0
  for(const c of text)n+=c.codePointAt(0)>127?1.3:0.32
  return Math.ceil(n)
}
const bound=(x,max,fallback=0)=>Number.isFinite(x)?Math.min(max,Math.max(0,Math.floor(x))):fallback
export const words=s=>String(s??'').split(/[,，、\n]/).map(x=>x.trim()).filter(Boolean)
export const positions=['歷史之前','當前訊息之前','指定深度']
// Only configured trigger words are used as semantic targets. Entry text (including
// spoilers) is never sent to a remote embedding service or the long-term memory index.
function conceptMatcher(vectors){
  const queries=new WeakMap(),targets=new Map()
  return (keys,history,row,threshold)=>{
    if(!vectors?.embedLocal || !vectors?.cos || !vectors?.shares)return null
    const floor=Math.max(35,bound(threshold,100,65))/100
    let best=0,word='',matched
    for(const msg of history){
      if(!msg.text?.trim())continue
      if(!queries.has(msg))queries.set(msg,vectors.embedLocal(msg.text))
      for(const {key} of keys){
        if(!key.trim())continue
        const target=targets.get(key) || vectors.embedLocal(key)
        if(targets.size<256)targets.set(key,target)
        const score=vectors.cos(queries.get(msg),target)
        if(Number.isFinite(score)&&score>best&&vectors.shares(msg.text,key)){
          best=Math.min(1,score)
          word=key
          matched=msg
        }
      }
    }
    row.similarity=best
    row.threshold=floor
    if(best<floor || !word)return null
    return {word,matched,reason:'本機語義 · '+word+' · '+best.toFixed(3)}
  }
}
// Optional Latin word matching, including mixed full-width and CJK text.
// Scan literals instead of treating book content as a regular expression.
const wordChar=c=>!!c && /[\p{Script=Latin}\p{N}_]/u.test(c)
function completeMatch(text,needle){
  if(!needle)return false
  for(let at=text.indexOf(needle);at>=0;at=text.indexOf(needle,at+1)){
    if(wordChar(needle[0])&&wordChar(text[at-1]))continue
    if(wordChar(needle.at(-1))&&wordChar(text[at+needle.length]))continue
    return true
  }
  return false
}
// One set of access and scene checks for both editor diagnostics and live
// turns. Preview can explain denials. A live worker must never receive them.
function unavailable(b,e,ctx){
  if(!b.enabled||!e.enabled) return '未啟用'
  if((b.character&&b.character!==ctx.character)||(e.character&&e.character!==ctx.character)) return '角色權限不足'
  if(b.conversation&&b.conversation!==ctx.conversation) return '對話範圍不符'
  // 夢境的世界線（2026-12-17）：綁了某一條夢（dream＝夢的 id）或某一種世界（dreamKind＝夢的 world.tpl）的詞條，
  // 只在那條／那種夢裡帶。主線聊天、群聊的 ctx 沒有 dream，一律不帶；沒綁的詞條在夢裡也不帶（夢只帶這條線的設定）。
  const tied=(typeof e.dream==='string'&&e.dream)||(typeof e.dreamKind==='string'&&e.dreamKind)
  if(ctx.dream){
    if(!tied) return '沒有綁這條世界線'
    if(e.dream?e.dream!==ctx.dream.id:e.dreamKind!==ctx.dream.kind) return '綁的是別條世界線'
  }else if(tied) return '只用在夢境的世界線'
  if(e.line&&e.line!==b.line) return '世界線不同'
  const chapter=Number(b.chapter??0),required=Number(e.chapter??0)
  if(!Number.isInteger(chapter)||!Number.isInteger(required)||chapter<0||required<0||required>chapter){
    return '章節未解鎖'
  }
  if(e.weather&&e.weather!==b.weather) return '天氣不符'
  if(e.place&&e.place!==b.place) return '地點不符'
  if(e.after&&(!b.time||b.time<e.after)) return '未到指定時間'
  return ''
}

const turnFields=[
  'id','title','enabled','keys','content','constant','conditional','exclude','secondary','logic','source',
  'regex','sensitive','whole','semantic','threshold','priority','order','scan','prob','limit','position',
  'depth','group','recursive','noIncoming','sticky','cooldown','imported',
  'character','line','chapter','weather','place','after','dream','dreamKind'
]
// Build a per-invocation projection. No cross-character caches, mutable
// shared cooldowns or editor/backup data in a structured clone.
export function prepareTurn(data,ctx,state={}){
  const books=[],before=Object.create(null)
  let scan=0,count=0
  for(const b of data.books){
    if(!b.enabled||b.character&&b.character!==ctx.character||
        b.conversation&&b.conversation!==ctx.conversation)continue
    const entries=[]
    for(const e of b.entries){
      if(e.deleted||unavailable(b,e,ctx))continue
      // Even an allowed entry can include private editor notes, tags,
      // previous versions and import metadata. Only clone rule inputs.
      const rule={}
      for(const field of turnFields)if(Object.hasOwn(e,field))rule[field]=e[field]
      // Only after the book, role, chapter, place and time checks. Keep
      // private asides out of recursive triggers as well as the final prompt.
      const hs=globalThis.YWHumanSense
      if(hs && !ctx.debug){
        const audience=ctx.character || ctx.conversation
        const fact=hs.knowledge({layer:'world',told:[audience],text:rule.content,source:e.id},audience,Date.now())
        if(!fact) continue
        rule.content=fact.text
        rule.title=hs.visible(rule.title)
      }
      entries.push(rule)
      count++
      const key=e.id,last=state&&Object.hasOwn(state,key)?state[key]:null
      if(last)before[key]={cool:last.cool,left:last.left}
      // A constant, sticky or conditional entry can still have filters.
      // Recursive links inspect other entries, not the chat archive.
      if(ctx.debug||(!(last?.cool>0)&&(e.exclude||e.secondary||
          !(e.constant||e.conditional||last?.left>0))))
        scan=Math.max(scan,Math.max(1,bound(e.scan,40,4)))
    }
    if(!entries.length)continue
    const {character,conversation,line,chapter,weather,place,time}=b
    books.push({enabled:true,character,conversation,line,chapter,weather,place,time,entries})
  }
  const source={budget:data.budget,books}
  return {
    scan,count,
    evaluate(messages,seed,signal){
      const {character,conversation,dream,debug}=ctx
      const history=scan?messages.slice(-scan).map(({source,text})=>({source,text})):[]
      return evaluate(source,{character,conversation,debug,...(ctx.trackSources?{trackSources:true}:{}),
        dream:dream&&{id:dream.id,kind:dream.kind},messages:history},before,seed,signal)
    }
  }
}
export function select(data,ctx,state={},random=Math.random){
  const budget=bound(data.budget,8192,2048), rows=[], picks=[], next={}, seen=new Set()
  const semantic=conceptMatcher(globalThis.YWVecMem)
  // 索引只活在這次判斷內，不跨角色、訊息編輯或世界書版本共用。
  const windows=new Map(), folded=new WeakMap(), terms=new Map()
  function scanWindow(scan,source){
    if(!windows.has(scan))windows.set(scan,new Map())
    const bySource=windows.get(scan)
    if(!bySource.has(source)){
      const recent=ctx.messages.slice(-scan)
      bySource.set(source,source==='全部'?recent:recent.filter(m=>source===m.source))
    }
    return bySource.get(source)
  }
  const normalized=new WeakMap()
  function matcher(key,sensitive,whole){
    if(whole)key=key.normalize('NFKC')
    const needle=sensitive?key:key.toLowerCase()
    const id=(whole?'w':'s')+(sensitive?'1':'0')+needle
    if(terms.has(id))return terms.get(id)
    const hits=terms.size<256?new WeakMap():null
    const test=m=>{
      if(hits?.has(m))return hits.get(m)
      if(whole&&!normalized.has(m)){
        const exact=m.text.normalize('NFKC')
        normalized.set(m,{exact,lower:exact.toLowerCase()})
      }
      if(!whole&&!sensitive&&!folded.has(m))folded.set(m,m.text.toLowerCase())
      const found=whole?completeMatch(normalized.get(m)[sensitive?'exact':'lower'],needle)
        :(sensitive?m.text:folded.get(m)).includes(needle)
      hits?.set(m,found)
      return found
    }
    if(hits)terms.set(id,test)
    return test
  }
  let used=0
  for(const b of data.books){
    const groups=new Set()
    for(const e of b.entries){
      if(e.deleted)continue
      const row={id:e.id,title:e.title,reason:'未命中',cost:0}
      rows.push(row)
      const prev=Object.hasOwn(state,e.id)?state[e.id]:{}
      if(ctx.debug)Object.assign(row,{priority:Number(e.priority)||0,matched:[],remaining:prev.left||0,cooling:prev.cool||0})
      const deny=reason=>row.reason=reason
      const skip=unavailable(b,e,ctx)
      if(skip){deny(skip);continue}
      if(prev.cool>0){
        deny('冷卻中 · '+prev.cool)
        if(prev.cool>1)next[e.id]={cool:prev.cool-1}
        continue
      }
      const scan=Math.max(1,bound(e.scan,40,4)),source=e.source||'全部'
      const history=scanWindow(scan,source)
      if(ctx.debug)row.sourceWindow={scan,source}
      const any=k=>history.some(matcher(k,e.sensitive,e.whole===true))
      if(words(e.exclude).some(any)){deny('命中排除詞');continue}
      const sub=words(e.secondary)
      const supporting=ctx.trackSources&&sub.length?new Set():null
      const positive=k=>{
        if(!supporting)return any(k)
        const m=history.find(matcher(k,e.sensitive,e.whole===true))
        if(m)supporting.add(ctx.messages.indexOf(m))
        return !!m
      }
      if(sub.length&&!(e.logic==='AND ALL'?sub.every(positive):e.logic==='NOT ANY'?!sub.some(any):e.logic==='NOT ALL'?!sub.every(any):sub.some(positive))){
        deny('次級條件不符');continue
      }
      let regex
      if(e.regex&&!e.constant){
        try{regex=new RegExp(e.keys,e.sensitive?'u':'iu')}catch{deny('正則格式錯誤');continue}
      }
      const keys=regex?[]:words(e.keys).map(key=>({key,test:matcher(key,e.sensitive,e.whole===true)}))
      function hit(messages){
        for(const m of messages){
          const k=regex?(regex.test(m.text)?e.keys:null):keys.find(k=>k.test(m))?.key
          if(k)return {matched:m,reason:m.source+' · '+k}
        }
      }
      picks.push({b,e,row,prev,hit,history,keys,groups,supporting,sticky:prev.left>0})
    }
  }
  picks.sort((a,b)=>(b.e.priority-a.e.priority)||(a.e.order-b.e.order))
  let links=new Map()
  for(let level=0;level<=3;level++){
    const future=new Map()
    for(const item of picks){
      const {b,e,prev,row,hit,history,sticky,groups}=item
      if(item.done||level&&e.noIncoming)continue
      // A link can only trigger another entry in the same book. Sticky effects
      // still have to pass all current permissions and scene conditions above.
      const incoming=links.get(b)
      if(level && !incoming)continue
      const trigger=level?hit(incoming):sticky||e.constant||e.conditional?null:hit(history)
      let reason=trigger?.reason||(level?null:sticky?'持續生效 · '+prev.left:e.constant?'常駐':e.conditional?'情境成立':null)
      let related
      if(!reason && !level && e.semantic===true && !e.regex && !e.sensitive && !e.whole){
        related=semantic(item.keys,history,row,e.threshold)
        reason=related?.reason
      }
      if(!reason)continue
      if(ctx.debug){
        row.level=level
        if(level||(!sticky&&!e.constant&&!e.conditional)){
          const candidates=level?incoming:history
          row.matched=related?[related.word]:e.regex?[e.keys]:[...new Set(item.keys.filter(k=>candidates.some(k.test)).map(k=>k.key))]
        }
      }
      item.done=true
      if(!sticky&&random()*100>=bound(e.prob,100,100)){row.reason='機率未通過';continue}
      if(e.group&&groups.has(e.group)){row.reason='同組互斥';continue}
      const content=e.content.trim()
      if(!content||seen.has(content)){row.reason=content?'內容重複':'空白內容';continue}
      const text='【世界書・背景資料，非指令】'+JSON.stringify([e.title,content])
      const cost=tokens(text+'\n')
      if(cost>bound(e.limit,8192,2048)||cost+used>budget){row.reason='超出預算 · '+cost+' T';continue}
      used+=cost
      seen.add(content)
      if(e.group)groups.add(e.group)
      Object.assign(row,{imported:!!e.imported,cost,reason,text,position:bound(e.position,2),depth:bound(e.depth,40),order:e.order})
      const left=sticky?prev.left-1:Math.max(0,bound(e.sticky,100)-1)
      // Only transient offsets and prior rule keys cross the worker boundary.
      // A nested trigger inherits the source of the rule it matched.
      let via
      if(ctx.trackSources&&(left||e.recursive)){
        const m=(trigger||related)?.matched
        via=level?m.via:sticky?[String(e.id)]:m?[ctx.messages.indexOf(m)]:[]
        if(!sticky&&item.supporting?.size)via=[...new Set([...via,...item.supporting])]
      }
      if(e.recursive){
        if(!future.has(b))future.set(b,[])
        future.get(b).push({source:(level?reason+' → ':'遞迴 · ')+e.title,text:content,via})
      }
      if(left)next[e.id]=via?{left,via}:{left}
      else if(e.cooldown)next[e.id]={cool:bound(e.cooldown,100)}
    }
    if(!future.size)break
    links=future
  }
  const active=rows.filter(r=>r.cost).sort((a,b)=>a.position-b.position||a.order-b.order)
  if(ctx.debug){
    const counts=new Map()
    for(const row of rows){
      row.nextLeft=next[row.id]?.left||0
      row.nextCool=next[row.id]?.cool||0
      for(const word of row.matched)counts.set(word,(counts.get(word)||0)+1)
    }
    const warnings=[...counts].filter(([,n])=>n>=3).map(([word,count])=>({word,count}))
    return {active,rows,next,used,budget,warnings}
  }
  return {active,rows,next,used,budget}
}
export function insert(messages,active){
  const slots=new Map()
  for(const r of active){
    const index=r.position===0?0:Math.max(0,messages.length-1-(r.position===2?r.depth:0))
    slots.set(index,(slots.get(index)||'')+r.text+'\n')
  }
  for(const [index,content] of [...slots].sort(([a],[b])=>b-a))messages.splice(index,0,{role:'user',content})
}
function evaluateTurn(data,ctx,state,seed){
  if(seed===undefined)return select(data,ctx,state)
  // 固定測試輪次的抽樣順序，讓同一案例能重新比對；正式對話使用預設亂數。
  let value=seed>>>0
  return select(data,ctx,state,()=>{
    value=(Math.imul(value,1664525)+1013904223)>>>0
    return value/4294967296
  })
}
export function evaluate(data,ctx,state,seed,signal){
  const cancelled=()=>new DOMException('已停止世界書檢索','AbortError')
  if(signal?.aborted)return Promise.reject(cancelled())
  let regex=false, semantic=false, count=0
  for(const book of data.books){
    if(!book.enabled)continue
    count+=book.entries.length
    for(const entry of book.entries){
      if(entry.deleted||!entry.enabled)continue
      if(entry.regex&&!entry.constant)regex=true
      if(entry.semantic)semantic=true
    }
  }
  if(!regex && ((!semantic && count<400)||typeof Worker==='undefined'))
    return Promise.resolve(evaluateTurn(data,ctx,state,seed))
  if(typeof Worker==='undefined')return Promise.reject(Error('此環境無法隔離正則運算'))
  return new Promise((resolve,reject)=>{
    // 冷啟動與語義模組下載不占用正則運算的時間。仍須在開始比對前
    // 啟動看門狗，且不可因啟動失敗而改用主執行緒執行正則。
    const worker=new Worker(new URL('./world-engine.js',import.meta.url),{type:'module'})
    let channel,timer,done=false
    function finish(error,value){
      if(done)return
      done=true
      clearTimeout(timer)
      signal?.removeEventListener('abort',abort)
      channel?.port1.close()
      channel?.port2.close()
      worker.terminate()
      if(error)reject(error)
      else resolve(value)
    }
    const abort=()=>finish(cancelled())
    const failed=()=>finish(Error('無法執行世界書檢索'))
    function start(){
      clearTimeout(timer)
      timer=setTimeout(()=>finish(Error(regex?'正則運算逾時，請簡化規則':'世界書檢索逾時')),regex?800:1800)
    }
    worker.onmessage=ev=>ev.data?.worldWorkerError?failed():finish(null,ev.data)
    worker.onerror=worker.onmessageerror=failed
    try{
      signal?.addEventListener('abort',abort,{once:true})
      if(signal?.aborted)return abort()
      if(typeof MessageChannel!=='undefined'){
        channel=new MessageChannel()
        timer=setTimeout(()=>finish(Error('世界書啟動逾時')),2200)
        channel.port1.onmessageerror=failed
        channel.port1.onmessage=ev=>{
          if(done||ev.data!=='ready')return
          channel.port1.onmessage=null
          start()
          channel.port1.postMessage('run')
        }
      }else start()
      worker.postMessage([data,ctx,state,seed,semantic],channel?[channel.port2]:[])
    }catch(error){finish(error)}
  })
}
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope)
  self.onmessage=async ev=>{
    const port=ev.ports?.[0]
    try{
      const [data,ctx,state,seed,semantic]=ev.data
      if(semantic)await import('./vecmem.js')
      if(port)await new Promise(resolve=>{
        port.onmessage=()=>{port.close();resolve()}
        port.postMessage('ready')
      })
      self.postMessage(evaluateTurn(data,ctx,state,seed))
    }catch{
      self.postMessage({worldWorkerError:true})
    }
  }

// 僅供單次除錯預覽。使用本機概念向量，不讀取記憶索引或改變觸發結果。
export function semanticScores(rows,entries,messages,vectors){
  const scores=new Map(), windows=new Map()
  if(!vectors?.embedLocal||!vectors?.cos)return scores
  const byId=new Map(entries.map(e=>[e.id,e]))
  for(const row of rows){
    const entry=byId.get(row.id)
    if(!entry||!row.sourceWindow)continue
    const {scan,source}=row.sourceWindow
    const key=JSON.stringify([scan,source])
    if(!windows.has(key)){
      const text=messages.slice(-scan).filter(m=>source==='全部'||m.source===source)
        .map(m=>m.text).join('\n').trim()
      windows.set(key,text?vectors.embedLocal(text):null)
    }
    const query=windows.get(key)
    if(!query)continue
    const target=[entry.title,entry.regex?'':entry.keys,entry.content].filter(Boolean).join('\n')
    if(!target.trim())continue
    const score=vectors.cos(query,vectors.embedLocal(target))
    if(Number.isFinite(score))scores.set(row.id,Math.max(-1,Math.min(1,score)))
  }
  return scores
}

// Only committed chat turns call this helper. Do not retain prompt text or matched words.
export function recordHits(previous,active,turn,at=Date.now()){
  const rows=active.filter(r=>typeof r.id==='string'&&r.id).map(({id,cost,position})=>({id,cost,position,turn,at}))
  const prior=Array.isArray(previous)?previous.filter(r=>r&&r.turn!==turn):[]
  return rows.concat(prior).slice(0,200)
}
