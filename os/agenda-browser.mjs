// A private local title search. No URL parameters, draft storage, export
// selection or AI calls. Loading a new page always goes through the file lease.
const dates=['today','week','month']
const sources=['all','todo','plan','reminder','date','birthday','anniversary','event']
const pad=n=>String(n).padStart(2,'0')
const day=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')
function preset(kind){
  const start=new Date(),end=new Date(start)
  if(kind==='week')end.setDate(end.getDate()+6)
  if(kind==='month'){start.setDate(1);end.setMonth(end.getMonth()+1,0)}
  return {from:day(start),to:day(end)}
}
function make(parent,tag,cls='',text=''){
  const el=document.createElement(tag)
  if(cls)el.className=cls
  if(text)el.textContent=text
  parent.append(el)
  return el
}

export function openAgenda(W,scope,refresh){
  const TC=window.YWTodoCore,I=window.WarmthI18n,t=key=>I.t('agenda.'+key)
  if(!W.live||!W.isCurrentProfile()||document.querySelector('dialog.yw-td-editor'))return
  const owner=W.draftOwner()
  const dialog=W.ui.dialog(t('title'),'yw-td-editor yw-agenda')
  const form=make(dialog,'form')
  form.autocomplete='off'
  form.noValidate=true
  const heading=make(form,'header','ag-row')
  make(heading,'h2','',t('title'))
  function button(parent,op,handler,label=t(op)){
    const el=make(parent,'button','',label)
    el.type='button'
    el.dataset.agenda=op
    el.onclick=handler
    return el
  }
  button(heading,'close',close)
  make(form,'p','ag-hint',t('hint'))
  function input(parent,name,type){
    const field=make(parent,'label','ag-field',t(name))
    const el=make(field,type==='select'?'select':'input')
    el.name=name
    if(type!=='select')el.type=type
    if(type==='date'){el.min='1900-01-01';el.max='2999-12-31'}
    return el
  }
  const range=make(form,'div','ag-dates')
  const from=input(range,'from','date'),to=input(range,'to','date')
  const quick=make(form,'div','ag-options')
  for(const type of dates)button(quick,type,()=>rangeOf(preset(type)))
  const importButton=button(quick,'import',async()=>{
    if(!alive()||importButton.disabled)return
    importButton.disabled=true
    importButton.setAttribute('aria-busy','true')
    importButton.textContent=t('loading')
    try{
      const {openImport}=await import('./agenda-import-panel.mjs')
      if(!alive())return
      const prior=from.value&&to.value&&from.value<=to.value?{from:from.value,to:to.value}:scope
      close()
      openImport(W,{
        back:()=>openAgenda(W,prior,refresh),
        saved:at=>{
          refresh?.()
          const when=day(new Date(at))
          openAgenda(W,{from:when,to:when},refresh)
        },
      })
    }catch{
      if(current())W.toast(I.t('ics.retry'))
    }finally{
      importButton.disabled=false
      importButton.removeAttribute('aria-busy')
      importButton.textContent=I.t('ics.open')
    }
  },I.t('ics.open'))
  const keyword=input(form,'keyword','search')
  keyword.maxLength=96
  keyword.spellcheck=false
  keyword.placeholder=t('blank')
  keyword.enterKeyHint='search'
  const filters=make(form,'div','ag-filter')
  const source=input(filters,'source','select')
  for(const key of sources)make(source,'option','',t(key)).value=key
  const submit=button(filters,'search',null)
  submit.type='submit'
  submit.className='td-primary'
  form.onsubmit=e=>{e.preventDefault();search()}
  const status=make(form,'p','ag-status')
  status.setAttribute('role','status')
  status.tabIndex=-1
  const list=make(form,'section','ag-list')
  const footer=make(form,'div','ag-row')
  const prev=button(footer,'prev',()=>search(result?.back))
  const next=button(footer,'next',()=>search(result?.more))
  let off,offVisible,offEvents,result=null,closed=false,pending=null,timer
  const current=()=>W.isCurrentProfile()&&W.draftOwner()===owner
  const alive=()=>!closed&&dialog.open&&current()&&!document.hidden
  const call=(body,signal)=>W.api('/api/core/find',{body,signal})
  function release(page){
    if(page?.batch&&current())call({op:'release',batch:page.batch}).catch(()=>{})
  }
  function message(text,bad=false){
    status.textContent=text
    status.classList.toggle('ag-bad',bad)
  }
  function stop(){
    clearTimeout(timer)
    pending?.abort()
    pending=null
    form.setAttribute('aria-busy','false')
  }
  function reset(key='full'){
    stop()
    release(result)
    result=null
    list.replaceChildren()
    footer.hidden=true
    message(t(key),key!=='full')
  }
  function close(){
    if(closed)return
    closed=true
    reset()
    off?.()
    offEvents?.()
    offVisible?.()
    window.removeEventListener('pagehide',close)
    document.removeEventListener('warmth:lang',close)
    if(dialog.open)dialog.close()
    dialog.replaceChildren()
    dialog.remove()
  }
  function request(label){
    stop()
    const controller=pending=new AbortController()
    form.setAttribute('aria-busy','true')
    if(label)message(label)
    timer=setTimeout(()=>{if(pending===controller)reset('retry')},15000)
    return controller.signal
  }
  function failure(signal,e){
    if(signal.aborted||!alive())return
    reset(e?.status===409?'stale':e?.status===400?'invalid':'retry')
  }
  // Check the current revision and ticket lifetime while visible. No
  // search term or title is needed for a check or for releasing a page.
  function watch(){
    stop()
    timer=setTimeout(async()=>{
      if(!alive()||!result)return close()
      const signal=request()
      try{
        const check=await call({op:'check',tokens:[result.review]},signal)
        if(signal.aborted||!alive())return
        if(!check.current)return reset('stale')
        watch()
      }catch(e){failure(signal,e)}
    },12000)
  }
  async function visit(item){
    if(!alive()||!result||list.inert)return
    const signal=request(I.t('find.opening'))
    list.inert=true
    const review=result.review
    try{
      const it=await call({op:'agenda-open',ticket:item.ticket},signal)
      if(signal.aborted||!alive())return
      if(item.action==='event'&&TC.eventLink(it)){
        const check=await call({op:'check',tokens:[review]},signal)
        if(signal.aborted||!alive())return
        if(!check.current)return reset('stale')
        close()
        TC.openEvent(W,it)
        return
      }
      if(item.action!=='edit'||!TC.canEditEvent(it))return reset('stale')
      const {todos}=await TC.query(W,{view:'record',id:it.ref.todo},signal)
      if(signal.aborted||!alive())return
      const row=todos.find(t=>t.id===it.ref.todo)
      if(!row?.revision)return reset('stale')
      const check=await call({op:'check',tokens:[review]},signal)
      if(signal.aborted||!alive())return
      if(!check.current)return reset('stale')
      close()
      TC.edit(W,row,refresh)
    }catch(e){failure(signal,e)}
    finally{list.inert=false}
  }
  function render(page){
    let last,group
    for(const item of page.items){
      if(last!==item.date){
        last=item.date
        group=make(list,'section','ag-day')
        const h=make(group,'header','ag-row')
        make(h,'h3','',last)
        const one={from:last,to:last}
        if(from.value!==to.value)button(h,'choose',()=>rangeOf(one))
        else button(h,'dayExport',e=>TC.exportCalendar(W,one,e.currentTarget,dialog))
      }
      const row=make(group,'article','ag-entry')
      row.dataset.source=item.src
      const main=make(row,'div','ag-info')
      const detail=[item.time||t('allDay'),t(item.src),t(item.gen)]
      if(item.continued)detail.push(t('continued'))
      if(item.done)detail.push(I.t('find.taskDone'))
      make(main,'p','',detail.join(' · '))
      const title=I.lang()==='zh-Hans'&&window.top.YWHans?.conv?window.top.YWHans.conv(item.title):item.title
      make(main,'bdi','',title)
      if(item.action){
        const action=button(row,item.action,()=>visit(item),t(item.action==='event'?'view':'edit'))
        action.setAttribute('aria-label',action.textContent+' '+title)
      }
    }
    footer.hidden=!page.back&&!page.more
    prev.disabled=!page.back
    next.disabled=!page.more
    message(page.total?t('count').replace('{i}',I.number(page.start+1))
      .replace('{j}',I.number(page.start+page.items.length)).replace('{n}',I.number(page.total)):t('empty'))
  }
  async function search(after=null){
    if(!alive())return
    const args={op:'agenda',from:from.value,to:to.value,q:keyword.value,source:source.value,after}
    if(!args.from||!args.to||!from.validity.valid||!to.validity.valid||args.from>args.to||
       Date.parse(args.to)-Date.parse(args.from)>30*864e5)return reset('invalid')
    const old=result
    result=null
    const signal=request(t('loading'))
    list.replaceChildren()
    list.inert=false
    footer.hidden=true
    try{
      const page=await call(args,signal)
      if(signal.aborted||!alive()){release(page);return}
      result=page
      render(page)
      watch()
      if(after){
        status.focus({preventScroll:true})
        status.scrollIntoView({block:'start'})
      }
    }catch(e){failure(signal,e)}
    finally{release(old)}
  }
  function rangeOf(range){
    from.value=range.from
    to.value=range.to
    search()
  }
  form.oninput=()=>reset()
  source.onchange=()=>search()
  dialog.oncancel=e=>{e.preventDefault();close()}
  dialog.onclose=close
  document.body.append(dialog)
  dialog.showModal()
  window.addEventListener('pagehide',close,{once:true})
  document.addEventListener('warmth:lang',close)
  off=W.onOwnerChange(close)
  offEvents=W.on(e=>{if(e.type==='refresh'&&e.scope==='life:calendar')reset('stale')})
  offVisible=W.onVisibility(show=>{if(!show)close()})
  if(!alive()){close();off?.();offVisible?.();offEvents?.();return}
  rangeOf(scope)
}
