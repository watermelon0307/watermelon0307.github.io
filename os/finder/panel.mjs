// Home app library. Loading the controls is independent of reading private
// content. No search until both a scope and a nonempty term have been chosen.
import '../i18n.js'

const i18n=window.WarmthI18n
const t=k=>i18n.t('find.'+k)
const scopes=['roles','files','tasks','messages','groups']
const queryText=s=>s.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu,' ').replace(/\s+/gu,' ').trim()
function el(tag,name,text){
  const node=document.createElement(tag)
  node.className=name
  if(text!=null)node.textContent=text
  return node
}
function action(name,label,fn){
  const b=el('button',name,label)
  b.type='button'
  b.addEventListener('click',fn)
  return b
}

// Optional pages are upgraded only after a first visit. A cold offline tap
// should keep the result list available, not send the user to a blank frame.
async function offlineReady(page){
  if(navigator.onLine!==false||page==='Main')return true
  const docs=page==='Group'?['Group.html','group.js','group-info.js','group.css','finder/group.mjs']:
    page==='Workspace'?['Workspace.html','workspace.js','workspace.css','todo-core.js','todo-editor.css']:
    page==='LifeFile'?['LifeFile.html','lifefile.js?v=20261221find']:['Files.html','files.mjs']
  try{
    if(window.top.document.querySelector('.wos-win.ready[data-page="'+page+'"] iframe'))return true
    const id=window.top.document.querySelector('meta[name=yw-build]')?.content
    if(!id)return false
    for(const path of docs){
      const url=new URL('../'+path,import.meta.url).href
      if(!(await caches.match(url,{cacheName:'yw-shell-'+id}))?.ok&&
         !(await caches.match(url,{cacheName:'yw-pages-'+id}))?.ok)return false
    }
    return true
  }catch{return false}
}

export function mount({W,pane,esc,visit}){
  const input=pane.querySelector('input'),scroll=pane.querySelector('.hl-scroll')
  const filters=el('div','hl-filters'),results=el('div','hl-results')
  const live=el('div','hl-live')
  const clear=action('hl-clear','×',()=>{
    input.value=''
    input.focus({preventScroll:true})
    input.dispatchEvent(new Event('input',{bubbles:true}))
  })
  clear.setAttribute('aria-label',t('clear'))
  live.setAttribute('role','status')
  live.setAttribute('aria-atomic','true')
  filters.setAttribute('role','group')
  filters.setAttribute('aria-label',t('scope'))
  pane.querySelector('.hl-close').textContent=t('cancel')
  input.after(clear)
  scroll.before(filters,live)
  const statusBar=el('div','hl-task-filters')
  statusBar.setAttribute('aria-label',t('taskStatus'))
  statusBar.setAttribute('role','group')
  scroll.prepend(statusBar,results)
  let taskStatus
  function state(value,refresh){
    taskStatus=value
    for(const b of statusBar.children)b.setAttribute('aria-pressed',String(b.dataset.status===(value||'any')))
    if(refresh)run({instant:true})
  }
  for(const [key,word] of [[undefined,'taskAny'],['open','taskOpen'],['done','taskDone']]){
    const b=action('hl-status',t(word),()=>state(key,true))
    b.dataset.status=key||'any'
    statusBar.append(b)
  }
  let scope='apps',version=0,active=true,composing=false,opening=false
  let timer,watch,inflight,pending,batches=[]
  const hasText=()=>queryText(input.value)
  const present=id=>active&&id===version&&pane.classList.contains('on')
  const api=(body,signal)=>W.api('/api/core/find',{body,signal})
  const release=list=>{
    for(const result of list)api({op:'release',batch:result.batch}).catch(()=>{})
  }
  const stop=()=>{
    clearTimeout(timer)
    clearTimeout(watch)
    inflight?.abort()
    inflight=null
    pending=undefined
    opening=false
    results.removeAttribute('aria-busy')
    results.replaceChildren()
    live.textContent=''
    // Initial mounting may finish after the user has scrolled. Disposal
    // runs while another app is opening. Neither should lay out the list.
    if(active)scroll.scrollTop=0
    return ++version
  }
  function reset(){
    const id=stop()
    release(batches)
    batches=[]
    return id
  }
  function notice(key,retry=false){
    const label=t(key)
    live.textContent=label
    const note=el('div','hl-notice',label)
    if(retry)note.append(action('hl-retry',t('retry'),()=>run({instant:true,focus:true})))
    results.replaceChildren(note)
  }
  function expire(error){
    if(!active)return
    reset()
    notice(error?.status===409?'expired':'failed',true)
  }
  function check(id){
    if(!present(id)||!batches.some(page=>page.items.length)||opening)return
    clearTimeout(watch)
    api({op:'check',tokens:batches.map(b=>b.review)},inflight?.signal).then(state=>{
      if(!present(id)||opening)return
      if(!state.current)return expire({status:409})
      clearTimeout(watch)
      watch=setTimeout(()=>check(id),1500)
    },error=>{if(present(id)&&!opening)expire(error)})
  }
  async function open(item,button,keyboard){
    if(!active||opening||!button.isConnected)return
    const id=version
    opening=true
    results.setAttribute('aria-busy','true')
    live.textContent=t('opening')
    try{
      const target=await api({op:'open',ticket:item.ticket},inflight.signal)
      if(!present(id))return
      const available=await offlineReady(target.page)
      if(!present(id))return
      if(!available){
        opening=false
        results.removeAttribute('aria-busy')
        live.textContent=t('offline')
        W.toast(t('offline'))
        check(id)
        return
      }
      if(!W.findIntent.send(target))throw Error('find_changed')
      visit(target.page,button,keyboard)
    }catch(error){
      if(present(id))expire(error)
    }
  }
  function mark(text,q){
    const bdi=el('bdi','')
    const render=window.top.WarmthSearch?.mark
    if(render)bdi.innerHTML=render(text,q,esc)
    else bdi.textContent=text
    return bdi
  }
  function row(item,q){
    const b=action('hl-hit',null,e=>open(item,b,e.detail===0))
    const message=item.kind==='message'||item.kind==='group'
    const name=el('span','hl-name'),first=el('span','hl-first')
    if(item.kind==='task'&&i18n.lang()==='zh-Hans'&&window.top.YWHans?.conv){
      // Convert before marking so that inserting markup cannot split a word.
      const convert=window.top.YWHans.conv
      const title=convert(item.title)
      const folded=window.top.WarmthSearch?.fold
      const label=mark(title,folded&&folded(title).includes(folded(q))?q:convert(q))
      label.setAttribute('data-no-hans','')
      name.append(label)
    }else name.append(mark(item.title,message?'':q))
    if(item.ordinal)name.append(el('small','hl-ordinal',' #'+i18n.number(item.ordinal)))
    first.append(name)
    if(item.kind==='task')first.append(el('span','hl-task-state',t(item.done?'taskDone':'taskOpen')))
    else if(item.at)first.append(el('time','hl-time',i18n.chatDate(item.at,'detail')))
    b.append(first)
    if(message){
      const preview=el('span','hl-text')
      if(item.me)preview.append(el('span','hl-by',t('you')+' · '))
      else if(item.author)preview.append(el('bdi','hl-by',item.author+' · '))
      preview.append(mark(item.text,q))
      b.append(preview)
      if(item.branch)b.append(el('bdi','hl-path',item.branch))
    }else if(item.kind==='task'){
      const info=el('span','hl-task-info')
      const date=(label,at)=>t(label)+' '+i18n.chatDate(at,'full')
      info.append(el('span','',date(item.done?'taskDone':'taskAdded',item.at)))
      info.append(el('span','',item.due==null?t('taskNone'):date('taskDue',item.due)))
      b.append(info)
    }else if(item.kind==='room'){
      b.append(el('bdi','hl-path',t('members').replace('{n}',i18n.number(item.members))))
    }else{
      b.append(el('bdi','hl-path',item.kind==='role'?t('profile'):
        i18n.t('files.'+item.kind)+' · '+(item.parent||t('root'))))
    }
    return b
  }
  function section(group,page,q){
    const block=el('section','hl-block'),title=el('div','hl-row')
    const more=scope==='all'&&(page.more||page.items.length>3)
    title.append(el('h4','',t(group)))
    if(more)title.append(action('hl-more',t('more'),()=>select(group,true)))
    block.append(title)
    const list=scope==='all'?page.items.slice(0,3):page.items
    for(const item of list)block.append(row(item,q))
    if(scope!=='all'&&(page.more||page.back)){
      const footer=el('div','hl-pages')
      if(page.back)footer.append(action('hl-previous',t('previous'),()=>run({after:page.back,instant:true,focus:true})))
      if(page.more)footer.append(action('hl-next',t('next'),()=>run({after:page.more,instant:true,focus:true})))
      block.append(footer)
    }
    return block
  }
  // Reveal each group as it arrives. A long message scan must not hold up
  // a role or document. Keep a fixed slot for each group, preserving focus.
  async function request(id,q,after,focus,reuse){
    if(!present(id))return
    const all=scope==='all',groups=all?scopes:[scope]
    const bundle=all?globalThis.crypto?.randomUUID?.():undefined
    inflight=new AbortController()
    const {signal}=inflight,previous=batches
    batches=[]
    let n=0,failed=false
    const slots=groups.map(group=>el('div','hl-notice',(all?t(group)+' · ':'')+t('loading')))
    results.replaceChildren(...slots)
    if(all)results.removeAttribute('aria-busy')
    try{
      await Promise.all(groups.map(async(group,i)=>{
        let page
        try{
          if(reuse){
            const state=await api({op:'check',tokens:[reuse.review]},signal)
            if(!state.current)throw Object.assign(Error('find_changed'),{status:409})
            page=reuse
          }else page=await api({op:'search',group,q,after,bundle,status:group==='tasks'?taskStatus:undefined},signal)
        }catch(error){
          if(reuse)release([reuse])
          if(!present(id))return
          if(!all||error?.status===409||error?.status===401||error?.status===403)throw error
          // A temporarily unavailable optional app does not hide other results.
          failed=true
          slots[i].textContent=t(group)+' · '+t('failed')
          slots[i].append(action('hl-retry',t('retry'),()=>select(group,true)))
          return
        }
        if(!present(id)){release([page]);return}
        batches.push({...page,group})
        if(!page.items.length){slots[i].remove();return}
        n+=all?Math.min(3,page.items.length):page.items.length
        slots[i].replaceWith(section(group,page,q))
        if(all&&n===Math.min(3,page.items.length))check(id)
      }))
    }finally{
      // A page token is consumed before its previous batch is retired.
      release(previous)
    }
    if(!present(id)||opening)return
    results.removeAttribute('aria-busy')
    if(!n&&!failed&&(!all||!scroll.querySelector('.hl-app:not([hidden])')))notice('empty')
    else live.textContent=failed?t('failed'):n?i18n.searchCount(n):t('apps')
    if(focus)results.querySelector('.hl-hit')?.focus({preventScroll:true})
    check(id)
  }
  function run({instant=false,after,focus=false,reuse}={}){
    if(!active)return
    const id=after?stop():reset(),q=hasText()
    clear.hidden=!input.value
    if(scope==='apps')return
    if(!q||composing){
      if(!q)notice(({roles:'people',files:'titles',messages:'privacy',groups:'groupHint',tasks:'taskHint'})[scope]||'hint')
      return
    }
    results.setAttribute('aria-busy','true')
    notice('loading')
    const start=()=>{
      if(!after)pending=q
      request(id,q,after,focus,reuse).catch(error=>{
        if(present(id))expire(error)
      }).finally(()=>{if(id===version)pending=undefined})
    }
    if(instant)start()
    // An Enter or a filter change commits immediately. Collect a short
    // burst of typing before reading message history. Names and titles
    // use a shorter delay and never open a room.
    else timer=setTimeout(start,scope==='all'||scope==='messages'||scope==='groups'?95:65)
  }
  function select(group,focus=false,initial=false){
    // The first page is already here after an All query. Revalidate its
    // short-lived reference instead of scanning the same messages twice.
    const reuse=scope==='all'&&!composing&&hasText()&&batches.find(b=>b.group===group)
    if(reuse)batches=batches.filter(b=>b!==reuse)
    if(scope!==group)state(undefined,false)
    scope=group
    statusBar.hidden=scope!=='tasks'
    pane.dataset.findMode=group
    for(const b of filters.children)b.setAttribute('aria-pressed',String(b.dataset.find===group))
    const label=t('search')+' '+t(group)
    input.placeholder=label
    input.setAttribute('aria-label',label)
    if(initial)clear.hidden=!input.value
    else run({instant:true,focus,reuse})
  }
  for(const group of ['apps','all',...scopes]){
    const b=action('hl-choice',t(group),()=>select(group))
    b.dataset.find=group
    filters.append(b)
  }
  input.addEventListener('compositionstart',()=>{composing=true;run()})
  input.addEventListener('compositionend',()=>{composing=false;run()})
  input.addEventListener('input',()=>run())
  input.addEventListener('keydown',e=>{
    if(e.key!=='Enter'||e.isComposing||e.keyCode===229||composing||scope==='apps')return
    e.preventDefault()
    if(e.repeat||pending===hasText())return
    run({instant:true})
  })
  select('apps',false,true)
  return {
    refresh(){if(results.querySelector('.hl-hit'))check(version)},
    dispose(){
      active=false
      reset()
      delete pane.dataset.findMode
      filters.remove()
      statusBar.remove()
      results.remove()
      live.remove()
      clear.remove()
    }
  }
}
