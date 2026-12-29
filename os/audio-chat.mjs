// 邊聽邊聊 shares the shell's conversation events. The player can redraw
// independently without replacing the input, selection or reading position.
const shown = m => m && (m.kind==="text" || m.kind==="action") && !m.meta?.recalled
const operation = () => crypto.randomUUID?.() ||
  Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,"0")).join("")

// Embedded transports may finish a local transaction even after cancellation.
// Stop waiting for a stale result, keep its operation ID and never retry implicitly.
async function requestJSON(path, init) {
  const {signal}=init
  let interrupt
  const timeout=new Promise((_,reject)=>{
    interrupt=()=>reject(new DOMException("已中斷","AbortError"))
    signal.addEventListener("abort",interrupt,{once:true})
  })
  try {
    const read=async()=>{
      if (signal.aborted) return interrupt()
      const response=await fetch(path,init)
      if (!response.ok) throw new Error(response.status===409?"conflict":"rejected")
      return response.json()
    }
    return await Promise.race([read(),timeout])
  } finally { signal.removeEventListener("abort",interrupt) }
}

// The retry key travels with the exact text, even across a reload after a
// missing acknowledgement. Never enqueue a send on open, reconnect or focus.
function restore(raw) {
  const drafts = new Map()
  if (!Array.isArray(raw)) return drafts
  for (const row of raw) {
    if (!Array.isArray(row)) continue
    const [id,text,attempt]=row
    if (typeof id!=="string" || typeof text!=="string" || text.length>4000) continue
    const retry = typeof attempt?.text==="string" && attempt.text.length<=4000 &&
      typeof attempt.operationId==="string" && /^[\w-]{12,80}$/.test(attempt.operationId)
    if (text || retry) drafts.set(id,{text,attempt:retry?{text:attempt.text,operationId:attempt.operationId}:null})
  }
  return drafts
}

export function createAudioChat({owner, valid, route, title, root}) {
  const key = "yw_audio_drafts_v1:"+encodeURIComponent(owner)
  let drafts=new Map(), flushTimer, panel, disposed=false
  try { drafts=restore(JSON.parse(sessionStorage.getItem(key))) } catch {}
  function save() {
    clearTimeout(flushTimer)
    if (disposed || !valid()) return
    const rows=[]
    for (const [id,d] of drafts) if (d.text || d.attempt) rows.push([id,d.text,d.attempt])
    try {
      if (rows.length) sessionStorage.setItem(key,JSON.stringify(rows))
      else sessionStorage.removeItem(key)
    } catch {
      // A stale retry must not replace a newer draft on reload.
      try { sessionStorage.removeItem(key) } catch {}
      panel?.storageWarning()
    }
  }
  function close(focus=false) {
    if (!panel) return false
    panel.stop()
    panel=null
    root.inert=false
    if (focus) root.querySelector("[data-chat]")?.focus({preventScroll:true})
    return true
  }
  function reset() {
    disposed=true
    close()
    clearTimeout(flushTimer)
    for (const d of drafts.values()) d.pending?.abort()
    drafts.clear()
    try { sessionStorage.removeItem(key) } catch {}
  }
  function sync() {
    if (!panel) return
    if (!valid() || panel.cid!==route()) close()
    else panel.title(title())
  }
  function open(cid) {
    if (disposed || !valid() || cid!==route() || !cid) return
    if (panel?.cid===cid) return
    close()
    const d=drafts.get(cid)||{text:"",attempt:null}
    drafts.set(cid,d)
    const path="/api/conversations/"+encodeURIComponent(cid)+"/messages"
    const view=document.createElement("div")
    view.className="ywm ywa-chat"
    view.setAttribute("role","dialog")
    view.setAttribute("aria-modal","true")
    view.setAttribute("aria-label","邊聽邊聊")
    view.innerHTML='<div class="ywm-head"><button type="button" data-chat-close aria-label="回到播放畫面">‹</button>'+
      '<span class="ywm-head-title">邊聽邊聊</span><span class="ywm-note"></span>'+
      '<button type="button" data-reload aria-label="重新載入訊息">↻</button></div>'+
      '<div class="ywm-body" id="ywaChatBody" role="log" aria-label="最近訊息" tabindex="0"></div>'+
      '<div role="status"><span data-read></span><span data-write></span><span data-storage></span></div>'+
      '<div data-action hidden><button data-retry type="button">重送上一則</button>'+
      '<button data-dismiss type="button">略過重送</button></div>'+
      '<form id="ywaChatForm"><input id="ywaChatInput" aria-label="訊息" maxlength="4000" placeholder="和 TA 聊聊這首歌…" autocomplete="off">'+
      '<button class="ywm-btn red" type="submit">送出</button></form>'
    const $=s=>view.querySelector(s)
    const input=$("input"), submit=$("[type=submit]"), back=$("[data-chat-close]")
    const list=$("#ywaChatBody"), read=$("[data-read]"), write=$("[data-write]")
    const reload=$("[data-reload]"), name=$(".ywm-note")
    input.value=d.text
    let unsubscribe, request, frame, dirty=false, active=false
    let messages=[], initialized=false
    const current=()=>panel?.view===view && !disposed && valid() && cid===route()
    function redraw(rows) {
      // Keep the first visible bubble fixed even if the 30-message window
      // sheds its oldest row. Follow the tail only for readers already there.
      const stick=!initialized || list.scrollHeight-list.clientHeight-list.scrollTop<=20
      const next=rows.filter(m=>shown(m) && m.conversationId===cid).slice(-30)
      const old=new Map(Array.from(list.children,el=>[el.dataset.id,el]))
      const ids=new Set(next.map(m=>m.id))
      const top=list.getBoundingClientRect().top
      const anchor=!stick && [...old.values()].find(el=>ids.has(el.dataset.id) && el.getBoundingClientRect().bottom>top)
      const before=anchor && anchor.getBoundingClientRect().top
      for (const [id,el] of old) if (!ids.has(id)) el.remove()
      next.forEach((m,i)=>{
        const el=old.get(m.id)||document.createElement("div")
        const cls=m.sender==="user"?"ywa-line me":"ywa-line"
        if (el.className!==cls) el.className=cls
        if (el.dataset.id!==m.id) el.dataset.id=m.id
        if (el.textContent!==m.content) el.textContent=m.content
        if (list.children[i]!==el) list.insertBefore(el,list.children[i]||null)
      })
      if (!next.length) {
        const hint=document.createElement("div")
        hint.className="ywm-empty"
        hint.textContent="說點什麼，音樂不會中斷。"
        list.append(hint)
      }
      messages=next
      initialized=true
      if (stick) list.scrollTop=list.scrollHeight
      else if (anchor) list.scrollTop+=anchor.getBoundingClientRect().top-before
    }
    function invalidate() {
      if (!active || !current()) return
      dirty=true
      if (!request && !frame) frame=requestAnimationFrame(refresh)
    }
    async function refresh() {
      frame=0
      if (!active || !current() || request || !dirty) return
      dirty=false
      const own=request=new AbortController()
      const timeout=setTimeout(()=>own.abort(),12000)
      if (!initialized) read.textContent="正在載入對話…"
      reload.disabled=true
      try {
        const data=await requestJSON(path+"?limit=30",{signal:own.signal})
        const rows=Array.isArray(data)?data:data?.messages
        if (!Array.isArray(rows) || own.signal.aborted) throw new Error()
        if (own!==request || !active || !current() || dirty) return
        read.textContent=""
        redraw(rows)
      } catch {
        if (own===request && active && current()) read.textContent="讀取失敗，請按右上角重新載入。"
      } finally {
        clearTimeout(timeout)
        if (own===request) {
          request=null
          reload.disabled=false
          if (dirty) invalidate()
        }
      }
    }
    function receive(ev) {
      if (!active || !current() || !ev) return
      if (ev.type==="refresh" && ["all","conversations"].includes(ev.scope) ||
          ev.type==="messages_removed" && [ev.conversationId,ev.movedTo].includes(cid)) return invalidate()
      if (ev.type!=="message" && ev.type!=="message_update") return
      const m=ev.message
      if (m?.conversationId!==cid) return
      const index=messages.findIndex(x=>x.id===m.id)
      if (index<0 || !shown(m) || request) { if (shown(m)||index>=0) invalidate(); return }
      // Streaming revisions of a visible message never need a database read.
      messages[index]=m
      if (!frame) frame=requestAnimationFrame(()=>{
        frame=0
        if (dirty) invalidate()
        else if (current() && active) redraw(messages)
      })
    }
    function suspend() {
      active=false
      unsubscribe?.()
      unsubscribe=null
      cancelAnimationFrame(frame)
      frame=0
      request?.abort()
      request=null
      save()
    }
    function resume() {
      if (document.hidden) return suspend()
      if (!current()) return close()
      if (active) return
      active=true
      unsubscribe=window.WarmthOS?.subscribe?.(receive)
      invalidate()
    }
    function status() {
      const different=d.attempt && d.attempt.text!==d.text.trim()
      const busy=!!d.pending
      const warn=d.attempt && !busy
      const blocked=busy || !d.text.trim() || !!different
      const caption=busy?"傳送中":warn && !different?"重送":"送出"
      if (submit.disabled!==blocked) submit.disabled=blocked
      if (submit.textContent!==caption) submit.textContent=caption
      const label=warn ? (d.reason || "未能確認送出，請先核對對話。")+
        (different?"上一則「"+d.attempt.text.slice(0,40)+"」":"") : ""
      if (write.textContent!==label) write.textContent=label
      const group=$("[data-action]")
      const hidden=!(warn && different)
      if (group.hidden!==hidden) group.hidden=hidden
    }
    async function send(retry) {
      if (!current() || d.pending) return
      const text=d.text.trim()
      if (!retry && (!text || d.attempt && d.attempt.text!==text)) return
      if (retry && !d.attempt) return
      const payload=d.attempt ||= {text,operationId:operation()}
      const task=d.pending=new AbortController()
      const timeout=setTimeout(()=>task.abort(),20000)
      const original=d.text
      save()
      status()
      try {
        const posted=await requestJSON(path,{method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify(payload),signal:task.signal})
        if (task.signal.aborted || !posted?.id || posted.conversationId!==cid || posted.sender!=="user" ||
            posted.kind!=="text" || posted.content!==payload.text) throw new Error()
        if (disposed || !valid()) return
        if (original.trim()===payload.text && d.text===original) d.text=""
        d.attempt=null
        d.reason=""
      } catch (error) {
        d.reason=error.message==="conflict"?"操作紀錄不一致，請先核對對話。":
          error.message==="rejected"?"沒有送出，請確認對話後重試。":"未能確認送出，請先核對對話。"
      } finally {
        clearTimeout(timeout)
        d.pending=null
        if (!disposed && valid()) {
          save()
          if (panel?.cid===cid) panel.ack()
          else if (!d.text && !d.attempt) drafts.delete(cid)
        }
      }
    }
    function keydown(event) {
      if (event.isComposing) return
      if (event.key==="Escape") {
        event.stopPropagation()
        event.preventDefault()
        close(true)
      }
      if (event.key==="Tab") {
        const buttons=[...view.querySelectorAll("button:enabled,input,[tabindex]")].filter(el=>!el.closest("[hidden]"))
        const first=buttons[0], last=buttons.at(-1)
        if (event.shiftKey && document.activeElement===first || !event.shiftKey && document.activeElement===last) {
          event.preventDefault()
          const target=event.shiftKey?last:first
          target.focus()
        }
      }
    }
    back.onclick=()=>close(true)
    reload.onclick=invalidate
    input.oninput=()=>{
      d.text=input.value
      clearTimeout(flushTimer)
      flushTimer=setTimeout(save,220)
      status()
    }
    $("form").onsubmit=e=>{e.preventDefault();send(false)}
    $("[data-retry]").onclick=()=>send(true)
    $("[data-dismiss]").onclick=()=>{d.attempt=null;d.reason="";save();status()}
    view.addEventListener("keydown",keydown)
    document.addEventListener("visibilitychange",resume)
    window.addEventListener("pagehide",suspend)
    window.addEventListener("pageshow",resume)
    window.addEventListener("online",invalidate)
    panel={cid,view,title(value){ if(name.textContent!==value) name.textContent=value },
      storageWarning(){ $("[data-storage]").textContent="本分頁無法儲存草稿，請先別重新整理。" },
      ack(){ if (!current()) return; if (input.value!==d.text) input.value=d.text; status(); invalidate() },
      stop(){
        suspend()
        if (!d.text && !d.pending && !d.attempt) drafts.delete(cid)
        document.removeEventListener("visibilitychange",resume)
        window.removeEventListener("pageshow",resume)
        window.removeEventListener("pagehide",suspend)
        window.removeEventListener("online",invalidate)
        view.remove()
      }}
    root.inert=true
    document.body.append(view)
    sync()
    status()
    back.focus({preventScroll:true})
    resume()
  }
  return {open,close,sync,reset}
}
