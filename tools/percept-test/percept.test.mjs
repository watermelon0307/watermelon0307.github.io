// 感知核心（yw-percept.js）的單元測試：node tools/percept-test/percept.test.mjs
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const P = require("../../yw-percept.js");

function kit(start = Date.UTC(2026, 11, 11, 2, 0)) {
  const mem = {}, clock = { t: start };
  const storage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } };
  const k = P.create({ storage, now: () => clock.t });
  return { k, clock, mem, adv: (min) => { clock.t += min * 6e4; } };
}
let n = 0;
const t = (name, f) => { f(); n++; console.log("✓", name); };
const ALL = Object.fromEntries(P.SOURCES.map((s) => [s.id, { on: true }]));

t("二十種訊號", () => assert.equal(P.SOURCES.length, 20));

t("預設全關：她沒開的不收", () => {
  const { k } = kit();
  assert.equal(k.report({ source: "battery", value: { level: 5 } }).code, "off");
  k.configure({ on: true });
  assert.equal(k.report({ source: "battery", value: { level: 5 } }).code, "off");
  k.configure({ src: { battery: { on: true } } });
  assert.equal(k.report({ source: "battery", value: { level: 50 } }).ok, true);
});

t("格式不對擋掉、重送不重複", () => {
  const { k } = kit();
  k.configure({ on: true, src: ALL });
  assert.equal(k.report({ source: "battery", value: { level: 500 } }).code, "bad");
  assert.equal(k.report({ source: "nope", value: {} }).code, "bad");
  assert.equal(k.report({ source: "battery", value: { level: 40 } }).ok, true);
  assert.equal(k.report({ source: "battery", value: { level: 40 } }).code, "dup");
});

t("下雨叫醒，紙條只說發生了什麼", () => {
  const { k, adv } = kit();
  k.configure({ on: true, src: ALL });
  k.report({ source: "weather", value: { cond: "cloudy", temp: 20 } });
  adv(40);
  const r = k.report({ source: "weather", value: { cond: "rain", temp: 19 } });
  assert.ok(r.event && r.wake, "應該叫醒");
  assert.match(r.wake.note, /外面開始下雨了（之前是多雲）/);
  assert.deepEqual(Object.keys(r.wake.glance.weather), ["available", "notable"]);
  assert.equal(typeof r.wake.glance.weather.notable, "boolean");
});

t("合併間隔內的事件併進下一張紙條；要緊的不等", () => {
  const { k, adv } = kit();
  k.configure({ on: true, src: ALL, gapMin: 30 });
  k.report({ source: "place", value: { label: "公司", state: "arrive" } });
  let w = k.take(); assert.ok(w); k.done(w.id, "slept");
  adv(5);
  const r = k.report({ source: "battery", value: { level: 8 } });
  assert.ok(r.event && !r.wake, "30 分鐘內不叫醒");
  adv(2);
  const c = k.report({ source: "city", value: { city: "台北" } });
  assert.ok(!c.event, "第一次知道城市不算「換了」");
  adv(1);
  const c2 = k.report({ source: "city", value: { city: "上海" } });
  assert.ok(c2.wake, "換城市是要緊的");
  assert.match(c2.wake.note, /只剩 8%/);
  assert.match(c2.wake.note, /人已經在上海了（之前是台北）/);
});

t("上一次還沒處理完不疊加；defer 會把事件放回去", () => {
  const { k, adv } = kit();
  k.configure({ on: true, src: ALL, gapMin: 5 });
  k.report({ source: "screenshare", value: { on: true } });
  const w = k.take(); assert.ok(w);
  adv(10);
  k.report({ source: "battery", value: { level: 9 } });
  assert.equal(k.take(), null, "領走的還沒回報");
  k.defer(w.id);
  const w2 = k.take();
  assert.equal(w2.events.length, 2);
});

t("沒動靜就不叫醒", () => {
  const { k, adv } = kit();
  k.configure({ on: true, src: ALL });
  k.report({ source: "battery", value: { level: 80 } });
  adv(60);
  k.report({ source: "battery", value: { level: 70 } });
  assert.equal(k.take(), null);
});

t("連續幾天睡不好只在第一天叫醒", () => {
  const { k, adv } = kit();
  k.configure({ on: true, src: ALL });
  const a = k.report({ source: "sleep", value: { hours: 5, night: "d1" } });
  assert.equal(a.event.strength, 2);
  adv(24 * 60);
  const b = k.report({ source: "sleep", value: { hours: 4.5, night: "d2" } });
  assert.equal(b.event.strength, 1);
  assert.match(a.event.text, /五個小時/);
});

t("循環第九遍", () => {
  const { k, adv } = kit();
  k.configure({ on: true, src: ALL });
  let last;
  for (let i = 0; i < 9; i++) { last = k.report({ source: "music", value: { title: "晴天", artist: "某某" } }); adv(4); }
  assert.match(last.event.text, /循環第九遍/);
});

t("步數跨過兩萬", () => {
  const { k } = kit();
  k.configure({ on: true, src: ALL });
  k.report({ source: "steps", value: { today: 9000, day: "x" } });
  k.report({ source: "steps", value: { today: 12000, day: "x" } });
  const r = k.report({ source: "steps", value: { today: 20100, day: "x" } });
  assert.equal(r.event.text, "今天走了兩萬步");
});

t("翻一翻有數字、記進讀取紀錄；沒開的照實說", () => {
  const { k } = kit();
  k.configure({ on: true, src: { battery: { on: true } } });
  k.report({ source: "battery", value: { level: 33, charging: true } });
  const r = k.look(["battery", "sleep"], "小雨");
  assert.match(r.text, /33%，充電中/);
  assert.match(r.text, /睡眠：她沒有開放/);
  assert.equal(k.status().reads[0].who, "小雨");
});

t("常去的地方：座標不存、到家／離開", () => {
  const { k, mem, adv } = kit();
  k.configure({ on: true, src: { place: { on: true }, city: { on: true } } });
  k.setPlace("家", { lat: 25.03321, lon: 121.56542 });
  const r = k.position({ lat: 25.0335, lon: 121.5655 });
  assert.equal(r.place.event.text, "到家了");
  adv(30);
  const l = k.position({ lat: 25.05, lon: 121.6 });
  assert.equal(l.place.event.text, "離開家了");
  assert.ok(!JSON.stringify(mem).includes("25.0335"), "她的即時座標不落地");
});

t("關掉一項會刪掉那一項的資料", () => {
  const { k } = kit();
  k.configure({ on: true, src: { mood: { on: true } } });
  k.report({ source: "mood", value: { label: "有點煩", valence: -0.5 } });
  k.configure({ src: { mood: { on: false } } });
  k.configure({ src: { mood: { on: true } } });
  assert.match(k.look("mood").text, /最近沒有資料/);
});

t("只記紙條的項目不單獨叫醒", () => {
  const { k } = kit();
  k.configure({ on: true, src: { headphones: { on: true } } });
  const r = k.report({ source: "headphones", value: { on: true, name: "AirPods" } });
  assert.ok(r.event && !r.wake);
  k.configure({ src: { headphones: { wake: true } } });
});

t("聊天時的一行近況", () => {
  const { k } = kit();
  k.configure({ on: true, src: ALL });
  k.report({ source: "weather", value: { cond: "rain" } });
  k.report({ source: "place", value: { label: "公司", state: "arrive" } });
  assert.match(k.note(), /在公司、外面下雨/);
  k.configure({ who: ["c1"] });
  assert.match(k.note("c1"), /在公司、外面下雨/);
  assert.equal(k.note("c2"), "");
  assert.equal(k.note(), "");
});

t("細節和近況檢查同一個角色編號，切換接收人不轉寄舊紙條", () => {
  const {k,adv}=kit();
  k.configure({on:true,src:ALL,who:["c1"]});
  k.report({source:"weather",value:{cond:"cloudy"}});
  adv(60);
  k.report({source:"weather",value:{cond:"rain"}});
  const held=k.take();
  assert.ok(held?.note);
  assert.equal(k.look(["weather"],"同名","c2").ok,false);
  assert.equal(k.look(["weather"],"同名").ok,false);
  assert.equal(k.status().reads.length,0);
  assert.equal(k.look(["weather"],"同名","c1").ok,true);
  k.configure({who:["c1","c1"]});
  assert.ok(k.leased(held.id));
  k.configure({who:["c2"]});
  assert.equal(k.leased(held.id),null);
  assert.equal(k.take(),null);
  assert.equal(k.note("c1"),"");
  assert.equal(k.look(["weather"],"同名","c1").ok,false);
  for(const bad of [[],[""],"c1",{},null,[false],["a".repeat(181)]]){
    k.configure({on:true,who:bad});
    assert.equal(k.settings().on,false);
    assert.deepEqual(k.settings().who,["c2"]);
  }
  k.configure({on:"false",src:{battery:{on:"false"}}});
  assert.equal(k.enabled("battery"),false);
});

t("紙條逾時重領後換編號，舊工作無法關閉重領的紙條", () => {
  const {k,adv}=kit();
  k.configure({ on:true, src:ALL });
  k.report({source:"weather", value:{cond:"cloudy"}});
  adv(60);
  k.report({source:"weather", value:{cond:"rain"}});
  const w=k.take();
  assert.equal(k.leased(w.id).id,w.id);
  adv(15);
  assert.equal(k.leased(w.id),null);
  const next=k.take();
  assert.notEqual(w.id,next.id);
  assert.equal(k.done(w.id,"spoke"),false);
  assert.equal(k.defer(w.id),false);
  assert.match(k.leased(next.id).note,/雨/);
  assert.equal(k.done(next.id,"spoke"),true);
  assert.equal(k.done(next.id,"slept"),false);
});

t("同身分其他頁的撤銷立即生效，其他鍵和值更新不觸發權限變更", () => {
  const mem={},storage={getItem:k=>mem[k],setItem:(k,v)=>{mem[k]=v;}};
  const a=P.create({storage});
  let notify;
  const b=P.create({storage,events:{addEventListener(type,fn){ if(type==="storage") notify=fn; }}});
  const events=[];
  a.configure({on:true,src:ALL});
  assert.equal(b.enabled("weather"),true);
  b.on(type=>events.push(type));
  a.report({source:"weather",value:{cond:"rain"}});
  notify({key:"yw.percept.v1",storageArea:storage});
  assert.match(b.note(),/下雨/);
  a.configure({on:false});
  notify({key:"not-ours",storageArea:storage});
  notify({key:"yw.percept.v1",storageArea:{}});
  assert.equal(b.enabled("weather"),true);
  notify({key:"yw.percept.v1",storageArea:storage});
  assert.equal(b.enabled("weather"),false);
  assert.equal(b.note(),"");
  assert.deepEqual(events,["sync","settings"]);
});

const MORNING = new Date(2026, 11, 11, 10, 0).getTime();   // 當地早上十點：「同一天／隔天」不會因為跑測試的時區不同而變

t("網頁版沒有城市名：離開原本的城市 40 公里以上就算換了城市", () => {
  const { k, adv } = kit(MORNING);
  k.configure({ on: true, src: { city: { on: true } } });
  const taipei = { lat: 25.033, lon: 121.565 }, kaohsiung = { lat: 22.627, lon: 120.301 };
  assert.ok(!k.position(taipei).city, "第一次知道在哪：只記錨點，不算「換了」");
  adv(10);
  assert.ok(!k.position({ lat: 25.06, lon: 121.52 }).city, "同一座城市裡移動不算");
  adv(120);
  const a = k.position(kaohsiung);
  assert.ok(a.city && a.city.event, "到了 300 公里外要成一件事");
  assert.equal(a.city.event.text, "人已經在另一座城市了");
  assert.ok(a.city.wake, "換城市是要緊的：叫醒");
  assert.doesNotMatch(a.city.wake.note, /之前是/, "沒有名字就不寫「之前是」");
  adv(10);
  assert.ok(!k.position({ lat: 22.64, lon: 120.32 }).city, "到了以後在當地移動不再提");
  adv(24 * 60);
  const b = k.position(taipei);
  assert.ok(b.city && b.city.event, "隔天回來也是一件事");
});

t("兩座城市來回跑：隔幾天再去同一座照樣提醒；同一天同一個方向只說一次", () => {
  const { k, adv } = kit(MORNING);
  k.configure({ on: true, src: { city: { on: true } } });
  const go = (city) => k.report({ source: "city", value: { city } });
  go("上海");
  adv(60);
  assert.equal(go("北京").event.text, "人已經在北京了");
  adv(3 * 24 * 60);
  assert.equal(go("上海").event.was, "北京");
  adv(4 * 24 * 60);
  const again = go("北京");
  assert.ok(again.event, "一個星期後再到北京，要再提醒一次");
  assert.equal(again.event.was, "上海");
  adv(30); go("上海"); adv(30);
  assert.equal(go("北京").code, "quiet", "同一天又跳回北京（定位在邊界來回跳）：不重複提醒");
});

t("兩個分頁共用一份資料：另一個分頁關掉的項目，不會被這個分頁記著的舊副本存回來", () => {
  // 照瀏覽器的樣子各載一次 yw-percept.js（各有各的 window.YWPercept）；一邊寫入，另一邊收到 storage 事件
  const code = readFileSync(new URL("../../yw-percept.js", import.meta.url), "utf8");
  const disk = {}, tabs = [];
  const tab = () => {
    const me = { heard: [] };
    const win = { addEventListener: (type, f) => { if (type === "storage") me.heard.push(f); } };
    win.localStorage = me.ls = { getItem: (k) => disk[k] ?? null, setItem: (k, v) => { disk[k] = String(v); tabs.forEach((o) => { if (o !== me) o.heard.forEach((f) => f({ key: k, newValue: String(v), storageArea: o.ls })); }); } };
    win.window = win;
    vm.runInNewContext(code, win);
    tabs.push(me);
    return win.YWPercept;
  };
  const A = tab(), B = tab();
  A.configure({ on: true, src: { place: { on: true }, battery: { on: true } } });
  A.report({ source: "place", value: { label: "家", state: "arrive" } });
  assert.equal(B.enabled("place"), true);                    // B 這時把整份資料讀進記憶體
  A.configure({ src: { place: { on: false } } });             // 她在 A 關掉「到了常去的地方」
  B.report({ source: "battery", value: { level: 40 } });      // B 的電量事件進來
  const saved = JSON.parse(disk["yw.percept.v1"]);
  assert.equal(saved.set.src.place.on, false, "她關掉的項目不能被另一個分頁打開回來");
  assert.ok(!saved.cur.place && !saved.hist.place, "關掉時刪掉的資料不能跟著回來");
  assert.equal(saved.cur.battery.v.level, 40, "B 這一筆本身照樣記下來");
  assert.match(A.look("battery").text, /40%/, "A 也看得到 B 記的那一筆");
});

t("重送去重的記號不跟著兩個星期的回報一直累積；「同一件事只提醒一次」照樣算 14 天", () => {
  const { k, adv, mem, clock } = kit();
  k.configure({ on: true, src: { heart: { on: true }, workout: { on: true }, sleep: { on: true } } });
  assert.ok(k.report({ source: "workout", value: { type: "swimming", minutes: 40, id: "w1" } }).event);
  const woke = clock.t, night = { hours: 5, night: "2026-12-11" };
  assert.ok(k.report({ source: "sleep", value: night, at: woke }).event);
  for (let i = 0; i < 30 * 12; i++) { adv(5); k.report({ source: "heart", value: { bpm: 58 + (i * 7) % 45 } }); }   // 手錶每 5 分鐘一筆心率
  // 原生 App 每次同步都把「最近一晚」整筆重送，最長到睡醒後 36 小時：30 小時後這一筆還是要認得出是重送
  assert.equal(k.report({ source: "sleep", value: night, at: woke }).code, "dup");
  for (let i = 0; i < 12 * 288; i++) { adv(5); k.report({ source: "heart", value: { bpm: 58 + (i * 7) % 45 } }); }   // 一共 13 天多
  const keys = Object.keys(JSON.parse(mem["yw.percept.v1"]).keys);
  const plain = keys.filter((x) => !x.startsWith("ev:"));
  assert.ok(plain.length <= 2 * 288 + 10, `重送去重的記號只留兩天份，現在有 ${plain.length} 個（整份資料 ${Math.round(mem["yw.percept.v1"].length / 1024)} KB，每一筆回報都要整份重寫）`);
  assert.ok(keys.includes("ev:workout:w1"), "事件的記號留 14 天");
  const again = k.report({ source: "workout", value: { type: "swimming", minutes: 41, id: "w1" } });   // 快兩個星期後同一筆運動又送來
  assert.ok(again.ok && !again.event, "同一件事不再提醒一次");
  adv(1);
  const hr = { source: "heart", value: { bpm: 77 } };
  assert.equal(k.report(hr).ok, true);
  assert.equal(k.report(hr).code, "dup", "剛送過的重送照樣擋掉");
});

console.log(`\n${n} 項全部通過`);
