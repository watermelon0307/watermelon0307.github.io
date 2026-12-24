// Shared by mouse, pen, touch and keyboard. Resolve actions at invocation time.
const providers=new Map()
let held, suppress, active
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
  menu.style.cssText='position:fixed;inset:auto;margin:0;padding:6px;border:1px solid #988eb455;border-radius:14px;background:#fffafa;color:#302b40;box-shadow:0 8px 32px #231d4133;width:min(268px,90vw);max-height:90dvh;overflow:auto;box-sizing:border-box'
  const stack=[]
  const view=window.visualViewport
  function position(){
    if(!menu.open)return
    const width=view?.width||innerWidth,height=view?.height||innerHeight
    const left=view?.offsetLeft||0,top=view?.offsetTop||0
    menu.style.maxHeight=Math.max(44,height-12)+'px'
    menu.style.width=Math.min(268,width-12)+'px'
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
    for(const a of rows){
      if(a.hidden)continue
      const b=document.createElement('button')
      b.type='button'
      b.setAttribute('role','menuitem')
      b.tabIndex=list.childElementCount ? -1 : 0
      b.style.cssText='display:block;width:100%;min-height:44px;padding:8px 12px;border:0;border-radius:9px;font:15px system-ui;text-align:left;white-space:normal;background:transparent;color:inherit'
      b.onfocus=()=>{
        b.style.background='#ede8f7'
        for(const el of list.children)el.tabIndex=el===b?0:-1
      }
      b.onblur=()=>b.style.background='transparent'
      b.onpointerenter=e=>{if(e.pointerType==='mouse')b.focus({preventScroll:true})}
      b.textContent=[a.icon,a.label,a.shortcut,a.children?'›':'',a.disabled].filter(Boolean).join('  ')
      if(a.icon)b.setAttribute('aria-label',[a.label,a.shortcut,a.disabled].filter(Boolean).join(' '))
      if(a.children)b.setAttribute('aria-haspopup','menu')
      if(a.disabled)b.setAttribute('aria-disabled','true')
      if(a.confirm||a.danger)b.style.color='#a22943'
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
    box.style.cssText='padding:8px 8px 4px'
    const t=document.createElement('p')
    t.style.cssText='margin:0 0 4px;font:600 15px system-ui'
    t.textContent=a.label
    const d=document.createElement('p')
    d.style.cssText='margin:0 0 12px;font:14px/1.5 system-ui;color:#5d566e'
    d.textContent=a.confirm
    const row=document.createElement('div')
    row.style.cssText='display:flex;gap:8px'
    const mk=(txt,kind)=>{
      const b=document.createElement('button')
      b.type='button'
      b.dataset.confirm=kind
      b.textContent=txt
      b.style.cssText='flex:1;min-height:44px;border-radius:10px;font:600 15px system-ui;border:1px solid '+(kind==='ok'?'#a22943':'#988eb455')+';background:'+(kind==='ok'?'#a22943':'transparent')+';color:'+(kind==='ok'?'#fff':'inherit')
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
