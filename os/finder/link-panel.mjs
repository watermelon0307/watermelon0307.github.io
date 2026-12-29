// Isolated to one open Link chat. Leaving this view retires every pending
// response, including the request for a full original message.
import '../chat-search.js'
import {lookupReader,searchPage,verifyOriginal} from './link.mjs'

const {fold,mark}=window.WarmthSearch
const escape=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
const updated='訊息或閱讀範圍已變動，請重新搜尋。'
const disconnected='暫時無法核對聊天室權限。請連線後重試。'
const expired=()=>Object.assign(Error(updated),{code:'STALE'})

export function mountLookup({el,room,member,people,query,date,type,output,rpc,current,summary,author,ago,show,close}){
  const read=lookupReader(rpc)
  let seq=0, controller, debounce, timer, review, pending=false, composing=false
  let latest=null, stack=[], membersKey='', oldServer=false
  function noPeople(){
    oldServer=true
    if(member){member.hidden=true;member.value=''}
  }
  function refreshPeople(){
    if(!member||oldServer)return
    const names=people(), key=JSON.stringify(names)
    if(key===membersKey)return
    if(membersKey)invalidate()
    membersKey=key
    const last=member.value
    member.replaceChildren(el('option',{value:'',text:'全部成員與角色'}),
      ...names.map(p=>el('option',{value:p.id,text:p.name+'（含帶入的 AI）'})))
    if(names.some(p=>p.id===last))member.value=last
    member.hidden=false
  }
  const live=n=>n===seq&&current()
  function reset(){
    seq++
    clearTimeout(debounce)
    clearTimeout(timer)
    clearTimeout(review)
    controller?.abort()
    controller=null
    pending=false
    output.replaceChildren()
    output.removeAttribute('aria-busy')
    return seq
  }
  function button(label,fn){
    const button=el('button.wk-btn-ghost',{text:label})
    button.addEventListener('click',fn)
    return button
  }
  function note(text){return el('p.lk-fine',{role:'status',text})}
  function state(message,start=false){
    close()
    latest=null
    stack=[]
    reset()
    output.append(note(message),button(start?'顯示近期訊息':'重新搜尋',()=>run()))
  }
  function pause(){
    composing=false
    query.value=''
    date.value=''
    type.value='all'
    if(member)member.value=''
    state('輸入關鍵字、選日期或選擇訊息類型。',true)
  }
  function invalidate(){
    if(latest||pending)state(updated)
  }
  function offline(){
    state(disconnected)
  }
  function failed(e){
    if(e?.code==='STALE'||e?.code==='LINK_GONE'||e?.code==='LINK_FORBIDDEN')state(updated)
    else if(e?.code==='NO_MEMBER'){
      noPeople()
      state('此聊天室目前無法篩選成員。重新搜尋會查找全部成員。')
    }
    else if(e?.code==='LINK_RATE')state('查找次數較多，請稍候再試。')
    else if(e?.code==='AUTH')state('請先重新登入。')
    else if(e?.status===400)state('請檢查日期和查詢條件。')
    else offline()
  }
  function begin(n){
    controller=new AbortController()
    output.setAttribute('aria-busy','true')
    timer=setTimeout(()=>{if(live(n))offline()},18000)
    return controller.signal
  }
  function done(){
    clearTimeout(timer)
    controller=null
    output.removeAttribute('aria-busy')
    pending=false
  }

  // The room watcher handles edits, recalls and clearing. While a result
  // remains visible, also check its IDs in case an event was missed.
  function plan(n){
    clearTimeout(review)
    if(!latest?.hits.length||!live(n))return
    review=setTimeout(async()=>{
      if(!live(n)||pending)return
      const rows=latest.hits
      const signal=begin(n)
      try{
        const changes=await rpc('changes',{p_room:room,p_ids:rows.map(r=>r.id)},signal)
        if(!live(n)||signal.aborted)return
        if(rows.some(r=>!changes?.[r.id]||String(changes[r.id].edited||'')!==String(r.edited||'')))throw expired()
        done()
        plan(n)
      }catch(e){if(live(n)&&!signal.aborted)failed(e)}
    },12000)
  }
  async function open(row,n){
    if(!live(n)||pending)return
    if(navigator.onLine===false){offline();return}
    pending=true
    clearTimeout(review)
    controller?.abort()
    clearTimeout(timer)
    const signal=begin(n)
    try{
      const message=await rpc('manage',{p_id:row.id,p_action:'get'},signal)
      if(!live(n))return
      const original=verifyOriginal(row,message,room)
      done()
      show(original)
      // Older originals open in a sheet. Recent results dispose this view.
      if(live(n))plan(n)
    }catch(e){if(live(n))failed(e)}
  }
  function render(n,term){
    const {hits,next,scanned}=latest
    output.replaceChildren()
    const message=hits.length?'本頁 '+hits.length+' 筆'+(next?' · 可繼續往前查':' · 已查到最早一則'):
      next?'這批 '+scanned+' 則沒有相符內容，可繼續往前查。':
      stack.length?'已經沒有更早的結果。':'沒有符合的可見訊息。'
    output.append(note(message))
    if(hits.length){
      const rows=hits.map(row=>{
        const clip=el('small')
        clip.innerHTML=mark(row.text,term,escape)
        const line=el('button.lk-row',{'data-a':'jump','data-id':row.id},el('span.lk-tx',null,[
          el('b',null,[el('bdi',{text:author(row)}),el('time.wk-num',{text:ago(row.at)})]),clip
        ]))
        line.addEventListener('click',e=>{e.stopPropagation();open(row,n)})
        return line
      })
      output.append(el('div.lk-list',null,rows))
    }
    const nav=el('div.lk-lookup-nav')
    if(stack.length)nav.append(button('上一頁',()=>run('back')))
    if(next)nav.append(button(hits.length?'更早的訊息':'繼續往前查',()=>run('more')))
    if(nav.childNodes.length)output.append(nav)
    plan(n)
  }
  async function run(move){
    if(!current()||pending||composing)return
    close()
    if(navigator.onLine===false){offline();return}
    if(move&&!latest)return
    const n=reset()
    const term=query.value.trim().replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069\s]+/gu,' ')
    const before=move==='more'?latest.next:move==='back'?stack.at(-1):null
    const seat=move?latest.seat:null
    if(!move)stack=[]
    const signal=begin(n)
    pending=true
    output.append(note('正在查找可讀取的訊息…'))
    try{
      const result=await searchPage({read,room,fold,summary,signal,term,day:date.value,
        filter:type.value,sender:member?.value||'',before,seat})
      if(!live(n))return
      if(result.seat==='legacy')noPeople()
      if(move==='more')stack.push(latest.before)
      if(move==='back')stack.pop()
      latest={...result,before}
      done()
      render(n,term)
      if(move){
        const box=output.closest('.lk-body')
        if(box)box.scrollTop=0
        output.querySelector('button')?.focus({preventScroll:true})
      }
    }catch(e){if(live(n))failed(e)}
  }
  function edit(){
    close()
    reset()
    latest=null
    stack=[]
    if(composing)return
    if(!query.value.trim()&&!date.value&&!member?.value&&type.value==='all'){
      state('輸入關鍵字、選日期或選擇訊息類型。',true)
      return
    }
    debounce=setTimeout(()=>run(),300)
  }
  query.addEventListener('compositionstart',()=>{composing=true;edit()})
  query.addEventListener('compositionend',()=>{composing=false;edit()})
  query.addEventListener('input',edit)
  query.addEventListener('keydown',e=>{
    if(!e.defaultPrevented&&e.key==='Enter'&&!e.isComposing&&e.keyCode!==229&&!composing){
      e.preventDefault()
      if(!e.repeat)run()
    }
  })
  date.addEventListener('input',edit)
  type.addEventListener('change',edit)
  if(member){
    refreshPeople()
    member.addEventListener('change',edit)
    type.append(el('option',{value:'bot',text:'AI 角色'}),el('option',{value:'human',text:'真人文字與語音'}))
  }
  window.addEventListener('offline',offline)
  edit()
  return {
    pause,invalidate,refreshPeople,
    dispose(){
      window.removeEventListener('offline',offline)
      reset()
      query.value=''
      date.value=''
      latest=null
      stack=[]
    }
  }
}
