/* 餘溫・自動定位（window.YWLocate）── 整個 App 只有這一個開關
   ──────────────────────────────────────────────────────────────
   打開之後：開 App、回到前景、距離上次成功超過 30 分鐘，就更新一次「現在在哪座城市」。
   天氣瓶、主畫面小組件、感知的「換了城市」、手機工具「定位」「當地天氣」都讀這裡的同一份結果。

   - 只在前景問，用 getCurrentPosition 拿一次；不會一直開著 watchPosition。同時間只有一個請求。
   - 她沒打開之前，絕對不碰系統的定位。瀏覽器早就允許過也一樣。
   - 精確座標只留在記憶體，用內建的城市表比對完就丟。存下來的只有城市名、降到小數一位（約 10 公里）的座標、時間。
     鍵是 warmth.local.locate.v1：yw-idn.js 會依身分分開，雲端存檔與備份都略過 warmth.local.*。
   - 她自己選過的城市留在 warmth.bottle.v1，這裡不碰；「換回原來那座」只是讓天氣不再跟著（follow＝false）。
   - 被拒絕之後不再自己問，等她自己按，或系統那邊已經改成允許。 */
(function (root, factory) {
  "use strict";
  var lib = factory();
  if (typeof module === "object" && module && module.exports) { module.exports = lib; return; }
  if (!root.YWLocate) root.YWLocate = lib.browser(root);
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  var KEY = "warmth.local.locate.v1", WX_KEY = "warmth.bottle.wx";
  var MIN = 6e4, HOUR = 36e5;
  var EVERY = 30 * MIN;        // 距離上次成功多久才再更新
  var RETRY = 10 * MIN;        // 沒拿到之後，隔多久才自己再試
  var FAR = 50;                // 離原本的城市多少公里以上，才算到了新城市
  var STAY = 30 * MIN;         // 在新城市待多久，才跟 TA 說
  var KNOWN = 60, NEAR = 120;  // 60 公里內直接說城市名；120 公里內說「附近」；再遠就不說名字
  var SOMEWHERE = "目前位置附近";

  function r1(n) { return Math.round(n * 10) / 10; }
  function km(a, b) {
    var r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2), y = Math.sin((b.lon - a.lon) * r / 2);
    return 12742 * Math.asin(Math.min(1, Math.sqrt(x * x + Math.cos(a.lat * r) * Math.cos(b.lat * r) * y * y)));
  }
  function ago(ms) {
    if (ms < 2 * MIN) return "剛剛";
    if (ms < HOUR) return Math.round(ms / MIN) + " 分鐘前";
    if (ms < 24 * HOUR) return Math.round(ms / HOUR) + " 小時前";
    return Math.round(ms / (24 * HOUR)) + " 天前";
  }
  function spot(c) {
    if (!c || typeof c !== "object" || !(Math.abs(c.lat) <= 90) || !(Math.abs(c.lon) <= 180)) return null;
    var o = { name: String(c.name || SOMEWHERE).slice(0, 30), lat: r1(+c.lat), lon: r1(+c.lon) };
    if (c.vague) o.vague = true;       // 附近沒有認得的城市
    if (c.unread) o.unread = true;     // 城市表還沒載到，之後補名字
    return o;
  }
  /** 存著的東西一律先整理過再用；多出來的欄位（例如有人塞了精確座標）不會留下 */
  function clean(o) {
    o = o && typeof o === "object" && o.v === 1 ? o : {};
    var on = o.on === true, d = { v: 1, on: on, follow: on && o.follow !== false, hintOff: o.hintOff === true };
    if (!on) return d;
    var c = spot(o.city), at = +o.at;
    if (c && at > 0) { d.city = c; d.at = at; }
    if (/^(denied|timeout|error|offline|unsupported)$/.test(o.err)) { d.err = o.err; d.errAt = +o.errAt || 0; }
    var t = spot(o.told); if (t) d.told = t;
    var n = spot(o.next); if (n && +o.next.at > 0) { d.next = n; d.next.at = +o.next.at; }
    return d;
  }

  /* env：storage、now()、geo（navigator.geolocation）、cities()→Promise<[{zh,lat,lng,size}…]> 與 nearest()、
     online()、visible()、paused()、current()、granted()→Promise<true|false|null>、percept()、changed(state) */
  function create(env) {
    var now = env.now || function () { return Date.now(); };
    var inflight = null, turn = 0, subs = [];

    function yes(f, d) { try { return f ? f() : d; } catch (e) { return d; } }
    function read() { var o = null; try { o = JSON.parse(env.storage.getItem(KEY) || "null"); } catch (e) { o = null; } return clean(o); }
    function write(d) {
      if (yes(env.current, true) === false) return false;
      try {
        if (d.on || d.hintOff) env.storage.setItem(KEY, JSON.stringify(clean(d))); else env.storage.removeItem(KEY);
      } catch (e) { return false; }
      tell();
      return true;
    }
    function tell() { subs.slice().forEach(function (f) { try { f(); } catch (e) { /* 聽的人自己出錯不影響這裡 */ } }); if (env.changed) yes(env.changed); }
    function P() { return yes(env.percept, null); }
    function forgetWeather(c) {   // 天氣快取的鍵就是座標：關掉或換城市時，舊座標那一份也要拿掉
      if (!c || yes(env.current, true) === false) return;
      try {
        var all = JSON.parse(env.storage.getItem(WX_KEY) || "null"), k = c.lat.toFixed(2) + "," + c.lon.toFixed(2);
        if (all && all[k]) { delete all[k]; env.storage.setItem(WX_KEY, JSON.stringify(all)); }
      } catch (e) { /* 讀不懂就不動它 */ }
    }

    function state() {
      var d = read(), t = now();
      return { on: d.on, follow: d.follow, hintOff: d.hintOff, city: d.city || null, at: d.at || 0, ago: d.at ? ago(Math.max(0, t - d.at)) : "",
        err: d.err || "", errAt: d.errAt || 0, busy: !!inflight, paused: yes(env.paused, false) === true };
    }
    async function name(pos) {
      var hit;
      try { hit = env.nearest(await env.cities(), { lat: pos.lat, lng: pos.lon }, NEAR); }
      catch (e) { return { name: SOMEWHERE, vague: true, unread: true }; }
      if (!hit) return { name: SOMEWHERE, vague: true };
      return { name: hit.place.zh + (hit.km > KNOWN ? "附近" : "") };
    }

    /* 感知：到了新城市才成事件（離原本 50 公里以上，而且隔半小時再看還在那裡）；其餘只安靜更新 */
    function report(d) {
      var p = P(), c = d.city;
      if (!p || !p.enabled("city")) { delete d.told; delete d.next; return null; }
      var value = null;
      if (!d.told) { d.told = c; delete d.next; if (!c.vague) value = { city: c.name, quiet: true }; }
      else if (km(d.told, c) < FAR) { delete d.next; if (!c.vague) value = { city: c.name, quiet: true }; }
      else if (!d.next || km(d.next, c) >= FAR) d.next = Object.assign({ at: d.at }, c);
      else if (d.at - d.next.at >= STAY) { d.told = c; delete d.next; value = { city: c.vague ? "另一座城市" : c.name }; }
      return value;
    }
    function speak(value) { var p = P(); if (value && p) try { p.report({ source: "city", value: value, origin: "locate" }); } catch (e) { /* 略過 */ } }

    function ask(fresh) {
      return new Promise(function (ok, no) {
        env.geo.getCurrentPosition(function (p) { ok({ lat: p.coords.latitude, lon: p.coords.longitude }); },
          function (e) { no(e && e.code === 1 ? "denied" : e && e.code === 3 ? "timeout" : "error"); },
          { enableHighAccuracy: false, maximumAge: fresh ? MIN : 10 * MIN, timeout: 25e3 });
      });
    }
    /** 拿一次位置。大家共用同一個進行中的請求。回傳 { ok, code, city } */
    function refresh(opt) {
      opt = opt || {};
      if (inflight) return inflight;
      if (!read().on) return Promise.resolve({ ok: false, code: "off" });
      if (yes(env.paused, false) === true) return Promise.resolve({ ok: false, code: "paused" });
      var mine = ++turn, guard;
      function live() { return mine === turn && read().on && yes(env.current, true) !== false; }
      function fail(code) {
        if (!live()) return { ok: false, code: "off" };
        if (typeof code !== "string") code = "error";
        if (code === "error" && yes(env.online, true) === false) code = "offline";
        var d = read(); d.err = code; d.errAt = now(); write(d);
        return { ok: false, code: code, city: d.city || null };
      }
      if (!env.geo) return Promise.resolve(fail("unsupported"));
      // 有些瀏覽器關掉詢問後兩個回呼都不叫，城市表也可能卡在很慢的網路：等太久就先放手，之後真的回來了還是收
      var got = ask(!!opt.user).then(async function (pos) {
        if (!live() || yes(env.paused, false) === true) return { ok: false, code: "off" };
        var c = spot(Object.assign({ lat: pos.lat, lon: pos.lon }, await name(pos)));
        pos = null;
        if (!live()) return { ok: false, code: "off" };
        var d = read(), old = d.city;
        d.city = c; d.at = now(); delete d.err; delete d.errAt;
        var value = report(d);
        if (!write(d)) return { ok: false, code: "off" };
        if (old && (old.lat !== c.lat || old.lon !== c.lon)) forgetWeather(old);
        speak(value);
        return { ok: true, code: "ok", city: c };
      }, fail);
      var run = Promise.race([got, new Promise(function (ok) { guard = setTimeout(function () { ok(fail("timeout")); }, env.guard || 60e3); })]);
      function over(r) { clearTimeout(guard); if (mine === turn) inflight = null; tell(); return r; }
      inflight = run.then(over, function () { return over({ ok: false, code: "error" }); });
      tell();
      return inflight;
    }
    /** 自動更新：開 App、回到前景、定時檢查、網路回來都走這裡；不該問就什麼都不做 */
    async function maybe(why) {
      var d = read(), t = now();
      if (!d.on || inflight || yes(env.visible, true) === false || yes(env.current, true) === false || yes(env.paused, false) === true) return false;
      if (d.city && d.city.unread) {   // 名字上次沒讀到：用存著的約略座標補，不必再定位
        var n = await name(d.city), e = read();
        if (!n.unread && e.on && e.at === d.at && e.city) { e.city = spot(Object.assign({ lat: e.city.lat, lon: e.city.lon }, n)); write(e); d = e; }
      }
      var age = t - (d.at || 0);
      if (d.at && age >= 0 && age < EVERY) return false;
      if (d.err === "denied" || d.err === "unsupported") {
        if (d.err === "unsupported" || await Promise.resolve(yes(env.granted, null)).catch(function () { return null; }) !== true) return false;
      } else if (d.err && why !== "online" && t - d.errAt >= 0 && t - d.errAt < RETRY) return false;
      if (inflight || !read().on) return false;
      if (yes(env.online, true) === false) {   // 沒有網路：不問，照實標「離線」，回來再補
        d = read();
        if (d.err !== "offline") { d.err = "offline"; d.errAt = t; write(d); }
        return false;
      }
      await refresh();
      return true;
    }

    return {
      KEY: KEY, state: state, refresh: refresh, maybe: maybe, ago: ago,
      on: function (f) { subs.push(f); return function () { subs = subs.filter(function (x) { return x !== f; }); }; },
      /** 她自己按了才會叫。打開＝天氣跟著目前城市走 */
      enable: function () {
        var d = read();
        if (!d.on) d = { v: 1, on: true, follow: true, hintOff: d.hintOff };
        if (!write(d)) return Promise.resolve({ ok: false, code: "off" });
        return refresh({ user: true });
      },
      /** 關掉：城市、座標、那座城市的天氣快取、感知裡的城市一起清掉。提示也不再出現（她已經知道有這個功能） */
      disable: function () {
        var d = read();
        turn++; inflight = null;
        write({ v: 1, on: false, hintOff: true });
        forgetWeather(d.city);
        var p = P();
        if (p && p.settings().src.city && p.settings().src.city.on) p.configure({ src: { city: { on: false } } });
      },
      /** 天氣要不要跟著目前城市走 */
      follow: function (yesNo) { var d = read(); if (!d.on) return; d.follow = yesNo === true; write(d); },
      hideHint: function () { var d = read(); d.hintOff = true; write(d); },
      /** 剛開放給 TA：把手上這座城市告訴感知，不算「換了城市」 */
      share: function () { var d = read(); if (!d.on || !d.city || yes(env.current, true) === false) return; delete d.told; var v = report(d); write(d); speak(v); },
      /** 這位 TA 能不能直接用自動定位的城市：開著、有城市、感知開放了「換了城市」而且名單上有這位 */
      openTo: function (id) {
        var d = read(), p = P();
        return !!(id && d.on && yes(env.paused, false) !== true && p && p.enabled("city") && p.allows && p.allows(id));
      },
      cityFor: function (id) { var s = state(); return s.city && now() - s.at < 72 * HOUR && this.openTo(id) ? s.city : null; }
    };
  }

  function browser(W) {
    var loading = null, mod = null;
    function table() {
      return loading = loading || import(new URL("travel/geo.mjs", osBase(W)).href).then(function (m) { return mod = m; }, function (e) { loading = null; throw e; });
    }
    /* iPhone／iPad 的 App：走原生定位（PerceptPlugin.swift 的 locate），系統只問一次。內嵌網頁自己的定位會在重開 App 後再跳一次詢問。
       沒有這個方法的舊版 App、Android 與一般瀏覽器用網頁的定位。 */
    function native() {
      try {
        var C = W.Capacitor, has = C.isNativePlatform() && (C.PluginHeaders || []).some(function (h) { return h.name === "WarmthPercept" && (h.methods || []).some(function (m) { return m.name === "locate"; }); });
        return has && C.Plugins.WarmthPercept || null;
      } catch (e) { return null; }
    }
    function geo() {
      var N = native();
      if (!N) return W.navigator.geolocation || null;
      return { getCurrentPosition: function (ok, no) {
        N.locate({}).then(function (r) { if (r && isFinite(r.lat) && isFinite(r.lon)) ok({ coords: { latitude: r.lat, longitude: r.lon } }); else no({ code: r && r.code === "denied" ? 1 : 2 }); }, function () { no({ code: 2 }); });
      } };
    }
    function store() { try { return W.localStorage; } catch (e) { return { getItem: function () { return null; }, setItem: function () { throw Error("storage"); }, removeItem: function () {} }; } }
    function granted() {
      var N = native();
      if (N) return N.locate({ check: true }).then(function (r) { return !!r && r.state === "granted"; }, function () { return false; });
      try { return Promise.resolve(W.navigator.permissions.query({ name: "geolocation" })).then(function (s) { return s.state === "granted"; }, function () { return false; }); } catch (e) { return Promise.resolve(false); }
    }
    var L = create({
      storage: store(), geo: geo(), granted: granted,
      online: function () { return W.navigator.onLine !== false; },
      visible: function () { return W.document.visibilityState === "visible"; },
      paused: function () { return !!(W.YWDevice && W.YWDevice.privacy && W.YWDevice.privacy.paused); },
      current: function () { return W.YWIdn && W.YWIdn.isCurrent ? W.YWIdn.isCurrent() : true; },
      cities: function () { return table().then(function (m) { return m.cities(); }); },
      nearest: function (list, at, max) { return mod.nearest(list, at, max); },
      percept: function () { return W.YWPercept || null; },
      changed: function () { try { W.dispatchEvent(new CustomEvent("yw:locate")); } catch (e) { /* 略過 */ } }
    });
    L.granted = granted;
    L.app = function () { try { return !!W.Capacitor.isNativePlatform(); } catch (e) { return false; } };
    function begin() {
      // 等畫面靜下來再問，系統的詢問才不會蓋在開場上
      W.setTimeout(function () { L.maybe("open"); }, 2500);
      W.document.addEventListener("visibilitychange", function () { if (W.document.visibilityState === "visible") L.maybe("back"); });
      W.addEventListener("online", function () { L.maybe("online"); });
      W.setInterval(function () { L.maybe("tick"); }, 5 * MIN);
    }
    if (W.document.readyState === "complete") begin(); else W.addEventListener("load", begin, { once: true });
    return L;
  }
  function osBase(W) { return new URL(/\/os\/[^/]*$/.test(new URL(W.document.baseURI).pathname) ? "./" : "os/", W.document.baseURI); }

  return { create: create, browser: browser, clean: clean, km: km, KEY: KEY };
});
