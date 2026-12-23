/* 餘溫・感知的採集端（網頁＋原生橋接）
   ──────────────────────────────────────────────────────────────
   把這台手機感測到的東西 report() 給 window.YWPercept（yw-percept.js）。只採她在「感知」打開的項目。

   原生 App（iOS：WarmthPercept 外掛，PerceptPlugin.swift）：
     健康（睡眠／心率／步數／運動／生理期／心情）、位置（常去的地方／換城市）、在路上、在聽的歌、耳機、新照片、
     螢幕共享、專注模式、日程、提醒事項、電量——都由原生端在背景收集，App 被系統叫醒時先排隊，
     網頁這邊 drain() 拿回來再交給核心。位置在手機上算完：原生端只回「到了哪個常去的地方」「城市名」。
   網頁／主畫面 App（做得到的部分）：
     電量（Battery API，iPhone Safari 沒有）、天氣（她允許定位後，用四捨五入到約 10 公里的座標問 open-meteo）、
     常去的地方與換城市（定位只在 App 開著時；座標在這台手機上算完）、回來了、耳機（裝置清單變化）、
     餘溫裡的音樂播放器、餘溫裡的螢幕共享、月汐的生理期與心情。
   做不到的在感知頁照實寫「要裝 App」。 */
(function () {
  "use strict";
  var W = window;
  if (W.__ywPerceptCollect) return;
  W.__ywPerceptCollect = true;

  var LAST_SEEN = "yw.percept.seen";
  var generation = 0;
  var MIN = 6e4, HOUR = 36e5;

  function P() { return W.YWPercept || null; }
  function on(id) { var p = P(); return !!(p && p.enabled(id)); }
  function rep(source, value, at, origin) { var p = P(); if (!p) return null; try { return p.report({ source: source, value: value, at: at, origin: origin || "web" }); } catch (e) { return null; } }
  /* 自動定位（yw-locate.js）開著時，城市和天氣都用它那一份，這裡不再另外開定位 */
  function located() { var L = W.YWLocate, s = L && L.state(); return s && s.on ? s : null; }
  function paused() { try { return !!(W.YWDevice && W.YWDevice.privacy && W.YWDevice.privacy.paused); } catch (e) { return false; } }
  function native() { try { var C = W.Capacitor; return C && C.isNativePlatform && C.isNativePlatform() && C.Plugins && C.Plugins.WarmthPercept ? C.Plugins.WarmthPercept : null; } catch (e) { return null; } }

  /* ---------- 原生：把排隊的事拿回來 ---------- */
  var NAT = native();
  function feed(list) {
    (list || []).forEach(function (r) {
      if (!r || !r.source) return;
      if (r.source === "geo") {                       // 原生端算好的位置結果：{ place?, state?, city? }
        if (r.value && r.value.place && on("place")) rep("place", { label: r.value.place, state: r.value.state || "arrive" }, r.at, "ios");
        if (r.value && r.value.city && on("city") && !located()) rep("city", { city: r.value.city }, r.at, "ios");
        return;
      }
      if (r.source === "city" && located()) return;
      if (on(r.source)) rep(r.source, r.value || {}, r.at, r.origin || "ios");
    });
  }
  function nativeSync() {
    if (!NAT) return;
    var p = P(); if (!p) return;
    var st = p.settings(), want = [];
    if (st.on && !paused()) for (var id in st.src) if (st.src[id] && st.src[id].on) want.push(id);
    var places = [];
    if (want.indexOf("place") !== -1) try { places = (JSON.parse(localStorage.getItem("yw.percept.v1") || "{}").places || []).map(function (x) { return { label: x.label, lat: x.lat, lon: x.lon, r: x.r }; }); } catch (e) { places = []; }
    NAT.configure({ sources: want, places: places }).catch(function () { /* 舊版 App 沒有這個方法 */ });
    var turn = generation;
    NAT.drain().then(function (r) { if (turn === generation && !paused()) feed(r && r.items); }).catch(function () { /* 略過 */ });
  }
  if (NAT) {
    try { NAT.addListener("percept", function (r) { feed([r]); }); } catch (e) { /* 略過 */ }
    try { W.Capacitor.Plugins.App && W.Capacitor.Plugins.App.addListener("resume", nativeSync); } catch (e) { /* 略過 */ }
  }

  /* ---------- 回來了 ---------- */
  function seen() {
    try {
      if (on("return")) localStorage.setItem(LAST_SEEN, String(Date.now()));
      else localStorage.removeItem(LAST_SEEN);
    } catch (e) { /* 略過 */ }
  }
  function checkReturn() {
    var last = 0;
    try { last = Number(localStorage.getItem(LAST_SEEN)) || 0; } catch (e) { last = 0; }
    if (last && on("return")) {
      var h = (Date.now() - last) / HOUR;
      if (h >= 20) rep("return", { awayHours: h });
    }
    seen();
  }

  /* ---------- 電量 ---------- */
  var batt = null;
  function battery() {
    if (NAT || !on("battery") || paused() || !navigator.getBattery) {
      var previous=batt;
      batt=null;
      if (previous && previous.device) {
        previous.device.removeEventListener("levelchange", previous.send);
        previous.device.removeEventListener("chargingchange", previous.send);
      }
      return;
    }
    if (batt) return;
    var token=batt={};
    navigator.getBattery().then(function (b) {
      if (batt!==token || !on("battery") || paused()) return;
      token.device=b;
      var send=token.send=function () {
        if (batt===token && on("battery") && !paused()) rep("battery", {level: Math.round(b.level * 100), charging: b.charging});
      };
      b.addEventListener("levelchange", send); b.addEventListener("chargingchange", send);
      send();
    }).catch(function () { if (batt===token) batt=null; });
  }

  /* ---------- 位置、天氣（她允許定位才做；座標不出這台手機，問天氣只送約 10 公里精度） ---------- */
  var geoWatch = null, wxAt = 0, wxKey = "", wxRequest = null;
  function stopWeather() {
    if (wxRequest) wxRequest.abort();
    wxRequest = null;
    wxAt = 0;
    wxKey = "";
  }
  var WMO = function (c) {
    if (c === 0 || c === 1) return "clear"; if (c === 2) return "cloudy"; if (c === 3) return "overcast"; if (c === 45 || c === 48) return "fog";
    if (c >= 51 && c <= 57) return "drizzle"; if ((c >= 61 && c <= 67) || (c >= 80 && c <= 82)) return "rain"; if ((c >= 71 && c <= 77) || c === 85 || c === 86) return "snow";
    if (c >= 95) return "storm"; return "cloudy";
  };
  /* 問天氣：只送四捨五入到小數一位（約 10 公里）的座標，不帶來源網址。感知和「當地天氣」工具共用 */
  function askWeather(pos, signal) {
    var lat = Math.round(pos.lat * 10) / 10, lon = Math.round(pos.lon * 10) / 10;
    return fetch("https://api.open-meteo.com/v1/forecast?latitude=" + lat + "&longitude=" + lon + "&current=temperature_2m,weather_code&timezone=auto", { signal: signal, referrerPolicy:"no-referrer" })
      .then(function (r) { return r.json(); })
      .then(function (j) { var c = j && j.current; return c && isFinite(c.temperature_2m) ? { cond: WMO(c.weather_code), temp: c.temperature_2m } : null; });
  }
  function weather(pos) {
    if (!on("weather")) return;
    var lat = Math.round(pos.lat * 10) / 10, lon = Math.round(pos.lon * 10) / 10, k = lat + "," + lon;
    if (Date.now() - wxAt < 30 * MIN && k === wxKey) return;
    stopWeather();
    wxAt = Date.now(); wxKey = k;
    var request = wxRequest = new AbortController();
    var timer = setTimeout(function () { request.abort(); }, 8e3);
    askWeather(pos, request.signal)
      .then(function (w) { if (!request.signal.aborted && w && on("weather")) rep("weather", w); })
      .catch(function () { if (wxRequest === request) wxAt = 0; })
      .finally(function () { clearTimeout(timer); if (wxRequest === request) wxRequest = null; });
  }
  function geo() {
    var auto = located(), want = !paused() && (on("weather") && !auto || !NAT && (on("place") || on("city") && !auto));
    if (!on("weather") || paused()) stopWeather();
    else if (auto && auto.city && document.visibilityState === "visible") weather(auto.city);
    if (!want || !navigator.geolocation) {
      if (geoWatch != null && navigator.geolocation) navigator.geolocation.clearWatch(geoWatch);
      geoWatch = null;
      return;
    }
    if (geoWatch != null) return;
    var got = function (p) {
      if (paused() || geoWatch !== watch) return;
      var pos = { lat: p.coords.latitude, lon: p.coords.longitude };
      var auto = located();
      if (!NAT && (on("place") || on("city"))) { try { P().position(pos, auto ? false : undefined); } catch (e) { /* 略過 */ } }
      if (!auto) weather(pos);
    };
    var watch = geoWatch = navigator.geolocation.watchPosition(got, function () { /* 她拒絕或拿不到：不吵 */ }, { enableHighAccuracy: false, maximumAge: 10 * MIN, timeout: 30e3 });
  }
  /* ---------- 手機工具「定位」「當地天氣」：她在確認卡按了可以，才拿一次 ----------
     座標先降到約 10 公里才往下用，不存、不寫進紀錄、也不給 TA：TA 只會知道靠近哪個城市、是不是在你記下的地方。 */
  var WX = { clear: "晴", cloudy: "多雲", overcast: "陰天", fog: "起霧", drizzle: "毛毛雨", rain: "下雨", storm: "雷雨", snow: "下雪", hail: "冰雹", wind: "颳大風" };
  function isAndroidApp() { try { return W.Capacitor.isNativePlatform() && W.Capacitor.getPlatform() === "android"; } catch (e) { return false; } }
  function getPos() {
    return new Promise(function (ok, no) {
      if (!navigator.geolocation) return no({ code: "unsupported", text: "這台裝置拿不到位置" });
      navigator.geolocation.getCurrentPosition(function (p) { ok({ lat: p.coords.latitude, lon: p.coords.longitude }); },
        function (e) { no(e && e.code === 1 ? { code: "denied", text: isAndroidApp() ? "App 沒有位置權限。到系統設定允許「約略位置」；設定裡沒有這一項的話，要更新 App 才有" : "沒有允許定位，所以沒有拿到位置" } : { code: "error", text: e && e.code === 3 ? "等太久，沒有拿到位置" : "暫時拿不到位置" }); },
        { enableHighAccuracy: false, maximumAge: 5 * MIN, timeout: 25e3 });
    });
  }
  async function cityNear(coarse) {   // 用內建的城市座標表比對，不連外
    try {
      var g = await import(new URL("os/travel/geo.mjs", document.baseURI).href), r = g.nearest(await g.cities(), { lat: coarse.lat, lng: coarse.lon });
      return r ? r.place.zh : "";
    } catch (e) { return ""; }
  }
  async function where(by) {
    if (paused()) return { ok: false, code: "off", text: "「裝置權限」的全部暫停開著" };
    var pos;
    try { pos = await getPos(); } catch (e) { return { ok: false, code: e.code || "error", text: e.text || "暫時拿不到位置" }; }
    if (paused()) return { ok: false, code: "off", text: "剛剛按了全部暫停，沒有用這次的位置" };
    var spot = P() && P().near ? P().near(pos, by) : { label: "", homeKm: null };
    var coarse = { lat: Math.round(pos.lat * 10) / 10, lon: Math.round(pos.lon * 10) / 10 };
    pos = null;
    return { ok: true, coarse: coarse, label: spot.label, homeKm: spot.homeKm, city: await W.YWPerceptCollect.cityNear(coarse) };
  }
  function spotText(w) {
    var t = w.label ? "在「" + w.label + "」" : "";
    if (w.city) t += (t ? "，" : "") + w.city + "附近";
    if (!w.label && w.homeKm >= 1) t += (t ? "，" : "") + "離「家」大約 " + w.homeKm + " 公里";
    return t;
  }
  /* 她把城市開放給這位 TA 了：直接用自動定位的那一份，不另外拿位置，也記進感知的「角色查閱紀錄」。
     太久沒更新就先更新一次；拿不到就用上次的，並說清楚是多久以前 */
  async function shared(by, name) {
    var L = W.YWLocate;
    if (!L || !L.openTo(by)) return { ok: false, code: "off", text: "對方現在沒有開放所在城市" };
    await L.maybe("ask");
    var s = L.state();
    if (!L.openTo(by)) return { ok: false, code: "off", text: "對方現在沒有開放所在城市" };
    if (!s.city) return { ok: false, code: s.err || "error", text: "自動定位還沒拿到位置，說不出在哪個城市" };
    try { P().used("city", name, by); } catch (e) { /* 略過 */ }
    return { ok: true, coarse: { lat: s.city.lat, lon: s.city.lon }, city: s.city.vague ? "" : s.city.name.replace(/附近$/, ""), when: s.ago };
  }
  async function locateFor(by, opt) {
    if (opt && opt.open) {
      var o = await shared(by, opt.name);
      if (!o.ok) return o;
      if (!o.city) return { ok: false, code: "error", text: "拿到位置了，但附近沒有認得的城市，說不出是哪裡" };
      return { ok: true, code: "ok", text: "你現在在" + o.city + "附近（自動定位，" + o.when + "更新；只有城市，沒有座標）", log: "看了自動定位的城市", data: { city: o.city }, verified: true };
    }
    var w = await where(by);
    if (!w.ok) return w;
    var t = spotText(w);
    if (!t) return { ok: false, code: "error", text: "拿到位置了，但附近沒有認得的城市，說不出是哪裡" };
    return { ok: true, code: "ok", text: "你現在" + t + "（只是大概，沒有給座標）", log: "拿了一次大概的位置，座標沒有留下", data: { city: w.city, label: w.label }, verified: true };
  }
  async function weatherFor(by, opt) {
    var w = await (opt && opt.open ? shared(by, opt.name) : where(by));
    if (!w.ok) return w;
    var stop = new AbortController(), timer = setTimeout(function () { stop.abort(); }, 10e3), r = null;
    try { r = await askWeather(w.coarse, stop.signal); } catch (e) { r = null; } finally { clearTimeout(timer); }
    if (!r) return { ok: false, code: "error", text: "拿到大概的位置了，但天氣服務現在連不上" };
    if (on("weather")) rep("weather", r);
    return { ok: true, code: "ok", text: (w.city ? w.city + "附近" : "你那裡") + "現在" + WX[r.cond] + "，" + Math.round(r.temp) + "°C（Open-Meteo 的即時天氣，沒有預報）", log: opt && opt.open ? "用自動定位的城市查了天氣" : "查了一次當地天氣，座標沒有留下", data: { city: w.city, cond: r.cond, temp: Math.round(r.temp) }, verified: true };
  }

  /* 感知頁「把現在的位置設成家／公司」用：座標只交給核心（四捨五入到約 100 公尺存在這台手機） */
  W.YWPerceptCollect = {
    locateFor: locateFor, weatherFor: weatherFor, cityNear: cityNear,
    canLocate: function () { return !!navigator.geolocation; },
    sharesCity: function () { return !!located() && on("city"); },
    openTo: function (by) { return !!(W.YWLocate && W.YWLocate.openTo(by)); },
    sharesPlace: function () { return on("place") && !!P().places && P().places().length > 0; },
    markPlace: function (label) {
      return new Promise(function (res) {
        if (paused() || !on("place")) return res({ ok: false, text: "請先允許地點感知" });
        var turn = generation;
        if (!navigator.geolocation) return res({ ok: false, text: "這台裝置拿不到位置" });
        navigator.geolocation.getCurrentPosition(function (p) {
          if (paused() || !on("place") || turn !== generation) return res({ ok: false, text: "設定已變更，沒有儲存位置" });
          var ok = P() && P().setPlace(label, { lat: p.coords.latitude, lon: p.coords.longitude });
          if (ok) { try { P().position({ lat: p.coords.latitude, lon: p.coords.longitude }, located() ? false : undefined); } catch (e) { /* 略過 */ } nativeSync(); }
          res({ ok: !!ok, text: ok ? "記好了：這裡是「" + label + "」" : "沒記成功" });
        }, function (e) { res({ ok: false, text: e && e.code === 1 ? "要先允許定位" : "暫時拿不到位置" }); }, { enableHighAccuracy: true, timeout: 20e3 });
      });
    },
    sync: function () { kick(); },
    /* 「連藍牙裝置」（os/bluetooth.js）：用到才載。感知頁打開「我的裝置」時先叫一次，按的當下就能直接開清單 */
    bluetooth: function () {
      if (W.YWBluetooth) return Promise.resolve(W.YWBluetooth);
      return btLoad = btLoad || new Promise(function (ok, no) {
        var el = document.createElement("script");
        el.src = "./os/bluetooth.js"; el.async = true;
        el.onload = function () { W.YWBluetooth ? ok(W.YWBluetooth) : no(new Error("bluetooth")); };
        el.onerror = function () { btLoad = null; el.remove(); no(new Error("bluetooth")); };
        document.head.appendChild(el);
      });
    },
    native: function () { return !!NAT; },
    // 原生 App 才做得到的項目（網頁版在感知頁標「要裝 App」）
    webCan: { battery: !!navigator.getBattery, weather: !!navigator.geolocation, place: !!navigator.geolocation, city: !!navigator.geolocation, return: true, headphones: !!(navigator.mediaDevices && navigator.mediaDevices.enumerateDevices), music: true, screenshare: true, cycle: true, mood: true, calendar: true },
    request: async function (ids) {
      if (paused() || !Array.isArray(ids) || !ids.length ||
          !ids.every(function (id) { return typeof id === "string" && on(id); })) return {ok:false,code:"off"};
      if (!NAT || !NAT.requestPermissions) return {ok:true};
      try { return await NAT.requestPermissions({sources:Array.from(new Set(ids))}); }
      catch (e) { return {ok:false,text:String(e && e.message || e)}; }
    },
  };

  /* ---------- 耳機（網頁：裝置清單多了一個耳機類的輸出；標籤要先有過麥克風權限才看得到名字） ---------- */
  /* 耳機、車機、音響：看得到名字的才認得出來；電腦手機自己的喇叭、螢幕、「預設」不算 */
  var btLoad = null;
  var GEAR = /airpods|head\s?phone|headset|ear\s?(?:bud|phone)|hands.?free|buds|bluetooth|speaker|sound\s?(?:core|link|bar)|car\b|carplay|homepod|sonos|\bjbl\b|\bbose\b|beats|marshall|\bsony\b|\bw[hf]-|edifier|漫步者|藍牙|蓝牙|耳機|耳机|音響|音响|音箱|車|车/i;
  var BUILTIN = /built.?in|internal|realtek|conexant|high definition|\bhdmi\b|display|monitor|macbook|imac|iphone|ipad|speakerphone|earpiece|內建|内置|聽筒|听筒/i;
  function gear(list) {
    var names = [];
    list.forEach(function (d) {
      if (d.kind !== "audiooutput" && d.kind !== "audioinput" || d.deviceId === "default" || d.deviceId === "communications") return;
      var full = String(d.label || "").replace(/^(?:default|communications|預設|默认)\s*[-－:：]\s*/i, "").replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)$/i, "").trim();
      var m = /^(speakers?|headphones?|headset|earphones?|揚聲器|扬声器|喇叭|耳機|耳机)\s*\((?:\d+\s*-\s*)?(.+)\)$/i.exec(full);   // Windows 的寫法：「Headphones (AirPods Pro)」，真的名字在括號裡
      var n = (m && !/^bluetooth$/i.test(m[2]) ? m[2].replace(/\s+(?:stereo|hands-free.*)$/i, "") : full.replace(/\s*\(.*\)$/, "")).trim().slice(0, 40);
      if (!n || /^(?:speakers?|揚聲器|扬声器|喇叭)$/i.test(n) || !GEAR.test(d.label) || BUILTIN.test(d.label) || names.indexOf(n) >= 0) return;
      names.push(n);
    });
    return names;
  }
  var outs = null, audioQuery=0;
  function headphones() {
    var request=++audioQuery;
    if (NAT || paused() || !on("headphones") || !navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
      outs=null;
      return;
    }
    navigator.mediaDevices.enumerateDevices().then(function (list) {
      if (request!==audioQuery || paused() || !on("headphones")) return;
      var now = gear(list), before = outs;
      outs = now;
      if (before === null) {   // 剛開始看：上次留下、現在不在的「還連著」要收掉；本來就連著的記成「正連著」（不說「剛連上」）
        var known = P().devices ? P().devices().filter(function (d) { return d.on && d.via !== "ble"; }) : [];
        if (!now.length) { if (known.length) rep("headphones", { on: false }); return; }
        known.forEach(function (d) { if (now.indexOf(d.raw) < 0 && now.indexOf(d.name) < 0) rep("headphones", { on: false, name: d.raw || d.name }); });
        now.forEach(function (n) { rep("headphones", { on: true, name: n, seen: true }); });
        return;
      }
      if (P().keepDevices) P().keepDevices(now.filter(function (n) { return before.indexOf(n) >= 0; }));
      before.filter(function (n) { return now.indexOf(n) < 0; }).forEach(function (n) { rep("headphones", { on: false, name: n }); });
      now.filter(function (n) { return before.indexOf(n) < 0; }).forEach(function (n) { rep("headphones", { on: true, name: n }); });
    }).catch(function () { /* 略過 */ });
  }
  if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener("devicechange", headphones);

  /* ---------- 餘溫裡的音樂、螢幕共享 ---------- */
  document.addEventListener("yw-music-play", function (e) { var d = e.detail || {}; if (!NAT && on("music") && d.name) rep("music", { title: d.name, artist: d.artist || "" }); });
  document.addEventListener("play", function (e) {   // 單曲循環重播不會發 yw-music-play：從頭開始播就算一次
    if (NAT || !on("music")) return;
    var a = e.target, m = navigator.mediaSession && navigator.mediaSession.metadata;
    if (!a || a.tagName !== "AUDIO" || a.currentTime > 2 || !m || !m.title) return;
    rep("music", { title: m.title, artist: m.artist || "" });
  }, true);
  W.addEventListener("yw:screen", function (e) {
    var d = e.detail || {};
    if (!on("screenshare")) return;
    if (d.type === "state") rep("screenshare", { on: d.mode === "live" || (d.status && d.status.mode === "live") });
    else if (d.type === "stopped") rep("screenshare", { on: false });
  });

  /* ---------- 月汐：生理期、心情（只讀這台手機上的紀錄） ---------- */
  var MOODS = { happy: ["開心", 0.7], calm: ["平靜", 0.3], low: ["低落", -0.6], anxious: ["焦慮", -0.6], irritable: ["有點煩", -0.5], sensitive: ["敏感", -0.3], weary: ["疲憊", -0.4], energetic: ["有活力", 0.6] };
  var cycSeen = "", cycLast = "";
  function iso(d) { return d.getFullYear() + "-" + (d.getMonth() < 9 ? "0" : "") + (d.getMonth() + 1) + "-" + (d.getDate() < 10 ? "0" : "") + d.getDate(); }
  function cycle() {
    if (!on("cycle") && !on("mood")) return;
    var db = null;
    try { db = JSON.parse(localStorage.getItem("warmth.cycle") || "null"); } catch (e) { db = null; }
    if (!db) return;
    var T = iso(new Date());
    if (on("cycle") && !NAT) {
      var per = (db.periods || []).filter(function (p) { return p && p.s && p.s <= T && (!p.e || p.e >= T); })[0];
      var day = per ? Math.round((new Date(T) - new Date(per.s)) / 864e5) + 1 : undefined;
      var ph = per && (!per.e || day <= 10) ? "period" : "none";
      if (ph + T !== cycLast) { cycLast = ph + T; rep("cycle", { phase: ph, day: day }, undefined, "web"); }
    }
    if (on("mood")) {
      var r = db.days && db.days[T], m = r && Array.isArray(r.mood) ? r.mood : [];
      var k = T + ":" + m.join(",");
      if (m.length && k !== cycSeen && cycSeen !== "") { var last = m[m.length - 1], mm = MOODS[last]; if (mm) rep("mood", { label: mm[0], valence: mm[1], id: k }); }
      cycSeen = k;
    }
  }
  W.addEventListener("storage", function (e) { if (e.key === "warmth.cycle") cycle(); });

  /* ---------- 餘溫自己的行事曆（她跟 TA 約好的事）：半小時內要開始的 ---------- */
  function calendar() {
    if (NAT || !on("calendar")) return;
    var list = [];
    try { list = (W.YWPerceptCalendar && W.YWPerceptCalendar()) || []; } catch (e) { list = []; }
    var now = Date.now();
    list.forEach(function (ev) { if (ev && ev.startsAt - now <= 40 * MIN && ev.startsAt - now > -5 * MIN) rep("calendar", ev); });
  }

  /* ---------- 迴圈 ---------- */
  function kick() {
    if (!P()) return;
    geo();
    nativeSync();
    battery(); headphones();
    if (paused()) return;
    cycle(); calendar();
  }
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") { checkReturn(); kick(); }
    else seen();
  });
  W.addEventListener("pagehide", seen);
  W.addEventListener("yw:locate", function () { if (P()) geo(); });
  function boot() {
    if (!P()) return setTimeout(boot, 800);
    checkReturn();
    kick();
    var cityOn = on("city");
    P().on(function (type) {
      if (type !== "settings") return;
      generation++;
      var now = on("city");
      if (now && !cityOn && located()) W.YWLocate.share();   // 在感知的清單裡打開「換了城市」：手上這座馬上給，不必等下次更新
      cityOn = now;
      if (!on("return")) seen();
      kick();
    });
    if (W.YWDevice && W.YWDevice.on) W.YWDevice.on("privacy",function (change) {
      if (change && typeof change.paused === "boolean") P().deviceChanged();
    });
    setInterval(function () { if (document.visibilityState === "visible") { kick(); seen(); } }, 5 * MIN);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
