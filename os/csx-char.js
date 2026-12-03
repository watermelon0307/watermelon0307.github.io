/* WARMTH · 擴充組件包「角色」（csx-char.js）
   由 csx-core.js（window.CSX）掛載；主畫面（Home.dc.html）與組件工作室（Components.dc.html）共用。這一包登記 12 個組件：

     charstatus  角色狀態卡      頭像＋狀態光環、目前活動、模擬情緒（表情＋數值條）；點一下開聊天
     l2dwin      Live2D 角色窗   用 os/l2d.js（YWLive2D）讓有 Live2D 形象的角色（或內建模型）動起來；同頁只有一個是活的
     m3dwin      3D 角色窗       three.js 程序組出的 Q 版人偶，可拖曳環繞、縮放、換服裝與場景；同頁只有一個是活的
     charplan    角色生活日程    TA 今天的時間軸，進行中的標亮、有一條「現在」線
     charboard   角色留言板      軟木板上釘著 TA 留下的便條，點一張放大
     chardiary   角色日記        翻開的日記本，隨機一段 TA 的日記，點一下翻頁
     charmusic   角色音樂盒      會轉的音樂盒＋TA 今天推薦的三首歌，點發條鈕用 Web Audio 播一小段
     charcloset  角色衣櫃        橫向衣架，點一下換造型（只記在桌面組件；3D 角色窗與觀察窗的小人會跟著換）
     sharedmem   共同回憶        一疊拍立得／票根，左右翻；點卡片開記憶館
     charwindow  角色觀察窗      從窗外看 TA 的小房間，小人依時段做不同的事，窗外天色跟真實時間走
     groupphoto  多角色合照      自己排人物、背景、相框與標題，存成一張合照
     charcall    角色快捷通訊    頭像＋在線狀態＋「文字」「語音」兩顆大按鈕，顯示最後一則訊息與未讀數

   資料：連得到 App（ctx.online）而且是真角色時讀後端；讀不到、離線或示範角色時用本地模擬，並在角落標「示範」或「模擬」。
   這裡自己產生的文字（活動、心情、便條、日記、歌名）一律是中性的日常內容，對所有角色都一樣（含親情鎖 data.familyLock 的角色）。
   每個組件的 cfg.cid＝角色 id（空字串＝第一位）；點組件上的小頭像輪到下一位。 */
(function () {
  'use strict';
  var X = window.CSX;
  if (!X || X.__charPack) return;
  X.__charPack = 1;

  var h = X.h, s = X.s, icon = X.icon, clamp = X.clamp, hash = X.hash, rnd = X.rnd, mix = X.mix, rgba = X.rgba, p2 = X.p2;
  var SELF = (document.currentScript && document.currentScript.src) || new URL('csx-char.js', document.baseURI).href;
  var OS = SELF.replace(/[^/]*$/, ''), SITE = (function () { try { return new URL('../', OS).href; } catch (e) { return '../'; } })();
  var CSS = [];
  var HAND = '"Klee One","LXGW WenKai TC","jf open 粉圓","Kaiti TC","BiauKai","DFKai-SB","KaiTi","STKaiti",cursive,serif';
  var WD = '日一二三四五六';

  // ───────── 小工具 ─────────
  function enc(x) { return encodeURIComponent(String(x)); }
  function obj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function str(v, n) { v = typeof v === 'string' ? v : (typeof v === 'number' && isFinite(v) ? String(v) : ''); return n ? v.slice(0, n) : v; }
  function fin(v) { return typeof v === 'number' && isFinite(v); }
  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsJSON(k) { try { return JSON.parse(ls(k) || 'null'); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function ssSet(k, v) { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) { /* 略過 */ } }
  function stop(e) { if (e) { e.stopPropagation(); } }
  /** 把子節點接上去（null／false 略過；字串變文字節點） */
  function add(el) { for (var i = 1; i < arguments.length; i++) { var k = arguments[i]; if (k == null || k === false) continue; if (Array.isArray(k)) add.apply(null, [el].concat(k)); else el.appendChild(k.nodeType ? k : document.createTextNode(String(k))); } return el; }
  function hm(min) { min = ((Math.round(min) % 1440) + 1440) % 1440; return p2(Math.floor(min / 60)) + ':' + p2(min % 60); }
  function minOf(t) { var m = /^(\d{1,2}):(\d{2})/.exec(String(t || '')); return m ? clamp(+m[1], 0, 23) * 60 + clamp(+m[2], 0, 59) : -1; }
  function nowMin(d) { d = d ? new Date(d) : new Date(); return d.getHours() * 60 + d.getMinutes(); }
  function ago(t) {
    var d = Date.now() - t;
    if (!(t > 0)) return '';
    if (d < 6e4) return '剛剛';
    if (d < 36e5) return Math.floor(d / 6e4) + ' 分鐘前';
    var a = new Date(t), b = new Date();
    if (a.toDateString() === b.toDateString()) return p2(a.getHours()) + ':' + p2(a.getMinutes());
    if (d < 1728e5) return '昨天';
    return (a.getMonth() + 1) + '/' + a.getDate();
  }
  function fmtDay(k) { var d = X.parseDay(k); return d ? (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日' : str(k, 12); }
  function clip(t, n) { t = str(t).replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; }

  // 後端（瀏覽器內）：同一條路徑短時間內只問一次，幾個組件共用
  var CACHE = {};
  function apiGet(ctx, path, ttl) {
    if (!ctx.online) return Promise.reject(new Error('offline'));
    var e = CACHE[path], now = Date.now();
    if (e && now - e.at < (ttl || 60000)) return e.p;
    var p;
    try { p = Promise.resolve(ctx.api(path)); } catch (er) { p = Promise.reject(er); }
    CACHE[path] = { at: now, p: p };
    p.catch(function () { if (CACHE[path] && CACHE[path].p === p) delete CACHE[path]; });
    return p;
  }

  // ───────── 圖示（24×24 線條） ─────────
  var I = {
    chat: 'M4 12a8 8 0 1 1 14 5.3L19 21l-4.2-1A8 8 0 0 1 4 12z',
    phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z',
    shirt: 'M8.5 4.5 12 6l3.5-1.5L20 8l-2.6 3-1.9-1v9.5h-7V10l-1.9 1L4 8z',
    scene: 'M3.5 18.5 9 11l3.6 4.6 2.6-3.3 5.3 6.2zM16.2 6.2a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2z',
    lock: 'M6 11h12v9.5H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
    expand: 'M5 9.5V5h4.5M19 9.5V5h-4.5M5 14.5V19h4.5M19 14.5V19h-4.5',
    left: 'M14.5 5.5 8 12l6.5 6.5', right: 'M9.5 5.5 16 12l-6.5 6.5',
    edit: 'M4 20l1-4.2L15.8 5l3.2 3.2L8.2 19zM13.5 7.3l3.2 3.2',
    check: 'M5 12.5l4.5 4.5L19 7.5', close: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
    play: 'M8 5.5v13l11-6.5z', stopsq: 'M7.5 7.5h9v9h-9z',
    people: 'M9 11a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 9 11zM3.5 19c.4-3.2 2.6-5 5.5-5s5.1 1.8 5.5 5M16 5.2a3 3 0 0 1 0 5.6M17.5 14.3c1.7.6 2.8 2.2 3 4.7',
    image: 'M4 5.5h16v13H4zM4 15l4.5-4.5 4 4 2.5-2.5 5 5M15.5 9a1.2 1.2 0 1 0 0 .01',
    frame: 'M4.5 4.5h15v15h-15zM8 8h8v6.5H8z',
    type: 'M5 6.5V5h14v1.5M12 5v14M9 19h6',
    layers: 'M12 4l8.5 4.5L12 13 3.5 8.5zM3.5 12.5 12 17l8.5-4.5M3.5 16.5 12 21l8.5-4.5',
    size: 'M4 20V10h10v10zM8 6h12v12',
    heart: 'M12 20.5s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 8a4.3 4.3 0 0 1 7.5 2.5c0 5.4-7.5 10-7.5 10z',
    sparkle: 'M12 3.5l1.8 5.2 5.2 1.8-5.2 1.8L12 17.5l-1.8-5.2L5 10.5l5.2-1.8zM18.5 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z',
    note: 'M5 4.5h14v10l-5 5H5zM14 19.5v-5h5',
    pin: 'M12 21v-6M8 4h8l-1 6 3 3H6l3-3z',
    // 活動
    sleep: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
    wake: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8',
    meal: 'M4 11h16a8 8 0 0 1-16 0zM9 20.5h6M9.5 8c0-1.2 1-1.6 1-2.8M13.5 8c0-1.2 1-1.6 1-2.8',
    commute: 'M6 4.5h12a2 2 0 0 1 2 2v9.5H4V6.5a2 2 0 0 1 2-2zM4 11h16M7 16v2.5M17 16v2.5M8 13.5h.01M16 13.5h.01',
    work: 'M5 6h14v9.5H5zM3 18.5h18',
    book: 'M4 5.5c3-1 5.5-.6 8 1 2.5-1.6 5-2 8-1v13c-3-1-5.5-.6-8 1-2.5-1.6-5-2-8-1zM12 6.5v13',
    walk: 'M12 21v-6M7 15h10l-3-4h2l-4-5-4 5h2z',
    home: 'M4 11l8-7 8 7v9.5h-5v-6H9v6H4z',
    shop: 'M4 5h2l2.2 10h9.3L19 8H7M9.5 19.5h.01M16.5 19.5h.01',
    cook: 'M5 10h14v6a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3zM3 10h18M9 6.5h6',
    bath: 'M4 12h16v3a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM7 12V6.5a2 2 0 0 1 4 0M7 19l-1 2M17 19l1 2',
    tv: 'M4 7h16v10H4zM9 20.5h6M9 4l3 3 3-3',
    music: 'M9 18.5V6l10-2v12.5M9 18.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
    pen: 'M4 20l1-4L16 5l3 3L8 19zM13.5 7.5l3 3',
    sport: 'M4 9v6M7 7v10M17 7v10M20 9v6M7 12h10',
    tea: 'M5 8h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 9.5h2a2 2 0 0 1 0 4h-2M8 4.5V6M12 4.5V6',
    clean: 'M12 3v9M7 12h10l1.5 9h-13z',
    dot: 'M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z'
  };
  function ic(k, size, sw) { return icon(I[k] || I.dot, size, sw); }

  // 從一句活動的字猜圖示與「在做哪一類事」（真資料的活動是自由文字）
  var ACT_RE = [
    ['sleep', /睡|熄燈|就寢|午睡|補眠|sleep|nap/i], ['wake', /起床|醒來|洗漱|賴床|晨/], ['bath', /洗澡|泡澡|沐浴|bath/i],
    ['commute', /通勤|搭車|捷運|公車|路上|開車|騎車|出門|commute/i], ['meal', /早餐|午餐|晚餐|吃|便當|宵夜|飯|麵|eat|lunch|dinner|breakfast/i],
    ['cook', /煮|做菜|下廚|料理|烘焙|cook/i], ['shop', /買|逛|市場|超市|shop/i], ['sport', /運動|跑步|健身|伸展|瑜伽|球|游泳|exercise|sport/i],
    ['walk', /散步|走走|公園|遛|walk/i], ['book', /看書|讀|閱讀|圖書|read/i], ['pen', /寫|日記|筆記|畫|創作|write|draw|create/i],
    ['music', /音樂|聽歌|唱|彈|練琴|music/i], ['tv', /影集|電影|追劇|電視|影片|遊戲|動畫|watch|game/i], ['tea', /茶|咖啡|休息|發呆|放空|rest|relax/i],
    ['clean', /打掃|整理房間|洗衣|收拾|家事/], ['work', /工作|上班|會議|開會|上課|課|研究|整理|資料|病歷|值班|work|study|code|practice/i], ['home', /回家|到家|在家/]
  ];
  function actKind(text) { text = str(text); for (var i = 0; i < ACT_RE.length; i++) if (ACT_RE[i][1].test(text)) return ACT_RE[i][0]; return 'dot'; }

  // ───────── 模擬的一天（同一位角色、同一天固定；狀態卡、日程、觀察窗共用同一份，彼此對得上） ─────────
  var PLAN_MEMO = {};
  function simPlan(c, day) {
    var key = c.id + '|' + day;
    if (PLAN_MEMO[key]) return PLAN_MEMO[key];
    var r = rnd(hash(key + '|plan')), d = X.parseDay(day) || new Date(), off = d.getDay() === 0 || d.getDay() === 6;
    function pk(a) { return a[Math.floor(r() * a.length) % a.length]; }
    var wake = 6 * 60 + 30 + Math.floor(r() * 5) * 15 + (off ? 60 : 0), out = [];
    function add(t, a, place, kind) { var k = actKind(a); out.push({ time: hm(t), activity: a, place: place || '', kind: k === 'dot' ? kind || 'dot' : k }); }
    add(wake, pk(['起床，拉開窗簾', '起床，伸個懶腰', '被鬧鐘叫醒，洗把臉']), '家');
    add(wake + 35, pk(['吃早餐，配一杯熱茶', '簡單吃個吐司和蛋', '煮一碗燕麥當早餐']), '家');
    if (off) {
      add(wake + 100, pk(['打掃房間、洗衣服', '整理書桌和抽屜', '把棉被拿去曬']), '家');
      add(11 * 60 + 30 + Math.floor(r() * 3) * 15, pk(['去市場買菜', '逛附近的書店', '到公園散步']), pk(['市場', '街角', '公園']));
      add(12 * 60 + 45, pk(['午餐，煮一鍋湯麵', '在小店吃簡餐', '午餐，吃自己做的飯糰']), '');
      add(14 * 60 + 30, pk(['看一部老電影', '在窗邊看書', '練習新的食譜', '畫幾張速寫']), '家', 'tea');
      add(17 * 60 + Math.floor(r() * 4) * 15, pk(['傍晚出門走一圈', '去河堤看夕陽', '澆花、整理陽台']), '', 'walk');
    } else {
      add(wake + 85, pk(['出門，搭車通勤', '走路去搭捷運', '騎車出門']), '路上');
      add(9 * 60 + Math.floor(r() * 3) * 15, pk(['開始工作，先整理待辦', '上午的工作', '專心處理手邊的事']), '工作的地方', 'work');
      add(12 * 60 + Math.floor(r() * 3) * 10, pk(['午餐，吃碗熱湯麵', '午休，吃便當', '到附近的小店吃簡餐']), '');
      add(13 * 60 + 30, pk(['下午的工作，開了個會', '整理資料', '繼續上午沒做完的事']), '工作的地方', 'work');
      add(17 * 60 + 45 + Math.floor(r() * 3) * 15, pk(['收工，散步回家', '下班，順路買菜', '回家的路上繞去公園']), '路上');
    }
    add(19 * 60 + Math.floor(r() * 3) * 10, pk(['做晚餐', '煮一鍋咖哩', '吃晚餐，配一集影集']), '家');
    add(20 * 60 + 30 + Math.floor(r() * 2) * 15, pk(['看書', '聽音樂、整理房間', '做點伸展運動', '寫點東西']), '家');
    add(22 * 60 + 15, pk(['洗澡，準備睡覺', '泡個熱水澡']), '家');
    add(23 * 60 + 15 + Math.floor(r() * 2) * 15, '熄燈睡覺', '家');
    PLAN_MEMO[key] = out;
    return out;
  }
  /** 把後端的行程（[{ time:'HH:MM', activity, place?, busy? }]）整理成同一種格式；壞的項目略過 */
  function normPlan(list) {
    return arr(list).map(function (x) {
      x = obj(x); var t = minOf(x.time), a = str(x.activity || x.label || x.text, 60).trim();
      return t < 0 || !a ? null : { time: hm(t), min: t, activity: a, place: str(x.place, 16), kind: actKind(a) };
    }).filter(Boolean).sort(function (a, b) { return a.min - b.min; });
  }
  /** 現在排到第幾項（還沒到第一項＝-1，代表還在睡） */
  function planIndex(plan, now) { var m = nowMin(now), k = -1; plan.forEach(function (p, i) { if (minOf(p.time) <= m) k = i; }); return k; }
  function simNow(c, now) {
    var plan = simPlan(c, X.dayKey(now)), i = planIndex(plan, now);
    return i < 0 ? { activity: '還在睡', kind: 'sleep', place: '家', asleep: true } : Object.assign({ asleep: plan[i].kind === 'sleep' }, plan[i]);
  }
  /** 模擬的情緒：每 45 分鐘才換一次 */
  function simMood(c, now) {
    var d = new Date(now), hr = d.getHours() + d.getMinutes() / 60, cur = simNow(c, now), r = rnd(hash(c.id + '|mood|' + Math.floor(now / 27e5)));
    var base = hr < 6 ? 22 : hr < 10 ? 45 + (hr - 6) * 9 : hr < 14 ? 80 - (hr - 10) * 4 : hr < 18 ? 66 : hr < 23 ? 62 - (hr - 18) * 6 : 28;
    var energy = clamp(Math.round(base + (r() - 0.5) * 14), 6, 96);
    var easy = /walk|music|bath|tv|tea|meal|cook/.test(cur.kind), deep = /work|book|pen/.test(cur.kind);
    var mood = clamp(Math.round(58 + (r() - 0.5) * 26 + (easy ? 9 : 0)), 20, 95);
    var focus = clamp(Math.round((cur.asleep ? 6 : deep ? 78 : cur.kind === 'commute' ? 40 : 34) + (r() - 0.5) * 16), 3, 96);
    var label, face;
    if (cur.asleep) { label = '睡著了'; face = 'sleep'; }
    else if (energy < 38) { label = '有點睏'; face = 'sleepy'; }
    else if (focus > 70) { label = '專注'; face = 'focus'; }
    else if (easy) { label = '放鬆'; face = 'relax'; }
    else if (mood > 70) { label = '心情不錯'; face = 'smile'; }
    else { label = '平靜'; face = 'calm'; }
    return { label: label, face: face, energy: energy, mood: mood, focus: focus, asleep: !!cur.asleep };
  }

  // ───────── 小表情（情緒用；不是 emoji，是畫的） ─────────
  function faceSvg(kind, size) {
    var g = [s('circle', { cx: 12, cy: 12, r: 9.2 })];
    if (kind === 'sleep' || kind === 'sleepy') g.push(s('path', { d: 'M7.2 11.2q1.4 1.2 2.8 0M14 11.2q1.4 1.2 2.8 0' }), s('path', { d: kind === 'sleep' ? 'M10.6 15.4h2.8' : 'M10.3 15.3q1.7 1 3.4 0' }));
    else if (kind === 'relax') g.push(s('path', { d: 'M7.2 11.4q1.4-1.5 2.8 0M14 11.4q1.4-1.5 2.8 0' }), s('path', { d: 'M9 14.3q3 2.6 6 0' }));
    else if (kind === 'focus') g.push(s('path', { d: 'M7 8.9l2.8.8M17 8.9l-2.8.8' }), s('path', { d: 'M8.7 11.7h.01M15.3 11.7h.01', 'stroke-width': 2.4 }), s('path', { d: 'M9.8 15.2h4.4' }));
    else if (kind === 'smile') g.push(s('path', { d: 'M8.7 10.6h.01M15.3 10.6h.01', 'stroke-width': 2.4 }), s('path', { d: 'M8.3 13.8q3.7 3.4 7.4 0' }));
    else if (kind === 'down') g.push(s('path', { d: 'M8.7 10.8h.01M15.3 10.8h.01', 'stroke-width': 2.4 }), s('path', { d: 'M9 15.8q3-2 6 0' }));
    else g.push(s('path', { d: 'M8.7 10.8h.01M15.3 10.8h.01', 'stroke-width': 2.4 }), s('path', { d: 'M9.3 14.8q2.7 1.2 5.4 0' }));
    return s('svg', { viewBox: '0 0 24 24', width: size || 22, height: size || 22, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, g);
  }

  // ───────── 造型（衣櫃、3D 角色窗、觀察窗的小人共用；只記在這台裝置的桌面組件） ─────────
  var LOOKS = [
    { k: 'daily', n: '日常帽T', top: '#E9A87C', bot: '#4F6D9A', acc: '#FFF4E6', shoe: '#F4EFE6', hat: '', x: 'hood' },
    { k: 'school', n: '學院針織', top: '#F4F1EA', bot: '#39456B', acc: '#B23A48', shoe: '#5C4033', hat: '', x: 'tie' },
    { k: 'winter', n: '冬日大衣', top: '#B89A74', bot: '#3A3A44', acc: '#C8473F', shoe: '#2B2B33', hat: 'beanie', x: 'scarf' },
    { k: 'summer', n: '夏日海風', top: '#BFE3F2', bot: '#F4EFE6', acc: '#F6C453', shoe: '#E9DCC6', hat: 'straw', x: '' },
    { k: 'sport', n: '運動外套', top: '#4FB3A5', bot: '#2B2F3A', acc: '#FFFFFF', shoe: '#FFFFFF', hat: 'cap', x: 'zip' },
    { k: 'pajama', n: '星星睡衣', top: '#8E9BD8', bot: '#8E9BD8', acc: '#F6E39A', shoe: '#F3EDF9', hat: 'nightcap', x: 'dots' }
  ];
  var LOOK_KEY = 'warmth.csx.look.v1';
  function lookOf(k) { for (var i = 0; i < LOOKS.length; i++) if (LOOKS[i].k === k) return LOOKS[i]; return LOOKS[0]; }
  function lookGet(cid) { var m = obj(lsJSON(LOOK_KEY)); return lookOf(str(m[cid])); }
  function lookSet(cid, k) {
    var m = obj(lsJSON(LOOK_KEY)); m[cid] = lookOf(k).k;
    var keys = Object.keys(m); if (keys.length > 60) delete m[keys[0]];
    lsSet(LOOK_KEY, JSON.stringify(m));
    try { window.dispatchEvent(new CustomEvent('csx:look', { detail: { cid: cid } })); } catch (e) { /* 略過 */ }
  }
  function hairOf(c) { return mix(c.color, '#1B1524', 0.5); }

  /** Q 版小人（SVG <g>，本地座標 60×92，腳底在 y=88）。o：{ hair, look, pose:'stand'|'sit'|'back', eyes:'open'|'closed'|'happy', skin } */
  function chibi(o) {
    var L = o.look || LOOKS[0], hair = o.hair || '#3A2E44', skin = o.skin || '#F8DEC9', back = o.pose === 'back', sit = o.pose === 'sit';
    var hairD = mix(hair, '#000000', 0.25), g = s('g', { class: 'xc-chibi' });
    function a() { for (var i = 0; i < arguments.length; i++) if (arguments[i]) g.appendChild(arguments[i]); }
    // 後髮
    a(s('path', { d: 'M11 27C10 11 20 5 30 5s20 6 19 22c1 8 0 14-3 17H14c-3-3-4-9-3-17z', fill: hair }));
    // 腿與鞋
    if (sit) {
      a(s('rect', { x: 20, y: 66, width: 9, height: 7, rx: 3.5, fill: L.bot }), s('rect', { x: 31, y: 66, width: 9, height: 7, rx: 3.5, fill: L.bot }));
      a(s('rect', { x: 21, y: 70, width: 6.5, height: 13, rx: 3.2, fill: L.bot }), s('rect', { x: 32.5, y: 70, width: 6.5, height: 13, rx: 3.2, fill: L.bot }));
    } else {
      a(s('rect', { x: 22, y: 64, width: 6.8, height: 21, rx: 3.4, fill: L.bot }), s('rect', { x: 31.2, y: 64, width: 6.8, height: 21, rx: 3.4, fill: L.bot }));
    }
    a(s('ellipse', { cx: 24.8, cy: 86, rx: 5, ry: 3, fill: L.shoe }), s('ellipse', { cx: 35.2, cy: 86, rx: 5, ry: 3, fill: L.shoe }));
    // 手臂
    a(s('path', { class: 'xc-armL', d: 'M20.5 50.5 15.5 62', stroke: L.top, 'stroke-width': 6.4, 'stroke-linecap': 'round', fill: 'none' }), s('circle', { cx: 15.2, cy: 63.6, r: 3.1, fill: skin }));
    a(s('path', { class: 'xc-armR', d: 'M39.5 50.5 44.5 62', stroke: L.top, 'stroke-width': 6.4, 'stroke-linecap': 'round', fill: 'none' }), s('circle', { cx: 44.8, cy: 63.6, r: 3.1, fill: skin }));
    // 身體
    a(s('path', { d: 'M19 50q0-5 6-5h10q6 0 6 5l1.5 16q.2 3.5-3.5 3.5H21q-3.7 0-3.5-3.5z', fill: L.top }));
    if (L.x === 'hood') a(s('path', { d: 'M22 46q8 6.5 16 0', stroke: mix(L.top, '#000000', 0.18), 'stroke-width': 2.6, fill: 'none', 'stroke-linecap': 'round' }), back ? null : s('path', { d: 'M27.5 50v6M32.5 50v6', stroke: L.acc, 'stroke-width': 1.2, 'stroke-linecap': 'round' }));
    if (L.x === 'tie' && !back) a(s('path', { d: 'M26 46.5l4 3 4-3', stroke: mix(L.top, '#000000', 0.16), 'stroke-width': 1.6, fill: 'none' }), s('path', { d: 'M30 49.5l-2.2 3.2L30 61l2.2-8.3z', fill: L.acc }));
    if (L.x === 'zip') a(s('path', { d: 'M30 46v23.5', stroke: L.acc, 'stroke-width': 1.4 }), s('path', { d: 'M18.5 58h23', stroke: L.acc, 'stroke-width': 2, opacity: 0.9 }));
    if (L.x === 'dots') a(s('path', { d: 'M24 52h.01M33 56h.01M27 62h.01M36 64h.01M23 66h.01', stroke: L.acc, 'stroke-width': 2.6, 'stroke-linecap': 'round' }));
    if (L.x === 'scarf') a(s('rect', { x: 19.5, y: 43.5, width: 21, height: 7, rx: 3.5, fill: L.acc }), s('rect', { x: 33, y: 47, width: 5.5, height: 13, rx: 2.5, fill: mix(L.acc, '#000000', 0.12) }));
    if (L.k === 'summer' && !back) a(s('path', { d: 'M24 56q6 3 12 0', stroke: '#FFFFFF', 'stroke-width': 1.6, fill: 'none', opacity: 0.8 }));
    // 頭
    a(s('circle', { cx: 12.5, cy: 30, r: 2.8, fill: skin }), s('circle', { cx: 47.5, cy: 30, r: 2.8, fill: skin }));
    a(s('circle', { cx: 30, cy: 27, r: 17, fill: back ? hair : skin }));
    if (back) a(s('path', { d: 'M13 27C13 14 20 9 30 9s17 5 17 18c0 9-4 17-17 17S13 36 13 27z', fill: hair }), s('path', { d: 'M22 16q8-5 16 0', stroke: hairD, 'stroke-width': 1.2, fill: 'none', opacity: 0.6 }));
    else {
      a(s('ellipse', { cx: 19.5, cy: 34.5, rx: 3.3, ry: 2, fill: '#FF9C9C', opacity: 0.42 }), s('ellipse', { cx: 40.5, cy: 34.5, rx: 3.3, ry: 2, fill: '#FF9C9C', opacity: 0.42 }));
      if (o.eyes === 'closed') a(s('path', { d: 'M20.5 30.5q2.5 1.8 5 0M34.5 30.5q2.5 1.8 5 0', stroke: '#3A2E3F', 'stroke-width': 1.5, fill: 'none', 'stroke-linecap': 'round' }));
      else if (o.eyes === 'happy') a(s('path', { d: 'M20.5 31q2.5-2.6 5 0M34.5 31q2.5-2.6 5 0', stroke: '#3A2E3F', 'stroke-width': 1.6, fill: 'none', 'stroke-linecap': 'round' }));
      else a(s('g', { class: 'xc-eyes' }, s('ellipse', { cx: 23, cy: 30, rx: 2.3, ry: 3.1, fill: '#3A2E3F' }), s('ellipse', { cx: 37, cy: 30, rx: 2.3, ry: 3.1, fill: '#3A2E3F' }), s('circle', { cx: 23.8, cy: 28.8, r: 0.9, fill: '#fff' }), s('circle', { cx: 37.8, cy: 28.8, r: 0.9, fill: '#fff' })));
      a(s('path', { d: o.eyes === 'closed' ? 'M28.5 37h3' : 'M27.2 36.5q2.8 2.4 5.6 0', stroke: '#B5605A', 'stroke-width': 1.3, fill: 'none', 'stroke-linecap': 'round' }));
      // 瀏海
      a(s('path', { d: 'M12.8 28C12 13 21 8.5 30 8.5S48 13 47.2 28c-2.4-5-5.6-8-9.4-9.2.3 2.2-.5 4-2 5.4-.8-2.6-2.6-4.4-5.2-5.4-1 3.6-4 6.4-8.2 7.2.8-1.6 1-3.2.6-4.8-4.2 1.2-7.8 3.2-10.2 6.8z', fill: hair }));
      a(s('path', { d: 'M22 13.5q8-4 16 .5', stroke: mix(hair, '#FFFFFF', 0.35), 'stroke-width': 1.3, fill: 'none', 'stroke-linecap': 'round', opacity: 0.7 }));
    }
    // 帽子
    if (L.hat === 'beanie') a(s('path', { d: 'M12.5 21C13 9 21 4.5 30 4.5S47 9 47.5 21z', fill: L.acc }), s('rect', { x: 11.5, y: 18, width: 37, height: 6, rx: 3, fill: mix(L.acc, '#FFFFFF', 0.28) }), s('circle', { cx: 30, cy: 3.8, r: 3.6, fill: mix(L.acc, '#FFFFFF', 0.4) }));
    if (L.hat === 'straw') a(s('ellipse', { cx: 30, cy: 16.5, rx: 25, ry: 5.2, fill: L.acc }), s('path', { d: 'M17 16C17 7.5 23 4 30 4s13 3.5 13 12z', fill: mix(L.acc, '#FFFFFF', 0.2) }), s('path', { d: 'M17.2 14.5q12.8 3 25.6 0', stroke: '#C8473F', 'stroke-width': 2.4, fill: 'none' }));
    if (L.hat === 'cap') a(s('path', { d: 'M13.5 20C14 9.5 21 5 30 5s16 4.5 16.5 15z', fill: L.top }), back ? null : s('path', { d: 'M13.5 19.5q-6 .5-9 4 9 1.5 17-1.5z', fill: mix(L.top, '#000000', 0.2) }), s('circle', { cx: 30, cy: 5.2, r: 1.6, fill: L.acc }));
    if (L.hat === 'nightcap') a(s('path', { d: 'M13 20C14 10 21 5.5 30 5.5c9 0 14 4 16 9 2 5 5 8 9 9-6 3-12 1-15-3.5z', fill: L.top }), s('rect', { x: 12, y: 17.5, width: 30, height: 5.5, rx: 2.7, fill: '#FFFFFF', opacity: 0.92 }), s('circle', { cx: 54.5, cy: 24, r: 3.2, fill: L.acc }));
    return g;
  }
  /** 衣架上的一件上衣（衣櫃的小卡） */
  function garment(L, size) {
    var dk = mix(L.top, '#000000', 0.18);
    return s('svg', { viewBox: '0 0 48 54', width: size, height: size * 54 / 48, 'aria-hidden': 'true' },
      s('path', { d: 'M24 9.5V7.2a2.6 2.6 0 1 0-2.6-2.6', stroke: 'currentColor', 'stroke-width': 1.5, fill: 'none', 'stroke-linecap': 'round', opacity: 0.7 }),
      s('path', { d: 'M24 9.5 8 18.5h32z', stroke: 'currentColor', 'stroke-width': 1.5, fill: 'none', 'stroke-linejoin': 'round', opacity: 0.7 }),
      s('path', { d: 'M17 13.5q7 5 14 0l11 5.5-3.6 8.5-5-2V46q0 3-3 3H17.6q-3 0-3-3V25.5l-5 2L6 19z', fill: L.top, stroke: dk, 'stroke-width': 1 }),
      L.x === 'hood' ? s('path', { d: 'M17 13.5q7 9 14 0', stroke: dk, 'stroke-width': 2, fill: 'none' }) : null,
      L.x === 'tie' ? s('path', { d: 'M24 18l-2 3 2 9 2-9z', fill: L.acc }) : null,
      L.x === 'zip' ? s('path', { d: 'M24 17v32M14.6 32h18.8', stroke: L.acc, 'stroke-width': 1.6 }) : null,
      L.x === 'scarf' ? s('path', { d: 'M16.5 13.5q7.5 6 15 0l1 4q-8.5 5-17 0zM27 18h5v13h-5z', fill: L.acc }) : null,
      L.x === 'dots' ? s('path', { d: 'M19 24h.01M28 28h.01M21 36h.01M29 41h.01', stroke: L.acc, 'stroke-width': 3, 'stroke-linecap': 'round' }) : null,
      L.k === 'summer' ? s('path', { d: 'M17 30q7 4 14 0', stroke: '#fff', 'stroke-width': 1.8, fill: 'none', opacity: 0.85 }) : null,
      s('rect', { x: 15.5, y: 44.5, width: 17, height: 3.2, rx: 1.6, fill: L.bot, opacity: 0.9 }));
  }

  // ───────── 開聊天／撥語音 ─────────
  /** 聊天畫面是 Main.dc.html；要直接開到某一位，先把對話 id 放進 sessionStorage 'wos.openConv'（os/adapters.js 的 openPending） */
  function openChat(ctx, c) {
    if (!c || c.demo || !ctx.online) { ctx.go('Main.dc.html'); return; }
    apiGet(ctx, '/api/conversations', 20000).then(function (convs) {
      var cv = convOf(convs, c.id);
      if (cv && cv.id != null) ssSet('wos.openConv', String(cv.id));
    }).catch(function () { /* 找不到對話就開聊天列表 */ }).then(function () { ctx.go('Main.dc.html'); });
  }
  function convOf(convs, cid) {
    convs = Array.isArray(convs) ? convs : arr(obj(convs).conversations);
    return convs.filter(function (v) { v = obj(v); var m = arr(v.members); return v.type === 'direct' && m.length === 1 && String(m[0]) === String(cid); })[0] || null;
  }
  /** 語音：跟主畫面「電話」一樣，先在後端建立一通（POST /api/calls），再開 App 本體的通話畫面（#/call/<id>）。做不到就開聊天。 */
  function callChar(ctx, c, onBusy) {
    var W = window.WOS;
    if (!c || c.demo || !ctx.online || !W || typeof W.openApp !== 'function') { ctx.toast('語音通話要在完整的 App 裡才撥得出去，先開聊天'); openChat(ctx, c); return; }
    try { if (window.top.YWAudioUnlock) window.top.YWAudioUnlock(); } catch (e) { /* 略過 */ }
    if (onBusy) onBusy(true);
    Promise.resolve().then(function () { return ctx.api('/api/calls', { body: { characterId: c.id } }); }).then(function (r) {
      var call = r && r.call ? r.call : r;   // 後端回 { call, line }
      if (!call || call.id == null) throw new Error('對方沒有接通');
      if (r && r.line) ssSet('yw.call.line.' + call.id, String(r.line));
      ssSet('yw.call.video', null);
      if (onBusy) onBusy(false);
      W.openApp('#/call/' + enc(call.id));
    }).catch(function (e) { if (onBusy) onBusy(false); ctx.toast(e && e.message ? String(e.message).slice(0, 60) : '撥不出去'); });
  }

  // ───────── 組件骨架：角色清單、換角色、計時器、收尾 ─────────
  function kit(o) {
    return function (el, ctx) {
      var st = { el: el, ctx: ctx, alive: true, paused: false, list: null, c: null, tm: [], d: {} };
      st.later = function (fn, ms) { var t = setTimeout(function () { var i = st.tm.indexOf(t); if (i >= 0) st.tm.splice(i, 1); if (st.alive) fn(); }, ms); st.tm.push(t); return t; };
      st.draw = function () { if (!st.alive || !st.c) return; try { o.draw(st); } catch (e) { console.warn('[csx-char] draw', st.ctx.key, e); } };
      st.live = function () { return st.ctx.mode === 'live'; };
      st.real = function () { return !!(st.c && !st.c.demo && st.ctx.online); };
      st.get = function (path, ttl) { return apiGet(st.ctx, path, ttl); };
      /** 讀一筆這位角色的資料放進 st.d[key]；讀完（或失敗）重畫。示範角色、離線、縮圖模式不讀。 */
      st.load = function (key, path, ttl, map) {
        if (!st.real() || st.ctx.mode === 'demo') { st.d[key] = null; return; }
        var id = st.c.id;
        st.get(path, ttl).then(function (v) { if (!st.alive || !st.c || st.c.id !== id) return; st.d[key] = map ? map(v) : v; st.draw(); }, function () { if (!st.alive || !st.c || st.c.id !== id) return; if (st.d[key] === undefined) { st.d[key] = null; st.draw(); } });
      };
      st.next = function (e) {
        stop(e);
        var l = st.list || [];
        if (l.length < 2) { st.ctx.toast('目前只有一位角色'); return; }
        var i = l.findIndex(function (x) { return x.id === st.c.id; });
        st.ctx.set({ cid: l[(i + 1) % l.length].id });
      };
      /** 小頭像（點一下換下一位） */
      st.swap = function (size) {
        var b = h('button.xc-swap', { type: 'button', 'aria-label': '換一位角色（現在是' + st.c.name + '）', onClick: st.next }, X.avatar(st.c, size));
        b.style.width = b.style.height = size + 'px';
        return b;
      };
      /** 角落的小標：示範角色＝「示範」；真角色但內容是本地模擬＝「模擬」 */
      st.tag = function (sim, cls) { return st.c.demo ? h('span.xc-tag' + (cls || ''), '示範') : sim ? h('span.xc-tag' + (cls || ''), '模擬') : null; };
      function pick() {
        var c = X.pickChar(st.list, st.ctx.cfg.cid), ch = !st.c || st.c.id !== c.id;
        st.c = c;
        if (ch) { st.d = {}; if (o.char) { try { o.char(st); } catch (e) { console.warn('[csx-char] char', st.ctx.key, e); } } }
      }
      try { if (o.init) o.init(st); } catch (e) { console.warn('[csx-char] init', ctx.key, e); }
      ctx.chars().then(function (l) {
        if (!st.alive) return;
        l = arr(l); var own = l.filter(function (c) { return !(c.raw && c.raw.kind === 'npc'); });
        st.list = own.length ? own : l;
        pick(); st.draw();
      });
      return {
        update: function (c) { var old = st.ctx; st.ctx = c; if (!st.list) return; pick(); if (o.update) { try { o.update(st, old); } catch (e) { console.warn('[csx-char] update', c.key, e); } } st.draw(); },
        tick: function (now) { if (st.alive && st.c && o.tick) o.tick(st, now); },
        pause: function (v) { st.paused = !!v; if (o.pause) o.pause(st, !!v); },
        destroy: function () { st.alive = false; st.tm.forEach(clearTimeout); st.tm = []; if (o.kill) { try { o.kill(st); } catch (e) { /* 略過 */ } } }
      };
    };
  }

  CSS.push(
    '.xc-swap{position:relative;flex:none;border-radius:50%;display:inline-flex}',
    '.xc-swap::after{content:"";position:absolute;right:-2px;bottom:-2px;width:clamp(9px,32%,15px);height:clamp(9px,32%,15px);border-radius:50%;background:var(--c,#C4B5FD) url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%231B1630\' stroke-width=\'3\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Cpath d=\'M5 9h12l-3-3M19 15H7l3 3\'/%3E%3C/svg%3E") center/70% no-repeat;box-shadow:0 0 0 1.5px rgba(20,16,36,.55);opacity:.92}',
    '.xc-tag{position:absolute;right:9px;top:8px;z-index:6;padding:1px 6px;border-radius:7px;font-size:9.5px;font-weight:800;letter-spacing:.08em;line-height:1.5;color:var(--ink2,rgba(244,246,255,.7));background:color-mix(in srgb,var(--ink,#fff) 10%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ink,#fff) 16%,transparent);pointer-events:none}',
    '.xc-tag.in{position:static;flex:none}',
    '.xc-tag.dk{color:rgba(255,255,255,.86);background:rgba(20,16,36,.42);box-shadow:inset 0 0 0 1px rgba(255,255,255,.2)}',
    '.xc-fill{position:absolute;inset:0;border-radius:inherit;overflow:hidden}',
    '.xc-el{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}',
    '.xc-c2{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}',
    '.xc-c3{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}',
    '@keyframes xcBlink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.1)}}',
    '@keyframes xcBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-1.5px)}}',
    '@keyframes xcPulse{0%{box-shadow:0 0 0 0 color-mix(in srgb,var(--pc,#7FF6C8) 60%,transparent)}70%,100%{box-shadow:0 0 0 7px transparent}}',
    '@keyframes xcSpin{to{transform:rotate(360deg)}}',
    '.xc-chibi .xc-eyes{transform-box:fill-box;transform-origin:50% 50%;animation:xcBlink 4.6s infinite}'
  );

  // ════════════════════════ 1. 角色狀態卡 charstatus ════════════════════════
  var PRES = { free: ['有空', '#6EE7A8'], busy: ['在忙', '#FFC46B'], asleep: ['睡覺中', '#9AA4D8'] };
  function statusView(st, now) {
    var S = st.d.state ? obj(st.d.state) : null, N = st.d.inner ? obj(obj(st.d.inner).now) : null;
    // 後端沒開情緒引擎／內在生活時回 { enabled:false }：那就不算有真資料，改用模擬（會標「模擬」）
    var has = (S && S.enabled !== false && (str(S.label) || arr(S.tide).length || PRES[S.presence])) || (N && (str(N.label || N.action) || fin(N.energy) || N.asleep === true));
    if (st.real() && has) {
      S = S && S.enabled !== false ? S : {}; N = N || {};
      var asleep = N.asleep === true || S.presence === 'asleep';
      var tide = arr(S.tide).filter(function (t) { return t && fin(t.v); }), val = tide.length ? clamp(tide[tide.length - 1].v, 0, 1) : null;
      var en = fin(N.energy) ? clamp(N.energy, 0, 100) : null, bars = [];
      if (en != null) bars.push(['精力', en, '#FFC46B']);
      if (val != null) bars.push(['心情', Math.round(val * 100), '#FF9FBA']);
      if (fin(S.security)) bars.push(['安心', Math.round(clamp(S.security, 0, 1) * 100), '#8FD8C8']);
      var act = str(N.label || N.action, 40).trim() || (asleep ? '睡覺中' : '');
      return { sim: false, act: act, kind: asleep && !act ? 'sleep' : actKind(act), place: '', pres: asleep ? 'asleep' : PRES[S.presence] ? S.presence : '',
        label: str(S.label, 10).trim() || (asleep ? '睡著了' : '平靜'), face: asleep ? 'sleep' : en != null && en < 30 ? 'sleepy' : val == null ? 'calm' : val >= 0.66 ? 'smile' : val >= 0.4 ? 'calm' : 'down',
        ring: en != null ? en : val != null ? val * 100 : 60, bars: bars, spark: tide.slice(-28).map(function (t) { return clamp(t.v, 0, 1); }) };
    }
    var cur = simNow(st.c, now), m = simMood(st.c, now), spark = [], t0 = new Date(now); t0.setHours(6, 0, 0, 0);
    for (var t = t0.getTime(); t <= now && spark.length < 28; t += 27e5) spark.push(simMood(st.c, t).mood / 100);
    return { sim: true, act: cur.activity, kind: cur.kind, place: cur.place, pres: cur.asleep ? 'asleep' : /work|commute/.test(cur.kind) ? 'busy' : 'free', label: m.label, face: m.face, ring: m.energy,
      bars: [['精力', m.energy, '#FFC46B'], ['心情', m.mood, '#FF9FBA'], ['專注', m.focus, '#8FB8FF']], spark: spark };
  }
  function ringSvg(size, pct, col) {
    var r = size / 2 - 3, C = 2 * Math.PI * r;
    return s('svg', { class: 'xc-st-ring', viewBox: '0 0 ' + size + ' ' + size, width: size, height: size, 'aria-hidden': 'true' },
      s('circle', { cx: size / 2, cy: size / 2, r: r, fill: 'none', stroke: 'currentColor', 'stroke-opacity': 0.14, 'stroke-width': 3 }),
      s('circle', { cx: size / 2, cy: size / 2, r: r, fill: 'none', stroke: col, 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-dasharray': (C * clamp(pct, 3, 100) / 100).toFixed(1) + ' ' + C.toFixed(1), transform: 'rotate(-90 ' + size / 2 + ' ' + size / 2 + ')' }));
  }
  function sparkSvg(vals, col) {
    var W = 100, H = 26, n = vals.length;
    if (n < 2) return null;
    var pts = vals.map(function (v, i) { return [(i / (n - 1)) * W, H - 3 - v * (H - 6)]; });
    var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('');
    return s('svg', { class: 'xc-st-spark', viewBox: '0 0 ' + W + ' ' + H, preserveAspectRatio: 'none', 'aria-hidden': 'true' },
      s('path', { d: d + 'L' + W + ' ' + H + 'L0 ' + H + 'z', fill: col, opacity: 0.16 }), s('path', { d: d, fill: 'none', stroke: col, 'stroke-width': 1.6, 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' }));
  }
  function drawStatus(st) {
    var ctx = st.ctx, c = st.c, el = st.el, v = statusView(st, Date.now()), sz = ctx.sz, w = ctx.w, hh = ctx.h;
    var mode = sz === 'xs' ? 'xs' : sz === 's' ? 's' : sz === 't' ? 't' : sz === 'l' ? 'l' : 'm';
    var av = mode === 'xs' ? Math.max(30, Math.min(w, hh) - 62) : mode === 's' ? 46 : mode === 't' ? Math.min(92, w - 60) : mode === 'l' ? 92 : clamp(hh - 78, 52, 84);
    var pres = PRES[v.pres], pcol = pres ? pres[1] : '#9AA4D8';
    var avBox = h('div.xc-st-av', { style: { width: av + 12 + 'px', height: av + 12 + 'px', '--pc': pcol } }, ringSvg(av + 12, v.ring, c.color), st.swap(av), pres ? h('i.xc-st-dot', { style: { background: pcol }, title: pres[0] }) : null);
    var name = h('div.xc-st-name', h('b.xc-el', c.name), pres ? h('span.xc-st-chip', { style: { '--pc': pcol } }, pres[0]) : null);
    var act = h('div.xc-st-act', h('span.xc-st-ic', ic(v.kind, mode === 's' ? 13 : 15)), h('span.' + (mode === 'm' || mode === 'xs' ? 'xc-el' : 'xc-c2'), v.act || '現在沒有特別在做什麼', v.place && mode !== 's' && mode !== 'xs' && mode !== 'm' ? h('small', ' · ' + v.place) : null));
    var nb = mode === 's' ? 2 : 3;
    var bars = h('div.xc-st-bars', v.bars.slice(0, nb).map(function (b) {
      return h('div.xc-st-bar', h('span', b[0]), h('i', h('em', { style: { width: clamp(b[1], 2, 100) + '%', background: b[2] } })), mode === 's' ? null : h('small.csx-num', String(Math.round(b[1]))));
    }));
    var mood = h('div.xc-st-mood', h('span.xc-st-face', faceSvg(v.face, mode === 't' || mode === 'l' ? 30 : 22)), h('div.xc-st-ml', h('small', v.sim ? '模擬情緒' : '現在情緒'), h('b', v.label)));
    var root = X.hot(h('div.xc-st.xc-st-' + mode, { role: 'button', tabindex: '0', 'aria-label': '和' + c.name + '聊天', onClick: function () { openChat(st.ctx, st.c); } }));
    X.clear(el);
    if (mode === 'xs') add(root, avBox, name);
    else if (mode === 's') add(root, h('div.xc-st-top', avBox, h('div.xc-st-nm', name, mood)), act, bars);
    else if (mode === 't') add(root, avBox, name, act, h('div.xc-st-card', mood, bars));
    else if (mode === 'l') add(root, h('div.xc-st-top', avBox, h('div.xc-st-nm', name, act)), h('div.xc-st-card', mood, bars), h('div.xc-st-day', h('small', v.sim ? '今天的心情起伏（模擬）' : '最近的心情起伏'), sparkSvg(v.spark, c.color) || h('span.csx-sub', '資料還不夠畫出曲線')));
    else add(root, avBox, h('div.xc-st-nm', name, act, h('div.xc-st-row', mood, bars)));
    add(el, root);
    var tg = st.tag(v.sim); if (tg) add(el, tg);
    st.sig = Math.floor(Date.now() / 60000);
  }
  function loadStatus(st) {
    st.load('state', '/api/characters/' + enc(st.c.id) + '/state', 55000);
    st.load('inner', '/api/characters/' + enc(st.c.id) + '/inner', 55000);
  }
  X.reg('charstatus', {
    name: '角色狀態卡', cat: 'char', size: 'M', desc: 'TA 現在在做什麼、心情如何', mat: 'liquid', cfg: { cid: '' },
    mount: kit({
      char: loadStatus, draw: drawStatus,
      tick: function (st, now) { if (st.sig === Math.floor(now / 60000)) return; if (Math.floor(now / 60000) % 2 === 0) loadStatus(st); st.draw(); }
    })
  });
  CSS.push(
    '.xc-st{position:absolute;inset:0;display:flex;align-items:center;gap:12px;padding:12px 14px;cursor:pointer;min-width:0}',
    '.xc-st-av{position:relative;flex:none;display:flex;align-items:center;justify-content:center;border-radius:50%;animation:xcStGlow 3.6s ease-in-out infinite}',
    '@keyframes xcStGlow{0%,100%{box-shadow:0 0 0 0 transparent}50%{box-shadow:0 0 16px 1px color-mix(in srgb,var(--pc,#7FF6C8) 42%,transparent)}}',
    '.xc-st-ring{position:absolute;inset:0}',
    '.xc-st-dot{position:absolute;right:5px;top:5px;width:11px;height:11px;border-radius:50%;box-shadow:0 0 0 2px rgba(20,16,36,.6);animation:xcPulse 2.4s infinite}',
    '.xc-st-nm{flex:1;min-width:0;display:flex;flex-direction:column;gap:5px}',
    '.xc-st-name{display:flex;align-items:center;gap:6px;min-width:0}.xc-st-name b{font-size:1.16em;font-weight:800;letter-spacing:.02em}',
    '.xc-st-chip{flex:none;padding:1px 7px;border-radius:8px;font-size:.76em;font-weight:800;color:var(--pc);background:color-mix(in srgb,var(--pc) 16%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--pc) 40%,transparent)}',
    '.xc-st-act{display:flex;align-items:flex-start;gap:6px;min-width:0;font-size:.94em;line-height:1.35}.xc-st-act>span:last-child{min-width:0;flex:1}.xc-st-act small{color:var(--ink2);font-size:.9em}',
    '.xc-st-ic{flex:none;display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:7px;color:var(--c);background:color-mix(in srgb,var(--c) 16%,transparent)}',
    '.xc-st-row{display:flex;align-items:center;gap:10px;min-width:0}',
    '.xc-st-mood{display:flex;align-items:center;gap:6px;flex:none}.xc-st-face{display:inline-flex;color:var(--c)}',
    '.xc-st-ml{display:flex;flex-direction:column;line-height:1.15}.xc-st-ml small{font-size:.68em;color:var(--ink2);letter-spacing:.06em}.xc-st-ml b{font-size:.92em;font-weight:800;white-space:nowrap}',
    '.xc-st-bars{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}',
    '.xc-st-bar{display:flex;align-items:center;gap:5px;font-size:.7em;color:var(--ink2);line-height:1}.xc-st-bar span{flex:none;width:2.2em}.xc-st-bar i{flex:1;height:4px;border-radius:2px;background:color-mix(in srgb,var(--ink,#fff) 13%,transparent);overflow:hidden}.xc-st-bar em{display:block;height:100%;border-radius:2px;transition:width .6s ease}.xc-st-bar small{flex:none;width:1.7em;text-align:right;font-size:1em}',
    '.xc-st-card{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:16px;background:color-mix(in srgb,var(--ink,#fff) 7%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ink,#fff) 10%,transparent);min-width:0}',
    '.xc-st-top{display:flex;align-items:center;gap:10px;min-width:0;width:100%}',
    '.xc-st-s{flex-direction:column;align-items:stretch;gap:7px;padding:11px 12px}.xc-st-s .xc-st-name b{font-size:1em}.xc-st-s .xc-st-chip{display:none}.xc-st-s .xc-st-act{font-size:.84em}.xc-st-s .xc-st-ic{width:19px;height:19px}.xc-st-s .xc-st-nm{gap:3px}.xc-st-s .xc-st-ml small{display:none}',
    '.xc-st-t{flex-direction:column;align-items:stretch;justify-content:center;gap:10px;padding:14px 12px;text-align:left}.xc-st-t .xc-st-av{align-self:center}.xc-st-t .xc-st-name{justify-content:center}.xc-st-t .xc-st-card{flex-direction:column;align-items:stretch;gap:9px}.xc-st-t .xc-st-act{font-size:.9em}',
    '.xc-st-l{flex-direction:column;align-items:stretch;justify-content:center;gap:12px;padding:16px}.xc-st-l .xc-st-name b{font-size:1.3em}',
    '.xc-st-day{flex:1;max-height:86px;display:flex;flex-direction:column;gap:4px;min-height:0}.xc-st-day small{font-size:.72em;color:var(--ink2);letter-spacing:.06em}.xc-st-spark{width:100%;flex:1;min-height:30px;display:block}',
    '.xc-st-xs{flex-direction:column;justify-content:center;gap:4px;padding:8px}.xc-st-xs .xc-st-name b{font-size:.9em}.xc-st-xs .xc-st-chip{display:none}'
  );

  // ════════════════════════ 4. 角色生活日程 charplan ════════════════════════
  function planView(st, now) {
    var H = st.d.home ? obj(st.d.home) : null;
    if (st.real() && H) {
      if (H.scheduleLocked) return { locked: true, sim: false, plan: [] };
      var p = normPlan(H.schedule);
      if (p.length) return { sim: false, plan: p };
    }
    return { sim: true, plan: simPlan(st.c, X.dayKey(now)) };
  }
  function drawPlan(st) {
    var ctx = st.ctx, c = st.c, el = st.el, now = Date.now(), v = planView(st, now), d = new Date(now), sz = ctx.sz;
    X.clear(el);
    var pad = h('div.csx-pad.xc-pl');
    add(pad, h('div.csx-hd', st.swap(20), h('b', c.name + ' 的今天'), st.tag(v.sim, '.in'), ctx.w >= 150 ? h('span.csx-num', (d.getMonth() + 1) + '/' + d.getDate() + (ctx.w >= 240 ? ' 週' + WD[d.getDay()] : '')) : null));
    add(el, pad);
    st.pv = v; st.rows = null;
    if (v.locked) { add(pad, h('div.csx-empty', ic('lock', 22), h('span', c.name + ' 把今天的行程收起來了'))); st.sig = 'lock'; return; }
    var plan = v.plan, cur = planIndex(plan, now), wide = sz === 'm' || (ctx.w >= 240 && ctx.h < 240);
    if (wide) {   // 橫的：上面是現在這一項，下面一條時間線
      var item = cur < 0 ? { activity: '還在睡', kind: 'sleep', time: '' } : plan[cur], nx = plan[cur + 1];
      add(pad, h('div.xc-pl-cur', h('span.xc-pl-big', ic(item.kind, 20)), h('div', h('small', (item.time ? item.time + ' 開始' : '現在') + (item.place ? ' · ' + item.place : '')), h('b.xc-c2', item.activity)), nx && ctx.w >= 300 ? h('div.xc-pl-nx', h('small', '接著 ' + nx.time), h('span.xc-el', nx.activity)) : null));
      var lo = minOf(plan[0].time), hi = Math.max(lo + 60, minOf(plan[plan.length - 1].time)), m = clamp(nowMin(now), lo, hi), tl = h('div.xc-pl-tl');
      plan.forEach(function (p, i) { add(tl, h('i' + (i < cur ? '.past' : i === cur ? '.now' : ''), { style: { left: ((minOf(p.time) - lo) / (hi - lo) * 100).toFixed(2) + '%' }, title: p.time + ' ' + p.activity })); });
      add(tl, h('em', { style: { left: ((m - lo) / (hi - lo) * 100).toFixed(2) + '%' } }));
      add(pad, tl, h('div.xc-pl-ax.csx-num', h('span', plan[0].time), h('span', '現在 ' + hm(nowMin(now))), h('span', plan[plan.length - 1].time)));
      st.sig = 'w' + cur + '|' + Math.floor(now / 60000);
      return;
    }
    var avail = ctx.h - 24 - 26, max = clamp(Math.floor(avail / 31), 2, 8), from = 0;
    if (plan.length > max) from = clamp(Math.max(cur, 0) - Math.floor((max - 1) / 2), 0, plan.length - max);
    var vis = plan.slice(from, from + max), list = h('div.xc-pl-list'), big = ctx.w >= 300;
    vis.forEach(function (p, i) {
      var gi = from + i;
      add(list, h('div.xc-pl-row' + (gi < cur ? '.past' : gi === cur ? '.now' : ''),
        h('span.xc-pl-t.csx-num', p.time), h('i.xc-pl-d'), h('span.xc-pl-i', ic(p.kind, 14)),
        h('span.xc-pl-a', h('b.' + (avail / vis.length >= 33 ? 'xc-c2' : 'xc-el'), p.activity), big && p.place ? h('small.xc-el', p.place) : null)));
    });
    var line = h('div.xc-pl-line', h('i'), big ? h('span.csx-num', '現在 ' + hm(nowMin(now))) : null);
    add(list, line);
    add(pad, list);
    st.rows = { vis: vis, from: from, line: line, list: list };
    st.sig = 'v' + cur;
    placeNow(st, now);
  }
  function placeNow(st, now) {
    var R = st.rows; if (!R || !R.vis.length) return;
    var n = R.vis.length, m = nowMin(now), k = -1;
    R.vis.forEach(function (p, i) { if (minOf(p.time) <= m) k = i; });
    var pos;   // 以「列」為單位：第 i 列的中心＝i+0.5
    if (k < 0) pos = 0.12;
    else if (k === n - 1) { var t0 = minOf(R.vis[k].time); pos = k + 0.5 + clamp((m - t0) / Math.max(30, 1440 - t0), 0, 1) * 0.42; }
    else { var a = minOf(R.vis[k].time), b = minOf(R.vis[k + 1].time); pos = k + 0.5 + clamp((m - a) / Math.max(1, b - a), 0, 1); }
    R.line.style.top = (pos / n * 100).toFixed(2) + '%';
    var sp = R.line.querySelector('span'); if (sp) sp.textContent = '現在 ' + hm(m);
  }
  X.reg('charplan', {
    name: '角色生活日程', cat: 'char', size: 'T', desc: 'TA 今天的時間軸，現在做到哪', mat: 'liquid', cfg: { cid: '' },
    mount: kit({
      char: function (st) { st.load('home', '/api/characters/' + enc(st.c.id) + '/home', 180000); },
      draw: drawPlan,
      tick: function (st, now) {
        if (!st.pv || st.pv.locked) return;
        var cur = planIndex(st.pv.plan, now), sig = st.rows ? 'v' + cur : 'w' + cur + '|' + Math.floor(now / 60000);
        if (sig !== st.sig || (st.day && st.day !== X.dayKey(now))) { st.day = X.dayKey(now); st.draw(); } else placeNow(st, now);
        st.day = X.dayKey(now);
      }
    })
  });
  CSS.push(
    '.xc-pl .csx-hd{gap:7px}',
    '.xc-pl-list{position:relative;flex:1;min-height:0;display:flex;flex-direction:column}',
    '.xc-pl-list::before{content:"";position:absolute;left:calc(3em + 9px);top:6px;bottom:6px;width:1.5px;border-radius:1px;background:color-mix(in srgb,var(--ink,#fff) 16%,transparent)}',
    '.xc-pl-row{position:relative;z-index:1;flex:1;min-height:0;display:flex;align-items:center;gap:6px;padding-right:4px;border-radius:11px;transition:opacity .4s}',
    '.xc-pl-t{flex:none;width:3em;text-align:right;font-size:.8em;font-weight:700;color:var(--ink2)}',
    '.xc-pl-d{flex:none;width:7px;height:7px;margin:0 0 0 3px;border-radius:50%;background:color-mix(in srgb,var(--ink,#fff) 42%,transparent);box-shadow:0 0 0 2.5px color-mix(in srgb,var(--ink,#fff) 6%,transparent)}',
    '.xc-pl-i{flex:none;display:inline-flex;color:var(--ink2);margin-left:3px}',
    '.xc-pl-a{flex:1;min-width:0;display:flex;flex-direction:column;line-height:1.25}.xc-pl-a b{font-weight:500;font-size:.88em}.xc-pl-a small{font-size:.74em;color:var(--ink2)}',
    '.xc-pl-row.past{opacity:.42}',
    '.xc-pl-row.now{background:color-mix(in srgb,var(--c) 17%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--c) 34%,transparent)}',
    '.xc-pl-row.now .xc-pl-t,.xc-pl-row.now .xc-pl-i{color:var(--c)}.xc-pl-row.now .xc-pl-a b{font-weight:800}',
    '.xc-pl-row.now .xc-pl-d{background:var(--c);box-shadow:0 0 0 3px color-mix(in srgb,var(--c) 30%,transparent)}',
    '.xc-pl-line{position:absolute;z-index:2;left:calc(3em + 3px);right:0;height:1.5px;margin-top:-.75px;background:linear-gradient(90deg,#FF7A9A 0,#FF7A9A 16px,rgba(255,122,154,0) 30px,rgba(255,122,154,0) calc(100% - 40px),rgba(255,122,154,.7) 100%);transition:top 1s linear;pointer-events:none}',
    '.xc-pl-line i{position:absolute;left:1.5px;top:-4.5px;width:10px;height:10px;border-radius:50%;background:#FF7A9A;--pc:#FF7A9A;animation:xcPulse 2s infinite}',
    '.xc-pl-line span{position:absolute;right:0;top:-8px;padding:0 6px;border-radius:7px;font-size:.66em;font-weight:800;line-height:15px;color:#fff;background:#FF7A9A}',
    '.xc-pl-cur{flex:1;min-height:0;display:flex;align-items:center;gap:10px}.xc-pl-cur>div{flex:1;min-width:0;display:flex;flex-direction:column;line-height:1.3}.xc-pl-cur small{font-size:.76em;color:var(--ink2)}.xc-pl-cur b{font-size:1.08em;font-weight:800}',
    '.xc-pl-big{flex:none;display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:14px;color:#1B1630;background:var(--c);box-shadow:0 8px 16px -8px var(--c)}',
    '.xc-pl-cur .xc-pl-nx{flex:0 1 34%;padding-left:10px;border-left:1.5px solid color-mix(in srgb,var(--ink,#fff) 14%,transparent);font-size:.84em}.xc-pl-nx span{color:var(--ink2)}',
    '.xc-pl-tl{position:relative;flex:none;height:12px;margin:0 6px}.xc-pl-tl::before{content:"";position:absolute;left:-6px;right:-6px;top:5px;height:2px;border-radius:1px;background:color-mix(in srgb,var(--ink,#fff) 16%,transparent)}',
    '.xc-pl-tl i{position:absolute;top:3px;width:6px;height:6px;margin-left:-3px;border-radius:50%;background:color-mix(in srgb,var(--ink,#fff) 55%,transparent)}.xc-pl-tl i.past{opacity:.4}.xc-pl-tl i.now{background:var(--c);transform:scale(1.5)}',
    '.xc-pl-tl em{position:absolute;top:-1px;width:2px;height:14px;margin-left:-1px;border-radius:1px;background:#FF7A9A;box-shadow:0 0 8px #FF7A9A}',
    '.xc-pl-ax{flex:none;display:flex;justify-content:space-between;font-size:.68em;color:var(--ink2)}.xc-pl-ax span:nth-child(2){color:#FF7A9A;font-weight:800}'
  );

  // ════════════════════════ 12. 角色快捷通訊 charcall ════════════════════════
  function callView(st, now) {
    var S = st.d.state ? obj(st.d.state) : null, cv = st.d.conv ? obj(st.d.conv) : null, out = { sim: true, pres: '', preview: '', at: 0, unread: 0, has: false };
    if (st.real() && S && (PRES[S.presence])) { out.pres = S.presence; out.sim = false; }
    else { var cur = simNow(st.c, now); out.pres = cur.asleep ? 'asleep' : /work|commute/.test(cur.kind) ? 'busy' : 'free'; }
    if (st.real() && cv) { out.has = true; out.preview = str(cv.preview, 200).trim(); out.at = fin(cv.lastMessageAt) ? cv.lastMessageAt : 0; out.unread = Math.max(0, Math.round(+cv.unread || 0)); }
    return out;
  }
  function loadCall(st) {
    st.load('state', '/api/characters/' + enc(st.c.id) + '/state', 55000);
    var id = st.c.id;
    st.load('conv', '/api/conversations', 20000, function (l) { return convOf(l, id) || {}; });
  }
  function drawCall(st) {
    var ctx = st.ctx, c = st.c, el = st.el, v = callView(st, Date.now()), sz = ctx.sz, small = ctx.w < 220 || ctx.h < 150, tall = ctx.h >= 240;
    var pres = PRES[v.pres] || PRES.free, av = small ? clamp(Math.min(ctx.w, ctx.h) - 96, 30, 58) : tall ? 64 : 44;
    X.clear(el);
    var avBox = h('div.xc-cl-av', { style: { '--pc': pres[1] } }, st.swap(av), h('i', { style: { background: pres[1] }, title: pres[0] }), v.unread ? h('em.csx-num', v.unread > 99 ? '99+' : String(v.unread)) : null);
    var bText = h('button.xc-cl-b.t', { type: 'button', 'aria-label': '傳文字給' + c.name, onClick: function (e) { stop(e); openChat(st.ctx, st.c); } }, ic('chat', small ? 19 : 18), small && ctx.w < 200 ? null : h('span', '文字'));
    var bCall = h('button.xc-cl-b.v' + (st.busy ? '.busy' : ''), { type: 'button', 'aria-label': '和' + c.name + '語音通話', onClick: function (e) {
      stop(e); if (st.busy) return;
      callChar(st.ctx, st.c, function (on) { st.busy = on; if (st.alive) st.draw(); });
    } }, st.busy ? h('i.xc-cl-sp') : ic('phone', small ? 19 : 18), small && ctx.w < 200 ? null : h('span', st.busy ? '撥號中' : '語音'));
    var root = h('div.csx-pad.xc-cl' + (small ? '.sm' : '') + (tall && !small ? '.tall' : ''));
    if (small) add(root, h('div.xc-cl-hd', avBox, ctx.h >= 150 ? h('b.xc-el', c.name) : null), h('div.xc-cl-bs', bText, bCall));
    else {
      var prev = v.has ? (v.preview || '還沒有訊息，說聲嗨吧') : c.demo ? '示範角色：連上 App 後，這裡會顯示最後一則訊息' : '打聲招呼吧';
      add(root, 
        h('div.xc-cl-hd', avBox, h('div.xc-cl-nm', h('b.xc-el', c.name), h('span.xc-el', { style: { color: pres[1] } }, pres[0] + (v.sim ? '（模擬）' : ''))), v.at ? h('small.csx-num', ago(v.at)) : null),
        h('div.xc-cl-pv.' + (tall ? 'xc-c3' : 'xc-el'), prev),
        h('div.xc-cl-bs', bText, bCall));
    }
    add(el, root);
    if (c.demo && small) add(el, st.tag(false));
    st.sig = Math.floor(Date.now() / 60000);
  }
  X.reg('charcall', {
    name: '角色快捷通訊', cat: 'char', size: 'W', desc: '一鍵文字或語音找 TA', mat: 'liquid', cfg: { cid: '' },
    mount: kit({
      char: loadCall, draw: drawCall,
      tick: function (st, now) { if (!st.paused && Math.floor(now / 1000) % 30 === 0) loadCall(st); if (st.sig !== Math.floor(now / 60000)) st.draw(); }
    })
  });
  CSS.push(
    '.xc-cl{gap:8px;justify-content:space-between}',
    '.xc-cl-hd{display:flex;align-items:center;gap:10px;min-width:0}.xc-cl-hd>small{flex:none;align-self:flex-start;font-size:.74em;color:var(--ink2)}',
    '.xc-cl-av{position:relative;flex:none;display:inline-flex}',
    '.xc-cl-av>i{position:absolute;left:-1px;bottom:-1px;width:11px;height:11px;border-radius:50%;box-shadow:0 0 0 2px rgba(20,16,36,.6);animation:xcPulse 2.4s infinite}',
    '.xc-cl-av>em{position:absolute;right:-6px;top:-5px;min-width:18px;height:18px;padding:0 5px;border-radius:9px;font-style:normal;font-size:10.5px;font-weight:800;line-height:18px;text-align:center;color:#fff;background:#FF5A7A;box-shadow:0 0 0 2px rgba(20,16,36,.5)}',
    '.xc-cl-nm{flex:1;min-width:0;display:flex;flex-direction:column;line-height:1.25}.xc-cl-nm b{font-size:1.1em;font-weight:800}.xc-cl-nm span{font-size:.78em;font-weight:700}',
    '.xc-cl-pv{font-size:.86em;color:var(--ink2);min-height:1.35em}',
    '.xc-cl-bs{display:flex;gap:8px;flex:none}',
    '.csx .xc-cl-b{flex:1;min-width:0;height:40px;display:inline-flex;align-items:center;justify-content:center;gap:6px;border-radius:15px;font-weight:800;font-size:.96em;letter-spacing:.06em}',
    '.csx .xc-cl-b.t{background:var(--c);color:#1B1630;box-shadow:0 8px 16px -9px var(--c)}',
    '.csx .xc-cl-b.v{background:color-mix(in srgb,#6EE7A8 22%,transparent);color:var(--ink);box-shadow:inset 0 0 0 1.5px color-mix(in srgb,#6EE7A8 60%,transparent)}.xc-cl-b.v svg{color:#3FCF8E}',
    '.xc-cl-sp{width:15px;height:15px;border-radius:50%;border:2px solid color-mix(in srgb,var(--ink,#fff) 25%,transparent);border-top-color:#3FCF8E;animation:xcSpin .8s linear infinite}',
    '.xc-cl.sm{align-items:center;justify-content:center;gap:9px;padding:10px}.xc-cl.sm .xc-cl-hd{flex-direction:column;gap:4px}.xc-cl.sm .xc-cl-hd b{font-size:.94em;font-weight:800;max-width:100%}.xc-cl.sm .xc-cl-bs{width:100%;justify-content:center}.csx .xc-cl.sm .xc-cl-b{height:38px;border-radius:19px;font-size:.84em;gap:4px}',
    '.xc-cl.tall{justify-content:center;gap:12px}.xc-cl.tall .xc-cl-pv{padding:9px 11px;border-radius:13px;background:color-mix(in srgb,var(--ink,#fff) 7%,transparent)}.csx .xc-cl.tall .xc-cl-b{height:46px}'
  );

  // ════════════════════════ 5. 角色留言板 charboard ════════════════════════
  var NOTE_COL = ['#FFF1A8', '#FFD3DE', '#CBE8FF', '#D6F3C4', '#FFE0BF', '#E7DBFF'];
  var PIN_COL = ['#E5484D', '#3B82F6', '#22A06B', '#F59E0B', '#8B5CF6'];
  var DEMO_NOTES = ['冰箱裡有切好的水果，記得吃。', '傘放在門口了，下午可能會下雨。', '借的那本書看完了，放回書架第二層。', '週末市場有賣上次說的那種柑橘，要不要一起去看看。', '陽台的花開了，有空去看一眼。', '鑰匙放在老地方。出門記得帶外套，晚上會變涼。', '今天的湯多煮了一點，放在保溫瓶裡。'];
  function boardNotes(st) {
    var c = st.c, out = [];
    if (c.demo) {
      var r = rnd(hash(c.id + '|notes')), pool = DEMO_NOTES.slice(), n = 5, t = Date.now();
      while (out.length < n && pool.length) { t -= (3 + r() * 30) * 36e5; out.push({ text: pool.splice(Math.floor(r() * pool.length), 1)[0], at: t }); }
      return { notes: out, state: 'demo' };
    }
    if (!st.real()) return { notes: [], state: 'off' };
    var D = st.d.daily ? obj(st.d.daily) : null, H = st.d.house ? obj(st.d.house) : null;
    if (D && str(D.note).trim()) out.push({ text: str(D.note, 400).trim(), at: Date.now(), daily: true });
    if (H) arr(H.notes).forEach(function (n) { n = obj(n); var tx = str(n.text, 400).trim(); if (tx && n.from !== 'user') out.push({ text: tx, at: fin(n.at) ? n.at : 0 }); });
    return { notes: out.slice(0, 12), state: st.d.house === undefined && !out.length ? 'wait' : 'real' };
  }
  function pinSvg(col) {
    return s('svg', { class: 'xc-bd-pin', viewBox: '0 0 16 18', width: 15, height: 17, 'aria-hidden': 'true' },
      s('ellipse', { cx: 9.5, cy: 14.5, rx: 4, ry: 1.6, fill: 'rgba(0,0,0,.28)' }), s('path', { d: 'M8 8v6.5', stroke: '#8A8F98', 'stroke-width': 1.3, 'stroke-linecap': 'round' }),
      s('circle', { cx: 8, cy: 6, r: 5, fill: col }), s('circle', { cx: 6.3, cy: 4.3, r: 1.6, fill: '#fff', opacity: 0.6 }));
  }
  function drawBoard(st) {
    var ctx = st.ctx, c = st.c, el = st.el, w = ctx.w, hh = ctx.h, v = boardNotes(st), r = rnd(hash(c.id + '|board'));
    X.clear(el);
    var bd = h('div.xc-fill.xc-bd'), area = h('div.xc-bd-area');
    add(bd, h('div.xc-bd-plate', st.swap(18), h('span.xc-el', c.name + ' 的留言')), area);
    add(el, bd);
    var tg = st.tag(false, '.dk'); if (tg) add(el, tg);
    var aw = w - 20, ah = hh - 44, notes = v.notes;
    if (!notes.length) {
      add(area, h('div.xc-bd-note.empty', { style: { left: '50%', top: '46%', width: Math.min(150, aw - 10) + 'px', transform: 'translate(-50%,-50%) rotate(-2deg)', background: '#FBF7EC' } }, pinSvg(PIN_COL[0]),
        h('p', v.state === 'wait' ? '正在看板子上有什麼…' : v.state === 'off' ? '連上 App 之後，TA 的留言會釘在這裡' : c.name + ' 還沒有留言')));
      return;
    }
    // 排位置：依大小決定幾欄幾列
    var cols = aw >= 300 ? 3 : aw >= 200 ? 2 : 1, rows = ah >= 250 ? 2 : 1;
    if (cols === 1 && ah >= 250) rows = Math.min(3, Math.floor(ah / 96));
    var n = Math.min(notes.length, cols * rows), cw = aw / cols, chh = ah / rows, nw = clamp(cw - 6, 70, 132), nh = clamp(chh - 8, 56, 124);
    for (var i = 0; i < n; i++) {
      (function (nt, i) {
        var cx = (i % cols + 0.5) * cw + (r() - 0.5) * Math.max(0, cw - nw - 2), cy = (Math.floor(i / cols) + 0.5) * chh + (r() - 0.5) * Math.max(0, chh - nh - 4) + 3, rot = (r() - 0.5) * 9, tape = r() < 0.34;
        var note = h('button.xc-bd-note', { type: 'button', 'aria-label': '放大這張便條', style: { left: (cx - nw / 2).toFixed(1) + 'px', top: (cy - nh / 2).toFixed(1) + 'px', width: nw.toFixed(0) + 'px', height: nh.toFixed(0) + 'px', transform: 'rotate(' + rot.toFixed(1) + 'deg)', background: NOTE_COL[(hash(c.id) + i * 5) % NOTE_COL.length], zIndex: String(1 + i) },
          onClick: function (e) { stop(e); zoomNote(st, nt, note.style.background); } },
          tape ? h('i.xc-bd-tape', { style: { transform: 'translateX(-50%) rotate(' + ((r() - 0.5) * 10).toFixed(1) + 'deg)' } }) : pinSvg(PIN_COL[Math.floor(r() * PIN_COL.length)]),
          h('p', { style: { '-webkit-line-clamp': String(Math.max(1, Math.floor((nh - 31) / 16.3))), flex: 'none' } }, nt.text), h('i.csx-grow'), h('small', nt.daily ? '今天' : nt.at ? ago(nt.at) : ''));
        add(area, note);
      })(notes[i], i);
    }
    if (notes.length > n) add(area, h('span.xc-bd-more', '還有 ' + (notes.length - n) + ' 張'));
  }
  function zoomNote(st, nt, bg) {
    var old = st.el.querySelector('.xc-bd-zoom'); if (old) old.remove();
    var d = nt.at ? new Date(nt.at) : null;
    var z = X.hot(h('div.xc-bd-zoom', { role: 'dialog', 'aria-label': '便條全文', onClick: function (e) { stop(e); z.classList.remove('on'); setTimeout(function () { z.remove(); }, 200); } },
      h('div.xc-bd-big', { style: { background: bg } }, pinSvg(PIN_COL[0]), h('p.csx-scroll', nt.text),
        h('small', st.c.name + (d ? ' · ' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()) : '') + (st.c.demo ? ' · 示範' : '')))));
    add(st.el, z);
    requestAnimationFrame(function () { z.classList.add('on'); });
  }
  function loadBoard(st) {
    st.load('house', '/api/home/' + enc(st.c.id), 90000);
    if (st.ctx.cfg.daily !== false) st.load('daily', '/api/characters/' + enc(st.c.id) + '/note', 600000); else st.d.daily = null;
  }
  X.reg('charboard', {
    name: '角色留言板', cat: 'char', size: 'M', desc: '軟木板上釘著 TA 留下的便條', mat: 'none', cfg: { cid: '', daily: true },
    fields: [['daily', 'bool', '也釘上 TA 今天寫的便條（每天第一次會請 TA 寫）']],
    mount: kit({
      char: loadBoard, draw: drawBoard,
      update: function (st, old) { if (old.cfg.daily !== st.ctx.cfg.daily) loadBoard(st); },
      tick: function (st, now) { if (Math.floor(now / 1000) % 120 === 0 && !st.el.querySelector('.xc-bd-zoom')) loadBoard(st); }
    })
  });
  CSS.push(
    '.xc-bd{background:radial-gradient(circle at 20% 30%,rgba(255,255,255,.1) 0 1px,transparent 1.6px) 0 0/9px 9px,radial-gradient(circle at 70% 60%,rgba(70,36,10,.26) 0 1px,transparent 1.6px) 0 0/7px 7px,radial-gradient(circle at 40% 80%,rgba(70,36,10,.18) 0 1.4px,transparent 2px) 0 0/13px 11px,linear-gradient(135deg,#CFA06A,#B27F48 60%,#A8743F);box-shadow:inset 0 0 0 6px #7B5230,inset 0 0 0 7.5px rgba(255,236,200,.28),inset 0 10px 22px rgba(40,20,5,.32);color:#4A3B2A}',
    '.xc-bd-plate{position:absolute;left:14px;top:11px;z-index:30;max-width:calc(100% - 70px);display:flex;align-items:center;gap:5px;padding:2px 9px 2px 3px;border-radius:3px;font-size:10.5px;font-weight:800;letter-spacing:.04em;color:#5A4126;background:repeating-linear-gradient(135deg,rgba(255,250,235,.92) 0 6px,rgba(255,243,214,.92) 6px 12px);box-shadow:0 1px 3px rgba(40,20,5,.3);transform:rotate(-1.5deg)}',
    '.xc-bd-area{position:absolute;left:10px;right:10px;top:36px;bottom:8px}',
    '.csx .xc-bd-note{position:absolute;display:flex;flex-direction:column;padding:13px 8px 5px;border-radius:2px 2px 9px 2px;text-align:left;color:#4A3B2A;font-family:' + HAND + ';box-shadow:0 1px 1px rgba(40,20,5,.2),2px 6px 10px -3px rgba(40,20,5,.45);transition:transform .18s ease;overflow:visible}',
    '.xc-bd-note::after{content:"";position:absolute;right:0;bottom:0;width:11px;height:11px;border-radius:9px 0 9px 0;background:linear-gradient(135deg,rgba(0,0,0,.1),rgba(255,255,255,.5))}',
    '.xc-bd-note p{margin:0;flex:1;min-height:0;overflow:hidden;font-size:11.5px;line-height:1.42;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:4;word-break:break-all}',
    '.xc-bd-note small{flex:none;align-self:flex-end;font-size:8.5px;opacity:.6;font-family:system-ui,sans-serif;line-height:1.3;padding-right:9px}',
    '.xc-bd-note.empty{height:auto;min-height:58px;padding:16px 10px 10px;text-align:center;font-size:11.5px}.xc-bd-note.empty p{-webkit-line-clamp:3;color:#7A6548}',
    '.xc-bd-pin{position:absolute;left:50%;top:-6px;margin-left:-7px;z-index:2;filter:drop-shadow(0 1px 1px rgba(0,0,0,.25))}',
    '.xc-bd-tape{position:absolute;left:50%;top:-6px;width:42px;height:13px;background:rgba(255,255,255,.55);box-shadow:0 1px 2px rgba(40,20,5,.18);border-left:1px dashed rgba(120,90,50,.25);border-right:1px dashed rgba(120,90,50,.25)}',
    '.xc-bd-more{position:absolute;right:2px;bottom:0;z-index:20;padding:1px 7px;border-radius:8px;font-size:9.5px;font-weight:800;color:#FFF3DC;background:rgba(70,40,15,.62)}',
    '.xc-bd-zoom{position:absolute;inset:0;z-index:40;display:flex;align-items:center;justify-content:center;padding:14px;border-radius:inherit;background:rgba(30,16,6,0);transition:background .2s;cursor:pointer}.xc-bd-zoom.on{background:rgba(30,16,6,.5)}',
    '.xc-bd-big{position:relative;width:min(100%,250px);max-height:100%;display:flex;flex-direction:column;gap:6px;padding:20px 15px 10px;border-radius:3px 3px 16px 3px;color:#4A3B2A;font-family:' + HAND + ';box-shadow:0 12px 28px -8px rgba(20,10,0,.7);transform:scale(.6) rotate(-4deg);opacity:0;transition:transform .22s cubic-bezier(.2,.9,.3,1.2),opacity .18s}.xc-bd-zoom.on .xc-bd-big{transform:scale(1) rotate(-1deg);opacity:1}',
    '.xc-bd-big p{margin:0;flex:1;min-height:0;font-size:14px;line-height:1.6;white-space:pre-wrap;word-break:break-all}.xc-bd-big small{flex:none;text-align:right;font-size:10px;opacity:.6;font-family:system-ui,sans-serif}'
  );

  // ════════════════════════ 6. 角色日記 chardiary ════════════════════════
  var DEMO_DIARY = [
    ['平靜', '早上起得比鬧鐘早。泡了一壺茶，坐在窗邊把昨天沒看完的那一章讀完。下午去了趟郵局，回來的路上買了一袋橘子，皮很薄，很甜。晚上把書桌整理了一下，找到一枝以為弄丟的筆。'],
    ['專注', '今天把拖了一個禮拜的事情做完了。中間卡住兩次，去陽台站了一會兒才想通。晚餐煮了蛋花湯，鹽放得剛好。睡前想把明天要做的事寫下來，寫到第三條就睏了。'],
    ['放鬆', '下了一整天的雨。沒有出門，把衣櫃裡的衣服重新摺了一遍，換季的收進箱子。傍晚雨停，空氣很乾淨，走到巷口買了熱豆漿。回家時路燈剛好亮起來。'],
    ['有精神', '去市場的時候遇到賣花的阿姨，她多送了一把小雛菊。插在玻璃杯裡放在桌上，整個房間看起來都亮了一點。下午試了新的食譜，第一次有點太鹹，第二次就好多了。'],
    ['有點睏', '今天走了很多路。在書店待了一個下午，最後只買了一本筆記本。回家的車上差點睡過站。洗完澡以後覺得腳很痠，但心裡很踏實。明天想早點起來。'],
    ['悠閒', '把陽台的盆栽換了土。薄荷長得太快，剪了一些泡水喝。中午吃了簡單的麵，下午聽著廣播打了個盹。醒來時夕陽照在牆上，是很好看的橘色。']
  ];
  function moodIcon(word, size) {
    var k = /雨|難過|低落|悶|累|委屈|傷/.test(word) ? 'rain' : /睏|睡|夜|靜|想/.test(word) ? 'moon' : /開心|好|精神|興奮|期待|喜|甜|滿/.test(word) ? 'sun' : 'cloud';
    var g = [];
    if (k === 'sun') g.push(s('circle', { cx: 12, cy: 12, r: 4.2 }), s('path', { d: 'M12 3v2.4M12 18.6V21M3 12h2.4M18.6 12H21M5.6 5.6l1.7 1.7M16.7 16.7l1.7 1.7M5.6 18.4l1.7-1.7M16.7 7.3l1.7-1.7' }));
    else if (k === 'moon') g.push(s('path', { d: 'M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z' }), s('path', { d: 'M16.5 5.5h.01M19 9h.01', 'stroke-width': 2.2 }));
    else if (k === 'rain') g.push(s('path', { d: 'M7.5 15a4 4 0 0 1 .5-8 5 5 0 0 1 9.5 1.5A3.3 3.3 0 0 1 17 15z' }), s('path', { d: 'M9 18l-.8 2M12.5 18l-.8 2M16 18l-.8 2' }));
    else g.push(s('circle', { cx: 8.5, cy: 8.5, r: 2.6 }), s('path', { d: 'M8.5 3.8v1M3.8 8.5h1M5.2 5.2l.7.7' }), s('path', { d: 'M9 18.5a3.6 3.6 0 0 1 .4-7.2 4.6 4.6 0 0 1 8.7 1.4 2.9 2.9 0 0 1-.6 5.8z' }));
    return s('svg', { viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, g);
  }
  /** 從全文裡取一段（幾句連在一起），太長就截 */
  function excerpt(text, seed, max) {
    text = str(text).replace(/\r/g, '').trim();
    if (text.length <= max) return text;
    var parts = (text.match(/[^。！？!?\n]+[。！？!?\n]*/g) || []).map(function (x) { return x.trim(); }).filter(Boolean);
    if (parts.length < 2) return text.slice(0, max - 1) + '…';
    var i = Math.floor(rnd(seed)() * Math.max(1, parts.length - 1)), out = '';
    while (i < parts.length && (out + parts[i]).length <= max) out += parts[i++];
    var lead = text.indexOf(out || parts[i]) > 0 ? '……' : '';
    if (i < parts.length && out.length < max * 0.62) return lead + out + parts[i].slice(0, Math.max(4, max - out.length - 3)) + '…';
    return lead + out + (i < parts.length ? '……' : '');
  }
  function diaryList(st) {
    var c = st.c;
    if (c.demo) {
      var r = rnd(hash(c.id + '|diary')), base = Date.now(), order = DEMO_DIARY.map(function (x, i) { return i; }).sort(function () { return r() - 0.5; });
      return { state: 'demo', dates: order.map(function (k, i) { return X.dayKey(base - (i + 1) * 864e5 * (1 + (k % 2))); }), demo: order };
    }
    if (!st.real()) return { state: 'off', dates: [] };
    if (st.d.diary === undefined && st.ctx.mode !== 'demo') return { state: 'wait', dates: [] };
    var D = obj(st.d.diary), dates = arr(D.dates).filter(function (x) { return /^\d{4}-\d{2}-\d{2}$/.test(x); });
    if (obj(D.privacy).locked) return { state: 'private', dates: dates };
    return { state: dates.length ? 'real' : 'none', dates: dates, full: D.full === true, opened: arr(D.opened) };
  }
  function diaryPage(st, L, i) {   // → { date, mood, text } | { date, locked:true } | { date, wait:true }
    var date = L.dates[i];
    if (L.state === 'demo') { var e = DEMO_DIARY[L.demo[i]]; return { date: date, mood: e[0], text: e[1] }; }
    if (L.state === 'private') return { date: date, locked: true, why: st.c.name + ' 把日記本收起來了' };
    if (!L.full && L.opened.indexOf(date) < 0) return { date: date, locked: true, why: '回答 ' + st.c.name + ' 的小問題或用鑰匙才能翻開' };
    var got = st.pages[date];
    if (got) return got;
    if (got === undefined) {
      st.pages[date] = null;
      var id = st.c.id;
      st.get('/api/characters/' + enc(id) + '/diary?date=' + enc(date), 600000).then(function (r) {
        r = obj(r); var en = r.entry ? obj(r.entry) : null;
        st.pages[date] = en && str(en.text).trim() ? { date: date, mood: str(en.mood, 8) || '平靜', text: str(en.text, 4000) } : { date: date, locked: true, why: obj(r.lock).locked ? '這一頁還沒解開' : '這一天沒有留下日記' };
      }, function () { st.pages[date] = { date: date, locked: true, why: '這一頁暫時翻不開' }; }).then(function () { if (st.alive && st.c && st.c.id === id) st.draw(); });
    }
    return { date: date, wait: true };
  }
  function drawDiary(st, flip) {
    var ctx = st.ctx, c = st.c, el = st.el, L = diaryList(st), w = ctx.w, hh = ctx.h, two = w >= 240 && w / hh > 1.15;
    var n = L.dates.length, i = n ? ((st.idx % n) + n) % n : 0, pg = n ? diaryPage(st, L, i) : null, d = pg ? X.parseDay(pg.date) : null;
    var cover = mix(c.color, '#2A1C14', 0.55), book = h('div.xc-dy-book' + (two ? '.two' : '.one'), { style: { '--cv': cover } });
    var left = h('div.xc-dy-pg.l'), right = h('div.xc-dy-pg.r');
    var mood = pg && pg.mood ? h('div.xc-dy-mood', moodIcon(pg.mood, two ? 17 : 13), h('span', '心情 · ' + pg.mood)) : null;
    var big = two ? hh >= 240 : w >= 300 && hh >= 300, fs = big ? 14.5 : 12.5, lh = big ? 24 : 20;
    var body;
    if (!n) body = h('div.xc-dy-msg', ic('book', 22), h('b', L.state === 'wait' ? '正在翻開日記本…' : L.state === 'off' ? '連上 App 之後才看得到日記' : c.name + ' 的日記本還是空的'), L.state === 'none' ? h('span', 'TA 寫了之後會出現在這裡') : null);
    else if (pg.locked) body = h('div.xc-dy-msg', h('i.xc-dy-lock', ic('lock', 20)), h('b', '這一頁鎖著'), h('span', pg.why || ''));
    else if (pg.wait) body = h('div.xc-dy-msg', h('span', '翻頁中…'));
    else {
      var iw = (two ? w / 2 - 14 : w - 28) - 24, ih = hh - 28 - 18 - (two ? 0 : 40), colsN = Math.max(4, Math.floor(iw / fs)), rowsN = Math.max(2, Math.floor(ih / lh));
      body = h('p.xc-dy-tx', { style: { fontSize: fs + 'px', lineHeight: lh + 'px', maxHeight: rowsN * lh + 'px', '--lh': lh + 'px' } }, excerpt(pg.text, hash(pg.date + c.id), Math.max(12, Math.floor(colsN * (rowsN - 0.6)))));
    }
    var who = (c.demo ? '示範 · ' : '') + c.name + ' 的日記';
    if (two) {
      add(left, h('div.xc-dy-date', h('b.csx-num', d ? p2(d.getDate()) : '--'), h('span', d ? d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 · 星期' + WD[d.getDay()] : '')), mood, h('div.xc-dy-who', st.swap(18), h('span.xc-el', who)));
      add(right, body, n ? h('small.xc-dy-no.csx-num', (i + 1) + ' / ' + n) : null); add(book, left, h('i.xc-dy-spine'), right, h('i.xc-dy-rib'));
    } else {
      add(right, h('div.xc-dy-hd', st.swap(22), h('b.csx-num', d ? p2(d.getDate()) : '--'), h('div', h('span.xc-el', d ? (d.getMonth() + 1) + ' 月 · 星期' + WD[d.getDay()] + (c.demo ? ' · 示範' : '') : who), mood || h('span.xc-el', who))), body);
      add(book, right, h('i.xc-dy-rib'));
    }
    pg = pg || {};
    var root = X.hot(h('div.xc-fill.xc-dy', { role: 'button', tabindex: '0', 'aria-label': '翻到另一篇日記', onClick: function () { if (n > 1 && !st.flipping) { st.idx = i + 1; drawDiary(st, true); } else if (n === 1) st.ctx.toast('目前只有這一篇'); } }, book));
    var prev = el.querySelector('.xc-dy-pg.r');
    X.clear(el); add(el, root);
    if (flip && prev && !X.reduced()) {   // 翻頁：把舊的右頁蓋在上面，沿書脊翻過去
      var fl = h('div.xc-dy-flip', prev); st.flipping = true;
      right.parentNode.insertBefore(fl, right.nextSibling);
      if (!two) fl.classList.add('one');
      st.later(function () { fl.remove(); st.flipping = false; }, 620);
    }
  }
  X.reg('chardiary', {
    name: '角色日記', cat: 'char', size: 'M', desc: '翻開的日記本，點一下翻到另一篇', mat: 'none', cfg: { cid: '' },
    mount: kit({
      init: function (st) { st.idx = 0; st.pages = {}; },
      char: function (st) { st.idx = Math.floor(Math.random() * 50); st.pages = {}; st.load('diary', '/api/characters/' + enc(st.c.id) + '/diary', 300000); },
      draw: function (st) { drawDiary(st, false); }
    })
  });
  CSS.push(
    '.xc-dy{display:flex;align-items:center;justify-content:center;padding:9px;cursor:pointer;background:radial-gradient(120% 90% at 50% 0,color-mix(in srgb,var(--c) 26%,transparent),transparent 70%),linear-gradient(160deg,rgba(255,255,255,.12),rgba(255,255,255,.03));perspective:900px}',
    '.xc-dy-book{position:relative;width:100%;height:100%;display:flex;border-radius:9px;padding:4px 5px 6px;background:var(--cv,#4A3424);box-shadow:inset 0 0 0 1px rgba(255,255,255,.14),0 10px 22px -10px rgba(0,0,0,.7);color:#4A3B2A}',
    '.xc-dy-pg{position:relative;flex:1;min-width:0;display:flex;flex-direction:column;padding:10px 12px 8px;overflow:hidden;background:radial-gradient(circle at 30% 20%,rgba(160,120,60,.07) 0 1px,transparent 2px) 0 0/11px 9px,#FBF5E6}',
    '.xc-dy-pg.l{border-radius:5px 1px 1px 5px;box-shadow:inset -14px 0 16px -12px rgba(90,60,20,.4);align-items:center;justify-content:center;gap:7px;padding-bottom:30px;background:radial-gradient(circle at 30% 20%,rgba(160,120,60,.07) 0 1px,transparent 2px) 0 0/11px 9px,#FBF5E6}',
    '.xc-dy-pg.r{border-radius:1px 5px 5px 1px;box-shadow:inset 14px 0 16px -12px rgba(90,60,20,.4),2px 0 0 #EFE6D0,4px 1px 0 #E2D7BC}',
    '.xc-dy-book.one .xc-dy-pg.r{border-radius:5px;box-shadow:inset 9px 0 12px -10px rgba(90,60,20,.4),2px 0 0 #EFE6D0,4px 1px 0 #E2D7BC}',
    '.xc-dy-spine{flex:none;width:2px;background:linear-gradient(180deg,#D9CDB2,#BFB191)}',
    '.xc-dy-rib{position:absolute;bottom:-7px;left:26px;width:9px;height:20px;background:linear-gradient(180deg,#B93349,#D8475A);clip-path:polygon(0 0,100% 0,100% 100%,50% 72%,0 100%);filter:drop-shadow(0 2px 2px rgba(0,0,0,.3))}',
    '.xc-dy-book.two .xc-dy-rib{left:calc(50% + 9px)}',
    '.xc-dy-date{display:flex;flex-direction:column;align-items:center;gap:2px;line-height:1.25;font-size:10px;color:#7A6548;font-family:Georgia,"Songti TC","Noto Serif TC",serif;text-align:center}.xc-dy-date b{font-size:34px;line-height:1;color:#5A4126;font-weight:700;letter-spacing:.02em}',
    '.xc-dy-mood{display:flex;align-items:center;gap:3px;font-size:10px;font-weight:700;color:#8A5A3C;white-space:nowrap;min-width:0}.xc-dy-mood svg{flex:none}',
    '.xc-dy-no{position:absolute;right:9px;bottom:3px;font-size:8.5px;color:#A8977A;letter-spacing:.06em}',
    '.xc-dy-hd{flex:none;display:flex;align-items:center;gap:6px;padding:0 0 5px;margin-bottom:4px;border-bottom:1.5px solid rgba(200,90,90,.35);min-width:0}.xc-dy-hd>b{flex:none;font:700 26px/1 Georgia,"Songti TC","Noto Serif TC",serif;color:#5A4126}.xc-dy-hd>div{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px;font-size:10px;line-height:1.3;color:#7A6548}',
    '.xc-dy-tx{margin:0;flex:0 1 auto;min-height:0;overflow:hidden;background:repeating-linear-gradient(180deg,transparent 0 calc(var(--lh,20px) - 1px),rgba(120,150,190,.3) calc(var(--lh,20px) - 1px) var(--lh,20px));font-family:' + HAND + ';color:#463829;white-space:pre-wrap;word-break:break-all}',
    '.xc-dy-msg{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;text-align:center;color:#7A6548;font-size:11px;line-height:1.4}.xc-dy-msg b{font-size:13px;color:#5A4126;font-family:' + HAND + '}',
    '.xc-dy-lock{display:inline-flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:50%;color:#8A5A3C;background:rgba(138,90,60,.12);box-shadow:inset 0 0 0 1.5px rgba(138,90,60,.32)}',
    '.xc-dy-who{position:absolute;left:7px;bottom:6px;max-width:calc(100% - 14px);display:flex;align-items:center;gap:5px;padding:2px 8px 2px 2px;border-radius:11px;font-size:9.5px;font-weight:800;color:#5A4126;background:rgba(138,90,60,.1)}',
    '.xc-dy-flip{position:absolute;z-index:4;top:4px;bottom:6px;right:5px;width:calc(50% - 6px);display:flex;transform-origin:0 50%;animation:xcFlip .6s ease-in forwards;backface-visibility:hidden;pointer-events:none}.xc-dy-flip.one{width:calc(100% - 10px)}.xc-dy-flip .xc-dy-pg{flex:1}',
    '@keyframes xcFlip{0%{transform:rotateY(0);filter:brightness(1)}60%{filter:brightness(.82)}100%{transform:rotateY(-178deg);filter:brightness(.7)}}'
  );

  // ════════════════════════ 9. 共同回憶 sharedmem ════════════════════════
  var MEM_KIND = { event: '事件', fact: '記得的事', preference: '喜好', promise: '約定', milestone: '里程碑' };
  var DEMO_MEM = [['event', '一起去河堤看夕陽', '風很大，圍巾差點被吹走，最後坐在堤防上把一整袋橘子吃完了。'], ['promise', '下個月去看那個展覽', '約好挑平日的下午去，人比較少。'], ['preference', '喜歡桂花的味道', '說過秋天走在巷子裡，聞到桂花就會停下來。'],
    ['event', '下雨天一起等公車', '等了二十分鐘，聊了小時候住的地方。'], ['milestone', '認識滿一百天', '那天什麼也沒特別做，只是多聊了一會兒。'], ['fact', '早餐習慣喝無糖豆漿', '而且一定要是溫的。']];
  function memItems(st) {
    var c = st.c, out = [];
    if (c.demo) {
      DEMO_MEM.forEach(function (m, i) { out.push({ kind: m[0], title: m[1], text: m[2], at: Date.now() - (DEMO_MEM.length - i) * 9.3 * 864e5 - i * 37e5, id: 'd' + i }); });
      return { state: 'demo', items: out };
    }
    if (!st.real()) return { state: 'off', items: [] };
    var M = st.d.mem ? obj(st.d.mem) : null;
    if (M) arr(M.memories).forEach(function (m) {
      m = obj(m); var tx = str(m.content, 600).trim();
      if (!tx || m.kind === 'dream' || m.retracted) return;
      var cd = m.card ? obj(m.card) : null;
      out.push({ kind: MEM_KIND[m.kind] ? m.kind : 'event', title: cd ? str(cd.title, 30) : '', text: cd && str(cd.line) ? str(cd.line, 200) : tx, state: str(m.state, 40), at: fin(m.createdAt) ? m.createdAt : 0, pinned: !!m.pinned, id: str(m.id) });
    });
    arr(lsJSON('warmth.favorites.v1')).forEach(function (f) {
      f = obj(f); var tx = str(f.text, 600).trim();
      if (tx && String(f.charId) === String(c.id)) out.push({ kind: 'fav', title: '', text: tx, who: f.from === 'me' ? '我' : c.name, at: fin(f.at) ? f.at : fin(f.savedAt) ? f.savedAt : 0, id: 'f' + str(f.id) });
    });
    out.sort(function (a, b) { return a.at - b.at; });
    return { state: st.d.mem === undefined && st.ctx.mode !== 'demo' && !out.length ? 'wait' : out.length ? 'real' : 'none', items: out };
  }
  function memArt(seed, col) {   // 拍立得裡的小畫面：不是照片，是依這段回憶產生的色塊風景
    var r = rnd(seed), sky = ['#FFD9B8', '#CFE4FF', '#E6D8FF', '#FFE8A8', '#CDEFE2', '#FFCFD8'][Math.floor(r() * 6)], hill = mix(col, '#3A4A6A', 0.35 + r() * 0.3), sun = r() < 0.5;
    var y1 = 30 + r() * 10, y2 = 34 + r() * 10;
    return s('svg', { viewBox: '0 0 100 60', preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true' },
      s('rect', { width: 100, height: 60, fill: sky }),
      s('circle', { cx: 20 + r() * 60, cy: 14 + r() * 12, r: 6 + r() * 4, fill: sun ? '#FFF6D8' : '#FFFFFF', opacity: 0.95 }),
      s('path', { d: 'M0 ' + y1 + 'Q25 ' + (y1 - 14) + ' 50 ' + y1 + 'T100 ' + (y1 - 4) + 'V60H0z', fill: mix(hill, sky, 0.45) }),
      s('path', { d: 'M0 ' + (y2 + 8) + 'Q30 ' + (y2 - 4) + ' 60 ' + (y2 + 8) + 'T100 ' + (y2 + 2) + 'V60H0z', fill: hill }),
      s('path', { d: 'M0 52Q50 46 100 53V60H0z', fill: mix(hill, '#1A1420', 0.35) }));
  }
  function memCard(st, it, n) {
    var d = it.at ? new Date(it.at) : null, date = d ? d.getFullYear() + '.' + p2(d.getMonth() + 1) + '.' + p2(d.getDate()) : '', c = st.c, lines = st.ctx.h >= 300 ? 4 : 2;
    if (it.kind === 'event' || it.kind === 'milestone') {
      return h('div.xc-mm-card.pola', h('div.xc-mm-ph', memArt(hash(it.id + '|' + it.at), c.color), it.kind === 'milestone' ? h('i', '里程碑') : null),
        h('b.xc-el', it.title || clip(it.text, 16)), it.title ? h('p', { style: { '-webkit-line-clamp': String(lines - 1) } }, it.text) : null, h('small.csx-num', date));
    }
    return h('div.xc-mm-card.tick', h('div.xc-mm-stub', h('span', it.kind === 'fav' ? '收藏' : MEM_KIND[it.kind] || '回憶'), h('i.csx-num', 'No.' + p2(n))),
      h('div.xc-mm-tb', it.title ? h('b.xc-el', it.title) : null, h('p', { style: { '-webkit-line-clamp': String(it.title ? lines : lines + 1) } }, (it.who ? it.who + '：' : '') + it.text), h('small.csx-num', date + (it.state ? ' · ' + clip(it.state, 10) : ''))));
  }
  function drawMem(st, dir) {
    var ctx = st.ctx, c = st.c, el = st.el, v = memItems(st), n = v.items.length;
    X.clear(el);
    var pad = h('div.csx-pad.xc-mm'), i = n ? ((st.idx % n) + n) % n : 0, pos = n - 1 - i;   // 最新的在最上面
    add(pad, h('div.csx-hd', st.swap(20), h('b', '和 ' + c.name + ' 的回憶'), st.tag(false, '.in'), n ? h('span.xc-mm-no.csx-num', '第 ' + (pos + 1) + ' 個回憶') : null));
    add(el, pad);
    function open(it) {
      if (c.demo || !ctx.online) { ctx.go('Memory.html'); return; }
      if (it && it.kind === 'fav') { ctx.go('Favorites.html'); return; }
      ssSet('warmth.memory.char', c.id); ctx.go('Memory.html#' + enc(c.id));
    }
    if (!n) {
      add(pad, X.hot(h('div.xc-mm-empty', { role: 'button', tabindex: '0', onClick: function () { open(null); } }, h('div.xc-mm-slot', h('i'), h('i'), h('i'), h('i'), ic('image', 22)),
        h('b', v.state === 'wait' ? '正在翻相簿…' : v.state === 'off' ? '連上 App 之後才看得到回憶' : '相簿還是空的'), v.state === 'none' ? h('span', '多聊聊，' + c.name + ' 記下的事會收在這裡') : null)));
      return;
    }
    var it = v.items[pos], stack = X.hot(h('div.xc-mm-stack', { style: { touchAction: 'pan-y' } })), rot = (rnd(hash(it.id))() - 0.5) * 5;
    if (n > 2) add(stack, h('div.xc-mm-back.b2'));
    if (n > 1) add(stack, h('div.xc-mm-back.b1'));
    var card = memCard(st, it, pos + 1), nav = n > 1 && ctx.w >= 240, sw = ctx.w - 26 - (nav ? 60 : 0), sh = ctx.h - 24 - 30, pola = card.classList.contains('pola');
    var cw = pola ? Math.min(sw * 0.9, (sh - 6) / 1.12, 230) : Math.min(sw * 0.94, 300), chh = pola ? Math.min(sh - 6, cw * 1.16) : Math.min(sh - 6, Math.max(86, cw * (ctx.h >= 300 ? 0.62 : 0.46)));
    card.style.width = cw.toFixed(0) + 'px'; card.style.height = chh.toFixed(0) + 'px';
    stack.style.setProperty('--cw', cw.toFixed(0) + 'px'); stack.style.setProperty('--ch', chh.toFixed(0) + 'px');
    card.style.setProperty('--rot', rot.toFixed(1) + 'deg');
    if (dir) card.classList.add(dir > 0 ? 'inR' : 'inL');
    add(stack, card);
    var x0 = null, moved = false;
    function go(d) { st.idx = i + d; drawMem(st, d); }
    stack.addEventListener('pointerdown', function (e) { x0 = e.clientX; moved = false; });
    stack.addEventListener('pointermove', function (e) { if (x0 != null && Math.abs(e.clientX - x0) > 8) moved = true; });
    stack.addEventListener('pointerup', function (e) { if (x0 == null) return; var dx = e.clientX - x0; x0 = null; if (n > 1 && Math.abs(dx) > 28) go(dx < 0 ? 1 : -1); });
    stack.addEventListener('pointercancel', function () { x0 = null; });
    stack.addEventListener('click', function (e) { stop(e); if (!moved) open(it); });
    add(pad, h('div.xc-mm-row', nav ? h('button.csx-ib.xc-mm-nv', { type: 'button', 'aria-label': '較新的回憶', onClick: function (e) { stop(e); go(-1); } }, ic('left', 15)) : null, stack,
      nav ? h('button.csx-ib.xc-mm-nv', { type: 'button', 'aria-label': '較早的回憶', onClick: function (e) { stop(e); go(1); } }, ic('right', 15)) : null));
  }
  X.reg('sharedmem', {
    name: '共同回憶', cat: 'char', size: 'M', desc: '一疊拍立得與票根，翻看你們的回憶', mat: 'liquid', cfg: { cid: '' },
    mount: kit({
      init: function (st) { st.idx = 0; },
      char: function (st) { st.idx = 0; st.load('mem', '/api/characters/' + enc(st.c.id) + '/memories', 120000); },
      draw: function (st) { drawMem(st, 0); }
    })
  });
  CSS.push(
    '.xc-mm{gap:5px}.xc-mm-no{flex:none;padding:1px 8px;border-radius:9px;font-size:.92em;color:#1B1630;background:var(--c)}',
    '.xc-mm-row{flex:1;min-height:0;display:flex;align-items:center;gap:6px}.csx .xc-mm-nv{width:24px;height:24px}',
    '.xc-mm-stack{position:relative;flex:1;min-width:0;height:100%;cursor:pointer}',
    '.xc-mm-back{position:absolute;left:50%;top:50%;width:var(--cw);height:var(--ch);margin:calc(var(--ch) / -2) 0 0 calc(var(--cw) / -2);border-radius:5px;background:#EDE6D6;box-shadow:0 3px 8px -3px rgba(0,0,0,.45)}.xc-mm-back.b1{transform:rotate(4deg)}.xc-mm-back.b2{transform:rotate(-5deg);background:#DCD3BF}',
    '.xc-mm-card{position:absolute;left:50%;top:50%;margin:calc(var(--ch) / -2) 0 0 calc(var(--cw) / -2);display:flex;color:#3F3428;border-radius:5px;box-shadow:0 1px 1px rgba(0,0,0,.2),0 8px 16px -6px rgba(0,0,0,.55);transform:rotate(var(--rot,0deg));overflow:hidden}',
    '.xc-mm-card.inR{animation:xcMmR .32s cubic-bezier(.2,.8,.3,1)}.xc-mm-card.inL{animation:xcMmL .32s cubic-bezier(.2,.8,.3,1)}',
    '@keyframes xcMmR{from{transform:translateX(46%) rotate(14deg);opacity:0}}@keyframes xcMmL{from{transform:translateX(-46%) rotate(-14deg);opacity:0}}',
    '.xc-mm-card.pola{flex-direction:column;padding:6px 6px 5px;background:#FDFBF5}',
    '.xc-mm-ph{position:relative;flex:1;min-height:20px;border-radius:2px;overflow:hidden;background:#DDD}.xc-mm-ph svg{position:absolute;inset:0;width:100%;height:100%}.xc-mm-ph i{position:absolute;left:5px;top:5px;padding:0 6px;border-radius:7px;font-style:normal;font-size:8.5px;font-weight:800;line-height:14px;color:#fff;background:rgba(40,30,50,.55)}',
    '.xc-mm-card b{flex:none;font-family:' + HAND + ';font-size:12.5px;line-height:1.4;margin-top:3px}',
    '.xc-mm-card p{margin:0;flex:none;font-size:10.5px;line-height:1.4;color:#6A5B49;display:-webkit-box;-webkit-box-orient:vertical;overflow:hidden;word-break:break-all}',
    '.xc-mm-card small{flex:none;font-size:8.5px;letter-spacing:.06em;color:#A39681;text-align:right}',
    '.xc-mm-card.tick{background:linear-gradient(90deg,#F6E7C6,#FBF3DE);border-radius:7px}',
    '.xc-mm-stub{position:relative;flex:none;width:44px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;background:color-mix(in srgb,var(--c) 55%,#F6E7C6);border-right:2px dashed rgba(90,65,38,.4);color:#3F3428}',
    '.xc-mm-stub::before,.xc-mm-stub::after{content:"";position:absolute;right:-7px;width:12px;height:12px;border-radius:50%;background:rgba(40,30,50,.55)}.xc-mm-stub::before{top:-6px}.xc-mm-stub::after{bottom:-6px}',
    '.xc-mm-stub span{width:1em;font-size:11.5px;font-weight:800;line-height:1.22;text-align:center;word-break:break-all}.xc-mm-stub i{font-style:normal;font-size:8px;opacity:.7}',
    '.xc-mm-tb{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:2px;padding:7px 10px}.xc-mm-tb p{font-size:11.5px;color:#4A3D2E;font-family:' + HAND + '}',
    '.xc-mm-empty{flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;text-align:center;font-size:.86em;color:var(--ink2);cursor:pointer}.xc-mm-empty b{color:var(--ink);font-size:1.05em}',
    '.xc-mm-slot{position:relative;width:74px;height:54px;display:flex;align-items:center;justify-content:center;margin-bottom:3px;opacity:.75}.xc-mm-slot i{position:absolute;width:11px;height:11px;border:2px solid currentColor}.xc-mm-slot i:nth-child(1){left:0;top:0;border-right:0;border-bottom:0}.xc-mm-slot i:nth-child(2){right:0;top:0;border-left:0;border-bottom:0}.xc-mm-slot i:nth-child(3){left:0;bottom:0;border-right:0;border-top:0}.xc-mm-slot i:nth-child(4){right:0;bottom:0;border-left:0;border-top:0}'
  );

  // ════════════════════════ 7. 角色音樂盒 charmusic ════════════════════════
  var SONGS = ['紙飛機的午後', '窗邊的雨停了', '慢慢走回家', '檸檬色早晨', '巷口的路燈', '晾在陽台的雲', '遲到的春天', '貓在鋼琴上', '末班車之前', '橘子汽水', '星星借我一下', '小鎮郵局', '風吹過稻田', '半糖去冰', '晚安，月台',
    '走廊盡頭的光', '翻到下一頁', '海邊的收音機', '打烊的書店', '一杯熱可可', '雨傘下的城市', '紙箱裡的夏天', '午睡以後', '鉛筆與橡皮擦', '清晨五點的麵包店', '靜靜的河堤', '玻璃彈珠', '舊相機', '毛衣上的陽光', '山的那一邊'];
  var SONG_WHY = ['旋律很乾淨，適合整理房間的時候聽。', '前奏的鋼琴像下過雨的早晨。', '走路的時候聽，步伐會不自覺變慢。', '副歌很輕，像有人在旁邊哼歌。', '寫東西卡住的時候，放這首就順了。', '很適合配一杯熱茶。', '節奏剛好，做家事不會累。',
    '聽了會想把窗戶打開。', '睡前聽，心會靜下來。', '有一點懷舊，但不沉重。', '搭車看窗外的時候最對味。', '吉他的聲音很暖。'];
  function songsOf(c, day) {
    var r = rnd(hash(c.id + '|songs|' + day)), pool = SONGS.slice(), out = [];
    while (out.length < 3) { var t = pool.splice(Math.floor(r() * pool.length), 1)[0]; out.push({ t: t, why: SONG_WHY[Math.floor(r() * SONG_WHY.length)] }); }
    return out;
  }
  /** 依歌名產生一小段旋律：[{ at 秒, deg 音階第幾個, f 頻率 }] */
  function melodyOf(title) {
    var r = rnd(hash('mel|' + title)), SC = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24], root = 523.25 * Math.pow(2, [0, 2, 4, 5, 7, -3][Math.floor(r() * 6)] / 12), step = 0.24 + r() * 0.08;
    var n = 16 + Math.floor(r() * 5), deg = 2 + Math.floor(r() * 4), t = 0, out = [];
    for (var i = 0; i < n; i++) {
      if (i === n - 1) deg = r() < 0.5 ? 5 : 0;
      else deg = clamp(deg + [-2, -1, -1, 1, 1, 2, 3, -3, 0][Math.floor(r() * 9)], 0, SC.length - 1);
      out.push({ at: t, deg: deg, f: root * Math.pow(2, SC[deg] / 12) });
      if (i % 4 === 0) out.push({ at: t, deg: -1, f: root * Math.pow(2, SC[deg % 5] / 12) / 2, soft: true });
      t += step * (r() < 0.22 ? 2 : 1);
    }
    return { notes: out, dur: t + 1.6 };
  }
  function boxStop(st) {
    var P = st.play; st.play = null;
    if (!P) return;
    P.tm.forEach(clearTimeout);
    try { var ac = P.ac, g = P.gain; g.gain.cancelScheduledValues(ac.currentTime); g.gain.setTargetAtTime(0, ac.currentTime, 0.04); setTimeout(function () { try { g.disconnect(); } catch (e) { /* 略過 */ } }, 400); } catch (e) { /* 略過 */ }
    if (st.root) st.root.classList.remove('on');
  }
  function boxPlay(st) {
    if (st.play) { boxStop(st); return; }
    var ac = X.audio();
    if (!ac) { st.ctx.toast('這台裝置現在不能播放聲音'); return; }
    var song = st.songs[st.si], M = melodyOf(song.t), t0 = ac.currentTime + 0.06, gain = ac.createGain(), P = { ac: ac, gain: gain, tm: [] };
    gain.gain.value = 0.5; gain.connect(ac.destination);
    M.notes.forEach(function (nt) {
      // 音樂盒的音色：基音＋兩個泛音，敲一下就慢慢消失
      [[1, nt.soft ? 0.1 : 0.2, 'sine'], [2.002, nt.soft ? 0.03 : 0.07, 'sine'], [4.01, nt.soft ? 0 : 0.025, 'triangle']].forEach(function (pt) {
        if (!pt[1]) return;
        var o = ac.createOscillator(), g = ac.createGain(), at = t0 + nt.at;
        o.type = pt[2]; o.frequency.value = nt.f * pt[0];
        g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(pt[1], at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, at + (pt[0] > 1 ? 0.7 : 1.5));
        o.connect(g); g.connect(gain); o.start(at); o.stop(at + 1.6);
      });
      if (nt.deg >= 0) P.tm.push(setTimeout(function () {
        if (!st.alive || st.play !== P || !st.teeth) return;
        var tooth = st.teeth[nt.deg % st.teeth.length];
        if (tooth) { tooth.classList.remove('hit'); void tooth.getBoundingClientRect(); tooth.classList.add('hit'); }
      }, (nt.at + 0.06) * 1000));
    });
    P.tm.push(setTimeout(function () { if (st.play === P) boxStop(st); }, M.dur * 1000));
    st.play = P;
    if (st.root) st.root.classList.add('on');
  }
  function nowPlaying(st) {
    var m = null;
    try { m = st.ctx.music && st.ctx.music.now ? st.ctx.music.now() : null; } catch (e) { m = null; }
    if (!m || !m.playing || !m.t) { var np = obj(lsJSON('warmth.np')); m = np.t && np.playing && Date.now() - (+np.at || 0) < 6 * 36e5 ? { t: str(np.t, 40), a: str(np.a, 40), playing: true } : null; }
    if (!m || !m.playing || !m.t) return '';
    var li = obj(lsJSON('warmth.listen')), together = !!li.who && Date.now() - (+li.at || 0) < 6 * 36e5;
    return (together ? '你們正在聽：' : '現在正在播：') + str(m.t, 40) + (m.a ? ' — ' + str(m.a, 30) : '');
  }
  function boxSvg(st) {
    var g = [], teeth = [], i;
    // 底板
    g.push(s('rect', { x: 2, y: 2, width: 136, height: 76, rx: 9, fill: 'url(#xcBrass' + st.uid + ')', stroke: '#6B4A16', 'stroke-width': 1 }));
    g.push(s('rect', { x: 6, y: 6, width: 128, height: 68, rx: 6, fill: 'none', stroke: 'rgba(255,255,255,.28)', 'stroke-width': 0.8 }));
    [[11, 11], [129, 11], [11, 69], [129, 69]].forEach(function (p) { g.push(s('circle', { cx: p[0], cy: p[1], r: 2.3, fill: '#8A6420' }), s('path', { d: 'M' + (p[0] - 1.5) + ' ' + p[1] + 'h3', stroke: '#4A3410', 'stroke-width': 0.7 })); });
    // 簧片（左邊的梳子）：一根一根長短不同
    g.push(s('rect', { x: 14, y: 16, width: 15, height: 48, rx: 2, fill: '#C9D2DC', stroke: '#7C8794', 'stroke-width': 0.7 }));
    g.push(s('circle', { cx: 21.5, cy: 23, r: 1.6, fill: '#7C8794' }), s('circle', { cx: 21.5, cy: 57, r: 1.6, fill: '#7C8794' }));
    for (i = 0; i < 11; i++) { var tt = s('rect', { class: 'xc-mb-tooth', x: 29, y: 17.4 + i * 4.2, width: 30 - i * 1.5, height: 2.9, rx: 0.8, fill: i % 2 ? '#DDE4EC' : '#EEF2F6', stroke: '#8A95A2', 'stroke-width': 0.4 }); teeth.push(tt); g.push(tt); }
    // 滾筒：一圈一圈的小釘子往上捲
    g.push(s('rect', { x: 60, y: 13, width: 44, height: 54, rx: 5, fill: 'url(#xcCyl' + st.uid + ')', stroke: '#6B4A16', 'stroke-width': 0.8 }));
    var pins = s('g', { class: 'xc-mb-pins' }), r = rnd(hash('pins|' + st.c.id));
    for (i = 0; i < 46; i++) pins.appendChild(s('circle', { cx: 63 + r() * 38, cy: 13 + (i / 46) * 108, r: 1, fill: '#FFF3C4' }));
    g.push(s('g', { 'clip-path': 'url(#xcClip' + st.uid + ')' }, pins));
    g.push(s('rect', { x: 60, y: 13, width: 44, height: 54, rx: 5, fill: 'url(#xcShade' + st.uid + ')' }));
    g.push(s('rect', { x: 56.5, y: 34, width: 4, height: 12, rx: 1.5, fill: '#8A6420' }), s('rect', { x: 103.5, y: 34, width: 5, height: 12, rx: 1.5, fill: '#8A6420' }));
    // 齒輪
    var gear = s('g', { class: 'xc-mb-gear' });
    for (i = 0; i < 8; i++) gear.appendChild(s('rect', { x: 118.4, y: 28.6, width: 3.2, height: 22.8, rx: 1, fill: '#B8862D', transform: 'rotate(' + i * 22.5 + ' 120 40)' }));
    gear.appendChild(s('circle', { cx: 120, cy: 40, r: 8.6, fill: '#D9AC4E', stroke: '#8A6420', 'stroke-width': 0.8 })); gear.appendChild(s('circle', { cx: 120, cy: 40, r: 2.6, fill: '#6B4A16' }));
    g.push(gear);
    var svg = s('svg', { class: 'xc-mb-svg', viewBox: '0 0 140 80', 'aria-hidden': 'true' },
      s('defs',
        s('linearGradient', { id: 'xcBrass' + st.uid, x1: 0, y1: 0, x2: 1, y2: 1 }, s('stop', { offset: 0, 'stop-color': '#F3D78C' }), s('stop', { offset: 0.5, 'stop-color': '#CDA349' }), s('stop', { offset: 1, 'stop-color': '#A9802F' })),
        s('linearGradient', { id: 'xcCyl' + st.uid, x1: 0, y1: 0, x2: 0, y2: 1 }, s('stop', { offset: 0, 'stop-color': '#8A6420' }), s('stop', { offset: 0.35, 'stop-color': '#F6DC8E' }), s('stop', { offset: 0.6, 'stop-color': '#D2A543' }), s('stop', { offset: 1, 'stop-color': '#6E4E15' })),
        s('linearGradient', { id: 'xcShade' + st.uid, x1: 0, y1: 0, x2: 0, y2: 1 }, s('stop', { offset: 0, 'stop-color': '#3A2608', 'stop-opacity': 0.5 }), s('stop', { offset: 0.3, 'stop-color': '#3A2608', 'stop-opacity': 0 }), s('stop', { offset: 0.72, 'stop-color': '#3A2608', 'stop-opacity': 0 }), s('stop', { offset: 1, 'stop-color': '#3A2608', 'stop-opacity': 0.6 })),
        s('clipPath', { id: 'xcClip' + st.uid }, s('rect', { x: 60, y: 13, width: 44, height: 54, rx: 5 }))), g);
    st.teeth = teeth;
    return svg;
  }
  var MB_UID = 0;
  function drawMusic(st) {
    var ctx = st.ctx, c = st.c, el = st.el, w = ctx.w, hh = ctx.h, day = X.dayKey(), wide = w >= 280 && hh < 260;
    boxStop(st);
    if (st.day !== day || !st.songs) { st.day = day; st.songs = songsOf(c, day); st.si = st.si % 3 || 0; }
    var song = st.songs[st.si], np = nowPlaying(st), small = Math.min(w, hh) < 150;
    X.clear(el);
    var key = h('button.xc-mb-key', { type: 'button', 'aria-label': '轉發條，聽一小段', onClick: function (e) { stop(e); boxPlay(st); } },
      s('svg', { viewBox: '0 0 40 40', 'aria-hidden': 'true' }, s('g', { class: 'xc-mb-wing' }, s('path', { d: 'M20 20C12 9 5 9 5 15s7 6 15 5zM20 20c8-11 15-11 15-5s-7 6-15 5z', fill: '#E7C469', stroke: '#8A6420', 'stroke-width': 1 }), s('rect', { x: 17.5, y: 18, width: 5, height: 15, rx: 2, fill: '#B8862D', stroke: '#8A6420', 'stroke-width': 0.8 })), s('circle', { cx: 20, cy: 20, r: 3, fill: '#6B4A16' })));
    var mech = h('div.xc-mb-mech', boxSvg(st), key);
    var dots = h('div.xc-mb-dots', st.songs.map(function (x, i) { return h('i' + (i === st.si ? '.on' : '')); }));
    var info = X.hot(h('div.xc-mb-info', { role: 'button', tabindex: '0', 'aria-label': '換下一首推薦', onClick: function (e) { stop(e); st.si = (st.si + 1) % 3; st.draw(); } },
      small ? null : h('div.xc-mb-hd', st.swap(18), h('span.xc-el', c.name + ' 今天推薦'), h('em', st.c.demo ? '示範' : '模擬')),
      h('b.xc-el', '〈' + song.t + '〉'), hh >= 150 ? h('p.' + (wide || hh >= 300 ? 'xc-c3' : 'xc-c2'), song.why) : null,
      st.npEl = np && !small ? h('div.xc-mb-np.xc-el', ic('music', 11), h('span.xc-el', np)) : null, dots));
    st.root = h('div.xc-fill.xc-mb' + (wide ? '.wide' : '') + (small ? '.sm' : ''), mech, info, small ? st.tag(true, '.dk') : null);
    add(el, st.root);
    st.npText = np;
  }
  X.reg('charmusic', {
    name: '角色音樂盒', cat: 'char', size: 'S', desc: 'TA 今天推薦的歌，轉發條聽一小段', mat: 'none', cfg: { cid: '' },
    mount: kit({
      init: function (st) { st.uid = ++MB_UID; st.si = 0; },
      char: function (st) { st.songs = null; st.si = 0; },
      draw: drawMusic,
      tick: function (st, now) { if (st.play) return; if (Math.floor(now / 1000) % 5 === 0 && (nowPlaying(st) !== st.npText || st.day !== X.dayKey())) st.draw(); },
      pause: function (st, v) { if (v) boxStop(st); },
      kill: boxStop
    })
  });
  CSS.push(
    '.xc-mb{display:flex;flex-direction:column;justify-content:center;gap:7px;padding:10px 10px 8px;color:#F8E9C8;background:radial-gradient(120% 80% at 30% 0,rgba(255,220,160,.2),transparent 60%),repeating-linear-gradient(92deg,rgba(0,0,0,.08) 0 2px,transparent 2px 9px),linear-gradient(160deg,#6A4329,#3E2416 70%,#2E1A10);box-shadow:inset 0 0 0 1px rgba(255,225,170,.25),inset 0 0 0 4px rgba(40,22,10,.5),inset 0 0 0 5px rgba(255,225,170,.18)}',
    '.xc-mb-mech{position:relative;flex:0 1 auto;min-height:0;width:100%;aspect-ratio:140/80;display:flex;align-items:center;justify-content:center}',
    '.xc-mb-svg{width:100%;height:100%;max-height:100%;filter:drop-shadow(0 4px 5px rgba(0,0,0,.45))}',
    '.xc-mb-pins{animation:xcPins 2.2s linear infinite;animation-play-state:paused}.xc-mb-gear{transform-box:fill-box;transform-origin:50% 50%;animation:xcSpin 3.2s linear infinite;animation-play-state:paused}',
    '.xc-mb.on .xc-mb-pins,.xc-mb.on .xc-mb-gear,.xc-mb.on .xc-mb-wing{animation-play-state:running}',
    '@keyframes xcPins{to{transform:translateY(-54px)}}',
    '.xc-mb-tooth{transform-box:fill-box;transform-origin:0 50%}.xc-mb-tooth.hit{animation:xcTooth .36s ease-out;fill:#FFF6C8}',
    '@keyframes xcTooth{0%{transform:rotate(-7deg)}35%{transform:rotate(5deg)}70%{transform:rotate(-2deg)}100%{transform:rotate(0)}}',
    '.csx .xc-mb-key{position:absolute;right:-2px;bottom:-4px;width:38px;height:38px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#FFF1C4,#D9AC4E 60%,#9C7426);box-shadow:0 3px 7px rgba(0,0,0,.5),inset 0 0 0 1px rgba(255,255,255,.5)}',
    '.xc-mb-key svg{width:100%;height:100%;display:block}.xc-mb-wing{transform-box:view-box;transform-origin:20px 20px;animation:xcSpin 1.6s linear infinite;animation-play-state:paused}',
    '.xc-mb-info{flex:none;display:flex;flex-direction:column;gap:2px;min-width:0;cursor:pointer}',
    '.xc-mb-hd{display:flex;align-items:center;gap:5px;font-size:9.5px;font-weight:700;letter-spacing:.04em;color:rgba(248,233,200,.72);min-width:0}.xc-mb-hd em{flex:none;font-style:normal;padding:0 5px;border-radius:6px;background:rgba(0,0,0,.28);font-size:9px}',
    '.xc-mb-info b{font-size:12.5px;font-weight:800;margin-left:-.4em;font-family:' + HAND + '}',
    '.xc-mb-info p{margin:0;font-size:10px;line-height:1.4;color:rgba(248,233,200,.78)}',
    '.xc-mb-np{display:flex;align-items:center;gap:4px;margin-top:2px;padding:2px 7px;border-radius:8px;font-size:9.5px;font-weight:700;color:#3E2416;background:#F0CF7C}.xc-mb-np svg{flex:none}',
    '.xc-mb-dots{display:flex;gap:4px;margin-top:3px}.xc-mb-dots i{width:5px;height:5px;border-radius:50%;background:rgba(248,233,200,.3)}.xc-mb-dots i.on{width:13px;border-radius:3px;background:#F0CF7C}',
    '.xc-mb.wide{flex-direction:row;align-items:center;gap:14px;padding:12px 16px 12px 12px}.xc-mb.wide .xc-mb-mech{flex:0 0 46%;width:auto}.xc-mb.wide .xc-mb-info{flex:1;gap:4px}.xc-mb.wide .xc-mb-info b{font-size:15px}.xc-mb.wide .xc-mb-info p{font-size:11px}',
    '.xc-mb.sm{padding:7px}.xc-mb.sm .xc-mb-info b{font-size:10.5px}.csx .xc-mb.sm .xc-mb-key{width:30px;height:30px}'
  );

  // ════════════════════════ 8. 角色衣櫃 charcloset ════════════════════════
  function ckey(cid) { return 'h' + hash(String(cid)).toString(36); }
  function drawCloset(st) {
    var ctx = st.ctx, c = st.c, el = st.el, w = ctx.w, hh = ctx.h, saved = obj(ctx.cfg.looks)[ckey(c.id)], inLs = str(obj(lsJSON(LOOK_KEY))[c.id]);
    var cur = lookOf(inLs || str(saved)), col = w < 240 && hh >= 240, showPrev = w >= 240 || col, l2d = !!(c.data && c.data.stage && c.data.stage.type === 'live2d');
    if (!inLs && saved && ctx.mode === 'live') lookSet(c.id, saved);
    X.clear(el);
    function wear(L) {
      if (L.k === cur.k) { ctx.toast(c.name + ' 已經穿著「' + L.n + '」'); return; }
      var m = Object.assign({}, obj(ctx.cfg.looks)); m[ckey(c.id)] = L.k;
      var keys = Object.keys(m); if (keys.length > 40) delete m[keys[0]];
      lookSet(c.id, L.k); ctx.set({ looks: m }); ctx.toast(c.name + ' 換上「' + L.n + '」');
    }
    var rail = X.hot(h('div.xc-cs-rail' + (col || (w >= 300 && hh >= 300) ? '.grid' : ''), { style: { touchAction: col || hh >= 300 ? 'pan-y' : 'pan-x' } }, LOOKS.map(function (L) {
      var on = L.k === cur.k;
      return h('button.xc-cs-item' + (on ? '.on' : ''), { type: 'button', 'aria-pressed': on ? 'true' : 'false', 'aria-label': (on ? '穿著中：' : '換上：') + L.n, onClick: function (e) { stop(e); wear(L); } },
        h('i.xc-cs-hook'), garment(L, 40), h('span.xc-el', L.n), on ? h('em', '穿著中') : null);
    })));
    var prev = showPrev ? h('div.xc-cs-prev', h('div.xc-cs-mirror', s('svg', { viewBox: '-4 -2 68 96', 'aria-hidden': 'true' }, chibi({ hair: hairOf(c), look: cur, eyes: 'open' }))), h('b.xc-el', cur.n)) : null;
    var root = h('div.csx-pad.xc-cs' + (col ? '.col' : '') + (w >= 300 && hh >= 300 ? '.big' : ''));
    add(root, h('div.csx-hd', st.swap(20), h('b', c.name + ' 的衣櫃'), st.tag(false, '.in')),
      h('div.xc-cs-body', prev, h('div.xc-cs-right', h('i.xc-cs-rod'), rail)),
      h('div.xc-cs-foot.xc-el', '造型只記在桌面組件' + (l2d && w >= 240 ? '，不會動到 Live2D 形象' : w >= 300 ? '；3D 角色窗與觀察窗會跟著換' : '')));
    add(el, root);
    var a = rail.querySelector('.on'); if (a && rail.scrollWidth > rail.clientWidth) rail.scrollLeft = Math.max(0, a.offsetLeft - 8);
  }
  X.reg('charcloset', {
    name: '角色衣櫃', cat: 'char', size: 'M', desc: '橫向衣架，點一下幫 TA 換造型', mat: 'liquid', cfg: { cid: '', looks: {} },
    mount: kit({
      init: function (st) {
        st.onLook = function () { if (st.alive) st.draw(); };
        st.onStore = function (e) { if (e && e.key === LOOK_KEY && st.alive) st.draw(); };
        window.addEventListener('csx:look', st.onLook); window.addEventListener('storage', st.onStore);
      },
      draw: drawCloset,
      kill: function (st) { window.removeEventListener('csx:look', st.onLook); window.removeEventListener('storage', st.onStore); }
    })
  });
  CSS.push(
    '.xc-cs{gap:4px}.xc-cs-body{flex:1;min-height:0;display:flex;gap:10px;align-items:stretch}',
    '.xc-cs-prev{flex:none;width:74px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-height:0}.xc-cs.big .xc-cs-prev{width:118px}.xc-cs.big .xc-cs-mirror{border-radius:59px 59px 16px 16px}.xc-cs-prev b{max-width:100%;font-size:.76em;font-weight:800}',
    '.xc-cs-mirror{flex:1;min-height:0;max-height:200px;width:100%;display:flex;align-items:flex-end;justify-content:center;border-radius:37px 37px 12px 12px;background:radial-gradient(90% 70% at 50% 20%,rgba(255,255,255,.34),rgba(255,255,255,.08) 70%);box-shadow:inset 0 0 0 2px color-mix(in srgb,var(--c) 70%,#fff),inset 0 0 0 3.5px rgba(255,255,255,.22),0 6px 12px -8px rgba(0,0,0,.5);overflow:hidden}.xc-cs-mirror svg{height:94%;max-width:100%}',
    '.xc-cs-right{position:relative;flex:1;min-width:0;min-height:0;display:flex;flex-direction:column}',
    '.xc-cs-rod{position:absolute;left:0;right:0;top:3px;height:3px;border-radius:2px;background:linear-gradient(180deg,#E9EDF2,#9AA3AF);box-shadow:0 1px 2px rgba(0,0,0,.35);z-index:1}',
    '.xc-cs-rail{flex:1;min-height:0;display:flex;gap:7px;padding:4px 2px 2px;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}.xc-cs-rail::-webkit-scrollbar{display:none}',
    '.xc-cs-rail.grid{flex-wrap:wrap;overflow-x:hidden;overflow-y:auto;align-content:flex-start;row-gap:9px}',
    '.csx .xc-cs-item{position:relative;flex:none;width:62px;display:flex;flex-direction:column;align-items:center;gap:1px;padding:7px 3px 4px;border-radius:12px;color:var(--ink);background:color-mix(in srgb,var(--ink,#fff) 7%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ink,#fff) 11%,transparent)}',
    '.xc-cs-rail:not(.grid) .xc-cs-item{height:100%;justify-content:center}',
    '.xc-cs-item svg{flex:0 1 auto;min-height:0;max-height:54px}.xc-cs-item span{max-width:100%;font-size:.72em;font-weight:700}',
    '.xc-cs-hook{position:absolute;left:50%;top:-2px;width:2px;height:8px;margin-left:-1px;border-radius:1px;background:#AEB6C1}',
    '.csx .xc-cs-item.on{background:color-mix(in srgb,var(--c) 22%,transparent);box-shadow:inset 0 0 0 1.5px var(--c)}',
    '.xc-cs-item em{position:absolute;right:-2px;top:9px;padding:0 5px;border-radius:7px;font-style:normal;font-size:8.5px;font-weight:800;line-height:14px;color:#1B1630;background:var(--c);box-shadow:0 2px 5px rgba(0,0,0,.3)}',
    '.xc-cs-foot{flex:none;font-size:.68em;color:var(--ink2);letter-spacing:.02em}',
    '.xc-cs.col .xc-cs-body{flex-direction:column;gap:7px}.xc-cs.col .xc-cs-prev{width:100%;height:36%;flex:none}.xc-cs.col .xc-cs-mirror{width:78px}'
  );

  // ════════════════════════ 10. 角色觀察窗 charwindow ════════════════════════
  var SKY = [[0, '#0E1434', '#262B5C'], [5, '#1C2250', '#4A4578'], [6.2, '#F2A58C', '#FCE0BD'], [8, '#8CC8F5', '#DCEFFF'], [15.5, '#84BFEF', '#E3F0FB'], [17.2, '#F09A6E', '#FAD59C'], [18.6, '#4D4A8E', '#E08C7C'], [20, '#151B42', '#2C3166'], [24, '#0E1434', '#262B5C']];
  function skyAt(hr) {
    for (var i = 0; i < SKY.length - 1; i++) if (hr >= SKY[i][0] && hr < SKY[i + 1][0]) { var t = (hr - SKY[i][0]) / (SKY[i + 1][0] - SKY[i][0]); return [mix(SKY[i][1], SKY[i + 1][1], t), mix(SKY[i][2], SKY[i + 1][2], t)]; }
    return [SKY[0][1], SKY[0][2]];
  }
  var WIN_TXT = { sleep: '睡著了', desk: '在書桌前', read: '窩在沙發上', window: '在窗邊', away: '出門了' };
  function windowAct(st, now) {
    var N = st.d.inner ? obj(obj(st.d.inner).now) : {}, H = st.d.home ? obj(st.d.home) : {}, text = '', place = '', sim = true, asleep = false, kind, cur = {};
    if (st.real()) {
      if (!H.scheduleLocked) {
        cur = obj(H.current);
        if (!str(cur.activity)) { var pl = normPlan(H.schedule), ix = pl.length ? planIndex(pl, now) : -1; cur = ix >= 0 ? pl[ix] : {}; }
      }
      text = str(N.label || N.action || cur.activity, 40).trim(); asleep = N.asleep === true;
      if (text || asleep) { sim = false; place = str(cur.place, 16).trim(); }
    }
    if (sim) { var sn = simNow(st.c, now); text = sn.activity; place = sn.place; asleep = !!sn.asleep; }
    kind = asleep ? 'sleep' : actKind(text);
    var out = !/家|房間|宿舍|臥室|客廳|書桌|沙發|床/.test(place + text) && /圖書館|學校|教室|公司|辦公室|上班|上課|社團|外面|出門|超市|市場|公園|咖啡廳|咖啡店|健身房|餐廳|醫院|診所|店裡|車站|捷運|路上/.test(place + text);
    var where = kind === 'sleep' ? 'sleep' : out || (place && !/家|房|宿舍|home/i.test(place)) ? 'away' : /commute|shop|walk|sport/.test(kind) ? 'away' : /work|pen/.test(kind) ? 'desk' : /book|tv|music|tea/.test(kind) ? 'read' : 'window';
    return { where: where, text: text, place: place, sim: sim };
  }
  /** 房間（SVG，寬 W 高 H）；回傳 { svg, spots }：spots 是小人在各種狀態站的位置 */
  function roomSvg(st, W, H, act, hr) {
    var c = st.c, r = rnd(hash(c.id + '|room')), uid = st.uid, night = hr >= 18.6 || hr < 6, dusk = !night && (hr >= 16.8 || hr < 7.2), sky = skyAt(hr);
    var wall = mix(c.color, '#F6EDE2', 0.7), wall2 = mix(wall, '#000000', 0.08), floor = ['#C9A06E', '#B98E62', '#D2B48C'][Math.floor(r() * 3)], acc = mix(c.color, '#FFFFFF', 0.15), blanket = ['#F2A7B5', '#8FB8E8', '#A8D8B9', '#F3CF7A'][Math.floor(r() * 4)];
    var fy = H - clamp(H * 0.2, 22, 44), g = [], pat = Math.floor(r() * 3), plant = Math.floor(r() * 3), art = Math.floor(r() * 3), lampOn = night || dusk || act === 'away';
    function a() { for (var i = 0; i < arguments.length; i++) if (arguments[i]) g.push(arguments[i]); }
    var bedX = 6, bedW = Math.min(70, W * 0.36), deskW = Math.min(50, W * 0.27), deskX = W - deskW - 6, winW = Math.min(50, W * 0.27), winH = clamp((fy - 44) * 0.7, 26, 64), winX = bedX + bedW * 0.5 + (deskX - bedX - bedW * 0.5) / 2 - winW / 2 + 4, winY = Math.max(9, fy - winH - 42);
    var sofaX = Math.max(bedX + bedW + 4, Math.min(winX + winW * 0.5 - 16, deskX - 44)), tall = fy > 108;
    // 牆與地板
    a(s('rect', { width: W, height: fy, fill: wall }));
    if (pat === 0) for (var x = 8; x < W; x += 16) a(s('rect', { x: x, y: 0, width: 5, height: fy, fill: wall2, opacity: 0.5 }));
    else if (pat === 1) a(s('rect', { width: W, height: fy, fill: 'url(#xcDot' + uid + ')' }));
    a(s('rect', { y: fy - 22, width: W, height: 22, fill: wall2, opacity: 0.55 }), s('rect', { y: fy - 4, width: W, height: 4, fill: '#FFFFFF', opacity: 0.7 }));
    a(s('rect', { y: fy, width: W, height: H - fy, fill: floor }));
    for (var k = 0; k < 5; k++) a(s('path', { d: 'M0 ' + (fy + 6 + k * 9) + 'H' + W, stroke: mix(floor, '#000000', 0.16), 'stroke-width': 0.7 }));
    // 窗：天色跟現在的時間走
    a(s('rect', { x: winX - 3, y: winY - 3, width: winW + 6, height: winH + 6, rx: 3, fill: '#FFFFFF' }), s('rect', { x: winX, y: winY, width: winW, height: winH, rx: 1.5, fill: 'url(#xcSky' + uid + ')' }));
    var cel = s('g', { 'clip-path': 'url(#xcWin' + uid + ')' });
    if (night) { for (var q = 0; q < 9; q++) cel.appendChild(s('circle', { class: 'xc-wn-star', cx: winX + 3 + r() * (winW - 6), cy: winY + 3 + r() * (winH * 0.6), r: 0.5 + r() * 0.6, fill: '#FFF8D8', style: 'animation-delay:' + (r() * 3).toFixed(1) + 's' })); cel.appendChild(s('circle', { cx: winX + winW * 0.68, cy: winY + winH * 0.28, r: 5, fill: '#FFF3C4' })); cel.appendChild(s('circle', { cx: winX + winW * 0.68 + 2.4, cy: winY + winH * 0.28 - 1.4, r: 4.4, fill: sky[0] })); }
    else { var sp = clamp((hr - 6) / 12.5, 0, 1); cel.appendChild(s('circle', { cx: winX + winW * (0.12 + sp * 0.76), cy: winY + winH * (0.72 - Math.sin(sp * Math.PI) * 0.55), r: 5, fill: dusk ? '#FFD9A0' : '#FFF6D0' })); cel.appendChild(s('path', { class: 'xc-wn-cloud', d: 'M0 0h14a3.5 3.5 0 0 0 0-7 5 5 0 0 0-9-1.5A3.8 3.8 0 0 0 0 0z', fill: '#FFFFFF', opacity: 0.86, transform: 'translate(' + (winX + 4) + ' ' + (winY + winH * 0.5) + ')' })); }
    cel.appendChild(s('path', { d: 'M' + winX + ' ' + (winY + winH) + 'v-9l8-6 7 5 9-8 10 7 8-4 ' + (winW - 42) + ' 6v9z', fill: night ? '#1B2148' : mix(sky[1], '#5C7A6A', 0.6) }));
    a(cel, s('path', { d: 'M' + (winX + winW / 2) + ' ' + winY + 'v' + winH + 'M' + winX + ' ' + (winY + winH / 2) + 'h' + winW, stroke: '#FFFFFF', 'stroke-width': 2 }));
    a(s('path', { d: 'M' + (winX - 7) + ' ' + (winY - 6) + 'h9v' + (winH + 4) + 'q-7-4-9-14z', fill: acc, opacity: 0.92 }), s('path', { d: 'M' + (winX + winW + 7) + ' ' + (winY - 6) + 'h-9v' + (winH + 4) + 'q7-4 9-14z', fill: acc, opacity: 0.92 }), s('rect', { x: winX - 9, y: winY - 8, width: winW + 18, height: 3, rx: 1.5, fill: '#8A6A4A' }));
    a(s('rect', { x: winX - 5, y: winY + winH + 3, width: winW + 10, height: 3.5, rx: 1, fill: '#FFFFFF' }));
    // 牆上的畫／掛鐘
    var ax = bedX + bedW * 0.5, ay = Math.max(9, fy - 74);
    if (art === 0) a(s('rect', { x: ax - 11, y: ay, width: 22, height: 17, rx: 1.5, fill: '#FFFFFF', stroke: '#8A6A4A', 'stroke-width': 1.2 }), s('path', { d: 'M' + (ax - 8) + ' ' + (ay + 13) + 'l5-6 4 4 3-3 4 5z', fill: acc }));
    else if (art === 1) a(s('circle', { cx: ax, cy: ay + 9, r: 9, fill: '#FFFFFF', stroke: '#8A6A4A', 'stroke-width': 1.3 }), s('path', { d: 'M' + ax + ' ' + (ay + 9) + 'v-5.5M' + ax + ' ' + (ay + 9) + 'l4 2', stroke: '#5A4126', 'stroke-width': 1.1, 'stroke-linecap': 'round' }));
    else a(s('path', { d: 'M' + (ax - 14) + ' ' + ay + 'h28', stroke: '#8A6A4A', 'stroke-width': 0.8 }), [0, 1, 2, 3].map(function (i) { return s('path', { d: 'M' + (ax - 12 + i * 7) + ' ' + ay + 'l3 5 3-5z', fill: ['#F2A7B5', '#8FB8E8', '#F3CF7A', '#A8D8B9'][i] }); }));
    if (tall) a(s('rect', { x: deskX - 2, y: fy - 72, width: deskW + 2, height: 3, rx: 1, fill: '#8A6A4A' }), [0, 1, 2, 3, 4, 5].map(function (i) { return s('rect', { x: deskX + 2 + i * 6, y: fy - 72 - 12 - (i % 3) * 2, width: 4.5, height: 12 + (i % 3) * 2, rx: 0.6, fill: ['#E58F8F', '#8FB8E8', '#F3CF7A', '#A8D8B9', '#C9A8E8', '#F2B880'][i] }); }));
    // 地毯
    a(s('ellipse', { cx: (bedX + bedW + deskX) / 2, cy: fy + (H - fy) * 0.55, rx: Math.max(26, (deskX - bedX - bedW) * 0.42), ry: Math.max(7, (H - fy) * 0.24), fill: acc, opacity: 0.55 }), s('ellipse', { cx: (bedX + bedW + deskX) / 2, cy: fy + (H - fy) * 0.55, rx: Math.max(20, (deskX - bedX - bedW) * 0.33), ry: Math.max(5, (H - fy) * 0.17), fill: 'none', stroke: '#FFFFFF', 'stroke-width': 0.8, opacity: 0.6 }));
    // 床
    a(s('rect', { x: bedX, y: fy - 30, width: 5, height: 34, rx: 2, fill: '#8A6A4A' }), s('rect', { x: bedX + 3, y: fy - 14, width: bedW - 3, height: 15, rx: 3, fill: '#F7F1E8' }), s('rect', { x: bedX + 3, y: fy - 2, width: bedW - 3, height: 6, rx: 2, fill: '#8A6A4A' }));
    a(s('rect', { x: bedX + 6, y: fy - 20, width: 17, height: 8, rx: 3.5, fill: '#FFFFFF', stroke: '#E4DACB', 'stroke-width': 0.6 }));
    var bedG = s('g');
    if (act === 'sleep') {   // 睡覺：頭在枕頭上，棉被隨呼吸起伏
      var hx = bedX + 15, hy = fy - 21;
      bedG.appendChild(s('circle', { cx: hx, cy: hy, r: 6.5, fill: '#F8DEC9' }));
      bedG.appendChild(s('path', { d: 'M' + (hx - 7) + ' ' + (hy + 1) + 'q-1-9 7-9t7 8q-4-4-8-2.5t-6 3.5z', fill: hairOf(c) }));
      bedG.appendChild(s('path', { d: 'M' + (hx - 3) + ' ' + (hy + 1.5) + 'q1.3 1 2.6 0M' + (hx + 1.5) + ' ' + (hy + 1.5) + 'q1.3 1 2.6 0', stroke: '#3A2E3F', 'stroke-width': 0.7, fill: 'none', 'stroke-linecap': 'round' }));
      bedG.appendChild(s('path', { class: 'xc-wn-breath', d: 'M' + (bedX + 20) + ' ' + (fy - 12) + 'q' + (bedW * 0.3) + ' -11 ' + (bedW - 22) + ' -2v13h-' + (bedW - 22) + 'z', fill: blanket }));
      bedG.appendChild(s('text', { class: 'xc-wn-zz', x: hx + 8, y: hy - 9, 'font-size': 7, 'font-weight': 800, fill: night ? '#DDE4FF' : '#7A88B5' }, 'z'));
      bedG.appendChild(s('text', { class: 'xc-wn-zz z2', x: hx + 14, y: hy - 15, 'font-size': 9, 'font-weight': 800, fill: night ? '#DDE4FF' : '#7A88B5' }, 'Z'));
    } else bedG.appendChild(s('path', { d: 'M' + (bedX + 26) + ' ' + (fy - 14) + 'h' + (bedW - 28) + 'q2 0 2 2v11h-' + (bedW - 26) + 'z', fill: blanket }));
    a(bedG);
    // 沙發
    a(s('rect', { x: sofaX, y: fy - 22, width: 34, height: 16, rx: 5, fill: mix(acc, '#5A4A6A', 0.3) }), s('rect', { x: sofaX - 3, y: fy - 13, width: 40, height: 13, rx: 4, fill: mix(acc, '#5A4A6A', 0.18) }), s('rect', { x: sofaX, y: fy - 1, width: 3, height: 4, fill: '#6B5238' }), s('rect', { x: sofaX + 31, y: fy - 1, width: 3, height: 4, fill: '#6B5238' }));
    // 書桌、椅子、檯燈
    a(s('rect', { x: deskX, y: fy - 28, width: deskW, height: 3.5, rx: 1, fill: '#9B7650' }), s('rect', { x: deskX + 2, y: fy - 25, width: 2.5, height: 28, fill: '#8A6A4A' }), s('rect', { x: deskX + deskW - 4.5, y: fy - 25, width: 2.5, height: 28, fill: '#8A6A4A' }), s('rect', { x: deskX + deskW * 0.5, y: fy - 24.5, width: deskW * 0.42, height: 9, rx: 1, fill: '#A98560' }));
    a(s('rect', { x: deskX + 6, y: fy - 37, width: 14, height: 9, rx: 1, fill: '#3A4252' }), s('rect', { x: deskX + 7, y: fy - 36, width: 12, height: 7, rx: 0.5, fill: act === 'desk' ? '#BFE3FF' : '#5A6478' }), s('rect', { x: deskX + 4, y: fy - 28.8, width: 18, height: 1.2, rx: 0.6, fill: '#5A6478' }));
    var lx = deskX + deskW - 9;
    a(s('path', { d: 'M' + lx + ' ' + (fy - 28) + 'v-11l-6-5', stroke: '#5A6478', 'stroke-width': 1.3, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }), s('path', { d: 'M' + (lx - 10) + ' ' + (fy - 41) + 'l4-5 5 3-2 4z', fill: lampOn ? '#FFE9A8' : '#C9CED8' }), s('rect', { x: lx - 3, y: fy - 29.5, width: 6, height: 1.8, rx: 0.9, fill: '#5A6478' }));
    a(s('rect', { x: deskX - 9, y: fy - 16, width: 13, height: 3, rx: 1.5, fill: '#6B5238' }), s('rect', { x: deskX - 9, y: fy - 30, width: 3, height: 16, rx: 1.5, fill: '#6B5238' }), s('rect', { x: deskX - 8, y: fy - 13, width: 2, height: 15, fill: '#6B5238' }), s('rect', { x: deskX + 1, y: fy - 13, width: 2, height: 15, fill: '#6B5238' }));
    // 植物
    var px = W - 9, py = fy + 2;
    if (deskX - (sofaX + 40) > 16) px = sofaX + 40 + (deskX - 9 - sofaX - 40) / 2;
    a(s('path', { d: 'M' + (px - 5) + ' ' + (py - 9) + 'h10l-1.5 9h-7z', fill: '#D98B6A' }));
    if (plant === 0) a(s('path', { d: 'M' + px + ' ' + (py - 9) + 'q-9-6-7-16 7 4 7 16zM' + px + ' ' + (py - 9) + 'q9-7 6-18-6 6-6 18zM' + px + ' ' + (py - 9) + 'q-1-12 1-20 3 9-1 20z', fill: '#5FA777' }));
    else if (plant === 1) a(s('rect', { x: px - 3, y: py - 24, width: 6, height: 15, rx: 3, fill: '#6DB58A' }), s('path', { d: 'M' + (px - 3) + ' ' + (py - 15) + 'h-3v-5M' + (px + 3) + ' ' + (py - 18) + 'h3v-4', stroke: '#6DB58A', 'stroke-width': 2.4, fill: 'none', 'stroke-linecap': 'round' }));
    else a([[-5, -17, 4], [0, -21, 5], [5, -16, 4], [-2, -13, 4], [3, -12, 3.5]].map(function (p) { return s('circle', { cx: px + p[0], cy: py + p[1], r: p[2], fill: '#5FA777' }); }));
    var spots = { desk: [deskX - 13.5, fy - 36], read: [sofaX + 6, fy - 37.5], window: [winX + winW / 2 - 11, fy - 32.5], door: [W + 6, fy - 32.5], mid: [(bedX + bedW + deskX) / 2 - 11, fy - 31] };
    var person = s('g', { class: 'xc-wn-who' });
    a(person);
    // 光線：晚上整間暗下來，檯燈亮一圈
    var dark = act === 'away' ? (night ? 0.5 : dusk ? 0.34 : 0.16) : act === 'sleep' ? (night ? 0.58 : 0.2) : night ? 0.3 : dusk ? 0.12 : 0;
    if (dark) a(s('rect', { width: W, height: H, fill: '#141A40', opacity: dark, 'pointer-events': 'none' }));
    if (lampOn && act !== 'sleep') a(s('circle', { cx: lx - 6, cy: fy - 36, r: 34, fill: 'url(#xcGlow' + uid + ')', 'pointer-events': 'none' }));
    if (act === 'sleep' && night) a(s('path', { d: 'M' + winX + ' ' + (winY + winH) + 'l-16 ' + (H - winY - winH) + 'h' + (winW + 30) + 'l-14-' + (H - winY - winH) + 'z', fill: '#BFD0FF', opacity: 0.1 }));
    var svg = s('svg', { class: 'xc-wn-svg', viewBox: '0 0 ' + W.toFixed(1) + ' ' + H.toFixed(1), preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true' },
      s('defs',
        s('linearGradient', { id: 'xcSky' + uid, x1: 0, y1: 0, x2: 0, y2: 1 }, s('stop', { offset: 0, 'stop-color': sky[0] }), s('stop', { offset: 1, 'stop-color': sky[1] })),
        s('radialGradient', { id: 'xcGlow' + uid }, s('stop', { offset: 0, 'stop-color': '#FFE9A8', 'stop-opacity': 0.6 }), s('stop', { offset: 1, 'stop-color': '#FFE9A8', 'stop-opacity': 0 })),
        s('pattern', { id: 'xcDot' + uid, width: 12, height: 12, patternUnits: 'userSpaceOnUse' }, s('circle', { cx: 3, cy: 3, r: 1.2, fill: wall2, opacity: 0.8 }), s('circle', { cx: 9, cy: 9, r: 1.2, fill: wall2, opacity: 0.8 })),
        s('clipPath', { id: 'xcWin' + uid }, s('rect', { x: winX, y: winY, width: winW, height: winH, rx: 1.5 }))), g);
    return { svg: svg, spots: spots, person: person };
  }
  function putWho(st, R, where, walking) {
    var g = R.person, c = st.c, L = lookGet(c.id), pose = walking ? 'stand' : where === 'desk' || where === 'read' ? 'sit' : where === 'window' ? 'back' : 'stand';
    X.clear(g);
    var fig = chibi({ hair: hairOf(c), look: L, pose: pose, eyes: where === 'read' && !walking ? 'happy' : 'open' });
    fig.setAttribute('class', 'xc-chibi' + (walking ? ' xc-wn-walk' : ' xc-wn-idle'));
    g.appendChild(fig);
    if (where === 'read' && !walking) g.appendChild(s('path', { d: 'M19 58l11 3 11-3v9l-11 3-11-3z', fill: '#FFFFFF', stroke: '#C9A8E8', 'stroke-width': 1.2 }));
  }
  function whoAt(R, p) { R.person.style.transform = 'translate(' + p[0].toFixed(1) + 'px,' + p[1].toFixed(1) + 'px) scale(0.38)'; }
  var WN_UID = 0;
  function drawWindow(st, from) {
    var ctx = st.ctx, c = st.c, el = st.el, now = Date.now(), d = new Date(now), hr = d.getHours() + d.getMinutes() / 60, act = windowAct(st, now);
    var asp = clamp(ctx.w / Math.max(1, ctx.h), 0.4, 2.6), W = asp >= 1 ? Math.max(150, 104 * asp) : 150, H = W / asp;
    var R = roomSvg(st, W, H, act.where, hr);
    X.clear(el);
    var has = act.where !== 'sleep' && act.where !== 'away', target = R.spots[act.where] || R.spots.mid;
    if (has) {
      if (from && ctx.mode === 'live' && !X.reduced()) {   // 換了一件事做：先走過去
        putWho(st, R, act.where, true); whoAt(R, R.spots[from] || R.spots.door);
        R.person.style.transition = 'transform 1.8s linear';
        requestAnimationFrame(function () { requestAnimationFrame(function () { whoAt(R, [target[0], R.spots.mid[1]]); }); });
        st.later(function () { st.walking = false; drawWindow(st, null); }, 1900); st.walking = true;
      } else { putWho(st, R, act.where, false); whoAt(R, target); }
    }
    var cap = c.name + ' ' + (WIN_TXT[act.where] || '') + (act.text && ctx.w >= 200 ? ' · ' + clip(act.text, 14) : '');
    var root = X.hot(h('div.xc-fill.xc-wn', { role: 'button', tabindex: '0', 'aria-label': cap, onClick: function () { if (st.R && st.R.person.firstChild) { var f = st.R.person.firstChild; f.classList.remove('xc-wn-hop'); void f.getBoundingClientRect(); f.classList.add('xc-wn-hop'); } st.ctx.toast(cap); } },
      R.svg, h('i.xc-wn-glass'), h('i.xc-wn-frame'),
      h('div.xc-wn-cap', st.swap(18), h('span.xc-el', cap), c.demo ? h('em', '示範') : act.sim ? h('em', '模擬') : null)));
    add(el, root);
    st.R = R; st.where = act.where; st.sig = act.where + '|' + act.text + '|' + Math.floor(now / 6e5) + '|' + lookGet(c.id).k;
  }
  function loadWindow(st) {
    st.load('inner', '/api/characters/' + enc(st.c.id) + '/inner', 55000);
    st.load('home', '/api/characters/' + enc(st.c.id) + '/home', 180000);
  }
  X.reg('charwindow', {
    name: '角色觀察窗', cat: 'char', size: 'L', desc: '從窗外看 TA 的小房間，現在在做什麼', mat: 'none', cfg: { cid: '' },
    mount: kit({
      init: function (st) { st.uid = 'w' + (++WN_UID); st.onLook = function () { if (st.alive && !st.walking) st.draw(); }; window.addEventListener('csx:look', st.onLook); },
      char: function (st) { st.where = null; loadWindow(st); },
      draw: function (st) { if (st.walking) return; var a = windowAct(st, Date.now()); drawWindow(st, st.where && st.where !== a.where && st.where !== 'sleep' ? (st.where === 'away' ? 'door' : st.where) : null); },
      tick: function (st, now) {
        if (st.walking || st.paused) return;
        if (Math.floor(now / 1000) % 120 === 0) loadWindow(st);
        var a = windowAct(st, now), sig = a.where + '|' + a.text + '|' + Math.floor(now / 6e5) + '|' + lookGet(st.c.id).k;
        if (sig !== st.sig) { st.draw(); return; }
        // 待機：在窗邊的時候偶爾走兩步再回來
        if (st.where === 'window' && !X.reduced() && Math.floor(now / 1000) % 23 === 0 && st.R) {
          var R = st.R, home = R.spots.window, to = [home[0] + (Math.random() < 0.5 ? -1 : 1) * (10 + Math.random() * 14), R.spots.mid[1]];
          st.walking = true; putWho(st, R, 'window', true); R.person.style.transition = 'transform 1.4s linear'; whoAt(R, to);
          st.later(function () { whoAt(R, [home[0], R.spots.mid[1]]); }, 2600);
          st.later(function () { st.walking = false; if (st.R === R) { R.person.style.transition = 'none'; putWho(st, R, 'window', false); whoAt(R, home); } }, 4100);
        }
      },
      kill: function (st) { window.removeEventListener('csx:look', st.onLook); }
    })
  });
  CSS.push(
    '.xc-wn{cursor:pointer;background:#2A2440}.xc-wn-svg{position:absolute;inset:0;width:100%;height:100%;display:block}',
    '.xc-wn-who{transition:none}.xc-wn-idle{animation:xcBob 3.4s ease-in-out infinite}.xc-wn-walk{transform-box:fill-box;transform-origin:50% 100%;animation:xcWalk .42s ease-in-out infinite}',
    '@keyframes xcWalk{0%,100%{transform:translateY(0) rotate(-3deg)}50%{transform:translateY(-3px) rotate(3deg)}}',
    '.xc-wn-hop{animation:xcHop .5s ease-out!important}@keyframes xcHop{0%,100%{transform:translateY(0)}40%{transform:translateY(-9px)}70%{transform:translateY(-2px)}}',
    '.xc-wn-breath{transform-box:fill-box;transform-origin:50% 100%;animation:xcBreath 4s ease-in-out infinite}@keyframes xcBreath{0%,100%{transform:scaleY(1)}50%{transform:scaleY(1.09)}}',
    '.xc-wn-zz{animation:xcZz 3s ease-in-out infinite;opacity:0}.xc-wn-zz.z2{animation-delay:1s}@keyframes xcZz{0%{opacity:0;transform:translate(0,2px)}30%{opacity:.9}100%{opacity:0;transform:translate(3px,-7px)}}',
    '.xc-wn-star{animation:xcTw 3s ease-in-out infinite}@keyframes xcTw{0%,100%{opacity:1}50%{opacity:.25}}',
    '.xc-wn-cloud{animation:xcCloud 46s linear infinite}@keyframes xcCloud{0%{translate:-16px 0}100%{translate:58px 0}}',
    '.xc-wn-glass{position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:linear-gradient(115deg,rgba(255,255,255,.2) 0,rgba(255,255,255,.05) 18%,transparent 19%,transparent 46%,rgba(255,255,255,.07) 47%,rgba(255,255,255,.02) 58%,transparent 59%)}',
    '.xc-wn-frame{position:absolute;inset:0;border-radius:inherit;pointer-events:none;box-shadow:inset 0 0 0 5px #F4EFE6,inset 0 0 0 6.5px rgba(120,100,80,.5),inset 0 0 18px 6px rgba(20,16,40,.3)}',
    '.xc-wn-cap{position:absolute;left:12px;bottom:12px;max-width:calc(100% - 24px);display:flex;align-items:center;gap:6px;padding:3px 9px 3px 3px;border-radius:13px;font-size:10.5px;font-weight:800;color:#fff;background:rgba(24,18,44,.62);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);box-shadow:inset 0 0 0 1px rgba(255,255,255,.2)}',
    '.xc-wn-cap em{flex:none;font-style:normal;font-size:9px;padding:0 5px;border-radius:6px;background:rgba(255,255,255,.2)}'
  );

  // ════════════════════════ 11. 多角色合照 groupphoto ════════════════════════
  var GP_BG = [['sakura', '櫻花'], ['night', '夜景'], ['sea', '海邊'], ['class', '教室'], ['cafe', '咖啡廳'], ['grad', '漸層']];
  var GP_FRAME = [['pola', '拍立得'], ['film', '膠捲'], ['none', '無框']];
  function gpBg(kind, col, seed) {
    var r = rnd(seed), g = [], i;
    function a() { for (var j = 0; j < arguments.length; j++) g.push(arguments[j]); }
    function grad(id, c1, c2) { return s('linearGradient', { id: id, x1: 0, y1: 0, x2: 0, y2: 1 }, s('stop', { offset: 0, 'stop-color': c1 }), s('stop', { offset: 1, 'stop-color': c2 })); }
    var id = 'xcGp' + seed, defs = s('defs');
    if (kind === 'night') {
      defs.appendChild(grad(id, '#0E1436', '#3A3270'));
      a(s('rect', { width: 100, height: 100, fill: 'url(#' + id + ')' }), s('circle', { cx: 76, cy: 20, r: 8, fill: '#FFF3C4' }), s('circle', { cx: 79.5, cy: 17.5, r: 7, fill: '#141A40' }));
      for (i = 0; i < 26; i++) a(s('circle', { cx: r() * 100, cy: r() * 50, r: 0.3 + r() * 0.5, fill: '#FFF8D8', opacity: 0.5 + r() * 0.5 }));
      for (i = 0; i < 9; i++) { var bw = 8 + r() * 8, bh = 14 + r() * 26, bx = i * 11.5 - 2; a(s('rect', { x: bx, y: 78 - bh, width: bw, height: bh + 24, fill: i % 2 ? '#1B2148' : '#232A5A' })); for (var k = 0; k < 5; k++) if (r() < 0.6) a(s('rect', { x: bx + 1.5 + (k % 2) * (bw / 2 - 0.5), y: 80 - bh + Math.floor(k / 2) * 6 + 2, width: 1.8, height: 2.2, fill: '#FFE08A', opacity: 0.85 })); }
      a(s('rect', { y: 86, width: 100, height: 14, fill: '#141833' }), s('path', { d: 'M0 86h100', stroke: '#6A70A8', 'stroke-width': 0.8 }));
    } else if (kind === 'sea') {
      defs.appendChild(grad(id, '#8FD3FF', '#E8F7FF'));
      a(s('rect', { width: 100, height: 100, fill: 'url(#' + id + ')' }), s('circle', { cx: 22, cy: 20, r: 8, fill: '#FFF6C8' }), s('path', { d: 'M56 22h18a4 4 0 0 0 0-8 6 6 0 0 0-11-2 4.5 4.5 0 0 0-7 10z', fill: '#fff', opacity: 0.9 }));
      a(s('rect', { y: 48, width: 100, height: 26, fill: '#4FB3E8' }), s('path', { d: 'M0 56q12.5-4 25 0t25 0 25 0 25 0M0 64q12.5-4 25 0t25 0 25 0 25 0', stroke: '#BFE9FF', 'stroke-width': 1, fill: 'none', opacity: 0.8 }));
      a(s('path', { d: 'M0 72q25-6 50-1t50-2v31H0z', fill: '#F6E2B0' }), s('path', { d: 'M82 96V62', stroke: '#8A6A4A', 'stroke-width': 1.2 }), s('path', { d: 'M66 64q16-16 32 0z', fill: '#FF8A8A' }), s('path', { d: 'M74 64q8-12 8-14 0 2 8 14z', fill: '#fff' }));
    } else if (kind === 'class') {
      a(s('rect', { width: 100, height: 100, fill: '#F3E9D6' }), s('rect', { x: 14, y: 16, width: 52, height: 30, rx: 1, fill: '#3E6B57', stroke: '#8A6A4A', 'stroke-width': 2 }), s('path', { d: 'M20 26h22M20 32h30M20 38h16', stroke: '#DDEBE2', 'stroke-width': 1, opacity: 0.7, 'stroke-linecap': 'round' }), s('rect', { x: 15, y: 46, width: 50, height: 2, fill: '#C9B48E' }));
      a(s('rect', { x: 74, y: 14, width: 20, height: 34, fill: '#BFE3FF', stroke: '#fff', 'stroke-width': 2 }), s('path', { d: 'M84 14v34M74 31h20', stroke: '#fff', 'stroke-width': 1.5 }), s('rect', { y: 66, width: 100, height: 34, fill: '#D9BE94' }), s('path', { d: 'M0 66h100', stroke: '#B89A6E', 'stroke-width': 1 }));
      for (i = 0; i < 4; i++) a(s('rect', { x: 4 + i * 25, y: 76, width: 18, height: 3, rx: 1, fill: '#A98560' }), s('path', { d: 'M' + (6 + i * 25) + ' 79v16M' + (20 + i * 25) + ' 79v16', stroke: '#8A6A4A', 'stroke-width': 1.2 }));
    } else if (kind === 'cafe') {
      a(s('rect', { width: 100, height: 100, fill: '#E9D3B4' }), s('rect', { y: 0, width: 100, height: 12, fill: '#6B4A32' }), s('rect', { x: 10, y: 20, width: 36, height: 30, rx: 2, fill: '#CFEAF2', stroke: '#6B4A32', 'stroke-width': 2 }), s('path', { d: 'M6 20h44l-4-8H10z', fill: '#C8473F' }), s('path', { d: 'M17 12v8M28 12v8M39 12v8', stroke: '#F4EFE6', 'stroke-width': 4 }));
      [62, 76, 90].forEach(function (x, j) { a(s('path', { d: 'M' + x + ' 12v' + (10 + j * 3), stroke: '#4A3424', 'stroke-width': 0.7 }), s('path', { d: 'M' + (x - 4) + ' ' + (26 + j * 3) + 'q4-7 8 0z', fill: '#FFD98A' }), s('circle', { cx: x, cy: 27 + j * 3, r: 7, fill: '#FFE9A8', opacity: 0.25 })); });
      a(s('rect', { x: 58, y: 44, width: 36, height: 5, rx: 1, fill: '#8A5A3C' }), s('path', { d: 'M64 44v-5h6v5M76 44v-7h5v7', stroke: '#fff', 'stroke-width': 1.4, fill: '#fff' }), s('rect', { y: 68, width: 100, height: 32, fill: '#8A5A3C' }), s('rect', { y: 68, width: 100, height: 3, fill: '#6B4A32' }));
      for (i = 0; i < 10; i++) a(s('rect', { x: i * 10, y: 71, width: 10, height: 29, fill: i % 2 ? '#94633F' : '#8A5A3C' }));
    } else if (kind === 'grad') {
      defs.appendChild(grad(id, mix(col, '#FFFFFF', 0.35), mix(col, '#2A1E5C', 0.5)));
      a(s('rect', { width: 100, height: 100, fill: 'url(#' + id + ')' }));
      for (i = 0; i < 5; i++) a(s('circle', { cx: r() * 100, cy: r() * 100, r: 12 + r() * 22, fill: i % 2 ? '#FFFFFF' : mix(col, '#FF9FBA', 0.5), opacity: 0.14 }));
    } else {   // 櫻花
      defs.appendChild(grad(id, '#FFDDE8', '#FFF4EE'));
      a(s('rect', { width: 100, height: 100, fill: 'url(#' + id + ')' }), s('path', { d: 'M0 78q30-8 55-3t45-4v29H0z', fill: '#BFE3B0' }), s('path', { d: 'M14 100q4-30 0-52M15 62q10-8 22-10M14 54q-6-6-12-7', stroke: '#7A5A48', 'stroke-width': 3.2, fill: 'none', 'stroke-linecap': 'round' }));
      for (i = 0; i < 26; i++) a(s('circle', { cx: r() * 52 - 4, cy: 10 + r() * 42, r: 5 + r() * 6, fill: ['#FFB7CD', '#FFC9DA', '#FF9FBE', '#FFD7E4'][i % 4], opacity: 0.92 }));
      for (i = 0; i < 16; i++) a(s('ellipse', { cx: 30 + r() * 70, cy: r() * 96, rx: 1.6, ry: 0.9, fill: '#FF9FBE', opacity: 0.8, transform: 'rotate(' + Math.floor(r() * 180) + ' ' + (30 + r() * 70).toFixed(1) + ' 50)' }));
    }
    return s('svg', { class: 'xc-gp-bg', viewBox: '0 0 100 100', preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true' }, defs, g);
  }
  function gpPeople(st) {
    var list = st.list || [], byId = {}, ppl = arr(st.ctx.cfg.people).map(obj).filter(function (p) { return typeof p.id === 'string'; });
    list.forEach(function (c) { byId[c.id] = c; });
    if (!ppl.length && !st.ctx.cfg.touched) {
      var n = Math.min(3, list.length);
      ppl = list.slice(0, n).map(function (c, i) { return { id: c.id, x: n === 1 ? 50 : 22 + i * (56 / (n - 1 || 1)), y: i % 2 ? 54 : 62, s: 1, k: 0 }; });
    }
    return ppl.filter(function (p) { return byId[p.id]; }).slice(0, 6).map(function (p) { return { id: p.id, c: byId[p.id], x: clamp(p.x, 4, 96), y: clamp(p.y, 6, 94), s: clamp(Math.round(+p.s || 0), 0, 2), k: p.k ? 1 : 0 }; });
  }
  function gpSpot(ppl) {       // 新加入的人站到離大家最遠的空位
    var best = [50, 58], bd = -1;
    [[22, 62], [50, 54], [78, 62], [36, 34], [64, 34], [50, 76], [14, 40], [86, 40]].forEach(function (q) {
      var d = 1e9; ppl.forEach(function (p) { d = Math.min(d, Math.abs(p.x - q[0]) + Math.abs(p.y - q[1])); });
      if (d > bd) { bd = d; best = q; }
    });
    return best;
  }
  function gpSave(st, ppl, more) {
    st.ctx.set(Object.assign({ people: ppl.map(function (p) { return { id: p.id, x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10, s: p.s, k: p.k }; }), touched: true }, more || {}));
  }
  function drawGroup(st) {
    var ctx = st.ctx, el = st.el, cfg = ctx.cfg, w = ctx.w, hh = ctx.h, canEdit = ctx.mode === 'live' && w >= 240 && hh >= 240, edit = st.edit && canEdit;
    var frame = GP_FRAME.some(function (f) { return f[0] === cfg.frame; }) ? cfg.frame : 'pola', bg = GP_BG.some(function (b) { return b[0] === cfg.bg; }) ? cfg.bg : 'sakura';
    var ppl = gpPeople(st), d = X.parseDay(cfg.date), date = d ? d.getFullYear() + '.' + p2(d.getMonth() + 1) + '.' + p2(d.getDate()) : '', title = str(cfg.title, 40).trim();
    if (frame !== 'none' && Math.min(w, hh) < 130) frame = 'none';
    X.clear(el);
    var pw = w - (frame === 'pola' ? 16 : frame === 'film' ? 12 : 0), ph = hh - (frame === 'pola' ? 8 + (hh >= 200 ? 34 : 24) : frame === 'film' ? 34 : 0), base = clamp(Math.min(pw, ph) * 0.3, 26, 110);
    var photo = h('div.xc-gp-photo', gpBg(bg, ctx.color, hash(ctx.id + bg) % 9973));
    ppl.forEach(function (p, i) {
      var size = Math.round(base * [0.72, 1, 1.32][p.s]);
      var fig = h('div.xc-gp-p' + (p.k ? '.bust' : '') + (edit && st.sel === p.id ? '.sel' : ''), { style: { left: p.x + '%', top: p.y + '%', width: size + 'px', zIndex: String(2 + i) } },
        h('div.xc-gp-in', p.k ? h('i.xc-gp-body', { style: { background: 'linear-gradient(160deg,' + mix(p.c.color, '#FFFFFF', 0.2) + ',' + mix(p.c.color, '#000000', 0.2) + ')' } }) : null, X.avatar(p.c, p.k ? Math.round(size * 0.62) : size)),
        cfg.names !== false && size >= 34 ? h('span.xc-gp-nm.xc-el', p.c.name) : null);
      if (edit) {
        X.hot(fig); fig.style.touchAction = 'none';
        var sx, sy, ox, oy, moved, pid = null;
        fig.addEventListener('pointerdown', function (e) { stop(e); pid = e.pointerId; try { fig.setPointerCapture(pid); } catch (er) { /* 略過 */ } sx = e.clientX; sy = e.clientY; ox = p.x; oy = p.y; moved = false; });
        fig.addEventListener('pointermove', function (e) {
          if (pid !== e.pointerId) return;
          var dx = e.clientX - sx, dy = e.clientY - sy, rc = photo.getBoundingClientRect();
          if (!moved && Math.abs(dx) + Math.abs(dy) < 5) return;
          moved = true; p.x = clamp(ox + dx / rc.width * 100, 4, 96); p.y = clamp(oy + dy / rc.height * 100, 6, 94);
          fig.style.left = p.x + '%'; fig.style.top = p.y + '%';
        });
        var up = function (e) { if (pid !== e.pointerId) return; pid = null; if (moved) { st.sel = p.id; gpSave(st, ppl); } else { st.sel = st.sel === p.id ? null : p.id; st.draw(); } };
        fig.addEventListener('pointerup', up); fig.addEventListener('pointercancel', function () { pid = null; });
      }
      add(photo, fig);
    });
    if (!ppl.length) add(photo, h('div.xc-gp-none', ic('people', 22), h('span', canEdit ? '點右上角「佈置」，挑人來拍合照' : '還沒有人入鏡')));
    var cap = title || date ? h('div.xc-gp-cap', title ? h('b.xc-el', title) : null, date ? h('span.csx-num', date) : null) : null;
    var root = h('div.xc-fill.xc-gp.f-' + frame + (edit ? '.edit' : ''), photo, frame === 'none' ? cap : h('div.xc-gp-foot', cap || h('div.xc-gp-cap', h('b.xc-el', ' '))));
    if (frame === 'film') add(root, h('i.xc-gp-holes.t'), h('i.xc-gp-holes.b'));
    add(el, root);
    if (ppl.some(function (p) { return p.c.demo; })) add(el, h('span.xc-tag.dk', { style: { left: '10px', right: 'auto', top: frame === 'film' ? '18px' : '10px' } }, '示範'));
    if (ctx.mode === 'live' && !edit) add(el, h('button.xc-gp-edit', { type: 'button', 'aria-label': '佈置合照', onClick: function (e) { stop(e); if (!canEdit) { ctx.toast('把組件拉大一點（至少中型的正方形）再佈置'); return; } st.edit = true; st.panel = ''; st.sel = null; st.draw(); } }, ic('edit', 14)));
    if (!edit) return;
    // ── 佈置工具列 ──
    function cyc(list, cur) { var i = list.findIndex(function (x) { return x[0] === cur; }); return list[(i + 1) % list.length]; }
    var sel = ppl.filter(function (p) { return p.id === st.sel; })[0];
    var bar = h('div.xc-gp-bar');
    if (sel) add(bar,
      h('button.csx-chip', { type: 'button', onClick: function (e) { stop(e); sel.s = (sel.s + 1) % 3; gpSave(st, ppl); } }, ic('size', 13), '大小'),
      h('button.csx-chip', { type: 'button', onClick: function (e) { stop(e); var i = ppl.indexOf(sel); ppl.splice(i, 1); if (i === ppl.length) ppl.unshift(sel); else ppl.push(sel); gpSave(st, ppl); } }, ic('layers', 13), '前後'),
      h('button.csx-chip', { type: 'button', onClick: function (e) { stop(e); sel.k = sel.k ? 0 : 1; gpSave(st, ppl); } }, ic('people', 13), sel.k ? '圓貼紙' : '立牌'),
      h('button.csx-chip', { type: 'button', 'aria-label': '移出合照', onClick: function (e) { stop(e); ppl.splice(ppl.indexOf(sel), 1); st.sel = null; gpSave(st, ppl); } }, ic('close', 13)));
    else add(bar,
      h('button.csx-chip' + (st.panel === 'who' ? '.on' : ''), { type: 'button', onClick: function (e) { stop(e); st.panel = st.panel === 'who' ? '' : 'who'; st.draw(); } }, ic('people', 13), '人物'),
      h('button.csx-chip', { type: 'button', onClick: function (e) { stop(e); var n = cyc(GP_BG, bg); ctx.toast('背景：' + n[1]); ctx.set({ bg: n[0] }); } }, ic('image', 13), '背景'),
      h('button.csx-chip', { type: 'button', onClick: function (e) { stop(e); var n = cyc(GP_FRAME, frame); ctx.toast('相框：' + n[1]); ctx.set({ frame: n[0] }); } }, ic('frame', 13), '相框'),
      h('button.csx-chip' + (st.panel === 'cap' ? '.on' : ''), { type: 'button', onClick: function (e) { stop(e); st.panel = st.panel === 'cap' ? '' : 'cap'; st.draw(); } }, ic('type', 13), '標題'));
    add(bar, h('button.csx-chip.on', { type: 'button', onClick: function (e) { stop(e); st.edit = false; st.sel = null; st.panel = ''; st.draw(); } }, ic('check', 13), '完成'));
    add(el, bar);
    if (st.panel === 'who' && !sel) {
      var pn = h('div.xc-gp-pn.csx-scroll');
      X.hot(pn); pn.style.touchAction = 'pan-y';
      (st.list || []).forEach(function (c) {
        var on = ppl.some(function (p) { return p.id === c.id; });
        add(pn, h('button.xc-gp-opt' + (on ? '.on' : ''), { type: 'button', 'aria-pressed': on ? 'true' : 'false', onClick: function (e) {
          stop(e);
          if (on) ppl = ppl.filter(function (p) { return p.id !== c.id; });
          else { if (ppl.length >= 6) { ctx.toast('一張合照最多 6 位'); return; } var spot = gpSpot(ppl); ppl = ppl.concat([{ id: c.id, x: spot[0], y: spot[1], s: 1, k: 0 }]); }
          gpSave(st, ppl);
        } }, X.avatar(c, 26), h('span.xc-el', c.name), h('i', on ? ic('check', 12, 2.6) : null)));
      });
      add(el, h('div.xc-gp-sheet', h('small', '挑最多 6 位入鏡（' + ppl.length + '／6）'), pn));
    } else if (st.panel === 'cap' && !sel) {
      var inp = h('input.csx-in', { type: 'text', maxLength: 24, placeholder: '寫一行標題', value: title, 'aria-label': '合照標題' });
      var commit = function () { var v = inp.value.trim().slice(0, 24); if (v !== title) ctx.set({ title: v }); };
      inp.addEventListener('change', commit); inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { inp.blur(); } });
      inp.addEventListener('pointerdown', stop); inp.addEventListener('click', stop);
      add(el, h('div.xc-gp-sheet', h('small', '手寫標題與日期'), inp, h('div.xc-gp-row',
        h('button.csx-chip' + (date ? '.on' : ''), { type: 'button', onClick: function (e) { stop(e); commit(); ctx.set({ date: date ? '' : X.dayKey() }); } }, date ? '日期：' + date : '加上今天的日期'),
        h('button.csx-chip' + (cfg.names !== false ? '.on' : ''), { type: 'button', onClick: function (e) { stop(e); commit(); ctx.set({ names: cfg.names === false }); } }, '名字標籤'))));
    }
  }
  X.reg('groupphoto', {
    name: '多角色合照', cat: 'char', size: 'L', desc: '自己排人物、背景與相框的合照', mat: 'none',
    cfg: { people: [], touched: false, bg: 'sakura', frame: 'pola', title: '', date: '', names: true },
    fields: [['title', 'text', '標題'], ['date', 'date', '日期'], ['bg', 'choice', '背景', 'xc_bg'], ['frame', 'choice', '相框', 'xc_frame'], ['names', 'bool', '顯示名字標籤']],
    opts: { xc_bg: GP_BG, xc_frame: GP_FRAME },
    mount: kit({ init: function (st) { st.edit = false; st.sel = null; st.panel = ''; }, draw: drawGroup })
  });
  CSS.push(
    '.xc-gp{display:flex;flex-direction:column}',
    '.xc-gp-photo{position:relative;flex:1;min-height:0;overflow:hidden;background:#DDD}.xc-gp-bg{position:absolute;inset:0;width:100%;height:100%;display:block}',
    '.xc-gp.f-pola{padding:8px 8px 0;background:linear-gradient(170deg,#FFFFFF,#F4EFE6);box-shadow:inset 0 0 0 1px rgba(120,100,80,.18)}.xc-gp.f-pola .xc-gp-photo{border-radius:3px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.08)}',
    '.xc-gp-foot{flex:none;display:flex;align-items:center;min-height:24px;padding:3px 4px 5px}',
    '.xc-gp-cap{flex:1;min-width:0;display:flex;align-items:baseline;justify-content:space-between;gap:8px}.xc-gp-cap b{font-family:' + HAND + ';font-size:14px;font-weight:700;color:#4A3B2A;white-space:pre}.xc-gp-cap span{flex:none;font-size:9.5px;letter-spacing:.08em;color:#A39681}',
    '.xc-gp.f-film{padding:17px 6px 0;background:#17151C}.xc-gp.f-film .xc-gp-photo{border-radius:2px}.xc-gp.f-film .xc-gp-foot{min-height:17px;padding:0 4px 1px}.xc-gp.f-film .xc-gp-cap b{font:700 9.5px/1.2 ui-monospace,Menlo,monospace;letter-spacing:.14em;color:#F0C46A}.xc-gp.f-film .xc-gp-cap span{color:#F0C46A;font-family:ui-monospace,Menlo,monospace}',
    '.xc-gp-holes{position:absolute;left:0;right:0;height:9px;background:repeating-linear-gradient(90deg,transparent 0 6px,#F4EFE6 6px 13px,transparent 13px 19px);opacity:.82;-webkit-mask:linear-gradient(#000,#000);border-radius:2px}.xc-gp-holes.t{top:4px}.xc-gp-holes.b{bottom:17px;display:none}',
    '.xc-gp.f-none .xc-gp-cap{position:absolute;left:10px;right:10px;bottom:9px;z-index:20;padding:3px 10px;border-radius:11px;background:rgba(20,16,36,.5)}.xc-gp.f-none .xc-gp-cap b{color:#fff;font-size:13px}.xc-gp.f-none .xc-gp-cap span{color:rgba(255,255,255,.8)}',
    '.xc-gp-p{position:absolute;display:flex;flex-direction:column;align-items:center;gap:2px;transform:translate(-50%,-50%);filter:drop-shadow(0 3px 4px rgba(20,10,30,.38))}',
    '.xc-gp-in{position:relative;display:flex;flex-direction:column;align-items:center;border-radius:50%;box-shadow:0 0 0 3px #fff}.xc-gp-in .csx-av{box-shadow:none}',
    '.xc-gp-p.bust .xc-gp-in{border-radius:0;box-shadow:none;padding-bottom:42%;width:100%;filter:drop-shadow(2px 0 0 #fff) drop-shadow(-2px 0 0 #fff) drop-shadow(0 2px 0 #fff) drop-shadow(0 -2px 0 #fff)}.xc-gp-body{position:absolute;left:8%;right:8%;bottom:0;height:52%;border-radius:46% 46% 10% 10%/70% 70% 10% 10%}.xc-gp-p.bust .csx-av{position:relative;z-index:1}',
    '.xc-gp-nm{max-width:160%;padding:0 6px;border-radius:7px;font-size:9.5px;font-weight:800;line-height:15px;color:#4A3B2A;background:rgba(255,255,255,.92)}',
    '.xc-gp.edit .xc-gp-p{cursor:grab}.xc-gp.edit .xc-gp-cap{visibility:hidden}.xc-gp-p.sel::before{content:"";position:absolute;inset:-5px;border-radius:14px;border:2px dashed #fff;box-shadow:0 0 0 1px rgba(20,16,36,.4)}',
    '.xc-gp-none{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;padding:12px;text-align:center;font-size:11px;font-weight:700;color:#4A3B2A;text-shadow:0 1px 0 rgba(255,255,255,.6)}',
    '.csx .xc-gp-edit{position:absolute;right:11px;top:11px;z-index:25;width:26px;height:26px;display:inline-flex;align-items:center;justify-content:center;border-radius:50%;color:#fff;background:rgba(20,16,36,.42);box-shadow:inset 0 0 0 1px rgba(255,255,255,.3)}.xc-gp.f-film~.xc-gp-edit{top:19px}',
    '.xc-gp-bar{position:absolute;left:6px;right:6px;bottom:6px;z-index:30;display:flex;gap:4px;justify-content:center;flex-wrap:nowrap;padding:5px;border-radius:17px;color:#F4F6FF;--ink:#F4F6FF;background:rgba(24,18,44,.8);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);box-shadow:inset 0 0 0 1px rgba(255,255,255,.16)}.csx .xc-gp-bar .csx-chip{height:25px;padding:0 7px;gap:3px;font-size:10.5px;min-width:0}',
    '.xc-gp-sheet{position:absolute;left:10px;right:10px;bottom:48px;z-index:29;max-height:calc(100% - 64px);display:flex;flex-direction:column;gap:6px;padding:9px;border-radius:16px;color:#F4F6FF;--ink:#F4F6FF;--ink2:rgba(244,246,255,.62);background:rgba(24,18,44,.86);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);box-shadow:inset 0 0 0 1px rgba(255,255,255,.16)}.xc-gp-sheet small{font-size:10px;font-weight:700;color:rgba(244,246,255,.62)}',
    '.xc-gp-pn{display:flex;flex-direction:column;gap:3px;min-height:0}.csx .xc-gp-opt{display:flex;align-items:center;gap:8px;padding:4px 6px;border-radius:10px;font-size:12px;font-weight:700;text-align:left}.csx .xc-gp-opt.on{background:rgba(196,181,253,.2)}.xc-gp-opt span{flex:1}.xc-gp-opt .csx-av{flex:none}.xc-gp-opt i{flex:none;width:17px;height:17px;display:inline-flex;align-items:center;justify-content:center;border-radius:50%;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.4)}.xc-gp-opt.on i{background:var(--c,#C4B5FD);color:#1B1630;box-shadow:none}',
    '.xc-gp-row{display:flex;gap:5px;flex-wrap:wrap}.csx .xc-gp-row .csx-chip{height:24px;padding:0 9px;font-size:10.5px}'
  );

  // ════════════════════════ 2. Live2D 角色窗 l2dwin ════════════════════════
  /** 一頁只讓一個吃顯示記憶體的組件活著：其他的留靜態圖，點一下才換手（Live2D 與 3D 各一組） */
  function solo() {
    var owner = null, wait = [];
    function un(st) { var i = wait.indexOf(st); if (i >= 0) wait.splice(i, 1); }
    return {
      is: function (st) { return owner === st; },
      ask: function (st) { if (!owner) owner = st; else if (owner !== st && wait.indexOf(st) < 0) wait.push(st); return owner === st; },
      take: function (st) { var old = owner; if (old === st) return; un(st); owner = st; if (old) { wait.push(old); try { old.yield(); } catch (e) { /* 略過 */ } } },
      drop: function (st) { un(st); if (owner !== st) return; owner = null; var n = wait.shift(); if (n) { owner = n; try { n.gain(); } catch (e) { /* 略過 */ } } }
    };
  }
  // 內建形象（跟 os/l2d-page.js 的 BUILTIN 同一份）：沒有任何角色設定 Live2D 時用它
  var L2_BUILTIN = { type: 'live2d', model: 'assets/live2d/dafeiyu/dafeiyu.model3.json', profile: 'assets/live2d/dafeiyu/profile.json', poster: 'assets/live2d/dafeiyu/poster.webp' };
  var L2_SOLO = solo(), L2_EMO = [['happy', '開心'], ['think', '思考'], ['surprised', '驚訝'], ['sleepy', '睏倦']];
  var L2_ERR = { core: '連不上 Live2D 官方，先看靜態的樣子', offline: '網路斷了，模型還沒載完', missing: '暫時拿不到模型檔案', unsupported: '這台裝置畫不出 Live2D，只有靜態的樣子', lost: '畫面被系統收回去了', load: '模型沒有載入成功' };
  var l2P = null, l2Names = {};
  function l2Is(stage) { stage = obj(stage); return stage.type === 'live2d' && typeof stage.model === 'string' && !!stage.model; }
  function l2Url(p) { try { return new URL(p, SITE).href; } catch (e) { return p; } }
  function l2Poster(stage) { return stage.poster ? l2Url(stage.poster) : l2Url(stage.model).replace(/[^/]*$/, '') + 'poster.webp'; }
  /** 形象引擎（os/l2d.js＋l2d.css）用到才載；Live2D 官方核心由引擎自己問過同意之後才載 */
  function l2Engine() {
    if (window.YWLive2D) return Promise.resolve(window.YWLive2D);
    if (l2P) return l2P;
    l2P = new Promise(function (ok, no) {
      if (!document.querySelector('link[data-xc-l2d]')) { var lk = document.createElement('link'); lk.rel = 'stylesheet'; lk.href = OS + 'l2d.css'; lk.setAttribute('data-xc-l2d', '1'); document.head.appendChild(lk); }
      var sc = document.createElement('script'); sc.src = OS + 'l2d.js'; sc.async = true;
      sc.onload = function () { if (window.YWLive2D) ok(window.YWLive2D); else { l2P = null; no(new Error('l2d')); } };
      sc.onerror = function () { l2P = null; no(new Error('l2d')); };
      document.head.appendChild(sc);
    });
    return l2P;
  }
  function l2Who(st) {
    var cands = (st.list || []).filter(function (c) { return !c.demo && l2Is(obj(c.data).stage); });
    var c = cands.filter(function (x) { return x.id === st.c.id; })[0] || cands[0] || null;
    return { c: c, cands: cands, stage: c ? c.data.stage : L2_BUILTIN, name: c ? c.name : '', key: c ? c.id : 'builtin' };
  }
  /** 取景框（模型畫布像素）：直的、方的從半身框往下延伸到填滿；橫的用臉部框往兩邊延伸。引擎是「整框放進去」，框的比例跟組件一樣就剛好填滿。 */
  function l2Box(p, a) {
    var cv = obj(p.canvas), F = obj(p.framing), full = arr(F.full).length === 4 ? F.full : [0, 0, cv.w || 1000, cv.h || 2000];
    var half = arr(F.half).length === 4 ? F.half : full, face = arr(F.face).length === 4 ? F.face : half, bw, bh, cx;
    if (a <= 1) { bw = half[2] - half[0]; bh = bw / a; return half[1] + bh > full[3] ? full : [half[0], half[1], half[2], half[1] + bh]; }
    bh = (face[3] - face[1]) * 1.3; bw = bh * a; cx = (face[0] + face[2]) / 2;      // 橫的：臉部框再往下多帶一點肩膀
    return [cx - bw / 2, face[1], cx + bw / 2, face[1] + bh];
  }
  /** 靜態圖（全身海報）擺成跟會動時差不多的取景；比例是內建模型的，別的模型大致相同 */
  function l2Still(img, w, hh) {
    var st = img.style;
    if (w / hh <= 1) { st.width = Math.round(w * 1.324) + 'px'; st.height = 'auto'; st.left = Math.round(-w * 0.133) + 'px'; st.top = Math.round(w * 0.023) + 'px'; }
    else { st.height = Math.round(hh * 3.166) + 'px'; st.width = 'auto'; st.left = Math.round(w / 2 - hh * 0.8) + 'px'; st.top = Math.round(hh * 0.019) + 'px'; }
  }
  function l2Stop(st) {
    st.gen = (st.gen || 0) + 1; st.prog = null; st.busy = false;
    if (st.h) { var hd = st.h; st.h = null; try { hd.destroy(); } catch (e) { /* 略過 */ } }
    if (st.root) st.root.classList.remove('live', 'on');
  }
  function l2Start(st) {
    var who = st.who, gen = ++st.gen;
    function stale() { return !st.alive || gen !== st.gen; }
    st.phase = 'boot'; st.busy = true; st.msg = '';
    l2Engine().then(function (L) {
      if (stale()) return;
      if (!L.supported()) { st.busy = false; st.phase = 'error'; st.msg = L2_ERR.unsupported; st.fixed = true; l2Ui(st); return; }
      return L.profile(who.stage).catch(function () { return null; }).then(function (p) {
        if (stale()) return;
        st.prof = p; st.busy = false;
        if (p && p.name) l2Names[who.key] = str(p.name, 12);
        st.root.classList.add('live');
        st.h = L.mount(st.stage, {
          characterId: who.key, stage: who.stage, name: who.name || undefined, framing: p ? l2Box(p, st.ctx.w / st.ctx.h) : 'half',
          quality: 'auto', interactive: true, bubbles: st.ctx.w >= 300 && st.ctx.h >= 300, ui: false, maxFps: 40, idleFps: 24,
          onState: function (d) { if (!stale()) l2State(st, d || {}); },
          onProgress: function (g) { if (stale() || !g) return; st.prog = g.total > 0 ? clamp(g.loaded / g.total, 0, 1) : null; l2Prog(st); }
        });
        if (st.paused || !st.live()) { try { st.h.pause(); } catch (e) { /* 略過 */ } }
      });
    }).catch(function () { if (stale()) return; st.busy = false; st.phase = 'error'; st.msg = '形象引擎沒有載入成功'; l2Ui(st); });
  }
  function l2State(st, d) {
    var s0 = d.state;
    if (s0 === 'loading') st.phase = 'loading';
    else if (s0 === 'consent') st.phase = 'consent';
    else if (s0 === 'ready' || (s0 === 'paused' && d.reason !== 'released')) st.phase = 'ready';
    else if (s0 === 'paused') st.phase = 'ready';
    else if (s0 === 'error' || s0 === 'lost') {
      if (d.reason === 'declined') st.phase = 'consent';
      else { st.phase = 'error'; st.msg = L2_ERR[s0 === 'lost' ? 'lost' : d.reason] || L2_ERR.load; st.fixed = d.reason === 'unsupported'; }
    } else return;
    st.root.classList.toggle('on', st.phase === 'ready');
    l2Ui(st);
  }
  function l2Prog(st) {
    var b = st.ui && st.ui.querySelector('.xc-l2-bar i');
    if (b) b.style.width = Math.round((st.prog == null ? 0.06 : 0.06 + st.prog * 0.94) * 100) + '%';
  }
  /** 同意畫面用引擎自己的那一張（條款連結都在上面），放在蓋滿整頁的一層裡：組件太小放不下 */
  function l2Ask(st) {
    var L = window.YWLive2D, hd = st.h, p = obj(st.prof), bytes = 0;
    if (!L || !hd || st.asking) return;
    try { var tiers = obj(obj(p.textures).tiers), t = obj(tiers.lite || tiers[obj(p.textures).default]); bytes = (+obj(p.moc).gzBytes || +obj(p.moc).bytes || 0) + (+t.bytes || 0); } catch (e) { bytes = 0; }
    var host = h('div.l2d-host.xc-l2-ask'); X.hot(host);
    document.body.appendChild(host); st.asking = host;
    L.consent.ask(host, { name: st.who.name || p.name || '她', bytes: bytes }).then(function (yes) {
      st.asking = null; setTimeout(function () { try { host.remove(); } catch (e) { /* 略過 */ } }, 280);
      if (!st.alive || st.h !== hd) return;
      if (hd.state === 'consent') hd.answerConsent(!!yes); else if (yes) hd.retry();
    });
  }
  function l2Ui(st) {
    if (!st.ui) return;
    var ctx = st.ctx, who = st.who, ui = st.ui, w = ctx.w, hh = ctx.h, tiny = w < 150 || hh < 130, name = who.name || l2Names[who.key] || '形象', ph = st.phase;
    X.clear(ui);
    var nameEl = who.cands.length > 1
      ? h('button.xc-l2-name', { type: 'button', 'aria-label': '換一位有 Live2D 的角色（現在是' + name + '）', onClick: function (e) { stop(e); var i = who.cands.indexOf(who.c); ctx.set({ cid: who.cands[(i + 1) % who.cands.length].id }); } }, h('span.xc-el', name), ic('swap', 11, 2.2))
      : h('span.xc-l2-name', h('span.xc-el', name));
    var top = h('div.xc-l2-top', tiny ? null : nameEl, h('i.csx-grow'),
      ctx.mode === 'live' ? h('button.xc-l2-ib', { type: 'button', 'aria-label': '放大看（開形象頁）', onClick: function (e) { stop(e); ctx.go('L2D.html' + (who.c ? '?c=' + enc(who.c.id) : '')); } }, ic('expand', 14)) : null);
    var bot = h('div.xc-l2-bot');
    if (ph === 'wait') add(bot, h('button.xc-l2-pill', { type: 'button', onClick: function (e) { stop(e); L2_SOLO.take(st); st.draw(); } }, ic('play', 11), '點一下換到這裡動'));
    else if (ph === 'boot' || ph === 'loading') add(bot, h('div.xc-l2-load', { role: 'progressbar', 'aria-label': '載入中' }, h('span', ph === 'boot' ? '準備中' : '載入模型'), h('div.xc-l2-bar', h('i'))));
    else if (ph === 'consent') add(bot, h('button.xc-l2-pill.pri', { type: 'button', onClick: function (e) { stop(e); l2Ask(st); } }, ic('play', 11), tiny ? '動起來' : '讓' + (who.name ? clip(who.name, 5) : '她') + '動起來'));
    else if (ph === 'error') add(bot, h('div.xc-l2-err', { role: 'status' }, h('span.xc-c3', st.msg), st.fixed ? null : h('button.xc-l2-pill', { type: 'button', onClick: function (e) { stop(e); if (st.h) { try { st.h.retry(); } catch (er) { /* 略過 */ } } else { l2Stop(st); st.phase = ''; st.draw(); } } }, '再試一次')));
    else if (ph === 'ready' && ctx.cfg.emo !== false && hh >= 150 && w >= 150) {
      var E = obj(obj(st.prof).emotions), row = h('div.xc-l2-emo');
      L2_EMO.forEach(function (e2) {
        var d = obj(E[e2[0]]);
        if (!E[e2[0]] || d.hidden) return;
        add(row, h('button.xc-l2-e' + (st.emo === e2[0] ? '.on' : ''), { type: 'button', 'aria-label': '表情：' + e2[1], onClick: function (e) {
          stop(e);
          if (!st.h) return;
          try { st.h.setEmotion(e2[0], { hold: 4500, source: 'widget', replay: true }); } catch (er) { return; }
          st.emo = e2[0]; l2Ui(st);
          clearTimeout(st.emoT); st.emoT = st.later(function () { st.emo = ''; var on = st.ui.querySelector('.xc-l2-e.on'); if (on) on.classList.remove('on'); }, 4500);
        } }, e2[1]));
      });
      if (row.childNodes.length) add(bot, row);
    }
    add(ui, top, bot);
    if (ph === 'boot' || ph === 'loading') l2Prog(st);
  }
  function drawL2(st) {
    var ctx = st.ctx, el = st.el, who = l2Who(st), live = st.live(), w = ctx.w, hh = ctx.h;
    if (!st.root) {
      st.img = h('img.xc-l2-still', { alt: '', draggable: 'false' });
      st.img.addEventListener('error', function () { st.img.style.visibility = 'hidden'; st.root.classList.add('noimg'); });
      st.img.addEventListener('load', function () { st.img.style.visibility = ''; st.root.classList.remove('noimg'); });
      st.stage = X.hot(h('div.xc-l2-stage'));
      st.ui = h('div.xc-l2-ui');
      st.root = h('div.xc-fill.xc-l2', h('i.xc-l2-glow'), h('i.xc-l2-floor'), st.img, st.stage, h('div.xc-l2-none', ic('people', 20), h('span', '形象圖沒有載到')), st.ui);
      X.clear(el); add(el, st.root);
    }
    st.root.style.setProperty('--tc', who.c ? who.c.color : ctx.color);
    if (st.key !== who.key) {
      l2Stop(st); st.key = who.key; st.prof = null; st.emo = ''; st.fixed = false; st.phase = '';
      st.img.setAttribute('alt', (who.name || '形象') + '的 Live2D 靜態圖'); st.img.src = l2Poster(who.stage);
    }
    st.who = who;
    l2Still(st.img, w, hh);
    if (!live) { if (st.h) { try { st.h.pause(); } catch (e) { /* 略過 */ } } else { st.gen = (st.gen || 0) + 1; st.busy = false; st.phase = 'still'; } }
    else if (!st.h && !st.busy) {
      if (st.phase !== 'error') { if (L2_SOLO.ask(st)) l2Start(st); else st.phase = 'wait'; }
    } else if (st.h) {
      if (st.prof && (st.sw !== w || st.sh !== hh)) { try { st.h.setFraming(l2Box(st.prof, w / hh)); } catch (e) { /* 略過 */ } }
      if (!st.paused) { try { st.h.resume(); } catch (e) { /* 略過 */ } }
    }
    st.sw = w; st.sh = hh;
    l2Ui(st);
  }
  X.reg('l2dwin', {
    name: 'Live2D 角色窗', cat: 'char', size: 'T', desc: '會動的 Live2D 形象，可點表情、放大看', mat: 'none',
    cfg: { cid: '', emo: true }, fields: [['emo', 'bool', '顯示表情按鈕']],
    mount: kit({
      init: function (st) {
        st.gen = 0; st.phase = ''; st.key = null;
        st.yield = function () { l2Stop(st); st.phase = 'wait'; l2Ui(st); };
        st.gain = function () { if (st.alive && st.c) { st.phase = ''; st.draw(); } };
      },
      draw: drawL2,
      pause: function (st, v) { if (!st.h) return; try { if (v) st.h.pause(); else if (st.live()) st.h.resume(); } catch (e) { /* 略過 */ } },
      kill: function (st) { l2Stop(st); if (st.asking) { try { st.asking.remove(); } catch (e) { /* 略過 */ } st.asking = null; } L2_SOLO.drop(st); }
    })
  });
  I.swap = 'M5 9h12l-3-3M19 15H7l3 3';
  CSS.push(
    '.xc-l2{background:linear-gradient(180deg,color-mix(in srgb,var(--tc,#C4B5FD) 34%,#1A1630),color-mix(in srgb,var(--tc,#C4B5FD) 16%,#0E0C1C) 62%,#0B0A18);box-shadow:inset 0 0 0 1px rgba(255,255,255,.16),inset 0 1.5px 0 rgba(255,255,255,.28);color:#F4F6FF}',
    '.xc-l2-glow{position:absolute;left:-20%;right:-20%;top:-12%;height:74%;background:radial-gradient(50% 50% at 50% 50%,color-mix(in srgb,var(--tc,#C4B5FD) 46%,transparent),transparent 72%);pointer-events:none}',
    '.xc-l2-floor{position:absolute;left:-10%;right:-10%;bottom:-14%;height:34%;background:radial-gradient(50% 50% at 50% 50%,rgba(255,255,255,.14),transparent 70%);pointer-events:none}',
    '.xc-l2-still{position:absolute;max-width:none;display:block;pointer-events:none;-webkit-user-drag:none;user-select:none;transition:opacity .3s ease}.xc-l2.live .xc-l2-still{opacity:0}',
    '.csx .xc-l2-stage{position:absolute;inset:0;display:none;background:none}.xc-l2.live .xc-l2-stage{display:block}',
    '.xc-l2-none{position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;gap:6px;font-size:11px;font-weight:700;color:rgba(244,246,255,.6)}.xc-l2.noimg:not(.on) .xc-l2-none{display:flex}',
    '.xc-l2-ui{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;padding:9px;pointer-events:none}.xc-l2-ui>*{pointer-events:none}.xc-l2-ui button{pointer-events:auto}',
    '.xc-l2-top{display:flex;align-items:center;gap:6px;min-width:0}',
    '.csx .xc-l2-name{display:inline-flex;align-items:center;gap:4px;min-width:0;max-width:calc(100% - 36px);height:24px;padding:0 9px;border-radius:12px;font-size:11px;font-weight:800;color:#fff;background:rgba(14,10,30,.46);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);box-shadow:inset 0 0 0 1px rgba(255,255,255,.18)}.xc-l2-name svg{flex:none;opacity:.8}',
    '.csx .xc-l2-ib{flex:none;width:26px;height:26px;display:inline-flex;align-items:center;justify-content:center;border-radius:50%;color:#fff;background:rgba(14,10,30,.46);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);box-shadow:inset 0 0 0 1px rgba(255,255,255,.18)}',
    '.xc-l2-bot{display:flex;flex-direction:column;align-items:center;gap:6px;min-width:0}',
    '.csx .xc-l2-pill{display:inline-flex;align-items:center;justify-content:center;gap:5px;max-width:100%;min-height:28px;padding:3px 12px;border-radius:14px;font-size:11.5px;font-weight:800;line-height:1.25;color:#fff;background:rgba(14,10,30,.6);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);box-shadow:inset 0 0 0 1px rgba(255,255,255,.24)}.csx .xc-l2-pill.pri{color:#1B1630;background:var(--c,#C4B5FD);box-shadow:0 8px 18px -8px var(--c,#C4B5FD)}',
    '.xc-l2-load{width:min(100%,180px);display:flex;flex-direction:column;gap:5px;align-items:center;padding:7px 10px 8px;border-radius:13px;font-size:10.5px;font-weight:700;color:rgba(255,255,255,.9);background:rgba(14,10,30,.56);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}',
    '.xc-l2-bar{width:100%;height:4px;border-radius:2px;overflow:hidden;background:rgba(255,255,255,.2)}.xc-l2-bar i{display:block;height:100%;width:6%;border-radius:2px;background:var(--c,#C4B5FD);transition:width .25s ease}',
    '.xc-l2-err{width:100%;display:flex;flex-direction:column;align-items:center;gap:6px;padding:8px 9px;border-radius:14px;font-size:10.5px;font-weight:700;line-height:1.45;text-align:center;color:rgba(255,255,255,.92);background:rgba(14,10,30,.66);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);box-shadow:inset 0 0 0 1px rgba(255,255,255,.14)}.xc-l2-err>span{pointer-events:none}',
    '.xc-l2-emo{display:flex;gap:4px;justify-content:center;max-width:100%;padding:3px;border-radius:15px;background:rgba(14,10,30,.5);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);box-shadow:inset 0 0 0 1px rgba(255,255,255,.14)}',
    '.csx .xc-l2-e{min-width:0;height:23px;padding:0 7px;border-radius:12px;font-size:10.5px;font-weight:800;color:rgba(255,255,255,.92);white-space:nowrap}.csx .xc-l2-e.on{color:#1B1630;background:var(--c,#C4B5FD)}',
    '.xc-l2-ask{position:fixed!important;inset:0;z-index:2147483000;overflow:hidden;color:#F4F6FF}'
  );

  // ════════════════════════ 3. 3D 角色窗 m3dwin ════════════════════════
  // 人物、服裝、場景全部是程式用基本幾何體拼出來的（不載任何模型檔）；three.js 用到才動態載入。
  var M3_SCENES = [['room', '房間一角'], ['roof', '屋頂夜景'], ['sea', '海邊'], ['sakura', '櫻花樹下']];
  var M3_SOLO = solo(), m3P = null;
  function m3Three() {
    if (!m3P) m3P = import(new URL('../vendor/three/three.min.js', OS).href).catch(function (e) { m3P = null; throw e; });
    return m3P;
  }
  function m3SceneOf(cfg) { return M3_SCENES.some(function (x) { return x[0] === cfg.scene; }) ? cfg.scene : 'room'; }
  function m3Free(bag) { bag.forEach(function (x) { try { x.dispose(); } catch (e) { /* 略過 */ } }); bag.length = 0; }
  /** 小工具：做出來的 geometry／material／texture 都記進 bag，之後一次釋放 */
  function m3Kit(T, bag) {
    var K = {
      bag: bag,
      lam: function (c, o) { var m = new T.MeshLambertMaterial(Object.assign({ color: c }, o || {})); bag.push(m); return m; },
      bas: function (c, o) { var m = new T.MeshBasicMaterial(Object.assign({ color: c }, o || {})); bag.push(m); return m; },
      add: function (parent, geo, mat, x, y, z) { bag.push(geo); var me = new T.Mesh(geo, mat); me.position.set(x || 0, y || 0, z || 0); parent.add(me); return me; },
      tex: function (w, hh, draw) {
        var cv = document.createElement('canvas'); cv.width = w; cv.height = hh; draw(cv.getContext('2d'), w, hh);
        var t = new T.CanvasTexture(cv); if (T.SRGBColorSpace) t.colorSpace = T.SRGBColorSpace; bag.push(t); return t;
      },
      sph: function (r, a, b) { return new T.SphereGeometry(r, a || 16, b || 12); },
      box: function (a, b, c) { return new T.BoxGeometry(a, b, c); },
      cyl: function (rt, rb, hh, seg) { return new T.CylinderGeometry(rt, rb, hh, seg || 16); },
      ring: function (parent, r, tube, mat, y, tilt) { var m = K.add(parent, new T.TorusGeometry(r, tube, 8, 24), mat, 0, y, 0); m.rotation.x = Math.PI / 2 + (tilt || 0); return m; },
      flat: function (parent, geo, mat, x, y, z) { var m = K.add(parent, geo, mat, x, y, z); m.rotation.x = -Math.PI / 2; return m; }
    };
    return K;
  }
  /** Q 版人物：腳底在 y=0、面向 +z、身高約 1.5（帽子另計） */
  function m3Figure(T, K, c, L) {
    var root = new T.Group(), top = K.lam(L.top), bot = K.lam(L.bot), acc = K.lam(L.acc), sk = K.lam('#F8DEC9'), hr = K.lam(hairOf(c)), shoe = K.lam(L.shoe), ink = K.bas('#3A2E3F');
    [-1, 1].forEach(function (sd) {
      K.add(root, new T.CapsuleGeometry(0.085, 0.2, 4, 10), bot, sd * 0.11, 0.215, 0);
      K.add(root, K.sph(0.115, 14, 10), shoe, sd * 0.11, 0.07, 0.05).scale.set(1, 0.62, 1.4);
    });
    var body = new T.Group(); body.position.y = 0.35; root.add(body);
    function rAt(y) { return 0.27 - 0.08 * (y / 0.46); }
    K.add(body, K.cyl(0.19, 0.27, 0.46, 22), top, 0, 0.23, 0);
    K.add(body, K.sph(0.19, 20, 10), top, 0, 0.46, 0).scale.y = 0.5;
    function arm(sd) {
      var p = new T.Group(); p.position.set(sd * 0.235, 0.77, 0); p.rotation.z = sd * 0.22; root.add(p);
      K.add(p, new T.CapsuleGeometry(0.062, 0.24, 4, 8), top, 0, -0.15, 0); K.add(p, K.sph(0.078, 12, 10), sk, 0, -0.35, 0);
      return p;
    }
    var armL = arm(-1), armR = arm(1);
    if (L.x === 'hood') {
      K.ring(body, 0.2, 0.06, K.lam(mix(L.top, '#000000', 0.16)), 0.47, -0.12);
      K.add(body, K.sph(0.17, 14, 10), top, 0, 0.5, -0.17).scale.set(1.25, 0.8, 0.7);
      [-1, 1].forEach(function (sd) { K.add(body, K.cyl(0.009, 0.009, 0.15, 6), acc, sd * 0.045, 0.35, 0.212); });
    }
    if (L.x === 'tie') {
      K.add(body, new T.ConeGeometry(0.042, 0.18, 4), acc, 0, 0.33, 0.222).rotation.x = Math.PI;
      K.add(body, K.sph(0.032, 8, 6), acc, 0, 0.43, 0.2);
      K.ring(body, 0.205, 0.022, K.lam('#FFFFFF'), 0.475, 0);
    }
    if (L.x === 'scarf') {
      K.ring(body, 0.2, 0.078, acc, 0.48, 0);
      var tl = K.add(body, K.box(0.1, 0.27, 0.045), K.lam(mix(L.acc, '#000000', 0.12)), 0.1, 0.33, 0.218); tl.rotation.z = -0.12; tl.rotation.x = -0.14;
    }
    if (L.x === 'zip') {
      K.add(body, K.box(0.016, 0.45, 0.012), acc, 0, 0.235, 0.232).rotation.x = -0.172;
      K.ring(body, rAt(0.2) + 0.002, 0.013, acc, 0.2, 0);
    }
    if (L.x === 'dots') for (var i = 0; i < 9; i++) { var da = i * 0.74 - 0.5, dy = 0.07 + (i % 3) * 0.14; K.add(body, K.sph(0.022, 8, 6), acc, Math.sin(da) * rAt(dy), dy, Math.cos(da) * rAt(dy)); }
    if (L.k === 'summer') K.ring(body, rAt(0.27) + 0.002, 0.013, K.lam('#FFFFFF'), 0.27, 0);
    // 頭
    var head = new T.Group(); head.position.y = 1.13; root.add(head);
    K.add(head, K.sph(0.36, 28, 20), sk).scale.set(1, 0.93, 0.97);
    function put(mesh, yaw, pitch, out) {
      var r = 0.36 * (1 + (out || 0)), cp = Math.cos(pitch);
      mesh.position.set(Math.sin(yaw) * cp * r, Math.sin(pitch) * r * 0.93, Math.cos(yaw) * cp * r * 0.97);
      mesh.rotation.order = 'YXZ'; mesh.rotation.y = yaw; mesh.rotation.x = -pitch;
      return mesh;
    }
    var white = K.bas('#FFFFFF'), blush = K.bas('#FF9C9C', { transparent: true, opacity: 0.45, depthWrite: false });
    var eyes = [-1, 1].map(function (sd) {
      var e = put(K.add(head, K.sph(0.052, 12, 10), ink), sd * 0.36, -0.05, -0.02); e.scale.set(1, 1.35, 0.45);
      put(K.add(head, K.sph(0.017, 8, 6), white), sd * 0.36 + 0.05, 0.02, 0.035);
      put(K.add(head, new T.CircleGeometry(0.05, 14), blush), sd * 0.64, -0.3, 0.014).scale.set(1.3, 0.75, 1);
      K.add(head, K.sph(0.06, 10, 8), sk, sd * 0.35, -0.03, 0);
      return e;
    });
    put(K.add(head, new T.TorusGeometry(0.036, 0.009, 6, 12, Math.PI), K.bas('#B5605A')), 0, -0.34, 0.012).rotation.z = Math.PI;
    // 頭髮：往後斜的髮帽＋後腦＋瀏海＋兩側
    var cap = K.add(head, new T.SphereGeometry(0.385, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.53), hr); cap.scale.set(1, 0.95, 1); cap.rotation.x = -0.45;
    K.add(head, K.sph(0.3, 16, 12), hr, 0, -0.12, -0.15).scale.set(1.18, 1.1, 0.72);
    [-0.62, -0.3, 0, 0.3, 0.62].forEach(function (yw, j) { put(K.add(head, K.sph(0.115, 12, 8), hr), yw, 0.56 - Math.abs(yw) * 0.2, 0.01).scale.set(1.08, 0.7 + (j % 2) * 0.22, 0.34); });
    [-1, 1].forEach(function (sd) { K.add(head, new T.CapsuleGeometry(0.07, 0.2, 4, 8), hr, sd * 0.335, -0.1, 0.03).scale.z = 0.8; });
    // 帽子
    var hat = new T.Group(); head.add(hat);
    if (L.hat === 'beanie') {
      hat.rotation.x = -0.32;
      K.add(hat, new T.SphereGeometry(0.405, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.43), acc);
      K.ring(hat, 0.392, 0.05, K.lam(mix(L.acc, '#FFFFFF', 0.28)), 0.09, 0);
      K.add(hat, K.sph(0.075, 10, 8), K.lam(mix(L.acc, '#FFFFFF', 0.4)), 0, 0.43, 0);
    } else if (L.hat === 'straw') {
      hat.rotation.x = -0.2; hat.position.y = 0.02;
      K.add(hat, K.cyl(0.62, 0.62, 0.022, 32), acc, 0, 0.2, 0);
      K.add(hat, K.cyl(0.26, 0.3, 0.2, 24), K.lam(mix(L.acc, '#FFFFFF', 0.2)), 0, 0.3, 0);
      K.add(hat, K.cyl(0.306, 0.306, 0.05, 24), K.lam('#C8473F'), 0, 0.236, 0);
    } else if (L.hat === 'cap') {
      hat.rotation.x = -0.28;
      K.add(hat, new T.SphereGeometry(0.4, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), top);
      var vz = K.add(hat, K.cyl(0.27, 0.27, 0.025, 20), K.lam(mix(L.top, '#000000', 0.2)), 0, 0.13, 0.27); vz.scale.set(1, 1, 0.9); vz.rotation.x = 0.12;
      K.add(hat, K.sph(0.03, 8, 6), acc, 0, 0.4, 0);
    } else if (L.hat === 'nightcap') {
      hat.rotation.x = -0.25;
      K.ring(hat, 0.385, 0.055, K.lam('#FFFFFF'), 0.1, 0);
      var cn = K.add(hat, new T.ConeGeometry(0.385, 0.6, 20), top, 0.07, 0.38, 0); cn.rotation.z = -0.38;
      K.add(cn, K.sph(0.07, 10, 8), acc, 0, 0.31, 0);
    }
    return { root: root, head: head, body: body, armL: armL, armR: armR, eyes: eyes };
  }
  /** 場景：回傳 { group, tick(dt,t) }。全部是基本幾何體，沒有陰影貼圖。 */
  function m3Scene(T, K, key, tint) {
    var G = new T.Group(), tick = null, hr = new Date().getHours(), r = rnd(hash('m3' + key)), i;
    function sky(stops) {
      var tx = K.tex(4, 128, function (g) { var gr = g.createLinearGradient(0, 0, 0, 128); stops.forEach(function (c, j) { gr.addColorStop(j / (stops.length - 1), c); }); g.fillStyle = gr; g.fillRect(0, 0, 4, 128); });
      K.add(G, new T.SphereGeometry(42, 20, 12), K.bas('#FFFFFF', { map: tx, side: T.BackSide, depthWrite: false }));
    }
    function light(skyC, groundC, hi, dirC, di, x, y, z) { var a = new T.HemisphereLight(skyC, groundC, hi), d = new T.DirectionalLight(dirC, di); d.position.set(x, y, z); G.add(a); G.add(d); }
    if (key === 'roof') {
      sky(['#060A22', '#121848', '#3D3B7C', '#17153A']);
      var sp = [], ST = 150;
      for (i = 0; i < ST; i++) { var sa = r() * Math.PI * 2, se = 0.03 + r() * 1.35; sp.push(Math.cos(se) * Math.sin(sa) * 34, Math.sin(se) * 34, Math.cos(se) * Math.cos(sa) * 34); }
      var sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute(sp, 3)); K.bag.push(sg);
      G.add(new T.Points(sg, (function () { var m = new T.PointsMaterial({ color: '#FFF8D8', size: 0.34, sizeAttenuation: true, transparent: true, opacity: 0.9 }); K.bag.push(m); return m; })()));
      K.add(G, K.sph(1.5, 20, 14), K.bas('#FFF3C4'), -9, 12, -23);
      K.add(G, K.box(5.6, 0.3, 5.6), K.lam('#5F6480'), 0, -0.15, 0);
      var par = K.lam('#787D9C');
      K.add(G, K.box(5.6, 0.5, 0.2), par, 0, 0.25, -2.7); K.add(G, K.box(0.2, 0.5, 5.6), par, -2.7, 0.25, 0); K.add(G, K.box(0.2, 0.5, 5.6), par, 2.7, 0.25, 0);
      var rail = K.lam('#9AA0C0');
      K.add(G, K.box(5.4, 0.04, 0.04), rail, 0, 0.98, -2.7);
      for (i = 0; i < 7; i++) K.add(G, K.box(0.04, 0.5, 0.04), rail, -2.6 + i * 0.866, 0.74, -2.7);
      var wins = [0, 1, 2].map(function (n) {
        return K.bas('#FFFFFF', { map: K.tex(64, 128, function (g) {
          g.fillStyle = ['#171D44', '#1E2552', '#141939'][n]; g.fillRect(0, 0, 64, 128);
          for (var y = 0; y < 14; y++) for (var x = 0; x < 6; x++) if (r() < 0.42) { g.fillStyle = r() < 0.78 ? '#FFE08A' : '#A9D8FF'; g.globalAlpha = 0.55 + r() * 0.45; g.fillRect(4 + x * 10, 5 + y * 9, 6, 5); }
          g.globalAlpha = 1;
        }) });
      });
      for (i = 0; i < 30; i++) {
        var ba = i / 30 * Math.PI * 2 + r() * 0.2, bd = 9 + r() * 12, bw = 1.6 + r() * 2.6, bh = 6 + r() * 12.5;
        K.add(G, K.box(bw, bh, bw), wins[i % 3], Math.sin(ba) * bd, -12 + bh / 2, Math.cos(ba) * bd).rotation.y = r() * 1.5;
      }
      K.flat(G, new T.PlaneGeometry(90, 90), K.bas('#0C1030'), 0, -12, 0);
      K.add(G, K.box(1, 0.42, 0.42), K.lam('#4A4F6E'), -1.45, 0.21, -1.5);
      K.add(G, K.cyl(0.5, 0.5, 0.95, 18), K.lam('#6C7190'), 1.75, 0.95, -1.8); K.add(G, K.cyl(0.52, 0.2, 0.22, 18), K.lam('#585D7C'), 1.75, 1.53, -1.8);
      [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]].forEach(function (q) { K.add(G, K.box(0.05, 0.5, 0.05), rail, 1.75 + q[0], 0.25, -1.8 + q[1]); });
      K.add(G, K.box(0.17, 0.22, 0.17), K.bas('#FFD9A0'), 0.95, 0.15, 0.55); K.add(G, K.box(0.21, 0.04, 0.21), K.lam('#3A3F5C'), 0.95, 0.28, 0.55); K.add(G, K.box(0.21, 0.04, 0.21), K.lam('#3A3F5C'), 0.95, 0.02, 0.55);
      var lamp = new T.PointLight('#FFC98A', 2.6, 7, 1.7); lamp.position.set(1.05, 0.45, 0.75); G.add(lamp);
      light('#8090FF', '#262040', 1.7, '#C6D2FF', 1.25, -2, 5, 3.5);
      tick = function (dt, t) { lamp.intensity = 2.6 + Math.sin(t * 7) * 0.14 + Math.sin(t * 13.3) * 0.1; };
    } else if (key === 'sea') {
      sky(['#48AEF4', '#9BD7FF', '#E2F6FF', '#7ECBEF']);
      K.add(G, K.sph(1.7, 20, 14), K.bas('#FFF8D2'), 10, 11, -25);
      K.flat(G, new T.PlaneGeometry(90, 90), K.lam('#3FA9E0'), 0, -0.09, 0);
      K.add(G, K.cyl(6.2, 6.7, 0.24, 48), K.lam('#F3DDA8'), 0, -0.12, 0);
      var foam = K.flat(G, new T.RingGeometry(6.25, 6.9, 56), K.bas('#FFFFFF', { transparent: true, opacity: 0.75, depthWrite: false }), 0, -0.075, 0);
      var stripes = K.tex(96, 8, function (g) { for (var x = 0; x < 12; x++) { g.fillStyle = x % 2 ? '#FFFFFF' : '#FF7A7A'; g.fillRect(x * 8, 0, 8, 8); } });
      var palm = new T.Group(); palm.position.set(-2.1, 0, -1.7); G.add(palm);
      var trunk = K.lam('#A9805A'), leaf = K.lam('#3FA06A', { side: T.DoubleSide });
      K.add(palm, K.cyl(0.07, 0.13, 2.9, 10), trunk, 0.28, 1.43, 0).rotation.z = -0.19;
      var crown = new T.Group(); crown.position.set(0.56, 2.86, 0); palm.add(crown);
      for (i = 0; i < 7; i++) { var lf = new T.Group(); lf.rotation.y = i / 7 * Math.PI * 2; crown.add(lf); var bl = K.add(lf, new T.ConeGeometry(0.22, 1.5, 5), leaf, 0.62, -0.12, 0); bl.rotation.z = -Math.PI / 2 - 0.42; bl.scale.x = 0.3; }
      K.add(crown, K.sph(0.09, 8, 6), K.lam('#7A5A48'), 0.08, -0.12, 0.06); K.add(crown, K.sph(0.09, 8, 6), K.lam('#7A5A48'), -0.08, -0.14, -0.04);
      K.add(G, K.cyl(0.028, 0.028, 1.8, 8), K.lam('#FFFFFF'), 1.5, 0.9, -1.2);
      K.add(G, new T.ConeGeometry(1.1, 0.4, 12, 1, true), K.lam('#FFFFFF', { map: stripes, side: T.DoubleSide }), 1.5, 1.82, -1.2);
      K.add(G, K.box(0.85, 0.02, 1.5), K.lam('#FFFFFF', { map: stripes }), 1.5, 0.012, -0.95);
      var ball = K.add(G, K.sph(0.2, 18, 12), K.lam('#FFFFFF', { map: stripes }), -0.95, 0.2, 0.75);
      K.add(G, K.cyl(0.11, 0.085, 0.17, 12), K.lam('#FF7A7A'), 0.8, 0.085, 0.95);
      for (i = 0; i < 3; i++) { var cx = -16 + i * 15, cz = -24 + (i % 2) * 6; [0, 1, 2, 3].forEach(function (n) { K.add(G, K.sph(1.5 + (n % 2) * 0.6, 12, 8), K.bas('#FFFFFF'), cx + n * 1.7, 8.5 + (n % 2) * 0.5 + i, cz); }); }
      light('#FFFFFF', '#E8D2A0', 2, '#FFF6DC', 1.5, 4, 6, 3);
      tick = function (dt, t) { var k = 1 + Math.sin(t * 0.9) * 0.012; foam.scale.set(k, k, 1); ball.rotation.y = t * 0.15; };
    } else if (key === 'sakura') {
      sky(['#FFBFD5', '#FFDCE8', '#FFF5EF', '#CFE8C2']);
      K.add(G, K.cyl(10, 10, 0.2, 48), K.lam('#A9D69A'), 0, -0.1, 0);
      K.flat(G, new T.CircleGeometry(1.7, 32), K.lam('#C3E3B2'), 0, 0.006, 0);
      for (i = 0; i < 5; i++) { var ha = i / 5 * Math.PI * 2 + 0.4; K.add(G, K.sph(7 + (i % 2) * 2, 16, 10), K.lam(i % 2 ? '#BFE3B0' : '#CDEBC0'), Math.sin(ha) * 17, -1.2, Math.cos(ha) * 17).scale.y = 0.38; }
      var wood = K.lam('#7A5A48');
      K.add(G, K.cyl(0.1, 0.18, 2.1, 10), wood, -1.7, 1.05, -1.6).rotation.z = 0.07;
      var b1 = K.add(G, K.cyl(0.05, 0.09, 1.5, 8), wood, -1.15, 2.35, -1.4); b1.rotation.z = -0.95; b1.rotation.y = -0.3;
      var b2 = K.add(G, K.cyl(0.05, 0.08, 1.2, 8), wood, -2.2, 2.4, -1.75); b2.rotation.z = 0.85;
      var pinks = ['#FFB7CD', '#FFC9DA', '#FF9FBE', '#FFD7E4'].map(function (c) { return K.lam(c, { emissive: c, emissiveIntensity: 0.38 }); });
      for (i = 0; i < 17; i++) K.add(G, K.sph(0.55 + r() * 0.38, 14, 10), pinks[i % 4], -1.6 + (r() - 0.5) * 3.3, 2.95 + r() * 0.65, -1.5 + (r() - 0.5) * 2.7);
      for (i = 0; i < 7; i++) K.add(G, K.sph(0.34 + r() * 0.2, 12, 8), pinks[(i + 1) % 4], -3 + i * 0.62 + r() * 0.2, 2.05 + r() * 0.45, -2.3 - r() * 0.7);
      for (i = 0; i < 5; i++) { var ta = 0.7 + i * 1.22, td = 6.5 + (i % 2) * 2.2, tx2 = Math.sin(ta) * td, tz2 = Math.cos(ta) * td - 1; K.add(G, K.cyl(0.1, 0.16, 1.7, 8), wood, tx2, 0.85, tz2); [[0, 2.2, 0, 0.95], [0.6, 1.9, 0.2, 0.7], [-0.6, 2, -0.2, 0.75]].forEach(function (q, n) { K.add(G, K.sph(q[3], 12, 8), pinks[(i + n) % 4], tx2 + q[0], q[1], tz2 + q[2]); }); }
      var dot = K.tex(32, 32, function (g) { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(16, 16, 13, 8, 0.6, 0, Math.PI * 2); g.fill(); });
      var PN = 54, pp = new Float32Array(PN * 3), pv = [];
      for (i = 0; i < PN; i++) { pp[i * 3] = (r() - 0.5) * 6.4; pp[i * 3 + 1] = r() * 3.4; pp[i * 3 + 2] = (r() - 0.5) * 5.4; pv.push(0.22 + r() * 0.3, r() * 6.28); }
      var pg = new T.BufferGeometry(); pg.setAttribute('position', new T.BufferAttribute(pp, 3)); K.bag.push(pg);
      var pm = new T.PointsMaterial({ color: '#FF9FBE', size: 0.1, sizeAttenuation: true, map: dot, transparent: true, alphaTest: 0.3 }); K.bag.push(pm);
      G.add(new T.Points(pg, pm));
      var gp = [];
      for (i = 0; i < 110; i++) { var ga = r() * 6.28, gd = Math.sqrt(r()) * 4.6; gp.push(Math.sin(ga) * gd - 0.6, 0.02, Math.cos(ga) * gd - 0.5); }
      var gg = new T.BufferGeometry(); gg.setAttribute('position', new T.Float32BufferAttribute(gp, 3)); K.bag.push(gg);
      var gm = new T.PointsMaterial({ color: '#FFB7CD', size: 0.085, sizeAttenuation: true, map: dot, transparent: true, alphaTest: 0.3 }); K.bag.push(gm);
      G.add(new T.Points(gg, gm));
      var bench = new T.Group(); bench.position.set(1.45, 0, -0.75); bench.rotation.y = -0.4; G.add(bench);
      var bw2 = K.lam('#B58A62'), bk = K.lam('#5C4638');
      K.add(bench, K.box(1.15, 0.06, 0.4), bw2, 0, 0.42, 0); K.add(bench, K.box(1.15, 0.3, 0.05), bw2, 0, 0.72, -0.2);
      [-0.48, 0.48].forEach(function (x) { K.add(bench, K.box(0.06, 0.42, 0.36), bk, x, 0.21, 0); K.add(bench, K.box(0.05, 0.5, 0.05), bk, x, 0.6, -0.2); });
      light('#FFF0F6', '#A9D69A', 2.4, '#FFFFFF', 2, 3, 6, 4);
      tick = function (dt, t) {
        for (var j = 0; j < PN; j++) { var y = pp[j * 3 + 1] - pv[j * 2] * dt; if (y < 0.03) { y = 3.4; pp[j * 3] = (Math.random() - 0.5) * 6.4; } pp[j * 3 + 1] = y; pp[j * 3] += Math.sin(t * 1.3 + pv[j * 2 + 1]) * 0.16 * dt; }
        pg.attributes.position.needsUpdate = true;
      };
    } else {   // 房間一角
      var night = hr >= 19 || hr < 6, dusk = hr >= 17 && hr < 19;
      sky(['#3B3248', '#2C2638', '#201B2A', '#18141F']);
      var planks = K.tex(256, 256, function (g) {
        g.fillStyle = '#CDA67E'; g.fillRect(0, 0, 256, 256);
        for (var y = 0; y < 8; y++) { g.fillStyle = ['#C79E74', '#D2AD86', '#C9A27A', '#CFA880'][(y * 3) % 4]; g.fillRect(0, y * 32, 256, 31); g.fillStyle = '#B08A62'; g.fillRect(((y * 97) % 200) + 20, y * 32, 2, 31); g.fillRect(((y * 53) % 180) + 60, y * 32, 2, 31); }
      });
      planks.wrapS = planks.wrapT = T.RepeatWrapping; planks.repeat.set(3, 3);
      K.flat(G, new T.PlaneGeometry(7, 7), K.lam('#FFFFFF', { map: planks }), 0.4, 0, 0.9);
      K.add(G, new T.PlaneGeometry(7, 3.5), K.lam('#F3E8D8'), 0.4, 1.75, -2.6);
      K.add(G, new T.PlaneGeometry(7, 3.5), K.lam('#EADDC9'), -3.1, 1.75, 0.9).rotation.y = Math.PI / 2;
      var base = K.lam('#FFFFFF');
      K.add(G, K.box(7, 0.1, 0.04), base, 0.4, 0.05, -2.58); K.add(G, K.box(0.04, 0.1, 7), base, -3.08, 0.05, 0.9);
      // 窗
      K.add(G, K.box(1.5, 1.3, 0.06), base, 1.2, 1.85, -2.58);
      K.add(G, new T.PlaneGeometry(1.34, 1.14), K.bas(night ? '#232B5C' : dusk ? '#FFC7A0' : '#BFE6FF'), 1.2, 1.85, -2.545);
      K.add(G, K.box(0.04, 1.14, 0.02), base, 1.2, 1.85, -2.54); K.add(G, K.box(1.34, 0.04, 0.02), base, 1.2, 1.85, -2.54);
      if (night) K.add(G, new T.CircleGeometry(0.12, 20), K.bas('#FFF3C4'), 1.52, 2.14, -2.543);
      else K.add(G, new T.CircleGeometry(0.16, 20), K.bas('#FFFFFF', { transparent: true, opacity: 0.8 }), 0.9, 2.1, -2.543).scale.set(1.8, 0.8, 1);
      var curt = K.lam(mix(tint, '#FFFFFF', 0.5));
      K.add(G, K.box(0.3, 1.5, 0.06), curt, 0.36, 1.82, -2.5); K.add(G, K.box(0.3, 1.5, 0.06), curt, 2.04, 1.82, -2.5); K.add(G, K.cyl(0.02, 0.02, 2.1, 8), K.lam('#B58A62'), 1.2, 2.6, -2.5).rotation.z = Math.PI / 2;
      // 床
      K.add(G, K.box(1.2, 0.3, 2.2), K.lam('#B58E68'), -2.45, 0.15, -1.4); K.add(G, K.box(1.1, 0.16, 2.1), K.lam('#FFFFFF'), -2.45, 0.38, -1.4);
      K.add(G, K.box(1.12, 0.17, 1.3), K.lam(mix(tint, '#FFFFFF', 0.25)), -2.45, 0.385, -0.98); K.add(G, K.box(0.72, 0.12, 0.4), K.lam('#FFF4E6'), -2.45, 0.51, -2.2);
      K.add(G, K.box(1.2, 0.75, 0.08), K.lam('#B58E68'), -2.45, 0.5, -2.52);
      // 地毯、書桌、檯燈、盆栽、掛畫
      K.flat(G, new T.CircleGeometry(1.1, 40), K.lam(mix(tint, '#FFFFFF', 0.55)), 0, 0.006, 0.1);
      K.flat(G, new T.RingGeometry(0.86, 0.94, 40), K.lam(mix(tint, '#FFFFFF', 0.82)), 0, 0.008, 0.1);
      var wd = K.lam('#B58A62');
      K.add(G, K.box(1.1, 0.06, 0.55), wd, 2.2, 0.72, -2.2);
      [[-0.5, -0.22], [0.5, -0.22], [-0.5, 0.22], [0.5, 0.22]].forEach(function (q) { K.add(G, K.box(0.05, 0.7, 0.05), wd, 2.2 + q[0], 0.35, -2.2 + q[1]); });
      K.add(G, K.cyl(0.08, 0.1, 0.03, 12), K.lam('#3A3F5C'), 2.55, 0.765, -2.25); K.add(G, K.cyl(0.012, 0.012, 0.3, 6), K.lam('#3A3F5C'), 2.55, 0.9, -2.25);
      K.add(G, new T.ConeGeometry(0.16, 0.19, 16, 1, true), K.bas(night || dusk ? '#FFE2A8' : '#FFF4DC', { side: T.DoubleSide }), 2.55, 1.1, -2.25);
      K.add(G, K.cyl(0.1, 0.075, 0.15, 12), K.lam('#E9A87C'), 1.85, 0.825, -2.25);
      [[0, 0.16, 0], [0.07, 0.1, 0.04], [-0.07, 0.11, -0.03]].forEach(function (q) { K.add(G, K.sph(0.085, 10, 8), K.lam('#6FB07A'), 1.85 + q[0], 0.9 + q[1], -2.25 + q[2]); });
      [['#E46A6A', 0.07], ['#6A9FE4', 0.05], ['#F6C453', 0.06]].forEach(function (q, n) { K.add(G, K.box(q[1], 0.26, 0.19), K.lam(q[0]), 2.12 + n * 0.075, 0.88, -2.3); });
      K.add(G, K.box(0.7, 0.86, 0.04), K.lam('#8A6A4A'), -0.75, 1.95, -2.58);
      K.add(G, new T.PlaneGeometry(0.58, 0.74), K.bas('#FFFFFF', { map: K.tex(64, 80, function (g) { var gr = g.createLinearGradient(0, 0, 0, 80); gr.addColorStop(0, mix(tint, '#FFFFFF', 0.6)); gr.addColorStop(1, mix(tint, '#2A1E5C', 0.3)); g.fillStyle = gr; g.fillRect(0, 0, 64, 80); g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(44, 24, 9, 0, 6.3); g.fill(); g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.moveTo(0, 80); g.lineTo(22, 44); g.lineTo(40, 66); g.lineTo(52, 54); g.lineTo(64, 80); g.fill(); }) }), -0.75, 1.95, -2.555);
      if (night) { var pl = new T.PointLight('#FFD9A0', 7, 8, 1.6); pl.position.set(2.4, 1.25, -1.9); G.add(pl); light('#B9B5E0', '#5A5066', 2.3, '#E2E4FF', 1.4, 1.5, 3.5, 4.5); }
      else if (dusk) light('#FFE9D6', '#B89878', 2, '#FFD2A8', 1.7, 3, 3.5, 3);
      else light('#FFF6E8', '#C0A080', 2.4, '#FFFFFF', 1.9, 2.5, 4.5, 3.5);
    }
    return { group: G, tick: tick };
  }
  /** 建立 3D：失敗（沒有 WebGL）會丟錯，呼叫端留在靜態圖 */
  function m3Make(st, T) {
    var cv = document.createElement('canvas'), R = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: false, powerPreference: 'low-power' });
    var g = { canvas: cv, on: false, dead: false, raf: 0, t: 0, last: 0, az: 0.42, po: 1.36, dist: 4.5, sceneBag: [], figBag: [], fig: null, env: null, sceneKey: '', figKey: '', blink: 2, wave: 5, waveT: -1, pts: {}, still: X.reduced() };
    var scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, 0.1, 120), shBag = [], KS = m3Kit(T, shBag), LOOKAT = new T.Vector3(0, 0.8, 0);
    cv.className = 'xc-m3-canvas'; cv.setAttribute('aria-label', '3D 角色，可以拖曳旋轉、兩指縮放'); cv.setAttribute('role', 'img');
    X.hot(cv); cv.style.touchAction = 'none';
    if (T.SRGBColorSpace) R.outputColorSpace = T.SRGBColorSpace;
    R.setClearColor('#17131F', 1);
    KS.flat(scene, new T.CircleGeometry(0.5, 24), KS.bas('#FFFFFF', { transparent: true, depthWrite: false, map: KS.tex(64, 64, function (c2) { var gr = c2.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(20,10,30,.5)'); gr.addColorStop(1, 'rgba(20,10,30,0)'); c2.fillStyle = gr; c2.fillRect(0, 0, 64, 64); }) }), 0, 0.014, 0);
    function place() {
      var sp = Math.sin(g.po);
      cam.position.set(LOOKAT.x + g.dist * sp * Math.sin(g.az), LOOKAT.y + g.dist * Math.cos(g.po), LOOKAT.z + g.dist * sp * Math.cos(g.az));
      cam.lookAt(LOOKAT);
    }
    function pose(dt) {
      var f = g.fig, t = g.t;
      if (!f) return;
      var br = Math.sin(t * 1.7);
      f.body.scale.y = 1 + br * 0.014; f.head.position.y = 1.13 + br * 0.006;
      f.root.rotation.z = Math.sin(t * 0.7) * 0.012;
      // 頭會微微轉向鏡頭
      var want = clamp(Math.atan2(Math.sin(g.az), Math.cos(g.az)), -0.6, 0.6) * 0.55 + Math.sin(t * 0.5) * 0.1;
      f.head.rotation.y += (want - f.head.rotation.y) * Math.min(1, dt * 4);
      f.head.rotation.x = Math.sin(t * 0.9) * 0.03 - (g.po - 1.36) * 0.2; f.head.rotation.z = Math.sin(t * 0.37) * 0.045;
      // 眨眼
      g.blink -= dt;
      var k = g.blink < 0.13 ? Math.max(0.1, Math.abs(g.blink - 0.065) / 0.065) : 1;
      if (g.blink <= 0) g.blink = 2.4 + Math.random() * 3.2;
      f.eyes[0].scale.y = f.eyes[1].scale.y = 1.35 * k;
      // 偶爾揮手
      g.wave -= dt;
      if (g.wave <= 0 && g.waveT < 0) { g.waveT = 0; g.wave = 9 + Math.random() * 6; }
      var rest = 0.22 + Math.sin(t * 1.1) * 0.03, az = rest;
      if (g.waveT >= 0) {
        g.waveT += dt;
        var e = g.waveT < 0.4 ? g.waveT / 0.4 : g.waveT > 1.9 ? Math.max(0, (2.3 - g.waveT) / 0.4) : 1; e = e * e * (3 - 2 * e);
        az = rest + (2.45 + Math.sin(g.waveT * 10) * 0.26 - rest) * e;
        if (g.waveT >= 2.3) g.waveT = -1;
      }
      f.armR.rotation.z = az; f.armL.rotation.z = -0.22 - Math.sin(t * 1.1 + 1) * 0.03;
      f.armL.rotation.x = Math.sin(t * 0.8) * 0.05; f.armR.rotation.x = g.waveT >= 0 ? 0 : -Math.sin(t * 0.8) * 0.05;
    }
    function render(dt) { if (g.dead) return; pose(dt); if (g.env && g.env.tick) g.env.tick(dt, g.t); place(); R.render(scene, cam); }
    function frame(ts) {
      g.raf = 0;
      if (!g.on || g.dead) return;
      g.raf = requestAnimationFrame(frame);
      var d = ts - g.last;
      if (d < 30) return;                                   // 最多每秒約 30 格
      g.last = ts; d = Math.min(0.06, d / 1000); g.t += d; render(d);
    }
    g.run = function () {
      if (g.dead) return;
      if (g.still) { render(0); return; }                    // 減少動態：不跑待機動畫，只在互動時重畫
      if (g.on) return;
      g.on = true; g.last = performance.now() - 34; g.raf = requestAnimationFrame(frame);
    };
    g.halt = function () { g.on = false; if (g.raf) cancelAnimationFrame(g.raf); g.raf = 0; };
    g.poke = function () { if (!g.on && !g.dead && !g.frozen) render(0); };
    g.size = function (w, hh) {
      R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); R.setSize(Math.max(1, w), Math.max(1, hh), false);
      cam.aspect = w / hh; cam.updateProjectionMatrix(); g.poke();
    };
    g.set = function (c, sceneKey, L) {
      var fk = c.id + '|' + L.k + '|' + c.color;
      if (g.figKey !== fk) {
        if (g.fig) { scene.remove(g.fig.root); m3Free(g.figBag); }
        g.fig = m3Figure(T, m3Kit(T, g.figBag), c, L); scene.add(g.fig.root); g.figKey = fk;
      }
      var sk = sceneKey + '|' + c.color;
      if (g.sceneKey !== sk) {
        if (g.env) { scene.remove(g.env.group); m3Free(g.sceneBag); }
        g.env = m3Scene(T, m3Kit(T, g.sceneBag), sceneKey, c.color); scene.add(g.env.group); g.sceneKey = sk;
      }
      g.poke();
    };
    g.dispose = function () {
      if (g.dead) return;
      g.halt(); g.dead = true;
      m3Free(g.figBag); m3Free(g.sceneBag); m3Free(shBag);
      try { R.dispose(); } catch (e) { /* 略過 */ }
      try { R.forceContextLoss(); } catch (e) { /* 略過 */ }
      try { cv.remove(); } catch (e) { /* 略過 */ }
    };
    // 拖曳旋轉、兩指／滾輪縮放
    function span() { var k = Object.keys(g.pts); if (k.length < 2) return 0; var a = g.pts[k[0]], b = g.pts[k[1]]; return Math.hypot(a.x - b.x, a.y - b.y); }
    cv.addEventListener('pointerdown', function (e) { g.pts[e.pointerId] = { x: e.clientX, y: e.clientY }; try { cv.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ } g.span = span(); g.d0 = g.dist; });
    cv.addEventListener('pointermove', function (e) {
      var p = g.pts[e.pointerId];
      if (!p) return;
      var dx = e.clientX - p.x, dy = e.clientY - p.y, n = Object.keys(g.pts).length;
      p.x = e.clientX; p.y = e.clientY;
      if (n === 1) { g.az -= dx * 0.011; g.po = clamp(g.po - dy * 0.008, 0.72, 1.55); }
      else if (g.span > 0) { var sp2 = span(); if (sp2 > 0) g.dist = clamp(g.d0 * g.span / sp2, 2.5, 7); }
      g.poke();
    });
    function up(e) { delete g.pts[e.pointerId]; g.span = span(); g.d0 = g.dist; }
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', function (e) { e.preventDefault(); e.stopPropagation(); g.dist = clamp(g.dist * Math.exp(e.deltaY * 0.0012), 2.5, 7); g.poke(); }, { passive: false });
    cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); if (g.dead) return; if (g.onLost) g.onLost(); });
    return g;
  }
  function m3Stop(st) {
    st.gen = (st.gen || 0) + 1;
    if (st.g) { var g = st.g; st.g = null; g.dispose(); }
    if (st.root) st.root.classList.remove('live');
  }
  function m3Start(st) {
    var gen = ++st.gen;
    st.phase = 'boot';
    m3Three().then(function (T) {
      if (!st.alive || gen !== st.gen) return;
      var g = m3Make(st, T);
      g.onLost = function () { m3Stop(st); st.phase = 'fail'; st.msg = '3D 畫面被系統收回去了'; m3Ui(st); M3_SOLO.drop(st); };
      g.dist = st.ctx.w / st.ctx.h < 0.8 ? 5.2 : 4.5;
      g.set(st.c, m3SceneOf(st.ctx.cfg), lookGet(st.c.id)); g.size(st.ctx.w, st.ctx.h);
      st.g = g; st.phase = 'live'; X.clear(st.cvWrap); add(st.cvWrap, g.canvas); st.root.classList.add('live');
      if (!st.paused && st.live()) g.run(); else g.poke();
      m3Ui(st);
    }).catch(function (e) {
      if (!st.alive || gen !== st.gen) return;
      console.warn('[csx-char] 3D 開不起來', e && e.message);
      m3Stop(st); st.phase = 'fail'; st.msg = '這台裝置開不了 3D，先看靜態的樣子'; m3Ui(st); M3_SOLO.drop(st);
    });
  }
  function m3RoomSvg(c) {
    return s('svg', { class: 'xc-gp-bg', viewBox: '0 0 100 100', preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true' },
      s('rect', { width: 100, height: 100, fill: '#F3E8D8' }), s('rect', { y: 68, width: 100, height: 32, fill: '#CDA67E' }), s('path', { d: 'M0 68h100', stroke: '#fff', 'stroke-width': 1.6 }),
      s('path', { d: 'M0 78h100M0 89h100M22 68v10M61 68v10M40 78v11M82 78v11M14 89v11M55 89v11', stroke: '#B08A62', 'stroke-width': 0.5, opacity: 0.7 }),
      s('rect', { x: 60, y: 16, width: 28, height: 26, rx: 1, fill: '#BFE6FF', stroke: '#fff', 'stroke-width': 2 }), s('path', { d: 'M74 16v26M60 29h28', stroke: '#fff', 'stroke-width': 1.4 }),
      s('rect', { x: 54, y: 12, width: 7, height: 34, rx: 2, fill: mix(c.color, '#FFFFFF', 0.5) }), s('rect', { x: 87, y: 12, width: 7, height: 34, rx: 2, fill: mix(c.color, '#FFFFFF', 0.5) }),
      s('rect', { x: 12, y: 20, width: 18, height: 22, fill: mix(c.color, '#FFFFFF', 0.45), stroke: '#8A6A4A', 'stroke-width': 1.6 }),
      s('rect', { x: -4, y: 60, width: 26, height: 16, rx: 2, fill: '#B58E68' }), s('rect', { x: -4, y: 56, width: 25, height: 8, rx: 2, fill: mix(c.color, '#FFFFFF', 0.25) }),
      s('ellipse', { cx: 50, cy: 86, rx: 30, ry: 8, fill: mix(c.color, '#FFFFFF', 0.55) }));
  }
  function m3Thumb(st, scene, L) {
    var c = st.c, w = st.ctx.w, hh = st.ctx.h, fh = clamp(Math.min(hh * 0.68, w * 0.95), 56, 250);
    return [scene === 'room' ? m3RoomSvg(c) : gpBg(scene === 'roof' ? 'night' : scene, c.color, hash(c.id + scene) % 9973),
      s('svg', { class: 'xc-m3-fig', viewBox: '0 0 60 92', width: Math.round(fh * 60 / 92), height: Math.round(fh), 'aria-hidden': 'true' },
        s('ellipse', { cx: 30, cy: 87.5, rx: 17, ry: 3.4, fill: 'rgba(20,10,30,.28)' }), chibi({ hair: hairOf(c), look: L, pose: 'stand', eyes: 'open' }))];
  }
  function m3Say(st, text) {
    st.cap = text; clearTimeout(st.capT);
    if (st.capEl) { st.capEl.textContent = text; st.capEl.style.display = ''; }
    st.capT = st.later(function () { st.cap = ''; if (st.capEl) st.capEl.style.display = 'none'; }, 1700);
  }
  function m3Ui(st) {
    if (!st.ui) return;
    var ctx = st.ctx, c = st.c, ui = st.ui, w = ctx.w, wide = w >= 250, live = ctx.mode === 'live', ph = st.phase;
    X.clear(ui);
    var top = h('div.xc-m3-top', live ? st.swap(22) : X.avatar(c, 22), w >= 200 ? h('span.xc-m3-nm.xc-el', c.name) : null, h('i.csx-grow'), c.demo ? h('span.xc-tag.in.dk', '示範') : null);
    var mid = null;
    if (ph === 'wait') mid = h('button.xc-l2-pill', { type: 'button', onClick: function (e) { stop(e); M3_SOLO.take(st); st.phase = ''; st.draw(); } }, ic('play', 11), '點一下換到這裡轉');
    else if (ph === 'fail') mid = h('div.xc-l2-err', { role: 'status' }, h('span.xc-c3', st.msg || '3D 沒有開起來'), h('button.xc-l2-pill', { type: 'button', onClick: function (e) { stop(e); st.phase = ''; st.draw(); } }, '再試一次'));
    else if (ph === 'boot') mid = h('span.xc-m3-cap', '準備 3D…');
    var acts = live ? h('div.xc-m3-acts',
      h('button.xc-m3-b', { type: 'button', 'aria-label': '換服裝（現在是' + lookGet(c.id).n + '）', onClick: function (e) {
        stop(e);
        var cur = lookGet(c.id), i = LOOKS.indexOf(cur), n = LOOKS[(i + 1) % LOOKS.length];
        m3Say(st, n.n); lookSet(c.id, n.k); st.draw();
      } }, ic('shirt', 14), wide ? h('span', '服裝') : null),
      h('button.xc-m3-b', { type: 'button', 'aria-label': '換場景', onClick: function (e) {
        stop(e);
        var cur = m3SceneOf(ctx.cfg), i = M3_SCENES.findIndex(function (x) { return x[0] === cur; }), n = M3_SCENES[(i + 1) % M3_SCENES.length];
        m3Say(st, n[1]); ctx.set({ scene: n[0] });
      } }, ic('scene', 14), wide ? h('span', '場景') : null)) : null;
    st.capEl = h('span.xc-m3-cap.xc-el', { role: 'status', style: { display: st.cap ? '' : 'none' } }, st.cap || '');
    var bot = h('div.xc-m3-bot', st.capEl, h('i.csx-grow'), acts);
    add(ui, top, mid ? h('div.xc-m3-mid', mid) : h('i.csx-grow'), bot);
  }
  function drawM3(st) {
    var ctx = st.ctx, c = st.c, el = st.el, w = ctx.w, hh = ctx.h, scene = m3SceneOf(ctx.cfg), L = lookGet(c.id);
    if (!st.root) {
      st.thumb = h('div.xc-m3-thumb'); st.cvWrap = h('div.xc-m3-cv'); st.ui = h('div.xc-m3-ui');
      st.root = h('div.xc-fill.xc-m3', st.thumb, st.cvWrap, st.ui);
      X.clear(el); add(el, st.root);
    }
    var sig = c.id + '|' + c.color + '|' + scene + '|' + L.k + '|' + w + 'x' + hh;
    if (st.sig !== sig) {
      st.sig = sig; X.clear(st.thumb); add(st.thumb, m3Thumb(st, scene, L));
      if (st.g) { st.g.set(c, scene, L); st.g.size(w, hh); }
    }
    if (!st.live()) { if (st.g) { st.g.halt(); st.g.frozen = true; } else { st.gen = (st.gen || 0) + 1; st.phase = 'still'; } }
    else if (st.g) { st.g.frozen = false; st.phase = 'live'; if (!st.paused) st.g.run(); }
    else if (st.phase !== 'boot' && st.phase !== 'fail') { if (M3_SOLO.ask(st)) m3Start(st); else st.phase = 'wait'; }
    m3Ui(st);
  }
  X.reg('m3dwin', {
    name: '3D 角色窗', cat: 'char', size: 'L', desc: '可以轉著看的 Q 版 3D 角色，能換服裝與場景', mat: 'none',
    cfg: { cid: '', scene: 'room' }, fields: [['scene', 'choice', '場景', 'xc_scene']], opts: { xc_scene: M3_SCENES },
    mount: kit({
      init: function (st) {
        st.gen = 0; st.phase = ''; st.cap = '';
        st.yield = function () { m3Stop(st); st.phase = 'wait'; m3Ui(st); };
        st.gain = function () { if (st.alive && st.c) { st.phase = ''; st.draw(); } };
        st.onLook = function () { if (st.alive && st.c) st.draw(); };
        window.addEventListener('csx:look', st.onLook); window.addEventListener('storage', st.onLook);
      },
      char: function (st) { if (st.phase === 'fail') st.phase = ''; },
      draw: drawM3,
      pause: function (st, v) { if (!st.g) return; if (v) st.g.halt(); else if (st.live()) st.g.run(); },
      kill: function (st) { window.removeEventListener('csx:look', st.onLook); window.removeEventListener('storage', st.onLook); m3Stop(st); M3_SOLO.drop(st); }
    })
  });
  CSS.push(
    '.xc-m3{background:#17131F;box-shadow:inset 0 0 0 1px rgba(255,255,255,.16);color:#F4F6FF}',
    '.xc-m3-thumb{position:absolute;inset:0;overflow:hidden}.xc-m3.live .xc-m3-thumb{visibility:hidden}',
    '.xc-m3-fig{position:absolute;left:50%;bottom:9%;transform:translateX(-50%);display:block;filter:drop-shadow(0 2px 3px rgba(20,10,30,.25))}',
    '.xc-m3-cv{position:absolute;inset:0;display:none}.xc-m3.live .xc-m3-cv{display:block}',
    '.csx .xc-m3-canvas{position:absolute;left:0;top:0;width:100%;height:100%;display:block;outline:none;cursor:grab}',
    '.xc-m3-ui{position:absolute;inset:0;display:flex;flex-direction:column;padding:9px;gap:6px;pointer-events:none}.xc-m3-ui button{pointer-events:auto}',
    '.xc-m3-top,.xc-m3-bot{display:flex;align-items:center;gap:6px;min-width:0}.xc-m3-top .xc-swap{pointer-events:auto}',
    '.xc-m3-nm{max-width:60%;height:22px;padding:0 9px;border-radius:11px;font-size:11px;font-weight:800;line-height:22px;color:#fff;background:rgba(14,10,30,.46);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}',
    '.xc-m3-mid{flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;padding-bottom:4px}',
    '.xc-m3-acts{display:flex;gap:5px;flex:none}',
    '.csx .xc-m3-b{display:inline-flex;align-items:center;justify-content:center;gap:4px;min-width:28px;height:28px;padding:0 7px;border-radius:14px;font-size:11px;font-weight:800;color:#fff;background:rgba(14,10,30,.52);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);box-shadow:inset 0 0 0 1px rgba(255,255,255,.22)}',
    '.xc-m3-cap{max-width:100%;height:24px;padding:0 10px;border-radius:12px;font-size:11px;font-weight:800;line-height:24px;color:#fff;background:rgba(14,10,30,.56);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}'
  );

  X.css('char', CSS.join('\n'));
})();
