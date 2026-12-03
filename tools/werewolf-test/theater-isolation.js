/* 狼人殺 3D 哥德劇場：資訊隔離測試（Playwright，真的遊戲頁）
 *
 * 用法：先在 repo 根目錄開一個靜態伺服器（例如 python3 -m http.server 8773），然後
 *   node tools/werewolf-test/theater-isolation.js [網址，預設 http://127.0.0.1:8773] [情境，逗號分隔，預設全部]
 *
 * 每個情境開一局「狼王守衛」12 人局（有狼刀、預言家、女巫、守衛四種夜間行動），開場用快速發牌，
 * 跑完第一夜（劇場收到天亮後的第一個事件為止：第一天先選警長，所以是 sheriff_start 或 dawn），檢查這位觀看者在夜裡：
 *   1. 劇場收到的事件：只有他看得到的（村民、觀眾視角一個都沒有；預言家只有自己的查驗；狼只有狼刀……）
 *   2. 送進劇場的介面狀態：別人的「被刀」「睜眼」「狼隊瞄準」旗標都是關的（看不到的人）
 *   3. 燈光：特效光、聚光燈沒有亮；鏡頭整夜沒動；3D 物件數量沒變；桌上沒有狼隊的紅幣
 *   4. 聲音：夜裡只有入夜那一聲（包一層 WWSfx.play 記錄）
 *   5. DOM：座位沒有 target／狼爪標記，動態裡沒有上帝視角（god）的字
 * 另外靜態檢查 os/werewolf-theater.js 完全沒有碰引擎（WWEngine、godView、viewFor、game、events）。
 */
'use strict';
const { chromium } = require('playwright');

const BASE = (process.argv[2] || 'http://127.0.0.1:8773').replace(/\/$/, '');
const ONLY = process.argv[3] ? process.argv[3].split(',') : null;
const SECRET = ['wolf_kill', 'seer_result', 'guard_act', 'witch_info', 'witch_act'];
const QUIET_SFX = ['night', 'tick'];                 // 夜裡任何人都會聽到的聲音
const DAYBREAK = ['sheriff_start', 'dawn'];          // 天亮後的第一個事件（第一天先選警長，再公布昨晚的死訊）

// 情境：play＝自己下場（指定身份）；watch＝觀戰（觀眾／上帝／某個角色的視角）
const CASES = [
  { name: 'villager', mode: 'play', role: 'villager', allow: [], strict: true },
  { name: 'seer', mode: 'play', role: 'seer', allow: ['seer_result'], own: 'seer_result' },
  { name: 'wolf', mode: 'play', role: 'wolf', allow: ['wolf_kill'] },
  { name: 'witch', mode: 'play', role: 'witch', allow: ['witch_info', 'witch_act'], own: 'witch_act' },
  { name: 'guard', mode: 'play', role: 'guard', allow: ['guard_act'], own: 'guard_act' },
  { name: 'public', mode: 'watch', view: 'public', allow: [], strict: true },
  { name: 'god', mode: 'watch', view: 'god', allow: SECRET, need: ['wolf_kill', 'seer_result', 'guard_act', 'witch_info'] },
  { name: 'seat-wolf', mode: 'watch', view: 'seat', seatFaction: 'wolf', allow: ['wolf_kill'], need: ['wolf_kill'] }
];

let pass = 0, fail = 0;
const lines = [];
function check(name, cond, msg) { if (cond) pass++; else { fail++; lines.push('  ✗ ' + name + '：' + msg); } }

async function runCase(browser, c) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  // 畫質固定低畫質：自動畫質在無頭瀏覽器裡會判定「跑不動」而退回平面
  await ctx.addInitScript(() => { try { localStorage.setItem('warmth.3d.quality', 'low'); } catch (e) { /* 略過 */ } });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); else if (m.type() === 'warning' && !/GPU stall|KHR_parallel|GL Driver/.test(m.text())) console.log('    [warn] ' + m.text().slice(0, 200)); });
  await p.goto(BASE + '/os/Werewolf.html');
  await p.waitForFunction(() => window.WWApp && window.WWSfx);
  await p.evaluate((c) => {
    WWApp.pace(0.25);
    // 聲音：記下每一次播放
    window.__sfx = [];
    const play = WWSfx.play;
    WWSfx.play = function (n) { window.__sfx.push({ n: n, t: performance.now() }); return play.apply(this, arguments); };
    WWApp.testRole(c.role || null);
    WWApp.go('create');
    const C = WWApp.state().create;
    C.boardId = 'b12g'; C.seat = 1; C.anim = 'fast'; C.mode = c.mode; C.view = c.view || 'public';
  }, c);
  await p.click('[data-a="start"]');
  // 劇場掛好以後：包住 event／sync，記下劇場收到的每一筆
  await p.waitForFunction(() => { const h = document.querySelector('.ww-th'); return h && h.__wwTheater; }, null, { timeout: 60000 });
  await p.evaluate((c) => {
    const ctl = document.querySelector('.ww-th').__wwTheater;
    window.__ev = []; window.__sync = [];
    const ev = ctl.event, sy = ctl.sync;
    ctl.event = function (e, o) { window.__ev.push({ e: JSON.parse(JSON.stringify(e)), t: performance.now() }); return ev.apply(this, arguments); };
    ctl.sync = function (list) { window.__sync.push({ list: JSON.parse(JSON.stringify(list)), t: performance.now() }); return sy.apply(this, arguments); };
    const run = WWApp.state().run;
    if (c.seatFaction) { const t = run.game.state.players.filter((x) => x.faction === c.seatFaction)[0]; run.viewMode = 'seat'; run.viewSeat = t.id; window.__viewSeat = t.id; }
    window.__me = run.mode === 'play' ? run.humanId : null;
    // 真人的輸入：開場按「進入長夜」、發言一律過、選人選第一個、女巫有解藥就救、不上警
    window.__drv = setInterval(() => {
      const r = WWApp.state().run; if (!r) return;
      if (r.opGo) { r.opGo(); return; }
      if (!r.input) return;
      const U = r.ui;
      if (U.composing) { r.input(''); return; }
      const btns = [...document.querySelectorAll('#wwslot [data-a="choose"]')].filter((x) => !x.disabled).map((x) => x.getAttribute('data-v'));
      if (U.onPick && U.sel && U.sel.length) { r.input(U.sel[0]); return; }
      for (const v of ['save', 'n', 'none', 'cw']) if (btns.includes(v)) { r.input(v); return; }
      if (btns.length) r.input(btns[0]);
    }, 300);
  }, c);
  // 等到第一夜開始（劇場收到 night），然後每 120ms 取樣一次，直到天亮
  await p.waitForFunction(() => window.__ev.some((x) => x.e.type === 'night'), null, { timeout: 120000 });
  const samples = [];
  const t0 = Date.now();
  for (;;) {
    const s = await p.evaluate(() => {
      const ctl = document.querySelector('.ww-th').__wwTheater, d = ctl.debug();
      const seats = [...document.querySelectorAll('#wwseats .ww-seat')];
      return {
        dawn: window.__ev.some((x) => x.e.type === 'sheriff_start' || x.e.type === 'dawn'), cam: d.cam, fov: d.fov, objects: d.objects, fx: d.fx, fxLight: d.fxLight, spot: d.spot,
        wolfTok: d.tokens.filter((k) => k === 'wolf').length, flags: d.seats.map((x) => ({ id: x.id, target: x.target, aim: x.aim, awake: x.awake })),
        domTarget: seats.filter((el) => el.classList.contains('target')).map((el) => el.id), domClaw: document.querySelectorAll('#wwseats .wclaw').length,
        godFeed: document.querySelectorAll('.ww-feed p.god').length
      };
    });
    if (s.dawn) break;
    samples.push(s);
    if (Date.now() - t0 > 150000) { check(c.name, false, '第一夜跑不完（150 秒）'); break; }
    await p.waitForTimeout(120);
  }
  const res = await p.evaluate(() => {
    const ni = window.__ev.findIndex((x) => x.e.type === 'night'), di = window.__ev.findIndex((x) => x.e.type === 'sheriff_start' || x.e.type === 'dawn');
    const tn = window.__ev[ni].t, td = di >= 0 ? window.__ev[di].t : performance.now();
    return { ev: window.__ev.slice(ni, di >= 0 ? di : undefined).map((x) => x.e), sync: window.__sync.filter((x) => x.t >= tn && x.t <= td).map((x) => x.list),
      sfx: window.__sfx.filter((x) => x.t >= tn && x.t <= td).map((x) => x.n), me: window.__me, viewSeat: window.__viewSeat || null };
  });
  await ctx.close();

  // 1. 事件
  const seen = res.ev.filter((e) => SECRET.includes(e.type));
  const bad = seen.filter((e) => !c.allow.includes(e.type));
  check(c.name, bad.length === 0, '收到不該看到的夜間事件：' + bad.map((e) => e.type).join('、'));
  (c.need || []).forEach((t) => check(c.name, seen.some((e) => e.type === t), '應該看得到 ' + t + '（上帝／該角色視角）'));
  if (c.own) {
    const mine = seen.filter((e) => e.type === c.own);
    check(c.name, mine.length >= 1, '沒有收到自己的 ' + c.own);
    check(c.name, mine.every((e) => !e.actor || e.actor === res.me), c.own + ' 的行動者不是自己');
  }
  if (c.name === 'seer') check(c.name, seen.filter((e) => e.type === 'seer_result').length === 1, '預言家第一夜應該只看到一筆查驗');
  // 2. 介面狀態：看不到的人，別人身上不該有「被刀」「睜眼」「狼隊瞄準」
  const self = res.me || res.viewSeat;
  const leakSync = [];
  res.sync.forEach((list) => list.forEach((x) => {
    if (x.id === self) return;
    if (x.wolfaim && !c.allow.includes('wolf_kill')) leakSync.push(x.id + ' wolfaim');
    if (x.target && !c.allow.includes('wolf_kill') && !c.allow.includes('witch_info')) leakSync.push(x.id + ' target');
    if (x.awake && c.strict) leakSync.push(x.id + ' awake');
  }));
  check(c.name, leakSync.length === 0, '送進劇場的狀態有夜間資訊：' + [...new Set(leakSync)].join('、'));
  // 3–5. 看不到任何夜間行動的人：燈、鏡頭、物件、聲音、DOM 全部要安靜
  if (c.strict) {
    const cam0 = samples[0] && samples[0].cam;
    check(c.name, samples.length > 3, '夜裡的取樣太少（' + samples.length + '）');
    check(c.name, samples.every((s) => s.fx === 0), '夜裡有特效在跑');
    check(c.name, samples.every((s) => s.fxLight === 0 && s.spot < 0.05), '夜裡特效光或聚光燈亮了');
    check(c.name, samples.every((s) => cam0 && s.cam.every((v, i) => Math.abs(v - cam0[i]) < 1e-3)), '夜裡鏡頭動了');
    check(c.name, samples.every((s) => s.objects === samples[0].objects), '夜裡 3D 物件數量變了');
    check(c.name, samples.every((s) => s.wolfTok === 0), '桌上出現狼隊紅幣');
    check(c.name, samples.every((s) => s.flags.every((f) => f.id === self || (!f.target && !f.aim && !f.awake))), '劇場座位有被刀／瞄準／睜眼的狀態');
    check(c.name, samples.every((s) => s.domTarget.length === 0 && s.domClaw === 0), 'DOM 座位有被刀或狼爪標記');
    check(c.name, samples.every((s) => s.godFeed === 0), '動態裡有上帝視角的字');
    const loud = res.sfx.filter((n) => !QUIET_SFX.includes(n));
    check(c.name, loud.length === 0, '夜裡播了不該有的聲音：' + loud.join('、'));
  }
  return { seen: seen.map((e) => e.type), samples: samples.length, errors };
}

(async () => {
  // 靜態檢查：劇場模組不碰引擎
  const src = await (await fetch(BASE + '/os/werewolf-theater.js')).text();
  const hits = (src.match(/WWEngine|godView|viewFor|\.game\b|\bevents\b|state\.players/g) || []);
  check('static', hits.length === 0, 'werewolf-theater.js 碰到引擎：' + hits.join('、'));
  const browser = await chromium.launch();
  for (const c of CASES) {
    if (ONLY && !ONLY.includes(c.name)) continue;
    const t = Date.now();
    try {
      const r = await runCase(browser, c);
      check(c.name, r.errors.length === 0, '主控台錯誤：' + r.errors.slice(0, 3).join(' | '));
      console.log((c.name + '          ').slice(0, 11) + '第一夜劇場收到：' + (r.seen.join('、') || '（沒有夜間事件）') + '　取樣 ' + r.samples + ' 次　' + Math.round((Date.now() - t) / 1000) + 's');
    } catch (e) {
      check(c.name, false, '執行失敗：' + e.message.split('\n')[0]);
      console.log((c.name + '          ').slice(0, 11) + '失敗');
    }
  }
  await browser.close();
  console.log(lines.join('\n'));
  console.log('通過 ' + pass + '，失敗 ' + fail);
  process.exit(fail ? 1 : 0);
})();
