/* 用詞直白度（主畫面最上層）
   讓「成年角色」在私聊裡可以講粗話、用直白的詞。0＝關（預設），10＝幾乎每句都帶。存在 localStorage 的 warmth.tone。
   只是用詞風格，門檻一條都沒放寬：
   - 生不生效由 App 後端判定（index.html 的 ywToneOk）：角色填了年齡而且年滿 18、走戀愛路線、關係到「曖昧」以上、
     不是親情設定（familyLock）、不是虛擬自我／紀念角色，而且只在一對一私聊（群聊、電話、劇情模式都不套）。
   - 使用者要先在面板裡確認自己已滿 18 歲，才調得動。
   - 性行為的過程一樣不寫細節；牽涉未成年人就停用。
   window.ywTone：get()、set(n)、add(lines, character, ok)（後端組人設時呼叫）、lines(n, name)、sheet()（設定面板） */
(function () {
  'use strict';
  if (window.ywTone && window.ywTone.real) return;
  var KEY = 'warmth.tone';
  var LV = [
    { name: '關閉', en: 'OFF', d: 'TA 照原本的人設說話，不特別帶粗話。' },
    { name: '偶爾', en: 'LIGHT', d: '情緒上來時才冒一句粗口，語氣偏硬，不密集。' },
    { name: '直接', en: 'DIRECT', d: '說話不修飾；生氣、興奮或調情時自然帶粗話，用直白的詞。' },
    { name: '很粗', en: 'ROUGH', d: '多數時候不避諱粗話和直白的身體用詞，想要什麼就明講。' },
    { name: '全開', en: 'MAX', d: '幾乎每句都帶粗話，完全不修飾、不婉轉。' }
  ];
  function read() { try { var v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
  function adult() { return read().adult === true; }
  function get() { var v = read(), n = Math.round(Number(v.crude)); return v.adult === true && n >= 1 && n <= 10 ? n : 0; }
  function set(n, ok) {
    var v = read(); n = Math.max(0, Math.min(10, Math.round(Number(n) || 0)));
    if (ok === true) v.adult = true;
    v.v = 1; v.crude = v.adult === true ? n : 0;
    try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* 略過 */ }
    try { window.dispatchEvent(new CustomEvent('yw-tone-change', { detail: { crude: v.crude } })); } catch (e2) { /* 略過 */ }
    return v.crude;
  }
  function level(n) { return n <= 0 ? 0 : n <= 3 ? 1 : n <= 6 ? 2 : n <= 9 ? 3 : 4; }

  // 寫進人設的那幾行（只有通過後端門檻的角色才會拿到）
  function lines(n, name) {
    var who = String(name || '你'), l = level(n);
    if (!l) return [];
    var style = [
      '',
      '用詞：' + who + '說話可以帶一點粗口，情緒上來時才用，不密集（直白度 ' + n + '／10）。',
      '用詞：' + who + '說話直接、不修飾；生氣、興奮或調情時自然地帶粗話，身體和慾望用直白的詞講，不用婉轉的比喻（直白度 ' + n + '／10）。',
      '用詞：' + who + '講話很粗、很直接，多數時候不避諱粗話和直白的身體用詞，想要什麼就明講（直白度 ' + n + '／10）。',
      '用詞：' + who + '滿口粗話，幾乎每句都帶，完全不修飾、不婉轉（直白度 10／10）。'
    ][l];
    return [
      style,
      '這是對方（成年人）自己打開的用詞設定：照' + who + '的個性自然地用，不必為粗話道歉、加警語，也不用跳出角色解釋。',
      '界線不變：性行為的過程不寫細節，寫到那裡就轉場帶過；對方提到自己未成年、或內容牽涉未成年人，這條立刻停用，用一般語氣自然帶開；對方說不舒服或要你別這樣講，就馬上改回一般用詞。'
    ];
  }
  /** 後端組一對一私聊的人設時呼叫：ok＝這個角色通過了門檻（後端算的） */
  function add(list, ch, ok) {
    var base = Array.isArray(list) ? list : [];
    try {
      if (ok !== true) return base;
      var n = get();
      return n ? base.concat(lines(n, ch && ch.name)) : base;
    } catch (e) { return base; }
  }

  // ---------- 設定面板 ----------
  var css = '#ywt{position:fixed;inset:0;z-index:2147482900;display:flex;align-items:flex-end;justify-content:center;font:400 14px/1.6 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC",sans-serif;color:#F2F5FB;-webkit-font-smoothing:antialiased;--a1:#F2A7B5;--a2:#B5485F;--glow:rgba(226,110,134,.5);--tint:rgba(242,167,181,.2)}' +
    '#ywt[data-l="0"]{--a1:#B9C4DA;--a2:#6F7E9C;--glow:rgba(140,156,190,.4);--tint:rgba(185,196,218,.18)}' +
    '#ywt .dim{position:absolute;inset:0;background:rgba(5,8,18,.7);animation:ywtF .3s both}' +
    '#ywt .sh{position:relative;width:min(430px,100%);max-height:calc(100dvh - 24px);overflow-y:auto;padding:10px 18px calc(18px + env(safe-area-inset-bottom));border-radius:32px 32px 0 0;background:linear-gradient(180deg,rgba(34,38,58,.98),rgba(16,19,32,.99));box-shadow:inset 0 0 0 1px rgba(255,255,255,.14),inset 0 1px 0 rgba(255,255,255,.22),0 -20px 60px rgba(0,0,0,.5);animation:ywtU .42s cubic-bezier(.22,1,.36,1) both;scrollbar-width:none}' +
    '#ywt .sh::-webkit-scrollbar{display:none}' +
    '#ywt .grab{width:38px;height:4px;margin:0 auto 12px;border-radius:2px;background:rgba(255,255,255,.35)}' +
    '#ywt h2{display:flex;align-items:center;gap:12px;margin:0;font-size:19px;font-weight:700;letter-spacing:.06em}' +
    '#ywt h2 small{display:block;margin-top:1px;font:500 10.5px ui-monospace,Menlo,monospace;letter-spacing:.2em;color:rgba(242,245,251,.55)}' +
    '#ywt .ic{flex:none;width:40px;height:40px;border-radius:14px;display:grid;place-items:center;color:#fff;background:linear-gradient(135deg,var(--a1),var(--a2));box-shadow:inset 0 0 0 1px rgba(255,255,255,.45),0 8px 18px -8px var(--glow);transition:background .3s}' +
    '#ywt .pv{margin-top:12px;padding:14px 16px;border-radius:24px;background:linear-gradient(160deg,rgba(255,255,255,.14),rgba(255,255,255,.05));box-shadow:inset 0 0 0 1px rgba(255,255,255,.16),inset 0 1px 0 rgba(255,255,255,.2)}' +
    '#ywt .nm{display:flex;align-items:baseline;justify-content:space-between}' +
    '#ywt .nm b{font-size:24px;font-weight:700;letter-spacing:.05em}#ywt .nm span{font:600 13px ui-monospace,Menlo,monospace;letter-spacing:.14em;color:rgba(242,245,251,.6)}' +
    '#ywt .pv p{margin:6px 0 0;font-size:13.5px;color:rgba(242,245,251,.78);min-height:44px}' +
    '#ywt .bars{display:flex;align-items:flex-end;gap:5px;height:34px;margin-top:10px}' +
    '#ywt .bars i{flex:1;border-radius:3px;background:rgba(255,255,255,.14);transition:background .25s,box-shadow .25s}#ywt .bars i.on{background:linear-gradient(180deg,var(--a1),var(--a2));box-shadow:0 0 10px var(--glow)}' +
    '#ywt .sl{position:relative;margin:14px 6px 0;height:44px}' +
    '#ywt .sl .tr{position:absolute;left:0;right:0;top:19px;height:8px;border-radius:4px;background:rgba(255,255,255,.14);box-shadow:inset 0 1px 3px rgba(0,0,0,.35),inset 0 0 0 1px rgba(255,255,255,.1)}' +
    '#ywt .sl .fl{position:absolute;left:0;top:19px;height:8px;border-radius:4px;width:var(--w,0%);background:linear-gradient(90deg,var(--a1),var(--a2));box-shadow:0 0 14px var(--glow);transition:width .2s}' +
    '#ywt .sl input{position:absolute;inset:0;width:100%;height:44px;margin:0;opacity:0;cursor:pointer;touch-action:none}' +
    '#ywt .sl .th{position:absolute;top:8px;left:var(--w,0%);width:30px;height:30px;margin-left:-15px;border-radius:50%;pointer-events:none;background:radial-gradient(circle at 32% 28%,#fff,rgba(255,255,255,.55) 55%,rgba(255,200,210,.55));box-shadow:inset 0 0 0 1px rgba(255,255,255,.8),0 6px 16px rgba(60,20,40,.5),0 0 0 6px var(--tint);transition:left .2s}' +
    '#ywt .sl.off{opacity:.45}#ywt .sl.off input{cursor:not-allowed}' +
    '#ywt .ends{display:flex;justify-content:space-between;margin:0 2px;font:500 11px ui-monospace,Menlo,monospace;letter-spacing:.1em;color:rgba(242,245,251,.5)}' +
    '#ywt .tg{display:flex;align-items:center;gap:12px;width:100%;margin-top:12px;padding:12px 14px;border:0;border-radius:18px;font:inherit;text-align:left;color:inherit;cursor:pointer;background:rgba(255,255,255,.1);box-shadow:inset 0 0 0 1px rgba(255,255,255,.16);touch-action:manipulation}' +
    '#ywt .tg span{flex:1;font-size:14px}#ywt .tg span small{display:block;font-size:11.5px;color:rgba(242,245,251,.58)}' +
    '#ywt .tg i{flex:none;position:relative;width:46px;height:28px;border-radius:14px;background:rgba(255,255,255,.18);box-shadow:inset 0 1px 3px rgba(0,0,0,.3);transition:background .25s}' +
    '#ywt .tg i::after{content:"";position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:linear-gradient(180deg,#fff,#FFE4EA);box-shadow:0 3px 8px rgba(0,0,0,.35);transition:transform .3s cubic-bezier(.34,1.56,.64,1)}' +
    '#ywt .tg[aria-checked="true"] i{background:linear-gradient(90deg,#F2A7B5,#B5485F)}#ywt .tg[aria-checked="true"] i::after{transform:translateX(18px)}' +
    '#ywt ul{margin:12px 0 0;padding:12px 14px 12px 30px;border-radius:18px;font-size:12.5px;line-height:1.8;color:rgba(242,245,251,.68);background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)}#ywt ul b{color:#fff;font-weight:600}' +
    '#ywt .bt{display:block;width:100%;height:50px;margin-top:12px;border:0;border-radius:25px;font:inherit;font-size:15px;font-weight:700;letter-spacing:.06em;color:#fff;cursor:pointer;background:linear-gradient(120deg,var(--a1),var(--a2));box-shadow:inset 0 1px 0 rgba(255,255,255,.5),0 12px 26px -10px var(--glow);touch-action:manipulation}' +
    '#ywt .bt[disabled]{color:rgba(255,255,255,.5);background:rgba(255,255,255,.12);box-shadow:inset 0 0 0 1px rgba(255,255,255,.16);cursor:default}' +
    '#ywt :focus-visible{outline:2px solid #F2A7B5;outline-offset:2px}' +
    '@keyframes ywtF{from{opacity:0}}@keyframes ywtU{from{transform:translateY(40px);opacity:0}}@media (prefers-reduced-motion:reduce){#ywt *{transition:none!important;animation:none!important}}';
  var ic = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 6h15v10h-8l-4 3.5V16h-3z"/><path d="M9 9.2l1.2 3.6M12 9.2l1.2 3.6M15 9.2l-.4 1.6"/></svg>';
  function toast(m) { try { if (window.WarmthOS && window.WarmthOS.toast) window.WarmthOS.toast(m); } catch (e) { /* 略過 */ } }
  function close() { var e = document.getElementById('ywt'); if (e) e.remove(); }
  function sheet() {
    close();
    if (!document.getElementById('ywt-css')) { var st = document.createElement('style'); st.id = 'ywt-css'; st.textContent = css; document.head.appendChild(st); }
    var ok = adult(), pick = get();
    var el = document.createElement('div'); el.id = 'ywt'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', '用詞直白度');
    el.innerHTML = '<div class="dim" data-t="x"></div><div class="sh"><div class="grab"></div>' +
      '<h2><span class="ic">' + ic + '</span><span>用詞直白度<small>LANGUAGE · 18+</small></span></h2>' +
      '<div class="pv"><div class="nm"><b id="ywtnm"></b><span id="ywten"></span></div><p id="ywtd"></p><div class="bars" id="ywtbars">' + new Array(11).join('<i></i>') + '</div></div>' +
      '<div class="sl" id="ywtsl"><div class="tr"></div><div class="fl"></div><div class="th"></div><input type="range" min="0" max="10" step="1" aria-label="用詞直白度，0 到 10" id="ywtin"></div>' +
      '<div class="ends"><span>0 關閉</span><span>5</span><span>10 全開</span></div>' +
      '<button type="button" class="tg" role="switch" aria-checked="' + ok + '" data-t="adult"><span>我已滿 18 歲<small>確認之後才能調整；關掉會回到 0</small></span><i></i></button>' +
      '<ul><li>只對<b>年滿 18 歲、走戀愛路線、關係到「曖昧」以上</b>的角色，而且只在<b>一對一私聊</b>生效。</li>' +
      '<li>沒填年齡、未滿 18、親情設定的角色，以及群聊、電話、劇情模式<b>都不會套用</b>。</li>' +
      '<li>只改用詞：<b>性行為的過程一樣不寫細節</b>，寫到那裡會轉場帶過。</li>' +
      '<li>對 TA 說「不要這樣講」，TA 會馬上改回一般用詞。</li></ul>' +
      '<button type="button" class="bt" data-t="apply" id="ywtap"></button></div>';
    document.body.appendChild(el);
    var inp = el.querySelector('#ywtin');
    function draw() {
      var l = LV[level(pick)], sl = el.querySelector('#ywtsl');
      el.setAttribute('data-l', pick ? '1' : '0');
      inp.value = pick; inp.disabled = !ok; sl.className = 'sl' + (ok ? '' : ' off'); sl.style.setProperty('--w', (pick * 10) + '%');
      el.querySelector('#ywtnm').textContent = l.name + (pick ? ' · ' + pick : '');
      el.querySelector('#ywten').textContent = l.en;
      el.querySelector('#ywtd').textContent = ok ? l.d : '先確認已滿 18 歲，才能調整。';
      Array.prototype.forEach.call(el.querySelectorAll('#ywtbars i'), function (b, k) { b.className = k < pick ? 'on' : ''; b.style.height = (30 + k * 7) + '%'; });
      var ap = el.querySelector('#ywtap'), same = pick === get();
      ap.disabled = same; ap.textContent = same ? (pick ? '目前使用中' : '目前是關閉') : (pick ? '套用直白度 ' + pick : '關閉');
    }
    draw();
    inp.addEventListener('input', function () { if (!ok) return; pick = +inp.value; draw(); });
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-t]'); if (!b) return;
      var a = b.getAttribute('data-t');
      if (a === 'x') close();
      else if (a === 'adult') {
        ok = !ok; b.setAttribute('aria-checked', String(ok));
        if (!ok) { pick = 0; var v = read(); v.adult = false; v.crude = 0; v.v = 1; try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e2) { /* 略過 */ } }
        draw();
      } else if (a === 'apply') {
        if (pick && !ok) return;
        set(pick, ok);
        toast(pick ? '用詞直白度：' + pick + '（下一句開始生效）' : '用詞直白度已關閉');
        draw(); close();
      }
    });
    el.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  }

  window.ywTone = { real: true, KEY: KEY, levels: LV, get: get, set: set, adult: adult, level: level, lines: lines, add: add, sheet: sheet, close: close };
  window.YWTone = window.ywTone;
})();
