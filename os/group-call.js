/* 群通話（WARMTH OS）：開始前的說明、視訊格子、收音、念台詞、插話、導演面板。
   - 不碰一對一通話的 yw-call-monitor.js。收音用外殼的 YWSTT（iPhone 的音訊模式由它處理），角色的聲音用 YWVoiceOut.speak，
     沒有雲端聲音的角色退回這台裝置的系統朗讀——和一對一通話、圓桌會議同一套。
   - 你說的話和 TA 們的台詞都是群聊裡的訊息（meta.gcall＝這通電話）。誰說、說幾句由後端照群組原本的規矩決定（os/group-call.mjs）。
   - 使用者的鏡頭只接到這一頁的 <video>：沒有截圖、沒有錄影、沒有任何請求帶著畫面。
   - 看不到這一頁（返回、縮小、鎖屏、被別的畫面蓋住）就全部停下來；回來要自己按「回到通話」，不會自己打開麥克風。 */
(function () {
  'use strict';
  const W = window.WOS, view = document.getElementById('gc-view');
  let TOP = window;
  try { if (window.top.location.origin === location.origin) TOP = window.top; } catch { /* 不同來源就用自己這一頁 */ }
  if (!W || !W.api) { view.innerHTML = '<p class="gc-empty">請從 WARMTH OS 的群聊打開。</p>'; return; }

  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const T = (k, zh) => window.WarmthI18n?.t('gcall.' + k, zh) || zh;
  const OPEN = 'warmth.gcall.open', PREF = 'warmth.gcall.prefs', WANT = 'warmth.gcall.conv';
  const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
  const write = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; /* 空間滿了：這通照常，只是當掉後找不回來 */ } };
  const off = k => { try { return localStorage.getItem(k) === 'off'; } catch { return false; } };
  const post = (path, body) => W.api('/api/conversations/' + encodeURIComponent(G.id) + path, { method: 'POST', body });
  const uid = p => p + (crypto.randomUUID ? crypto.randomUUID().replaceAll('-', '') : Date.now().toString(36) + Math.random().toString(36).slice(2, 12));
  const clock = ms => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600); return (h ? h + ':' : '') + String(Math.floor(s % 3600 / 60)).padStart(h ? 2 : 1, '0') + ':' + String(s % 60).padStart(2, '0'); };
  const ICON = {
    back: 'M14.5 5.5 8 12l6.5 6.5', down: 'M5.5 9 12 15.5 18.5 9', mic: 'M12 14.5a3 3 0 0 0 3-3V7a3 3 0 0 0-6 0v4.5a3 3 0 0 0 3 3zM6 11.5a6 6 0 0 0 12 0M12 17.5V21',
    micoff: 'M9 9v2.5a3 3 0 0 0 4.6 2.5M15 10.5V7a3 3 0 0 0-5.7-1.3M6 11.5a6 6 0 0 0 9.3 5M18 11.5c0 .8-.2 1.6-.5 2.3M12 17.5V21M4 4l16 16',
    cam: 'M4 7.5h10.5v9H4zM14.5 11l5-3v8l-5-3', camoff: 'M4 7.5h2.5M10 7.5h4.5V12M14.5 14.8v1.7H4v-9M14.5 11l5-3v8l-2.5-1.5M3.5 3.5l17 17',
    vol: 'M4.5 9.5v5H8l4.5 4v-13L8 9.5zM16 9a4.5 4.5 0 0 1 0 6M18.6 6.5a8 8 0 0 1 0 11', mute: 'M4.5 9.5v5H8l4.5 4v-13L8 9.5zM16 9.8l4.4 4.4M20.4 9.8 16 14.2',
    keys: 'M3.5 6.5h17v11h-17zM7 10h.01M10.3 10h.01M13.6 10h.01M17 10h.01M7.5 14h9', dir: 'M4 9.5h16v9.5H4zM4 9.5 5.2 5l15.2-1.2.4 3.4M8.6 4.8l1.8 4.4M13.6 4.4l1.8 4.6',
    end: 'M3.5 14.6c4.8-4.7 12.2-4.7 17 0l-2.3 2.6-3.4-1.6v-2.4c-1.8-.6-3.8-.6-5.6 0v2.4l-3.4 1.6z', send: 'M5 12h13M12.5 6l6 6-6 6', call: 'M7.2 4.2h2.6l1.5 4-2 1.5a10.5 10.5 0 0 0 5 5l1.5-2 4 1.5v2.6a2 2 0 0 1-2.2 2A15.6 15.6 0 0 1 5.2 6.4a2 2 0 0 1 2-2.2z',
    next: 'M7 5.5v13l10-6.5z', up: 'M12 18.5V6M6.5 11.5 12 6l5.5 5.5', dn: 'M12 5.5V18M6.5 12.5 12 18l5.5-5.5', hush: 'M8 9v6M12 9v6M16 9v6', lock: 'M6.5 11h11v8.5h-11zM9 11V8a3 3 0 0 1 6 0v3', list: 'M5 7h14M5 12h14M5 17h8'
  };
  const ico = k => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}"/></svg>`;

  let G = null, chars = {}, art = {}, me = { name: '我', avatar: '' }, own = false, mock = false, rules = null, turns = null, STATE = 'loading';
  const pref = { max: 2, auto: 1, first: 'me', sound: true, camera: true, video: false, ...(read(PREF) || {}) };
  /** C＝正在進行的這一通。phase：live 通話中／held 暫停（看不到畫面）／over 已掛斷 */
  let C = null, toastT = 0, retired = false, parked = false;
  const TAB = uid('t');

  function toast(t) { const el = $('#gc-toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 3400); }
  const cfg = () => G?.settings || {};
  const has = (k, id) => Array.isArray(cfg()[k]) && cfg()[k].includes(id);
  const nameOf = id => cfg().nicknames?.[id] || chars[id]?.name || '離開的成員';
  const members = () => (G?.members || []).filter(id => chars[id]?.available);
  const speakers = () => members().filter(id => !has('muted', id));
  const private_ = () => {
    try { return cfg().quiet === true || cfg().noRecall === true || TOP.WarmthCallContext?.memoryPreference?.().on!==true; }
    catch { return true; }
  };
  const face = (id, cls = '') => { const c = id === 'user' ? me : chars[id]; return `<span class="gc-face ${cls}">${c?.avatar ? `<img src="${esc(c.avatar)}" alt="">` : esc([...String(c?.name || '？')][0])}</span>`; };
  const mode = () => turns ? turns.strategy(cfg(), own ? { ywSrc: { official: false } } : { ywSrc: { official: true } }).mode : 'shared';
  const usage = () => rules.cost(mode(), Math.min(pref.max, Math.max(1, speakers().length)));
  const heading = () => T(C?.video ? 'video' : 'voice', C?.video ? '群視訊通話' : '群語音通話');

  // ---------- 讀資料 ----------
  let visible=false, loading=null;
  function cancelRead() {
    const previous=loading;
    loading=null;
    previous?.abort();
  }
  function target() {
    try { return sessionStorage.getItem(WANT) || read(OPEN)?.conv || ''; }
    catch { return read(OPEN)?.conv || ''; }
  }
  async function roster(want,signal) {
    if (!want) return {};
    if (TOP.__yuwenLocal?.groupCallLobby===1)
      return W.api('/api/conversations/'+encodeURIComponent(want)+'?view=call-lobby',{signal});
    // A cached call page can still be running in an earlier desktop. Use
    // its existing reads only if that host lacks the narrow view.
    const [list,convs]=await Promise.all([
      W.api('/api/characters?view=group',{signal}),W.api('/api/conversations',{signal})
    ]);
    const room=(convs || []).find(c=>c.type==='group' && c.id===want);
    if (!room) return {};
    const people=(list || []).filter(c=>c.available && room.members.includes(c.id));
    const art=Object.create(null), allowed=new Set(people.map(c=>c.id));
    for (const c of convs) {
      if (c.type!=='direct' || c.members?.length!==1 || !allowed.has(c.members[0]) || c.settings?.branchOf) continue;
      const url=c.settings?.vnArt?.normal;
      if (typeof url==='string' && url) art[c.members[0]]=url;
    }
    return {room,people,art};
  }
  // A live window can load against an older desktop after an update.
  // Only a failed dependency needs a new module URL on manual retry.
  let callAttempt=0,turnsAttempt=0;
  async function localCall() {
    try {
      const code=await import('./group-call.mjs'+(callAttempt?'#retry-'+callAttempt:''));
      if(typeof code?.cost!=='function')throw Error('群組通話元件未載入');
      return code;
    } catch (error) {callAttempt++;throw error;}
  }
  async function localTurns() {
    try {
      const code=await import('./group-turns.mjs'+(turnsAttempt?'#retry-'+turnsAttempt:''));
      if(typeof code?.strategy!=='function')throw Error('群組成員元件未載入');
      return code;
    } catch (error) {turnsAttempt++;throw error;}
  }
  async function load() {
    if (!visible || retired || C || !W.isCurrentProfile()) return;
    cancelStart();
    cancelRead();
    lastCall=null;
    const ctrl=loading=new AbortController(), {signal}=ctrl, want=target();
    const current=()=>loading===ctrl && visible && !retired && W.isCurrentProfile();
    STATE='loading';
    G=null; chars={}; art={};
    view.innerHTML='<p class="gc-empty" role="status">正在接上群組…</p>';
    try {
      let shared;
      try { shared=window.top.WarmthGroupCode; } catch {}
      const [result,prov,user,r,t]=await Promise.all([
        roster(want,signal), W.api('/api/providers',{signal}).catch(()=>null),
        W.api('/api/home/summary?view=avatar',{signal}).catch(()=>null),
        shared?.call?shared.call(signal):localCall(),
        shared?.turns?shared.turns(signal):localTurns()
      ]);
      if (!current()) return;
      if (target()!==want) return load();
      if (!r || !t) throw Error('群組通話元件未載入，請確認連線後重試。');
      if (result?.room?.type!=='group' || result.room.id!==want || !Array.isArray(result.people))
        throw Error('找不到這個群組，它可能已經刪除。');
      rules=r; turns=t;
      G=result.room;
      chars=Object.fromEntries(result.people.map(c=>[c.id,c]));
      own=prov?.groupIndependent===true;
      mock=!prov?.active?.provider || ['mock','sandbox'].includes(prov.active.provider);
      const u=user?.user || user || {};
      me={name:cfg().myNick || u.nickname || u.name || '我',avatar:u.avatar || ''};
      art=Object.assign(Object.create(null),result.art);
      const missing=result.people.filter(c=>!art[c.id]);
      if (missing.length) {
        const local=read('warmth.vn.art');
        for (const {id} of missing) {
          const url=local?.[id]?.normal;
          if (typeof url==='string' && url) art[id]=url;
        }
      }
    } catch (e) {
      if (!current()) return;
      ctrl.abort();
      STATE='error';
      const why=e?.status===404 ? '找不到這個群組，它可能已經刪除。' : e?.message || '連線失敗';
      view.innerHTML=`<div class="gc-empty"><p>讀不到這個群組：${esc(why)}</p><button type="button" class="wk-btn" data-c="reload">再試一次</button><button type="button" class="wk-round" data-c="leave">返回</button></div>`;
      return;
    } finally {
      if (loading===ctrl) loading=null;
    }
    const room=G, left=read(OPEN);
    TOP.YWSTT?.check?.().then(()=>{ if (visible && !retired && room===G && STATE==='lobby') lobby(); }).catch(()=>{});
    if (left?.conv===G.id && !C) return reopen(left);
    lobby();
  }

  // ---------- 開始前 ----------
  const seg = (k, list, val, label) => `<div class="wk-seg gc-seg" role="radiogroup" aria-label="${esc(label)}">${list.map(([v, t]) => `<button type="button" role="radio" data-c="set" data-k="${k}" data-v="${esc(v)}" aria-checked="${String(v) === String(val)}">${esc(t)}</button>`).join('')}</div>`;
  const maxList = () => Array.from({ length: Math.max(1, Math.min(4, speakers().length)) }, (_, i) => [i + 1, (i + 1) + ' 位']);
  const autoList = [[0, '不聊'], [1, '1 輪'], [2, '2 輪'], [3, '3 輪']];
  function rulesText() {
    const m = cfg().speakMode;
    if (m === 'mention') return '這個群是「點名回覆」：喊名字，或在導演面板請 TA 說，TA 才會開口。';
    if (m === 'turns') return '這個群是「依序輪流」：一輪一位，按順序說。';
    return '';
  }
  function costText() {
    const c = usage(), one = cfg().speakMode === 'turns' ? 1 : c.voice;
    return { model: mode() === 'shared' || one === 1 ? 1 : c.model, voice: pref.sound ? one : 0, per: mode() !== 'shared' };
  }
  function costLine() { const c = costText(); return `每輪 ${c.per && c.model > 1 ? '最多 ' : ''}${c.model} 次模型、${c.voice ? '最多 ' + c.voice + ' 段語音' : '不用語音'}`; }
  function costHtml() {
    const c = costText(), auto = cfg().speakMode === 'mention' ? 0 : pref.auto;
    const input=window.WarmthRhythm?.engine?.();
    const cloud = !['device','pack'].includes(input)&&TOP.YWSTT?.use?.();
    return `<div class="gc-cost"><div><b class="wk-num">${c.per && c.model > 1 ? '最多 ' : ''}${c.model}</b><span>次模型呼叫</span></div><div><b class="wk-num">${c.voice ? '最多 ' + c.voice : 0}</b><span>段語音</span></div></div>
      <p>你每說一次，TA 們回一輪，就用掉上面這些。${c.per ? '這個群設定成每位成員各自回覆，一位算一次。' : ''}模型用量和在群裡傳訊息的算法相同；沒有雲端聲音的角色用這台裝置朗讀，不算語音。</p>
      <p>${auto ? `你沒說話時，TA 們最多再聊 ${auto} 輪，每輪用量相同，然後停下來等你。` : 'TA 們說完就停下來等你，不會自己聊下去。'}</p>
      <p>${input==='pack'?'語音在裝置上轉成文字，之後由選定的角色模型處理。':cloud ? '你說的話用雲端辨識，依你的語音服務另外計算。' : '你說的話用這台裝置的瀏覽器辨識。'}</p>`;
  }
  function lobby() {
    STATE = 'lobby';
    const all = members(), able = speakers(), max = Math.min(pref.max, Math.max(1, able.length)), note = rulesText(), left = other();
    const canCam = !!navigator.mediaDevices?.getUserMedia;
    view.innerHTML = `<header class="gc-top"><button type="button" class="wk-round" data-c="leave" aria-label="返回">${ico('back')}</button><span></span><span></span></header>
      <main class="gc-lobby"><div class="gc-in">
        <div class="gc-hero"><div class="gc-faces">${all.slice(0, 6).map(id => face(id)).join('')}${all.length > 6 ? `<span class="gc-face more">+${all.length - 6}</span>` : ''}</div>
          <h1>${esc(G.title || '群組')}</h1><p>${able.length ? `${able.length} 位成員能說話${all.length > able.length ? `，${all.length - able.length} 位禁言中` : ''}` : '目前沒有能說話的成員'}</p></div>
        ${private_() ? `<p class="gc-tag">${ico('lock')}<span>只看不記：這通電話不會寫進 TA 們的記憶。</span></p>` : ''}
        ${left ? `<p class="gc-tag"><span>「${esc(left.title || '另一個群')}」還有一通暫停中的電話。開始這一通時，會先幫你掛斷那一通。</span></p>` : ''}
        ${mock ? '<p class="gc-tag warn"><span>還沒設定 AI，TA 們只會說固定的示範台詞。</span><button type="button" data-c="ai">去設定</button></p>' : ''}
        ${seg('video', [[false, '語音'], [true, '視訊']], pref.video, '通話方式')}
        ${pref.video ? `<div class="gc-privacy">${ico('cam')}<p><b>${esc(T('local', '鏡頭只在這台裝置預覽'))}</b>畫面不會上傳、不會錄下來，也不會送給模型。TA 們看不到你，會照實這樣說。</p></div>
          ${canCam ? `<div class="gc-line"><span>接通時打開鏡頭</span><button type="button" class="wk-switch" role="switch" data-c="flip" data-k="camera" aria-checked="${pref.camera}" aria-label="接通時打開鏡頭"></button></div>` : ''}` : ''}
        <section class="wk-card gc-card"><h2>怎麼聊</h2>
          <div class="gc-field"><span>一輪最多幾位說話</span>${seg('max', maxList(), max, '一輪最多幾位說話')}</div>
          <div class="gc-field"><span>你沒說話時，TA 們自己再聊</span>${cfg().speakMode === 'mention' ? '<small>點名回覆的群不會自己聊。</small>' : seg('auto', autoList, pref.auto, 'TA 們自己再聊幾輪')}</div>
          <div class="gc-field"><span>誰先開口</span>${seg('first', [['me', '我先說'], ['them', 'TA 們先說']], cfg().speakMode === 'mention' ? 'me' : pref.first, '誰先開口')}</div>
          <div class="gc-line"><span>念出聲音<small>關掉就只看字</small></span><button type="button" class="wk-switch" role="switch" data-c="flip" data-k="sound" aria-checked="${pref.sound}" aria-label="念出聲音"></button></div>
          ${note ? `<p class="gc-note">${esc(note)}</p>` : ''}</section>
        <section class="wk-card gc-card"><h2>${esc(T('usage', '每一輪會用掉'))}</h2>${costHtml()}</section>
        <p class="gc-note">對話留在同一份群聊紀錄。台詞由 AI 生成。</p>
      </div></main>
      <div class="gc-foot"><p>${costLine()}</p><button type="button" class="wk-btn" data-c="start"${able.length ? '' : ' disabled'}>${ico(pref.video ? 'cam' : 'call')}${esc(T('start', '開始通話'))}</button></div>`;
  }

  // ---------- 收音 ----------
  const barge = () => {try{return (localStorage.getItem('warmth.local.call.barge')||localStorage.getItem('yw_call_barge'))!=='off';}catch{return true;}};
  const core = t => String(t || '').replace(/[\s\p{P}\p{S}]/gu, '');
  /** 喇叭傳回來的台詞：不算你說的 */
  function isEcho(t) {
    const a = core(t), b = core(C.cur?.text || (Date.now() - C.lastEnd < 1600 ? C.lastText : ''));
    if (!a || !b || a.length < 3) return false;
    if (b.includes(a)) return true;
    let hit = 0; const n = a.length - 1;
    for (let i = 0; i < n; i++) if (b.includes(a.slice(i, i + 2))) hit++;
    return n >= 2 && hit / n >= .7;
  }
  function micOff() {
    const stop = C?.stopMic; if (!C) return;
    C.sense?.pause();C.preparing=false;C.stopMic = null; C.mic = null; C.voice = false; C.live = '';
    if (stop) try { stop.abort ? stop.abort() : stop(); } catch { /* 已經停了 */ }
  }
  function micOn() {
    if (!C || C.phase !== 'live' || C.mic) return;
    const Y = TOP.YWSTT, token = {};
    const fail = code => {
      const h = Y?.hint?.(code) || { title: '這個瀏覽器不能語音輸入', body: '' };
      micOff(); C.typing = true; C.wantMic = false; C.micWhy = `${h.title}，先用打字，通話不會斷。${h.body || ''}`; paint(); pump();
    };
    const input=window.WarmthRhythm?.engine?.(),pack=input==='pack',localOnly=input==='device'||pack;
    if(pack&&!Y?.pack)return fail('pack-support');
    if (!Y?.auto || (!localOnly && !Y.canListen)) return fail(localOnly?'local-unavailable':'unsupported');
    C.mic = token;
    const live = fn => (...a) => { if (C && C.mic === token && C.phase === 'live') fn(...a); };
    try {
      const stop = Y.auto(live(heard), live(hearing), true, { sense:C.sense, localOnly,pack,callEnd:()=>C?.pending?460:340, onState: live(micState), onError: live(fail),
        hints: () => [...G.members.map(nameOf), me.name].filter(Boolean).slice(0, 30) });
      if (C?.mic !== token) { stop?.abort ? stop.abort() : stop?.(); return; }
      C.stopMic = stop; C.micWhy = '';
    } catch { fail('unsupported'); }
    paint();
  }
  function micState(st, engine) {
    C.engine = engine || C.engine;
    C.preparing=st==='preparing';
    if (st === 'speaking') {
      practice?.interrupt();
      C.sense.start();C.voice = true; clearTimeout(C.idleT);
      if (C.acc) clearTimeout(C.mergeT);
      if (C.cur && engine !== 'browser' && barge()) hold();
    } else {
      C.sense.pause(); C.voice = false;
      if (C.held) resumeSoon(); else if (!C.acc) pump();
      if (st === 'listening' && !C.live) practice?.restore(900);
    }
    paintState();
  }
  function hearing(t) {
    if (t === '…') return;
    if (!t) { C.live = ''; C.voice = false; practice?.restore(); resume(); if (C.acc) merge(260); else pump(); return paintState(); }
    const kind=C.sense.partial(t,{speaking:!!C.cur||!!practice?.active});
    if(kind==="feedback"||kind==="noise"||kind==="other"||kind==="background") return resume();
    if (practice) {
      practice.interrupt();
      C.live = t;
      return paintState();
    }
    if(kind==="stop") {if(C.cur||C.gen||C.queue.length) cutIn();C.pending='stop';C.autoLeft=0;}
    if (C.cur) { if (!barge() || isEcho(t)) return; if (core(t).length < 2) return; hold(); }
    else if (isEcho(t)) return;
    C.live = t; clearTimeout(C.idleT); clearTimeout(C.mergeT); if (C.acc) merge(3000);
    paintState();
  }
  function ignored(meta) {
    if(!C.voice&&!meta.pendingChunks&&!TOP.YWSTT?.voice?.pending){
      resume();
      practice?.restore();
      if(C.acc&&!C.pending)merge(180);
    }
    paintState();
  }
  function heard(t, meta={}) {
    t = String(t||'').trim(); C.live='';
    if (!t||isEcho(t)) return ignored(meta);
    if (practice) C.voice=C.engine!=='browser'&&!!TOP.YWSTT?.voice?.on;
    const plan=C.sense.plan(t,meta,{speaking:!!(C.cur||C.gen||practice?.active),expectAnswer:!!C.crisis&&!C.pending&&!C.acc,mode:WarmthRhythm.mode()});
    if (plan.action==='ignore'||C.cur&&!barge()&&plan.kind!=='stop') return ignored(meta);
    if (!meta.pendingChunks && plan.action !== 'clarify' && practice?.command(t)) {
      C.sense.clear();
      return paintState();
    }
    if (sheetOn === 'choir') closeSheet();
    clearTimeout(C.idleT);clearTimeout(C.mergeT);
    C.voice=C.engine!=='browser'&&!!TOP.YWSTT?.voice?.on;
    if (C.cur||C.queue.length||C.gen) cutIn();
    if (plan.action==='clarify') {C.pending='';toast('沒聽清楚，請再說一次。');return paintState();}
    if (plan.action==='cancel') {
      C.pending='';C.acc='';C.sense.clear();C.autoLeft=0;return paintState();
    }
    if (plan.action==='hold') {
      C.pending=plan.kind;C.autoLeft=0;
      if (plan.kind==='open'||plan.kind==='held') C.acc=joinWords(C.acc,t);
      return paintState();
    }
    C.pending='';C.meta=meta;
    if (plan.kind!=='resume'||!C.acc) C.acc=joinWords(C.acc,t);
    if(!meta.pendingChunks) merge(plan.wait);
    paintState();
  }
  function joinWords(a,b) {
    return [a,b].filter(Boolean).join(/[\p{P}]$/u.test(a)||/^[a-z]/i.test(b)?' ':'，').slice(-12000);
  }
  function merge(ms) {
    const call=C;
    clearTimeout(call.mergeT);
    if (C.pending) return;
    call.mergeT=setTimeout(()=>{
      if (call!==C||C.phase!=='live'||C.pending||C.live) return;
      if (C.voice||C.engine!=='browser'&&TOP.YWSTT?.voice?.pending) return merge(120);
      const t=C.acc.trim();
      if (!t) return;
      const meta=C.meta;C.meta=null;C.acc='';
      say(t,null,meta||{});
    },ms);
  }
  function roleVoice(id) {
    const L=window.WarmthPolyglot;
    const policy=C?.language;
    if (!policy) return null;
    const locale=policy.mode==='role'?L.voiceLocale(typeof C.who[id]?.then==='function'?chars[id]:C.who[id]||chars[id]):policy.locale;
    return {language:L.browser(locale),callLocale:locale,callKeepVoice:policy.preserve};
  }
  function roleText(m) {
    const r=window.WarmthRhythm,p=r.dna(m.sender);
    return r.pronounce(clean(m.content),p);
  }
  const player = () => C.cur?.el || null;
  function hold() { if (C.held || !C.cur) return; const a = player(); if (!a) return; C.held = true; try { a.pause(); } catch { /* 已經停了 */ } resumeSoon(); }
  function resumeSoon() { clearTimeout(C.holdT); C.holdT = setTimeout(() => { if (C && !C.voice) resume(); else if (C) resumeSoon(); }, 4500); }
  function resume() { if (!C?.held) return; C.held = false; clearTimeout(C.holdT); try { player()?.play()?.catch(() => {}); } catch { /* 換下一句 */ } }
  const clean = t => TOP.YWVoiceOut?.clean ? TOP.YWVoiceOut.clean(String(t || '')) : String(t || '').replace(/[（(\[【][^）)\]】]*[）)\]】]/g, '').trim();
  // Share the single speech handle between preparation and playback. The
  // queued line must never start or touch a later call after interruption.
  function voiceOptions(m) {
    const call = C, id = m.id;
    const current = () => C === call && call.sound && call.phase === 'live' && call.cur?.m.id === id;
    const speed = Math.max(.55, Math.min(1.65, WarmthRhythm.dna(m.sender).speed * (call.language?.rate || 1)));
    const player = el => {
      if (!current()) return;
      call.cur.el = el;
      if (el) el.defaultPlaybackRate = el.playbackRate = speed;
    };
    const options = {
      text: roleText(m), characterId: m.sender, voice: roleVoice(m.sender), owner: window, stream: true, onplayer: player,
      onstart() {
        if (!current()) return;
        // The microphone may have opened while this line was buffering.
        if (call.voice && call.engine !== 'browser' && barge()) hold();
        call.used.voice++;
        paintState();
        setTimeout(() => { if (current()) warm(); }, 300);
      }
    };
    // An older offline shell only exposes the complete-file callback.
    if (!TOP.YWVoiceOut.prepare) options.onaudio = (_, el) => player(el);
    return options;
  }
  function warm() {
    const m = C.queue[0];
    if (!m || !C.sound || C.ready || !TOP.YWVoiceOut?.prepare || !clean(m.content)) return;
    C.ready = { id: m.id, line: TOP.YWVoiceOut.prepare(voiceOptions(m)) };
  }
  function dropWarm() {
    const queued = C.ready;
    C.ready = null;
    queued?.line.stop();
  }
  async function browserVoice(cur) {   // 沒有雲端聲音：這台裝置的系統朗讀
    if (!('speechSynthesis' in window)) return false;
    const c = await (C.who[cur.m.sender] ||= W.api('/api/characters/' + encodeURIComponent(cur.m.sender)).catch(() => null));
    if (cur.over) return true;
    const locale=C.language?.mode==='role'?WarmthPolyglot.voiceLocale(c):C.language?.locale;
    const original=c?.data?.voice||{};
    const vc = {...original,...(locale?{language:WarmthPolyglot.browser(locale)}:{})}, text = roleText(cur.m); if (!text) return false;
    return new Promise(done => {
      const u = new SpeechSynthesisUtterance(text), voices = speechSynthesis.getVoices() || [], pick = locale ? WarmthPolyglot.deviceVoice(locale,C.language.preserve?vc.browserVoice:null,voices):voices.find(v => vc.browserVoice && v.name === vc.browserVoice);
      if (locale&&voices.length&&!pick) return done(false);
      u.lang = vc.language || 'zh-TW'; u.rate = vc.rate || 1; u.pitch = vc.pitch || 1; if (pick) u.voice = pick;
      try { TOP.YWSay?.fit?.(u, { who: c, voices }); } catch { /* 用系統預設 */ }
      if(locale) {u.lang=vc.language;u.voice=pick||null;}
      u.rate=Math.max(.55,Math.min(1.65,u.rate*WarmthRhythm.dna(cur.m.sender).speed*(C.language?.rate||1)));
      let on = false, t = 0;
      const end = ok => { clearTimeout(t); cur.quit = null; done(ok); };
      u.onstart = () => { on = true; cur.est = text.length * 230 / (vc.rate || 1); cur.at = Date.now(); show(); };
      u.onend = () => end(true); u.onerror = () => end(on);
      cur.quit = () => { try { speechSynthesis.cancel(); } catch { /* 略過 */ } end(true); };
      const show = () => paintState();
      try { speechSynthesis.speak(u); } catch { return end(false); }
      // 沒有先點過畫面時系統會直接不出聲：等不到就當作沒有朗讀
      t = setTimeout(() => { if (!on && !speechSynthesis.speaking) end(false); else t = setTimeout(() => cur.quit?.(), text.length * 380 + 6000); }, 3000);
    });
  }
  async function pump() {
    if (!C || C.phase !== 'live' || C.cur || C.voice || C.acc || C.pending || C.cutting || C.preparing || C.mic&&C.engine!=='browser'&&TOP.YWSTT?.voice?.pending) return;
    if (sheetOn === 'choir') {
      if (!C.queue.length) return;
      closeSheet();
    }
    const m = C.queue.shift();
    if (!m) { if (!C.gen && !C.sending) rest(); return; }
    clearTimeout(C.idleT);
    const cur = C.cur = { m, text: m.content, el: null, h: null, quit: null, over: false, at: Date.now(), est: 0 };
    C.held = false; C.last = m;
    TOP.YWSTT?.playback?.(true);
    paintState();
    if (C.ready && (C.ready.id !== m.id || !C.sound || !TOP.YWVoiceOut?.speak)) dropWarm();
    let said = false;
    if (C.sound) {
      if (TOP.YWVoiceOut?.speak) {
        if (C.ready) {
          cur.h = C.ready.line;
          C.ready = null;
          cur.h.start();
        } else cur.h = TOP.YWVoiceOut.speak(voiceOptions(m));
        const r = await cur.h.done; cur.el = null; cur.h = null;
        if (cur.over) return;
        said = r === 'played';
        if (r === 'stopped') return finishLine(cur);
      }
      if (!said) said = await browserVoice(cur);
      if (cur.over) return;
      if (!said && !C.told) { C.told = true; toast('這台裝置現在念不出聲音，先用字幕。'); }
    }
    if (!said) {   // 只看字：留一點讀的時間
      cur.est = Math.max(1500, clean(m.meta?.sub || m.content).length * 170); cur.at = Date.now();
      await new Promise(r => { const t = setTimeout(r, cur.est); cur.quit = () => { clearTimeout(t); r(); }; });
      if (cur.over) return;
    }
    finishLine(cur);
  }
  function finishLine(cur) {
    if (!C || C.cur !== cur) return;
    cur.over = true; C.lastText = cur.text; C.lastEnd = Date.now(); C.cur = null; C.held = false; C.done.add(cur.m.id);
    TOP.YWSTT?.playback?.(false);
    paintState(); pump();
  }
  /** 現在這一句停下來。回傳聽到第幾個字 */
  function stopLine() {
    const cur = C?.cur; if (!cur) return null;
    const n = [...cur.text].length, el = cur.el;
    let part = 0;
    // MediaSource can report Infinity until the last packet arrives.
    // Use the same per-character estimate as system speech while live.
    if (el && el.currentTime > 0) {
      const seconds = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : Math.max(1, n * 0.23);
      part = el.currentTime / seconds;
    } else if (cur.est) part = (Date.now() - cur.at) / cur.est;
    cur.over = true; C.cur = null; C.held = false; clearTimeout(C.holdT); C.lastText = cur.text; C.lastEnd = Date.now();
    try { cur.h?.stop(); } catch { /* 已經停了 */ } cur.quit?.();
    TOP.YWSTT?.playback?.(false);
    return { id: cur.m.id, chars: Math.floor(n * Math.min(1, Math.max(0, part))), began: part > 0 };
  }
  /** 你開口了：停下現在這句，還沒說的不算數，還在寫的也停 */
  function cutIn() {
    const part = stopLine(), drop = C.queue.splice(0).map(m => m.id), id = C.id;
    if (part && !part.began) drop.push(part.id);
    dropWarm(); C.gen = false; C.thinking.clear(); C.asked = null;
    C.lines = C.lines.filter(m => !drop.includes(m.id));
    const job = C.cutting = post('/group-call/cut', { id, drop, ...(part?.began ? { part: { id: part.id, chars: part.chars } } : {}) })
      .catch(() => {}).then(() => { if (C && C.cutting === job) C.cutting = null; });
    paintState();
    return job;
  }

  // ---------- 話輪 ----------
  function halt(call) {
    if (retired || !W.isCurrentProfile()) return;
    W.api('/api/generation/stop',{method:'POST',body:{conversationId:call.conv,groupCallId:call.id}}).catch(()=>{});
  }
  // A late acknowledgement for a paused turn must not stop a new call.
  const away=call=>call.phase==='held' && C===call;
  function director() {
    const D = C.dir;
    return { id: C.id, max: pref.max, hold: D.hold, next: D.next || '', order: D.manual ? D.order : null, scene: D.scene, video: C.video, language:C.language?.mode==='role'?'role':C.language?.locale };
  }
  async function say(text, retry, meta) {
    if (!C || C.phase !== 'live') return;
    if(!retry) {
      C.pending=''; C.acc=''; C.live=''; clearTimeout(C.mergeT);
      C.sense.commit(text,meta||{},!meta);
      C.language=C.sense.policy();
    }
    clearTimeout(C.idleT);
    if (C.cur || C.queue.length || C.gen) cutIn();
    const item = retry || { text, op: uid('gcm_') }, mine = C;
    C.autoLeft = pref.auto; C.round = 0; C.failed = null; C.fail = null; C.sending = true; C.rested = false; C.asked = null; paintState();
    if (C.cutting) await C.cutting;
    if (C !== mine) return;
    if (mine.phase!=='live') {
      mine.sending=false;
      mine.draft=[item.text,mine.draft].filter(Boolean).join(' ');
      return;
    }
    const call = director(); C.dir.next = '';
    try {
      const m = await (mine.job = post('/messages', { text: item.text, operationId: item.op, call }));
      if (away(mine)) halt(mine);
      if (C !== mine) return;
      addLine(m); C.used.model += costText().model;
      if (m.meta?.crisis) care();
    } catch (e) {
      if (C !== mine) return;
      C.dir.next = call.next;
      C.failed = { ...item, why: e?.message || '連線失敗' };
    }
    C.sending = false; paintState(); if (!C.gen) settle();
  }
  /** 沒有新的話，請 TA 們接著說。next＝指定由誰說 */
  async function round(next) {
    if (!C || C.phase !== 'live' || C.gen || C.sending || C.acc) return;
    clearTimeout(C.idleT); C.rested = false; C.round = 0; C.fail = null; C.sending = true;
    const mine = C, call = { ...director(), auto: true, ...(next ? { next } : {}) }; C.dir.next = '';
    paintState();
    if (C.cutting) await C.cutting;
    if (C!==mine) return;
    if (mine.phase!=='live') { mine.sending=false; return; }
    try { await post('/group-call/round', { call }); if (away(mine)) halt(mine); if (C === mine) C.used.model += next ? 1 : costText().model; }
    catch (e) { if (C === mine) { C.rested = true; toast('沒有接上：' + (e?.message || '連線失敗')); } }
    if (C !== mine) return;
    C.sending = false; paintState(); settle();
  }
  const settle = () => { clearTimeout(C.settleT); C.settleT = setTimeout(() => { if (C && !C.gen) pump(); }, 700); };
  const drafting = () => !!C.typing && !!$('#gc-text')?.value.trim();   // 字打到一半：先別自己聊下去
  /** 大家都說完了：還有自動輪數就再聊一輪，沒有就停下來等你 */
  function rest() {
    if (C.fail || C.failed || C.pending || C.sense.prefs.silent) return;
    if (C.dir.next) return void round();   // 你請了某一位：不算自動輪數，點名回覆的群、打字的時候也一樣
    if (C.rested) return;
    if (!C.round) { C.rested = true; C.none = C.started; return paintState(); }
    if (C.autoLeft > 0 && !C.crisis && !drafting() && cfg().speakMode !== 'mention') {
      clearTimeout(C.idleT);
      C.idleT = setTimeout(() => { if (C && C.phase === 'live' && !C.voice && !C.acc && !C.pending && !C.crisis && !C.live && !C.cur && !C.queue.length && !C.gen && !drafting()) { C.autoLeft--; round(); } }, 2200);
      return paintState();
    }
    C.rested = true; C.none = false; paintState();
  }
  function care() {
    const call=C;
    C.crisis = C.crisis || { help: [] }; C.autoLeft = 0;
    W.api(`/api/conversations/${encodeURIComponent(G.id)}/group-call/${C.id}`).then(r => { if (C===call && r.crisis) { C.crisis = r.crisis; paint(); } }, () => {});
    paint();
  }
  function addLine(m) { if (!C.lines.some(x => x.id === m.id)) C.lines.push(m); }
  W.on(ev => {
    if (!C || !ev || (ev.conversationId || ev.message?.conversationId) !== G.id) return;
    if (ev.type === 'group_generation') {
      C.gen = !!ev.on; C.started = true;
      if (!C.gen) { const mine=C; C.thinking.clear(); setTimeout(() => { if (C===mine && !C.gen) pump(); }, 60); }
      return paintState();
    }
    if (ev.type === 'typing' && ev.sender !== 'user') { ev.on ? C.thinking.add(ev.sender) : C.thinking.delete(ev.sender); return paintState(); }
    if (ev.type === 'message' && ev.message.meta?.gcall === C.id) {
      const m = ev.message;
      if (m.sender === 'system') { C.fail = m; C.round = 1; return paint(); }
      if (m.sender === 'user' || m.kind !== 'text' || C.lines.some(x => x.id === m.id)) return;
      addLine(m); C.round++; C.none = false; C.queue.push(m);
      if (C.cur) warm(); else pump();
      return paintState();
    }
    if (ev.type === 'message_update') {
      C.lines = C.lines.map(x => x.id === ev.message.id ? ev.message : x);
      const index = C.queue.findIndex(m => m.id === ev.message.id);
      if (index >= 0) {
        const old = C.queue[index], next = ev.message;
        if (next.meta?.recalled || next.kind !== 'text' || next.sender !== old.sender) {
          if (C.ready?.id === old.id) dropWarm();
          C.queue.splice(index, 1);
        } else {
          if (next.content !== old.content && C.ready?.id === old.id) dropWarm();
          C.queue[index] = next;
        }
      }
      if (C.cur?.m.id === ev.message.id) {
        if (ev.message.meta?.recalled || ev.message.content !== C.cur.text) { stopLine(); pump(); }
        else C.cur.m = ev.message;
      }
      return paintState();
    }
    if (ev.type === 'messages_removed') {
      const gone = new Set(ev.ids || []);
      C.lines = C.lines.filter(x => !gone.has(x.id)); C.queue = C.queue.filter(x => !gone.has(x.id));
      if (C.ready && gone.has(C.ready.id)) dropWarm();
      if (C.fail && gone.has(C.fail.id)) C.fail = null;
      if (C.cur && gone.has(C.cur.m.id)) { stopLine(); pump(); }
      paint();
    }
  });

  // ---------- 鏡頭：只接到這一頁的 <video> ----------
  async function camOn() {
    if (!C?.video || C.cam || C.camWait) return;
    C.camWait = true; const mine = C;
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 } }, audio: false });
      if (C !== mine || C.phase !== 'live') { s.getTracks().forEach(t => t.stop()); return; }
      C.cam = s; C.wantCam = true;
      s.getVideoTracks()[0]?.addEventListener('ended', () => { if (C?.cam === s) { camOff(); paint(); } });
    } catch (e) {
      if (C === mine) { C.wantCam = false; toast(e?.name === 'NotAllowedError' ? '沒有鏡頭權限，通話照常。要用的話到系統設定允許。' : '鏡頭打不開，可能正被別的 App 使用。通話照常。'); }
    } finally { if (C === mine) { C.camWait = false; paint(); } }
  }
  function camOff() { const s = C?.cam; if (!s) return; C.cam = null; s.getTracks().forEach(t => t.stop()); const v = $('#gc-me-v'); if (v) v.srcObject = null; }

  // ---------- 開始、暫停、掛斷 ----------
  const secs = () => Math.round((C.active + (C.phase === 'live' ? Date.now() - C.since : 0)) / 1000);
  function keep() { if (C && C.phase !== 'over' && !retired) C.kept = write(OPEN, { conv: G.id, id: C.id, seconds: secs(), video: C.video, held: C.phase !== 'live', at: Date.now(), tab: TAB, title: G.title || '群組' }); }
  function fresh(video, id) {
    const sense=new window.WarmthVoiceSense.Session({name:G?.title||'餘溫',data:{}});
    return {conv:G.id,sense,pending:'',language:null,id: id || uid('gc_').slice(0, 40), video, phase: 'live', active: 0, since: Date.now(), queue: [], cur: null, lines: [], done: new Set(), thinking: new Set(), who: {}, acc: '', live: '',
      sound: pref.sound, wantMic: true, wantCam: video && pref.camera, typing: false, engine: '', autoLeft: 0, round: 0, rested: true, none: false, used: { model: 0, voice: 0 }, lastEnd: 0, lastText: '',
      dir: { next: '', hold: [], manual: false, order: speakers(), scene: '' } };
  }
  // 通話時螢幕不要自己暗掉：一鎖屏通話就會暫停。裝置不支援或不給就照舊
  let awake = null;
  function stayOn(on) {
    if (!on) { awake?.then(l => l?.release?.()).catch(() => {}); awake = null; return; }
    if (awake) return;
    const job = awake = Promise.resolve().then(() => TOP.navigator.wakeLock?.request('screen')).catch(() => null);
    job.then(l => l?.addEventListener?.('release', () => { if (awake === job) awake = null; }));
  }
  const otherCall = () => { try { return !!TOP.YWCall?.state?.id; } catch { return false; } };
  function begin(call) {
    if (!canOpen(G) || G.id!==call.conv) {
      if (C!==call) call.sense.close();
      return;
    }
    if (otherCall()) {
      if (C!==call) call.sense.close();
      return toast('你正在另一通電話裡，先掛斷再打。');
    }
    C = call; C.phase = 'live'; C.since = Date.now();C.sense.configure();
    try { TOP.YWVoiceOut?.unlock?.(); } catch { /* 下一次點擊再試 */ }
    TOP.WarmthOST?.duck?.('groupcall', true, 0);
    C.release = TOP.WarmthTasks?.foreground?.(); stayOn(true);
    C.tick = setInterval(() => {
      if (!C || C.phase !== 'live') return;
      if (otherCall()) return pause('有另一通電話進來，群通話先暫停。');
      const t = $('#gc-time'); if (t) t.textContent = clock(secs() * 1000);
      if (secs() % 5 === 0) keep();
    }, 1000);
    if (C.draft) C.typing = true;   // 暫停前還沒送出的話：放回打字框
    keep(); STATE = 'call'; paint();
    if (C.wantMic) micOn();
    if (C.wantCam) camOn();
    pump();
  }
  /** 別的群留著一通沒掛斷（最近還在另一個分頁進行的，另外算） */
  const other = () => { const o = read(OPEN); return o?.id && o.conv !== G?.id ? o : null; };
  const elsewhere = o => o.tab !== TAB && !o.held && Date.now() - o.at < 9000;
  let starting=null;
  function cancelStart() {
    if (starting?.button?.isConnected) starting.button.disabled=false;
    starting=null;
  }
  const canOpen=room=>visible && room===G && room && !retired && W.isCurrentProfile() && target()===room.id;
  // A successful save belongs to one call. A later tab or another room
  // may already have replaced the recovery pointer by the time it returns.
  function forget(o) {
    if (retired || !W.isCurrentProfile()) return;
    const saved=read(OPEN);
    if (saved?.id===o.id && saved.conv===o.conv) write(OPEN,null);
  }
  const endings=new Map();
  function finish(o, pending) {
    const key=JSON.stringify([o.conv,o.id]);
    if (endings.has(key)) return endings.get(key);
    const wait=async()=>{
      // Let the final message reach SQLite before writing the call card.
      if (pending) {
        let timer;
        try { await Promise.race([pending,new Promise(resolve=>{timer=setTimeout(resolve,4000);})]); }
        catch { /* a failed message can still leave a card */ }
        finally { clearTimeout(timer); }
      }
      if (retired || !W.isCurrentProfile()) return;
      await W.api('/api/conversations/'+encodeURIComponent(o.conv)+'/group-call/end',{
        method:'POST',body:{id:o.id,seconds:o.seconds || 1,video:!!o.video}
      });
      forget(o);
    };
    const work=wait().finally(()=>endings.delete(key));
    endings.set(key,work);
    return work;
  }
  async function start(b) {
    const room=G;
    if (starting || STATE!=='lobby' || !canOpen(room) || C) return;
    write(PREF,pref);
    const o=other();
    if (o && elsewhere(o)) return toast(`「${o.title || '另一個群'}」正在另一個分頁通話，先掛斷再打。`);
    if (o) {
      const ticket=starting={button:b};
      if (b) b.disabled=true;
      try { TOP.YWVoiceOut?.unlock?.(); } catch { /* iOS requires a tap */ }
      let failure;
      try { await finish(o); }
      catch (e) {
        if (e?.status===404) forget(o);
        else failure=e;
      }
      // Leaving, even briefly, invalidates the tap. No automatic mic or
      // camera restart on uncover, a delayed card, or a different group.
      if (starting!==ticket) return;
      cancelStart();
      if (STATE!=='lobby' || !canOpen(room) || C) return;
      if (failure) return toast('上一通還沒掛好：'+(failure.message || '連線失敗')+'。再按一次試試。');
      if (read(OPEN)) return load();
    } else if (read(OPEN)?.id) return load();
    begin(fresh(!!pref.video));
    if (!C) return;
    C.autoLeft=pref.auto;
    if (pref.first==='them' && cfg().speakMode!=='mention') round();
  }
  /** 停掉所有會用到裝置與用量的東西 */
  function quiet() {
    closeChoir();
    const cur = C.cur; if (cur) { stopLine(); C.queue.unshift(cur.m); }
    for (const t of ['idleT', 'mergeT', 'holdT', 'settleT']) clearTimeout(C[t]);
    micOff(); camOff(); dropWarm(); clearInterval(C.tick);
    try { speechSynthesis?.cancel(); } catch { /* 沒有系統朗讀 */ }
    TOP.YWSTT?.playback?.(false); TOP.WarmthOST?.duck?.('groupcall', false); C.release?.(); C.release = null; stayOn(false);
  }
  function pause(why) {
    if (!C || C.phase !== 'live') return;
    C.active += Date.now() - C.since; C.phase = 'held'; C.why = why || '';
    const mine = C.gen || C.sending;
    if (C.acc) { C.draft = [C.draft, C.acc].filter(Boolean).join(' '); C.acc = ''; }
    quiet(); C.gen = false; C.thinking.clear(); keep();
    if (mine) halt(C);
    closeSheet(); paint();
  }
  function back() { if (C?.phase === 'held') begin(C); }
  let lastCall=null;
  async function saveCard() {
    const last=lastCall;
    if (!last || last.busy || last.room!==G || STATE!=='over' || retired || !W.isCurrentProfile()) return;
    last.busy=true;
    const {call,receipt}=last;
    over(call,receipt.seconds,'busy');
    let error;
    try { await finish(receipt,call.sending && call.job); }
    catch (e) { error=e; }
    last.busy=false;
    if (lastCall!==last || last.room!==G || STATE!=='over' || retired || !W.isCurrentProfile()) return;
    over(call,receipt.seconds,error ? 'fail' : 'done',error?.message);
    if (!error) lastCall=null;
  }
  function hang() {
    if (!C || retired || !W.isCurrentProfile()) return;
    if (C.phase==='live') C.active+=Date.now()-C.since;
    const call=C, seconds=Math.max(1,Math.round(call.active/1000));
    call.phase='over'; call.queue=[]; quiet(); call.sense.close(); C=null;
    const receipt={conv:G.id,id:call.id,seconds,video:call.video,held:true,ending:true,
      at:Date.now(),tab:TAB,title:G.title || '群組'};
    write(OPEN,receipt);
    closeSheet(); STATE='over';
    lastCall={room:G,call,receipt};
    return saveCard();
  }
  function over(call, seconds, st, why) {
    const n = call.lines.filter(m => m.sender !== 'system').length;
    view.innerHTML = `<header class="gc-top"><button type="button" class="wk-round" data-c="leave" aria-label="返回">${ico('back')}</button><span></span><span></span></header>
      <main class="gc-over"><div class="gc-faces">${members().slice(0, 6).map(id => face(id)).join('')}</div><h1>通話結束</h1><p class="wk-num">${esc(clock(seconds * 1000))} · ${n} 句</p>
      <p class="gc-note">${st === 'done' ? '群聊裡留了一張卡，隨時能回看逐字稿。' : st === 'busy' ? '正在存通話紀錄…' : '紀錄還沒存好：' + esc(why || '連線失敗') + '。對話都在群聊裡，沒有遺失。'}</p>
      <p class="gc-note">這通用了模型約 ${call.used.model} 次、語音 ${call.used.voice} 段。</p>
      ${st === 'fail' ? '<button type="button" class="wk-btn" data-c="save">再存一次</button>' : `<button type="button" class="wk-btn" data-c="leave"${st === 'busy' ? ' disabled' : ''}>回群聊</button>`}</main>`;
  }
  /** 上次沒有掛斷（重新整理、當掉、返回後清掉了畫面）：同一通接著打，或補上掛斷 */
  async function reopen(left) {
    if (elsewhere(left)) { STATE = 'error'; view.innerHTML = '<div class="gc-empty"><p>這通電話正在另一個分頁進行。</p><button type="button" class="wk-btn" data-c="leave">回群聊</button></div>'; return; }
    C = fresh(!!left.video, left.id); C.phase = 'held'; C.active = (left.seconds || 0) * 1000; C.why = ''; C.kept = true;
    const held=C;
    try {
      const r = await W.api(`/api/conversations/${encodeURIComponent(G.id)}/group-call/${left.id}`);
      if (C!==held || retired) return;
      C.lines = r.lines.map(l => ({ id: l.id, sender: l.sender, content: l.text, meta: { sub: l.sub, cut: l.cut } })); C.crisis = r.crisis;
    } catch { /* 逐字稿晚一點在群聊裡看得到 */ }
    if (C!==held || retired) return;
    if (read(OPEN)?.id!==held.id) {
      C.sense.close(); C=null;
      if (visible) return load();
      return;
    }
    if (left.ending) {
      held.sense.close(); C=null; STATE='over';
      lastCall={room:G,call:held,receipt:left};
      return saveCard();
    }
    STATE = 'call'; paint();
  }

  // ---------- 通話畫面 ----------
  const lastSaid = () => [...C.lines].reverse().find(m => m.sender !== 'system' && !C.queue.includes(m));
  function stateOf(id) {
    if (C.cur?.m.sender === id) return 'on';
    if (has('muted', id)) return 'mute';
    if (C.dir.hold.includes(id)) return 'hold';
    if (C.dir.next === id) return 'next';
    if (C.queue.some(m => m.sender === id)) return 'queue';
    if (C.thinking.has(id)) return 'think';
    return has('quietMembers', id) ? 'calm' : '';
  }
  const LABEL = { on: '說話中', mute: '禁言中', hold: '先不說話', next: '下一位', queue: '準備說', think: '在想', calm: '被點名才說', '': '' };
  const bars = '<i class="gc-bars" aria-hidden="true"><i></i><i></i><i></i></i>';
  function tile(id) {
    const st = stateOf(id), pic = C.video && (art[id] || chars[id]?.avatar);
    return `<button type="button" class="gc-tile${C.video ? ' v' : ''}${st ? ' s-' + st : ''}" data-c="who" data-id="${esc(id)}" aria-label="${esc(nameOf(id) + (LABEL[st] ? '，' + LABEL[st] : ''))}">
      ${pic ? `<img class="gc-pic${art[id] ? ' art' : ''}" src="${esc(pic)}" alt="">` : face(id, 'l')}
      <span class="gc-name"><b>${esc(nameOf(id))}</b><small data-st="${esc(id)}">${st === 'on' ? bars : ''}${LABEL[st]}</small></span></button>`;
  }
  function meTile() {
    const s = C.voice || C.live ? 'on' : '';
    return `<div class="gc-tile me${C.video ? ' v' : ''}${s ? ' s-on' : ''}${C.cam ? ' cam' : ''}" id="gc-me">${C.video ? '<video id="gc-me-v" class="gc-pic" muted playsinline autoplay aria-label="你的鏡頭預覽"></video>' : ''}
      ${face('user', 'l')}<span class="gc-name"><b>${esc(me.name)}（你）</b><small id="gc-me-s"></small></span>
      ${C.video ? `<em class="gc-local">${ico('lock')}${C.cam ? '只在這台裝置預覽' : '鏡頭關著'}</em>` : ''}</div>`;
  }
  const ctl = (k, icon, label, on, cls = '') => `<button type="button" class="gc-ctl ${cls}" data-c="${k}"${on == null ? '' : ` aria-pressed="${!!on}"`} aria-label="${esc(label)}"><span>${ico(icon)}</span><small>${esc(label)}</small></button>`;
  function paint() {
    if (STATE !== 'call' || !C) return;
    const list = members(), n = list.length + 1, keepText = $('#gc-text')?.value, focus = document.activeElement?.id === 'gc-text', at = view.contains(document.activeElement) ? document.activeElement.dataset?.c : '';
    if (C.phase === 'held') {
      if (keepText?.trim()) C.draft = [keepText.trim(), C.draft].filter(Boolean).join(' ');
      view.innerHTML = `<header class="gc-top"><button type="button" class="wk-round" data-c="leave" aria-label="返回">${ico('back')}</button><span></span><span></span></header>
        <main class="gc-over"><div class="gc-faces">${list.slice(0, 6).map(id => face(id)).join('')}</div><h1>${esc(T('paused', '通話暫停中'))}</h1><p class="wk-num">${esc(G.title || '群組')} · ${clock(C.active)}</p>
        <p class="gc-note">${esc(C.why || '離開畫面時，麥克風、鏡頭、聲音和 TA 們的回覆都停了。')}回到通話後，會從剛才那句接著說。</p>
        <button type="button" class="wk-btn" data-c="back">${ico(C.video ? 'cam' : 'call')}回到通話</button><button type="button" class="wk-btn-ghost" data-c="hang">掛斷</button></main>`;
      return;
    }
    view.innerHTML = `<header class="gc-top on"><button type="button" class="wk-round" data-c="leave" aria-label="先回群聊，通話會暫停">${ico('down')}</button>
        <div class="gc-title"><b>${esc(G.title || '群組')}</b><small>${esc(heading())} · <span id="gc-time" class="wk-num">${clock(secs() * 1000)}</span>${private_() ? ' · 只看不記' : ''}</small></div>
        <button type="button" class="wk-round" data-c="lines" aria-label="逐字稿">${ico('list')}</button></header>
      ${C.crisis ? careHtml() : ''}
      <main class="gc-stage${n > 1 && n % 2 ? ' odd' : ''}" data-n="${n}">${list.map(tile).join('')}${meTile()}</main>
      <section class="gc-cap" id="gc-cap"></section>
      ${C.typing && C.micWhy ? `<p class="gc-why" role="status">${esc(C.micWhy)}</p>` : ''}
      <form class="gc-type" id="gc-type"${C.typing ? '' : ' hidden'}><textarea id="gc-text" rows="1" maxlength="2000" placeholder="打字說…" aria-label="打字說"></textarea><button type="submit" class="wk-round" aria-label="送出">${ico('send')}</button></form>
      <nav class="gc-bar${C.video ? ' v' : ''}" aria-label="通話控制">${ctl('mic', C.mic ? 'mic' : 'micoff', C.mic ? '麥克風' : '已靜音', !!C.mic)}${C.video ? ctl('cam', C.cam ? 'cam' : 'camoff', C.cam ? '鏡頭' : '鏡頭關', !!C.cam) : ''}
        ${ctl('sound', C.sound ? 'vol' : 'mute', C.sound ? '聲音' : '只看字', C.sound)}${ctl('typing', 'keys', '打字', C.typing)}${ctl('dir', 'dir', '導演', null, C.dir.scene || C.dir.hold.length || C.dir.manual ? 'dot' : '')}${ctl('hang', 'end', T('hang', '掛斷'), null, 'bad')}</nav>`;
    const v = $('#gc-me-v'); if (v && C.cam) { v.srcObject = C.cam; v.play?.().catch(() => {}); }
    const box = $('#gc-text'); if (box) { box.value = [C.draft, keepText].filter(Boolean).join(' '); C.draft = ''; if (focus) box.focus(); grow(box); }
    if (at) $(`.gc-ctl[data-c="${at}"]`)?.focus({ preventScroll: true });
    paintState();
  }
  function careHtml() {
    const list = C.crisis.help || [];
    return `<aside class="gc-care"><p>如果現在很難受，或人不安全，可以找真人幫忙。TA 們先不自己聊下去，只聽你說。</p>${list.map(x => `<a href="tel:${esc(String(x.phone).split('／')[0].replace(/[^\d+]/g, ''))}"><b>${esc(x.name)}</b><span class="wk-num">${esc(x.phone)}</span><small>${esc(x.note || '')}</small></a>`).join('')}</aside>`;
  }
  /** 只換會動的地方，不重畫格子（鏡頭預覽、輸入中的字不受影響） */
  function paintState() {
    if (STATE !== 'call' || !C || C.phase !== 'live') return;
    if (sheetOn === 'choir' && (C.crisis || C.cur || C.gen || C.queue.length || !C.sound)) closeSheet();
    const micLabel = $('[data-mic]', $('#gc-sheet-b'));
    if (micLabel) micLabel.textContent = C.mic ? '通話收音中' : '麥克風關閉';
    for (const el of $$('.gc-tile[data-id]')) {
      const id = el.dataset.id, st = stateOf(id), cls = [...el.classList].find(c => c.startsWith('s-')) || '';
      if (cls === (st ? 's-' + st : '')) continue;
      if (cls) el.classList.remove(cls); if (st) el.classList.add('s-' + st);
      $('small', el).innerHTML = (st === 'on' ? bars : '') + LABEL[st];
      el.setAttribute('aria-label', nameOf(id) + (LABEL[st] ? '，' + LABEL[st] : ''));
      if (st === 'on') el.scrollIntoView?.({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
    const meOn = C.voice || !!C.live; $('#gc-me')?.classList.toggle('s-on', meOn);
    const ms = $('#gc-me-s'); if (ms) ms.innerHTML = meOn ? bars + '說話中' : C.preparing ? '準備本機辨識' : C.mic ? '在聽你說' : C.typing ? '用打字' : '麥克風關著';
    caption(); if (sheetOn === 'dir') dirState();
  }
  function caption() {
    const box = $('#gc-cap'); if (!box) return;
    let who = '', text = '', sub = '', acts = '', cls = '';
    const mine = [C.acc, C.live].filter(Boolean).join('，');
    if (C.failed) { who = '這句沒送出'; text = C.failed.text; sub = C.failed.why; acts = '<button type="button" class="wk-btn" data-c="resend">再送一次</button><button type="button" class="wk-btn-ghost" data-c="unsend">放棄</button>'; cls = 'err'; }
    else if (C.fail) {
      const x = window.YWChatErr?.of(C.fail) || { title: C.fail.content.replace(/^（|）$/g, ''), hint: '', acts: ['retry'] };
      who = '沒有接上'; text = x.title.replace('這句沒有送出', '這次沒有回話'); sub = x.hint; cls = 'err';
      acts = (x.acts.includes('retry') ? '<button type="button" class="wk-btn" data-c="retry">再試一次</button>' : '') + (x.acts.some(a => a !== 'retry') ? '<button type="button" class="wk-btn-ghost" data-c="ai">去設定</button>' : '');
    } else if (C.pending&&!C.voice&&!C.live) {
      who=C.pending==='stop'||C.sense.paused?'等待指示':'等你說完';text=mine||'';
      acts='<button class="wk-btn-ghost" type="button" data-c="ready">繼續</button>';
    } else if (mine) { who = '你'; text = mine; }
    else if (C.cur) { who = nameOf(C.cur.m.sender); text = C.cur.m.content; sub = C.cur.m.meta?.sub || ''; }
    else if (C.gen || C.sending) { const t = [...C.thinking]; who = t.length === 1 ? nameOf(t[0]) + ' 在想' : 'TA 們在想'; cls = 'wait'; const l = lastSaid(); if (l) { text = l.content; } }
    else {
      const l = lastSaid(), ask = speakers().length && cfg().speakMode !== 'mention';
      if (C.none) { who = '這一輪沒有人接話'; text = cfg().speakMode === 'mention' ? '喊名字，或在導演面板請 TA 說。' : C.dir.hold.length ? '其他人都先不說話，到導演面板放行。' : '再說一句，或請某一位開口。'; }
      else if (l) { who = l.sender === 'user' ? '你' : nameOf(l.sender); text = l.content; sub = l.meta?.sub || ''; }
      else { who = '接通了'; text = C.mic ? '直接開口就好，TA 們在聽。' : '打字，或打開麥克風。'; }
      if (C.rested && l && ask) acts = `<button type="button" class="wk-btn-ghost" data-c="more">${ico('next')}${esc(T('more', '繼續聊'))}</button>`;
      cls = 'idle';
    }
    const html = `<button type="button" class="gc-line1" data-c="lines" aria-label="看逐字稿"><b>${esc(who)}</b><span>${esc(text)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</button>${acts ? `<div class="gc-acts">${acts}</div>` : ''}`;
    if (box.__h !== html || box.className !== 'gc-cap ' + cls) { box.__h = html; box.className = 'gc-cap ' + cls; box.innerHTML = html; }
  }

  // ---------- 抽屜：導演、逐字稿 ----------
  let sheetOn = '', sheetFrom = null;
  let practice = null, choirVersion = 0;
  function closeChoir() {
    choirVersion++;
    practice?.close();
    practice = null;
  }
  function choirPeople() {
    const muted = C.dir.hold;
    const ids = speakers().filter(id => !muted.includes(id));
    return C.dir.manual ? [...new Set([...C.dir.order.filter(id => ids.includes(id)), ...ids])] : ids;
  }
  async function choir() {
    if (sheetOn !== 'dir' || !C || C.phase !== 'live') return;
    const call = C;
    const ids = choirPeople();
    const available = () => C === call && call.sound && !call.voice && !call.live && !call.pending &&
      !(call.mic && TOP.YWSTT?.voice?.pending) &&
      !call.acc && !call.gen && !call.sending && !call.cutting && !call.cur && !call.queue.length && !call.crisis;
    if (ids.length < 2) return toast('至少需要兩位可以發言的 AI 角色。');
    if (!C.sound) return toast('請先打開通話聲音。');
    if (!available()) return toast('等這輪對話結束後再開始。');
    clearTimeout(C.idleT);
    C.autoLeft = 0;
    openSheet('choir', '角色合唱', '<p class="gc-note">正在準備本機音色…</p>');
    const version = ++choirVersion;
    const valid = () => version === choirVersion && sheetOn === 'choir' && C === call && call.phase === 'live' &&
      !retired && visible && W.isCurrentProfile();
    try {
      const mod = await import('./group-choir.mjs');
      if (!valid()) return;
      if (!available() || ids.some(id => !choirPeople().includes(id))) return closeSheet();
      practice = mod.choirSheet({
        body: $('#gc-sheet-b'), back: dirSheet, valid, available, esc,
        people: ids.map(id => ({id, name: nameOf(id), face: face(id, 's')})),
        mic: () => !!call.mic, playback: on => TOP.YWSTT?.playback?.(on),
        book: typeof TOP.YWSing?.rehearsal === 'function' ? key => TOP.YWSing.rehearsal(key) : null
      });
    } catch {
      if (valid()) {dirSheet(); toast('這台裝置暫時無法開啟合唱。');}
    }
  }
  function openSheet(kind, title, html) {
    if (sheetOn === 'choir') closeChoir();
    if (!sheetOn) sheetFrom = document.activeElement;
    sheetOn = kind; $('#gc-sheet-t').textContent = title; $('#gc-sheet-b').innerHTML = html;
    $('#gc-sheet-b').scrollTop = 0;
    $('#gc-scrim').hidden = false; const s = $('#gc-sheet'); s.hidden = false; void s.offsetWidth; s.classList.add('in'); $('#gc-scrim').classList.add('in');
    view.inert = true; $('[data-c="sheet-x"]', s).focus({ preventScroll: true });
  }
  function closeSheet() {
    if (!sheetOn) return;
    if (sheetOn === 'choir') closeChoir();
    sheetOn = ''; view.inert = false;
    const s = $('#gc-sheet'), d = $('#gc-scrim'); s.classList.remove('in'); d.classList.remove('in');
    setTimeout(() => { if (!sheetOn) { s.hidden = true; d.hidden = true; } }, 260);
    try { sheetFrom?.isConnected && sheetFrom.focus({ preventScroll: true }); } catch { /* 略過 */ }
  }
  function dirRows() {
    const D = C.dir, list = D.manual ? [...D.order.filter(id => members().includes(id)), ...members().filter(id => !D.order.includes(id))] : members();
    return list.map((id, i) => {
      const mute = has('muted', id), held = D.hold.includes(id), nm = esc(nameOf(id));
      return `<li data-id="${esc(id)}">${face(id, 's')}<span class="gc-dn"><b>${nm}</b><small></small></span>${mute ? '' : `
        <button type="button" class="gc-mini t" data-c="hold" data-id="${esc(id)}" aria-pressed="${held}">先別說</button>${D.manual ? `<button type="button" class="gc-mini" data-c="mv" data-id="${esc(id)}" data-v="-1" aria-label="${nm} 往前"${i ? '' : ' disabled'}>${ico('up')}</button><button type="button" class="gc-mini" data-c="mv" data-id="${esc(id)}" data-v="1" aria-label="${nm} 往後"${i < list.length - 1 ? '' : ' disabled'}>${ico('dn')}</button>` : `
        <button type="button" class="gc-mini t go" data-c="ask" data-id="${esc(id)}"${held ? ' disabled' : ''} aria-label="請 ${nm} 說">請 TA 說</button>`}`}</li>`;
    }).join('');
  }
  function dirSheet() {
    const D = C.dir;
    openSheet('dir', '導演', `<p class="gc-note">只影響這通電話，不會改群組設定。</p>
      ${seg('manual', [[false, '點名與安靜'], [true, '排順序']], D.manual, '導演方式')}
      <p class="gc-note" id="gc-dir-h">${D.manual ? '照這個順序往下輪，一輪最多 ' + Math.min(pref.max, speakers().length) + ' 位，先別說的跳過。切回去就照群組原本的方式。' : '「請 TA 說」會等現在這句說完。'}</p>
      <ol class="gc-dir">${dirRows()}</ol>
      ${speakers().length >= 2 ? '<button type="button" class="gc-choir-open" data-c="choir"><b>角色合唱</b><span>輪唱 · 和聲</span></button>' : ''}
      <label class="gc-scene"><span>場面指示</span><textarea id="gc-scene" rows="2" maxlength="160" placeholder="例如：忽然停電了，大家只剩手機的光">${esc(D.scene)}</textarea></label>
      <p class="gc-note">從下一輪開始生效，到你清掉為止。這段會交給模型當情境，不會當成你說的話，也不會出現在群聊。</p>
      <div class="gc-field"><span>一輪最多幾位說話</span>${seg('max', maxList(), Math.min(pref.max, Math.max(1, speakers().length)), '一輪最多幾位說話')}</div>
      ${cfg().speakMode === 'mention' ? '' : `<div class="gc-field"><span>你沒說話時，TA 們自己再聊</span>${seg('auto', autoList, pref.auto, 'TA 們自己再聊幾輪')}</div>`}
      <p class="gc-note wk-num" id="gc-used"></p>`);
    dirState();
  }
  function dirState() {
    for (const li of $$('.gc-dir li')) { const st = stateOf(li.dataset.id); li.className = st ? 's-' + st : ''; $('small', li).textContent = LABEL[st]; }
    const u = $('#gc-used'); if (u) u.textContent = `這通到現在：模型約 ${C.used.model} 次，語音 ${C.used.voice} 段。`;
  }
  function linesSheet() {
    const list = (C?.lines || []).filter(m => m.sender !== 'system' && !C.queue.includes(m));
    openSheet('lines', '逐字稿', list.length ? `<ol class="gc-lines">${list.map(m => `<li class="${m.sender === 'user' ? 'me' : ''}"><b>${esc(m.sender === 'user' ? '你' : nameOf(m.sender))}</b><p>${esc(m.content)}</p>${m.meta?.sub ? `<small>${esc(m.meta.sub)}</small>` : ''}</li>`).join('')}</ol><p class="gc-note">TA 們的台詞由 AI 生成，和群聊是同一份紀錄。</p>` : '<p class="gc-empty">還沒有人說話</p>');
    const b = $('#gc-sheet-b'); b.scrollTop = b.scrollHeight;
  }

  // ---------- 操作 ----------
  const grow = el => { el.style.height = 'auto'; el.style.height = Math.min(110, el.scrollHeight) + 'px'; };
  async function ask(id) {
    if (!C || C.phase !== 'live') return;
    C.dir.hold = C.dir.hold.filter(x => x !== id);
    if (C.gen || C.cur || C.queue.length || C.sending) { C.dir.next = C.dir.next === id ? '' : id; C.dir.next && toast(`這句說完，請${nameOf(id)}說。`); return paintState(); }
    closeSheet(); round(id);
  }
  function set(k, v) {
    if (k === 'manual') { C.dir.manual = v === 'true'; if (C.dir.manual && !C.dir.order.length) C.dir.order = speakers(); return dirSheet(); }
    pref[k] = k === 'max' || k === 'auto' ? Number(v) : k === 'video' ? v === 'true' : v;
    write(PREF, pref);
    if (STATE === 'lobby') { const y = $('.gc-lobby').scrollTop; lobby(); $('.gc-lobby').scrollTop = y; $(`[data-c="set"][data-k="${k}"][aria-checked="true"]`)?.focus({ preventScroll: true }); }
    else { if (k === 'auto') C.autoLeft = Math.min(C.autoLeft, pref.auto); const y = $('#gc-sheet-b').scrollTop; dirSheet(); $('#gc-sheet-b').scrollTop = y; }
  }
  const DO = {
    ready(){if(!C.pending||C.voice)return;C.sense.clear();C.pending='';if(C.acc)merge(0);else paintState();},
    reload: load, start, back, hang, choir, dir: dirSheet, lines: linesSheet, 'sheet-x': closeSheet,
    leave() { if (C?.phase === 'live') pause(); W.back(); },
    ai(b) { W.go('AI.html', b); },
    set(b) { set(b.dataset.k, b.dataset.v); },
    flip(b) { const k = b.dataset.k; pref[k] = !pref[k]; write(PREF, pref); const y = $('.gc-lobby').scrollTop; lobby(); $('.gc-lobby').scrollTop = y; $(`[data-c="flip"][data-k="${k}"]`)?.focus({ preventScroll: true }); },
    mic() { if (C.mic) { micOff(); C.wantMic = false; if (C.acc) merge(60); paint(); if (!C.acc) pump(); } else { C.wantMic = true; C.typing = false; micOn(); } },
    cam() { if (C.cam) { camOff(); C.wantCam = false; paint(); } else camOn(); },
    sound() { C.sound = !C.sound; pref.sound = C.sound; write(PREF, pref); if (!C.sound) { dropWarm(); if (C.cur) { const m = C.cur.m; stopLine(); C.queue.unshift(m); pump(); } } paint(); },
    typing() { C.typing = !C.typing; paint(); if (C.typing) $('#gc-text')?.focus(); else pump(); },
    who(b) { dirSheet(); $(`.gc-dir li[data-id="${CSS.escape(b.dataset.id)}"]`)?.scrollIntoView({ block: 'center' }); },
    more() { C.autoLeft = Math.max(0, pref.auto - 1); round(); },
    resend() { const f = C.failed; C.failed = null; say(f.text, f); },
    unsend() { C.draft = C.failed.text; C.failed = null; C.typing = true; paint(); $('#gc-text')?.focus(); },
    retry() {
      const mine=C, m = C.fail; if (!m) return; C.fail = null; C.sending = true; C.round = 0; C.rested = false; paintState();
      mine.job=W.api('/api/turns/' + encodeURIComponent(m.turnId) + '/retry-group', { method: 'POST', body: { messageId: m.id } })
        .then(() => { if (C===mine) C.used.model += costText().model; }, e => { if (C===mine) { C.fail = m; toast('沒辦法重試：' + (e?.message || '連線失敗')); } })
        .finally(() => { if (C===mine) { C.sending = false; paintState(); settle(); } });
    },
    hold(b) { const id = b.dataset.id, D = C.dir; D.hold = D.hold.includes(id) ? D.hold.filter(x => x !== id) : [...D.hold, id]; if (D.next === id) D.next = ''; $('.gc-dir').innerHTML = dirRows(); dirState(); paintState(); $(`[data-c="hold"][data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true }); },
    ask(b) { ask(b.dataset.id); },
    mv(b) {
      const D = C.dir, id = b.dataset.id, v = Number(b.dataset.v), list = $$('.gc-dir li').map(x => x.dataset.id), i = list.indexOf(id), j = i + v;
      if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; D.order = list; $('.gc-dir').innerHTML = dirRows(); dirState();
      const same = $(`[data-c="mv"][data-id="${CSS.escape(id)}"][data-v="${v}"]`); (same?.disabled ? $(`[data-c="mv"][data-id="${CSS.escape(id)}"][data-v="${-v}"]`) : same)?.focus({ preventScroll: true });
    },
    save: saveCard
  };
  document.addEventListener('click', e => {
    if (e.target.id === 'gc-scrim') return closeSheet();
    const b = e.target.closest?.('[data-c]'); if (!b || b.disabled || !Object.hasOwn(DO, b.dataset.c)) return;
    e.preventDefault(); DO[b.dataset.c](b);
  });
  document.addEventListener('input', e => {
    if (e.target.id === 'gc-scene' && C) { C.dir.scene = e.target.value.trim(); }
    if (e.target.id === 'gc-text') { grow(e.target); if (C?.phase === 'live' && drafting()) { clearTimeout(C.idleT); if (!C.cur && !C.queue.length && !C.gen && !C.sending && !C.rested) { C.rested = true; C.none = false; paintState(); } } }
  });
  function submit() { const el = $('#gc-text'), t = el?.value.trim(); if (!t || !C || C.sending) return; el.value = ''; grow(el); say(t); }
  document.addEventListener('submit', e => { if (e.target.id === 'gc-type') { e.preventDefault(); submit(); } });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && sheetOn) { e.preventDefault(); closeSheet(); return; }
    if (e.key === 'Enter' && e.target.id === 'gc-text' && !e.shiftKey && !e.isComposing && matchMedia('(pointer: fine)').matches) { e.preventDefault(); submit(); }
    if (e.key === 'Tab' && sheetOn) {
      const f = $$('button:not(:disabled),textarea,select:enabled,input:enabled,a[href]', $('#gc-sheet')).filter(el => el.getClientRects().length); if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
    }
  });

  // ---------- 看不到就停 ----------
  W.onVisibility(show => {
    visible=show;
    if (!show) { cancelStart(); cancelRead(); pause(); return; }
    if (retired) return;
    const want=target(), refresh=parked || want && want!==G?.id;
    parked=false;
    if (C?.phase==='held' && C.kept && (read(OPEN)?.id!==C.id || refresh && want!==G?.id)) {
      C.sense.close(); C=null;
      return load();
    }
    if (!C && (STATE==='loading' || refresh)) load();
  });
  const suspend=event=>{
    cancelStart();cancelRead();pause();
    if (C && event?.type==='wos:discard') { C.sense.close(); C=null; }
  };
  for (const type of ['pagehide','wos:park','wos:discard']) window.addEventListener(type,()=>{
    parked=type==='wos:park';
    suspend({type});
  });
  document.addEventListener('wos:discard',suspend);
  W.onOwnerChange(() => {
    retired=true;
    cancelStart(); cancelRead(); lastCall=null;
    clearTimeout(toastT); $('#gc-toast').textContent=''; $('#gc-sheet-b').replaceChildren();
    if (C) { C.phase='over'; quiet(); C.sense.close(); C=null; }
    G=null; chars={}; art={}; me={};
    closeSheet(); STATE='retired';
    view.innerHTML='<p class="gc-empty">帳號已變更，請重新打開群聊。</p>';
  });
  document.addEventListener('warmth:lang', () => { if (STATE==='lobby') lobby(); else paint(); });
})();
