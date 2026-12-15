// Shared by mouse, pen, touch and keyboard. Resolve actions at invocation time.
const providers=new Map()
let held, suppress, active
export function registerMenu(selector,resolve){
  providers.set(selector,resolve)
  return ()=>providers.delete(selector)
}
function targetFor(event){
  for(const node of event.composedPath()){
    if(!(node instanceof Element))continue
    for(const [selector,resolve] of providers)if(node.matches(selector))return {node,resolve}
  }
}
function show({node,resolve},x,y){
  const actions=resolve(node)
  if(actions?.present)return actions.present(node)
  if(!actions?.length)return
  // close 事件延至下一幀才派送。重新開啟時移除舊節點，避免殘留兩份選單。
  active?.close()
  active?.remove()
  const menu=document.createElement('dialog')
  active=menu
  menu.className='warmth-context'
  menu.setAttribute('aria-label','快捷選單')
  menu.style.cssText='position:fixed;inset:auto;margin:0;padding:6px;border:1px solid #988eb455;border-radius:14px;background:#fffafa;color:#302b40;box-shadow:0 8px 32px #231d4133;width:min(268px,90vw);max-height:90dvh;overflow:auto;box-sizing:border-box'
  const stack=[]
  function render(items){
    menu.replaceChildren()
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
      b.tabIndex=-1
      b.style.cssText='display:block;width:100%;min-height:44px;padding:8px 12px;border:0;border-radius:9px;font:15px system-ui;text-align:left;white-space:normal;background:transparent;color:inherit'
      b.onfocus=()=>b.style.background='#ede8f7'
      b.onblur=()=>b.style.background='transparent'
      b.onpointerenter=()=>b.focus({preventScroll:true})
      b.textContent=[a.icon,a.label,a.shortcut,a.children?'›':'',a.disabled].filter(Boolean).join('  ')
      if(a.children)b.setAttribute('aria-haspopup','menu')
      if(a.disabled)b.setAttribute('aria-disabled','true')
      if(a.confirm||a.danger)b.style.color='#a22943'
      b.onclick=()=>{
        if(a.disabled)return
        if(a.back)return back()
        if(a.children){stack.push(items);render(a.children);return}
        if(a.confirm)return ask(a,items)
        menu.close()
        if(node.isConnected)a.run(node)
      }
      list.append(b)
    }
    const buttons=[...list.children]
    menu.onkeydown=e=>{
      const i=buttons.indexOf(document.activeElement)
      if(e.key==='ArrowLeft'&&stack.length)back()
      else if(e.key==='ArrowRight'&&buttons[i]?.hasAttribute('aria-haspopup'))buttons[i].click()
      else if(['ArrowUp','ArrowDown','Tab','Home','End'].includes(e.key)){
        const step=e.key==='ArrowUp'||e.shiftKey?-1:1
        buttons[e.key==='Home'?0:e.key==='End'?buttons.length-1:(i+step+buttons.length)%buttons.length]?.focus()
      }else return
      e.preventDefault()
    }
    buttons[0]?.focus({preventScroll:true})
    place()
  }
  // 收不回來的動作：在選單裡換成確認畫面（不用瀏覽器原生的 confirm，iPad 上不會跳出系統框擋住整頁）。
  // 預設停在「取消」；取消或按 Esc 回到剛才的選單，確定才執行。
  function ask(a,items){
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
    ok.onclick=()=>{asking=null;menu.close();if(node.isConnected)a.run(node)}
    menu.onkeydown=e=>{
      if(['ArrowLeft','ArrowRight','Tab'].includes(e.key)){(document.activeElement===no?ok:no).focus();e.preventDefault()}
    }
    box.append(t,d,row)
    menu.append(box)
    no.focus({preventScroll:true})
    place()
  }
  // 選單一律留在畫面內：超出右邊或下面就往回推
  function place(){
    const r=menu.getBoundingClientRect()
    menu.style.left=Math.max(0,Math.min(x,innerWidth-r.width))+'px'
    menu.style.top=Math.max(0,Math.min(y,innerHeight-r.height))+'px'
  }
  let asking=null
  menu.oncancel=e=>{if(asking){e.preventDefault();const items=asking;asking=null;render(items)}}
  menu.onclose=()=>{menu.remove();if(active===menu){active=null;if(node.isConnected)node.focus({preventScroll:true})}}
  menu.onclick=e=>{if(e.target===menu)menu.close()}
  document.body.append(menu)
  menu.showModal()
  render(actions)
}
function cancel(){clearTimeout(held?.timer);held=null}
document.addEventListener('contextmenu',e=>{
  const target=targetFor(e)
  if(!target||e.defaultPrevented)return
  e.preventDefault();cancel()
  if(suppress?.node===target.node&&performance.now()<suppress.until)return
  if(!active?.open)show(target,e.clientX,e.clientY)
})
document.addEventListener('keydown',e=>{
  if(e.key!=='ContextMenu'&&!(e.shiftKey&&e.key==='F10'))return
  const target=targetFor(e)
  if(!target)return
  e.preventDefault()
  const r=target.node.getBoundingClientRect()
  show(target,r.left,r.bottom)
})
document.addEventListener('pointerdown',e=>{
  cancel()
  if(!e.isPrimary||e.button!==0)return
  const target=targetFor(e)
  if(!target)return
  const {clientX:x,clientY:y}=e
  held={x,y,timer:setTimeout(()=>{
    cancel()
    if(!target.node.isConnected)return
    suppress={node:target.node,until:performance.now()+850}
    show(target,x,y)
  },520)}
})
document.addEventListener('pointermove',e=>{
  if(held&&Math.hypot(e.clientX-held.x,e.clientY-held.y)>10)cancel()
})
for(const type of ['pointerup','pointercancel','scroll'])document.addEventListener(type,cancel,true)
document.addEventListener('click',e=>{
  if(suppress&&performance.now()<suppress.until&&suppress.node.contains(e.target)){
    e.preventDefault();e.stopImmediatePropagation();suppress=null
  }
},true)
