// 感知叫醒的主程式那一段（index.app.js 的 ywPerceptRun／ywPerceptBoot）：從打包檔切出來，接上假的依賴跑一遍
// node tools/percept-test/percept-wake.test.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const PK = require("../../yw-percept.js");
const src = readFileSync(new URL("../../index.app.js", import.meta.url), "utf8");
const a = src.indexOf("/* ── 感知叫醒（yw-percept.js"), b = src.indexOf("const itA = Object.freeze(", a);
assert.ok(a > 0 && b > a, "找不到感知叫醒那一段");
assert.match(src, /_xA\.percept = \(I, C, B\) => ywPerceptRun\(I, C, B\);/, "percept 工作沒有登記");
assert.match(src, /ywPerceptBoot\(n\);/, "開機沒有呼叫 ywPerceptBoot");
const code = src.slice(a, b);

function world(opt = {}) {
  const now = { t: new Date(2026, 11, 11, 14, 0).getTime() };
  const mem = {};
  const P = PK.create({ storage: { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } }, now: () => now.t });
  const sent = [], llmCalls = [], queued = [];
  const ch = { id: "c1", name: "小雨", kind: "custom", data: { proactiveOff: false } };
  const state = { lastUserAt: opt.lastUserAt ?? 0, unanswered: 0 };
  const replies = (opt.replies || []).slice();
  const ctx = {
    now: () => new Date(now.t),
    data: { tuning: { proactive: { skipIfUserActiveWithinMin: 10 } } },
    db: { all: () => [], get: () => null },
    llm: { get: () => ({ name: opt.mock ? "mock" : "real", stream: async (q) => { llmCalls.push(q.messages[0].content); await opt.beforeReply?.(P,q); return replies.shift() || '{"do":"sleep"}'; } }) },
  };
  const g = {
    globalThis: null, console, JSON, String, Array, Math, Date, setInterval: () => 0, setTimeout: () => 0,
    zA: () => ch, hg: () => false, ywRelOff: () => false, ywInitOff: () => !!opt.initOff /* 「誰可以主動找你」擋下這位角色時回 true */, En: () => [ch], HC: () => state, b1: () => {},
    ywScheduleRoster:()=>new Map(opt.initOff?[]:[[ch.id,{role:ch,lastUserAt:state.lastUserAt}]]),
    ywBeginContact: () => {
      const ctrl=new AbortController();
      const active=()=>!ctrl.signal.aborted && !opt.initOff && opt.dc!==false && (!ticket.valid || ticket.valid());
      const ticket={signal:ctrl.signal,cancel:()=>ctrl.abort(),select:active,current:active,close:()=>{}};
      return ticket;
    },
    Dc: () => ({ ok: opt.dc !== false }), zE: () => ({ start: opt.sleepStart || "23:00", end: opt.sleepEnd || "07:00" }),
    Zl: () => "SYSTEM", ot: () => ({}), mr: () => [], oi: () => "", Lg: () => "", $t: (_e,_k,_at,body,actor) => {queued.push({body,actor}); return "j1";},
    N1: async (e, A, kind, seed) => { sent.push({ kind, seed }); return { outcome: "sent", msgs: [{ sender: A, kind: "text", content: "下雨了，有帶傘嗎？", meta: {} }] }; },
    AtA: (m) => m.map((x) => x.content).join("\n"),
  };
  g.globalThis = g; g.YWPercept = P;
  vm.createContext(g);
  vm.runInContext(code + "\n;globalThis.boot = ywPerceptBoot; globalThis.pick = ywPerceptWho; globalThis.run = ywPerceptRun; globalThis.parse = ywPerceptParse;", g);
  P.configure({ on: true, quiet: true, src: { weather: { on: true }, battery: { on: true } } });
  P.report({ source: "weather", value: { cond: "cloudy" }, at: now.t - 4e6 });
  const r = P.report({ source: "weather", value: { cond: "rain" } });
  const w = P.take();
  const job = { character_id: "c1" }, pay = { wakeId: w.id, note: w.note, events: w.events, glance: w.glance };
  return { P, g, ctx, sent, llmCalls, queued, pay, now, run: () => g.run(ctx, job, pay), wake: w, first: r };
}
let n = 0;
const t = async (name, f) => { await f(); n++; console.log("✓", name); };

await t("TA 決定開口：送一則、紙條記「開口了」", async () => {
  const w = world({ replies: ['{"do":"speak","angle":"問她有沒有帶傘"}'] });
  await w.run();
  assert.equal(w.sent.length, 1);
  assert.match(w.sent[0].seed, /外面開始下雨了/);
  assert.match(w.sent[0].seed, /問她有沒有帶傘/);
  assert.match(w.llmCalls[0], /上次|這陣子/);
  assert.equal(w.P.status().wakes[0].outcome, "spoke");
});

await t("叫醒 ≠ 開口：TA 決定繼續睡就什麼都不送", async () => {
  const w = world({ replies: ['{"do":"sleep","why":"她在上班，下雨不用特別說"}'] });
  await w.run();
  assert.equal(w.sent.length, 0);
  assert.equal(w.P.status().wakes[0].outcome, "slept");
});

await t("翻一翻：先 look 再決定，讀取記錄留下", async () => {
  const w = world({ replies: ['{"do":"look","look":["weather","battery"]}', '{"do":"speak","angle":"提醒帶傘"}'] });
  await w.run();
  assert.equal(w.llmCalls.length, 2);
  assert.match(w.llmCalls[1], /你翻了一下細節/);
  assert.match(w.llmCalls[1], /天氣：下雨/);
  assert.equal(w.P.status().reads[0].who, "小雨");
  assert.equal(w.sent.length, 1);
});

await t("最多翻一次：第二次還要翻就當作繼續睡", async () => {
  const w = world({ replies: ['{"do":"look","look":["weather"]}', '{"do":"look","look":["battery"]}'] });
  await w.run();
  assert.equal(w.sent.length, 0);
  assert.equal(w.P.status().wakes[0].outcome, "looked");
});

await t("她正在聊天：不另外開口，紙條放回去", async () => {
  const w = world({ lastUserAt: new Date(2026, 11, 11, 13, 58).getTime(), replies: ['{"do":"speak"}'] });
  await w.run();
  assert.equal(w.sent.length, 0);
  assert.equal(w.llmCalls.length, 0);
  assert.ok(w.P.status().pending.length >= 1, "事件應該回到待叫醒");
});

await t("主動訊息額度滿／晚安後：放回去，不燒 token", async () => {
  const w = world({ dc: false });
  await w.run();
  assert.equal(w.llmCalls.length, 0);
  assert.equal(w.sent.length, 0);
});

await t("她睡覺的時段：紙條留到早上", async () => {
  const w = world({ sleepStart: "00:00", sleepEnd: "23:59", replies: ['{"do":"speak"}'] });
  await w.run();
  assert.equal(w.llmCalls.length, 0);
});

await t("模型亂回：解析不到就當作繼續睡", async () => {
  const w = world({ replies: ["嗯……我想想"] });
  await w.run();
  assert.equal(w.sent.length, 0);
  const g = world().g;
  assert.equal(g.parse('好，{"do":"speak","angle":"x"}').do, "speak");
});

await t("「誰可以主動找你」擋下這位角色：不問模型、不開口，紙條記「繼續睡」", async () => {
  const w = world({ initOff: true, replies: ['{"do":"speak","angle":"問她有沒有帶傘"}'] });
  await w.run();
  assert.equal(w.llmCalls.length, 0);
  assert.equal(w.sent.length, 0);
  assert.equal(w.P.status().wakes[0].outcome, "slept");
});

await t("假模型（mock）：直接開口", async () => {
  const w = world({ mock: true });
  await w.run();
  assert.equal(w.sent.length, 1);
});

await t("明確指定的角色不可用時不交給自動人選", async () => {
  const w=world({replies:['{"do":"speak"}']});
  assert.equal(w.g.pick(w.ctx,w.P).id,'c1');
  w.P.configure({who:['c2']});
  assert.equal(w.g.pick(w.ctx,w.P),null);
  await w.run();
  assert.equal(w.llmCalls.length,0);
  assert.equal(w.sent.length,0);
});
await t("排程只帶編號，舊排程中的私人副本不進入提示詞或開場訊息", async () => {
  const w=world({replies:['{"do":"speak"}']});
  let tick;
  w.g.setInterval=fn=>{tick=fn;};
  w.P.take=()=>w.wake;
  w.g.boot(w.ctx);
  tick();
  assert.equal(w.queued.length,1);
  assert.equal(w.queued[0].actor,'c1');
  assert.deepEqual({...w.queued[0].body},{wakeId:w.wake.id});
  Object.assign(w.pay,{note:'過期註記',glance:{private:'過期快照'},events:[{text:'過期事件'}]});
  await w.run();
  assert.equal(w.sent.length,1);
  assert.doesNotMatch(w.llmCalls[0]+w.sent[0].seed,/過期/);
  await w.run();
  assert.equal(w.llmCalls.length,1);
  assert.equal(w.P.status().wakes[0].outcome,'spoke');
});
await t("交付前撤銷資料來源、叫醒、總權限或過期，不再送出先前的紙條", async () => {
  for(const action of ['source','wake','master','wipe','expired']) {
    const w=world({replies:['{"do":"speak"}']});
    if(action==='source') w.P.configure({src:{weather:{on:false}}});
    if(action==='wake') w.P.configure({src:{weather:{wake:false}}});
    if(action==='master') { w.P.configure({on:false});w.P.configure({on:true}); }
    if(action==='wipe') w.P.wipe();
    if(action==='expired') w.now.t+=16*60000;
    await w.run();
    assert.equal(w.llmCalls.length,0,action);
    assert.equal(w.sent.length,0,action);
  }
});
await t("決定途中撤銷權限會取消請求，不翻讀、不追問、不補發", async () => {
  for (const change of [{on:false},{who:['c2']},{src:{weather:{on:false}}},{src:{battery:{on:false}}}]) {
    const w=world({replies:['{"do":"look","look":["weather","battery"]}','{"do":"speak"}'],
      beforeReply(P,q){ P.configure(change); assert.equal(q.signal.aborted,true); }});
    let looked=0;w.P.look=()=>{looked++;return {text:'不得讀取'};};
    await w.run();
    assert.equal(w.llmCalls.length,1);
    assert.equal(looked,0);
    assert.equal(w.sent.length,0);
  }
});
console.log(`\n${n} 項全部通過`);
