/* 生命檔案（os/LifeFile.html 的邏輯）
   資料：GET /api/characters/:id/life（index.app.js 的 ywLifeView；只讀，不叫模型、不跑每天的生活循環）
     → { id, name, kind, story, growth:{ self, relationship, interestHistory }, experiences:{ items, next, kinds, counts, total },
         interests, goals, artifacts, dreams, engine:{ npc, emotion, chatted, model, dailyLife, lifeWhy, started, since, why } }
   經歷翻頁：同一個網址帶 before＝上一頁的 next、kinds＝種類、limit＝60（只取 experiences）；「達成的目標」帶 kinds=growth&limit=20。
   出處（每一塊都標）：人生故事＝作者設定；src ai／unknown（改版前的）＝AI 生成（模擬，用詞跟 yw-angel.js 的 genLabel 一樣）；template＝AI 沒有寫成，只有紀錄（後端不給內文）；
     record 與興趣、目標、關係＝依資料整理。
   社交足跡（GET …/life/social）另行同意，按下開啟、關閉才會 PUT。查看原文前會再次驗證權限。
   會寫資料的只有使用者按下去的：這不像 TA（POST …/self/:version/veto）、打開情緒引擎（PUT data.emotion）、
     存成我的版本（先問一次，確定了才 PUT data.timeline；背景故事不改，之後在角色設定存檔時 os/create.js 才會照它的規則接一段在背景故事後面）。
   請 AI 依背景整理成時間軸：按了才呼叫 POST /api/ai/design，只能重新排背景故事裡已經寫的事；結果標「AI 生成」（草稿，還沒存）；按「存成我的版本」先問一次，確定了才只存 data.timeline（背景故事一個字都不改），不按就不存。
   進來的角色：sessionStorage「warmth.life.char」（聊天室資料卡、角色搜尋、記憶館；「warmth.life.tab」指定先開哪一頁，記憶館給 growth）、
     網址 ?c=角色編號（&tab=）、上次看的（localStorage「warmth.life.last」）。
   查看來源（2026-12-17，L2）：經歷、達成與放下的目標每一筆都有「查看來源」→ 抽屜：從哪裡來、誰寫的；
     記憶足跡（「記下了 N 件事」）列出同一次整理記下的記憶（GET /api/characters/:id/life/source?fp=），可以「更正」（PUT /api/memories/:id，
     舊的說法留在記憶館標成已更正）、「刪除」（DELETE，可以「復原」＝POST /api/memories/:id/restore）；
     「這段不對」：把這筆從生命檔案拿掉（POST …/life/hide，設定 life:hidden:<角色>，足跡本身不刪），寫了哪裡不對就存成一則你寫的記憶；
     「拿掉的經歷」（GET …/life/hidden）可以一筆一筆「復原」（POST …/life/unhide）。都是使用者按了才寫，不叫模型。 */
(function () {
  'use strict';
  const W = window.WOS || null;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = (m) => { try { if (W && W.toast) W.toast(m); } catch (e) { /* 略過 */ } };
  const api = (p, o) => (W && W.live ? W.api(p, o) : Promise.reject(new Error('要從餘溫主畫面打開才看得到')));
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* 略過 */ } };
  const safeImg = (u) => (typeof u === 'string' && /^(https?:|data:image\/|blob:|\/|\.\/)/i.test(u.trim()) ? u.trim() : '');
  const chars = (s) => Array.from(String(s == null ? '' : s));
  const enc = encodeURIComponent;
  const msg = (e, f) => String((e && e.message) || f).slice(0, 180);
  const KEY = 'warmth.life.char', TAB_KEY = 'warmth.life.tab', LAST = 'warmth.life.last', PAGE = 60, TL_HEAD = '人生時間軸：';
  const EDITABLE = { custom: 1, memorial: 1, official: 1 };

  /* ───────── 圖示（1.6 細線） ───────── */
  const P = {
    leaf: 'M5 19c0-8 5-13 14-14-1 9-6 14-14 14zM5 19l7-7', pen: 'M4 20l4-1 10.5-10.5a2.1 2.1 0 0 0-3-3L5 16l-1 4zM13.5 6.5l3 3',
    flag: 'M6.5 21V4M6.5 4.5h10.5l-2.2 3.8 2.2 3.7H6.5', heart: 'M12 19.5s-7-4.4-7-9.6A3.9 3.9 0 0 1 12 7.6a3.9 3.9 0 0 1 7 2.3c0 5.2-7 9.6-7 9.6z',
    home: 'M4.5 11 12 4.5l7.5 6.5M6.5 9.5v10h11v-10M10 19.5v-5h4v5', phone: 'M7.2 4.5h2.6l1.3 3.6-1.8 1.2a11 11 0 0 0 5.4 5.4l1.2-1.8 3.6 1.3v2.6a1.7 1.7 0 0 1-1.8 1.7A15.5 15.5 0 0 1 5.5 6.3a1.7 1.7 0 0 1 1.7-1.8z',
    tool: 'M15 5.5a4 4 0 0 0-5 5L4.5 16a2 2 0 0 0 2.8 2.8l5.5-5.5a4 4 0 0 0 5-5l-2.4 2.4-2.4-.6-.6-2.4z', gift: 'M4.5 10h15v3.5h-15zM6 13.5v6h12v-6M12 10v9.5M12 10c-1.6-3.6-5-3.6-5-1.4 0 1.4 2.4 1.4 5 1.4zM12 10c1.6-3.6 5-3.6 5-1.4 0 1.4-2.4 1.4-5 1.4z',
    mark: 'M7 4.5h10v15l-5-3.5-5 3.5z', book: 'M5 5.5A2 2 0 0 1 7 4h12v14H7a2 2 0 0 0-2 2zM5 20V5.5M9 8h6',
    globe: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM3.5 12h17M12 3.5c2.2 2.3 3.3 5.2 3.3 8.5s-1.1 6.2-3.3 8.5c-2.2-2.3-3.3-5.2-3.3-8.5s1.1-6.2 3.3-8.5z',
    post: 'M5 4.5h14v15H5zM8 9h8M8 12.5h8M8 16h5', clock: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 7.5V12l3 2', chat: 'M5 6h14v10H10l-4 3.5V16H5z',
    packet: 'M6 3.5h12v17H6zM6 8c3.5 2.6 8.5 2.6 12 0M12 10.6a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z', pin: 'M12 20.5s-6-5.2-6-10a6 6 0 0 1 12 0c0 4.8-6 10-6 10zM12 12.2a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z',
    shield: 'M12 3.5 5 6.5v5c0 4.4 3 7.6 7 9 4-1.4 7-4.6 7-9v-5z', dot: 'M12 13.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
    spark: 'M12 4.5l1.6 4.4 4.4 1.6-4.4 1.6L12 16.5l-1.6-4.4-4.4-1.6 4.4-1.6zM18.2 15.6l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6z',
    list: 'M9 7h10M9 12h10M9 17h10M5 7h.01M5 12h.01M5 17h.01', gap: 'M5 12h2.5M10.75 12h2.5M16.5 12H19',
    moon: 'M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z', check: 'M5.5 12.5l4 4 9-9', right: 'M9.5 6l6 6-6 6'
  };
  const svg = (k, cls) => '<svg viewBox="0 0 24 24" aria-hidden="true"' + (cls ? ' class="' + cls + '"' : '') + '><path d="' + (P[k] || P.dot) + '"/></svg>';

  /* 出處標籤：一律有字＋圖示（不只靠顏色） */
  const SRC = { author: ['作者設定', 'pen'], ai: ['AI 生成（模擬）', 'spark'], record: ['依資料整理', 'list'], tpl: ['AI 沒有寫成，只有紀錄', 'gap'], draft: ['AI 生成', 'spark'] };
  const tag = (k) => { const m = SRC[k] || SRC.record; return '<span class="lf-src" data-src="' + k + '">' + svg(m[1]) + '<span>' + m[0] + '</span></span>'; };
  const srcOf = (s) => (s === 'template' ? 'tpl' : s === 'record' ? 'record' : 'ai');   // unknown（改版前的資料，多半是模型寫的）當 AI 生成標

  /* 足跡種類 */
  const KINDS = {
    life: ['生活', 'leaf'], artifact: ['作品', 'pen'], growth: ['目標', 'flag'], couple: ['情侶空間', 'heart'], home: ['小家', 'home'], call: ['通話', 'phone'],
    tool: ['幫你做事', 'tool'], order: ['禮物', 'gift'], memory: ['記憶', 'mark'], diary: ['日記與信', 'book'], world: ['世界', 'globe'], post: ['動態', 'post'],
    plan: ['計畫', 'clock'], message: ['主動訊息', 'chat'], gift: ['紅包', 'packet'], outing: ['出門', 'pin'], system: ['系統', 'shield']
  };
  const kindOf = (k) => KINDS[k] || ['其他', 'dot'];

  /* ───────── 日期 ───────── */
  const p2 = (n) => (n < 10 ? '0' : '') + n;
  const dt = (t) => new Date(+t || 0);
  const md = (t) => { const d = dt(t); return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日'; };
  const ymd = (t) => { const d = dt(t); return d.getFullYear() === new Date().getFullYear() ? md(t) : d.getFullYear() + ' 年 ' + md(t); };
  const hm = (t) => { const d = dt(t); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };
  const dots = (t) => { const d = dt(t); return d.getFullYear() + '.' + p2(d.getMonth() + 1) + '.' + p2(d.getDate()); };
  const monthOf = (t) => { const d = dt(t); return d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月'; };
  const iso = (t) => { try { return dt(t).toISOString(); } catch (e) { return ''; } };

  /* ───────── 狀態 ───────── */
  const S = { id: '', d: null, tab: 'story', ex: null, gfp: null, open: {}, draft: null, list: null, avatar: {}, stale: false, src: null, hid: null };
  let job = null, seq = 0, retired = false, parked = false, covered = false, sheetOn = false, sheetMode = '', sheetFocus = null, sheetTimer = 0, io = null;
  const valid = () => !retired && (!W || !W.isCurrentProfile || W.isCurrentProfile() !== false);
  const ed = () => !!(S.d && EDITABLE[S.d.kind]);
  const nameOf = () => (S.d && S.d.name) || 'TA';

  function notice(text) {
    $('lf-error').textContent = text || '';
    $('lf-notice').hidden = !text;
  }

  /* ───────── 讀資料 ───────── */
  // A profile can finish loading after a correction in another open
  // window. Check before applying the first page and every continuation.
  let historyEpoch=0;
  async function readLife(id,q,options){
    for(let attempt=0;attempt<2;attempt++){
      const epoch=historyEpoch;
      const result=await api(lifeUrl(id,q),options);
      if(!valid() || options?.signal?.aborted)throw new DOMException('Closed','AbortError');
      if(epoch===historyEpoch)return result;
    }
    throw new Error('生活紀錄剛有變更，請重新讀取。');
  }
  function lifeUrl(id, q) { return '/api/characters/' + enc(id) + '/life' + (q ? '?' + q : ''); }
  // tab：要先打開哪一頁（story／growth／exp／aims／dreams）；換了角色、沒指定就從「人生故事」開始
  async function load(id, quiet, tab) {
    if (!id || !valid()) return;
    if (job) job.abort();
    const ctrl = job = new AbortController(), my = ++seq, keep = quiet && S.d && S.d.id === id;
    if (!keep) { S.d = null; S.ex = null; S.gfp = null; S.open = {}; S.draft = null; renderLoading(); }
    notice('');
    try {
      const d = await readLife(id, 'limit=' + PAGE, { signal: ctrl.signal });
      if (my !== seq || !valid()) return;
      if (!d || d.id !== id) throw new Error('角色資料不符，請重新讀取');
      job = null;
      S.id = id; S.d = d; lsSet(LAST, id);
      S.ex = { kind: '', items: d.experiences.items.slice(), next: d.experiences.next, loading: false, err: '' };
      S.gfp = null;
      if (S.draft && (S.draft.id !== id || (d.story.timeline || []).length)) S.draft = null;
      if (!keep) { S.tab = TAB_HTML[tab] ? tab : 'story'; $('lf-scroll').scrollTop = 0; }
      render();
      avatarOf(id);
    } catch (e) {
      if (my !== seq || (e && e.name === 'AbortError')) return;
      job = null;
      if (keep) { notice('暫時無法更新，仍顯示上次讀到的內容。'); return; }
      renderError(e && e.status === 404 ? '找不到這位角色，可能已經刪除了。' : msg(e, '讀不到生命檔案'));
    }
  }
  async function loadList() {
    if (S.list || !valid()) return S.list;
    try {
      const rows = await api('/api/characters?view=schedule');
      S.list = (Array.isArray(rows) ? rows : []).filter((c) => c && c.id && c.kind !== 'npc');
    } catch (e) { S.list = null; }
    $('lf-who').disabled = !(S.list && S.list.length > 1);
    return S.list;
  }
  async function avatarOf(id) {
    if (S.avatar[id] !== undefined) { paintAvatar(); return; }
    const list = await loadList(), row = list && list.find((c) => c.id === id);
    if (!row) { S.avatar[id] = ''; return; }
    if (row.avatar) { S.avatar[id] = safeImg(row.avatar); paintAvatar(); return; }
    if (!row.deferred) { S.avatar[id] = ''; return; }
    try {
      const r = await api('/api/characters?view=schedule&avatar=' + enc(id));
      S.avatar[id] = safeImg(Array.isArray(r) && r[0] && r[0].avatar);
    } catch (e) { S.avatar[id] = ''; }
    paintAvatar();
  }
  function paintAvatar() {
    const box = document.querySelector('#lf-cover .lf-av'), u = S.avatar[S.id];
    if (!box || !u || box.querySelector('img')) return;
    const img = document.createElement('img');
    img.alt = ''; img.decoding = 'async'; img.src = u;
    img.addEventListener('error', () => img.remove());
    box.appendChild(img);
  }

  /* ───────── 畫面：封面 ───────── */
  function initial(n) { const a = chars(n || 'T'); return a[a.length - 1] || 'T'; }
  const KIND_LABEL = { custom: '自訂角色', memorial: '紀念角色', official: '內建角色', npc: '劇情角色' };
  function bday(b) { const m = /^(\d{1,2})-(\d{1,2})$/.exec(String(b || '')); return m ? (+m[1]) + ' 月 ' + (+m[2]) + ' 日' : String(b || ''); }
  function statusLine() {
    const e = S.d.engine || {}, rel = (S.d.growth && S.d.growth.relationship) || {}, met = rel.days > 0 ? '認識第 ' + rel.days + ' 天。' : '';
    if (e.npc) return '劇情角色只在劇情裡出現，沒有自己的生活紀錄。';
    if (!e.emotion) return met + '情緒引擎關著，TA 自己的生活不會往前走。';
    // A character can have simulated days before the first private message.
    // Only the date in the header belongs to the life record.
    if (e.chatted === false) {
      if (e.started || S.d.soul?.status === 'running') return lifeText('recordBeforeChat','TA 已有生活紀錄。你們還沒在私聊說過話。');
      return lifeText('beforeChat','TA 還沒有生活紀錄。你們還沒在私聊說過話。');
    }
    if (e.started && e.since) return met + '從 ' + ymd(e.since) + '開始記錄 TA 自己的生活' + (e.model ? '。' : '；現在沒接上真的模型，新的紀錄只會留下固定句。');
    return met + 'TA 自己的生活還沒開始記錄。';
  }

  const GAUGES = { mood:'心情',energy:'精力',focus:'專注力',social:'社交意願',satisfaction:'生活滿足感',stress:'壓力' };
  const CAUSES = { instruction:'指定安排',schedule:'日程',energy:'補充精力',fatigue:'休息',need:'日常需求',mood:'心境',interest:'興趣',goal:'個人目標',weather:'城市天氣',event:'活動' };
  const lifeText = (key,base) => window.WarmthI18n?.t('soul.'+key,base) || base;
  function soulCurve(series, through) {
    if (!series.length) return '';
    const latest=series[series.length-1];
    // The axis ends at read time. A missing or filtered tail stays
    // blank, rather than moving the last available observation to now.
    const end = Number.isFinite(through) ? through : latest.at;
    let path = '', dots='', prev = 0;
    for (const s of series) {
      const x = (235 - 230 * (end - s.at) / 864e5).toFixed(2), y = (31 - .26*s.mood).toFixed(2);
      path += (prev && s.at - prev <= 3600000 ? 'L' : 'M') + x + ' ' + y;
      dots += '<circle cx="'+x+'" cy="'+y+'" r="1.75"/>';
      prev = s.at;
    }
    const stamp = t => {
      const d = dt(t);
      return d.getFullYear()+'/'+p2(d.getMonth()+1)+'/'+p2(d.getDate())+' '+hm(t);
    };
    const title = esc(lifeText('sampleToday','近 24 小時心情'));
    const label = esc(lifeText('samples','查看取樣紀錄（{n}）').replace('{n}',series.length));
    const role = esc(lifeText('sampleRole','TA 當時'));
    const note = esc(lifeText('sampleNote','由新到舊，先列你的裝置時間。有記下當時的時差，才附上 TA 的時間。空白時段沒有取樣。'));
    function offset(n) {
      const v=Math.abs(n);
      return 'UTC'+(n<0?'−':'+')+Math.floor(v/60)+(v%60?':'+p2(v%60):'');
    }
    const rows = series.slice().reverse().map(({at,mood,role:r})=>{
      const other=r && Number.isInteger(r.offset) ? '<small>'+role+' '+esc(r.day.replace(/-/g,'/'))+' '+esc(r.clock)+' '+offset(r.offset)+'</small>' : '';
      return '<div><dt><time datetime="'+esc(iso(at))+'">'+esc(stamp(at))+' '+offset(-dt(at).getTimezoneOffset())+'</time>'+other+'</dt><dd>'+Number(mood)+'%</dd></div>';
    });
    return '<ul class="lf-spark"><li><span class="lf-sp-n">'+title+'</span>'+
      '<span class="lf-sp-w"><svg class="lf-sp" viewBox="0 0 240 36" preserveAspectRatio="none" aria-hidden="true">'+
      '<path class="base" vector-effect="non-scaling-stroke" d="M5 31H235"/><path class="ln" vector-effect="non-scaling-stroke" d="'+path+'"/>'+dots+'</svg></span>'+
      '<b class="wk-num">'+Number(latest.mood)+'%</b></li></ul>'+
      '<details class="lf-week lf-readings" data-part="readings"><summary>'+label+'</summary><p class="lf-note">'+note+'</p><dl tabindex="0" aria-label="'+title+'">'+rows.join('')+'</dl></details>';
  }
  function soulWeek(s) {
    if (!s.days?.length) return '';
    const txt=(k,base,n,v)=>String(window.WarmthI18n?.t('soul.'+k,base) || base)
      .replace('{n}',n).replace('{v}',v);
    const trend=s.state?.trend;
    const compare=!window.WarmthSoulDay?.compare || !Number.isSafeInteger(s.born)?'':
      s.days.length>1?'<button type="button" class="lf-link" data-no-press data-a="soul-pair">'+
        esc(txt('compare','比較兩天'))+'</button>':
        '<p class="lf-note">'+esc(txt('needTwo','至少要有兩天可查看的紀錄，才能比較。'))+'</p>';
    const rows=s.days.slice().reverse().map(d=>{
      const mean=Number.isInteger(d.mood) ? txt('mean','平均心情 {v}%（{n} 筆）',d.samples,d.mood) : '';
      const work=d.activities.map(x=>x.label+' '+txt('duration','{n} 分鐘',x.minutes)).join(' · ');
      const review=window.WarmthSoulDay&&Number.isSafeInteger(s.born)?
        '<button type="button" class="lf-link" data-no-press data-a="soul-review" data-day="'+esc(d.day)+'">'+
        esc(txt('review','回看這一天'))+'</button>':'';
      return '<p class="lf-note"><b>'+esc(d.day)+'</b>'+esc(mean ? ' · '+mean : '')+'<br>'+esc(work)+'</p>'+review;
    });
    return '<details data-part="week" class="lf-week"><summary>'+esc(txt('week','近 7 天的生活紀錄'))+'</summary>'+
      '<p class="lf-note">'+esc(txt('note','按角色當地日期整理。只計入已模擬的時段，缺少取樣時不估算心情。'))+'</p>'+
      (trend ? '<p class="lf-note"><b>'+esc(txt('trend','近期心境 {v}%（{n} 日平均）',trend.days,trend.mood))+'</b></p>' : '')+
      compare+rows.join('')+'</details>';
  }
  function soulHtml(s) {
    if (!s || s.status==='off') return '';
    if (s.status==='clock' && Number.isSafeInteger(s.until)) {
      const value=new Date(s.until).toLocaleString();
      const note=window.WarmthI18n?.t('soul.clock') || '裝置時間早於已儲存的生活紀錄（{at}）。請核對時間，校時後再開啟。';
      return '<p class="lf-note" role="status" data-soul-clock>'+esc(note.replace('{at}',value))+'</p>';
    }
    const note = { locked:'行程尚未開放，生活狀態保密。', paused:'自主生活已暫停。', pending:'尚未有近期的模擬紀錄。' }[s.status];
    if (note) return '<p class="lf-note">'+note+'</p>';
    if (!s.metrics || (!s.activity && !s.filtered)) return '';
    const h = (s.history || []).slice().reverse(), last = h[0];
    const motive = s.activity && last && last.action===s.activity.action && s.asOf-last.at<=3600000 ? CAUSES[last.reason] : '';
    const title = (s.activity ? '模擬活動 · '+s.activity.label+(motive?'（'+motive+'）':'') : lifeText('liveValues','目前的模擬數值'))+' · '+hm(s.asOf);
    const filtered = s.filtered ? '<p class="lf-note" data-history-filter>'+esc(lifeText('removedDay','有生活經歷已拿掉。相關日期的軌跡、心情取樣和平均值已收起。即時數值仍依目前的模擬狀態顯示。'))+'</p>' : '';
    const meters = Object.keys(GAUGES).filter(k=>Number.isFinite(s.metrics[k]))
      .map(k=>meter({name:GAUGES[k],value:s.metrics[k],percent:true})).join('');
    const state = s.state;
    const mood = state ? [state.label, state.recent==null ? '' : '近 6 小時平均 '+state.recent+'%',
      state.baseline==null ? '' : '平常心情 '+state.baseline+'%'].filter(Boolean).join(' · ') : '';
    return '<details data-part="now"><summary>'+esc(title)+'</summary><p class="lf-note">本機模擬，背景依裝置狀態更新。數值為估算。</p>' +
      (s.intention ? '<p class="lf-note">想法示例（規則模擬）「'+esc(s.intention)+'」</p>' : '')+
      '<div class="lf-acts"><button type="button" class="lf-link" data-a="soul-schedule">生活日程</button>'+
      '<button type="button" class="lf-link" data-a="soul-phone">手機與日記</button>'+
      '<button type="button" class="lf-link" data-a="soul-relation">關係與成長</button></div>'+
      '<ul class="lf-meters">'+meters+'</ul>'+(mood ? '<p class="lf-note">'+esc(mood)+'</p>' : '')+filtered+soulCurve(s.curve || [],s.curveThrough)+
      soulWeek(s)+(h.length ? '<details data-part="trail"><summary>近 24 小時生活軌跡</summary><ol>'+h.map(x=>'<li>'+esc(md(x.at)+' '+hm(x.at)+' · '+x.label+' · '+(CAUSES[x.reason]||'日常需求'))+'</li>').join('')+'</ol></details>' : '')+'</details>';
  }
  // The sticky tabs move as the cover grows. Preserve the position within
  // the article, without pulling a reader who is still looking at the cover.
  function anchorArticle() {
    const sc=$('lf-scroll'), pin=$('lf-pin');
    if (!sc?.scrollTop || !pin) return null;
    const offset=sc.scrollTop-pin.offsetTop;
    if (offset<0) return null;
    return ()=>{
      const target=pin.offsetTop+offset;
      if (Math.abs(sc.scrollTop-target) > .5) sc.scrollTop=target;
    };
  }
  let soulRevision = 0, soulQueued = false;
  // Only refresh this part of the profile. Never reset its open editor or pagination.
  function updateSoul(drop) {
    const el = $('lf-soul');
    ++soulRevision;
    if (drop && el) {
      const restore=anchorArticle();
      el.replaceChildren();
      if (S.d) S.d.soul = null;
      restore?.();
    }
    if (retired || parked || covered || document.hidden) { S.stale=true; return; }
    if (soulQueued) return;
    soulQueued = true;
    queueMicrotask(async () => {
      soulQueued = false;
      const id=S.id, data=S.d, rev=soulRevision, box=$('lf-soul');
      if (!id || !box || !data || !valid()) return;
      try {
        const waiting=data.engine && !data.engine.started;
        const r = await api(lifeUrl(id,waiting?'view=soul&cover=1':'view=soul'));
        if (!valid() || data!==S.d || rev!==soulRevision || id!==S.id || r?.id!==id || box!==$('lf-soul')) return;
        const since=waiting && r.soul?.status==='running' ? r.cover?.since : null;
        const first=Number.isSafeInteger(since) && since>0 && since<864e13;
        if (!first && data.soul && JSON.stringify(data.soul)===JSON.stringify(r.soul)) return;
        const restore=anchorArticle();
        const open=new Set(Array.from(box.querySelectorAll('details[open]'),x=>x.dataset.part));
        const oldList=box.querySelector('.lf-readings dl');
        const listTop=oldList?.scrollTop||0, listFocus=oldList && document.activeElement===oldList;
        data.soul=r.soul;
        if (first) {
          data.engine.started=true;
          data.engine.since=since;
          const stamp=document.createElement('span');
          stamp.className='lf-cv-date wk-num';
          stamp.textContent=dots(since)+' 起';
          document.querySelector('#lf-cover .lf-cv-k')?.append(stamp);
        }
        const subtitle=document.querySelector('#lf-cover .lf-cv-s');
        if (subtitle && (first || data.engine?.chatted === false)) {
          const text=statusLine();
          if (text!==subtitle.textContent) subtitle.textContent=text;
        }
        box.innerHTML=soulHtml(data.soul);
        box.querySelectorAll('details').forEach(x=>{x.open=open.has(x.dataset.part);});
        const newList=box.querySelector('.lf-readings dl');
        if(newList && open.has('readings')){
          newList.scrollTop=listTop;
          if(listFocus)newList.focus({preventScroll:true});
        }
        restore?.();
      } catch { if (id===S.id && rev===soulRevision) S.stale=true; }
    });
  }
  function coverHtml() {
    const d = S.d, st = d.story || {}, e = d.engine || {};
    const age = st.age == null ? '' : String(st.age).trim();
    const facts = [['生日', st.birthday ? bday(st.birthday) : ''], ['年紀', age ? (/^\d+$/.test(age) ? age + ' 歲' : age) : ''], ['職業', st.occupation || ''], ['住在', st.district || '']]
      .filter((f) => String(f[1]).trim());
    return '<div class="lf-cv-k"><span class="wk-kicker">人物檔案</span>' + (e.since ? '<span class="lf-cv-date wk-num">' + dots(e.since) + ' 起</span>' : '') + '</div>' +
      '<div class="lf-cv-m"><span class="lf-av" aria-hidden="true"><span>' + esc(initial(d.name)) + '</span></span>' +
      '<div class="lf-cv-n"><h2>' + esc(d.name) + '</h2><span>' + esc(KIND_LABEL[d.kind] || '角色') + '</span></div></div>' +
      (facts.length ? '<div class="lf-cv-fw">' + tag('author') + '<dl class="lf-cv-f">' + facts.map((f) => '<div><dt>' + f[0] + '</dt><dd>' + esc(f[1]) + '</dd></div>').join('') + '</dl></div>' : '') +
      '<p class="lf-cv-s">' + esc(statusLine()) + '</p><div id="lf-soul">' + soulHtml(d.soul) + '</div>'+
      (d.kind==='custom' || d.kind==='official' ? '<button type="button" class="lf-out-entry" data-a="out-open" aria-haspopup="dialog">'+
        svg('globe')+'<b>社交足跡</b><span>活動與相遇</span>'+svg('right')+'</button>' : '');
  }

  /* ───────── 共用的小零件 ───────── */
  const HEADS = {
    story: ['i.', '人生故事', '作者為 TA 寫下的過去：背景故事、人生時間軸、身邊的人。'],
    growth: ['ii.', '成長', '你們的關係走到哪裡、TA 怎麼看自己、在意的事怎麼變。'],
    exp: ['iii.', '經歷', 'TA 做過的事、你們一起經歷的事，照時間排好；夢不算經歷，另外放在「夢境」。'],
    aims: ['iv.', '興趣與目標', 'TA 自己的生活裡在意什麼、正在練什麼、寫下了什麼。'],
    dreams: ['v.', '夢境', 'TA 睡著時自己做的夢，最多留最近 14 個；最後面是你們在「夢境」裡一起演的其他世界線。']
  };
  function head(k, extra) {
    const h = HEADS[k];
    return '<header class="lf-sh"><i class="lf-num" aria-hidden="true">' + h[0] + '</i><h2>' + h[1] + '</h2><p>' + h[2] + '</p>' + (extra || '') + '</header>';
  }
  function card(title, src, body, cls) {
    return '<section class="lf-card' + (cls ? ' ' + cls : '') + '"><header class="lf-ch"><h3>' + esc(title) + '</h3>' + (src ? tag(src) : '') + '</header>' + body + '</section>';
  }
  function empty(r) {
    if (!r) return '';
    const acts = (r.a ? [r.a] : []).concat(r.b ? [r.b] : []);
    return '<div class="lf-empty"><b>' + esc(r.t) + '</b><p>' + esc(r.p) + '</p>' + (acts.length ? '<div class="lf-acts">' + acts.map((a, i) =>
      '<button type="button" class="' + (i ? 'lf-link' : 'wk-btn-ghost lf-act') + '" data-a="' + a[0] + '">' + esc(a[1]) + '</button>').join('') + '</div>' : '') + '</div>';
  }
  function prose(text, k, limit) {
    const t = String(text || ''), long = chars(t).length > (limit || 180) || t.split('\n').length > 6, open = !!S.open[k];
    return '<div class="lf-prose' + (long && !open ? ' clamp' : '') + '" id="lf-p-' + esc(k) + '">' + esc(t) + '</div>' +
      (long ? '<button type="button" class="lf-link lf-more-t" data-a="expand" data-k="' + esc(k) + '" aria-expanded="' + open + '" aria-controls="lf-p-' + esc(k) + '">' + (open ? '收起' : '展開全文') + '</button>' : '');
  }

  /* 資料可能是空的原因（照實說）＋一個真的動作 */
  const A_CHAT = ['chat', '去跟 TA 聊天'];
  function reason(scope, what) {
    const e = S.d.engine || {}, w = e.why || [], has = (k) => w.indexOf(k) >= 0;
    if (has('npc')) return { t: '這是劇情角色', p: '劇情角色只在劇情裡出現，沒有自己的生活，所以這裡不會有紀錄。' };
    if (has('emotionOff')) return { t: '情緒引擎關著', p: 'TA 的情緒引擎被關掉了，自己的生活不會往前走，這裡也不會多出新的紀錄。', a: ['emotion-on', '打開情緒引擎'] };
    if (scope === 'exp') {
      if (has('unchatted')) return { t: '你們還沒在私聊說過話', p: '經歷會照時間記下 TA 做過的事、你們一起做過的事。你還沒在私聊跟 TA 說過話，所以這裡還是空的。', a: A_CHAT };
      if (has('lifeOff')) return lifeOff();
      if (has('noModel')) return noModel('TA 每天的生活紀錄');
      return null;
    }
    if (scope === 'ai') {
      if (has('unchatted')) return { t: '你們還沒在私聊說過話', p: what + '要等你們在私聊聊過，才會請 AI 寫。', a: A_CHAT };
      if (has('noModel')) return noModel(what);
    }
    if (has('notStarted')) return { t: 'TA 自己的生活還沒開始', p: 'TA 自己的生活還沒開始記錄，所以這裡還是空的。跟 TA 聊聊，生活就會慢慢往前走。', a: A_CHAT };
    return null;
  }
  function lifeOff() {
    const why = (S.d.engine || {}).lifeWhy;
    const p = why === 'none' ? '「誰可以主動找你」選了「全部都不要」，背景不會替任何角色記每天的生活。'
      : why === 'unchatted' ? '「誰可以主動找你」只開給你主動聊過的角色；你還沒跟 TA 聊過，背景不會替 TA 記每天的生活。'
        : '這位角色的「主動找你」關著，背景不會替 TA 記每天的生活。';
    return { t: '沒有替 TA 記每天的生活', p: p, a: ['proactive', '打開「誰可以主動找你」'] };
  }
  function noModel(what) {
    return { t: '還沒接上真的模型', p: what + '要請 AI 寫。現在沒接上真的模型，只會留下固定句，不會寫出內容。', a: ['ai', '去 AI 設定'] };
  }

  /* ───────── i. 人生故事 ───────── */
  function tlList(nodes, draft) {
    return '<ol class="lf-tl' + (draft ? ' draft' : '') + '">' + nodes.map((n) => '<li><span class="lf-tl-p">' + esc(n.p || '（沒寫時期）') + '</span><p>' + esc(n.t) + '</p>' +
      (n.warn ? '<span class="lf-warn">這段有些字在背景故事裡找不到，存之前看一下</span>' : '') + '</li>').join('') + '</ol>';
  }
  function draftHtml() {
    const dr = S.draft, off = S.d.kind === 'official';
    if (dr.st === 'run') return '<div class="lf-wait" role="status"><i aria-hidden="true"></i><span>AI 正在照時間整理背景故事…</span><button type="button" class="lf-link" data-a="draft-stop">停止</button></div>';
    if (dr.st === 'err') return empty({ t: '這次沒有整理出來', p: dr.err, a: ['draft', '再試一次'], b: ['draft-drop', '不要了'] });
    const busy = dr.st === 'saving', ask = dr.st === 'confirm' || busy;
    const acts = ask
      ? '<div class="lf-ask" role="group" aria-labelledby="lf-ask-t"><p id="lf-ask-t"><b>把這 ' + dr.nodes.length + ' 段存成「' + esc(nameOf()) + '」的人生時間軸？</b>只會加上人生時間軸，背景故事一個字都不改；' + (off ? '存的是只屬於你的這一份，內建的原始設定不會變。' : '之後可以在角色設定再改。') + '</p>' +
        '<div class="lf-acts lf-draft-acts"><button type="button" class="wk-btn" data-a="draft-yes"' + (busy ? ' disabled' : '') + '>' + (busy ? '正在存…' : '確定存') + '</button>' +
        '<button type="button" class="wk-btn-ghost" data-a="draft-no"' + (busy ? ' disabled' : '') + '>再想想</button></div></div>'
      : '<div class="lf-acts lf-draft-acts"><button type="button" class="wk-btn" data-a="draft-save">存成我的版本</button>' +
        '<button type="button" class="wk-btn-ghost" data-a="draft-drop">不要這份草稿</button></div>';
    return '<p class="lf-note">這是 AI 只用背景故事裡已經寫的事、照時間重新排的草稿，<b>還沒有存</b>。</p>' +
      tlList(dr.nodes, true) + acts;
  }
  function timelineCard() {
    const st = S.d.story || {}, tl = st.timeline || [];
    if (tl.length) return card('人生時間軸', 'author', tlList(tl));
    if (S.draft && S.draft.id === S.d.id) return card('人生時間軸', 'draft', draftHtml(), 'lf-draft');
    const bg = String(st.background || '').trim(), can = ed();
    return card('人生時間軸', 'author', empty(!can ? { t: '沒有人生時間軸', p: '作者沒有替 TA 寫人生時間軸。' }
      : bg ? { t: '還沒有人生時間軸', p: '作者還沒把 TA 的經歷照時間排好。可以到角色設定自己寫，或請 AI 只用背景故事裡已經寫的事排一份草稿；按了才會請 AI，整理好先給你看，按「存成我的版本」才會存。', a: ['draft', '請 AI 依背景整理成時間軸'], b: ['set', '到角色設定寫'] }
        : { t: '還沒有人生時間軸', p: '作者還沒寫 TA 的人生時間軸。', a: ['set', '到角色設定寫'] }));
  }
  function storyHtml() {
    const st = S.d.story || {}, bg = String(st.background || '').trim();
    let h = head('story');
    h += card('背景故事', 'author', bg ? prose(bg, 'bg', 220) : empty(ed() ? { t: '還沒有背景故事', p: '作者還沒寫 TA 的背景故事。', a: ['set', '到角色設定補上'] } : { t: '沒有背景故事', p: '作者沒有替 TA 寫背景故事。' }));
    h += timelineCard();
    const circle = (st.circle || []).filter((c) => c && c.name);
    if (circle.length) h += card('身邊的人', 'author', '<ul class="lf-people">' + circle.map((c) => '<li><span class="lf-pav" aria-hidden="true">' + esc(initial(c.name)) + '</span><div><b>' + esc(c.name) + '</b>' + (c.role ? '<span>' + esc(c.role) + '</span>' : '') + (c.line ? '<p>' + esc(c.line) + '</p>' : '') + '</div></li>').join('') + '</ul>');
    const likes = (st.likes || []).filter(Boolean), dis = (st.dislikes || []).filter(Boolean);
    if (likes.length || dis.length) h += card('喜歡與不喜歡', 'author', (likes.length ? '<div class="lf-pref"><span class="lf-pref-k">喜歡</span><ul class="lf-chips">' + likes.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' : '') +
      (dis.length ? '<div class="lf-pref"><span class="lf-pref-k">不喜歡</span><ul class="lf-chips">' + dis.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' : ''));
    const sec = (st.secrets || []).filter((x) => x && x.text), kept = +st.secretsKept || 0;
    if (sec.length || kept) h += card('說出口的秘密', 'author', (sec.length ? '<ul class="lf-secrets">' + sec.map((x) => '<li>' + esc(x.text) + '</li>').join('') + '</ul>' : '') +
      '<p class="lf-foot">' + (sec.length ? '作者寫下的秘密，TA 在聊天裡跟你說過的才會出現在這裡。' : '') + (kept ? '還有 ' + kept + ' 個秘密 TA 還沒跟你說。' : '') + '</p>');
    return h;
  }

  /* ───────── ii. 成長 ───────── */
  function relCard() {
    const r = S.d.growth && S.d.growth.relationship;
    if (!r || (S.d.engine || {}).npc) return '';
    if (!r.enabled) return card('和你的關係', 'record', empty({ t: '關係成長關著', p: '這位角色的「關係成長」關著：你們的關係不會一階一階往前走。要打開，到聊天室點 TA 的頭像，在「TA 的世界」打開「養成模式」。', a: ['chat', '回到和 TA 的聊天'] }));
    if (!r.started) return card('和你的關係', 'record', empty({ t: '你們還沒開始累積', p: '在私聊說過話之後，這裡會記下你們的關係走到哪一步。', a: A_CHAT }));
    const names = r.stageNames || [], cur = Math.max(0, Math.min(names.length - 1, +r.stage || 0));
    let h = '<ol class="lf-steps" aria-label="關係的階段">' + names.map((n, i) => '<li class="' + (i < cur ? 'done' : i === cur ? 'on' : '') + '"' + (i === cur ? ' aria-current="step"' : '') + '><i aria-hidden="true"></i><span>' + esc(n) + '</span></li>').join('') + '</ol>';
    h += '<div class="lf-rel"><b>現在是「' + esc(r.stageName || names[cur] || '') + '」</b><span>' + (r.stageSince ? '從 ' + ymd(r.stageSince) + '開始' : '') + '</span>' + (r.days > 0 ? '<span>認識第 ' + r.days + ' 天</span>' : '') + '<span>好感 ' + Math.round(+r.points || 0) + '</span></div>';
    const log = (r.log || []).slice(0, 6);
    if (log.length) h += '<h4 class="lf-sub">最近的變化</h4><ul class="lf-log">' + log.map((x) => { const v = Math.round(+x.delta || 0); return '<li><time class="wk-num">' + esc(md(x.at)) + '</time><span>' + esc(x.reason || '') + '</span><em class="wk-num' + (v < 0 ? ' neg' : '') + '">' + (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) + '</em></li>'; }).join('') + '</ul>';
    return card('和你的關係', 'record', h);
  }
  const SELF_PARTS = [['base', '底色'], ['current', '當下'], ['unsure', '不確定']];
  function selfHide(v) { return v && v.src === 'template' ? Object.assign({}, v, { base: '', current: '', unsure: '', hidden: true }) : v; }
  function selfCard() {
    const list = ((S.d.growth && S.d.growth.self) || []).map(selfHide), act = (list.find((v) => !v.vetoed) || {}).version;
    if (!list.length) return card('TA 眼中的自己', 'ai', empty(reason('ai', '「TA 眼中的自己」') || { t: '還沒有寫過', p: '大約每個月 TA 會自己寫一次「TA 眼中的自己」，寫好會放在這裡。' }));
    const all = !!S.open.selfAll, show = all ? list : list.slice(0, 3);
    let h = '<p class="lf-note">TA 自己寫的「我是什麼樣的人」，聊天時會照最新、你沒說不像的那一版。</p>';
    h += show.map((v) => {
      const parts = SELF_PARTS.filter((p) => String(v[p[0]] || '').trim());
      const state = v.vetoed ? '<span class="lf-ver-st off">你說這不像 TA</span>' : v.version === act ? '<span class="lf-ver-st on">' + svg('check') + 'TA 現在用這一版</span>' : '';
      const body = v.hidden ? tag('tpl') + '<p class="lf-muted">只留下固定句，這裡不顯示內容。</p>'
        : parts.length ? '<dl class="lf-parts">' + parts.map((p) => '<div><dt>' + p[1] + '</dt><dd>' + esc(v[p[0]]) + '</dd></div>').join('') + '</dl>' : '<p class="lf-muted">這一版沒有內容。</p>';
      const btn = v.vetoed ? (v.hidden ? '恢復使用' : '復原') : (v.hidden ? '不要用這一版' : '這不像 TA');
      const hint = v.vetoed ? 'TA 不再用這一版；復原後會重新採用。' : '';
      return '<article class="lf-ver' + (v.vetoed ? ' vetoed' : '') + '" data-ver="' + v.version + '"><header><b>第 ' + v.version + ' 版</b><time class="wk-num">' + esc(ymd(v.at)) + '</time>' + state + '</header>' + body +
        '<div class="lf-ver-a"><button type="button" class="wk-btn-ghost lf-sm" data-a="veto" data-v="' + v.version + '" data-undo="' + (v.vetoed ? 1 : 0) + '">' + btn + '</button>' + (hint ? '<span>' + hint + '</span>' : '') + '</div></article>';
    }).join('');
    if (list.length > 3) h += '<button type="button" class="lf-link lf-more-t" data-a="self-all" aria-expanded="' + all + '">' + (all ? '只看最近三版' : '看更早的 ' + (list.length - 3) + ' 版') + '</button>';
    return card('TA 眼中的自己', 'ai', h);
  }
  /* 興趣的變化：每個興趣一列小折線（同一條 0–100 的軸、同一個顏色，名字標在列首），下面可以展開看每週的數字 */
  function histCard() {
    const hist = ((S.d.growth && S.d.growth.interestHistory) || []).filter((x) => x && Array.isArray(x.interests)).sort((a, b) => a.at - b.at);
    if (!hist.length) return card('興趣的變化', 'record', empty(reason('inner') || { t: '還沒有紀錄', p: '每滿 7 天記一次 TA 當時的興趣和熱度，最多留半年。第一筆記下來之後就會出現在這裡。' }));
    const last = hist[hist.length - 1], names = last.interests.slice().sort((a, b) => b.value - a.value).slice(0, 5).map((x) => x.name);
    const at = (s, n) => { const x = s.interests.find((i) => i.name === n); return x ? x : null; };
    let h = '';
    if (hist.length < 2) {
      h += '<p class="lf-note">' + esc(ymd(last.at)) + '記下第一筆；滿兩筆之後，這裡會畫出每個興趣怎麼變。</p><ul class="lf-meters">' + last.interests.slice(0, 6).map(meter).join('') + '</ul>';
      return card('興趣的變化', 'record', h);
    }
    const t0 = hist[0].at, t1 = last.at, span = Math.max(1, t1 - t0), Wd = 240, Ht = 36;
    const X = (t) => 5 + (t - t0) / span * (Wd - 10), Y = (v) => Ht - 5 - Math.max(0, Math.min(100, v)) / 100 * (Ht - 10);
    h += '<ul class="lf-spark">' + names.map((n) => {
      let path = '', prev = false, end = null;
      hist.forEach((s) => { const x = at(s, n); if (x) { path += (prev ? 'L' : 'M') + X(s.at).toFixed(1) + ' ' + Y(x.value).toFixed(1); prev = true; end = { s: s, x: x }; } else prev = false; });
      const loved = !!(at(last, n) || {}).loved, lastV = at(last, n) ? Math.round(at(last, n).value) : null;
      return '<li><span class="lf-sp-n">' + esc(n) + (loved ? svg('heart', 'lf-love') + '<span class="lf-vh">最愛</span>' : '') + '</span>' +
        // 線用 preserveAspectRatio="none" 撐滿整欄（高度固定 36px，平板上不會被拉高）；線寬不跟著縮放，最後一點是 HTML 圓點（才不會被壓扁）
        '<span class="lf-sp-w" role="img" aria-label="' + esc(n + '：' + hist.map((s) => { const x = at(s, n); return md(s.at) + (x ? ' ' + Math.round(x.value) : ' 沒有'); }).join('，')) + '">' +
        '<svg class="lf-sp" viewBox="0 0 ' + Wd + ' ' + Ht + '" preserveAspectRatio="none" aria-hidden="true">' +
        '<path class="base" vector-effect="non-scaling-stroke" d="M5 ' + (Ht - 5) + 'H' + (Wd - 5) + '"/>' + (path ? '<path class="ln" vector-effect="non-scaling-stroke" d="' + path + '"/>' : '') + '</svg>' +
        (end ? '<i class="lf-sp-dot" style="left:' + (X(end.s.at) / Wd * 100).toFixed(2) + '%;top:' + (Y(end.x.value) / Ht * 100).toFixed(2) + '%" title="' + esc(n + ' ' + md(end.s.at) + '：' + Math.round(end.x.value)) + '"></i>' : '') + '</span>' +
        '<b class="wk-num">' + (lastV == null ? '—' : lastV) + '</b></li>';
    }).join('') + '</ul>';
    h += '<p class="lf-foot">' + esc(ymd(t0)) + '到 ' + esc(ymd(t1)) + '，每週記一次，共 ' + hist.length + ' 次。線越高，那段時間 TA 越常想做這件事（熱度 0–100）。</p>';
    h += '<details class="lf-tbl"><summary>看每週的數字</summary><div class="lf-tbl-w"><table><thead><tr><th scope="col">日期</th>' + names.map((n) => '<th scope="col">' + esc(n) + '</th>').join('') + '</tr></thead><tbody>' +
      hist.slice().reverse().map((s) => '<tr><th scope="row">' + esc(md(s.at)) + '</th>' + names.map((n) => { const x = at(s, n); return '<td class="wk-num">' + (x ? Math.round(x.value) : '—') + '</td>'; }).join('') + '</tr>').join('') + '</tbody></table></div></details>';
    return card('興趣的變化', 'record', h);
  }
  function msCard() {
    const g = S.gfp;
    if (!g || g.loading) return card('達成與放下的目標', 'record', '<div class="lf-wait" role="status"><i aria-hidden="true"></i><span>正在讀…</span></div>');
    if (g.err) return card('達成與放下的目標', 'record', '<p class="lf-muted">讀不到：' + esc(g.err) + '</p><button type="button" class="lf-link" data-a="gfp-retry">再試一次</button>');
    if (!g.items.length) return card('達成與放下的目標', 'record', empty(reason('inner') || { t: '還沒有', p: 'TA 完成一個目標、或是目標到期先放下時，會記在這裡。' }));
    return card('達成與放下的目標', 'record', '<ul class="lf-ms">' + g.items.map((x) => {
      const done = /^完成/.test(x.title || '');
      return '<li class="' + (done ? 'done' : '') + '"><span class="lf-ms-ic" aria-hidden="true">' + svg(done ? 'check' : 'flag') + '</span><div><b>' + esc(x.title) + '</b>' + (x.detail ? '<span>' + esc(x.detail) + '</span>' : '') + '</div><time class="wk-num">' + esc(ymd(x.at)) + '</time>' + srcBtn(x) + '</li>';
    }).join('') + '</ul>');
  }
  async function loadGfp() {
    const id = S.id, my = seq;
    S.gfp = { loading: true, items: [] };
    try {
      const d = await readLife(id, 'kinds=growth&limit=20');
      if (my !== seq || S.id !== id) return;
      S.gfp = { loading: false, items: (d && d.experiences && d.experiences.items) || [] };
    } catch (e) {
      if (my !== seq || S.id !== id) return;
      S.gfp = { loading: false, items: [], err: msg(e, '讀不到') };
    }
    if (S.tab === 'growth') renderPanel(true);
  }
  function growthHtml() {
    if (!S.gfp) loadGfp();
    return head('growth') + relCard() + selfCard() + histCard() + msCard();
  }

  /* ───────── iii. 經歷 ───────── */
  // 每一筆都可以「查看來源」（抽屜：從哪裡來、誰寫的、記憶可以更正、這段不對）
  const srcBtn = (x) => '<button type="button" class="lf-ex-go" data-a="src" data-id="' + esc(x.id) + '" aria-label="查看來源：' + esc(x.title) + '">查看來源' + svg('right') + '</button>';
  function exItem(x) {
    const k = kindOf(x.kind), src = srcOf(x.src);
    return '<li class="lf-ex" data-kind="' + esc(x.kind) + '" data-id="' + esc(x.id) + '"><span class="lf-ex-ic" aria-hidden="true">' + svg(k[1]) + '</span><div class="lf-ex-b">' +
      '<div class="lf-ex-t"><b>' + esc(x.title) + '</b><time class="wk-num" datetime="' + esc(iso(x.at)) + '">' + dt(x.at).getDate() + ' 日 ' + hm(x.at) + '</time></div>' +
      (x.detail && !x.hidden ? '<p>' + esc(x.detail) + '</p>' : '') + (x.mem && x.mem.changed ? '<span class="lf-ex-fix">' + svg('pen') + '這次記下的記憶後來更正或刪掉過</span>' : '') +
      '<div class="lf-ex-m"><span class="lf-ex-k">' + k[0] + '</span>' + (src !== 'record' ? tag(src) : '') + srcBtn(x) + '</div></div></li>';
  }
  function exList() {
    const items = S.ex.items;
    if (!items.length) return S.ex.loading ? '' : '<p class="lf-muted lf-pad">這一類還沒有紀錄。</p>';
    let h = '', cur = '';
    items.forEach((x) => {
      const m = monthOf(x.at);
      if (m !== cur) { h += (cur ? '</ol></section>' : '') + '<section class="lf-mo"><h3 class="lf-mo-h">' + esc(m) + '</h3><ol class="lf-exs">'; cur = m; }
      h += exItem(x);
    });
    return h + '</ol></section>';
  }
  function moreHtml() {
    const ex = S.ex, total = S.ex.kind ? ((S.d.experiences.counts || {})[S.ex.kind] || 0) : S.d.experiences.total, n = ex.items.length;
    let h = '<p class="lf-count wk-num">' + (n ? '已顯示 ' + n + '／' + total + ' 筆' : '') + '</p>';
    if (ex.loading) h += '<div class="lf-wait" role="status"><i aria-hidden="true"></i><span>正在讀' + (n ? '更早的經歷' : '') + '…</span></div>';
    else if (ex.err) h += '<p class="lf-muted">讀不到' + (n ? '更早的經歷' : '') + '：' + esc(ex.err) + '</p><button type="button" class="wk-btn-ghost lf-act" data-a="more">再試一次</button>';
    else if (ex.next) h += '<button type="button" class="wk-btn-ghost lf-act" data-a="more">載入更早的經歷</button>';
    else if (n) h += '<p class="lf-end">最早的一筆在 ' + esc(ymd(ex.items[n - 1].at)) + '。</p>';
    return h + hidLine();
  }
  // 按過「這段不對」拿掉的經歷：照實說拿掉了幾筆，可以打開清單一筆一筆復原
  function hidLine() {
    const n = +S.d.experiences.hidden || 0;
    return n ? '<p class="lf-hidl">你用「這段不對」拿掉了 ' + n + ' 筆經歷，沒有刪掉。<button type="button" class="lf-link" data-a="hidden">看拿掉的經歷</button></p>' : '';
  }
  function kindsBar() {
    const c = S.d.experiences.counts || {}, ks = Object.keys(c).filter((k) => c[k] > 0).sort((a, b) => c[b] - c[a] || a.localeCompare(b));
    if (ks.length < 2) return '';
    const b = (k, label, ic, n) => '<button type="button" role="radio" aria-checked="' + (S.ex.kind === k) + '" data-a="kind" data-k="' + esc(k) + '">' + (ic ? svg(ic) : '') + '<span>' + esc(label) + '</span><em class="wk-num">' + n + '</em></button>';
    return '<div class="lf-kinds wk-cap-soft" role="radiogroup" aria-label="只看某一種經歷" data-wk-capsule="lf-kind">' + b('', '全部', '', S.d.experiences.total) + ks.map((k) => b(k, kindOf(k)[0], kindOf(k)[1], c[k])).join('') + '</div>';
  }
  function expHtml() {
    const total = S.d.experiences.total;
    let h = head('exp', '<div class="lf-sh-src">' + tag('record') + '<span>AI 生成的那幾筆會另外標出來。</span></div>');
    if (!total) return h + '<section class="lf-card">' + empty(reason('exp') || { t: '還沒有經歷', p: 'TA 做了什麼、你們一起做了什麼，都會照時間記在這裡。', a: A_CHAT }) + '</section>' + hidLine();
    return h + kindsBar() + '<div class="lf-exlist" id="lf-exlist">' + exList() + '</div><div class="lf-more" id="lf-more">' + moreHtml() + '</div>';
  }
  function paintEx() {
    const list = $('lf-exlist'), more = $('lf-more');
    if (!list || !more || S.tab !== 'exp') return;
    list.innerHTML = exList();
    more.innerHTML = moreHtml();
    watchMore();
  }
  async function loadMore() {
    const ex = S.ex, id = S.id, my = seq;
    if (!ex || ex.loading || (!ex.next && ex.items.length) || !valid()) return;
    ex.loading = true; ex.err = '';
    paintEx();
    try {
      const q = 'limit=' + PAGE + (ex.next ? '&before=' + enc(ex.next) : '') + (ex.kind ? '&kinds=' + enc(ex.kind) : '');
      const d = await readLife(id, q);
      if (my !== seq || S.ex !== ex || S.id !== id) return;
      const page = (d && d.experiences) || { items: [], next: null }, seen = new Set(ex.items.map((x) => x.id));
      page.items.forEach((x) => { if (!seen.has(x.id)) ex.items.push(x); });
      ex.next = page.next; ex.loading = false;
    } catch (e) {
      if (my !== seq || S.ex !== ex) return;
      ex.loading = false; ex.err = msg(e, '讀不到');
    }
    paintEx();
  }
  function setKind(k) {
    if (!S.d || S.ex.kind === k) return;
    S.ex = { kind: k, items: [], next: null, loading: false, err: '' };
    const bar = document.querySelector('.lf-kinds');
    if (bar) bar.querySelectorAll('[data-a="kind"]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.k === k)));
    loadMore();
  }
  function watchMore() {
    if (!('IntersectionObserver' in window)) return;
    if (!io) io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting) && S.tab === 'exp' && S.ex && S.ex.next && !S.ex.loading && !S.ex.err) loadMore(); }, { root: $('lf-scroll'), rootMargin: '0px 0px 480px 0px' });
    io.disconnect();
    const m = $('lf-more');
    if (m && S.tab === 'exp') io.observe(m);
  }

  /* ───────── iv. 興趣與目標 ───────── */
  function meter(x) {
    const v = Math.max(0, Math.min(100, Math.round(+x.value || 0)));
    return '<li><div class="lf-mt-h"><span>' + esc(x.name) + (x.loved ? svg('heart', 'lf-love') + '<span class="lf-love-t">最愛</span>' : '') + '</span><b class="wk-num">' + v + (x.percent ? '%' : '') + '</b></div>' +
      '<span class="lf-bar" role="img" aria-label="' + esc(x.name + (x.percent ? ' ' : '的熱度 ') + v + '／100') + '"><i style="width:' + v + '%"></i></span></li>';
  }
  function aimsHtml() {
    const d = S.d, ints = d.interests || [], goals = d.goals || [], arts = d.artifacts || [], now = d.now || Date.now();
    let h = head('aims');
    h += card('興趣', 'record', ints.length ? '<ul class="lf-meters">' + ints.slice(0, 12).map(meter).join('') + '</ul><p class="lf-foot">熱度是模擬 TA 的生活時算出來的（0–100），會跟著 TA 做的事慢慢變；最一開始的興趣來自作者寫的「喜歡」。</p>'
      : empty(reason('inner') || { t: '還沒有興趣紀錄', p: 'TA 的興趣會從作者寫的「喜歡」開始，隨著 TA 自己的生活慢慢變。' }));
    h += card('正在做的目標', 'record', goals.length ? '<ul class="lf-goals">' + goals.map((g) => {
      const tot = Math.max(1, Math.round(+g.total || 1)), pr = Math.max(0, Math.min(tot, Math.round(+g.progress || 0))), late = g.deadline && g.deadline < now;
      return '<li><div class="lf-goal-h"><b>' + esc(g.title) + '</b>' + (g.type ? '<span>' + esc(g.type) + '</span>' : '') + '</div>' +
        '<span class="lf-bar" role="progressbar" aria-label="「' + esc(g.title) + '」的進度" aria-valuemin="0" aria-valuemax="' + tot + '" aria-valuenow="' + pr + '"><i style="width:' + Math.round(pr / tot * 100) + '%"></i></span>' +
        '<div class="lf-goal-m"><span class="wk-num">做了 ' + pr + '／' + tot + ' 次</span>' + (g.deadline ? '<span>' + (late ? '期限過了（' + esc(ymd(g.deadline)) + '）' : '到 ' + esc(ymd(g.deadline))) + '</span>' : '') + '</div></li>';
    }).join('') + '</ul>' : empty(reason('inner') || { t: '現在沒有在做的目標', p: 'TA 會從自己的興趣裡挑一件事慢慢練，挑好了會出現在這裡。' }));
    h += card('作品', 'ai', arts.length ? arts.map((a) => '<article class="lf-art"><header><h4>' + esc(a.title) + '</h4><span>' + esc([a.form, ymd(a.at)].filter(Boolean).join('，')) + '</span></header>' +
      (a.hidden ? tag('tpl') + '<p class="lf-muted">只留下標題和日期，這裡不顯示內容。</p>' : a.pending || !a.text ? '<p class="lf-muted">這一篇還沒寫好。</p>' : prose(a.text, 'art-' + a.id, 160)) + '</article>').join('')
      : empty(reason('ai', '作品') || { t: '還沒有作品', p: '完成一個目標之後，TA 會寫一篇短文或筆記放在這裡。' }));
    return h;
  }

  /* ───────── v. 夢 ───────── */
  /* TA 的其他世界線：你和 TA 在「夢境」App 一起演的平行世界（os/dream-store.js 存在這台裝置、這個身分的 warmth.dream.v1）。
     只讀：外殼的 YWDream.lines(角色 id)（無法核對身分時不列出其他存檔）；不叫 /api、不叫模型、不寫任何東西。點一條＝在夢境打開那一條。 */
  const WL_MAX = 6;
  function worldLines(id) {
    let Y = null;
    try { Y = window.top && window.top.YWDream; } catch (e) { Y = null; }
    if (!Y) Y = window.YWDream || null;
    try { if (Y && typeof Y.lines === 'function') { const L = Y.lines(id); return { ok: !(Y.health && Y.health() === 'read'), count: L.count, lines: L.lines, cur: L.cur, archived: L.archived || 0 }; } } catch (e) { return { ok: false, count: 0, lines: [], cur: null, archived: 0 }; }
    // Do not fall through to another profile's old localStorage backup
    // when the account-bound reader failed or is still loading.
    if (window.top !== window) return { ok: false, count: 0, lines: [], cur: null, archived: 0 };
    let raw = null;
    try { raw = localStorage.getItem('warmth.dream.v1'); } catch (e) { return { ok: false, count: 0, lines: [], cur: null, archived: 0 }; }
    let db = null; try { db = raw ? JSON.parse(raw) : null; } catch (e) { return { ok: false, count: 0, lines: [], cur: null, archived: 0 }; }
    const ls = (db && Array.isArray(db.dreams) ? db.dreams : []).filter((d) => d && d.cid === id && d.world && Array.isArray(d.msgs))
      .map((d) => ({ id: d.id, name: String(d.world.name || '平行世界').slice(0, 24), kind: '', n: d.msgs.length, upd: Math.max(+d.upd || 0, +d.at || 0), seen: +d.seen || 0, from: d.from || null, depth: 0 }))
      .sort((a, b) => b.upd - a.upd);
    const cur = ls.slice().sort((a, b) => Math.max(b.seen, b.upd) - Math.max(a.seen, a.upd))[0] || null;
    return { ok: true, count: ls.length, lines: ls, cur, archived: 0 };
  }
  function linesHtml(L) {
    const nm = esc(nameOf());
    const intro = '<p class="lf-note">你和' + nm + '在「夢境」裡一起演的平行世界。每一條各自存自己的對話；都是夢，不算' + nm + '真的經歷，也不會寫進你們的聊天記錄。</p>';
    if (!L.ok) return card('TA 的其他世界線', 'record', intro + '<div class="lf-empty"><b>讀不到這台裝置的夢境存檔</b><p>瀏覽器擋住了網站資料（例如無痕模式），所以這裡列不出來；世界線沒有被刪。</p></div>', 'lf-lines');
    if (!L.count) return card('TA 的其他世界線', 'record', intro + '<div class="lf-empty"><b>你們還沒有一起做過夢</b><p>' + (L.archived ? '有 ' + L.archived + ' 條封存在夢境的「封存的夢」。' : '在夢境選一個世界（校園、現代、古風……），就是你們的第一條世界線。') + '</p>' +
      '<div class="lf-acts"><button type="button" class="wk-btn-ghost lf-act" data-a="wl-all">去夢境開一條</button></div></div>', 'lf-lines');
    const shown = L.lines.slice(0, WL_MAX), more = L.count - shown.length;
    const rows = shown.map((l) => {
      const meta = [l.kind, l.n + ' 句', md(l.upd)].filter(Boolean).join('・') + (l.from ? '・分支' : '') + (L.cur && L.cur.id === l.id && L.count > 1 ? '・上次在這裡' : '');
      return '<li><button type="button" class="lf-wl' + (l.depth ? ' sub' : '') + '" data-a="wl" data-id="' + esc(l.id) + '">' + svg('moon') + '<span><b>' + esc(l.name) + '</b><small>' + esc(meta) + '</small></span>' + svg('right', 'lf-wl-go') + '</button></li>';
    }).join('');
    return card('TA 的其他世界線', 'record', intro + '<ul class="lf-wls">' + rows + '</ul>' +
      '<div class="lf-acts"><button type="button" class="lf-link" data-a="wl-all">' + (more > 0 ? '在夢境看全部 ' + L.count + ' 條（還有 ' + more + ' 條）' : '在夢境看' + nm + '的世界線') + '</button></div>' +
      (L.archived ? '<p class="lf-foot">另有 ' + L.archived + ' 條封存在夢境的「封存的夢」，沒有刪掉。</p>' : ''), 'lf-lines');
  }
  function openDream(lineId) {
    try {
      if (lineId) sessionStorage.setItem('warmth.dream.open', JSON.stringify({ id: lineId, cid: S.id }));
      else sessionStorage.setItem('warmth.dream.char', S.id);
    } catch (e) { toast('這台裝置不讓暫存，請直接打開夢境'); return; }
    if (W && W.go) W.go('Dream.html'); else toast('要從餘溫主畫面打開才能去夢境');
  }
  function dreamsHtml() {
    const list = S.d.dreams || [], npc = S.d.kind === 'npc' || ((S.d.engine || {}).npc);
    const L = npc ? null : worldLines(S.id);
    const jump = L && L.count && list.length ? '<button type="button" class="lf-link lf-sh-src" data-a="wl-jump">看你們的其他世界線（' + L.count + ' 條）</button>' : '';
    let h = head('dreams', jump) + '<div class="lf-dnote">' + svg('moon') + '<p>這只是夢，不是真的發生過的事。</p></div>';
    const tail = L ? linesHtml(L) : '';
    if (!list.length) return h + card('夢境', 'ai', empty(reason('ai', '夢') || { t: '還沒有夢', p: 'TA 睡著的時候偶爾會做夢，做了會記在這裡。' })) + tail;
    return h + list.map((x) => '<article class="lf-card lf-dream"><header class="lf-ch"><h3>' + esc(ymd(x.at)) + '夜裡</h3>' + tag(x.hidden ? 'tpl' : 'ai') + '</header>' +
      '<p class="lf-dr-depth">' + (x.depth === 'light' ? '很淺、很碎的一個夢' : '睡得很沉時做的夢') + '</p>' +
      (x.hidden ? '<p class="lf-muted">只留下日期，這裡不顯示內容。</p>'
        : (x.image ? '<p class="lf-dr-img">「' + esc(x.image) + '」</p>' : '') + (x.text ? '<p class="lf-dr-text">' + esc(x.text) + '</p>' : '') + (x.residue ? '<p class="lf-dr-res"><span>醒來還留著</span>' + esc(x.residue) + '</p>' : '')) +
      '<p class="lf-dr-said">' + (x.mentioned ? 'TA 跟你提過這個夢。' : 'TA 還沒跟你提起。') + '</p></article>').join('') + tail;
  }

  /* ───────── 畫面 ───────── */
  const TAB_HTML = { story: storyHtml, growth: growthHtml, exp: expHtml, aims: aimsHtml, dreams: dreamsHtml };
  function renderLoading() {
    document.title = '生命檔案';
    $('lf-cover').innerHTML = '<div class="lf-wait" role="status"><i aria-hidden="true"></i><span>正在翻開檔案…</span></div>';
    $('lf-tabbar').hidden = true;
    $('lf-panel').innerHTML = '';
  }
  function renderError(text) {
    document.title = '生命檔案';
    $('lf-cover').innerHTML = '<div class="lf-empty"><b>現在看不到生命檔案</b><p>' + esc(text) + '</p><div class="lf-acts"><button type="button" class="wk-btn-ghost lf-act" data-a="retry">重新讀取</button>' + (S.list && S.list.length > 1 ? '<button type="button" class="lf-link" data-a="who">換一位角色</button>' : '') + '</div></div>';
    $('lf-tabbar').hidden = true;
    $('lf-panel').innerHTML = '';
  }
  function render() {
    if (!S.d) return;
    document.title = nameOf() + ' 的生命檔案';
    $('lf-cover').innerHTML = coverHtml();
    paintAvatar();
    $('lf-tabbar').hidden = false;
    renderPanel();
  }
  function renderPanel(keepScroll) {
    if (!S.d) return;
    const sc = $('lf-scroll'), top = sc.scrollTop;
    document.querySelectorAll('#lf-tabs [data-tab]').forEach((b) => {
      const on = b.dataset.tab === S.tab;
      b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; b.classList.toggle('on', on);
    });
    const panel = $('lf-panel');
    panel.setAttribute('aria-labelledby', 'lf-t-' + S.tab);
    panel.dataset.tab = S.tab;
    panel.innerHTML = TAB_HTML[S.tab]();
    if (keepScroll) sc.scrollTop = top;
    watchMore();
  }
  function setTab(t, focus) {
    if (!TAB_HTML[t] || !S.d) return;
    const sc = $('lf-scroll'), pin = $('lf-pin');
    if (S.tab === t) return;
    S.tab = t;
    renderPanel();
    // 換分頁：已經捲過封面（分頁列停在頂端）就捲回分頁列原本的位置，新分頁從標題開始看；還沒捲過封面就不動
    // （分頁列是 sticky，停住時 offsetTop 會跟著變，所以用它前面那個不佔高度的 #lf-pin 量原本的位置）
    const stick = pin ? pin.offsetTop : 0;
    if (sc.scrollTop > stick) sc.scrollTop = stick;
    if (focus) { const b = $('lf-t-' + t); if (b) b.focus({ preventScroll: true }); }
  }

  /* ───────── 動作 ───────── */
  async function veto(b) {
    const v = +b.dataset.v, undo = b.dataset.undo === '1', id = S.id;
    if (!Number.isFinite(v)) return;
    b.disabled = true;
    try {
      const list = await api('/api/characters/' + enc(id) + '/self/' + v + '/veto', { body: undo ? { undo: true } : {} });
      if (S.id !== id || !S.d) return;
      if (Array.isArray(list)) S.d.growth.self = list.map((x) => selfHide(Object.assign({ src: 'unknown' }, x)));
      toast(undo ? '恢復了，TA 會重新採用這一版' : '記下了，TA 不會再用這一版');
      if (S.tab === 'growth') renderPanel(true);
    } catch (e) {
      toast(msg(e, undo ? '沒有恢復' : '沒有記下來'));
      b.disabled = false;
    }
  }
  async function emotionOn(b) {
    const id = S.id;
    b.disabled = true;
    try {
      const ch = await api('/api/characters/' + enc(id));
      const emo = Object.assign({}, (ch && ch.data && ch.data.emotion) || {}, { off: false });
      await api('/api/characters/' + enc(id), { method: 'PUT', body: { data: { emotion: emo } } });
      toast('情緒引擎打開了');
      if (S.id === id) load(id, true);
    } catch (e) { toast(msg(e, '沒有打開')); b.disabled = false; }
  }
  async function goChat(b) {
    const id = S.id;
    if (b) b.disabled = true;
    try {
      const x = await api('/api/characters/' + enc(id) + '/home?view=conversation');
      if (x && x.conversationId && W && W.conversationIntent && W.conversationIntent.send(x.conversationId)) { S.stale = true; W.go('Main.dc.html'); }
      else toast('找不到和 TA 的聊天室');
    } catch (e) { toast(msg(e, '找不到和 TA 的聊天室')); }
    if (b) b.disabled = false;
  }
  function openSet() {
    try { sessionStorage.setItem('warmth.charset.open', JSON.stringify({ id: S.id, t: Date.now() })); } catch (e) { /* 略過 */ }
    S.stale = true; W.go('Create.html');
  }

  /* AI 依背景整理時間軸（決定 9）：只在按了之後呼叫；只能重新排背景故事裡已經寫的事 */
  const DRAFT_SYS = '你是整理角色資料的助手。使用者會給你一段角色的背景故事。請只用背景故事裡已經寫到的事，照時間先後整理成人生時間軸。\n' +
    '規則：\n1. 不可以新增背景故事裡沒有的事件、人名、地點、年份或細節，不可以猜，也不可以補寫。\n2. 可以把原文縮短成簡短的句子，但意思不能變。\n' +
    '3. 每一行一個時期，格式是「時期：內容」，例如「童年：在漁港長大」。時期用原文的說法（例如童年、高中、大學、現在）；原文沒說的話，用「早年」「後來」「現在」這類說法。\n' +
    '4. 最多 10 行。只輸出這幾行，不要標題、不要編號、不要其他說明。\n5. 背景故事裡沒有可以照時間排的內容時，只輸出「沒有可以整理的內容」。';
  const strip = (s) => chars(s).filter((c) => /[0-9A-Za-z\u3400-\u9fff]/.test(c));
  function parseDraft(text, bg) {
    const have = new Set(strip(bg)), out = [];
    String(text || '').replace(/\r/g, '').split('\n').forEach((ln) => {
      if (out.length >= 10) return;
      const s = ln.replace(/^[\s\-*•・·>#]+/, '').replace(/^\d{1,2}[.、)）]\s*/, '').trim(), i = s.search(/[：:]/);
      if (i < 1) return;
      const p = s.slice(0, i).trim(), t = s.slice(i + 1).trim();
      if (!t || chars(p).length > 40) return;
      const cs = strip(t), hit = cs.filter((c) => have.has(c)).length;
      out.push({ p: p, t: chars(t).slice(0, 1000).join(''), warn: cs.length > 3 && hit / cs.length < 0.6 });
    });
    return out;
  }
  let draftJob = null;
  async function draft() {
    if (!S.d || !ed()) return;
    const id = S.id, bg = String(S.d.story.background || '').trim();
    if (!bg || (S.d.story.timeline || []).length) return;
    if (draftJob || (S.draft && S.draft.id === id && /^(run|saving|confirm)$/.test(S.draft.st))) return;   // 連按兩下只叫一次模型
    const ctrl = draftJob = new AbortController();
    S.draft = { id: id, st: 'run', nodes: [], err: '', bg: bg };
    renderPanel(true);
    try {
      const long = chars(bg).length > 3500;
      const r = await api('/api/ai/design', { signal: ctrl.signal, body: { system: DRAFT_SYS, prompt: '角色：' + nameOf() + '\n背景故事：\n' + bg, maxTokens: long ? 2400 : 1200, long: long, timeoutMs: 120000 } });
      if (draftJob !== ctrl || S.id !== id || !S.draft) return;
      const nodes = parseDraft(r && r.text, bg);
      S.draft = nodes.length ? { id: id, st: 'ok', nodes: nodes, bg: bg } : { id: id, st: 'err', nodes: [], bg: bg, err: 'AI 這次沒有排出時間軸（可能背景故事裡沒有可以照時間排的事）。可以再試一次，或到角色設定自己寫。' };
    } catch (e) {
      if (draftJob !== ctrl || S.id !== id) return;
      if (e && e.name === 'AbortError') { S.draft = null; renderPanel(true); return; }
      S.draft = { id: id, st: 'err', nodes: [], bg: bg, err: msg(e, '整理失敗') };
    } finally { if (draftJob === ctrl) draftJob = null; }
    if (S.tab === 'story') renderPanel(true);
  }
  /* 讀背景故事最後那段「人生時間軸：」：跟 os/create.js 的 tlSplit 一樣（後端 ywTLSplit 也是同一種讀法）；存草稿前用來確認角色設定裡還沒有時間軸 */
  function tlSplit(text) {
    const s = String(text == null ? '' : text), h = TL_HEAD + '\n';
    let at = s.lastIndexOf(h);
    while (at > 0 && s.charAt(at - 1) !== '\n') at = s.lastIndexOf(h, at - 1);
    if (at < 0) return { at: -1, body: s, nodes: [], clean: false };
    const nodes = []; let ok = true;
    s.slice(at + h.length).split('\n').forEach((ln) => {
      const i = ln.indexOf('：');
      if (i >= 0 && chars(ln.slice(0, i)).length <= 40) nodes.push({ p: ln.slice(0, i), t: ln.slice(i + 1) });
      else if (nodes.length) nodes[nodes.length - 1].t += '\n' + ln;
      else ok = false;
    });
    const clean = ok && nodes.length > 0 && nodes.length <= 10 && nodes.every((x) => x.t.trim() && chars(x.t.trim()).length <= 1000);
    return { at: at, body: s.slice(0, at).replace(/\n$/, ''), nodes: clean ? nodes.map((x) => ({ p: x.p.trim(), t: x.t.trim() })) : [], clean: clean };
  }
  // 「存成我的版本」先問一次（決定 9：使用者確定了才寫）；「確定存」才真的存
  function draftAsk(on) {
    const dr = S.draft;
    if (!dr || dr.id !== S.id || (on ? dr.st !== 'ok' : dr.st !== 'confirm')) return;
    dr.st = on ? 'confirm' : 'ok';
    renderPanel(true);
    const f = document.querySelector(on ? '[data-a="draft-yes"]' : '[data-a="draft-save"]');
    if (f) f.focus({ preventScroll: true });
  }
  async function draftSave() {
    const dr = S.draft, id = S.id;
    if (!dr || dr.st !== 'confirm' || dr.id !== id) return;   // 同步改成 saving：連按兩下只會存一次
    dr.st = 'saving'; renderPanel(true);
    try {
      // 存之前再讀一次角色：這段時間背景故事被改過、或已經有時間軸，就不蓋過去
      const ch = await api('/api/characters/' + enc(id)), d = (ch && ch.data) || {};
      const has = (Array.isArray(d.timeline) && d.timeline.some((x) => x && String(x.t || '').trim())) || tlSplit(d.background).clean;
      if (has) throw new Error('這段時間角色設定裡已經有人生時間軸了，草稿沒有存。重新讀取看看最新的內容。');
      if (String(d.background || '').trim() !== dr.bg) throw new Error('背景故事在整理之後被改過了，草稿沒有存。請重新整理一次。');
      // 只存 data.timeline，背景故事不動（生命檔案和角色設定都先讀 data.timeline）
      const nodes = dr.nodes.map((x) => ({ p: chars(x.p).slice(0, 40).join(''), t: chars(x.t.replace(/\n+/g, ' ')).slice(0, 1000).join('') }));
      await api('/api/characters/' + enc(id), { method: 'PUT', body: { data: { timeline: nodes } } });
      if (S.id !== id) return;
      S.draft = null;
      toast('存好了：這是你的版本，之後可以在角色設定改');
      load(id, true);
    } catch (e) {
      if (S.draft !== dr) return;
      dr.st = 'confirm';
      renderPanel(true);
      toast(msg(e, '沒有存成功'));
    }
  }

  /* ───────── 查看來源、更正記憶、這段不對（2026-12-17，L2） ───────── */
  // 每一種足跡是在什麼時候、照什麼記下的（照 index.app.js 寫足跡的地方 Wi(…) 寫；不知道的種類照實說是系統記下的）
  const WHY = {
    life: 'TA 自己的生活（模擬）每天往前走時，記下 TA 做了什麼。', artifact: 'TA 完成一個目標之後寫了一篇作品，寫好時記下。',
    growth: 'TA 的目標完成或到期時，照目標的進度記下。', memory: '你們聊完天、整理記憶的時候記下的。記憶可能記錯，可以在下面更正。',
    call: '你們通電話（或 TA 打來你沒接）時，照通話紀錄記下。', message: 'TA 主動傳訊息找你時記下。', couple: '在情侶空間裡發生的事，發生時記下。',
    home: '在你們的小家裡發生的事（擺東西、留紙條…），發生時記下。', order: '送出或收到禮物時，照訂單記下。', gift: 'TA 發紅包給你時記下。',
    post: 'TA 發動態時記下。', plan: 'TA 照你設定的計畫提醒、監督你時記下。', diary: 'TA 寫日記或寫信給你時記下。', world: '在世界（新霓市）裡發生的事，發生時記下。',
    tool: 'TA 在聊天裡幫你做事（查資料、設提醒…）時記下。', outing: '你們一起出門時記下。'
  };
  const WHO = {
    ai: 'AI 生成：內容是 AI 模擬 TA 的生活寫的，不是真的發生過的事。', unknown: 'AI 生成：改版前記下的，分不出是 AI 寫的還是固定句，所以照 AI 生成標示。',
    template: 'AI 那次沒有寫成，只留下標題和時間，這裡不顯示固定句。', record: '依資料整理：照 App 裡真的發生過的紀錄寫的，不是 AI 寫的。'
  };
  // 足跡種類一樣、寫的地方不同的：生活裡的紀錄（record）是新霓市一起出門、偶遇時寫的；記憶足跡的內容是 AI 從聊天整理的記憶
  const whyOf = (x) => (x.kind === 'life' && x.src === 'record' ? '你們在新霓市一起出門、或是偶遇時，照當時的紀錄記下。' : WHY[x.kind] || '系統在這件事發生時自動記下的。');
  const whoOf = (x, who) => (x.kind === 'memory' && who === 'record' ? '依資料整理：照那一次整理記憶的結果記下；記憶的內容是 AI 從你們的聊天整理的。' : WHO[who] || WHO.record);
  const fpOf = (id) => ((S.ex && S.ex.items) || []).concat((S.gfp && S.gfp.items) || []).find((x) => x.id === id) || null;
  function openSrc(id) {
    const fp = fpOf(id);
    if (!fp || !S.d) return;
    S.hid = null;
    S.src = { id: id, cid: S.id, fp: fp, st: 'load', d: null, err: '', edit: null, text: '', wrong: false, note: '', busy: '' };
    $('lf-find-box').hidden = true;
    paintSrc();
    sheetShow('src', '這一筆的來源');
    fetchSrc(S.src);
  }
  async function fetchSrc(s, focusSel) {
    try {
      const d = await api(lifeUrl(s.cid).replace(/\/life$/, '/life/source') + '?fp=' + enc(s.id));
      if (S.src !== s) return;
      s.d = d; s.st = 'ok'; s.err = '';
      const it = fpOf(s.id), mems = d.memories || [];
      if (it && it.kind === 'memory') {
        const ch = mems.some((m) => m.was != null || m.retracted);
        if (!it.mem || it.mem.changed !== ch) { it.mem = { n: mems.length, changed: ch }; renderPanel(true); }
      }
    } catch (e) {
      if (S.src !== s) return;
      s.st = 'err'; s.err = e && e.status === 404 ? '這筆經歷已經不在了。' : msg(e, '讀不到');
    }
    paintSrc(focusSel);
  }
  function paintSrc(focusSel) {
    if (!S.src) return;
    const b = $('lf-sheet-b'), top = b.scrollTop;
    b.innerHTML = srcHtml();
    b.scrollTop = top;
    if (focusSel) { const f = b.querySelector(focusSel); if (f) { f.focus({ preventScroll: true }); if (f.scrollIntoView) f.scrollIntoView({ block: 'nearest' }); } }
  }
  function memHtml(m, s) {
    const busy = !!s.busy, lock = m.locked;
    let h = '<li class="lf-mem' + (m.retracted ? ' off' : '') + '" data-mid="' + esc(m.id) + '"><p class="lf-mem-c">' + esc(m.content) + '</p>' + (m.state ? '<p class="lf-mem-n">現在：' + esc(m.state) + '</p>' : '');
    if (m.was != null) h += '<p class="lf-mem-n">原本記成「' + esc(m.was) + '」，後來更正了。</p>';
    if (m.retracted) h += '<p class="lf-mem-n">已經刪掉：TA 聊天時不會再想起。</p>';
    if (lock) h += '<p class="lf-mem-n">這則在記憶館鎖住了，要先在記憶館解鎖才能改。</p>';
    if (s.edit === m.id) {
      return h + '<div class="lf-mem-ed"><label class="lf-lbl" for="lf-mem-in">改成</label><textarea id="lf-mem-in" class="wk-input lf-ta" data-in="edit" rows="3" maxlength="500">' + esc(s.text) + '</textarea>' +
        '<p class="lf-foot">原本的說法會留在記憶館，標成「已更正」；TA 之後聊天會照新的記。</p>' +
        '<div class="lf-acts"><button type="button" class="wk-btn lf-sm" data-a="mem-save"' + (busy ? ' disabled' : '') + '>' + (s.busy === 'save' ? '正在存…' : '存更正') + '</button><button type="button" class="wk-btn-ghost lf-sm" data-a="mem-cancel"' + (busy ? ' disabled' : '') + '>取消</button></div></div></li>';
    }
    const dis = busy || lock ? ' disabled' : '';
    return h + '<div class="lf-acts lf-mem-a">' + (m.retracted
      ? '<button type="button" class="wk-btn-ghost lf-sm" data-a="mem-restore" data-mid="' + esc(m.id) + '"' + dis + '>復原</button>'
      : '<button type="button" class="wk-btn-ghost lf-sm" data-a="mem-edit" data-mid="' + esc(m.id) + '"' + dis + '>更正</button><button type="button" class="lf-link" data-a="mem-del" data-mid="' + esc(m.id) + '"' + dis + '>刪除</button>') + '</div></li>';
  }
  function srcHtml() {
    const s = S.src, x = (s.d && s.d.footprint) || s.fp, k = kindOf(x.kind), who = x.hidden ? 'template' : (x.src || 'record');
    let h = '<div class="lf-so"><span class="lf-ex-ic" aria-hidden="true">' + svg(k[1]) + '</span><div class="lf-ex-b"><div class="lf-ex-t"><b>' + esc(x.title) + '</b><time class="wk-num" datetime="' + esc(iso(x.at)) + '">' + esc(ymd(x.at)) + ' ' + hm(x.at) + '</time></div>' +
      (x.detail && !x.hidden ? '<p>' + esc(x.detail) + '</p>' : '') + '<span class="lf-ex-k">' + k[0] + '</span></div></div>';
    h += '<h3 class="lf-sub">從哪裡來</h3><p class="lf-so-p">' + esc(whyOf(x)) + '</p>' +
      '<div class="lf-so-w">' + tag(srcOf(who === 'unknown' ? 'ai' : who)) + '<p>' + esc(whoOf(x, who)) + '</p></div>';
    if (s.st === 'load') return h + '<div class="lf-wait" role="status"><i aria-hidden="true"></i><span>正在找來源…</span></div>';
    if (s.st === 'err') return h + '<div class="lf-empty lf-so-e"><b>讀不到這筆的來源</b><p>' + esc(s.err) + '</p><div class="lf-acts"><button type="button" class="wk-btn-ghost lf-act" data-a="src-retry">再試一次</button></div></div>';
    const d = s.d, mems = d.memories || [];
    if (x.kind === 'memory') {
      h += '<h3 class="lf-sub">這次記下的記憶</h3>';
      h += mems.length ? '<p class="lf-so-p">照記下的時間找到的，顯示的是現在的版本。</p><ul class="lf-mems">' + mems.map((m) => memHtml(m, s)).join('') + '</ul>'
        : '<p class="lf-muted">找不到這次記下的記憶：可能已經在記憶館永久刪掉，或是這筆是改版前記下的、時間對不上。</p>';
      if (!d.longTerm) h += '<p class="lf-foot">TA 的「長期記憶」關著：這些記憶聊天時不會用到。</p>';
      h += '<div class="lf-acts"><button type="button" class="lf-link" data-a="mem-hall">在記憶館看全部記憶</button></div>';
    }
    h += '<h3 class="lf-sub">這段不對？</h3>';
    if (d.hidden) {
      return h + '<div class="lf-ask lf-so-done" role="status"><p><b>這筆已經從生命檔案拿掉了</b>足跡本身沒有刪，按「復原」就放回經歷裡。' + (d.hidden.mem ? '你寫的「哪裡不對」存成了一則記憶，復原這筆也不會刪掉它，要刪請到記憶館。' : '') + '</p>' +
        '<div class="lf-acts"><button type="button" class="wk-btn-ghost lf-sm" data-a="src-unhide"' + (s.busy ? ' disabled' : '') + '>' + (s.busy === 'unhide' ? '正在復原…' : '復原這筆') + '</button>' + (d.hidden.mem ? '<button type="button" class="lf-link" data-a="mem-hall">到記憶館</button>' : '') + '</div></div>';
    }
    if (!s.wrong) return h + '<p class="lf-so-p">內容不對、沒有發生過？可以把這筆從生命檔案拿掉，也可以寫下正確的是什麼。</p><div class="lf-acts"><button type="button" class="wk-btn-ghost lf-sm" data-a="src-wrong">這段不對</button></div>';
    return h + '<div class="lf-ask"><label class="lf-lbl" for="lf-wrong-in">哪裡不對？（可以不寫）</label><textarea id="lf-wrong-in" class="wk-input lf-ta" data-in="note" rows="3" maxlength="300" placeholder="例如：那天是去山上，不是海邊">' + esc(s.note) + '</textarea>' +
      (x.kind==='life'?'<p class="lf-foot" data-hide-day>'+esc(lifeText('hideDay','這筆是生活經歷。相關日期的生活回顧、軌跡和心情取樣也會收起，平均值會重新計算。復原該日所有拿掉的生活經歷後，仍在保存期內的紀錄會再顯示。'))+'</p>':'')+
      '<p class="lf-foot">按「拿掉這筆」之後，這筆不會再出現在生命檔案裡；足跡本身不會刪，隨時可以在「拿掉的經歷」復原。寫了哪裡不對的話，會存成一則你寫的記憶，TA 之後聊天會照這個記。</p>' +
      '<div class="lf-acts lf-draft-acts"><button type="button" class="wk-btn" data-a="src-hide"' + (s.busy ? ' disabled' : '') + '>' + (s.busy === 'hide' ? '正在拿掉…' : '拿掉這筆') + '</button><button type="button" class="wk-btn-ghost" data-a="src-wrong-no"' + (s.busy ? ' disabled' : '') + '>取消</button></div></div>';
  }
  const memOfSrc = (s, id) => ((s.d && s.d.memories) || []).find((m) => m.id === id) || null;
  async function memAct(a, mid) {
    const s = S.src, m = s && memOfSrc(s, mid || s.edit);
    if (!s || !m || s.busy) return;
    if (a === 'mem-edit') { s.edit = m.id; s.text = m.content; paintSrc('#lf-mem-in'); return; }
    if (a === 'mem-cancel') { s.edit = null; s.text = ''; paintSrc('[data-a="mem-edit"][data-mid="' + m.id + '"]'); return; }
    let text = '';
    if (a === 'mem-save') {
      text = String(s.text || '').trim();
      if (!text) { toast('請寫下正確的內容'); return; }
      if (text === m.content) { toast('內容沒有改'); return; }
    }
    s.busy = a === 'mem-save' ? 'save' : a; paintSrc();
    const cid = s.cid, base = '/api/memories/' + enc(m.id);
    try {
      if (a === 'mem-save') await api(base, { method: 'PUT', body: { characterId: cid, content: text, original: { content: m.content, state: m.state } } });
      else if (a === 'mem-del') await api(base + '?characterId=' + enc(cid), { method: 'DELETE' });
      else if (a === 'mem-restore') await api(base + '/restore', { body: { characterId: cid } });
      if (S.src !== s) return;
      s.busy = ''; s.edit = null; s.text = '';
      toast(a === 'mem-save' ? '更正了：TA 之後聊天會照新的記' : a === 'mem-del' ? '刪掉了；要的話可以按「復原」' : '復原了，TA 又會記得這件事');
    } catch (e) {
      if (S.src !== s) return;
      s.busy = '';
      toast(msg(e, a === 'mem-save' ? '沒有存成功' : a === 'mem-del' ? '沒有刪掉' : '沒有復原'));   // 409（記憶在別的地方改過）：留著你寫的字，下面重新讀最新的版本
    }
    fetchSrc(s, a === 'mem-save' && s.edit ? '#lf-mem-in' : '.lf-mem[data-mid] button:not(:disabled)');
  }
  function dropLocal(id, kind) {
    const ex = S.d.experiences;
    [S.ex && S.ex.items, S.gfp && S.gfp.items].forEach((arr) => { if (!arr) return; const i = arr.findIndex((x) => x.id === id); if (i >= 0) arr.splice(i, 1); });
    if (ex.counts && ex.counts[kind] > 0) ex.counts[kind]--;
    ex.total = Math.max(0, (+ex.total || 0) - 1);
    ex.hidden = (+ex.hidden || 0) + 1;
    renderPanel(true);
  }
  async function srcHide() {
    const s = S.src;
    if (!s || s.busy || !s.d) return;
    s.busy = 'hide'; paintSrc();
    try {
      const r = await api('/api/characters/' + enc(s.cid) + '/life/hide', { body: { fp: s.id, note: String(s.note || '').trim() } });
      if (S.src !== s) return;
      s.busy = ''; s.wrong = false; s.note = '';
      if (!r.already && S.id === s.cid) dropLocal(s.id, (s.d.footprint || s.fp).kind);
      toast(r.memory ? (r.longTerm === false ? '拿掉了；你寫的存成了一則記憶，但 TA 的長期記憶關著，聊天時不會用到' : '拿掉了；你寫的存成了一則記憶，TA 之後聊天會照這個記') : '拿掉了，可以在「拿掉的經歷」復原');
    } catch (e) {
      if (S.src !== s) return;
      s.busy = ''; paintSrc('#lf-wrong-in');
      toast(msg(e, '沒有拿掉'));
      return;
    }
    fetchSrc(s, '[data-a="src-unhide"]');
  }
  async function unhide(id, s) {
    const cid = S.id;
    const r = await api('/api/characters/' + enc(cid) + '/life/unhide', { body: { fp: id } });
    if (S.id === cid) load(cid, true);   // 放回經歷：照時間排回原本的位置（重新讀第一頁）
    toast('放回經歷裡了' + (r && r.memory ? '；你寫的更正還在記憶館' : ''));
    return r;
  }
  async function srcUnhide() {
    const s = S.src;
    if (!s || s.busy) return;
    s.busy = 'unhide'; paintSrc();
    try { await unhide(s.id, s); } catch (e) { toast(msg(e, '沒有復原')); }
    if (S.src !== s) return;
    s.busy = '';
    fetchSrc(s, '[data-a="src-wrong"]');
  }

  /* 拿掉的經歷：一筆一筆復原 */
  function openHidden() {
    if (!S.d) return;
    S.src = null;
    S.hid = { cid: S.id, st: 'load', items: [], err: '', busy: '' };
    $('lf-find-box').hidden = true;
    paintHid();
    sheetShow('hidden', '拿掉的經歷');
    fetchHid(S.hid);
  }
  async function fetchHid(h) {
    try {
      const d = await api('/api/characters/' + enc(h.cid) + '/life/hidden');
      if (S.hid !== h) return;
      h.items = (d && d.items) || []; h.max = d && d.max; h.st = 'ok';
    } catch (e) {
      if (S.hid !== h) return;
      h.st = 'err'; h.err = msg(e, '讀不到');
    }
    paintHid();
  }
  function paintHid(focusSel) {
    const h = S.hid;
    if (!h) return;
    let t;
    if (h.st === 'load') t = '<div class="lf-wait" role="status"><i aria-hidden="true"></i><span>正在讀…</span></div>';
    else if (h.st === 'err') t = '<div class="lf-empty"><b>讀不到拿掉的經歷</b><p>' + esc(h.err) + '</p><div class="lf-acts"><button type="button" class="wk-btn-ghost lf-act" data-a="hid-retry">再試一次</button></div></div>';
    else if (!h.items.length) t = '<div class="lf-empty lf-pad"><b>沒有拿掉的經歷</b><p>你在「查看來源」按過「這段不對」的經歷會放在這裡，可以再放回去。</p></div>';
    else {
      t = '<p class="lf-note">這些是你按過「這段不對」的經歷，所以沒有放在生命檔案裡；足跡本身沒有刪。按「復原」就放回經歷。</p><ul class="lf-hids">' + h.items.map((x) => {
        const k = kindOf(x.kind);
        return '<li data-id="' + esc(x.id) + '"><span class="lf-ex-ic" aria-hidden="true">' + svg(k[1]) + '</span><div class="lf-ex-b"><div class="lf-ex-t"><b>' + esc(x.title) + '</b><time class="wk-num">' + esc(ymd(x.at)) + '</time></div>' +
          (x.detail ? '<p>' + esc(x.detail) + '</p>' : '') + (x.memory ? '<p class="lf-mem-n">你寫的：「' + esc(x.memory.content) + '」（存在記憶館）</p>' : '') +
          '<div class="lf-acts"><button type="button" class="wk-btn-ghost lf-sm" data-a="hid-restore" data-id="' + esc(x.id) + '"' + (h.busy ? ' disabled' : '') + '>' + (h.busy === x.id ? '正在復原…' : '復原') + '</button></div></div></li>';
      }).join('') + '</ul>' + (h.max ? '<p class="lf-foot">最多可以拿掉 ' + h.max + ' 筆；滿了要先復原一些。</p>' : '');
    }
    $('lf-sheet-b').innerHTML = t;
    if (focusSel) { const f = $('lf-sheet-b').querySelector(focusSel) || $('lf-sheet-x'); f.focus({ preventScroll: true }); }
  }
  async function hidRestore(id) {
    const h = S.hid;
    if (!h || h.busy) return;
    h.busy = id; paintHid();
    try {
      await unhide(id, null);
      if (S.hid !== h) return;
      h.items = h.items.filter((x) => x.id !== id);
    } catch (e) { toast(msg(e, '沒有復原')); }
    if (S.hid !== h) return;
    h.busy = '';
    paintHid('[data-a="hid-restore"]');
  }

  /* ───────── 換角色（抽屜） ───────── */
  function sheetList() {
    const q = ($('lf-find').value || '').trim().toLowerCase(), list = (S.list || []).filter((c) => !q || String(c.name || '').toLowerCase().indexOf(q) >= 0);
    $('lf-sheet-b').innerHTML = list.length ? '<ul class="lf-picks" role="listbox" aria-label="角色">' + list.map((c) => {
      const on = c.id === S.id, u = safeImg(c.avatar);
      return '<li><button type="button" role="option" aria-selected="' + on + '" data-a="pick" data-id="' + esc(c.id) + '"><span class="lf-pav">' + esc(initial(c.name)) + (u ? '<img alt="" loading="lazy" src="' + esc(u) + '" onerror="this.remove()">' : '') + '</span><b>' + esc(c.name) + '</b>' + (on ? svg('check') : '') + '</button></li>';
    }).join('') + '</ul>' : '<p class="lf-muted lf-pad">找不到符合的角色。</p>';
  }
  // 社交足跡只存於前景的抽屜。每次顯示都重新查核來源，沒有離線名單或備用文字。
  let social=null;
  function socialClear() {
    const s=social;
    social=null;
    if(!s)return;
    clearTimeout(s.timer);
    s.ctrl?.abort();
    s.data=s.approval=null;
    $('lf-sheet-b').replaceChildren();
  }
  function socialLeave() {
    if(sheetMode==='social')closeSheet();
  }
  function socialLive(s) {
    return s===social && valid() && sheetOn && sheetMode==='social' &&
      !parked && !covered && !document.hidden && s.id===S.id && S.d?.id===s.id;
  }
  function socialBody(html) {
    $('lf-sheet-b').innerHTML='<div class="lf-out">'+html+'</div>';
  }
  function socialButton(action,label,primary=false) {
    return '<button type="button" class="'+(primary?'wk-btn lf-act':'lf-link')+'" data-a="out-'+action+'">'+esc(label)+'</button>';
  }
  function socialPeer(p) {
    return '<bdi>'+esc(p.name)+'</bdi>'+(p.ordinal?' <small>同名 '+p.ordinal+'</small>':'');
  }
  function socialList(s) {
    const p=s.data,all=p.items;
    const choices={all:'全部',met:'相遇',again:'再遇'};
    const count=k=>all.filter(r=>k==='all' || k==='met' && r.peer || k==='again' && r.peer?.meeting>1).length;
    const match=(r)=>s.filter==='all' || (s.filter==='met'?r.peer:r.peer?.meeting>1);
    const row=(r,i)=>{
      if(!match(r))return '';
      return '<li><div class="lf-out-row"><time datetime="'+iso(r.at)+'">'+esc(ymd(r.at)+' · '+hm(r.at))+'</time>'+
        '<span>'+(r.source==='club'?'社團':'世界')+'</span></div>'+
        '<button type="button" data-a="out-source" data-i="'+i+'"><bdi>'+esc(r.title)+'</bdi><span>看原文 '+svg('right')+'</span></button>'+
        (r.peer?'<div class="lf-out-pair"><p class="lf-out-peer">和 '+socialPeer(r.peer)+' 相遇'+
          (r.peer.meeting>1?' · 期間第 '+r.peer.meeting+' 次':'')+'</p>'+
          '<button type="button" class="lf-link" data-a="out-topic" data-i="'+i+'" aria-label="聊聊這場 · '+esc(r.title)+'">聊聊這場</button></div>':'')+'</li>';
    };
    return '<div class="lf-out-filter" role="group" aria-label="篩選足跡">'+Object.keys(choices).map(k=>
      '<button type="button" data-a="out-filter" data-filter="'+k+'" aria-pressed="'+(s.filter===k)+'">'+choices[k]+' '+count(k)+'</button>').join('')+'</div>'+
      '<div aria-live="polite">'+(count(s.filter)?'<ol>'+all.map(row).join('')+'</ol>':
        '<p class="lf-muted">'+(s.filter==='again'?'這段期間還沒有和同一位角色再次相遇。':
          s.filter==='met'?'這段期間沒有雙方都開放的相遇。':'還沒有符合條件的出席。只有報名或尚未完成的活動不會列入。')+'</p>')+'</div>';
  }
  function socialPaint(s) {
    if(!socialLive(s))return;
    const p=s.data,name='<bdi>'+esc(p.name)+'</bdi>';
    const who='<div class="lf-out-head"><strong>'+name+'</strong><span>'+(p.enabled?'已開啟':'已關閉')+'</span></div>';
    const where=p.sources.map(k=>k==='world'?'世界事件':'社團活動').join('、');
    const noData='<p class="lf-note">暫時沒有開放的來源。請到 ANGEL.NET 設定，查看「允許角色參與社團活動」或「允許角色參與世界事件」。角色的自主生活和分享權限也需開啟。</p>'+
      '<div class="lf-acts">'+socialButton('angel','開啟 ANGEL.NET')+socialButton('retry','重新檢查')+'</div>';
    const remove='<details class="lf-out-rights"><summary>顯示範圍與關閉</summary>'+
      '<p class="lf-muted">只在生命檔案整理模擬出席。雙方都開啟且有相遇紀錄，才顯示名字和這段期間內的次數。同名編號只用於本次檢視。</p>'+
      '<p class="lf-foot">關閉後，雙方的相遇與用這些足跡生成的對話都會隱藏。原活動紀錄保留，再開啟從當下算起。</p>'+
      socialButton('off','關閉這位角色的足跡')+'</details>';
    if(!where){socialBody(who+(p.enabled?remove:'')+noData);return;}
    if(!p.enabled){
      socialBody(who+'<p class="lf-note">查看'+name+'出席過的'+where+'。只收錄在本機模擬、目前仍公開的活動。</p>'+
        '<p class="lf-note">兩位角色都開啟後，才會在相遇紀錄中看到彼此的名字。開啟足跡不會發文、讀取私訊或呼叫模型。要用相遇生成對話，需另外確認。</p>'+
        (p.first?'':'<p class="lf-note">先前關閉的紀錄會保持隱藏。</p>')+
        '<div class="lf-acts">'+socialButton('start','從現在開啟',true)+(p.first?socialButton('history','開啟並顯示近 30 天'):'')+'</div>');
      return;
    }
    const since=p.since<=p.now-30*864e5?'近 30 天':ymd(p.since)+' '+hm(p.since)+' 起';
    const notice=s.notice?'<p class="lf-note lf-out-info" role="status">'+esc(s.notice)+'</p>':'';
    s.notice='';
    socialBody(who+'<p class="lf-out-range">'+esc(since)+' · '+where+' · 本機模擬</p>'+notice+remove+socialList(s));
  }
  function socialFailure(s,message) {
    s.data=null;
    socialBody('<p class="lf-note" role="alert">'+esc(message)+'</p>'+socialButton('retry','重新讀取'));
    $('lf-sheet-b').querySelector('[data-a="out-retry"]')?.focus({preventScroll:true});
  }
  function socialGo(post) {
    try {
      if(!W.live || !valid() || !W.go)throw Error();
      if(post){
        const owner=W.draftOwner();
        if(typeof owner!=='string')throw Error();
        sessionStorage.setItem('an:open',JSON.stringify({post,owner,t:Date.now()}));
      }
      closeSheet();
      W.go('Angel.html');
    } catch {
      try { if(post)sessionStorage.removeItem('an:open'); } catch {}
      if(social && socialLive(social))socialFailure(social,'無法開啟 ANGEL.NET，請稍後再試。');
      else toast('無法開啟 ANGEL.NET，請稍後再試。');
    }
  }
  async function socialLoad(action='read',index) {
    const s=social;
    if(!s || !socialLive(s))return;
    const data=s.data, source=action==='source', write=['start','history','off'].includes(action);
    if((source || write) && (!data?.token || s.writing))return;
    if(source && (!Number.isSafeInteger(index) || !data.items[index]))return;
    clearTimeout(s.timer);
    s.ctrl?.abort();
    const ctrl=s.ctrl=new AbortController(), current=()=>socialLive(s) && !ctrl.signal.aborted && s.ctrl===ctrl;
    s.writing=write;
    s.approval=s.data=null;
    const body=$('lf-sheet-b'), focus=body.contains(document.activeElement), path=lifeUrl(s.id)+'/social';
    const details=action==='refresh' && body.querySelector('details')?.open;
    body.scrollTop=0;
    socialBody('<p class="lf-wait" role="status"><i></i>'+(write?'正在儲存設定…':source?'正在核對原文…':'正在核對出席紀錄…')+'</p>');
    try {
      if(source){
        const r=await api(path+'/source',{signal:ctrl.signal,body:{token:data.token,index}});
        if(!current())return;
        if(typeof r?.post!=='string' || !r.post)throw Error();
        socialGo(r.post);
        return;
      }
      if(write){
        const r=await api(path,{method:'PUT',signal:ctrl.signal,body:{on:action!=='off',history:action==='history',token:data.token}});
        if(!current())return;
        if(!r?.ok)throw Error();
        s.writing=false;
      }
      const r=await api(path,{signal:ctrl.signal});
      if(!current())return;
      if(!Array.isArray(r?.sources) || !Array.isArray(r?.items) || typeof r.enabled!=='boolean' || r.name!==S.d.name)
        throw Error();
      s.data=r;
      s.openedAt=Date.now();
      if(action!=='refresh' || !s.filter || !r.enabled || !r.sources.length)s.filter='all';
      socialPaint(s);
      const rights=body.querySelector('details');
      if(details && rights)rights.open=true;
      if(focus)$('lf-sheet-x').focus({preventScroll:true});
      // Recheck before the 5-minute confirmation expires or an old row leaves
      // the rolling 30-day window. The drawer holds no timers while closed.
      const expires=(r.items.at(-1)?.at ?? r.now)+30*864e5-r.now+1;
      s.timer=setTimeout(()=>{ if(current())socialLoad('refresh'); },Math.max(1000,Math.min(240000,expires)));
    } catch(e) {
      if(!current())return;
      socialFailure(s,e?.status===409?'角色、權限或來源已變更，請重新核對。':source?'找不到原文，請重新核對。':
        write?'無法確認設定是否已儲存，請重新讀取。':'讀不到社交足跡，請重試或重新開啟生命檔案。');
    } finally { if(current())s.writing=false; }
  }
  const socialHints={
    off:'角色私聊目前關閉。可到「誰可以主動找你」查看「角色之間會私下聊天」。這是所有角色的總開關，開啟後查看角色手機可能使用 AI 額度。',
    phones:'雙方都要固定開放角色手機和聊天紀錄，並允許私聊。臨時借閱不適用。',
    latest:'目前的來往許可只適用於最近一次相遇。請從這兩位角色最近的共同活動開啟。',
    allow:'這兩位角色目前未允許來往。可以先查看這一對的設定。查看或調整來往都不會生成對話。',
    quiet:'現在是安靜時段，稍後再來。',
    paused:'目前無法生成。請確認雙方都開啟自主活動、主動聯絡與分享，且每日上限大於零。',
    model:'尚未接上可用的模型。請到「AI 設定」確認服務。',
    limit:'今天的名額已用完、間隔太短，或仍有生成在處理。中斷後請等兩分鐘，再從原本的角色和活動重試。',
    exhausted:'今天的手機重試次數已用完。',
    past:'這場已有對話，已超過三天的查看期限，不會再次生成。'
  };
  async function socialTopic(index,op='preview') {
    const s=social;
    if(!s || !socialLive(s) || !s.data || s.writing)return;
    const item=s.data.items[index], toggle=op==='toggle', write=op==='generate' || toggle;
    const ticket=write?s.approval:s.data;
    if(!item?.peer || !ticket?.token || write && (ticket.index!==index || ticket.action!==op))return;
    s.approval=null;
    clearTimeout(s.timer);
    s.ctrl?.abort();
    const ctrl=s.ctrl=new AbortController(),current=()=>socialLive(s) && !ctrl.signal.aborted && s.ctrl===ctrl;
    const path=lifeUrl(s.id)+'/social/',body=$('lf-sheet-b');
    const back=socialButton('back','回到足跡'), manage=socialButton('permission','來往設定');
    const self='<bdi>'+esc(s.data.name)+'</bdi>',other=socialPeer(item.peer);
    const names=self+' 和 '+other;
    const head='<div class="lf-out-head"><strong>'+names+'</strong><span>角色私聊</span></div>'+
      '<p class="lf-out-range">'+esc(ymd(item.at))+' · <bdi>'+esc(item.title)+'</bdi></p>';
    const show=(html,focus='back')=>{
      socialBody(html);
      body.scrollTop=0;
      body.querySelector('[data-a="out-'+focus+'"]')?.focus({preventScroll:true});
    };
    s.writing=write;
    show('<p class="lf-wait" role="status"><i></i>'+(toggle?'正在儲存來往設定…':write?'正在生成對話…':'正在核對兩支手機…')+'</p>'+
      (toggle?'':write?'<p class="lf-note">停止後不再接收這次結果。已送出的請求仍可能計費。</p>'+socialButton('back','停止並返回'):back));
    try{
      const view=await api(path+op,{body:{token:ticket.token,index},signal:ctrl.signal});
      if(!current())return;
      let expires=60000;
      if(view.state==='blocked' && Object.hasOwn(socialHints,view.reason)){
        const link=['off','paused','quiet'].includes(view.reason)?socialButton('policy','主動聯絡設定'):
          op==='preview' && ['allow','past','limit','model','exhausted'].includes(view.reason)?manage:'';
        show(head+'<p class="lf-note lf-out-info" role="status">'+esc(socialHints[view.reason])+'</p><div class="lf-acts">'+link+back+'</div>');
      }else if(op==='permission' && view.state==='permission' && typeof view.token==='string' && Number.isSafeInteger(view.until)){
        const source=view.source==='meeting'?'這次相遇':view.source==='friend'?'雙方已確認為好友':'已有角色關係';
        s.approval={token:view.token,index,action:'toggle'};
        expires=view.until-Date.now()-200;
        show(head+'<p class="lf-note lf-out-info"><b>'+(view.enabled?'已允許來往':'尚未允許來往')+'</b> · '+source+
          '<br>與「TA 的手機 → 聯絡人與紀錄 → 角色來往」共用同一份設定。</p>'+
          (view.enabled?'<p class="lf-note">停止後，兩人的舊對話會隱藏，也不再生成新對話。重新允許不會重開舊紀錄。</p>':
          '<p class="lf-note">允許後，打開角色手機可能使用 AI 額度，提供雙方的名字、人設、語氣、興趣、關係和近期交談次數給模型。'+
          (view.source==='meeting'?'換成新相遇後需要再次確認。':'這份許可會用在這兩人的日常來往。')+'</p>'+
          '<p class="lf-note">這一步只改設定。要讓兩人聊這場活動，還要另外確認生成。</p>')+
          '<div class="lf-acts">'+socialButton('toggle',view.enabled?'確認停止來往':'確認允許來往',true)+back+'</div>');
      }else if(toggle && view.state==='changed'){
        s.writing=false;
        s.notice=view.enabled?'已允許來往。若想生成對話，請再點「聊聊這場」。':'這兩位角色已停止來往，舊對話已隱藏。';
        return socialLoad('refresh');
      }else if(op==='preview' && view.state==='ready' && typeof view.token==='string' &&
          view.count===item.peer.meeting && typeof view.topic==='string' && Number.isSafeInteger(view.until)){
        s.approval={token:view.token,index,action:'generate'};
        expires=view.until-Date.now()-200;
        show(head+'<p class="lf-note lf-out-info"><b>'+esc(view.topic)+'</b> · 期間第 '+view.count+
          ' 次相遇<br>只從足跡提供活動類別、主題和次數。標題、原文和行程不會送出。</p>'+
          '<p class="lf-note">使用'+self+'目前的 AI 服務。另會提供兩人的名字、人設、語氣、興趣、彼此關係與近期交談次數。請先確認設定裡沒有私人資料。</p>'+
          '<p class="lf-note">對話寫入你的餘溫存檔，兩支角色手機可查看三天。每位角色每天限一段，不會發到真人群組。</p>'+
          '<p class="lf-note"><b>'+(view.retry?'重試會使用一次手機重試次數，並可能再次計費。':'本次生成可能消耗 AI 額度。')+'</b></p>'+
          '<div class="lf-acts">'+socialButton('generate',view.retry?'確認重試':'確認生成',true)+manage+back+'</div>');
      }else if(view.state==='saved'){
        show(head+'<p class="lf-note lf-out-info" role="status">已存到兩位角色的手機，三天內可以重看。查看不消耗 AI 額度。</p>'+
          '<div class="lf-acts">'+socialButton('read','查看對話',true)+manage+back+'</div>','read');
      }else if(op==='transcript' && view.state==='read' && Array.isArray(view.lines) && view.lines.length && Number.isSafeInteger(view.at)){
        const list=view.lines.map(l=>'<li class="'+(l.self?'lf-out-self':'lf-out-other')+'"><b>'+(l.self?self:other)+
          '</b><p dir="auto">'+esc(l.text)+'</p></li>').join('');
        expires=Math.min(expires,view.at+3*864e5-(s.data.now+(Date.now()-s.openedAt)));
        show(head+'<p class="lf-foot">AI 模擬 · '+esc(ymd(view.at)+' '+hm(view.at))+'</p><ol class="lf-out-lines">'+list+'</ol>'+back);
      }else throw Error();
      s.timer=setTimeout(()=>{if(current())socialLoad('refresh');},Math.max(0,expires));
    }catch(err){
      if(!current())return;
      socialFailure(s,err?.status===409?'授權或相遇紀錄已更新，請重新選擇。':
        toggle?'無法確認來往設定是否已儲存，請重新讀取。':write?'無法確認已儲存。請重新讀取，核對有沒有對話後再決定是否重試。':'暫時無法查看，請重新核對。');
    }finally{if(current())s.writing=false;}
  }
  function socialAction(a,b) {
    if(a==='out-open'){
      if(sheetOn || !S.d || !S.id || parked || covered || document.hidden)return;
      social={id:S.id};
      $('lf-find-box').hidden=true;
      sheetShow('social','社交足跡');
      socialLoad();
    } else if(social && socialLive(social) && b.isConnected){
      if(a==='out-retry')socialLoad();
      else if(a==='out-back')socialLoad('refresh');
      else if(a==='out-topic')socialTopic(social.selected=Number(b.dataset.i));
      else if(a==='out-permission')socialTopic(social.selected,'permission');
      else if(a==='out-toggle')socialTopic(social.selected,'toggle');
      else if(a==='out-policy'){socialLeave();S.stale=true;W.go('Proactive.html');}
      else if(a==='out-generate')socialTopic(social.selected,'generate');
      else if(a==='out-read')socialTopic(social.selected,'transcript');
      else if(a==='out-angel')socialGo();
      else if(a==='out-filter' && social.data && ['all','met','again'].includes(b.dataset.filter)){
        social.filter=b.dataset.filter;
        const open=$('lf-sheet-b').querySelector('details')?.open;
        socialPaint(social);
        if(open)$('lf-sheet-b').querySelector('details').open=true;
        $('lf-sheet-b').querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
      } else if(a==='out-source')socialLoad('source',Number(b.dataset.i));
      else if(['out-start','out-history','out-off'].includes(a))socialLoad(a.slice(4));
    }
  }
  // 同一個抽屜四種用法：who＝換一位角色、src＝這一筆的來源、hidden＝拿掉的經歷、social＝社交足跡
  function sheetShow(mode, title) {
    if(sheetMode==='social' && mode!=='social')socialClear();
    sheetMode = mode;
    $('lf-sheet-t').textContent = title;
    $('lf-sheet-b').scrollTop = 0;
    if (sheetOn) return;
    sheetOn = true; sheetFocus = document.activeElement;
    clearTimeout(sheetTimer);
    $('lf-sheet').hidden = $('lf-scrim').hidden = false;
    $('lf-scroll').inert = true; document.querySelector('.lf-top').inert = true;
    requestAnimationFrame(() => { $('lf-sheet').classList.add('on'); $('lf-scrim').classList.add('on'); const f = $('lf-sheet').querySelector('[aria-selected="true"]') || $('lf-sheet-x'); f.focus({ preventScroll: true }); if (f.scrollIntoView) f.scrollIntoView({ block: 'nearest' }); });
  }
  async function openSheet() {
    if (sheetOn) return;
    await loadList();
    if (!S.list || !S.list.length) { toast('還沒有其他角色'); return; }
    $('lf-find-box').hidden = S.list.length < 12; $('lf-find').value = '';
    sheetList();
    sheetShow('who', '換一位角色');
  }
  function closeSheet() {
    if (!sheetOn) return false;
    socialClear();
    sheetOn = false; sheetMode = ''; S.src = null; S.hid = null;
    $('lf-sheet').classList.remove('on'); $('lf-scrim').classList.remove('on');
    $('lf-scroll').inert = false; document.querySelector('.lf-top').inert = false;
    if (sheetFocus && sheetFocus.isConnected) sheetFocus.focus({ preventScroll: true });
    sheetTimer = setTimeout(() => { $('lf-sheet').hidden = $('lf-scrim').hidden = true; }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 380);
    return true;
  }
  function pick(id) {
    closeSheet();
    if (!id || id === S.id) return;
    if (draftJob) { draftJob.abort(); draftJob = null; }
    S.draft = null;
    load(id, false, S.tab);   // 從抽屜換角色：留在原本那一頁，方便對照
  }

  /* ───────── 事件 ───────── */
  $('lf-back').addEventListener('click', () => { if (closeSheet()) return; if (W && W.back) W.back(); else history.back(); });
  $('lf-who').addEventListener('click', openSheet);
  $('lf-scrim').addEventListener('click', closeSheet);
  $('lf-sheet-x').addEventListener('click', closeSheet);
  $('lf-retry').addEventListener('click', () => { if (S.id) load(S.id, !!S.d); else start(); });
  $('lf-find').addEventListener('input', (e) => { if (!e.isComposing) sheetList(); });
  $('lf-find').addEventListener('compositionend', sheetList);
  $('lf-tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });
  $('lf-tabs').addEventListener('keydown', (e) => {
    const order = ['story', 'growth', 'exp', 'aims', 'dreams'], i = order.indexOf(S.tab);
    const n = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: order.length - 1 }[e.key];
    if (n === undefined) return;
    e.preventDefault();
    setTab(order[(n + order.length) % order.length], true);
  });
  document.getElementById('lf').addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]');
    if (!b || b.disabled || !valid()) return;
    const a = b.dataset.a;
    if (a?.startsWith('out-')) socialAction(a,b);
    else if (a === 'expand') { S.open[b.dataset.k] = !S.open[b.dataset.k]; const p = $('lf-p-' + b.dataset.k); if (p) p.classList.toggle('clamp', !S.open[b.dataset.k]); b.setAttribute('aria-expanded', String(!!S.open[b.dataset.k])); b.textContent = S.open[b.dataset.k] ? '收起' : '展開全文'; }
    else if (a === 'self-all') { S.open.selfAll = !S.open.selfAll; renderPanel(true); }
    else if (a === 'veto') veto(b);
    else if (a === 'kind') setKind(b.dataset.k || '');
    else if (a === 'more') { if (S.ex) { S.ex.err = ''; loadMore(); } }
    else if (a === 'gfp-retry') { S.gfp = null; renderPanel(true); }
    else if (a === 'chat') goChat(b);
    else if (a === 'soul-pair') {
      const actor=S.id,{born,days}=S.d?.soul||{};
      if(!actor||!Number.isSafeInteger(born)||!(days?.length>=2))return;
      window.WarmthSoulDay?.compare?.({actor,born,day:days.at(-2).day,compare:days.at(-1).day},
        ()=>valid()&&S.id===actor&&S.d?.soul?.born===born);
    }
    else if (a === 'soul-review') {
      const actor=S.id,day=b.dataset.day,born=S.d?.soul?.born;
      if(!actor||!Number.isSafeInteger(born)||!S.d.soul.days?.some(r=>r.day===day))return;
      window.WarmthSoulDay?.open({actor,born,day},()=>valid()&&S.id===actor&&S.d?.soul?.born===born);
    }
    else if (a === 'soul-relation') setTab('growth');
    else if (a === 'soul-schedule' || a === 'soul-phone') {
      const schedule = a === 'soul-schedule';
      try { sessionStorage.setItem(schedule ? 'warmth.schedule.char' : 'warmth.taphone.char', S.id); }
      catch { if (schedule) { toast('無法傳送角色資料，請從日程選擇角色。'); return; } }
      S.stale=true;
      W.go(schedule ? 'Schedule.html' : 'TaPhone.html?c='+enc(S.id));
    }
    else if (a === 'proactive') { S.stale = true; W.go('Proactive.html#c=' + enc(S.id)); }
    else if (a === 'ai') { S.stale = true; W.go('AI.html'); }
    else if (a === 'set') openSet();
    else if (a === 'emotion-on') emotionOn(b);
    else if (a === 'draft') draft();
    else if (a === 'draft-stop') { if (draftJob) draftJob.abort(); }
    else if (a === 'draft-drop') { if (draftJob) { draftJob.abort(); draftJob = null; } S.draft = null; renderPanel(true); }
    else if (a === 'draft-save') draftAsk(true);
    else if (a === 'draft-no') draftAsk(false);
    else if (a === 'draft-yes') draftSave();
    else if (a === 'retry') { if (S.id) load(S.id, false, S.tab); else start(); }
    else if (a === 'who') openSheet();
    else if (a === 'pick') pick(b.dataset.id);
    else if (a === 'wl') openDream(b.dataset.id || '');
    else if (a === 'wl-all') openDream('');
    else if (a === 'wl-jump') { const el = document.querySelector('.lf-lines'); if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
    else if (a === 'src') openSrc(b.dataset.id || '');
    else if (a === 'src-retry') { if (S.src) { S.src.st = 'load'; paintSrc(); fetchSrc(S.src); } }
    else if (/^mem-(edit|cancel|save|del|restore)$/.test(a)) memAct(a, b.dataset.mid || '');
    else if (a === 'mem-hall') { const id = S.id; try { sessionStorage.setItem('warmth.memory.char', id); } catch (e) { /* 略過 */ } closeSheet(); S.stale = true; W.go('Memory.html'); }
    else if (a === 'src-wrong') { if (S.src) { S.src.wrong = true; paintSrc('#lf-wrong-in'); } }
    else if (a === 'src-wrong-no') { if (S.src) { S.src.wrong = false; S.src.note = ''; paintSrc('[data-a="src-wrong"]'); } }
    else if (a === 'src-hide') srcHide();
    else if (a === 'src-unhide') srcUnhide();
    else if (a === 'hidden') openHidden();
    else if (a === 'hid-retry') { if (S.hid) { S.hid.st = 'load'; paintHid(); fetchHid(S.hid); } }
    else if (a === 'hid-restore') hidRestore(b.dataset.id || '');
  });
  // 抽屜裡的輸入框：字先記在狀態裡（重畫抽屜時不會不見）
  document.getElementById('lf').addEventListener('input', (e) => {
    const t = e.target, k = t && t.dataset && t.dataset.in;
    if (!k || !S.src) return;
    if (k === 'edit') S.src.text = t.value; else if (k === 'note') S.src.note = t.value;
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.isComposing && closeSheet()) e.preventDefault(); });
  if (W) { const prev = W.handleBack; W.handleBack = () => closeSheet() || (prev ? prev.call(W) : false); }

  /* ───────── 進來、回來 ───────── */
  // 要看哪一位：別的頁面放在 sessionStorage 的（用過就拿掉；「warmth.life.tab」是要先打開的那一頁）→ 網址 ?c=角色編號（&tab=）→ 上次看的那位
  function takeTarget() {
    try {
      const v = sessionStorage.getItem(KEY) || '', t = sessionStorage.getItem(TAB_KEY) || '';
      sessionStorage.removeItem(KEY); sessionStorage.removeItem(TAB_KEY);
      return v ? { id: v, tab: t } : null;
    } catch (e) { return null; }
  }
  function target() {
    let q = null;
    try { const u = new URLSearchParams(location.search), c = u.get('c'); if (c) q = { id: c, tab: u.get('tab') || '' }; } catch (e) { q = null; }
    const last = lsGet(LAST);
    return takeTarget() || q || (last ? { id: last, tab: '', last: true } : null);
  }
  let takingResult=false;
  // A shortcut never replaces an open planner or unfinished biography.
  function visitResult() {
    if (takingResult) return true;
    const request=W?.findIntent?.take();
    if (!request) return false;
    const expired=()=>window.WarmthI18n?.t('find.expired')||'結果已變動，請重新搜尋。';
    const inUse=()=>sheetOn||draftJob||S.draft||social;
    if (inUse()) {
      toast(window.WarmthI18n?.t('find.editing')||'請先完成或關閉原本的編輯。');
      return true;
    }
    takingResult=true;
    const before=seq;
    W.findIntent.resolve(request).then(found=>{
      if (!valid() || before!==seq || inUse())return;
      loadList();
      return load(found.id,false,'story');
    }).catch(()=>{
      if(!valid()||before!==seq)return;
      if(S.d)toast(expired());else renderError(expired());
    }).finally(()=>{takingResult=false;});
    return true;
  }
  async function start() {
    if (!valid()) return;
    renderLoading();
    if (visitResult())return;
    let t = target();
    if (!t || t.last) {
      const list = await loadList();
      if (!valid()) return;
      // 上次看的那位已經不在角色清單裡（刪掉了）：不顯示「找不到」，改看清單上的第一位
      if (t && list && !list.some((c) => c.id === t.id)) t = null;
      if (!t) {
        if (!list || !list.length) { renderError(list ? '還沒有角色。先到「聊天」認識一位角色吧。' : '讀不到角色清單。'); return; }
        t = { id: list[0].id, tab: '' };
      }
    } else loadList();
    load(t.id, false, t.tab);
  }
  function resume() {
    if (retired || parked || covered || document.hidden || visitResult()) return;
    const t = takeTarget();
    if (t && t.id !== S.id) { closeSheet(); if (draftJob) { draftJob.abort(); draftJob = null; } S.draft = null; load(t.id, false, t.tab); return; }
    if (t && TAB_HTML[t.tab] && S.d) { closeSheet(); setTab(t.tab); }
    if (S.stale && S.id) { S.stale = false; load(S.id, true); }
    else if (S.d && S.tab === 'dreams') renderPanel(true);   // 從夢境回來：世界線可能多了一條或換了一條
  }
  document.addEventListener('wos:hidden', () => { parked = true; socialLeave(); });
  document.addEventListener('wos:covered', () => { covered = true; socialLeave(); });
  document.addEventListener('wos:shown', () => { parked = false; resume(); });
  document.addEventListener('wos:uncovered', () => { covered = false; resume(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) resume(); else socialLeave(); });
  window.addEventListener('wos:discard', () => { socialLeave(); retired = true; if (job) job.abort(); if (draftJob) draftJob.abort(); if (io) io.disconnect(); });
  window.addEventListener('pagehide', (e) => { socialLeave(); if (!e.persisted) { retired = true; if (job) job.abort(); if (draftJob) draftJob.abort(); } });
  if (W?.listenHost) W.listenHost('yw:phone-permission',()=>{
    if(social && socialLive(social))socialLoad('refresh');
  });
  if (W && W.on) W.on((ev) => {
    if(ev?.type==='refresh' && typeof ev.scope==='string' && ev.scope.startsWith('life:history:')){
      historyEpoch++;
      if(!S.id || ev.scope!=='life:history:'+S.id)return;
      updateSoul(true);
      if(!S.d || ['hide','unhide'].includes(S.src?.busy) || S.hid?.busy)return;
      // Refresh another window's open list too. No experience data or
      // correction text is sent on the event bus.
      S.stale=true;
      S.d.experiences={items:[],counts:{},next:null,total:0,hidden:0};
      S.ex={kind:'',items:[],next:null,loading:true,err:''};
      S.gfp=null;
      if(S.tab==='exp'||S.tab==='growth')renderPanel(true);
      if(!parked && !covered && !document.hidden && !job)load(S.id,true);
      return;
    }
    if (!ev || !S.id) return;
    if(social && !social.writing && (ev.type==='autonomy' || ev.type==='refresh' &&
        /^(?:an:|all$|characters|relationship:|social|feed|life:(outings|share|calendar)|privacy|pause|proactive)/.test(ev.scope||''))) {
      if(socialLive(social))socialLoad('refresh');else socialLeave();
    }
    if (ev.type === 'autonomy' || (ev.type === 'refresh' && (ev.scope === 'all' || ev.scope === 'characters' || ev.scope === 'relationship:' + S.id))) {
      S.stale = true; updateSoul(true);
    } else if (ev.type === 'refresh' && (ev.scope === 'state:' + S.id || ev.scope === 'soul:' + S.id)) updateSoul(false);
  });
  if (W && W.onOwnerChange) W.onOwnerChange(() => {
    retired = true; if (job) job.abort(); if (draftJob) draftJob.abort(); closeSheet();
    S.d = null; S.list = null; S.id = '';
    renderError('帳號已切換，請重新開啟。');
  });
  start();
})();
