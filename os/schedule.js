/* TA 的一天（os/Schedule.html 的邏輯）
   資料：GET /api/characters/:id/schedule → { name, today:[{time, activity, place, mood, busy}], tomorrow（排好了才有）, now（現在那一段的 time）,
         clock（TA 那邊現在幾點）, locked（關係還沒到，看不到行程時的說明）, routine（固定作息）, ai（false＝沒設定 AI，用範本排） }
   重新安排：POST /api/characters/:id/schedule/regen { day, date, revision }。通過檢查後才寫入。
   固定作息：PUT /api/characters/:id { data:{ routine } }（關掉＝routine:null）；只有自己建立的角色能改。
   忙的時候晚點回：GET 回傳 busyReplies；開關寫 PUT /api/characters/:id { data:{ busyReplies } }（後端 _FA 照這個在忙的時段晚點回）。
         只有自己建立的角色能改；官方角色照原本的規則，只能查看。關著的時候畫面不說「回覆會慢」，因為真的不會慢。 */
(function () {
  'use strict';
  var W = window.WOS || null;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var toast = function (m) { if (W && W.toast) W.toast(m); };
  var api = function (p, o) { return W && W.live ? W.api(p, o) : Promise.reject(new Error('要從餘溫主畫面打開才看得到')); };
  var lsGet = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var lsSet = function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 略過 */ } };
  var safeImg = function (u) { return typeof u === 'string' && /^(https?:|data:image\/|blob:|\/|\.\/)/i.test(u.trim()) ? u.trim() : ''; };
  var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
  var LAST = 'warmth.schedule.last';
  var DEF_RT = { wake: '07:30', work: '09:00', lunch: '12:00', off: '18:30', sleep: '23:30' };
  var RT_KEYS = [['wake', '起床'], ['work', '上班／上課'], ['lunch', '午餐'], ['off', '收工'], ['sleep', '睡覺']];
  var IC = {
    pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-6-5.2-6-10a6 6 0 0 1 12 0c0 4.8-6 10-6 10zM12 12.2a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z"/></svg>',
    lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 10.5h11v9h-11zM8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>',
    moon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z"/></svg>'
  };

  var chars = [], byId = new Map(), visible = [], id = '', data = null, day = 'today', sheet = null;
  var active = null, sheetFocus, sheetTimer, minute, frame, refresh, pending = false;
  var parked = false, covered = false, retired = false;
  function valid() { return !retired && W?.isCurrentProfile?.() !== false; }
  function foreground() { return valid() && !document.hidden && !parked && !covered; }
  function current(t) { return valid() && active === t && id === t.id && !t.ctrl.signal.aborted; }
  function cancel() {
    var t = active;
    active = null;
    if (t) t.ctrl.abort();
    $('sd-cancel').hidden = true;
    $('sd-line').setAttribute('aria-busy','false');
  }
  function begin(kind) {
    cancel();
    active = { id:id, kind:kind, ctrl:new AbortController() };
    $('sd-line').setAttribute('aria-busy', String(kind !== 'save' && kind !== 'busy'));
    $('sd-cancel').hidden = kind !== 'regen' && kind !== 'load';
    if (kind !== 'refresh') notice('');
    return active;
  }
  function finish(t) {
    if (!current(t)) return false;
    active = null;
    $('sd-line').setAttribute('aria-busy','false');
    $('sd-cancel').hidden = true;
    return true;
  }
  function notice(text,retry) {
    $('sd-error').textContent = text || '';
    $('sd-retry').hidden = !retry;
    $('sd-notice').hidden = !text;
  }
  function working() { return active?.kind === 'regen'; }
  function message(e,fallback) { return String(e?.message || fallback).slice(0,180); }

  // 角色列。只保留畫面附近的按鈕與大型頭像。相同區間不重建節點。
  const stride = 68, overscan = 5;
  var range = '', avatars = null;
  function initial(n) { var a = Array.from(String(n || 'T')); return a[a.length - 1] || 'T'; }
  function avatar(c, cls) {
    var u = safeImg(c.avatar);
    return '<span class="' + cls + '" aria-hidden="true">' + esc(initial(c.name)) + (u ? '<img loading="lazy" decoding="async" alt="" src="' + esc(u) + '" onerror="this.remove()">' : '') + '</span>';
  }
  async function loadAvatars(list) {
    avatars?.abort(); avatars = null;
    const ids = list.filter(c=>c.deferred).map(c=>c.id);
    if (!ids.length || !foreground()) return;
    const ctrl = avatars = new AbortController();
    try {
      for (let start=0; start<ids.length; start+=24) {
        const query = new URLSearchParams({view:'schedule'});
        ids.slice(start,start+24).forEach(k=>query.append('avatar',k));
        const rows = await api('/api/characters?'+query, {signal:ctrl.signal});
        if (ctrl !== avatars || !valid()) return;
        const items = new Map(rows.map(c=>[c.id,c]));
        for (const b of $('sd-chars').querySelectorAll('.sd-char')) {
          const row = items.get(b.dataset.id);
          if (row && safeImg(row.avatar)) b.firstElementChild.outerHTML=avatar({...row,name:charById(row.id)?.name},'sd-av');
        }
      }
    } catch { /* 行程仍可用，保留名字縮寫。 */ }
    finally { if (ctrl===avatars) avatars=null; }
  }
  // A list position is a display aid only. Filtering the strip never
  // renumbers namesakes or changes the id used in the route.
  function labelNamesakes() {
    const key=c=>String(c.name||'').normalize('NFKC').trim().toLocaleLowerCase();
    const counts=new Map(), order=new Map();
    for(const c of chars){
      const k=key(c);
      counts.set(k,(counts.get(k)||0)+1);
    }
    for(const c of chars){
      const k=key(c), n=(order.get(k)||0)+1;
      order.set(k,n);
      c.rank=counts.get(k)>1?n:0;
    }
  }
  function displayName(c) { return c?.rank ? (c.name||'TA')+'（'+c.rank+'）' : c?.name||'TA'; }
  function renderChars(focusIndex) {
    const box = $('sd-chars');
    box.hidden = chars.length < 2;
    if (box.hidden || !valid()) return;
    const width=box.clientWidth || 390, n=visible.length;
    const focus=Number.isInteger(focusIndex);
    const left = focus ? Math.max(0, Math.min(Math.max(0, n*stride+34-width),focusIndex*stride+51-width/2)) : box.scrollLeft;
    const lo=Math.max(0,Math.min(n,Math.floor(left/stride)-overscan));
    const hi=Math.min(n,Math.ceil((left+width)/stride)+overscan);
    const key=lo+':'+hi+':'+id;
    if (range === key && !focus) return;
    range=key;
    const list=visible.slice(lo,hi), roving=list.some(c=>c.id===id) ? id : list[0]?.id;
    const spacer=k=>k ? '<i aria-hidden="true" style="flex:0 0 '+(k*stride-6)+'px"></i>' : '';
    const inside=box.contains(document.activeElement) && document.activeElement.dataset.id;
    box.innerHTML = n ? spacer(lo)+list.map(function (c,i) {
      const on=c.id === id;
      return '<button type="button" role="tab" class="sd-char' + (on ? ' on' : '') +
        '" aria-selected="' + on + '" aria-setsize="'+n+'" aria-posinset="'+(lo+i+1)+'" tabindex="'+(c.id===roving?'0':'-1')+
        '" data-id="' + esc(c.id) + '" title="'+esc(displayName(c))+'" aria-label="'+esc(displayName(c))+'">' + avatar(c, 'sd-av') +
        '<span>' + (c.rank?'<b>'+c.rank+' · </b>':'') + esc(c.name) + '</span></button>';
    }).join('')+spacer(n-hi) : '<span class="sd-none" role="status">找不到符合的角色</span>';
    if (focus) box.scrollLeft = left;
    const target=focus ? visible[focusIndex]?.id : inside;
    if (target) {
      const buttons=[...box.querySelectorAll('.sd-char')];
      (buttons.find(b=>b.dataset.id===target) || buttons[0])?.focus({preventScroll:true});
    }
    loadAvatars(list);
  }
  function queueChars() {
    if (!frame && foreground()) frame=requestAnimationFrame(()=>{ frame=0; renderChars(); });
  }
  function filterChars(follow) {
    const query=$('sd-find').value.trim().toLocaleLowerCase();
    visible=query ? chars.filter(c=>c.name.toLocaleLowerCase().includes(query)) : chars;
    range='';
    const i=follow ? visible.findIndex(c=>c.id===id) : -1;
    const box=$('sd-chars');
    if (i<=0) box.scrollLeft=0;
    renderChars();
    if (i>0) {
      box.scrollLeft=Math.max(0,i*stride+51-box.clientWidth/2);
      renderChars();
    }
  }
  function charById(x) { return byId.get(x); }
  function path(actor) { return '/api/characters/'+encodeURIComponent(actor); }
  async function load(quiet) {
    if (!id || !valid() || (quiet && (active || sheet || !foreground()))) return;
    const t=begin(quiet?'refresh':'load');
    pending=false;
    if (!quiet) { data = null; renderLoading('正在讀取行程…'); }
    try {
      const query=quiet && peekAfterWeek ? '?peek=1' : '';
      peekAfterWeek=false;
      const d=await api(path(t.id)+'/schedule'+query,{signal:t.ctrl.signal});
      if (!current(t)) return;
      if (d?.id!==t.id) throw new Error('角色資料不符，請重新讀取');
      finish(t);
      data=d;
      notice('');
      render();
    } catch (e) {
      if (!finish(t)) return;
      if (!quiet || e?.status===403 || e?.status===404 || e?.status===409) {
        data=null;
        renderError(message(e,'讀不到行程'));
      } else notice('暫時無法更新，仍顯示上次讀取的行程。',true);
    }
  }
  function clearView() {
    document.title = 'TA 的一天';
    $('sd-routine').disabled=true;
    $('sd-line')._dayKey=$('sd-now')._dayKey=null;
    $('sd-line').replaceChildren();
    $('sd-acts').hidden=true;
    $('sd-day').parentNode.hidden=true;
    $('sd-empty').hidden=true;
    $('sd-foot').textContent='';
    const reply=$('sd-reply');
    if (reply) { reply.hidden=true; reply._k=null; reply.replaceChildren(); }
  }
  function renderLoading(msg) {
    clearView();
    $('sd-now').innerHTML='<div class="sd-wait"><i></i><span>'+esc(msg)+'</span></div>';
  }
  function renderError(msg) {
    clearTimeout(refresh);
    pending=false;
    clearView();
    $('sd-now').innerHTML='<div class="sd-msg"><b>現在看不到行程</b><span>'+esc(msg)+'</span></div>';
    notice('可以重新讀取，或選擇另一位角色。',true);
  }


  /* ───────── 畫面 ───────── */
  function curIndex(list) {
    if (!data || !data.now) return -1;
    for (var i = 0; i < list.length; i++) if (list[i].time === data.now) return i;
    return -1;
  }
  function localClock() { var d = new Date(); return p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  function mins(s) { var p = String(s || '').split(':'); return (+p[0] || 0) * 60 + (+p[1] || 0); }
  // 忙碌標籤：只有開了「忙的時候晚點回」才說回覆會晚；沒開就照常回，不嚇人。
  function busyOn() { return data?.busyReplies === true; }
  function busyTag(full) { return busyOn() ? '忙，回覆會晚一點' : full ? '忙碌中（仍會照常回覆）' : '忙碌中'; }
  function render() {
    var d = data;
    if (!d) return;
    $('sd-routine').disabled=!!d.locked || working();
    const char=charById(id);
    if (char && (char.name!==d.name || char.kind!==d.kind)) {
      char.name=d.name; char.kind=d.kind; labelNamesakes(); filterChars(false);
    }
    var name = char ? displayName(char) : d.name || 'TA';
    document.title = name + ' 的一天';
    var seg = $('sd-day').querySelectorAll('[data-day]');
    for (var i = 0; i < seg.length; i++) { var on = seg[i].getAttribute('data-day') === day; seg[i].setAttribute('aria-selected', String(on)); seg[i].classList.toggle('on', on); }
    $('sd-day').parentNode.hidden = !!d.locked;

    // 上面那張「現在」
    var now = $('sd-now');
    const currentKey=JSON.stringify([d.id,d.name,d.clock,d.now,d.resting,d.locked,d.revisions?.today,d.ai,d.timezone,busyOn()]);
    if (now._dayKey!==currentKey) {
      now._dayKey=currentKey;
      if (d.locked) {
        now.innerHTML = '<div class="sd-msg sd-locked">' + IC.lock + '<b>還看不到 ' + esc(name) + ' 的行程</b><span>' + esc(d.locked) + '</span></div>';
      } else {
        var ci = curIndex(d.today), it = ci >= 0 ? d.today[ci] : null;
        var away = d.timezone && Math.abs(mins(d.clock) - mins(localClock())) > 30 ? '（' + name + ' 那邊）' : '';
        if (it) {
          now.innerHTML = '<div class="sd-now-k"><span>現在 ' + esc(d.clock) + esc(away) + '</span>' + (d.resting ? '<em class="sd-busy">休息時段</em>' : it.busy ? '<em class="sd-busy">' + busyTag(true) + '</em>' : '<em class="sd-free">' + (busyOn() ? '有空，回得比較快' : '有空') + '</em>') + '</div>' +
            '<div class="sd-now-m">' + avatar({ name: name, avatar: d.avatar }, 'sd-av sd-av-l') + '<div><b>' + esc(it.activity) + '</b>' +
            '<span>' + (it.place ? IC.pin + esc(it.place) : '') + (it.mood ? '<i class="sd-mood">' + esc(it.mood) + '</i>' : '') + '</span></div></div>';
        } else {
          now.innerHTML = '<div class="sd-msg"><b>' + esc(name) + ' 今天還沒有行程</b><span>按下面的「重新安排今天」讓 TA 排一份。</span></div>';
        }
      }
    }

    // 時間軸
    var list = d.locked ? [] : day === 'today' ? d.today : (d.tomorrow || []);
    var idx = day === 'today' ? curIndex(list) : -1;
    const line=$('sd-line'), lineKey=JSON.stringify([d.id,day,d.revisions?.[day],idx,d.locked,list,busyOn()]);
    if (line._dayKey!==lineKey) {
      line._dayKey=lineKey;
      line.innerHTML = list.map(function (x, i) {
        var cls = i === idx ? ' now' : idx >= 0 && i < idx ? ' past' : '';
        return '<li class="sd-slot' + cls + (x.busy ? ' busy' : '') + '"' + (i === idx ? ' aria-current="time"' : '') + '>' +
          '<time>' + esc(x.time) + '</time><i class="sd-dot" aria-hidden="true"></i>' +
          '<div class="sd-body"><b>' + esc(x.activity) + '</b>' +
          ((x.place || x.mood || x.busy || i === idx) ? '<span class="sd-meta">' +
            (i === idx ? '<em class="sd-tag-now">現在</em>' : '') +
            (x.place ? '<span class="sd-place">' + IC.pin + esc(x.place) + '</span>' : '') +
            (x.mood ? '<i class="sd-mood">' + esc(x.mood) + '</i>' : '') +
            (x.busy ? '<em class="sd-busy">' + busyTag(false) + '</em>' : '') + '</span>' : '') +
          '</div></li>';
      }).join('');
    }
    var empty = $('sd-empty');
    if (!d.locked && d.unreadable?.[day]) {
      empty.hidden=false;
      empty.textContent='這天的行程無法讀取，原始資料已保留。可先備份，再決定是否重新安排。';
    } else if (!d.locked && day === 'tomorrow' && !d.tomorrow) {
      empty.hidden = false;
      empty.innerHTML = '<p>' + IC.moon + '明天的行程還沒排好。<br>通常到了明天，' + esc(name) + ' 才會決定要做什麼。</p>';
    } else if (!d.locked && !list.length) {
      empty.hidden = false; empty.innerHTML = '<p>這一天還沒有行程。</p>';
    } else empty.hidden = true;

    // 按鈕與說明
    var acts = $('sd-acts'), rb = $('sd-regen');
    acts.hidden = !!d.locked;
    const week=$('sd-week');
    if(week){
      week.hidden=!editable();
      week.disabled=working() || active?.kind==='busy';
      week.textContent='每週作息'+(d.weekly?.count?' · '+d.weekly.count+' 天':'');
    }
    renderReply();
    rb.querySelector('span').textContent = working() ? '停止安排' : day === 'today' ? '重新安排今天' : d.tomorrow ? '重新安排明天' : '先幫 TA 排明天';
    const label=weekLabel(day), single=!!d.once?.[day];
    if (label && !working()) rb.querySelector('span').textContent=(day==='today'||d.tomorrow?'重排':'安排')+(day==='today'?'今天':'明天')+' · '+(single?'單日':'')+label;
    $('sd-foot').textContent = d.locked ? '' :
      d.sources?.[day]==='once'?'這份行程依當時指定的單日作息在本機安排。修改或取消作息後，要重新安排才會替換這一天。':
      single?'這天有單日作息，會優先依'+label+'在本機安排。已排好的行程要另外重排才會改變。':
      d.sources?.[day]==='weekly'?'這份行程依當時指定的每週作息在本機安排。修改作息後，要重新安排才會替換這一天。':
      label?'這一天指定為'+label+'。下次安排會使用每週作息，不會呼叫模型。':
      d.sources?.[day]==='fallback' ? '這次無法取得 AI 行程，暫時按角色的職業與作息安排。可以稍後再重排。' : d.ai && d.sources?.[day]==='local'
      ? '這份行程是依照角色的職業與作息安排的。可以使用目前的 AI 服務重新安排。' : !d.ai
      ? '現在沒有接上 AI：行程照職業的範本排。到「我的 → 連線與服務 → AI 設定」接上之後，' + name + ' 會照自己的性格排一天。'
      : '行程每天排一次，聊天時 ' + name + ' 會照著說自己在做什麼' + (busyOn() ? '；忙的時段回覆會晚一點。' : '。') + (d.routine ? '有固定作息：' + d.routine.wake + ' 起床、' + d.routine.sleep + ' 睡覺。' : '');
  }

  /* ───────── 忙的時候晚點回 ───────── */
  function renderReply() {
    let box = $('sd-reply');
    if (!box) {   // 舊的 Schedule.html（快取）沒有這一塊：補在說明文字前面
      box = document.createElement('section');
      box.id = 'sd-reply'; box.className = 'sd-reply wk-card'; box.setAttribute('aria-label', '忙碌時的回覆');
      $('sd-foot').before(box);
    }
    const d = data;
    box.hidden = !d || !!d.locked;
    if (box.hidden) { box._k = null; box.replaceChildren(); return; }
    const can = editable(), on = busyOn(), saving = active?.kind === 'busy', name = d.name || 'TA';
    const key = JSON.stringify([d.id, on, can, saving, name]);
    if (box._k === key) return;
    box._k = key;
    const focused = box.contains(document.activeElement);
    box.innerHTML = '<div class="sd-row"><div><b>忙的時候晚點回</b><span>' +
      (on ? esc(name) + ' 在上班、開會、上課的時段收到訊息，可能先已讀，過一陣子才回，並說一聲剛才在忙。'
          : '關著：' + esc(name) + ' 忙的時候也照常回覆。打開後，忙的時段可能先已讀、晚一點才回。') +
      '</span></div><button type="button" class="wk-switch" id="sd-busy-on" role="switch" aria-checked="' + on + '" aria-label="忙的時候晚點回"' +
      (can && !saving ? '' : ' disabled') + '></button></div>' +
      (can ? '' : '<p class="sd-p sd-dim">這位角色照原本的規則回覆，這裡只能查看。</p>');
    if (focused) $('sd-busy-on')?.focus({ preventScroll: true });
  }
  async function saveBusy() {
    if (!valid() || !editable() || sheet || (active && active.kind !== 'refresh')) return;   // 背景更新中也能按（begin 會先停掉它）
    const want = !busyOn(), t = begin('busy');
    renderReply();
    try {
      const saved = await api(path(t.id), { method: 'PUT', signal: t.ctrl.signal, body: { data: { busyReplies: want } } });
      if (!current(t)) return;
      if (saved?.id !== t.id || (saved.data?.busyReplies === true) !== want) throw Error('無法核對儲存結果，請重新讀取');
      finish(t);
      data.busyReplies = want;
      lsSet('warmth.char.rev', JSON.stringify({ id: t.id, t: Date.now() }));
      render();
      toast(want ? (data.name || 'TA') + ' 忙的時候會晚點回' : (data.name || 'TA') + ' 忙的時候也照常回覆');
    } catch (e) {
      if (!finish(t)) return;
      if (e?.status === 403 || e?.status === 404) { data = null; renderError(message(e, '已無法修改這位角色')); return; }
      render();
      notice(message(e, '沒有存成功，請稍後重試'));
    }
  }

  /* ───────── 重新安排 ───────── */
  async function regen(which) {
    if (working() || !data || data.locked || !id || !valid()) return;
    const name=data.name || 'TA', t=begin('regen');
    const body={day:which, date:which==='today'?data.date:data.tomorrowDate, revision:data.revisions?.[which]};
    render();
    notice('正在安排'+(which==='today'?'今天':'明天')+'，完成前可繼續查看原行程。');
    try {
      const d=await api(path(t.id)+'/schedule/regen',{method:'POST',body,signal:t.ctrl.signal});
      if (!current(t)) return;
      if (d?.id!==t.id) throw Error('角色資料不符，請重新讀取');
      finish(t);
      notice('');
      data=d;
      render();
      toast(which==='tomorrow'?name+' 把明天排好了':name+' 重新安排了今天');
    } catch (e) {
      if (!finish(t)) return;
      if (e?.status===403 || e?.status===404) {
        data=null;
        renderError(message(e,'已無法查看這份行程'));
        return;
      }
      render();
      notice(message(e,'沒有排成功，請稍後重試'),true);
    }
  }

  function askRegen() {
    if (working()) { $('sd-cancel').click(); return; }
    if (!data || data.locked || !valid()) return;
    var which = day, name = data.name || 'TA';
    const label=weekLabel(which);
    const dateLabel=which==='today'?'今天':'明天';
    const existing=!!(data[which]?.length||data.unreadable?.[which]);
    if(label || ['weekly','once'].includes(data.sources?.[which])){
      const info=label?'將按'+(data.once?.[which]?'單日':'每週')+'作息的「'+label+'」在本機安排，不會使用模型。':
        '這天已恢復原作息。重新安排將使用'+(data.ai?'目前的模型，可能產生用量。':'職業與固定作息。');
      return openSheet('regen',(existing?'重新安排':'安排')+dateLabel+'？',
        '<p class="sd-p">'+esc(name)+' '+dateLabel+esc(info)+(existing?'這天已存的整份行程會被替換。':'')+'</p>'+
        '<div class="sd-btns"><button type="button" class="wk-btn-ghost" data-k="close">先不要</button><button type="button" class="wk-btn" data-k="regen" data-day="'+which+'">'+(existing?'確認重排':'確認安排')+'</button></div>');
    }
    if (which === 'tomorrow' && !data.tomorrow && !data.unreadable?.tomorrow) { regen('tomorrow'); return; }
    openSheet('regen', which === 'today' ? '重新安排今天？' : '重新安排明天？',
      '<p class="sd-p">' + esc(name) + (which === 'today' ? ' 今天' : ' 明天') + '的行程會整份重排：在哪裡、心情、什麼時候忙都可能不一樣。已經聊過的內容不會改。' + (data.ai ? '' : '<br>（現在沒有接上 AI，重排還是照範本，結果會差不多。）') + '</p>' +
      '<div class="sd-btns"><button type="button" class="wk-btn-ghost" data-k="close">先不要</button><button type="button" class="wk-btn" data-k="regen" data-day="' + which + '">重新安排</button></div>');
  }

  /* ───────── 每週作息 ───────── */
  let weekly=null, weekSequence=0, peekAfterWeek=false;
  async function openWeek() {
    if (sheet || !editable() || !foreground() || !id || (active && active.kind!=='refresh')) return;
    if (active?.kind==='refresh') cancel();
    const sequence=++weekSequence, actor=id;
    const current=()=>sequence===weekSequence && valid() && sheet==='week' && id===actor && editable();
    openSheet('week','每週作息','<p class="sd-p" role="status">正在載入作息…</p>');
    // Leaving the editor must not generate a new day just to refresh a label.
    peekAfterWeek=true;
    pending=true;
    try {
      const mod=await import(new URL('schedule-week.mjs',document.baseURI).href);
      if(!current())return;
      weekly=mod.open({
        root:$('sd-sheet-b'),heading:$('sd-sheet-t'),id:actor,name:displayName(charById(actor)),routine:data.routine,
        valid:current,api,foreground,context:data.weekContext,focusDate:day==='tomorrow'?data.tomorrowDate:data.date,
        done:()=>{if(current())closeSheet();},
        changed:()=>{if(current())pending=true;},
        denied:()=>{
          if(!current())return;
          closeSheet(); data=null;
          renderError('現在無法修改這位角色的每週作息，請重新讀取。');
        }
      });
    }catch{
      if(current()){
        closeSheet();
        notice('每週作息未能載入，請重新連線後再試。',true);
      }
    }
  }
  function backSheet() {
    return weekly?.back() || closeSheet();
  }
  function weekLabel(which) {
    return {rest:'休息日',study:'上課日',work:'工作日'}[data?.once?.[which] || data?.weekly?.[which]] || '';
  }

  /* ───────── 固定作息 ───────── */
  // 與其他復原項目共用分頁或使用者主動開啟的本機草稿儲存。
  const drafts = W?.draftStore?.('routine',512);
  function editable() { return !!data && !data.locked && ['custom','memorial'].includes(data.kind); }
  function readRoutine() {
    const values={};
    for (const [key] of RT_KEYS) values[key]=$('sd-rts').querySelector('[name="'+key+'"]').value;
    return {base:data.routine || null,enabled:$('sd-rt-on').getAttribute('aria-checked')==='true',values};
  }
  function keepRoutine() {
    if (sheet!=='routine' || !editable() || !valid() || active?.kind==='save') return;
    const stored=drafts?.saveNow(id,JSON.stringify(readRoutine()));
    if (!stored) $('sd-form-error').textContent='儲存空間不足，草稿可能只留在目前視窗。';
  }
  function openRoutine() {
    if (!data || data.locked || working() || !valid()) return;
    if (active?.kind==='refresh') cancel();
    const can=editable(), rt=data.routine || null, name=data.name || 'TA';
    let draft,feedback='';
    if (can) try {
      const raw=drafts?.get(id);
      if (raw) {
        const saved=JSON.parse(raw);
        if (!saved.values || typeof saved.enabled!=='boolean' || !RT_KEYS.every(([k])=>typeof saved.values[k]==='string')) throw Error();
        draft=saved;
        feedback=JSON.stringify(saved.base)===JSON.stringify(rt) ? '已恢復未儲存的草稿。' : '儲存的作息已變更。這裡保留你的草稿，請核對後再儲存。';
      }
    } catch { feedback='無法讀取作息草稿。正在顯示目前的設定。'; }
    const on=draft?.enabled ?? !!rt, v=draft?.values || rt || DEF_RT;
    const rows=RT_KEYS.map(([k,label])=>
      '<label class="sd-rt"><span>'+esc(label)+'</span><input class="wk-input" type="time" required name="'+k+'" value="'+esc(v[k] ?? DEF_RT[k])+'"'+(can?'':' disabled')+'></label>'
    ).join('');
    openSheet('routine','固定作息',
      '<p class="sd-p">開啟後，'+esc(name)+' 會從下次排行程起，依照這五個時間安排一天。關閉時會依職業和性格自動安排。</p>'+
      (data.weekContext ? '<p class="sd-p">有單日或每週作息時，會先用單日作息，再用每週作息。</p>' : '')+
      '<div class="sd-row"><div><b>固定作息</b><span>'+(on?'已開啟':'自動安排')+'</span></div><button type="button" class="wk-switch" id="sd-rt-on" role="switch" aria-checked="'+on+'" aria-label="固定作息"'+(can?'':' disabled')+'></button></div>'+
      '<div class="sd-rts" id="sd-rts"'+(on?'':' hidden')+'>'+rows+'</div>'+
      '<p id="sd-form-error" class="sd-p" role="status">'+esc(feedback)+'</p>'+
      (can ? '<div class="sd-btns"><button type="button" class="wk-btn-ghost" data-k="close">稍後再改</button><button type="button" class="wk-btn" data-k="saveRt">儲存</button></div>'+
        '<button type="button" class="sd-link" data-k="resetRt">捨棄草稿，讀取已儲存的作息</button>' :
        '<p class="sd-p sd-dim">這位角色的作息只能查看。可以在角色設定中複製為自己的角色。</p>'));
  }
  async function saveRoutine() {
    if (!valid() || !editable() || active || sheet!=='routine') return;
    const draft=readRoutine(), rt=draft.enabled ? draft.values : null;
    const bad=rt && RT_KEYS.find(([k])=>!/^([01]\d|2[0-3]):[0-5]\d$/.test(rt[k]));
    if (bad) {
      $('sd-form-error').textContent='請填寫正確的'+bad[1]+'時間。';
      $('sd-rts').querySelector('[name="'+bad[0]+'"]').focus();
      return;
    }
    keepRoutine();
    const controls=$('sd-sheet-b').querySelectorAll('button:not([data-k=close]),input');
    controls.forEach(el=>el.disabled=true);
    const t=begin('save');
    try {
      const saved=await api(path(t.id),{method:'PUT',signal:t.ctrl.signal,body:{data:{routine:rt},previousRoutine:draft.base}});
      if (!current(t)) return;
      if (saved?.id!==t.id || JSON.stringify(saved.data?.routine || null)!==JSON.stringify(rt)) throw Error('無法核對儲存結果，請重新讀取');
      finish(t);
      drafts?.saveNow(t.id,'');
      lsSet('warmth.char.rev',JSON.stringify({id:t.id,t:Date.now()}));
      data.routine=rt;
      render();
      openSheet('afterRt','作息存好了','<p class="sd-p">從下一次排行程開始照'+(rt?'新的作息':'職業自動安排')+'。'+
        (data.weekContext?'單日與每週作息仍會優先使用。':'')+'要現在就讓 '+esc(data.name || 'TA')+' 重新安排今天嗎？</p>'+
        '<div class="sd-btns"><button type="button" class="wk-btn-ghost" data-k="close">先不用</button><button type="button" class="wk-btn" data-k="regen" data-day="today">重新安排今天</button></div>');
    } catch (e) {
      if (!finish(t)) return;
      controls.forEach(el=>el.disabled=false);
      if (e?.status===409 || e?.status===403 || e?.status===404) {
        closeSheet();
        data=null;
        renderError(message(e,'請重新讀取後核對'));
        return;
      }
      $('sd-form-error').textContent=message(e,'沒有存成功，請稍後重試');
    }
  }


  /* ───────── 抽屜 ───────── */
  function openSheet(kind,title,html) {
    clearTimeout(sheetTimer);
    if (!sheet) sheetFocus=document.activeElement;
    sheet=kind;
    $('sd-sheet-t').textContent=title;
    $('sd-sheet-b').innerHTML=html;
    $('sd-sheet-b').scrollTop=0;
    $('sd-scrim').hidden=$('sd-sheet').hidden=false;
    $('sd-sheet').inert=false;
    $('sd-scroll').inert=$('sd-back').parentElement.inert=true;
    $('sd-sheet-x').focus({preventScroll:true});
    requestAnimationFrame(()=>{
      if (sheet) { $('sd-sheet').classList.add('on'); $('sd-scrim').classList.add('on'); }
    });
  }
  function closeSheet() {
    if (!sheet) return false;
    if (sheet==='week') {
      ++weekSequence;
      weekly?.stop(); weekly=null;
      $('sd-sheet-t').removeAttribute('tabindex');
    }
    if (active?.kind==='save') { cancel(); pending=true; }
    sheet=null;
    $('sd-sheet').inert=true;
    $('sd-scroll').inert=$('sd-back').parentElement.inert=false;
    $('sd-sheet').classList.remove('on');
    $('sd-scrim').classList.remove('on');
    if (sheetFocus?.isConnected) sheetFocus.focus({preventScroll:true});
    sheetFocus=null;
    sheetTimer=setTimeout(()=>{
      $('sd-sheet').hidden=$('sd-scrim').hidden=true;
      $('sd-sheet-b').replaceChildren();
    },matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 380);
    if (pending) queueUpdate();
    return true;
  }
  function pick(x,follow=false) {
    if (!x || !valid() || !charById(x) || (x===id && data)) return;
    closeSheet();
    cancel();
    peekAfterWeek=false; id=x; day='today'; lsSet(LAST,id);
    $('sd-scroll').scrollTop=0;
    if (follow) { $('sd-find').value=''; filterChars(true); }
    else renderChars();
    load();
  }
  function takeTarget() {
    try {
      const want=sessionStorage.getItem('warmth.schedule.char');
      sessionStorage.removeItem('warmth.schedule.char');
      return want;
    } catch { return ''; }
  }
  async function start(want) {
    if (!valid()) return;
    const t=begin('list');
    renderLoading('正在找角色…');
    try {
      const list=await api('/api/characters?view=schedule',{signal:t.ctrl.signal});
      if (!finish(t)) return;
      chars=(Array.isArray(list)?list:[]).filter(c=>c?.id && c.kind!=='npc');
      byId=new Map(chars.map(c=>[c.id,c]));
      labelNamesakes();
      $('sd-search').hidden=chars.length<12;
      if (!chars.length) { id=''; filterChars(false); renderError('還沒有角色。先到「聊天」認識一位角色吧。'); return; }
      const preferred=takeTarget() || want || lsGet(LAST);
      data=null;
      pick(charById(preferred)?preferred:chars[0].id,true);
    } catch(e) {
      if (finish(t)) renderError(message(e,'讀不到角色'));
    }
  }

  $('sd-back').addEventListener('click',()=>{ if (!backSheet()) { cancel(); if(W?.back) W.back(); else history.back(); } });
  $('sd-week')?.addEventListener('click',openWeek);
  $('sd-routine').addEventListener('click',openRoutine);
  $('sd-regen').addEventListener('click',askRegen);
  $('sd-scroll').addEventListener('click',e=>{ if (e.target.closest('#sd-busy-on:not([disabled])')) saveBusy(); });
  $('sd-scrim').addEventListener('click',backSheet);
  $('sd-sheet-x').addEventListener('click',backSheet);
  $('sd-retry').addEventListener('click',()=>data ? load() : start(id));
  $('sd-cancel').addEventListener('click',()=>{
    if (!active) return;
    cancel();
    if (data) { render(); notice('已停止安排。',true); }
    else renderError('已停止讀取。');
  });
  $('sd-chars').addEventListener('click',e=>{
    const b=e.target.closest('[data-id]');
    if (b) pick(b.dataset.id);
  });
  $('sd-chars').addEventListener('keydown',e=>{
    const b=e.target.closest('[data-id]');
    if (!b) return;
    const index=visible.findIndex(c=>c.id===b.dataset.id);
    const target={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:visible.length-1}[e.key];
    if (target===undefined) return;
    e.preventDefault();
    const i=Math.min(visible.length-1,Math.max(0,target));
    // 移動焦點不連續呼叫模型。按 Enter 或空白鍵才選取。
    renderChars(i);
  });
  $('sd-chars').addEventListener('scroll',queueChars,{passive:true});
  const resizer=typeof ResizeObserver!=='undefined' ? new ResizeObserver(queueChars) : null;
  resizer?.observe($('sd-chars'));
  $('sd-find').addEventListener('input',e=>{ if (!e.isComposing) filterChars(false); });
  $('sd-find').addEventListener('compositionend',()=>filterChars(false));
  $('sd-find').addEventListener('keydown',e=>{
    if (e.key==='Enter' && !e.isComposing && visible.length) { e.preventDefault(); pick(visible[0].id); }
  });
  $('sd-day').addEventListener('click',e=>{
    const b=e.target.closest('[data-day]');
    if (b && data && !data.locked) { day=b.dataset.day; render(); }
  });
  $('sd-day').addEventListener('keydown',e=>{
    if (e.key==='ArrowLeft' || e.key==='ArrowRight') {
      e.preventDefault();
      const b=$('sd-day').querySelector('[aria-selected=false]');
      b?.click(); b?.focus();
    }
  });
  $('sd-sheet-b').addEventListener('input',keepRoutine);
  $('sd-sheet-b').addEventListener('click',e=>{
    const b=e.target.closest('[data-k],#sd-rt-on');
    if (!b || b.disabled || !sheet || !valid()) return;
    if (b.id==='sd-rt-on') {
      const on=b.getAttribute('aria-checked')!=='true';
      b.setAttribute('aria-checked',String(on));
      $('sd-rts').hidden=!on;
      b.parentNode.querySelector('span').textContent=on?'已開啟':'自動安排';
      keepRoutine();
      return;
    }
    const k=b.dataset.k;
    if (k==='close') closeSheet();
    else if (k==='regen') { const dd=b.dataset.day || 'today'; closeSheet(); day=dd; regen(dd); }
    else if (k==='saveRt') saveRoutine();
    else if (k==='resetRt' && confirm('捨棄這位角色尚未儲存的作息草稿？')) {
      drafts?.saveNow(id,'');
      closeSheet(); load();
    }
  });
  document.addEventListener('keydown',e=>{ if (e.key==='Escape' && !e.isComposing && backSheet()) e.preventDefault(); });
  if (W) {
    const prev=W.handleBack;
    W.handleBack=()=>backSheet() || (prev ? prev.call(W) : false);
  }
  function queueUpdate() {
    clearTimeout(refresh);
    if (pending && foreground() && !sheet && data && !active) refresh=setTimeout(()=>{
      if (pending && data && !active && !sheet && foreground()) load(true);
    },0);
  }
  function tick() {
    clearTimeout(minute);
    if (foreground()) minute=setTimeout(()=>{
      if (data && !active && !sheet) load(true);
      tick();
    },60025-Date.now()%60000);
  }
  function suspend() {
    weekly?.hideActivities('離開畫面後已收起活動時段，可重新比對。');
    clearTimeout(minute); clearTimeout(refresh);
    if (frame) cancelAnimationFrame(frame);
    frame=0; range='';
    avatars?.abort(); avatars=null;
    if (active?.kind==='refresh') cancel();
  }
  function resume() {
    if (!foreground()) return;
    tick();
    queueChars();
    const target=takeTarget();
    if (target && target!==id) {
      if (charById(target)) pick(target,true);
      else { closeSheet(); start(target); }
    } else if (data && !active && !sheet) { pending=true; queueUpdate(); }
  }
  function stop() {
    if(sheet==='week') closeSheet();
    suspend(); cancel();
    clearTimeout(sheetTimer); resizer?.disconnect();
  }
  document.addEventListener('visibilitychange',()=>document.hidden?suspend():resume());
  document.addEventListener('wos:hidden',()=>{ parked=true; suspend(); });
  document.addEventListener('wos:covered',()=>{ covered=true; suspend(); });
  document.addEventListener('wos:shown',()=>{ parked=false; resume(); });
  document.addEventListener('wos:uncovered',()=>{ covered=false; resume(); });
  window.addEventListener('wos:discard',()=>{ retired=true; stop(); });
  window.addEventListener('pagehide',e=>{ if (e.persisted) suspend(); else { retired=true; stop(); } });
  window.addEventListener('pageshow',e=>{ if (e.persisted) resume(); });
  W?.listenHost?.('yw:phone-permission',event=>{
    if (!event.detail || event.detail===id) weekly?.hideActivities();
  });
  W?.on?.(event=>{
    if (weekly && ((event?.type==='schedule' && event.characterId===id) ||
        (event?.type==='refresh' && /^(?:an:|characters|social|feed|life:|privacy|pause|proactive|relationship:)/.test(event.scope||''))))
      weekly.hideActivities();
    const relevant=(event?.type==='schedule' && event.characterId===id) ||
      (event?.type==='refresh' && (event.scope==='all' || event.scope==='relationship:'+id));
    if (sheet==='week' && relevant && event?.type==='refresh') {
      closeSheet();
      data=null;
      renderError('角色或授權已改變，請重新核對。');
      return;
    }
    if (relevant && valid() && !active) {
      pending=true; queueUpdate();
    }
  });
  W?.onOwnerChange?.(()=>{
    retired=true; stop(); closeSheet();
    data=null; chars=[]; visible=[]; byId.clear();
    id=''; $('sd-find').value='';
    $('sd-chars').replaceChildren(); $('sd-sheet-b').replaceChildren();
    renderError('帳號已切換，請重新開啟。');
    notice(''); $('sd-search').hidden=true;
  });
  tick();
  start();
})();
