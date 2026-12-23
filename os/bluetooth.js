/* 餘溫・連藍牙裝置（外殼頁按需載入，window.YWBluetooth）
   ──────────────────────────────────────────────────────────────
   感知頁「我的裝置 › 連藍牙裝置」用。瀏覽器的 Web Bluetooth：她按了按鈕、在系統的清單裡自己挑一台，才連得上那一台。
   只讀兩樣：裝置名字、電量（標準的 battery_service，有公開才有）。不掃描附近、不讀別的資料、不傳出去。
   連上、斷開和電量都交給 YWPercept（來源 headphones），由感知決定要不要告訴 TA。

   照實說的限制：
   - iPhone／iPad 的瀏覽器、Firefox 沒有這個功能；Android 的 Chrome、Edge 和電腦的 Chrome、Edge 有，而且要 https。
   - 很多藍牙耳機（包括 AirPods）走傳統藍牙，不會出現在清單裡，或不公開電量。
   - 只在餘溫開著時有效；重新打開餘溫之後，要再按一次才會連回來（瀏覽器有記住授權的話會自己試）。 */
(function () {
  "use strict";
  var W = window;
  if (W.YWBluetooth) return;
  var MIN = 6e4, live = new Map(), busy = false;   // live：這次打開餘溫期間挑過的裝置 id → { device, want, name, battery, triedAt }

  function P() { return W.YWPercept || null; }
  function ready() { var p = P(); return !!(p && p.enabled("headphones")); }
  function bt() { return W.isSecureContext !== false && W.navigator && W.navigator.bluetooth && W.navigator.bluetooth.requestDevice ? W.navigator.bluetooth : null; }
  function isIOS() { var n = W.navigator; return /iPhone|iPad|iPod/.test(n.userAgent || "") || (n.platform === "MacIntel" && n.maxTouchPoints > 1); }
  /** 這台能不能用；不能就說為什麼 */
  function support() {
    if (bt()) return { ok: true, text: "" };
    if (isIOS()) return { ok: false, text: "iPhone 和 iPad 的瀏覽器不開放網頁連藍牙。可以改成自己把裝置加進清單。" };
    if (W.isSecureContext === false) return { ok: false, text: "要用 https 打開餘溫，瀏覽器才准連藍牙。" };
    return { ok: false, text: "這個瀏覽器不能連藍牙。Android 或電腦的 Chrome、Edge 可以；其他瀏覽器請自己把裝置加進清單。" };
  }
  function tell(on, x) { var p = P(); if (!p || !ready()) return; var v = { on: on, name: x.name, via: "ble" }; if (on && x.battery != null) v.battery = x.battery; try { p.report({ source: "headphones", value: v, origin: "ble" }); } catch (e) { /* 感知自己出錯不影響連線 */ } }
  function wait(job, ms) { var t; return Promise.race([job, new Promise(function (_r, no) { t = setTimeout(function () { no(new Error("timeout")); }, ms); })]).finally(function () { clearTimeout(t); }); }

  async function battery(x, server) {
    try {
      var c = await (await server.getPrimaryService("battery_service")).getCharacteristic("battery_level");
      var set = function (view) { var n = view && view.byteLength ? view.getUint8(0) : NaN; if (!(n <= 100)) return false; var changed = x.battery !== n; x.battery = n; return changed; };
      set(await c.readValue());
      if (c.properties && c.properties.notify) {
        c.addEventListener("characteristicvaluechanged", function (e) { if (live.get(x.device.id) === x && x.device.gatt.connected && set(e.target.value)) tell(true, x); });
        await c.startNotifications();
      }
      return x.battery != null;
    } catch (e) { return x.battery != null; }   // 沒公開電量：照實說沒有，不猜
  }
  async function open(x) {
    x.triedAt = Date.now();
    var server = await wait(x.device.gatt.connect(), 15e3);
    x.battery = null;
    var has = await wait(battery(x, server), 8e3).catch(function () { return false; });
    if (live.get(x.device.id) !== x || !ready()) { try { x.device.gatt.disconnect(); } catch (e) { /* 略過 */ } return null; }
    tell(true, x);
    return has;
  }
  /** 和感知存的寫法一樣（引號、括號拿掉），刪除或斷開時才對得上 */
  function nameOf(device) { return Array.from(String(device.name || "").replace(/[\u0000-\u001f\u007f\u2028\u2029「」『』【】\[\]<>{}〔〕]/g, " ").replace(/\s+/g, " ").trim()).slice(0, 40).join("") || "藍牙裝置"; }
  function track(device) {
    var x = live.get(device.id);
    if (x) { x.want = true; return x; }
    x = { device: device, name: nameOf(device), want: true, battery: null, triedAt: 0 };
    live.set(device.id, x);
    device.addEventListener("gattserverdisconnected", function () { x.battery = null; tell(false, x); });
    return x;
  }
  /** 一定要在她按下按鈕的當下呼叫。回 { ok, text, name?, battery? } */
  async function pick() {
    var s = support();
    if (!s.ok) return s;
    if (!ready()) return { ok: false, text: "先打開感知和「耳機與裝置」這一項" };
    if (busy) return { ok: false, text: "正在連，等一下" };
    busy = true;
    try {
      var device;
      try { device = await bt().requestDevice({ acceptAllDevices: true, optionalServices: ["battery_service"] }); }
      catch (e) {
        var n = e && e.name;
        if (n === "NotFoundError") return { ok: false, cancelled: true, text: "沒有選裝置" };
        if (n === "SecurityError" || n === "NotAllowedError") return { ok: false, text: "瀏覽器沒有允許藍牙，請到網站權限裡打開" };
        return { ok: false, text: "打不開藍牙清單，看看手機的藍牙有沒有開" };
      }
      var x = track(device);
      if (!device.gatt) return { ok: false, text: "「" + x.name + "」不接受瀏覽器連線" };
      try {
        var has = await open(x);
        if (has === null) return { ok: false, text: "感知剛剛關掉了，沒有連" };
        return { ok: true, name: x.name, battery: x.battery, text: "連上「" + x.name + "」了" + (has ? "，電量 " + x.battery + "%" : "；這台沒有公開電量") };
      } catch (e) {
        x.want = false;
        try { device.gatt.disconnect(); } catch (_e) { /* 略過 */ }
        return { ok: false, text: "連不上「" + x.name + "」。裝置要開著、在旁邊；有些耳機不接受瀏覽器連線" };
      }
    } finally { busy = false; }
  }
  /** 斷開餘溫自己的連線（手機系統的藍牙配對不受影響） */
  function drop(name) {
    var n = 0;
    live.forEach(function (x) { if (name && x.name !== name) return; x.want = false; try { if (x.device.gatt.connected) { x.device.gatt.disconnect(); n++; } } catch (e) { /* 略過 */ } });
    return n;
  }
  /** 回到餘溫時，把剛才斷掉的那幾台悄悄試一次 */
  function again() {
    if (busy || !ready()) return;
    live.forEach(function (x) {
      if (!x.want || !x.device.gatt || x.device.gatt.connected || Date.now() - x.triedAt < 2 * MIN) return;
      open(x).catch(function () { try { x.device.gatt.disconnect(); } catch (e) { /* 不在旁邊：下次再說 */ } });
    });
  }
  async function resume() {   // 瀏覽器記得她以前挑過的（目前只有部分 Chrome 有）
    var b = bt();
    if (!b || !b.getDevices || !ready()) return;
    try {
      var names = P().devices().filter(function (d) { return d.via === "ble"; }).map(function (d) { return d.raw; });
      (await b.getDevices()).forEach(function (d) { if (d.name && names.indexOf(nameOf(d)) >= 0 && !live.has(d.id)) track(d); });
      again();
    } catch (e) { /* 沒有就沒有 */ }
  }
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") again(); });
  if (P()) P().on(function (t) { if (t === "settings" && !ready()) drop(); });

  W.YWBluetooth = {
    support: support, pick: pick, drop: drop, again: again, resume: resume,
    names: function () { var a = []; live.forEach(function (x) { if (x.device.gatt && x.device.gatt.connected) a.push(x.name); }); return a; },
  };
  resume();
})();
