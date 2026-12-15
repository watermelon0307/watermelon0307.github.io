/* 月汐 · Moon Diary（Cycle.dc.html）的畫面與操作。
   資料、預測、主題：cycle-core.js（window.MoonCore）；健康知識、就醫徵兆、小助手規則：cycle-kb.js（window.MoonKB）。
   五個分頁：首頁、日曆、記錄、分析、我的。畫面用字串組好再一次放進去；點擊、輸入都由 #moon 上的委派處理（data-a＝動作、data-f＝欄位）。
   後端（餘溫的頁內後端）只用到：/api/life/period（讀舊版「經期照顧」的紀錄來匯入）、/api/characters（AI 角色聯動的名單）、
   /api/life/cycle-preview（預覽角色會看到什麼）、/api/providers 與 /api/ai/design（健康小助手；使用者自己按下才送出）。 */
(function () {
  'use strict';
  const M = window.MoonCore, K = window.MoonKB;
  if (!M || !K) return;
  const W = () => window.WOS || null;
  const live = () => !!(window.WOS && window.WOS.live);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const I = {
    back: 'M15 6l-6 6 6 6', chev: 'M9 6l6 6-6 6', left: 'M15 6l-6 6 6 6', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
    home: 'M4.5 10.5L12 4.5l7.5 6v9a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1z',
    cal: 'M5 6.5h14a1.5 1.5 0 0 1 1.5 1.5v10.5A1.5 1.5 0 0 1 19 20H5a1.5 1.5 0 0 1-1.5-1.5V8A1.5 1.5 0 0 1 5 6.5zM3.5 11h17M8.5 4v4.5M15.5 4v4.5',
    log: 'M6.5 3.5h8l3.5 3.5v13.5h-11.5zM9.5 10h6M9.5 13.5h6M9.5 17h3.5',
    ana: 'M4 20h16M7 16.5V11M12 16.5V6.5M17 16.5v-4',
    me: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5a7.5 7.5 0 0 1 15 0',
    drop: 'M12 3.5c3 4 5.5 7 5.5 10a5.5 5.5 0 0 1-11 0c0-3 2.5-6 5.5-10z',
    heart: 'M12 19.5s-7-4.3-7-9.2A3.8 3.8 0 0 1 12 8a3.8 3.8 0 0 1 7 2.3c0 4.9-7 9.2-7 9.2z',
    spark: 'M12 3.5l1.8 4.7 4.7 1.8-4.7 1.8L12 16.5l-1.8-4.7L5.5 10l4.7-1.8zM18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z',
    box: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8',
    lock: 'M7.5 10.5V8a4.5 4.5 0 0 1 9 0v2.5M5.5 10.5h13v9.5h-13z',
    bell: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0',
    palette: 'M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.2-1-1.6-1-2.6 0-.9.7-1.6 1.7-1.6h2.2a3.8 3.8 0 0 0 3.8-3.8C20.5 6.8 16.7 3.5 12 3.5zM7.5 12h.01M9.5 8h.01M14.5 8h.01',
    people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20a6 6 0 0 1 12 0M16 11a3 3 0 1 0 0-6M17.5 14a5.5 5.5 0 0 1 3.5 5.5',
    book: 'M4.5 5.5c2.5-1.3 5-1.3 7.5 0v14c-2.5-1.3-5-1.3-7.5 0zM12 5.5c2.5-1.3 5-1.3 7.5 0v14c-2.5-1.3-5-1.3-7.5 0z',
    dl: 'M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14', up: 'M12 15V4M7.5 8.5L12 4l4.5 4.5M5 19.5h14',
    copy: 'M8.5 8.5h10v11h-10zM5.5 15.5v-11h10', trash: 'M5 7h14M10 7V5h4v2M7 7l.8 12.5h8.4L17 7',
    info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5.5M12 7.5h.01', warn: 'M12 4l9 15.5H3zM12 10v4.5M12 17h.01',
    print: 'M7 9V4h10v5M7 17H4.5v-7.5h15V17H17M7 14h10v6H7z', share: 'M12 4v11M8 8l4-4 4 4M5 13v6.5h14V13',
    check: 'M5 12.5l4.5 4.5L19 7.5', x: 'M6 6l12 12M18 6L6 18', edit: 'M5 19l1-4.5L15.5 5l3.5 3.5L9.5 18z',
    clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.5 2', photo: 'M4 6.5h16v11H4zM4 15l4.5-4.5 4 4 2.5-2.5L20 17',
    leaf: 'M5 19c0-8 5-13 14-14 0 9-5 14-13 14zM5 19l7-7', shield: 'M12 3.5l7 2.5v5.5c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6z',
    cart: 'M4 5h2l2 10h10l2-7H7M9.5 19.5h.01M16.5 19.5h.01', sleep: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
    table: 'M4 5.5h16v13H4zM4 10h16M4 14.5h16M10 5.5v13', chart: 'M4 19h16M5 15l4-4 3 3 6-6', send: 'M4 12l16-7-6 16-3-7z',
    pain: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8.5 15.5q3.5-2.5 7 0M9 10h.01M15 10h.01', mood: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8.5 14q3.5 3 7 0M9 10h.01M15 10h.01',
    body: 'M12 7.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM6 10.5h12M12 10.5v5M9 21l3-5.5 3 5.5', gauge: 'M4.5 16a8 8 0 1 1 15 0M12 16l3.5-5',
    more: 'M6 12h.01M12 12h.01M18 12h.01', moon: M.MOON
  };
  const FILL = { bolt: 'M13 3L6 13.5h5L10 21l7-10.5h-5z', heart: I.heart, dot: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z' };
  const ic = (d, cls) => '<svg class="m-ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>';
  const emb = (id) => { const e = M.EM[id] || M.EM.berry; return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (e.s ? '<path d="' + e.s + '" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' : '') + (e.f ? '<path d="' + e.f + '" fill="currentColor"/>' : '') + '</svg>'; };
  const sw = (on, a, v, label, dis) => '<button class="m-sw" role="switch" aria-checked="' + (on ? 'true' : 'false') + '" data-a="' + a + '"' + (v != null ? ' data-v="' + esc(v) + '"' : '') + ' aria-label="' + esc(label) + '"' + (dis ? ' disabled' : '') + '></button>';
  const chip = (on, a, v, t, cls) => '<button class="m-chip' + (cls ? ' ' + cls : '') + '" aria-pressed="' + (on ? 'true' : 'false') + '" data-a="' + a + '" data-v="' + esc(v) + '">' + esc(t) + '</button>';
  const hans = (s) => { try { return localStorage.getItem('warmth.lang') === 'zh-Hans' && window.YWHans && window.YWHans.conv ? window.YWHans.conv(s) : s; } catch (e) { return s; } };
  const CH = { zhou: ['顧聞舟', '舟', '#5E8A7F'], bai: ['江逾白', '白', '#B8743A'], yan: ['沈硯', '硯', '#6E6A8A'] };
  const CARE = {
    zhou: { per: '記得多喝溫水，好好休息。痛得厲害別硬撐，我陪你去看醫生。', pre: '經期快到了，這幾天早點睡，少喝冰的。', mid: '今天也要好好吃飯。' },
    bai: { per: '今天不准吃冰！我煮了紅豆湯，等你來喝～', pre: '這幾天少吃冰喔，我會偷偷少給你一球（為你好！）', mid: '店裡有新口味，要不要來試吃？' },
    yan: { per: '……今天別逞強。熱水袋放你門口了。', pre: '快到了吧。抽屜裡的暖暖包，我補好了。', mid: '今天也記得早點睡。' }
  };

  // ---------- 狀態 ----------
  const now0 = new Date();
  const S = {
    db: M.load(), T: M.today(), st: null,
    tab: 'home', me: '', viewKey: '',
    cal: { mode: 'month', y: now0.getFullYear(), m: now0.getMonth(), sel: M.today(), yy: now0.getFullYear(), all: false },
    log: { d: M.today(), draft: null, draftD: '', dirty: false, img: undefined },
    ana: { year: now0.getFullYear(), tbl: {}, pick: {}, diary: false },
    sheet: null, queue: [], unlocked: false, lockVal: '', lockErr: 0,
    chars: null, charsErr: '', chat: [], busy: false, model: null, undo: null, confirmFn: null, legacyN: 0
  };
  let root, view, nav, sheetEl, toastEl, lockEl, toastT = 0;
  const st = () => S.st || (S.st = M.stats(S.db, S.T));
  const themeId = () => M.resolveTheme(S.db.cfg.theme);
  let epoch=0, reader, photoSeq=0, assistant, reloading=false;
  function locked() { return reloading || (S.db.privacy.pin && !S.unlocked); }
  function share() {
    if (S.db.ai.decided || S.db.ai.checked || !live()) return !!M.writeShare(S.db);
    return true;
  }
  function persist(photos,replace) {
    if (reloading || !M.save(S.db,photos,replace)) {
      const why=M.saveError();
      toast(why==='changed' ? '另一個分頁已更新紀錄，請先保留本次變更，重新載入後核對' :
        why==='damaged' ? '未能讀取原資料，已停止覆寫。請先備份並檢查。' : '裝置空間不足，原紀錄已保留。請騰出空間再儲存。');
      return false;
    }
    S.st = null;
    if (!share()) toast('紀錄已儲存，角色聯動暫停。請檢查裝置空間');
    return true;
  }
  function accountChanged() {
    if (reloading) return;
    reloading=true;
    epoch++; photoSeq++; assistant?.abort();
    if (reader?.readyState===1) reader.abort();
    clearTimeout(toastT);
    Object.assign(S,{db:M.blank(),st:null,unlocked:false,lockVal:'',sheet:null,queue:[],confirmFn:null,
      chat:[],busy:false,_askDraft:'',chars:null,undo:null,log:{d:M.today(),draft:null,draftD:'',dirty:false}});
    document.getElementById('mprint').replaceChildren();
    const notice=document.createElement('p'), back=document.createElement('button');
    notice.setAttribute('role','status');
    notice.style.cssText='margin:auto;padding:32px;text-align:center';
    notice.textContent='帳號已切換，請重新開啟月汐。';
    back.type='button'; back.className='m-chip'; back.textContent='返回';
    back.addEventListener('click',()=>W()?.back());
    notice.append(document.createElement('br'),back);
    root.replaceChildren(notice);
  }
  function privatePause() {
    if (reloading) return;
    if (S.log.dirty) saveDraft(true);
    epoch++; photoSeq++;
    if (reader?.readyState===1) reader.abort();
    if (S.db.privacy.pin) {
      assistant?.abort(); S.busy=false; S.chat=[]; S._askDraft='';
      S.unlocked=false; S.lockVal=''; S.sheet=null; S.queue=[]; S.confirmFn=null;
      clearTimeout(toastT); toastEl.classList.remove('on'); toastEl.textContent='';
      document.getElementById('mprint').textContent='';
      render(true);
    } else if (S.sheet?.k==='secureBackup') { S.sheet=null; renderSheet(); }
  }
  function toast(msg, undo) {
    if (!toastEl) return;
    toastEl.innerHTML = esc(msg) + (undo ? '<button type="button" data-a="undo">復原</button>' : '');
    toastEl.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('on'), undo ? 4200 : 2600);
  }
  function snapUndo(label) { S.undo = { periods: JSON.parse(JSON.stringify(S.db.periods)), label: label }; }

  // ---------- 外框 ----------
  const TABS = [['home', '首頁', I.home], ['cal', '日曆', I.cal], ['log', '記錄', I.log], ['ana', '分析', I.ana], ['me', '我的', I.me]];
  function render(keepScroll) {
    if (reloading) return;
    const id = themeId(), t = M.THEMES[id];
    root.setAttribute('style', M.themeVars(id));
    root.classList.toggle('m-dark', !!t.dark);
    root.setAttribute('data-theme', id);
    try { document.documentElement.style.setProperty('--wos-bg', t.bg); document.documentElement.style.colorScheme = t.dark ? 'dark' : 'light'; } catch (e) { /* 略過 */ }
    if (locked()) { document.getElementById('mfab')?.remove(); view.innerHTML = ''; nav.hidden = true; sheetEl.innerHTML = ''; lockEl.hidden = false; lockEl.innerHTML = vLock(); return; }
    lockEl.hidden = true; lockEl.innerHTML = ''; nav.hidden = false;
    const key = S.tab + '|' + (S.tab === 'me' ? S.me : '') + '|' + (S.tab === 'cal' ? S.cal.mode : '');
    const fresh = key !== S.viewKey;
    const html = S.tab === 'home' ? vHome() : S.tab === 'cal' ? vCal() : S.tab === 'log' ? vLog() : S.tab === 'ana' ? vAna() : vMe();
    view.innerHTML = '<div class="m-wrap' + (fresh ? ' m-in-anim' : '') + '">' + html + '</div>';
    if (fresh && !keepScroll) view.scrollTop = 0;
    S.viewKey = key;
    nav.innerHTML = TABS.map((x) => '<button type="button" data-a="tab" data-v="' + x[0] + '"' + (S.tab === x[0] ? ' aria-current="page"' : '') + '>' + ic(x[2]) + '<span>' + x[1] + '</span></button>').join('');
    fab();
    renderSheet();
  }
  // 記錄頁有還沒儲存的變更時，分頁列上方浮一顆「儲存」
  function fab() {
    let el = document.getElementById('mfab');
    const on = S.tab === 'log' && S.log.dirty && !(S.db.privacy.pin && !S.unlocked);
    if (on && !el) { el = document.createElement('button'); el.type = 'button'; el.id = 'mfab'; el.className = 'm-fab'; el.setAttribute('data-a', 'logSave'); el.innerHTML = ic(I.check) + '儲存'; root.appendChild(el); }
    else if (!on && el) el.remove();
  }
  function markDirty() { S.log.dirty = true; const dt = document.getElementById('mdirty'); if (dt) dt.textContent = '有還沒儲存的變更（離開時會自動儲存）'; fab(); }
  function go(tab, me) {
    if (S.tab === 'log' && tab !== 'log' && S.log.dirty && !saveDraft(true)) return;
    S.tab = tab; S.me = me || ''; render();
  }

  // ---------- 首頁 ----------
  function ringVM(s, ph) {
    let pct = 0, col = 'var(--m-acc)', center = '';
    const cyc = s.basis === 'common' ? 35 : Math.max(s.cycR || 28, 1);
    if (ph.k === 'none') center = '<span class="em">' + emb(themeId()) + '</span><span class="k">還沒有記錄</span><span class="ph">記下第一次月經</span>';
    else if (ph.k === 'period') { pct = Math.min(1, ph.day / Math.max(cyc, ph.day)); col = 'var(--m-per)'; center = '<span class="k">經期第</span><b class="big">' + ph.day + '<small>天</small></b><span class="ph">經期中</span>'; }
    else {
      const cd = M.cycleDay(s, s.T); pct = Math.min(1, cd / Math.max(cyc, cd));
      let lab = '平穩期';
      if (S.db.cfg.predict === false) lab = '預測已關閉';
      else if (ph.k === 'post') lab = '經期剛結束';
      else if (ph.k === 'pre') lab = ph.left === 0 ? '預計今天開始' : '經前 · 還有 ' + ph.left + ' 天';
      else if (ph.k === 'late') lab = s.beyond > 0 ? '已超過預估範圍' : '比預計晚 ' + ph.late + ' 天';
      center = '<span class="k">週期第</span><b class="big">' + cd + '<small>天</small></b><span class="ph">' + lab + '</span>';
    }
    const R = 92, C = 2 * Math.PI * R, a = (pct * 360 - 90) * Math.PI / 180, kx = 106 + R * Math.cos(a), ky = 106 + R * Math.sin(a);
    const pr = ph.k === 'none' ? 0 : Math.min(1, (s.per || 5) / cyc), r2 = 76, C2 = 2 * Math.PI * r2;
    return '<div class="m-ring"><svg viewBox="0 0 212 212" aria-hidden="true"><circle cx="106" cy="106" r="92" fill="none" stroke="var(--m-track)" stroke-width="12"/>' +
      (pr ? '<circle cx="106" cy="106" r="' + r2 + '" fill="none" stroke="var(--m-per)" stroke-width="4" stroke-linecap="round" stroke-dasharray="' + (pr * C2).toFixed(1) + ' ' + C2.toFixed(1) + '" transform="rotate(-90 106 106)" opacity=".85"/>' : '') +
      (pct > 0 ? '<circle cx="106" cy="106" r="92" fill="none" stroke="' + col + '" stroke-width="12" stroke-linecap="round" stroke-dasharray="' + (pct * C).toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-90 106 106)"/><circle cx="' + kx.toFixed(1) + '" cy="' + ky.toFixed(1) + '" r="9" fill="var(--m-card)" stroke="' + col + '" stroke-width="4"/>' : '') +
      '</svg><div class="m-ringc">' + center + '</div></div>';
  }
  function nextVM(s, ph) {
    let main = '', sub = '';
    if (!s.last) { main = '還沒有記錄'; sub = '按「今天經期來了」，或到日曆補上之前的日期。'; }
    else if (ph.k === 'period') { const end = M.add(s.inPer.s, s.per - 1); main = s.inPer.open ? '預計 ' + M.md(end) + ' 左右結束' : '這次經期到 ' + M.md(s.inPer.e); sub = '你的經期平均約 ' + s.per + ' 天' + (S.db.cfg.predict !== false && s.next ? '；下次大約在 ' + M.mdz(M.add(s.inPer.s, s.cycR)) : ''); }
    else if (S.db.cfg.predict === false) { main = '預測已關閉'; sub = '可以在 我的 → 週期設定 打開。'; }
    else if (s.basis === 'common') { main = '下次經期大約 ' + M.md(s.lo) + '～' + M.md(s.hi); sub = '紀錄還不夠，先用常見的 21～35 天估計；記錄兩次以上就會用你自己的週期。'; }
    else if (ph.k === 'late') { main = s.beyond > 0 ? '已超過預估範圍 ' + s.beyond + ' 天' : '比預計晚 ' + ph.late + ' 天'; sub = '原本預計 ' + M.mdz(s.next) + '（可能在 ' + M.md(s.lo) + '～' + M.md(s.hi) + '）。週期偶爾晚幾天很常見。'; }
    else {
      const left = M.diff(s.T, s.next);
      main = '下次經期 ' + M.mdz(s.next) + ' · <em>' + (left === 0 ? '預計今天' : '還有 ' + left + ' 天') + '</em>';
      sub = '可能在 ' + M.md(s.lo) + '～' + M.md(s.hi) + ' 之間（± ' + s.r + ' 天）。' + (s.basis === 'typical' ? '依你設定的平常週期 ' + s.cycR + ' 天估計，僅供參考。' : ({ high: '你的週期很穩定。', mid: '大致可以參考。', low: '紀錄還少或變化較大，僅供參考。' }[s.conf] || ''));
    }
    return '<div class="m-next">' + ic(I.moon) + '<div><b>' + main + '</b><span>' + esc(sub) + '</span></div></div>';
  }
  function flags(s) {
    // 依紀錄判斷的就醫徵兆（只說事實，平靜地建議看醫生）
    const out = [], P = s.P;
    if (s.inPer) { const d = M.diff(s.inPer.s, s.T) + 1; if (d > 7) out.push(['這次經期已經 ' + d + ' 天了', '經期超過 7 天，建議找婦產科醫師看看。']); }
    const g = s.all.slice(-3).map((x) => x.len);
    if (g.length >= 2 && g.filter((x) => x < 21).length >= 2) out.push(['最近幾次週期都短於 21 天', '週期反覆偏短，建議找醫師聊聊。']);
    if (g.length >= 2 && g.filter((x) => x > 35 && x <= 90).length >= 2) out.push(['最近幾次週期都長於 35 天', '週期反覆偏長，建議找醫師聊聊。']);
    if (s.last && !s.inPer && M.diff(s.last.s, s.T) >= 90) out.push(['已經 ' + M.diff(s.last.s, s.T) + ' 天沒有來經', '如果沒有懷孕，超過 90 天沒來建議找醫師檢查。']);
    if (s.last) {
      let hi = 0; for (let d = s.last.s; d <= (s.last.e || s.T) && d <= s.T; d = M.add(d, 1)) { const r = S.db.days[d]; if (r && typeof r.pain === 'number' && r.pain >= 8) hi++; }
      if (hi >= 2) out.push(['這次經期有 ' + hi + ' 天疼痛在 8 分以上', '痛到影響生活、或比以前痛很多，建議看醫生。']);
    }
    return out;
  }
  function notesVM(s, ph) {
    const db = S.db, cfg = db.cfg, out = [], T = s.T;
    if (cfg.predict !== false && cfg.remind.period && ph.k === 'pre' && ph.left <= (cfg.remind.before || 2)) out.push(['bell', ph.left === 0 ? '經期預計今天開始' : '經期大約 ' + ph.left + ' 天後開始', '可以先把用品放進包包，注意保暖。', '']);
    if (ph.k === 'late' && ph.late >= 3) out.push(['info', '這次比預計晚了 ' + ph.late + ' 天', '作息、壓力、生病和旅行都可能影響週期。如果有懷孕的可能，可以用驗孕試紙確認。', '']);
    const low = M.supLow(db);
    if (cfg.remind.supplies && low.length) out.push(['box', low[0].name + ' 只剩 ' + low[0].n + ' ' + (low[0].unit || '個') + (low.length > 1 ? '（還有 ' + (low.length - 1) + ' 項不足）' : ''), (ph.k === 'pre' || ph.k === 'period' ? '經期' + (ph.k === 'pre' ? '快到了' : '中') + '，' : '') + '記得補貨。', 'sup']);
    if (cfg.remind.log && !M.hasRec(db.days[T])) { const n = new Date(), hm = M.p2(n.getHours()) + ':' + M.p2(n.getMinutes()); if (hm >= (cfg.remind.logAt || '21:00')) out.push(['log', '今天還沒記錄', '花一分鐘記下身體和心情。', 'logToday']); }
    flags(s).forEach((f) => out.push(['warn', f[0], f[1], 'art:doctor', 1]));
    if (!out.length) return '';
    return '<div class="m-notes" aria-label="提醒">' + out.map((n) => {
      const icon = { bell: I.bell, info: I.info, box: I.box, log: I.log, warn: I.warn }[n[0]];
      const body = '<i>' + ic(icon) + '</i><div><b>' + esc(n[1]) + '</b><span>' + esc(n[2]) + '</span></div>';
      return n[3] ? '<button type="button" class="m-note' + (n[4] ? ' flag' : '') + '" data-a="note" data-v="' + n[3] + '">' + body + ic(I.chev, 'm-go') + '</button>' : '<div class="m-note' + (n[4] ? ' flag' : '') + '" role="note">' + body + '</div>';
    }).join('') + '</div>';
  }
  function vHome() {
    const db = S.db, s = st(), ph = M.phase(db, s), T = S.T, id = themeId(), r = db.days[T];
    let h = '<header class="m-top"><div class="m-brand"><span class="m-emb">' + emb(id) + '</span><div><b class="m-serif">月汐<i>Moon Diary</i></b><span>' + M.mdz(T) + ' · ' + M.wk(T) + '</span></div></div>' +
      '<button type="button" class="m-ib" data-a="assist" aria-label="健康小助手">' + ic(I.spark) + '</button></header>';
    h += '<div class="m-hw"><div><section class="m-card m-ringcard" aria-label="週期狀態">' + ringVM(s, ph) + nextVM(s, ph) +
      '<div class="m-btns" style="margin-top:0"><button type="button" class="m-btn" data-a="logToday">' + ic(I.plus) + '記錄今日身體狀態</button>' +
      (s.inPer ? '<button type="button" class="m-btn2" data-a="perEndToday">' + ic(I.check) + '經期結束了</button>' : '<button type="button" class="m-btn2" data-a="perStartToday">' + ic(I.drop) + '今天經期來了</button>') +
      '</div></section>' + notesVM(s, ph) + '</div><div>';
    const moods = r && r.mood && r.mood.length ? r.mood.slice(0, 2).map(M.moodName).join('、') : '';
    h += '<div class="m-grid3" style="margin-top:12px">' +
      '<button type="button" class="m-tile" data-a="tab" data-v="cal"><i>' + ic(I.cal) + '</i><b>週期日曆</b><span>' + (s.n >= 1 ? '平均 ' + s.cycR + ' 天' : s.P.length ? '已記錄 ' + s.P.length + ' 次經期' : '標記經期、看預測') + '</span></button>' +
      '<button type="button" class="m-tile" data-a="logToday"><i>' + ic(I.log) + '</i><b>健康記錄</b><span>' + (M.hasRec(r) ? '今天已記錄' : '今天還沒記錄') + '</span></button>' +
      '<button type="button" class="m-tile" data-a="logMood"><i>' + ic(I.heart) + '</i><b>情緒日記</b><span>' + (moods ? '今天：' + esc(moods) : '寫下今天的心情') + '</span></button></div>';
    if (db.cfg.tips !== false) {
      const pk = ph.k === 'none' ? 'none' : ph.k;
      h += '<section class="m-card"><div class="m-tip"><i>' + ic(I.leaf) + '</i><div><div class="m-kick">今日健康小提醒</div><p>' + esc(K.tip(pk, T)) + '</p><button type="button" class="m-link" data-a="me" data-v="kb">更多健康知識' + ic(I.chev) + '</button></div></div></section>';
    }
    if (db.care && db.care.on && s.last && CH[db.care.who]) {
      const c = CH[db.care.who], k = ph.k === 'period' ? 'per' : ph.k === 'pre' ? 'pre' : 'mid';
      h += '<section class="m-card"><div class="m-comp"><span class="m-av" style="background-color:' + c[2] + '" aria-hidden="true">' + c[1] + '</span><div><div class="m-kick">' + c[0] + '</div><p class="m-p">' + esc(CARE[db.care.who][k]) + '</p></div></div></section>';
    }
    h += '<button type="button" class="m-note" style="margin-top:12px" data-a="assist"><i>' + ic(I.spark) + '</i><div><b>健康小助手</b><span>經痛、睡眠、什麼時候該看醫生……一般健康問題可以問（不做診斷）</span></div>' + ic(I.chev, 'm-go') + '</button>';
    return h + '</div></div>';
  }

  // ---------- 經期的開始、結束 ----------
  function perOf(d) { const P = S.db.periods; for (let i = 0; i < P.length; i++) { const p = P[i], e = p.e || (M.diff(p.s, S.T) < 10 ? S.T : M.add(p.s, Math.max(1, S.db.cfg.periodLen || 5) - 1)); if (d >= p.s && d <= e) return p; } return null; }
  function sortP() { S.db.periods.sort((a, b) => (a.s < b.s ? -1 : a.s > b.s ? 1 : 0)); }
  function perStart(d) {
    if (d > S.T || perOf(d)) return;
    snapUndo('start');
    const s = st(), per = s.per || 5, P = S.db.periods;
    P.forEach((p) => { if (!p.e && p.s < d) p.e = M.add(p.s, Math.min(per, M.diff(p.s, d)) - 1); });
    let e = null;
    if (d < S.T && M.diff(d, S.T) + 1 > per) e = M.add(d, per - 1);
    const nx = P.filter((p) => p.s > d).sort((a, b) => (a.s < b.s ? -1 : 1))[0];
    if (nx && (!e || e >= nx.s)) e = M.add(nx.s, -1);
    P.push({ s: d, e: e }); sortP();
    S.db.setup = 1; persist();
    if (S.cal.sel !== d) S.cal.sel = d;
    toast(d === S.T ? '記下了：今天經期來了。多休息，記得喝溫水。' : '記下了：' + M.md(d) + ' 經期開始' + (e ? '（先用平常的 ' + per + ' 天當結束日，可以再改）' : ''), true);
    render(true);
  }
  function perEnd(d) {
    const P = S.db.periods.filter((p) => p.s <= d).sort((a, b) => (a.s < b.s ? 1 : -1)), p = P[0];
    if (!p || M.diff(p.s, d) > 15) return;
    snapUndo('end'); p.e = d; persist();
    toast('記下了：經期在 ' + (d === S.T ? '今天' : M.md(d)) + ' 結束，共 ' + (M.diff(p.s, d) + 1) + ' 天。', true); render(true);
  }
  function perExtend(d) { const p = prevPer(d); if (!p) return; snapUndo('ext'); p.e = d; persist(); toast('上次經期延長到 ' + M.md(d) + '。', true); render(true); }
  function prevPer(d) { const P = S.db.periods.filter((p) => p.s < d && p.e && p.e < d).sort((a, b) => (a.s < b.s ? 1 : -1)); const p = P[0]; return p && M.diff(p.e, d) <= 3 && M.diff(p.s, d) <= 14 ? p : null; }
  function perActs(d) {
    if (d > S.T) return [];
    const p = perOf(d), out = [];
    if (p) {
      if (!p.e || d !== p.e) out.push(['perEnd', d, '經期在這天結束']);
      out.push(['perEdit', p.s, '編輯這次經期']);
    } else {
      out.push(['perStart', d, '這天經期開始']);
      if (prevPer(d)) out.push(['perExtend', d, '把上次經期延長到這天']);
    }
    return out;
  }
  function actsHTML(d) {
    const a = perActs(d);
    return a.map((x, i) => '<button type="button" class="' + (i ? 'm-btn3' : 'm-btn2 sm') + '" data-a="' + x[0] + '" data-v="' + x[1] + '">' + esc(x[2]) + '</button>').join('');
  }

  // ---------- 日曆 ----------
  function vCal() {
    const c = S.cal, seg = '<div class="m-seg" role="group" aria-label="檢視方式" style="width:128px">' + ['month', 'year'].map((k) => '<button type="button" aria-pressed="' + (c.mode === k ? 'true' : 'false') + '" data-a="calMode" data-v="' + k + '">' + (k === 'month' ? '月' : '年') + '</button>').join('') + '</div>';
    let h = '<header class="m-top"><h1>週期日曆<small>經期、預測和每天的紀錄</small></h1>' + seg + '</header>';
    return h + (c.mode === 'year' ? vYear() : vMonth());
  }
  function legend() {
    const f = S.db.cfg.fertile;
    return '<div class="m-legend" aria-label="圖例"><span><i class="lp"></i>經期</span>' + (S.db.cfg.predict !== false ? '<span><i class="lq"></i>預測經期</span><span><i class="lr"></i>可能開始的範圍</span>' : '') + (f ? '<span><i class="lf"></i>易孕期（估計）</span>' : '') +
      '<span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + FILL.bolt + '"/></svg>症狀</span><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + FILL.heart + '"/></svg>心情</span><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + FILL.dot + '"/></svg>日記</span></div>' +
      '<p class="m-warn">' + ic(I.info) + '預測日期不能作為避孕依據。' + (f ? '易孕期只是粗略估計。' : '') + '</p>';
  }
  function dayTags(d, mk) {
    const s = st(), p = M.perAt(s, d), t = [];
    if (p) t.push('<span class="m-tag per">經期第 ' + (M.diff(p.s, d) + 1) + ' 天</span>');
    else if (mk && (mk.pred || mk.predPer)) t.push('<span class="m-tag">預測經期</span>');
    else if (mk && mk.rng) t.push('<span class="m-tag">可能開始的日子</span>');
    if (mk && mk.ovu) t.push('<span class="m-tag">排卵日（估計）</span>'); else if (mk && mk.fert) t.push('<span class="m-tag">易孕期（估計）</span>');
    return t.join(' ');
  }
  function vMonth() {
    const c = S.cal, s = st(), T = S.T, first = new Date(c.y, c.m, 1), start = M.add(M.iso(first), -first.getDay()), dim = new Date(c.y, c.m + 1, 0).getDate();
    const rows = Math.ceil((first.getDay() + dim) / 7), end = M.add(start, rows * 7 - 1), mk = M.marks(S.db, s, start, end);
    let g = '';
    for (let i = 0; i < rows * 7; i++) {
      const d = M.add(start, i), x = mk[d] || {}, dd = M.dOf(d), out = dd.getMonth() !== c.m, r = S.db.days[d], col = i % 7;
      const prv = mk[M.add(d, -1)] || {}, nxt = mk[M.add(d, 1)] || {};
      const rng = x.rng && !x.per, cls = ['m-day'];
      if (out) cls.push('out');
      if (x.per) cls.push('per'); else if (x.pred || x.predPer) cls.push('pred');
      if (rng) { cls.push('rng'); if (col === 0 || !(prv.rng && !prv.per)) cls.push('rs'); if (col === 6 || !(nxt.rng && !nxt.per)) cls.push('re'); }
      if (x.fert && !x.per) cls.push('fert'); if (x.ovu && !x.per) cls.push('ovu');
      if (d === T) cls.push('today');
      const icn = [];
      if (r && r.sym && r.sym.some((k) => k !== 'none')) icn.push(FILL.bolt);
      if (r && r.mood && r.mood.length) icn.push(FILL.heart);
      if (r && (r.note || r.img)) icn.push(FILL.dot);
      const lab = M.mdz(d) + (d === T ? '，今天' : '') + (x.per ? '，經期' : (x.pred || x.predPer) ? '，預測經期' : rng ? '，可能開始的日子' : '') + (x.fert && !x.per ? '，易孕期估計' : '') + (M.hasRec(r) ? '，有紀錄' : '');
      g += '<button type="button" class="' + cls.join(' ') + '" data-a="day" data-v="' + d + '" aria-pressed="' + (c.sel === d ? 'true' : 'false') + '" aria-label="' + lab + '"><span class="n">' + dd.getDate() + '</span><span class="ics" aria-hidden="true">' + icn.slice(0, 3).map((p) => '<svg viewBox="0 0 24 24"><path d="' + p + '"/></svg>').join('') + '</span></button>';
    }
    let h = '<section class="m-card"><div class="m-calh"><button type="button" class="m-ib ghost" data-a="mon" data-v="-1" aria-label="上個月">' + ic(I.left) + '</button><h2 aria-live="polite">' + c.y + ' 年 ' + (c.m + 1) + ' 月</h2><button type="button" class="m-ib ghost" data-a="mon" data-v="1" aria-label="下個月">' + ic(I.chev) + '</button></div>' +
      '<div class="m-wk" aria-hidden="true">' + M.WK.map((w) => '<span>' + w + '</span>').join('') + '</div><div class="m-month">' + g + '</div>' + legend() +
      '<div class="m-hr"></div><div class="m-li" style="padding:0;min-height:48px"><div class="t"><b>顯示預測</b><span>' + (S.db.cfg.predict !== false ? '虛線＝預測經期，淡色＝可能開始的範圍' : '只顯示你記錄的經期') + '</span></div>' + sw(S.db.cfg.predict !== false, 'cfg', 'predict', '顯示預測') + '</div>' +
      (c.y !== new Date().getFullYear() || c.m !== new Date().getMonth() ? '<button type="button" class="m-btn3" data-a="calToday">回到今天</button>' : '') + '</section>';
    // 選到的那一天
    const d = c.sel, x = M.marks(S.db, s, d, d)[d], r = S.db.days[d], tx = M.hasRec(r) ? M.dayText(S.db, d, { st: s }).split('\n').slice(1).join('\n') : '';
    h += '<section class="m-card" aria-label="' + M.mdz(d) + '"><div class="m-h2" style="flex-wrap:wrap">' + M.mdz(d) + ' ' + M.wk(d) + '<span class="m-sp"></span>' + dayTags(d, x) + '</div>' +
      (tx ? '<p class="m-daytx">' + esc(tx) + '</p>' : '<p class="m-empty">' + (d > S.T ? '這天還沒到' : '尚無身體狀態記錄') + '</p>') +
      (d <= S.T ? '<div class="m-btns"><button type="button" class="m-btn2" data-a="logDate" data-v="' + d + '">' + ic(I.edit) + (tx ? '查看或修改這天的紀錄' : '記錄這天') + '</button><div style="display:flex;flex-wrap:wrap;gap:4px">' + actsHTML(d) + '</div></div>' : '') + '</section>';
    h += histHTML(s);
    return h;
  }
  function histHTML(s) {
    const P = s.P.slice().reverse();
    if (!P.length) return '<section class="m-card"><div class="m-h2">' + ic(I.drop) + '週期紀錄</div><p class="m-empty">還沒有經期紀錄。點日曆上的日子，選「這天經期開始」。</p></section>';
    const list = S.cal.all ? P : P.slice(0, 6);
    let h = '<div class="m-sec">週期紀錄（' + P.length + ' 次）</div><div class="m-list m-hist">';
    list.forEach((p) => {
      const i = s.P.indexOf(p), nx = s.P[i + 1], len = p.e ? M.diff(p.s, p.e) + 1 : 0, cyc = nx ? M.diff(p.s, nx.s) : 0;
      const yr = M.dOf(p.s).getFullYear();
      const t = yr + '/' + M.md(p.s) + (p.open ? ' 開始' : ' – ' + M.md(p.e));
      const sub = (p.open ? '進行中 · 第 ' + (M.diff(p.s, S.T) + 1) + ' 天' : '經期 ' + len + ' 天' + (p.est ? '（沒記結束日，以平常天數估計）' : '')) + (cyc ? ' · 這次週期 ' + cyc + ' 天' + (cyc < 15 || cyc > 90 ? '（不列入計算）' : '') : '');
      h += '<button type="button" class="m-li" data-a="perEdit" data-v="' + p.s + '"><i>' + ic(I.drop) + '</i><span class="t"><b>' + t + '</b><span>' + sub + '</span></span>' + ic(I.edit, 'm-go') + '</button>';
    });
    h += '</div>';
    if (P.length > 6) h += '<button type="button" class="m-btn3" data-a="histAll">' + (S.cal.all ? '收起' : '顯示全部 ' + P.length + ' 次') + '</button>';
    return h;
  }
  function vYear() {
    const c = S.cal, y = c.yy, s = st(), mk = M.marks(S.db, s, y + '-01-01', y + '-12-31'), now = new Date();
    let h = '<section class="m-card"><div class="m-calh"><button type="button" class="m-ib ghost" data-a="yr" data-v="-1" aria-label="上一年">' + ic(I.left) + '</button><h2 aria-live="polite">' + y + ' 年</h2><button type="button" class="m-ib ghost" data-a="yr" data-v="1" aria-label="下一年">' + ic(I.chev) + '</button></div><div class="m-year">';
    let starts = 0;
    for (let m = 0; m < 12; m++) {
      const f = new Date(y, m, 1), dim = new Date(y, m + 1, 0).getDate();
      let g = '', pd = 0;
      for (let k = 0; k < f.getDay(); k++) g += '<i class="e"></i>';
      for (let dn = 1; dn <= dim; dn++) {
        const d = y + '-' + M.p2(m + 1) + '-' + M.p2(dn), x = mk[d] || {};
        if (x.per) pd++;
        g += '<i class="' + (x.per ? 'p' : (x.pred || x.predPer) ? 'q' : x.rng ? 'r' : '') + (d === S.T ? ' t' : '') + '"></i>';
      }
      s.P.forEach((p) => { if (p.s.slice(0, 7) === y + '-' + M.p2(m + 1)) starts++; });
      const cur = y === now.getFullYear() && m === now.getMonth();
      h += '<button type="button" class="m-mini' + (cur ? ' cur' : '') + '" data-a="yrMon" data-v="' + m + '" aria-label="' + y + ' 年 ' + (m + 1) + ' 月' + (pd ? '，經期 ' + pd + ' 天' : '') + '"><b>' + (m + 1) + ' 月' + (pd ? '<small>' + pd + ' 天</small>' : '') + '</b><span class="g" aria-hidden="true">' + g + '</span></button>';
    }
    h += '</div>' + legend() + '</section>';
    h += '<section class="m-card"><p class="m-p">' + y + ' 年記錄了 <b>' + starts + '</b> 次經期。點任何一個月份看詳細的日曆。</p></section>';
    return h;
  }

  // ---------- 記錄 ----------
  function ensureDraft() {
    const L = S.log;
    if (!L.draft || L.draftD !== L.d) { L.draft = JSON.parse(JSON.stringify(S.db.days[L.d] || {})); L.draftD = L.d; L.dirty = false; L.img = undefined; }
    return L.draft;
  }
  function clean(r) {
    const o = {};
    Object.keys(r).forEach((k) => { const v = r[k]; if (v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)) return; o[k] = v; });
    return o;
  }
  function saveDraft(silent) {
    const L = S.log, d = L.d, r = clean(ensureDraft());
    const before=S.db.days[d];
    if (L.img !== undefined) { if (L.img) r.img=1; else { delete r.img; delete r.imgKey; } }
    if (M.hasRec(r)) { r.at=Date.now(); S.db.days[d]=r; } else delete S.db.days[d];
    if (!persist(L.img===undefined ? undefined : {[d]:L.img || ''})) {
      if (before) S.db.days[d]=before; else delete S.db.days[d];
      return false;
    }
    L.dirty = false; L.img = undefined; L.draft = JSON.parse(JSON.stringify(S.db.days[d] || {}));
    toast(silent ? '已幫你儲存 ' + M.md(d) + ' 的紀錄' : '已儲存 ' + M.md(d) + ' 的紀錄');
    return true;
  }
  function setD(patch) { const r = ensureDraft(); Object.keys(patch).forEach((k) => { if (patch[k] === null || patch[k] === undefined) delete r[k]; else r[k] = patch[k]; }); S.log.dirty = true; render(true); }
  function slider(k, v, lab, ends, labels) {
    const set = typeof v === 'number', val = set ? v : 0;
    return '<div class="m-slide"><div class="val"><b id="mv-' + k + '">' + (set ? val : '—') + '</b><span id="ml-' + k + '">' + (set ? '/ 10 · ' + esc(labels[val]) : '還沒記錄，拖動來選') + '</span>' + (set ? '<button type="button" class="m-btn3" data-a="clr" data-v="' + k + '">清除</button>' : '') + '</div>' +
      '<input type="range" class="m-range' + (set ? '' : ' unset') + '" min="0" max="10" step="1" value="' + val + '" data-f="' + k + '" aria-label="' + esc(lab) + '" aria-valuetext="' + (set ? val + ' 分，' + esc(labels[val]) : '還沒記錄') + '" style="--p:' + (val * 10) + '%"><div class="ends"><span>' + esc(ends[0]) + '</span><span>' + esc(ends[1]) + '</span></div></div>';
  }
  const STRESS_T = ['沒有壓力', '很輕鬆', '輕鬆', '有一點', '有一點', '中等', '中等', '明顯', '很大', '非常大', '快撐不住'];
  function vLog() {
    const L = S.log, d = L.d, r = ensureDraft(), T = S.T, db = S.db, s = st(), p = M.perAt(s, d);
    let h = '<header class="m-top"><h1>今日健康手帳<small>' + (d === T ? '今天 · ' : '') + M.mdz(d) + ' ' + M.wk(d) + '</small></h1></header>';
    h += '<section class="m-card"><div class="m-dateb"><button type="button" class="m-ib ghost" data-a="logDay" data-v="-1" aria-label="前一天">' + ic(I.left) + '</button>' +
      '<input class="m-in" type="date" value="' + d + '" max="' + T + '" data-f="logDate" aria-label="選擇日期（可以補記以前的日子）"><button type="button" class="m-ib ghost" data-a="logDay" data-v="1" aria-label="後一天"' + (d >= T ? ' disabled style="opacity:.35"' : '') + '>' + ic(I.chev) + '</button>' +
      (d !== T ? '<button type="button" class="m-btn3" data-a="logDate" data-v="' + T + '">今天</button>' : '') + '</div>' +
      '<div class="m-hr"></div><div class="m-h2" style="font-size:14.5px">' + ic(I.drop) + (p ? '經期第 ' + (M.diff(p.s, d) + 1) + ' 天' : '不在經期') + '</div><div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">' + actsHTML(d) + '</div></section>';
    // 用品快速 −1
    const items = db.supplies.items.filter((it) => it.track !== false && it.kind !== 'cup');
    if (p && db.supplies.quick && items.length) h += '<section class="m-card m-fs"><h3>' + ic(I.box) + '今天用了<span class="r" style="color:var(--m-ink2);font-weight:500">點一下扣 1</span></h3><div class="m-chips">' + items.map((it) => '<button type="button" class="m-chip sm" data-a="supUse" data-v="' + esc(it.id) + '">' + esc(it.name) + ' −1（剩 ' + it.n + '）</button>').join('') + '</div></section>';
    h += '<section class="m-card m-fs" aria-labelledby="mh-flow"><h3 id="mh-flow">' + ic(I.drop) + '經血量</h3><div class="m-chips">' + M.FLOW.map((f) => chip(r.flow === f[0], 'flow', f[0], f[1])).join('') + '</div></section>';
    const symOn = (k) => (r.sym || []).indexOf(k) >= 0, moreSym = M.SYM_MORE.concat((db.custom || []).map((c) => [c.k, c.n]));
    const moreOn = moreSym.some((x) => symOn(x[0]));
    h += '<section class="m-card m-fs" aria-labelledby="mh-sym"><h3 id="mh-sym">' + ic(I.body) + '身體症狀</h3><div class="m-chips">' + M.SYM.map((x) => chip(symOn(x[0]), 'sym', x[0], x[1])).join('') + '</div>' +
      '<details class="m-more"' + (moreOn ? ' open' : '') + '><summary>' + ic(I.chev) + '更多症狀</summary><div class="m-chips">' + moreSym.map((x) => chip(symOn(x[0]), 'sym', x[0], x[1], 'sm')).join('') + '<button type="button" class="m-chip sm" data-a="symAdd">＋ 自訂</button></div></details></section>';
    h += '<section class="m-card m-fs" aria-labelledby="mh-pain"><h3 id="mh-pain">' + ic(I.pain) + '疼痛程度</h3>' + slider('pain', r.pain, '疼痛程度，0 到 10', ['0 沒有疼痛', '10 非常疼痛'], M.PAIN_T) + '</section>';
    const moodOn = (k) => (r.mood || []).indexOf(k) >= 0, mm = M.MOOD_MORE.some((x) => moodOn(x[0]));
    h += '<section class="m-card m-fs" id="msec-mood" aria-labelledby="mh-mood"><h3 id="mh-mood">' + ic(I.mood) + '今日心情</h3><div class="m-chips">' + M.MOOD.map((x) => chip(moodOn(x[0]), 'mood', x[0], x[1])).join('') + '</div>' +
      '<details class="m-more"' + (mm ? ' open' : '') + '><summary>' + ic(I.chev) + '更多心情</summary><div class="m-chips">' + M.MOOD_MORE.map((x) => chip(moodOn(x[0]), 'mood', x[0], x[1], 'sm')).join('') + '</div></details>' +
      '<div class="m-hr"></div><div class="m-kick">壓力</div>' + slider('stress', r.stress, '壓力，0 到 10', ['0 沒有壓力', '10 壓力很大'], STRESS_T) + '</section>';
    h += '<section class="m-card m-fs" aria-labelledby="mh-sleep"><h3 id="mh-sleep">' + ic(I.sleep) + '睡眠品質</h3><div class="m-chips">' + M.SLEEP.map((x) => chip(r.sleepQ === x[0], 'sleepQ', x[0], x[1])).join('') + '</div>' +
      '<div class="m-hr"></div><div class="m-field"><label for="mf-bed">入睡時間<small>昨晚幾點睡</small></label><input id="mf-bed" class="m-in" type="time" value="' + esc(r.bed || '') + '" data-f="bed"></div>' +
      '<div class="m-field"><label for="mf-wake">起床時間</label><input id="mf-wake" class="m-in" type="time" value="' + esc(r.wake || '') + '" data-f="wake"></div>' +
      '<div class="m-field"><span>夜裡醒來<small>' + (r.bed && r.wake ? '大約睡了 ' + M.sleepHours(r.bed, r.wake) + ' 小時' : '次數') + '</small></span><span class="m-step" style="flex:none"><button type="button" data-a="wakes" data-v="-1" aria-label="少一次"' + (typeof r.wakes !== 'number' || r.wakes <= 0 ? ' disabled' : '') + '>' + ic(I.minus) + '</button><b aria-live="polite">' + (typeof r.wakes === 'number' ? r.wakes + ' 次' : '—') + '</b><button type="button" data-a="wakes" data-v="1" aria-label="多一次">' + ic(I.plus) + '</button></span></div></section>';
    const img = S.log.img !== undefined ? S.log.img : (r.img ? M.imgGet(d) : '');
    h += '<section class="m-card m-fs" aria-labelledby="mh-note"><h3 id="mh-note">' + ic(I.book) + '私人日記</h3><textarea class="m-in" maxlength="1000" placeholder="今天想記下什麼？" data-f="note" aria-labelledby="mh-note">' + esc(r.note || '') + '</textarea>' +
      (img ? '<div class="m-photo"><img src="' + esc(img) + '" alt="這天的照片"><button type="button" data-a="photoDel" aria-label="移除照片">' + ic(I.x) + '</button></div>' : '<label class="m-btn3" style="cursor:pointer;margin-top:6px">' + ic(I.photo) + '加一張照片<input type="file" accept="image/*" data-f="photo" class="m-sr"></label>') +
      '<p class="m-private">' + ic(I.lock) + '日記和照片只存在這台裝置，不會給任何角色或 AI 服務。</p></section>';
    const unit = db.cfg.unit === 'jin' ? '斤' : '公斤', wv = r.w ? (db.cfg.unit === 'jin' ? +(r.w * 2).toFixed(1) : r.w) : '';
    h += '<section class="m-card m-fs"><details class="m-more" style="margin:0"' + (r.w || r.t || r.water || r.dis || r.love ? ' open' : '') + '><summary style="font-size:15px;color:var(--m-ink)">' + ic(I.chev) + '更多紀錄：體重、體溫、喝水、分泌物、親密</summary>' +
      '<div class="m-field"><label for="mf-w">體重（' + unit + '）</label><input id="mf-w" class="m-in" type="number" inputmode="decimal" step="0.1" min="20" max="400" value="' + wv + '" data-f="w"></div>' +
      '<div class="m-field"><label for="mf-t">基礎體溫（°C）<small>早上起床前量</small></label><input id="mf-t" class="m-in" type="number" inputmode="decimal" step="0.01" min="34" max="42" value="' + (r.t || '') + '" data-f="t"></div>' +
      '<div class="m-field"><span>喝水（杯）</span><span class="m-step"><button type="button" data-a="water" data-v="-1" aria-label="少一杯"' + (!r.water ? ' disabled' : '') + '>' + ic(I.minus) + '</button><b>' + (r.water || 0) + '</b><button type="button" data-a="water" data-v="1" aria-label="多一杯">' + ic(I.plus) + '</button></span></div>' +
      '<div class="m-kick" style="margin-top:10px">分泌物</div><div class="m-chips">' + M.DIS.map((x) => chip(r.dis === x[0], 'dis', x[0], x[1], 'sm')).join('') + '</div>' +
      '<div class="m-kick" style="margin-top:12px">親密</div><div class="m-chips">' + M.LOVE.map((x) => chip(r.love === x[0], 'love', x[0], x[1], 'sm')).join('') + '</div>' +
      '<p class="m-private">' + ic(I.lock) + '親密紀錄只有你看得到：不會給任何角色、不會出現在摘要、匯出和 AI 整理裡。</p></details></section>';
    h += '<div class="m-savebar"><button type="button" class="m-btn" data-a="logSave">' + ic(I.check) + '儲存這天的紀錄</button><div class="m-row2"><button type="button" class="m-btn2" data-a="logCopy">' + ic(I.copy) + '複製本次記錄</button>' +
      (M.hasRec(db.days[d]) ? '<button type="button" class="m-btn2 m-danger" data-a="logClear">' + ic(I.trash) + '清除這天</button>' : '') + '</div>' +
      '<p class="m-dirty" id="mdirty" aria-live="polite">' + (L.dirty ? '有還沒儲存的變更（離開時會自動儲存）' : M.hasRec(db.days[d]) ? '這天的紀錄已儲存' : '') + '</p></div>';
    return h;
  }

  // ---------- 分析 ----------
  function phaseOf(s, d) {
    const p = M.perAt(s, d); if (p) return 'per';
    let prev = null, next = null;
    for (let i = 0; i < s.P.length; i++) { if (s.P[i].s <= d) prev = s.P[i]; else { next = s.P[i]; break; } }
    const nextS = next ? next.s : (S.db.cfg.predict !== false && s.next && s.basis !== 'common' ? s.next : null);
    if (nextS && M.diff(d, nextS) <= 7 && M.diff(d, nextS) > 0) return 'pre';
    if (prev && prev.e && M.diff(prev.e, d) >= 1 && M.diff(prev.e, d) <= 6) return 'post';
    return prev ? 'mid' : '';
  }
  const PH_N = { per: '經期', post: '經期後', mid: '平穩期', pre: '經前一週' };
  function chartCard(id, title, sub, chart, table, extra) {
    const tb = !!S.ana.tbl[id];
    return '<section class="m-card"><div class="m-h2">' + esc(title) + '<span class="m-sp"></span>' + (table ? '<button type="button" class="m-btn3" data-a="tbl" data-v="' + id + '" aria-pressed="' + tb + '">' + ic(tb ? I.chart : I.table) + (tb ? '圖表' : '表格') + '</button>' : '') + '</div>' +
      (sub ? '<p class="m-hint">' + sub + '</p>' : '') + (tb ? table : '<div class="m-chart">' + chart + '</div><p class="m-readout" aria-live="polite">' + (extra || '') + '</p>') + '</section>';
  }
  function tbl(head, rows) { return '<table class="m-tbl"><thead><tr>' + head.map((x) => '<th scope="col">' + x + '</th>').join('') + '</tr></thead><tbody>' + rows.map((r) => '<tr>' + r.map((x) => '<td>' + x + '</td>').join('') + '</tr>').join('') + '</tbody></table>'; }
  function lineSVG(id, pts, from, to, bands) {
    const W0 = 326, H0 = 150, L = 26, R = 10, Tp = 10, B = 24, span = Math.max(1, M.diff(from, to)), x = (d) => L + M.diff(from, d) / span * (W0 - L - R), y = (v) => Tp + (1 - v / 10) * (H0 - Tp - B);
    let g = '';
    (bands || []).forEach((b) => { const s0 = b[0] < from ? from : b[0], e0 = b[1] > to ? to : b[1]; if (s0 <= e0) g += '<rect class="band" x="' + x(s0).toFixed(1) + '" y="' + Tp + '" width="' + Math.max(3, x(e0) - x(s0) + 3).toFixed(1) + '" height="' + (H0 - Tp - B) + '"/>'; });
    [0, 5, 10].forEach((v) => { g += '<line class="gl" x1="' + L + '" x2="' + (W0 - R) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text x="' + (L - 6) + '" y="' + (y(v) + 3.5) + '" text-anchor="end">' + v + '</text>'; });
    [from, M.add(from, Math.round(span / 2)), to].forEach((d, i) => { g += '<text x="' + x(d).toFixed(1) + '" y="' + (H0 - 6) + '" text-anchor="' + (i === 0 ? 'start' : i === 2 ? 'end' : 'middle') + '">' + M.md(d) + '</text>'; });
    let path = '', prev = null;
    pts.forEach((p) => { const X = x(p.d).toFixed(1), Y = y(p.v).toFixed(1); path += (prev && M.diff(prev.d, p.d) <= 7 ? 'L' : 'M') + X + ' ' + Y; prev = p; });
    if (path) g += '<path class="ln" d="' + path + '"/>';
    const sel = S.ana.pick[id];
    pts.forEach((p, i) => { g += '<circle class="dt' + (sel === i ? ' sel' : '') + '" cx="' + x(p.d).toFixed(1) + '" cy="' + y(p.v).toFixed(1) + '" r="' + (sel === i ? 5.5 : 4) + '"/>'; });
    const step = pts.length > 1 ? (W0 - L - R) / Math.max(pts.length, 12) : 24;
    pts.forEach((p, i) => { g += '<rect class="hit" data-a="pick" data-v="' + id + ':' + i + '" x="' + (x(p.d) - Math.max(8, step / 2)).toFixed(1) + '" y="0" width="' + Math.max(16, step).toFixed(1) + '" height="' + H0 + '" role="button" aria-label="' + M.md(p.d) + '：' + p.v + ' 分"/>'; });
    return '<svg viewBox="0 0 ' + W0 + ' ' + H0 + '" role="img" aria-label="' + (id === 'pain' ? '疼痛' : '壓力') + '趨勢，' + pts.length + ' 筆">' + g + '</svg>';
  }
  function vAna() {
    const db = S.db, s = st(), T = S.T, valid = s.all.filter((x) => x.ok);
    let h = '<header class="m-top"><h1>分析<small>只整理你自己的紀錄，不做診斷</small></h1></header>';
    if (!s.P.length && !Object.keys(db.days).length) {
      return h + '<section class="m-card"><div class="m-h2">' + ic(I.ana) + '還沒有可以分析的資料</div><p class="m-p" style="margin-top:6px">記下經期開始和結束的日子，再加上每天的身體和心情，這裡就會出現你的週期長度、症狀頻率和趨勢。</p>' +
        '<div class="m-need">至少需要 2 次經期才能算出第一個週期長度；3 次以上可以看規律程度。</div><div class="m-btns"><button type="button" class="m-btn" data-a="tab" data-v="cal">' + ic(I.cal) + '到日曆記錄經期</button></div></section>';
    }
    const last6 = valid.slice(-6).map((x) => x.len), mn = last6.length ? Math.min.apply(null, last6) : 0, mx = last6.length ? Math.max.apply(null, last6) : 0, df = mx - mn;
    const reg = last6.length >= 3 ? (df <= 7 ? '規律' : df <= 9 ? '有點變化' : '變化較大') : '—';
    h += '<div class="m-stats">' +
      '<div class="m-stat"><span>平均週期</span><b>' + (s.n >= 2 ? s.cycR + '<small>天</small>' : '—') + '</b><em>' + (s.n >= 2 ? '最近 ' + Math.min(6, s.n) + ' 次加權平均（' + s.cyc.toFixed(1) + '）' : '再記錄 ' + Math.max(1, 3 - s.P.length) + ' 次經期就能算') + '</em></div>' +
      '<div class="m-stat"><span>平均經期</span><b>' + (s.lens.length ? s.per + '<small>天</small>' : '—') + '</b><em>' + (s.lens.length ? '依 ' + Math.min(6, s.lens.length) + ' 次有結束日的經期' : '記下結束日就能算') + '</em></div>' +
      '<div class="m-stat"><span>已記錄週期</span><b>' + valid.length + '<small>次</small></b><em>共 ' + s.P.length + ' 次經期</em></div>' +
      '<div class="m-stat"><span>規律程度</span><b style="font-size:21px">' + reg + '</b><em>' + (last6.length >= 3 ? '最近 ' + last6.length + ' 次相差 ' + df + ' 天（' + mn + '～' + mx + ' 天）；相差 7 天以內通常算規律' : '至少 3 次週期才能看') + '</em></div></div>';
    // 週期長度（點圖：不從 0 開始，所以用點不用長條）
    if (valid.length) {
      const L = valid.slice(-12), lo = Math.min(19, Math.min.apply(null, L.map((x) => x.len)) - 2), hi = Math.max(38, Math.max.apply(null, L.map((x) => x.len)) + 2);
      const W0 = 326, H0 = 160, PL = 26, PR = 12, PT = 16, PB = 24, X = (i) => PL + (L.length === 1 ? (W0 - PL - PR) / 2 : i * (W0 - PL - PR) / (L.length - 1)), Y = (v) => PT + (1 - (v - lo) / (hi - lo)) * (H0 - PT - PB);
      let g = '<rect class="band" x="' + PL + '" width="' + (W0 - PL - PR) + '" y="' + Y(35).toFixed(1) + '" height="' + (Y(21) - Y(35)).toFixed(1) + '"/>';
      [21, 28, 35].forEach((v) => { g += '<text x="' + (PL - 6) + '" y="' + (Y(v) + 3.5).toFixed(1) + '" text-anchor="end">' + v + '</text>'; });
      if (s.n >= 2) g += '<line class="avg" x1="' + PL + '" x2="' + (W0 - PR) + '" y1="' + Y(s.cyc).toFixed(1) + '" y2="' + Y(s.cyc).toFixed(1) + '"/>';
      let path = ''; L.forEach((c, i) => { path += (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(c.len).toFixed(1); });
      g += '<path class="ln" d="' + path + '" opacity=".45"/>';
      const vals = L.map((c) => c.len), iMin = vals.indexOf(Math.min.apply(null, vals)), iMax = vals.indexOf(Math.max.apply(null, vals)), sel = S.ana.pick.cyc;
      L.forEach((c, i) => {
        g += '<circle class="dt' + (sel === i ? ' sel' : '') + '" cx="' + X(i).toFixed(1) + '" cy="' + Y(c.len).toFixed(1) + '" r="' + (sel === i ? 6 : 4.5) + '"/>';
        if (i === iMin || i === iMax || i === L.length - 1) g += '<text x="' + (X(i) + (i === 0 && L.length > 1 ? 6 : 0)).toFixed(1) + '" y="' + (Y(c.len) - 9).toFixed(1) + '" text-anchor="' + (i === 0 && L.length > 1 ? 'start' : 'middle') + '" style="font-weight:600;fill:var(--m-ink)">' + c.len + '</text>';
        g += '<rect class="hit" data-a="pick" data-v="cyc:' + i + '" x="' + (X(i) - 14).toFixed(1) + '" y="0" width="28" height="' + H0 + '" role="button" aria-label="' + M.md(c.s) + ' 開始的週期：' + c.len + ' 天"/>';
      });
      g += '<text x="' + X(0).toFixed(1) + '" y="' + (H0 - 6) + '" text-anchor="' + (L.length === 1 ? 'middle' : 'start') + '">' + M.md(L[0].s) + '</text>' + (L.length > 1 ? '<text x="' + X(L.length - 1).toFixed(1) + '" y="' + (H0 - 6) + '" text-anchor="end">' + M.md(L[L.length - 1].s) + '</text>' : '');
      const pk = typeof sel === 'number' && L[sel] ? M.md(L[sel].s) + ' 開始的週期：' + L[sel].len + ' 天' : '點一個點看那次週期的長度';
      h += chartCard('cyc', '週期長度', '最近 ' + L.length + ' 次。淡色區塊是常見的 21～35 天' + (s.n >= 2 ? '，虛線是你的平均' : '') + '。',
        '<svg viewBox="0 0 ' + W0 + ' ' + H0 + '" role="img" aria-label="週期長度，' + L.length + ' 次，最短 ' + Math.min.apply(null, vals) + ' 天，最長 ' + Math.max.apply(null, vals) + ' 天">' + g + '</svg>',
        tbl(['開始', '週期長度'], L.slice().reverse().map((c) => [M.dOf(c.s).getFullYear() + '/' + M.md(c.s), c.len + ' 天'])), pk);
    } else h += '<section class="m-card"><div class="m-h2">週期長度</div><div class="m-need">需要至少 2 次經期才能算出週期長度，目前有 ' + s.P.length + ' 次。<div class="m-prog"><i style="width:' + Math.min(100, s.P.length * 50) + '%"></i></div></div></section>';
    // 經期長度（長條，從 0 開始）
    const PL2 = s.P.filter((p) => p.e && !p.est).slice(-12);
    if (PL2.length) {
      const W0 = 326, H0 = 130, PL = 26, PR = 10, PT = 14, PB = 22, mxv = Math.max(8, Math.max.apply(null, PL2.map((p) => M.diff(p.s, p.e) + 1)) + 1), slot = (W0 - PL - PR) / PL2.length, bw = Math.min(24, slot * 0.6), Y = (v) => PT + (1 - v / mxv) * (H0 - PT - PB), base = Y(0), sel = S.ana.pick.len;
      let g = '';
      [0, 4, 8].forEach((v) => { if (v <= mxv) g += '<line class="gl" x1="' + PL + '" x2="' + (W0 - PR) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '"/><text x="' + (PL - 6) + '" y="' + (Y(v) + 3.5).toFixed(1) + '" text-anchor="end">' + v + '</text>'; });
      PL2.forEach((p, i) => {
        const v = M.diff(p.s, p.e) + 1, x0 = PL + slot * i + (slot - bw) / 2, y0 = Y(v), r = Math.min(4, bw / 2, base - y0);
        g += '<path class="br" d="M' + x0.toFixed(1) + ' ' + base.toFixed(1) + 'V' + (y0 + r).toFixed(1) + 'Q' + x0.toFixed(1) + ' ' + y0.toFixed(1) + ' ' + (x0 + r).toFixed(1) + ' ' + y0.toFixed(1) + 'H' + (x0 + bw - r).toFixed(1) + 'Q' + (x0 + bw).toFixed(1) + ' ' + y0.toFixed(1) + ' ' + (x0 + bw).toFixed(1) + ' ' + (y0 + r).toFixed(1) + 'V' + base.toFixed(1) + 'Z"' + (sel === i ? ' style="stroke:var(--m-ink);stroke-width:2"' : '') + '/>';
        g += '<rect class="hit" data-a="pick" data-v="len:' + i + '" x="' + (PL + slot * i).toFixed(1) + '" y="0" width="' + slot.toFixed(1) + '" height="' + H0 + '" role="button" aria-label="' + M.md(p.s) + ' 的經期：' + v + ' 天"/>';
      });
      g += '<line class="ax" x1="' + PL + '" x2="' + (W0 - PR) + '" y1="' + base.toFixed(1) + '" y2="' + base.toFixed(1) + '"/><text x="' + (PL + slot / 2).toFixed(1) + '" y="' + (H0 - 6) + '" text-anchor="middle">' + M.md(PL2[0].s) + '</text>' + (PL2.length > 1 ? '<text x="' + (PL + slot * (PL2.length - 0.5)).toFixed(1) + '" y="' + (H0 - 6) + '" text-anchor="middle">' + M.md(PL2[PL2.length - 1].s) + '</text>' : '');
      const pk = typeof sel === 'number' && PL2[sel] ? M.md(PL2[sel].s) + ' 的經期：' + (M.diff(PL2[sel].s, PL2[sel].e) + 1) + ' 天' : '點一根長條看那次經期的天數';
      h += chartCard('len', '經期長度', '最近 ' + PL2.length + ' 次（天）。', '<svg viewBox="0 0 ' + W0 + ' ' + H0 + '" role="img" aria-label="經期長度，' + PL2.length + ' 次">' + g + '</svg>',
        tbl(['開始', '結束', '天數'], PL2.slice().reverse().map((p) => [M.dOf(p.s).getFullYear() + '/' + M.md(p.s), M.md(p.e), (M.diff(p.s, p.e) + 1) + ' 天'])), pk);
    }
    // 症狀頻率
    const sd = Object.keys(db.days).filter((d) => db.days[d].sym && db.days[d].sym.length), cnt = {};
    sd.forEach((d) => db.days[d].sym.forEach((k) => { if (k !== 'none') cnt[k] = (cnt[k] || 0) + 1; }));
    const top = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a]).slice(0, 8);
    if (sd.length && top.length) {
      const rows = top.map((k) => [M.symName(k, db) || k, cnt[k], Math.round(cnt[k] / sd.length * 100)]), mxp = Math.max.apply(null, rows.map((r) => r[2]));
      h += chartCard('sym', '症狀出現頻率', '在你記錄了症狀的 ' + sd.length + ' 天裡，各症狀出現的比例。',
        '<div role="list">' + rows.map((r) => '<div class="m-hbar" role="listitem"><span>' + esc(r[0]) + '</span><i style="width:' + (r[2] / Math.max(mxp, 1) * 100).toFixed(1) + '%" aria-hidden="true"></i><em>' + r[2] + '%</em></div>').join('') + '</div>',
        tbl(['症狀', '天數', '比例'], rows.map((r) => [esc(r[0]), r[1] + ' 天', r[2] + '%'])), '');
    } else h += '<section class="m-card"><div class="m-h2">症狀出現頻率</div><div class="m-need">在「記錄」勾選身體症狀，這裡會算出每種症狀出現的比例。</div></section>';
    // 疼痛、壓力趨勢（最近 90 天）
    const from = M.add(T, -89), bands = s.P.filter((p) => (p.e || T) >= from).map((p) => [p.s, p.e || T]);
    const series = (k) => Object.keys(db.days).filter((d) => d >= from && d <= T && typeof db.days[d][k] === 'number').sort().map((d) => ({ d: d, v: db.days[d][k] }));
    const pain = series('pain');
    if (pain.length >= 3) {
      const sel = S.ana.pick.pain, pk = typeof sel === 'number' && pain[sel] ? M.md(pain[sel].d) + '：疼痛 ' + pain[sel].v + ' / 10（' + M.PAIN_T[pain[sel].v] + '）' + (M.perAt(s, pain[sel].d) ? '，經期第 ' + (M.diff(M.perAt(s, pain[sel].d).s, pain[sel].d) + 1) + ' 天' : '') : '點一個點看那天的疼痛';
      const avgP = (pain.reduce((a, b) => a + b.v, 0) / pain.length).toFixed(1);
      h += chartCard('pain', '疼痛趨勢', '最近 90 天、' + pain.length + ' 天有記錄，平均 ' + avgP + ' 分。淡色區塊是經期。', lineSVG('pain', pain, from, T, bands), tbl(['日期', '疼痛'], pain.slice().reverse().map((p) => [M.md(p.d), p.v + ' / 10'])), pk);
    } else h += '<section class="m-card"><div class="m-h2">疼痛趨勢</div><div class="m-need">最近 90 天需要至少 3 天記錄疼痛程度，目前 ' + pain.length + ' 天。</div></section>';
    // 心情：各階段低落的日子比例
    const md = Object.keys(db.days).filter((d) => db.days[d].mood && db.days[d].mood.length), by = { per: [0, 0], post: [0, 0], mid: [0, 0], pre: [0, 0] };
    md.forEach((d) => { const ph = phaseOf(s, d); if (!by[ph]) return; by[ph][1]++; const v = db.days[d].mood.reduce((a, k) => a + (M.MOOD_V[k] || 0), 0); if (v < 0) by[ph][0]++; });
    const phs = Object.keys(by).filter((k) => by[k][1] > 0);
    if (md.length >= 5 && phs.length) {
      h += chartCard('mood', '心情和週期', '心情偏低落（低落、焦慮、煩躁、疲憊……）的日子，在各階段佔的比例。共 ' + md.length + ' 天有記錄心情。',
        '<div role="list">' + phs.map((k) => { const pc = Math.round(by[k][0] / by[k][1] * 100); return '<div class="m-hbar" role="listitem"><span>' + PH_N[k] + '</span><i style="width:' + Math.max(1, pc) + '%" aria-hidden="true"></i><em>' + pc + '%</em></div>'; }).join('') + '</div><p class="m-hint" style="margin-top:6px">括號外的數字是比例；每一階段的天數：' + phs.map((k) => PH_N[k] + ' ' + by[k][1] + ' 天').join('、') + '。</p>',
        tbl(['階段', '偏低落', '有記錄', '比例'], phs.map((k) => [PH_N[k], by[k][0] + ' 天', by[k][1] + ' 天', Math.round(by[k][0] / by[k][1] * 100) + '%'])), '');
    } else h += '<section class="m-card"><div class="m-h2">心情和週期</div><div class="m-need">需要至少 5 天記錄心情，才能看心情和週期階段的關係，目前 ' + md.length + ' 天。</div></section>';
    const stress = series('stress');
    if (stress.length >= 3) {
      const sel = S.ana.pick.stress, pk = typeof sel === 'number' && stress[sel] ? M.md(stress[sel].d) + '：壓力 ' + stress[sel].v + ' / 10' : '點一個點看那天的壓力';
      h += chartCard('stress', '壓力趨勢', '最近 90 天、' + stress.length + ' 天有記錄。淡色區塊是經期。', lineSVG('stress', stress, from, T, bands), tbl(['日期', '壓力'], stress.slice().reverse().map((p) => [M.md(p.d), p.v + ' / 10'])), pk);
    }
    // 睡眠和症狀
    const both = Object.keys(db.days).filter((d) => { const r = db.days[d]; return r.sleepQ && (typeof r.pain === 'number' || (r.sym && r.sym.length)); });
    const good = both.filter((d) => /great|ok/.test(db.days[d].sleepQ)), poor = both.filter((d) => /poor|wake/.test(db.days[d].sleepQ));
    const avg = (L, f) => { const v = L.map(f).filter((x) => typeof x === 'number'); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    const symN = (d) => (db.days[d].sym || []).filter((k) => k !== 'none').length;
    if (both.length >= 14 && good.length >= 5 && poor.length >= 5) {
      const gp = avg(good, (d) => db.days[d].pain), pp = avg(poor, (d) => db.days[d].pain), gs = avg(good, symN), ps = avg(poor, symN);
      h += '<section class="m-card"><div class="m-h2">睡眠和身體症狀</div><p class="m-hint">比較睡得好（很好、普通）和睡不好（較差、容易醒來）的日子。</p>' +
        tbl(['', '睡得好（' + good.length + ' 天）', '睡不好（' + poor.length + ' 天）'], [['平均疼痛', gp == null ? '—' : gp.toFixed(1), pp == null ? '—' : pp.toFixed(1)], ['平均症狀數', gs.toFixed(1), ps.toFixed(1)]]) +
        '<p class="m-hint" style="margin-top:8px">這只是你的紀錄裡看到的關聯，不代表睡眠造成症狀（也可能是不舒服讓人睡不好）。</p></section>';
    } else h += '<section class="m-card"><div class="m-h2">睡眠和身體症狀</div><div class="m-need">需要至少 14 天同時記錄睡眠品質和疼痛（或症狀），而且睡得好、睡不好各至少 5 天，才看得出關聯。目前有 ' + both.length + ' 天（睡得好 ' + good.length + '、睡不好 ' + poor.length + '）。<div class="m-prog"><i style="width:' + Math.min(100, both.length / 14 * 100).toFixed(0) + '%"></i></div></div></section>';
    h += yearCard(s);
    h += '<section class="m-card"><div class="m-h2">' + ic(I.spark) + '幫我整理這個月</div><p class="m-p" style="margin-top:4px">把最近 30 天的經期、症狀、心情和睡眠整理成一段話。只是整理，不是診斷。</p><div class="m-btns"><button type="button" class="m-btn2" data-a="summary">' + ic(I.spark) + '整理最近 30 天</button></div></section>';
    h += '<section class="m-card"><div class="m-h2">' + ic(I.print) + '就醫用摘要</div><p class="m-p" style="margin-top:4px">看醫生時可以帶著：週期紀錄、症狀頻率、疼痛和最近半年每天的紀錄。親密紀錄永遠不會放進去。</p>' +
      '<div class="m-li" style="padding:6px 0;min-height:48px"><div class="t"><b>附上私人日記</b><span>預設不附</span></div>' + sw(S.ana.diary, 'anaDiary', null, '附上私人日記') + '</div>' +
      '<div class="m-btns"><button type="button" class="m-btn" data-a="print">' + ic(I.print) + '列印／存成 PDF</button><div class="m-row2"><button type="button" class="m-btn2" data-a="csv">' + ic(I.dl) + '下載 CSV</button><button type="button" class="m-btn2" data-a="htmlx">' + ic(I.dl) + '下載摘要檔</button></div>' +
      '<button type="button" class="m-btn2" data-a="shareTxt">' + ic(I.share) + '分享文字摘要</button></div><p class="m-hint" style="margin-top:8px">檔案只會存到你選的地方，月汐不會上傳。</p></section>';
    return h;
  }
  function yearsOf() {
    const ys = {}; S.db.periods.forEach((p) => { ys[p.s.slice(0, 4)] = 1; }); Object.keys(S.db.days).forEach((d) => { ys[d.slice(0, 4)] = 1; });
    ys[String(new Date().getFullYear())] = 1;
    return Object.keys(ys).sort();
  }
  function yearCard(s) {
    const db = S.db, y = String(S.ana.year), ys = yearsOf(), P = s.P.filter((p) => p.s.slice(0, 4) === y), gaps = s.all.filter((g) => g.ok && g.s.slice(0, 4) === y).map((g) => g.len);
    const lens = P.filter((p) => p.e && !p.est).map((p) => M.diff(p.s, p.e) + 1), days = Object.keys(db.days).filter((d) => d.slice(0, 4) === y && M.hasRec(db.days[d]));
    const cs = {}, cm = {}; let pp = 0, pn = 0;
    days.forEach((d) => { const r = db.days[d]; (r.sym || []).forEach((k) => { if (k !== 'none') cs[k] = (cs[k] || 0) + 1; }); (r.mood || []).forEach((k) => { cm[k] = (cm[k] || 0) + 1; }); if (typeof r.pain === 'number' && M.perAt(s, d)) { pp += r.pain; pn++; } });
    const topS = Object.keys(cs).sort((a, b) => cs[b] - cs[a]).slice(0, 3).map((k) => M.symName(k, db) + ' ' + cs[k] + ' 天').join('、'), topM = Object.keys(cm).sort((a, b) => cm[b] - cm[a]).slice(0, 3).map((k) => M.moodName(k) + ' ' + cm[k] + ' 天').join('、');
    const av = (a) => (a.length ? (a.reduce((x, z) => x + z, 0) / a.length).toFixed(1) : '—');
    return '<section class="m-card"><div class="m-h2">' + ic(I.book) + '年度報告<span class="m-sp"></span></div><div class="m-pills" role="group" aria-label="年份" style="margin:8px 0">' + ys.map((k) => chip(k === y, 'anaYear', k, k + ' 年', 'sm')).join('') + '</div>' +
      (P.length || days.length ? tbl(['項目', y + ' 年'], [['經期次數', P.length + ' 次'], ['平均週期', gaps.length ? av(gaps) + ' 天（' + Math.min.apply(null, gaps) + '～' + Math.max.apply(null, gaps) + '）' : '—'], ['平均經期', lens.length ? av(lens) + ' 天' : '—'], ['有記錄的天數', days.length + ' 天'], ['經期平均疼痛', pn ? (pp / pn).toFixed(1) + ' / 10' : '—'], ['最常見的症狀', esc(topS) || '—'], ['最常見的心情', esc(topM) || '—']]) : '<p class="m-empty">這一年還沒有紀錄。</p>') + '</section>';
  }

  // ---------- 匯出：就醫用摘要、CSV ----------
  function reportHTML() {
    const db = S.db, s = st(), T = S.T, fl = flags(s), from = M.add(T, -182), cnt = {}, sd = Object.keys(db.days).filter((d) => db.days[d].sym && db.days[d].sym.length);
    sd.forEach((d) => db.days[d].sym.forEach((k) => { if (k !== 'none') cnt[k] = (cnt[k] || 0) + 1; }));
    const valid = s.all.filter((x) => x.ok), last6 = valid.slice(-6).map((x) => x.len);
    let h = '<h1>月汐 Moon Diary · 經期與健康紀錄摘要</h1><p class="note">產生日期：' + T + '。這份摘要整理的是本人自己記錄的資料，不是診斷。</p>';
    h += '<h2>週期概況</h2><p>經期紀錄：' + s.P.length + ' 次；可計算的週期：' + valid.length + ' 次。</p>';
    if (s.n >= 2) h += '<p>平均週期：' + s.cyc.toFixed(1) + ' 天（最近 ' + Math.min(6, s.n) + ' 次加權平均）；最近幾次 ' + Math.min.apply(null, last6) + '～' + Math.max.apply(null, last6) + ' 天，標準差 ' + s.sd.toFixed(1) + ' 天。</p>';
    if (s.lens.length) h += '<p>平均經期：' + s.per + ' 天。</p>';
    if (s.last) h += '<p>最近一次經期：' + s.last.s + (s.last.open ? ' 開始（進行中）' : ' 至 ' + s.last.e) + '。</p>';
    if (db.cfg.predict !== false && s.next && s.basis !== 'common') h += '<p>下次經期估計：' + s.next + '（可能 ' + s.lo + ' 至 ' + s.hi + '）。</p>';
    if (fl.length) h += '<h2>紀錄中值得留意的地方</h2><ul>' + fl.map((f) => '<li>' + esc(f[0]) + '</li>').join('') + '</ul>';
    h += '<h2>經期紀錄</h2><table><thead><tr><th>開始</th><th>結束</th><th>經期天數</th><th>週期天數</th></tr></thead><tbody>' + s.P.slice().reverse().map((p) => { const i = s.P.indexOf(p), nx = s.P[i + 1]; return '<tr><td>' + p.s + '</td><td>' + (p.open ? '進行中' : p.e + (p.est ? '（估計）' : '')) + '</td><td>' + (p.e && !p.est ? M.diff(p.s, p.e) + 1 : '') + '</td><td>' + (nx ? M.diff(p.s, nx.s) : '') + '</td></tr>'; }).join('') + '</tbody></table>';
    const top = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a]).slice(0, 10);
    if (top.length) h += '<h2>症狀出現頻率（' + sd.length + ' 天有記錄症狀）</h2><table><thead><tr><th>症狀</th><th>天數</th><th>比例</th></tr></thead><tbody>' + top.map((k) => '<tr><td>' + esc(M.symName(k, db)) + '</td><td>' + cnt[k] + '</td><td>' + Math.round(cnt[k] / sd.length * 100) + '%</td></tr>').join('') + '</tbody></table>';
    const days = Object.keys(db.days).filter((d) => d >= from && M.hasRec(db.days[d])).sort().reverse();
    h += '<h2>最近半年每天的紀錄（' + days.length + ' 天）</h2><table><thead><tr><th>日期</th><th>經期</th><th>經血量</th><th>症狀</th><th>疼痛</th><th>心情／壓力</th><th>睡眠</th>' + (S.ana.diary ? '<th>日記</th>' : '') + '</tr></thead><tbody>' +
      days.map((d) => { const r = db.days[d], p = M.perAt(s, d); return '<tr><td>' + d + '</td><td>' + (p ? '第 ' + (M.diff(p.s, d) + 1) + ' 天' : '') + '</td><td>' + (r.flow ? M.nameOf(M.FLOW, r.flow) : '') + '</td><td>' + esc((r.sym || []).map((k) => M.symName(k, db)).join('、')) + '</td><td>' + (typeof r.pain === 'number' ? r.pain : '') + '</td><td>' + esc((r.mood || []).map(M.moodName).join('、')) + (typeof r.stress === 'number' ? '；壓力 ' + r.stress : '') + '</td><td>' + (r.sleepQ ? M.nameOf(M.SLEEP, r.sleepQ) : '') + (r.bed && r.wake ? ' ' + M.sleepHours(r.bed, r.wake) + 'h' : '') + (typeof r.wakes === 'number' ? ' 醒 ' + r.wakes + ' 次' : '') + '</td>' + (S.ana.diary ? '<td>' + esc(r.note || '') + '</td>' : '') + '</tr>'; }).join('') + '</tbody></table>';
    h += '<p class="note" style="margin-top:12pt">疼痛與壓力為 0～10 分自評。預測日期是依過去週期的估計，不能作為避孕依據。</p>';
    return hans(h);
  }
  function csvText() {
    const db = S.db, s = st(), q = (v) => { const t = String(v == null ? '' : v); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const set = {}; Object.keys(db.days).forEach((d) => { set[d] = 1; }); s.P.forEach((p) => { for (let d = p.s; d <= (p.e || S.T) && d <= S.T; d = M.add(d, 1)) set[d] = 1; });
    const head = ['日期', '經期第幾天', '經血量', '身體症狀', '疼痛(0-10)', '心情', '壓力(0-10)', '睡眠品質', '入睡', '起床', '睡眠時數', '夜醒次數', '喝水(杯)', '體重(公斤)', '基礎體溫(°C)', '分泌物'].concat(S.ana.diary ? ['日記'] : []);
    const rows = Object.keys(set).sort().map((d) => {
      const r = db.days[d] || {}, p = M.perAt(s, d);
      return [d, p ? M.diff(p.s, d) + 1 : '', r.flow ? M.nameOf(M.FLOW, r.flow) : '', (r.sym || []).map((k) => M.symName(k, db)).join('、'), typeof r.pain === 'number' ? r.pain : '', (r.mood || []).map(M.moodName).join('、'), typeof r.stress === 'number' ? r.stress : '', r.sleepQ ? M.nameOf(M.SLEEP, r.sleepQ) : '', r.bed || '', r.wake || '', r.bed && r.wake ? M.sleepHours(r.bed, r.wake) : '', typeof r.wakes === 'number' ? r.wakes : '', r.water || '', r.w || '', r.t || '', r.dis ? M.nameOf(M.DIS, r.dis) : ''].concat(S.ana.diary ? [r.note || ''] : []);
    });
    return hans('\uFEFF' + [head].concat(rows).map((r) => r.map(q).join(',')).join('\r\n'));
  }
  function download(name, text, type) {
    try {
      const blob = new Blob([text], { type: type || 'text/plain;charset=utf-8' }), a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
      toast('已下載「' + name + '」');
    } catch (e) { toast('這個環境不能下載檔案，可以改用「分享文字摘要」。'); }
  }
  function summaryText() {
    const s = st(), db = S.db, L = ['月汐 Moon Diary · 經期與健康紀錄摘要（' + S.T + '）', '本人自己記錄的資料整理，不是診斷。', ''];
    if (s.n >= 2) L.push('平均週期：' + s.cyc.toFixed(1) + ' 天（最近 ' + Math.min(6, s.n) + ' 次）'); if (s.lens.length) L.push('平均經期：' + s.per + ' 天');
    L.push('經期紀錄：'); s.P.slice(-8).reverse().forEach((p) => L.push('・' + p.s + (p.open ? ' 開始（進行中）' : ' – ' + p.e)));
    flags(s).forEach((f, i) => { if (!i) L.push('', '值得留意：'); L.push('・' + f[0]); });
    const days = Object.keys(db.days).filter((d) => d >= M.add(S.T, -30) && M.hasRec(db.days[d])).sort();
    if (days.length) { L.push('', '最近 30 天：'); days.forEach((d) => L.push(M.dayText(db, d, { st: s, diary: S.ana.diary }), '')); }
    return hans(L.join('\n').trim());
  }

  // ---------- 我的 ----------
  function li(a, v, icon, t, sub, right) { return '<button type="button" class="m-li" data-a="' + a + '"' + (v != null ? ' data-v="' + esc(v) + '"' : '') + '><i>' + ic(icon) + '</i><span class="t"><b>' + t + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + '</span>' + (right || '') + ic(I.chev, 'm-go') + '</button>'; }
  function rowSw(t, sub, on, a, v, dis) { return '<div class="m-li"><span class="t"><b>' + t + '</b>' + (sub ? '<span>' + sub + '</span>' : '') + '</span>' + sw(on, a, v, t, dis) + '</div>'; }
  function subTop(t, sub) { return '<header class="m-top"><button type="button" class="m-ib" data-a="meBack" aria-label="回到我的">' + ic(I.back) + '</button><h1>' + t + (sub ? '<small>' + sub + '</small>' : '') + '</h1></header>'; }
  function aiSummary() {
    const a = S.db.ai, n = Object.keys(a.chars).filter((id) => a.chars[id] && a.chars[id].f && Object.keys(a.chars[id].f).some((k) => a.chars[id].f[k])).length;
    if (!a.decided && a.mode === 'legacy') return '沿用舊版：所有角色知道經期狀態';
    return n ? n + ' 位角色可以知道你選的資訊' : '預設不分享，沒有角色知道';
  }
  function vMe() {
    if (S.me) { const f = ME[S.me.split(':')[0]]; if (f) return f(S.me.split(':')[1]); }
    const db = S.db, c = db.cfg, low = M.supLow(db).length;
    let h = '<header class="m-top"><h1>我的<small>設定、隱私和資料</small></h1></header>';
    h += '<div class="m-list">' + li('me', 'cycle', I.cal, '週期設定', (c.cycleLen ? '平常 ' + c.cycleLen + ' 天' : '平常週期：不確定') + ' · ' + (c.periodLen ? '經期 ' + c.periodLen + ' 天' : '經期：不確定') + (c.predict === false ? ' · 預測關閉' : '')) +
      li('me', 'remind', I.bell, '提醒', [c.remind.period ? '經期前 ' + c.remind.before + ' 天' : '', c.remind.log ? '每天 ' + c.remind.logAt : '', c.remind.supplies ? '用品不足' : ''].filter(Boolean).join('、') || '都關閉') +
      li('me', 'theme', I.palette, '外觀與主題', (c.theme ? M.THEMES[c.theme].n : '跟著餘溫的主題（' + M.THEMES[themeId()].n + '）')) + '</div>';
    h += '<div class="m-sec">照顧</div><div class="m-list">' + li('me', 'supplies', I.box, '經期用品管理', db.supplies.items.length ? db.supplies.items.length + ' 項' + (low ? '，' + low + ' 項不足' : '') : '記錄衛生棉、棉條、止痛藥的庫存') +
      li('me', 'ai', I.people, 'AI 角色聯動', aiSummary()) + li('assist', null, I.spark, '健康小助手', '一般健康問題 · 不做診斷') + li('me', 'kb', I.book, '健康知識', '經痛、熱敷、睡眠、何時就醫') + '</div>';
    h += '<div class="m-sec">隱私與資料</div><div class="m-list">' + li('me', 'privacy', I.shield, '隱私', (db.privacy.pin ? '隱私鎖已開啟' : '隱私鎖關閉') + ' · ' + (db.privacy.widget === 'hide' ? '小組件不顯示內容' : '小組件顯示內容')) +
      li('me', 'data', I.dl, '備份與資料', '匯出、匯入、清除月汐的資料') + '</div>';
    h += '<section class="m-card" style="margin-top:16px"><p class="m-hint">月汐提供的是一般健康資訊與紀錄整理，不能取代醫師的診斷。預測日期不能作為避孕依據。身體不舒服或擔心時，請找醫師或藥師。</p></section>';
    return h;
  }
  const ME = {
    cycle() {
      const c = S.db.cfg;
      const step = (k, v, lo, hi, unk) => '<span class="m-step"><button type="button" data-a="cfgN" data-v="' + k + ':-1" aria-label="減少"' + (v && v <= lo ? ' disabled' : '') + '>' + ic(I.minus) + '</button><b>' + (v ? v + ' 天' : unk) + '</b><button type="button" data-a="cfgN" data-v="' + k + ':1" aria-label="增加"' + (v >= hi ? ' disabled' : '') + '>' + ic(I.plus) + '</button></span>';
      let h = subTop('週期設定', '平常的天數只是起點，紀錄夠了會改用你自己的資料');
      h += '<div class="m-list"><div class="m-li"><span class="t"><b>平常週期大約幾天</b><span>從這次經期第一天，到下次經期第一天</span></span>' + step('cycleLen', c.cycleLen, 21, 45, '不確定') + '</div>' +
        (c.cycleLen ? '<div class="m-li" style="min-height:44px;padding-top:0"><span class="t"></span><button type="button" class="m-btn3" data-a="cfgUnk" data-v="cycleLen">改成不確定</button></div>' : '') +
        '<div class="m-li"><span class="t"><b>經期大約幾天</b></span>' + step('periodLen', c.periodLen, 2, 10, '不確定') + '</div>' +
        (c.periodLen ? '<div class="m-li" style="min-height:44px;padding-top:0"><span class="t"></span><button type="button" class="m-btn3" data-a="cfgUnk" data-v="periodLen">改成不確定</button></div>' : '') + '</div>';
      h += '<div class="m-sec">預測</div><div class="m-list">' + rowSw('用紀錄自動計算', '有 2 次以上週期後，用最近 6 次的加權平均（越近越重要）', c.auto !== false, 'cfg', 'auto') +
        rowSw('顯示預測', '首頁、日曆和小組件上的下次經期', c.predict !== false, 'cfg', 'predict') +
        rowSw('顯示易孕期與排卵日（估計）', '用下次經期往前推 14 天的粗略估計，預設關閉。不能用來避孕或確認排卵。', !!c.fertile, 'cfg', 'fertile', c.predict === false) + '</div>';
      h += '<div class="m-sec">單位</div><section class="m-card"><div class="m-seg" role="group" aria-label="體重單位">' + [['kg', '公斤'], ['jin', '斤']].map((u) => '<button type="button" aria-pressed="' + (c.unit === u[0]) + '" data-a="unit" data-v="' + u[0] + '">' + u[1] + '</button>').join('') + '</div></section>';
      const s = st();
      h += '<section class="m-card" style="margin-top:12px"><div class="m-h2">' + ic(I.info) + '月汐怎麼估計</div><p class="m-p" style="margin-top:6px">有 2 次以上的週期時，用最近 6 次週期長度的加權平均，越近的權重越高。可能範圍是加減一個標準差（至少 2 天），變化越大範圍越寬。</p>' +
        '<p class="m-p">紀錄不夠時，用你在上面設定的平常天數（加減 4 天）；兩個都沒有時，只顯示常見的 21～35 天範圍，不給單一日期。</p>' +
        '<p class="m-p">目前：' + (s.basis === 'history' ? '依你的 ' + s.n + ' 次週期，平均 ' + s.cyc.toFixed(1) + ' 天，± ' + s.r + ' 天' : s.basis === 'typical' ? '依你設定的 ' + s.cycR + ' 天，± 4 天' : s.last ? '紀錄不夠，用常見範圍' : '還沒有紀錄') + '。</p></section>';
      return h;
    },
    remind() {
      const r = S.db.cfg.remind;
      let h = subTop('提醒', '顯示在月汐首頁和主畫面的月汐小組件上');
      h += '<div class="m-list">' + rowSw('經期快到時提醒', '提前幾天提醒你準備用品', r.period, 'rem', 'period', S.db.cfg.predict === false) +
        (r.period ? '<div class="m-li"><span class="t"><b>提前幾天</b></span><span class="m-step"><button type="button" data-a="remBefore" data-v="-1" aria-label="少一天"' + (r.before <= 1 ? ' disabled' : '') + '>' + ic(I.minus) + '</button><b>' + r.before + ' 天</b><button type="button" data-a="remBefore" data-v="1" aria-label="多一天"' + (r.before >= 7 ? ' disabled' : '') + '>' + ic(I.plus) + '</button></span></div>' : '') +
        rowSw('每天提醒我記錄', '到了設定的時間、今天還沒記錄時提醒', r.log, 'rem', 'log') +
        (r.log ? '<div class="m-li"><label class="t" for="mf-logat"><b>提醒時間</b></label><input id="mf-logat" class="m-in" style="width:132px" type="time" value="' + esc(r.logAt || '21:00') + '" data-f="logAt"></div>' : '') +
        rowSw('用品快用完時提醒', '庫存低於你設定的數量時', r.supplies, 'rem', 'supplies') + '</div>';
      h += '<section class="m-card" style="margin-top:12px"><p class="m-hint">提醒會出現在月汐首頁和主畫面的月汐小組件上（打開時看得到）。目前不會另外發系統推播通知。</p></section>';
      return h;
    },
    theme() {
      const c = S.db.cfg, cur = c.theme, wt = c.wtheme;
      const card = (id, on, a) => { const t = M.THEMES[id], e = M.EM[id], C = 2 * Math.PI * 26;
        return '<button type="button" class="m-th" aria-pressed="' + on + '" data-a="' + a + '" data-v="' + id + '" aria-label="' + t.n + (on ? '（使用中）' : '') + '" style="background:' + t.bg + ';color:' + t.ink2 + '">' +
          '<span class="tn" style="color:' + t.title + '">' + t.n + '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + M.MOON + '" fill="none" stroke="' + t.title + '" stroke-width="1.8"/></svg></span>' +
          '<span class="rg"><svg viewBox="0 0 64 64" width="58" height="58" aria-hidden="true" style="position:absolute"><circle cx="32" cy="32" r="26" fill="none" stroke="' + t.track + '" stroke-width="4"/><circle cx="32" cy="32" r="26" fill="none" stroke="' + t.acc + '" stroke-width="4" stroke-linecap="round" stroke-dasharray="' + (0.7 * C).toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-90 32 32)"/></svg><svg viewBox="0 0 24 24" aria-hidden="true" style="color:' + t.acc + '">' + (e.s ? '<path d="' + e.s + '" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' : '') + (e.f ? '<path d="' + e.f + '" fill="currentColor"/>' : '') + '</svg></span>' +
          '<span class="tl" style="color:' + t.ink2 + '">距離預計經期 8 天</span><span class="tb" style="background:' + t.btn + ';color:' + t.btnInk + '">記錄今日</span>' + (on ? '<span class="ck" style="background:' + t.ink + ';color:' + t.card + '">' + ic(I.check) + '</span>' : '') + '</button>'; };
      const g = M.TONE_MAP[M.globalTone()] || 'berry';
      let h = subTop('外觀與主題', '套用到整個月汐和主畫面小組件');
      h += '<div class="m-themes" role="group" aria-label="月汐主題"><button type="button" class="m-th m-follow" aria-pressed="' + !cur + '" data-a="theme" data-v=""><span class="rg" style="background:' + M.THEMES[g].bg + ';color:' + M.THEMES[g].acc + ';box-shadow:inset 0 0 0 2px ' + M.THEMES[g].track + '">' + emb(g) + '</span><span class="tt"><b>跟著餘溫的主題</b><span>現在是「' + M.THEMES[g].n + '」；餘溫換成深色時會換成深色的月汐主題</span></span>' + (!cur ? '<span class="ck">' + ic(I.check) + '</span>' : '') + '</button>' +
        M.THEME_ORDER.map((id) => card(id, cur === id, 'theme')).join('') + '</div>';
      h += '<div class="m-sec">主畫面小組件</div><section class="m-card"><div class="m-seg" role="group" aria-label="小組件主題">' + [['', '和月汐一樣'], ['pick', '另外選']].map((x) => '<button type="button" aria-pressed="' + ((x[0] === '' ? !wt : !!wt)) + '" data-a="wtMode" data-v="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>' +
        (wt ? '<div class="m-chips" style="margin-top:12px">' + chip(wt === 'auto', 'wtheme', 'auto', '跟著餘溫的主題', 'sm') + M.THEME_ORDER.map((id) => chip(wt === id, 'wtheme', id, M.THEMES[id].n, 'sm')).join('') + '</div>' : '') +
        '<p class="m-hint" style="margin-top:10px">在主畫面長按 → 加入小組件 → 月汐。</p></section>';
      h += '<div class="m-list" style="margin-top:12px">' + rowSw('今日健康小提醒', '首頁每天一句溫和的小提醒', S.db.cfg.tips !== false, 'cfg', 'tips') + '</div>';
      return h;
    },
    supplies() {
      const sp = S.db.supplies, items = sp.items, since = M.add(S.T, -29), used = {};
      sp.log.forEach((l) => { if (l.d >= since) used[l.id] = (used[l.id] || 0) + (l.n || 1); });
      let h = subTop('經期用品管理', '庫存、用量和購物清單');
      h += items.length ? '<div class="m-list">' + items.map((it) => {
        const low = it.track !== false && it.kind !== 'cup' && it.n <= (it.low || 0);
        return '<div class="m-sup"><button type="button" class="t" data-a="supEdit" data-v="' + esc(it.id) + '" aria-label="編輯' + esc(it.name) + '"><b>' + esc(it.name) + '</b><span>' + (it.kind === 'cup' ? '可重複使用' : '<span class="' + (low ? 'low' : '') + '">剩 ' + it.n + ' ' + esc(it.unit || '個') + (low ? '，不足' : '') + '</span>' + (it.low ? ' · 少於 ' + it.low + ' 提醒' : '') + (used[it.id] ? ' · 30 天用了 ' + used[it.id] : '')) + '</span></button>' +
          (it.kind === 'cup' ? '' : '<span class="m-step"><button type="button" data-a="supStep" data-v="' + esc(it.id) + ':-1" aria-label="' + esc(it.name) + '減一"' + (it.n <= 0 ? ' disabled' : '') + '>' + ic(I.minus) + '</button><b class="m-sr">' + it.n + '</b><button type="button" data-a="supStep" data-v="' + esc(it.id) + ':1" aria-label="' + esc(it.name) + '加一">' + ic(I.plus) + '</button></span>') + '</div>';
      }).join('') + '</div>' : '<section class="m-card"><p class="m-p">還沒有用品。加上你常用的衛生棉、棉條或止痛藥，快用完時月汐會提醒你；經期快到時也會先看看夠不夠。</p></section>';
      h += '<div class="m-btns"><button type="button" class="m-btn2" data-a="supNew">' + ic(I.plus) + '新增用品</button></div>';
      h += '<div class="m-sec">設定</div><div class="m-list">' + rowSw('記錄頁的「今天用了 −1」', '經期中在記錄頁一鍵扣庫存', sp.quick !== false, 'supQuick') + rowSw('快用完時提醒', '顯示在首頁和小組件上', S.db.cfg.remind.supplies, 'rem', 'supplies') + '</div>';
      h += '<div class="m-sec">購物清單</div><section class="m-card">' + (sp.shop.length ? '<div class="m-checks" style="margin-top:0">' + sp.shop.map((x) => '<button type="button" class="m-check" role="checkbox" aria-checked="' + !!x.done + '" data-a="shopTog" data-v="' + esc(x.id) + '"><span class="bx">' + ic(I.check) + '</span><span class="t"><b style="' + (x.done ? 'text-decoration:line-through;color:var(--m-ink2)' : '') + '">' + esc(x.t) + '</b></span></button>').join('') + '</div>' : '<p class="m-hint">清單是空的。</p>') +
        '<div style="display:flex;gap:8px;margin-top:10px"><input class="m-in" id="mshop" maxlength="40" placeholder="想買的東西" aria-label="新增到購物清單" data-f="shopIn"><button type="button" class="m-btn sm" style="width:auto" data-a="shopAdd">加入</button></div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:6px">' + (M.supLow(S.db).length ? '<button type="button" class="m-btn3" data-a="shopLow">把不足的用品加進清單</button>' : '') + (sp.shop.some((x) => x.done) ? '<button type="button" class="m-btn3" data-a="shopClr">清除已買到的</button>' : '') + '</div></section>';
      return h;
    },
    ai() {
      const a = S.db.ai;
      let h = subTop('AI 角色聯動', '讓你選的角色知道你選的事');
      h += '<section class="m-card"><p class="m-p">預設不分享。打開某位角色後，TA 在聊天、通話和主動訊息裡會知道你勾選的資訊，可以更貼心地關心你。</p><p class="m-private" style="font-size:12.5px">' + ic(I.lock) + '親密紀錄、私人日記、照片和體重永遠不會給任何角色。</p></section>';
      if (!a.decided && a.mode === 'legacy') h += '<section class="m-card" style="box-shadow:inset 0 0 0 2px var(--m-acc)"><div class="m-h2">' + ic(I.info) + '目前沿用舊版</div><p class="m-p" style="margin-top:4px">以前所有角色都知道你的經期狀態。請選一個：</p>' + legacyOpts() + '</section>';
      if (!live()) return h + '<section class="m-card"><p class="m-p">要在餘溫裡打開月汐，才能選擇角色。</p></section>';
      if (S.chars === null) { loadChars(); return h + '<section class="m-card"><p class="m-p">正在讀取角色……</p></section>'; }
      if (!S.chars.length) return h + '<section class="m-card"><p class="m-p">' + (S.charsErr ? '角色名單讀不到，稍後再試。' : '還沒有角色。') + '</p></section>';
      h += S.chars.map((c) => {
        const cc = a.chars[c.id], on = !!(cc && cc.f && Object.keys(cc.f).some((k) => cc.f[k]));
        const av = c.avatar ? '<span class="m-av" aria-hidden="true" style="background-image:url(&quot;' + esc(c.avatar) + '&quot;)"></span>' : '<span class="m-av" aria-hidden="true">' + esc(Array.from(c.name).pop() || '?') + '</span>';
        let x = '<section class="m-card m-char"><div class="hd">' + av + '<span class="t"><b>' + esc(c.name) + '</b><span>' + (c.fam ? '家人模式：會用家人的方式關心你' : on ? '可以知道你勾選的資訊' : '不知道你的任何月汐資訊') + '</span></span>' + sw(on, 'charOn', c.id, '讓' + c.name + '知道') + '</div>';
        if (on) {
          x += '<div class="m-glabel">TA 可以知道</div><div class="m-checks" style="margin-top:0">' + M.FIELDS.map((f) => '<button type="button" class="m-check" role="checkbox" aria-checked="' + !!cc.f[f[0]] + '" data-a="charF" data-v="' + esc(c.id) + ':' + f[0] + '"><span class="bx">' + ic(I.check) + '</span><span class="t"><b>' + f[1] + '</b><span>' + f[2] + '</span></span></button>').join('') + '</div>';
          x += '<div class="m-glabel">TA 可以做</div><div class="m-checks" style="margin-top:0">' + M.BEHAV.map((b) => { const ok = !!cc.f[b[3]]; return '<button type="button" class="m-check" role="checkbox" aria-checked="' + !!(ok && cc.b && cc.b[b[0]]) + '" data-a="charB" data-v="' + esc(c.id) + ':' + b[0] + '"' + (ok ? '' : ' disabled') + '><span class="bx">' + ic(I.check) + '</span><span class="t"><b>' + b[1] + '</b><span>' + b[2] + (ok ? '' : '（要先勾「' + M.FIELDS.filter((f) => f[0] === b[3])[0][1] + '」）') + '</span></span></button>'; }).join('') + '</div>';
          x += '<button type="button" class="m-btn3" data-a="preview" data-v="' + esc(c.id) + '">' + ic(I.info) + '預覽 TA 會看到什麼</button>';
        }
        return x + '</section>';
      }).join('');
      h += '<section class="m-card" style="margin-top:12px"><p class="m-hint">主動關心和提醒，跟角色平常的主動訊息一樣受每日次數上限和勿擾時段限制。家人模式的角色只會用家人的方式關心。</p></section>';
      return h;
    },
    privacy() {
      const p = S.db.privacy;
      let h = subTop('隱私', '你的紀錄只屬於你');
      h += '<section class="m-card"><div class="m-h2">' + ic(I.shield) + '資料存在哪裡</div><p class="m-p" style="margin-top:6px">月汐的紀錄與照片儲存在瀏覽器。啟用餘溫雲端存檔後，預設會一起備份。可在下方將月汐排除。</p>' +
        '<p class="m-p">角色只會收到你授權的項目。向健康小助手提問或要求 AI 整理時，相關內容會送至你設定的服務。</p>' +
        '<p class="m-p">完整備份含私人日記和照片。裝置的四位數隱私鎖用於遮蔽畫面，瀏覽器內的紀錄仍是明文。外存時建議選擇加密備份。</p></section>' +
        '<div class="m-list">' + rowSw('將月汐排除於雲端同步','僅影響這個身分在本裝置後續的雲端存取。已上傳的備份不會立刻移除。',M.localOnly(),'localOnly') + '</div>';
      h += '<div class="m-sec">隱私鎖</div><div class="m-list">' + rowSw('打開月汐時要輸入密碼', '4 位數字', !!p.pin, 'pinTog') + (p.pin ? '<button type="button" class="m-li" data-a="pinChange"><span class="t"><b>更改密碼</b></span>' + ic(I.chev, 'm-go') + '</button>' : '') + '</div>';
      h += '<div class="m-sec">主畫面小組件</div><section class="m-card"><div class="m-seg" role="group" aria-label="主畫面小組件">' + [['show', '顯示內容'], ['hide', '不在主畫面顯示']].map((x) => '<button type="button" aria-pressed="' + (p.widget === x[0]) + '" data-a="widgetPriv" data-v="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>' +
        '<p class="m-hint" style="margin-top:8px">' + (p.widget === 'hide' ? '小組件只顯示「點一下打開月汐」，不顯示經期天數。' : '小組件會顯示距離預計經期幾天、或經期第幾天。') + '</p></section>';
      return h;
    },
    data() {
      let h = subTop('備份與資料', '只影響月汐，不會動到其他 App');
      h += '<div class="m-list">' + li('sealJ',null,I.shield,'匯出加密備份','用獨立密碼保護完整紀錄與照片') +
        li('exportJ', null, I.dl, '匯出明文備份', 'JSON 包含私人紀錄和照片，請妥善保管') +
        '<label class="m-li" style="cursor:pointer"><i>' + ic(I.up) + '</i><span class="t"><b>匯入月汐備份</b><span>用備份檔取代目前的月汐資料</span></span>' + ic(I.chev, 'm-go') + '<input type="file" accept="application/json,.json" class="m-sr" data-f="importJ"></label>' +
        (live() ? li('legacyImport', null, I.book, '從舊版「經期照顧」匯入', S.legacyN ? '之前匯入了 ' + S.legacyN + ' 筆' : '找找看有沒有以前記錄的經期') : '') + '</div>';
      try { if (localStorage.getItem(M.BAK)) h += '<div class="m-list" style="margin-top:12px">' + li('exportBak', null, I.dl, '下載升級前的原始資料', '月汐換新版時留下的舊版資料') + '</div>'; } catch (e) { /* 略過 */ }
      h += '<div class="m-sec">清除</div><div class="m-list"><button type="button" class="m-li" data-a="clearAll"><i style="color:#A8403C">' + ic(I.trash) + '</i><span class="t"><b class="m-danger">清除月汐的所有資料</b><span>紀錄、照片、用品和設定都會刪掉，不能復原</span></span></button></div>';
      return h;
    },
    kb() {
      let h = subTop('健康知識', '一般資訊，不是診斷');
      h += '<div class="m-list">' + K.ART.map((a) => li('me', 'art:' + a.id, a.id === 'doctor' ? I.warn : I.book, a.t, '')).join('') + '</div>';
      h += '<section class="m-card" style="margin-top:12px"><div class="m-h2">' + ic(I.warn) + '這些情況請找醫師</div>' + redList() + '<p class="m-p" style="margin-top:8px">' + esc(K.EMERGENCY) + '</p></section>';
      return h;
    },
    art(id) {
      const a = K.ART.filter((x) => x.id === id)[0];
      if (!a) return ME.kb();
      let h = '<header class="m-top"><button type="button" class="m-ib" data-a="me" data-v="kb" aria-label="回到健康知識">' + ic(I.back) + '</button><h1>' + esc(a.t) + '<small>一般資訊，不是診斷</small></h1></header>';
      h += '<section class="m-card m-art">' + a.b.map((p) => '<p>' + esc(p) + '</p>').join('') + (a.red ? redList() + '<p style="margin-top:8px">' + esc(K.EMERGENCY) + '</p>' : '') + '</section>';
      if (a.id === 'doctor') h += '<div class="m-btns"><button type="button" class="m-btn2" data-a="tab" data-v="ana">' + ic(I.print) + '準備就醫用摘要</button></div>';
      h += '<div class="m-btns"><button type="button" class="m-btn2" data-a="assist">' + ic(I.spark) + '問健康小助手</button></div>';
      return h;
    }
  };
  function redList() { return '<ul class="m-red" style="margin-top:6px">' + K.RED.map((r) => '<li class="' + (r.u ? 'u' : '') + '">' + esc(r.t) + (r.u ? '（請立刻就醫）' : '') + '</li>').join('') + '</ul>'; }
  function legacyOpts() {
    return '<div style="margin-top:12px"><button type="button" class="m-opt" data-a="legacyPick" data-v="choose"><i>' + ic(I.people) + '</i><span><b>我要自己選角色</b><span>先都不分享，再到這裡挑選角色和資訊</span></span></button>' +
      '<button type="button" class="m-opt" data-a="legacyPick" data-v="keep"><i>' + ic(I.heart) + '</i><span><b>維持原本：讓目前所有角色知道經期狀態</b><span>經期中、快來了的時候關心你。不包含症狀、心情、睡眠；之後新增的角色預設不知道</span></span></button>' +
      '<button type="button" class="m-opt" data-a="legacyPick" data-v="none"><i>' + ic(I.lock) + '</i><span><b>都不讓角色知道</b><span>所有角色都看不到你的經期資訊</span></span></button></div>';
  }
  function loadChars() {
    if (S._charsLoading) return; S._charsLoading = true;
    W().api('/api/characters').then((list) => {
      S.chars = (Array.isArray(list) ? list : []).filter((c) => c && c.kind !== 'npc').map((c) => ({ id: String(c.id), name: String(c.name || ''), avatar: typeof c.avatar === 'string' && /^(data:image\/|https?:|\/|\.\.?\/)/.test(c.avatar) ? c.avatar : '', fam: !!(c.data && (c.data.familyLock || c.data.relation === '家人')) }));
      S.charsErr = ''; S._charsLoading = false; if (S.tab === 'me') render(true);
    }).catch(() => { S.chars = []; S.charsErr = 'err'; S._charsLoading = false; if (S.tab === 'me') render(true); });
  }

  // ---------- 抽屜 ----------
  function renderSheet() {
    const k = S.sheet && S.sheet.k;
    if (!k || locked()) { sheetEl.innerHTML = ''; return; }
    const body = SH[k] ? SH[k](S.sheet) : '';
    const wasOpen = sheetEl.firstChild && sheetEl.firstChild.getAttribute && sheetEl.firstChild.getAttribute('data-k') === k;
    const sc = wasOpen ? sheetEl.querySelector('.m-sheet').scrollTop : 0;
    sheetEl.innerHTML = '<div class="m-sheetw" role="dialog" aria-modal="true" aria-labelledby="msh-t" data-k="' + k + '"><div class="m-scrim" data-a="sheetClose" aria-hidden="true"' + (wasOpen ? ' style="animation:none"' : '') + '></div><div class="m-sheet"' + (wasOpen ? ' style="animation:none"' : '') + '><div class="grab" aria-hidden="true"></div>' + body + '</div></div>';
    const sh = sheetEl.querySelector('.m-sheet');
    if (wasOpen) sh.scrollTop = k === 'assist' ? sh.scrollHeight : sc;
    else { const t = sheetEl.querySelector('#msh-t'); if (t) { t.setAttribute('tabindex', '-1'); try { t.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } } }
  }
  function openSheet(o) { S.sheet = o; renderSheet(); }
  function closeSheet() {
    const k = S.sheet && S.sheet.k;
    S.sheet = null;
    if (k==='confirm') S.confirmFn=null;
    if (k === 'first') { S.db.setup = 1; persist(); }
    if (k === 'legacy') { S.db.ai.asked = true; persist(); }
    if (S.queue.length) { S.sheet = S.queue.shift(); }
    render(true);
  }
  const shd = (t, sub, x) => '<div class="shd"><h2 id="msh-t">' + t + (sub ? '<small>' + sub + '</small>' : '') + '</h2>' + (x === false ? '' : '<button type="button" class="m-ib" data-a="sheetClose" aria-label="關閉">' + ic(I.x) + '</button>') + '</div>';
  function pad(a) { return '<div class="m-pad" role="group" aria-label="數字鍵">' + ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((k) => k === '' ? '<span></span>' : '<button type="button" class="' + (k === 'del' ? 'x' : '') + '" data-a="' + a + '" data-v="' + k + '"' + (k === 'del' ? ' aria-label="刪除"' : '') + '>' + (k === 'del' ? '刪除' : k) + '</button>').join('') + '</div>'; }
  const SH = {
    secureBackup(o) {
      const restore=!!o.input;
      return shd(restore ? '解開加密備份' : '匯出加密備份','AES-256-GCM') +
        '<p class="m-p">' + (restore ? '輸入匯出時的密碼。檢查成功後可再確認是否匯入。' : '請設定至少 10 個字元的獨立密碼。密碼不會儲存在餘溫，遺失後就無法還原。') + '</p>' +
        '<label class="m-field">備份密碼<input type="password" id="moon-pass" autocomplete="off" maxlength="256" class="m-in"></label>' +
        (restore ? '' : '<label class="m-field">確認密碼<input type="password" id="moon-again" autocomplete="off" maxlength="256" class="m-in"></label>') +
        '<p id="moon-progress" role="status" class="m-hint"></p><button type="button" class="m-btn" data-a="runBackup">' + (restore ? '解密並檢查' : '加密並下載') + '</button>';
    },
    first(o) {
      const stepper = (k, v, unk, lo, hi) => '<div class="m-field"><span class="m-step"><button type="button" data-a="obN" data-v="' + k + ':-1" aria-label="減少"' + (!unk && v <= lo ? ' disabled' : '') + '>' + ic(I.minus) + '</button><b>' + (unk ? '—' : v + ' 天') + '</b><button type="button" data-a="obN" data-v="' + k + ':1" aria-label="增加"' + (!unk && v >= hi ? ' disabled' : '') + '>' + ic(I.plus) + '</button></span><span></span>' + chip(unk, 'obUnk', k, '不確定', 'sm') + '</div>';
      return shd('歡迎使用月汐', '回答三個問題，月汐就能開始估計', false) +
        '<p class="m-sub">都可以之後再改，也可以先跳過。</p><div class="m-card" style="margin-top:12px"><div class="m-kick">上一次月經是哪天開始？</div><div class="m-field"><input class="m-in" style="width:100%;flex:1;text-align:left" type="date" max="' + S.T + '" value="' + esc(o.last || '') + '" data-f="obLast" aria-label="上一次月經開始的日期"' + (o.lastUnk ? ' disabled' : '') + '></div>' + chip(o.lastUnk, 'obUnk', 'last', '不記得了', 'sm') + '</div>' +
        '<div class="m-card" style="margin-top:10px"><div class="m-kick">經期通常幾天？</div>' + stepper('per', o.per, o.perUnk, 2, 10) + '</div>' +
        '<div class="m-card" style="margin-top:10px"><div class="m-kick">週期大約幾天？<span class="m-hint" style="display:block;font-weight:400">從這次經期第一天到下次經期第一天</span></div>' + stepper('cyc', o.cyc, o.cycUnk, 21, 45) + '</div>' +
        '<p class="m-warn">' + ic(I.info) + '預測日期不能作為避孕依據。</p><div class="m-btns"><button type="button" class="m-btn" data-a="obDone">開始使用</button><button type="button" class="m-btn2" data-a="sheetClose">先逛逛</button></div>';
    },
    legacy() {
      return shd('角色看得到你的經期狀態嗎？', '', false) + '<p class="m-p">以前，你在「經期照顧」記錄的經期，所有角色在聊天、通話和主動訊息裡都知道（例如你在經期第幾天、經期快到了），會因此關心你。</p><p class="m-p">現在可以自己決定。在你選之前，維持原本的樣子。</p>' + legacyOpts() +
        '<p class="m-private">' + ic(I.lock) + '親密紀錄、私人日記和照片從來不會給角色。隨時可以在 我的 → AI 角色聯動 修改。</p>';
    },
    period(o) {
      return shd('編輯這次經期', '') + '<div class="m-card"><div class="m-field"><label for="mp-s">開始</label><input id="mp-s" class="m-in" style="width:170px" type="date" max="' + S.T + '" value="' + esc(o.s) + '" data-f="pS"></div>' +
        '<div class="m-field"><label for="mp-e">結束<small>還沒結束可以留空</small></label><input id="mp-e" class="m-in" style="width:170px" type="date" max="' + S.T + '" value="' + esc(o.e || '') + '" data-f="pE"></div></div>' +
        (o.err ? '<p class="m-warn" role="alert">' + ic(I.warn) + esc(o.err) + '</p>' : '') +
        '<div class="m-btns"><button type="button" class="m-btn" data-a="perSave">儲存</button><button type="button" class="m-btn2 m-danger" data-a="perDel">' + ic(I.trash) + '刪除這次經期</button></div>';
    },
    confirm(o) { return shd(esc(o.title), '') + '<p class="m-p">' + esc(o.body) + '</p><div class="m-btns"><button type="button" class="m-btn' + (o.danger ? ' m-dangerbg' : '') + '" data-a="confirmOk">' + esc(o.ok) + '</button><button type="button" class="m-btn2" data-a="sheetClose">取消</button></div>'; },
    pin(o) {
      return shd(o.step === 1 ? '設定 4 位數密碼' : '再輸入一次', '打開月汐時要輸入') + '<div style="display:flex;flex-direction:column;align-items:center;gap:16px;padding:8px 0"><div class="m-pins" aria-label="已輸入 ' + o.val.length + ' 位">' + [0, 1, 2, 3].map((i) => '<i class="' + (i < o.val.length ? 'on' : '') + '"></i>').join('') + '</div><p class="m-hint" role="alert">' + esc(o.err || '忘記密碼時，只能清除月汐的資料重新開始。') + '</p>' + pad('pinKey') + '</div>';
    },
    supEdit(o) {
      const it = o.it, kinds = M.SUP_KIND;
      return shd(o.isNew ? '新增用品' : '編輯用品', '') + '<div class="m-kick">種類</div><div class="m-chips">' + kinds.map((k) => chip(it.kind === k[0], 'supKind', k[0], k[1], 'sm')).join('') + '</div>' +
        '<div class="m-card" style="margin-top:12px"><div class="m-field"><label for="ms-n">名稱</label><input id="ms-n" class="m-in" style="width:180px;text-align:left" maxlength="20" value="' + esc(it.name) + '" data-f="supName"></div>' +
        (it.kind === 'cup' ? '' : '<div class="m-field"><span>現在有</span><span class="m-step"><button type="button" data-a="supN" data-v="n:-1" aria-label="少一">' + ic(I.minus) + '</button><b>' + it.n + ' ' + esc(it.unit) + '</b><button type="button" data-a="supN" data-v="n:1" aria-label="多一">' + ic(I.plus) + '</button></span></div>' +
          '<div class="m-field"><span>少於多少時提醒<small>0＝不提醒</small></span><span class="m-step"><button type="button" data-a="supN" data-v="low:-1" aria-label="少一">' + ic(I.minus) + '</button><b>' + it.low + '</b><button type="button" data-a="supN" data-v="low:1" aria-label="多一">' + ic(I.plus) + '</button></span></div>' +
          '<div class="m-field"><span>一次加減</span><span class="m-chips">' + [1, 10].map((n) => chip((o.by || 1) === n, 'supBy', n, n === 1 ? '1' : '10', 'sm')).join('') + '</span></div>') + '</div>' +
        '<div class="m-btns"><button type="button" class="m-btn" data-a="supSave">儲存</button>' + (o.isNew ? '' : '<button type="button" class="m-btn2 m-danger" data-a="supDel">' + ic(I.trash) + '刪除這項用品</button>') + '</div>';
    },
    preview(o) {
      const c = (S.chars || []).filter((x) => x.id === o.id)[0];
      return shd((c ? esc(c.name) : '角色') + ' 會看到什麼', '和送給 AI 的內容一樣') + (o.err ? '<p class="m-p">' + esc(o.err) + '</p>' : !o.data ? '<p class="m-p"><span class="m-dots" aria-label="讀取中"><i></i><i></i><i></i></span></p>' :
        '<div class="m-card"><div class="m-kick">聊天和通話時，TA 會知道</div>' + (o.data.ctx.length ? '<ul class="m-red">' + o.data.ctx.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '<p class="m-p">現在沒有要讓 TA 知道的事（例如不在經期、今天還沒記錄）。</p>') + '</div>' +
        '<div class="m-card" style="margin-top:10px"><div class="m-kick">TA 主動找你時可能會用的話題</div>' + (o.data.seeds.length ? '<ul class="m-red">' + o.data.seeds.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '<p class="m-p">現在沒有。</p>') + '</div>' +
        '<p class="m-private">' + ic(I.lock) + '親密紀錄、私人日記、照片和體重不會出現在這裡。</p>');
    },
    symAdd(o) { return shd('自訂症狀', '') + '<input class="m-in" maxlength="8" placeholder="例如：手腳冰冷" data-f="symName" aria-label="症狀名稱" value="' + esc(o.v || '') + '"><div class="m-btns"><button type="button" class="m-btn" data-a="symSave">加入</button></div>'; },
    assist() {
      const red = '<details class="m-more" style="margin-top:4px"><summary>' + ic(I.chev) + '什麼時候該看醫生</summary>' + redList() + '<p class="m-p" style="margin-top:6px">' + esc(K.EMERGENCY) + '</p></details>';
      const src = S.model === null ? '正在確認 AI 服務……' : S.model ? '問題會送到你在餘溫設定的 AI 服務；你的紀錄不會自動附上。' : '目前沒有可用的 AI 服務，先用月汐內建的健康知識回答。';
      let h = shd('健康小助手', '一般健康知識 · 不做診斷') + '<p class="m-hint">' + src + '</p>' + red;
      if (!S.chat.length) h += '<div class="m-kick" style="margin-top:12px">常見問題</div><div class="m-chips">' + K.QUICK.map((q) => '<button type="button" class="m-chip sm" data-a="askQ" data-v="' + esc(q[1]) + '">' + esc(q[1]) + '</button>').join('') + '</div>';
      h += '<div class="m-chat" aria-live="polite">' + S.chat.map((m) => m.me ? '<div class="m-msg me">' + esc(m.t) + '</div>' : m.wait ? '<div class="m-msg ai"><span class="m-dots" aria-label="思考中"><i></i><i></i><i></i></span></div>' :
        '<div class="m-msg ai' + (m.red ? ' red' : '') + '">' + (m.title ? '<b>' + esc(m.title) + '</b>' : '') + esc(m.t) + (m.src ? '<span class="src">' + esc(m.src) + '</span>' : '') + '</div>').join('') + '</div>';
      if (S.chat.length) h += '<div class="m-chips" style="margin-top:10px">' + K.QUICK.slice(0, 4).map((q) => '<button type="button" class="m-chip sm" data-a="askQ" data-v="' + esc(q[1]) + '">' + esc(q[1]) + '</button>').join('') + '</div>';
      h += '<div class="m-ask"><textarea class="m-in" rows="1" maxlength="400" placeholder="輸入你的問題" aria-label="問健康小助手" data-f="askIn">' + esc(S._askDraft || '') + '</textarea><button type="button" class="m-btn" data-a="askSend" aria-label="送出"' + (S.busy ? ' disabled' : '') + '>' + ic(I.send) + '</button></div>' +
        '<button type="button" class="m-btn2" style="margin-top:10px" data-a="summary"' + (S.busy ? ' disabled' : '') + '>' + ic(I.spark) + '幫我整理這個月</button><p class="m-hint" style="margin-top:6px">' + (S.model ? '會把最近 30 天的紀錄（經期、症狀、心情、睡眠；不含日記、親密紀錄、體重和體溫）送給你設定的 AI 服務整理。' : '在這台裝置上整理，不會送出。') + '</p>';
      return h;
    }
  };

  // ---------- 健康小助手 ----------
  function checkModel() {
    if (!live()) { S.model = false; return; }
    W().api('/api/providers').then((p) => { const a = p && p.active; S.model = !!(a && a.provider && a.provider !== 'mock'); renderSheet(); }).catch(() => { S.model = false; renderSheet(); });
  }
  function offlineAnswer(m) {
    if (m.arts.length) m.arts.forEach((a) => S.chat.push({ t: a.b.join('\n'), title: a.t, src: '月汐內建健康知識 · 一般資訊，不是診斷' }));
    else if (!m.red && !m.hurt) S.chat.push({ t: '這個問題我還沒有內建的答案。可以試試下面的常見問題；身體不舒服或擔心時，請找醫師或藥師。', src: '月汐內建健康知識' });
  }
  function ask(q) {
    q = String(q || '').trim(); if (!q || S.busy) return;
    S._askDraft = '';
    S.chat.push({ me: 1, t: q });
    const m = K.match(q);
    if (m.hurt) S.chat.push({ t: K.HURT, red: 1, title: '你不是一個人' });
    if (m.red) S.chat.push({ t: K.RED.map((r) => '・' + r.t).join('\n') + '\n\n' + K.EMERGENCY, red: 1, title: '有這些情況，建議盡快找醫師' });
    if (S.model) {
      S.busy = true; S.chat.push({ wait: 1 }); renderSheet();
      const prev = S.chat.filter((x) => !x.wait).slice(-6, -1).filter((x) => x.me || (!x.red && x.t)).map((x) => (x.me ? '使用者：' : '小助手：') + x.t).join('\n').slice(-1200);
      const ctl=assistant=new AbortController();
      W().api('/api/ai/design', { signal:ctl.signal, body: { system: K.SYS, prompt: (prev ? '先前的對話：\n' + prev + '\n\n' : '') + '問題：' + q, maxTokens: 800 } }).then((r) => {
        if (ctl.signal.aborted || locked()) return;
        S.chat = S.chat.filter((x) => !x.wait); S.chat.push({ t: String((r && r.text) || '').trim() || '（沒有收到回答）', src: '由你設定的 AI 服務回答 · 一般資訊，不是診斷' });
      }).catch(() => { if (ctl.signal.aborted || locked()) return; S.chat = S.chat.filter((x) => !x.wait); S.chat.push({ t: 'AI 服務暫時連不上，先用內建的健康知識回答。', src: '' }); offlineAnswer(m); })
        .then(() => { if (ctl!==assistant || ctl.signal.aborted) return; assistant=null; S.busy = false; renderSheet(); });
    } else { offlineAnswer(m); renderSheet(); }
    renderSheet();
  }
  function monthData() {
    const s = st(), db = S.db, from = M.add(S.T, -29), days = Object.keys(db.days).filter((d) => d >= from && M.hasRec(db.days[d])).sort();
    const L = ['今天是 ' + S.T + '。最近 30 天（' + from + ' 起）的紀錄：'];
    const P = s.P.filter((p) => (p.e || S.T) >= from);
    L.push(P.length ? '經期：' + P.map((p) => p.s + (p.open ? ' 開始（進行中）' : ' 至 ' + p.e)).join('；') : '這段時間沒有經期紀錄');
    if (s.n >= 2) L.push('平均週期 ' + s.cyc.toFixed(1) + ' 天，平均經期 ' + s.per + ' 天');
    days.forEach((d) => {
      const r=db.days[d];
      if (['flow','sym','mood','pain','stress','sleepQ','bed','wake','wakes','water'].some(k=>r[k]!=null)) L.push(M.dayText(db,d,{st:s,lean:true}));
    });   // 送給模型的只有經期、症狀、心情、睡眠、喝水（卡片上說的範圍）；沒有體重、體溫、分泌物、日記、親密
    return { text: L.join('\n').slice(0, 3800), days: days, P: P, s: s };
  }
  function localSummary() {
    const o = monthData(), db = S.db, days = o.days, L = ['以下是依你的紀錄整理的摘要，不是診斷。'];
    if (!days.length && !o.P.length) return L.concat(['最近 30 天還沒有紀錄。從「記錄」開始，記下身體和心情吧。']).join('\n');
    L.push('・最近 30 天有 ' + days.length + ' 天有紀錄。');
    if (o.P.length) L.push('・經期：' + o.P.map((p) => M.md(p.s) + (p.open ? ' 開始，現在第 ' + (M.diff(p.s, S.T) + 1) + ' 天' : '～' + M.md(p.e) + '，' + (M.diff(p.s, p.e) + 1) + ' 天')).join('；') + '。');
    const cs = {}, cm = {}, pains = [], stress = [], hrs = []; let poor = 0;
    days.forEach((d) => { const r = db.days[d]; (r.sym || []).forEach((k) => { if (k !== 'none') cs[k] = (cs[k] || 0) + 1; }); (r.mood || []).forEach((k) => { cm[k] = (cm[k] || 0) + 1; }); if (typeof r.pain === 'number') pains.push([r.pain, d]); if (typeof r.stress === 'number') stress.push(r.stress); if (r.bed && r.wake) hrs.push(M.sleepHours(r.bed, r.wake)); if (/poor|wake/.test(r.sleepQ || '')) poor++; });
    const top = (o2, f) => Object.keys(o2).sort((a, b) => o2[b] - o2[a]).slice(0, 3).map((k) => f(k) + '（' + o2[k] + ' 天）').join('、');
    if (Object.keys(cs).length) L.push('・最常出現的症狀：' + top(cs, (k) => M.symName(k, db)) + '。');
    if (pains.length) { const mx = pains.slice().sort((a, b) => b[0] - a[0])[0]; L.push('・疼痛：記錄了 ' + pains.length + ' 天，平均 ' + (pains.reduce((a, b) => a + b[0], 0) / pains.length).toFixed(1) + ' 分，最高 ' + mx[0] + ' 分（' + M.md(mx[1]) + '）。'); }
    if (Object.keys(cm).length) L.push('・心情：' + top(cm, M.moodName) + (stress.length ? '；壓力平均 ' + (stress.reduce((a, b) => a + b, 0) / stress.length).toFixed(1) + ' 分' : '') + '。');
    if (hrs.length || poor) L.push('・睡眠：' + (hrs.length ? '平均約 ' + (hrs.reduce((a, b) => a + b, 0) / hrs.length).toFixed(1) + ' 小時' : '') + (poor ? (hrs.length ? '，' : '') + '有 ' + poor + ' 天睡得較差或容易醒' : '') + '。');
    const fl = flags(o.s); if (fl.length) L.push('・值得留意：' + fl.map((f) => f[0]).join('；') + '。可以帶著「就醫用摘要」去看醫生。');
    L.push('小建議：' + (pains.length && pains.some((p) => p[0] >= 5) ? '痛的時候試試熱敷下腹 15～20 分鐘、多休息；' : '') + (poor >= 3 ? '睡不好的日子比較多，可以試著固定起床時間、睡前少滑手機；' : '') + '記得多喝水，照顧好自己的感受。');
    return L.join('\n');
  }
  function summarize() {
    if (S.busy) return;
    if (!S.sheet || S.sheet.k !== 'assist') { openSheet({ k: 'assist' }); if (S.model === null) checkModel(); }
    S.chat.push({ me: 1, t: '幫我整理這個月' });
    if (S.model) {
      S.busy = true; S.chat.push({ wait: 1 }); renderSheet();
      const ctl=assistant=new AbortController();
      W().api('/api/ai/design', { signal:ctl.signal, body: { system: K.SYS_SUM, prompt: monthData().text, maxTokens: 900 } }).then((r) => {
        if (ctl.signal.aborted || locked()) return;
        S.chat = S.chat.filter((x) => !x.wait); S.chat.push({ t: String((r && r.text) || '').trim() || localSummary(), src: '由你設定的 AI 服務整理 · 不是診斷' });
      }).catch(() => { if (ctl.signal.aborted || locked()) return; S.chat = S.chat.filter((x) => !x.wait); S.chat.push({ t: localSummary(), src: 'AI 服務連不上，改在這台裝置上整理 · 不是診斷' }); }).then(() => { if (ctl!==assistant || ctl.signal.aborted) return; assistant=null; S.busy = false; renderSheet(); });
    } else { S.chat.push({ t: localSummary(), src: '在這台裝置上整理 · 不是診斷' }); renderSheet(); }
  }

  // Backup encryption is independent of the four-digit screen lock. Do not
  // persist passwords or accept work factors supplied by untrusted files.
  const backupType='warmth.cycle.encrypted';
  function pack(bytes) {
    let bin='';
    for (let i=0;i<bytes.length;i+=16384) bin+=String.fromCharCode(...bytes.subarray(i,i+16384));
    return btoa(bin);
  }
  function unpack(value) {
    if (typeof value!=='string') throw Error();
    return Uint8Array.from(atob(value),c=>c.charCodeAt(0));
  }
  async function cryptBackup(password,input) {
    const c=window.crypto, utf=new TextEncoder();
    const salt=input ? unpack(input.salt) : c.getRandomValues(new Uint8Array(16));
    const iv=input ? unpack(input.iv) : c.getRandomValues(new Uint8Array(12));
    if (salt.length!==16 || iv.length!==12 || (input && (input.app!==backupType || input.v!==1))) throw Error();
    const key=await c.subtle.importKey('raw',utf.encode(password),'PBKDF2',false,['deriveKey']);
    const aes=await c.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},key,
      {name:'AES-GCM',length:256},false,[input ? 'decrypt':'encrypt']);
    const algorithm={name:'AES-GCM',iv,additionalData:utf.encode(backupType+'.v1')};
    if (input) {
      const bytes=await c.subtle.decrypt(algorithm,aes,unpack(input.data));
      return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    }
    const plain=utf.encode(JSON.stringify(M.backup(S.db)));
    const result=await c.subtle.encrypt(algorithm,aes,plain);
    return {app:backupType,v:1,salt:pack(salt),iv:pack(iv),data:pack(new Uint8Array(result))};
  }
  function resetRecords(next) {
    epoch++; photoSeq++; assistant?.abort();
    S.busy=false; S.chat=[]; S._askDraft=''; S.undo=null;
    S.db=next; S.st=null; S.queue=[]; S.sheet=null; S.chars=null;
    S.log={d:S.T,draft:null,draftD:'',dirty:false,img:undefined};
    document.getElementById('mprint').textContent='';
  }
  function confirmImport(o) {
    const {db,photos}=M.prepareBackup(o,S.db);
    // Validate the derived calendar before offering to commit.
    M.stats(db,S.T);
    M.buildShare(db);
    const guard=epoch;
    S.confirmFn=()=>{
      if (guard!==epoch || locked()) return;
      const prev=S.db;
      S.db=db;
      if (!persist(photos,true)) { S.db=prev; return; }
      resetRecords(db);
      toast('已匯入 ' + db.periods.length + ' 次經期與 ' + Object.keys(db.days).length + ' 天紀錄');
    };
    openSheet({k:'confirm',title:'用備份取代目前的月汐資料？',
      body:'共 ' + db.periods.length + ' 次經期、' + Object.keys(db.days).length + ' 天紀錄與 ' +
        Object.keys(photos).length+' 張照片。匯入將取代本機紀錄。保留這台裝置的隱私鎖，隱藏小組件內容，角色分享需另行設定。建議先匯出現有紀錄。',ok:'匯入'});
  }

  // ---------- 隱私鎖 ----------
  function pinHash(p) { let h = 7; const s = 'warmth-cycle:' + p; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1000003; return 'h' + h; }
  function vLock() {
    return '<div class="m-emb" style="width:56px;height:56px;border-radius:28px">' + ic(I.lock) + '</div><h2 id="mlock-t">月汐已上鎖</h2><div class="m-pins" aria-label="已輸入 ' + S.lockVal.length + ' 位">' + [0, 1, 2, 3].map((i) => '<i class="' + (i < S.lockVal.length ? 'on' : '') + '"></i>').join('') + '</div>' +
      '<p role="alert">' + (S.lockErr ? '密碼不對，再試一次' + (S.lockErr >= 3 ? '。忘記密碼時，可以到 我的 → 備份與資料 清除月汐的資料（要先解鎖）——或請在餘溫的設定裡清除。' : '') : '輸入 4 位數密碼') + '</p>' + pad('lockKey') +
      '<button type="button" class="m-btn3" data-a="leave">' + ic(I.back) + '回主畫面</button>';
  }

  // ---------- 動作 ----------
  const A = {
    tab(v) { if (v === 'cal' && S.tab === 'cal' && S.cal.mode === 'year') S.cal.mode = 'month'; if (v === 'log' && S.tab !== 'log') { S.log.d = S.T; } go(v); },
    me(v) { if (v === 'ai') S.chars = null; S.tab = 'me'; S.me = v; render(); },
    meBack() { S.me = ''; render(); },
    note(v) { if (v === 'sup') A.me('supplies'); else if (v === 'logToday') A.logToday(); else if (v.indexOf('art:') === 0) A.me(v); },
    leave() { const w = W(); if (w && w.home) w.home(); },
    logToday() { if (S.tab === 'log' && S.log.dirty && S.log.d !== S.T && !saveDraft(true)) return; S.log.d = S.T; go('log'); },
    logMood() { A.logToday(); setTimeout(() => { const el = document.getElementById('msec-mood'); if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 60); },
    logDate(v) { if (!M.isISO(v) || v > S.T) return; if (S.log.dirty && S.log.d !== v && !saveDraft(true)) return; S.log.d = v; S.tab = 'log'; S.viewKey = ''; render(); },
    logDay(v) { const d = M.add(S.log.d, +v); if (d > S.T) return; A.logDate(d); },
    perStartToday() { perStart(S.T); },
    perEndToday() { perEnd(S.T); },
    perStart(v) { perStart(v); }, perEnd(v) { perEnd(v); }, perExtend(v) { perExtend(v); },
    perEdit(v) { const p = S.db.periods.filter((x) => x.s === v)[0]; if (p) openSheet({ k: 'period', orig: v, s: p.s, e: p.e || '' }); },
    perSave() {
      const o = S.sheet, s0 = o.s, e0 = o.e || null;
      if (!M.isISO(s0) || s0 > S.T) { o.err = '開始日期不對。'; renderSheet(); return; }
      if (e0 && (!M.isISO(e0) || e0 < s0 || e0 > S.T)) { o.err = '結束日期要在開始之後、今天以前。'; renderSheet(); return; }
      if (e0 && M.diff(s0, e0) > 14) { o.err = '一次經期最多記 15 天。超過 7 天建議看醫生。'; renderSheet(); return; }
      const others = S.db.periods.filter((p) => p.s !== o.orig), clash = others.filter((p) => { const pe = p.e || p.s; return !(pe < s0 || p.s > (e0 || s0)); })[0];
      if (clash) { o.err = '和 ' + M.md(clash.s) + ' 開始的經期重疊了。'; renderSheet(); return; }
      snapUndo('edit'); const p = S.db.periods.filter((x) => x.s === o.orig)[0]; if (p) { p.s = s0; p.e = e0; } sortP(); persist();
      S.sheet = null; toast('經期日期已更新', true); render(true);
    },
    perDel() {
      const o = S.sheet;
      S.confirmFn = () => { snapUndo('del'); S.db.periods = S.db.periods.filter((p) => p.s !== o.orig); persist(); toast('刪掉了 ' + M.md(o.orig) + ' 開始的經期', true); };
      openSheet({ k: 'confirm', title: '刪除這次經期？', body: M.mdz(o.orig) + ' 開始的這次經期會從紀錄裡刪掉（每天的身體紀錄不會刪）。', ok: '刪除', danger: 1 });
    },
    undo() { if (!S.undo) return; S.db.periods = S.undo.periods; S.undo = null; persist(); toast('已復原'); render(true); },
    day(v) { S.cal.sel = v; const d = M.dOf(v); if (d.getMonth() !== S.cal.m || d.getFullYear() !== S.cal.y) { S.cal.y = d.getFullYear(); S.cal.m = d.getMonth(); } render(true); },
    mon(v) { const d = new Date(S.cal.y, S.cal.m + (+v), 1); S.cal.y = d.getFullYear(); S.cal.m = d.getMonth(); render(true); },
    calToday() { const d = new Date(); S.cal.y = d.getFullYear(); S.cal.m = d.getMonth(); S.cal.sel = S.T; render(true); },
    calMode(v) { S.cal.mode = v; if (v === 'year') S.cal.yy = S.cal.y; render(); },
    yr(v) { S.cal.yy += +v; render(true); },
    yrMon(v) { S.cal.y = S.cal.yy; S.cal.m = +v; S.cal.mode = 'month'; render(); },
    histAll() { S.cal.all = !S.cal.all; render(true); },
    cfg(v) {
      const c = S.db.cfg;
      if (v === 'predict') c.predict = c.predict === false; else if (v === 'auto') c.auto = c.auto === false; else if (v === 'fertile') c.fertile = !c.fertile; else if (v === 'tips') c.tips = c.tips === false;
      persist(); render(true);
      if (v === 'fertile' && c.fertile) toast('易孕期只是粗略估計，不能用來避孕。');
    },
    cfgN(v) { const a = v.split(':'), k = a[0], c = S.db.cfg, lo = k === 'cycleLen' ? 21 : 2, hi = k === 'cycleLen' ? 45 : 10, base = k === 'cycleLen' ? 28 : 5; c[k] = c[k] ? Math.max(lo, Math.min(hi, c[k] + (+a[1]))) : base; persist(); render(true); },
    cfgUnk(v) { S.db.cfg[v] = 0; persist(); render(true); },
    unit(v) { S.db.cfg.unit = v === 'jin' ? 'jin' : 'kg'; persist(); render(true); },
    rem(v) { const r = S.db.cfg.remind; r[v] = !r[v]; persist(); render(true); },
    remBefore(v) { const r = S.db.cfg.remind; r.before = Math.max(1, Math.min(7, (r.before || 2) + (+v))); persist(); render(true); },
    theme(v) { S.db.cfg.theme = v && M.THEMES[v] ? v : ''; persist(); render(true); toast('主題換成「' + (v ? M.THEMES[v].n : '跟著餘溫的主題') + '」'); },
    wtMode(v) { S.db.cfg.wtheme = v === 'pick' ? (S.db.cfg.wtheme || 'auto') : ''; persist(); render(true); },
    wtheme(v) { S.db.cfg.wtheme = v; persist(); render(true); },
    // 記錄
    flow(v) { const r = ensureDraft(); setD({ flow: r.flow === v ? null : v }); },
    sym(v) { const r = ensureDraft(); let L = (r.sym || []).slice(); const i = L.indexOf(v); if (i >= 0) L.splice(i, 1); else { if (v === 'none') L = []; else L = L.filter((k) => k !== 'none'); L.push(v); } setD({ sym: L }); },
    mood(v) { const r = ensureDraft(), L = (r.mood || []).slice(), i = L.indexOf(v); if (i >= 0) L.splice(i, 1); else L.push(v); setD({ mood: L }); },
    sleepQ(v) { const r = ensureDraft(); setD({ sleepQ: r.sleepQ === v ? null : v }); },
    dis(v) { const r = ensureDraft(); setD({ dis: r.dis === v ? null : v }); },
    love(v) { const r = ensureDraft(); setD({ love: r.love === v ? null : v }); },
    clr(v) { setD({ [v]: null }); },
    wakes(v) { const r = ensureDraft(), n = typeof r.wakes === 'number' ? r.wakes + (+v) : (+v > 0 ? 1 : 0); setD({ wakes: Math.max(0, Math.min(20, n)) }); },
    water(v) { const r = ensureDraft(), n = Math.max(0, Math.min(30, (r.water || 0) + (+v))); setD({ water: n || null }); },
    photoDel() { photoSeq++; S.log.img = ''; setD({ img: null }); },
    symAdd() { openSheet({ k: 'symAdd', v: '' }); },
    symSave() { const n = String(S.sheet.v || '').trim().slice(0, 8); if (!n) return; const k = 'c_' + Date.now().toString(36); S.db.custom.push({ k: k, n: n }); persist(); S.sheet = null; const r = ensureDraft(); setD({ sym: (r.sym || []).filter((x) => x !== 'none').concat([k]) }); },
    logSave() { saveDraft(false); render(true); },
    logCopy() {
      const tmp = JSON.parse(JSON.stringify(S.db)); tmp.days[S.log.d] = clean(ensureDraft());
      copyText(hans(M.dayText(tmp, S.log.d, {}) + '\n（月汐 Moon Diary）'), '已複製（不含私人日記和親密紀錄）');
    },
    logClear() {
      const d = S.log.d;
      S.confirmFn = () => { const before=S.db.days[d]; delete S.db.days[d];
        if (!persist({[d]:''})) { if (before) S.db.days[d]=before; return; }
        S.log.dirty=false; S.log.img=undefined; S.log.draft = null; toast('清除了 ' + M.md(d) + ' 的紀錄'); };
      openSheet({ k: 'confirm', title: '清除這天的紀錄？', body: M.mdz(d) + ' 的身體、心情、睡眠、日記和照片都會刪掉（經期日期不會動）。', ok: '清除', danger: 1 });
    },
    supUse(v) { supStep(v, -1, true); },
    // 用品
    supStep(v) { const a = v.split(':'); supStep(a[0], +a[1]); },
    supNew() { openSheet({ k: 'supEdit', isNew: 1, it: { id: 's' + Date.now().toString(36), kind: 'pad', name: '衛生棉（日用）', n: 10, low: 5, unit: '片', track: true } }); },
    supEdit(v) { const it = S.db.supplies.items.filter((x) => x.id === v)[0]; if (it) openSheet({ k: 'supEdit', it: JSON.parse(JSON.stringify(it)) }); },
    supKind(v) { const o = S.sheet, k = M.SUP_KIND.filter((x) => x[0] === v)[0], old = M.SUP_KIND.filter((x) => x[0] === o.it.kind)[0]; if (!k) return; if (!o.it.name || (old && o.it.name === old[1])) o.it.name = k[1]; o.it.kind = v; o.it.unit = k[2]; renderSheet(); },
    supN(v) { const a = v.split(':'), o = S.sheet, by = o.by || 1; o.it[a[0]] = Math.max(0, Math.min(999, (o.it[a[0]] || 0) + (+a[1]) * by)); renderSheet(); },
    supBy(v) { S.sheet.by = +v; renderSheet(); },
    supSave() { const o = S.sheet, it = o.it; it.name = String(it.name || '').trim().slice(0, 20) || (M.SUP_KIND.filter((x) => x[0] === it.kind)[0] || [0, '用品'])[1]; const L = S.db.supplies.items, i = L.findIndex((x) => x.id === it.id); if (i >= 0) L[i] = it; else L.push(it); persist(); S.sheet = null; toast('已儲存「' + it.name + '」'); render(true); },
    supDel() { const id = S.sheet.it.id, nm = S.sheet.it.name; S.confirmFn = () => { S.db.supplies.items = S.db.supplies.items.filter((x) => x.id !== id); persist(); toast('刪掉了「' + nm + '」'); }; openSheet({ k: 'confirm', title: '刪除「' + nm + '」？', body: '這項用品和它的庫存會刪掉。', ok: '刪除', danger: 1 }); },
    supQuick() { S.db.supplies.quick = S.db.supplies.quick === false; persist(); render(true); },
    shopAdd() { const el = document.getElementById('mshop'), t = el ? String(el.value).trim().slice(0, 40) : ''; if (!t) return; S.db.supplies.shop.push({ id: 'b' + Date.now().toString(36), t: t, done: false }); persist(); render(true); },
    shopTog(v) { const x = S.db.supplies.shop.filter((y) => y.id === v)[0]; if (x) { x.done = !x.done; persist(); render(true); } },
    shopLow() { const sh = S.db.supplies.shop; let n = 0; M.supLow(S.db).forEach((it) => { if (!sh.some((x) => !x.done && x.t === it.name)) { sh.push({ id: 'b' + Date.now().toString(36) + n, t: it.name, done: false }); n++; } }); persist(); toast(n ? '加了 ' + n + ' 項' : '清單裡已經有了'); render(true); },
    shopClr() { S.db.supplies.shop = S.db.supplies.shop.filter((x) => !x.done); persist(); render(true); },
    // AI 角色聯動
    charOn(v) {
      const a = S.db.ai, c = (S.chars || []).filter((x) => x.id === v)[0], cc = a.chars[v], on = !!(cc && cc.f && Object.keys(cc.f).some((k) => cc.f[k]));
      if (on) delete a.chars[v]; else a.chars[v] = { n: c ? c.name : '', f: { status: true }, b: {} };
      a.decided = true; a.mode = 'chosen';
      if (!persist()) {
        if (on) share(); else delete a.chars[v];
        render(true); return;
      }
      render(true);
      toast(on ? (c ? c.name : '角色') + ' 不會再知道你的月汐資訊' : (c ? c.name : '角色') + ' 可以知道你的經期狀態了，其他的可以再勾');
    },
    charF(v) { const a = v.split(':'), cc = S.db.ai.chars[a[0]]; if (!cc) return; cc.f[a[1]] = !cc.f[a[1]]; if (!cc.f[a[1]]) delete cc.f[a[1]]; M.BEHAV.forEach((b) => { if (b[3] === a[1] && !cc.f[a[1]] && cc.b) delete cc.b[b[0]]; }); persist(); render(true); },
    charB(v) { const a = v.split(':'), cc = S.db.ai.chars[a[0]]; if (!cc) return; cc.b = cc.b || {}; cc.b[a[1]] = !cc.b[a[1]]; if (!cc.b[a[1]]) delete cc.b[a[1]]; persist(); render(true); },
    preview(v) {
      share(); openSheet({ k: 'preview', id: v });
      W().api('/api/life/cycle-preview?c=' + encodeURIComponent(v)).then((d) => { if (S.sheet && S.sheet.k === 'preview' && S.sheet.id === v) { S.sheet.data = { ctx: (d && d.ctx) || [], seeds: (d && d.seeds) || [] }; renderSheet(); } })
        .catch(() => { if (S.sheet && S.sheet.k === 'preview' && S.sheet.id === v) { S.sheet.err = '現在讀不到，稍後再試。'; renderSheet(); } });
    },
    legacyPick(v) {
      const a = S.db.ai; a.decided = true; a.asked = true; a.mode = 'chosen';
      const fin = () => { persist(); S.sheet = null; render(true); };
      if (v === 'keep') {
        const doIt = (list) => { list.forEach((c) => { a.chars[c.id] = { n: c.name, f: { status: true }, b: { care: true, remind: true, life: true } }; }); fin(); toast('維持原本：' + list.length + ' 位角色知道你的經期狀態'); };
        if (S.chars && S.chars.length) doIt(S.chars);
        else W().api('/api/characters').then((L) => doIt((L || []).filter((c) => c && c.kind !== 'npc').map((c) => ({ id: String(c.id), name: String(c.name || '') })))).catch(() => doIt([]));
        return;
      }
      a.chars = {}; fin();
      if (v === 'choose') { toast('現在沒有角色知道。挑選想分享的角色吧'); A.me('ai'); } else toast('所有角色都不會知道你的經期資訊');
    },
    // 隱私
    localOnly() {
      const on=M.localOnly(!M.localOnly());
      if (on===null) { toast('隱私偏好無法儲存，請確認空間'); return; }
      toast(on ? '月汐已排除於後續雲端同步' : '月汐將跟隨餘溫的雲端存檔設定'); render(true);
    },
    pinTog() { if (S.db.privacy.pin) { S.confirmFn = () => { const old=S.db.privacy.pin; S.db.privacy.pin = ''; if (!persist()) { S.db.privacy.pin=old; return; } toast('隱私鎖已關閉'); }; openSheet({ k: 'confirm', title: '關閉隱私鎖？', body: '之後打開月汐不用再輸入密碼。', ok: '關閉' }); } else openSheet({ k: 'pin', step: 1, first: '', val: '', err: '' }); },
    pinChange() { openSheet({ k: 'pin', step: 1, first: '', val: '', err: '' }); },
    pinKey(v) {
      const o = S.sheet; if (!o) return;
      if (v === 'del') o.val = o.val.slice(0, -1); else if (o.val.length < 4) o.val += v;
      if (o.val.length === 4) {
        if (o.step === 1) { o.first = o.val; o.val = ''; o.step = 2; o.err = ''; }
        else if (o.val !== o.first) { o.step = 1; o.first = ''; o.val = ''; o.err = '兩次輸入不一樣，再設定一次。'; }
        else { const before={...S.db.privacy}, first = !before.pin;
          S.db.privacy.pin = pinHash(o.val); if (first) S.db.privacy.widget = 'hide';
          if (!persist()) { S.db.privacy=before; o.val=''; renderSheet(); return; }
          S.unlocked = true; S.sheet = null; toast(first ? '隱私鎖已開啟；主畫面小組件也改成不顯示內容' : '密碼已更改'); render(true); return; }
      }
      renderSheet();
    },
    lockKey(v) {
      if (v === 'del') S.lockVal = S.lockVal.slice(0, -1); else if (S.lockVal.length < 4) S.lockVal += v;
      if (S.lockVal.length === 4) {
        if (pinHash(S.lockVal) === S.db.privacy.pin) { S.unlocked = true; S.lockVal = ''; S.lockErr = 0; render(); afterUnlock(); return; }
        S.lockErr++; S.lockVal = '';
      }
      lockEl.innerHTML = vLock();
    },
    widgetPriv(v) { const before=S.db.privacy.widget; S.db.privacy.widget = v === 'hide' ? 'hide' : 'show'; if (!persist()) S.db.privacy.widget=before; render(true); },
    // 資料
    sealJ() {
      if (!window.crypto?.subtle) { toast('此環境不支援加密備份，請使用 HTTPS 或本機安全環境'); return; }
      openSheet({k:'secureBackup'});
    },
    async runBackup(v,btn) {
      const o=S.sheet, guard=epoch;
      if (o?.k!=='secureBackup' || o.busy || locked()) return;
      const pass=document.getElementById('moon-pass'), again=document.getElementById('moon-again');
      const msg=document.getElementById('moon-progress');
      if (!pass.value || (!o.input && Array.from(pass.value).length<10)) { msg.textContent='請確認備份密碼長度'; pass.focus(); return; }
      if (again && again.value!==pass.value) { msg.textContent='兩次密碼不一致'; again.focus(); return; }
      o.busy=true; btn.disabled=true; msg.textContent='處理中…';
      try {
        const data=await cryptBackup(pass.value,o.input);
        if (guard!==epoch || locked() || S.sheet!==o) return;
        pass.value=''; if (again) again.value='';
        if (o.input) confirmImport(data);
        else { download('月汐加密備份-'+S.T+'.json',JSON.stringify(data),'application/json'); closeSheet(); }
      } catch (_) {
        if (S.sheet===o) msg.textContent=o.input ? '無法解密或檔案不完整，請核對備份與密碼。' : '加密失敗，請確認資料完整，並使用支援 Web Crypto 的瀏覽器。';
      } finally { o.busy=false; btn.disabled=false; }
    },
    exportJ() {
      try { download('月汐備份-'+S.T+'.json',JSON.stringify(M.backup(S.db)),'application/json'); }
      catch (e) { toast(e.message || '備份失敗，請稍後重試'); }
    },
    exportBak() { try { download('月汐-升級前的資料.json', localStorage.getItem(M.BAK) || '{}', 'application/json'); } catch (e) { /* 略過 */ } },
    legacyImport() { legacyCheck(true); },
    clearAll() {
      S.confirmFn = () => {
        const previous=S.db, next=M.blank(), keys=[];
        next.setup=1; next.imported=previous.imported; next.ai.decided=true; next.ai.checked=true;
        S.db=next;
        if (!persist({},true)) { S.db=previous; return; }
        resetRecords(next); S.unlocked=false;
        try {
          for (let i=0;i<localStorage.length;i++) {
            const k=localStorage.key(i);
            if (k===M.BAK || k?.startsWith(M.IMG)) keys.push(k);
          }
          keys.forEach(k=>localStorage.removeItem(k));
        } catch (_) { toast('已清除紀錄，但無法確認舊照片與備份已移除'); return; }
        toast('月汐的資料都清除了');
      };
      openSheet({ k: 'confirm', title: '清除月汐的所有資料？', body: '經期、每天的紀錄、日記照片、用品、AI 角色聯動和設定都會從這台裝置刪掉，不能復原。建議先「匯出月汐備份」。其他 App 的資料不受影響。', ok: '全部清除', danger: 1 });
    },
    confirmOk() { const f = S.confirmFn; S.confirmFn = null; S.sheet = null; if (f) f(); render(true); },
    sheetClose() { closeSheet(); },
    // 分析
    tbl(v) { S.ana.tbl[v] = !S.ana.tbl[v]; render(true); },
    pick(v) { const a = v.split(':'); S.ana.pick[a[0]] = S.ana.pick[a[0]] === +a[1] ? undefined : +a[1]; render(true); },
    anaYear(v) { S.ana.year = +v; render(true); },
    anaDiary() { S.ana.diary = !S.ana.diary; render(true); },
    print() {
      const el = document.getElementById('mprint'); if (!el) return;
      el.innerHTML = reportHTML();
      try { window.print(); } catch (e) { toast('這裡不能直接列印，可以改用「下載摘要檔」，用瀏覽器打開再列印。'); }
    },
    csv() { download('月汐紀錄-' + S.T + '.csv', csvText(), 'text/csv;charset=utf-8'); },
    htmlx() { download('月汐就醫摘要-' + S.T + '.html', '<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>月汐 · 就醫用摘要</title><style>body{font:14px/1.6 -apple-system,"PingFang TC","Noto Sans TC",sans-serif;color:#111;max-width:860px;margin:24px auto;padding:0 16px}h1{font-size:22px}h2{font-size:16px;border-bottom:1px solid #999;padding-bottom:2px;margin-top:20px}table{width:100%;border-collapse:collapse;font-size:13px}th,td{border:1px solid #bbb;padding:4px 6px;text-align:left;vertical-align:top}th{background:#eee}.note{font-size:12px;color:#444}</style></head><body>' + reportHTML() + '</body></html>', 'text/html;charset=utf-8'); },
    shareTxt() {
      const t = summaryText();
      if (navigator.share) navigator.share({ title: '月汐 · 經期與健康紀錄摘要', text: t }).catch(() => {});
      else copyText(t, '摘要已複製，可以貼到想分享的地方');
    },
    summary() { summarize(); },
    // 小助手
    assist() { openSheet({ k: 'assist' }); if (S.model === null) checkModel(); },
    askQ(v) { ask(v); },
    askSend() { const el = sheetEl.querySelector('[data-f="askIn"]'); ask(el ? el.value : ''); },
    // 初次設定
    obN(v) { const a = v.split(':'), o = S.sheet, k = a[0], lo = k === 'per' ? 2 : 21, hi = k === 'per' ? 10 : 45; if (o[k + 'Unk']) { o[k + 'Unk'] = false; } else o[k] = Math.max(lo, Math.min(hi, o[k] + (+a[1]))); renderSheet(); },
    obUnk(v) { const o = S.sheet; o[v + 'Unk'] = !o[v + 'Unk']; if (v === 'last' && o.lastUnk) o.last = ''; renderSheet(); },
    obDone() {
      const o = S.sheet, c = S.db.cfg, T = S.T;
      c.periodLen = o.perUnk ? 0 : o.per; c.cycleLen = o.cycUnk ? 0 : o.cyc;
      if (!o.lastUnk && M.isISO(o.last) && o.last <= T && !perOf(o.last)) {
        const age = M.diff(o.last, T) + 1, per = c.periodLen || 0;
        let e = null; if (per && age > per) e = M.add(o.last, per - 1); else if (!per && age > 7) e = M.add(o.last, 4);
        S.db.periods.push({ s: o.last, e: e }); sortP();
      }
      S.db.setup = 1; persist(); S.sheet = S.queue.shift() || null; render(true);
      toast('設定好了。之後每次經期來，按首頁的「今天經期來了」就好');
    }
  };
  function supStep(id, d, fromLog) {
    const it = S.db.supplies.items.filter((x) => x.id === id)[0]; if (!it) return;
    if (d < 0 && it.n <= 0) { toast('「' + it.name + '」已經是 0 了'); return; }
    it.n = Math.max(0, it.n + d);
    if (d < 0) { S.db.supplies.log.push({ d: fromLog ? S.log.d : S.T, id: id, n: -d }); if (S.db.supplies.log.length > 400) S.db.supplies.log = S.db.supplies.log.slice(-400); }
    persist();
    if (fromLog || it.n <= (it.low || 0)) toast(it.name + ' 剩 ' + it.n + ' ' + (it.unit || '個') + (it.n <= (it.low || 0) && it.low ? '，記得補貨' : ''));
    render(true);
  }
  function copyText(t, ok) {
    const done = () => toast(ok);
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(t).then(done, fb); return; } } catch (e) { /* 改用下面的方法 */ }
    fb();
    function fb() { try { const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); done(); } catch (e) { toast('不能複製，請手動選取'); } }
  }
  // ---------- 欄位 ----------
  function slideVal(k, el) {
    const v = Math.max(0, Math.min(10, Math.round(+el.value))), labels = k === 'pain' ? M.PAIN_T : STRESS_T;
    ensureDraft()[k] = v; S.log.dirty = true;
    const b = document.getElementById('mv-' + k), l = document.getElementById('ml-' + k);
    if (b) b.textContent = v; if (l) l.textContent = '/ 10 · ' + labels[v];
    el.style.setProperty('--p', (v * 10) + '%'); el.classList.remove('unset'); el.setAttribute('aria-valuetext', v + ' 分，' + labels[v]);
    markDirty();
  }
  const F = {
    pain(v, el, t) { slideVal('pain', el); if (t === 'change') render(true); },
    stress(v, el, t) { slideVal('stress', el); if (t === 'change') render(true); },
    note(v, el, t) { if (t !== 'input') return; ensureDraft().note = String(v).slice(0, 1000); markDirty(); },
    bed(v, el, t) { if (t === 'change') setD({ bed: /^\d\d:\d\d$/.test(v) ? v : null }); },
    wake(v, el, t) { if (t === 'change') setD({ wake: /^\d\d:\d\d$/.test(v) ? v : null }); },
    w(v, el, t) { if (t !== 'change') return; const n = parseFloat(v); setD({ w: n > 0 ? +(S.db.cfg.unit === 'jin' ? n / 2 : n).toFixed(2) : null }); },
    t(v, el, t) { if (t !== 'change') return; const n = parseFloat(v); setD({ t: n >= 34 && n <= 42 ? +n.toFixed(2) : null }); },
    logDate(v, el, t) { if (t === 'change' && M.isISO(v)) A.logDate(v > S.T ? S.T : v); },
    photo(v, el, t) {
      if (t !== 'change') return; const f = el.files && el.files[0]; if (!f) return;
      if (!/^image\/(jpeg|png|webp|gif|avif)$/i.test(f.type) || f.size>20*1024*1024) { toast('請選擇 20 MB 內的照片'); return; }
      const seq=++photoSeq, day=S.log.d, im=new Image(), url=URL.createObjectURL(f);
      im.decoding='async';
      im.onload=()=>{
        try {
          if (seq!==photoSeq || locked() || S.log.d!==day || S.tab!=='log') return;
          const k=Math.min(1,900/Math.max(im.naturalWidth,im.naturalHeight)), c=document.createElement('canvas');
          c.width=Math.max(1,Math.round(im.naturalWidth*k)); c.height=Math.max(1,Math.round(im.naturalHeight*k));
          c.getContext('2d').drawImage(im,0,0,c.width,c.height);
          ensureDraft().img=1; S.log.img=c.toDataURL('image/jpeg',0.82); markDirty(); render(true);
        } catch (_) { toast('照片無法縮放，請試試另一張'); }
        finally { URL.revokeObjectURL(url); }
      };
      im.onerror=()=>{ URL.revokeObjectURL(url); if (seq===photoSeq && !locked()) toast('這張照片讀不出來'); };
      im.src=url; el.value='';
    },
    pS(v) { if (S.sheet) S.sheet.s = v; }, pE(v) { if (S.sheet) S.sheet.e = v; },
    supName(v) { if (S.sheet && S.sheet.it) S.sheet.it.name = v; },
    symName(v) { if (S.sheet) S.sheet.v = v; },
    askIn(v) { S._askDraft = v; },
    shopIn() {},
    logAt(v, el, t) { if (t === 'change' && /^\d\d:\d\d$/.test(v)) { S.db.cfg.remind.logAt = v; persist(); } },
    obLast(v, el, t) { if (S.sheet) { S.sheet.last = M.isISO(v) && v <= S.T ? v : ''; } },
    importJ(v, el, t) {
      if (t !== 'change') return; const f = el.files && el.files[0]; if (!f) return;
      el.value='';
      if (f.size>32*1024*1024) { toast('備份超過 32 MB，請先核對檔案'); return; }
      if (reader?.readyState===1) reader.abort();
      const fr=reader=new FileReader(), guard=epoch;
      fr.onload=()=>{
        if (guard!==epoch || locked() || reader!==fr || S.tab!=='me' || S.me!=='data') return;
        try {
          const o=JSON.parse(String(fr.result||''));
          if (o?.app===backupType) {
            if (!window.crypto?.subtle) { toast('請在支援 Web Crypto 的安全環境解密'); return; }
            openSheet({k:'secureBackup',input:o});
          } else confirmImport(o);
        } catch (_) { toast('無法驗證備份資料、日期或照片。未更改任何紀錄。'); }
        finally { reader=null; }
      };
      fr.onerror=()=>{ if (reader===fr) { reader=null; toast('無法讀取檔案'); } };
      fr.readAsText(f);
    }
  };

  // ---------- 舊版「經期照顧」：匯入與第一次的詢問 ----------
  function legacyCheck(manual) {
    if (!live()) return;
    const guard=epoch;
    W().api('/api/life/period').then((r) => {
      if (guard!==epoch || locked()) return;
      const logs = (r && Array.isArray(r.logs) ? r.logs : []).filter((l) => l && M.isISO(l.start));
      const db = S.db, imp = db.imported.legacy = db.imported.legacy || []; let n = 0;
      logs.forEach((l) => {
        if (imp.indexOf(l.id) >= 0) return;
        imp.push(l.id);
        if (db.periods.some((p) => Math.abs(M.diff(p.s, l.start)) <= 3)) return;
        db.periods.push({ s: l.start, e: M.isISO(l.end) && l.end >= l.start ? l.end : null, src: 'legacy' }); n++;
      });
      if (n) sortP();
      S.legacyN = imp.length;
      const first = !db.ai.decided && !db.ai.checked;
      if (first) { db.ai.checked = true; if (logs.length) db.ai.mode = 'legacy'; }
      persist();
      if (n) toast('從舊版「經期照顧」匯入了 ' + n + ' 次經期'); else if (manual) toast(logs.length ? '舊版的紀錄都已經在月汐裡了' : '沒有找到舊版的經期紀錄');
      if (first && logs.length && !db.ai.asked) { if (S.sheet) S.queue.push({ k: 'legacy' }); else S.sheet = { k: 'legacy' }; }
      render(true);
    }).catch(() => { if (manual) toast('現在讀不到舊版的紀錄，稍後再試'); });
  }
  function afterUnlock() {
    if (!S.db.setup && !S.db.periods.length && !S.sheet) openSheet({ k: 'first', last: '', lastUnk: false, per: 5, perUnk: true, cyc: 28, cycUnk: true });
    legacyCheck(false);
    hashRoute();
  }
  function hashRoute() {
    if (locked()) return;
    const h = String(location.hash || '').replace('#', '');
    if (!h) return;
    if (h === 'log') A.logToday(); else if (h === 'cal') go('cal'); else if (h === 'ana') go('ana'); else if (h === 'assist') A.assist(); else if (h === 'supplies' || h === 'ai' || h === 'theme' || h === 'privacy') A.me(h);
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* 略過 */ }
  }

  // ---------- 開始 ----------
  function boot() {
    root = document.getElementById('moon'); if (!root) return;
    view = root.querySelector('.m-view'); nav = root.querySelector('.m-nav'); sheetEl = document.getElementById('msheet'); toastEl = document.getElementById('mtoast'); lockEl = document.getElementById('mlock');
    root.addEventListener('click', (e) => {
      const el = e.target.closest && e.target.closest('[data-a]');
      if (!el || !root.contains(el) || el.disabled || reloading || (locked() && !['lockKey','leave'].includes(el.getAttribute('data-a')))) return;
      const fn = A[el.getAttribute('data-a')];
      if (fn) { e.preventDefault(); fn(el.getAttribute('data-v') || '', el, e); }
    });
    const onF = (t) => (e) => { const el = e.target; if (!el || !el.getAttribute) return; const k = el.getAttribute('data-f'); if (k && F[k]) F[k](el.value, el, t); };
    root.addEventListener('input', onF('input'));
    root.addEventListener('change', onF('change'));
    root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && S.sheet && S.sheet.k !== 'first') { e.preventDefault(); closeSheet(); }
      if (e.key === 'Enter' && !e.shiftKey && e.target && e.target.getAttribute && e.target.getAttribute('data-f') === 'askIn') { e.preventDefault(); ask(e.target.value); }
      if (e.key === 'Enter' && e.target && e.target.id === 'mshop') { e.preventDefault(); A.shopAdd(); }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState==='visible') {
        const t=M.today(); if (t!==S.T) { S.T=t; S.st=null; render(true); }
      } else privatePause();
    });
    W()?.onOwnerChange?.(accountChanged);
    document.addEventListener('wos:hidden',privatePause);
    window.addEventListener('pagehide',privatePause);
    window.addEventListener('wos:discard',privatePause);
    window.addEventListener('hashchange', hashRoute);
    window.addEventListener('storage', (e) => { if (e.key === 'warmth.ui.tone' && !S.db.cfg.theme) setTimeout(() => render(true), 60); });
    try { new MutationObserver(() => { if (!S.db.cfg.theme) render(true); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-wos-tone'] }); } catch (e) { /* 略過 */ }
    if (M.readable()) share(); else toast('本機資料暫時無法讀取，已阻止覆寫');
    render();
    if (!(S.db.privacy.pin && !S.unlocked)) afterUnlock();
  }
  window.MoonApp = { S: S, A: A, render: render, st: st, reportHTML: reportHTML, csvText: csvText, summaryText: summaryText, localSummary: localSummary };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
