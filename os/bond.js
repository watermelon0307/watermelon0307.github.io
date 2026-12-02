/* 關係綁定與親密度卡片（聊天室）
   - 認識天數：從這位角色加進你的餘溫那天算起（像 QQ 的「在一起幾天」，這裡是認識幾天）。
   - 親密度：讀後端現成的關係進度（陌生／熟人／朋友／曖昧／戀人／結婚、點數、下一階段、紀錄、已解鎖的功能）。
   - 綁定關係：替這位角色選一個關係稱號，送出「想和你建立○○關係」，TA 同意後成為○○；
     「戀人」要這段關係走戀愛向、角色年滿 18、階段到曖昧以上，沒有符合就不會出現（18+ 閘門照舊）；
     還在「陌生」時 TA 會說想多認識你一點。稱號存在這台裝置（localStorage warmth.bond.<角色 id>），
     目前只顯示在卡片與聊天室，還沒寫進 AI 的人設。打卡只記連續天數，不加親密度。
   - WarmthBond.open(角色)、label(角色)（聊天室快捷鈕的字）、days(角色) */
(function () {
  'use strict';
  if (window.WarmthBond) return;
  var W = window.WOS, DAY = 86400000;
  var STAGES = ['陌生', '熟人', '朋友', '曖昧', '戀人', '結婚'];
  var UNLOCK = { feed: '動態', music: '音樂', dateInvite: '約會邀請', schedule: '行程', memo: '備忘', redpacket: '紅包', track: '位置追蹤', chatlog: '聊天紀錄', photos: '相簿', call: '通話', diary: '日記', cohabit: '同居', pet: '寵物' };
  // 稱號：顏色、徽章（emblem）
  var BOND = ['好友', '摯友', '閨蜜', '兄弟', '家人', '搭檔', '知己', '師徒'];
  var TONE = {
    戀人: ['#FF7AAE', '#FFB07A', 'heart'], 好友: ['#5FA8FF', '#7ED0FF', 'smile'], 摯友: ['#F2B84B', '#FFE09A', 'star'], 閨蜜: ['#3FCB8E', '#9BEFC8', 'flower'], 兄弟: ['#FF8A4C', '#FFC27A', 'bolt'],
    家人: ['#FF9F6B', '#FFD0A8', 'house'], 搭檔: ['#2FC4D6', '#8FE8F0', 'link'], 知己: ['#9A82FF', '#CDB8FF', 'moon'], 師徒: ['#5B7CFF', '#A6BAFF', 'book'], none: ['#8FB8FF', '#C9D8FF', 'dot']
  };
  var MILE = [7, 30, 100, 200, 365, 500, 1000];
  var cache = {};

  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ageNum(a) { var m = String(a == null ? '' : a).match(/\d{1,3}/); return m ? Number(m[0]) : null; }
  function adult(ch) { var n = ageNum(ch && ch.data && ch.data.age); return n !== null && n >= 18; }
  function dayStart(t) { var d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }
  function days(ch) { var t = Number(ch && ch.createdAt); if (!t) return 1; return Math.max(1, Math.round((dayStart(Date.now()) - dayStart(t)) / DAY) + 1); }
  function ymd(t) { var d = new Date(t); return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate(); }
  function hm(t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function lsGet(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 存不了就算了 */ } }
  function bound(ch) { var b = ch && lsGet('warmth.bond.' + ch.id); return b && b.t ? b : null; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function checkin(ch) { var c = lsGet('warmth.bond.chk.' + ch.id) || { last: '', n: 0 }; return { done: c.last === today(), n: c.n }; }

  function load(ch) {
    var c = cache[ch.id];
    if (c && c.v && Date.now() - c.at < 60000) return Promise.resolve(c.v);
    return W.api('/api/characters/' + encodeURIComponent(ch.id) + '/relationship').then(function (r) { cache[ch.id] = { at: Date.now(), v: r }; return r; });
  }
  function label(ch) {
    var b = bound(ch), c = cache[ch.id] && cache[ch.id].v;
    if (!cache[ch.id]) { cache[ch.id] = { at: 0, v: null }; load(ch).then(function () { try { if (W.refresh) W.refresh(); } catch (e) { /* 略過 */ } }, function () { /* 讀不到就只顯示天數 */ }); }
    return '認識 ' + days(ch) + ' 天' + (b ? ' · ' + b.t : c && c.stageName ? ' · ' + c.stageName : '');
  }

  // ---------- 徽章（兩個頭像中間那一枚） ----------
  var EMB = {
    heart: '<path d="M32 54C10 38 6 28 6 20 6 12 12 7 19 7c5 0 9 3 13 8 4-5 8-8 13-8 7 0 13 5 13 13 0 8-4 18-26 34z"/>',
    star: '<path d="M32 6l7.8 16.2 17.7 2.5-12.9 12.4 3.2 17.6L32 46.5 16.2 54.7l3.2-17.6L6.5 24.7l17.7-2.5z"/>',
    smile: '<circle cx="32" cy="32" r="25"/><circle cx="23" cy="26" r="3.4" fill="#fff"/><circle cx="41" cy="26" r="3.4" fill="#fff"/><path d="M20 38c4 7 20 7 24 0" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>',
    flower: '<g transform="translate(32 32)">' + [0, 72, 144, 216, 288].map(function (a) { return '<ellipse cx="0" cy="-15" rx="10" ry="14" transform="rotate(' + a + ')"/>'; }).join('') + '<circle r="9" fill="#fff"/></g>',
    bolt: '<path d="M36 4 14 36h14l-4 24 26-34H36z"/>',
    house: '<path d="M32 6 5 30h8v26h14V40h10v16h14V30h8z"/>',
    link: '<path d="M26 38a10 10 0 0 1 0-14l8-8a10 10 0 0 1 14 14l-4 4M38 26a10 10 0 0 1 0 14l-8 8a10 10 0 0 1-14-14l4-4" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>',
    moon: '<path d="M44 8a26 26 0 1 0 12 36A22 22 0 0 1 44 8z"/>',
    book: '<path d="M6 12c10-3 20-1 26 5v38C26 49 16 47 6 50zM58 12c-10-3-20-1-26 5v38c6-6 16-8 26-5z"/>',
    dot: '<circle cx="32" cy="32" r="22"/>'
  };
  function emblem(kind, c1, c2) { return '<svg class="emb" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="wbg' + kind + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + c2 + '"/><stop offset="1" stop-color="' + c1 + '"/></linearGradient></defs><g fill="url(#wbg' + kind + ')" style="color:' + c1 + '">' + EMB[kind] + '</g></svg>'; }

  var css = '#wbd{position:fixed;inset:0;z-index:2147482800;display:grid;place-items:center;padding:14px;font:400 14px/1.6 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC",sans-serif;color:#F4F6FC;-webkit-font-smoothing:antialiased}' +
    '#wbd .dim{position:absolute;inset:0;background:radial-gradient(70% 45% at 50% 25%,var(--aura),transparent 70%),rgba(5,8,18,.58);-webkit-backdrop-filter:blur(14px) saturate(1.3);backdrop-filter:blur(14px) saturate(1.3);animation:wbF .3s both;transition:background .6s}' +
    '#wbd .cd{position:relative;width:min(390px,100%);max-height:94vh;overflow-y:auto;border-radius:34px;background:linear-gradient(165deg,rgba(255,255,255,.2),rgba(255,255,255,.06) 40%,rgba(255,255,255,.1));-webkit-backdrop-filter:blur(30px) saturate(1.6);backdrop-filter:blur(30px) saturate(1.6);box-shadow:inset 0 0 0 1px rgba(255,255,255,.28),inset 0 1px 0 rgba(255,255,255,.45),0 30px 80px rgba(0,0,0,.5);animation:wbU .5s cubic-bezier(.22,1,.36,1) both;scrollbar-width:none;isolation:isolate}' +
    '#wbd .cd::-webkit-scrollbar{display:none}' +
    '#wbd .hero{position:relative;padding:22px 18px 8px;text-align:center;overflow:hidden;border-radius:34px 34px 0 0}' +
    '#wbd .hero::before{content:"";position:absolute;inset:-40% -20% 20%;z-index:-1;background:radial-gradient(closest-side,var(--aura),transparent);filter:blur(10px);animation:wbDrift 9s ease-in-out infinite alternate;transition:background .6s}' +
    '#wbd .x{position:absolute;top:12px;right:12px;z-index:3;width:34px;height:34px;border:0;border-radius:17px;color:#fff;font-size:18px;background:rgba(255,255,255,.16);cursor:pointer}' +
    '#wbd .bk{position:absolute;top:12px;left:12px;z-index:3;height:34px;padding:0 14px 0 10px;border:0;border-radius:17px;color:#fff;font:600 13px inherit;font-family:inherit;background:rgba(255,255,255,.16);cursor:pointer}' +
    '#wbd .tt{font:600 10.5px ui-monospace,Menlo,monospace;letter-spacing:.34em;color:rgba(244,246,252,.6)}' +
    '#wbd .pair{position:relative;display:flex;align-items:center;justify-content:center;margin-top:16px;height:96px}' +
    '#wbd .av{position:relative;z-index:2;flex:none;width:86px;height:86px;border-radius:50%;overflow:hidden;display:grid;place-items:center;font:700 28px "Noto Serif TC",serif;color:#fff;background:linear-gradient(135deg,#AEC8F5,#9FB5FF);box-shadow:0 0 0 3px rgba(255,255,255,.7),0 0 0 8px rgba(255,255,255,.14),0 16px 30px -10px var(--c1)}' +
    '#wbd .av img{width:100%;height:100%;object-fit:cover;display:block}#wbd .av.ta{background:linear-gradient(135deg,#FFC4DA,#FFD9A8)}' +
    '#wbd .mid{position:relative;z-index:3;flex:none;width:92px;height:62px;margin:0 -8px;display:grid;place-items:center}' +
    '#wbd .mid .wv{position:absolute;inset:0;width:100%;height:100%;fill:none;stroke:var(--c2);stroke-width:3;stroke-linecap:round;opacity:.9;filter:drop-shadow(0 0 6px var(--c1))}' +
    '#wbd .mid .emb{position:relative;width:46px;height:46px;filter:drop-shadow(0 4px 10px var(--c1));animation:wbBeat 2s ease-in-out infinite}' +
    '#wbd .nm{display:flex;justify-content:space-between;margin:6px 10px 0;font-size:12.5px;color:rgba(244,246,252,.72)}' +
    '#wbd .ttl{margin:10px 0 0;font:900 46px/1.1 "Noto Sans TC","PingFang TC",sans-serif;font-style:italic;letter-spacing:.04em;color:#fff;background:linear-gradient(180deg,#fff 8%,var(--c2) 42%,var(--c1));-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;-webkit-text-stroke:2px rgba(255,255,255,.0);filter:drop-shadow(0 3px 0 rgba(255,255,255,.9)) drop-shadow(0 8px 14px var(--c1))}' +
    '#wbd .ttl.none{font-size:22px;font-style:normal;font-weight:700;letter-spacing:.2em;filter:none;-webkit-text-fill-color:rgba(244,246,252,.7);background:none}' +
    '#wbd .ds{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:12px 16px 0;padding:12px 14px;border-radius:22px;background:rgba(255,255,255,.1);box-shadow:inset 0 0 0 1px rgba(255,255,255,.18)}' +
    '#wbd .ds div{text-align:left}#wbd .ds small{display:block;font-size:12px;color:rgba(244,246,252,.65)}#wbd .ds b{font:700 34px/1.1 "Cormorant Garamond",Georgia,"Noto Serif TC",serif;background:linear-gradient(120deg,var(--c1),var(--c2));-webkit-background-clip:text;background-clip:text;color:transparent}#wbd .ds b em{font:600 15px "Noto Serif TC",serif;font-style:normal;margin-left:4px;-webkit-text-fill-color:#fff}' +
    '#wbd .ds span{display:block;margin-top:2px;font-size:11.5px;color:rgba(244,246,252,.55)}' +
    '#wbd .ck{flex:none;display:inline-flex;align-items:center;gap:6px;height:42px;padding:0 20px;border:0;border-radius:21px;font:700 15px inherit;font-family:inherit;color:#fff;cursor:pointer;background:linear-gradient(120deg,var(--c1),var(--c2));box-shadow:inset 0 1px 0 rgba(255,255,255,.5),0 10px 22px -8px var(--c1);transition:transform .2s}#wbd .ck:active{transform:scale(.96)}#wbd .ck[disabled]{color:rgba(255,255,255,.7);background:rgba(255,255,255,.14);box-shadow:inset 0 0 0 1px rgba(255,255,255,.22);cursor:default}' +
    '#wbd .bd{display:flex;justify-content:center;margin-top:10px}#wbd .bd button{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 16px;border:0;border-radius:16px;font:600 13px inherit;font-family:inherit;color:#fff;cursor:pointer;background:rgba(255,255,255,.14);box-shadow:inset 0 0 0 1px rgba(255,255,255,.3)}' +
    '#wbd .sec{margin:14px 16px 0;padding:14px 14px 12px;border-radius:24px;background:rgba(255,255,255,.1);box-shadow:inset 0 0 0 1px rgba(255,255,255,.18)}' +
    '#wbd .sec .h{display:flex;align-items:flex-start;justify-content:space-between}#wbd .sec .h small{display:block;font-size:12.5px;color:rgba(244,246,252,.68)}#wbd .sec .h b{display:block;font:700 40px/1.1 ui-monospace,Menlo,monospace;letter-spacing:-.02em;background:linear-gradient(120deg,var(--c1),var(--c2));-webkit-background-clip:text;background-clip:text;color:transparent}#wbd .sec .h em{display:block;margin-top:2px;font-style:normal;font-size:13px;color:rgba(244,246,252,.7)}#wbd .sec .h em i{font-style:normal;color:var(--c2);font-weight:700}' +
    '#wbd .sec .lk{border:0;background:none;color:rgba(244,246,252,.75);font:inherit;font-size:13px;cursor:pointer;padding:6px 0 6px 10px}' +
    '#wbd .trk{position:relative;display:flex;align-items:flex-start;justify-content:space-between;margin:16px 0 0}' +
    '#wbd .trk .nd{position:relative;z-index:1;width:64px;text-align:center;font-size:12px;color:rgba(244,246,252,.6)}#wbd .trk .nd i{display:grid;place-items:center;width:52px;height:52px;margin:0 auto 6px;border-radius:50%;font:700 15px ui-monospace,Menlo,monospace;font-style:normal;color:var(--c1);box-shadow:inset 0 0 0 2px var(--c1);background:rgba(255,255,255,.08)}' +
    '#wbd .trk .nd.on i{color:#fff;background:linear-gradient(135deg,var(--c2),var(--c1));box-shadow:0 8px 18px -6px var(--c1)}#wbd .trk .nd.on{color:#fff;font-weight:700}' +
    '#wbd .trk .ln{position:absolute;top:25px;height:5px;border-radius:3px;background:rgba(255,255,255,.16)}#wbd .trk .ln i{display:block;height:100%;width:var(--p);border-radius:3px;background:linear-gradient(90deg,var(--c1),var(--c2));box-shadow:0 0 10px var(--c1);transition:width 1s cubic-bezier(.22,1,.36,1)}#wbd .trk .ln b{position:absolute;left:0;right:0;top:-24px;text-align:center;font:600 13px ui-monospace,Menlo,monospace;color:#fff}' +
    '#wbd .tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:14px 16px 0}#wbd .tiles button{display:grid;justify-items:center;gap:5px;padding:12px 4px 10px;border:0;border-radius:20px;font:inherit;font-size:12.5px;color:#fff;cursor:pointer;background:rgba(255,255,255,.1);box-shadow:inset 0 0 0 1px rgba(255,255,255,.18);transition:transform .2s}#wbd .tiles button:active{transform:scale(.96)}#wbd .tiles button small{font-size:10.5px;color:rgba(244,246,252,.55)}#wbd .tiles svg{width:26px;height:26px;fill:none;stroke:var(--c2);stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}' +
    '#wbd .ft{display:grid;gap:8px;margin:16px 16px 18px}#wbd .ft button{height:46px;border:0;border-radius:23px;font:700 15px inherit;font-family:inherit;letter-spacing:.06em;color:#fff;cursor:pointer;background:linear-gradient(120deg,var(--c1),var(--c2));box-shadow:inset 0 1px 0 rgba(255,255,255,.5),0 12px 26px -10px var(--c1)}#wbd .ft button.w{font-weight:600;background:rgba(255,255,255,.12);box-shadow:inset 0 0 0 1px rgba(255,255,255,.2)}' +
    '#wbd .sub{padding:56px 16px 6px}#wbd .sub h3{margin:0 0 4px;font-size:18px;letter-spacing:.06em}#wbd .sub p.n{margin:0 0 10px;font-size:12.5px;color:rgba(244,246,252,.65)}' +
    '#wbd .opts{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}#wbd .opts button{height:46px;border:0;border-radius:16px;font:700 14px inherit;font-family:inherit;color:#fff;cursor:pointer;background:rgba(255,255,255,.12);box-shadow:inset 0 0 0 1px rgba(255,255,255,.2);transition:background .2s,transform .2s}#wbd .opts button:active{transform:scale(.95)}#wbd .opts button[aria-pressed="true"]{background:linear-gradient(120deg,var(--c1),var(--c2));box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.7)}#wbd .opts button.lock{opacity:.42}' +
    '#wbd .li{display:flex;justify-content:space-between;gap:10px;padding:11px 2px;border-bottom:1px solid rgba(255,255,255,.1);font-size:13.5px}#wbd .li:last-child{border-bottom:0}#wbd .li small{display:block;font-size:11.5px;color:rgba(244,246,252,.5)}#wbd .li b{flex:none;font:700 15px ui-monospace,Menlo,monospace;color:var(--c2)}#wbd .li.lk{opacity:.5}' +
    '#wbd .note{margin:10px 2px 0;font-size:11.5px;line-height:1.7;color:rgba(244,246,252,.55)}' +
    /* 綁定對話：粉色的「想和你建立…關係」「我們成為…啦」 */
    '#wbd .req{display:flex;flex-direction:column;gap:14px;padding:6px 0 0}#wbd .rq{position:relative;max-width:78%;padding:16px 16px 14px;border-radius:22px;color:#fff;background:linear-gradient(150deg,var(--c1),var(--c2));box-shadow:0 14px 30px -12px var(--c1);animation:wbPop .5s cubic-bezier(.34,1.56,.64,1) both}' +
    '#wbd .rq.me{align-self:flex-end;border-top-right-radius:6px}#wbd .rq.ta{align-self:flex-start;border-top-left-radius:6px}' +
    '#wbd .rq b{display:block;font-size:19px;line-height:1.35;letter-spacing:.04em}#wbd .rq small{display:block;margin:4px 0 10px;font-size:12px;opacity:.9}' +
    '#wbd .rq .pl{display:block;height:36px;border-radius:18px;line-height:36px;text-align:center;font-size:13.5px;font-weight:600;background:rgba(255,255,255,.35)}#wbd .rq button{width:100%;height:38px;border:0;border-radius:19px;font:700 14px inherit;font-family:inherit;color:var(--c1);cursor:pointer;background:#fff}' +
    '#wbd .rq .ava{position:absolute;right:10px;top:-18px;display:flex}#wbd .rq .ava span{width:44px;height:44px;margin-left:-10px;border-radius:50%;overflow:hidden;display:grid;place-items:center;font-weight:700;color:#fff;background:linear-gradient(135deg,#AEC8F5,#9FB5FF);box-shadow:0 0 0 3px #fff}#wbd .rq .ava img{width:100%;height:100%;object-fit:cover}' +
    '#wbd .hearts{position:absolute;inset:0;pointer-events:none;overflow:hidden}#wbd .hearts i{position:absolute;bottom:-20px;font-style:normal;animation:wbUp 2.4s ease-out forwards}' +
    '#wbd :focus-visible{outline:2px solid #fff;outline-offset:2px}' +
    '@keyframes wbF{from{opacity:0}}@keyframes wbU{from{opacity:0;transform:translateY(24px) scale(.97)}}@keyframes wbBeat{0%,100%{transform:scale(1)}50%{transform:scale(1.16)}}@keyframes wbDrift{to{transform:translateX(24px) scale(1.1)}}@keyframes wbPop{from{opacity:0;transform:translateY(14px) scale(.9)}}@keyframes wbUp{0%{opacity:0;transform:translateY(0) scale(.6)}15%{opacity:1}100%{opacity:0;transform:translateY(-420px) scale(1.2) rotate(18deg)}}@media (prefers-reduced-motion:reduce){#wbd *{animation:none!important;transition:none!important}}';

  var ICON = {
    perk: '<svg viewBox="0 0 24 24"><path d="M12 3.5l7 3v5.2c0 4.3-3 7.6-7 8.8-4-1.2-7-4.5-7-8.8V6.5z"/><path d="M9 12l2.2 2.2L15.5 10"/></svg>',
    cal: '<svg viewBox="0 0 24 24"><rect x="4" y="5.5" width="16" height="14" rx="3"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/></svg>',
    gift: '<svg viewBox="0 0 24 24"><rect x="4" y="9" width="16" height="11" rx="2"/><path d="M12 9v11M4 13h16M12 9c-1.5-3-5-3.5-5-1s3 1 5 1c2 0 5 1.5 5-1s-3.5-2-5 1"/></svg>'
  };
  function close() { var e = document.getElementById('wbd'); if (e) e.remove(); }
  function userInfo() {
    return W.api('/api/bootstrap').then(function (r) { var u = r && r.user || {}; return { name: u.nickname || u.name || '我', av: typeof u.avatar === 'string' && /^(https?:|data:image|\/)/.test(u.avatar) ? u.avatar : '' }; }, function () { return { name: '我', av: '' }; });
  }
  function av(src, name, cls) { return '<span class="av ' + (cls || '') + '">' + (src ? '<img src="' + esc(src) + '" alt="">' : esc(String(name || '?').slice(0, 1))) + '</span>'; }
  function mini(src, name) { return '<span>' + (src ? '<img src="' + esc(src) + '" alt="">' : esc(String(name || '?').slice(0, 1))) + '</span>'; }

  function open(ch) {
    if (!ch || !ch.id || !W || !W.api) return;
    close();
    if (!document.getElementById('wbd-css')) { var st = document.createElement('style'); st.id = 'wbd-css'; st.textContent = css; document.head.appendChild(st); }
    var el = document.createElement('div'); el.id = 'wbd'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', '親密度');
    el.innerHTML = '<div class="dim" data-b="x"></div><div class="cd"><div id="wbb"><p class="tt" style="padding:70px 0;text-align:center">讀取中…</p></div></div>';
    document.body.appendChild(el);
    var rel = null, me = { name: '我', av: '' }, view = 'card', pending = null, timers = [];
    function tone() { var b = bound(ch); return TONE[b ? b.t : 'none'] || TONE.none; }
    function paint() { var t = tone(), n = el.querySelector('.cd'); n.style.setProperty('--c1', t[0]); n.style.setProperty('--c2', t[1]); var a = t[0] + '55'; n.style.setProperty('--aura', a); el.querySelector('.dim').style.setProperty('--aura', a); }
    function stageNo() { return rel ? Math.max(0, Math.min(5, rel.stage | 0)) : 0; }
    function canRomance() { return !!rel && rel.track === 'romance' && adult(ch) && stageNo() >= 3; }
    function head(back) { return (back ? '<button type="button" class="bk" data-b="back">‹ 返回</button>' : '') + '<button type="button" class="x" data-b="x" aria-label="關閉">×</button>'; }

    function card() {
      var b = bound(ch), t = tone(), si = stageNo(), names = rel && rel.stageNames || STAGES, ck = checkin(ch);
      var pts = rel ? rel.points | 0 : 0, floor = rel ? rel.floor | 0 : 0, next = rel && rel.nextAt ? rel.nextAt : 0, pct = next ? Math.max(0, Math.min(100, (pts - floor) / Math.max(1, next - floor) * 100)) : 100;
      var gain = 0; if (rel && rel.log) rel.log.forEach(function (l) { if (l.delta > 0 && Date.now() - l.at <= 6 * DAY) gain += l.delta; });
      return head(false) + '<div class="hero"><p class="tt">INTIMACY · 親密度</p>' +
        '<div class="pair">' + av(me.av, me.name) + '<span class="mid"><svg class="wv" viewBox="0 0 92 62"><path d="M2 31c14-26 24 26 38 0s24 26 50 0"/></svg>' + emblem(t[2], t[0], t[1]) + '</span>' + av(ch.avatar, ch.name, 'ta') + '</div>' +
        '<div class="nm"><span>' + esc(me.name) + '</span><span>' + esc(ch.name) + '</span></div>' +
        '<p class="ttl' + (b ? '' : ' none') + '">' + (b ? esc(b.t) : '尚未綁定關係') + '</p>' +
        '<div class="bd"><button type="button" data-b="bind">' + (b ? '更換關係 ✎' : '＋ 綁定關係') + '</button></div></div>' +
        '<div class="ds"><div><small>你們已經認識</small><b>' + days(ch) + '<em>天</em></b><span>從 ' + ymd(Number(ch.createdAt) || Date.now()) + ' 開始' + (ck.n ? ' · 連續打卡 ' + ck.n + ' 天' : '') + '</span></div>' +
        '<button type="button" class="ck" data-b="ck"' + (ck.done ? ' disabled' : '') + '>' + (ck.done ? '✓ 今日已打卡' : '♡ 打卡') + '</button></div>' +
        (rel ? '<div class="sec"><div class="h"><div><small>總親密度</small><b>' + pts + '</b><em>目前階段「' + esc(names[si]) + '」 · 近 6 日新增 <i>+' + gain + '</i></em></div><button type="button" class="lk" data-b="log">查看記錄 ›</button></div>' +
          '<div class="trk"><div class="nd on"><i>' + floor + '</i>' + esc(names[si]) + '</div><div class="ln" style="left:56px;right:56px;width:auto"><i style="--p:' + pct.toFixed(1) + '%"></i>' + (next ? '<b>' + pts + '</b>' : '') + '</div><div class="nd"><i>' + (next || '∞') + '</i>' + esc(next ? rel.nextStageName : '已是最高') + '</div></div>' +
          '<p class="note" style="text-align:center;margin-top:6px">' + (next ? '再累積 ' + (next - pts) + ' 點，進到「' + esc(rel.nextStageName) + '」' : '已經到最高階段了') + (rel.pendingEvent ? ' · 有一個關係事件在等你' : '') + '</p></div>'
          : '<p class="note" style="text-align:center">暫時讀不到親密度，天數照常顯示。</p>') +
        '<div class="tiles"><button type="button" data-b="perk">' + ICON.perk + '我的權益<small>' + (rel ? Object.keys(rel.unlocks || {}).filter(function (k) { return rel.unlocks[k].open; }).length + ' / ' + Object.keys(rel.unlocks || {}).length : '') + '</small></button>' +
        '<button type="button" data-b="ann">' + ICON.cal + '紀念日<small>留存重要時刻</small></button><button type="button" data-b="gift">' + ICON.gift + '送禮<small>去送一份心意</small></button></div>' +
        '<div class="ft"><button type="button" data-b="x">好</button></div>';
    }
    function bindView() {
      var b = bound(ch), si = stageNo(), cur = b && b.t, list = BOND.concat(canRomance() ? ['戀人'] : []);
      return head(true) + '<div class="sub"><h3>替 ' + esc(ch.name) + ' 選一個關係</h3><p class="n">送出邀請，TA 同意就成為你們的關係。</p><div class="opts">' +
        list.map(function (t) { return '<button type="button" data-b="pick" data-t="' + t + '" aria-pressed="' + (cur === t) + '">' + t + '</button>'; }).join('') + '</div>' +
        '<p class="note">稱號存在這台裝置，會顯示在卡片與聊天室上。' + (canRomance() ? '' : '「戀人」需要這段關係走戀愛向、角色年滿 18，並且到「曖昧」以上才會出現。') + '</p>' +
        (cur ? '<div class="ft" style="margin:12px 0 0"><button type="button" class="w" data-b="unbind">解除「' + esc(cur) + '」</button></div>' : '') + '</div>';
    }
    function reqView() {
      var t = pending, c = TONE[t] || TONE.none, ok = pending && pending.ok, name = pending && pending.t;
      c = TONE[name] || TONE.none;
      return head(true) + '<div class="sub"><div class="req">' +
        '<div class="rq me"><b>想和你建立<br>' + esc(name) + '關係</b><small>專屬權益等你解鎖 ›</small><span class="pl">' + (pending.state === 'wait' ? '等待 TA 回應…' : pending.ok ? '已同意' : 'TA 還在想') + '</span></div>' +
        (pending.state === 'done' ? (pending.ok
          ? '<div class="rq ta"><span class="ava">' + mini(ch.avatar, ch.name) + mini(me.av, me.name) + '</span><b style="padding-right:90px">我們<br>成為' + esc(name) + '啦！</b><small>慢慢相處，親密度會一起長大 ›</small><button type="button" data-b="back">查看權益</button></div><div class="hearts">' + new Array(14).join('').split('').map(function () { return ''; }).join('') + '</div>'
          : '<div class="rq ta"><b>我還想多認識你一點…</b><small>再多聊幾句，到「熟人」就能綁定。</small><button type="button" data-b="back">好</button></div>') : '') +
        '</div></div>';
    }
    function perkView() {
      var u = rel && rel.unlocks || {}, ks = Object.keys(u);
      return head(true) + '<div class="sub"><h3>我的權益</h3><p class="n">隨著關係階段解鎖；階段到了就自動開放。</p>' + (ks.length ? ks.sort(function (a, b) { return (u[a].open ? 0 : 1) - (u[b].open ? 0 : 1) || u[a].stage - u[b].stage; }).map(function (k) { return '<div class="li' + (u[k].open ? '' : ' lk') + '"><span>' + esc(UNLOCK[k] || k) + '<small>' + (u[k].open ? '已解鎖' : '到「' + esc(u[k].stageName) + '」解鎖') + '</small></span><b>' + (u[k].open ? '✓' : '🔒') + '</b></div>'; }).join('') : '<p class="note">暫時讀不到。</p>') + '</div>';
    }
    function annView() {
      var d = days(ch), nextM = MILE.filter(function (m) { return m > d; })[0];
      return head(true) + '<div class="sub"><h3>紀念日</h3><p class="n">從 ' + ymd(Number(ch.createdAt) || Date.now()) + ' 認識，今天是第 ' + d + ' 天。' + (nextM ? '離第 ' + nextM + ' 天還有 ' + (nextM - d) + ' 天。' : '') + '</p>' +
        MILE.map(function (m) { var at = (Number(ch.createdAt) || Date.now()) + (m - 1) * DAY; return '<div class="li' + (m > d ? ' lk' : '') + '"><span>認識第 ' + m + ' 天<small>' + ymd(at) + '</small></span><b>' + (m <= d ? '✓' : '還 ' + (m - d) + ' 天') + '</b></div>'; }).join('') + '</div>';
    }
    function logView() {
      var l = rel && rel.log || [];
      return head(true) + '<div class="sub"><h3>親密度記錄</h3><p class="n">每一次累積的來源。</p>' + (l.length ? l.slice().reverse().slice(0, 40).map(function (x) { return '<div class="li"><span>' + esc(x.reason || '互動') + '<small>' + hm(x.at) + '</small></span><b>' + (x.delta > 0 ? '+' : '') + x.delta + '</b></div>'; }).join('') : '<p class="note">還沒有記錄。</p>') + '</div>';
    }
    function draw() {
      var box = el.querySelector('#wbb');
      box.innerHTML = view === 'bind' ? bindView() : view === 'req' ? reqView() : view === 'perk' ? perkView() : view === 'ann' ? annView() : view === 'log' ? logView() : card();
      paint();
      if (view === 'req' && pending && pending.state === 'done' && pending.ok) {
        var hs = box.querySelector('.hearts'), c = tone();
        if (hs) for (var i = 0; i < 16; i++) { var h = document.createElement('i'); h.textContent = ['♥', '♡', '✦'][i % 3]; h.style.cssText = 'left:' + (6 + Math.random() * 88) + '%;color:' + (i % 2 ? c[0] : c[1]) + ';font-size:' + (14 + Math.random() * 18) + 'px;animation-delay:' + (Math.random() * 0.9).toFixed(2) + 's'; hs.appendChild(h); }
      }
    }
    function go(v) { view = v; draw(); var cd = el.querySelector('.cd'); cd.scrollTop = 0; }
    function refresh() { try { if (W.refresh) W.refresh(); } catch (e) { /* 略過 */ } }
    Promise.all([load(ch).catch(function () { return null; }), userInfo()]).then(function (r) { rel = r[0]; me = r[1]; draw(); });
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-b]'); if (!b) return; var a = b.getAttribute('data-b');
      if (a === 'x') { timers.forEach(clearTimeout); close(); }
      else if (a === 'back') go('card');
      else if (a === 'bind') go('bind');
      else if (a === 'perk' || a === 'ann' || a === 'log') go(a);
      else if (a === 'gift') { close(); try { W.go('Wallet.dc.html#local'); } catch (er) { /* 略過 */ } }
      else if (a === 'ck') { var c = lsGet('warmth.bond.chk.' + ch.id) || { last: '', n: 0 }, y = new Date(Date.now() - DAY), yk = y.getFullYear() + '-' + (y.getMonth() + 1) + '-' + y.getDate(); lsSet('warmth.bond.chk.' + ch.id, { last: today(), n: c.last === yk ? c.n + 1 : 1 }); draw(); }
      else if (a === 'pick') {
        var t = b.getAttribute('data-t'), ok = stageNo() >= 1 && (t !== '戀人' || canRomance());
        pending = { t: t, state: 'wait', ok: ok }; go('req');
        timers.push(setTimeout(function () { if (!pending) return; pending.state = 'done'; if (ok) { lsSet('warmth.bond.' + ch.id, { t: t, at: Date.now() }); refresh(); } draw(); }, 1500));
      }
      else if (a === 'unbind') { lsSet('warmth.bond.' + ch.id, null); refresh(); go('card'); }
    });
    el.addEventListener('keydown', function (e) { if (e.key === 'Escape') { timers.forEach(clearTimeout); close(); } });
  }
  window.WarmthBond = { open: open, label: label, days: days, bound: bound, load: load };
})();
