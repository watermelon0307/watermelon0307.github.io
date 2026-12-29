// Loaded on the first in-room lookup only. Keys and dates go through the
// local POST service. Receipts stay in this sheet, never in the markup.
export function mountHistory({host,room,request,select,active}){
  const i18n=window.WarmthI18n,t=k=>i18n.t('find.'+k)
  const input=host.querySelector('[data-in=sq]'),day=host.querySelector('[data-in=sd]')
  const box=host.querySelector('.g-results'),submit=host.querySelector('[data-sx=go]')
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
  const current=n=>n===serial&&active()
  const call=(body,signal)=>request('/api/core/find',{body,signal})
  const release=page=>{if(page?.batch)call({op:'release',batch:page.batch}).catch(()=>{})}
  let serial=0,page=null,task,timer,opening=false
  function clear(){
    ++serial
    clearTimeout(timer)
    task?.abort()
    task=null
    opening=false
    submit.disabled=false
    const old=page
    page=null
    box.replaceChildren()
    box.removeAttribute('aria-busy')
    return old
  }
  function status(key){
    const p=document.createElement('p')
    p.className='g-hint'
    p.textContent=t(key)
    box.replaceChildren(p)
  }
  function expire(error){
    release(clear())
    status([401,403,409].includes(error?.status)?'expired':'failed')
    submit.textContent=t('retry')
  }
  function check(n){
    if(!current(n)||!page?.items.length||opening)return
    clearTimeout(timer)
    timer=setTimeout(async()=>{
      if(!current(n)||opening)return
      try{
        const r=await call({op:'check',tokens:[page.review]},task.signal)
        if(!current(n)||opening)return
        if(!r.current)expire({status:409})
        else check(n)
      }catch(e){if(current(n)&&!opening)expire(e)}
    },1500)
  }
  async function visit(item,n){
    if(!current(n)||opening)return
    opening=true
    submit.disabled=true
    box.setAttribute('aria-busy','true')
    try{
      const ticket=await call({op:'open',ticket:item.ticket},task.signal)
      if(!current(n))return
      if(ticket.page!=='Group')throw {status:409}
      const found=await call({op:'take',...ticket},task.signal)
      if(!current(n))return
      if(found.id!==room||!found.mid||!found.review)throw {status:409}
      select(found)
    }catch(e){if(current(n))expire(e)}
  }
  function button(name,text,choose){
    const b=document.createElement('button')
    b.type='button'
    b.className=name
    b.textContent=text
    b.addEventListener('click',choose)
    return b
  }
  function draw(n,q){
    if(!page.items.length){status('empty');return}
    box.replaceChildren()
    if(page.back)box.append(button('g-btn g-back',t('previous'),()=>load(page.back)))
    for(const item of page.items){
      const b=button('g-hit','',()=>visit(item,n))
      const by=document.createElement('span'),name=document.createElement('b')
      const date=document.createElement('em'),snippet=document.createElement('p')
      name.textContent=item.me?t('you'):item.author
      date.textContent=i18n.chatDate(item.at,'detail')
      by.append(name,date)
      if(q)snippet.innerHTML=window.WarmthSearch.mark(item.text,q,esc)
      else snippet.textContent=item.text
      b.append(by,snippet)
      box.append(b)
    }
    if(page.more)box.append(button('g-btn g-next-page',t('next'),()=>load(page.more)))
    check(n)
  }
  async function load(after=null){
    if(!active()||opening||submit.disabled)return
    const previous=clear(),n=serial
    const q=input.value.trim(),date=day.value
    submit.textContent=t('search')
    if(!q&&!date){release(previous);status('dayHint');return}
    task=new AbortController()
    status('loading')
    submit.disabled=true
    box.setAttribute('aria-busy','true')
    try{
      const result=await call({op:'search',group:'groups',room,q,day:date||undefined,after},task.signal)
      if(!current(n)){release(result);return}
      page=result
      box.removeAttribute('aria-busy')
      submit.disabled=false
      draw(n,q)
      if(after){
        box.querySelector('.g-hit')?.focus({preventScroll:true})
        box.scrollIntoView({block:'start'})
      }
    }catch(e){if(current(n))expire(e)}
    finally{release(previous)}
  }
  function reset(){
    release(clear())
    submit.textContent=t('search')
    status('dayHint')
  }
  submit.disabled=false
  input.addEventListener('input',reset)
  input.addEventListener('compositionstart',reset)
  day.addEventListener('input',reset)
  window.WarmthSearch.bind(input,()=>load())
  submit.addEventListener('click',()=>load())
  if(input.value)load()
  else status('dayHint')
  return ()=>{
    release(clear())
    input.value=''
    day.value=''
    host.replaceChildren()
  }
}
