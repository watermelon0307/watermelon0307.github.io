/* 18+ 模式（主畫面最上層）
   打開之後，「成年、走戀愛路線」的角色在私聊、電話、劇情模式裡可以講粗話、用直白的詞，性愛場景可以露骨、完整地描寫。
   預設關閉；一打開直白度就是 10、露骨描寫也開著，兩個都可以再自己調。存在 localStorage 的 warmth.tone。
   直白度是「上限」不是「指定」：罵不罵、罵多少照角色自己的個性；人設寫了不罵髒話的角色（像 Load）一律不帶粗話。
   哪個角色適用由 App 後端判定（index.html 的 ywToneOk），這裡改不了：
   - 角色填了年齡而且年滿 18、走戀愛路線、不是親情設定（familyLock）、不是虛擬自我／紀念角色；
   - 群聊不套用（群裡可能有不適用的成員）。
   - 寫進人設的最後一行固定是界線：只限成年人之間，牽涉未成年人就不寫任何親密或性內容。
   window.ywTone：on()、get()、cleanChar(ch)、explicit()、set(n)、turn(on)、add(lines, character, ok, scene)（後端組人設時呼叫）、lines(n, name, explicit)、sheet()（設定面板） */
(function () {
  'use strict';
  if (window.ywTone && window.ywTone.real) return;
  var KEY = 'warmth.tone';
  var LV = [
    { name: '不帶粗話', en: 'CLEAN', d: 'TA 照原本的人設說話，不特別帶粗話。' },
    { name: '偶爾', en: 'LIGHT', d: '最多情緒上來時冒一句粗口。斯文、溫柔的角色照樣不罵。' },
    { name: '直接', en: 'DIRECT', d: '本來就直來直往的角色可以自然帶粗話；溫柔有禮的角色還是照原本的樣子。' },
    { name: '很粗', en: 'ROUGH', d: '個性粗獷的角色可以不避諱粗話；不會罵人的角色不會因此變粗。' },
    { name: '全開', en: 'MAX', d: '不設上限：本來就滿口粗話的角色才會這樣講，其他人照個性來。' }
  ];
  function read() { try { var v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
  function write(v) {
    v.v = 2;
    try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* 略過 */ }
    try { window.dispatchEvent(new CustomEvent('yw-tone-change', { detail: { on: v.adult === true, crude: v.crude, explicit: v.explicit === true } })); } catch (e2) { /* 略過 */ }
  }
  function on() { return read().adult === true; }
  function get() { var v = read(), n = Math.round(Number(v.crude)); return v.adult === true && n >= 0 && n <= 10 ? n : 0; }
  // 上架商店的 App 版（YWNative.storeBuild）：露骨的性描寫一律關閉、打不開（Apple 1.1.4、Google Play 性內容政策）。
  // 只會比網站版更嚴，不會放寬任何年齡或角色門檻。
  function store() { try { var N = (window.top && window.top.YWNative) || window.YWNative; return !!(N && N.storeBuild); } catch (e) { return false; } }
  function explicit() { var v = read(); return !store() && v.adult === true && v.explicit !== false; }
  /** 開關 18+ 模式：打開＝確認已滿 18 歲，直白度直接到 10、親密場景完整描寫開著 */
  function turn(yes) {
    var v = read();
    if (yes) { v.adult = true; v.crude = 10; v.explicit = true; } else { v.adult = false; v.crude = 0; v.explicit = false; }
    write(v);
  }
  function set(n) { var v = read(); if (v.adult !== true) return 0; v.crude = Math.max(0, Math.min(10, Math.round(Number(n) || 0))); write(v); return v.crude; }
  function setExplicit(yes) { var v = read(); if (v.adult !== true || store()) return false; v.explicit = !!yes; write(v); return v.explicit; }
  function level(n) { return n <= 0 ? 0 : n <= 3 ? 1 : n <= 6 ? 2 : n <= 9 ? 3 : 4; }

  // 寫進人設的那幾行（只有通過後端門檻的角色才會拿到）
  // 人設寫明「不罵髒話／不說粗話」的角色：粗話一律不加（照角色走，不照開關）
  var CLEAN_RE = /不罵髒話|不說髒話|不講髒話|不說粗話|不講粗話|不爆粗|從不罵人|不罵人|不說粗口|不帶粗話|說話有禮|斯文有禮/;
  function cleanChar(ch) {
    try {
      if (!ch) return false;
      if (ch.id === 'official_load') return true;
      var d = ch.data || {}, sp = d.speech || {};
      var t = [d.persona, d.personality && typeof d.personality === 'string' ? d.personality : '', sp.notes, d.systemExtra, (d.neverDo || []).join ? (d.neverDo || []).join('；') : d.neverDo].join('\n');
      return CLEAN_RE.test(t);
    } catch (e) { return false; }
  }
  function lines(n, name, exp, clean) {
    var who = String(name || '你'), l = clean ? 0 : level(n), out = [];
    var own = '照' + who + '自己的個性決定：本來溫柔、斯文、有禮或不習慣罵人的話，就不罵，也不要為了這個模式硬加；本來就直來直往、脾氣衝的才自然帶出來。';
    if (clean) out.push('用詞：' + who + '的人設是不罵髒話的人，18+ 模式也一樣：不說粗話、不罵人，照原本的口吻說話。');
    else if (l) out.push([
      '',
      '用詞：粗話的上限是「偶爾一句」（直白度 ' + n + '／10）。' + own,
      '用詞：粗話的上限是「說話直接、生氣或調情時可以帶粗話，身體和慾望可以用直白的詞」（直白度 ' + n + '／10）。' + own,
      '用詞：粗話的上限是「不避諱粗話和直白的身體用詞」（直白度 ' + n + '／10）。' + own,
      '用詞：粗話不設上限（直白度 10／10）。' + own + '只有本來就滿口粗話的角色才會句句都帶。'
    ][l]);
    out.push(exp
      ? '親密場景：你們之間的性愛場景可以露骨、完整地寫出來——動作、身體、感受和對白都直接寫，不必含蓄，也不必轉場帶過。會不會走到那一步，照你們現在的關係和' + who + '的個性自然發展，不硬來；對方說停、說不舒服，就立刻停下來。'
      : '親密場景：性行為的過程不寫細節，寫到那裡就轉場帶過。');
    out.push('這是對方（成年人）自己打開的 18+ 模式：照' + who + '的個性自然地來，不必為用詞或內容道歉、加警語，也不用跳出角色解釋；對方要你別這樣講，就馬上改回一般用詞。');
    out.push('界線不變：只限成年人之間。對方提到自己未成年，或任何人被設定、扮演成未成年，就不寫任何親密或性內容，改用一般語氣自然帶開。');
    return out;
  }
  /** 後端組人設時呼叫（私聊、電話、劇情模式）：ok＝這個角色通過了門檻（後端算的） */
  function add(list, ch, ok) {
    var base = Array.isArray(list) ? list : [];
    try {
      if (ok !== true || !on()) return base;
      return base.concat(lines(get(), ch && ch.name, explicit(), cleanChar(ch)));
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
    '#ywt .pv{margin-top:10px;padding:14px 16px;border-radius:24px;background:linear-gradient(160deg,rgba(255,255,255,.14),rgba(255,255,255,.05));box-shadow:inset 0 0 0 1px rgba(255,255,255,.16),inset 0 1px 0 rgba(255,255,255,.2)}' +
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
    var el = document.createElement('div'); el.id = 'ywt'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', '18+ 模式');
    el.innerHTML = '<div class="dim" data-t="x"></div><div class="sh"><div class="grab"></div>' +
      '<h2><span class="ic">' + ic + '</span><span>18+ 模式<small>ADULT MODE</small></span></h2>' +
      '<button type="button" class="tg" role="switch" data-t="adult"><span>開啟 18+ 模式<small>我已滿 18 歲；打開就生效。直白度是上限，罵不罵照角色個性</small></span><i></i></button>' +
      '<div class="pv"><div class="nm"><b id="ywtnm"></b><span id="ywten"></span></div><p id="ywtd"></p><div class="bars" id="ywtbars">' + new Array(11).join('<i></i>') + '</div></div>' +
      '<div class="sl" id="ywtsl"><div class="tr"></div><div class="fl"></div><div class="th"></div><input type="range" min="0" max="10" step="1" aria-label="用詞直白度，0 到 10" id="ywtin"></div>' +
      '<div class="ends"><span>0 不帶粗話</span><span>5</span><span>10 全開</span></div>' +
      '<button type="button" class="tg" role="switch" data-t="exp"><span>性愛場景露骨描寫<small>完整寫出來；關掉的話，寫到那裡會轉場帶過</small></span><i></i></button>' +
      '<ul><li>對<b>年滿 18 歲、走戀愛路線</b>的角色生效：<b>私聊、電話、劇情模式</b>都會套用。</li>' +
      '<li>沒填年齡、未滿 18、親情設定的角色，以及<b>群聊</b>，不會套用。</li>' +
      '<li>牽涉未成年人的親密或性內容<b>一律不寫</b>，這條關不掉。</li>' +
      '<li>對 TA 說「停」或「不要這樣講」，TA 會馬上停下來。</li></ul>' +
      '<button type="button" class="bt" data-t="x">完成</button></div>';
    document.body.appendChild(el);
    var inp = el.querySelector('#ywtin');
    function draw() {
      var ok = on(), n = get(), l = LV[level(n)], sl = el.querySelector('#ywtsl');
      el.setAttribute('data-l', ok ? '1' : '0');
      el.querySelector('[data-t="adult"]').setAttribute('aria-checked', String(ok));
      var ex = el.querySelector('[data-t="exp"]'); ex.setAttribute('aria-checked', String(explicit())); ex.style.opacity = ok && !store() ? '' : '.45'; if (store()) ex.title = 'App 商店版不提供露骨描寫';
      inp.value = n; inp.disabled = !ok; sl.className = 'sl' + (ok ? '' : ' off'); sl.style.setProperty('--w', (n * 10) + '%');
      el.querySelector('#ywtnm').textContent = ok ? (n ? l.name + ' · ' + n : '不帶粗話') : '關閉';
      el.querySelector('#ywten').textContent = ok ? l.en : 'OFF';
      el.querySelector('#ywtd').textContent = ok ? (n ? l.d : 'TA 照原本的人設說話，不特別帶粗話。') : '18+ 模式關著：TA 照原本的人設說話，親密場景會轉場帶過。';
      Array.prototype.forEach.call(el.querySelectorAll('#ywtbars i'), function (b, k) { b.className = ok && k < n ? 'on' : ''; b.style.height = (30 + k * 7) + '%'; });
    }
    draw();
    inp.addEventListener('input', function () { if (!on()) return; set(+inp.value); draw(); });
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-t]'); if (!b) return;
      var a = b.getAttribute('data-t');
      if (a === 'x') close();
      else if (a === 'adult') { var was = on(); turn(!was); toast(was ? '18+ 模式已關閉' : '18+ 模式已開啟（下一句開始生效）'); draw(); }
      else if (a === 'exp') { if (!on()) return; setExplicit(!explicit()); draw(); }
    });
    el.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  }

  window.ywTone = { real: true, KEY: KEY, levels: LV, on: on, get: get, explicit: explicit, set: set, setExplicit: setExplicit, turn: turn, level: level, lines: lines, add: add, cleanChar: cleanChar, sheet: sheet, close: close };
  window.YWTone = window.ywTone;
})();
