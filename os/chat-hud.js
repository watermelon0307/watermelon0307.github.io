/* WARMTH · 對話浮窗. Operit Chat HUD 1.4.4 (MIT) behaviour adapted to the local event bus.
   The panel never receives prompts, tool arguments/results, model reasoning or cloud friend messages. */
(() => {
  'use strict';
  if (window !== window.top || window.WarmthChatHUD || !window.WarmthOS) return;
  const OS = window.WarmthOS, device = window.YWDevice;
  const key = 'warmth.local.chatHUD.v1';
  const defaults = {enabled:false, autoOpen:true, compact:true, filter:'bound', boundChatId:'',
    maxLines:6, fontSize:12, widthDp:280, summaryEnabled:true, summaryChars:600, android:false, x:-1, y:-1};
  const ranges = {maxLines:[3,20],fontSize:[10,16],widthDp:[180,420],summaryChars:[200,4000],x:[-1,10000],y:[-1,10000]};
  function config(source) {
    const out = {...defaults};
    for (const k of Object.keys(out)) {
      const v = source?.[k];
      if (typeof v === 'boolean' && typeof defaults[k] === 'boolean') out[k] = v;
      if (ranges[k] && Number.isFinite(v)) out[k] = Math.max(ranges[k][0],Math.min(ranges[k][1],Math.round(v)));
    }
    if (source?.filter === 'all') out.filter = 'all';
    if (out.filter==='bound' && typeof source?.boundChatId === 'string' && /^[\w-]{1,128}$/.test(source.boundChatId)) out.boundChatId = source.boundChatId;
    return out;
  }
  let prefs, saved = true;
  try { prefs = config(JSON.parse(localStorage.getItem(key))); } catch { prefs = config(); saved = false; }
  const persist = () => {
    try { localStorage.setItem(key,JSON.stringify(prefs)); saved = true; } catch { saved = false; }
  };
  const words = {connecting:'連接模型中',processing:'思考中',receiving:'回覆中',processing_tool_result:'整理工具結果',
    executing_tool:'使用工具',tool_progress:'工具進度',summarizing:'整理上下文',executing_plan:'執行計畫',
    error:'回覆未完成',completed:'回覆完成',idle:'待機'};
  const names = {ai_life_set_next_wake:'安排下次問候',get_weather:'查天氣',web_search:'搜尋網頁',read_file:'讀取檔案',search_memory:'搜尋記憶',
    remember:'記下重要的事',add_todo:'建立待辦',list_todos:'查看待辦',complete_todo:'完成待辦',
    add_memory:'記下重要的事',set_alarm:'設定鬧鐘',create_todo:'建立待辦',search_web:'搜尋網頁'};
  const label = name => Object.prototype.hasOwnProperty.call(names,name) ? names[name] : (/^[\w.:-]{1,48}$/.test(name) ? String(name).replaceAll('_',' ') : '工具');
  const allowed = () => !window.YWPhoneAgent?.locked && !suspended && window.YWIdn?.isCurrent?.() !== false && !device?.privacy?.paused;
  const android = () => device?.platform === 'android-native';
  const rooms = new Map(), running = new Map();
  let focus = '', visible = false, dismissed = false, version = 0, hideTimer, repaint, unsubscribe;
  let nativeOn = false, nativeFailure = false, nativeLast = '', suspended = false;
  function clean(value) {
    return String(value || '').slice(0,20000)
      .replace(/<(think|thinking|reasoning|tool_call|tool_result)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi,' ')
      .replace(/\[\[(?:think|tool|system)\b[^\n]*/gi,' ')
      .replace(/```[\s\S]*?(?:```|$)/g,'〔程式碼〕').replace(/<[^>\n]*>/g,' ')
      .replace(/!\[[^\]]*\]\([^)]*\)/g,'〔圖片〕').replace(/\[([^\]]*)\]\([^)]*\)/g,'$1')
      .replace(/(?:data:\S+|\{\s*"[^\n]{40,}\})/g,'〔資料〕')
      .replace(/[*_`~]+/g,'').replace(/\s+/g,' ').trim();
  }
  function excerpt(text, limit) {
    const chars = Array.from(text);
    if (chars.length <= limit) return text;
    const head = chars.slice(0,limit).join('');
    const sentences = head.match(/^(?:[^。！？!?]*[。！？!?]){2}/);
    return (sentences?.[0] || head).trimEnd() + '…';
  }
  function lineText(item) {
    const brief = item.brief || (prefs.summaryEnabled && item.role === 'AI' && item.length > prefs.summaryChars);
    return brief ? '摘要 · ' + excerpt(item.text,110) : excerpt(item.text,320);
  }
  function getRoom(id) {
    let room = rooms.get(id);
    if (!room) {
      room = {id, title:'', model:'', lines:[], state:'idle', detail:'', tools:0, serial:0};
      rooms.set(id,room);
      if (rooms.size > 8) {
        for (const [k,v] of rooms) if (v !== room && k !== focus && !busy(v)) { rooms.delete(k); break; }
      }
    }
    return room;
  }
  const busy = room => [...running.values()].some(turn => turn.room === room);
  function put(room,item) {
    const existing = room.lines.findIndex(row => row.id === item.id);
    if (existing >= 0) room.lines[existing] = {...room.lines[existing],...item};
    else room.lines.push(item);
    room.lines = room.lines.slice(-prefs.maxLines);
  }
  let reading;
  function stopRead() {
    const old=reading;
    reading=null;
    old?.ctrl.abort();
  }
  function message(room,m) {
    if (!m?.id || room.id !== m.conversationId) return;
    const denied=m.deletedAt || m.meta?.recalled || m.meta?.hidden ||
      m.sender==='system' || room.members && m.sender!=='user' && !room.members.has(m.sender) ||
      room.seal && !(m.createdAt>room.seal) || !['text','voice','image','sticker'].includes(m.kind);
    const text = denied ? '' : m.kind === 'image' ? '〔圖片〕' : m.kind === 'sticker' ? '〔貼圖〕' : clean(m.content);
    if (!text) {
      room.lines = room.lines.filter(row => row.id !== m.id);
      return;
    }
    put(room,{id:m.id,role:m.sender === 'user' ? '我' : 'AI',text:text.slice(0,4200),length:Array.from(text).length});
  }
  function changed(room,immediate=false) {
    room.serial++;
    if (reading?.room===room) stopRead();
    if (focus===room.id && visible) {
      if (immediate) render();
      else schedule();
    }
  }
  function onEvent(ev) {
    if (!allowed() || !prefs.enabled || !ev) return;
    if (ev.type==='refresh' && ev.scope==='all') {
      reset();
      subscribe();
      return;
    }
    if (ev.type==='messages_moved') {
      const moved=new Set(ev.ids||[]);
      for (const id of [ev.from,ev.to]) {
        const room=rooms.get(id);
        if (!room) continue;
        room.lines=room.lines.filter(row=>!moved.has(row.id));
        changed(room,true);
      }
      return;
    }
    const m = ev.message, scope=ev.type==='refresh' && typeof ev.scope==='string' && ev.scope.startsWith('conversation:');
    const id = ev.conversationId || m?.conversationId || (scope && ev.scope.slice(13));
    const room = rooms.get(id);
    if (!room) return;
    if (ev.type==='channel_removed' || scope || ev.type==='refresh' && ev.scope==='group_members') {
      room.lines=[];
      if (ev.type==='channel_removed') {
        room.title='';room.model='';
        if (focus===id) hide();
      }
      if (ev.scope==='group_members') room.members=new Set();
    } else if (ev.type === 'messages_removed') {
      const ids = new Set(ev.ids || []);
      if (ev.sealAt!=null) room.seal=Number(ev.sealAt)||0;
      room.lines = ids.size && ev.sealAt==null ? room.lines.filter(row => !ids.has(row.id)) : [];
    } else if (ev.type === 'message' || ev.type === 'message_update') {
      if (!m) return;
      // Invalidate an in-flight read even for a row not painted yet.
      if (ev.type==='message' || room.lines.some(row=>row.id===m.id)) message(room,m);
    } else if (ev.type === 'message_preview' && running.get(ev.generation)?.room===room) {
      message(room,{id:ev.id,conversationId:id,kind:'text',sender:ev.sender,content:ev.text,createdAt:Date.now()});
    } else return;
    changed(room,ev.type!=='message' && ev.type!=='message_preview');
  }
  function subscribe() {
    if (prefs.enabled && allowed() && !unsubscribe) unsubscribe = OS.subscribe(onEvent);
  }
  function state() {
    const room = rooms.get(focus);
    const phase = room?.state || 'idle';
    return {prefs:{...prefs},saved,visible:!!(visible && allowed() && prefs.enabled && !suspended),
      dismissed, listening:!!unsubscribe, android:android(), nativeFailure, active:running.size, tools:room?.tools || 0,
      busy:!!room && busy(room), state:phase, status:words[phase] + (room?.detail || ''),
      model:room?.model || '',title:room?.title || '',id:room?.id || '',count:room?.lines.length || 0};
  }
  function render() {
    clearTimeout(repaint); repaint = null;
    const s = state();
    const rows = s.visible && !prefs.compact ? (rooms.get(focus)?.lines || []).map(l=>({id:l.id,role:l.role,text:lineText(l)})) : [];
    window.WarmthChatHUDView?.paint(s,rows);
    if (!android()) return;
    const external = s.visible && prefs.android && device.privacy.enabled('overlay') && (s.busy || s.state !== 'idle');
    if (!external && !nativeOn) return;
    const payload = external ? {status:s.status, title:s.title, width:prefs.widthDp, font:prefs.fontSize,
      text:rows.map(l=>l.role+'  '+l.text).join('\n'), active:s.busy, ttl:Math.max(1,(expiry || Date.now()+5000)-Date.now())} : {hide:true};
    const sig = JSON.stringify(payload);
    if (nativeLast === sig) return;
    nativeLast = sig; nativeOn = external;
    device.call(external ? 'overlay.hud' : 'overlay.hudHide',payload).then(r=>{
      if (nativeLast === sig) {
        nativeFailure = external && !r?.ok;
        if (nativeFailure) nativeLast='';
      }
    }).catch(()=>{if (nativeLast===sig) {nativeFailure=true; nativeLast='';}});
  }
  function schedule() {
    if (!repaint) repaint = setTimeout(render,80);
  }
  let expiry = 0;
  function stopHide() { clearTimeout(hideTimer); expiry=0; }
  function autoHide() {
    stopHide();
    expiry = Date.now()+5000;
    hideTimer = setTimeout(()=>{
      if (busy(rooms.get(focus))) return;
      const next = [...running.values()].at(-1);
      if (next) focus=next.room.id;
      else visible=false;
      render();
    },5000);
  }
  function reset() {
    version++; stopRead(); stopHide();
    for (const t of running.values()) clearTimeout(t.timeout);
    running.clear(); rooms.clear(); focus=''; visible=false; dismissed=false;
    unsubscribe?.(); unsubscribe=null;
    render();
  }
  function configure(patch) {
    const old = prefs;
    prefs=config({...old,...patch}); persist();
    if (prefs.maxLines!==old.maxLines) stopRead();
    if (!prefs.enabled || prefs.filter !== old.filter || prefs.boundChatId !== old.boundChatId) reset();
    for (const room of rooms.values()) room.lines=room.lines.slice(-prefs.maxLines);
    if (prefs.enabled && !focus && prefs.filter==='bound' && prefs.boundChatId) { focus=prefs.boundChatId; getRoom(focus); }
    subscribe(); render();
    return state();
  }
  function show() {
    if (!allowed()) return false;
    if (!prefs.enabled) configure({enabled:true});
    stopHide(); dismissed=false; visible=true;
    if (!focus && prefs.boundChatId) { focus=prefs.boundChatId; getRoom(focus); }
    render(); return true;
  }
  function hide() { version++; stopRead(); stopHide(); visible=false; dismissed=true; render(); }
  // Generation-specific closures prevent a stale stream from ending another turn.
  function begin({id,type,title,model,generation,user,members,seal=0}) {
    if (!prefs.enabled || !allowed() || !id || !generation || running.has(generation) || !['direct','group'].includes(type)) return;
    if (prefs.filter === 'bound') {
      if (!prefs.boundChatId) { prefs.boundChatId=id; persist(); }
      if (prefs.boundChatId !== id) return;
    }
    stopRead();
    const room = getRoom(id);
    if (Array.isArray(members)) {
      if ((room.seal||0)!==seal || room.members &&
          (members.length!==room.members.size || members.some(m=>!room.members.has(m)))) room.lines=[];
      room.members=new Set(members);
      room.seal=seal;
    }
    if (user && !room.lines.some(l=>l.id===user.id)) message(room,user);
    room.title = clean(title).slice(0,44);
    room.model = typeof model==='string' && /^[\w ./:+-]{1,64}$/.test(model) && !/^(sk-|https?:)/i.test(model) ? model : '';
    room.serial++;
    const turn = {room,stage:'processing',detail:'',tool:null};
    running.set(generation,turn);
    focus=id; stopHide();
    if (!dismissed && prefs.autoOpen) visible=true;
    function update(stage,detail='') {
      if (running.get(generation)!==turn || !Object.prototype.hasOwnProperty.call(words,stage)) return;
      turn.stage=stage; turn.detail=detail;
      if (stage==='completed' || stage==='error' || stage==='idle') {
        clearTimeout(turn.timeout); running.delete(generation);
      }
      const recent = [...running.values()].reverse().find(t=>t.room===room);
      room.state=recent?.stage || stage; room.detail=recent?.detail ?? detail;
      if (focus!==id) return;
      if (!recent) {
        if (running.size) focus=[...running.values()].at(-1).room.id;
        else autoHide();
      }
      schedule();
    }
    function start(name,position=0,total=0) {
      if (running.get(generation)!==turn) return;
      const tool = turn.tool={id:'step-'+generation+'-'+(++room.tools),name:label(name),position,total};
      if (total>1 && position===0) {
        update('executing_plan');
        put(room,{id:tool.id+'-plan',role:'步驟',text:'執行計畫 · '+total+' 項工具'});
      }
      put(room,{id:tool.id,role:'工具',text:tool.name+' …'});
      update('executing_tool',' · '+tool.name);
    }
    function result(name,failed) {
      if (running.get(generation)!==turn) return;
      if (!turn.tool) start(name);
      const tool=turn.tool; turn.tool=null;
      const fraction=tool.total>1 ? ' · '+(tool.position+1)+'/'+tool.total : '';
      put(room,{id:tool.id,role:'工具',text:tool.name+(failed?' · 失敗':' · 完成')+fraction});
      if (fraction && tool.position+1<tool.total) update('tool_progress',fraction);
      else update('processing_tool_result');
    }
    turn.timeout=setTimeout(()=>update('error'),10*60*1000);
    update('processing');
    let streaming=false;
    return {update, start, result, receive() {
      if (!streaming || turn.stage!=='receiving') { streaming=true; update('receiving'); }
    }};
  }
  // A single local projection replaces the inbox join and the unfiltered
  // page. Concurrent taps share the read. Only the original view may paint.
  function sync() {
    const room=rooms.get(focus);
    if (!prefs.enabled || !allowed() || !room || busy(room) || !window.__yuwenLocal) return Promise.resolve(false);
    if (reading?.room===room) return reading.promise;
    stopRead();
    const task=reading={room,ctrl:new AbortController()};
    task.promise=readRecent(task).finally(()=>{if(reading===task) reading=null;});
    return task.promise;
  }
  async function readRecent(task) {
    const {room,ctrl}=task, {id,serial}=room, revision=++version;
    const db=window.YWVecMemApp?.db, raw=db?.raw, stamp=raw?.watchRoom?.(id);
    try {
      const path='/api/conversations/'+encodeURIComponent(id)+'/hud?limit='+prefs.maxLines;
      const response=await OS.fetch(path,{signal:ctrl.signal});
      if (!response.ok || ctrl.signal.aborted) return false;
      const data=await response.json();
      if (ctrl.signal.aborted || revision!==version || !allowed() || focus!==id || room.serial!==serial ||
          rooms.get(id)!==room || window.YWVecMemApp?.db!==db || db?.raw!==raw ||
          stamp!==raw?.watchRoom?.(id) ||
          data?.id!==id || !Array.isArray(data.members) || !Array.isArray(data.lines)) return false;
      room.members=new Set(data.members);
      room.lines=[]; room.seal=data.seal; room.title=clean(data.title).slice(0,44);
      for (const m of data.lines) message(room,{...m,conversationId:id});
      return show();
    } catch { return false; }
  }
  function digest() {
    const row=rooms.get(focus)?.lines.slice().reverse().find(l=>l.role==='AI' && l.length>200);
    if (!row || !allowed()) return false;
    row.brief=true;
    configure({compact:false}); return show();
  }
  function bind(id,title) {
    if (!/^[\w-]{1,128}$/.test(id)) return;
    configure({filter:'bound',boundChatId:id});
    if (prefs.enabled) {focus=id;getRoom(id).title=clean(title).slice(0,44);render();}
  }
  window.WarmthChatHUD = Object.freeze({begin,configure,show,hide,sync,cancelRead:stopRead,digest,bind,status:state,repaint:render,
    settings:target=>window.WarmthChatHUDView?.open(target)});
  device?.on?.('privacy',()=>{if (!allowed()) reset(); else {subscribe();render();}});
  device?.on?.('caps',()=>{ if (android() && prefs.android && visible) { nativeLast=''; render(); } });
  device?.on?.('overlay',e=>{if(e?.action==='hud-close') hide();});
  function suspend() { suspended=true; reset(); window.WarmthChatHUDView?.close(); }
  function checkOwner() { if (window.YWIdn?.isCurrent?.() === false) suspend(); }
  window.addEventListener('yw-phone-change',()=>{
    if (window.YWPhoneAgent?.locked) { reset(); window.WarmthChatHUDView?.close(); }
    else subscribe();
  });
  document.addEventListener('yowen:logout',suspend);
  document.addEventListener('yowen:authenticated',checkOwner);
  window.addEventListener('storage',checkOwner);
  window.addEventListener('pagehide',suspend);
  window.addEventListener('pageshow',()=>{suspended=false;subscribe();});
  if (prefs.enabled && prefs.filter==='bound' && prefs.boundChatId && allowed()) {focus=prefs.boundChatId; getRoom(focus);}
  subscribe();
})();
