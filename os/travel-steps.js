/* 行跡（旅行頁與聊天「＋ → 位置」共用；window.YWSteps）
   位置只有使用者按了才抓一次，只寫進這台裝置的 warmth.local.travel.steps（warmth.local.* 不進雲端同步，也不進備份檔）。
   要給 TA 看多細，由 warmth.local.travel.share 決定，預設誰都不給。給 TA 的只有文字，沒有座標。 */
(function (root) {
  'use strict';
  var KEY = 'warmth.local.travel.steps', SHARE = 'warmth.local.travel.share', DAY = 864e5, GAP = 36 * 36e5, KEEP = 14 * DAY;
  var LV = ['city', 'area', 'door'], LVN = { city: '城市', area: '街區', door: '門牌' };
  var MAX = 3;
  function box() { return root.localStorage; }
  function read(k, d) { try { var v = JSON.parse(box().getItem(k) || ''); return v && typeof v === 'object' ? v : d; } catch (e) { return d; } }
  function write(k, v) { box().setItem(k, JSON.stringify(v)); }
  function cut(s, n) { return Array.from(String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, n).join(''); }
  function num(n, a, b) { n = Number(n); return isFinite(n) && n >= a && n <= b ? n : null; }
  function norm(s) {
    if (!s || typeof s !== 'object') return null;
    var lat = num(s.lat, -90, 90), lng = num(s.lng, -180, 180), at = num(s.at, 1, 9e15);
    if (lat === null || lng === null || at === null || !s.id) return null;
    var o = { id: String(s.id).slice(0, 40), at: at, lat: lat, lng: lng, acc: num(s.acc, 0, 1e7) || 0, city: cut(s.city, 30), area: cut(s.area, 40), door: cut(s.door, 60), note: cut(s.note, 200) };
    if (s.iso && /^[A-Z]{2}$/.test(s.iso)) o.iso = s.iso;
    if (s.photo) o.photo = String(s.photo).slice(0, 40);
    if (typeof s.cut === 'boolean') o.cut = s.cut;
    return o;
  }
  function list() { var v = read(KEY, null); return (v && Array.isArray(v.steps) ? v.steps : []).map(norm).filter(Boolean).sort(function (a, b) { return a.at - b.at; }); }
  function save(steps) { write(KEY, { v: 1, steps: steps }); refresh(); fire(); return steps; }
  function put(step) {
    var s = norm(step); if (!s) throw new Error('step');
    var l = list().filter(function (x) { return x.id !== s.id; }); l.push(s); l.sort(function (a, b) { return a.at - b.at; });
    save(l); return s;
  }
  function remove(id) { save(list().filter(function (x) { return x.id !== id; })); }
  function clear() { box().removeItem(KEY); box().removeItem(SHARE); fire(); }
  function fire() { try { root.dispatchEvent(new CustomEvent('yw:steps')); } catch (e) { /* 測試環境沒有 */ } }

  /** 自動合併成一趟趟：同一個城市、前後不超過 36 小時算同一趟；cut 是使用者自己拆開（true）或併回去（false） */
  function trips(steps) {
    var out = [], cur = null;
    (steps || list()).forEach(function (s) {
      var last = cur && cur.steps[cur.steps.length - 1];
      var fresh = !last || (s.cut === true) || (s.cut !== false && ((s.city || '') !== (last.city || '') || s.at - last.at > GAP));
      if (fresh) { cur = { id: s.id, steps: [] }; out.push(cur); }
      cur.steps.push(s);
    });
    out.forEach(function (t) {
      t.from = t.steps[0].at; t.to = t.steps[t.steps.length - 1].at;
      t.cities = t.steps.map(function (s) { return s.city; }).filter(function (c, i, a) { return c && a.indexOf(c) === i; });
    });
    return out;
  }

  /** 一筆行跡在某個精細度下的文字。沒填的部分就停在上一層，不會自己補 */
  function label(s, lv) {
    var n = LV.indexOf(lv), p = [];
    if (s.city) p.push(s.city);
    if (n >= 1 && s.area) p.push(s.area);
    if (n >= 2 && s.door) p.push(s.door);
    return p.join('・');
  }
  /** 哪幾種精細度現在有資料可以給 */
  function levels(steps) {
    var l = steps || recent();
    return { city: l.some(function (s) { return !!s.city; }), area: l.some(function (s) { return !!s.area; }), door: l.some(function (s) { return !!s.door; }) };
  }
  function recent(now) { now = now || Date.now(); return list().filter(function (s) { return now - s.at < KEEP; }).slice(-MAX); }
  function stamp(at) { var d = new Date(at), p = function (n) { return (n < 10 ? '0' : '') + n; }; return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); }
  /** 真的會給 TA 看的內容，一筆一行（設定畫面的預覽也用這個） */
  function lines(lv, now) { return recent(now).map(function (s) { var t = label(s, lv); return t ? { at: s.at, text: stamp(s.at) + '　' + t } : null; }).filter(Boolean); }

  function shares() { var v = read(SHARE, null), by = v && v.by && typeof v.by === 'object' ? v.by : {}; return by; }
  function shareOf(cid) { var s = Object.prototype.hasOwnProperty.call(shares(), cid) ? shares()[cid] : null; return s && LV.indexOf(s.lv) >= 0 ? s.lv : ''; }
  function share(cid, lv) {
    var by = shares();
    if (LV.indexOf(lv) < 0) delete by[cid]; else by[cid] = { lv: lv, lines: lines(lv) };
    write(SHARE, { v: 1, by: by }); fire();
  }
  /** 行跡一改，給 TA 的那份跟著重算；刪掉的地點不會留在裡面 */
  function refresh() {
    var by = shares(), ks = Object.keys(by); if (!ks.length) return;
    ks.forEach(function (k) { if (LV.indexOf(by[k] && by[k].lv) < 0) delete by[k]; else by[k] = { lv: by[k].lv, lines: lines(by[k].lv) }; });
    write(SHARE, { v: 1, by: by });
  }
  /** 只定位一次。失敗時丟出說得清楚的錯誤 */
  function locate() {
    return new Promise(function (ok, no) {
      var g = root.navigator && root.navigator.geolocation;
      if (!g) return no(new Error('這個瀏覽器不能定位。'));
      g.getCurrentPosition(function (p) {
        var c = p.coords; ok({ lat: Math.round(c.latitude * 1e5) / 1e5, lng: Math.round(c.longitude * 1e5) / 1e5, acc: Math.round(c.accuracy || 0), at: Date.now() });
      }, function (e) {
        no(new Error(e && e.code === 1 ? '沒有拿到定位權限。可以到系統或瀏覽器的設定裡允許餘溫使用位置。' : e && e.code === 3 ? '等太久了，沒有定位到。到窗邊或開著 Wi‑Fi 再試一次。' : '這次沒有定位到。請確認裝置的定位服務有打開。'));
      }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
    });
  }
  root.YWSteps = { KEY: KEY, SHARE: SHARE, LV: LV, LVN: LVN, KEEP: KEEP, list: list, put: put, remove: remove, clear: clear, trips: trips, label: label, levels: levels, recent: recent, lines: lines, share: share, shareOf: shareOf, locate: locate, stamp: stamp, cut: cut, norm: norm, save: save };
})(typeof window === 'undefined' ? globalThis : window);
