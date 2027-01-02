/* 聊天長度與用虹幣聊天（主畫面最上層）
   - 聊天長度：6 種（極簡 45 虹幣／次 … 長篇 1,200），存在 localStorage 的 warmth.len；用「餘溫官方」聊天時才生效。
   - 免費額度照回覆字數扣次數（PTS，跟 supabase/functions/llm/quota.ts 的 LEN_COST 一樣）：發送前顯示預估，寫完照實際字數結算。
   - 免費額度內不扣虹幣；用完之後，後端回 402＋價格，這裡跳出確認：你同意才用虹幣繼續（成功後自動把這句重送一次）。
   - 設定：「顯示每次對話的虹幣消耗」「超出免費額度時確認扣費」（預設都開；關掉確認＝用完額度直接扣虹幣）。
   - window.YWLen：get()、set(id)、sheet()（聊天長度面板）、ask(offer)（確認視窗，回傳 Promise<'once'|'auto'|false>）、modeFor()（這次請求要帶的 pay）、toast(rc, coins) */
(function () {
  'use strict';
  if (window.YWLen) return;
  var CC = 'warmth.len.color', LK = 'warmth.len', CK = 'warmth.len.confirm', SK = 'warmth.len.show';
  var LENS = [
    { id: 'minimal', name: '極簡模式', en: 'MINIMAL', min: 1, max: 50, rc: 45, d: '簡短自然的回應，快問快答' },
    { id: 'daily', name: '日常模式', en: 'DAILY', min: 51, max: 300, rc: 100, d: '完整的日常交流與角色語氣' },
    { id: 'detailed', name: '詳細模式', en: 'DETAILED', min: 301, max: 600, rc: 150, d: '更多情緒與細節描寫' },
    { id: 'immersive', name: '沉浸模式', en: 'IMMERSIVE', min: 601, max: 1000, rc: 300, d: '場景、動作、心理都寫出來' },
    { id: 'story', name: '劇情模式', en: 'STORY', min: 1001, max: 2000, rc: 600, d: '推進劇情的長篇回應' },
    { id: 'novel', name: '長篇模式', en: 'NOVEL', min: 2001, max: 4000, rc: 1200, d: '小說章節等級的長篇章節' }
  ];
  // 回覆字數 → 扣幾次（上限含）；後端 quota.ts 的 LEN_COST 一樣
  var PTS = [[300, 1], [600, 2], [1000, 3], [2000, 5], [4000, 10], [8000, 20]];
  function ptsFor(chars) { if (!(chars > 0)) return 0; for (var i = 0; i < PTS.length; i++) if (chars <= PTS[i][0]) return PTS[i][1]; return PTS[PTS.length - 1][1]; }
  function pts(l) { return Math.max(1, ptsFor((l && l.max) || 300)); }
  var LAST = LENS.length - 1;
  var RATE = 500;
  function ls(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lset(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 略過 */ } }
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var OLD = { short: 'minimal', epic: 'novel' };   // 舊版的簡短、超長篇併進極簡、長篇
  function by(id) { id = OLD[id] || id; for (var i = 0; i < LENS.length; i++) if (LENS[i].id === id) return LENS[i]; return LENS[1]; }
  function get() { return by(ls(LK, 'daily')).id; }
  // YWIdn scopes both stores by account and identity. A tab's one-session
  // choice must never outlive its owner or implicitly come from a backup.
  var AK = 'warmth.len.auto', activeOffer = null, requirePrompt = false;
  function payer() {
    try {
      if (window.YWIdn?.isCurrent?.() === false) return '';
      return window.YWOfficial?.accountId || '';
    } catch { return ''; }
  }
  function sessionAuto(owner) {
    try { return !!owner && sessionStorage.getItem(AK) === 'v2:' + owner; }
    catch { return false; }
  }
  function confirmOn() {
    var owner = payer();
    return requirePrompt || !owner || (ls(CK, '1') !== '0' && !sessionAuto(owner));
  }
  function setConfirmation(enabled) {
    // Reset the temporary override when changing this preference only.
    // Read back the durable value. A failed write may not enable spending.
    requirePrompt = true;
    try {
      sessionStorage.removeItem(AK);
      var value = enabled ? '1' : '0';
      localStorage.setItem(CK, value);
      if (localStorage.getItem(CK) === value) requirePrompt = false;
    } catch { /* Storage may be unavailable. */ }
    if (requirePrompt) toast('未能儲存設定。這次開啟期間會先詢問，再使用虹幣。');
  }
  function chargeMode() {
    if (confirmOn()) return '額度用完後會先問你，同意後才使用虹幣。';
    return sessionAuto(payer()) && ls(CK, '1') !== '0'
      ? '這次開啟期間，額度用完後會直接使用虹幣。可開啟確認來取消。'
      : '額度用完後會直接使用虹幣。這項設定只適用於此裝置上的目前身分。';
  }
  function showOn() { return ls(SK, '1') !== '0'; }
  function num(n) { return Number(n || 0).toLocaleString('en-US'); }
  function emit(n, d) { try { window.dispatchEvent(new CustomEvent(n, { detail: d })); } catch (e) { /* 略過 */ } }
  function toast(m) { try { if (window.WarmthOS && window.WarmthOS.toast) window.WarmthOS.toast(m); } catch (e) { /* 略過 */ } }
  function go(url) { try { window.WarmthOS.nav(new URL(url, location.href).href); } catch (e) { location.href = url; } }

  var CLR = { blue: ['藍', '#4F9BFF', '#7ED0FF', 'rgba(79,155,255,.38)', 'rgba(110,170,255,.26)'], violet: ['紫', '#8A7CFF', '#C0A8FF', 'rgba(138,124,255,.38)', 'rgba(160,140,255,.24)'], pink: ['粉', '#FF7AB0', '#FFB4D2', 'rgba(255,122,176,.36)', 'rgba(255,150,195,.22)'], mint: ['薄荷', '#2FD0A6', '#8FF0D0', 'rgba(47,208,166,.34)', 'rgba(90,225,190,.2)'], gold: ['金', '#E8B24A', '#FFE09A', 'rgba(232,178,74,.34)', 'rgba(255,205,110,.2)'] };
  function color() { var c = ls(CC, 'blue'); return CLR[c] ? c : 'blue'; }
  var GL = 'background:linear-gradient(160deg,rgba(255,255,255,.2),rgba(255,255,255,.06));box-shadow:inset 0 0 0 1px rgba(255,255,255,.26),inset 0 1px 0 rgba(255,255,255,.4)';
  var css = '@property --a1{syntax:"<color>";inherits:true;initial-value:#4F9BFF}@property --a2{syntax:"<color>";inherits:true;initial-value:#7ED0FF}@property --glow{syntax:"<color>";inherits:true;initial-value:rgba(79,155,255,.38)}@property --tint{syntax:"<color>";inherits:true;initial-value:rgba(110,170,255,.26)}' +
    '#ywl{--a1:#4F9BFF;--a2:#7ED0FF;--glow:rgba(79,155,255,.38);--tint:rgba(110,170,255,.26);transition:--a1 .55s ease,--a2 .55s ease,--glow .55s ease,--tint .55s ease;' +
    Object.keys(CLR).map(function (k) { return '}#ywl[data-c="' + k + '"]{--a1:' + CLR[k][1] + ';--a2:' + CLR[k][2] + ';--glow:' + CLR[k][3] + ';--tint:' + CLR[k][4] + ';'; }).join('') + '}#ywl{position:fixed;inset:0;z-index:2147482900;display:flex;align-items:flex-end;justify-content:center;font:400 14px/1.6 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC",sans-serif;color:#F2F5FB;-webkit-font-smoothing:antialiased}' +
    '#ywl .dim{position:absolute;inset:0;background:radial-gradient(80% 50% at 50% 100%,var(--glow),transparent 70%),rgba(5,10,24,.5);-webkit-backdrop-filter:blur(10px) saturate(1.3);backdrop-filter:blur(10px) saturate(1.3);animation:ywlF .3s both}' +
    '#ywl .sh{position:relative;box-sizing:border-box;width:min(430px,100%);max-height:92vh;max-height:min(92dvh,calc(100dvh - 16px - env(safe-area-inset-top) - env(safe-area-inset-bottom)));overflow-y:auto;overscroll-behavior:contain;padding:10px 18px calc(18px + env(safe-area-inset-bottom));border-radius:32px 32px 0 0;-webkit-backdrop-filter:blur(34px) saturate(1.6);backdrop-filter:blur(34px) saturate(1.6);background:linear-gradient(165deg,var(--tint),rgba(255,255,255,.05) 55%,var(--tint)),rgba(15,22,40,.93);box-shadow:inset 0 0 0 1px rgba(255,255,255,.26),inset 0 1px 0 rgba(255,255,255,.4),0 -24px 70px rgba(0,0,0,.45);animation:ywlU .5s cubic-bezier(.22,1,.36,1) both;scrollbar-width:none;isolation:isolate}' +
    '#ywl .sh::before{content:"";position:absolute;pointer-events:none;left:0;right:0;top:-60px;height:180px;z-index:-1;background:radial-gradient(closest-side,var(--glow),transparent);filter:blur(10px)}' +
    '#ywl .sh.dlg{border-radius:32px;margin:0 12px calc(12px + env(safe-area-inset-bottom));width:min(406px,calc(100% - 24px))}' +
    '#ywl .grab{width:38px;height:4px;margin:0 auto 12px;border-radius:2px;background:rgba(255,255,255,.35)}' +
    '#ywl h2{display:flex;align-items:center;gap:12px;margin:0;font-size:19px;font-weight:700;letter-spacing:.06em}' +
    '#ywl h2 .ywl-x{flex:none;width:44px;height:44px;display:grid;place-items:center;margin-inline-start:auto;border:0;border-radius:50%;background:rgba(255,255,255,.12);color:inherit;cursor:pointer}#ywl :is(button,input):focus-visible{outline:2px solid currentColor;outline-offset:2px}' +
    '#ywl h2 small{display:block;margin-top:1px;font:500 10.5px ui-monospace,Menlo,monospace;letter-spacing:.2em;color:rgba(242,245,251,.55)}' +
    '#ywl .ic{flex:none;width:40px;height:40px;border-radius:14px;display:grid;place-items:center;color:#fff;background:linear-gradient(135deg,var(--a1),var(--a2));box-shadow:inset 0 0 0 1px rgba(255,255,255,.45),0 8px 18px -8px var(--glow)}' +
    '#ywl .pv{position:relative;margin-top:12px;padding:14px 16px 12px;border-radius:24px;' + GL + '}' +
    '#ywl .pv .who{display:flex;align-items:center;gap:8px;font-size:12px;color:rgba(242,245,251,.6)}#ywl .pv .who i{width:22px;height:22px;border-radius:50%;background:linear-gradient(135deg,var(--a1),var(--a2))}' +
    '#ywl .bub{margin-top:8px;padding:12px 14px;border-radius:6px 20px 20px 20px;background:rgba(255,255,255,.14);box-shadow:inset 0 0 0 1px rgba(255,255,255,.18);overflow:hidden;transition:height .45s cubic-bezier(.22,1,.36,1)}' +
    '#ywl .bub b{display:block;height:7px;margin:0 0 8px;border-radius:4px;background:linear-gradient(90deg,rgba(255,255,255,.62),rgba(255,255,255,.3));transition:opacity .3s,width .4s}#ywl .bub b:last-child{margin-bottom:0}' +
    '#ywl .nm{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;margin-top:14px}' +
    '#ywl .nm b{font-size:24px;font-weight:700;letter-spacing:.05em}#ywl .nm span{font-size:13px;color:rgba(242,245,251,.65)}' +
    '#ywl .pill{display:flex;gap:8px;margin-top:10px}#ywl .pill span{flex:1;padding:8px 10px;border-radius:16px;text-align:center;font-size:12px;color:rgba(242,245,251,.65);background:rgba(255,255,255,.1);box-shadow:inset 0 0 0 1px rgba(255,255,255,.14)}' +
    '#ywl .pill span b{display:block;font:700 17px ui-monospace,Menlo,monospace;color:#fff}#ywl .pill span.rc b{color:#FFE3A3}' +
    '#ywl .sl{position:relative;margin:14px 6px 0;height:44px}' +
    '#ywl .sl .tr{position:absolute;left:0;right:0;top:19px;height:8px;border-radius:4px;background:rgba(255,255,255,.14);box-shadow:inset 0 1px 3px rgba(0,0,0,.35),inset 0 0 0 1px rgba(255,255,255,.1)}' +
    '#ywl .sl .fl{position:absolute;left:0;top:19px;height:8px;border-radius:4px;width:var(--w);background:linear-gradient(90deg,var(--a1),var(--a2));box-shadow:0 0 14px var(--glow);transition:width .25s cubic-bezier(.22,1,.36,1)}' +
    '#ywl .sl .nt{position:absolute;top:19px;width:8px;height:8px;margin-left:-4px;border-radius:50%;background:rgba(255,255,255,.35)}#ywl .sl .nt.on{background:#fff;box-shadow:0 0 8px rgba(255,255,255,.9)}' +
    '#ywl .sl input{position:absolute;inset:0;width:100%;height:44px;margin:0;opacity:0;cursor:pointer;touch-action:none}' +
    '#ywl .sl .th{position:absolute;top:8px;left:var(--x);width:30px;height:30px;margin-left:-15px;border-radius:50%;pointer-events:none;background:radial-gradient(circle at 32% 28%,#fff,rgba(255,255,255,.55) 55%,rgba(190,205,255,.55));box-shadow:inset 0 0 0 1px rgba(255,255,255,.8),0 6px 16px rgba(20,40,110,.5),0 0 0 6px var(--tint);transition:left .25s cubic-bezier(.22,1,.36,1)}' +
    '#ywl .names{position:relative;height:30px;margin:0 6px;font-size:11.5px;color:rgba(242,245,251,.55)}#ywl .names span{position:absolute;top:0;transform:translateX(-50%);padding:6px 6px;white-space:nowrap;cursor:pointer}#ywl .names span.on{color:#fff;font-weight:700}' +
    '#ywl .clr{display:flex;align-items:center;gap:10px;margin-top:8px;padding:8px 14px;border-radius:18px;background:rgba(255,255,255,.1);box-shadow:inset 0 0 0 1px rgba(255,255,255,.16)}#ywl .clr span{flex:1;font-size:14px}#ywl .clr button{position:relative;width:30px;height:30px;border:0;border-radius:50%;cursor:pointer;background:linear-gradient(135deg,var(--c1),var(--c2));box-shadow:inset 0 0 0 1px rgba(255,255,255,.55),0 4px 10px -3px var(--cg);transition:transform .3s cubic-bezier(.34,1.56,.64,1)}#ywl .clr button[aria-checked="true"]{transform:scale(1.18);box-shadow:inset 0 0 0 2px #fff,0 0 0 4px rgba(255,255,255,.22),0 4px 12px -2px var(--cg)}' +
    '#ywl .tg{display:flex;align-items:center;gap:12px;width:100%;margin-top:10px;padding:12px 14px;border:0;border-radius:18px;font:inherit;text-align:left;color:inherit;cursor:pointer;' + GL.replace('.2),','.12),').replace('.06)','.04)') + '}' +
    '#ywl .tg{margin-top:8px;padding:10px 14px}' +
    '#ywl .tg span{flex:1;font-size:14px}#ywl .tg i{flex:none;position:relative;width:46px;height:28px;border-radius:14px;background:rgba(255,255,255,.18);box-shadow:inset 0 1px 3px rgba(0,0,0,.3);transition:background .25s}' +
    '#ywl .tg i::after{content:"";position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:linear-gradient(180deg,#fff,#E4EAFF);box-shadow:0 3px 8px rgba(0,0,0,.35);transition:transform .3s cubic-bezier(.34,1.56,.64,1)}' +
    '#ywl .tg[aria-checked="true"] i{background:linear-gradient(90deg,var(--a1),var(--a2))}#ywl .tg[aria-checked="true"] i::after{transform:translateX(18px)}' +
    '#ywl .ft{display:flex;gap:10px;margin-top:12px}' +
    '#ywl .bt{flex:1;height:50px;padding:0 20px;border:0;border-radius:25px;font:inherit;font-size:15px;font-weight:700;letter-spacing:.06em;color:#fff;cursor:pointer;background:linear-gradient(120deg,var(--a1),var(--a2));box-shadow:inset 0 1px 0 rgba(255,255,255,.5),0 12px 26px -10px var(--glow)}' +
    '#ywl .bt[disabled]{color:rgba(255,255,255,.5);background:rgba(255,255,255,.12);box-shadow:inset 0 0 0 1px rgba(255,255,255,.16);cursor:default}' +
    '#ywl .bt.w{display:block;width:100%;margin-top:8px;height:46px;color:#F2F5FB;font-weight:600;background:rgba(255,255,255,.12);box-shadow:inset 0 0 0 1px rgba(255,255,255,.2)}#ywl .bt.p{display:block;width:100%;margin-top:14px}' +
    '#ywl .note{margin:10px 2px 0;font-size:12px;line-height:1.75;color:rgba(242,245,251,.6)}#ywl .note b{color:#fff;font-weight:600}' +
    '#ywl .kv{display:flex;justify-content:space-between;align-items:center;margin-top:10px;padding:11px 14px;border-radius:16px;font-size:13px;color:rgba(242,245,251,.7);background:rgba(255,255,255,.1);box-shadow:inset 0 0 0 1px rgba(255,255,255,.14)}#ywl .kv b{color:#fff;font-weight:600}' +
    '#ywl :focus-visible{outline:2px solid #AEC8F5;outline-offset:2px}' +
    '#ywl .note,#ywl .kv,#ywl .nm span,#ywl .pill span,#ywl .pv .who,#ywl h2 small,#ywl .names{color:rgba(249,251,255,.89)}' +
    '#ywl .dlg .note{font-size:13px;line-height:1.6}#ywl .kv{gap:6px;flex-wrap:wrap}#ywl .kv b{margin-inline-start:auto;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}#ywl .dlg .kv:nth-of-type(3){margin-top:4px}' +
    '#ywl .ywl-links{display:flex;gap:12px;flex-wrap:wrap;margin-top:8px;border-top:1px solid rgba(255,255,255,.16)}#ywl .ywl-links button{border:0;background:none;color:inherit;font:inherit;flex:1;min-height:44px;cursor:pointer;padding:0}' +
    '#ywl .sh .bt:not(.w):not([disabled]){color:#0b1e33;background:linear-gradient(120deg,color-mix(in srgb,var(--a1) 75%,white),var(--a2))}#ywl .dlg .bt{box-sizing:border-box;height:auto;min-height:46px;padding-block:10px;overflow-wrap:anywhere}#ywl .sh .tg{box-sizing:border-box}#ywl .sh :is(.tg,.clr) button{flex-shrink:0}#ywl .clr{flex-wrap:wrap}' +
    '@keyframes ywlF{from{opacity:0}}@keyframes ywlU{from{transform:translateY(40px);opacity:0}}@media (prefers-reduced-motion:reduce){#ywl *{transition:none!important;animation:none!important}}';
  function mount(html, cls) {
    close();
    if (!document.getElementById('ywl-css')) { var st = document.createElement('style'); st.id = 'ywl-css'; st.textContent = css; document.head.appendChild(st); }
    var el = document.createElement('div'); el.id = 'ywl'; el.setAttribute('data-c', color()); el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    el.innerHTML = '<div class="dim" data-l="x"></div><div class="sh ' + (cls || '') + '"><div class="grab"></div>' + html + '</div>';
    document.body.appendChild(el);
    return el;
  }
  function close() {
    if (activeOffer) activeOffer();
    var e = document.getElementById('ywl');
    if (e) e.remove();
  }
  var lineIc = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M5 7h14M5 12h10M5 17h6"/></svg>';
  var LINES = [1, 2, 3, 5, 7, 9, 11, 12];   // 預覽氣泡每一檔畫幾行（只是示意，不是實際行數）

  // ---------- 聊天長度面板：玻璃量尺 ----------
  function sheet() {
    var pick = get(), owner = payer();
    var el = mount('<h2><span class="ic">' + lineIc + '</span><span>聊天長度<small>REPLY LENGTH</small></span>' +
      '<button type="button" class="ywl-x" data-l="x" aria-label="關閉聊天長度"><svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" d="m5 5 10 10M15 5 5 15"/></svg></button></h2>' +
      '<div class="pv"><div class="who"><i></i>TA 的回覆（示意）</div><div class="bub" id="ywlbub">' + new Array(13).join('<b></b>') + '</div>' +
      '<div class="nm"><b id="ywlnm"></b><span id="ywlrg"></span></div><div class="pill"><span class="rc"><b id="ywlrc"></b>每則虹幣上限</span><span><b id="ywlpt"></b>每則額度上限</span></div></div>' +
      '<div class="sl" id="ywlsl"><div class="tr"></div><div class="fl"></div>' + LENS.map(function (l, i) { return '<i class="nt" style="left:' + (i / LAST * 100) + '%"></i>'; }).join('') + '<div class="th"></div><input type="range" min="0" max="' + LAST + '" step="1" aria-label="聊天長度" id="ywlin"></div>' +
      '<div class="names" id="ywlnames">' + LENS.map(function (l, i) { return '<span data-i="' + i + '" style="left:' + (i / LAST * 100) + '%">' + l.name.replace(/模式$/, '').replace('長篇小說', '長篇').replace('超長篇', '超長') + '</span>'; }).join('') + '</div>' +
      '<div class="clr" role="radiogroup" aria-label="主題色"><span>主題色</span>' + Object.keys(CLR).map(function (k) { return '<button type="button" role="radio" aria-label="' + CLR[k][0] + '" aria-checked="' + (color() === k) + '" data-l="clr" data-c="' + k + '" style="--c1:' + CLR[k][1] + ';--c2:' + CLR[k][2] + ';--cg:' + CLR[k][3] + '"></button>'; }).join('') + '</div>' +
      '<button type="button" class="tg" role="switch" aria-checked="' + showOn() + '" data-l="tg" data-k="' + SK + '"><span>顯示每次對話的虹幣消耗</span><i></i></button>' +
      '<button type="button" class="tg" role="switch" aria-checked="' + confirmOn() + '" data-l="tg" data-k="' + CK + '"><span>超出免費額度時確認扣費</span><i></i></button>' +
      '<div class="ft"><button type="button" class="bt" data-l="apply" id="ywlap"></button></div>' +
      '<p class="note">免費額度內不扣虹幣。300 字內用 1 次，600 字內 2 次，1,000 字內 3 次，2,000 字內 5 次，4,000 字內 10 次，8,000 字內 20 次。每日額度用完會先用額外對話包。<span data-charge-mode aria-live="polite">' + chargeMode() + '</span>先預扣上限，回覆後依實際字數結算。自己的 API 金鑰不受影響。</p>');
    el.setAttribute('aria-label', '聊天長度');
    el.querySelector('.ywl-x').focus({preventScroll:true});
    var inp = el.querySelector('#ywlin');
    function draw() {
      var cur = by(pick), i = LENS.indexOf(cur), n = LINES[i], bs = el.querySelectorAll('#ywlbub b');
      inp.value = i;
      for (var k = 0; k < bs.length; k++) { bs[k].style.display = k < n ? '' : 'none'; bs[k].style.width = (k === n - 1 ? 46 : 100 - (k % 3) * 6) + '%'; }
      el.querySelector('#ywlnm').textContent = cur.name;
      el.querySelector('#ywlrg').textContent = num(cur.min) + '～' + num(cur.max) + ' 字';
      el.querySelector('#ywlrc').textContent = cur.rc + ' 虹幣';
      el.querySelector('#ywlpt').textContent = pts(cur) + ' 次';
      var sl = el.querySelector('#ywlsl'); sl.style.setProperty('--x', (i / LAST * 100) + '%'); sl.style.setProperty('--w', (i / LAST * 100) + '%');
      Array.prototype.forEach.call(el.querySelectorAll('.nt'), function (d, k) { d.className = 'nt' + (k <= i ? ' on' : ''); });
      Array.prototype.forEach.call(el.querySelectorAll('#ywlnames span'), function (d, k) { d.className = k === i ? 'on' : ''; });
      var ap = el.querySelector('#ywlap'), applied = pick === get(); ap.disabled = applied; ap.textContent = applied ? '目前使用中' : '套用「' + cur.name + '」';
    }
    draw();
    inp.addEventListener('input', function () { pick = LENS[+inp.value].id; draw(); });
    el.querySelector('#ywlnames').addEventListener('click', function (e) { var s = e.target.closest('[data-i]'); if (s) { pick = LENS[+s.getAttribute('data-i')].id; draw(); } });
    el.addEventListener('click', function (e) {
      if (!el.isConnected) return;
      if (owner !== payer()) return close();
      var b = e.target.closest('[data-l]'); if (!b) return; var a = b.getAttribute('data-l');
      if (a === 'x') close();
      else if (a === 'clr') { lset(CC, b.getAttribute('data-c')); el.setAttribute('data-c', color()); Array.prototype.forEach.call(el.querySelectorAll('.clr button'), function (d) { d.setAttribute('aria-checked', String(d === b)); }); }
      else if (a === 'tg') {
        var k = b.getAttribute('data-k');
        if (k === CK) {
          if (!owner) return toast('請先登入餘溫官方帳號。');
          // A stale switch may not silently invert a newer preference.
          if (String(confirmOn()) === b.getAttribute('aria-checked')) setConfirmation(!confirmOn());
          b.setAttribute('aria-checked', String(confirmOn()));
          el.querySelector('[data-charge-mode]').textContent = chargeMode();
        } else if (k === SK) {
          lset(SK, showOn() ? '0' : '1');
          b.setAttribute('aria-checked', String(showOn()));
        }
      }
      else if (a === 'apply') { lset(LK, pick); emit('yw-len-change', { id: pick }); close(); toast('聊天長度：' + by(pick).name + '（每句最多 ' + by(pick).rc + ' 虹幣）'); }
    });
    el.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    return el;
  }

  // ---------- 額度用完：要不要用虹幣繼續聊 ----------
  // offer＝後端 402 回來的 warmth.pay：{ rc, len, name, coins, short, cap }
  function ask(offer, options) {
    var owner = payer(), signal = options?.signal;
    // Never replace an unanswered approval, or reuse one answer for two sends.
    if (!owner || signal?.aborted || activeOffer || !offer) return Promise.resolve(false);
    var l = LENS.find(function (item) { return item.id === offer.len; });
    var coins = typeof offer.coins==='number' || (typeof offer.coins==='string' && /^\d+$/.test(offer.coins)) ?
      Number(offer.coins) : NaN;
    if (!l || offer.rc !== l.rc || (options?.len != null && (typeof options.len !== 'string' || (OLD[options.len] || options.len) !== l.id)) ||
        !Number.isSafeInteger(coins) || coins < 0 || offer.cap) {
      toast('無法確認這次費率或消費上限，已停止重送。請重新確認用量。');
      return Promise.resolve(false);
    }
    var enough = coins >= l.rc && !offer.short;
    return new Promise(function (resolve) {
      var el = mount('<h2><span class="ic">' + lineIc + '</span><span>確認使用虹幣<small>WARMTH</small></span></h2>' +
        '<p class="note">今天的對話額度和額外對話包已用完。依回覆長度計費，先預扣上限，結算後退回差額。生成失敗會全額退回。</p>' +
        '<div class="kv"><span>' + esc(l.name) + '上限</span><b>' + num(l.rc) + ' 虹幣 ≈ ¥' + (l.rc / RATE).toFixed(2) + '</b></div>' +
        '<div class="kv"><span>目前餘額</span><b style="color:' + (enough ? '#FFE3A3' : '#FFB3AA') + '">' + num(coins) + ' 虹幣</b></div>' +
        (enough ? '<button type="button" class="bt p" data-l="once">只同意這一則</button><button type="button" class="bt w" data-l="auto">本次開啟期間自動使用虹幣</button>'
          : '<p class="note"><b>虹幣不足</b>，可以調整聊天長度。</p><button type="button" class="bt w" data-l="len">換聊天長度</button><button type="button" class="bt w" data-l="topup">充值選項</button>') +
        '<button type="button" class="bt w" data-l="no">先不要</button>' +
        '<p class="note">先使用贈送虹幣，再使用充值虹幣。不會自動充值。</p>' +
        '<div class="ywl-links"><button type="button" data-l="qpack">額外對話包</button><button type="button" data-l="shop">會員方案</button></div>', 'dlg');
      var previous = document.activeElement, done = false, attachment;
      function keyboard(e) {
        if (e.key === 'Escape') {
          e.preventDefault(); e.stopPropagation(); cancel();
        } else if (e.key === 'Tab') {
          var buttons = el.querySelectorAll('button:not([disabled])');
          var first = buttons[0], last = buttons[buttons.length - 1];
          if (!el.contains(document.activeElement) || document.activeElement === el ||
              document.activeElement === (e.shiftKey ? first : last)) {
            e.preventDefault(); (e.shiftKey ? last : first).focus();
          }
        }
      }
      function checkPayer() { if (owner !== payer()) cancel(); }
      function cancel() { fin(false); }
      function fin(v) {
        if (done) return;
        done = true;
        if (activeOffer === cancel) activeOffer = null;
        attachment?.disconnect();
        signal?.removeEventListener('abort', cancel);
        window.removeEventListener('pagehide', cancel);
        window.removeEventListener('storage', checkPayer);
        window.removeEventListener('yw-official-account', checkPayer);
        document.removeEventListener('yw:owner-leaving', cancel);
        document.removeEventListener('yw:writer-paused', cancel);
        document.removeEventListener('yowen:logout', cancel);
        document.removeEventListener('keydown', keyboard, true);
        el.remove();
        resolve(v);
        if (previous?.isConnected && owner === payer()) previous.focus?.({preventScroll:true});
      }
      activeOffer = cancel;
      // A host replacing the dialog outside close() must also settle the
      // pending request. No observers remain while there is no offer.
      if (typeof MutationObserver==='function') {
        attachment=new MutationObserver(function(){if (!el.isConnected) cancel();});
        attachment.observe(document.body,{childList:true});
      }
      signal?.addEventListener('abort', cancel, { once:true });
      window.addEventListener('pagehide', cancel);
      window.addEventListener('storage', checkPayer);
      window.addEventListener('yw-official-account', checkPayer);
      document.addEventListener('yw:owner-leaving', cancel);
      document.addEventListener('yw:writer-paused', cancel);
      document.addEventListener('yowen:logout', cancel);
      document.addEventListener('keydown', keyboard, true);
      el.setAttribute('aria-label', '確認使用虹幣');
      el.tabIndex = -1;
      // Never give the payment button implicit focus on a keyboard send.
      el.focus({preventScroll:true});
      el.addEventListener('click', function (e) {
        if (done) return;
        if (!el.isConnected || owner !== payer() || signal?.aborted) return cancel();
        var b = e.target.closest('[data-l]'); if (!b) return; var a = b.getAttribute('data-l');
        if (a === 'x' || a === 'no') cancel();
        else if (a === 'once') fin('once');
        else if (a === 'auto') {
          try { sessionStorage.setItem(AK, 'v2:' + owner); } catch {}
          var saved = sessionAuto(owner);
          if (saved) requirePrompt = false;
          else toast('暫時無法儲存自動使用設定，只同意這一次。');
          fin(saved ? 'auto' : 'once');
        }
        else if (a === 'topup') { fin(false); go('os/Store.html#topup'); }
        else if (a === 'shop') { fin(false); go('os/Store.html'); }
        else if (a === 'qpack') { fin(false); go('os/Store.html#qpack'); }
        else if (a === 'len') { fin(false); sheet(); }
      });
    });
  }
  // 這次請求要帶的 pay：關掉確認、或這次開啟已同意自動扣＝auto
  function modeFor() { return confirmOn() ? '' : 'auto'; }
  // 這句用虹幣聊完了：實際收了多少
  // 0 虹幣（同一句接著寫完、重送，伺服器不重複扣）：不跳提示，只更新餘額
  // A timestamp alone cannot tell which chat, continuation or regeneration
  // incurred a charge. Older unlinked pairs remain local, but are never summed.
  var LOG = 'warmth.rc.log';
  function charges() {
    try { var rows=JSON.parse(ls(LOG,'[]')); if (Array.isArray(rows)) return rows; } catch {}
    return null;
  }
  function recordCharge(rc, key) {
    if (!key || !Number.isSafeInteger(rc) || rc<=0) return;
    var rows=charges();
    if (rows) {
      if (rows.some(function(x){return Array.isArray(x) && x[2]===key.id;})) return false;
      rows.push([Date.now(),rc,key.id,key.conv]);
      lset(LOG,JSON.stringify(rows.slice(-300)));
    }
    // A late receipt still belongs to its room even if its balance is stale.
    emit('yw-len-receipt',{conversation:key.conv,rc:rc});
  }
  function chargeFor(conv, turn, variant) {
    if (typeof conv!=='string' || !conv || typeof turn!=='string' || !turn ||
        !Number.isSafeInteger(variant) || variant<0 || window.YWIdn?.isCurrent?.()===false) return null;
    var id=turn+'~'+variant;
    if (id.length>40) return null;
    var row=(charges()||[]).find(function(x){return Array.isArray(x) && x[2]===id;});
    return row && row[3]===conv && Number.isSafeInteger(row[1]) && row[1]>0 ? row[1] : null;
  }
  function paid(rc, coins, key) {
    if (recordCharge(rc,key)===false) return false;
    var f;
    try{f=window.YWQuick?.cfg?.()?.float;}catch{f={priv:true};}
    if (showOn() && +rc > 0 && !f?.priv && f?.disp!=='priv') toast('這句用了 ' + num(rc) + ' 虹幣' + (coins != null && coins !== '' ? '，剩 ' + num(coins) : ''));
    emit('yw-len-paid', { rc: rc, coins: coins, ...(key ? {conversation:key.conv} : {}) });
  }
  // 發送前預估：選的長度最多扣幾次（實際照字數結算）
  function estimate(id) { var l = by(id || get()); return { id: l.id, name: l.name, pts: pts(l), max: l.max, rc: l.rc }; }
  window.YWLen = { lens: LENS, pts: pts, ptsFor: ptsFor, estimate: estimate, get: get, set: function (id) { lset(LK, by(id).id); emit('yw-len-change', { id: by(id).id }); }, by: by, sheet: sheet, ask: ask, modeFor: modeFor, paid: paid, chargeFor: chargeFor, recordCharge: recordCharge, confirmOn: confirmOn, showOn: showOn };
})();
