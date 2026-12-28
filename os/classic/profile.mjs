// The shell retains the React instance, session and database.
export const inputs = "$Y Bp Ct Ea Ep Ft G8 Hi IaA Jn Lt M Mc Mr NQ NTA Ot Pv QS RE SaA Sc Sr TaA Ut Vl Vs Vv WC XY Xi Zo _A _aA ai b7 baA eT ee fs gT jB kTA laA mQ ma naA o oA oT pr qv rQ sy tT vE vQ vaA wr x8 zv";
export function create({$Y, Bp, Ct, Ea, Ep, Ft, G8, Hi, IaA, Jn, Lt, M, Mc, Mr, NQ, NTA, Ot, Pv, QS, RE, SaA, Sc, Sr, TaA, Ut, Vl, Vs, Vv, WC, XY, Xi, Zo, _A, _aA, ai, b7, baA, eT, ee, fs, gT, jB, kTA, laA, mQ, ma, naA, o, oA, oT, pr, qv, rQ, sy, tT, vE, vQ, vaA, wr, x8, zv}) {
const e8 = ee("BookMarked", [["path", { d: "M10 2v8l3-3 3 3V2", key: "sqw3rj" }], ["path", { d: "M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20", key: "k3hazp" }]]);
const iJA = ee("CloudMoon", [["path", { d: "M10.188 8.5A6 6 0 0 1 16 4a1 1 0 0 0 6 6 6 6 0 0 1-3 5.197", key: "erj67n" }], ["path", { d: "M13 16a3 3 0 1 1 0 6H7a5 5 0 1 1 4.9-6Z", key: "p44pc9" }]]);
const lJA = ee("Feather", [["path", { d: "M12.67 19a2 2 0 0 0 1.416-.588l6.154-6.172a6 6 0 0 0-8.49-8.49L5.586 9.914A2 2 0 0 0 5 11.328V18a1 1 0 0 0 1 1z", key: "18jl4k" }], ["path", { d: "M16 8 2 22", key: "vp34q" }], ["path", { d: "M17.5 15H9", key: "1oz8nu" }]]);
const IJA = ee("Flame", [["path", { d: "M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z", key: "96xj49" }]]);
const LJA = ee("MoonStar", [["path", { d: "M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9", key: "4ay0iu" }], ["path", { d: "M20 3v4", key: "1olli1" }], ["path", { d: "M22 5h-4", key: "1gvqau" }]]);
function xB({ locked: e, hint: A, peek: t = false, children: i }) {
  return e ? o.jsxs("div", { className: `lock-wrap${t ? " peek" : ""}`, title: A, onClickCapture: t ? void 0 : (n) => {
    n.preventDefault(), n.stopPropagation(), _A.toast({ title: "還沒解鎖", body: A });
  }, children: [i, o.jsx("span", { className: "lock-badge", "aria-hidden": "true", children: o.jsx(Hi, { size: 11 }) }), o.jsxs("span", { className: "lock-hint", children: [o.jsx(Hi, { size: 11, "aria-hidden": "true" }), o.jsx("span", { children: A })] })] }) : o.jsx(o.Fragment, { children: i });
}
function U8(e) {
  const A = rQ(e);
  return A < 0.2 ? "幾乎是空的" : A < 0.45 ? "不到一半" : A <= 0.55 ? "大約一半" : A <= 0.8 ? "過半" : "幾乎滿了";
}
function j8(e, A) {
  const t = 2 * Math.PI * e;
  return `${Ea(t * rQ(A))} ${Ea(t)}`;
}
function J8({ petal: e }) {
  const A = `emo-petal${kTA.has(e.key) ? " event" : ""}${e.sated ? " sated" : ""}`;
  return o.jsxs("li", { className: A, children: [o.jsx("span", { className: "v4-sr", children: `${e.label}：${e.band}${e.sated ? "，剛被安撫" : ""}` }), o.jsxs("span", { className: `top ${e.trend}`, "aria-hidden": "true", children: [e.band, NTA[e.trend] ?? ""] }), o.jsx("span", { className: "stalk", "aria-hidden": "true", children: o.jsx("i", { className: "leaf", style: { height: `${Math.round(rQ(e.level) * 100)}%` } }) }), o.jsx("span", { className: "name", "aria-hidden": "true", children: e.label })] });
}
function vTA({ security: e, confidence: A }) {
  const t = rQ(e), i = rQ(A);
  return o.jsxs("li", { className: "emo-heart", children: [o.jsx("span", { className: "top", "aria-hidden": "true" }), o.jsx("span", { className: "stalk", children: o.jsxs("svg", { viewBox: "0 0 60 60", role: "img", "aria-label": `中心兩圈：外圈是安全感，${U8(t)}；內圈是自信，${U8(i)}`, children: [o.jsx("circle", { className: "emo-ring track", cx: "30", cy: "30", r: Pv }), t > 0 && o.jsx("circle", { className: "emo-ring sec", cx: "30", cy: "30", r: Pv, strokeDasharray: j8(Pv, t), transform: "rotate(-90 30 30)" }), o.jsx("circle", { className: "emo-ring track", cx: "30", cy: "30", r: zv }), i > 0 && o.jsx("circle", { className: "emo-ring conf", cx: "30", cy: "30", r: zv, strokeDasharray: j8(zv, i), transform: "rotate(-90 30 30)" })] }) }), o.jsxs("span", { className: "legend", "aria-hidden": "true", children: [o.jsx("i", { className: "dot sec" }), "安全感"] }), o.jsxs("span", { className: "legend", "aria-hidden": "true", children: [o.jsx("i", { className: "dot conf" }), "自信"] })] });
}
function RTA(e) {
  if (e.length < 2) return "";
  let A = `M${Ea(e[0].x)},${Ea(e[0].y)}`;
  for (let i = 1; i < e.length - 1; i++) A += ` Q${Ea(e[i].x)},${Ea(e[i].y)} ${Ea((e[i].x + e[i + 1].x) / 2)},${Ea((e[i].y + e[i + 1].y) / 2)}`;
  const t = e[e.length - 1];
  return `${A} L${Ea(t.x)},${Ea(t.y)}`;
}
function FTA(e) {
  if (e.length === 1) return `只有一筆紀錄（${RE(e[0].at)}），線還畫不出來`;
  const A = e[0], t = e[e.length - 1];
  let i = A, n = A;
  for (const g of e) g.v > i.v && (i = g), g.v < n.v && (n = g);
  const s = `從 ${RE(A.at)} 到 ${RE(t.at)}`;
  if (i.v - n.v < Vv) return `${s}，線幾乎是平的`;
  const a = t.v - A.v, r = a > Vv ? "整體往上走" : a < -Vv ? "整體往下走" : "有起有落，頭尾差不多高";
  return `${s}，${r}；最高在 ${ma(i.at)} 左右，最低在 ${ma(n.at)} 左右`;
}
function xTA({ tide: e, name: A }) {
  const t = (e ?? []).filter((I) => I && Number.isFinite(I.at) && Number.isFinite(I.v)).sort((I, C) => I.at - C.at).slice(-48);
  if (t.length === 0) return o.jsxs("figure", { className: "emo-tide", children: [o.jsx("figcaption", { children: o.jsx("span", { children: "這一天的心情潮汐" }) }), o.jsx("p", { className: "emo-tide-empty small muted", children: "還沒有紀錄，過一陣子再來看。" })] });
  const i = t[t.length - 1].at, n = i - x8, s = t.filter((I) => I.at >= n).map((I) => {
    const C = rQ(I.v);
    return { at: I.at, v: C, x: sy + (I.at - n) / x8 * (qv - sy * 2), y: G8 + (1 - C) * (jB - G8 * 2) };
  }), a = RTA(s), r = s[0], g = s[s.length - 1];
  return o.jsxs("figure", { className: "emo-tide", children: [o.jsxs("figcaption", { children: [o.jsx("span", { children: "這一天的心情潮汐" }), o.jsx("span", { children: "線越高，心情越好" })] }), o.jsxs("svg", { viewBox: `0 0 ${qv} ${jB}`, role: "img", "aria-label": `${A}這一天的心情潮汐：${FTA(s)}。`, children: [o.jsx("line", { className: "mid", x1: sy, x2: qv - sy, y1: jB / 2, y2: jB / 2 }), a && o.jsx("path", { className: "area", d: `${a} L${Ea(g.x)},${jB - 1} L${Ea(r.x)},${jB - 1} Z` }), a && o.jsx("path", { className: "line", d: a }), o.jsx("circle", { className: "dot", cx: Ea(g.x), cy: Ea(g.y), r: "3.5" })] }), o.jsxs("div", { className: "emo-tide-axis", "aria-hidden": "true", children: [o.jsx("span", { children: RE(n) }), o.jsx("span", { children: s.length === 1 ? "才剛開始記錄" : RE(i) })] })] });
}
function GTA({ characterId: e, name: A = "TA", title: t = "TA 的心潮" }) {
  const i = baA(e);
  if (!i || !i.enabled) return null;
  const n = i.petals ?? [], s = Math.ceil(n.length / 2), a = n.filter((B) => B.sated), r = (i.lines ?? []).filter((B) => typeof B == "string" && B.trim()).map((B) => B.includes("「") ? B : B.replaceAll("對方", "你")), g = i.grudge ? r.find((B) => B.startsWith("還在氣")) : void 0, I = r.filter((B) => B !== g), C = i.grudge ? g ?? (i.grudge.cause ? `還在氣：為了「${i.grudge.cause}」` : "還在氣：有件事還沒過去") : null;
  return o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "section-title", children: t }), o.jsxs("div", { className: "card emo-card", children: [o.jsxs("div", { className: "emo-head", children: [o.jsxs("span", { className: "emo-now", children: [i.label, i.emoji ? ` ${i.emoji}` : ""] }), o.jsxs("span", { className: "emo-band", children: ["心情 ", o.jsx("b", { children: i.valenceBand })] }), o.jsxs("span", { className: "emo-band", children: ["身體 ", o.jsx("b", { children: i.arousalBand })] })] }), o.jsxs("ul", { className: "emo-flower", "aria-label": "心潮花：每根花瓣是一種心情，越高越滿", children: [n.slice(0, s).map((B) => o.jsx(J8, { petal: B }, B.key)), o.jsx(vTA, { security: i.security, confidence: i.confidence }), n.slice(s).map((B) => o.jsx(J8, { petal: B }, B.key))] }), a.length > 0 && o.jsxs("p", { className: "emo-sated", children: [o.jsx("i", { "aria-hidden": "true" }), "剛被安撫：", a.map((B) => B.label).join("、")] }), C && i.grudge && o.jsxs("div", { className: "emo-grudge", children: [o.jsx(IJA, { size: 15, "aria-hidden": "true" }), o.jsxs("span", { children: [C, !g && o.jsxs("span", { className: "when", children: ["（", Mr(i.grudge.since), "）"] })] })] }), I.length > 0 && o.jsx("div", { className: "emo-lines", children: I.map((B, c) => o.jsx("p", { children: B }, c)) }), o.jsx(xTA, { tide: i.tide, name: A })] })] });
}
const OaA = 1440 * 60 * 1e3, UTA = 12, jTA = 18;
function BT(e) {
  return Number.isFinite(e) ? Math.round(Math.min(100, Math.max(0, e))) : 0;
}
function aG(e) {
  const A = new Date(e);
  return `${A.getFullYear() === (/* @__PURE__ */ new Date()).getFullYear() ? "" : `${A.getFullYear()}/`}${A.getMonth() + 1}/${A.getDate()}`;
}
function JTA(e, A) {
  const t = new Date(e);
  t.setHours(0, 0, 0, 0);
  const i = new Date(A);
  return i.setHours(0, 0, 0, 0), Math.round((i.getTime() - t.getTime()) / OaA);
}
function YTA(e) {
  const A = BT(e);
  return A < 20 ? "精力快見底了" : A < 45 ? "精力剩不到一半" : A <= 55 ? "精力剩一半左右" : A <= 80 ? "精力還有一半多" : "精力很足";
}
function TTA(e, A) {
  const t = e - A;
  if (!(t > 0)) return "期限到了";
  const i = Math.floor(t / OaA);
  return i >= 1 ? `還有 ${i} 天` : "剩不到一天";
}
function HaA(e, A) {
  const t = JTA(e, A), i = new Date(e).getHours();
  return t <= 0 ? i < UTA ? "昨晚的夢" : "今天的夢" : t === 1 ? i >= jTA ? "昨晚的夢" : "昨天的夢" : "前幾天的夢";
}
function OTA(e) {
  return e.replace(/[（）()\s]/g, "") || "夢";
}
function WaA({ label: e, value: A, valueText: t }) {
  const i = BT(A);
  return o.jsx("div", { className: "inner-bar", role: "meter", "aria-label": e, "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": i, "aria-valuetext": t ?? `${i}%`, title: `${e}：${t ?? `${i}%`}`, children: o.jsx("i", { style: { width: `${i}%` } }) });
}
function HTA({ view: e, name: A }) {
  const t = e.now;
  if (!t) return o.jsxs("p", { className: "inner-empty", style: { marginTop: 14 }, children: ["還看不到", A, "現在在做什麼，過一會兒再來看。"] });
  const i = e.thoughts?.count ?? 0, n = e.preoccupation ?? (e.thoughts?.onMind ? "有件事一直掛在 TA 心上。" : null), s = YTA(t.energy);
  return o.jsxs("div", { className: `card inner-now${t.asleep ? " asleep" : ""}`, children: [o.jsxs("div", { className: "inner-now-top", children: [o.jsx("span", { className: "inner-now-emoji", "aria-hidden": "true", children: t.asleep ? "😴" : t.emoji || "🙂" }), o.jsxs("div", { className: "inner-now-txt", children: [o.jsx("div", { className: "inner-now-what", children: t.asleep ? `${A}睡著了` : `${A}正在${t.label}` }), o.jsx("div", { className: "inner-now-sub", children: t.asleep ? "現在是 TA 睡覺的時間。" : i > 0 ? `心裡轉著 ${i} 個念頭。` : "心裡很安靜。" })] })] }), o.jsxs("div", { className: "inner-energy", children: [o.jsx("span", { children: "精力" }), o.jsx(WaA, { label: "精力", value: t.energy, valueText: s }), o.jsx("span", { className: "word", "aria-hidden": "true", children: s })] }), n && o.jsxs("p", { className: "inner-mind", children: [o.jsx(iJA, { size: 15, "aria-hidden": "true" }), o.jsx("span", { children: n })] })] });
}
function _TA({ goal: e, now: A }) {
  const t = Math.max(1, Math.round(e.total)), i = Math.min(t, Math.max(0, Math.round(e.progress)));
  return o.jsxs("li", { className: "card inner-goal", children: [o.jsxs("div", { className: "inner-goal-top", children: [o.jsx("span", { className: "inner-goal-title", children: e.title }), o.jsx("span", { className: "inner-pill", children: e.type })] }), o.jsx("div", { className: "inner-bar", role: "progressbar", "aria-label": `「${e.title}」的進度`, "aria-valuemin": 0, "aria-valuemax": t, "aria-valuenow": i, "aria-valuetext": `做了 ${i} 次，要做 ${t} 次`, children: o.jsx("i", { style: { width: `${Math.round(i / t * 100)}%` } }) }), o.jsxs("div", { className: "inner-goal-meta", children: [o.jsxs("span", { children: ["做了 ", i, "／", t, " 次"] }), o.jsx("span", { title: `期限 ${aG(e.deadline)}`, children: TTA(e.deadline, A) })] })] });
}
function WTA({ dream: e, now: A }) {
  const t = OTA(e.label);
  return o.jsxs("section", { className: "inner-dream", "aria-label": `${HaA(e.at, A)}。這是夢，不是真的發生過的事。`, children: [o.jsx(LJA, { className: "inner-dream-deco", size: 56, strokeWidth: 1.25, "aria-hidden": "true" }), o.jsxs("div", { className: "inner-dream-head", children: [o.jsxs("span", { className: "inner-dream-tag", children: [o.jsx(laA, { size: 12, "aria-hidden": "true" }), t] }), o.jsx("span", { className: "when", children: e.depth === "light" ? "很淺、很碎的一個夢" : "睡得很沉時做的夢" })] }), o.jsxs("p", { className: "inner-dream-image", children: ["「", e.image, "」"] }), e.residue && o.jsxs("p", { className: "inner-dream-residue", children: ["醒來還留著：", e.residue] }), o.jsxs("p", { className: "inner-dream-foot", children: ["這只是夢，不是真的發生過的事。", e.mentioned ? "TA 跟你提過這個夢。" : "TA 還沒跟你提起。"] })] });
}
function KTA({ characterId: e, name: A }) {
  const t = Ct(), { view: i, failed: n, reload: s } = _aA(e), [a, r] = M.useState(null);
  if (n && !i) return o.jsxs("div", { className: "inner-state", role: "alert", children: [o.jsxs("div", { children: ["暫時看不到", A, "的生活。"] }), o.jsx("button", { className: "btn", onClick: s, children: "再試一次" })] });
  if (!i) return o.jsxs("div", { className: "inner-state", role: "status", children: ["正在看", A, "在做什麼…"] });
  if (!i.enabled) return o.jsxs("div", { className: "inner-state", children: [o.jsxs("div", { children: [A, "的情緒引擎是關著的，沒有自己的生活紀錄。", o.jsx("br", {}), "到「編輯角色」的「情緒」打開，這裡才會有內容。"] }), o.jsx("button", { className: "btn", onClick: () => t(`/character/${e}/edit`), children: "去編輯角色" })] });
  const g = Date.now(), I = i.now?.needs ?? [], C = i.interests ?? [], B = i.goals ?? [], c = i.artifacts ?? [], E = i.footprints ?? [];
  return o.jsxs("div", { className: "inner-life", children: [o.jsx(HTA, { view: i, name: A }), I.length > 0 && o.jsxs(o.Fragment, { children: [o.jsxs("h2", { className: "inner-h", children: ["TA 現在想做的事", o.jsx("span", { className: "hint", children: "條越長越想做" })] }), o.jsx("div", { className: "card", children: o.jsx("ul", { className: "inner-needs", children: I.map((d) => o.jsxs("li", { className: "inner-need", children: [o.jsx("span", { "aria-hidden": "true", children: d.name }), o.jsx(WaA, { label: d.name, value: d.value })] }, d.name)) }) })] }), o.jsx("h2", { className: "inner-h", children: "TA 的興趣" }), C.length === 0 ? o.jsxs("p", { className: "inner-empty", children: ["還看不出", A, "對什麼特別有興趣。"] }) : o.jsxs("div", { className: "card", children: [o.jsx("ul", { className: "inner-chips", children: C.map((d) => o.jsxs("li", { className: `inner-chip${d.loved ? " loved" : ""}`, title: `${d.name}：${BT(d.value)}`, children: [d.loved && o.jsx(wr, { size: 12, "aria-hidden": "true" }), d.name, d.loved && o.jsx("span", { className: "v4-sr", children: "（熱愛）" })] }, d.name)) }), C.some((d) => d.loved) && o.jsxs("p", { className: "inner-legend", children: [o.jsx(wr, { size: 11, "aria-hidden": "true" }), "是 TA 特別熱愛的"] })] }), o.jsx("h2", { className: "inner-h", children: "TA 的目標" }), B.length === 0 ? o.jsxs("p", { className: "inner-empty", children: [A, "目前沒有正在進行的目標。"] }) : o.jsx("ul", { className: "inner-goals", children: B.map((d) => o.jsx(_TA, { goal: d, now: g }, d.id)) }), o.jsx("h2", { className: "inner-h", children: "TA 留下的東西" }), c.length === 0 ? o.jsxs("p", { className: "inner-empty", children: [A, "還沒有留下東西。完成一個目標之後，TA 會寫一篇短文或筆記放在這裡。"] }) : o.jsx("ul", { className: "inner-arts", children: c.map((d) => o.jsx("li", { children: o.jsxs("button", { className: "inner-art", onClick: () => r(d), "aria-label": `${d.title || "沒有標題"}，${d.form || "作品"}，${aG(d.at)}，點開看全文`, children: [o.jsx("span", { className: "inner-art-ic", "aria-hidden": "true", children: d.form === "筆記" ? o.jsx(oT, { size: 17 }) : o.jsx(lJA, { size: 17 }) }), o.jsxs("span", { className: "inner-art-main", children: [o.jsx("span", { className: "inner-art-title", children: d.title || "沒有標題" }), o.jsxs("span", { className: "inner-art-meta", children: [d.form || "作品", "・", aG(d.at)] })] }), o.jsx(Ft, { size: 16, "aria-hidden": "true" })] }) }, d.id)) }), o.jsx("h2", { className: "inner-h", children: "今天的足跡" }), E.length === 0 ? o.jsxs("p", { className: "inner-empty", children: [A, "今天還沒有留下足跡。"] }) : o.jsx("div", { className: "card", children: o.jsx("ol", { className: "inner-steps", children: E.map((d, f) => o.jsxs("li", { className: "inner-step", children: [o.jsx("span", { className: "t", children: ma(d.at) }), o.jsx("span", { className: "x", children: d.text })] }, `${d.at}-${f}`)) }) }), o.jsxs("button", { className: "inner-more", onClick: () => t(`/footprints/${e}`), children: ["看之前的足跡", o.jsx(Ft, { size: 14, "aria-hidden": "true" })] }), i.dream && o.jsxs(o.Fragment, { children: [o.jsx("h2", { className: "inner-h", children: HaA(i.dream.at, g) }), o.jsx(WTA, { dream: i.dream, now: g })] }), i.awareness && o.jsxs(o.Fragment, { children: [o.jsx("h2", { className: "inner-h", children: "這週 TA 對自己的觀察" }), o.jsxs("blockquote", { className: "inner-aware", children: ["「", i.awareness, "」"] })] }), o.jsx(Ot, { open: !!a, onClose: () => r(null), title: "TA 留下的東西", children: a && o.jsxs(o.Fragment, { children: [o.jsxs("article", { className: "inner-paper", children: [o.jsx("h3", { children: a.title || "沒有標題" }), o.jsxs("div", { className: "date", children: [a.form || "作品", "・", new Date(a.at).toLocaleDateString("zh-TW", { year: "numeric", month: "long", day: "numeric" })] }), a.text.trim() ? o.jsx("p", { className: "body", children: a.text }) : o.jsxs("p", { className: "body pending", children: [A, "還在寫，晚一點再來看。"] })] }), o.jsx("button", { className: "btn block inner-sheet-close", onClick: () => r(null), children: "關閉" })] }) })] });
}
const T8 = 9, qTA = (e) => new Date(e).toLocaleDateString("zh-TW", { month: "numeric", day: "numeric" });
function VTA({ characterId: e, name: A, conversationId: t }) {
  const i = Ct(), [n, s] = M.useState(null), [a, r] = M.useState(false), [g, I] = M.useState(null);
  if (M.useEffect(() => {
    let c = true;
    s(null), oA.get(`/api/characters/${e}/photos`).then((d) => c && s(d)).catch(() => c && s([]));
    const E = _A.onEvent((d) => {
      d.type === "message_update" && d.message.kind === "action" && d.message.meta.action?.type === "photo" && d.message.meta.action.image && oA.get(`/api/characters/${e}/photos`).then((f) => c && s(f)).catch(() => {
      });
    });
    return () => {
      c = false, E();
    };
  }, [e]), !n?.length) return null;
  const C = a ? n : n.slice(0, T8), B = (c) => c.conversationId || t;
  return o.jsxs("section", { className: "aiph", "aria-label": `${A}傳的照片`, children: [o.jsxs("div", { className: "section-title", children: [A, "傳的照片", o.jsxs("span", { className: "aiph-count", children: [n.length, " 張"] })] }), o.jsx("ul", { className: "aiph-grid", children: C.map((c) => o.jsx("li", { children: o.jsx("button", { onClick: () => I(c), "aria-label": `看照片：${c.caption || qTA(c.createdAt)}`, children: o.jsx("img", { src: c.url, alt: "", loading: "lazy" }) }) }, c.id)) }), n.length > T8 && o.jsx("button", { className: "btn ghost sm aiph-more", onClick: () => r((c) => !c), "aria-expanded": a, children: a ? "收起來" : `看全部 ${n.length} 張` }), o.jsx(Ot, { open: !!g, onClose: () => I(null), title: `${A}傳的照片`, children: g && o.jsxs("figure", { className: "aiph-viewer", children: [o.jsx("img", { src: g.url, alt: g.caption || "照片" }), g.caption && o.jsx("figcaption", { children: g.caption }), o.jsx("div", { className: "small aiph-date", children: new Date(g.createdAt).toLocaleDateString("zh-TW", { year: "numeric", month: "long", day: "numeric" }) }), g.messageId && o.jsxs("button", { className: "btn block", onClick: () => i(`/chat/${B(g)}?m=${encodeURIComponent(g.messageId)}${g.messageAt ? `&at=${g.messageAt}` : ""}`), children: [o.jsx(Sr, { size: 16, "aria-hidden": true }), " 回到聊天裡那則"] })] }) })] });
}
const PTA = 10;
function ay(e, A) {
  return { locked: !(!e || !e.enabled || (e.unlocks?.[A]?.open ?? QS(A, e.stage, true))), hint: mQ(A, e?.track ?? "romance") };
}
function zTA(e) {
  const A = Math.round(e);
  return A > 0 ? `+${A}` : A < 0 ? `−${Math.abs(A)}` : "0";
}
function XTA({ rel: e, onAlbum: A }) {
  const t = Math.round(e.points), i = e.nextAt == null, n = i ? 100 : Math.round(Math.min(1, Math.max(0, (e.points - e.floor) / Math.max(1, (e.nextAt ?? 0) - e.floor))) * 100), s = !i && e.points >= (e.nextAt ?? 0), a = [...e.log ?? []].sort((I, C) => C.at - I.at).slice(0, PTA), r = /* @__PURE__ */ new Map();
  for (const [I, C] of Object.entries(e.unlocks ?? {})) {
    const B = r.get(C.stage) ?? { stageName: C.stageName, items: [] };
    B.items.push({ feature: I, open: C.open }), r.set(C.stage, B);
  }
  const g = [...r.entries()].sort((I, C) => I[0] - C[0]);
  return o.jsxs("div", { className: "card rel-card", children: [o.jsxs("div", { className: "rel-head", children: [o.jsx("span", { className: "rel-stage", children: e.stageName }), o.jsxs("button", { className: "rel-days", onClick: A, "aria-label": e.days > 0 ? `認識第 ${e.days} 天，打開回憶冊` : "還沒聊過天，打開回憶冊", children: [e.days > 0 ? `認識第 ${e.days} 天` : "還沒聊過天", o.jsx(Ft, { size: 14, "aria-hidden": "true" })] })] }), (e.stageNames ?? []).length > 0 && o.jsx("ol", { className: "rel-steps", "aria-label": "關係階段", children: e.stageNames.map((I, C) => o.jsx("li", { className: `rel-step${C < e.stage ? " done" : C === e.stage ? " now" : ""}`, "aria-current": C === e.stage ? "step" : void 0, children: I }, `${C}-${I}`)) }), o.jsx("div", { className: "rel-bar", role: "progressbar", "aria-label": i ? "親密度" : `往「${e.nextStageName ?? ""}」的進度`, "aria-valuemin": e.floor, "aria-valuemax": i ? Math.max(t, e.floor) : e.nextAt ?? 0, "aria-valuenow": i ? Math.max(t, e.floor) : Math.min(t, e.nextAt ?? t), children: o.jsx("i", { style: { width: `${n}%` } }) }), o.jsxs("div", { className: "rel-bar-meta", children: [o.jsxs("span", { children: ["親密度 ", t] }), o.jsx("span", { children: i ? "已經走到最深的階段" : s ? `分數到了，往「${e.nextStageName ?? ""}」還差一件事` : `到「${e.nextStageName ?? ""}」：${e.nextAt}` })] }), e.pendingEvent && o.jsxs("div", { className: "rel-event", children: [o.jsx("b", { children: e.pendingEvent.title }), e.pendingEvent.hint] }), a.length > 0 && o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "rel-sub", children: "最近的變化" }), o.jsx("ul", { className: "rel-log", children: a.map((I, C) => o.jsxs("li", { children: [o.jsx("span", { className: "why", children: I.reason }), o.jsx("span", { className: "when", children: Mr(I.at) }), o.jsx("span", { className: `delta ${I.delta < 0 ? "down" : "up"}`, children: zTA(I.delta) })] }, `${I.at}-${C}`)) })] }), g.length > 0 && o.jsxs("details", { className: "rel-unlocks", children: [o.jsxs("summary", { children: [o.jsx(Ft, { size: 14, "aria-hidden": "true" }), "各階段會解鎖什麼"] }), g.map(([I, C]) => o.jsxs("div", { className: "rel-unlock-row", children: [o.jsx("span", { className: "at", children: C.stageName }), o.jsx("span", { className: "what", children: C.items.map((B) => o.jsxs("span", { className: `rel-unlock${B.open ? " open" : ""}`, children: [B.open ? o.jsx(Sc, { size: 11, "aria-hidden": "true" }) : o.jsx(Hi, { size: 11, "aria-hidden": "true" }), b7[B.feature] ?? B.feature, o.jsx("span", { className: "v4-sr", children: B.open ? "（已解鎖）" : "（還沒解鎖）" })] }, B.feature)) })] }, I))] })] });
}
function $TA() {
  const { id: e = "" } = Zo(), A = Ct(), t = Lt((W) => W.boot), [i, n] = M.useState(null), [s, a] = M.useState(null), [r, g] = M.useState(null), [I, C] = M.useState(false), [B, c] = M.useState(false), [E, d] = M.useState(false), { rel: f } = SaA(e), [m, p] = Vl(), y = m.get("tab") === "life" ? "life" : "home", S = (W) => {
    const _ = new URLSearchParams(m);
    W === "life" ? _.set("tab", "life") : _.delete("tab"), p(_, { replace: true });
  };
  if (M.useEffect(() => {
    oA.get(`/api/characters/${e}/home`).then(n).catch(() => A("/")), oA.get(`/api/characters/${e}/note`).then(a).catch(() => {
    }), oA.get(`/api/characters/${e}/pet`).then((W) => g(W.pet)).catch(() => g(null));
  }, [e, A]), !i) return o.jsx("div", { className: "page no-tab" });
  const b = i.character, L = b.data, x = L.cover ?? "bg-dusk", J = /^(\/|https?:|data:)/.test(x), R = L.activeness ?? L.personality.clingy, Y = ay(f, "call"), O = ay(f, "diary"), P = ay(f, "schedule"), z = ay(f, "redpacket"), q = async () => {
    d(true), navigator.vibrate?.(30);
    try {
      const W = await oA.post(`/api/characters/${e}/poke`);
      _A.toast({ title: b.name, body: W.reply.map((_) => _.content).join(" ") || "……", url: `/chat/${i.conversationId}`, avatar: b.avatar });
    } catch (W) {
      _A.toast({ title: "戳不到 TA", body: W.message });
    }
    d(false);
  }, H = async () => {
    try {
      const W = await oA.post("/api/calls", { characterId: e });
      A(`/call/${W.call.id}`, { state: { line: W.line } });
    } catch (W) {
      _A.toast({ title: "電話沒有撥出去", body: W.message });
    }
  };
  return o.jsxs("div", { className: "page no-tab v4-home", children: [o.jsxs("div", { className: `cover ${J ? "" : x}`, style: J ? { backgroundImage: `url(${x})`, backgroundSize: "cover" } : void 0, children: [o.jsx("button", { className: "icon-btn back", "aria-label": "返回", onClick: () => A(-1), children: o.jsx(pr, { size: 24 }) }), o.jsx("button", { className: "icon-btn menu", "aria-label": "更多", onClick: () => c(true), children: o.jsx(eT, { size: 22 }) }), o.jsxs("div", { className: "who", children: [o.jsx(Xi, { ch: b, size: 78 }), o.jsxs("div", { style: { paddingBottom: 4 }, children: [o.jsxs("h1", { children: [b.name, " ", b.kind === "official" && o.jsx("span", { className: "tag", children: "官方" }), " ", b.kind === "memorial" && o.jsx("span", { className: "tag gray", children: "AI 重現" })] }), o.jsx("div", { className: "tl", children: L.tagline || L.relation })] })] })] }), o.jsxs("div", { className: "actions-row", children: [o.jsxs("button", { className: "action", onClick: () => A(`/chat/${i.conversationId}`), children: [o.jsx(Sr, { size: 22 }), "傳訊息"] }), o.jsx(xB, { ...Y, children: o.jsxs("button", { className: "action", onClick: H, children: [o.jsx(vE, { size: 22 }), "打電話"] }) }), o.jsxs("button", { className: "action", onClick: q, disabled: E, style: E ? { transform: "scale(0.96)" } : void 0, children: [o.jsx(Bp, { size: 22 }), "戳一戳"] })] }), o.jsxs("div", { className: "page-pad", children: [o.jsx("div", { className: "inner-tabs", children: o.jsx(fs, { value: y, onChange: S, options: [{ value: "home", label: "主頁" }, { value: "life", label: "TA 的生活" }] }) }), y === "life" && o.jsx(KTA, { characterId: e, name: b.name }), y === "home" && o.jsxs(o.Fragment, { children: [r && o.jsxs("div", { className: "pet-card", style: { marginTop: 6 }, "aria-label": `${b.name} 的寵物`, children: [o.jsxs("h3", { children: [b.name, " 的寵物"] }), o.jsxs("p", { className: "pet-muted", style: { margin: 0 }, children: [r.species.emoji, " ", r.name, "（", r.species.label, "）・", TaA(r)] })] }), o.jsxs("div", { className: "life-grid", style: { gridTemplateColumns: "repeat(3, 1fr)", marginTop: 6 }, children: [o.jsxs("button", { className: "action", onClick: () => A(`/home/${e}`), children: [o.jsx(Mc, { size: 20 }), "小家"] }), o.jsx(xB, { ...O, peek: true, children: o.jsxs("button", { className: "action", onClick: () => A(`/character/${e}/diary`), children: [o.jsx(WC, { size: 20 }), "日記"] }) }), o.jsxs("button", { className: "action", onClick: () => A(`/footprints/${e}`), children: [o.jsx(tT, { size: 20 }), "足跡"] })] }), o.jsx(GTA, { characterId: e, name: b.name, title: `${b.name} 的心潮` }), f?.enabled && o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "section-title", children: "你們的關係" }), o.jsx(XTA, { rel: f, onAlbum: () => A(`/character/${e}/memories?tab=album`) })] }), o.jsx("div", { className: "section-title", children: "今日貼貼" }), o.jsx("div", { className: "sticky-note", children: s ? s.note : "……" }), s?.os && o.jsxs("div", { className: `os ${I ? "" : "hidden"}`, onClick: () => C(true), children: [o.jsx("div", { className: "small muted", style: { marginBottom: 4 }, children: "昨日內心 OS" }), o.jsx("div", { className: "txt", children: s.os }), !I && o.jsx("div", { className: "reveal", children: "點一下偷看 TA 昨天在想什麼" })] }), o.jsx("div", { className: "section-title", children: "TA 的今天" }), P.locked ? o.jsx("div", { className: "list", children: o.jsx(xB, { ...P, children: o.jsx(Ut, { icon: o.jsx(XY, { size: 16 }), color: "#6f86c6", title: "今天的行程", desc: "TA 這一天幾點在做什麼" }) }) }) : o.jsx("div", { className: "card", children: o.jsx("div", { className: "timeline", children: i.schedule.map((W) => o.jsxs("div", { className: `tl-item ${i.current?.time === W.time ? "now" : ""}`, children: [o.jsx("span", { className: "t", children: W.time }), o.jsxs("span", { children: [W.activity, W.place ? o.jsxs("span", { className: "muted", children: ["・", W.place] }) : null] })] }, W.time + W.activity)) }) }), i.story.length > 0 && o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "section-title", children: "主線劇情・雨季來信" }), o.jsx("div", { className: "list", children: i.story.map((W) => o.jsx(Ut, { icon: W.status === "locked" ? o.jsx(Hi, { size: 15 }) : o.jsx(Jn, { size: 15 }), color: W.status === "locked" ? "var(--ink-3)" : W.status === "done" ? "var(--ok)" : "#b77ba8", title: W.title, desc: W.status === "locked" ? "完成前一章後解鎖" : W.summary, onClick: async () => {
    if (W.status === "locked") return;
    const _ = await oA.post(`/api/story/${W.id}/start`);
    await _A.refreshLists(), A(`/chat/${_.conversationId}`);
  } }, W.id)) })] }), i.relations.length > 0 && o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "section-title", children: "TA 認識的人" }), o.jsx("div", { className: "list", children: i.relations.map((W) => o.jsx(Ut, { icon: o.jsx(Xi, { ch: t.characters.find((_) => _.id === W.id), size: 28 }), color: "transparent", title: W.name, desc: W.description, onClick: () => A(`/character/${W.id}`) }, W.id)) })] }), o.jsx(VTA, { characterId: e, name: b.name, conversationId: i.conversationId }), o.jsx("div", { className: "section-title", children: "關於 TA" }), o.jsxs("div", { className: "list", children: [o.jsx(Ut, { icon: o.jsx(e8, { size: 16 }), color: "#7f9bd1", title: "TA 的動態", desc: "只看 TA 發的貼文，依日期排", onClick: () => A(`/feed?c=${e}`) }), o.jsx(Ut, { icon: o.jsx(e8, { size: 16 }), title: "事件簿", desc: `TA 記得的 ${i.memoryCount} 件事、你定的規則`, onClick: () => A(`/character/${e}/memories`) }), o.jsx(Ut, { icon: o.jsx(Jn, { size: 16 }), color: "#c39b62", title: "主動找你", desc: `${vaA(R)}${i.nextProactive ? `｜下次約 ${ma(i.nextProactive)}` : ""}`, onClick: () => A(`/character/${e}/edit#active`) }), o.jsx(xB, { ...z, children: o.jsx(Ut, { icon: o.jsx(Ep, { size: 16 }), color: "#d08b5b", title: "轉帳・紅包", desc: "到聊天的「＋ › 轉帳」給 TA 零用錢", onClick: () => A(`/chat/${i.conversationId}`) }) }), o.jsx(Ut, { icon: o.jsx(vE, { size: 16 }), color: "#5c6bc0", title: "TA 的手機", desc: "日程、備忘錄、搜尋紀錄、在聽的歌", onClick: () => A(`/c/${e}/phone`) }), o.jsx(xB, { ...P, children: o.jsx(Ut, { icon: o.jsx(naA, { size: 16 }), color: "#6f86c6", title: "桌面小組件", desc: "把 TA 的近況放到手機主畫面", onClick: () => A(`/widget/${e}`) }) })] }), o.jsx("p", { className: "small muted center", style: { marginTop: 18 }, children: L.persona ? L.persona.slice(0, 80) : "" })] })] }), o.jsx(Ot, { open: B, onClose: () => c(false), title: b.name, children: o.jsxs("div", { className: "list", children: [o.jsx(Ut, { icon: o.jsx(gT, { size: 16 }), title: "編輯角色", onClick: () => A(`/character/${e}/edit`) }), o.jsx(Ut, { icon: o.jsx(IaA, { size: 16 }), color: "#c39b62", title: b.pinned ? "取消置頂" : "設為主要陪伴", desc: "經期、喝水、養花等生活提醒會由主要陪伴的角色來關心你", onClick: async () => {
    await oA.put(`/api/characters/${e}`, { pinned: !b.pinned }), await _A.refreshLists(), n({ ...i, character: { ...b, pinned: !b.pinned } }), c(false);
  } }), o.jsx(xB, { ...Y, children: o.jsx(Ut, { icon: o.jsx(vE, { size: 16 }), color: "#7a9e7e", title: "現在打給我", desc: "讓 TA 主動來電一次", onClick: async () => {
    c(false);
    try {
      await oA.post(`/api/characters/${e}/call-me`);
    } catch (W) {
      _A.toast({ title: "TA 沒有打來", body: W.message });
    }
  } }) }), o.jsx(Ut, { icon: o.jsx(Vs, { size: 16 }), color: "var(--danger)", title: "刪除角色", desc: "聊天、記憶都會一起刪除", onClick: async () => {
    confirm(`確定要刪除 ${b.name}？這無法復原。`) && (await oA.del(`/api/characters/${e}`), await _A.refreshLists(), A("/", { replace: true }));
  } })] }) })] });
}
function u5A() {
  const e = Ct(), A = Lt((n) => n.boot?.characters ?? NQ), [t, i] = M.useState(null);
  return M.useEffect(() => {
    oA.get("/api/story").then(i);
  }, []), t ? o.jsxs("div", { className: "page no-tab", children: [o.jsx(ai, { title: "主線劇情" }), o.jsx("div", { className: "cover bg-rain", style: { height: 190 }, children: o.jsxs("div", { className: "who", style: { flexDirection: "column", alignItems: "flex-start", gap: 6 }, children: [o.jsx("h1", { children: t.title }), o.jsx("div", { className: "row", children: ["official_shenyan", "official_jiangyubai", "official_guwenzhou"].map((n) => o.jsx(Xi, { ch: A.find((s) => s.id === n), size: 34 }, n)) })] }) }), o.jsxs("div", { className: "page-pad", children: [o.jsx("p", { style: { color: "var(--ink-2)", fontSize: 14, lineHeight: 1.8 }, children: t.synopsis }), t.chapters.map((n) => {
    const s = n.status === "locked";
    return o.jsxs("div", { className: "card", style: { opacity: s ? 0.55 : 1 }, children: [o.jsxs("h3", { children: [n.status === "done" ? o.jsx($Y, { size: 17, color: "var(--ok)" }) : s ? o.jsx(Hi, { size: 16 }) : o.jsx(vQ, { size: 16, color: "var(--accent)" }), n.title, n.group && o.jsx("span", { className: "tag gray", children: "群聊" })] }), o.jsx("div", { className: "small", style: { color: "var(--ink-2)" }, children: n.summary }), n.goal && !s && o.jsxs("div", { className: "small muted", style: { marginTop: 6 }, children: ["本章目標：", n.goal] }), !s && n.cast.length > 0 && o.jsx("button", { className: `btn ${n.status === "done" ? "" : "primary"} sm`, style: { marginTop: 12 }, onClick: async () => {
      const a = await oA.post(`/api/story/${n.id}/start`);
      await _A.refreshLists(), e(`/chat/${a.conversationId}`);
    }, children: n.status === "available" ? "開始" : n.status === "active" ? "繼續" : "回顧" })] }, n.id);
  })] })] }) : o.jsx("div", { className: "page no-tab" });
}
return { $TA, u5A };
}
