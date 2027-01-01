// Classic community, virtual home, pet and city handlers. Storage, the
// active owner and permission checks belong to this router, never to
// the shared ES module. Importing it runs no queries and creates no jobs.
export const inputs = "$1 $E $J $f $m A1 AQ AY AbA Am Ap Bs Cc CeA Dc Dr En Et FS G1 GS Gl Ho HtA Hx I1 Ib Ic Iu JAA Jo JtA KJ KS KZ LE LNA Lx MQ Mt NC NE NeA OS P1 PAA PJ PS Pm PtA QS Qs R1 RY Ro Rt Rx Sg Sn TAA TS Tt U1 UZ V1 VAA VE VJ VS Vm VtA WAA WE WJ Wi WtA XE XJ XS YAA Ye YtA ZAA ZUA ZZ Ze Zm Zw _AA _o _tA aD angelBackupTables ap ax bl br d1 diA dr e1 eiA em gE gb gm gp hv iQ ii iiA jAA jtA keA ki kx lb lu lx m1 mQ mi miA ms nY np oM oeA oi ot ox p1 pi piA qAA qJ qS qZ qf ql qm rb reA riA ro rx st su t1 tDA tY tc uc ueA ul uu v1 vY validateAngelBackup veA wJ wc wi wiA writeAngelBackupTable xS xl xn xs xt y1 yQ yc ywErrOf ywFeedAuthorVisible ywFeedCursor ywHidAuth ywVisiblePosts z1 zA zJ zS ztA";
export function create(A, {$1, $E, $J, $f, $m, A1, AQ, AY, AbA, Am, Ap, Bs, Cc, CeA, Dc, Dr, En, Et, FS, G1, GS, Gl, Ho, HtA, Hx, I1, Ib, Ic, Iu, JAA, Jo, JtA, KJ, KS, KZ, LE, LNA, Lx, MQ, Mt, NC, NE, NeA, OS, P1, PAA, PJ, PS, Pm, PtA, QS, Qs, R1, RY, Ro, Rt, Rx, Sg, Sn, TAA, TS, Tt, U1, UZ, V1, VAA, VE, VJ, VS, Vm, VtA, WAA, WE, WJ, Wi, WtA, XE, XJ, XS, YAA, Ye, YtA, ZAA, ZUA, ZZ, Ze, Zm, Zw, _AA, _o, _tA, aD, angelBackupTables, ap, ax, bl, br, d1, diA, dr, e1, eiA, em, gE, gb, gm, gp, hv, iQ, ii, iiA, jAA, jtA, keA, ki, kx, lb, lu, lx, m1, mQ, mi, miA, ms, nY, np, oM, oeA, oi, ot, ox, p1, pi, piA, qAA, qJ, qS, qZ, qf, ql, qm, rb, reA, riA, ro, rx, st, su, t1, tDA, tY, tc, uc, ueA, ul, uu, v1, vY, validateAngelBackup, veA, wJ, wc, wi, wiA, writeAngelBackupTable, xS, xl, xn, xs, xt, y1, yQ, yc, ywErrOf, ywFeedAuthorVisible, ywFeedCursor, ywHidAuth, ywVisiblePosts, z1, zA, zJ, zS, ztA}) {

function RyA(e) {
  const A = Math.round(e) % 360;
  return A < 0 ? A + 360 : A;
}

function FyA(e, A) {
  const t = A * Math.PI / 180, i = Math.abs(Math.cos(t)), n = Math.abs(Math.sin(t));
  return [e[0] * i + e[1] * n, e[0] * n + e[1] * i];
}

function xyA(e, A, t) {
  const i = RyA(e.rot), [n, s] = FyA(A, i), a = Math.max(0, t.room.width / 2 - n / 2), r = Math.max(0, t.room.depth / 2 - s / 2), g = (I) => Math.round(I * 100) / 100;
  return { x: g(Math.min(a, Math.max(-a, e.x))), z: g(Math.min(r, Math.max(-r, e.z))), rot: i };
}

function GyA(e, A) {
  const t = {};
  if (!e || typeof e != "object") return t;
  for (const [i, n] of Object.entries(e)) {
    const s = A.items[i];
    if (!s || !n || typeof n != "object") continue;
    const { x: a, z: r, rot: g } = n;
    [a, r, g].every((I) => typeof I == "number" && Number.isFinite(I)) && (t[i] = xyA({ x: a, z: r, rot: g }, s.size, A));
  }
  return t;
}

function WyA(e, A, t, i, n = {}) {
  const s = WJ(e, t, i), a = { ...A };
  a.mood > 0 && n.moodGainMul && (a.mood *= n.moodGainMul), a.energy < 0 && n.energyCostMul && (a.energy *= n.energyCostMul);
  const r = { ...s, at: Math.max(s.at, t) };
  for (const g of JAA) r[g] = tc(Math.round(s[g] + a[g]), i.min, i.max);
  return r;
}

function zyA(e, A) {
  const t = e.count + 1, i = !e.penalized && t >= A;
  return { state: { count: t, penalized: e.penalized || i }, penalize: i };
}

function ADA(e, A, t) {
  const i = { ...KJ(e, A), ...GyA(t, wc()) };
  return e.db.setSetting(`room:${A}`, i), i;
}

function eDA(e, A, t) {
  const i = `home:${A}`;
  e.db.setSetting(i, e.db.getSetting(i, []).filter((n) => n.id !== t)), dDA(e, A, t);
}

function KAA(e) {
  return Qs(e);
}

function nDA(e, A) {
  return Eg(e, A, Dr(e, A));
}

function sDA(e, A) {
  const t = A.pending;
  return t && t.expiresAt > e.now().getTime() ? { ...t, via: t.via ?? "house" } : null;
}

function Eg(e, A, t) {
  const i = Sn(e), n = wc(), s = yc(e, A, t.furniture), { sets: a, bonus: r, warmth: g } = GS(e, A, t, s), I = YAA(t.furniture, PJ(s)), C = new Map(t.furniture.map((p) => [p.key, p.room])), B = WAA(e, A), c = sDA(e, t), E = {};
  for (const [p, y] of s) E[p] = { name: y.name, model: y.model, gift: y.gift, size: y.size, at: y.at, cells: y.cells, style: y.style ?? null, room: y.room ?? null, flat: !!y.flat, interact: { verb: y.interact.verb, kind: y.interact.kind ?? null, lines: y.interact.lines }, memory: y.memory ?? [], action: y.action && i.actions[y.action] ? y.action : null, actionLabel: y.action ? i.actions[y.action]?.label ?? null : null, big: jAA(y.cells, i.grid), base: y.base, placedIn: C.get(p) ?? null };
  const d = (p) => ({ ...p, giver: ax(p.source, B), sourceLabel: ox(e, p.source, B) }), f = [...s].filter(([p]) => !C.has(p)).map(([p, y]) => ({ key: p, name: y.name, model: y.model, source: y.source, giver: ax(y.source, B), sourceLabel: ox(e, y.source, B), pending: c?.key === p })), m = xS(e, A);
  return { characterId: A, grid: { cols: i.grid.cols, rows: i.grid.rows, maxPerRoom: i.grid.maxPerRoom }, roomSize: { width: n.room.width, depth: n.room.depth }, rooms: qm.map((p) => ({ id: p, name: i.rooms[p], furniture: t.furniture.filter((y) => y.room === p).map(d), styleCounts: I[p], sets: a.filter((y) => y.room === p).map((y) => y.style) })), catalog: E, styles: FS.map((p) => ({ id: p, name: i.styles[p] })), stats: ZAA(KAA(e)), warmth: { ...g, tidyPlaceholder: true, energyBonus: g.total >= i.warmth.energyBonusAt, energyBonusAt: i.warmth.energyBonusAt }, sets: a, bonus: r, wall: $J(e, A, t), wallMax: i.wall.maxFrames, taStyle: m ? { style: m.style, name: i.styles[m.style], inferred: m.inferred } : null, insist: { count: t.insist.count, limit: i.opinion.insistLimit, penalized: t.insist.penalized }, pending: c, storage: f, migratedAt: t.migratedAt, now: e.now().getTime(), ui: { setNeed: i.sets.need, setBonus: i.sets.bonus, warmthWeights: i.warmth.weights, memoryFullAt: i.warmth.memoryFullAt, energyBonusPct: Math.round(i.warmth.energyRecoverBonus * 100), insistPenalty: i.opinion.insistPenalty, saveDelayMs: i.ui.saveDelayMs, longPressMs: i.ui.longPressMs } };
}

function zD(e, A, t, i, n = {}) {
  return { status: 400, result: { ok: false, reason: i, error: A1[i], ...n, house: Eg(e, A, t) }, effects: [] };
}

function rDA(e, A, t, i = "user") {
  const n = Sn(e), s = Dr(e, A), a = yc(e, A, s.furniture), r = String(t.key ?? ""), g = a.get(r);
  if (!g) return zD(e, A, s, "unknown_item");
  const I = s.furniture.find((d) => d.key === r), C = { key: r, room: t.room, gx: Number(t.gx), gy: Number(t.gy), rot: Number(t.rot ?? 0), size: [g.cells[0], g.cells[1]], by: i, source: I?.source ?? g.source, at: e.now().getTime() }, B = Vm(s.furniture, C, n.grid, VJ(a));
  if (!B.ok) return zD(e, A, s, B.reason, B.with ? { with: B.with } : {});
  if (TAA({ placed: !!I, by: i, source: C.source, size: C.size }, n.grid)) {
    const d = VAA(e, A, a, C, "house");
    return zJ(e, A, s, d), Jo(e, A, s), { status: 200, result: { ok: false, reason: "needs_opinion", opinion: d, house: Eg(e, A, s) }, effects: [] };
  }
  const { events: c, effects: E } = t1(e, A, s, a, C);
  return { status: 200, result: { ok: true, styleEvents: c, house: Eg(e, A, s) }, effects: E };
}

function gDA(e, A, t, i) {
  const n = Sn(e), s = Dr(e, A), a = s.pending, r = (b) => ({ status: 400, result: { error: b, house: Eg(e, A, s) }, effects: [] });
  if (i !== "defer" && i !== "insist") return r("要選「聽你的」或「堅持」");
  if (!a || a.id !== t || a.expiresAt <= e.now().getTime()) return r("這次的討論已經過期了，再放一次看看");
  s.pending = null;
  const g = yc(e, A, s.furniture), I = g.get(a.key), C = PAA(e, A, g, a), B = (b) => Ic(b[Math.floor(e.rand() * b.length) % b.length] ?? "", C), c = () => ({ count: s.insist.count, limit: n.opinion.insistLimit, penalized: s.insist.penalized });
  if (a.stance === "against" && i === "defer") return rx(e, A, s, a.key), Jo(e, A, s), { status: 200, result: { placed: false, line: B(n.lines.deferAgainst), ourHomeLine: null, intimacyDelta: 0, insist: c(), styleEvents: [], house: Eg(e, A, s) }, effects: [] };
  const E = { key: a.key, room: a.room, gx: a.gx, gy: a.gy, rot: a.rot, size: I ? [I.cells[0], I.cells[1]] : [1, 1], by: "user", source: I?.source ?? "home", at: e.now().getTime() }, d = I ? Vm(s.furniture, E, n.grid, VJ(g)) : { ok: false, reason: "unknown_item" };
  if (!d.ok) return rx(e, A, s, a.key), Jo(e, A, s), r(A1[d.reason]);
  let f = null, m = 0, p = i === "insist" && a.stance === "against" ? B(n.lines.insistOk) : B(n.lines.deferLove);
  if (a.stance === "against") {
    const b = zyA(s.insist, n.opinion.insistLimit);
    s.insist = b.state, b.penalize && (f = Ic(n.lines.ourHome, C), p = f, m = XE(e, A, "home_insist", -n.opinion.insistPenalty).applied, Wi(e, A, "home", "布置家的時候說了「這是我們的家」", f));
  }
  const { events: y, effects: S } = t1(e, A, s, g, E);
  return { status: 200, result: { placed: true, line: p, ourHomeLine: f, intimacyDelta: m, insist: c(), styleEvents: y, house: Eg(e, A, s) }, effects: S };
}

function lDA(e, A, t) {
  const i = Dr(e, A);
  return i.furniture.some((n) => n.key === t) ? wc().base.includes(t) ? zD(e, A, i, "base_item") : (i.furniture = i.furniture.filter((n) => n.key !== t), Jo(e, A, i), e1(e, A, t, false, "user"), { status: 200, result: { ok: true, styleEvents: [], house: Eg(e, A, i) }, effects: [] }) : zD(e, A, i, yc(e, A, i.furniture).has(t) ? "not_placed" : "unknown_item");
}

function IDA(e, A, t) {
  const i = Sn(e), n = Dr(e, A), s = yc(e, A, n.furniture), a = s.get(t);
  if (!a || !n.furniture.some((d) => d.key === t)) return { ok: false, error: A1.not_placed };
  const r = a.action ? i.actions[a.action] : void 0;
  if (!r || !a.action) return { ok: false, error: "這件家具沒有可以做的事" };
  const g = e.now().getTime(), { bonus: I } = GS(e, A, n, s), C = KAA(e), B = XJ(e) && e.data.tuning.neon.home.furnitureActions.ownHomeOnly, c = B ? C : WyA(C, r.delta, g, i.stats, { moodGainMul: I.moodGainMul, energyCostMul: I.energyCostMul });
  B || e.db.setSetting(NC, c), n.lastAction = { action: a.action, key: t, at: g }, Jo(e, A, n);
  const E = a.interact.lines;
  return { ok: true, result: { key: t, action: a.action, label: r.label, stats: ZAA(c), delta: { energy: c.energy - Math.round(C.energy), mood: c.mood - Math.round(C.mood), hunger: c.hunger - Math.round(C.hunger) }, contextLine: r.context, line: (tDA.includes(a.interact.kind ?? "") && E.length > 1 ? E[0] : E[Math.floor(e.rand() * E.length) % E.length]) ?? "", ...B ? { city: { rule: "ta_home", note: Ic(e.data.tuning.neon.texts.taHomeNoStats, { name: zA(e.db, A)?.name ?? "TA" }) } } : {} } };
}

function CDA(e, A, t) {
  const i = Dr(e, A);
  return e.db.get("SELECT card FROM memories WHERE id = ? AND character_id = ? AND retracted_at IS NULL", t, A)?.card ? i.wall.some((s) => s.memoryId === t) ? { ok: false, error: "這張已經掛在牆上了" } : $J(e, A, i).length >= Sn(e).wall.maxFrames ? { ok: false, error: "牆上已經掛滿了" } : (i.wall = [...i.wall, { memoryId: t, at: e.now().getTime() }], Jo(e, A, i), { ok: true, house: Eg(e, A, i) }) : { ok: false, error: "回憶冊裡沒有這張卡" };
}

function uDA(e, A, t) {
  const i = Dr(e, A);
  return i.wall = i.wall.filter((n) => n.memoryId !== t), Jo(e, A, i), Eg(e, A, i);
}

function dDA(e, A, t) {
  const i = e.db.getSetting(Pm(A), null);
  if (!i || wc().base.includes(t)) return;
  const n = i.furniture.some((a) => a.key === t), s = i.pending?.key === t;
  !n && !s || (i.furniture = i.furniture.filter((a) => a.key !== t), s && (i.pending = null), Jo(e, A, i));
}

function zDA(e, A) {
  return reA(e, A) >= lx ? { date: e.date, used: e.used + lx } : null;
}

function XDA(e) {
  if (e.taHere.length) return { kind: "ta", characterIds: [...e.taHere] };
  if (!e.npcsHere.length || e.rand() >= e.chance) return { kind: "none" };
  const A = Math.min(e.npcsHere.length - 1, Math.floor(e.rand() * e.npcsHere.length));
  return { kind: "npc", npcId: e.npcsHere[A] };
}

function $DA(e, A) {
  return A.affinity[e] ?? 0;
}

function ebA(e) {
  if (!e || typeof e != "object") return null;
  const A = e, t = typeof A.scene == "string" ? A.scene.trim().slice(0, 120) : "", i = typeof A.line == "string" ? A.line.trim().slice(0, 80) : "", n = (Array.isArray(A.options) ? A.options : []).map((s) => s && typeof s == "object" ? s : null).filter((s) => !!s && typeof s.text == "string" && s.text.trim().length > 0).map((s) => ({ text: s.text.trim().slice(0, 30), tone: AbA.includes(s.tone) ? s.tone : "neutral" })).slice(0, 3);
  return !t || !i || n.length < 2 ? null : { scene: t, line: i, options: n };
}

function tbA(e, A) {
  return { scene: `你在${A.name}遇到了${e.name}——${e.job}。`, line: e.first, options: [{ text: "笑著回應，順便聊兩句", tone: "warm" }, { text: "點點頭打個招呼", tone: "neutral" }, { text: "說自己在趕時間", tone: "cold" }] };
}

function ibA(e) {
  return e === "warm" ? "那下次再來，我請你。" : e === "neutral" ? "嗯，路上小心。" : "……喔，好吧。";
}

function YbA(e) {
  const [A, t, i] = e.split("-").map(Number), n = new Date(Date.UTC(A, t - 1, i - 1));
  return `${n.getUTCFullYear()}-${String(n.getUTCMonth() + 1).padStart(2, "0")}-${String(n.getUTCDate()).padStart(2, "0")}`;
}

async function w1(e, A) {
  const t = ii(e), i = t.llm.tags[A.tag];
  if (!A.tag || !i) return { text: null, reason: "unlisted" };
  if (!xs(e)) return { text: null, reason: "off" };
  const n = e.llm.get(A.characterId ? { characterId: A.characterId } : {});
  if (n.name === "mock") return { text: null, reason: "mock" };
  const s = Zm(e).level;
  if (s === "over") return { text: null, reason: "budget_over" };
  const a = s === "near" ? t.llm.budgetNearMul : 1;
  if (t.llm.uncounted.includes(i)) {
    const I = e.db.getSetting("neon:once", {}), C = A.onceKey ? I[A.onceKey] ?? 0 : t.llm.onceMax;
    if (C >= t.llm.onceMax) return { text: null, reason: "once_exhausted" };
    e.db.setSetting("neon:once", { ...I, [A.onceKey]: C + 1 });
  } else {
    const I = Ye(e.now()), C = e.db.getSetting(Zw(I), { total: 0, by: {} });
    if (C.total >= Math.ceil(t.llm.dailyQuota * a)) return { text: null, reason: "quota" };
    if ((C.by[i] ?? 0) >= Math.ceil((t.llm.perPurpose[i] ?? 0) * a)) return { text: null, reason: "purpose_quota" };
    e.db.setSetting(Zw(I), { total: C.total + 1, by: { ...C.by, [i]: (C.by[i] ?? 0) + 1 } }), e.db.run("DELETE FROM settings WHERE key LIKE 'neon:llm:%' AND key NOT IN (?, ?)", Zw(I), Zw(YbA(I)));
  }
  let r;
  try {
    r = await n.stream({ purpose: "task", tag: A.tag, maxTokens: A.maxTokens, system: `${A.system}
${t.texts.promptGuard}`, context: A.context, messages: A.messages, mock: A.mock });
  } catch {
    return { text: null, reason: "error" };
  }
  const g = r.trim();
  return g ? CeA(g, A.entities, t.guard, { minor: A.minor === true }).ok ? { text: g } : (e.db.run("INSERT INTO usage (id, at, provider, model, purpose, input_tokens, output_tokens, estimated, cache_read_tokens, cache_write_tokens) VALUES (?, ?, ?, ?, 'neon_guard_block', 0, 0, 0, 0, 0)", Ze("u_"), e.now().getTime(), n.name, String(n.model).slice(0, 120)), { text: null, reason: "guard" }) : { text: null, reason: "error" };
}

function yZ(e, A, t, i) {
  const n = ii(e), s = zA(e.db, A), a = s?.name ?? "TA", r = n.texts.taEncounter[Math.min(n.texts.taEncounter.length - 1, Math.floor(e.rand() * n.texts.taEncounter.length))] ?? "", g = Mt(r, { name: a }), I = Mt(n.texts.taEncounterAway, { name: a });
  if (!s) return { action: "skip", reason: "no_character", line: g };
  if (!keA(s.kind)) return e.db.run("DELETE FROM settings WHERE key = ?", hv(A)), { action: "skip", reason: "not_in_world", line: g };
  if (lu(e)) return { action: "skip", reason: "crisis_quiet", line: g };
  const C = Ye(e.now()), B = e.db.getSetting(LE(C), {});
  if ((B[A] ?? 0) >= n.llm.taWorldDailyMax) return { action: "skip", reason: "daily_cap", line: g };
  const c = NeA(e, A);
  if (!c.free) return e.db.getSetting(hv(A), null) || e.db.setSetting(hv(A), { seed: t, past: i, date: C, at: e.now().getTime() }), { action: "defer", reason: c.reason, line: I };
  const E = veA(e);
  if (E.has(A)) return { action: "skip", reason: "in_flight", line: g };
  const d = Dc(e, A, "world", t);
  return d.ok ? (e.db.setSetting(LE(C), { ...B, [A]: (B[A] ?? 0) + 1 }), e.db.run("DELETE FROM settings WHERE key LIKE 'neon:taworld:%' AND key != ?", LE(C)), E.add(A), br(e, A, t, "world").catch((f) => console.error("[neon] world reaction", f)).finally(() => E.delete(A)), { action: "send", line: g }) : { action: "skip", reason: d.reason, line: g };
}

function VbA(e, A) {
  if (!A.outdoor) return 0;
  const t = xs(e) ? xt(e) : null;
  if (!t || Ap(e)?.id !== "grayfog") return 0;
  const i = ii(e).weather.fx, n = $m(e), s = n.grayFog && typeof n.grayFog == "object" ? n.grayFog : {}, a = s.day === t.day ? Number(s.total ?? 0) : 0, r = Math.max(i.grayFogHealth, i.grayFogDailyCap - a);
  if (r >= 0) return 0;
  const g = Math.max(0, n.health + r);
  return e.db.setSetting(qf, { ...e.db.getSetting(qf, {}), health: g, grayFog: { day: t.day, total: a + r } }), r;
}

function xMA(e, A) {
  return typeof e != "string" ? "" : [...e.replace(/\s+/g, " ").trim()].slice(0, Math.max(0, A)).join("").trimEnd();
}

function UMA(e, A) {
  return Sg.filter((t) => V1(t, A, e)).map((t) => HtA(t, e));
}

function KtA(e, A, t) {
  const i = t.adopt.maxPerOwner.user;
  return Tt(A) && A < i;
}

function YMA(e, A, t) {
  const i = A === "user" || A === "ta" ? t.bond[A]?.[e] : void 0;
  return Tt(i) ? i : 0;
}

function ZtA(e, A, t, i) {
  const n = YMA(A, t, i);
  return t === "ta" ? { ...e, affinityTa: Gl(e.affinityTa + n, 0, i.bond.max) } : { ...e, affinityUser: Gl(e.affinityUser + n, 0, i.bond.max) };
}

function TMA(e, A, t, i, n) {
  const s = (f, m) => ({ ok: false, pet: f, reason: m, expGained: 0, leveledUp: false }), a = YtA(A) ? n.care.actions[A] : void 0;
  if (!e || !a || !Tt(i) || t !== "user" && t !== "ta") return s(e, "unknown");
  const r = ap(e, i, n);
  if (r.sick && n.sick.refuse.includes(A)) return s(r, "sick");
  const g = xl.map((f) => [f, a.gain[f]]).filter((f) => Tt(f[1]) && f[1] > 0);
  if (g.every(([f]) => r[f] >= a.fullAt)) return s(r, "full");
  const I = JtA[A], C = r[I];
  if (Tt(C) && i >= C && i - C < a.cooldownSec * jtA) return s(r, "cooldown");
  const B = { ...r.lowSince }, c = {};
  for (const [f, m] of g) {
    const p = f === "mood" && r.sick ? n.sick.moodGainFactor : 1, y = Gl(r[f] + m * p, 0, n.statMax);
    c[f] = y, y < n.sick.below || (B[f] = null);
  }
  const E = r.exp + n.care.exp;
  return { ok: true, pet: ZtA({ ...r, ...c, lowSince: B, exp: E, [I]: i }, A, t, n), expGained: n.care.exp, leveledUp: Lx(E, n) > Lx(r.exp, n) };
}

function OMA(e) {
  return e.sick.doctorPrice;
}

function HMA(e, A, t, i, n) {
  const s = (c, E) => ({ ok: false, pet: c, reason: E, cost: UZ });
  if (!e || !Tt(i) || A !== "user" && A !== "ta") return s(e, "unknown");
  const a = ap(e, i, n);
  if (!a.sick) return s(a, "notSick");
  const r = Math.max(UZ, n.sick.doctorPrice);
  if (!(Tt(t) && t >= r)) return s(a, "noMoney");
  const g = Gl(n.sick.doctorFloor, 0, n.statMax), I = { ...a.lowSince }, C = {};
  for (const c of xl) {
    const E = Math.max(a[c], g);
    C[c] = E, I[c] = E < n.sick.below ? i : null;
  }
  return { ok: true, pet: ZtA({ ...a, ...C, lowSince: I, sick: false, sickSince: null }, "doctor", A, n), cost: r };
}

function jZ(e, A, t = "romance") {
  const i = WE.pet;
  return e === false ? { unlocked: true, reason: "growthOff", needStage: i, hint: "" } : QS("pet", Tt(A) ? A : 0, true) ? { unlocked: true, reason: "stageReached", needStage: i, hint: "" } : { unlocked: false, reason: "stageTooLow", needStage: i, hint: mQ("pet", t) };
}

function zMA(e, A) {
  const { pet: t } = e, i = A.species[Iu(t.species) ? t.species : Sg[0]], n = XS(e.callUser, e.neutral, A), s = zS(t, A), a = typeof e.wording == "string" && e.wording.trim() ? e.wording.trim() : A.talk.wording, r = e.neutral === true ? "你稱呼對方一律用「你」。" : `你叫對方「${n}」。`;
  return [`你是一隻${i.noun}，名字叫「${t.name}」，是對方養的寵物。${r}`, `用第一人稱「我」說話，像一隻懂事的小動物：句子短、直接、單純。每次回覆 ${A.talk.minSentences}–${A.talk.maxSentences} 句，合計不超過 ${A.talk.maxChars} 個字。`, i.sound ? `偶爾可以帶一聲「${i.sound}」，不要每一句都加。` : "", `你現在的狀態：${xl.map((g) => s[g]).join("、")}${t.sick ? "，而且生病了" : ""}。${A.talk.tone[PS(t, A)] ?? ""}`, "狀態只影響你的語氣：不要把上面的描述照著唸出來，也不要提到任何數值。", "你只是一隻寵物，沒有任何工具：不會上網、不會查資料、不會替人記事、訂東西或聯絡別人，也不懂人類世界裡複雜的事。被問到做不到或不懂的事，就老實說不會、不懂，不要假裝有任何能力。", "不要說自己是 AI、程式或模型。不要用括號描寫動作，不要用標記符號或清單，只輸出你說的話。", a].filter(Boolean).join(`
`);
}

function qtA(e, A) {
  return xMA(e, A.talk.inputMaxChars);
}

function JZ(e, A) {
  if (!Array.isArray(e)) return [];
  const t = [];
  for (const s of e) {
    if (!s || typeof s != "object") continue;
    const { role: a, text: r } = s;
    if (a !== "user" && a !== "pet") continue;
    const g = qtA(r, A);
    g && t.push({ role: a, text: g });
  }
  let i = 0, n = t.length;
  for (let s = t.length - 1; s >= 0 && i < A.talk.historyTurns; s--) t[s].role !== "user" || s > 0 && t[s - 1].role === "user" || (i++, n = s);
  return t.slice(n);
}

function XMA(e) {
  const A = [], t = [...e];
  let i = "";
  for (let n = 0; n < t.length; n++) {
    const s = t[n];
    if (s === `
`) {
      const a = i.trimEnd();
      a.trim() && A.push(/[。！？!?….」』）)”’"～~，,、；;：:]$/u.test(a) ? a : `${a}。`), i = "";
      continue;
    }
    if (i += s, !!PtA(t, n)) {
      for (; n + 1 < t.length && (P1.has(t[n + 1]) || VtA.has(t[n + 1])); ) i += t[++n];
      for (; n + 1 < t.length && (t[n + 1] === " " || t[n + 1] === "	"); ) i += t[++n];
      i.trim() && A.push(i), i = "";
    }
  }
  return i.trim() && A.push(i), A;
}

function XtA(e, A, t) {
  if (typeof e != "string") return "";
  let i = ztA(e);
  const n = typeof t == "string" ? t.trim() : "";
  if (n && i.startsWith(n)) {
    const a = i.slice(n.length).trimStart();
    (a.startsWith("：") || a.startsWith(":")) && (i = a.slice(1).trimStart());
  }
  const s = XMA(z1(i)).slice(0, Math.max(1, A.talk.maxSentences));
  for (; s.length > 1 && rb(s.join("").trim()) > A.talk.maxChars; ) s.pop();
  return [...s.join("").trim()].slice(0, Math.max(0, A.talk.maxChars)).join("").trimEnd();
}

function ALA(e, A, t, i, n) {
  const s = PS(e, t), a = bl(t.talk.mock[s]).length ? bl(t.talk.mock[s]) : bl(t.talk.mock.content);
  if (!a.length) return "";
  const r = a[Math.min(a.length - 1, Math.floor(qS(i, 0) * a.length))];
  return XtA(aD(r, { call: XS(A, n, t), name: e.name }), t);
}

function BLA(e, A) {
  return e?.coldWar === true && e.usedToday < A.reconcile.dailyMax;
}

function ELA(e) {
  return { type: e.reconcile.interaction, strength: e.reconcile.strength === "heavy" ? "heavy" : "light" };
}

function tiA(e) {
  const A = En(e.db).filter(pi);
  if (!A.length) return jZ(false, 0);
  let t = 0;
  for (const i of A) t = Math.max(t, _o(e, i.id)?.stage ?? 0);
  return jZ(true, t, wi(e, A[0]));
}

function hLA(e) {
  return e.db.get("SELECT count(*) AS n FROM pets WHERE owner = ?", ro)?.n ?? 0;
}

function fLA(e, A) {
  const t = e.data.tuning.pet, i = tiA(e);
  return i.unlocked ? e.db.tx(() => {
    if (!KtA(ro, hLA(e), t)) return { ok: false, reason: "full", hint: "你已經有一隻寵物了" };
    const n = A.species;
    if (!V1(n, $1(e), t)) return { ok: false, reason: "species", hint: "這種寵物現在不能選" };
    const s = $E(A.name, t) || _tA(n, t, e.rand), a = e.now().getTime(), r = WtA({ id: Ze("pet_"), owner: ro, species: n, name: s }, a, t);
    return eiA(e, r), { ok: true, pet: AQ(e, r, a) };
  }) : { ok: false, reason: "locked", hint: i.hint };
}

function mLA(e) {
  const A = e.data.tuning.pet, t = e.now().getTime();
  iiA(e);
  const i = tiA(e), s = e.db.all("SELECT id FROM pets WHERE owner = ? ORDER BY born_at", ro).flatMap((r) => {
    const g = ql(e, r.id);
    return g ? [AQ(e, g, t)] : [];
  }), a = Object.fromEntries(Sg.map((r) => [r, VS(r, A)]));
  return { pets: s, species: UMA(A, $1(e)), names: a, canAdopt: i.unlocked && KtA(ro, s.length, A), unlock: i, doctorPrice: OMA(A) };
}

function pLA(e, A, t, i = "user") {
  const n = ql(e, A);
  if (!n) return null;
  const s = e.now().getTime(), a = e.data.tuning.pet;
  if (t === "doctor") {
    const g = HMA(n, i, mi(e), s, a);
    return g.ok && (e.db.tx(() => {
      dr(e, -g.cost, "b9_pet_doctor", { ref: n.id }), gb(e, g.pet);
    }), TZ(e, A, "doctor", false)), { ok: g.ok, reason: g.reason, cost: g.cost, pet: AQ(e, g.pet, s) };
  }
  const r = TMA(n, t, i, s, a);
  return r.ok && (gb(e, r.pet), TZ(e, A, t, r.leveledUp)), { ok: r.ok, reason: r.reason, expGained: r.expGained, leveledUp: r.leveledUp, pet: AQ(e, r.pet, s) };
}

function wLA(e, A, t) {
  const i = ql(e, A);
  if (!i) return null;
  const n = $E(t, e.data.tuning.pet);
  if (!n) return "empty";
  const s = { ...i, name: n };
  return gb(e, s), AQ(e, s, e.now().getTime());
}

function TZ(e, A, t, i) {
  const n = $f(e.now().getTime(), null), s = e.db.getSetting(kx(A), null), a = s && s.day === n ? s : null, r = { day: n, fed: (a?.fed ?? 0) + (t === "feed" ? 1 : 0), played: (a?.played ?? 0) + (t === "play" ? 1 : 0), washed: (a?.washed ?? 0) + (t === "wash" ? 1 : 0), sawDoctor: (a?.sawDoctor ?? false) || t === "doctor", levelUps: (a?.levelUps ?? 0) + (i ? 1 : 0) };
  e.db.setSetting(kx(A), r);
}

async function rNA(e, A, t) {
  const i = e.data.tuning.pet, n = ql(e, A);
  if (!n) return null;
  const s = qtA(t, i);
  if (!s) return "empty";
  const a = riA(e), r = JZ(e.db.getSetting(KZ(A), []), i), g = zMA({ pet: n, callUser: a.hint, neutral: a.neutral }, i), I = [...r.map((d) => ({ role: d.role === "user" ? "user" : "assistant", content: d.text })), { role: "user", content: s }], C = ALA(n, a.hint, i, e.rand, a.neutral);
  let B = "";
  try {
    const d = await e.llm.get().stream({ purpose: "chat", tag: "pet", maxTokens: i.talk.maxTokens, system: g, messages: I, mock: { kind: "pet", extra: { line: C } } });
    B = XtA(d, i, n.name);
  } catch (d) {
    console.error("[pet] talk failed, using offline line", d.message);
  }
  B || (B = C);
  const c = JZ([...r, { role: "user", text: s }, { role: "pet", text: B }], i);
  e.db.setSetting(KZ(A), c);
  const E = lb(e, A);
  return E ? { reply: B, pet: E } : null;
}

function lNA(e, A, t = 60) {
  return e.db.all("SELECT date, data FROM daily WHERE kind = 'pet_diary' AND ref = ? ORDER BY date DESC LIMIT ?", A, t).map((i) => {
    const n = st(i.data, {}), s = n.author === "user" || n.author === "ta" || n.author === "pet" ? n.author : "pet";
    return { petId: A, date: i.date, author: s, text: typeof n.text == "string" ? n.text : "" };
  });
}

async function cNA(e, A, t) {
  const i = e.data.tuning.pet, n = e.now().getTime(), s = ql(e, A);
  if (!s) return null;
  const a = `我的${i.species[s.species].label}「${s.name}」`, r = Rt(e, t), g = Et(e, { conversationId: r.id, sender: ro, kind: "action", content: `給你看我的寵物：${s.name}`, meta: { action: { type: "photo", caption: a, gradient: AY(a) } }, turnId: null, variant: 0 }), I = su(e, t), C = I != null && yQ(I, e.data.tuning.emotion), B = $f(n, null), c = e.db.getSetting(qZ, {}), E = c.day === B && typeof c.n == "number" ? c.n : 0, d = BLA({ coldWar: C, usedToday: E }, i);
  return d && (await wJ(e, t, ELA(i)), e.db.setSetting(qZ, { day: B, n: E + 1 })), { reconciled: d, message: g };
}

function NNA(e, A) {
  const t = Object.keys(A).filter((s) => A[s] !== void 0 && A[s] !== null && A[s] !== false), i = new Set(LNA), n = /* @__PURE__ */ new Set(["dating", "partner", "ex", "romance", "crush", "date"]);
  return t.filter((s) => i.has(s) && !VE(e) || n.has(s) && e.romanceable !== true);
}

function hiA(e, A) {
  const t = e.db.get("SELECT npc_id, affinity, met, flags, last_seen_day FROM npc_state WHERE npc_id = ?", A);
  return t ? diA(t) : { affinity: 0, met: false, flags: {}, lastSeenDay: null };
}

function fiA(e, A, t) {
  const i = e.data.npcs.find((r) => r.id === A);
  if (t.flags) {
    const r = NNA(i ?? { age: null }, t.flags);
    if (r.length) return { ok: false, blocked: r };
  }
  const n = hiA(e, A), s = { ...n.flags };
  for (const [r, g] of Object.entries(t.flags ?? {})) g === null ? delete s[r] : s[r] = g;
  const a = { affinity: t.affinity !== void 0 ? I1(t.affinity) : n.affinity, met: t.met !== void 0 ? t.met : n.met, flags: s, lastSeenDay: t.lastSeenDay !== void 0 ? t.lastSeenDay : n.lastSeenDay };
  return e.db.run("INSERT INTO npc_state(npc_id, affinity, met, flags, last_seen_day, updated_at) VALUES(?, ?, ?, ?, ?, ?) ON CONFLICT(npc_id) DO UPDATE SET affinity = excluded.affinity, met = excluded.met, flags = excluded.flags, last_seen_day = excluded.last_seen_day, updated_at = excluded.updated_at", A, a.affinity, a.met ? 1 : 0, JSON.stringify(a.flags), a.lastSeenDay, e.now().getTime()), { ok: true, state: a };
}

async function UNA(e, A, t) {
  const i = e.data.world, n = i.places.find((f) => f.id === A);
  if (!n || !Am(e)) return null;
  const s = t ? zA(e.db, t) : null;
  if (t && (!s || !Ib(s))) return null;
  if (OS(e)) return { kind: "asleep", text: e.data.tuning.neon.texts.asleepBlock };
  const a = m1(e, { district: n.district, under: n.layer === "under" }, { outing: !!s });
  if (!y1(e, n, a.arriveMinute).open) return { kind: "closed", place: n.name };
  const g = ot(e.db);
  if (s && !miA(e, s)) return { kind: "locked", hint: tY(e) };
  if (s && n.adultOnly && !ueA("adult_venue", s.data)) return { kind: "locked", hint: Mt(e.data.tuning.neon.texts.outingAdultOnly, { name: s.name }) };
  let I = null;
  if (g.worldAp && (I = zDA(oeA(e.db.getSetting(Rx, null), Ye(e.now())), i.tuning.apPerDay), !I)) return { kind: "tired" };
  let C;
  try {
    C = p1(e, { district: n.district, place: n.id }, a.minutes);
  } catch (f) {
    if (!(f instanceof TS)) throw f;
    return console.error("[neon] travel settle failed", f), { kind: "failed", text: e.data.tuning.neon.texts.settleFailed };
  }
  I && e.db.setSetting(Rx, I), e.db.setSetting(em, null), C?.passedOut || VbA(e, n);
  const B = (f) => C ? { ...f, time: { ...C.time, passedOut: C.passedOut } } : f;
  if (s) {
    const f = await TNA(e, s, n.name, n.desc);
    return XE(e, s.id, "world", i.tuning.outingPoints, `一起去了${n.name}`), Wi(e, s.id, "life", `和你一起去了${n.name}`, "🗺️"), yZ(e, s.id, `你們剛剛一起去了新霓市的「${n.name}」（${n.desc}）。用你的性格自然地聊剛才在那裡的事，可以提到一個小細節。`, `你們剛才一起去了新霓市的「${n.name}」（${n.desc}）。用你的性格自然地聊剛才在那裡的事，可以提到一個小細節。`), B({ kind: "outing", place: n.name, character: { id: s.id, name: s.name, conversationId: Rt(e, s.id).id }, text: f });
  }
  const c = [];
  for (const f of En(e.db).filter(Ib)) (await piA(e, f, false)).placeId === n.id && c.push(f);
  const E = e.data.npcs.filter((f) => f.place === n.id).map((f) => f.id), d = XDA({ rand: () => e.rand(), chance: i.tuning.encounterChance, taHere: c.map((f) => f.id), npcsHere: E });
  if (d.kind === "ta") {
    const f = {};
    for (const m of c) XE(e, m.id, "world", i.tuning.taMeetPoints, `在${n.name}偶遇`), Wi(e, m.id, "life", `在${n.name}遇到了你`, "✨"), f[m.id] = yZ(e, m.id, `你現在剛好在新霓市的「${n.name}」，對方也剛好走進來，你們偶遇了。用你的性格自然地打招呼（驚訝、開心或假裝鎮定都可以），說一兩句。`, `你剛才在新霓市的「${n.name}」偶遇了對方。用你的性格自然地提起這件事（驚訝、開心或假裝鎮定都可以），說一兩句。`).line;
    return B({ kind: "ta", place: n.name, characters: c.map((m) => ({ id: m.id, name: m.name, conversationId: Rt(e, m.id).id })), lines: f });
  }
  if (d.kind === "npc") {
    const f = e.data.npcs.find((y) => y.id === d.npcId), m = await JNA(e, f, n.name, n.desc) ?? tbA(f, n), p = { id: Ze("we_"), npcId: f.id, placeId: n.id, scene: m };
    return e.db.setSetting(em, p), fiA(e, f.id, { met: true, lastSeenDay: Ho(e).day }), B({ kind: "npc", place: n.name, encounter: p, npc: { id: f.id, name: f.name, job: f.job } });
  }
  return B({ kind: "none", place: n.name, text: n.desc });
}

async function jNA(e, A, t) {
  const i = e.db.getSetting(em, null);
  if (!i || i.id !== A) return null;
  const n = i.scene.options[t];
  if (!n) return null;
  const s = e.data.npcs.find((I) => I.id === i.npcId);
  if (!s) return null;
  const a = $DA(n.tone, e.data.world.tuning), r = I1(hiA(e, s.id).affinity + a);
  return fiA(e, s.id, { affinity: r, met: true }), e.db.setSetting(em, null), d1(e), { reply: await YNA(e, s, i.scene, n.text, n.tone) ?? ibA(n.tone), affinity: r, delta: a };
}

function iY(e, A) {
  return [...A, ...e.data.world.places.map((t) => t.name), ...e.data.npcs.map((t) => t.name)];
}

function yiA(e, A) {
  if (!nY(A)) return "";
  const t = A.age ? `${A.age} 歲` : "年齡不詳";
  return `
${Mt(e.data.tuning.neon.texts.minorNpc, { name: A.name, age: t })}`;
}

async function JNA(e, A, t, i) {
  const n = await w1(e, { tag: "neon_npc", maxTokens: 500, minor: nY(A), system: `你在寫一款城市生活遊戲的偶遇小場景。世界：${e.data.world.persona}${oi(e, "玩家")}只輸出 JSON。${yiA(e, A)}`, messages: [{ role: "user", content: `地點：${t}（${i}）
遇到的人：${A.name}，${A.age ? `${A.age} 歲，` : ""}${A.job}。${A.persona}和玩家的關係：${A.bond}。
輸出：{"scene":"一兩句場景描寫，≤60 字","line":"${A.name}對玩家說的第一句話，≤40 字","options":[{"text":"玩家可以回的話，≤16 字","tone":"warm"},{"text":"…","tone":"neutral"},{"text":"…","tone":"cold"}]}
三個選項的語氣分別是熱情、普通、冷淡。不要寫戀愛或曖昧。` }], mock: { kind: "extract" }, entities: iY(e, []) });
  return n.text === null ? null : ebA(ms(n.text));
}

async function YNA(e, A, t, i, n) {
  const s = await w1(e, { tag: "neon_npc", maxTokens: 120, minor: nY(A), system: `你是城市生活遊戲裡的 NPC「${A.name}」（${A.job}）。${A.persona}${oi(e, "玩家")}只輸出你說的一句話，≤40 字，不要引號。${yiA(e, A)}`, messages: [{ role: "user", content: `剛才：${t.scene}
你說：「${t.line}」
玩家回：「${i}」（語氣：${n === "warm" ? "熱情" : n === "neutral" ? "普通" : "冷淡"}）` }], mock: { kind: "chat" }, entities: iY(e, []) });
  return s.text === null ? null : s.text.trim().replace(/^[「"]|[」"]$/g, "").slice(0, 60) || null;
}

async function TNA(e, A, t, i) {
  const n = Mt(e.data.tuning.neon.texts.outingFallback, { place: t }), s = await w1(e, { tag: "neon_outing", characterId: A.id, maxTokens: 160, minor: !VE(A.data), system: `你是「${A.name}」。${A.data.persona}
${e.data.world.persona}${oi(e)}只輸出你說的一兩句話（≤50 字），可以帶一個小動作。${VE(A.data) ? "" : `
${Mt(e.data.tuning.neon.texts.minorTa, { name: A.name })}`}`, messages: [{ role: "user", content: `你和對方一起來到「${t}」（${i}）。說說你此刻的感想。` }], mock: { kind: "chat" }, entities: iY(e, [t]) });
  return s.text === null ? n : s.text.slice(0, 80) || n;
}

function ZGA(e) {
  const A = [];
  for (const t of e.matchAll(/#([\p{L}\p{N}_]{1,20})/gu)) A.includes(t[1]) || A.push(t[1]);
  return A;
}

function qGA(e, A, t, i = 10) {
  const n = /* @__PURE__ */ new Map();
  for (const s of e) if (!(A - s.createdAt > t)) for (const a of ZGA(s.content)) {
    const r = n.get(a) ?? { posts: 0, score: 0 };
    r.posts += 1, r.score += 2 + s.likes + s.comments, n.set(a, r);
  }
  return [...n.entries()].map(([s, a]) => ({ tag: s, ...a })).sort((s, a) => a.score - s.score || a.posts - s.posts || s.tag.localeCompare(a.tag)).slice(0, i);
}

function VGA(e, A) {
  const t = A.trim().toLowerCase().replace(/^@/, "");
  if (!t) return [];
  const i = (n) => {
    const s = n.name.toLowerCase(), a = n.handle.toLowerCase();
    return s.startsWith(t) || a.startsWith(t) ? 3 : s.includes(t) || a.includes(t) ? 2 : n.interests.some((r) => r.toLowerCase().includes(t)) || n.bio.toLowerCase().includes(t) ? 1 : 0;
  };
  return e.map((n) => ({ p: n, s: i(n) })).filter((n) => n.s > 0).sort((n, s) => s.s - n.s).map((n) => n.p);
}

function kY(e, A, t, i, n) {
  const s = ul(e.name, A.name);
  if (!s) return null;
  let a = ul(e.handle, A.handle[1]).toLowerCase().replace(/^@/, "");
  (!/^[a-z0-9_.]+$/.test(a) || a.length < A.handle[0]) && (a = n);
  let r = 2;
  const g = a;
  for (; i.includes(a); ) a = `${g.slice(0, A.handle[1] - String(r).length - 1)}_${r++}`;
  const I = (Array.isArray(e.interests) ? e.interests : typeof e.interests == "string" ? e.interests.split(/[,，、\s]+/) : []).map((E) => ul(E, A.interest)).filter(Boolean).filter((E, d, f) => f.indexOf(E) === d).slice(0, A.interests), C = Array.isArray(e.colors) ? e.colors : [], B = [Hx.test(String(C[0])) ? String(C[0]) : t[0], Hx.test(String(C[1])) ? String(C[1]) : t[1]], c = ul(e.emoji, 4) || s.slice(0, 1);
  return { name: s, handle: a, bio: ul(e.bio, A.bio), personality: ul(e.personality, A.personality), interests: I, emoji: c, colors: B };
}

function qnA(e, A, t, i) {
  const n = ul(e.name, A.clubName);
  if (!n) return null;
  const s = (Array.isArray(e.members) ? e.members : []).map(String).filter((a) => t.includes(a)).filter((a, r, g) => g.indexOf(a) === r).slice(0, A.clubMembers);
  return { name: n, desc: ul(e.desc, A.clubDesc), emoji: ul(e.emoji, 4) || "✨", color: Hx.test(String(e.color)) ? String(e.color) : i, members: s };
}

function PGA(e, A, t) {
  return A - e < t * 36e5 && A >= e;
}

function zGA(e, A, t, i) {
  if (!e) return true;
  if (A - e.last < t * 1e3) return false;
  const n = Math.floor(A / 36e5);
  return e.hour !== n || e.count < i;
}

function VnA(e, A) {
  const t = Math.floor(A / 36e5);
  return { last: A, hour: t, count: e && e.hour === t ? e.count + 1 : 1 };
}

function XGA(e, A, t, i) {
  return !e || A <= e ? 0 : Math.min(i, Math.floor((A - e) / (t * 1e3)));
}

function PnA(e, A, t) {
  const i = A.filter((a) => (e[a] ?? 0) > 0), n = i.reduce((a, r) => a + e[r], 0);
  if (!n) return null;
  let s = t * n;
  for (const a of i) if (s -= e[a], s < 0) return a;
  return i[i.length - 1];
}

function Vh(e, A) {
  return e.replace(/\{(\w+)\}/g, (t, i) => A[i] ?? "");
}

function Fv(e, A) {
  let t = 2166136261;
  for (let i = 0; i < e.length; i++) t = Math.imul(t ^ e.charCodeAt(i), 16777619);
  return A[0] + (t >>> 0) % (A[1] - A[0] + 1);
}

function AUA(e) {
  return `ta_${e.replace(/[^a-z0-9]/gi, "").toLowerCase().slice(-6)}`;
}

function bc(e) {
  const A = xY(e), t = uu(e), i = uc(e), n = e.data.angel.followers, s = e.data.netizens.map((a) => ({ id: a.id, kind: "netizen", name: a.name, handle: a.handle ?? a.id, emoji: a.emoji, colors: [a.color, a.color2 ?? a.color], avatar: A.get(a.id) ?? null, bio: a.bio ?? "", interests: a.interests ?? [], style: a.style, followers: Fv(a.id, n) + (t.includes(a.id) ? 1 : 0), following: t.includes(a.id), followsYou: i.includes(a.id) }));
  for (const a of e.db.all("SELECT id, data FROM angel_people ORDER BY created_at")) {
    const r = st(a.data, null);
    r && s.push({ id: a.id, kind: "resident", name: r.name, handle: r.handle, emoji: r.emoji, colors: r.colors, avatar: A.get(a.id) ?? null, bio: r.bio, interests: r.interests, style: r.personality, followers: Math.round(Fv(a.id, n) / 20) + (t.includes(a.id) ? 1 : 0), following: t.includes(a.id), followsYou: i.includes(a.id) });
  }
  for (const a of En(e.db)) s.push({ id: a.id, kind: "character", name: a.name, handle: AUA(a.id), emoji: a.name.slice(0, 1), colors: ["#FFB3D9", "#B9A6FF"], avatar: a.avatar ?? null, bio: a.data.occupation ?? a.data.relation ?? "", interests: (a.data.likes ?? []).slice(0, 6), style: "", followers: Fv(a.id, n) + (t.includes(a.id) ? 1 : 0), following: t.includes(a.id), followsYou: true });
  return s;
}

function rM(e, A) {
  return bc(e).find((t) => t.id === A) ?? null;
}

function FY(e) {
  if (e.db.getSetting("angel:avseed", 0) >= 1) return;
  const A = new Set(e.db.all("SELECT owner FROM angel_avatars WHERE owner IS NOT NULL").map((i) => i.owner));
  let t = e.now().getTime() - 1e3;
  for (const i of e.data.angel.builtinAvatars) {
    if (e.db.get("SELECT id FROM angel_avatars WHERE id = ?", i.id)) continue;
    const n = i.owner && !A.has(i.owner) ? i.owner : null;
    e.db.run("INSERT INTO angel_avatars(id, url, owner, created_at) VALUES(?,?,?,?)", i.id, i.url, n, t++);
  }
  e.db.setSetting("angel:avseed", 1);
}

function xY(e) {
  return FY(e), new Map(e.db.all("SELECT owner, url FROM angel_avatars WHERE owner IS NOT NULL").map((A) => [A.owner, A.url]));
}

function xv(e) {
  return FY(e), e.db.all("SELECT id, url, owner FROM angel_avatars ORDER BY created_at").map((A) => ({ id: A.id, url: A.url, owner: A.owner }));
}

function eUA(e, A) {
  let t = 0;
  for (const i of (Array.isArray(A) ? A : []).slice(0, 60)) {
    const n = String(i);
    !/^\/(uploads|avatars)\/[\w.-]+$/.test(n) && !/^https:\/\//.test(n) && !/^data:image\//.test(n) || (e.db.run("INSERT INTO angel_avatars(id, url, created_at) VALUES(?,?,?)", Ze("av_"), n, e.now().getTime() + t), t++);
  }
  return t;
}

function tUA(e, A) {
  return e.db.get("SELECT id FROM angel_avatars WHERE id = ?", A) ? (e.db.run("DELETE FROM angel_avatars WHERE id = ?", A), true) : false;
}

function iUA(e, A, t) {
  if (A !== "user" && !Bs(e, A)) return { ok: false, error: zA(e.db, A) ? "TA 的頭像請在角色設定裡換" : "找不到這位居民" };
  if (t) {
    const i = e.db.get("SELECT owner FROM angel_avatars WHERE id = ?", t);
    if (!i) return { ok: false, error: "頭像庫裡沒有這張" };
    if (i.owner && i.owner !== A) return { ok: false, error: "這張頭像已經有人用了" };
  }
  return e.db.run("UPDATE angel_avatars SET owner = NULL WHERE owner = ?", A), t && e.db.run("UPDATE angel_avatars SET owner = ? WHERE id = ?", A, t), { ok: true };
}

function nUA(e) {
  const A = xY(e), t = e.db.all("SELECT id FROM angel_avatars WHERE owner IS NULL ORDER BY created_at");
  let i = 0;
  for (const n of Ro(e)) {
    if (A.has(n)) continue;
    const s = t.shift();
    if (!s) break;
    e.db.run("UPDATE angel_avatars SET owner = ? WHERE id = ?", n, s.id), i++;
  }
  return i;
}

function sUA(e, A) {
  const t = e.data.angel, i = Ze("r_"), n = bc(e).map((g) => g.handle), s = t.paletteNames[Number(A.palette)]?.colors, a = kY(s ? { ...A, colors: s } : A, t.limits, xn(e, t.palettes), [...n, "me"], `angel_${i.slice(-5).toLowerCase()}`);
  if (!a) return null;
  e.db.run("INSERT INTO angel_people(id, data, created_at) VALUES(?,?,?)", i, JSON.stringify(a), e.now().getTime()), FY(e);
  const r = e.db.get("SELECT id FROM angel_avatars WHERE owner IS NULL ORDER BY created_at LIMIT 1");
  return r && e.db.run("UPDATE angel_avatars SET owner = ? WHERE id = ?", i, r.id), rM(e, i);
}

function aUA(e, A, t) {
  const i = v1(e, A);
  if (!i) return null;
  const n = bc(e).filter((a) => a.id !== A).map((a) => a.handle), s = kY({ ...i, ...t }, e.data.angel.limits, i.colors, [...n, "me"], i.handle);
  return s ? (e.db.run("UPDATE angel_people SET data = ? WHERE id = ?", JSON.stringify(s), A), rM(e, A)) : null;
}

function oUA(e, A) {
  if (!v1(e, A)) return false;
  e.db.run("DELETE FROM angel_people WHERE id = ?", A), e.db.run("UPDATE angel_avatars SET owner = NULL WHERE owner = ?", A);
  for (const t of e.db.all("SELECT id FROM posts WHERE author_type = 'netizen' AND author_id = ?", A)) e.db.run("DELETE FROM comments WHERE post_id = ?", t.id);
  return e.db.run("DELETE FROM posts WHERE author_type = 'netizen' AND author_id = ?", A), e.db.run("DELETE FROM comments WHERE author_type = 'netizen' AND author_id = ?", A), e.db.run("DELETE FROM angel_stories WHERE author_id = ?", A), e.db.run("DELETE FROM angel_dm WHERE peer = ?", A), e.db.setSetting(iQ, uu(e).filter((t) => t !== A)), e.db.setSetting(MQ, uc(e).filter((t) => t !== A)), true;
}

function rUA(e, A) {
  const t = rM(e, A);
  if (!t) return null;
  const i = uu(e);
  return i.includes(A) ? (e.db.setSetting(iQ, i.filter((n) => n !== A)), { following: false }) : (e.db.setSetting(iQ, [...i, A]), t.kind !== "character" && !uc(e).includes(A) && e.rand() < 0.6 && (e.db.setSetting(MQ, [...uc(e), A]), NE(e, "follow", Vh(e.data.angel.templates.followBack, { name: t.name }), `@${t.handle}`, A)), { following: true });
}

function lm(e) {
  const A = ot(e.db), t = e.db.getSetting(gp, {}), i = e.data.angel.palettes[0];
  return { name: t.name || A.nickname || A.name || "我", handle: t.handle || "me", bio: t.bio ?? "", colors: t.colors ?? i, avatar: xY(e).get("user") ?? null, followers: uc(e).length, following: uu(e).length, posts: e.db.get("SELECT COUNT(*) n FROM posts WHERE author_type = 'user'")?.n ?? 0 };
}

function gUA(e, A) {
  const t = lm(e), i = bc(e).map((s) => s.handle), n = kY({ name: A.name ?? t.name, handle: A.handle ?? t.handle, bio: A.bio ?? t.bio, colors: A.colors ?? t.colors }, e.data.angel.limits, t.colors, i, t.handle);
  return n ? (e.db.setSetting(gp, { name: n.name, handle: n.handle, bio: n.bio, colors: n.colors }), lm(e)) : null;
}

function hb(e, A) {
  const [t,i]=ywFeedCursor(A.before,A.beforeId);
  if (A.tab === "saved" && t.push("saved = 1"), A.tab === "mine" && t.push("author_type = 'user'"), A.tab === "following") {
    const s = uu(e);
    t.push(`(author_type = 'user' OR author_id IN (${s.map(() => "?").join(",") || "''"}))`), i.push(...s);
  }
  return A.category && (t.push("category = ?"), i.push(A.category)), A.clubId && (t.push("club_id = ?"), i.push(A.clubId)), A.author && (t.push("author_id = ?"), i.push(A.author)), A.tag && (t.push("content LIKE ?"), i.push(`%#${A.tag}%`)), A.q && (t.push("content LIKE ?"), i.push(`%${A.q.replace(/[%_]/g, "")}%`)), ywVisiblePosts(e, t, i, Math.min(A.limit ?? 30, 60));
}

function IUA(e, A, t) {
  const hidden = ywHidAuth(e);
  const i = e.db.get("SELECT id, repost_of, author_type, author_id FROM posts WHERE id = ?", A);
  if (!i || !ywFeedAuthorVisible(hidden, i.author_type, i.author_id)) return null;
  const n = i.repost_of ?? i.id;
  if (i.repost_of) {
    const original = e.db.get("SELECT author_type, author_id FROM posts WHERE id = ?", n);
    if (!original || !ywFeedAuthorVisible(hidden, original.author_type, original.author_id)) return null;
  }
  return e.db.run("UPDATE posts SET shares = shares + 1 WHERE id = ?", n), G1(e, t.trim().slice(0, 300), null, [], { repostOf: n });
}

function cUA(e, A) {
  const t = e.db.get("SELECT saved FROM posts WHERE id = ?", A);
  if (!t) return null;
  const i = t.saved ? 0 : 1;
  return e.db.run("UPDATE posts SET saved = ? WHERE id = ?", i, A), { saved: !!i };
}

function CUA(e, A, t) {
  const i = t.trim().slice(0, 2e3);
  return !i || !e.db.get("SELECT id FROM posts WHERE id = ? AND author_type = 'user'", A) ? false : (e.db.run("UPDATE posts SET content = ? WHERE id = ?", i, A), true);
}

function znA(e) {
  const A = e.now().getTime(), hidden = ywHidAuth(e), t = e.db.all("SELECT id, content, created_at, likes, author_type, author_id FROM posts WHERE created_at > ?", A - 3 * 864e5).filter(row => ywFeedAuthorVisible(hidden, row.author_type, row.author_id)), i = new Map(e.db.all("SELECT post_id, COUNT(*) n FROM comments GROUP BY post_id").map((a) => [a.post_id, a.n])), n = qGA(t.map((a) => ({ content: a.content, createdAt: a.created_at, likes: st(a.likes, []).length, comments: i.get(a.id) ?? 0 })), A, 3 * 864e5), s = bc(e).filter((a) => !a.following && a.kind !== "character").sort((a, r) => r.followers - a.followers).slice(0, 8);
  return { topics: n, people: s, clubs: mg(e).slice(0, 6), categories: e.data.angel.categories };
}

function BUA(e, A) {
  const t = A.trim().slice(0, 40);
  if (!t) return { people: [], posts: [] };
  const i = t.startsWith("#") ? t.slice(1) : null;
  return { people: i ? [] : VGA(bc(e), t).slice(0, 20), posts: hb(e, i ? { tag: i, limit: 30 } : { q: t, limit: 30 }) };
}

function XnA(e) {
  const A = e.data.angel.stories.hours, t = e.now().getTime(), i = e.db.all("SELECT * FROM angel_stories WHERE created_at > ? ORDER BY created_at", t - A * 36e5), n = /* @__PURE__ */ new Map();
  const hidden = ywHidAuth(e);
  for (const s of i) {
    if (!PGA(s.created_at, t, A) || !ywFeedAuthorVisible(hidden, s.author_type, s.author_id)) continue;
    const a = `${s.author_type}:${s.author_id}`, r = n.get(a) ?? { authorType: s.author_type, authorId: s.author_id, items: [] };
    r.items.push({ id: s.id, content: s.content, bg: s.bg, seen: !!s.seen, createdAt: s.created_at, expiresAt: s.created_at + A * 36e5 }), n.set(a, r);
  }
  const moments = globalThis.WarmthMomentsStories?.publicItems(t) || [];
  if (moments.length) {
    const own = n.get("user:user") || { authorType: "user", authorId: "user", items: [] };
    own.items = own.items.concat(moments).sort((a, b) => a.createdAt - b.createdAt);
    n.set("user:user", own);
  }
  return [...n.values()].sort((s, a) => +(a.authorType === "user") - +(s.authorType === "user") || Number(s.items.every((r) => r.seen)) - Number(a.items.every((r) => r.seen)) || a.items[a.items.length - 1].createdAt - s.items[s.items.length - 1].createdAt);
}

function EUA(e, A, t) {
  const i = A.trim().slice(0, e.data.angel.limits.story);
  if (!i) return null;
  const n = Ze("st_");
  return e.db.run("INSERT INTO angel_stories(id, author_type, author_id, content, bg, seen, created_at) VALUES(?, 'user', 'user', ?, ?, 1, ?)", n, i, t && /^#[0-9a-fA-F]{6}$/.test(t) ? t : null, e.now().getTime()), n;
}

function QUA(e, A) {
  for (const t of A.slice(0, 50)) e.db.run("UPDATE angel_stories SET seen = 1 WHERE id = ?", t);
}

function Lq(e, A, t, i) {
  const n = e.data.angel.stories;
  return (e.db.get("SELECT COUNT(*) n FROM angel_stories WHERE author_id = ? AND created_at > ?", t, e.now().getTime() - n.hours * 36e5)?.n ?? 0) >= n.perAuthorMax ? false : (e.db.run("INSERT INTO angel_stories(id, author_type, author_id, content, bg, created_at) VALUES(?,?,?,?,?,?)", Ze("st_"), A, t, i.slice(0, e.data.angel.limits.story), xn(e, e.data.angel.palettes)[0], e.now().getTime()), true);
}

function $nA(e) {
  return e.db.all("SELECT peer, content, sender, MAX(created_at) created_at FROM angel_dm GROUP BY peer ORDER BY created_at DESC").map((t) => ({ peer: t.peer, last: t.content, fromMe: t.sender === "user", at: t.created_at, unread: e.db.get("SELECT COUNT(*) n FROM angel_dm WHERE peer = ? AND sender = 'peer' AND read = 0", t.peer)?.n ?? 0 }));
}

function _x(e, A) {
  return e.db.run("UPDATE angel_dm SET read = 1 WHERE peer = ? AND sender = 'peer'", A), e.db.all("SELECT id, sender, content, created_at FROM angel_dm WHERE peer = ? ORDER BY created_at DESC LIMIT 80", A).reverse().map((t) => ({ id: t.id, fromMe: t.sender === "user", content: t.content, at: t.created_at }));
}

async function dUA(e, A, t) {
  const i = Bs(e, A);
  if (!i) return { ok: false, error: zA(e.db, A) ? "TA 的私訊在聊天室" : "找不到這個人" };
  const n = t.trim().slice(0, e.data.angel.limits.dm);
  if (!n) return { ok: false, error: "空的訊息" };
  if (e.db.run("INSERT INTO angel_dm(id, peer, sender, content, read, created_at) VALUES(?,?,?,?,1,?)", Ze("dm_"), A, "user", n, e.now().getTime()), !np(e)) return { ok: true };
  let s = "";
  const a = e.llm.get();
  if (a.name !== "mock") {
    const r = _x(e, A).slice(-10).map((g) => `${g.fromMe ? "對方" : "你"}：${g.content}`).join(`
`);
    try {
      s = (await a.stream({ purpose: "chat", maxTokens: 200, system: `你是社群平台 ANGEL.NET 上的居民「${i.name}」。個性與說話方式：${i.style}。興趣：${i.interests.join("、") || "沒特別說"}。現在在私訊裡和一位網友聊天，像真人一樣自然、口語、簡短（一到三句，最多 60 字），可以用表情符號。不要提到你是 AI。${oi(e, "對方")}只輸出你的回覆。`, messages: [{ role: "user", content: `私訊紀錄：
${r}

請回覆最後一句。` }], mock: { kind: "netizen" } })).trim();
    } catch {
      s = "";
    }
  }
  return s || (s = xn(e, e.data.angel.templates.dmReplies)), e.db.run("INSERT INTO angel_dm(id, peer, sender, content, read, created_at) VALUES(?,?,?,?,1,?)", Ze("dm_"), A, "peer", s.slice(0, 300), e.now().getTime() + 1), { ok: true };
}

function AsA(e) {
  const A = e.data.angel.clubs.map((t) => t.id);
  for (const t of e.db.all("SELECT id FROM angel_clubs WHERE builtin = 1")) A.includes(t.id) || (e.db.run("DELETE FROM angel_clubs WHERE id = ?", t.id), e.db.run("DELETE FROM angel_club_msgs WHERE club_id = ?", t.id), e.db.run("UPDATE posts SET club_id = NULL WHERE club_id = ?", t.id));
  for (const t of e.data.angel.clubs) e.db.get("SELECT id FROM angel_clubs WHERE id = ?", t.id) || e.db.run("INSERT INTO angel_clubs(id, data, joined, builtin, created_at) VALUES(?,?,0,1,?)", t.id, JSON.stringify({ name: t.name, desc: t.desc, emoji: t.emoji, color: t.color, members: t.members, tags: t.tags }), e.now().getTime());
}

function mg(e) {
  // moved（K4b）：這個舊版社團已經搬到新版的哪個社團（yw-angel.js 的 v1Map；新版還沒載入就是 null）。舊版社團本身照舊
  let mv = {};
  try { mv = globalThis.YWAngel?.v1Map?.(e.db) ?? {}; } catch { mv = {}; }
  return AsA(e), e.db.all("SELECT * FROM angel_clubs ORDER BY joined DESC, created_at").map((A) => {
    const t = st(A.data, { name: "", desc: "", emoji: "✨", color: "#B9A6FF", members: [] }), l = e.db.get("SELECT author_type, content FROM angel_club_msgs WHERE club_id = ? ORDER BY created_at DESC LIMIT 1", A.id), i = l?.content ?? null;
    // residents：還在的虛構居民（刪掉的居民不算進人數）；lastSample：最後一句是以前沒有模型時補上的範本句（清單預覽標「範例」）
    return { id: A.id, ...t, tags: t.tags ?? [], joined: !!A.joined, builtin: !!A.builtin, memberCount: t.members.length + (A.joined ? 1 : 0), posts: e.db.get("SELECT COUNT(*) n FROM posts WHERE club_id = ?", A.id)?.n ?? 0, last: i, lastSample: !!l && l.author_type === "netizen" && e.data.angel.templates.clubChat.includes(l.content), residents: t.members.filter((n) => Bs(e, n)), moved: mv[A.id] ?? null, more: mv[A.id] ? Math.max(0, (e.db.get("SELECT COUNT(*) n FROM angel_club_msgs WHERE club_id = ?", A.id)?.n ?? 0) - mv[A.id].msgs) : 0 };
  });
}

function Nq(e, A) {
  const t = mg(e).find((n) => n.id === A);
  if (!t) return null;
  // 成員（虛構居民）說的每一句都標來源：以前沒有模型時補上的範本句（templates.clubChat）標「範例」，其他是模型寫的，標「AI 生成」。
  // reply：成員現在說不了話的原因（沒有就是 null），畫面在送出前就照實說
  const tpl = new Set(e.data.angel.templates.clubChat), i = e.db.all("SELECT * FROM angel_club_msgs WHERE club_id = ? ORDER BY created_at DESC LIMIT 60", A).reverse().map((n) => ({ id: n.id, authorType: n.author_type, authorId: n.author_id, content: n.content, at: n.created_at, ...n.author_type === "netizen" ? { src: tpl.has(n.content) ? "sample" : "ai" } : {} }));
  return { club: t, posts: hb(e, { clubId: A, limit: 30 }), chat: i, reply: ywClubHold(e, A) };
}

function hUA(e, A) {
  const t = qnA(A, e.data.angel.limits, Ro(e), xn(e, e.data.angel.palettes)[0]);
  if (!t) return null;
  const i = Ze("club_");
  return e.db.run("INSERT INTO angel_clubs(id, data, joined, builtin, created_at) VALUES(?,?,1,0,?)", i, JSON.stringify({ ...t, tags: [] }), e.now().getTime()), i;
}

function fUA(e, A, t) {
  const i = e.db.get("SELECT data, builtin FROM angel_clubs WHERE id = ?", A);
  if (!i || i.builtin) return false;
  const n = st(i.data, {}), s = qnA({ ...n, members: t }, e.data.angel.limits, Ro(e), String(n.color ?? "#B9A6FF"));
  return s ? (e.db.run("UPDATE angel_clubs SET data = ? WHERE id = ?", JSON.stringify({ ...n, members: s.members }), A), true) : false;
}

function kq(e, A, t) {
  return AsA(e), e.db.get("SELECT id FROM angel_clubs WHERE id = ?", A) ? (e.db.run("UPDATE angel_clubs SET joined = ? WHERE id = ?", t ? 1 : 0, A), true) : false;
}

// 舊版社團的成員說不了話時，給畫面的真正原因（2026-12-17）。why：model＝沒設定 AI 模型、sim＝關了「啟用居民自動回覆」、
// members＝社團沒有成員、error＝模型這次失敗、empty＝模型回了空的、format＝模型的回覆格式不對。act：ai＝附「設定 AI 模型」、settings＝附「打開設定」
function ywClubNote(why, said = "", fix = false) {
  const text = { model: "還沒有設定 AI 模型。成員只說模型真的寫出來的話，不會用範本句代替。", sim: "你在設定關閉了「啟用居民自動回覆」。", members: "這個社團目前沒有成員。", error: `${said ? said + (/[。！？]$/.test(said) ? "" : "。") : "模型這次沒有回覆。"}成員的話沒有寫進群聊。`, empty: "模型沒有寫出回覆，這次沒有寫進群聊。再說一句試試。", format: "模型的回覆格式不對，這次沒有寫進群聊。再說一句試試。" }[why];
  return text ? { why, text, act: why === "model" || why === "error" && fix ? "ai" : why === "sim" ? "settings" : "" } : null;
}

// 成員現在能不能接話：能就回 null，不能就回原因（社團頁一打開就顯示，不用等送出才知道）
function ywClubHold(e, A) {
  const r = e.llm.get();
  return !np(e) ? ywClubNote("sim") : !r || r.name === "mock" ? ywClubNote("model") : R1(e, A).some((n) => Bs(e, n)) ? null : ywClubNote("members");
}

// 舊版社團群聊：成員是虛構居民，只把模型真的寫出來的句子寫進群聊。沒有模型、模型失敗或回覆格式不對時一句都不寫，
// 回傳 { n: 寫了幾句, note: 原因 }（以前會拿 templates.clubChat 的範本句冒充成員發言）
async function esA(e, A, t) {
  const i = R1(e, A).filter((I) => Bs(e, I));
  if (!i.length) return { n: 0, note: ywClubNote("members") };
  const r = e.llm.get();
  if (!r || r.name === "mock") return { n: 0, note: ywClubNote("model") };
  const n = [...i].sort(() => e.rand() - 0.5).slice(0, Math.min(i.length, 1 + Math.floor(e.rand() * 3))), s = mg(e).find((I) => I.id === A), a = [];
  const I = e.db.all("SELECT author_type, author_id, content FROM angel_club_msgs WHERE club_id = ? ORDER BY created_at DESC LIMIT 8", A).reverse().map((B) => `${B.author_type === "user" ? lm(e).name : Bs(e, B.author_id)?.name ?? "某人"}：${B.content}`).join(`
`), C = n.map((B) => `- ${Bs(e, B).name}：${Bs(e, B).style}`).join(`
`);
  let out = "";
  try {
    out = String(await r.stream({ purpose: "task", tag: "angel", maxTokens: 400, system: `你在寫社群平台 ANGEL.NET 的社團「${s?.name}」（${s?.desc}）群聊。每位成員照自己的個性說一句口語短句（最多 30 字）。${oi(e, "使用者")}格式：每行「【名字】內容」，不要其他文字。`, messages: [{ role: "user", content: `成員：
${C}

最近的聊天：
${I || "（還沒有）"}

${t ? `有人剛說：「${t}」，大家接話。` : "大家自然地開個話題。"}` }], mock: { kind: "group" } }) ?? "");
  } catch (x) {
    const k = ywErrOf(x);
    return { n: 0, note: ywClubNote("error", k.kind === "unknown" ? "" : [k.title, k.hint].filter(Boolean).join("。"), k.acts.includes("settings")) };
  }
  for (const c of out.split(`
`)) {
    const E = c.match(/^【(.+?)】(.+)$/), d = E && n.find((f) => Bs(e, f)?.name === E[1].trim());
    d && E && a.push({ id: d, text: E[2].trim().slice(0, e.data.angel.limits.clubMsg) });
  }
  if (!a.length) return { n: 0, note: ywClubNote(out.trim() ? "format" : "empty") };
  let g = e.now().getTime();
  for (const I of a) e.db.run("INSERT INTO angel_club_msgs(id, club_id, author_type, author_id, content, created_at) VALUES(?,?,?,?,?,?)", Ze("cmsg_"), A, "netizen", I.id, I.text, ++g);
  return e.bus.publish({ type: "refresh", scope: "angel-club" }), { n: a.length, note: null };
}

// 你在舊版社團說話：先存你的話，成員再用模型接話；接不了話時 note 帶回原因（不寫範本句）
async function mUA(e, A, t) {
  const i = t.trim().slice(0, e.data.angel.limits.clubMsg);
  if (!i) return { ok: false, error: "空的訊息" };
  if (!e.db.get("SELECT id FROM angel_clubs WHERE id = ? AND joined = 1", A)) return { ok: false, error: "先加入社團才能聊天" };
  e.db.run("INSERT INTO angel_club_msgs(id, club_id, author_type, author_id, content, created_at) VALUES(?,?,?,?,?,?)", Ze("cmsg_"), A, "user", "user", i, e.now().getTime());
  return { ok: true, note: np(e) ? (await esA(e, A, i)).note : ywClubNote("sim") };
}

function tsA(e) {
  const A = e.db.all("SELECT * FROM angel_notes ORDER BY created_at DESC LIMIT 100").map((t) => ({ id: t.id, kind: t.kind, title: t.title, body: t.body, ref: t.ref, read: !!t.read, at: t.created_at }));
  return { items: A, unread: A.filter((t) => !t.read).length };
}

function pUA(e) {
  e.db.run("UPDATE angel_notes SET read = 1 WHERE read = 0");
}

function Im(e) {
  const A = e.data.angel.auto, t = e.db.getSetting(oM, {});
  return { on: !!t.on, interval: A.intervals.includes(Number(t.interval)) ? Number(t.interval) : A.defaultInterval, intervals: A.intervals, hourCap: A.hourCap, sim: np(e) };
}

function wUA(e, A) {
  const t = Im(e), i = e.data.angel.auto.intervals.includes(Number(A.interval)) ? Number(A.interval) : t.interval;
  return e.db.setSetting(oM, { on: typeof A.on == "boolean" ? A.on : t.on, interval: i }), typeof A.sim == "boolean" && e.db.setSetting("angel:sim", A.sim), Im(e);
}

function cm(e) {
  return { day: e.db.getSetting(vY, 1), log: e.db.getSetting(RY, []) };
}

function isA(e, A) {
  const t = cm(e).day + 1;
  return e.db.setSetting(vY, t), e.db.setSetting(RY, [{ day: t, time: e.now().getTime(), text: A }, ...cm(e).log].slice(0, e.data.angel.world.logMax)), t;
}

async function vq(e, A, t) {
  const i = e.data.angel, n = Ro(e), s = t?.id ?? xn(e, n), a = Bs(e, s);
  if (!a) return null;
  const r = t?.category ?? xn(e, i.categories).id;
  let g = t?.text ?? "";
  const I = e.llm.get();
  if (!g && !A && I.name !== "mock") {
    const f = i.categories.find((m) => m.id === r)?.label ?? "日常";
    try {
      g = (await I.stream({ purpose: "task", maxTokens: 200, system: `你是社群平台 ANGEL.NET 上的居民「${a.name}」。個性：${a.style}。興趣：${a.interests.join("、") || "沒特別說"}。寫一則「${f}」類的短貼文（一到兩句、最多 70 字），像真人隨手發的，可以帶一個 #話題標籤 和表情符號。不要提到你是 AI。${oi(e, "使用者")}只輸出貼文內容。`, messages: [{ role: "user", content: "發一則新貼文。" }], mock: { kind: "post", name: a.name } })).trim();
    } catch {
      g = "";
    }
  }
  g || (g = xn(e, i.templates.posts[r] ?? i.templates.posts.daily));
  const C = mg(e).filter((f) => f.members.includes(s)), B = C.length && e.rand() < 0.3 ? xn(e, C).id : null, c = Ze("p_"), E = r === "create" && e.rand() < 0.3 ? "angel" : r === "life" && /甜點|咖啡|茶|餅乾|點心/.test(g) && e.rand() < 0.5 ? "cafe" : null;
  e.db.run("INSERT INTO posts(id, author_type, author_id, content, category, club_id, art, created_at) VALUES(?, 'netizen', ?, ?, ?, ?, ?, ?)", c, s, g.slice(0, 500), r, B, E, e.now().getTime());
  const d = Ro(e).filter((f) => f !== s).sort(() => e.rand() - 0.5).slice(0, 1 + Math.floor(e.rand() * 8));
  return uu(e).length && e.rand() < 0.1 && d.push("user"), e.db.run("UPDATE posts SET likes = ? WHERE id = ?", JSON.stringify(d), c), e.bus.publish({ type: "feed", postId: c }), c;
}

async function nsA(e, A, t) {
  const i = e.data.angel;
  if (A === "post") {
    const r = await vq(e, t);
    if (!r) return null;
    const g = e.db.get("SELECT author_id FROM posts WHERE id = ?", r);
    return { kind: A, text: `${Bs(e, g.author_id)?.name} 發了新貼文` };
  }
  if (A === "comment") {
    const r = e.db.all("SELECT id, author_type, author_id FROM posts WHERE created_at > ? AND author_type != 'user' ORDER BY created_at DESC LIMIT 20", e.now().getTime() - 1728e5);
    if (!r.length) return null;
    const g = xn(e, r), I = xn(e, Ro(e).filter((c) => c !== g.author_id)), C = e.db.all("SELECT id, author_id FROM comments WHERE post_id = ? AND author_type = 'netizen' AND author_id != ?", g.id, I), B = C.length && e.rand() < 0.4 ? xn(e, C).id : null;
    if (t || e.llm.get().name === "mock") {
      const c = i.templates.comments.generic;
      e.db.run("INSERT INTO comments(id, post_id, author_type, author_id, content, reply_to, created_at) VALUES(?,?,?,?,?,?,?)", Ze("cm_"), g.id, "netizen", I, xn(e, c), B, e.now().getTime()), e.bus.publish({ type: "feed", postId: g.id });
    } else await U1(e, g.id, I, B);
    return { kind: A, text: `${Bs(e, I)?.name} ${B ? "接了別人的話" : "留了言"}` };
  }
  if (A === "club") {
    // 補發（t＝catch-up）不呼叫模型，社團群聊又只寫模型真的寫出來的句子，所以補發時直接略過（以前補發會寫範本句冒充成員）
    if (t) return null;
    const r = mg(e).filter((C) => C.members.length >= 1);
    if (!r.length) return null;
    const g = xn(e, r), I = (await esA(e, g.id, null)).n;
    return I ? (g.joined && NE(e, "club", `「${g.name}」有新的群聊`, `${I} 則新訊息`, g.id), { kind: A, text: `「${g.name}」聊起來了` }) : null;
  }
  if (A === "story") {
    const r = En(e.db).filter((I) => I.kind !== "memorial");
    if (r.length && e.rand() < 0.35) {
      const I = xn(e, r), C = await Cc(e, I.id).catch(() => null);
      if (C && Lq(e, "character", I.id, `${C}`)) return { kind: A, text: `${I.name} 更新了限時動態` };
    }
    const g = xn(e, Ro(e));
    return Lq(e, "netizen", g, xn(e, i.templates.stories)) ? { kind: A, text: `${Bs(e, g)?.name} 更新了限時動態` } : null;
  }
  if (A === "event") {
    // 世界事件只用範本句，所以不挑會寫「某個社團辦了活動」的事件（例如 meetup）：社團成員沒有真的做那件事，不能用範本冒充（2026-12-17）
    const ev = i.events.filter((x) => !/\{club\}/.test(JSON.stringify(x)));
    if (!ev.length) return null;
    const r = xn(e, ev), g = mg(e), I = { club: g.length ? xn(e, g).name : "社團" }, C = Ro(e).sort(() => e.rand() - 0.5), B = r.lines.slice(0, 1 + Math.floor(e.rand() * r.lines.length));
    for (let c = 0; c < B.length; c++) await vq(e, true, { id: C[c % C.length], text: Vh(B[c], I), category: r.cat });
    return NE(e, "world", Vh(r.title, I), Vh(r.body, I), `#${r.tag}`), { kind: A, text: Vh(r.title, I) };
  }
  const n = Ro(e).filter((r) => !uc(e).includes(r));
  if (!n.length) return null;
  const s = xn(e, n);
  e.db.setSetting(MQ, [...uc(e), s]);
  const a = Bs(e, s);
  return NE(e, "follow", `${a.name} 追蹤了你`, "去看看 TA 的主頁吧", s), { kind: A, text: `${a.name} 追蹤了你` };
}

function ssA(e, cheap = false) {
  const A = ["post", "story", "event", "follow"], r = e.llm.get();
  // 社團群聊只在有 AI 模型、而且不是補發（cheap）時排進世界回合：成員只說模型寫出來的話，排了也只會空轉一回合
  return e.db.get("SELECT id FROM posts WHERE author_type != 'user' AND created_at > ?", e.now().getTime() - 2 * 864e5) && A.push("comment"), !cheap && r && r.name !== "mock" && mg(e).some((t) => t.members.length) && A.push("club"), A;
}

async function DUA(e, A = {}) {
  const t = Im(e);
  if (!t.on && !A.force) return { ran: false };
  const i = e.now().getTime(), n = e.db.getSetting(gm, null);
  if (!zGA(n, i, A.force ? 0 : t.interval, t.hourCap)) return { ran: false };
  e.db.setSetting(gm, VnA(n, i));
  const s = PnA(e.data.angel.auto.weights, ssA(e, !!A.cheap), e.rand());
  if (!s) return { ran: false };
  const a = await nsA(e, s, !!A.cheap).catch((g) => (console.error("[angel]", g), null));
  if (!a) return { ran: false };
  const r = isA(e, a.text);
  return (a.kind === "post" || a.kind === "comment" || a.kind === "story") && NE(e, "world", `世界回合 ${r}`, a.text, null), { ran: true, event: a };
}

async function bUA(e) {
  const A = Im(e);
  if (!A.on) return 0;
  const t = e.db.getSetting(gm, null), i = XGA(t?.last ?? null, e.now().getTime(), A.interval, e.data.angel.auto.catchUpMax);
  let n = 0;
  for (let s = 0; s < i; s++) {
    const a = PnA(e.data.angel.auto.weights, ssA(e, true), e.rand()), r = a ? await nsA(e, a, true).catch(() => null) : null;
    r && (isA(e, r.text), n++);
  }
  return i && e.db.setSetting(gm, VnA(t, e.now().getTime())), n;
}

function SUA(e) {
  const A = e.db.all("SELECT * FROM posts WHERE author_type IN ('user','netizen')"), t = new Set(A.map((i) => String(i.id)));
  return { app: "ANGEL.NET", version: 1, exportedAt: e.now().getTime(), me: e.db.getSetting(gp, {}), follows: uu(e), fans: uc(e), auto: e.db.getSetting(oM, {}), people: e.db.all("SELECT * FROM angel_people"), avatars: e.db.all("SELECT * FROM angel_avatars"), clubs: e.db.all("SELECT * FROM angel_clubs"), clubMsgs: e.db.all("SELECT * FROM angel_club_msgs"), stories: e.db.all("SELECT * FROM angel_stories"), dms: e.db.all("SELECT * FROM angel_dm"), notes: e.db.all("SELECT * FROM angel_notes"), posts: A, comments: e.db.all("SELECT * FROM comments").filter((i) => t.has(String(i.post_id))) };
}

function clearAngelPostThreads(db, includeUser) {
  const authors = includeUser ? "author_type IN ('netizen','user')" : "author_type = 'netizen'";
  db.run(`DELETE FROM comments WHERE post_id IN (SELECT id FROM posts WHERE ${authors})`);
  db.run(`DELETE FROM posts WHERE ${authors}`);
}

function LUA(e, backup, mode = "merge") {
  try {
    validateAngelBackup(backup);
    if (mode !== "merge" && mode !== "replace") throw new Error("未知的匯入方式");
    const merge = mode === "merge", counts = {}, db = e.db;
    const protectedIds = globalThis.YWMomentsFeed?.hiddenIds() || new Set();
    for (const row of db.all("SELECT key FROM settings WHERE key GLOB 'moments:unlisted:*'")) protectedIds.add(row.key.slice("moments:unlisted:".length));
    let kept = 0;
    db.tx(() => {
      if (!merge) {
        clearAngelPostThreads(db, true);
        for (const table of Object.values(angelBackupTables)) if (table.startsWith("angel_")) db.run(`DELETE FROM ${table}`);
      }
      for (const [section, table] of Object.entries(angelBackupTables)) {
        const key = table === "posts" ? "id" : table === "comments" ? "post_id" : table === "angel_notes" ? "ref" : null;
        const rows = key ? backup[section].filter(row => !protectedIds.has(row[key])) : backup[section];
        counts[section] = writeAngelBackupTable(db, table, rows, merge);
        kept += backup[section].length - counts[section];
      }
      for (const [key, value] of [[gp, backup.me], [oM, backup.auto]]) {
        db.setSetting(key, merge ? { ...value, ...db.getSetting(key, {}) } : value);
      }
      for (const [key, value] of [[iQ, backup.follows], [MQ, backup.fans]]) {
        db.setSetting(key, merge ? [...new Set([...db.getSetting(key, []), ...value])] : value);
      }
    });
    e.bus.publish({ type: "feed", postId: "" });
    return { ok: true, counts, kept };
  } catch (error) { return { ok: false, error: error.message }; }
}

function asA(e, scope) {
  const db = e.db, all = scope === "all";
  db.tx(() => {
    clearAngelPostThreads(db, all);
    db.run(all ? "DELETE FROM angel_stories WHERE author_type IN ('netizen','user')" : "DELETE FROM angel_stories WHERE author_type = 'netizen'");
    for (const table of ["angel_club_msgs", "angel_dm", "angel_notes"]) db.run(`DELETE FROM ${table}`);
    db.setSetting(MQ, []);
    db.setSetting(gm, null);
    db.setSetting(vY, 1);
    db.setSetting(RY, []);
    if (all) {
      for (const table of ["angel_people", "angel_avatars", "angel_clubs"]) db.run(`DELETE FROM ${table}`);
      db.setSetting("angel:avseed", 0);
      db.setSetting(iQ, []);
      db.setSetting(gp, {});
      db.setSetting(oM, {});
      db.setSetting("angel:sim", true);
    }
  });
  e.bus.publish({ type: "feed", postId: "" });
}

async function NUA(e) {
  const A = await bUA(e);
  return { me: lm(e), people: bc(e), stories: XnA(e), categories: e.data.angel.categories, clubs: mg(e), unread: tsA(e).unread, dmUnread: $nA(e).reduce((t, i) => t + i.unread, 0), auto: Im(e), caught: A, world: { day: cm(e).day, log: cm(e).log.slice(0, 12) }, topics: znA(e).topics.slice(0, 5), trendFallback: e.data.angel.trendFallback, personalities: e.data.angel.personalities.map((t) => t.id), paletteNames: e.data.angel.paletteNames };
}

  const C = (c, E) => {
    for (const d of E) d.kind === "post" ? KS(A, c, { topic: d.topic }).catch(() => {
    }) : ki(A, c, d.note).catch(() => {
    });
  }, B = (c) => !!zA(A.db, c);

  return {
    get_home_id: (c) => c.json(gE(A, c.req.param("id"))),
    post_home_id_place: async (c) => {
    const E = await c.req.json(), d = c.req.param("id"), f = _AA(A, d, E.itemId, "user");
    return f ? (f.houseStatus === "placed" && qAA(A, d) && ki(A, d, `你們在一起布置小家，對方剛放了「${f.name}」${f.emoji}。用你的性格回應，可以提議下一樣要放什麼。`).catch(() => {
    }), c.json({ ...gE(A, d), houseStatus: f.houseStatus })) : c.json({ error: "沒有這樣東西" }, 400);
  },
    post_home_id_remove: async (c) => {
    const E = await c.req.json();
    return eDA(A, c.req.param("id"), E.itemId), c.json(gE(A, c.req.param("id")));
  },
    get_world: async (c) => c.json(await wiA(A)),
    post_world_visit: async (c) => {
    const E = await c.req.json(), d = await UNA(A, String(E.placeId ?? ""), E.withId ? String(E.withId) : null);
    return d ? c.json(d) : c.json({ error: "去不了這裡" }, 400);
  },
    post_world_answer: async (c) => {
    const E = await c.req.json(), d = await jNA(A, String(E.encounterId ?? ""), Number(E.option));
    return d ? c.json(d) : c.json({ error: "這段偶遇已經結束了" }, 400);
  },
    put_home_id_layout: async (c) => {
    const E = await c.req.json();
    return c.json({ layout: ADA(A, c.req.param("id"), E.layout) });
  },
    get_home_id_house: (c) => {
    const E = c.req.param("id");
    return B(E) ? c.json(nDA(A, E)) : c.json({ error: "not found" }, 404);
  },
    post_home_id_furniture: async (c) => {
    const E = c.req.param("id");
    if (!B(E)) return c.json({ error: "not found" }, 404);
    const d = await c.req.json().catch(() => ({})), f = rDA(A, E, d);
    return C(E, f.effects), c.json(f.result, f.status);
  },
    delete_home_id_furniture_key: (c) => {
    const E = c.req.param("id");
    if (!B(E)) return c.json({ error: "not found" }, 404);
    const d = lDA(A, E, c.req.param("key"));
    return c.json(d.result, d.status);
  },
    post_home_id_interact: async (c) => {
    const E = c.req.param("id");
    if (!B(E)) return c.json({ error: "not found" }, 404);
    const d = await c.req.json().catch(() => ({})), f = IDA(A, E, String(d.key ?? ""));
    return f.ok ? c.json(f.result) : c.json({ error: f.error }, 400);
  },
    post_home_id_wall: async (c) => {
    const E = c.req.param("id");
    if (!B(E)) return c.json({ error: "not found" }, 404);
    const d = await c.req.json().catch(() => ({})), f = CDA(A, E, String(d.memoryId ?? ""));
    return f.ok ? c.json(f.house) : c.json({ error: f.error }, 400);
  },
    delete_home_id_wall_memoryId: (c) => {
    const E = c.req.param("id");
    return B(E) ? c.json(uDA(A, E, c.req.param("memoryId"))) : c.json({ error: "not found" }, 404);
  },
    post_home_id_opinion_opinionId: async (c) => {
    const E = c.req.param("id");
    if (!B(E)) return c.json({ error: "not found" }, 404);
    const d = await c.req.json().catch(() => ({})), f = gDA(A, E, c.req.param("opinionId"), d.choice);
    return C(E, f.effects), c.json(f.result, f.status);
  },
    post_home_id_notes: async (c) => {
    const E = await c.req.json();
    return E.text?.trim() ? (qJ(A, c.req.param("id"), "user", E.text.trim()), c.json(gE(A, c.req.param("id")))) : c.json({ error: "空的紙條" }, 400);
  },
    get_pets: async (c) => (await ZZ(A), c.json(mLA(A))),
    post_pets_adopt: async (c) => {
    const E = await c.req.json().catch(() => ({})), d = fLA(A, { species: E.species, name: E.name });
    return d.ok ? c.json(d.pet) : c.json({ error: d.hint, reason: d.reason }, 400);
  },
    get_pets_id: (c) => {
    const E = lb(A, c.req.param("id"));
    return E ? c.json(E) : c.json({ error: "not found" }, 404);
  },
    post_pets_id_care: async (c) => {
    const E = await c.req.json().catch(() => ({}));
    if (typeof E.action != "string" || !ZUA.includes(E.action)) return c.json({ error: "不認得這個動作" }, 400);
    const d = pLA(A, c.req.param("id"), E.action, "user");
    return d ? c.json(d) : c.json({ error: "not found" }, 404);
  },
    post_pets_id_name: async (c) => {
    const E = await c.req.json().catch(() => ({})), d = wLA(A, c.req.param("id"), E.name);
    return d === "empty" ? c.json({ error: "請填名字" }, 400) : d ? c.json(d) : c.json({ error: "not found" }, 404);
  },
    post_pets_id_talk: async (c) => {
    const E = await c.req.json().catch(() => ({})), d = await rNA(A, c.req.param("id"), E.text);
    return d === null ? c.json({ error: "not found" }, 404) : d === "empty" ? c.json({ error: "請先說點什麼" }, 400) : c.json(d);
  },
    get_pets_id_diary: (c) => {
    const E = c.req.param("id");
    return lb(A, E) ? c.json({ entries: lNA(A, E) }) : c.json({ error: "not found" }, 404);
  },
    post_pets_id_photo_to_ta: async (c) => {
    const E = await c.req.json().catch(() => ({}));
    if (typeof E.characterId != "string" || !zA(A.db, E.characterId)) return c.json({ error: "not found" }, 404);
    const d = await cNA(A, c.req.param("id"), E.characterId);
    return d ? c.json(d) : c.json({ error: "not found" }, 404);
  },
    get_angel_home: async (c) => c.json(await NUA(A)),
    get_angel_posts: (c) => {
    const E = c.req.query(), d = ["all", "following", "saved", "mine"].includes(E.tab ?? "") ? E.tab : "all";
    return c.json(hb(A, { tab: d, category: E.category || null, clubId: E.club || null, author: E.author || null, tag: E.tag || null, q: E.q || null, before: E.before ? Number(E.before) : void 0, beforeId:E.beforeId }));
  },
    post_angel_posts_id_share: async (c) => {
    const E = await c.req.json().catch(() => ({ text: "" })), d = IUA(A, c.req.param("id"), String(E.text ?? ""));
    return d ? c.json({ id: d }) : c.json({ error: "找不到這篇貼文" }, 404);
  },
    put_angel_posts_id: async (c) => {
    const E = await c.req.json();
    return CUA(A, c.req.param("id"), String(E.text ?? "")) ? c.json({ ok: true }) : c.json({ error: "只能修改你自己的貼文" }, 400);
  },
    get_angel_avatars: (c) => c.json(xv(A)),
    post_angel_avatars: async (c) => {
    const E = await c.req.json();
    return c.json({ added: eUA(A, E.urls), avatars: xv(A) });
  },
    delete_angel_avatars_id: (c) => c.json({ ok: tUA(A, c.req.param("id")) }),
    post_angel_avatars_auto: (c) => c.json({ assigned: nUA(A), avatars: xv(A) }),
    put_angel_people_id_avatar: async (c) => {
    const E = await c.req.json(), d = iUA(A, c.req.param("id"), E.avatarId ?? null);
    return c.json(d, d.ok ? 200 : 400);
  },
    get_angel_world: (c) => c.json(cm(A)),
    post_angel_posts_id_save: (c) => {
    const E = cUA(A, c.req.param("id"));
    return E ? c.json(E) : c.json({ error: "找不到這篇貼文" }, 404);
  },
    get_angel_explore: (c) => c.json(znA(A)),
    get_angel_search: (c) => c.json(BUA(A, c.req.query("q") ?? "")),
    get_angel_people: (c) => c.json(bc(A)),
    get_angel_people_id: (c) => {
    const E = rM(A, c.req.param("id"));
    return E ? c.json({ person: E, posts: hb(A, { author: E.id, limit: 40 }), clubs: mg(A).filter((d) => d.members.includes(E.id)) }) : c.json({ error: "找不到這位居民" }, 404);
  },
    post_angel_people: async (c) => {
    const E = sUA(A, await c.req.json());
    return E ? c.json(E) : c.json({ error: "名字不能是空的" }, 400);
  },
    put_angel_people_id: async (c) => {
    const E = aUA(A, c.req.param("id"), await c.req.json());
    return E ? c.json(E) : c.json({ error: "只能修改你建立的居民" }, 400);
  },
    delete_angel_people_id: (c) => oUA(A, c.req.param("id")) ? c.json({ ok: true }) : c.json({ error: "只能刪除你建立的居民" }, 400),
    post_angel_people_id_follow: (c) => {
    const E = rUA(A, c.req.param("id"));
    return E ? c.json(E) : c.json({ error: "找不到這位居民" }, 404);
  },
    get_angel_me: (c) => c.json(lm(A)),
    put_angel_me: async (c) => {
    const E = gUA(A, await c.req.json());
    return E ? c.json(E) : c.json({ error: "暱稱不能是空的" }, 400);
  },
    get_angel_stories: (c) => c.json(XnA(A)),
    post_angel_stories: async (c) => {
    const E = await c.req.json(), d = EUA(A, String(E.text ?? ""), E.bg ?? null);
    return d ? c.json({ id: d }) : c.json({ error: "寫點什麼吧" }, 400);
  },
    post_angel_stories_seen: async (c) => {
    const E = await c.req.json();
    return QUA(A, Array.isArray(E.ids) ? E.ids.map(String) : []), c.json({ ok: true });
  },
    get_angel_dm: (c) => c.json($nA(A)),
    get_angel_dm_peer: (c) => c.json(_x(A, c.req.param("peer"))),
    post_angel_dm_peer: async (c) => {
    const E = await c.req.json(), d = await dUA(A, c.req.param("peer"), String(E.text ?? ""));
    return d.ok ? c.json(_x(A, c.req.param("peer"))) : c.json(d, 400);
  },
    get_angel_clubs: (c) => c.json(mg(A)),
    post_angel_clubs: async (c) => {
    const E = hUA(A, await c.req.json());
    return E ? c.json({ id: E }) : c.json({ error: "社團要有名字" }, 400);
  },
    get_angel_clubs_id: (c) => {
    const E = Nq(A, c.req.param("id"));
    return E ? c.json(E) : c.json({ error: "找不到這個社團" }, 404);
  },
    post_angel_clubs_id_join: (c) => kq(A, c.req.param("id"), true) ? c.json({ ok: true }) : c.json({ error: "找不到這個社團" }, 404),
    post_angel_clubs_id_leave: (c) => kq(A, c.req.param("id"), false) ? c.json({ ok: true }) : c.json({ error: "找不到這個社團" }, 404),
    put_angel_clubs_id_members: async (c) => {
    const E = await c.req.json();
    return fUA(A, c.req.param("id"), E.members) ? c.json({ ok: true }) : c.json({ error: "只能修改你建立的社團" }, 400);
  },
    post_angel_clubs_id_chat: async (c) => {
    const E = await c.req.json(), d = await mUA(A, c.req.param("id"), String(E.text ?? ""));
    // notice：這次成員為什麼沒接話（null＝有人回了）
    return d.ok ? c.json({ ...Nq(A, c.req.param("id")), notice: d.note ?? null }) : c.json(d, 400);
  },
    get_angel_notes: (c) => c.json(tsA(A)),
    post_angel_notes_read: (c) => (pUA(A), c.json({ ok: true })),
    put_angel_auto: async (c) => c.json(wUA(A, await c.req.json())),
    post_angel_tick: async (c) => {
    const E = await c.req.json().catch(() => ({ force: false }));
    return c.json(await DUA(A, { force: !!E.force }));
  },
    get_angel_export: (c) => c.json(SUA(A)),
    post_angel_import: async (c) => {
    const E = LUA(A, await c.req.json(), c.req.query("mode") ?? "merge");
    return c.json(E, E.ok ? 200 : 400);
  },
    post_angel_reset: async (c) => {
    const E = await c.req.json();
    const scope = E?.scope ?? "world";
    if (scope !== "world" && scope !== "all") return c.json({ error: "未知的重置範圍" }, 400);
    asA(A, scope);
    return c.json({ ok: true });
  },
  };
}
