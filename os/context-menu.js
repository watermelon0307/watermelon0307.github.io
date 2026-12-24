// Shared by mouse, pen, touch and keyboard. Resolve actions at invocation time.
const providers=new Map()
let held, suppress, active
// 線條圖示（24 格、線寬 1.6）。動作的 icon 可以寫名字；以前寫的文字符號照用途換成同一套線條。
const ART={
  pin:'M9 4h6l-1 6 3 3H7l3-3-1-6zM12 13v7',bellOff:'M4 4l16 16M9.5 4.6A6 6 0 0 1 18 10c0 1.7.3 3 .8 4M6.3 8.3C6 13.5 4 15 4 16.5h12.5M10 20h4',bell:'M6 10a6 6 0 0 1 12 0c0 4.5 2 5 2 6.5H4C4 15 6 14.5 6 10zM10 20h4',
  heart:'M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10C19.5 15.4 12 20 12 20z',pencil:'M4 20l1-4.2L16.2 4.6a1.7 1.7 0 0 1 2.4 0l.8.8a1.7 1.7 0 0 1 0 2.4L8.2 19 4 20zM14.5 6.3l3.2 3.2',
  user:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20c.7-3.6 3.7-5.5 7.5-5.5s6.8 1.9 7.5 5.5',users:'M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 19c.6-3 3.2-4.7 6.5-4.7s5.9 1.7 6.5 4.7M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.7c1.9.7 3.1 2.2 3.5 4.3',
  hide:'M4 4l16 16M10 6.2A9.6 9.6 0 0 1 12 6c5.5 0 9 6 9 6a16 16 0 0 1-2.6 3.2M6.3 7.7A15.6 15.6 0 0 0 3 12s3.5 6 9 6a9 9 0 0 0 4-.9M10 10a3 3 0 0 0 4 4',eye:'M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  trash:'M4.5 7h15M9 7V4.5h6V7M6.5 7l.8 12.5h9.4L17.5 7M10 11v5M14 11v5',close:'M6 6l12 12M18 6L6 18',check:'M5 12.5l4.5 4.5L19 7.5',star:'M12 4l2.4 5 5.6.7-4.1 3.8 1 5.5L12 16.4 7.1 19l1-5.5L4 9.7 9.6 9 12 4z',
  info:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5.5M12 7.6v.1',open:'M8 16L17 7M9.5 7H17v7.5',share:'M12 15V4M8 7.5L12 3.7l4 3.8M7 11H5.5v9h13v-9H17',chat:'M4 11.5A7.5 7.5 0 0 1 11.5 4h1a7.5 7.5 0 0 1 0 15H4.5l1.6-2.6A7.4 7.4 0 0 1 4 11.5z',
  image:'M4 5h16v14H4zM4 16l4.5-4.5 3.5 3.5 3-3 5 5M9 9.5v.1',copy:'M9 9h11v11H9zM15 9V4H4v11h5',flag:'M6 21V4M6 5h11l-2.5 4L17 13H6',save:'M12 4v11M8 11.5l4 3.8 4-3.8M5 19.5h14',refresh:'M19 12a7 7 0 1 1-2.1-5M19 4v4h-4',
  mark:'M7 4h10v16l-5-3.7L7 20V4z',play:'M8 5.5v13l10.5-6.5L8 5.5z',zoom:'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.3 15.3L20 20M10.5 8v5M8 10.5h5',smile:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8.5 14.5a4.3 4.3 0 0 0 7 0M9 9.8v.1M15 9.8v.1',back:'M14.5 6l-6 6 6 6',more:'M9.5 6l6 6-6 6',
}
const GLYPH={'↑':'pin','☾':'bellOff','♡':'heart','✎':'pencil','☺':'user','−':'hide','×':'close','✓':'check','☆':'star','ⓘ':'info','↗':'open','▣':'image','⚑':'flag','↓':'save','⧉':'copy','◉':'eye','◇':'mark','▷':'play','⊕':'zoom','↻':'refresh','‹':'back'}
function artOf(icon,label=''){
  if(!icon)return ''
  if(icon==='×')return /刪/.test(label)?'trash':'close'
  if(icon==='↗')return /分享/.test(label)?'share':/聊天/.test(label)?'chat':'open'
  if(icon==='▣')return /複製/.test(label)?'copy':'image'
  if(icon==='☺')return /表情/.test(label)?'smile':/群/.test(label)?'users':'user'
  if(icon==='☾')return /開啟/.test(label)?'bell':'bellOff'
  return ART[icon]?icon:GLYPH[icon]||''
}
function drawing(name,size=20){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS('http://www.w3.org/2000/svg','path')
  for(const [k,v] of Object.entries({viewBox:'0 0 24 24',width:size,height:size,fill:'none',stroke:'currentColor','stroke-width':'1.6','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(k,v)
  svg.style.cssText='flex:none;display:block';path.setAttribute('d',ART[name]);svg.append(path)
  return svg
}
function piece(text,css){const el=document.createElement('span');el.textContent=text;el.style.cssText=css;return el}
export function registerMenu(selector,resolve,options={}){
  const provider={resolve,options}
  providers.set(selector,provider)
  return ()=>{if(providers.get(selector)===provider)providers.delete(selector)}
}
function targetFor(event){
  for(const node of event.composedPath()){
    if(!(node instanceof Element))continue
    for(const [selector,provider] of providers)if(node.matches(selector))return {node,...provider}
  }
}
export function openMenuFor(node, resolve) {
  const box=node.getBoundingClientRect()
  show({node,resolve},box.left,box.bottom)
}
function show({node,resolve},x,y){
  const currentProfile=()=>(window.WOS?.isCurrentProfile?.() ?? window.YWIdn?.isCurrent?.())!==false
  if(!currentProfile())return
  const owner=window.WOS?.draftOwner?.()
  if(!node.isConnected || node.closest('[inert]'))return
  const actions=resolve(node)
  if(actions?.present)return actions.present(node)
  if(!actions?.some(a=>!a.hidden))return
  // close 事件延至下一幀才派送。重新開啟時移除舊節點，避免殘留兩份選單。
  active?.close()
  active?.remove()
  const menu=window.WOS?.ui?.dialog?.('快捷選單') || document.createElement('dialog')
  active=menu
  menu.className='warmth-context'
  menu.setAttribute('aria-label','快捷選單')
  menu.style.cssText='position:fixed;inset:auto;margin:0;padding:6px;border:1px solid var(--wk-line,#988eb455);border-radius:20px;background:var(--wk-surface-solid,#fffafa);color:var(--wk-ink,#302b40);box-shadow:var(--wk-float-shadow,0 8px 32px #231d4133);width:min(236px,90vw);max-height:90dvh;overflow:auto;box-sizing:border-box'
  const stack=[]
  const view=window.visualViewport
  function position(){
    if(!menu.open)return
    const width=view?.width||innerWidth,height=view?.height||innerHeight
    const left=view?.offsetLeft||0,top=view?.offsetTop||0
    menu.style.maxHeight=Math.max(44,height-12)+'px'
    menu.style.width=Math.min(asking?288:236,width-12)+'px'
    const r=menu.getBoundingClientRect()
    menu.style.left=Math.max(left+6,Math.min(x,left+width-r.width-6))+'px'
    menu.style.top=Math.max(top+6,Math.min(y,top+height-r.height-6))+'px'
  }
  const watch=new AbortController()
  for(const target of [window,view])target?.addEventListener('resize',position,{signal:watch.signal})
  view?.addEventListener('scroll',position,{signal:watch.signal})
  document.addEventListener('wos:hidden',()=>menu.close(),{signal:watch.signal})
  window.addEventListener('storage',e=>{
    if(!e.key||e.key==='yowen_session'||e.key==='yowen_supabase_auth_v1'||e.key.startsWith('yw.idn'))menu.close()
  },{signal:watch.signal})
  function render(items){
    menu.replaceChildren()
    menu.scrollTop=0
    const list=document.createElement('div')
    list.setAttribute('role','menu')
    menu.append(list)
    const back=()=>render(stack.pop())
    const rows=stack.length?[{label:'返回',icon:'‹',back},...items]:items
    const iconed=rows.some(a=>!a.hidden&&a.icon)
    for(const a of rows){
      if(a.hidden)continue
      const b=document.createElement('button')
      b.type='button'
      b.setAttribute('role','menuitem')
      b.tabIndex=list.childElementCount ? -1 : 0
      b.style.cssText='display:flex;align-items:center;gap:12px;width:100%;min-height:46px;padding:8px 12px;border:0;border-radius:14px;font:15.5px/1.35 var(--wk-sans,system-ui);text-align:left;white-space:normal;background:transparent;color:inherit'
      b.onfocus=()=>{
        b.style.background='var(--wk-surface-2,#ede8f7)'
        for(const el of list.children)el.tabIndex=el===b?0:-1
      }
      b.onblur=()=>b.style.background='transparent'
      b.onpointerenter=e=>{if(e.pointerType==='mouse')b.focus({preventScroll:true})}
      const art=artOf(a.icon,a.label)
      if(art){const g=drawing(art);if(!a.confirm&&!a.danger)g.style.color='var(--wk-ink-2,#5d566e)';b.append(g)}
      else if(iconed)b.append(piece(/^[a-z][\w-]+$/i.test(a.icon||'')?'':a.icon||'','flex:none;width:20px;text-align:center'))   // 這裡沒有的圖示就留空，不把名字印出來
      const words=piece(a.label,'flex:1;min-width:0')
      if(a.disabled&&typeof a.disabled==='string')words.append(piece(a.disabled,'display:block;margin-top:2px;font-size:12.5px;color:var(--wk-ink-2,#5d566e)'))
      b.append(words)
      if(a.shortcut)b.append(piece(a.shortcut,'flex:none;font-size:12.5px;color:var(--wk-ink-2,#5d566e)'))
      if(a.children){const g=drawing('more',16);g.style.color='var(--wk-ink-3,#5d566e)';b.append(g)}
      if(a.disabled&&words.firstChild)words.style.opacity='.62'
      if(a.icon)b.setAttribute('aria-label',[a.label,a.shortcut,a.disabled].filter(Boolean).join(' '))
      if(a.children)b.setAttribute('aria-haspopup','menu')
      if(a.disabled)b.setAttribute('aria-disabled','true')
      if(a.confirm||a.danger)b.style.color='var(--wk-bad,#a22943)'
      b.onclick=()=>{
        if(a.disabled || !menu.open)return
        // 輪詢已讀狀態可能替換整列。只有提供可核對穩定識別碼的動作才重新定位。
        const target=()=>node.isConnected ? node : a.resolveTarget?.()
        const valid=()=>{
          const current=target()
          return current?.isConnected && !current.closest('[inert]') &&
            currentProfile() && owner===window.WOS?.draftOwner?.() && (!a.valid || a.valid(current))
        }
        if(!valid()){
          menu.close()
          window.WOS?.toast?.('操作對象已變更，請重新開啟選單')
          return
        }
        if(a.back)return back()
        if(a.children){stack.push(items);render(a.children);return}
        const execute=()=>{
          if(!menu.open)return
          menu.close()
          if(valid())a.run(target())
          else window.WOS?.toast?.('操作對象已變更，請重新開啟選單')
        }
        if(a.confirm)return ask(a,items,execute)
        execute()
      }
      list.append(b)
    }
    const buttons=[...list.children]
    menu.onkeydown=e=>{
      const i=buttons.indexOf(document.activeElement)
      if(e.key==='Escape')menu.close()
      else if(e.key==='Enter' && i>=0)buttons[i].click()
      else if(e.key==='ArrowLeft'&&stack.length)back()
      else if(e.key==='ArrowRight'&&buttons[i]?.hasAttribute('aria-haspopup'))buttons[i].click()
      else if(['ArrowUp','ArrowDown','Tab','Home','End'].includes(e.key)){
        const step=e.key==='ArrowUp'||e.shiftKey?-1:1
        buttons[e.key==='Home'?0:e.key==='End'?buttons.length-1:(i+step+buttons.length)%buttons.length]?.focus()
      }else return
      e.preventDefault();e.stopPropagation()
    }
    buttons[0]?.focus({preventScroll:true})
    position()
  }
  // 收不回來的動作：在選單裡換成確認畫面（不用瀏覽器原生的 confirm，iPad 上不會跳出系統框擋住整頁）。
  // 預設停在「取消」；取消或按 Esc 回到剛才的選單，確定才執行。
  function ask(a,items,execute){
    asking=items
    menu.replaceChildren()
    const box=document.createElement('div')
    box.setAttribute('role','alertdialog')
    box.setAttribute('aria-label',a.label)
    box.style.cssText='padding:12px 10px 6px'
    const t=document.createElement('p')
    t.style.cssText='margin:0 0 6px;font:600 16px/1.35 var(--wk-sans,system-ui)'
    t.textContent=a.label
    const d=document.createElement('p')
    d.style.cssText='margin:0 0 16px;font:14px/1.6 var(--wk-sans,system-ui);color:var(--wk-ink-2,#5d566e)'
    d.textContent=a.confirm
    const row=document.createElement('div')
    row.style.cssText='display:flex;gap:8px'
    const mk=(txt,kind)=>{
      const b=document.createElement('button')
      b.type='button'
      b.dataset.confirm=kind
      b.textContent=txt
      b.style.cssText='flex:1;min-height:44px;border-radius:14px;font:600 15px var(--wk-sans,system-ui);border:1px solid '+(kind==='ok'?'transparent':'var(--wk-line-2,#988eb455)')+';background:'+(kind==='ok'?'var(--wk-bad-soft,#a2294318)':'transparent')+';color:'+(kind==='ok'?'var(--wk-bad,#a22943)':'inherit')
      row.append(b)
      return b
    }
    const no=mk('取消','no'),ok=mk(a.confirmLabel||'確定','ok')
    no.onclick=()=>{asking=null;render(items)}
    ok.onclick=()=>{asking=null;execute()}
    menu.onkeydown=e=>{
      if(['ArrowLeft','ArrowRight','Tab'].includes(e.key)){(document.activeElement===no?ok:no).focus();e.preventDefault()}
    }
    box.append(t,d,row)
    menu.append(box)
    no.focus({preventScroll:true})
    position()
  }
  let asking=null
  menu.oncancel=e=>{if(asking){e.preventDefault();const items=asking;asking=null;render(items)}}
  menu.onclose=()=>{
    watch.abort()
    menu.remove()
    if(active===menu){
      active=null
      if(node.isConnected && document.activeElement===document.body)node.focus({preventScroll:true})
    }
  }
  menu.onclick=e=>{if(e.target===menu)menu.close()}
  document.body.append(menu)
  menu.showModal()
  render(actions)
}
function cancel(){clearTimeout(held?.timer);held=null}
document.addEventListener('contextmenu',e=>{
  const target=targetFor(e)
  if(!target||e.defaultPrevented)return
  const press=held
  e.preventDefault();cancel()
  if(suppress?.node===target.node&&performance.now()<suppress.until)return
  // Some browsers deliver the native touch menu before the hold timer.
  if(press?.node===target.node && press.type!=='mouse')remember(press)
  if(!active?.open)show(target,e.clientX,e.clientY)
})
document.addEventListener('keydown',e=>{
  if(e.defaultPrevented || active?.open)return
  if(e.key!=='ContextMenu'&&!(e.shiftKey&&e.key==='F10'))return
  const target=targetFor(e)
  if(!target)return
  e.preventDefault()
  const r=target.node.getBoundingClientRect()
  show(target,r.left,r.bottom)
})
// On release a browser can hit-test again, sending the compatibility
// click to the newly opened dialog or to an action under the finger.
// Bind suppression to this press, not to the lifetime of the dialog.
function remember({node,id,x,y}){
  suppress={node,id,x,y,until:performance.now()+850}
}
document.addEventListener('pointerdown',e=>{
  if(e.isPrimary)suppress=null
},true)
document.addEventListener('pointerup',e=>{
  if(suppress && e.pointerId===suppress.id){
    // Keep working when the user holds the finger down for several seconds.
    remember({node:suppress.node,id:e.pointerId,x:e.clientX,y:e.clientY})
  }
},true)
document.addEventListener('pointerdown',e=>{
  cancel()
  if(!e.isPrimary||e.button!==0)return
  const target=targetFor(e)
  if(!target || target.options?.longPress?.(target.node,e)===false)return
  const {clientX:x,clientY:y}=e
  const press={x,y,id:e.pointerId,type:e.pointerType,node:target.node}
  held={...press,timer:setTimeout(()=>{
    cancel()
    if(!target.node.isConnected)return
    remember(press)
    show(target,x,y)
  },520)}
})
document.addEventListener('pointermove',e=>{
  if(held&&e.pointerId===held.id&&Math.hypot(e.clientX-held.x,e.clientY-held.y)>10)cancel()
})
window.addEventListener('blur',cancel)
document.addEventListener('visibilitychange',()=>{cancel();if(document.hidden)active?.close()})
document.addEventListener('wos:hidden',cancel)
window.addEventListener('pagehide',()=>{cancel();active?.close()})
for(const type of ['pointerup','pointercancel','scroll'])document.addEventListener(type,cancel,true)
function overPress(e){
  return (suppress.node.contains(e.target)||active?.contains(e.target)) &&
    Math.hypot(e.clientX-suppress.x,e.clientY-suppress.y)<=12
}
// The compatibility mousedown can also steal focus from the selected item.
document.addEventListener('mousedown',e=>{
  if(suppress && performance.now()<suppress.until && e.button===0 && overPress(e))e.preventDefault()
},true)
document.addEventListener('click',e=>{
  if(!suppress||e.detail===0||performance.now()>=suppress.until)return
  // Keyboard and programmatic activation use detail=0. WebKit may give
  // us a MouseEvent without a pointer id, so also support a local hit
  // test in the absence of an intervening primary press.
  const same=e.pointerId>0 && suppress.id>0
    ? e.pointerId===suppress.id
    : overPress(e)
  if(!same)return
  e.preventDefault();e.stopImmediatePropagation();suppress=null
},true)
