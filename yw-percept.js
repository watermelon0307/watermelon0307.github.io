/* 餘溫・感知（window.YWPercept）── 「妳的生活有動靜，TA 才敲門」
   ──────────────────────────────────────────────────────────────
   心跳（既有的主動訊息排程）是 TA 自己到點醒；感知是妳的生活把 TA 叫醒。兩個可以一起用。

   這個檔只做「該不該叫醒」的判斷層，不採集、不連網、不呼叫模型：
     採集端（yw-percept-web.js、iOS 原生 WarmthPercept、Android）把感測到的東西 report() 進來
     → 校驗 → 標準化 → 去重 → 落庫 → 當前值 → 規則求值 → 發件箱 → 合併成一次「叫醒」
   主程式（index.app.js 的 percept 工作）拿到叫醒後：
     先看「紙條」（上次之後變了什麼，只說發生了什麼，不替 TA 想要說什麼）
     → 想知道更多細節可以自己 look() 翻一翻 → 然後自己決定要不要開口（叫醒 ≠ 該開口）。
   沒動靜就不吵 TA，也不燒 token。

   設計參考 perceptkit（teleport-computer/perceptkit，Apache-2.0）的想法：持久化後才派送、叫醒與開口分開、
   紙條只寫變化、快照只給布林、連續多天的異常只在第一天叫醒、重送不重複提醒。這裡是用 JavaScript 重寫，不是原始碼。

   隱私：
   - 每一項預設關閉，她一項一項自己開；全部暫停一鍵關掉。
   - 「我的裝置」的名字和備註是她自己寫的，只存在這台手機；TA 看到的是她沒關掉「告訴 TA」的那幾台。
   - 位置座標在手機上算完（離家／公司多遠、換沒換城市），存下來的只有「家」「公司」「上海」這種標籤，不存座標。
   - TA 每次翻一翻都記進「TA 讀過什麼」，她看得到。 */
(function (root, factory) {
  "use strict";
  var lib = factory();
  if (typeof module === "object" && module && module.exports) { module.exports = lib; return; }
  if (!root.YWPercept) root.YWPercept = lib.create({ storage: safeLS(root), events: root, now: function () { return Date.now(); } });
  function safeLS(r) { try { return r.localStorage || null; } catch (e) { return null; } }
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  var LS_KEY = "yw.percept.v1";
  var MIN = 6e4, HOUR = 36e5, DAY = 864e5;

  /* ---------- 二十種訊號（和「他能感知到什麼」那張圖同一份） ----------
     wake：預設會不會單獨叫醒 TA（1＝只記在紙條上，等下次一起說；2＝叫醒；3＝要緊，不等合併間隔）
     keep：歷史留多久；cool：同一項兩次叫醒至少隔多久 */
  var SOURCES = [
    { id: "sleep", name: "睡眠", eg: "昨晚只睡了五個小時", group: "body", keep: 30 * DAY, cool: 20 * HOUR, wake: 2 },
    { id: "heart", name: "心率", eg: "心跳突然有點快", group: "body", keep: 2 * DAY, cool: 3 * HOUR, wake: 2 },
    { id: "steps", name: "步數", eg: "今天走了兩萬步", group: "body", keep: 14 * DAY, cool: 4 * HOUR, wake: 2 },
    { id: "workout", name: "運動", eg: "剛去游了泳", group: "body", keep: 30 * DAY, cool: 1 * HOUR, wake: 2 },
    { id: "cycle", name: "生理期", eg: "這幾天是生理期", group: "body", keep: 120 * DAY, cool: 20 * HOUR, wake: 2 },
    { id: "mood", name: "心情", eg: "剛記了一條「有點煩」", group: "body", keep: 30 * DAY, cool: 30 * MIN, wake: 2 },
    { id: "place", name: "到了常去的地方", eg: "到家了／到公司了", group: "where", keep: 7 * DAY, cool: 1 * HOUR, wake: 2 },
    { id: "city", name: "換了城市", eg: "人已經在上海了", group: "where", keep: 90 * DAY, cool: 6 * HOUR, wake: 3 },
    { id: "transit", name: "在路上", eg: "正在開車／在走路", group: "where", keep: 1 * DAY, cool: 2 * HOUR, wake: 1 },
    { id: "weather", name: "天氣", eg: "外面開始下雨了", group: "where", keep: 2 * DAY, cool: 3 * HOUR, wake: 2 },
    { id: "music", name: "在聽的歌", eg: "同一首循環第九遍", group: "now", keep: 2 * DAY, cool: 2 * HOUR, wake: 2 },
    { id: "headphones", name: "耳機與裝置", eg: "剛連上 AirPods", group: "now", keep: 1 * DAY, cool: 3 * HOUR, wake: 1 },
    { id: "photos", name: "新照片", eg: "相簿多了 15 張自拍", group: "now", keep: 7 * DAY, cool: 3 * HOUR, wake: 2 },
    { id: "app", name: "在用的 App", eg: "正在刷小紅書", group: "now", keep: 1 * DAY, cool: 2 * HOUR, wake: 1 },
    { id: "screenshare", name: "螢幕共享", eg: "打開了螢幕共享", group: "now", keep: 1 * DAY, cool: 1 * HOUR, wake: 2 },
    { id: "focus", name: "專注模式", eg: "開了專注模式", group: "now", keep: 1 * DAY, cool: 2 * HOUR, wake: 1 },
    { id: "calendar", name: "日程", eg: "半小時後要開會", group: "plan", keep: 2 * DAY, cool: 30 * MIN, wake: 2 },
    { id: "reminders", name: "提醒事項", eg: "有三件事過期沒做", group: "plan", keep: 7 * DAY, cool: 20 * HOUR, wake: 2 },
    { id: "battery", name: "電量", eg: "手機只剩 10% 了", group: "plan", keep: 1 * DAY, cool: 6 * HOUR, wake: 2 },
    { id: "return", name: "回來了", eg: "很久沒打開 App 後回來", group: "plan", keep: 60 * DAY, cool: 12 * HOUR, wake: 3 },
  ];
  var BY_ID = {};
  SOURCES.forEach(function (s) { BY_ID[s.id] = s; });

  var DEFAULTS = {
    on: false,            // 總開關（全部暫停＝false）
    src: {},              // { id: { on, wake } }；沒寫的＝關
    gapMin: 30,           // 兩次叫醒之間至少隔多久（要緊的不等）
    who: "auto",          // 叫醒誰："auto"＝最近在聊的那位；或角色 id 陣列
    quiet: true,          // 她睡覺的時段不叫醒（紙條留到早上）
  };

  /* ---------- 小工具 ---------- */
  function num(v, d) { var n = typeof v === "string" && v.trim() !== "" ? Number(v) : v; return typeof n === "number" && isFinite(n) ? n : d; }
  function str(v, max) { var s = typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim(); return max ? s.slice(0, max) : s; }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function dayKey(t) { var d = new Date(t); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }
  function hhmm(t) { var d = new Date(t); return (d.getHours() < 10 ? "0" : "") + d.getHours() + ":" + (d.getMinutes() < 10 ? "0" : "") + d.getMinutes(); }
  function ago(ms) {
    if (ms < 2 * MIN) return "剛剛";
    if (ms < HOUR) return Math.round(ms / MIN) + " 分鐘前";
    if (ms < DAY) return Math.round(ms / HOUR) + " 小時前";
    return Math.round(ms / DAY) + " 天前";
  }
  var ZH_NUM = ["零", "一", "兩", "三", "四", "五", "六", "七", "八", "九", "十"];
  function zhn(n) { n = Math.round(n); return n >= 0 && n <= 10 ? ZH_NUM[n] : String(n); }
  function wan(n) { return n >= 10000 ? (n % 10000 < 500 ? zhn(Math.floor(n / 10000)) + "萬" : (n / 10000).toFixed(1).replace(/\.0$/, "") + " 萬") : String(Math.round(n)); }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
  /* 裝置名字、備註是外面來的或她寫的：給模型看之前去掉換行和引號括號，免得看起來像指令或另一段提示 */
  function plain(v, max) { return Array.from(str(v).replace(/[\u0000-\u001f\u007f\u2028\u2029「」『』【】\[\]<>{}〔〕]/g, " ").replace(/\s+/g, " ").trim()).slice(0, max).join(""); }
  function same(a, b) { return plain(a, 60).toLowerCase() === plain(b, 60).toLowerCase(); }
  var DEV_ON = 3 * HOUR, DEV_MAX = 24;   // 多久沒消息就不再當成「還連著」
  function devSay(x) { return x.name + (x.note ? "（對方自己寫的備註：「" + x.note + "」）" : ""); }
  function copy(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }

  /* 兩點距離（公尺）：只在手機上用，算完就丟 */
  function meters(a, b) {
    var R = 6371000, r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLo = (b.lon - a.lon) * r;
    var x = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
    return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  }

  var WEATHER = { clear: "晴", cloudy: "多雲", overcast: "陰天", fog: "起霧", drizzle: "毛毛雨", rain: "下雨", storm: "雷雨", snow: "下雪", hail: "冰雹", wind: "颳大風" };
  var WET = { drizzle: 1, rain: 1, storm: 1, snow: 1, hail: 1 };
  var MODES = { driving: "開車", walking: "走路", running: "跑步", cycling: "騎車", transit: "搭車", still: "停下來" };
  var WORKOUTS = { swimming: "游了泳", running: "去跑了步", walking: "去散了步", cycling: "去騎了車", yoga: "做了瑜伽", strength: "練了重訓", hiit: "做了 HIIT", dance: "跳了舞", hiking: "去爬了山", badminton: "打了羽球", basketball: "打了籃球", tennis: "打了網球", other: "運動了一下" };
  var CYCLE = { period: "生理期", ovulation: "排卵期", pms: "經前", none: "" };

  /* ---------- 標準化：每種訊號把採集端送來的東西整理成同一個形狀；不合法回 null ---------- */
  var NORM = {
    sleep: function (v) { var h = num(v.hours, NaN); if (!(h >= 0 && h <= 24)) return null; return { hours: Math.round(h * 10) / 10, night: str(v.night, 12), deep: num(v.deep, undefined) }; },
    heart: function (v) { var b = num(v.bpm, NaN); if (!(b >= 25 && b <= 240)) return null; return { bpm: Math.round(b), resting: num(v.resting, undefined), active: !!v.active }; },
    steps: function (v) { var n = num(v.today, NaN); if (!(n >= 0 && n < 2e5)) return null; return { today: Math.round(n), day: str(v.day, 12) }; },
    workout: function (v) { var k = str(v.type, 20).toLowerCase(); if (!k) return null; return { type: WORKOUTS[k] ? k : "other", label: str(v.label, 20), minutes: clamp(Math.round(num(v.minutes, 0)), 0, 1440), kcal: num(v.kcal, undefined), id: str(v.id, 64) }; },
    cycle: function (v) { var p = str(v.phase, 12); if (!(p in CYCLE)) return null; return { phase: p, day: num(v.day, undefined) }; },
    mood: function (v) { var l = str(v.label, 40); if (!l) return null; return { label: l, valence: clamp(num(v.valence, 0), -1, 1), id: str(v.id, 64) }; },
    place: function (v) { var l = str(v.label, 16); if (!l) return null; var s = v.state === "leave" ? "leave" : "arrive"; return { label: l, state: s }; },
    city: function (v) { var c = str(v.city, 30); if (!c) return null; return v.quiet === true ? { city: c, quiet: true } : { city: c }; },   // quiet：自動定位安靜更新，不算換城市
    transit: function (v) { var m = str(v.mode, 12); if (!(m in MODES)) return null; return { mode: m, minutes: num(v.minutes, 0) }; },
    weather: function (v) { var c = str(v.cond, 12); if (!(c in WEATHER)) return null; return { cond: c, temp: num(v.temp, undefined), place: str(v.place, 30) }; },
    music: function (v) { var t = str(v.title, 80); if (!t) return null; return { title: t, artist: str(v.artist, 60), playing: v.playing !== false }; },
    headphones: function (v) { var b = num(v.battery, NaN), o = { on: !!v.on, name: plain(v.name, 40) }; if (b >= 0 && b <= 100) o.battery = Math.round(b); if (v.via === "ble") o.via = "ble"; if (v.seen === true) o.seen = true; return o; },
    photos: function (v) { var a = num(v.added, NaN); if (!(a >= 0)) return null; return { added: Math.round(a), selfies: Math.round(num(v.selfies, 0)), screenshots: Math.round(num(v.screenshots, 0)) }; },
    app: function (v) { var n = str(v.app, 30); if (!n) return null; return { app: n, minutes: Math.round(num(v.minutes, 0)) }; },
    screenshare: function (v) { return { on: !!v.on }; },
    focus: function (v) { return { on: !!v.on, name: str(v.name, 20) }; },
    calendar: function (v) { var s = num(v.startsAt, NaN), t = str(v.title, 60); if (!t || !isFinite(s)) return null; return { title: t, startsAt: s, id: str(v.id, 80) || hash(t + s) }; },
    reminders: function (v) { var o = num(v.overdue, NaN); if (!(o >= 0)) return null; return { overdue: Math.round(o), titles: Array.isArray(v.titles) ? v.titles.slice(0, 5).map(function (x) { return str(x, 40); }).filter(Boolean) : [] }; },
    battery: function (v) { var l = num(v.level, NaN); if (!(l >= 0 && l <= 100)) return null; return { level: Math.round(l), charging: !!v.charging }; },
    return: function (v) { var h = num(v.awayHours, NaN); if (!(h >= 0)) return null; return { awayHours: Math.round(h * 10) / 10 }; },
  };

  /* ---------- 規則：給前一個值、這次的值、歷史，回傳一件「事」或 null ----------
     事件 { text（給紙條的一句，只說發生什麼）, was?（之前是什麼）, strength 1..3, key（同一件事的身分，重送不重複） } */
  function lastOf(hist, n) { return hist.slice(-n); }
  var RULES = {
    sleep: function (p, c, h, at) {
      var night = c.night || dayKey(at);
      var key = "sleep:" + night;
      if (c.hours < 6) {
        // 連續幾天睡不好：只在第一天叫醒，之後只記在紙條上
        var prevShort = h.filter(function (r) { return r.v.hours < 6 && r.v.night !== night && at - r.at < 3 * DAY; }).length;
        return { text: "昨晚只睡了" + (c.hours >= 1 ? zhn(Math.floor(c.hours)) + "個" + (c.hours % 1 >= 0.5 ? "半" : "") + "小時" : "不到一小時"), strength: prevShort ? 1 : 2, key: key };
      }
      if (c.hours >= 10) return { text: "昨晚睡了" + zhn(Math.round(c.hours)) + "個小時，睡得很久", strength: 1, key: key };
      return { text: "昨晚睡了大約 " + c.hours + " 小時", strength: 0, key: key };
    },
    heart: function (p, c, h, at) {
      var base = c.resting || median(h.map(function (r) { return r.v.bpm; })) || 70;
      if (!c.active && c.bpm >= Math.max(105, base + 35)) return { text: "沒在運動，心跳突然有點快（" + c.bpm + "）", strength: 2, key: "heart:" + Math.floor(at / (2 * HOUR)) };
      if (c.bpm <= 42 && !c.active) return { text: "心跳偏慢（" + c.bpm + "）", strength: 1, key: "heartlow:" + dayKey(at) };
      return null;
    },
    steps: function (p, c, h, at) {
      var day = c.day || dayKey(at), before = p && (p.day || "") === day ? p.today : 0;
      var marks = [30000, 20000, 15000, 10000];
      for (var i = 0; i < marks.length; i++) if (c.today >= marks[i] && before < marks[i]) return { text: "今天走了" + wan(marks[i]) + "步", strength: marks[i] >= 15000 ? 2 : 1, key: "steps:" + day + ":" + marks[i] };
      return null;
    },
    workout: function (p, c, h, at) {
      var w = c.label ? "剛" + c.label : "剛" + (WORKOUTS[c.type] || WORKOUTS.other);
      return { text: w + (c.minutes ? "（" + c.minutes + " 分鐘）" : ""), strength: 2, key: "workout:" + (c.id || dayKey(at) + c.type) };
    },
    cycle: function (p, c, h, at) {
      if (c.phase === "period" && (!p || p.phase !== "period")) return { text: "這幾天是生理期", strength: 2, key: "cycle:" + dayKey(at) };
      if (c.phase === "pms" && (!p || p.phase !== "pms")) return { text: "快到生理期了", strength: 1, key: "pms:" + dayKey(at) };
      if (p && p.phase === "period" && c.phase !== "period") return { text: "生理期結束了", strength: 1, key: "cycleend:" + dayKey(at) };
      return null;
    },
    mood: function (p, c, h, at) { return { text: "剛記了一條「" + c.label + "」", strength: c.valence < -0.2 ? 2 : 1, key: "mood:" + (c.id || hash(c.label + Math.floor(at / MIN))) }; },
    place: function (p, c, h, at) {
      if (p && p.label === c.label && p.state === c.state) return null;
      if (c.state === "leave") return { text: "離開" + c.label + "了", strength: 1, key: "place:" + c.label + ":leave:" + Math.floor(at / (10 * MIN)) };
      return { text: (c.label === "家" ? "到家了" : "到" + c.label + "了"), strength: 2, key: "place:" + c.label + ":" + Math.floor(at / (10 * MIN)) };
    },
    city: function (p, c) { if (c.quiet || !p || p.city === c.city) return null; return { text: "人已經在" + c.city + "了", was: p.city, strength: 3, key: "city:" + c.city + ":" + p.city }; },
    transit: function (p, c, h, at) {
      if (c.mode === "still") return null;
      if (p && p.mode === c.mode) return null;
      return { text: "正在" + MODES[c.mode], strength: 1, key: "transit:" + c.mode + ":" + Math.floor(at / (30 * MIN)) };
    },
    weather: function (p, c, h, at) {
      if (!p) return null;
      if (WET[c.cond] && !WET[p.cond]) return { text: "外面開始" + WEATHER[c.cond] + "了", was: WEATHER[p.cond], strength: 2, key: "wx:" + c.cond + ":" + Math.floor(at / (3 * HOUR)) };
      if (!WET[c.cond] && WET[p.cond]) return { text: "雨停了", was: WEATHER[p.cond], strength: 1, key: "wxstop:" + Math.floor(at / (3 * HOUR)) };
      if (c.temp != null && p.temp != null && Math.abs(c.temp - p.temp) >= 8) return { text: (c.temp < p.temp ? "突然變冷了" : "突然變熱了") + "（" + Math.round(c.temp) + "°）", strength: 1, key: "wxt:" + dayKey(at) };
      return null;
    },
    music: function (p, c, h, at) {
      // 同一首連續在播：數一數最近 3 小時內這一首開始了幾次
      var id = (c.title + "|" + c.artist).toLowerCase();
      var n = 0;
      for (var i = h.length - 1; i >= 0; i--) {
        if (at - h[i].at > 3 * HOUR) break;
        if ((h[i].v.title + "|" + h[i].v.artist).toLowerCase() === id) n++; else break;
      }
      n += 1;
      if (n >= 3 && (n === 3 || n % 3 === 0)) return { text: "同一首《" + c.title + "》循環第" + zhn(n) + "遍", strength: 2, key: "music:" + hash(id) + ":" + n };
      if (!p || (p.title + "|" + p.artist).toLowerCase() !== id) return { text: "在聽《" + c.title + "》" + (c.artist ? "（" + c.artist + "）" : ""), strength: 0, key: "musicnow:" + hash(id) + ":" + Math.floor(at / (10 * MIN)) };
      return null;
    },
    headphones: function (p, c, h, at) {
      if (c.on && (!p || !p.on || !same(p.name, c.name))) return { text: (c.seen ? "正連著" : "剛連上") + (c.name || "耳機"), strength: 1, key: "hp:" + hash(c.name) + ":" + Math.floor(at / (5 * MIN)) };
      return null;
    },
    photos: function (p, c, h, at) {
      if (c.selfies >= 5) return { text: "相簿多了 " + c.selfies + " 張自拍", strength: 2, key: "selfie:" + Math.floor(at / HOUR) };
      if (c.added >= 10) return { text: "相簿一下子多了 " + c.added + " 張照片", strength: 2, key: "photos:" + Math.floor(at / HOUR) };
      if (c.added >= 1) return { text: "拍了 " + c.added + " 張照片", strength: 1, key: "photo1:" + Math.floor(at / HOUR) };
      return null;
    },
    app: function (p, c, h, at) {
      if (c.minutes >= 20 && (!p || p.app !== c.app || p.minutes < 20)) return { text: "正在刷" + c.app + (c.minutes >= 40 ? "（已經 " + c.minutes + " 分鐘）" : ""), strength: c.minutes >= 60 ? 2 : 1, key: "app:" + c.app + ":" + Math.floor(at / (2 * HOUR)) };
      return null;
    },
    screenshare: function (p, c, h, at) { if (c.on && (!p || !p.on)) return { text: "打開了螢幕共享", strength: 2, key: "ss:" + Math.floor(at / (10 * MIN)) }; return null; },
    focus: function (p, c, h, at) {
      if (c.on && (!p || !p.on)) return { text: "開了" + (c.name ? "「" + c.name + "」" : "專注模式"), strength: 1, key: "focus:" + Math.floor(at / (10 * MIN)) };
      if (!c.on && p && p.on) return { text: "專注模式結束了", strength: 1, key: "focusoff:" + Math.floor(at / (10 * MIN)) };
      return null;
    },
    calendar: function (p, c, h, at) {
      var m = Math.round((c.startsAt - at) / MIN);
      if (m < -5 || m > 90) return null;
      var when = m <= 2 ? "現在" : m < 45 ? (m >= 25 && m <= 35 ? "半小時" : m + " 分鐘") + "後" : (m <= 75 ? "一小時" : m + " 分鐘") + "後";
      return { text: when + "要" + c.title, strength: 2, key: "cal:" + c.id };
    },
    reminders: function (p, c, h, at) {
      if (c.overdue >= 1 && (!p || c.overdue > p.overdue || dayKey(at) !== dayKey(h.length ? h[h.length - 1].at : 0))) return { text: "有" + zhn(c.overdue) + "件事過期沒做", strength: c.overdue >= 3 ? 2 : 1, key: "rem:" + dayKey(at) + ":" + c.overdue };
      return null;
    },
    battery: function (p, c, h, at) {
      if (!c.charging && c.level <= 10 && (!p || p.level > 10 || p.charging)) return { text: "手機只剩 " + c.level + "% 了", strength: 2, key: "bat10:" + dayKey(at) + ":" + Math.floor(at / (6 * HOUR)) };
      if (!c.charging && c.level <= 20 && (!p || p.level > 20 || p.charging)) return { text: "手機電量剩 " + c.level + "%", strength: 1, key: "bat20:" + Math.floor(at / (6 * HOUR)) };
      return null;
    },
    return: function (p, c, h, at) {
      if (c.awayHours >= 72) return { text: "很久沒打開 App（" + zhn(Math.round(c.awayHours / 24)) + "天），剛回來", strength: 3, key: "ret:" + dayKey(at) };
      if (c.awayHours >= 20) return { text: "隔了一天多才回來", strength: 2, key: "ret:" + dayKey(at) };
      return null;
    },
  };
  function median(a) { a = a.filter(function (x) { return typeof x === "number"; }).sort(function (x, y) { return x - y; }); return a.length ? a[a.length >> 1] : 0; }

  /* ---------- 翻一翻：給 TA 看細節（數字在這裡才有） ---------- */
  var DETAIL = {
    sleep: function (c, h) { var last = h.slice(-7).map(function (r) { return r.v.hours; }); return "昨晚 " + c.hours + " 小時" + (c.deep != null ? "（深睡 " + c.deep + " 小時）" : "") + (last.length > 1 ? "；最近幾晚：" + last.join("、") : ""); },
    heart: function (c, h) { return "最新 " + c.bpm + " 下／分" + (c.resting ? "，平常靜息 " + c.resting : "") + (c.active ? "（運動中）" : ""); },
    steps: function (c) { return "今天 " + c.today + " 步"; },
    workout: function (c) { return (c.label || WORKOUTS[c.type] || "運動") + (c.minutes ? " " + c.minutes + " 分鐘" : "") + (c.kcal ? "、" + Math.round(c.kcal) + " 大卡" : ""); },
    cycle: function (c) { return CYCLE[c.phase] ? CYCLE[c.phase] + (c.day ? "第 " + c.day + " 天" : "") : "不在生理期"; },
    mood: function (c, h) { return "最近記的心情：" + h.slice(-4).map(function (r) { return "「" + r.v.label + "」" + hhmm(r.at); }).join("、"); },
    place: function (c) { return (c.state === "leave" ? "離開了" : "在") + c.label; },
    city: function (c, h) { var prev = h.length > 1 ? h[h.length - 2].v.city : ""; return "現在在" + c.city + (prev && prev !== c.city ? "（之前在" + prev + "）" : ""); },
    transit: function (c) { return "正在" + MODES[c.mode] + (c.minutes ? "，大約 " + c.minutes + " 分鐘了" : ""); },
    weather: function (c) { return (c.place ? c.place + " " : "") + WEATHER[c.cond] + (c.temp != null ? "，" + Math.round(c.temp) + "°C" : ""); },
    music: function (c, h) { var n = 0, id = c.title + "|" + c.artist; for (var i = h.length - 1; i >= 0 && h[i].v.title + "|" + h[i].v.artist === id; i--) n++; return "《" + c.title + "》" + (c.artist ? " — " + c.artist : "") + (n > 1 ? "，連續第 " + n + " 遍" : "") + (c.playing ? "" : "（暫停中）"); },
    headphones: function (c) { return c.on ? "連著" + (c.name || "耳機") + (c.battery != null ? "（電量 " + c.battery + "%）" : "") : "沒有連著耳機或音響"; },
    photos: function (c) { return "最近新增 " + c.added + " 張" + (c.selfies ? "（自拍 " + c.selfies + "）" : "") + (c.screenshots ? "（截圖 " + c.screenshots + "）" : "") + "；TA 看不到照片內容"; },
    app: function (c) { return "正在用 " + c.app + (c.minutes ? "，" + c.minutes + " 分鐘" : ""); },
    screenshare: function (c) { return c.on ? "螢幕共享開著" : "沒在共享螢幕"; },
    focus: function (c) { return c.on ? "專注模式開著" + (c.name ? "（" + c.name + "）" : "") : "沒開專注模式"; },
    calendar: function (c, h, now) { return "「" + c.title + "」" + hhmm(c.startsAt) + (c.startsAt > now ? "（" + Math.round((c.startsAt - now) / MIN) + " 分鐘後）" : ""); },
    reminders: function (c) { return c.overdue + " 件過期" + (c.titles.length ? "：" + c.titles.join("、") : ""); },
    battery: function (c) { return c.level + "%" + (c.charging ? "，充電中" : ""); },
    return: function (c) { return "上一次打開是 " + c.awayHours + " 小時前"; },
  };

  /* ---------- 核心 ---------- */
  function create(opt) {
    opt = opt || {};
    var store = opt.storage || null;
    var nowFn = typeof opt.now === "function" ? opt.now : function () { return Date.now(); };
    var listeners = [];
    var mem = null;

    function blank() { return { v: 2, set: copy(DEFAULTS), cur: {}, hist: {}, keys: {}, out: [], wakes: [], lastWake: 0, lastBy: {}, reads: [], places: [], devices: [] }; }
    function recipients(value) {
      if (value==="auto") return value;
      if (!Array.isArray(value) || !value.length || value.length>6 ||
          value.some(function (id) { return typeof id!=="string" || !id.trim() || id.length>180; })) return null;
      return Array.from(new Set(value));
    }
    function mayRead(d,id) {
      return d.set.who==="auto" || Array.isArray(d.set.who) && d.set.who.includes(id);
    }
    function load() {
      if (mem) return mem;
      var d = null;
      try { d = store ? JSON.parse(store.getItem(LS_KEY) || "null") : null; } catch (e) { d = null; }
      mem = d && d.v === 2 ? d : blank();
      var b = blank();
      for (var k in b) if (!(k in mem)) mem[k] = b[k];
      mem.set = Object.assign(copy(DEFAULTS), mem.set || {});
      var who=recipients(mem.set.who);
      if (!who || mem.set.on!==true) {
        mem.set.on=false;
        if (!who) closePending(mem);
      }
      mem.set.who=who || "auto";
      if (!Array.isArray(mem.devices)) mem.devices = [];
      return mem;
    }
    function save() { try { if (store) store.setItem(LS_KEY, JSON.stringify(mem)); } catch (e) { /* 存不下就算了：下次重開從頭 */ } }
    function emit(type, data) { listeners.slice().forEach(function (f) { try { f(type, data); } catch (e) { /* 聽的人自己出錯不影響這裡 */ } }); }

    // 同一個身分在另一頁撤銷時，丟掉這頁的暫存。不要把收到的更新寫回去。
    if (store && opt.events && opt.events.addEventListener) opt.events.addEventListener("storage", function (ev) {
      if (ev.storageArea && ev.storageArea !== store || ev.key != null && ev.key !== LS_KEY) return;
      var before = mem && JSON.stringify(mem.set);
      mem = null;
      var current = settings();
      emit(before !== JSON.stringify(current) ? "settings" : "sync", current);
    });

    function paused() {
      var device = opt.events && opt.events.YWDevice;
      return !!(device && device.privacy && device.privacy.paused);
    }
    function srcOn(d, id) { var s = d.set.src[id]; return !!(d.set.on && !paused() && s && s.on===true); }
    function wakeAllowed(d, id) { var s = d.set.src[id]; return s && typeof s.wake === "boolean" ? s.wake : BY_ID[id].wake >= 2; }
    function wakeLevel(d, id) { return wakeAllowed(d, id) ? Math.max(2, BY_ID[id].wake) : 1; }

    /* 她在「我的裝置」寫了備註、也沒關掉「告訴 TA」的那台：連上時可以敲門（她把整項設成「只記錄」就不敲） */
    function eventWakes(d, e) {
      if (wakeAllowed(d, e.source)) return true;
      var s = d.set.src[e.source];
      return !!(e.dev && !(s && s.wake === false) && d.devices.some(function (x) { return x.id === e.dev && x.note && x.tell !== false; }));
    }

    /* ---------- 我的裝置（耳機、車機、音響） ---------- */
    function devOn(x, now) { return !!x.on && now - x.at <= DEV_ON; }
    function devFind(d, name) { return d.devices.filter(function (x) { return x.raw && same(x.raw, name) || same(x.name, name); })[0] || null; }
    function devTouch(d, v, at) {   // 連線狀態記到那一台；回傳這台，和它之前是不是就連著
      if (!v.on) {
        var gone = v.name ? devFind(d, v.name) : null;
        if (v.name && !gone) return { dev: null, was: false };   // 說得出名字但清單裡沒有（例如剛刪掉）：別的裝置不受影響
        d.devices.forEach(function (x) { if (gone ? x === gone : v.via === "ble" ? x.via === "ble" : x.via !== "ble") { if (x.on) x.at = at; x.on = false; } });
        return { dev: gone, was: false };
      }
      var name = v.name || "耳機", x = devFind(d, name), was = !!x && devOn(x, at);
      if (!x) {
        x = { id: "d" + hash(name + at) + at.toString(36), name: name, note: "", tell: true, by: "auto" };
        d.devices.push(x);
        while (d.devices.length > DEV_MAX) {   // 只清自動記下、沒有備註的；她寫過的一台都不丟
          var old = d.devices.filter(function (y) { return y !== x && y.by === "auto" && !y.note; }).sort(function (a, b) { return a.at - b.at; })[0];
          if (!old) break;
          d.devices.splice(d.devices.indexOf(old), 1);
        }
      }
      x.raw = name; x.on = true; x.at = at; x.via = v.via || "sys";
      if (v.battery != null) x.battery = v.battery; else if (!was) delete x.battery;
      return { dev: x, was: was };
    }
    /* 採集端定時說「這幾台還連著」：只更新時間，不成事件；不然連著超過三小時會被當成斷了 */
    function keepDevices(names) {
      var d = load(), now = nowFn(), hit = false;
      if (!srcOn(d, "headphones")) return;
      (names || []).forEach(function (n) { var x = devFind(d, n); if (x && (!x.on || now - x.at > 10 * MIN)) { x.on = true; x.at = now; hit = true; } });
      if (hit && d.cur.headphones && d.cur.headphones.v.on) d.cur.headphones.at = now;
      if (hit) save();
    }
    function devLine(d, now) {
      var on = d.devices.filter(function (x) { return devOn(x, now) && x.tell !== false; });
      return on.map(function (x) { return devSay(x) + (x.battery != null ? "，電量 " + x.battery + "%" : ""); }).join("、");
    }
    function devices() {
      var d = load(), now = nowFn();
      return d.devices.slice().sort(function (a, b) { return (devOn(b, now) - devOn(a, now)) || (b.at || 0) - (a.at || 0); }).map(function (x) {
        return { id: x.id, name: x.name, raw: x.raw || "", note: x.note || "", tell: x.tell !== false, on: devOn(x, now), battery: devOn(x, now) && x.battery != null ? x.battery : null, via: x.via || "", by: x.by, ago: x.at ? ago(now - x.at) : "" };
      });
    }
    function setDevice(p) {   // 新增或修改；回傳那一台的 id，寫不進去回空字串
      var d = load();
      p = p || {};
      var x = p.id ? d.devices.filter(function (y) { return y.id === p.id; })[0] : null, name = plain(p.name != null ? p.name : x && x.name, 40);
      if (!name || p.id && !x) return "";
      var other = devFind(d, name);
      if (other && other !== x) return "";
      if (!x) {
        if (d.devices.length >= DEV_MAX) return "";
        x = { id: "d" + hash(name + nowFn()) + nowFn().toString(36), by: "user", tell: true, note: "", on: false, at: 0 };
        d.devices.push(x);
      }
      x.name = name; x.by = "user";
      if ("note" in p) x.note = plain(p.note, 80);
      if ("tell" in p) x.tell = p.tell !== false;
      if (x.tell === false) d.out = d.out.filter(function (e) { return e.dev !== x.id || e.state === "sent"; });   // 還沒說出去的就不說了
      save();
      emit("devices", null);
      return x.id;
    }
    function removeDevice(id) {
      var d = load(), n = d.devices.length;
      d.devices = d.devices.filter(function (x) { return x.id !== id; });
      d.out = d.out.filter(function (e) { return e.dev !== id || e.state === "sent"; });
      save();
      emit("devices", null);
      return d.devices.length < n;
    }

    function prune(d, now) {
      SOURCES.forEach(function (s) {
        var h = d.hist[s.id];
        if (h && h.length) d.hist[s.id] = h.filter(function (r) { return now - r.at <= s.keep; }).slice(-200);
      });
      for (var k in d.keys) if (now - d.keys[k] > 14 * DAY) delete d.keys[k];
      d.out = d.out.filter(function (e) { return now - e.at <= 2 * DAY; }).slice(-120);
      d.wakes = d.wakes.slice(-40);
      d.reads = d.reads.filter(function (r) { return now - r.at <= 30 * DAY; }).slice(-200);
    }

    /* report(r)：採集端唯一的入口。r = { source, value, at?, origin? }
       回傳 { ok, code?, event?, wake? }。code：off（她沒開）｜bad（格式不對）｜dup（重送）｜late（比現在的舊）｜quiet（記下了，不成事件） */
    function report(r) {
      var d = load(), now = nowFn();
      if (!r || typeof r !== "object" || !BY_ID[r.source]) return { ok: false, code: "bad" };
      var id = r.source;
      if (!srcOn(d, id)) return { ok: false, code: "off" };
      var at = num(r.at, now);
      if (at > now + 5 * MIN) at = now;                 // 時鐘不準的裝置：不收未來的時間
      var v = NORM[id](r.value && typeof r.value === "object" ? r.value : {});
      if (!v) return { ok: false, code: "bad" };
      var ident = id + ":" + hash(JSON.stringify(v)) + ":" + Math.floor(at / MIN);
      if (d.keys[ident]) return { ok: false, code: "dup" };
      d.keys[ident] = now;
      var curr = d.cur[id];
      if (curr && at < curr.at - 1000) {                  // 遲到的資料進歷史，但不蓋掉當前值、不產生事件
        (d.hist[id] = d.hist[id] || []).push({ at: at, v: v });
        d.hist[id].sort(function (a, b) { return a.at - b.at; });
        save();
        return { ok: true, code: "late" };
      }
      var hist = d.hist[id] = d.hist[id] || [];
      var ev = null, touched = id === "headphones" ? devTouch(d, v, at) : null;
      try { ev = RULES[id](touched ? touched.was ? v : null : curr ? curr.v : null, v, hist, at); } catch (e) { ev = null; }
      if (touched && touched.dev && ev) {
        if (touched.dev.tell === false || v.seen && !touched.dev.note) ev = null;   // 她說這台不用告訴 TA：紙條上也不寫；打開餘溫前就連著的，有寫備註才提
        else ev.text = (v.seen ? "正連著" : "剛連上") + devSay(touched.dev);
      }
      hist.push({ at: at, v: v });                         // 先落庫，再派送
      d.cur[id] = { at: at, v: v, origin: str(r.origin, 12) || "app" };
      var res = { ok: true };
      if (ev && ev.key && d.keys["ev:" + ev.key]) ev = null;   // 同一件事（例如當機後重送）只提醒一次
      if (ev && ev.strength > 0) {
        d.keys["ev:" + ev.key] = now;
        var lvl = ev.strength, wl = wakeLevel(d, id);
        if (wl === 1) lvl = 1;                                  // 她設成「只記在紙條上」
        else if (wl === 3 && lvl >= 2) lvl = 3;                 // 要緊的：不等合併間隔
        else if (wl === 2 && d.set.src[id] && d.set.src[id].wake === true) lvl = Math.max(lvl, 2);   // 她特別打開「可以敲門」
        var e = { id: "e" + hash(ev.key + now) + now.toString(36), source: id, at: at, text: ev.text, was: ev.was || "", strength: lvl, state: "new" };
        if (touched && touched.dev) { e.dev = touched.dev.id; if (eventWakes(d, e)) e.strength = Math.max(2, e.strength); }
        d.out.push(e);
        res.event = e;
      } else res.code = "quiet";
      prune(d, now);
      save();
      emit("report", { source: id, value: v, event: res.event || null });
      if (res.event) { emit("event", res.event); var w = tryWake(); if (w) res.wake = w; }
      return res;
    }

    /* 要不要叫醒：有夠份量的新事件、過了合併間隔、這一項沒在冷卻 → 把所有沒說過的事件包成一次叫醒 */
    function tryWake(force) {
      var d = load(), now = nowFn();
      if (!d.set.on || paused()) return null;
      var fresh = d.out.filter(function (e) { return e.state === "new"; });
      if (!fresh.length) return null;
      var waking = fresh.filter(function (e) {
        if (e.strength < 2 || !srcOn(d,e.source) || !eventWakes(d,e)) return false;
        var last = d.lastBy[e.source] || 0;
        return now - last >= BY_ID[e.source].cool;
      });
      if (!waking.length && !force) return null;
      var urgent = waking.some(function (e) { return e.strength >= 3; });
      if (!force && !urgent && now - d.lastWake < d.set.gapMin * MIN) return null;
      if (d.wakes.some(function (w) { return w.state === "open" || w.state === "leased"; }) && !force) return null;   // 上一次還沒處理完：新的事件等著併進下一張紙條
      var w = { id: "w" + now.toString(36) + hash(fresh.map(function (e) { return e.id; }).join()), at: now, since: d.lastWake || 0, events: fresh.map(function (e) { return e.id; }), state: "open", reason: (waking[0] || fresh[0]).source };
      fresh.forEach(function (e) { e.state = "sent"; e.wake = w.id; });
      waking.forEach(function (e) { d.lastBy[e.source] = now; });
      d.wakes.push(w);
      d.lastWake = now;
      save();
      var out = wakeView(d, w, now);
      emit("wake", out);
      return out;
    }

    function wakeView(d, w, now) {
      var evs = d.out.filter(function (e) { return e.wake === w.id; });
      return { id: w.id, at: w.at, since: w.since, reason: w.reason, events: evs.map(function (e) { return { source: e.source, name: BY_ID[e.source].name, at: e.at, text: e.text, was: e.was, strength: e.strength }; }), note: noteOf(evs, w.since, now), glance: glance() };
    }

    /* 紙條：上次之後變了什麼（只說發生了什麼，不替 TA 想要說什麼） */
    function noteOf(evs, since, now) {
      if (!evs.length) return null;
      var head = since ? "上次（" + ago(now - since) + "）之後：" : "這陣子：";
      var lines = evs.slice().sort(function (a, b) { return a.at - b.at; }).map(function (e) {
        return "- " + BY_ID[e.source].name + "：" + e.text + (e.was ? "（之前是" + e.was + "）" : "") + (now - e.at > 10 * MIN ? "〔" + ago(now - e.at) + "〕" : "");
      });
      return head + "\n" + lines.join("\n");
    }

    /* 叫醒的主程式要回報結果：
       done(id, outcome)  outcome：spoke（開口了）｜slept（看完決定繼續睡）｜looked（翻過再決定）
       defer(id)          現在不方便（她在睡、在聊天、額度滿了）：事件放回去，併進下一張紙條 */
    function take() {
      var d = load(), now = nowFn();
      if (!d.set.on || paused()) return null;
      // 逾時後改用新編號。舊分頁即使醒來，也無法交付或關閉重領的紙條。
      d.wakes.forEach(function (w) {
        if (w.state !== "leased" || validLease(w,now)) return;
        var old = w.id;
        w.id = "w" + now.toString(36) + hash(old);
        w.state = "open";
        d.out.forEach(function (event) { if (event.wake === old) event.wake = w.id; });
      });
      var w = d.wakes.filter(function (x) { return x.state === "open"; })[0];
      if (!w) { var nw = tryWake(); if (!nw) { save(); return null; } w = d.wakes[d.wakes.length - 1]; }
      w.state = "leased"; w.leasedAt = now;
      save();
      return wakeView(d, w, now);
    }
    // 只接受由此裝置領取、仍有權限而且未完成的叫醒。背景排程只需儲存 id。
    function validLease(w,now) {
      return Number.isFinite(w.leasedAt) && now >= w.leasedAt && now - w.leasedAt < 15 * MIN;
    }
    function leased(id) {
      var d = load(), now = nowFn();
      if (!d.set.on || paused() || !id) return null;
      var w = d.wakes.find(function (item) { return item.id === id && item.state === "leased"; });
      if (!w || !validLease(w,now)) return null;
      var events = d.out.filter(function (e) { return e.wake === id; });
      if (!events.length || events.some(function (e) { return !BY_ID[e.source] || !srcOn(d,e.source); })) return null;
      if (!events.some(function (e) { return e.strength >= 2 && eventWakes(d,e); })) return null;
      return wakeView(d,w,now);
    }
    function done(id, outcome, info) {
      var d = load(), w = d.wakes.filter(function (x) { return x.id === id; })[0];
      if (!w || w.state === "done") return false;
      w.state = "done"; w.outcome = str(outcome, 12) || "slept"; w.doneAt = nowFn();
      if (info && info.said) w.said = str(info.said, 120);
      if (info && info.who) w.who = str(info.who, 40);
      save();
      emit("done", { id: id, outcome: w.outcome });
      return true;
    }
    function defer(id) {
      var d = load(), w = d.wakes.filter(function (x) { return x.id === id; })[0];
      if (!w || w.state === "done") return false;
      d.out.forEach(function (e) { if (e.wake === id) { e.state = "new"; delete e.wake; } });
      d.wakes = d.wakes.filter(function (x) { return x.id !== id; });
      d.lastWake = w.since || 0;
      save();
      return true;
    }

    /* 快照：只有布林（有沒有、有沒有明顯變化），不給數字；TA 要數字自己 look() */
    function glance() {
      var d = load(), now = nowFn(), g = {};
      SOURCES.forEach(function (s) {
        if (!srcOn(d, s.id)) return;
        var c = d.cur[s.id];
        var notable = d.out.some(function (e) { return e.source === s.id && now - e.at < 6 * HOUR && e.strength >= 2; });
        g[s.id] = { available: !!c && now - c.at < s.keep, notable: notable };
      });
      return g;
    }

    /* 翻一翻：TA 自己去查細節。who＝哪個角色在看（記進「TA 讀過什麼」） */
    function look(ids, who, characterId) {
      var d = load(), now = nowFn();
      if (!d.set.on || paused() || !mayRead(d,characterId)) return { ok: false, code: "off", text: "對方把感知整個關掉了" };
      if (!ids || ids === "all") ids = SOURCES.map(function (s) { return s.id; });
      if (typeof ids === "string") ids = [ids];
      var lines = [], seen = [];
      ids.forEach(function (id) {
        if (!BY_ID[id]) return;
        if (!srcOn(d, id)) { lines.push(BY_ID[id].name + "：對方沒有開放"); return; }
        var c = d.cur[id];
        if (!c || now - c.at > BY_ID[id].keep) { lines.push(BY_ID[id].name + "：最近沒有資料"); return; }
        var t;
        try { t = id === "headphones" ? "現在連著：" + (devLine(d, now) || "沒有") : DETAIL[id](c.v, d.hist[id] || [], now); } catch (e) { t = "（讀不出來）"; }
        lines.push(BY_ID[id].name + "：" + t + "〔" + ago(now - c.at) + "〕");
        seen.push(id);
      });
      if (seen.length) { d.reads.push({ at: now, who: str(who, 40), ids: seen }); save(); emit("read", { who: who, ids: seen }); }
      return { ok: true, text: lines.join("\n"), ids: seen };
    }

    /* 沒經過 look 但用了開放的東西（例如拿自動定位的城市查天氣）：一樣記進角色查閱紀錄 */
    function used(id, who, characterId) {
      var d = load();
      if (!BY_ID[id] || !mayRead(d, characterId) || !srcOn(d, id)) return false;
      d.reads.push({ at: nowFn(), who: str(who, 40), ids: [id] }); save(); emit("read", { who: who, ids: [id] });
      return true;
    }

    /* 這位角色現在翻得到哪些項目：她開著、有開放給這位、而且真的有還算新的資料（聊天裡的「看近況」工具用） */
    function readable(characterId) {
      var d = load(), now = nowFn();
      if (!d.set.on || paused() || !mayRead(d, characterId)) return [];
      return SOURCES.filter(function (s) { var c = d.cur[s.id]; return srcOn(d, s.id) && c && now - c.at <= Math.min(s.keep, s.id === "weather" ? 3 * HOUR : s.keep); }).map(function (s) { return { id: s.id, name: s.name }; });
    }
    /* 「定位」工具用：在手機上比對這個座標是不是她記下的地方、離「家」大概多遠。只回標籤和公里數；沒開放「常去的地方」或沒開放給這位就什麼都不回 */
    function near(pos, characterId) {
      var d = load(), out = { label: "", homeKm: null };
      if (!mayRead(d, characterId) || !srcOn(d, "place") || !pos || !isFinite(pos.lat) || !isFinite(pos.lon)) return out;
      var best = null;
      d.places.forEach(function (p) { var m = meters(pos, p); if (m <= p.r && (!best || m < best.m)) best = { label: p.label, m: m }; if (p.label === "家") out.homeKm = Math.round(m / 1000); });
      if (best) out.label = best.label;
      return out;
    }

    /* 對方現在在哪個城市（查天氣用）：沒開放、沒資料、只知道「換了城市」都回空字串 */
    function cityFor(characterId) {
      var d = load(), c = d.cur.city;
      if (!d.set.on || paused() || !mayRead(d, characterId) || !srcOn(d, "city") || !c || nowFn() - c.at > 3 * DAY) return "";
      var name = str(c.v && c.v.city, 30);
      return name === "另一座城市" ? "" : name;
    }

    /* 聊天時給 TA 的一行近況（不叫醒、不計入讀取紀錄的細節；只說現在的狀態） */
    function now1(characterId) {
      var d = load(), now = nowFn(), out = [];
      if (!d.set.on || paused() || !mayRead(d,characterId)) return "";
      var pick = function (id, maxAge, f) { if (!srcOn(d, id)) return; var c = d.cur[id]; if (c && now - c.at <= maxAge) { var t = f(c.v); if (t) out.push(t); } };
      pick("place", 6 * HOUR, function (v) { return v.state === "arrive" ? "在" + v.label : ""; });
      pick("city", 3 * DAY, function (v) { return "人在" + v.city; });
      pick("weather", 3 * HOUR, function (v) { return "外面" + WEATHER[v.cond]; });
      pick("transit", 30 * MIN, function (v) { return v.mode !== "still" ? "正在" + MODES[v.mode] : ""; });
      pick("focus", 4 * HOUR, function (v) { return v.on ? "開著專注模式" : ""; });
      pick("battery", 30 * MIN, function (v) { return !v.charging && v.level <= 20 ? "手機電量 " + v.level + "%" : ""; });
      pick("music", 15 * MIN, function (v) { return v.playing ? "在聽《" + v.title + "》" : ""; });
      pick("cycle", 5 * DAY, function (v) { return v.phase === "period" ? "生理期中" : ""; });
      pick("calendar", 90 * MIN, function (v) { var m = Math.round((v.startsAt - now) / MIN); return m >= 0 && m <= 90 ? m + " 分鐘後要" + v.title : ""; });
      if (srcOn(d, "headphones")) { var hp = devLine(d, now); if (hp) out.push("連著" + hp); }
      return out.length ? "對方現在：" + out.join("、") + "（感知到的，自然放在心上就好，不必提起）" : "";
    }

    /* ---------- 常去的地方：座標只在這台手機上，存的是半徑內的「標籤」判斷 ---------- */
    function setPlace(label, pos, radius) {
      var d = load();
      label = str(label, 16);
      if (!label || !pos || !isFinite(pos.lat) || !isFinite(pos.lon)) return false;
      d.places = d.places.filter(function (p) { return p.label !== label; });
      // 座標四捨五入到約 100 公尺，夠判斷到家、不夠精準定位
      d.places.push({ label: label, lat: Math.round(pos.lat * 1000) / 1000, lon: Math.round(pos.lon * 1000) / 1000, r: clamp(num(radius, 200), 80, 1000) });
      save();
      return true;
    }
    function removePlace(label) { var d = load(); d.places = d.places.filter(function (p) { return p.label !== label; }); save(); }
    function places() { return load().places.map(function (p) { return { label: p.label, r: p.r }; }); }
    /* 採集端給一個座標：在手機上算出「到了哪個常去的地方」「換沒換城市」，座標本身不存。
       cityName＝false：城市由自動定位（yw-locate.js）負責，這裡只判斷地點 */
    function position(pos, cityName) {
      var d = load();
      if (!srcOn(d,"place") && !srcOn(d,"city") || !pos || !isFinite(pos.lat) || !isFinite(pos.lon)) return null;
      var hit = null;
      d.places.forEach(function (p) { var m = meters(pos, p); if (m <= p.r && (!hit || m < hit.m)) hit = { label: p.label, m: m }; });
      var res = {};
      var curPlace = d.cur.place && d.cur.place.v;
      if (hit && !(curPlace && curPlace.label === hit.label && curPlace.state === "arrive")) res.place = report({ source: "place", value: { label: hit.label, state: "arrive" }, origin: "geo" });
      else if (!hit && curPlace && curPlace.state === "arrive") {
        var was = d.places.filter(function (p) { return p.label === curPlace.label; })[0];
        if (!was || meters(pos, was) > was.r * 1.5) res.place = report({ source: "place", value: { label: curPlace.label, state: "leave" }, origin: "geo" });
      }
      // 城市：有名字就用名字（iOS 在手機上反查）；沒有就只看離上次的「城市錨點」是否超過 40 公里
      if (cityName === false || !srcOn(d,"city")) return res;
      var anchor = d.cityAnchor;
      if (cityName) res.city = report({ source: "city", value: { city: cityName }, origin: "geo" });
      if (!anchor || meters(pos, anchor) > 40000) {
        d.cityAnchor = { lat: Math.round(pos.lat * 10) / 10, lon: Math.round(pos.lon * 10) / 10 };
        save();
        if (anchor && !cityName) res.city = report({ source: "city", value: { city: "另一座城市" }, origin: "geo" });
      }
      return res;
    }

    /* ---------- 設定 ---------- */
    function settings() { return copy(load().set); }
    function closePending(d) {
      // 重新開啟也不補送先前尚未交付的感知內容。
      d.wakes = d.wakes.filter(function (w) { return w.state === "done"; });
      var kept = new Set(d.wakes.map(function (w) { return w.id; }));
      d.out.forEach(function (e) {
        if (!kept.has(e.wake)) { e.state = "closed"; delete e.wake; }
      });
    }
    function deviceChanged() {
      if (paused()) { closePending(load()); save(); }
      emit("settings", settings());
    }
    function configure(patch) {
      var d = load();
      if (!patch || typeof patch !== "object") return settings();
      if ("on" in patch) {
        d.set.on = patch.on===true;
        if (!d.set.on) closePending(d);
      }
      if ("gapMin" in patch) d.set.gapMin = clamp(Math.round(num(patch.gapMin, 30)), 5, 360);
      if ("quiet" in patch) d.set.quiet = !!patch.quiet;
      if ("who" in patch) {
        var chosen=recipients(patch.who);
        // 換對象不能讓等待中的紙條改寄別人。無效的選擇先暫停，絕不自行改成自動分享。
        if (!chosen || JSON.stringify(chosen)!==JSON.stringify(d.set.who)) closePending(d);
        if (chosen) d.set.who=chosen;
        else d.set.on=false;
      }
      if (patch.src && typeof patch.src === "object") {
        for (var id in patch.src) {
          if (!BY_ID[id]) continue;
          var p = patch.src[id] || {}, cur = d.set.src[id] || { on: false };
          if ("on" in p) cur.on = p.on===true;
          if ("wake" in p) cur.wake = p.wake===true;
          d.set.src[id] = cur;
          if (!cur.on && id === "city") delete d.cityAnchor;
          if (!cur.on && id === "headphones") d.devices = d.devices.filter(function (x) { return x.by === "user"; }).map(function (x) { return { id: x.id, name: x.name, raw: x.raw || "", note: x.note, tell: x.tell, by: "user", on: false, at: 0 }; });   // 自動記下的清掉，她自己寫的名字和備註留著
          if (!cur.on) { delete d.cur[id]; delete d.hist[id]; d.out = d.out.filter(function (e) { return e.source !== id; }); Object.keys(d.keys).forEach(function (k) { if (k.indexOf(id + ":") === 0) delete d.keys[k]; }); }   // 關掉＝把這一項的資料也刪掉（去重的記號一起清，馬上再打開才收得到）
        }
      }
      save();
      emit("settings", settings());
      return settings();
    }
    function enabled(id) { return srcOn(load(), id); }
    function allows(characterId) { return !!characterId && mayRead(load(), characterId); }

    /* 她看的狀態（感知頁用） */
    function status() {
      var d = load(), now = nowFn();
      return {
        on: d.set.on, paused: paused(),
        sources: SOURCES.map(function (s) {
          var c = d.cur[s.id], last = d.out.filter(function (e) { return e.source === s.id; }).slice(-1)[0];
          var set = d.set.src[s.id] || { on: false };
          return { id: s.id, name: s.name, eg: s.eg, group: s.group, on: !!set.on, wake: wakeAllowed(d, s.id), wakeDefault: s.wake, last: last ? { text: last.text, at: last.at, ago: ago(now - last.at) } : null, seen: c ? ago(now - c.at) : "" };
        }),
        wakes: d.wakes.slice(-12).reverse().map(function (w) { return { id: w.id, at: w.at, ago: ago(now - w.at), state: w.state, outcome: w.outcome || "", said: w.said || "", who: w.who || "", lines: d.out.filter(function (e) { return e.wake === w.id; }).map(function (e) { return e.text; }) }; }),
        reads: d.reads.slice(-20).reverse().map(function (r) { return { ago: ago(now - r.at), who: r.who, names: r.ids.map(function (i) { return BY_ID[i] ? BY_ID[i].name : i; }) }; }),
        pending: d.out.filter(function (e) { return e.state === "new"; }).map(function (e) { return e.text; }),
        lastWake: d.lastWake ? ago(now - d.lastWake) : "",
      };
    }

    function wipe() { mem = blank(); save(); emit("settings", settings()); }
    function on(f) { if (typeof f === "function") listeners.push(f); return function () { listeners = listeners.filter(function (x) { return x !== f; }); }; }

    return {
      VERSION: 2, SOURCES: SOURCES.map(function (s) { return { id: s.id, name: s.name, eg: s.eg, group: s.group, wake: s.wake }; }),
      report: report, position: position, setPlace: setPlace, removePlace: removePlace, places: places,
      devices: devices, setDevice: setDevice, removeDevice: removeDevice, keepDevices: keepDevices,
      take: take, leased: leased, done: done, defer: defer, tryWake: tryWake, glance: glance, look: look, used: used, cityFor: cityFor, readable: readable, near: near, note: now1,
      settings: settings, configure: configure, deviceChanged: deviceChanged, enabled: enabled, allows: allows, status: status, wipe: wipe, on: on,
    };
  }

  return { create: create, SOURCES: SOURCES };
});
