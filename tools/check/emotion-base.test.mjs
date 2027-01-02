#!/usr/bin/env node
/* 建角的「平常的情緒」與「多維人格」接進引擎（2026-12-17）——不開瀏覽器、不連網路、不叫模型
   用法：node tools/check/emotion-base.test.mjs
   直接跑 index.app.js、os/create.js、os/create-edit.js 裡的程式（照名字切出來）：
   - 情緒：data.emotionBase 不同的兩位角色，從同一個起點過 24 小時，停在不同的地方（各自的底色）；底色有範圍，平常不會停在低落／煩躁；
     情緒穩定（dims.stab）讓同一句重話的起伏和平復速度不一樣。
   - 挑活動（l0A／I0A）：外向、好奇、生活秩序調高，空閒時真的比較常出門、逛逛看書、整理家裡。
   - 舊角色照舊：沒有 emotionBase／dims 的角色，引擎的每一步輸出跟改版前的程式（把這次改的那幾行換回原本的寫法）一模一樣；
     照表單預設存的 emotionBase 也一樣。
   - 前後端同一套：os/create.js 預覽用的權重、範圍、活動名字＝後端；舊角色寫在補充設定裡的那兩行讀得回數字。
   改了引擎那幾行（EmA、QmA、G3、Z7、TF、pJ、mc、l0A、I0A、UJ）要一起改下面的 LEGACY。 */
import readBuiltin from './builtin-json.cjs';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

import agencyCore from '../../yw-agency.js';
const ROOT = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const src = read('index.app.js'), cre = read('os/create.js'), edit = read('os/create-edit.js');

let pass = 0, fail = 0, where = '';
const failed = [];
const section = (n) => { where = n; console.log('\n' + n); };
const ok = (c, label, detail) => {
  if (c) { pass++; console.log('  ✓ ' + label); return; }
  fail++; failed.push('〔' + where + '〕' + label);
  console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + (typeof detail === 'string' ? detail : JSON.stringify(detail))));
};
const J = (x) => JSON.stringify(x);
const eq = (a, b, label) => ok(J(a) === J(b), label, J(a) + '\n      應該：' + J(b));

/* ---------- 從原始碼切出來 ---------- */
function between(a, b, text = src) {
  const i = text.indexOf(a);
  if (i < 0) throw new Error('找不到 ' + a);
  const j = text.indexOf(b, i + a.length);
  if (j < 0) throw new Error('找不到 ' + b);
  return text.slice(i, j);
}
function fn(name, text = src, ind = '') {
  const head = '\n' + ind + 'function ' + name + '(', a = text.indexOf(head);
  if (a < 0) throw new Error('找不到 function ' + name);
  return text.slice(a + 1, text.indexOf('\n' + ind + '}', a + 1) + ind.length + 2);
}
function tuning() {
  const data=readBuiltin(src,'tuning');
  if (!(data?.inner && data.emotion)) throw Error('Incomplete tuning.json');
  return data;
}
const TU = tuning(), TE = TU.emotion, TL = TU.inner.life;

const ENGINE = [
  between('const Br = ["miss"', '\nfunction dmA('),
  between('\nfunction mS(', '\nfunction DmA('),
  between('\nfunction YF(', '\nfunction OF('),
  fn('pJ'), fn('mc'), fn('UJ'),
  between('const LJ = 6e4', '\nconst c0A ='),
].join('\n');

/* 改版前的寫法（commit 0256a980）：把這次改的地方一處一處換回去。每一處都要剛好找到一次，找不到＝引擎那幾行又被改了，要一起更新這裡 */
const LEGACY = [
  ['function EmA(e, A, t, b = null) {', 'function EmA(e, A, t) {'],
  [', v0 = b ? b.v : t.valence.baseline, a0 = b ? b.a : t.arousal.baseline, s = { version: 1, valence: v0, arousal: a0,', ', s = { version: 1, valence: t.valence.baseline, arousal: t.arousal.baseline,'],
  ['label: wQ(v0, a0, t)', 'label: wQ(t.valence.baseline, t.arousal.baseline, t)'],
  ['  const t = e.valenceShift, b = e.ywBase ? e.ywBase.v : A.valence.baseline;   // ywBase：建角「平常的情緒」換算的回歸點（ywEmoBaseOf），沒有就是 baseline\n  return typeof t == "number" && Number.isFinite(t) && t < 0 ? gc(b + t) : b;',
    '  const t = e.valenceShift;\n  return typeof t == "number" && Number.isFinite(t) && t < 0 ? gc(A.valence.baseline + t) : A.valence.baseline;'],
  ['  const ab = i.ywBase ? i.ywBase.a : n.arousal.baseline, vh = i.ywVolH ? n.valence.halfLifeH * i.ywVolH : n.valence.halfLifeH, ah = i.ywVolH ? n.arousal.halfLifeH * i.ywVolH : n.arousal.halfLifeH;   // 情緒穩定（ywVolOf）：敏感的平復得慢\n  e.valence = gc(f + (e.valence - f) * Math.pow(0.5, d / vh)), e.arousal = gc(ab + (e.arousal - ab) * Math.pow(0.5, d / ah));',
    '  e.valence = gc(f + (e.valence - f) * Math.pow(0.5, d / n.valence.halfLifeH)), e.arousal = gc(n.arousal.baseline + (e.arousal - n.arousal.baseline) * Math.pow(0.5, d / n.arousal.halfLifeH));'],
  ['    let g = r * t.factor;\n    t.vol && (a === "valence" || a === "arousal") && (g *= t.vol);   // 情緒穩定（ywVolOf）：只放大／縮小心情和精神的起伏\n',
    '    const g = r * t.factor;\n'],
  [', relaxCap: r.relaxCap, vol: i?.ywVol }', ', relaxCap: r.relaxCap }'],
  ['  const ywB = ywEmoBaseOf(A.data, n), ywV = ywVolOf(A.data.dims);\n  ywB && (m.ywBase = ywB), ywV && (m.ywVol = ywV.k, m.ywVolH = ywV.h);\n', ''],
  ['EmA(s, t.data.personality, i, ywEmoBaseOf(t.data, i))', 'EmA(s, t.data.personality, i)'],
  ['    let C = (I.need ? e.needs[I.need] : 0) + i() * t.needJitter;\n    if (I.need && A.agency) C+=A.agency[I.need] || 0;\n    A.dims && (C += ywDimBias(A.dims, g));   // 建角的多維人格（data.dims）：外向的多出門、好奇的多逛多看書…；沒有 dims 照舊\n',
    '    const C = (I.need ? e.needs[I.need] : 0) + i() * t.needJitter;\n'],
  [', hour: b, dims: t.dims, agency:t.agency }', ', hour: b }'],
  [' dims: ywDimsN(A.data.dims), agency: A.data.agency && globalThis.YWAgency?.lifeWeights(A.data.agency),', ''],
];
let legacyCode = ENGINE, legacyOk = true;
for (const [now, was] of LEGACY) {
  const n = legacyCode.split(now).length - 1;
  if (n !== 1) { legacyOk = false; console.log('  ✗ 換回改版前的寫法找不到（或不只一處）：' + now.slice(0, 80) + '（' + n + '）'); }
  legacyCode = legacyCode.split(now).join(was);
}

const EXPORT = ';globalThis.X = { EmA, nu, TF, pJ, mc, UJ, l0A, I0A, wQ, hJ, gc, vl, ' +
  'ywEmoBaseOf: typeof ywEmoBaseOf == "function" ? ywEmoBaseOf : null, ywVolOf: typeof ywVolOf == "function" ? ywVolOf : null, ywDimBias: typeof ywDimBias == "function" ? ywDimBias : null, ' +
  'ywEmoBaseN: typeof ywEmoBaseN == "function" ? ywEmoBaseN : null, ywDimsN: typeof ywDimsN == "function" ? ywDimsN : null, ' +
  'ywEmoW: typeof ywEmoW == "undefined" ? null : ywEmoW, ywDimDef: typeof ywDimDef == "undefined" ? null : ywDimDef, ywEmoDef: typeof ywEmoDef == "undefined" ? null : ywEmoDef, ywDimAct: typeof ywDimAct == "undefined" ? null : ywDimAct };';
/** 一個獨立的引擎（新的或改版前的）；資料庫、行程只給測試要的那一點 */
function engine(code) {
  const ctx = vm.createContext({
    console, Math, Number, Object, JSON, Array, Date, Map, Set, Infinity,
    Fs: (d) => d, Ye: (d) => '2026-12-17', st: (x, f) => { try { return JSON.parse(x); } catch (e) { return f; } },
    OmA: () => [], lJ: () => ({ start: '23:30', end: '07:30' }), HmA: () => [], _mA: () => 0, WmA: () => 1, ES: () => 'free',
    bwA: () => [], SwA: () => 1, fg: () => null,
    hc: () => true, zA: (db, id) => db.chars[id] || null,
  });
  vm.runInContext(code + EXPORT, ctx);
  return ctx.X;
}
const NEW = engine(ENGINE), OLD = engine(legacyCode);

/* 固定的亂數（同一個種子兩個引擎拿到一樣的數字） */
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const H = 36e5, T0 = Date.UTC(2026, 11, 17, 2, 0);   // 台北 10:00
const app = (chars) => ({ data: { tuning: { emotion: TE, inner: TU.inner } }, db: { chars, get: () => undefined }, now: () => new Date(T0) });
const ch = (id, data) => ({ id, data: { personality: { rational: 50, humor: 50, candor: 50, clingy: 50, empathy: 55 }, routine: { wake: '07:30', work: '09:00', lunch: '12:30', off: '18:00', sleep: '23:30' }, ...data } });
const envOf = (E, c, at = T0) => E.pJ(app({ [c.id]: c }), c, at, new Date(at)).env;
const startOf = (E, c) => E.mc(app({ [c.id]: c }), c.id).state;
/** 一段生活：照時間依序發生的事（聊天的重話、示好…），每一步回傳狀態 */
function live(E, c, events, hours = 24, stepMin = 30) {
  let s = startOf(E, c);
  const env = envOf(E, c), out = [];
  for (let t = T0 + stepMin * 6e4, k = 0; t <= T0 + hours * H; t += stepMin * 6e4) {
    while (k < events.length && events[k].at <= t) { s = E.TF(s, events[k].ev, events[k].at, env, TE); k++; }
    s = E.nu(s, t, env, TE);
    out.push(s);
  }
  return out;
}
const hurt = (at) => ({ at, ev: { type: 'conflict', strength: 'heavy', cause: '你說了很重的話' } });
const warm = (at) => ({ at, ev: { type: 'affection', strength: 'heavy' } });
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;

/* ================================================================ */
section('換回改版前的寫法');
ok(legacyOk, '這次改的每一處都找得到（LEGACY 跟現在的引擎對得起來）');

section('情緒的底色：data.emotionBase');
{
  const def = { joy: 65, calm: 70, curious: 55, tired: 30, stress: 20, sad: 12, angry: 5 };
  eq(NEW.ywEmoDef, def, '後端的預設底色＝建角表單的預設七格');
  const atDef = NEW.ywEmoBaseOf({ emotionBase: def }, TE);
  ok(atDef.v === TE.valence.baseline && atDef.a === TE.arousal.baseline, '照表單預設存的底色＝改版前的 baseline（一點都不偏）', atDef);
  eq(NEW.ywEmoBaseOf({}, TE), null, '沒有 emotionBase：回 null，照 tuning 的 baseline');
  eq(NEW.ywEmoBaseOf({ emotionBase: 'x' }, TE), null, 'emotionBase 不是物件：當作沒有');
  eq(NEW.ywEmoBaseOf({ emotionBase: { foo: 3 } }, TE), null, 'emotionBase 一格都不認得：當作沒有');
  const bright = { joy: 95, calm: 85, curious: 70, tired: 10, stress: 5, sad: 0, angry: 0 };
  const gloomy = { joy: 15, calm: 30, curious: 30, tired: 75, stress: 60, sad: 85, angry: 35 };
  const B = NEW.ywEmoBaseOf({ emotionBase: bright }, TE), G = NEW.ywEmoBaseOf({ emotionBase: gloomy }, TE);
  ok(B.v > TE.valence.baseline + 0.05 && G.v < TE.valence.baseline - 0.05, '開朗的底色比 baseline 亮、低沉的比較暗', { B, G });
  ok(G.v >= TE.labels.lowV + 0.01, '再低沉也在「低落」的線上面（平常不會一直停在低落）', G);
  ok(near(G.v, TE.valence.baseline + NEW.ywEmoW.vLo) && B.v <= TE.valence.baseline + NEW.ywEmoW.vHi + 1e-12, '底色最多偏 ±0.15', { B, G });
  const all = (v) => Object.fromEntries(Object.keys(def).map((k) => [k, v]));
  for (const t of [all(0), all(100), { joy: 0, calm: 0, curious: 100, tired: 0, stress: 100, sad: 100, angry: 100 }, { joy: 100, calm: 100, curious: 0, tired: 100, stress: 0, sad: 0, angry: 0 }]) {
    const b = NEW.ywEmoBaseOf({ emotionBase: t }, TE), lab = NEW.wQ(b.v, b.a, TE);
    ok(!['低落', '煩躁', '緊繃', '倦'].includes(lab), '極端的七格（' + J(t) + '）平常的樣子是「' + lab + '」，不是負面的', b);
  }
  eq(NEW.ywEmoBaseN({ joy: 999, sad: -5, calm: 'abc', angry: '30', curious: 12.6, tired: null, stress: true, extra: 1 }), { joy: 100, curious: 13, sad: 0, angry: 30 },
    '存檔前整理：超出 0–100 的夾回來、小數四捨五入、字串數字照收、讀不懂和不認得的丟掉');
  const odd = NEW.ywEmoBaseOf({ emotionBase: { joy: 1e9, sad: -1e9 } }, TE);
  ok(odd.v >= 0 && odd.v <= 1 && Number.isFinite(odd.a), '很大的數字也不會讓底色跑出 0–1', odd);
}

section('24 小時之後：兩位底色不同的角色停在不同的地方');
{
  const bright = ch('b', { emotionBase: { joy: 95, calm: 85, curious: 70, tired: 10, stress: 5, sad: 0, angry: 0 } });
  const gloomy = ch('g', { emotionBase: { joy: 15, calm: 30, curious: 30, tired: 75, stress: 60, sad: 85, angry: 35 } });
  const plain = ch('p', {});
  const B0 = startOf(NEW, bright), G0 = startOf(NEW, gloomy), P0 = startOf(NEW, plain);
  const bB = NEW.ywEmoBaseOf(bright.data, TE), bG = NEW.ywEmoBaseOf(gloomy.data, TE);
  ok(B0.valence === bB.v && G0.valence === bG.v && P0.valence === TE.valence.baseline, '第一次有情緒（新角色）就從自己的底色開始', [B0.valence, G0.valence, P0.valence]);
  ok(NEW.hJ(JSON.parse(J(B0))) && NEW.hJ(JSON.parse(J(G0))), '初始狀態是引擎認得的格式（存得進 char_state）');
  // 同一個早上被說了重話、晚上被哄：兩位都被拉下去，24 小時後各自回到自己的底色
  const ev = [hurt(T0 + 1 * H), warm(T0 + 9 * H)];
  const b = live(NEW, bright, ev), g = live(NEW, gloomy, ev), p = live(NEW, plain, ev);
  const bE = b[b.length - 1], gE = g[g.length - 1], pE = p[p.length - 1];
  ok(Math.abs(bE.valence - gE.valence) > 0.15, '24 小時後：開朗的停在 ' + bE.valence.toFixed(3) + '、低沉的停在 ' + gE.valence.toFixed(3) + '（不一樣）');
  ok(Math.abs(bE.valence - bB.v) < 0.02 && Math.abs(gE.valence - bG.v) < 0.02, '各自回到自己的底色附近（差不到 0.02）', [bE.valence, bB.v, gE.valence, bG.v]);
  ok(Math.abs(bE.arousal - bB.a) < 0.01 && Math.abs(gE.arousal - bG.a) < 0.01 && Math.abs(bE.arousal - gE.arousal) > 0.05, '精神（激動度）也回到各自的底色', [bE.arousal, gE.arousal]);
  ok(Math.abs(pE.valence - TE.valence.baseline) < 0.01, '沒設定的角色照舊回到 baseline ' + TE.valence.baseline, pE.valence);
  const minB = Math.min(...b.map((s) => s.valence)), minG = Math.min(...g.map((s) => s.valence));
  ok(minB < bB.v - 0.05 && minG < bG.v - 0.05, '重話真的讓兩位的心情都往下掉（底色不是把心情鎖住）', [minB, minG]);
  ok(gE.label !== '低落' && gE.label !== '煩躁', '低沉的角色平靜下來的樣子是「' + gE.label + '」，不是低落／煩躁');
  // 你不在的時候，心情事件還在，存起來的舊狀態（改版前就有的 char_state）也照新的底色慢慢回去，不用重算
  const old = { ...P0, settledAt: T0, lastSampleAt: T0 };
  const moved = NEW.nu(old, T0 + 24 * H, envOf(NEW, gloomy), TE);
  ok(Math.abs(moved.valence - bG.v) < 0.01, '改版前存的狀態：設定底色之後，下一天就自然回到新的底色', moved.valence);
}

section('情緒穩定（dims.stab）：起伏大小與平復速度');
{
  eq(NEW.ywVolOf(undefined), null, '沒有 dims：照舊（不放大也不縮小）');
  eq(NEW.ywVolOf({ ext: 80 }), null, 'dims 裡沒有情緒穩定：照舊');
  const v0 = NEW.ywVolOf({ stab: 0 }), v1 = NEW.ywVolOf({ stab: 100 }), v5 = NEW.ywVolOf({ stab: 55 });
  ok(v0.k > 1 && v1.k < 1 && v5.k === 1 && v5.h === 1, '敏感的起伏大、平穩的起伏小，表單預設 55 剛好不變', { v0, v1, v5 });
  ok(v0.k <= 1.3 && v0.h <= 1.4 && v1.k >= 0.7 && v1.h >= 0.6, '起伏最多 0.7–1.3 倍、平復半衰期 0.6–1.4 倍', { v0, v1 });
  eq(NEW.ywVolOf({ stab: 400 }), v1, '超出 100 的情緒穩定夾回 100');
  const sens = ch('s', { dims: { stab: 10 } }), calm = ch('c', { dims: { stab: 90 } }), mid = ch('m', {});
  const run = (c) => live(NEW, c, [hurt(T0 + 1 * H)], 12, 15);
  const s = run(sens), c = run(calm), m = run(mid);
  const drop = (L) => TE.valence.baseline - Math.min(...L.map((x) => x.valence));
  ok(drop(s) > drop(m) && drop(m) > drop(c), '同一句重話：敏感的掉得最多（' + drop(s).toFixed(3) + '）、一般的（' + drop(m).toFixed(3) + '）、平穩的最少（' + drop(c).toFixed(3) + '）');
  const at6 = (L) => TE.valence.baseline - L[Math.round(6 * 60 / 15) - 1].valence;
  ok(at6(s) > at6(c), '重話之後 5 小時：敏感的還沒平復、平穩的差不多好了', [at6(s), at6(c)]);
  const lowStab = envOf(NEW, sens), plainEnv = envOf(NEW, mid);
  ok(lowStab.ywVol > 1 && lowStab.ywVolH > 1 && plainEnv.ywVol === undefined && plainEnv.ywVolH === undefined, 'pJ 真的把情緒穩定帶進引擎（沒有 dims 就不帶）', { lowStab: [lowStab.ywVol, lowStab.ywVolH] });
}

section('挑活動：多維人格（l0A／I0A）');
{
  const base = { energy: 70, fatigue: 0, needs: {}, doing: 'rest', steppedAt: T0, day: '2026-12-17', footprintsToday: 0, copyToday: 0, hold: null };
  const tally = (dims, n = 4000, agency) => {
    const r = rng(7), o = {};
    for (let i = 0; i < n; i++) {
      const needs = {}; for (const k of ['好奇', '生產', '放鬆', '社交', '創作', '學習', '反思', '娛樂']) needs[k] = 30 + r() * 50;
      const pick = NEW.l0A({ ...base, needs }, { now: T0, moment: { presence: 'free', item: null }, hour: 14, dims, agency }, TL, r).action;
      o[pick] = (o[pick] || 0) + 1;
    }
    return o;
  };
  const none = tally(undefined), out = tally({ ext: 95, soc: 95 }), cur = tally({ cur: 95 }), ord = tally({ ord: 95 }), shy = tally({ ext: 5, soc: 5 });
  const learn=tally(undefined,4000,agencyCore.lifeWeights({curiosity:100,achievement:100}));
  const avoid=tally(undefined,4000,agencyCore.lifeWeights({curiosity:0,achievement:0}));
  ok(learn.study>avoid.study, '求知欲與成就欲提高時，空閒活動更常選到學習', [learn.study,avoid.study]);
  const working=NEW.l0A(base,{now:T0,moment:{presence:'busy'},hour:14,agency:agencyCore.lifeWeights({social:100})},TL,rng(1));
  eq(working.action,'work','主體性權重不會越過工作行程');
  ok(out.go_out > none.go_out * 1.3, '外向＋社交主動：出門走走從 ' + none.go_out + ' 次變成 ' + out.go_out + ' 次');
  ok(shy.go_out < none.go_out * 0.8 && shy.reflect > none.reflect, '內向＋被動：比較少出門、比較常發呆想事情', { none: [none.go_out, none.reflect], shy: [shy.go_out, shy.reflect] });
  ok(cur.browse + cur.study > (none.browse + none.study) * 1.3, '好奇：隨手逛逛＋看書學東西從 ' + (none.browse + none.study) + ' 變成 ' + (cur.browse + cur.study));
  ok(ord.chores > none.chores * 1.3, '生活秩序：整理家裡從 ' + none.chores + ' 次變成 ' + ord.chores + ' 次');
  eq(tally({ ext: 50, emo: 50, rat: 50, stab: 55, soc: 50, hum: 50, ord: 50, cur: 60 }), none, '八項照表單預設：跟沒設定一模一樣（只有拉過的才不一樣）');
  ok(Object.keys(NEW.ywDimAct).every((k) => TL.actions[k] && TL.actions[k].free), '人格加權的每件事都是引擎裡真的有、空閒時可以做的');
  ok(Math.max(...Object.keys(NEW.ywDimAct).map((k) => Math.abs(NEW.ywDimBias({ ext: 100, emo: 100, rat: 0, stab: 0, soc: 100, hum: 100, ord: 0, cur: 100 }, k)))) <= 12, '每件事的加權最多 ±12（需求 0–100、隨機 0–24，人格是傾向，不是規定）');
  const busy = NEW.l0A(base, { now: T0, moment: { presence: 'busy', item: null }, hour: 14, dims: { ext: 100, soc: 100 } }, TL, rng(1));
  eq(busy.action, 'work', '行程上在忙：照行程（人格不會讓 TA 翹班）');
  // 經過 I0A（整天的生活）：人格真的從角色資料一路傳到挑活動
  const ctx = (dims) => ({ timeZone: null, recoverMul: 1, dims, at: () => ({ presence: 'free', item: null }) });
  const day = (dims) => { const r = rng(11); let st = { ...base, needs: Object.fromEntries(['好奇', '生產', '放鬆', '社交', '創作', '學習', '反思', '娛樂'].map((k) => [k, 55])), steppedAt: T0 - 24 * H }; const o = {}; for (let d = 0; d < 20; d++) { const res = NEW.I0A({ ...st, steppedAt: T0 - 24 * H }, T0, ctx(dims), TL, r); for (const s of res.steps) o[s.action] = (o[s.action] || 0) + 1; } return o; };
  const dNone = day(undefined), dOut = day({ ext: 100, soc: 100, cur: 90 }), n = (o, ...k) => k.reduce((s, x) => s + (o[x] || 0), 0);
  ok(n(dOut, 'go_out', 'walk', 'browse') > n(dNone, 'go_out', 'walk', 'browse') * 1.2 && n(dOut, 'reflect') < n(dNone, 'reflect'),
    '一整天的生活（I0A）：外向好奇的角色出門、散步、逛逛比較多（' + n(dNone, 'go_out', 'walk', 'browse') + ' → ' + n(dOut, 'go_out', 'walk', 'browse') + '），發呆比較少（' + n(dNone, 'reflect') + ' → ' + n(dOut, 'reflect') + '）', { dNone, dOut });
  const u = (data) => NEW.UJ({ db: {}, data: { tuning: { inner: TU.inner } } }, { id: 'x', data }, TU.inner);
  eq(u({ dims: { ext: 120, cur: '40', junk: 1 } }).dims, { ext: 100, cur: 40 }, 'UJ：角色資料的 dims 整理過後交給挑活動');
  eq(u({}).dims, undefined, 'UJ：舊角色沒有 dims，不帶');
}

section('舊角色照舊：跟改版前的程式一步一步比');
{
  const scenarios = [
    ['沒有新欄位的舊角色', ch('o1', {})],
    ['黏人、坦率的舊角色', ch('o2', { personality: { rational: 20, humor: 80, candor: 10, clingy: 95, empathy: 30 } })],
    ['情緒引擎設定照預設存的新角色（emotionBase＝表單預設、沒有 dims）', ch('o3', { emotionBase: { joy: 65, calm: 70, curious: 55, tired: 30, stress: 20, sad: 12, angry: 5 } })],
    ['照表單預設存的新角色（dims、emotionBase 都是預設）', ch('o4', { dims: { ext: 50, emo: 50, rat: 50, stab: 55, soc: 50, hum: 50, ord: 50, cur: 60 }, emotionBase: { joy: 65, calm: 70, curious: 55, tired: 30, stress: 20, sad: 12, angry: 5 } })],
  ];
  const r = rng(3), events = [];
  const kinds = ['conflict', 'affection', 'loss', 'slighted', 'praise', 'distress', 'companionship', 'reconciliation', 'tease'];
  for (let t = T0 + 20 * 6e4; t < T0 + 30 * H; t += (30 + r() * 200) * 6e4) events.push({ at: t, ev: { type: kinds[Math.floor(r() * kinds.length)], strength: r() < 0.5 ? 'heavy' : 'light', warmth: r(), tension: r(), cause: '測試' } });
  for (const [name, c] of scenarios) {
    eq(startOf(NEW, c), startOf(OLD, c), name + '：第一次的情緒狀態一樣');
    const a = live(NEW, c, events, 30, 20), b = live(OLD, c, events, 30, 20);
    ok(a.length === b.length && a.every((s, i) => J(s) === J(b[i])), name + '：30 小時、' + events.length + ' 件事，每一步的情緒都一樣', a.findIndex((s, i) => J(s) !== J(b[i])));
  }
  const oldEnv = envOf(NEW, ch('o1', {}));
  eq(Object.keys(oldEnv).sort(), Object.keys(envOf(OLD, ch('o1', {}))).sort(), '舊角色：引擎拿到的環境欄位跟以前一樣（沒有多出底色、起伏）');
  const base = { energy: 70, fatigue: 0, needs: {}, doing: 'rest', steppedAt: T0, day: '2026-12-17', footprintsToday: 0, copyToday: 0, hold: null };
  let same = true;
  for (let i = 0, ra = rng(9), rb = rng(9), rn = rng(5); i < 3000 && same; i++) {
    const needs = {}; for (const k of ['好奇', '生產', '放鬆', '社交', '創作', '學習', '反思', '娛樂']) needs[k] = rn() * 100;
    const st = { ...base, needs, energy: 10 + rn() * 90, fatigue: rn() * 0.8 }, hr = Math.floor(rn() * 24);
    same = J(NEW.l0A(st, { now: T0, moment: { presence: 'free', item: null }, hour: hr, dims: undefined }, TL, ra)) === J(OLD.l0A(st, { now: T0, moment: { presence: 'free', item: null }, hour: hr }, TL, rb));
  }
  ok(same, '舊角色：挑活動 3000 次，每一次都跟以前挑的一樣（亂數也一樣多）');
  const ctx = { timeZone: null, recoverMul: 1, dims: undefined, at: (t) => ({ presence: new Date(t).getUTCHours() < 1 ? 'asleep' : 'free', item: null }) };
  const st0 = { ...base, needs: Object.fromEntries(['好奇', '生產', '放鬆', '社交', '創作', '學習', '反思', '娛樂'].map((k) => [k, 55])), steppedAt: T0 - 24 * H };
  eq(NEW.I0A(st0, T0, ctx, TL, rng(21)), OLD.I0A(st0, T0, { ...ctx, dims: undefined }, TL, rng(21)), '舊角色：一整天的生活（I0A）步步一樣、足跡一樣');
  eq(NEW.UJ({ db: {}, data: {} }, { id: 'x', data: {} }, TU.inner).dims, undefined, '舊角色：UJ 不帶 dims');
}

section('存檔：後端只收認得的格子');
{
  ok(src.indexOf('emotionBase: ywEmoBaseN(e.emotionBase), dims: ywDimsN(e.dims), ') > 0 && src.indexOf('function BS(e)') > 0, 'BS 白名單有 emotionBase 和 dims（照 ywEmoBaseN／ywDimsN 整理，舊角色沒有就是 undefined）');
  eq(NEW.ywDimsN({ ext: 30, emo: '35', rat: 999, stab: -1, soc: NaN, hum: Infinity, ord: [], cur: 60.4, zzz: 5 }), { ext: 30, emo: 35, rat: 100, stab: 0, cur: 60 }, 'dims：夾回 0–100、四捨五入、讀不懂和不認得的丟掉');
  eq(NEW.ywDimsN([1, 2]), undefined, 'dims 是陣列：不收');
  eq(NEW.ywDimsN(null), undefined, 'dims 是 null（還原成沒有）：拿掉');
}

section('前後端同一套（建角表單的預覽）');
const CS = (() => {
  const start = cre.indexOf('  var DIMS = ['), end = cre.indexOf('  // TA 自己會做的事');
  const blankSrc = fn('blank', cre, '  ');
  const ctx = vm.createContext({ Math, Number, Object, JSON, Array, Date, isFinite, RegExp, String });
  vm.runInContext('function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }\n' + cre.slice(start, end) + '\n' + blankSrc +
    '\nthis.C = { DIMS, MOODS, EMO_DEF, EMO_W, DIM_DEF, DIM_ACT, ACT_NAME, dimsOf, moodOf, dimsFromText, moodFromText, emoShift, dimBias, pick100, blank };', ctx);
  return ctx.C;
})();
{
  eq(CS.EMO_W, NEW.ywEmoW, '情緒的權重和範圍：表單預覽＝後端');
  eq(CS.DIM_ACT, NEW.ywDimAct, '人格挑活動的權重：表單預覽＝後端');
  eq(CS.EMO_DEF, NEW.ywEmoDef, '預設七格：表單預覽＝後端');
  eq(CS.DIM_DEF, NEW.ywDimDef, '人格的預設：表單預覽＝後端');
  eq(CS.blank().dims, NEW.ywDimDef, '新角色表單的預設八項＝後端的預設（照預設存＝不加權、起伏不變）');
  eq(CS.blank().mood, NEW.ywEmoDef, '新角色表單的預設七格＝後端的預設（照預設存＝底色不偏）');
  eq(CS.DIMS.map((x) => x[0]), ['ext', 'emo', 'rat', 'stab', 'soc', 'hum', 'ord', 'cur'], '八個維度的代號＝後端認得的');
  eq(Object.fromEntries(Object.keys(CS.ACT_NAME).map((k) => [k, TL.actions[k] && TL.actions[k].label])), CS.ACT_NAME, '預覽寫的活動名字＝引擎裡的名字');
  const e0 = CS.emoShift(CS.blank().mood);
  ok(e0.v === 0 && e0.a === 0, '預設七格：預覽寫「跟一般差不多」（偏移 0）', e0);
  for (const m of [{ joy: 95, calm: 85, curious: 70, tired: 10, stress: 5, sad: 0, angry: 0 }, { joy: 15, calm: 30, curious: 30, tired: 75, stress: 60, sad: 85, angry: 35 }]) {
    const e = CS.emoShift(m), b = NEW.ywEmoBaseOf({ emotionBase: m }, TE);
    ok(near(TE.valence.baseline + e.v, b.v, 1e-12) && near(TE.arousal.baseline + e.a, b.a, 1e-12), '預覽算的偏移＝引擎真的用的底色（' + J(m).slice(0, 30) + '…）', { e, b });
  }
  const dm = { ext: 90, emo: 20, rat: 70, stab: 30, soc: 80, hum: 40, ord: 85, cur: 15 }, pb = CS.dimBias(dm);
  ok(Object.keys(pb).every((k) => near(pb[k], NEW.ywDimBias(NEW.ywDimsN(dm), k), 1e-12)), '預覽的「空閒時比較常」用的加權＝引擎真的用的');
  eq(CS.dimsOf({ dims: { ext: '150', emo: -3, rat: 'x' } }), { ext: 100, emo: 0, rat: 50, stab: 55, soc: 50, hum: 50, ord: 50, cur: 60 }, '要存的 dims：每一格都有、夾回 0–100、壞掉的用表單預設');
  eq(CS.moodOf({ mood: { joy: 101.7, sad: null } }), { joy: 100, calm: 70, curious: 55, tired: 30, stress: 20, sad: 12, angry: 5 }, '要存的 emotionBase：每一格都有、壞掉的用預設');
}

section('舊角色：補充設定裡那兩行讀得回數字（原文不動）');
{
  const oldText = '【角色詳細設定（創建時填寫）】\n外文名：Asagiri Rin\n多維人格（0–100，越高越偏右）：外向程度 30（內向↔外向）、情感表達 35（含蓄↔直接）、理性程度 65（感性↔理性）、情緒穩定 55（敏感↔平穩）、社交主動 40（被動↔主動）、幽默程度 35（嚴肅↔幽默）、生活秩序 70（隨性↔規律）、好奇程度 80（保守↔好奇）\n說話方式：說話風格：冷淡簡短\n平常的情緒（0–100）：愉悅 40、平靜 80、好奇 60、疲倦 35、壓力 25、難過 30、生氣 5。情緒會隨生活和聊天慢慢變，但絕不用負面情緒逼對方回覆、花錢或一直在線。';
  eq(CS.dimsFromText(oldText), { ext: 30, emo: 35, rat: 65, stab: 55, soc: 40, hum: 35, ord: 70, cur: 80 }, '多維人格那一行 → 八個數字');
  eq(CS.moodFromText(oldText), { joy: 40, calm: 80, curious: 60, tired: 35, stress: 25, sad: 30, angry: 5 }, '平常的情緒那一行 → 七個數字');
  eq(CS.dimsFromText('【世界觀】雨一直下的城市。'), null, '沒有那一行：讀不到就回 null（不猜）');
  eq(CS.dimsFromText('多維人格（0–100）：外向程度 30（內向↔外向）、好奇程度 999（保守↔好奇）'), { ext: 30, cur: 100 }, '只寫了幾項：讀得到的那幾項，超出的夾回 100');
  // 角色設定（create-edit.js）：有數字就照數字；沒有就標成「還沒接到引擎」，只改別的不會寫欄位
  const numFirst = (() => {
    const ctx = vm.createContext({ Object, C: { pick100: CS.pick100, DIM_KEYS: CS.DIMS.map((x) => x[0]), MOOD_KEYS: CS.MOODS.map((x) => x[0]) } });
    vm.runInContext(fn('numFirst', edit, '  ') + '\nthis.f = numFirst;', ctx);
    return ctx.f;
  })();
  const d1 = numFirst({ dims: { ...CS.blank().dims, ...CS.dimsFromText(oldText) }, mood: { ...CS.blank().mood, ...CS.moodFromText(oldText) } }, {});
  ok(d1.dimsReal === 0 && d1.moodReal === 0 && d1.dims.cur === 80 && d1.mood.joy === 40, '舊角色：表單顯示從文字讀回來的數字，但標成還沒接到引擎（dimsReal／moodReal＝0）', d1);
  const d2 = numFirst({ dims: { ...CS.blank().dims, cur: 80 }, mood: { ...CS.blank().mood } }, { dims: { cur: 20, ext: 70 }, emotionBase: { sad: 60 } });
  ok(d2.dimsReal === 1 && d2.moodReal === 1 && d2.dims.cur === 20 && d2.dims.ext === 70 && d2.mood.sad === 60, '有存數字的角色：數字優先（文字跟數字不一樣時照數字）', d2);
  ok(edit.indexOf("if (rec.wip.dimsReal === undefined) w.dimsReal = d.dimsReal;") > 0 && edit.indexOf("if (rec.wip.moodReal === undefined) w.moodReal = d.moodReal;") > 0, '改版前留下的未儲存修改：兩個旗標照角色資料，不會一存就讓引擎開始照數字走');
  ok(/dims: d\.dimsReal === 1 \? dimsOf\(d\) : undefined, emotionBase: d\.moodReal === 1 \? moodOf\(d\) : undefined/.test(cre), '建角／角色設定存的時候：旗標是 1 才寫 dims、emotionBase');
}

console.log('\n結果：' + pass + ' 項通過，' + fail + ' 項失敗' + (fail ? '\n沒過的：\n  ' + failed.join('\n  ') : ''));
process.exit(fail ? 1 : 0);
