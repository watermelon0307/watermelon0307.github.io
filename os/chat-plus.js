/* 聊天室加強（WARMTH OS · 聊天）
   - 照片：AI 傳的照片、你傳的照片畫成真的圖片，點開看大圖；從相簿或相機傳照片給 TA 看（AI 會看圖）
   - 語音：TA 的語音訊息點一下用 TA 的聲音播（後端 TTS，沒有就用瀏覽器朗讀），可以轉文字，連續的語音會接著播
   - 按住說話：輸入框空著時送出鍵變成麥克風；按住說、鬆開送出語音，上滑取消、左滑轉成文字；點一下也可以（點著說，說完再按送出）
   - 紅包：照微信的打開方式——「開」字金幣翻轉、信封從弧線拆開、進到紅包詳情；封面可以換（我發的紅包、我發的轉帳、TA 發的各自設定）
   - 轉帳：收款頁（待收款 → 已收款）；發紅包、轉帳都走真的錢包
   - AI 的表情包、分享的歌（可以試聽）、位置、提醒畫成卡片；以前的外賣訊息（虛擬外賣 12/05 刪掉了）照樣畫成卡片，只是點了不會打開什麼
   需要 adapters.js 的真資料（inst.__live）；單獨打開設計稿時不載入。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || window.__xpChat) return;
  window.__xpChat = true;

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__xp) return;
    var root = W.root();
    if (!root) return;
    inst.__xp = true;
    var host = W.host;

    // ---------- 小工具 ----------
    var LS = null;
    try { LS = window.localStorage; } catch (e) { LS = null; }
    function lsGet(k, d) { try { var v = JSON.parse(LS.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
    function lsSet(k, v) { try { LS.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
    function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function cssURL(u) { return 'url("' + String(u || '').replace(/["\\\n\r]/g, function (c) { return encodeURIComponent(c); }) + '")'; }
    function live() { return inst.__live || null; }
    function chOf(who) { var L = live(); return L && L.charOf ? L.charOf[who] || null : null; }
    function convOf(who) { var L = live(); return L && L.convOf ? L.convOf[who] || null : null; }
    function nameOf(who) { var c = chOf(who); return (c && c.name) || (inst.CH && inst.CH[who] && inst.CH[who].name) || 'TA'; }
    function refresh() { try { inst.setState({}); } catch (e) { /* 略過 */ } }
    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else W.toast(t); }
    function hm(ts) { var d = new Date(ts); return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); }
    function isZh(t) { return /[㐀-鿿]/.test(t); }
    function svgI(d, w) { return '<svg aria-hidden="true" width="' + (w || 22) + '" height="' + (w || 22) + '" viewBox="0 0 24 24"><path d="' + d + '"/></svg>'; }
    var REDUCE = (function () { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();
    // 語音的聲音效果小標籤、唱的段落（chat-vfx.js，這裡載入；沒載到就照舊播）
    function VFX() { return window.__xpVfx || null; }
    if (!window.__xpVfx && !document.querySelector('script[data-xp-vfx]')) { var vs0 = document.createElement('script'); vs0.src = 'chat-vfx.js'; vs0.setAttribute('data-xp-vfx', '1'); vs0.onload = function () { if (window.__xpVfx) window.__xpVfx.hook(host, refresh); refresh(); }; document.head.appendChild(vs0); } else if (window.__xpVfx) window.__xpVfx.hook(host, refresh);

    // 錢的單位：新霓市開著時用虹幣（照匯率換），不然是元；後端的金額一律是元
    var cur = { name: '元', per: 1 };
    var walletRead = 0;
    function wallet() {
      var seq = ++walletRead, owner = W.draftOwner();
      return W.api('/api/life/wallet?view=balance').then(function (w) {
        if (seq !== walletRead || !W.isCurrentProfile() || owner !== W.draftOwner()) return null;
        var c = w && w.currency;
        if (c) cur = c.world && c.name ? { name: String(c.name), per: Math.max(1, +c.perYuan || 1) } : { name: '元', per: 1 };
        return w;
      }).catch(function () { return null; });
    }
    wallet().then(function (w) { if (w) refresh(); });
    function shown(yuan) { var v = (+yuan || 0) * cur.per; return v % 1 ? v.toFixed(2) : v.toFixed(2); }

    // A row can be prepared before it has a DOM node. Resolve local files only
    // when their preview approaches the viewport. Bound the size metadata too.
    const dims = new Map(), direct = new WeakMap();
    let refreshFrame = 0;
    function measure(key, url, row) {
      const cache = row ? direct : dims;
      const id = row || key;
      if (!url || cache.get(id)?.key === key) return;
      if (!row && dims.size >= 384) dims.delete(dims.keys().next().value);
      const box = { key, w:0, h:0 };
      cache.set(id, box);
      const im = new Image();
      im.onload = () => {
        if (cache.get(id) !== box) return;
        box.w = im.naturalWidth || 1;
        box.h = im.naturalHeight || 1;
        if (!refreshFrame) refreshFrame = requestAnimationFrame(() => {
          refreshFrame = 0;
          if (W.isCurrentProfile() && root.isConnected) refresh();
        });
      };
      im.onerror = () => { box.err = true; };
      im.decoding = 'async';
      im.src = url;
    }
    root.addEventListener('wos:photo', event => {
      const { path, url } = event.detail || {};
      if (path && url?.startsWith('blob:')) measure(path, url);
    });
    function local(src) { return /^\/uploads\//.test(src); }
    function photoFill(src, row) {
      if (!src) return '';
      if (local(src)) return W.uploadFill?.(src, false, true) || '';
      if (row) measure(src, src, row);
      return cssURL(src) + ' center/cover no-repeat';
    }
    // A viewer subscribes to the same read as the bubble and can cancel it
    // immediately if the user leaves or moves on to another image.
    function watchMedia(src, paint) {
      src = String(src || '').trim();
      if (local(src)) {
        if (W.watchUpload) return W.watchUpload(src, paint);
        paint('');
      } else paint(src);
      return null;
    }
    function picBox(key, maxW, maxH, row) {
      const d = local(key) ? dims.get(key) : direct.get(row);
      if (!d || !d.w || d.err) return { w: Math.min(maxW, 156), h: Math.min(maxH, 156) };
      var k = Math.min(maxW / d.w, maxH / d.h);
      return { w: Math.max(70, Math.round(d.w * k)), h: Math.max(56, Math.round(d.h * k)) };
    }

    // ---------- 看過、聽過、拆過 ----------
    var OPENED = 'warmth.chat.opened', HEARD = 'warmth.chat.heard';
    var opened = lsGet(OPENED, {}), heard = lsGet(HEARD, {});
    function mark(set, key, id) {
      if (!id) return;
      set[id] = 1;
      var ks = Object.keys(set);
      if (ks.length > 800) ks.slice(0, ks.length - 800).forEach(function (k) { delete set[k]; });
      lsSet(key, set);
    }
    function keyOf(m) { return m.sid ? String(m.sid) : 'L' + m.id; }

    // ---------- 封面（紅包與轉帳的皮膚）：原本 12 款，加上聊天主題的插畫封面 ----------
    var COVER = 'warmth.chat.mcover', ART = {};
    function coverGet() { var c = lsGet(COVER, {}); if (!c || typeof c !== 'object') c = {}; c.me = c.me || {}; c.npc = c.npc || {}; return c; }
    function coverFor(who, kind, mine) { var c = coverGet(); return mine ? c.me[kind] || null : c.npc[who] || null; }
    function coverSet(who, slot, v) { var c = coverGet(); if (slot === 'npc') c.npc[who] = v; else c.me[slot] = v; lsSet(COVER, c); }
    function addCovers() {
      var WX = window.WXT;
      if (!WX || !Array.isArray(inst.MSKIN) || inst.MSKIN.some(function (r) { return /^wx_/.test(r[0]); })) return;
      ['sakura', 'moonlake', 'winter', 'choco', 'velvet', 'harbor', 'aurora', 'neonrain', 'candy', 'strawberry', 'ocean', 'vapor', 'cherry', 'crystal', 'dune', 'pixel'].forEach(function (id) {
        var t = WX.get(id); if (!t) return;
        ART['wx_' + id] = WX.art(id);
        inst.MSKIN.push(['wx_' + id, t.n, t.art.sky[1], t.art.sky[2], t.p.bg0, '#FFFFFF', 'linear-gradient(90deg, rgba(0,0,0,.46), rgba(0,0,0,.06) 74%), ' + ART['wx_' + id] + ' center/cover']);
      });
    }
    addCovers();
    // 動態封面：金色流光、錦鯉、燈籠、流星、櫻吹雪（動畫放在 chat-plus.css，減少動態效果時靜止）
    function addAnim() {
      if (!Array.isArray(inst.MSKIN) || inst.MSKIN.some(function (r) { return r[0] === 'an_koi'; })) return;
      [['an_koi', '錦鯉・動態', '#FF8A5C', '#E8453C', '#C8372F', '#FFF1DC'], ['an_lantern', '燈籠・動態', '#FFB347', '#C73A22', '#8E2316', '#FFF0C8'], ['an_star', '流星・動態', '#3A2A7A', '#141B4A', '#0E1230', '#F2EEFF'], ['an_sakura', '櫻吹雪・動態', '#FFD6E0', '#F29BB5', '#E888A6', '#6E2842']].forEach(function (r) { inst.MSKIN.push([r[0], r[1], r[2], r[3], r[4], r[5], 'none']); });
    }
    addAnim();
    function anCls(k) { return /^an_[a-z]+$/.test(k) ? ' xp-an ' + k : ''; }
    // 信封（微信那種直式紅包）的配色：經典紅照微信的顏色
    function envLook(k, mimg) {
      if (k === 'custom') {
        var src = inst.mimgGet ? inst.mimgGet(mimg) : '';
        if (src) return { hi: 'linear-gradient(180deg, rgba(0,0,0,.1), rgba(0,0,0,.34)), ' + cssURL(src) + ' center/cover', lo: '#3A2E44', ink: '#FFFFFF' };
      }
      var R = (inst.MSKIN || []).find(function (r) { return r[0] === k; });
      if (!R || k === 'red') return { hi: '#F35D4C', lo: '#F35543', ink: '#FFE2B1' };
      if (ART[k]) return { hi: 'linear-gradient(180deg, rgba(0,0,0,.18), rgba(0,0,0,0) 34%, rgba(0,0,0,.2)), ' + ART[k] + ' center/cover, ' + R[3], lo: R[4], ink: '#FFFFFF' };
      var pat = R[6] && R[6] !== 'none' ? R[6] + ', ' : '';
      return { hi: pat + 'linear-gradient(172deg, ' + R[2] + ', ' + R[3] + ')', lo: R[3], ink: R[5] };
    }
    function skinBg(k, mimg) { var sk = inst.skinOf(k || 'red', mimg || '', false, ''); return (sk.pat && sk.pat !== 'none' ? sk.pat + ', ' : '') + sk.card; }

    // ---------- 頭像 ----------
    function avHTML(who, cls) {
      var ch = chOf(who), C = (inst.CH && inst.CH[who]) || {}, src = ch?.avatar || '';
      if (local(src)) {
        const bg = W.uploadFill?.(src, true);
        if (bg) return '<span class="xp-av ' + (cls || '') + '" style="background:' + esc(bg) + '">' + esc(C.mark || 'TA') + '</span>';
        src = '';
      }
      if (src) return '<span class="xp-av ' + (cls || '') + '" style="background-image:' + esc(cssURL(src)) + '"></span>';
      return '<span class="xp-av ' + (cls || '') + '" style="background:' + esc(C.bg || '#8EA2FF') + ';color:' + esc(C.ink || '#fff') + '">' + esc(C.mark || Array.from(nameOf(who)).slice(-1)[0] || 'TA') + '</span>';
    }
    function meAvHTML(cls) {
      var src = inst.imgs && inst.imgs.meav;
      return src ? '<span class="xp-av ' + (cls || '') + '" style="background-image:' + esc(cssURL(src)) + '"></span>' : '<span class="xp-av ' + (cls || '') + '" style="background:linear-gradient(135deg,#FFD6E4,#C7B8FF);color:#4A2A5A">我</span>';
    }

    // ---------- 浮層 ----------
    var stack = [];
    function overlay(cls, html, label) {
      var el = document.createElement('div');
      el.className = 'xp-ov ' + cls;
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
      if (label) el.setAttribute('aria-label', label);
      el.innerHTML = html;
      root.appendChild(el);
      stack.push(el);
      requestAnimationFrame(function () { requestAnimationFrame(function () { if (!el.__closing) el.classList.add('xp-in'); }); });
      setTimeout(function () { if (el.__closing || !el.isConnected) return; var f = el.querySelector('[data-focus]') || el.querySelector('button'); if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }, 60);
      return el;
    }
    function closeOv(el, then) {
      if (!el || el.__closing) return;
      el.__closing = true;
      const image=el.classList.contains('xp-view') && el.querySelector('.xp-view-in img');
      const returning=image && window.WarmthMotion?.collapseImage(image);
      if (returning) { el.classList.add('wm-returning');el.inert=true; }
      el.classList.remove('xp-in'); el.classList.add('xp-out');
      stack = stack.filter(function (x) { return x !== el; });
      const finish=()=>{el.remove(); if (then) then();};
      if (returning) returning.finished.then(finish,finish);
      else setTimeout(finish, REDUCE || window.WarmthMotion?.still() ? 10 : 300);
    }
    document.addEventListener('keydown', function (e) {
      if (e.defaultPrevented || e.isComposing || (e.key !== 'Escape' && e.key !== 'Tab')) return;
      if (stack.length) {
        if (e.key !== 'Escape') return;
        var top = stack[stack.length - 1];
        if (top.__esc) top.__esc(); else closeOv(top);
        return;
      }
      if (chatLayer(inst.state) !== 'more') return;
      const close = root.querySelector('.cr-tools-close');
      if (!close) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        close.click();
        return;
      }
      const last = root.querySelector('.cr-tools .cr-tool:last-child');
      if (last && (e.shiftKey ? e.target === close : e.target === last)) {
        e.preventDefault();
        (e.shiftKey ? last : close).focus();
      }
    });

    // ============================================================
    // 訊息畫成卡片：照片、語音、表情包、分享卡
    // ============================================================
    var vstate = { id: null, st: '' }, song = { id: null }, txOpen = new Map(), vfail = {}, vrate = 1, rateNow = 1;
    function transcriptOpen(m) {
      return txOpen.get(keyOf(m)) ?? !!m.voice?.autoText;
    }
    function setTranscript(m, on) {
      var k = keyOf(m), show = on == null ? !transcriptOpen(m) : !!on;
      txOpen.delete(k);
      txOpen.set(k, show);
      if (txOpen.size > 300) txOpen.delete(txOpen.keys().next().value);
      refresh();
      return show;
    }
    try { vrate = Math.max(0.75, Math.min(2, +window.localStorage.getItem('warmth.voice.rate') || 1)); } catch (e) { vrate = 1; }
    var IC = {
      heart: 'M12 20.5C5 15.4 3.5 12 3.5 9a4.5 4.5 0 0 1 8.5-2 4.5 4.5 0 0 1 8.5 2c0 3-1.5 6.4-8.5 11.5z',
      music: 'M9 18.5V6l10-2v12.5M9 18.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
      pin: 'M12 21s-6.5-6.1-6.5-11a6.5 6.5 0 1 1 13 0c0 4.9-6.5 11-6.5 11zM12 12.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z',
      bag: 'M5 8h14l-1.2 12H6.2zM9 8V6.5a3 3 0 0 1 6 0V8',
      alarm: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2.5 2M5 3.5 2.5 6M19 3.5 21.5 6',
      play: 'M8 5.5v13l10.5-6.5z', pause: 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z',
      mt: 'M4.5 9.5h15l-1.3 10.2a1.5 1.5 0 0 1-1.5 1.3H7.3a1.5 1.5 0 0 1-1.5-1.3zM8.5 9.5V7.2a3.5 3.5 0 0 1 7 0v2.3M9.5 13.5c.7 1.2 1.5 1.8 2.5 1.8s1.8-.6 2.5-1.8'
    };
    const expandedAgent = new Set();
    const agent = window.top.WarmthAgent;
    if(agent) W.bindHost(()=>agent.on(refresh));
    function cardVM(cd, m, who) {
      var k = cd.kind, nm = nameOf(who);
      if (k === 'gift' && inst.__giftVM) return inst.__giftVM(cd, m, who);   // 禮物（chat-gift.js）
      if (k === 'music') {
        var sg = cd.song || {}, art = photoFill(sg.artwork), on = song.id === m.id;
        return { xCardCls: 'xp-music' + (on ? ' xp-on' : ''), xCardIc: on ? IC.pause : (sg.previewUrl ? IC.play : IC.music), xCardArt: art || 'linear-gradient(135deg, #FF8FB1, #9D8CFF)',
          xCardT: cd.title || '一首歌', xCardS: cd.artist || '分享了一首歌', xCardF: on ? '試聽中 · 點一下停止' : sg.previewUrl ? '點一下試聽' : '音樂', xCardAria: '歌曲：' + (cd.title || '') + (cd.artist ? '，' + cd.artist : '') };
      }
      if (k === 'bond') {
        var bt = cd.t || '好友', bs = bondState(who);
        return { xCardCls: 'xp-bond xp-b-' + bs, xCardIc: IC.heart, xCardArt: '', xCardT: '想和你建立' + bt + '關係', xCardS: bs === 'pending' ? '專屬權益等你解鎖 ›' : bs === 'accepted' ? '你們成為' + bt + '了' : '你說想再想想', xCardF: bs === 'pending' ? '回應' : bs === 'accepted' ? '已同意' : '再想想',
          xCardAria: nm + ' 想和你建立' + bt + '關係，' + (bs === 'pending' ? '點一下回應' : bs === 'accepted' ? '已同意' : '你說再想想') };
      }
      if (k === 'couple_invite') {   // 情侶空間的邀請：點開 os/Couple.html 接受或再想想
        var cs = /^(accepted|declined|expired)$/.test(cd.st) ? cd.st : 'pending';
        return { xCardCls: 'xp-bond xp-couple xp-b-' + cs, xCardIc: IC.heart, xCardArt: '', xCardT: '情侶空間邀請', xCardS: cs === 'pending' ? '存回憶、換情頭 ›' : cs === 'accepted' ? '空間開好了 ›' : cs === 'declined' ? '你說想再想想' : '這封邀請過期了',
          xCardF: cs === 'pending' ? '去看看' : cs === 'accepted' ? '已答應' : cs === 'declined' ? '再想想' : '已過期', xCardAria: nm + ' 邀請你一起建立情侶空間，' + (cs === 'pending' ? '點一下打開情侶空間回應' : cs === 'accepted' ? '你已經答應了，點一下打開情侶空間' : cs === 'declined' ? '你說再想想' : '邀請已過期') };
      }
      if (k === 'location') return { xCardCls: 'xp-loc', xCardIc: IC.pin, xCardArt: '', xCardT: cd.place || '位置', xCardS: cd.note || (cd.by === 'user' ? '你傳的位置' : nm + ' 傳來的位置'), xCardF: '位置', xCardAria: '位置：' + (cd.place || '') };
      if (k === 'order') {   // 以前的外賣訊息：沒送到的也不會再送了（過了預計時間就當作送到）
        var done = cd.status === 'delivered' || (+cd.deliverAt > 0 && +cd.deliverAt <= Date.now());
        return { xCardCls: 'xp-order', xCardIc: IC.bag, xCardArt: '', xCardT: done ? '外賣已送達' : cd.by === 'user' ? '你幫 TA 點了外賣' : nm + ' 幫你點了外賣', xCardS: (cd.items || []).join('、') || cd.content || '', xCardF: done ? '趁熱吃' : cd.deliverAt ? '預計 ' + hm(cd.deliverAt) + ' 送達' : '配送中', xCardAria: '外賣：' + (cd.items || []).join('、') };
      }
      if (k === 'mtplan') {   // 美團外賣清單（os/meituan-agent.js）：只是清單，你自己到美團挑店付款
        var its = (cd.items || []).map(function (x) { return x.name + (x.qty > 1 ? '×' + x.qty : ''); }), bd = +cd.budget || 0;
        return { xCardCls: 'xp-mt', xCardIc: IC.mt, xCardArt: '', xCardT: '美團外賣清單', xCardS: its.join('、') || cd.keyword || cd.content || '', xCardF: bd ? bd + ' 元內' : '美團',
          xCardAria: nm + ' 幫你配的美團外賣清單：' + (its.join('、') || cd.keyword || '') + (bd ? '，預算 ' + bd + ' 元內' : '') + '，點開看清單' };
      }
      if (k === 'agent') {
        const actor=(chOf(who)||{}).id || who;
        const job=actor===cd.actor && agent?.inspect(cd.ref,actor), open=job && expandedAgent.has(cd.ref);
        const setup=actor===cd.actor && cd.ref==='settings' && !!inst.__chatSettings;
        const title=job ? job.state+' · '+job.steps.length+' 個工具' : '智能代理';
        const action=job?(open?'管理任務 ›':'展開 ⌄'):setup?'開啟設定 ›':'前往代理中心 ›';
        return {xCardCls:'xp-agent'+(open?' xp-expanded':''),xCardIc:'M4 8V4h4M16 4h4v4M4 16v4h4M16 20h4v-4M9 12h6', xCardArt:'',
          xCardT:title, xCardS:open?job.steps.map(s=>(agent.tools[s.id]?.[0]||s.id)+' · '+s.state+
            (s.output?'\n'+s.output:'')+'\n'+s.id+(s.ms!=null?' · '+s.ms+' ms':'')).join('\n\n')+(job.error?'\n'+job.error:''):'',
          xCardF:action,xCardAria:title+'，'+action};
      }
      if (k === 'flow') {
        var draft = cd.target === 'draft';
        return { xCardCls:'xp-flow', xCardIc:'M3 3h6v6H3zM15 15h6v6h-6zM9 6h6q3 0 3 3v6M6 9v6q0 3 3 3h6', xCardArt:'',
          xCardT:draft?'工作流草稿':'工作流執行紀錄', xCardS:draft?'檢查節點與發布設定':'查看進度、待確認操作與結果', xCardF:'Flow Studio · 本機', xCardAria:'打開本機 Flow Studio' };
      }
      if (k === 'dyfeed') {   // 抖音影片（os/douyin-together.js）：TA 用萬物互聯的工具找到的，點開是一起刷的播放器
        var dv = cd.items || [], d0 = dv[0] || {}, dcv = /^https:\/\//.test(String(d0.cv || '')) ? String(d0.cv) : '';
        return { xCardCls: 'xp-dy', xCardIc: IC.play, xCardArt: (dcv ? 'linear-gradient(180deg, rgba(0, 0, 0, .05), rgba(0, 0, 0, .38)), ' + cssURL(dcv) + ' center/cover, ' : '') + 'linear-gradient(150deg, #25F4EE, #161823 45%, #FE2C55)',
          xCardT: dv.length > 1 ? '一起刷抖音 · ' + dv.length + ' 支' : '一起看這支抖音', xCardS: (d0.d || '抖音影片') + (d0.a ? '　@' + d0.a : ''), xCardF: '抖音',
          xCardAria: nm + ' 找到 ' + (dv.length || 1) + ' 支抖音影片，第一支：' + (d0.d || '') + '，點開一起看' };
      }
      if (k === 'remind') {
        var at = +cd.at || 0;
        return { xCardCls: 'xp-remind', xCardIc: IC.alarm, xCardArt: '', xCardT: (cd.kind === 'call' ? cd.video ? '會打視訊給你' : '會打電話叫你' : '會提醒你') + (at ? ' · ' + hm(at) : ''), xCardS: cd.note || cd.content || '', xCardF: at && new Date(at).toDateString() !== new Date().toDateString() ? (new Date(at).getMonth() + 1) + '/' + new Date(at).getDate() : '提醒', xCardAria: '提醒：' + (cd.note || '') };
      }
      return { xCardCls: '', xCardIc: IC.music, xCardArt: '', xCardT: cd.content || '', xCardS: '', xCardF: '', xCardAria: cd.content || '' };
    }
    function findStk(name) {
      name = String(name || '').trim();
      if (!name || typeof inst.stkAll !== 'function') return '';
      var all = inst.stkAll(), hit = all.find(function (s) { return s.n === name || s.n0 === name; }) ||
        all.find(function (s) { return s.n && (s.n.indexOf(name) >= 0 || name.indexOf(s.n) >= 0); }) ||
        all.find(function (s) { return (s.t || []).indexOf(name) >= 0; });
      return hit ? hit.id : '';
    }
    var BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    function enhance(vm, m, who) {
      if (!vm || !m) return vm;
      var o = { xid: String(m.id), xPic: false, xVoice: false, xCard: false }, txt = String(m.text || '').trim(), mine = m.from === 'me';
      if (m.sid && m.from === 'npc' && inst.__textStreams?.has(m.sid)) o.xStream = m.sid;
      // 照片
      if (m.pic || m.picGrad || m.picCap) {
        var src = m.pic || '', url = photoFill(src, m), box = src ? picBox(src, 176, 232, m) : { w: 168, h: 212 }, cap = String(m.picCap || '');
        var grad = m.picGrad && m.picGrad.length ? 'linear-gradient(160deg, ' + m.picGrad.join(', ') + ')' : 'linear-gradient(160deg, #3B4466, #1B2140)';
        Object.assign(o, { xPic: true, xPicW: box.w, xPicH: box.h, xPicBg: (url ? url + ', ' : '') + grad, xPicCap: cap, xPicCapOn: !url && !!cap,
          xPicAria: (mine ? '我傳的照片' : nameOf(who) + ' 傳的照片') + (cap ? '：' + cap : '') + '，點開看大圖', isImg: false, bub: !!txt });
      }
      // 語音
      if (playable(m)) {
        var dur = Math.max(1, Math.min(m.voice.audio ? 600 : 60, Math.round(+m.voice.dur || 1))), on = vstate.id === m.id, opn = transcriptOpen(m), own = mine && !m.voice.audio;   // own：自己傳的、沒有留原聲
        Object.assign(o, { xVoice: true, bub: false, vkOn: false, vkBars: [], xVoiceW: Math.round(Math.min(212, 82 + dur * 5)), xVoiceDur: dur, xVoiceCls: (mine ? 'xp-me' : 'xp-npc') + (on ? (vstate.st === 'load' ? ' xp-load' : vstate.st === 'pause' ? ' xp-pause' : ' xp-play') : '') + (vfail[m.id] ? ' xp-fail' : ''),
          xVoiceNew: !mine && !heard[keyOf(m)] && !on, xVoiceTx: m.voice.tx || (m.voice.noText ? '這段語音沒有轉成文字，TA 只知道你傳了語音' : '（沒有文字）'), xVoiceTxOn: opn, xVoiceTtT: opn ? '收起' : '轉文字', xVoiceTtA: opn ? '收起文字' : '把語音轉成文字',
          xVoiceAria: (mine ? '我的語音 ' : nameOf(who) + ' 的語音 ') + dur + ' 秒，' + (own ? '點一下看文字' : on ? '點一下停止' : '點一下播放') });
        if (VFX()) { try { var vx = VFX().vm(m, chOf(who), mine); if (vx) { if (vx.xVfxOn) { o.xVoiceCls += ' xp-hasfx'; o.xVoiceAria += '（' + vx.xVfx.map(function (f) { return f.t; }).join('、') + '）'; } Object.assign(o, vx); } } catch (e) { /* 標籤畫不出來就照舊 */ } }
      }
      // 分享卡
      if (m.card) Object.assign(o, cardVM(m.card, m, who), { xCard: true, bub: false });
      // 表情包：AI 的（網址）、自己傳過的（這台裝置記得是哪一張）、內建的（用名字對）
      if (m.type === 'stk' && !vm.isStk) {
        if (m.stkUrl) {
          const su = m.stkUrl, preview = local(su);
          if (!preview) measure(su, su, m);
          const sb = picBox(su, 124, 124, m);
          if (preview) o.xStkFill = photoFill(su).replace('/ cover', '/ contain');
          Object.assign(o, { isStk: true, bub: false, stkUrl: preview ? BLANK : su, stkW: sb.w, stkH: sb.h, stkAria: '表情：' + (m.stkName || '') + '，點開看大圖', stkTap: function () { if (su) viewer({ src: su, cap: (m.stkName || '') + (m.stkMean ? '｜' + m.stkMean : ''), stk: true }); } });
        } else {
          var sid = m.stkId || findStk(m.stkName);
          if (sid && typeof inst.stkVM === 'function') { var sv = inst.stkVM({ type: 'stk', sid: sid, id: m.id }, who); if (sv && sv.isStk) Object.assign(o, sv); }
        }
      }
      return Object.assign(vm, o);
    }

    // ---------- 加號面板：照片換成真的；加上拍照（紅包封面在紅包裡） ----------
    function tool(n, icon, bg, ic, run) { return { n: n, icon: icon, bg: bg, ic: ic, run: run, btn: true, link: false, href: '' }; }
    function tools(list, who) {
      var out = list.map(function (o) {
        if (o.n === '照片') return Object.assign({}, o, { run: function () { inst.setState({ sheet: '' }); picSheet(who); } });
        return o;
      });
      var at = out.findIndex(function (o) { return o.n === '照片'; }) + 1 || out.length;
      out.splice(at, 0,
        tool('拍照', 'M4 8h3l1.6-2.5h6.8L17 8h3v11H4zM12 16.6a3.4 3.4 0 1 0 0-6.8 3.4 3.4 0 0 0 0 6.8z', 'rgba(111,180,255,.16)', '#9FCAFF', function () { inst.setState({ sheet: '' }); picSheet(who, 'camera'); }));
      // 紅包封面併進「紅包」（發紅包那頁的「封面設定」）——她 12/12
      // 一起看影片、請 TA 唱歌：快捷鈕拿掉之後放在加號面板
      var c0 = chOf(who);
      if (W.live && agent && c0 && convOf(who)?.type==='direct') {
        const linkTools = [];
        // Both shortcuts use the chat settings editor and its account/role lease.
        if (inst.state.sheet==='more' && inst.__chatSettings && window.top.YWRoleIdentity?.allowsLink(c0.id)) {
          linkTools.push(tool('智能代理','M10 13a5 5 0 0 0 7.1.1l3-3a5 5 0 0 0-7.1-7l-1.7 1.7M14 11a5 5 0 0 0-7.1-.1l-3 3a5 5 0 0 0 7.1 7l1.7-1.7',
            'rgba(106,183,226,.19)','#8CC9FA',function(){
              if (W.instance()!==inst || !W.isCurrentProfile() || inst.state.who!==who || chOf(who)?.id!==c0.id) return;
              inst.setState({sheet:''});
              inst.__chatSettings(who,'agent');
            }));
        }
        linkTools.push(tool('智能輸入','M2 5h20v14H2zM6 10h.5m3.5 0h.5m3.5 0h.5m3.5 0h.5M8 15h8','rgba(86,193,166,.2)','#65C7AD',function(){
          const room=convOf(who)?.id, initial=inst.state.draft;
          const source=document.getElementById('draft');
          if(!room || !source || !W.isCurrentProfile())return;
          // Never replace text, quotes, or a draft typed while Link is open.
          if(initial || source.value || inst.state.replyTo)return flash('請先處理目前的草稿或引用');
          const ticket=agent.stageInput(c0.id,text=>{
            if(!window.frameElement?.isConnected || !W.isCurrentProfile() || inst.state.view!=='chat' ||
              inst.state.who!==who || convOf(who)?.id!==room || chOf(who)?.id!==c0.id ||
              inst.state.draft || inst.state.replyTo || W.instance()!==inst ||
              !source.isConnected || document.getElementById('draft')!==source || source.value)return false;
            // Returning to the chat exposes the textarea before React's next
            // commit. Update the same composer as typing, including its draft
            // store and send/mic state, then mirror it before navigation.
            if(!inst.__editDraft?.(text))inst.setState({draft:text});
            if(inst.state.draft!==text)return false;
            source.value=text;
            return source.value===text;
          });
          if(!ticket)return flash('請先確認智能代理已啟用');
          inst.setState({sheet:''});
          W.go('Agent.html#actor='+encodeURIComponent(c0.id)+'&draft='+ticket);
        }));
        // 保留第一排既有位置，把兩個 Link 入口放在拍照旁邊。
        out.splice(at + 1, 0, ...linkTools);
      }
      if (W.live && window.top.WarmthChatHUD && convOf(who)) {
        out.push(tool('對話浮窗','M3 5h18v14H3zM10 10h8v6h-8z','rgba(106,183,226,.19)','#8CC9FA',function () {
          const c = convOf(who);
          if (!c || W.isCurrentProfile?.() === false) return;
          inst.setState({sheet:''});
          window.top.WarmthChatHUD.settings({id:c.id, title:c.title || c0?.name});
        }));
      }
      if (W.live && c0 && window.top.WarmthToolbox && convOf(who)) {
        out.push(tool('擴充工具','M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v6H3zM17 14v7m-3.5-3.5h7','rgba(106,183,226,.19)','#8CC9FA',function () {
          const conv=convOf(who);
          if (!conv || W.isCurrentProfile?.()===false) return;
          inst.setState({sheet:''});
          window.top.WarmthToolbox.open({role:c0.id,id:conv.id,title:c0.name,
            preview:function (file) {
              if (inst.state.who!==who || W.isCurrentProfile?.()===false || !document.body.isConnected) return;
              picSheet(who,'',file);
            }});
        }));
      }
      if (W.live && c0) out.push(
        tool('一起看影片', 'M4 6h16v10.5H4zM10 9l4.5 2.25L10 13.5zM8 20h8', 'linear-gradient(135deg, rgba(255,140,120,.28), rgba(180,120,255,.24))', '#FFC9B8', function () { inst.setState({ sheet: '' }); try { sessionStorage.setItem('warmth.watch.char', c0.id); } catch (er) { /* 略過 */ } W.go('Watch.html'); }),
        tool('請 TA 唱歌', 'M12 4a2.8 2.8 0 0 1 2.8 2.8v4.4a2.8 2.8 0 0 1-5.6 0V6.8A2.8 2.8 0 0 1 12 4zM6.5 11a5.5 5.5 0 0 0 11 0M12 16.5V20', 'rgba(255,196,110,.18)', '#FFD58A', function () { inst.setState({ sheet: '' }); singFor(who); }),
        // 琴譜（os/Nocturne.html）：帶這位角色過去，請 TA 寫、聽 TA 寫過的
        tool('琴譜', 'M8.7 17.6V7l8-2.2v10.6M8.7 17.6a2.6 2.1 0 1 1-5.2 0 2.6 2.1 0 0 1 5.2 0zM16.7 15.4a2.6 2.1 0 1 1-5.2 0 2.6 2.1 0 0 1 5.2 0z', 'rgba(174,200,245,.2)', '#C6DAFF', function () { inst.setState({ sheet: '' }); try { sessionStorage.setItem('warmth.nocturne.char', c0.id); } catch (er) { /* 略過 */ } W.go('Nocturne.html'); }));
      return out;
    }

    // ---------- 請 TA 唱歌（外殼的 yw-sing.js） ----------
    function singFor(who) {
      var c = chOf(who), Y = null;
      try { Y = window.top.YWSing; } catch (e) { Y = null; }
      if (!Y) { flash('請從 WARMTH OS 主畫面打開完整 App'); return; }
      stopVoice(); stopSong();
      Y.open({ characterId: c && c.id });
    }

    // 在聊天裡請 TA 唱歌（「唱首歌給我聽」「想聽你唱」「sing me a song」）：訊息照常送出，接著打開唱歌，照那句話直接開始寫歌。
    // 判斷跟通話共用外殼的 YWSing.wants（「你會唱歌嗎」「我今天去唱歌」這種不算）；外殼還沒載入時用這裡的簡單版。
    var SING_ASK = /(唱|哼).{0,6}(歌|曲|一段)|sing (me )?(a )?song/i;
    function singAsk(text) {
      var Y = null; try { Y = window.top.YWSing; } catch (e) { Y = null; }
      return Y && typeof Y.wants === 'function' ? !!Y.wants(text) : SING_ASK.test(text);
    }
    if (typeof inst.send === 'function') {
      var prevSend = inst.send;
      inst.send = function (override, cmd) {
        var s0 = inst.state || {}, who0 = s0.who, text = typeof override === 'string' ? override : String(s0.draft || '').trim();
        var r = prevSend.apply(this, arguments);
        if (W.live && !cmd && !r?.localCommand && text && chOf(who0) && singAsk(text)) {
          setTimeout(function () {
            var Y = null; try { Y = window.top.YWSing; } catch (e) { Y = null; }
            if (Y && inst.state.who === who0) { stopVoice(); stopSong(); Y.open({ characterId: chOf(who0).id, ask: text, autoTheme: 5 }); }
          }, 1400);
        }
        return r;
      };
    }

    // ---------- 畫面資料 ----------
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
    var origVals = inst.renderVals;
    // 後端傳來的關係邀請卡：狀態（還沒回應／已同意／再想想）照本機的回應紀錄顯示
    function bondState(who) {
      var B = window.WarmthBond, ch = who && chOf(who), inv = B && B.inv && ch ? B.inv(ch) : null;
      return inv ? inv.st : 'pending';
    }
    // 快捷鈕不用 emoji：開頭的 emoji 拿掉，改用線條圖示（ic）
    function noEmoji(t) { return String(t || '').replace(/^(?:[\u2190-\u2BFF\u2600-\u27BF\uFE0F\u200D\s]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|\uD83E[\uDC00-\uDFFF])+/, ''); }
    // Keep the microphone, send action and keyboard state in the same composer.
    // Whitespace-only drafts still allow the microphone.
    inst.__composerState = function (draft) {
      var has = !!String(draft || '').trim(), mic = !has && canMic();
      return { draft: draft, sendOp: has ? 1 : .4, sendT: has ? 'scale(1)' : 'scale(.88)',
        xmic: { on: mic, sendD: mic ? 'none' : '' } };
    };
    function chatLayer(s) {
      if (s?.view !== 'chat') return '';
      if (s.side || s.prof) return 'detail';
      return s.sheet === 'more' ? 'more' : '';
    }
    let layer = chatLayer(inst.state);
    inst.renderVals = function () {
      var v = origVals.apply(this, arguments);
      try {
        var s = inst.state, who = s.who, list = (s.threads && s.threads[who]) || [];
        const room = !!(W.live && s.view === 'chat' && !s.side && !s.prof);
        const nextLayer = chatLayer(s);
        if (layer !== nextLayer) { layer = nextLayer; queueMicrotask(syncDetail); }
        if (vstate.id || clipDownloads.size || controlsWho !== who || controlsView !== s.view || controlsTyping !== s.typing || !stopBtn?.hidden) {
          controlsWho = who; controlsView = s.view; controlsTyping = s.typing;
          queueControls();
        }
        if (v && Array.isArray(v.msgs)) v.msgs = v.msgs.map(function (vm, i) { return enhance(vm, list[i], who); });
        if (v && Array.isArray(v.tools)) v.tools = tools(v.tools, who);
        v.xmic = inst.__composerState(s.draft).xmic;
        // 快捷鈕最前面加「請 TA 唱歌」（真的角色才有）
        var chS = chOf(who);
        if (W.live && chS && v && Array.isArray(v.chips) && v.chips.length && !v.chips.some(function (c) { return c && c.__sing; })) {
          var hl = v.chips[0], LN = (function () { try { return window.top.YWLen; } catch (e) { return null; } })(), OFF = (function () { try { return window.top.YWOfficial; } catch (e) { return null; } })();
          if (room && window.WarmthBond && !v.chips.some(function (c) { return c && c.__bond; })) {
            var bt = String(window.WarmthBond.chipText(chS) || ''), binv = /^💌/.test(bt);
            v.chips = [{ __bond: true, name: noEmoji(bt), ic: binv ? 'M4 6.5h16v11H4zM4.5 7l7.5 5.6L19.5 7' : 'M12 19.5s-7-4.3-7-9.6A3.9 3.9 0 0 1 12 7.6a3.9 3.9 0 0 1 7 2.3c0 5.3-7 9.6-7 9.6z', icD: 'block', icC: '#E5719A', bg: hl.bg, ring: hl.ring, ink: hl.ink, run: function () { window.WarmthBond.open(chS); } }].concat(v.chips);
          }
          if (LN && OFF && OFF.base && !v.chips.some(function (c) { return c && c.__len; })) {
            var cl = LN.by(LN.get());
            // 發送前預估：這個長度在額度內最多扣幾次（寫完照實際字數結算）
            v.chips = [{ __len: true, name: cl.name + ' · ' + (LN.pts ? '預估 ≤' + LN.pts(cl) + ' 次' : cl.rc + ' RC'), ic: 'M5 7.5h14M5 12h10M5 16.5h6', icD: 'block', icC: '#5B7FD1', run: function () { LN.sheet(); }, bg: hl.bg, ring: hl.ring, ink: hl.ink }].concat(v.chips);
          }
          // 「請 TA 唱歌」「一起看影片」不放在快捷鈕（使用者要求拿掉）；改放在加號面板（tools()）
          // Live2D 形象不再單獨開一頁：直接在視覺小說模式裡站上舞台（vn.js）
        }
      } catch (e) { console.warn('[chat-plus]', e); }
      return v;
    };

    // ---------- 點擊：照片、語音、轉文字、卡片 ----------
    function msgOf(xid) { var who = inst.state.who; return (inst.state.threads[who] || []).find(function (m) { return String(m.id) === String(xid); }) || null; }
    root.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-xmid]');
      if (!b || !root.contains(b)) return;
      var m = msgOf(b.getAttribute('data-xmid')), who = inst.state.who;
      if (!m) return;
      if (b.classList.contains('xp-pic')) {
        if (inst.__pics && inst.__pics.tap(m, who, b)) return;   // 一疊裡的、影片：可以左右看、可以播放
        var u = m.pic || '';
        if (u) viewer({ source:b, src: u, cap: m.text || m.picCap || '', mine: m.from === 'me' });
        else if (m.picCap) viewer({ src: '', grad: m.picGrad, cap: m.picCap });
      } else if (b.classList.contains('xp-voice')) {
        if (m.from === 'me' && !m.voice.audio) { setTranscript(m); }
        else playVoice(m, who);
      } else if (b.classList.contains('xp-vredo')) {   // 重唱：換一個版本再唱一次（唱的段落）
        if (VFX()) VFX().redo(m);
        if (vstate.id === m.id) stopVoice();
        playVoice(m, who);
      } else if (b.classList.contains('xp-vtt')) {
        if (m.voice && m.voice.noText && !transcriptOpen(m)) lateText(m, who);
        else setTranscript(m);
      } else if (b.classList.contains('xp-card')) {
        cardTap(m, who, e);
      }
    });
    function cardTap(m, who, e) {
      var cd = m.card || {};
      if (cd.kind === 'music') { if (cd.song && cd.song.previewUrl) playSong(m); else if (host && host.music) { if (host.music.configured) host.music.open(); else host.music.setup(); } else flash('打開音樂一起聽'); }
      else if (cd.kind === 'bond') { var cb = chOf(who); if (cb && window.WarmthBond) window.WarmthBond.open(cb); }
      else if (cd.kind === 'couple_invite') { if (cd.st === 'pending' || cd.st === 'accepted') W.go('Couple.html' + (cd.st === 'pending' && cd.inviteId ? '#invite=' + encodeURIComponent(cd.inviteId) : '')); else flash(cd.st === 'declined' ? '你說想再想想；之後 TA 可能會再問一次' : '這封邀請過期了'); }
      else if (cd.kind === 'mtplan') mtSheet(m, who);
      else if (cd.kind === 'agent') {
        const actor=(chOf(who)||{}).id || who;
        if (actor!==cd.actor || !/^(settings|[0-9a-f]{32})$/.test(cd.ref)) return flash('這張卡片無法使用');
        if(cd.ref==='settings' && inst.__chatSettings) return inst.__chatSettings(who,'agent');
        if (!expandedAgent.has(cd.ref) && agent?.inspect(cd.ref,actor)) { expandedAgent.add(cd.ref); refresh(); return; }
        const expanded=expandedAgent.delete(cd.ref);
        refresh();
        if(expanded && e.detail && !e.target.closest('.xp-cft'))return;
        W.go('Agent.html#actor='+encodeURIComponent(actor)+'&job='+cd.ref);
      }
      else if (cd.kind === 'flow') {
        var actor = (chOf(who)||{}).id || who;
        if (cd.actor !== actor || !/^(run|draft)$/.test(cd.target) || !/^[a-zA-Z0-9_-]{1,160}$/.test(cd.ref)) return flash('這張卡片無法使用');
        W.go('Flow.html#chat=' + cd.target + '&id=' + cd.ref + '&actor=' + encodeURIComponent(actor));
      }
      else if (cd.kind === 'dyfeed') {
        var DYT = null, dch = chOf(who), dcn = convOf(who);
        try { DYT = window.top.YWDouyin; } catch (e) { DYT = null; }
        if (DYT && DYT.open) {
          var owner=W.draftOwner(), frame=window.frameElement;
          var valid=function(){
            return voiceVisible && W.isCurrentProfile() && W.draftOwner()===owner &&
              (!frame || frame.isConnected) && inst.state.who===who && inst.state.view==='chat' &&
              (convOf(who)?.id || convOf(who) || '')===((dcn && (dcn.id||dcn))||'');
          };
          DYT.open({items:cd.items || [],cid:(dch && dch.id)||who,
            convId:(dcn && (dcn.id||dcn))||'',name:nameOf(who),avatar:(dch && dch.avatar)||''},valid);
        }
        else flash('一起刷抖音要在餘溫裡打開');
      }
      else if (cd.kind === 'location') flash((cd.by === 'user' ? '你' : nameOf(who)) + ' 在「' + (cd.place || '') + '」' + (cd.note ? '：' + cd.note : ''));
      else if (cd.kind === 'remind') flash((cd.kind === 'call' ? '到時候會打' + (cd.video ? '視訊' : '電話') + '給你' : '到時候會提醒你') + (cd.note ? '：' + cd.note : ''));
    }

    // ---------- 美團外賣清單（TA 配的；你自己到美團挑店、填地址、付款）----------
    var MT_URL = 'https://h5.waimai.meituan.com/';
    function copyText(t) {
      var old = function () {
        var ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
        document.body.appendChild(ta); ta.select(); try { ta.setSelectionRange(0, t.length); document.execCommand('copy'); } catch (e) { /* 略過 */ } ta.remove();
      };
      try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(t).catch(old); return; } } catch (e) { /* 略過 */ }
      old();
    }
    function mtText(cd, who) {
      var lines = ['美團外賣清單（' + nameOf(who) + ' 幫你配的）'];
      (cd.items || []).forEach(function (x) { lines.push('・' + x.name + ' ×' + (x.qty || 1) + (x.note ? '（' + x.note + '）' : '')); });
      lines.push('搜尋：' + (cd.keyword || '') + (+cd.budget ? '｜預算 ' + (+cd.budget) + ' 元內' : ''));
      return lines.join('\n');
    }
    function mtSheet(m, who) {
      var cd = m.card || {}, its = cd.items || [], bd = +cd.budget || 0;
      var list = its.map(function (x, i) {
        return '<li style="--i:' + i + '"><span class="xp-mt-q">×' + Math.max(1, +x.qty || 1) + '</span><span class="xp-mt-n"><b>' + esc(x.name) + '</b>' + (x.note ? '<small>' + esc(x.note) + '</small>' : '') + '</span></li>';
      }).join('') || '<li style="--i:0"><span class="xp-mt-n"><b>' + esc(cd.keyword || '') + '</b></span></li>';
      var el = overlay('xp-sheet xp-mtv', '<div class="xp-scrim" data-x="close"></div><div class="xp-panel" role="document"><div class="xp-grab" aria-hidden="true"></div>' +
        '<div class="xp-mt-hd"><span class="xp-mt-logo">' + svgI(IC.mt, 24) + '</span><div><h3>美團外賣清單</h3><p>' + esc(nameOf(who)) + ' 幫你配的' + (cd.reason ? '・' + esc(cd.reason) : '') + '</p></div></div>' +
        '<ul class="xp-mt-list">' + list + '</ul>' +
        '<div class="xp-mt-meta"><span>' + svgI('M10.5 17.5a7 7 0 1 1 0-14 7 7 0 0 1 0 14zM15.6 15.6l4.4 4.4', 14) + '搜尋「' + esc(cd.keyword || '') + '」</span>' + (bd ? '<span>預算 ' + bd + ' 元內</span>' : '') + '</div>' +
        '<div class="xp-row"><button type="button" class="xp-b2" data-x="copy">' + svgI('M8.5 8.5h10v11h-10zM5.5 15.5v-11h10', 17) + '複製清單</button><button type="button" class="xp-go xp-mt-go" data-x="open" data-focus>去美團搜尋</button></div>' +
        '<p class="xp-note">餘溫不會幫你下單或付款。店家、價格、配送費和優惠以美團為準，收件地址只在美團裡填。美團外賣目前只配送中國大陸地區。</p></div>', '美團外賣清單');
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-x]'); if (!b) return;
        var x = b.getAttribute('data-x');
        if (x === 'close') closeOv(el);
        else if (x === 'copy') { copyText(mtText(cd, who)); flash('清單已複製'); }
        else if (x === 'open') {
          // 先複製關鍵字（要在點擊當下做，iPhone 才允許），再開美團外賣網頁版；有裝 App 的話網頁上可以再跳過去
          copyText(cd.keyword || (its[0] && its[0].name) || '');
          try { window.open(MT_URL, '_blank', 'noopener'); } catch (er) { /* 略過 */ }
          flash('已複製「' + (cd.keyword || '') + '」，到美團的搜尋框貼上');
          closeOv(el);
        }
      });
    }

    // ---------- 大圖 ----------
    inst.__xpViewer = viewer;   // 通話留影（chat-call.js）也用這一個
    function viewer(o) {
      var bg = o.src ? '' : (o.grad && o.grad.length ? 'linear-gradient(160deg, ' + o.grad.join(', ') + ')' : 'linear-gradient(160deg, #3B4466, #1B2140)');
      var el = overlay('xp-view' + (o.stk ? ' xp-stk' : ''), '<div class="xp-view-bd" aria-hidden="true"></div><div class="xp-view-in"' + (o.src ? ' aria-label="兩指或雙擊放大，往下滑關閉"' : '') + '>' +
        (o.src ? '<img alt="' + esc(o.cap || '圖片') + '" hidden><span class="xp-pv-spin" role="status" aria-label="讀取中"></span>' : '<div class="xp-view-ph" style="background:' + esc(bg) + '"><span>' + esc(o.cap || '') + '</span></div>') +
        '</div>' + (o.cap && o.src ? '<p class="xp-view-cap">' + esc(o.cap) + '</p>' : '') +
        '<div class="xp-view-bar"><button type="button" data-x="close" data-focus aria-label="關閉">' + svgI('M6 6l12 12M18 6L6 18', 20) + '</button>' +
        (o.src && !o.stk ? '<a class="xp-view-save" hidden download="warmth-photo.jpg" aria-label="存到裝置">' + svgI('M12 4v11M7 10.5l5 5 5-5M5 19.5h14', 20) + '</a>' : '') + '</div>', '圖片');
      // 手勢交給 os/pinch-view.js：兩指縮放、雙擊放大、放大後拖動、往下滑關閉；圖片區的單擊也由它判斷（要先排除雙擊）
      var stage = el.querySelector('.xp-view-in'), pic = stage.firstElementChild, gest = null;
      let cancel, offOwner;
      const release = inst.__pics?.holdPreviews?.([o.src]);
      const download = el.querySelector('.xp-view-save');
      function shut() {
        cancel?.();
        offOwner?.();
        if (gest) { gest.destroy(); gest = null; }
        closeOv(el, release);
      }
      el.__esc = shut;
      offOwner = W.onOwnerChange(shut);
      function ready(url) {
        if (el.__closing) return;
        if (o.src) {
          if (!url) { failed(); return; }
          pic.onerror = failed;
          pic.src = url;
          pic.hidden = false;
          stage.querySelector('.xp-pv-spin')?.remove();
          if (download) { download.href = url; download.hidden = false; }
        }
        if (o.source && pic) window.WarmthMotion?.expandImage(pic,o.source);
        if (window.YWPinch && pic) {
          gest = window.YWPinch.attach(stage, pic, {
            zoom: !!o.src, backdrop: el.querySelector('.xp-view-bd'),
            fade: [el.querySelector('.xp-view-cap'), el.querySelector('.xp-view-bar')],
            onTap: shut, onClose: shut
          });
        }
      }
      function failed() {
        if (el.__closing) return;
        if (gest) { gest.destroy(); gest = null; }
        if (download) { download.hidden = true; download.removeAttribute('href'); }
        pic.onerror = null;
        pic.hidden = true;
        stage.querySelector('.xp-pv-spin')?.remove();
        if (stage.querySelector('[data-retry]')) return;
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.dataset.retry = '';
        retry.className = 'xp-view-retry';
        retry.textContent = '圖片讀取失敗，點此重試';
        retry.addEventListener('click', event => {
          event.stopPropagation();
          retry.remove();
          stage.insertAdjacentHTML('beforeend', '<span class="xp-pv-spin" role="status" aria-label="讀取中"></span>');
          cancel?.();
          cancel = watchMedia(o.src, ready);
        },{ once:true });
        stage.appendChild(retry);
      }
      if (!el.__closing) cancel = watchMedia(o.src, ready);
      el.addEventListener('click', function (e) {
        if (e.target.closest('a')) return;
        if (gest && stage.contains(e.target)) return;   // 圖片區已經由手勢處理
        shut();
      });
    }

    // ============================================================
    // 傳照片：讓 TA 看看（AI 看圖）
    // 縮圖、轉檔都交給最上層的 os/see.js（WarmthSee.prep：一律重新編碼、拿掉 EXIF 與 GPS、認得 HEIC）；載不到才用下面的 shrink
    // ============================================================
    function seeLib() {
      var T = window;
      try { if (window.top && window.top.document) T = window.top; } catch (e) { T = window; }
      if (T.WarmthSee) return Promise.resolve(T.WarmthSee);
      if (T.__wsLoad) return T.__wsLoad;
      T.__wsLoad = new Promise(function (res) {
        try {
          var s = T.document.createElement('script');
          s.src = new URL('see.js', location.href).href;
          s.onload = function () { res(T.WarmthSee || null); };
          s.onerror = function () { T.__wsLoad = null; res(null); };
          T.document.head.appendChild(s);
        } catch (e) { T.__wsLoad = null; res(null); }
      });
      return T.__wsLoad;
    }
    function prepPic(file, purpose, more) {
      return seeLib().then(function (S) {
        if (S) return S.prep(file, Object.assign({ purpose: purpose }, more));
        return shrink(file, purpose === 'doc' ? 2400 : 1600, purpose === 'doc' ? 0.9 : 0.85).then(function (b) { return { ok: true, blob: b }; }, function (e) { return { ok: false, text: e && e.message || '這張圖讀不出來' }; });
      });
    }
    // TA 的模型看不看得懂圖（後端照角色用的模型、以及「這個服務看不到圖」的記號判斷）；問不到就當看得懂
    // 記 20 秒；在「AI 與語音」改了服務（那頁會寫 warmth.ai.rev）就馬上重問
    var seesC = {};
    window.addEventListener('storage', function (e) { if (e && e.key === 'warmth.ai.rev') seesC = {}; });
    function sees(who) {
      var c = chOf(who);
      if (!c) return Promise.resolve(true);
      var h = seesC[c.id];
      if (h && Date.now() - h.at < 20000) return Promise.resolve(h.v);
      return W.api('/api/characters/' + encodeURIComponent(c.id) + '/sees').then(function (r) { var v = !r || r.vision !== false; seesC[c.id] = { v: v, at: Date.now() }; return v; }, function () { return true; });
    }
    function shrink(file, max, q) {
      return new Promise(function (res, rej) {
        var url = URL.createObjectURL(file), im = new Image();
        im.onload = function () {
          try {
            var k = Math.min(1, max / Math.max(im.naturalWidth || 1, im.naturalHeight || 1)), c = document.createElement('canvas');
            c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
            var g = c.getContext('2d'); g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
            c.toBlob(function (b) { URL.revokeObjectURL(url); if (b) res(b); else rej(new Error('這張圖讀不出來')); }, 'image/jpeg', q);
          } catch (e) { URL.revokeObjectURL(url); rej(e); }
        };
        im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('這張圖讀不出來（HEIC 等格式請先轉成 JPG）')); };
        im.src = url;
      });
    }
    function upload(blob) {
      var FD = FormData;
      try { if (window.top && window.top.FormData) FD = window.top.FormData; } catch (e) { FD = FormData; }
      var fd = new FD(); fd.append('file', blob, 'photo.jpg');
      return host.fetch('/api/upload', { method: 'POST', body: fd }).then(function (r) {
        return r.text().then(function (t) { var d = null; try { d = JSON.parse(t); } catch (e) { d = null; } if (!r.ok || !d || !d.url) throw new Error((d && d.error) || '上傳沒有成功'); return d.url; });
      });
    }
    // 傳照片的面板、一次好幾張、影片、疊成一疊都在 chat-pics.js；這裡只留共用的工具
    inst.__xpKit = { overlay: overlay, closeOv: closeOv, esc: esc, svgI: svgI, cssURL: cssURL, flash: flash, nameOf: nameOf, chOf: chOf, convOf: convOf, watchMedia: watchMedia,
      refresh: refresh, seeLib: seeLib, prepPic: prepPic, sees: sees, upload: upload, stopVoice: function () { stopVoice(); }, REDUCE: REDUCE };
    if (inst.__attachPicker) queueMicrotask(inst.__attachPicker);
    window.ywDraftImage?.('draft', function (image) {
      picSheet(inst.state.who, '', image);
    }, flash, function (files) { picSheet(inst.state.who, '', files); });
    function picSheet(who, src, image) {
      if (inst.__openPictures) inst.__openPictures(who, src, image);
      else if (inst.__pics) inst.__pics.open(who, src, image);
      else flash('傳照片的畫面還在載入，等一下再按一次');
    }

    // ============================================================
    // 語音訊息：TA 的聲音（後端 TTS，沒有就瀏覽器朗讀）；連續的語音接著播
    // ============================================================
    var aud = null, SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA=';
    function unlock() {   // iOS：在點擊當下先讓播放器「被使用者啟動過」，之後拿到語音檔才能播
      if (!aud) {
        aud = new Audio(); aud.preload = 'auto';
        aud.addEventListener('timeupdate',()=>{
          // Until the optional waveform module loads, keep progress on the native media clock.
          if (inst.__vk || !vstate.id || !Number.isFinite(aud.duration) || aud.duration<=0 || document.hidden) return;
          const button=root.querySelector('.xp-voice.xp-play:not(.vk-on)');
          if (button?.dataset.xmid===String(vstate.id))
            button.style.setProperty('--wm-played',String(Math.min(1,aud.currentTime/aud.duration)));
        });
      }
      if (!aud.__unlocked) { aud.__unlocked = true; try { aud.src = SILENT; var p = aud.play(); if (p && p.catch) p.catch(function () {}); } catch (e) { /* 略過 */ } }
      return aud;
    }
    function voiceText(t) { return String(t || '').replace(/[（(][^）)]{0,40}[）)]/g, ' ').replace(/\*[^*]{0,80}\*/g, ' ').replace(/\s+/g, ' ').trim(); }
    function stopAudio() { if (aud) { try { aud.pause(); } catch (e) { /* 略過 */ } aud.onended = aud.onerror = aud.onplaying = null; } try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* 略過 */ } }
    function releaseVoice() {
      var old = vstate;
      vstate = { id: null, st: '' }; rateNow = 1;
      if (old.ctl) old.ctl.abort();
      if (old.url) {
        if (aud && aud.src===old.url) {
          aud.onended=aud.onerror=aud.onplaying=null;
          try {
            if (window.YWVoiceStream?.release) window.YWVoiceStream.release(aud);
            else { aud.pause(); aud.removeAttribute('src'); aud.load(); }
          } catch (_) {}
        }
        URL.revokeObjectURL(old.url);
      }
    }
    var nextVoiceTimer, playingWho, playingView;
    function rememberChat() {
      playingWho = inst.state.who;
      playingView = inst.state.view;
    }
    function stopVoice() { clearTimeout(nextVoiceTimer); if (!vstate.id) return; releaseVoice(); stopAudio(); refresh(); }
    inst.__chatAudioBusy = function () { return !!(vstate.id || song.id); };
    inst.__stopChatAudio = function () { stopVoice(); stopSong(); };
    function stopSong() { if (!song.id) return; song = { id: null }; stopAudio(); refresh(); }
    function ttsServer(ch, text, ctl, file) {
      var vo = ch && ch.data && ch.data.voice;
      if (typeof inst.__ttsFake === 'function') return Promise.resolve(inst.__ttsFake(ch, text));   // 測試用：不連雲端，直接給一段音檔（或 null）
      if (!ch || !host || !host.fetch || (vo && vo.provider === 'browser')) return Promise.resolve(null);
      var stream = !!(!file && ctl && window.YWVoiceStream && window.YWVoiceStream.supported());
      return host.fetch('/api/tts', { signal: ctl ? ctl.signal : undefined, method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: text, characterId: ch.id, stream: stream }) })
        .then(function (r) {
          if (ctl?.signal.aborted) {
            r?.body?.cancel?.().catch(() => {});
            return null;
          }
          if (r && r.status === 200) {
            const api = window.YWVoiceStream;
            if (stream && api.streamed(r)) return r;
            return api?.readClip ? api.readClip(r,ctl?.signal) : r.blob();
          }
          // 雲端語音失敗（金鑰錯、額度用完）：照樣改用瀏覽器朗讀，但這次開啟後只提醒一次，不要默默換掉
          if (r && r.status >= 500 && !ttsWarned) { ttsWarned = true; r.json().then(function (j) { flash('雲端語音沒有成功，先用瀏覽器朗讀' + (j && j.error ? '（' + String(j.error).slice(0, 60) + '）' : '')); }, function () { flash('雲端語音沒有成功，先用瀏覽器朗讀'); }); }
          return null;
        }).catch(function () { return null; });
    }
    var ttsWarned = false;
    function browserSpeak(ch, text, onStart, onEnd) {
      var S = window.speechSynthesis;
      if (!S || !window.SpeechSynthesisUtterance) { flash('這個瀏覽器不能朗讀，先看文字吧'); if (vstate.id) vfail[vstate.id] = true; onEnd(); return; }
      var vo = (ch && ch.data && ch.data.voice) || {}, u = new SpeechSynthesisUtterance(text);
      u.lang = vo.language || 'zh-TW'; u.rate = Math.max(0.5, Math.min(2, (+vo.rate || 1) * rateNow)); u.pitch = Math.max(0, Math.min(2, +vo.pitch || 1));
      var vs = []; try { vs = S.getVoices() || []; } catch (e) { vs = []; }
      var pick = vs.find(function (v) { return vo.browserVoice && v.name === vo.browserVoice; }), N = null;
      try { N = window.top.YWSay || null; } catch (e) { N = null; }
      if (pick) u.voice = pick;
      // 沒選裝置聲音：挑這台裝置最自然、同一種中文、同性別的聲音（外殼的 YWSay；拿不到就照舊挑第一個中文聲音）
      if (N && N.fit) N.fit(u, { who: ch, voices: vs }); else if (!pick) { pick = vs.find(function (v) { return v.lang === u.lang; }) || vs.find(function (v) { return /^zh/i.test(v.lang); }); if (pick) u.voice = pick; }
      u.onstart = onStart; u.onend = onEnd;
      u.onerror = function (ev) { var er = ev && ev.error; if (er && !/cancel|interrupt/.test(er) && vstate.id) { vfail[vstate.id] = true; flash('這則語音沒播成，點一下再試'); } onEnd(); };   // 念不出來：語音條標成「沒播成」，點一下再試
      try { S.cancel(); S.speak(u); } catch (e) { onEnd(); }
    }
    // Messages are replaced on recall, edit or sync. Never pass a stale
    // menu snapshot or a queued next item to the speech provider.
    function playable(m) {
      return !!m?.voice && !m.recalled && !m.hidden && !m.error &&
        (!(m.branchBlocked || m.rejected) || m.from==='me' && m.rejected && !!m.voice.audio);
    }
    function bindVoice(m, who) {
      if (!playable(m)) return null;
      const scope = W.live ? voiceScope(who) : null, id = m.id, sid = m.sid, from = m.from;
      const source = m.voice.audio, text = m.voice.raw || m.voice.tx;
      const config = source ? null : JSON.stringify(chOf(who)?.data?.voice || {});
      const saved = !sid && /^fav-/.test(String(id));
      function matches(live) {
        return playable(live) && live.from===from && (!sid || sid===live.sid) &&
          live.voice.audio===source && (!!source || (live.voice.raw || live.voice.tx)===text);
      }
      function valid(full=true) {
        if (!voiceVisible || inst.state.view!=='chat' || inst.state.who!==who) return false;
        if (W.live && (full ? !voiceFront(scope) : !scope || scope.epoch!==voiceEpoch ||
            convOf(who)?.id!==scope.room || chOf(who)?.id!==scope.role)) return false;
        if (!source && JSON.stringify(chOf(who)?.data?.voice || {})!==config) return false;
        // Voice favourites are independent snapshots with no thread row.
        if (saved) return true;
        return matches(msgOf(id));
      }
      valid.changed=(key,target,row)=>!saved && key===who && target===sid && !matches(row);
      return valid() ? valid : null;
    }
    function voiceStillCurrent(tok) {
      if (vstate.tok !== tok) return false;
      if (vstate.valid()) return true;
      stopVoice();
      return false;
    }
    const clipDownloads = new Map();
    function checkDownloads(cancelAll) {
      for (const [ctrl,valid] of clipDownloads) if (cancelAll || !valid(false)) {
        clipDownloads.delete(ctrl);
        ctrl.abort();
      }
    }
    function voiceChanged(key,sid,row) {
      for (const [ctrl,valid] of clipDownloads) if (valid.changed(key,sid,row)) {
        clipDownloads.delete(ctrl);
        ctrl.abort();
      }
      if (vstate.valid?.changed(key,sid,row)) stopVoice();
    }
    async function voiceFile(m,who) {
      const valid=bindVoice(m,who);
      if (!valid) return null;
      const ctrl=new AbortController();
      clipDownloads.set(ctrl,valid);
      try {
        const text=voiceText(m.voice.raw || m.voice.tx);
        const data=await (m.voice.audio ? ownBlob(m) : text ? ttsServer(chOf(who),text,ctrl,true) : null);
        if (ctrl.signal.aborted || !valid()) throw new DOMException('Voice message changed','AbortError');
        return data;
      } finally { clipDownloads.delete(ctrl); }
    }
    function playVoice(m, who, again) {
      const valid=bindVoice(m,who);
      if (!valid) {
        if (vstate.id && m?.id===vstate.id) stopVoice();
        return;
      }
      if (vstate.id === m.id && !again) {
        // 雲端聲音（有音檔）：點一下暫停、再點一下接著播；裝置朗讀不能可靠地暫停，點一下就是停
        if (vstate.mode === 'audio' && aud && vstate.st === 'play') { try { aud.pause(); } catch (e) { /* 略過 */ } vstate.st = 'pause'; refresh(); return; }
        if (vstate.mode === 'audio' && aud && vstate.st === 'pause') { vstate.st = 'play'; refresh(); var playing = vstate, pr = aud.play(); if (pr && pr.catch) pr.catch(function () { if (vstate === playing) stopVoice(); }); return; }
        stopVoice(); return;
      }
      stopVoice(); stopSong();
      rememberChat();
      if (inst.__stopReadAloud) inst.__stopReadAloud();
      delete vfail[m.id]; rateNow = vrate;
      if (m.voice && m.voice.audio) { playOwn(m,valid); return; }
      var text = voiceText(m.voice && (m.voice.raw || m.voice.tx));
      if (!text) { setTranscript(m, true); return; }
      var a = unlock(), tok = {}, ch = chOf(who), vo = ch && ch.data && ch.data.voice;
      vstate = { id: m.id, st: 'load', tok: tok, valid: valid };
      mark(heard, HEARD, keyOf(m));
      refresh();
      var started = function () { if (!voiceStillCurrent(tok) || vstate.st === 'play') return; vstate.st = 'play'; refresh(); };
      var done = function () { if (vstate.tok !== tok) return; releaseVoice(); refresh(); if (!vfail[m.id]) playNext(m, who); };
      // 聲音效果〔輕笑〕：雲端聲音交給後端換成聽得懂的標籤；瀏覽器朗讀把標記拿掉，不唸出來
      var VF = VFX(), spoken = VF ? VF.plain(text) : text, bch = VF ? VF.moodCh(ch, text) : ch;   // bch：裝置朗讀用語速與音高帶情緒
      if (vo && vo.provider === 'browser') { browserSpeak(bch, spoken, started, done); return; }
      // 有唱的段落：一段一段做（唱的用 TA 的聲音清唱），照順序播
      if (VF && VF.play(m, ch, { audio: a, host: host, tts: function (t) { return ttsServer(ch, voiceText(t)); }, speak: function (t, s0, e0) { browserSpeak(bch, t, s0, e0); }, alive: function () { return vstate.tok === tok; }, started: started, done: done, refresh: refresh })) return;
      var ctl = vstate.ctl = window.AbortController ? new AbortController() : null;
      var measured;
      function peaks(blob) {
        if (measured === blob) return;
        measured = blob;
        try { if (inst.__vkBlob) inst.__vkBlob(m, blob); } catch (e) { /* 保留估算聲波 */ }
      }
      function fallback(blob) {
        if (!voiceStillCurrent(tok)) return;
        if (!blob || !blob.size) { browserSpeak(bch, spoken, started, done); return; }
        peaks(blob);
        vstate.mode = 'audio';
        a.onplaying = started;
        a.onended = a.onerror = done;
        a.src = vstate.url = URL.createObjectURL(blob);
        try { a.defaultPlaybackRate = a.playbackRate = vrate; } catch (e) { /* 略過 */ }
        var p = a.play();
        if (p && p.catch) p.catch(function () {
          if (voiceStillCurrent(tok)) browserSpeak(bch, spoken, started, done);
        });
      }
      ttsServer(ch, text, ctl).then(function (result) {
        if (!voiceStillCurrent(tok)) {
          result?.body?.cancel?.().catch(() => {});
          return;
        }
        if (!result || !result.body) { fallback(result); return; }
        vstate.mode = 'audio';
        window.YWVoiceStream.play(a, result, {
          signal: ctl.signal, rate: vrate, started: started, ended: done, complete: peaks, fallback: fallback,
          failed: function (heardSome) {
            if (vstate.tok !== tok) return;
            if (!heardSome) { fallback(null); return; }
            vfail[m.id] = true;
            flash('語音中斷了，點一下可以重新播放');
            done();
          }
        });
      });
    }
    // ---------- 自己錄的原聲 ----------
    var ownBlobs = new Map();
    // A press belongs to a single profile and conversation even if the
    // active role, branch or tab changes before the last words arrive.
    var voiceFrame=window.frameElement,voiceVisible=true;
    var voiceEpoch=0, voicePreviews=new Map(), voiceJobs=new Set(), pendingUploads=new Map();
    function voiceScope(who) {
      var room=convOf(who)?.id,role=chOf(who)?.id;
      return !room || !role || !W.isCurrentProfile() ? null :
        {who:who,room:room,role:role,owner:W.draftOwner(),epoch:voiceEpoch};
    }
    function voiceOwner(s) {
      return !!s && s.epoch===voiceEpoch && s.owner===W.draftOwner() && W.isCurrentProfile() &&
        host?.ywLock?.writable?.()!==false && W.instance()===inst &&
        (!voiceFrame || voiceFrame.isConnected && voiceFrame===window.frameElement);
    }
    function voiceRoom(s) {
      return voiceOwner(s) && convOf(s.who)?.id===s.room && chOf(s.who)?.id===s.role;
    }
    function voiceFront(s) {
      return voiceVisible && voiceRoom(s) && inst.state.who===s.who && inst.state.view==='chat';
    }
    function voiceDraft(s,text) {
      if (!voiceOwner(s) || !inst.__appendVoiceDraft(s,text) || !voiceFront(s))return;
      setTimeout(function () {
        if (!voiceFront(s) || document.hidden || document.documentElement.classList.contains('wos-hidden'))return;
        var inp=document.getElementById('draft');
        if (inp && inp.getClientRects().length) {
          inp.focus({preventScroll:true});
          try { inp.setSelectionRange(inp.value.length,inp.value.length); } catch (_) {}
        }
      },60);
    }
    function previewClip(clip) {
      var url=URL.createObjectURL(clip.blob);
      voicePreviews.set(url,clip);
      return url;
    }
    function releaseClip(url) {
      if (!voicePreviews.delete(url))return;
      ownBlobs.delete(url);
      URL.revokeObjectURL(url);
    }
    function clearVoice() {
      voiceEpoch++;
      checkDownloads(true);
      if (ses) micEnd('cancel');
      for (var job of voiceJobs)job.abort();
      voiceJobs.clear();
      for (var url of voicePreviews.keys())releaseClip(url);
      for (var entry of ownBlobs.values())entry.ctrl?.abort();
      ownBlobs.clear();
      pendingUploads.clear();
      stopVoice();
    }
    W.onOwnerChange(clearVoice);
    W.bindHost(function () {
      var ownerDoc=window.top.document, names=['yw:owner-leaving','yw:writer-paused','yw:guest-changed'];
      names.forEach(function (name) { ownerDoc.addEventListener(name,clearVoice); });
      return function () { names.forEach(function (name) { ownerDoc.removeEventListener(name,clearVoice); }); };
    });
    window.addEventListener('pagehide',function (event) {
      if (!event.persisted)clearVoice();
      else if(ses)micEnd('cancel');
    });

    // A 25 MB recording should not count the same as a short voice note.
    // Coalesce reads, evict by bytes and age of use, and retain no decoded
    // buffer or completed recording after leaving the foreground.
    function trimClips() {
      var policy=window.WarmthFluid?.policy || host?.WarmthFluid?.policy;
      var small=policy?.lowMemory || navigator.deviceMemory<=4 || navigator.connection?.saveData;
      var bytes=0, count=0, limit=(small?2:8)*1024*1024;
      for (var [key,item] of Array.from(ownBlobs).reverse()) {
        if (item.loading)continue;
        if (!voiceVisible || count>=(small?3:8) || bytes+item.size>limit)ownBlobs.delete(key);
        else { bytes+=item.size; count++; }
      }
    }
    function ownBlob(m) {
      var url=String(m.voice?.audio || '');
      if (!url)return Promise.resolve(null);
      if (!W.isCurrentProfile())return Promise.reject(Error('已切換帳號'));
      if (voicePreviews.has(url))return Promise.resolve(voicePreviews.get(url).blob);
      var old=ownBlobs.get(url);
      if(old) {
        ownBlobs.delete(url);
        ownBlobs.set(url,old);
        return old.read;
      }
      var item={loading:true,size:0,ctrl:new AbortController()};
      var owner=W.draftOwner(),epoch=voiceEpoch;
      var ext=url.split('.').pop().toLowerCase();
      var type={m4a:'audio/mp4',mp4:'audio/mp4',ogg:'audio/ogg',wav:'audio/wav',mp3:'audio/mpeg',aac:'audio/aac'}[ext] || 'audio/webm';
      ownBlobs.set(url,item);
      item.read=(async function () {
        try {
          var opts={signal:item.ctrl.signal};
          var res=await (/^blob:/.test(url)||!host?.fetch ? fetch(url,opts) : host.fetch(url,opts));
          if (!res?.ok)throw Error('lost');
          var blob=await res.blob();
          if (epoch!==voiceEpoch || !W.isCurrentProfile() || owner!==W.draftOwner() || item.ctrl.signal.aborted)
            throw Error('已切換帳號');
          item.size=blob.size;
          item.loading=false;
          trimClips();
          return /^blob:/.test(url) || blob.type===type ? blob : blob.slice(0,blob.size,type);
        }catch(e){
          if(ownBlobs.get(url)===item)ownBlobs.delete(url);
          throw e;
        }finally{item.ctrl=null;}
      })();
      return item.read;
    }
    function playOwn(m,valid) {
      var a = unlock(), tok = {};
      vstate = { id: m.id, st: 'load', tok: tok, mode: 'audio', valid: valid };
      refresh();
      var done = function () { if (vstate.tok !== tok) return; releaseVoice(); refresh(); };
      var bad = function (t) { if (vstate.tok !== tok) return; vfail[m.id] = true; done(); flash(t); };
      ownBlob(m).then(function (b) {
        if (!voiceStillCurrent(tok)) return;
        try { if (inst.__vkBlob) inst.__vkBlob(m, b); } catch (e) { /* 聲波照估算的畫 */ }
        a.onplaying = function () { if (vstate.tok === tok && vstate.st !== 'play') { vstate.st = 'play'; refresh(); } };
        a.onended = done;
        a.onerror = function () { bad('這段錄音在這台裝置上播不出來'); };
        a.src = vstate.url = URL.createObjectURL(b);
        try { a.defaultPlaybackRate = a.playbackRate = vrate; } catch (e) { /* 略過 */ }
        var p = a.play();
        if (p && p.catch) p.catch(function (e) { if (e && e.name === 'AbortError') return; bad('這段錄音沒播成，點一下再試'); });
      }, function () { bad(m.voice.tx ? '錄音已經不在這台裝置上，文字還在' : '錄音已經不在這台裝置上'); });
    }
    // 之前沒有轉成文字的錄音：有雲端聽寫時可以補轉，TA 之後就看得到內容
    var lating=new Set();
    async function lateText(m, who) {
      var Y=sttHost(), s=voiceScope(who);
      if (!m.sid || !Y?.transcribe || !Y.configured) { setTranscript(m,true); return; }
      if (!voiceFront(s) || lating.has(m.sid))return;
      var ctrl=new AbortController(), audio=m.voice.audio, endpoint='/api/messages/'+encodeURIComponent(m.sid)+'/transcript';
      var path=endpoint+'?conversationId='+encodeURIComponent(s.room)+'&characterId='+encodeURIComponent(s.role);
      async function verify() {
        if (!voiceRoom(s) || ctrl.signal.aborted)throw Error('對話已變更');
        var source=await W.api(path,{signal:ctrl.signal});
        if (!voiceRoom(s) || ctrl.signal.aborted || source?.audio!==audio)throw Error('錄音已變更');
      }
      voiceJobs.add(ctrl);
      lating.add(m.sid);
      flash('正在轉成文字…');
      try {
        await verify();
        var blob=await ownBlob(m);
        await verify();
        var t=await Y.transcribe(blob,{hints:hintsOf(who,Y),pri:1,secs:+m.voice.dur||0,signal:ctrl.signal});
        if (!voiceRoom(s) || ctrl.signal.aborted)return;
        t=finish(Y.cleanFinal ? Y.cleanFinal(t) : t,asrLang());
        if (!t) { if (voiceFront(s))flash('這段聽不出說了什麼'); return; }
        if (t.length>4000) { voiceDraft(s,t); return; }
        await W.api(endpoint,{method:'PUT',signal:ctrl.signal,
          body:{text:t,characterId:s.role,conversationId:s.room,audio:audio}});
        if (!voiceRoom(s) || ctrl.signal.aborted)return;
        inst.msgUpd(who,m.id,{voice:Object.assign({},m.voice,{tx:t,raw:t,noText:false})});
        if (voiceFront(s)) { setTranscript(m,true); flash('轉好了，TA 下次回覆就看得到'); }
      }catch(e) {
        if(voiceFront(s) && !ctrl.signal.aborted)flash('沒有轉成功：'+(e?.message && e.message!=='lost'?e.message:'找不到錄音'));
      }finally{
        voiceJobs.delete(ctrl);
        lating.delete(m.sid);
      }
    }

    // 語音條樣式（voice-skin.js）要知道現在播的是哪一則、播到哪：只給讀
    inst.__xpVoice = { state: function () { return vstate; }, audio: function () { return aud; },
      // 給長按選單用：從頭播、停、打開文字、拿音檔（裝置朗讀沒有音檔 → null）、倍速
      restart: function (m, who) { playVoice(m, who, true); }, stop: stopVoice,
      tx: setTranscript, onChange: voiceChanged,
      blob: voiceFile, playable: playable,
      heard: function (m) { return !!heard[keyOf(m)]; }, failed: function (m) { return !!vfail[m.id]; },
      rate: function (v) { if (v != null) { vrate = Math.max(0.75, Math.min(2, +v || 1)); try { window.localStorage.setItem('warmth.voice.rate', String(vrate)); } catch (e) { /* 略過 */ } if (vstate.id) { rateNow = vrate; if (aud && vstate.mode === 'audio') { try { aud.playbackRate = vrate; } catch (e) { /* 略過 */ } } } } return vrate; } };
    function playNext(m, who) {
      if (inst.state.view !== 'chat' || inst.state.who !== who) return;
      var list = inst.state.threads[who] || [], i = list.findIndex(function (x) { return x.id === m.id; }), nx = i >= 0 ? list[i + 1] : null;
      if (playable(nx) && nx.from === 'npc' && !heard[keyOf(nx)]) nextVoiceTimer = setTimeout(function () {
        if (document.hidden || vstate.id || song.id || inst.state.view !== 'chat' ||
            inst.state.who !== who || inst.__readingText || heard[keyOf(nx)]) return;
        const rows = inst.state.threads[who] || [], pos = rows.findIndex(row => row.id===m.id);
        if (pos>=0 && rows[pos+1]?.id===nx.id) playVoice(nx, who);
      }, 280);
    }
    function playSong(m) {
      if (song.id === m.id) { stopSong(); return; }
      stopVoice(); stopSong();
      rememberChat();
      if (inst.__stopReadAloud) inst.__stopReadAloud();
      var a = unlock(), url = m.card.song.previewUrl;
      song = { id: m.id };
      a.onended = a.onerror = function () { if (song.id === m.id) { song = { id: null }; refresh(); } };
      a.onplaying = null;
      a.src = url;
      var p = a.play();
      if (p && p.catch) p.catch(function () { song = { id: null }; refresh(); flash('這首歌沒辦法試聽'); });
      refresh();
    }
    // App 被收起來（外殼先留著，再打開接著用）：停掉語音、試聽和錄音
    window.addEventListener('pagehide', function () { checkDownloads(true); stopVoice(); });
    document.addEventListener('wos:hidden', function () { stopVoice(); stopSong(); if (ses) micEnd('cancel'); });
    // Room changes are committed by renderVals. A microtask sees the final
    // state after a batched render without keeping a playback poll alive.
    var controlsWho, controlsView, controlsTyping, controlsQueued = false;
    function queueControls() {
      if (controlsQueued) return;
      controlsQueued = true;
      queueMicrotask(function () {
        controlsQueued = false;
        var s = inst.state || {};
        if (clipDownloads.size) checkDownloads(false);
        if (vstate.id && vstate.valid && !vstate.valid(false)) stopVoice();
        if ((vstate.id || song.id) && (s.view !== playingView || s.who !== playingWho)) {
          stopVoice(); stopSong();
        }
        syncStop();
      });
    }

    // ============================================================
    // 停止生成：TA 正在回覆（輸入中）時，聊天室底部浮出「停止」；按下就中斷這次生成，已經說出來的部分會留下
    // ============================================================
    var stopBtn = document.createElement('button');
    stopBtn.type = 'button';
    stopBtn.className = 'xp-stopgen';
    stopBtn.hidden = true;
    stopBtn.setAttribute('aria-label', '停止 TA 這次的回覆');
    stopBtn.innerHTML = '<i aria-hidden="true"></i><span>停止回覆</span>';
    root.appendChild(stopBtn);
    var stopping = new Set();
    function activeRoom() {
      var s = inst.state || {};
      if (!voiceVisible || !W.live || !W.isCurrentProfile() || s.view !== 'chat') return;
      return (s.typing === s.who || inst.__generating?.(s.who)) && convOf(s.who)?.id;
    }
    stopBtn.addEventListener('click', async function () {
      var id = activeRoom(), owner = W.draftOwner();
      if (!id || stopBtn.hidden || stopping.has(id)) return;
      var here = function () {
        return voiceVisible && W.isCurrentProfile() && W.draftOwner() === owner &&
          inst.state.view === 'chat' && convOf(inst.state.who)?.id === id;
      };
      stopping.add(id); stopBtn.disabled = true;
      try {
        inst.__finishReveal?.();
        var r = await W.api('/api/generation/stop', { body: { conversationId: id } });
        if (here()) flash(r && r.stopped ? '已停止，這次回覆到這裡為止' : 'TA 已經回完了');
      } catch (_) {
        if (here()) flash('停不下來，請再試一次');
      } finally { stopping.delete(id); syncStop(); }
    });
    var stopFrame = 0, watchStop = null, stopList, stopChips, stopFallback = 0;
    function queuePosition() {
      if (!stopFrame && !stopBtn.hidden) stopFrame = requestAnimationFrame(positionStop);
    }
    function positionStop() {
      stopFrame = 0;
      if (!voiceVisible || stopBtn.hidden) return;
      // 貼著訊息區的下緣：輸入列比較高的排版、表情面板或鍵盤打開時都不會壓到
      var list = root.querySelector('.cr-room .cr-list'), h = root.getBoundingClientRect(), k = (h.height / root.offsetHeight) || 1;
      if (!list) return;
      if (watchStop && list !== stopList) {
        if (stopList) watchStop.unobserve(stopList);
        stopList = list; watchStop.observe(list);
      }
      var y = list.getBoundingClientRect().bottom, chips = root.querySelector('.cr-room .cr-chips'), c = chips && chips.getBoundingClientRect();
      if (watchStop && chips !== stopChips) {
        if (stopChips) watchStop.unobserve(stopChips);
        stopChips = chips;
        if (chips) watchStop.observe(chips);
      }
      if (c && c.height) y = Math.min(y, c.top);   // 訊息區延伸到輸入列後面的排版（照片主題）：以快捷膠囊的上緣為準
      var b = Math.max(8, Math.round((h.bottom - y) / k + 10)) + 'px'; if (stopBtn.style.bottom !== b) stopBtn.style.bottom = b;
    }
    function syncStop() {
      var id = activeRoom(), on = !!id;
      if (stopBtn.disabled !== stopping.has(id)) stopBtn.disabled = stopping.has(id);
      if (on === stopBtn.hidden) stopBtn.hidden = !on;
      if (!on) {
        if (stopFrame) cancelAnimationFrame(stopFrame);
        if (watchStop) watchStop.disconnect();
        if (stopFallback) clearInterval(stopFallback);
        watchStop = stopList = stopChips = null; stopFrame = stopFallback = 0;
        return;
      }
      if (!watchStop && window.ResizeObserver) {
        watchStop = new ResizeObserver(queuePosition);
        watchStop.observe(root);
      }
      if (!watchStop && !stopFallback) stopFallback = setInterval(queuePosition,250);
      queuePosition();
    }
    // A stream can keep generating after the typing dots disappear.
    // Observe the generation boundary even when React skips a render.
    W.on?.(function (ev) {
      if (ev.type === 'typing' || ev.type === 'refresh') queueControls();
    });

    // 附在聊天外框的提示和置頂列，要跟著聊天退到好感、資料卡下方。
    // （右上角原本的虹幣小籤已拿掉：餘額看快捷中心的虹幣浮球和小錢包，yw-quick.js）
    function syncDetail() {
      const active = chatLayer(inst.state);
      root.classList.toggle('xp-chat-detail', !!active);
      const wasOpen = root.classList.contains('xp-chat-more');
      root.classList.toggle('xp-chat-more', active === 'more');
      // 第一幀還在套用 visibility。等面板可見，再把鍵盤焦點帶進來。
      if (active === 'more' && !wasOpen) requestAnimationFrame(() => requestAnimationFrame(() => {
        if (chatLayer(inst.state) !== 'more' || root.querySelector('.cr-sheet')?.contains(document.activeElement)) return;
        root.querySelector('.cr-tools-close')?.focus({preventScroll: true});
      }));
      if (!active && wasOpen && inst.state.view === 'chat' && document.activeElement === document.body)
        root.querySelector('.cr-inbar .cr-plus')?.focus({preventScroll: true});
    }
    syncDetail();
    W.onVisibility(function (on) {
      voiceVisible=on;
      if (!on) { checkDownloads(true); stopVoice(); trimClips(); }
      syncStop();
      syncDetail();
    });

    // ============================================================
    // 按住說話：語音辨識（支援中文、粵語、英日韓），說完送出語音訊息或轉成文字
    // ============================================================
    var LANGS = [['zh-TW', '中文（台灣）'], ['cmn-Hans-CN', '普通話（簡體）'], ['yue-Hant-HK', '粵語'], ['en-US', 'English'], ['ja-JP', '日本語'], ['ko-KR', '한국어']];
    function asrLang() { var v = ''; try { v = LS.getItem('yw_asr_lang') || ''; } catch (e) { v = ''; } return LANGS.some(function (l) { return l[0] === v; }) ? v : (v === 'zh-CN' ? 'cmn-Hans-CN' : 'zh-TW'); }
    function langName(v) { var l = LANGS.find(function (x) { return x[0] === v; }); return l ? l[1] : v; }
    var Q_END = /(嗎|嘛|呢|麼|么|是不是|對不對|好不好|要不要|可不可以|能不能|行不行|有沒有|會不會|是嗎|對吧|什麼|怎麼|怎麼樣|為什麼|為何|哪裡|哪個|哪裡呢|誰|幾點|多少|如何)$/;
    function tidy(parts, lang) {
      var zh = /^(zh|cmn|yue)/.test(lang), out = '';
      parts.forEach(function (sg) {
        sg = String(sg || '').trim(); if (!sg) return;
        if (zh) sg = sg.replace(/([㐀-鿿])\s+(?=[㐀-鿿])/g, '$1');
        if (out && !/[，。！？、,.!?;；：:…~～]$/.test(out)) out += zh || isZh(sg) ? '，' : ', ';
        out += sg;
      });
      return out;
    }
    function finish(t, lang) {
      t = String(t || '').trim();
      if (!t || /[。！？.!?…~～」』)）]$/.test(t)) return t;
      var zh = /^(zh|cmn|yue)/.test(lang) || isZh(t);
      return t + (Q_END.test(t) ? (zh ? '？' : '?') : (zh ? '。' : '.'));
    }
    var ses = null;
    function micUI() {
      var el = overlay('xp-micov', '<div class="xp-mic-dim"></div>' +
        '<div class="xp-mic-card"><div class="xp-mic-tx" aria-live="polite"><span class="ph">正在聽…</span></div><div class="xp-mic-wave" aria-hidden="true">' + new Array(28).join('<i></i>') + '</div></div>' +
        '<div class="xp-mic-zones"><span class="xp-z xp-z-c">' + svgI('M6 6l12 12M18 6L6 18', 22) + '<b>取消</b></span><span class="xp-z xp-z-t"><em>文</em><b>轉成文字</b></span></div>' +
        '<div class="xp-mic-tap"><button type="button" data-x="cancel">取消</button><button type="button" data-x="text">轉成文字</button><button type="button" class="xp-tgo" data-x="send">送出語音</button></div>' +
        '<div class="xp-mic-arc"><span class="xp-mic-hint">鬆開 送出　·　上滑 取消　·　左滑 轉成文字</span><button type="button" class="xp-mic-lang" data-x="lang" aria-label="辨識語言">' + esc(langName(asrLang())) + '</button></div>', '語音輸入');
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-x]'); if (!b || !ses) return;
        var x = b.getAttribute('data-x');
        if (x === 'lang') { cycleLang(); return; }
        if (x === 'cancel') micEnd('cancel'); else if (x === 'text') micEnd('text'); else if (x === 'send') micEnd('send');
      });
      el.__esc = function () { micEnd('cancel'); };
      return el;
    }
    function cycleLang() {
      var v = asrLang(), i = LANGS.findIndex(function (l) { return l[0] === v; }), nx = LANGS[(i + 1) % LANGS.length][0];
      try { LS.setItem('yw_asr_lang', nx); } catch (e) { /* 略過 */ }
      if (ses && ses.el) ses.el.querySelector('.xp-mic-lang').textContent = langName(nx);
      if (ses) { ses.lang = nx; if (!ses.cloud) { commit(); restart(); } }
      flash('辨識語言：' + langName(nx));
    }
    // 雲端語音辨識（外殼的 yw-stt.js）：iPhone 上瀏覽器辨識常常收不到時，有 ElevenLabs／OpenAI 金鑰就改用它
    function cloudSTT() { try { var Y = (window.top && window.top.YWSTT) || (window.parent && window.parent.YWSTT); return Y && Y.use() ? Y : null; } catch (e) { return null; } }
    // 麥克風鍵要不要出現：外殼的雲端辨識（有金鑰）或瀏覽器內建辨識，有一個能用就出現
    // 都不能用時，只要能錄音也出現：直接傳錄音（不轉文字）
    function canMic() { var Y = sttHost(); return canHear(Y) || canClip(Y); }
    function sttHost() { try { return (window.top && window.top.YWSTT) || (window.parent && window.parent.YWSTT) || null; } catch (e) { return null; } }
    function canHear(Y) { return Y && 'canListen' in Y ? !!Y.canListen : !!SR; }
    function canClip(Y) { return !!(Y && Y.canClip && Y.capture && keepVoice()); }
    // 要不要留下自己的原聲（這台裝置的設定，預設要）
    function keepVoice(on) {
      if (on != null) try { if (on) LS.removeItem('warmth.voice.keep'); else LS.setItem('warmth.voice.keep', '0'); } catch (e) { /* 存不了就不換 */ }
      try { return LS.getItem('warmth.voice.keep') !== '0'; } catch (e) { return true; }
    }
    inst.__voiceKeep = keepVoice;
    // 名字提示：角色名、TA 怎麼叫你、你的暱稱、最近對話裡的專有名詞（外殼向後端拿名字庫，快取 5 分鐘）
    function hintsOf(who, Y) {
      var ch=chOf(who), room=convOf(who);
      if (!Y || !Y.hints || !room?.id || !ch?.id)return [];
      return Y.hints(ch.id, null, room.id);
    }
    // 中文錯誤說明（外殼 yw-stt.js 的 YWSTT.hint，依 iPhone／Android／電腦給不同的開啟方式）
    function hintText(code) {
      var h = null;
      try { var T = window.top || window.parent; h = T && T.YWVoiceHint ? T.YWVoiceHint(code) : null; } catch (e) { h = null; }
      return h ? h.title + '：' + h.body : '聽寫發生問題（' + code + '）';
    }
    // 按住說話自己的說明：通話用的雲端辨識文案（「這通電話先用打字」「先幫你切到打字」）在聊天裡不成立
    var CHAT_ERR = {
      'cloud-key': '雲端辨識的金鑰不能用：到「我的 → 連線與服務 → AI 設定」重新貼一次金鑰，這次先打字。',
      'cloud-quota': '雲端辨識的額度用完或用得太密集：等一下再按住說，或先打字。',
      'cloud-fail': '這段沒有辨識成功：網路好一點再說一次，或先打字。'
    };
    function micErrText(code) { return CHAT_ERR[code] || hintText(code); }
    function paintMic() {
      if (!ses || !ses.el) return;
      ses.el.classList.toggle('xp-only', !!ses.only);
      if (ses.only) {
        var tx0 = ses.el.querySelector('.xp-mic-tx'), sec = ses.rt0 ? Math.floor(((ses.rt1 || Date.now()) - ses.rt0) / 1000) : 0, on0 = ses.rt0 && !ses.fatal && !ses.rt1;
        if (ses.zone === 'text') ses.zone = '';
        var h0 = '<b class="xp-rec' + (on0 ? ' on' : '') + '">' + (ses.fatal ? '沒有錄到' : on0 || ses.rt1 ? (on0 ? '正在錄音 ' : '錄到 ') + Math.floor(sec / 60) + ':' + ('0' + sec % 60).slice(-2) : '正在打開麥克風…') + '</b><span class="xp-recn">' + esc(ses.fatal ? ses.err : ses.note) + '</span>';
        if (tx0.__h !== h0) { tx0.__h = h0; tx0.innerHTML = h0; }
        ses.el.classList.toggle('xp-zc', ses.zone === 'cancel'); ses.el.classList.remove('xp-zt');
        ses.el.classList.toggle('xp-talk', !!ses.talk); ses.el.classList.toggle('xp-tap', ses.mode === 'tap');
        return;
      }
      var t = ses.el.querySelector('.xp-mic-tx'), all = tidy(ses.segs.concat([ses.cur]), ses.lang);
      t.innerHTML = all || ses.live ? esc(all) + (ses.live ? '<i>' + esc((all ? ' ' : '') + ses.live) + '</i>' : '') + (ses.fatal && ses.err ? '<span class="ph" style="display:block;margin-top:6px;font-size:14px;line-height:20px">' + esc(ses.err) + '</span>' : '') : '<span class="ph">' + (ses.err ? esc(ses.err) : '正在聽…') + '</span>';   // 收音已經停了：字留著，下面說原因
      t.scrollTop = t.scrollHeight;
      ses.el.classList.toggle('xp-zc', ses.zone === 'cancel');
      ses.el.classList.toggle('xp-zt', ses.zone === 'text');
      ses.el.classList.toggle('xp-talk', !!ses.talk);
      ses.el.classList.toggle('xp-tap', ses.mode === 'tap');
    }
    function commit() { if (!ses) return; if (ses.cur) ses.segs.push(ses.cur); ses.cur = ''; ses.live = ''; }
    function restart() { if (!ses) return; try { if (ses.rec) { ses.rec.onend = null; ses.rec.abort(); } } catch (e) { /* 略過 */ } listen(); }
    function listen() {
      if (!ses) return;
      var rec;
      try { rec = new SR(); } catch (e) { ses.err = '沒辦法開始語音辨識'; paintMic(); return; }
      ses.rec = rec;
      rec.lang = ses.lang; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
      // 有些瀏覽器（Firefox 以外的 Chromium 分支、部分 Android WebView）有辨識物件卻不會真的開始：
      // 4.5 秒內沒有 onstart／onaudiostart 就當成失敗，不讓畫面永遠停在「正在聽…」
      var me = ses;
      if (!me.started) {
        clearTimeout(me.wd);
        me.wd = setTimeout(function () {
          if (ses !== me || me.started) return;
          me.fatal = true; me.err = hintText('no-start');
          try { rec.onend = null; rec.abort(); } catch (e) { /* 略過 */ }
          if (!goOnly(me)) paintMic();
        }, 4500);
      }
      rec.onstart = rec.onaudiostart = function () { if (ses === me) { me.started = true; clearTimeout(me.wd); } };
      rec.onresult = function (ev) {
        if (!ses || ses.rec !== rec) return;
        ses.netTries = 0;
        var fin = '', mid = '';
        for (var i = 0; i < ev.results.length; i++) { var r = ev.results[i]; if (r.isFinal) fin += (fin && !isZh(r[0].transcript) ? ' ' : '') + r[0].transcript; else mid += r[0].transcript; }
        ses.cur = fin.trim(); ses.live = mid.trim(); ses.err = ''; ses.talk = true;
        clearTimeout(ses.talkT); ses.talkT = setTimeout(function () { if (ses) { ses.talk = false; paintMic(); } }, 700);
        paintMic();
      };
      rec.onspeechstart = function () { if (ses) { ses.talk = true; paintMic(); } };
      rec.onerror = function (ev) {
        if (!ses || ses.rec !== rec) return;
        var code = ev && ev.error;
        if (code === 'no-speech' || code === 'aborted') return;
        ses.fatal = ['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported'].indexOf(code) >= 0;
        if (!ses.fatal) { ses.netTries = (ses.netTries || 0) + 1; if (ses.netTries >= 3) { ses.fatal = true; code = 'network-repeat'; } }
        ses.err = code === 'language-not-supported' ? '這個瀏覽器不支援「' + langName(ses.lang) + '」，點下面換一個語言' : hintText(code);
        if (ses.fatal && (code === 'service-not-allowed' || code === 'network-repeat')) { try { rec.onend = null; rec.abort(); } catch (e) { /* 略過 */ } if (goOnly(ses)) return; }
        paintMic();
      };
      // 停頓太久時瀏覽器會自己結束：還在按著就接著聽，前面的字留著
      rec.onend = function () {
        if (!ses || ses.rec !== rec) return;
        commit(); paintMic();
        // 連續出錯時退避（0.5 → 1 → 2 秒），三次就停下來並說明原因
        var n = ses.netTries || 0;
        if (!ses.stop && !ses.fatal) setTimeout(function () { if (ses && !ses.stop && ses.rec === rec) listen(); }, n ? Math.min(2000, 500 * Math.pow(2, n - 1)) : 120);
      };
      try { rec.start(); } catch (e) { ses.err = '沒辦法開始語音辨識'; paintMic(); }
    }
    // ---------- 只錄音 ----------
    var ONLY = 'TA 只會知道你傳了一段語音，聽不到內容。';
    function onlyHint(s) { var h = s.el && s.el.querySelector('.xp-mic-hint'); if (h) h.textContent = s.mode === 'tap' ? '說完按「送出錄音」' : '鬆開 送出錄音　·　上滑 取消'; var g = s.el && s.el.querySelector('.xp-tgo'); if (g) g.textContent = '送出錄音'; }
    function recOnly(me, note) {
      var Y = sttHost();
      me.only = true; me.fatal = false; me.err = ''; me.note = note; me.rt0 = 0; me.talk = false;
      if (me.clip) me.clip.cancel();
      me.clip = Y.capture();
      me.clip.ready.then(function (ok) { if (ses === me && ok) { me.rt0 = Date.now(); paintMic(); } }, function (er) { if (ses !== me) return; me.fatal = true; me.err = hintText(Y.errCode ? Y.errCode(er) : 'unknown'); paintMic(); });
      onlyWatch(me);
    }
    function onlyWatch(me) {
      var Y = sttHost();
      clearInterval(me.lvT);
      me.lvT = setInterval(function () { if (ses !== me) { clearInterval(me.lvT); return; } me.talk = Y.level() > 0.02; if (me.rt0 && !me.rt1 && me.clip && !me.clip.alive) { me.rt1 = Date.now(); me.talk = false; me.note = (me.rt1 - me.rt0 > 595000 ? '一次最多錄 10 分鐘，後面的沒有錄到。' : '錄音被系統停掉了，只錄到這裡。') + '前面的可以送出，' + ONLY; } paintMic(); }, 160);
      onlyHint(me); paintMic();
    }
    // 辨識中途用不了：有在錄就接著錄；沒有在錄就改成錄音，請使用者從頭說。已經聽出一些字的照舊放進輸入框，不改
    function goOnly(me) {
      var Y = sttHost();
      if (ses !== me || !canClip(Y) || me.segs.length || me.cur) return false;
      if (me.clip && me.clip.alive) { me.only = true; me.fatal = false; me.err = ''; me.rt0 = me.t0; me.note = '語音辨識現在用不了，錄音還在繼續。' + ONLY; onlyWatch(me); }
      else recOnly(me, '語音辨識現在用不了，改成錄音，請從頭再說一次。' + ONLY);
      return true;
    }
    // 辨識沒有成功、但錄音完整：問要不要直接傳錄音
    function offerClip(s, clip, why) {
      if (!voiceFront(s))return;
      var X = inst.__xmApi;
      if (!X || !X.openSheet) { flash(why); return; }
      var a = null, url = previewClip(clip), el = X.openSheet('<div class="xm-peek"><b>沒有轉成文字</b><p>' + esc(why) + '</p></div><p class="xm-note">錄音還在（' + Math.max(1, Math.round(clip.secs)) + ' 秒）。可以直接傳錄音，但 ' + ONLY + '</p><div class="xm-row"><button type="button" class="xm-btn" data-xm="close">不傳</button><button type="button" class="xm-btn" data-xm="vhear">先聽聽看</button><button type="button" class="xm-btn p" data-xm="vsend" data-first>傳錄音</button></div>', '沒有轉成文字', function (k) {
        if (!voiceFront(s)) { X.closeSheet(); return; }
        if (k === 'vhear') { a = a || new Audio(url); a.currentTime = 0; a.play().catch(function () { flash('這段錄音播不出來'); }); }
        else if (k === 'vsend') { if (a) a.pause(); X.closeSheet(); sendVoice(s, '', clip.secs, clip); }
      });
      var gone = setInterval(function () { if (voiceFront(s) && el && el.isConnected && el.classList.contains('in')) return; if (el && el.isConnected && !el.__seen) { el.__seen = true; return; } clearInterval(gone); if (a) a.pause(); setTimeout(function () { releaseClip(url); }, 500); }, 800);
    }
    // 要送出的原聲：完整、而且使用者要留
    let finalizing=0;
    function finishVoice(promise) {
      finalizing++;
      const settled=()=>{finalizing--;};
      promise.then(settled,settled);
      return promise;
    }
    document.addEventListener('wos:before-update',event=>{
      if (ses || finalizing || pendingUploads.size || voicePreviews.size) event.preventDefault();
    });
    function takeClip(s) {
      var c = s.clip, d = s.dict; s.clip = null;
      if (!keepVoice()) { if (c) c.cancel(); return Promise.resolve(null); }
      if (c) return finishVoice(c.stop()).then(function (r) { return r && !r.cut ? r : null; }, function () { return null; });
      return Promise.resolve(d && d.audio ? function () { var w = d.audio(); return w && w.size > 2000 && w.size < 4e6 ? { blob: w, secs: (w.size - 44) / 32000 } : null; } : null);
    }
    function micStart(e) {
      if (ses) return;
      var Y = cloudSTT(), H = sttHost();
      if (!window.isSecureContext) { flash(hintText('insecure')); return; }
      var only = !Y && !canHear(H) && canClip(H);
      if (!SR && !Y && !only) { flash(hintText('unsupported') + ' 也可以到「我的 → 通知與聲音 → 聲音與通話 → 麥克風與聽寫」改用雲端聽寫。'); return; }
      try { var TT = window.top; if (TT && TT.YWAudioUnlock) TT.YWAudioUnlock(); } catch (er) { /* 略過 */ }
      var who=inst.state.who, scope=voiceScope(who);
      if (!voiceFront(scope)) { flash('這段聊天還沒有接上'); return; }
      stopVoice(); stopSong();
      ses = { ...scope, t0: Date.now(), x0: e.clientX, y0: e.clientY, pid: e.pointerId, mode: 'hold', zone: '', segs: [], cur: '', live: '', err: '', lang: asrLang() };
      ses.el = micUI();
      if (only) { recOnly(ses, '這台裝置沒有語音辨識。' + ONLY); return; }
      if (Y) {
        var me = ses;
        me.cloud = true;
        if (Y.dictate) {
          // 跟通話同一套：邊說邊斷句送辨識，字一段一段出來；放開時只等最後一段；同時留整段錄音，有一段失敗就整段重新辨識
          me.dict = Y.dictate({
            pri: 1, hints: hintsOf(who, Y),
            onText: function (parts, cur) { if (ses !== me) return; me.segs = parts; me.cur = ''; me.live = cur; me.err = ''; paintMic(); },
            // 只有收音真的停了（麥克風權限、金鑰不能用…）才會來這裡；分段辨識失敗不會，放開時整段重新辨識
            onError: function (code) {
              if (ses !== me) return;
              me.err = micErrText(code); me.fatal = true; me.live = '';
              if (/^cloud-/.test(code) && goOnly(me)) return;
              var hn = me.el && me.el.querySelector('.xp-mic-hint');   // 收音停了：放開不會送出，提示跟著改
              if (hn) hn.textContent = me.segs.length ? '鬆開 放進輸入框　·　上滑 取消' : '鬆開 關閉';
              paintMic();
            }
          });
        } else {
          var rec = Y.record({ hints: hintsOf(who, Y), pri: 1 });
          me.dict = { level: rec.level, cancel: rec.cancel, stop: function () { return rec.stop().then(function (t) { return { parts: t ? [t] : [], redo: false }; }); } };
          rec.ready.catch(function (er) { if (ses !== me) return; me.err = hintText(Y.errCode ? Y.errCode(er) : 'unknown'); me.fatal = true; paintMic(); });
        }
        if (keepVoice() && Y.canClip && Y.tap) me.clip = Y.tap();   // 同一條麥克風另外留一份原聲
        me.lvT = setInterval(function () { if (ses !== me) { clearInterval(me.lvT); return; } var on = me.dict.level() > 0.02; if (on !== !!me.talk) { me.talk = on; paintMic(); } }, 120);
        paintMic();
        return;
      }
      paintMic();
      listen();
      if (canClip(H) && H.clipBeside) ses.clip = H.capture({ quiet: true });
    }
    function micEnd(how) {
      if (!ses) return;
      var s = ses; ses = null;
      s.stop = true;
      if (!voiceOwner(s))how='cancel';
      if (s.only) {
        clearInterval(s.lvT); clearTimeout(s.talkT); clearTimeout(s.wd);
        closeOv(s.el);
        if (s.dict) s.dict.cancel();
        if (how !== 'send') { if (s.clip) s.clip.cancel(); return; }
        if (s.fatal || !s.rt0) { if (s.clip) s.clip.cancel(); flash(s.fatal ? s.err : '還沒開始錄，再按一次'); return; }
        finishVoice(s.clip.stop()).then(function (c) {
          if(!voiceOwner(s))return;
          if (!c || c.secs < 0.6) { flash('錄音太短了，再說一次'); return; }
          if (c.cut) { offerClip(s, c, '錄音中途被系統停掉了，只錄到前面這一段。'); return; }
          sendVoice(s, '', c.secs, c);
        },function () { if (voiceFront(s))flash('錄音沒有存成功，請再試一次'); });
        return;
      }
      if (s.cloud) {
        clearInterval(s.lvT);
        var dur0 = Math.max(1, Math.min(60, Math.round((Date.now() - s.t0) / 1000)));
        closeOv(s.el);
        var toDraft=function (text) {voiceDraft(s,text);};
        if (how === 'cancel') { s.dict.cancel(); if (s.clip) s.clip.cancel(); return; }
        if (s.fatal) {
          if (s.clip) s.clip.cancel();   // 收音中途停了：已經聽出來的字放進輸入框，不送出少一截的話，也不整個丟掉
          var got = finish(tidy(s.dict.parts || s.segs || [], s.lang), s.lang);
          s.dict.cancel();
          if (got) toDraft(got);
          if (s.err && voiceFront(s)) flash(got ? '已經聽到的先放進輸入框。' + s.err : s.err);
          return;
        }
        var slowT = setTimeout(function () { if(voiceFront(s))flash('辨識中…'); }, 700);   // 最後一段通常一秒內就回來；久一點才說
        var clipP = how === 'text' ? (s.clip && s.clip.cancel(), Promise.resolve(null)) : takeClip(s);   // 先收好錄音，再讓辨識關麥克風
        finishVoice(s.dict.stop()).then(function (r) {
          clearTimeout(slowT);
          if (!voiceOwner(s))return;
          var text = finish(tidy(r.parts, s.lang), s.lang);
          if (!text) { if(voiceFront(s))flash('沒有聽到聲音，再說一次'); return; }
          if (how === 'text') { toDraft(text); return; }
          clipP.then(function (c) { if (typeof c === 'function') c = c(); sendVoice(s, text, c ? c.secs : dur0, c); });
        }, function (er) {
          clearTimeout(slowT);
          if (!voiceOwner(s))return;
          // 整段重新辨識也失敗：已經聽出來的字放進輸入框，不送出少一截的話
          var part = finish(tidy((er && er.parts) || [], s.lang), s.lang);
          if (part) { toDraft(part); if(voiceFront(s))flash('有一段沒聽清楚，先放進輸入框，改好再送'); return; }
          var code = er && er.code, why = code && code !== 'partial' ? micErrText(code) : '語音沒有辨識成功：' + (er && er.message ? er.message : '連線失敗');
          clipP.then(function (c) { if (typeof c === 'function') c = c(); if (c && c.secs >= 0.6) offerClip(s, c, why); else if(voiceFront(s))flash(why); });
        });
        return;
      }
      if (s.cur) s.segs.push(s.cur);
      clearTimeout(s.talkT); clearTimeout(s.wd);
      try { if (s.rec) { s.rec.onend = null; s.rec.stop(); } } catch (e) { /* 略過 */ }
      var text = finish(tidy(s.segs.concat(s.live ? [s.live] : []), s.lang), s.lang), dur = Math.max(1, Math.min(60, Math.round((Date.now() - s.t0) / 1000)));
      closeOv(s.el);
      if (how !== 'send' && s.clip) s.clip.cancel();
      if (how === 'cancel') return;
      if (!text) {
        if (s.err && how === 'send') { takeClip(s).then(function (c) { if (c && c.secs >= 0.6) offerClip(s, c, s.err); else if(voiceFront(s))flash(s.err); }); return; }
        if (s.clip) s.clip.cancel();
        flash(s.err || '沒有聽到聲音，再說一次'); return;
      }
      if (how === 'text') { voiceDraft(s,text); return; }
      takeClip(s).then(function (c) { sendVoice(s, text, c ? c.secs : dur, c); });
    }
    // Deliver the original recording when it was requested. A failed audio
    // upload may fall back to the transcript, never to an empty message.
    async function upClip(clip,signal) {
      var fd=new FormData(),t=clip.blob.type;
      var ext=/mp4|aac/.test(t)?'m4a':/ogg/.test(t)?'ogg':/wav/.test(t)?'wav':'webm';
      fd.append('file',new File([clip.blob],'voice.'+ext,{type:t}));
      var r=await host.fetch('/api/upload/audio?for=voice',{method:'POST',body:fd,signal:signal});
      var j=await r.json();
      if (!r.ok || !j?.url)throw Error(j?.error || '錄音沒有存成功');
      return j.url;
    }
    function voiceLocal(s,id,op) {
      return voiceRoom(s) && inst.state.threads[s.who]?.find(function (m) {
        return m.id===id && m.operationId===op;
      });
    }
    function deliverVoice(s,local,body) {
      var op=body.operationId;
      if (pendingUploads.has(op))return pendingUploads.get(op);
      var ctrl=new AbortController(), id=local.id, url=local.voice.audio;
      var active=function () { return !ctrl.signal.aborted && voiceRoom(s); };
      var here=function () { return voiceLocal(s,id,op); };
      var patch=function (p,add) { if (here())inst.msgUpd(s.who,id,p,add); };
      voiceJobs.add(ctrl);
      async function run() {
        if(!active())throw Error('已切換對話或帳號');
        if (!body.audio && /^blob:/.test(url)) {
          var clip=voicePreviews.get(url);
          if (!clip)throw Error('請重新錄音後再傳送');
          try {
            var saved=await upClip(clip,ctrl.signal);
            if(!active())throw Error('已切換對話或帳號');
            body.audio={url:saved,dur:body.dur};
            patch({voice:Object.assign({},local.voice,{audio:saved})});
          }catch(e) {
            if (!active() || !body.text)throw e;
            body.dur=Math.min(60,body.dur);
            patch({voice:{tx:body.text,raw:body.text,dur:body.dur}});
            if(voiceFront(s))flash('原聲沒有存成功，這則只留下文字');
          }finally{
            // On audio-only storage failure keep the preview as the source
            // for an explicit retry in this tab until the profile changes.
            if(body.audio || body.text || !active() || !here())releaseClip(url);
          }
        }
        if(!active())throw Error('已切換對話或帳號');
        var result=await W.api('/api/conversations/'+encodeURIComponent(s.room)+'/messages',
          {body:body,signal:ctrl.signal});
        if (!result?.id)throw Error('尚未確認送達');
        return result.id;
      }
      function receipt(sid) {
        if (!voiceOwner(s))return;
        if (body.text)W.confirmMessage(op,s.owner);
        patch({sid:sid,srv:true,failed:false,failBody:null});
      }
      var task=run().then(receipt,function (err) {
        if(!active())return;
        var current=here();
        if(current?.srv && current.sid) { receipt(current.sid); return; }
        var reason=err?.message || '連線失敗';
        patch({failed:true,failBody:body,failOwner:s.owner,failRoom:s.room},local.failed ? null :
          [{from:'sys',failed:true,deliveryFor:op,text:'語音沒有確認送達：'+reason+'（長按那則語音可以重送）'}]);
        throw err;
      }).finally(function () {
        voiceJobs.delete(ctrl);
        if (pendingUploads.get(op)===task)pendingUploads.delete(op);
      });
      pendingUploads.set(op,task);
      return task;
    }
    inst.__retryVoice=function (who,m) {
      var s=voiceScope(who);
      if (!voiceFront(s) || m.failRoom!==s.room || m.failOwner!==s.owner || m.failBody?.voiceCharacterId!==s.role ||
          m.failBody.operationId!==m.operationId || m.srv || !m.failed)
        return Promise.reject(Error('請回到原本的對話確認這則語音'));
      return deliverVoice(s,m,Object.assign({},m.failBody));
    };
    function sendVoice(s,text,dur,clip) {
      if (!voiceOwner(s) || s.submitted)return;
      s.submitted=true;
      var parked=!voiceFront(s);
      if (text && (parked || text.length>4000)) { voiceDraft(s,text); return; }
      if (!voiceRoom(s)) { flash('對話已切換，未送出錄音'); return; }
      if (!clip && !text)return;
      var who=s.who;
      var op=text ? W.beginMessage(text) : crypto.randomUUID?.() ||
        Array.from(crypto.getRandomValues(new Uint8Array(16)),function (n) {return n.toString(16).padStart(2,'0');}).join('');
      if (!op) { voiceDraft(s,text); return; }
      dur=Math.max(1,Math.min(clip?600:60,Math.round(dur)));
      var body={text:text,kind:'voice',dur:dur,operationId:op,cid:op,voiceCharacterId:s.role};
      if (!text)body.noText=true;
      var voice={tx:text,raw:text,dur:dur,noText:!text};
      if (clip)voice.audio=previewClip(clip);
      var out={from:'me',voice:voice,operationId:op};
      var wh=!parked && inst.__whTake ? inst.__whTake(who) : '';
      if (wh) { body.whisper=wh; out.wh={t:wh,keep:false}; }
      var local=inst.push(who,[out])?.[0];
      if(!local) { releaseClip(voice.audio); flash('無法建立語音訊息'); return; }
      if (parked) {
        inst.msgUpd(who,local.id,{failed:true,failBody:body,failOwner:s.owner,failRoom:s.room});
        flash('未送出錄音，回到原對話可長按重送');
        return;
      }
      deliverVoice(s,local,body).catch(function () { /* 重送入口在原氣泡 */ });
    }
    root.addEventListener('pointerdown', function (e) {
      var b = e.target.closest && e.target.closest('.xp-mic');
      if (!b || !root.contains(b) || (e.button && e.button !== 0)) return;
      e.preventDefault();
      micStart(e);
    });
    document.addEventListener('pointermove', function (e) {
      if (!ses || ses.mode !== 'hold' || e.pointerId !== ses.pid) return;
      var dx = e.clientX - ses.x0, dy = e.clientY - ses.y0, z = dy < -64 ? 'cancel' : dx < -64 && !ses.only ? 'text' : '';
      if (z !== ses.zone) { ses.zone = z; paintMic(); if (z && navigator.vibrate) try { navigator.vibrate(8); } catch (er) { /* 略過 */ } }
    });
    function up(e) {
      if (!ses || ses.mode !== 'hold' || e.pointerId !== ses.pid) return;
      // 只是點一下：改成點著說，說完按「送出語音」
      if (Date.now() - ses.t0 < 450 && !ses.segs.length && !ses.cur && !ses.live) { ses.mode = 'tap'; if (ses.only) onlyHint(ses); else ses.el.querySelector('.xp-mic-hint').textContent = '說完按「送出語音」，或轉成文字再改'; paintMic(); return; }
      micEnd(ses.zone === 'cancel' ? 'cancel' : ses.zone === 'text' ? 'text' : 'send');
    }
    document.addEventListener('pointerup', up);
    document.addEventListener('pointercancel', function (e) { if (ses && ses.mode === 'hold' && e.pointerId === ses.pid) micEnd('cancel'); });
    root.addEventListener('contextmenu', function (e) { if (e.target.closest && e.target.closest('.xp-mic')) e.preventDefault(); });
    root.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-xpq]'); if (b && root.contains(b)) picSheet(inst.state.who, b.getAttribute('data-xpq') === 'camera' ? 'camera' : ''); });   // 輸入列上的拍照、照片

    // ============================================================
    // 紅包與轉帳
    // ============================================================
    // 卡片：TA 發的用你幫 TA 選的封面；拆過的記在這台裝置；金額用錢包的單位
    var origMv = inst.mv;
    inst.mv = function (m, who, ch) {
      if (!m || (m.type !== 'rp' && m.type !== 'tf') || !m.srv && !m.live) return origMv.apply(this, arguments);
      var mm = m, c;
      if (m.from === 'npc') { c = coverFor(who, m.type, false); mm = Object.assign({}, m, { st: m.st === 'back' ? 'back' : opened[keyOf(m)] || m.st === 'got' ? 'got' : 'new' }); if (!m.skin && c) { mm.skin = c.k; mm.mimg = c.mimg || ''; } }
      else if (!m.skin) { c = coverFor(who, m.type, true); if (c) mm = Object.assign({}, m, { skin: c.k, mimg: c.mimg || '' }); }
      var r = origMv.call(this, mm, who, ch);
      if (m.type === 'tf') { r.mTitle = shown(m.amt); r.mUnit = cur.name; r.mAria = '轉帳 ' + shown(m.amt) + ' ' + cur.name + '，' + r.mSub; }
      return r;
    };
    var origOpen = inst.openMoney;
    inst.openMoney = function (who, id) {
      var m = inst.findMsg(who, id);
      if (!m || (!m.srv && !m.live)) return origOpen.apply(this, arguments);
      if (m.type === 'rp') { if (m.from === 'npc') rpNpc(who, m); else rpMine(who, m); }
      else tfPage(who, m);
    };
    function rpDetail(o) {
      return '<div class="xp-rpd" aria-hidden="' + (o.hidden ? 'true' : 'false') + '">' +
        '<div class="xp-rpd-hd"><button type="button" class="xp-rpd-back" data-x="close" aria-label="返回">' + svgI('M15 5l-7 7 7 7', 22) + '</button></div>' +
        '<div class="xp-rpd-body"><div class="xp-rpd-who">' + o.av + '<b>' + esc(o.from) + '發出的紅包</b></div><div class="xp-rpd-note">' + esc(o.note) + '</div>' +
        (o.amt != null ? '<div class="xp-rpd-amt"><b>' + esc(o.amt) + '</b><small>' + esc(cur.name) + '</small></div>' : '') +
        (o.dep ? '<button type="button" class="xp-rpd-dep" data-x="wallet">' + esc(o.dep) + ' ›</button>' : '') +
        (o.status ? '<div class="xp-rpd-st">' + o.status + '</div>' : '') +
        (o.reply ? '<button type="button" class="xp-rpd-reply" data-x="reply"><i aria-hidden="true">' + svgI('M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8.5 14.5c1.9 2 5.1 2 7 0M9 9.5h.01M15 9.5h.01', 18) + '</i>用表情回覆</button>' : '') +
        '</div></div>';
    }
    // WARMTH PAY：角色發的紅包／轉帳要到後端領取（m.pkt）；24 小時沒領會退回（st 'back'）。舊的（沒有 pkt）照原本只在這台記「拆過了」。
    function claimPkt(m) {
      return W.api('/api/pay/packets/claim', { body: { messageId: m.sid } }).then(function () { return 'ok'; }, function (e) {
        if (e && e.status === 404) return 'legacy';
        flash(e && e.message ? e.message : '沒有領到');
        return 'no';
      });
    }
    function payWallet() { if (W.openNested) W.openNested('Pay'); else W.go('Pay.html'); }
    function rpNpc(who, m) {
      if (m.st === 'back') { flash(nameOf(who) + '的紅包超過 24 小時沒領，已經退回去了'); return; }
      var nm = nameOf(who), lk = envLook(m.skin || (coverFor(who, 'rp', false) || {}).k || 'red', m.mimg || (coverFor(who, 'rp', false) || {}).mimg), note = m.note || '恭喜發財，大吉大利', key = keyOf(m);
      var was = !!opened[key] || m.st === 'got';
      var el = overlay('xp-rp' + (was ? ' xp-page' : ''), '<div class="xp-rp-scrim" data-x="' + (was ? '' : 'close') + '"></div>' +
        rpDetail({ av: avHTML(who, 'sm'), from: nm, note: note, amt: shown(m.amt), dep: '已存入錢包，可以用來發紅包', reply: true, hidden: !was }) +
        (was ? '' : '<div class="xp-rp-env" style="--ink:' + esc(lk.ink) + '">' +
          '<div class="xp-rp-lo" style="background:' + esc(lk.lo) + '"></div>' +
          '<div class="xp-rp-hiw"><div class="xp-rp-hi' + anCls(m.skin || (coverFor(who, 'rp', false) || {}).k || 'red') + '" style="background:' + esc(lk.hi) + '"><div class="xp-rp-from">' + avHTML(who, 'xs') + '<span>' + esc(nm) + '發出的紅包</span></div><div class="xp-rp-msg">' + esc(note) + '</div></div></div>' +
          '<button type="button" class="xp-rp-coin" data-x="open" data-focus aria-label="拆開 ' + esc(nm) + ' 的紅包"><span class="f" aria-hidden="true">開</span><span class="b" aria-hidden="true"></span></button>' +
        '</div><button type="button" class="xp-rp-x" data-x="close" aria-label="關閉">' + svgI('M7 7l10 10M17 7L7 17', 22) + '</button>'), '紅包');
      var first = !was;
      function claim() {
        if (!first) return;
        first = false;
        mark(opened, OPENED, key);
        inst.msgUpd(who, m.id, { st: 'got' }, m.pkt ? [] : [{ from: 'sys', text: '你領取了' + nm + '的紅包', icon: 'rp' }]);   // 有 pkt 的，「你領取了」由後端寫進聊天
      }
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-x]'); if (!b) return;
        var x = b.getAttribute('data-x');
        if (x === 'open') {
          if (el.classList.contains('xp-spin')) return;
          el.classList.add('xp-spin');
          if (navigator.vibrate) try { navigator.vibrate(12); } catch (er) { /* 略過 */ }
          var spin = function () {
            setTimeout(function () { el.classList.add('xp-split'); el.querySelector('.xp-rpd').setAttribute('aria-hidden', 'false'); claim(); }, REDUCE ? 200 : 1150);
            setTimeout(function () { el.classList.add('xp-page'); var bk = el.querySelector('.xp-rpd-back'); if (bk) bk.focus({ preventScroll: true }); }, REDUCE ? 260 : 1700);
          };
          if (m.pkt && first) claimPkt(m).then(function (r) { if (r === 'no') { el.classList.remove('xp-spin'); closeOv(el); } else spin(); });
          else spin();
        } else if (x === 'close') { if (el.classList.contains('xp-spin') && !el.classList.contains('xp-page')) return; closeOv(el); }
        else if (x === 'reply') { closeOv(el); setTimeout(function () { inst.setState({ stkOn: true }); }, 200); }
        else if (x === 'wallet') { closeOv(el); payWallet(); }
      });
      el.__esc = function () { if (el.classList.contains('xp-spin') && !el.classList.contains('xp-page')) return; closeOv(el); };
    }
    function rpMine(who, m) {
      var nm = nameOf(who), st = m.st === 'got' ? '<b>' + esc(nm) + '</b> 已經領取了這個紅包' : m.st === 'back' ? '<b>' + esc(nm) + '</b> 退回了這個紅包，錢已經回到你的錢包' : '等 <b>' + esc(nm) + '</b> 領取<span class="d1">·</span><span class="d2">·</span><span class="d3">·</span>';
      var el = overlay('xp-rp xp-page xp-mine', '<div class="xp-rp-scrim"></div>' + rpDetail({ av: meAvHTML('sm'), from: '我', note: m.note || '恭喜發財，大吉大利', amt: shown(m.amt), status: st }), '我發的紅包');
      el.addEventListener('click', function (e) { var b = e.target.closest('[data-x]'); if (b && b.getAttribute('data-x') === 'close') closeOv(el); });
    }
    function tfPage(who, m) {
      var nm = nameOf(who), mine = m.from === 'me', key = keyOf(m), got = mine ? m.st === 'got' : (!!opened[key] || m.st === 'got'), back = m.st === 'back';
      var kind = back ? 'back' : got ? 'ok' : 'wait', kcls = 'xp-' + kind;
      var c = mine ? (m.skin ? { k: m.skin, mimg: m.mimg } : coverFor(who, 'tf', true)) : (m.skin ? { k: m.skin, mimg: m.mimg } : coverFor(who, 'tf', false));
      var bg = skinBg((c && c.k) || 'orange', c && c.mimg);
      function title(k) { return mine ? (k === 'back' ? nm + ' 退還了轉帳' : nm + ' 已收款') : (k === 'ok' ? '你已收款' : k === 'back' ? '已退還' : '待你收款'); }
      var el = overlay('xp-tf ' + kcls, '<div class="xp-tf-page">' +
        '<div class="xp-tf-hd"><button type="button" data-x="close" aria-label="返回">' + svgI('M15 5l-7 7 7 7', 22) + '</button></div>' +
        '<div class="xp-tf-body"><div class="xp-tf-ic" aria-hidden="true"><svg class="w" viewBox="0 0 48 48"><circle cx="24" cy="24" r="21"/><path d="M24 13v12l7 5"/></svg><svg class="k" viewBox="0 0 48 48"><circle cx="24" cy="24" r="21"/><path d="M14.5 24.5l6.5 6.5 13-14"/></svg></div>' +
        '<div class="xp-tf-st">' + esc(title(kind)) + '</div><div class="xp-tf-amt"><b>' + esc(shown(m.amt)) + '</b><small>' + esc(cur.name) + '</small></div>' +
        (m.note ? '<div class="xp-tf-note">' + esc(m.note) + '</div>' : '') +
        '<div class="xp-tf-card" style="background:' + esc(bg) + '"><span>' + (mine ? '轉帳給 ' + esc(nm) : esc(nm) + ' 的轉帳') + '</span><b>' + esc(shown(m.amt)) + '<small>' + esc(cur.name) + '</small></b><i>轉帳</i></div>' +
        (!mine && kind === 'wait' ? '<button type="button" class="xp-tf-go" data-x="accept" data-focus>收款</button><p class="xp-tf-tip">收款後存進你的錢包</p>' : '<p class="xp-tf-tip">' + (mine ? (kind === 'back' ? '錢已經回到你的錢包' : '已存入 ' + esc(nm) + ' 的錢包') : kind === 'ok' ? '已存入你的錢包' : '') + '</p>') +
        (!mine && kind === 'ok' ? '<button type="button" class="xp-tf-link" data-x="wallet">查看錢包 ›</button>' : '') +
        '</div></div>', mine ? '我的轉帳' : nm + ' 的轉帳');
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-x]'); if (!b) return;
        var x = b.getAttribute('data-x');
        if (x === 'close') closeOv(el);
        else if (x === 'wallet') { closeOv(el); payWallet(); }
        else if (x === 'accept') {
          if (m.pkt && !b.__ok) { b.disabled = true; claimPkt(m).then(function (r) { b.disabled = false; if (r === 'no') { closeOv(el); return; } b.__ok = r; b.click(); }); return; }
          mark(opened, OPENED, key);
          inst.msgUpd(who, m.id, { st: 'got' }, m.pkt && b.__ok === 'ok' ? [] : [{ from: 'sys', text: '你已收款 ' + shown(m.amt) + ' ' + cur.name, icon: 'tf' }]);
          el.classList.remove('xp-wait'); el.classList.add('xp-ok');
          el.querySelector('.xp-tf-st').textContent = '你已收款';
          b.remove();
          var tip = el.querySelector('.xp-tf-tip'); if (tip) tip.textContent = '已存入你的錢包';
          el.querySelector('.xp-tf-body').insertAdjacentHTML('beforeend', '<button type="button" class="xp-tf-link" data-x="wallet" data-focus>查看錢包 ›</button>');
          var lk = el.querySelector('.xp-tf-link'); if (lk) lk.focus({ preventScroll: true });
        }
      });
    }

    // 發紅包、轉帳：用真的錢包（餘額、扣款、TA 收下或退回都是後端決定）
    var origPayOpen = inst.payOpen, origPayOk = inst.payOk;
    var paySheet;
    function sameSheet(sheet) {
      return sheet && paySheet === sheet && W.isCurrentProfile() && sheet.owner === W.draftOwner() &&
        inst.state.pay && inst.state.who === sheet.who && chOf(sheet.who)?.id === sheet.id;
    }
    inst.__transferLook = function (id) {
      if (paySheet && paySheet.owner === W.draftOwner() && W.isCurrentProfile()) return paySheet.looks.get(id);
    };
    inst.payOpen = function (kind) {
      if (inst.state.pay?.sending) return;
      var who = inst.state.who;
      var sheet = paySheet = { who: who, id: chOf(who)?.id, owner: W.draftOwner(), tickets: new Map(), looks: new Map() };
      origPayOpen.call(inst, kind);
      inst.setState(function (st) { return { pay: Object.assign({}, st.pay, { checking: true, unit: cur.name, per: cur.per }) }; });
      var c = coverFor(inst.state.who, kind, true);
      if (c && c.k) {
        var img = c.k === 'custom' ? (inst.mimgGet ? inst.mimgGet(c.mimg) : '') : '';
        if (c.k !== 'custom' || img) inst.setState(function (st) { return { pay: Object.assign({}, st.pay, { skin: c.k, img: img }) }; });
      }
      wallet().then(function (w) {
        if (!sameSheet(sheet) || sheet.busy) return;
        var valid = Number.isFinite(w?.user) && w.user >= 0 && w.currency;
        inst.setState(function (st) {
          if (!st.pay || paySheet !== sheet) return {};
          return { coins: valid ? Math.round(w.user * cur.per * 10) / 10 : 0,
            pay: Object.assign({}, st.pay, { checking: false, unavailable: !valid, unit: cur.name, per: cur.per }) };
        });
      });
    };
    // 發紅包／轉帳那頁的「封面設定」：預設封面、TA 發的封面（原本加號面板的「紅包封面」）
    inst.payCover = function () { var p = inst.state.pay; coverSheet(inst.state.who, p && p.kind === 'tf' ? 'tf' : 'rp'); };
    inst.payOk = function () {
      var s = inst.state, p = s.pay, who = s.who, ch = chOf(who);
      var sheet = paySheet;
      if (!p || p.ph !== 'confirm' || p.sending || p.checking || p.unavailable || sheet?.busy) return;
      if (!ch && !live()) return origPayOk.call(inst);
      if (!ch || !sameSheet(sheet)) { inst.setState({ pay: null }); flash('請重新確認轉帳對象'); return; }
      var n = +p.amt || 0, rp = p.kind === 'rp', yuan = n / p.per;
      if (!Number.isSafeInteger(yuan) || yuan < 1 || p.per !== cur.per) return;
      if (n > (s.coins || 0) && (rp || !sheet.tickets.has(JSON.stringify([ch.id, yuan, (p.note || '').trim()])))) { inst.setState({ pay: Object.assign({}, p, { ph: 'form' }) }); flash('錢包的餘額不夠'); return; }
      var note = (p.note || '').trim() || (rp ? '恭喜發財，大吉大利' : '');
      var skin = p.skin || (rp ? 'red' : 'orange'), mimg = '';
      if (skin === 'custom') { mimg = p.img && inst.mimgPut ? inst.mimgPut(p.img) : ''; if (!mimg) skin = rp ? 'red' : 'orange'; }
      if (!rp) {
        // A lost response is not proof of failure. Keep this key for explicit
        // retries of the same details, and never publish an optimistic transfer.
        var key = JSON.stringify([ch.id, yuan, note]);
        if (!sheet.tickets.has(key)) sheet.tickets.set(key, W.hostUUID() || crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join(''));
        var opId = sheet.tickets.get(key);
        sheet.looks.set('tx_tf_' + opId, { skin: skin, mimg: mimg });
        sheet.busy = true;
        ++walletRead;
        inst.setState({ pay: Object.assign({}, p, { sending: true }) });
        W.api('/api/life/wallet/transfer?view=receipt', { body: { characterId: ch.id, amount: yuan, note: note, opId: opId } })
          .then(function (receipt) {
            if (!sameSheet(sheet)) return;
            inst.setState({ pay: Object.assign({}, p, { ph: 'sent', sending: false }), coins: Math.round(receipt.user * cur.per * 10) / 10 });
            setTimeout(function () {
              if (sameSheet(sheet) && inst.state.pay.ph === 'sent') inst.setState({ pay: null });
            }, 1150);
          }, function (error) {
            if (!sameSheet(sheet)) return;
            sheet.busy = false;
            var uncertain = !error?.status || error.status >= 500;
            inst.setState({ pay: Object.assign({}, p, { sending: false, retry: uncertain }) });
            flash(uncertain ? '未確認結果，可在這裡重試同一筆轉帳。' : error.message);
          });
        return;
      }
      inst.setState({ pay: Object.assign({}, p, { ph: 'sent' }), coins: Math.max(0, (s.coins || 0) - n) });
      var add = inst.push(who, [{ from: 'me', type: p.kind, amt: yuan, note: note, st: rp ? 'sent' : 'got', skin: skin, mimg: mimg, live: true }]), local = add && add[0];
      setTimeout(function () { if (inst.state.pay && inst.state.pay.ph === 'sent') inst.setState({ pay: null }); }, 1150);
      var req = W.api('/api/characters/' + encodeURIComponent(ch.id) + '/redpacket', { body: { amount: yuan, note: note } });
      req.catch(function (e) {
        if (local) inst.msgUpd(who, local.id, { st: 'back', sidLock: true }, [{ from: 'sys', text: (rp ? '紅包' : '轉帳') + '沒有送出：' + (e && e.message ? e.message : '連線失敗'), icon: p.kind }]);
      });
    };

    // 封面：我發的紅包、我發的轉帳、TA 發的（紅包和轉帳一起），各自一個；也可以用自己的照片
    function coverSheet(who, tab0) {
      var nm = nameOf(who), tab = tab0 === 'tf' ? 'tf' : 'rp';
      var el = overlay('xp-sheet xp-cover', '<div class="xp-scrim" data-x="close"></div><div class="xp-panel" role="document"><div class="xp-grab" aria-hidden="true"></div>' +
        '<h3>紅包與轉帳封面</h3><div class="xp-tabs" role="tablist"><button type="button" role="tab" data-x="tab" data-v="rp">我發的紅包</button><button type="button" role="tab" data-x="tab" data-v="tf">我發的轉帳</button><button type="button" role="tab" data-x="tab" data-v="npc">' + esc(nm) + ' 發的</button></div>' +
        '<div class="xp-cv-grid" data-grid></div><p class="xp-note" data-note></p><input type="file" accept="image/*" data-in="up" hidden></div>', '紅包封面');
      function curK() { var c = tab === 'npc' ? coverFor(who, 'rp', false) : coverFor(who, tab, true); return c || { k: tab === 'tf' ? 'orange' : 'red', mimg: '' }; }
      function paint() {
        var c = curK(), rows = (inst.MSKIN || []).slice(), g = el.querySelector('[data-grid]');
        Array.prototype.forEach.call(el.querySelectorAll('[data-x="tab"]'), function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-v') === tab)); });
        var tiles = rows.map(function (r) { return tileHTML(r[0], r[1], '', c.k === r[0]); });
        var mine = c.k === 'custom' && inst.mimgGet && inst.mimgGet(c.mimg);
        tiles.unshift('<button type="button" class="xp-cv xp-up' + (mine ? ' xp-on' : '') + '" data-x="up" aria-label="用自己的照片"' + (mine ? ' style="--cv:' + esc(cssURL(mine) + ' center/cover') + '"' : '') + '><span class="xp-cv-art">' + (mine ? '' : svgI('M12 5v14M5 12h14', 26)) + '</span><b>' + (mine ? '我的照片' : '自己的照片') + '</b></button>');
        g.innerHTML = tiles.join('');
        el.querySelector('[data-note]').textContent = tab === 'npc' ? nm + ' 發給你的紅包和轉帳，在你這裡會用這個封面。' : tab === 'tf' ? '之後發給 ' + nm + ' 的轉帳預設用這個封面，發的時候也可以再換。' : '之後發給 ' + nm + ' 的紅包預設用這個封面，發的時候也可以再換。';
      }
      function tileHTML(k, n, mimg, on) {
        var lk = envLook(k, mimg), bg = tab === 'tf' ? skinBg(k, mimg) : lk.hi;
        return '<button type="button" class="xp-cv ' + (tab === 'tf' ? 'xp-cvtf' : 'xp-cvrp') + (on ? ' xp-on' : '') + anCls(k) + '" data-x="pick" data-v="' + esc(k) + '" aria-pressed="' + on + '" aria-label="封面：' + esc(n) + '">' +
          '<span class="xp-cv-art" style="--cv:' + esc(bg) + ';--lo:' + esc(lk.lo) + '"><i></i></span><b>' + esc(n) + '</b></button>';
      }
      function save(v) {
        if (tab === 'npc') coverSet(who, 'npc', v); else coverSet(who, tab, v);
        // 正在發同一種（紅包或轉帳）：這一封也一起換
        var pp = inst.state.pay;
        if (tab !== 'npc' && pp && pp.kind === tab && pp.ph === 'form') {
          var im = v.k === 'custom' ? (inst.mimgGet ? inst.mimgGet(v.mimg) : '') : '';
          if (v.k !== 'custom' || im) inst.setState({ pay: Object.assign({}, pp, { skin: v.k, img: im }) });
        }
        paint(); refresh();
        var r = (inst.MSKIN || []).find(function (x) { return x[0] === v.k; });
        flash('已換成「' + (v.k === 'custom' ? '我的照片' : r ? r[1] : v.k) + '」');
      }
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-x]'); if (!b) return;
        var x = b.getAttribute('data-x');
        if (x === 'close') closeOv(el);
        else if (x === 'tab') { tab = b.getAttribute('data-v'); paint(); }
        else if (x === 'pick') save({ k: b.getAttribute('data-v'), mimg: '' });
        else if (x === 'up') { var inp = el.querySelector('[data-in="up"]'); inp.value = ''; inp.click(); }
      });
      el.querySelector('[data-in="up"]').addEventListener('change', function () {
        var f = this.files && this.files[0]; if (!f || typeof inst.readImg !== 'function') return;
        inst.readImg(f, 720, 0.82, function (src) { var k = inst.mimgPut ? inst.mimgPut(src) : ''; if (!k) { flash('照片存不下，換小一點的'); return; } save({ k: 'custom', mimg: k }); });
      });
      paint();
    }

    W.refresh();
  });
})();
