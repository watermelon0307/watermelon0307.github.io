/* 長文排版（WARMTH OS · 一對一聊天）
   登記表（os/chat-styles.js）裡 prose: true 的排版才載這一支：把較長的回覆排成書頁的樣子，最前面多一張信頭。
   - 只管「怎麼顯示」：訊息本身一個字都不改。畫面上每一段文字照原來的順序放著，換行和星號留在看不見的 <span> 裡，
     所以氣泡的 textContent 仍然等於原文；複製、搜尋、收藏、朗讀讀的都是資料，不受影響。
   - 全部用 React 元素組（os/lib/dc-runtime.js 的 wProse 來拿），不碰 innerHTML；逐字顯示時每多一個字就重組一次，版面不會跳掉。
   - 每一段文字都單獨包在自己的 <span>：os/emoji.js 會把 [微笑] 換成圖，換掉的是 span 裡面，React 不會找不到節點。
   - 信頭只放真的資料：日期、時間；今天那一張另外有 TA 現在的狀態、還新的天氣、TA 自己的簽名。沒有的那一行就不出現。
   換到別的排版：欄位不再加上去、樣式拿掉，畫面和沒有這支程式時一樣。各排版的長相寫在 os/chat-styles/<代號>.css。

   類名：.cp 整段（.cp-long 長文、.cp-tiny 很短的一句、.cp-in 只有行內標記）
         .cp-p 段落（.cp-key 自成一段的短句、.cp-say 整段都是說的話、.cp-li 清單的一行）.cp-h 小標 .cp-hr 段落之間的花飾
         .cp-q 引號裡的話 .cp-b 強調 .cp-a 動作 .cp-n 括號裡的旁白 .cp-k 看不見的記號
         信頭：.cp-head > .cp-hd（.cp-dd 日 .cp-dm 月與年 .cp-dw 星期 .cp-dt 時間）、.cp-l（.is-now .is-sky .is-sign） */
(function () {
  'use strict';
  var W = window.WOS, R = document.documentElement;
  if (window.YWProse) return;

  // ---------- 一、把一段字拆開 ----------
  var HR = /^[ \t　]*(?:(?:\*[ \t　]*){3,}|(?:[-_=~][ \t]*){3,}|(?:[＊※◇◆·•・—─][ \t　]*){3,})$/;
  var LI = /^(?:\d{1,3}[.)、．](?!\d)|[-+•·・*][ \t]|[（(]\d{1,3}[)）]|[①-⑳]|[`>|])/;   // 清單、程式碼、引用：不是詩裡的短句，不要放大
  var PAIR = { '「': '」', '『': '』', '“': '”', '〝': '〞' };
  var CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;

  /** 行內：引號、**強調**、*動作*、（旁白）。live＝字還在一個一個出來：還沒收尾的先當作有收，不會閃出星號。回傳 [類, 子陣列] 與 ['', 文字] */
  function inline(s, live, depth) {
    if (!s.length) return [];
    if (!/[*＊「『“〝"（(]/.test(s)) return [['',s]];
    let hasCJK, ends, lastHalf, lastFull;
    var out = [], buf = '', i = 0;
    function flush() { if (buf) { out.push(['', buf]); buf = ''; } }
    function push(cls, open, body, close) {
      flush();
      var kids = depth < 3 ? inline(body, live, depth + 1) : [['', body]];
      out.push([cls, open, kids, close]);
      i += open.length + body.length + close.length;
    }
    while (i < s.length) {
      var c = s[i], end;
      if (c === '*' || c === '＊') {
        var two = s[i + 1] === c, mk = two ? c + c : c, after = s[i + mk.length];
        if (after && !/[\s*＊]/.test(after)) {
          end = s.indexOf(mk, i + mk.length);
          if (!two) while (end > 0 && s[end + 1] === c) { end = s.indexOf(mk, end + 2); }   // *動作* 裡面可以有 **強調**
          var b = end < 0 ? s.slice(i + mk.length) : s.slice(i + mk.length, end);
          // 3*4*5 這種算式不是動作：前後都貼著數字或字母就不管
          var math = !two && /[0-9A-Za-z)]/.test(s[i - 1] || '') && /[0-9A-Za-z(]/.test(after);
          if (!math && (end > 0 && !/\s$/.test(b) || end < 0 && live)) { push(two ? 'b' : 'a', mk, b, end < 0 ? '' : mk); continue; }
        }
        // 星號剛出來，後面還沒有字：先藏著
        if (live && i + mk.length >= s.length) { flush(); out.push(['k', s.slice(i)]); i = s.length; continue; }
      } else if (PAIR[c]) {
        // Repeated unmatched opening quotes in pasted text used to rescan
        // the rest of a line for every character. Match long lines just once.
        let j = i + 1;
        if (!live && s.length > 512) {
          if (!ends) {
            ends = new Map();
            const stack = new Map(Object.entries(PAIR).map(([open,close]) => [close,[]]));
            for (let at = 0; at < s.length; at++) {
              const ch = s[at], seen = stack.get(ch);
              if (PAIR[ch]) stack.get(PAIR[ch]).push(at);
              else if (seen?.length) ends.set(seen.pop(),at);
            }
          }
          j = ends.get(i) ?? s.length;
        } else {
          let n = 1;
          for (; j < s.length; j++) {
            if (s[j] === c) n++;
            else if (s[j] === PAIR[c] && !--n) break;
          }
        }
        if (j < s.length || live) { quote(c, s.slice(i + 1, j), j < s.length ? PAIR[c] : ''); continue; }
      } else if (c === '"') {
        end = s.indexOf('"', i + 1);
        if (end > i + 1 || end < 0 && live && !/\w/.test(s[i - 1] || '')) { quote(c, end < 0 ? s.slice(i + 1) : s.slice(i + 1, end), end < 0 ? '' : '"'); continue; }
      } else if (c === '（' || c === '(' && (hasCJK ??= CJK.test(s))) {
        // Pasted transcripts may contain many unclosed asides. A failed
        // search can skip all subsequent openers of the same width.
        const full = c === '（';
        const last = full ? (lastFull ??= s.lastIndexOf('）')) : (lastHalf ??= s.lastIndexOf(')'));
        end = i < last ? s.indexOf(full ? '）' : ')', i + 1) : -1;
        if (end > i + 2) { note(s.slice(i, end + 1)); continue; }
      }
      buf += c; i++;
    }
    flush();
    return out;
    // 引號、括號本身看得見，所以跟著一起放進去
    function quote(o, body, cl) { flush(); out.push(['q', '', [['', o]].concat(depth < 3 ? inline(body, live, depth + 1) : [['', body]], cl ? [['', cl]] : []), '']); i += o.length + body.length + cl.length; }
    function note(t) { flush(); out.push(['n', '', [['', t]], '']); i += t.length; }
  }

  /** 整則：回傳 { long, tiny, plain, blocks: [{ t: 'p'|'h'|'hr', pre, kids, post, cls }] }；pre／post 是看不見的記號（換行、# 、行首空白） */
  function padding(ch) {
    return ch === ' ' || ch === '\t' || ch === '　';
  }
  function parse(text, live, memo) {
    // Only a complete line has stable inline marks. A translation, correction
    // or replacement can change earlier text. Never assume a delta is an append.
    const saved = memo?.sealed;
    const before = saved && text.startsWith(saved.source) ? saved : null;
    const parts = text.slice(before?.source.length || 0).split(/(\n+)/);
    const blocks = before ? before.blocks.slice() : [];
    let marks = before?.marks || false, paras = before?.paras || 0, pre = before?.pre || '';
    function space(s) {
      if (!blocks.length) { pre += s; return; }
      const index = blocks.length - 1, line = blocks[index];
      // New blank lines can extend a separator in the cached prefix.
      if (line === memo?.sealed?.blocks[index]) blocks[index] = { ...line, post:line.post+s };
      else line.post += s;
    }
    for (let i = 0; i < parts.length; i++) {
      if (memo && i === parts.length - 1 && (i || !before)) {
        memo.sealed = i ? {
          source: text.slice(0, text.length - parts[i].length),
          blocks: blocks.slice(), marks, paras, pre
        } : null;
      }
      var s = parts[i]; if (!s) continue;
      if (s[0] === '\n') { space(s); continue; }
      var last = i >= parts.length - 2 && live, m, b;
      if (HR.test(s)) { b = { t: 'hr', pre: pre + s, kids: [], post: '' }; marks = true; }
      else if ((!/[\r\u2028\u2029]/.test(s) && (m = /^([ \t　]*#{1,4}[ \t]+)(.+)$/.exec(s))) || (m = /^([ \t　]*【)([^【】]{1,28})(】[ \t　]*)$/.exec(s)) || (m = /^([ \t　]*\*\*)([^*]{1,28})(\*\*[ \t　]*(?:[:：][ \t　]*)?)$/.exec(s))) {
        b = { t: 'h', pre: pre + m[1], kids: m[3] ? [['', m[2]]] : inline(m[2], last, 0), post: m[3] || '' }; marks = true;
      } else {
        // Do not backtrack over long runs of spaces inside a message.
        // trim() also strips newlines and non-breaking spaces that the
        // original formatter intentionally leaves inside the paragraph.
        let from = 0, to = s.length;
        while (from < to && padding(s[from])) from++;
        if (from === to) { space(s); continue; }
        while (to > from && padding(s[to - 1])) to--;
        const body = s.slice(from, to);
        b = { t: 'p', pre: pre + s.slice(0, from), kids: inline(body, last, 0),
          post: s.slice(to), n: body.length, li: LI.test(body) };
        if (b.kids.length > 1 || b.kids[0][0]) marks = true;
        if (b.kids.length === 1 && b.kids[0][0] === 'q') b.say = true;
        paras++;
      }
      pre = ''; blocks.push(b);
    }
    if (pre && blocks.length) space(pre);
    var len = text.length, cjk = CJK.test(text);
    var long = len >= (cjk ? 72 : 180) || paras > 1 && len >= (cjk ? 36 : 90) || blocks.length > paras && paras > 0;
    var tiny = !long && blocks.length === 1 && blocks[0].t === 'p' && len <= (cjk ? 9 : 18) && cjk;
    if (long) blocks.forEach(function (b, k) { if (b.t === 'p' && blocks.length > 2 && b.n <= (cjk ? 14 : 32) && !b.say && !b.li && k) blocks[k] = { ...b, key:true }; });
    return { long: long, tiny: tiny, plain: !long && !tiny && !marks && blocks.length < 2, blocks: blocks };
  }

  // ---------- 二、組成 React 元素 ----------
  function H() { return window.React.createElement; }
  function kidsOf(list, h) {
    var out = [];
    list.forEach(function (x, i) {
      if (!x[0]) out.push(h('span', { key: i }, x[1]));
      else if (x[0] === 'k') out.push(h('span', { key: i, className: 'cp-k' }, x[1]));
      else out.push(h('span', { key: i, className: 'cp-' + x[0] },
        x[1] ? h('span', { key: 'o', className: 'cp-k' }, x[1]) : null, kidsOf(x[2], h), x[3] ? h('span', { key: 'c', className: 'cp-k' }, x[3]) : null));
    });
    return out;
  }
  /** 給 dc-runtime：回 React 元素；不需要排的（短的、沒有記號的）回 null，照原本畫 */
  // One cache per mounted message. Nothing is written to the transcript.
  function stream() {
    const memo = { nodes:[], sealed:null };
    return (text, how, key) => view(text, how, key, true, memo);
  }
  function view(text, how, key, live, memo) {
    if (!window.React || typeof text !== 'string' || !text) return null;
    const d = parse(text, !!live, memo);
    if (d.plain || !d.blocks.length) {
      if (memo) memo.nodes.length = 0;
      return null;
    }
    if (memo) memo.nodes.length = d.blocks.length;
    const h = H(), cls = 'sc-interp cp' + (d.long ? ' cp-long' : d.tiny ? ' cp-tiny' : ' cp-in') + (CJK.test(text) ? '' : ' cp-lat');
    return h('span', { key: key, className: cls }, d.blocks.map(function (b, i) {
      // Length, script and surrounding lines can change the style of a
      // completed paragraph. Reuse only the exact same text and appearance.
      const classes = b.t === 'p' ? 'cp-p' + (b.li ? ' cp-li' : '') + (b.say ? ' cp-say' : '') + (b.key ? ' cp-key' : '') : 'cp-' + b.t;
      const old = memo?.nodes[i];
      if (old && old.kids === b.kids && old.pre === b.pre && old.post === b.post &&
          old.classes === classes && old.indexKey === key) return old.node;
      const node = h('span', { key: i, className: classes },
        b.pre ? h('span', { key: 'a', className: 'cp-k' }, b.pre) : null, kidsOf(b.kids, h), b.post ? h('span', { key: 'z', className: 'cp-k' }, b.post) : null);
      if (memo) memo.nodes[i] = { kids:b.kids, pre:b.pre, post:b.post, classes, indexKey:key, node };
      return node;
    }));
  }
  /** 信頭 */
  function head(text, d, key) {
    if (!window.React || !d) return null;
    var h = H();
    function line(cls, t) { return t ? h('span', { key: cls, className: 'cp-l ' + cls }, h('span', null, t)) : null; }
    return h('span', { key: key, className: 'sc-interp cp-head' + (d.now ? ' is-today' : '') },
      h('span', { key: 'd', className: 'cp-hd' }, h('span', { className: 'cp-dd' }, d.day), h('span', { className: 'cp-dm' }, d.month), h('span', { className: 'cp-dw' }, d.week), h('span', { className: 'cp-dt' }, d.time)),
      d.state || d.sky ? h('span', { key: 'l', className: 'cp-ls' }, line('is-now', d.state), line('is-sky', d.sky)) : null, line('is-sign', d.sign));
  }

  // ---------- 三、信頭的資料 ----------
  var CODES = ['zh-Hant', 'zh-Hans', 'ja', 'ko', 'en'];
  function li() { var l = String((window.WarmthI18n && window.WarmthI18n.lang && window.WarmthI18n.lang()) || 'zh-Hant'), i = CODES.indexOf(l); return i < 0 ? 0 : i; }
  var PRES = { '有空': ['有空', '有空', '空いている', '여유 있음', 'free now'], '忙碌中': ['忙碌中', '忙碌中', '取り込み中', '바쁨', 'busy'], '休息中': ['休息中', '休息中', 'おやすみ中', '쉬는 중', 'resting'] };
  // 天氣代碼（WMO）歸成幾類
  var SKY = [[0, 1, ['晴', '晴', '晴れ', '맑음', 'clear']], [2, 2, ['多雲', '多云', '晴れ時々くもり', '구름 조금', 'partly cloudy']], [3, 3, ['陰', '阴', 'くもり', '흐림', 'overcast']], [45, 48, ['霧', '雾', '霧', '안개', 'fog']],
    [51, 57, ['毛毛雨', '毛毛雨', '霧雨', '이슬비', 'drizzle']], [61, 67, ['雨', '雨', '雨', '비', 'rain']], [71, 77, ['雪', '雪', '雪', '눈', 'snow']], [80, 82, ['陣雨', '阵雨', 'にわか雨', '소나기', 'showers']],
    [85, 86, ['陣雪', '阵雪', 'にわか雪', '소낙눈', 'snow showers']], [95, 99, ['雷雨', '雷雨', '雷雨', '뇌우', 'thunderstorm']]];
  function read(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  /** 天氣瓶存下來的天氣（只讀）：自動定位的城市優先，其次使用者自己選的；還沒選、只是照時區猜的城市不算。三小時內的才用 */
  function sky(now) {
    var L = read('warmth.local.locate.v1'), B = read('warmth.bottle.v1'), c = null;
    if (L && L.v === 1 && L.on === true && L.follow !== false && L.city) c = L.city;
    else if (B && B.city && !B.city.auto) c = B.city;
    if (!c || !isFinite(+c.lat) || !isFinite(+c.lon)) return '';
    var all = read('warmth.bottle.wx'), e = all && all[(Math.round(c.lat * 100) / 100).toFixed(2) + ',' + (Math.round(c.lon * 100) / 100).toFixed(2)], cur = e && e.data && e.data.cur;
    if (!cur || !e.at || now - e.at > 3 * 36e5 || now < e.at - 6e4) return '';
    var name = SKY.filter(function (s) { return cur.code >= s[0] && cur.code <= s[1]; })[0]; if (!name) return '';
    return [String(c.name || '').trim().slice(0, 16), name[2][li()], typeof cur.temp === 'number' ? Math.round(cur.temp) + '°' : ''].filter(Boolean).join(' · ');
  }
  function dates(ts) {
    var l = CODES[li()], d = new Date(ts); if (!isFinite(d.getTime())) return null;
    function f(o) { try { return new Intl.DateTimeFormat(l, o).format(d); } catch (e) { return ''; } }
    return { day: String(d.getDate()), month: f({ year: 'numeric', month: 'long' }), week: f({ weekday: 'long' }), time: f({ hour: 'numeric', minute: '2-digit' }) };
  }
  function sameDay(a, b) { return new Date(a).toDateString() === new Date(b).toDateString(); }

  // ---------- 四、樣式（各排版共用的骨架；換走就拿掉） ----------
  var CSS = '.cp-k{display:none}' +
    '.cr-room .cp-long,.cr-room .cp-long>.cp-p,.cr-room .cp-long>.cp-h,.cr-room .cp-long>.cp-hr,.cr-room .cp-in>.cp-p,.cr-room .cp-in>.cp-h,.cr-room .cp-in>.cp-hr{display:block}' +
    '.cr-room .cp-long>.cp-p{text-indent:2em;text-align:start}.cr-room .cp-lat.cp-long>.cp-p{text-indent:1.4em}.cr-room .cp-long>.cp-p+.cp-p{margin-top:.62em}.cr-room .cp-long>.cp-li.cp-li{padding-left:1.4em;text-indent:-1.4em}' +
    '.cr-room .cp-h{text-indent:0}.cr-room .cp-b{font-weight:700;text-decoration:underline;text-underline-offset:.26em;text-decoration-thickness:1px}.cr-room .cp-a{font-style:italic}' +
    '.cr-room .cp-hr{height:1.8em;pointer-events:none}' +
    '.cr-room .cr-row:has(.cp-long){max-width:100%}' +
    '.cr-room .cp-head{display:block}.cr-room :is(.cp-hd,.cp-l,.cp-ls){display:block}';
  var tag = null;
  function on() { var S = window.WCS, id = S && S.get(), s = S && (S.list || []).filter(function (x) { return x.id === id; })[0]; return !!(s && s.prose); }
  function dress(yes) {
    if (yes && !tag) { tag = document.createElement('style'); tag.id = 'yw-prose-css'; tag.textContent = CSS; (document.head || R).insertBefore(tag, (document.head || R).firstChild); }
    if (!yes && tag) { tag.remove(); tag = null; }
  }

  window.YWProse = { view: view, stream: stream, head: head, parse: parse, on: on, sky: sky };

  // ---------- 五、接到一對一聊天 ----------
  function hook(inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__prose) return;
    inst.__prose = true;
    var prev = inst.renderVals, was = null;
    function raw(who) { try { return (inst.state.threads && inst.state.threads[who]) || []; } catch (e) { return []; } }
    function info(who, v, now) {   // 今天那一張才有的幾行
      var live = inst.__live, ch = live && live.charOf && live.charOf[who], d = (ch && ch.data) || {}, o = { now: 1 };
      var pre = v.npc && typeof v.npc.line === 'string' ? v.npc.line.split(' · ')[0] : '', p = PRES[pre];
      if (p && live) o.state = p[li()];
      var sign = String(d.signature || d.tagline || '').replace(/\s+/g, ' ').trim(); if (sign) o.sign = sign.slice(0, 60);
      var w = sky(now); if (w) o.sky = w;
      return o;
    }
    inst.renderVals = function () {
      var v = prev.apply(this, arguments);
      try {
        var yes = on(); dress(yes); was = yes;
        if (!yes || !v || !Array.isArray(v.msgs)) return v;
        var who = inst.state.who, list = raw(who), now = Date.now(), today = null;
        try { now = +inst.now() || now; } catch (e) { /* 用裝置時間 */ }
        var at = {}; list.forEach(function (m, i) { if (m) { if (m.id != null) at[m.id] = i; if (m.sid != null) at[m.sid] = i; } });
        var same = v.msgs.length === list.length;
        v.msgs.forEach(function (vm, k) {
          if (!vm) return;
          if ((vm.theirs || vm.mine) && !vm.isSys && typeof vm.text === 'string' && vm.text) vm.xProse = 1;
          if (!vm.divider) return;
          var i = same ? k : at[vm.xid], m = list[i]; if (!m || !(+m.ts > 0)) return;
          if (i && sameDay(list[i - 1].ts, m.ts)) return;   // 同一天裡隔久了的時間：照原本那一小行
          var d = dates(m.ts); if (!d) return;
          vm.xHead = sameDay(m.ts, now) ? Object.assign(d, today || (today = info(who, v, now))) : d;
        });
      } catch (e) { /* 排不出來就照原本的樣子 */ }
      return v;
    };
    addEventListener('wcs:change', function () { if (on() !== was) { dress(on()); try { inst.setState({}); } catch (e) { /* 還沒掛上 */ } } });
    if (on()) { try { inst.setState({}); } catch (e) { /* 第一次畫的時候就會帶上 */ } }
  }
  if (W && W.adapt) W.adapt('Main', hook);
})();
