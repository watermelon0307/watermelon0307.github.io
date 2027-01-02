// Loaded only by a pinch or the page dots in edit mode. Includes offline layout files.
const labels={
  page:["第 {n} 頁","第 {n} 页","{n} ページ","{n}페이지","Page {n}"],
  stats:["{a} 個圖示 · {w} 個小組件","{a} 个图标 · {w} 个小组件","アイコン {a} 個・ウィジェット {w} 個","아이콘 {a}개 · 위젯 {w}개","Icons {a} · Widgets {w}"],
  earlier:["將第 {n} 頁往前移","将第 {n} 页往前移","{n} ページを前に移動","{n}페이지를 앞으로 이동","Move page {n} earlier"],
  later:["將第 {n} 頁往後移","将第 {n} 页往后移","{n} ページを後ろに移動","{n}페이지를 뒤로 이동","Move page {n} later"],
  drag:["拖曳第 {n} 頁","拖动第 {n} 页","{n} ページをドラッグ","{n}페이지 끌기","Drag page {n}"],
  moved:["已移到第 {n} 頁","已移到第 {n} 页","{n} ページに移動しました","{n}페이지로 이동했어요","Moved to page {n}"],
  shuffle:["已依頁面空間將部分圖示順延。請確認預覽再套用。","已按页面空间将部分图标顺延。请确认预览再应用。","一部のアイコンは次のページに移動します。プレビューを確認してください。","일부 아이콘은 다음 페이지로 넘어갑니다. 미리보기를 확인하세요.","Some icons will flow onto the next page. Review the preview before applying."],
  fit:["首頁最多放兩排小組件，請先縮小或移動小組件。","首页最多放两排小组件，请先缩小或移动小组件。","先頭ページのウィジェットは 2 行までです。先に移動するか小さくしてください。","첫 페이지에는 위젯이 두 줄까지 들어가요. 먼저 줄이거나 옮겨 주세요.","The first page fits two widget rows. Move or resize a widget first."],
  revert:["重設順序","重置顺序","元に戻す","순서 되돌리기","Reset order"],
  go:["前往第 {n} 頁","前往第 {n} 页","{n} ページへ","{n}페이지로 이동","Go to page {n}"],
  apply:["套用排列","应用排列","並び順を保存","배치 저장","Apply order"],
  saved:["已更新桌面分頁","已更新桌面分页","ページを更新しました","페이지를 변경했어요","Page order saved"],
  files:["排列檔案","排列文件","配置ファイル","배치 파일","Layout files"],
  help:["儲存分頁、Dock、資料夾名稱與外觀，以及小組件位置。檔案含圖示代號，不含照片、便條或待辦。請私下保管。","保存分页、Dock、文件夹名称与外观，以及小组件位置。文件含图标代号，不含照片、便签或待办。请私下保管。","ページ、Dock、フォルダ名と外観、ウィジェットの位置を保存します。アイコンの ID を含みますが、写真、メモ、タスクは含みません。大切に保管してください。","페이지와 Dock, 폴더 이름과 모양, 위젯 위치를 저장합니다. 아이콘 ID가 포함됩니다. 사진과 메모, 할 일은 저장하지 않습니다. 파일을 안전하게 보관하세요.","Save pages, Dock, folder names and styles, and widget positions. Keep the file private. It contains icon IDs but no photos, notes or tasks."],
  open:["選擇排列檔案","选择排列文件","ファイルを選択","파일 선택","Choose a file"],
  download:["下載已儲存的排列","下载已保存的排列","保存済みの配置をダウンロード","저장된 배치 다운로드","Download saved layout"],
  wait:["正在檢查排列…","正在检查排列…","配置を確認中…","배치 확인 중…","Checking layout…"],
  invalid:["無法讀取這份排列，請選擇餘溫匯出的 JSON 檔案。","无法读取此排列，请选择余温导出的 JSON 文件。","読み取れません。餘溫から出力した JSON ファイルを選択してください。","읽을 수 없습니다. 餘溫에서 내보낸 JSON 파일을 선택하세요.","Couldn’t read this layout. Choose a JSON file exported by WARMTH."],
  space:["目前的小組件尺寸放不下。請先調整尺寸，排列未變更。","目前的小组件尺寸放不下。请先调整尺寸，排列未更改。","ウィジェットが収まりません。サイズを変更してください。配置は変わっていません。","현재 위젯 크기가 맞지 않습니다. 크기를 조절하세요. 배치는 바뀌지 않았습니다.","The current widgets won’t fit. Resize them first. Your layout hasn’t changed."],
  different:["檔案與現在的桌面有不同的圖示或小組件，無法直接套用。","文件与现在的桌面有不同的图标或小组件，无法直接应用。","現在のアイコンまたはウィジェットと一致しないため、適用できません。","현재 아이콘 또는 위젯이 달라 적용할 수 없습니다.","The icons or widgets in this file don’t match your current Home."],
  preview:["預覽中。套用會更換排列和資料夾，保留目前的小組件內容。","预览中。应用将更换排列和文件夹，保留当前小组件内容。","プレビュー中です。配置とフォルダを変更します。ウィジェットの内容はそのままです。","미리보기입니다. 배치와 폴더만 변경하며 위젯 내용은 그대로 유지됩니다.","Preview only. Applying changes the layout and folders, keeping current widget contents."],
  same:["檔案與目前排列相同。","文件与当前排列相同。","現在の配置と同じです。","현재 배치와 같습니다.","This matches your current layout."],
  return:["返回分頁","返回分页","ページに戻る","페이지로 돌아가기","Back to pages"],
  leave:["更換預覽前請先套用或重設順序。","更换预览前请先应用或重置顺序。","先に保存するか、元に戻してください。","먼저 저장하거나 순서를 초기화하세요.","Apply or reset your changes before opening another layout."]
}

// Portable geometry for Classic Home. Never accept a new application, a
// shortcut destination, widget contents, permissions, HTML or style strings.
// Existing app IDs and widget IDs must match before anything can be applied.
const record=x=>x && typeof x==='object' && !Array.isArray(x)
const array=x=>Array.isArray(x) && x.length<=1024
const validId=id=>typeof id==='string' && id.length>0 && id.length<=256 &&
  !/[\u0000-\u001f\u007f]/.test(id) && !Object.hasOwn(Object.prototype,id)
const folderId=id=>/^fd[0-9]{1,16}$/.test(id)
export function layoutFile(home,original) {
  const {L,wl}=original, groups={}
  for (const [id,f] of Object.entries(original.F)) {
    groups[id]={n:home.folderLabel(f.n),apps:f.apps}
    if (f.look) groups[id].look=home.fdLook(f.look)
  }
  return {
    format:'warmth-home-order',v:1,
    layout:{v:1,sc:window.WarmthDesk.VER,L:{pages:L.pages,dock:L.dock},F:groups},
    widgets:{v:1,list:wl.map(({id,k,p})=>({id,k,p}))}
  }
}
export function previewFile(home,original,source) {
  const bad={error:'invalid'}, changed={error:'different'}
  if (!record(source) || !['warmth-home-order','warmth-home'].includes(source.format) || source.v!==1) return bad
  const {layout,widgets}=source
  if (!record(layout) || layout.v!==1 || layout.sc!==window.WarmthDesk.VER ||
      !record(layout.L) || !record(layout.F) || !record(widgets) || widgets.v!==1 ||
      !array(widgets.list)) return bad
  const {pages,dock}=layout.L
  if (!Array.isArray(pages) || pages.length<1 || pages.length>(window.WarmthDesk.MAX_PAGES??64) || !pages.every(array) ||
      !Array.isArray(dock) || dock.length>4 || Object.keys(layout.F).length>512) return bad
  const available=new Set(window.WarmthDesk.ids(original)), pending=new Set(available)
  const folders=new Set(), F={}
  let mismatch=false
  function take(id) {
    if (!validId(id) || folderId(id)) return false
    if (!available.has(id) || !Object.hasOwn(home.A,id)) mismatch=true
    else if (!pending.delete(id)) return false
    return true
  }
  for (const [id,f] of Object.entries(layout.F)) {
    if (!folderId(id) || !record(f) || !array(f.apps) || f.apps.length<2 ||
        typeof f.n!=='string' || f.n.length>1024 || !f.apps.every(take)) return bad
    // Always use the same normalization as the launcher. Ignore all
    // unrecognized fields, even on a recovery download containing photos.
    F[id]={n:home.folderLabel(f.n),apps:f.apps.slice()}
    if (record(f.look)) F[id].look=home.fdLook(f.look)
    folders.add(id)
  }
  for (const items of [...pages,dock]) {
    for (const id of items) {
      if (!validId(id) || !(folderId(id)?folders.delete(id):take(id))) return bad
    }
  }
  if (folders.size) return bad
  if (pending.size || mismatch) return changed
  const allowed=new Map(original.wl.map(w=>[w.id,w]))
  const wl=[]
  for (const slot of widgets.list) {
    if (!record(slot) || !validId(slot.id) || !Number.isInteger(slot.p) ||
        slot.p<0 || slot.p>4 || slot.p>=pages.length) return bad
    const w=allowed.get(slot.id)
    if (!w || w.k!==slot.k) return changed
    allowed.delete(slot.id)
    // Keep the current note, photo, style and size. A backup may be older
    // than the last edit. Ignore the file's payload even if it differs.
    wl.push(w.p===slot.p?w:{...w,p:slot.p})
  }
  if (allowed.size) return changed
  for (let p=0;p<pages.length;p++) {
    const group=home.wOn(p,wl)
    if (!home.wFits(p,group) || pages[p].length>home.cap(p,wl) ||
        (p>0 && !pages[p].length && !group.length)) return {error:'space'}
  }
  return {L:{pages:pages.map(p=>p.slice()),dock:dock.slice()},F,wl}
}

// Widget positions are page numbers, not IDs. Remap these at the same time
// as the icons. The classic Home owns packing, overflow and empty pages.
export function movePage(home, current, from, to) {
  const {L,wl}=current, count=L.pages.length
  if (![from,to].every(i=>Number.isInteger(i) && i>=0 && i<count) || from===to) return null
  const order=Array.from(L.pages.keys())
  order.splice(to,0,...order.splice(from,1))
  const dest=new Map(order.map((p,i)=>[p,i]))
  const widgets=wl.map(w=>dest.get(w.p)===w.p?w:{...w,p:dest.get(w.p)})
  if (widgets.some(w=>!Number.isInteger(w.p) || w.p>4)) return {error:'beyond'}
  if (!home.wFits(0,home.wOn(0,widgets))) return {error:'fit'}
  const pages=order.map(n=>L.pages[n])
  const emptyBefore=pages.slice(0,to).filter((p,i)=>i>0 && !p.length && !home.wOn(i,widgets).length).length
  const packed=home.norm({pages,dock:L.dock},widgets)
  const spill=pages.some((p,i)=>p.length!==packed.pages[i].length)
  const result=home.trimW(packed,widgets)
  if (result.L.pages.length>(home.pageLimit?.(L)??64)) return {error:'full'}
  return {...result,F:current.F,selected:Math.min(to-emptyBefore,result.L.pages.length-1),spill}
}

// A miniature never copies a private photo, actual wallpaper, title, icon,
// notification count, contact, or note. Only slot geometry is rendered.
function miniature(home, draft, p, el) {
  const box=el('span','dk-pg-mini')
  box.setAttribute('aria-hidden','true')
  const tile=(x,y,w,h,cls)=>{
    const bit=el('i',cls)
    bit.style.cssText='left:'+x/3.9+'%;top:'+y/7.38+'%;width:'+w/3.9+'%;height:'+h/7.38+'%'
    box.append(bit)
  }
  if (p===0) tile(100,69,190,58,'dk-pg-clock')
  const group=home.wOn(p,draft.wl)
  const {pos}=home.wPack(group)
  for (const widget of group) {
    const {c,r}=pos[widget.id]
    const [w,h]=home.wDim(widget.sz)
    tile(20+c*182,home.wTop(p)+r*178,w,h,'dk-pg-widget')
  }
  const top=home.gridTop(p,draft.wl)
  draft.L.pages[p].forEach((id,i)=>tile(33+(i%4)*88,top+Math.floor(i/4)*100,60,60,
    draft.F[id]?'dk-pg-group':''))
  return box
}

function listenDrag(list,move) {
  let drag
  function mark(d,n) {
    if (d.to===n) return
    list.children[d.to]?.removeAttribute('data-target')
    d.to=n
    if (n!==d.from) list.children[n]?.setAttribute('data-target','')
  }
  function paint() {
    const d=drag
    if (!d) return
    d.frame=null
    if (!d.active) return
    const t=performance.now(), dt=Math.min(40,t-d.t)
    d.t=t
    const rect=list.getBoundingClientRect()
    const edge=Math.min(40,rect.height/5), depth=Math.max(-1,Math.min(1,
      d.y<rect.top+edge ? (d.y-rect.top)/edge :
      d.y>rect.bottom-edge ? (d.y-rect.bottom)/edge : 0))
    const scrolling=(depth<0 && list.scrollTop>0) ||
      (depth>0 && list.scrollTop+list.clientHeight<list.scrollHeight-1)
    if (scrolling) list.scrollTop+=depth*dt*.45
    const hover=document.elementFromPoint(d.x,d.y)?.closest('.dk-pg')
    mark(d,hover && hover.parentNode===list?Number(hover.dataset.p):d.from)
    // The card is not a hit target while raised. Counter-scroll in the
    // viewport without rebuilding the sheet or painting on each sample.
    d.card.style.transform='translate3d('+(d.x-d.sx)+'px,'+(d.y-d.sy+list.scrollTop-d.top)+'px,0)'
    if (scrolling) d.frame=requestAnimationFrame(paint)
  }
  function finish(commit=false) {
    const d=drag
    if (!d) return
    drag=null
    if (d.frame!=null) cancelAnimationFrame(d.frame)
    d.card.removeAttribute('data-moving')
    list.children[d.to]?.removeAttribute('data-target')
    d.card.style.removeProperty('transform')
    try { if (list.hasPointerCapture(d.pid)) list.releasePointerCapture(d.pid) } catch {}
    if (commit && d.active && d.from!==d.to) move(d.from,d.to)
  }
  list.addEventListener('pointerdown',e=>{
    if (drag) { finish(); return }
    const grip=e.target.closest('.dk-pg-grip')
    if (!grip || e.button!==0 || e.isPrimary===false) return
    const card=grip.closest('.dk-pg'), from=Number(card.dataset.p)
    try { list.setPointerCapture(e.pointerId) } catch { return }
    e.preventDefault()
    drag={pid:e.pointerId,card,from,to:from,sx:e.clientX,sy:e.clientY,top:list.scrollTop,t:performance.now()}
  })
  function sample(e) {
    const d=drag
    if (!d || e.pointerId!==d.pid) return
    d.x=e.clientX; d.y=e.clientY
    if (!d.active && Math.hypot(d.x-d.sx,d.y-d.sy)>6) {
      d.active=true
      d.card.setAttribute('data-moving','')
    }
    if (d.active && d.frame==null) d.frame=requestAnimationFrame(paint)
  }
  list.addEventListener('pointermove',sample)
  list.addEventListener('pointerup',e=>{
    if (e.pointerId!==drag?.pid) return
    sample(e)
    if (drag.frame!=null) cancelAnimationFrame(drag.frame)
    paint()
    finish(true)
  })
  for (const type of ['pointercancel','lostpointercapture']) list.addEventListener(type,e=>{
    if (drag?.pid===e.pointerId) finish()
  })
  return ()=>finish()
}

export function open(home,W,tab,ui) {
  const {el,button,svg,T,snack}=ui
  if (!home.deskCurrent() || document.hidden || document.querySelector('.dk:not(.out):not([hidden])')) return
  home.cancelHomePointer()
  if (!home.flushWidgets() || home._deskProblem) return W.toast(home.deskMessage())
  const {L,F,lib,fseq,wl,wseq,page}=home.state
  const saved={L,F,lib,fseq,wl,wseq,page}
  const language=window.WarmthDesk?.languageIndex?.()||0
  const say=(key,values={})=>(labels[key][language] || labels[key][0]).replace(/\{(\w+)\}/g,(_,k)=>values[k])
  const title=home.homeText('桌面分頁')
  document.querySelector('.dk-snack')?.remove()
  document.dispatchEvent(new Event('wos:library'))
  const wrap=el('div','dk dk-pages')
  wrap.hidden=true
  document.body.append(wrap)
  const sheet=W.ui.sheet(wrap,{prefix:'dk',exitMs:220})
  sheet.open('','',title)
  const panel=wrap.querySelector('.dk-sheet'), body=wrap.querySelector('.dk-sbody')
  const header=el('header','dk-head'), x=button('wk-round','',close)
  x.setAttribute('aria-label',T('close'))
  x.append(svg('M6 6l12 12M18 6L6 18',18))
  const files=button('dk-link',say('files'),()=>toggleFiles(options.hidden))
  files.setAttribute('aria-expanded','false')
  header.append(el('h3','',title),files,x)
  const hint=el('p','dk-page-hint'), list=el('div','dk-page-list')
  hint.setAttribute('role','status')
  list.setAttribute('role','list')
  list.setAttribute('aria-label',title)
  const footer=el('footer','dk-foot')
  const again=button('wk-btn-ghost',say('revert'),()=>{if (valid()) reset(true)})
  const apply=button('wk-btn','',save)
  body.append(header,hint,list)
  panel.append(footer)
  footer.append(again,apply)
  let draft, selected, live=true, changed=false, reflow=false
  const cancelDrag=listenDrag(list,move)
  // Explicit file selection only. Preview a placement file in this sheet,
  // then require a second action before it can change the desktop.
  const options=el('div','dk-layout')
  options.hidden=true
  const input=el('input')
  input.hidden=true
  input.type='file'
  input.accept='.json,application/json'
  const explain=el('p','dk-tip',say('help'))
  const result=el('p','dk-tip')
  result.setAttribute('role','status')
  const load=button('wk-btn',say('open'),()=>{
    if (valid() && !changed) { input.value=''; input.click() }
  })
  const download=button('wk-btn-ghost',say('download'),()=>{
    if (!valid()) return
    const a=el('a')
    let url
    try {
      const file=layoutFile(home,saved)
      const check=previewFile(home,saved,file)
      if(check.error) {result.textContent=say(check.error); return}
      url=URL.createObjectURL(new Blob([JSON.stringify(file)],{type:'application/json'}))
      a.href=url
      a.download='warmth-layout-'+new Date().toISOString().slice(0,10)+'.json'
      options.append(a)
      a.click()
      result.textContent=''
    } catch { result.textContent=T('failed') }
    finally {
      a.remove()
      if (url) setTimeout(()=>URL.revokeObjectURL(url),30000)
    }
  })
  const back=button('dk-link',say('return'),()=>toggleFiles(false))
  options.append(explain,input,load,download,result,back)
  body.append(options)
  let request=0
  function toggleFiles(on) {
    if (!valid()) return
    request++
    queued=false
    cancelDrag()
    load.disabled=false
    result.textContent=changed?say('leave'):''
    input.value=''
    input.disabled=load.hidden=changed
    options.hidden=!on
    list.hidden=hint.hidden=footer.hidden=on
    files.setAttribute('aria-expanded',String(on))
    if(on) (changed?download:load).focus({preventScroll:true})
    else files.focus({preventScroll:true})
  }
  // A mobile file chooser can put the WebView in the background and
  // return a selection before visibilitychange. Defer reading it until
  // the original Home is visible. Other apps, accounts or pages retire it.
  let queued=false
  input.addEventListener('change',readFile)
  async function readFile() {
    if (document.hidden) { queued=true; return }
    queued=false
    const f=input.files?.[0]
    if (!valid() || options.hidden || changed || !f) return
    const id=++request
    load.disabled=true
    result.textContent=say('wait')
    try {
      if (f.size>6*1024*1024 || !f.size) throw Error('size')
      const json=await f.text()
      if (request!==id || !valid()) return
      const next=previewFile(home,saved,JSON.parse(json))
      if (next.error) {result.textContent=say(next.error); return}
      if (same(next)) {result.textContent=say('same');return}
      toggleFiles(false)
      draft=next
      changed=true
      selected=0
      draw(true)
      hint.textContent=say('preview')
    } catch {
      if (request===id && valid()) result.textContent=say('invalid')
    } finally {
      if (request===id) {input.value='';load.disabled=false}
    }
  }
  function same(next) {
    return JSON.stringify(next.L)===JSON.stringify(L) && JSON.stringify(next.F)===JSON.stringify(F)
      && !next.wl.some((w,i)=>w.id!==wl[i]?.id || w.p!==wl[i]?.p)
  }
  const events=['wos:covered','wos:hidden','visibilitychange']
  function hide(e) {
    if (e.type!=='visibilitychange') { close(); return }
    if (!document.hidden) {
      if (valid() && queued) readFile()
      return
    }
    if (options.hidden || changed) { close(); return }
    if (load.disabled) {
      request++
      queued=true
    }
  }
  function close() {
    if (!live) return
    live=false
    request++
    queued=false
    input.value=''
    cancelDrag()
    events.forEach(type=>document.removeEventListener(type,hide))
    window.removeEventListener('pagehide',hide)
    window.removeEventListener('blur',cancelDrag)
    home.setState({libOn:false})
    sheet.close()
    setTimeout(()=>wrap.remove(),300)
  }
  function valid() {
    if (!live) return false
    if (!home.deskCurrent() || document.hidden) { close(); return false }
    const s=home.state
    if (s.L!==L || s.wl!==wl || s.F!==F || s.lib!==lib || home._deskProblem) {
      close()
      W.toast(home._deskProblem?home.deskMessage():T('changed'))
      return false
    }
    return true
  }
  function save() {
    if (!valid()) return
    close()
    if (!changed) { home.setState({page:selected});return }
    home.setState({L:draft.L,F:draft.F,wl:draft.wl,page:selected,nu:[]})
    if (!home.saveLay(draft.L,draft.F,lib,fseq,saved,draft.wl,wseq)) {
      if (home.deskCurrent()) W.toast(home.deskMessage())
      return
    }
    snack(say('saved'),T('undo'),()=>{
      if (home.deskCurrent() && !home.deskUndo(saved)) W.toast(T('changed'))
    })
  }
  function reset(focus=false) {
    draft={L,wl,F}
    changed=reflow=false
    selected=Math.max(0,Math.min(page,L.pages.length-1))
    draw(focus)
  }
  function select(i,focus) {
    selected=i
    for(const card of list.children) {
      const on=Number(card.dataset.p)===i
      card.toggleAttribute('data-selected',on)
      card.firstElementChild.setAttribute('aria-pressed',String(on))
    }
    again.hidden=!changed
    apply.textContent=changed?say('apply'):say('go',{n:i+1})
    const card=list.children[i]
    if (focus) card?.firstElementChild.focus({preventScroll:true})
    if (card) {
      const a=list.getBoundingClientRect(), b=card.getBoundingClientRect()
      if (b.top<a.top || b.height>a.height) list.scrollTop+=b.top-a.top
      else if (b.bottom>a.bottom) list.scrollTop+=b.bottom-a.bottom
    }
  }
  function move(from,to) {
    if (!valid()) return
    const next=movePage(home,draft,from,to)
    if (!next) return
    if (next.error) {
      if (next.error==='beyond') hint.textContent=home.homeText('只有前五頁可以放小組件。')
      else if (next.error==='full') hint.textContent=home.deskFullText()
      else hint.textContent=say(next.error)
      return
    }
    draft=next
    selected=next.selected
    reflow||=next.spill
    changed=!same(draft)
    draw(true)
    hint.textContent=reflow && changed?say('shuffle'):say('moved',{n:selected+1})
  }
  function draw(focus) {
    const count=draft.L.pages.length
    hint.textContent=''
    const cards=draft.L.pages.map((ids,p)=>{
      const card=el('div','dk-pg'), n=p+1
      card.dataset.p=p
      card.setAttribute('role','listitem')
      const choose=button('','',()=>{if (valid()) select(p,false)})
      choose.dataset.choose=''
      choose.append(miniature(home,draft,p,el),el('strong','',say('page',{n})),
        el('small','',say('stats',{a:ids.length,w:home.wOn(p,draft.wl).length})))
      card.append(choose)
      if (count>1) {
        const bar=el('div','dk-pg-bar')
        const arrow=(d,word,path)=>{
          const b=button('','',()=>move(p,p+d))
          b.setAttribute('aria-label',say(word,{n}))
          b.append(svg(path,18,2))
          b.disabled=p+d<0 || p+d>=count
          return b
        }
        const grip=el('span','dk-pg-grip')
        grip.title=say('drag',{n})
        grip.setAttribute('aria-hidden','true')
        grip.append(svg('M5 9h14M5 15h14',20,2))
        bar.append(arrow(-1,'earlier','M15 5l-7 7 7 7'),grip,arrow(1,'later','M9 5l7 7-7 7'))
        card.append(bar)
      }
      return card
    })
    list.replaceChildren(...cards)
    select(selected,focus)
  }
  wrap.addEventListener('click',e=>{if(e.target.dataset.a==='close')close()})
  wrap.addEventListener('keydown',e=>{
    if (e.isComposing || e.altKey || e.metaKey || e.ctrlKey) return
    if (e.key==='Escape') { e.preventDefault(); close(); return }
    const card=e.target.closest('.dk-pg')
    if (!card || !['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return
    e.preventDefault()
    const from=Number(card.dataset.p)
    const to=e.key==='Home'?0:e.key==='End'?list.children.length-1:from+(e.key==='ArrowLeft'?-1:1)
    if (e.shiftKey) move(from,to)
    else if (list.children[to] && valid()) select(to,true)
  })
  try {
    reset()
    home.setState({libOn:true})
    // A delayed lesson must not shift thumbnails under the first gesture
    // or overwrite the result of a reorder, import or dismissal.
    let touched=false
    const started=()=>{touched=true}
    wrap.addEventListener('pointerdown',started,{capture:true,once:true})
    wrap.addEventListener('keydown',started,{capture:true,once:true})
    let guide
    try { guide=window.parent.YWTutorial } catch {}
    guide?.desktopHint?.('pages',line=>{
      if (!live || touched || !wrap.isConnected || wrap.hidden || !options.hidden || document.hidden ||
          hint.textContent || W.isCurrentProfile?.()===false) return false
      hint.textContent=line
      return true
    })
    events.forEach(type=>document.addEventListener(type,hide))
    window.addEventListener('pagehide',hide)
    window.addEventListener('blur',cancelDrag)
  } catch(error) { close(); throw error }
}
