/* 待辦的共用邏輯（window.YWTodoCore，2026-12-17）
   設定 › 待辦與行事曆（os/Settings.dc.html）和工作空間（os/Workspace.html）用同一份：讀寫 /api/todos、時間怎麼寫、
   「TA（名字）幫你加的」怎麼寫、TA 的名字怎麼查。畫面各自畫，資料和說法只有這一份，不另外存第二份待辦。
     YWTodoCore.list(W)                    → Promise<待辦陣列>（GET /api/todos 的 todos）
     YWTodoCore.add(W, {title, due})       → POST /api/todos（due 是 ISO 字串，可省略）
     YWTodoCore.setDone(W, id, done, revision) → PUT /api/todos/:id，第一次勾選後由後端核對回應同意
     YWTodoCore.remove(W, id, revision)    → DELETE /api/todos/:id（畫面要先問過）
     YWTodoCore.names(W, list, names)      → Promise<{角色 id: 名字}>：list 裡 TA 加的待辦還不知道名字的，讀一次 /api/characters；
                                              角色刪掉了就記成 ''（畫面只寫「TA」）
     YWTodoCore.byText(t, names)           → ''（你自己記的）｜'TA（名字）幫你加的'｜'TA 幫你加的'
     YWTodoCore.whenText(ms, now)          → 今天 15:00｜明天 09:00｜昨天 08:00｜12/20（六）10:00（跨年加年份）
     YWTodoCore.late(t, now)               → 有到期時間、還沒做、已經過了 */
(function () {
  'use strict';
  if (window.YWTodoCore) return;
  var enc = encodeURIComponent;
  function p2(x) { return (x < 10 ? '0' : '') + x; }
  function whenText(ms, now) {
    var d = new Date(ms), n = new Date(now == null ? Date.now() : now), hm = p2(d.getHours()) + ':' + p2(d.getMinutes());
    var day = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5);
    if (day === 0) return '今天 ' + hm;
    if (day === 1) return '明天 ' + hm;
    if (day === -1) return '昨天 ' + hm;
    return (d.getFullYear() !== n.getFullYear() ? d.getFullYear() + '/' : '') + (d.getMonth() + 1) + '/' + d.getDate() + '（' + '日一二三四五六'[d.getDay()] + '）' + hm;
  }
  function byOf(t) { return t && t.createdBy && t.createdBy !== 'user' ? String(t.createdBy) : ''; }
  function byText(t, names) {
    var by = byOf(t);
    if (!by) return '';
    var nm = names && Object.prototype.hasOwnProperty.call(names, by) ? names[by] : '';
    return nm ? 'TA（' + nm + '）幫你加的' : 'TA 幫你加的';
  }
  function late(t, now) { return !!(t && t.dueAt && t.doneAt == null && t.dueAt < (now == null ? Date.now() : now)); }
  function list(W) {
    return W.api('/api/todos').then(function (r) {
      if(!Array.isArray(r?.todos))throw Error('待辦清單沒有完整載入。');
      return r.todos;
    });
  }
  async function query(W,options,signal){
    const result=await W.api('/api/todos/query',{method:'POST',body:options,signal});
    if(!Array.isArray(result?.todos) || (options.view!=='record' &&
       !['open','done','openPage','donePage','openTotal','size'].every(k=>Number.isSafeInteger(result[k]))))
      throw Error('待辦查詢沒有完整載入。');
    return result;
  }
  // An unconfirmed save can be retried without creating a second task.
  // No task text is stored in URL, localStorage or sessionStorage.
  const saving=new WeakMap();
  function add(W, o) {
    var title = String((o && o.title) || '').trim();
    if (!title) return Promise.reject(new Error('待辦沒有內容'));
    const due=o.due??undefined,note=o.note,noteCopy=o.noteCopy===true,minutes=noteCopy?o.meetingMinutes:null,
      key=JSON.stringify([W.draftOwner?.(),title,note,due,noteCopy,minutes]);
    let op=saving.get(W);
    if(!op || op.key!==key){
      const bytes=crypto.getRandomValues(new Uint8Array(16));
      op={key,id:Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('')};
      saving.set(W,op);
    }
    if(op.pending)return op.pending;
    op.pending=W.api('/api/todos',{method:'POST',body:{title,note,due,operationId:op.id,...(noteCopy?{noteCopy:true}:{}),...(minutes?{meetingMinutes:minutes}:{})}}).then(row=>{
      if(!row?.id || !row?.revision)throw Error('尚未收到完整的待辦資料。');
      if(saving.get(W)===op)saving.delete(W);
      return row;
    }).catch(err=>{
      if(err.status>=400 && err.status<500 && saving.get(W)===op)saving.delete(W);
      op.pending=null;
      throw err;
    });
    return op.pending;
  }
  function localMinute(ms){
    if(ms==null)return '';
    const d=new Date(ms);
    return String(d.getFullYear()).padStart(4,'0')+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate())+'T'+p2(d.getHours())+':'+p2(d.getMinutes());
  }
  function dueTime(value,previous){
    if(!value)return null;
    // Keep seconds, milliseconds and ambiguous DST offsets on note-only edits.
    if(previous!=null && localMinute(previous)===value)return previous;
    const ms=new Date(value).getTime();
    if(!Number.isSafeInteger(ms)||ms<=0||ms>=Date.UTC(10000,0,1)||localMinute(ms)!==value)
      throw Error('這個當地時間不存在或超出範圍，請重新選擇。');
    return ms;
  }
  const loadingSheets = new WeakSet();
  async function browseCalendar(W,scope,button,refresh){
    if(!W?.live||!W.isCurrentProfile()||loadingSheets.has(W)||document.querySelector('.yw-td-editor'))return;
    const owner=W.draftOwner(),label=button.textContent;
    let visible=true;
    const off=W.onVisibility(show=>{if(!show)visible=false;});
    const current=()=>visible&&W.isCurrentProfile()&&owner===W.draftOwner()&&button.isConnected;
    loadingSheets.add(W);
    button.setAttribute('aria-busy','true');
    button.textContent=window.WarmthI18n.t('agenda.loading');
    try{
      const {openAgenda}=await import('./agenda-browser.mjs');
      if(current())openAgenda(W,scope,refresh);
    }catch{
      if(current())W.toast(window.WarmthI18n.t('agenda.retry'));
    }finally{
      off();
      loadingSheets.delete(W);
      button.removeAttribute('aria-busy');
      button.textContent=label;
    }
  }
  async function exportCalendar(W,scope,button,editor){
    if(!W?.live || !W.isCurrentProfile() || loadingSheets.has(W))return;
    const owner=W.draftOwner(),oldLabel=button.textContent;
    const current=()=>W.isCurrentProfile() && owner===W.draftOwner() && button.isConnected && (!editor || editor.open);
    loadingSheets.add(W);
    button.setAttribute('aria-busy','true');
    button.textContent='準備中…';
    try{
      const {openCalendarSheet}=await import('./agenda-sheet.mjs');
      if(current())openCalendarSheet(W,scope,editor);
    }catch{
      if(current())W.toast('無法載入匯出功能，請確認已更新餘溫後再試。');
    }finally{
      loadingSheets.delete(W);
      button.removeAttribute('aria-busy');
      button.textContent=oldLabel;
    }
  }
  function edit(W,task,refresh){
    if(!W?.live || !task?.revision || W.isCurrentProfile?.()===false || document.querySelector('.yw-td-editor'))return;
    const owner=W.draftOwner(),dialog=W.ui.dialog('編輯待辦','yw-td-editor');
    let original=task,busy=false,closed=false,invalid=false,off;
    const current=()=>!closed && W.isCurrentProfile() && W.draftOwner()===owner;
    function node(parent,tag,txt,cls){
      const el=document.createElement(tag);
      if(cls)el.className=cls;
      if(txt)el.textContent=txt;
      parent.append(el);
      return el;
    }
    function button(parent,label,action,cls){
      const b=node(parent,'button',label,cls);
      b.type='button';
      b.onclick=action;
      return b;
    }
    function field(label,type,limit){
      const box=node(form,'label',label);
      const el=node(box,type==='textarea'?'textarea':'input');
      if(type!=='textarea')el.type=type;
      if(limit)el.maxLength=limit;
      el.autocomplete='off';
      el.setAttribute('aria-label',label);
      return el;
    }
    const form=node(dialog,'form');
    form.noValidate=true;
    node(form,'h2','編輯待辦');
    const fromNote=String(original.id).startsWith('td_note_');
    const title=field('標題','text',120);
    title.required=true;
    const note=field('備註','textarea',500);
    note.rows=3;
    const due=field('到期時間（本機時區）','datetime-local');
    const clearWarning=()=>{if(!busy&&!invalid)status.textContent='';};
    form.addEventListener('input',clearWarning);
    const controls=node(form,'div',null,'td-controls');
    button(controls,'改到明天',()=>{
      clearWarning();
      const now=new Date(),date=new Date(now);
      date.setDate(now.getDate()+1);
      due.value=localMinute(date).slice(0,10)+'T'+(due.value.slice(11,16)||'09:00');
    });
    button(controls,'清除時間',()=>{due.value='';clearWarning();});
    const download=button(controls,'匯出 .ics',()=>{
      if(!current())return finish();
      if(busy || invalid || original.doneAt!=null || !original.dueAt)return;
      if(title.value!==original.title || note.value!==(original.note||'') || !due.validity.valid || due.value!==localMinute(original.dueAt)){
        status.textContent='請先儲存變更，再開啟這件待辦匯出。';
        return;
      }
      exportCalendar(W,{task:original.id,revision:original.revision},download,dialog);
    },'td-export');
    const info=node(form,'p',null,'td-info');
    const status=node(form,'p',null,'td-status');
    status.setAttribute('role','status');
    const recover=node(form,'div',null,'td-controls');
    const latest=button(recover,'載入新版',loadLatest);
    button(recover,'另存一份',()=>save(true));
    const footer=node(form,'div',null,'td-actions');
    button(footer,'取消',cancel);
    const submit=node(footer,'button','儲存','td-primary');
    submit.type='submit';
    form.onsubmit=ev=>{ev.preventDefault();save(false);};
    function fill(row){
      original=row;
      title.value=row.title;
      note.value=row.note||'';
      due.value=localMinute(row.dueAt);
      download.hidden=row.doneAt!=null || !row.dueAt;
      info.textContent=(row.doneAt!=null?'已完成。':'')+(row.meetingMinutes?'揪團行程，長度 '+row.meetingMinutes+' 分鐘。修改只影響個人副本，不會分享給角色或行事曆訂閱。':fromNote?'個人待辦。修改不會更動原稿，也不會分享給角色或行事曆訂閱。':'有時間的待辦會顯示在餘溫行事曆。');
      recover.hidden=true;
      invalid=false;
      status.textContent='';
    }
    function lock(on,message){
      busy=on;
      form.setAttribute('aria-busy',String(on));
      for(const el of form.elements)el.disabled=on;
      submit.disabled=on||invalid;
      download.disabled=on||invalid;
      if(message!==undefined)status.textContent=message;
    }
    function finish(){
      if(closed)return;
      closed=true;
      off?.();
      window.removeEventListener('pagehide',finish);
      title.value=note.value=due.value='';
      if(dialog.open)dialog.close();
      dialog.remove();
    }
    function cancel(){
      if(busy)return;
      const dirty=title.value!==original.title || note.value!==(original.note||'') || due.value!==localMinute(original.dueAt);
      if(!dirty||!current()||window.confirm('放棄這次還沒儲存的修改？'))finish();
    }
    function conflict(missing){
      invalid=true;
      status.textContent=missing?'原待辦已刪除。草稿留在這裡，可另存為新待辦。':'原待辦已更新。請載入新版，或把這份草稿另存為新待辦。';
      recover.hidden=false;
      latest.hidden=missing;
      requestAnimationFrame(()=>{if(current()&&invalid)footer.scrollIntoView({block:'nearest'});});
    }
    async function loadLatest(){
      if(busy || !window.confirm('載入最新內容會取代這份草稿，確定繼續？'))return;
      if(!current())return finish();
      lock(true,'正在核對…');
      try{
        const row=(await query(W,{view:'record',id:original.id})).todos.find(t=>t.id===original.id);
        if(!current())return finish();
        if(row?.revision)fill(row);
        else conflict(true);
      }catch{status.textContent='目前讀不到新版，草稿仍保留在這裡。';}
      finally{if(current())lock(false);}
    }
    async function save(copy){
      if(busy || (!copy && invalid))return;
      if(!current())return finish();
      const name=title.value.trim();
      if(!name || name.length>120 || note.value.length>500){
        status.textContent='請填寫標題，最多 120 字。備註最多 500 字。';
        (note.value.length>500?note:title).focus();
        return;
      }
      let at;
      try{
        if(!due.validity.valid)throw Error('請完整填寫日期與時間，或選擇「清除時間」。');
        at=dueTime(due.value,original.dueAt);
      }catch(err){status.textContent=err.message;due.focus();return;}
      if(copy && !window.confirm(fromNote?'另存為一件不分享給角色的新待辦？':'另存成一件由你新增、尚未完成的待辦？如果已開啟待辦分享，能使用待辦工具的角色將可查看新標題與時間。'))return;
      if(!current())return finish();
      const fields={title:name,note:note.value,due:at};
      lock(true,'正在儲存…');
      let saved;
      try{
        saved=copy?await add(W,{...fields,noteCopy:fromNote,meetingMinutes:original.meetingMinutes}):await W.api('/api/todos/'+enc(original.id),{
          method:'PUT',body:{...fields,revision:original.revision}
        });
        if(!saved?.revision || !saved.id || !copy && saved.id!==original.id)throw Error();
      }catch(err){
        if(!current())return finish();
        if(!copy && [404,409].includes(err.status))conflict(err.status===404);
        else status.textContent=err.status===400?err.message:'尚未確認儲存，請核對清單後再試。';
        lock(false);
        return;
      }
      if(!current())return finish();
      finish();
      W.toast?.(copy?'已另存一件待辦':'待辦已儲存');
      refresh?.();
    }
    dialog.addEventListener('cancel',e=>{e.preventDefault();cancel();});
    dialog.addEventListener('close',finish,{once:true});
    window.addEventListener('pagehide',finish,{once:true});
    off=W.onOwnerChange(finish);
    if(!current()){off?.();return;}
    fill(original);
    document.body.append(dialog);
    dialog.showModal();
  }
  function setDone(W, id, done, revision) {
    return W.api('/api/todos/' + enc(id), { method: 'PUT', body: { done: !!done, revision } });
  }
  function remove(W, id, revision) {
    return W.api('/api/todos/' + enc(id), { method: 'DELETE', body: {revision} });
  }
  function names(W, todos, known) {
    var out = Object.assign({}, known || {}), need = (todos || []).some(function (t) { var b = byOf(t); return b && !Object.prototype.hasOwnProperty.call(out, b); });
    if (!need) return Promise.resolve(out);
    return W.api('/api/characters').then(function (cs) {
      (Array.isArray(cs) ? cs : []).forEach(function (c) { if (c && c.id) out[c.id] = String(c.name || ''); });
    }, function () { /* 名字讀不到就寫 TA */ }).then(function () {
      (todos || []).forEach(function (t) { var b = byOf(t); if (b && !Object.prototype.hasOwnProperty.call(out, b)) out[b] = ''; });
      return out;
    });
  }
  // 行事曆的可見狀態由兩個入口共用。只聽日程異動與最近一次時間邊界，不用輪詢。
  function agenda(W, load, invalidate) {
    var timer = null, timerAt = 0, visible = true, pending = false, dead = false;
    var owner = W && W.draftOwner && W.draftOwner(), off = [];
    function current() {
      return !dead && W && W.live && (!W.isCurrentProfile || W.isCurrentProfile() !== false) &&
        (!W.draftOwner || owner === W.draftOwner());
    }
    function clear() { clearTimeout(timer); timer = null; }
    function stop() {
      if (dead) return;
      dead = true; clear();
      off.splice(0).forEach(function (fn) { if (typeof fn === 'function') fn(); });
    }
    function wake() {
      clear();
      if (!current() || !visible) return;
      if (pending || (timerAt && timerAt <= Date.now())) {
        timer = setTimeout(function () {
          if (!current() || !visible) return;
          pending = false; timerAt = 0;
          load();
        }, 70);
      } else if (timerAt) {
        timer = setTimeout(wake, Math.min(2147483000, Math.max(1, timerAt - Date.now())));
      }
    }
    function begin() { clear(); pending = false; timerAt = 0; }
    function update(items, now) {
      if (!current() || pending) return;
      var base = Number.isFinite(now) ? now : Date.now(), next = new Date(base);
      next.setHours(24, 0, 0, 0);
      var at = next.getTime();
      items.forEach(function (it) {
        if (it.src !== 'event') return;
        var start = it.event && it.event.continued ? it.event.startsAt : it.at;
        if (start > base && start < at) at = start;
        if (it.end > base && it.end < at) at = it.end;
      });
      timerAt = Date.now() + Math.max(1, at - base);
      wake();
    }
    if (W && W.live) {
      if (W.on) off.push(W.on(function (ev) {
        if (!current() || !ev || ev.type !== 'refresh' || ev.scope !== 'life:calendar') return;
        if (!pending) invalidate();
        pending = true; wake();
      }));
      if (W.onVisibility) off.push(W.onVisibility(function (show) { visible = !!show; wake(); }));
      if (W.onOwnerChange) off.push(W.onOwnerChange(stop));
    }
    return { begin: begin, update: update, stop: stop };
  }
  const eventLookups=new WeakSet();
  function canEditEvent(it){
    return it?.src==='todo' && it.editable===true && typeof it.ref?.todo==='string'
      && it.id==='todo:'+it.ref.todo;
  }
  async function editEvent(W,it,refresh,trigger){
    if(!canEditEvent(it)||!W?.live||!W.isCurrentProfile()||eventLookups.has(W))return;
    const owner=W.draftOwner();
    const current=()=>W.isCurrentProfile() && W.draftOwner()===owner;
    eventLookups.add(W);
    trigger?.setAttribute('aria-busy','true');
    try{
      // A calendar item is a projection. Re-read the saved record even
      // when it falls outside the current task page or the first eight.
      const {todos}=await query(W,{view:'record',id:it.ref.todo});
      if(!current())return;
      const task=todos.find(t=>t.id===it.ref.todo);
      if(!task?.revision){
        W.toast('這件待辦已移除。');
        refresh();
        return;
      }
      edit(W,task,refresh);
    }catch{
      if(current())W.toast('目前讀不到待辦，請再試一次。');
    }finally{
      eventLookups.delete(W);
      trigger?.removeAttribute('aria-busy');
    }
  }
  function eventText(it) {
    var evt = it.event || {}, ref = it.ref || {};
    var name = evt.origin === 'world' ? '世界事件' : evt.origin === 'link' ? '好友約定' : ref.conv ? '群聊' : ref.book ? '讀書會' : ref.community ? '社團活動' : 'ANGEL.NET';
    var state = { upcoming: '尚未開始', running: '進行中', started: '已開始', finished: '已結束' }[evt.phase];
    var end = it.end && new Date(it.end);
    var until = end ? '至 ' + (new Date(it.at).toDateString() !== end.toDateString() ? '隔日 ' : '') + p2(end.getHours()) + ':' + p2(end.getMinutes()) : '';
    return [name, evt.continued ? '跨日延續' : '', ref.book && it.done ? '' : state, until, String(it.note || '').slice(0, 80)].filter(Boolean).join(' · ');
  }
  function eventLink(it) {
    if (!it || it.src !== 'event' || !it.ref) return null;
    var r = it.ref;
    if (it.event && it.event.origin === 'link') return r.room && r.linkEvent ? { link: r.linkEvent, room: r.room } : null;
    if (it.event && it.event.origin === 'world' && r.event) return { world: r.event };
    if (r.community && r.book) return { community: r.community, book: r.book, chapter: r.chapter };
    if (r.community && r.event) return { community: r.community, event: r.event };
    if (r.post) return { post: r.post };
    return null;
  }
  function openEvent(W, it) {
    var target = eventLink(it);
    if (!target || !W || !W.live || !W.go || !W.draftOwner || (W.isCurrentProfile && !W.isCurrentProfile())) return;
    if (target.link) { W.go('Mini.html#room=' + encodeURIComponent(target.room) + '&app=calendar&item=' + encodeURIComponent(target.link)); return; }   // 真人好友的共同日程
    try {
      var owner = W.draftOwner();
      if (typeof owner !== 'string') throw new Error('no owner');
      sessionStorage.setItem('an:open', JSON.stringify(Object.assign(target, { owner: owner, t: Date.now() })));
    } catch (e) { if (W.toast) W.toast('無法開啟這個連結，請從 ANGEL.NET 查看活動'); return; }
    W.go('Angel.html');
  }
  window.YWTodoCore = { edit, browseCalendar, exportCalendar, canEditEvent, editEvent, query, dueTime, localMinute, agenda: agenda, eventText: eventText, eventLink: eventLink, openEvent: openEvent, list: list, add: add, setDone: setDone, remove: remove, names: names, byText: byText, byOf: byOf, whenText: whenText, late: late };
})();
