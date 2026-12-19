// 感知採集端（yw-percept-collect.js）的單元測試：node tools/percept-test/percept-collect.test.mjs
// 視窗、定位、電量、fetch、原生外掛都是假的（不連網）；感知核心與「這台手機」用真的檔案。
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const PK = require("../../yw-percept.js");
const DEV = require("../../yw-device.js");
const code = readFileSync(new URL("../../yw-percept-collect.js", import.meta.url), "utf8");

const HOME = { lat: 25.03321, lon: 121.56542 }, FAR = { lat: 22.63, lon: 120.3 };
const fix = (p) => ({ coords: { latitude: p.lat, longitude: p.lon } });
const flush = () => new Promise((r) => setImmediate(r));   // 等假的 Promise 鏈（電量、天氣、原生排隊）跑完

function world(opt = {}) {
  const clock = { t: opt.at ?? new Date(2026, 11, 17, 10, 0).getTime() };
  const ls = Object.assign({}, opt.ls);
  const localStorage = { getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: (k) => { delete ls[k]; } };
  const bag = () => { const m = {}; return { m, add: (type, f) => { (m[type] = m[type] || []).push(f); }, fire: (type, ev) => (m[type] || []).forEach((f) => f(ev || {})) }; };
  const doc = bag(), win = bag(), bat = bag(), nat = bag(), app = bag();
  const watches = new Map(), fetched = [], configs = [], queue = [];
  let wid = 0;
  class FakeDate extends Date { constructor(...a) { if (a.length) super(...a); else super(clock.t); } static now() { return clock.t; } }
  const P = PK.create({ storage: localStorage, now: () => clock.t });
  const battery = { level: 0.5, charging: false, addEventListener: bat.add };
  const W = {
    console, Date: FakeDate, setTimeout: () => 0, setInterval: () => 0, localStorage, AbortSignal: {},
    document: { readyState: "complete", visibilityState: "visible", addEventListener: doc.add },
    navigator: {
      userAgent: "node",
      geolocation: { watchPosition: (ok) => { watches.set(++wid, ok); return wid; }, clearWatch: (id) => { watches.delete(id); }, getCurrentPosition: (ok) => ok(fix(opt.here || HOME)) },
      getBattery: () => Promise.resolve(battery),
    },
    addEventListener: win.add,
    fetch: (url) => { fetched.push(String(url)); return Promise.resolve({ json: () => Promise.resolve({ current: { weather_code: 2, temperature_2m: 21 } }) }); },
    YWPercept: P,
  };
  W.window = W;
  W.YWDevice = DEV.create(W);
  if (opt.native) {
    W.Capacitor = {
      isNativePlatform: () => true,
      Plugins: {
        WarmthPercept: { configure: (o) => { configs.push(JSON.parse(JSON.stringify(o))); return Promise.resolve(); }, drain: () => Promise.resolve({ items: queue.splice(0) }), addListener: nat.add },
        App: { addListener: app.add },
      },
    };
  }
  if (opt.lock) W.ywLock = { writable: () => opt.lock.ok };   // 單一分頁寫入鎖（yw-lock.js）：這個分頁現在能不能寫
  if (opt.setup) opt.setup(P, W);
  vm.createContext(W);
  vm.runInContext(code, W, { filename: "yw-percept-collect.js" });
  return {
    P, W, clock, ls, watches, fetched, configs, queue, battery, doc, win, bat, nat, app,
    stored: () => ls["yw.percept.v1"] || "",
    cur: (id) => { const c = JSON.parse(ls["yw.percept.v1"] || "{}").cur || {}; return c[id] ? c[id].v : null; },
    last: (id) => P.status().sources.find((s) => s.id === id).last,
    pause: (on) => W.YWDevice.privacy.pauseAll(on),
  };
}
let n = 0, bad = 0;
const t = async (name, f) => {   // 一項沒過不擋後面的：全部跑完再一起算
  try { await f(); n++; console.log("✓", name); } catch (e) { bad++; console.log("✗", name, "──", String(e && e.message || e).replace(/\s*\n\s*/g, " ").slice(0, 220)); }
};
const src = (...ids) => Object.fromEntries(ids.map((id) => [id, { on: true }]));

// 「這台手機」全部暫停、撤銷與重新開啟的行為由 collect.test.mjs 核對；這裡只看多分頁與月汐。

/* ---------- 沒拿到寫入鎖的分頁（另一個分頁正在用餘溫） ---------- */
await t("不是正在使用的那個分頁：電量、位置都不回報，也不拿座標去問天氣", async () => {
  const lock = { ok: true };
  const w = world({ lock, setup: (P) => { P.configure({ on: true, src: src("battery", "place", "weather") }); P.setPlace("家", HOME); } });
  await flush();
  assert.deepEqual(w.cur("battery"), { level: 50, charging: false }, "拿著鎖的分頁照常回報");
  lock.ok = false;                                            // 餘溫換到另一個分頁了：這一頁只剩說明卡
  const before = w.stored();
  w.battery.level = 0.08; w.bat.fire("levelchange");
  [...w.watches.values()][0](fix(HOME));
  await flush();
  assert.equal(w.stored(), before, "這個分頁不能再寫感知的資料");
  assert.equal(w.fetched.length, 0, "回報不了就不必問天氣");
  lock.ok = true;
  w.battery.level = 0.07; w.bat.fire("levelchange");
  assert.equal(w.cur("battery").level, 7, "拿回鎖之後照常");
});

/* ---------- 月汐的生理期：要跟月汐自己畫面上的算法（os/cycle.js 的 perOf）一樣 ---------- */
const moon = { localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
vm.runInNewContext(readFileSync(new URL("../../os/cycle-core.js", import.meta.url), "utf8"), { window: moon, document: { documentElement: { getAttribute: () => null } } });
const M = moon.MoonCore;
const perOfSrc = /\n\s*(function perOf\(d\) \{[^\n]*\})\n/.exec(readFileSync(new URL("../../os/cycle.js", import.meta.url), "utf8"));
const perOf = (db, T) => new Function("S", "M", perOfSrc[1] + "\nreturn perOf(S.T);")({ db, T }, M);   // 月汐說「今天」在不在經期
const moonDb = (periods, periodLen = 0) => ({ v: 2, periods, days: {}, cfg: { periodLen } });
const onDay = (T, db) => { const a = T.split("-").map(Number); return world({ at: new Date(a[0], a[1] - 1, a[2], 10, 0).getTime(), ls: { "warmth.cycle": JSON.stringify(db) }, setup: (P) => P.configure({ on: true, src: src("cycle") }) }); };

await t("生理期沒記結束日期：前 10 天算，第 11 天起不再說「生理期中」", () => {
  const db = moonDb([{ s: "2026-12-01", e: null }]);
  assert.deepEqual(onDay("2026-12-10", db).cur("cycle"), { phase: "period", day: 10 });
  assert.deepEqual(onDay("2026-12-11", db).cur("cycle"), { phase: "none" });
  const w = onDay("2026-12-28", db);
  assert.deepEqual(w.cur("cycle"), { phase: "none" });
  assert.doesNotMatch(w.P.note(), /生理期/, "聊天時的近況不能一直帶著「生理期中」");
});

await t("生理期沒記結束日期：過了第 10 天「生理期結束了」報得出去", () => {
  const w = onDay("2026-12-10", moonDb([{ s: "2026-12-01", e: null }]));
  assert.equal(w.last("cycle").text, "這幾天是生理期");
  w.clock.t += 864e5;
  w.W.YWPerceptCollect.sync();
  assert.equal(w.last("cycle").text, "生理期結束了");
});

await t("生理期有記結束日期：照她記的算，超過 10 天也一樣", () => {
  const db = moonDb([{ s: "2026-12-01", e: "2026-12-12" }]);
  assert.deepEqual(onDay("2026-12-11", db).cur("cycle"), { phase: "period", day: 11 });
  assert.deepEqual(onDay("2026-12-12", db).cur("cycle"), { phase: "period", day: 12 });
  assert.deepEqual(onDay("2026-12-13", db).cur("cycle"), { phase: "none" });
});

await t("很久以前沒記結束的那一次，不會蓋掉這一次", () => {
  const db = moonDb([{ s: "2026-11-05", e: null }, { s: "2026-12-15", e: null }]);
  assert.deepEqual(onDay("2026-12-17", db).cur("cycle"), { phase: "period", day: 3 });
});

await t("生理期：每一種紀錄都跟月汐自己的判斷一樣", () => {
  assert.ok(M && perOfSrc, "找不到月汐的 perOf");
  const T = "2026-12-17", diffs = [];
  let seen = 0;
  const check = (db, what) => {
    const want = perOf(db, T), got = onDay(T, db).cur("cycle");
    const exp = want ? { phase: "period", day: M.diff(want.s, T) + 1 } : { phase: "none" };
    seen++;
    if (JSON.stringify(got) !== JSON.stringify(exp)) diffs.push(what + " → 感知 " + JSON.stringify(got) + "、月汐 " + JSON.stringify(exp));
  };
  for (const len of [0, 3, 7, 10, 12, 14]) for (let off = 0; off <= 16; off++) {
    const s = M.add(T, -off);
    for (const e of [null, M.add(s, 2), T, M.add(T, 1), M.add(s, 12)]) check(moonDb([{ s, e }], len), `平常 ${len} 天、${off} 天前開始、結束 ${e}`);
    check(moonDb([{ s: M.add(T, -45), e: null }, { s, e: null }], len), `平常 ${len} 天、45 天前一次沒記結束、${off} 天前又開始`);
  }
  assert.equal(diffs.length, 0, `${seen} 種裡有 ${diffs.length} 種不一樣，例如：${diffs[0]}`);
});

console.log(bad ? `\n${bad} 項沒過（${n} 項通過）` : `\n${n} 項全部通過`);
process.exit(bad ? 1 : 0);
