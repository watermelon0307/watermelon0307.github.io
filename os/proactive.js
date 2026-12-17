/* 誰可以主動找你（os/Proactive.html，設定 → 陪伴與聊天；角色設定裡的「主動找你」也連到這裡）
 * 後端：GET／PUT /api/proactive（index.app.js 的 ywInitView、ywInitOf、ywInitJobOff）
 *   總開關 mode：all 都可以（預設，跟以前一樣）｜chatted 只有我主動聊過的角色（推薦）｜none 全部都不要
 *   每位角色：allow（＝!data.proactiveOff，跟角色設定、聊天設定是同一個開關）、cap 每天最多幾則（null＝預設）、callOff 不主動打電話
 *   aiChats：角色之間私下聊天（跟「設定 → 陪伴」那一列同步：使用者資料 aiChats＋localStorage warmth.settings.priv）
 * 省多少：用每位角色的每天次數上限估（主動訊息）＋每位大約 2 次（動態、留言、生活紀錄），寫「大約」。
 * 角色名、頭像網址一律當純文字／屬性值跳脫（esc）。 */
(function () {
  'use strict';
  var W = window.WOS;
  var view = document.getElementById('pvview'), toastEl = document.getElementById('pvtoast');
  if (!W || !view) return;
  var EXTRA = 2;   // 每位角色每天除了主動訊息以外，大約還會在背景用幾次（動態、留言、生活紀錄、早晚安）
  var S = { v: null, err: '', busy: '', focus: '' };
  try { var m = /(?:^|[#&])c=([^&]+)/.exec(location.hash || ''); if (m) S.focus = decodeURIComponent(m[1]); } catch (e) { S.focus = ''; }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var toast = window.WOS.ui.notice(toastEl, 2600);
  function svg(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }

  // ---------- 頭像：/uploads 的先跟外殼拿成 blob 網址；其他只收 http(s)、data:image、blob、站內相對路徑 ----------
  var avs = Object.create(null), detached = false;
  const localPictures = new Set();
  function clearPrivateView() {
    detached = true;
    S.v = null;
    S.quietDraft = null;
    S.query = '';
    S.err = '';
    view.replaceChildren();
    toastEl.textContent = '';
    for (const url of localPictures) URL.revokeObjectURL(url);
    localPictures.clear();
    avs = Object.create(null);
  }
  W.onOwnerChange?.(clearPrivateView);
  window.addEventListener('wos:discard',clearPrivateView,{once:true});
  function pic(c) {
    var a = c && typeof c.avatar === 'string' ? c.avatar.trim() : '';
    if (!a) return '';
    if (avs[a] !== undefined) return avs[a];
    if (/^\/uploads\/[\w.-]+$/.test(a) && W.host && W.host.fetch) {
      avs[a] = '';
      Promise.resolve(W.host.fetch(a)).then(function (r) { if (!r || !r.ok) throw new Error('HTTP'); return r.blob(); })
        .then(function (b) {
          if (detached || !S.v?.chars?.some(c=>c.avatar===a)) return;
          avs[a]=URL.createObjectURL(b);
          localPictures.add(avs[a]);
          for (const img of view.querySelectorAll('[data-pic]')) if (img.dataset.pic===a) {
            const el=document.createElement('img');
            el.alt=''; el.src=avs[a]; el.loading='lazy';
            img.replaceChildren(el);
          }
        }, function () { avs[a] = ''; });
      return '';
    }
    if (!/^(https?:|data:image\/|blob:|\.?\/(?!uploads\/))/.test(a)) return (avs[a] = '');
    try { return (avs[a] = new URL(a, window.top.location.href).href); } catch (e) { return (avs[a] = ''); }
  }
  function av(c) { var u = pic(c); return '<span class="pv-av" aria-hidden="true"' + (!u && /^\/uploads\//.test(c.avatar) ? ' data-pic="'+esc(c.avatar)+'"' : '') + '>' + (u ? '<img src="' + esc(u) + '" alt="" loading="lazy">' : esc(Array.from(String(c.name || '?'))[0] || '?')) + '</span>'; }

  // ---------- 估算 ----------
  function okIn(c, mode) { return !!(c.allow && !c.rel && mode !== 'none' && (mode !== 'chatted' || c.chatted)); }
  function perDay(c) { return (c.still ? 0 : Math.max(0, +c.capEff || 0)) + EXTRA; }
  function est(mode) { var n = 0, x = 0; (S.v ? S.v.chars : []).forEach(function (c) { if (okIn(c, mode)) { n++; x += perDay(c); } }); return { n: n, x: x }; }

  var REL = { blocked: '你把 TA 拉黑了，TA 不會主動找你', blockedMe: 'TA 現在把你拉黑了，不會主動找你', paused: '你們正在暫停互動，TA 不會主動找你', unfriend: '你刪除了 TA 的好友，TA 不會主動找你', restrict: '你在「關係管理」限制了 TA 主動找你' };
  function stateOf(c, mode) {
    if (c.rel) return { ok: false, t: REL[c.rel] || REL.restrict };
    if (!c.allow) return { ok: false, t: '已關閉主動聯絡' };
    if (mode === 'none') return { ok: false, t: '已暫停所有角色的主動聯絡' };
    if (mode === 'chatted' && !c.chatted) return { ok: false, wait: true, t: '你還沒跟 TA 聊過，所以 TA 不會主動找你' };
    if (c.still) return { ok: true, t: '主動度為 0，平時不傳訊息' };
    var cap = Math.max(0, +c.capEff || 0);
    if (!cap) return { ok: true, t: '每日上限為 0，僅保留其他活動' };
    const limited=c.cap!=null && Number(c.cap)>cap;
    return { ok: true, t: limited ? '目前上限為每天 '+cap+' 次' : (c.callOff?'僅主動傳訊息':'可主動傳訊息和來電') };
  }

  // ---------- 畫面 ----------
  var MODES = [
    { k: 'all', n: '都可以', s: '依角色開關和每日上限' },
    { k: 'chatted', n: '只有我主動聊過的角色', s: '私訊過的角色才可主動聯絡', tag: '推薦' },
    { k: 'none', n: '全部都不要主動找我', s: '暫停自主活動，仍會回覆你' }
  ];
  var STOP = [
    ['主動傳訊息', '想你了、分享近況、早安晚安、關心你、追問你們說好的事、節日祝福和紅包、偷偷準備的禮物'],
    ['主動打電話', '「想聽聽你的聲音」那種來電'],
    ['自己發動態、自己去留言', '朋友圈的動態、在別人動態底下留言（TA 身邊熟人的留言也一起停）'],
    ['串門', '不會自己去找朋友聊天，也不會被別的角色選去串門'],
    ['角色之間私下聊天', '你打開 TA 的手機時，不會再寫新的；別的角色也不會找 TA 私下聊'],
    ['每天的生活紀錄', '生活足跡、小作品、夢、TA 對自己的描述這些每天自動寫的內容'],
    ['寫信、留紙條、邀請', '自己寫信給你、在家裡留紙條、邀請你建立情侶空間'],
    ['感知叫醒', '你的生活有動靜時，不會叫醒這位角色']
  ];
  var KEEP = [
    '你傳訊息、打電話、戳一戳，TA 照常回你',
    '你在 TA 的動態底下留言、在家裡留紙條，TA 照常回',
    '你設的提醒、叫醒電話、監督計畫、約會（這些是你們的約定）',
    '你自己按「現在讓 TA 去串門」照常可以（會用到額度）',
    '你打開 TA 的日記、手機時要看的內容，聊天後的記憶整理'
  ];
  function sw(on, attrs, label) { return '<button type="button" role="switch" class="pv-sw" aria-checked="' + (on ? 'true' : 'false') + '" aria-label="' + esc(label) + '" ' + attrs + '><i></i></button>'; }
  function capSel(c) {
    var v = c.cap == null ? '' : String(c.cap), h = '<option value=""' + (v === '' ? ' selected' : '') + '>預設（' + esc(S.v.capDefault) + ' 次）</option>';
    for (var i = 0; i <= (S.v.capMax || 12); i++) h += '<option value="' + i + '"' + (v === String(i) ? ' selected' : '') + '>' + i + ' 次' + (i === 0 ? '（不傳訊息）' : '') + '</option>';
    return '<select class="pv-sel" data-b="cap" data-id="' + esc(c.id) + '" aria-label="' + esc(c.name) + ' 每天最多主動幾次">' + h + '</select>';
  }
  const clock = date => [date.getHours(),date.getMinutes()].map(n=>String(n).padStart(2,'0')).join(':');
  const day = date => [date.getFullYear(),date.getMonth(),date.getDate()].join('-');
  function checkTime(at, now) {
    if (!Number.isFinite(at) || !Number.isFinite(now) || at<=now) return '';
    const next=new Date(at);
    const label=day(next)===day(new Date(now)) ? '今天' : (next.getMonth()+1)+'/'+next.getDate();
    return label+' '+clock(next);
  }
  function frequency(c, allowed) {
    if (!Number.isSafeInteger(c.used)) return '';
    const extra=[];
    const q=S.v.quiet;
    if (allowed && !c.still && c.capEff) {
      if (!c.remaining) extra.push('今天已達上限');
      else if (q?.active) extra.push('安靜中');
      else {
        const next=checkTime(c.nextAt,S.v.now);
        if (next) extra.push('下次檢查 '+next);
      }
    }
    return '<div class="pv-usage"><span>今天已聯絡 <b>'+c.used+'</b> 次</span>'+
      (extra.length?'<span>'+esc(extra.join(' · '))+'</span>':'')+'</div>';
  }
  function quietPanel(q) {
    if (!q) return '';
    const text=q.invalid ? '時段設定異常，已暫停主動私訊。請重新設定。' :
      q.enabled ? (q.active?'安靜中，至 '+q.end:'每天 '+q.start+' – '+q.end) : '關閉中';
    const draft=S.quietDraft || q;
    const input=(name,label)=>'<label>'+label+'<input type="time" data-time="'+name+'" step="60" required value="'+esc(draft[name])+'"></label>';
    return '<section class="pv-sec pv-quiet" aria-label="主動聯絡的安靜時段">'+
      '<div class="pv-h"><b>安靜時段</b><span>裝置當地時間</span></div>'+
      '<div class="pv-card"><div class="pv-rh">'+
      '<span class="pv-moon">'+svg('M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14ZM17 4v5M14.5 6.5h5')+'</span>'+
      '<span class="pv-tx"><b>暫停主動私訊和來電</b><small class="pv-current" aria-live="polite">'+esc(text)+'</small></span>'+
      sw(q.enabled,'data-b="quiet"','每天使用安靜時段')+'</div>'+
      '<div class="pv-times">'+input('start','開始')+input('end','結束')+'</div>'+
      '<div class="pv-hours" aria-hidden="true"><div class="pv-track"><i></i><i></i><em></em></div>'+
      '<div class="pv-ticks"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div></div>'+
      '<p class="pv-info" aria-live="polite"></p>'+
      '<div class="pv-actions" hidden><button type="button" class="pv-btn" data-b="undo-time">取消修改</button>'+
      '<button type="button" class="pv-btn" data-b="save-time">儲存時段</button></div></div>'+
      '<p class="pv-note">安靜時段內仍會回覆你，預約提醒與叫醒電話照常。動態和其他通知各自設定。</p></section>';
  }
  function showHours() {
    const panel=view.querySelector('.pv-quiet');
    if (!panel) return;
    const q=S.v.quiet, draft=S.quietDraft||q;
    const read=s=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s)?Number(s.slice(0,2))*60+Number(s.slice(3)):NaN;
    const a=read(draft.start), b=read(draft.end);
    const ok=Number.isFinite(a) && Number.isFinite(b) && a!==b;
    const dirty=!!q.invalid || q.start!==draft.start || q.end!==draft.end;
    const length=(b-a+1440)%1440, h=Math.floor(length/60), m=length%60;
    const now=new Date(S.v.now);
    const percent=value=>(value/14.4)+'%';
    const [first,last]=panel.querySelectorAll('.pv-track i');
    first.style.left=percent(ok?a:0);
    first.style.width=percent(ok?(a>b?1440:b)-a:0);
    last.style.width=percent(ok && b<a?b:0);
    panel.querySelector('.pv-track em').style.left=percent(now.getHours()*60+now.getMinutes());
    panel.querySelector('.pv-hours').classList.toggle('inactive',!q.enabled && !dirty);
    panel.querySelector('.pv-info').textContent=ok ?
      (dirty?'尚未儲存 · ':'')+(a>b?'跨日 · ':'')+(h?h+' 小時':'')+(m?' '+m+' 分鐘':'')+' · 現在 '+clock(now) :
      '請選擇兩個不同的時間';
    panel.querySelector('.pv-actions').hidden=!dirty;
    panel.querySelector('[data-b="save-time"]').disabled=!ok;
    for(const el of panel.querySelectorAll('[data-time]'))el.setAttribute('aria-invalid',String(!ok));
  }
  function editHours(event) {
    const k=event.target.dataset?.time;
    if (!['start','end'].includes(k) || !S.v?.quiet || S.busy) return;
    const {start,end}=S.v.quiet;
    S.quietDraft={start,end,...S.quietDraft,[k]:event.target.value};
    showHours();
  }
  function saveHours(toggle) {
    const q=S.v.quiet;
    if (!q) return;
    const enabled=toggle?!q.enabled:q.enabled;
    // 關閉應立即生效，即使時間欄位尚未填好。未存的時間不會覆寫現有設定。
    const times=toggle&&!enabled?q:S.quietDraft||q;
    if ((!toggle || enabled) && view.querySelector('[data-b="save-time"]').disabled) {
      toast('請先選擇兩個不同的時間');
      view.querySelector('[data-time="start"]').focus();
      return;
    }
    put({quiet:{enabled,start:times.start,end:times.end}},
      enabled?'已儲存並開啟安靜時段':toggle?'已關閉安靜時段':'已儲存時段，開關仍關閉');
  }
  view.addEventListener('input',editHours);
  view.addEventListener('change',editHours);
  function row(c, mode) {
    var st = stateOf(c, mode), cls = 'pv-row' + (st.ok ? ' ok' : ' no') + (st.wait ? ' wait' : '') + (S.focus === c.id ? ' focus' : '');
    var h = '<div class="' + cls + '" data-cid="' + esc(c.id) + '"><div class="pv-rh">' + av(c) +
      '<span class="pv-tx"><b>' + esc(c.name) + '</b><small>' + esc(st.t) + '</small></span>' +
      sw(c.allow, 'data-b="one" data-id="' + esc(c.id) + '"', '允許 ' + c.name + ' 主動找你') + '</div>';
    h += frequency(c,st.ok);
    if (c.allow && !c.rel) h += '<div class="pv-rd"><label class="pv-cap"><span>每天最多</span>' + capSel(c) + '</label>' +
      '<label class="pv-ck"><input type="checkbox" data-b="call" data-id="' + esc(c.id) + '"' + (c.callOff ? '' : ' checked') + '><span>允許來電</span></label></div>';
    return h + '</div>';
  }
  const envelope=`<svg class="pv-letter" viewBox="0 0 158 110" focusable="false" aria-hidden="true">
    <path fill="currentColor" opacity=".08" d="M11 59c1-26 27-45 51-38 36-27 72-9 69 18 26 7 29 52-2 54L45 97C19 98 1 80 11 59"/>
    <g fill="none" stroke="currentColor" stroke-width="1.4">
      <path d="M99 101q30-15 36-66M120 78q6-14 24-16M127 62q-5-15-10-17M44 98Q19 85 14 58"/>
    </g>
    <path fill="currentColor" opacity=".6" d="M135 40q-8-13 5-23 4 11-5 23m-4 14q2-14 20-16-6 14-20 16m-4 4q-17-6-16-21 16 7 16 21m-8 22q9-23 30-19-9 15-30 19M18 69Q3 65 9 47q15 10 9 22M29 87Q14 76 4 80q12 13 25 7"/>
    <g transform="rotate(-10 73 61)" stroke="currentColor" stroke-width="1.25">
      <path d="M33 48l37-25q4-2 8 0l36 25v42H33Z" fill="var(--acc-soft)"/>
      <rect x="41" y="34" width="65" height="52" rx="4" fill="var(--solid)"/>
      <path d="M53 44h38M53 51h27" fill="none" opacity=".52"/>
      <path d="M33 48l40 25 41-25v41q0 4-4 4H37q-4 0-4-4z" fill="var(--wk-btn)"/>
      <path d="M34 91l35-25q4-3 9 0l35 25" fill="var(--solid)" fill-opacity=".38"/>
      <circle cx="73" cy="68" r="7" fill="var(--solid)"/><circle cx="73" cy="68" r="4" fill="var(--acc)"/>
    </g>
    <path fill="var(--warn)" opacity=".75" d="M44 14q0 8 7 8-7 0-7 8 0-8-7-8 7 0 7-8m54-8q0 9 8 9-8 0-8 9 0-9-8-9 8 0 8-9M24 34q0 5 5 5-5 0-5 5 0-5-5-5 5 0 5-5"/>
  </svg>`;
  const normalize = name=>String(name||'').normalize('NFKC').trim().toLowerCase();
  function filterNames() {
    const status=view.querySelector('.pv-matches');
    if(!status || !S.v) return;
    const query=normalize(S.query);
    let count=0;
    const cards=view.querySelectorAll('.pv-row[data-cid]');
    for(let i=0;i<cards.length;i++){
      const matches=!query||normalize(S.v.chars[i].name).includes(query);
      if(cards[i].hidden===matches) cards[i].hidden=!matches;
      if(matches) count++;
    }
    view.querySelector('.pv-bulk').hidden=!!query;
    status.hidden=!query;
    status.textContent=query?(count?'找到 '+count+' 位角色':'找不到符合的角色。試試部分名字。'):'';
  }
  view.addEventListener('input', e=>{
    if (e.target.dataset?.b!=='search') return;
    S.query=e.target.value;
    filterNames();
  });
  view.addEventListener('keydown', e=>{
    const button=e.target.closest('[data-b="mode"]');
    if(!button || e.altKey || e.metaKey || e.ctrlKey) return;
    const dirs={ArrowUp:-1,ArrowLeft:-1,ArrowDown:1,ArrowRight:1,Home:0,End:0};
    if(!Object.hasOwn(dirs,e.key)) return;
    e.preventDefault();
    if(S.busy) return;
    const radios=[...view.querySelectorAll('[data-b="mode"]')];
    const index=e.key==='Home'?0:e.key==='End'?radios.length-1:(radios.indexOf(button)+dirs[e.key]+radios.length)%radios.length;
    radios[index].focus();
    radios[index].click();
  });
  function render() {
    if (detached) return;
    if (S.err) { view.innerHTML = '<p class="pv-load">' + esc(S.err) + '</p>'; return; }
    if (!S.v) return;
    const keep = view.scrollTop, v = S.v, mode = v.mode, list=v.chars;
    const options = { all: est('all'), chatted: est('chatted'), none: {n:0,x:0} };
    const now=options[mode] || options.none;
    const opened = key=>view.querySelector('[data-help="'+key+'"]')?.open ? ' open' : '';
    const tips=[];
    if (mode==='all' && options.chatted.x<now.x) tips.push('限聊過的角色，每天大約少 '+(now.x-options.chatted.x)+' 次');
    if (now.x>0) tips.push('全部關掉，每天大約少 '+now.x+' 次');
    let h='<section class="pv-hero">'+envelope+
      '<div class="pv-summary" role="status"><p class="pv-k">主動聯絡權限</p><p class="pv-big"><b>'+now.n+'</b> 位角色已獲准</p>'+
      '<p class="pv-sub">'+(now.n?'每天大約最多 <b>'+now.x+'</b> 次 AI 呼叫':mode==='none'?'已暫停主動聯絡':'目前沒有符合條件的角色')+'</p></div>'+
      '<details class="pv-help" data-help="usage"'+opened('usage')+'><summary>用量怎麼算</summary>'+
      '<p class="pv-fine">依每日聯絡上限估算，另加每位約 '+EXTRA+' 次動態、留言和生活紀錄。實際用量依模型及背景活動而異。</p>'+
      (tips.length?'<p class="pv-save">'+tips.map(esc).join('。<br>')+'。</p>':'')+'</details></section>';
    h+='<div class="pv-policy"><section class="pv-sec"><div class="pv-h"><b>聯絡範圍</b></div>'+
      '<div class="pv-modes" role="radiogroup" aria-label="誰可以主動找你">';
    for(const m of MODES) {
      const chosen=mode===m.k, e=options[m.k];
      h+='<button type="button" role="radio" class="pv-mode" data-b="mode" data-v="'+m.k+'" aria-checked="'+chosen+'" tabindex="'+(chosen?0:-1)+'">'+
        '<i aria-hidden="true"></i><span class="pv-mt"><b>'+esc(m.n)+(m.tag?'<em>'+esc(m.tag)+'</em>':'')+'</b><small>'+esc(m.s)+'</small></span>'+
        (m.k==='none'?'':'<small class="pv-me">'+e.n+' 位</small>')+'</button>';
    }
    h+='</div><details class="pv-help" data-help="chatted"'+opened('chatted')+'><summary>哪些對話算我主動聊過</summary>'+
      '<p class="pv-note">你在一對一聊天中親自傳過至少一則訊息才算。角色的開場白、系統訊息、戳一戳、群組和匯入的記錄都不算。清空聊天之後要重新傳一則。</p></details></section>';
    h+=quietPanel(v.quiet)+'</div>';
    h+='<section class="pv-sec pv-people" aria-labelledby="pv-people"><div class="pv-h"><b id="pv-people" tabindex="-1">角色名單 · '+list.length+' 位</b>'+
      '<button type="button" class="pv-refresh" data-b="refresh">'+svg('M20 10a8 8 0 1 0-1.2 7M20 5v5h-5')+'更新狀態</button></div>';
    if (list.length) {
      if (list.length>=6 || S.query) h+='<label class="pv-search">'+svg('M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6')+
        '<input type="search" data-b="search" aria-label="搜尋角色名字" placeholder="搜尋角色名字" autocomplete="off" maxlength="128" value="'+esc(S.query)+'"></label>';
      h+='<div class="pv-bulk"><button type="button" class="pv-btn" data-b="all-on">全部允許</button><button type="button" class="pv-btn" data-b="all-off">全部禁止</button></div>'+
        '<div class="pv-matches" role="status" hidden></div>';
    }
    h+='<div class="pv-card pv-names">'+(list.length?list.map(c=>row(c,mode)).join(''):'<p class="pv-empty">還沒有角色。之後可以在這裡逐一設定。</p>')+'</div>';
    h+='<p class="pv-note">一輪訊息或一通來電算一次。下次檢查時間供參考，送出前會再核對權限與頻率。重新允許時保留原上限。未開通會員時，每天的上限為 '+esc(v.freeMax)+' 次。</p></section>';
    // 涵蓋哪些
    h += '<section class="pv-sec"><div class="pv-h"><b>禁止之後，這些會停</b></div><div class="pv-card pv-list">' + STOP.map(function (x) { return '<div class="pv-li"><span class="pv-dot no" aria-hidden="true"></span><span><b>' + esc(x[0]) + '</b><small>' + esc(x[1]) + '</small></span></div>'; }).join('') + '</div>' +
      '<p class="pv-note">關閉會取消待處理的主動工作。已送出的模型請求仍可能計費，已送達的訊息會保留。</p></section>';
    h += '<section class="pv-sec"><div class="pv-h"><b>不受影響</b></div><div class="pv-card pv-list">' + KEEP.map(function (x) { return '<div class="pv-li"><span class="pv-dot ok" aria-hidden="true"></span><span><b>' + esc(x) + '</b></span></div>'; }).join('') + '</div></section>';
    // 有自己開關的
    h += '<section class="pv-sec"><div class="pv-h"><b>另外有自己開關的</b></div><div class="pv-card">' +
      '<div class="pv-row ok"><div class="pv-rh"><span class="pv-tx"><b>角色之間會私下聊天</b><small>打開 TA 的手機時會寫一段 TA 跟別的角色的聊天；關掉全部都不寫。跟「設定 → 陪伴」那一列是同一個</small></span>' + sw(v.aiChats, 'data-b="ai"', '角色之間會私下聊天') + '</div></div>' +
      '<button type="button" class="pv-link" data-b="go" data-v="Percept.html"><span class="pv-tx"><b>感知</b><small>你的生活有動靜時叫醒 TA（每一項預設關）；被禁止的角色不會被叫醒</small></span>' + svg('M9 6l6 6-6 6') + '</button>' +
      '<div class="pv-link nolink"><span class="pv-tx"><b>串門多常自己去</b><small>在每位角色的「角色設定 → 可以去找的朋友」；被禁止的角色那裡設什麼都不會自己去</small></span></div>' +
      '<button type="button" class="pv-link" data-b="go" data-v="World.html"><span class="pv-tx"><b>世界頻道</b><small>只在你打開世界頻道時才往前走；那一頁可以暫停或關掉 AI 寫句子</small></span>' + svg('M9 6l6 6-6 6') + '</button>' +
      '</div></section>';
    const focused=document.activeElement;
    const restore=view.contains(focused) && focused.matches('[data-b], [data-time]') ? focused.dataset : null;
    view.innerHTML = h;
    if (S.query) filterNames();
    showHours();
    if (restore) {
      const target=Array.from(view.querySelectorAll('[data-b], [data-time]')).find(el=>
        ['b','id','time','v'].every(key=>restore[key]===el.dataset[key]));
      const next=target?.closest('[hidden]') ? view.querySelector('[data-b="quiet"]') : target;
      next?.focus({preventScroll:true});
    }
    view.scrollTop = keep;
    if (S.focus && !S.focused) {
      var el = view.querySelector('.pv-row.focus');
      if (el) { S.focused = true; try { el.scrollIntoView({ block: 'center' }); } catch (e) { /* 略過 */ } }
    }
  }

  function load() {
    if (detached) return;
    return window.YWPreferences.proactive().then(function (result) {
      if (!detached && !result.stale) { S.v = result.data; S.err = ''; render(); }
    }).catch(function (e) { S.err = e && e.message === 'offline' ? '請從 WARMTH OS 裡打開這一頁' : '讀不到設定：' + (e && e.message || ''); render(); });
  }
  function put(body, msg) {
    if (detached) return;
    S.busy = 'put';
    return window.YWPreferences.proactive(body).then(function (result) {
      S.busy = '';
      if (detached) return;
      if (result.stale) { toast('帳號或設定已變動，請重新核對'); return; }
      if (body.quiet) S.quietDraft=null;
      S.v = result.data; render();
      if (!result.cached) toast('設定已更新，本機副本未儲存');
      else if (msg) toast(msg);
    }, function (e) { if (detached) return; S.busy = ''; render(); toast('沒有存成功' + (e && e.message ? '：' + e.message : '')); });
  }
  function chOf(id) { return (S.v ? S.v.chars : []).filter(function (c) { return c.id === id; })[0] || null; }
  var MODE_MSG = { all: '都可以：每位角色照自己的開關主動找你', chatted: '只有你主動聊過的角色會找你', none: '全部都不會主動找你了，TA 們照常回你的訊息' };

  view.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-b]');
    if (!b || !view.contains(b) || S.busy) return;
    var k = b.getAttribute('data-b'), id = b.getAttribute('data-id');
    if (k === 'quiet') saveHours(true);
    else if (k === 'save-time') saveHours(false);
    else if (k === 'undo-time') { S.quietDraft=null; render(); }
    else if (k === 'refresh') load();
    else if (k === 'mode') { var v = b.getAttribute('data-v'); if (S.v && v !== S.v.mode) put({ mode: v }, MODE_MSG[v]); }
    else if (k === 'one') { var c = chOf(id); if (c) put({ chars: [{ id: id, allow: !c.allow }] }, (c.allow ? '不讓 ' : '允許 ') + c.name + (c.allow ? ' 主動找你了' : ' 主動找你')); }
    else if (k === 'all-on' || k === 'all-off') {
      if (normalize(S.query)) return;
      var on = k === 'all-on', ids = S.v.chars.filter(function (c) { return c.allow !== on; }).map(function (c) { return { id: c.id, allow: on }; });
      if (!ids.length) { toast(on ? '已經全部允許了' : '已經全部禁止了'); return; }
      put({ chars: ids }, on ? '全部允許了' : '全部禁止了：TA 們不會主動找你');
    }
    else if (k === 'ai') put({ aiChats: !S.v.aiChats }, S.v.aiChats ? '角色之間不再私下聊天了' : '角色之間又會私下聊天了');
    else if (k === 'go') W.go(b.getAttribute('data-v'), b);
  });
  view.addEventListener('change', function (e) {
    var el = e.target, k = el && el.getAttribute && el.getAttribute('data-b'), id = el && el.getAttribute && el.getAttribute('data-id'), c = chOf(id);
    if (!c || S.busy) return;
    if (k === 'cap') put({ chars: [{ id: id, cap: el.value === '' ? null : +el.value }] }, c.name + '：每天最多 ' + (el.value === '' ? S.v.capDefault + ' 次（預設）' : el.value + ' 次'));
    else if (k === 'call') put({ chars: [{ id: id, callOff: !el.checked }] }, c.name + (el.checked ? ' 也會打電話給你' : ' 不會主動打電話了'));
  });
  document.querySelector('[data-b="back"]').addEventListener('click', function () { W.back(); });
  document.querySelector('[data-b="jump"]').addEventListener('click',()=>{
    const target=view.querySelector('.pv-people');
    target?.scrollIntoView({block:'start'});
    target?.querySelector('#pv-people')?.focus({preventScroll:true});
  });
  // 別的地方改了（角色設定、聊天設定、新角色）：回到這頁時重讀
  ['wos:shown', 'wos:uncovered'].forEach(function (ev) { document.addEventListener(ev, function () { if (!S.busy) load(); }); });
  load();
  window.YWProactive = { reload: load };
})();
