// The shell retains the React instance, session and database.
export const inputs = "Ci Ct Ft Hi Jl Jn KC Lt M MoA Mr NQ NoA Ot PsA QG Sb Sr To Vs Xh YoA Zo _A ag ai deferredScene eG ee fs kQ koA ks o oA paA so wr";
export function create({Ci, Ct, Ft, Hi, Jl, Jn, KC, Lt, M, MoA, Mr, NQ, NoA, Ot, PsA, QG, Sb, Sr, To, Vs, Xh, YoA, Zo, _A, ag, ai, deferredScene, eG, ee, fs, kQ, koA, ks, o, oA, paA, so, wr}) {
const CJA = ee("Frame", [["line", { x1: "22", x2: "2", y1: "6", y2: "6", key: "15w7dq" }], ["line", { x1: "22", x2: "2", y1: "18", y2: "18", key: "1ip48p" }], ["line", { x1: "6", x2: "6", y1: "2", y2: "22", key: "a2lnyx" }], ["line", { x1: "18", x2: "18", y1: "2", y2: "22", key: "8vb6jd" }]]);
const EJA = ee("HeartCrack", [["path", { d: "M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z", key: "c3ymky" }], ["path", { d: "m12 13-1-1 2-2-3-3 2-2", key: "xjdxli" }]]);
const bJA = ee("MailOpen", [["path", { d: "M21.2 8.4c.5.38.8.97.8 1.6v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V10a2 2 0 0 1 .8-1.6l8-6a2 2 0 0 1 2.4 0l8 6Z", key: "1jhwl8" }], ["path", { d: "m22 10-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 10", key: "1qfld7" }]]);
const kJA = ee("PenLine", [["path", { d: "M12 20h9", key: "t2du7b" }], ["path", { d: "M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z", key: "1ykcvy" }]]);
const QaA = ee("Thermometer", [["path", { d: "M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z", key: "17jzev" }]]);
const VJA = ee("VolumeX", [["path", { d: "M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z", key: "uqj9uw" }], ["line", { x1: "22", x2: "16", y1: "9", y2: "15", key: "1ewh16" }], ["line", { x1: "16", x2: "22", y1: "9", y2: "15", key: "5ykzw1" }]]);
let bh = null;
const BD = /* @__PURE__ */ new Map();
function EG() {
  if (!bh) {
    const e = window.AudioContext ?? window.webkitAudioContext;
    bh = new e();
  }
  return bh.state === "suspended" && bh.resume(), bh;
}
function boA(e, A, t = 4) {
  const i = e.sampleRate * t, n = e.createBuffer(1, i, e.sampleRate), s = n.getChannelData(0);
  let a = 0, r = 0, g = 0, I = 0;
  for (let C = 0; C < i; C++) {
    const B = Math.random() * 2 - 1;
    A === "white" ? s[C] = B * 0.5 : A === "pink" ? (a = 0.99765 * a + B * 0.099046, r = 0.963 * r + B * 0.2965164, g = 0.57 * g + B * 1.0526913, s[C] = (a + r + g + B * 0.1848) * 0.12) : (I = (I + 0.02 * B) / 1.02, s[C] = I * 3.2);
  }
  return n;
}
function Sh(e, A, t) {
  const i = e.createBufferSource();
  return i.buffer = boA(e, A), i.loop = true, i.connect(t), i.start(), i;
}
function XHA(e) {
  const A = EG(), t = A.createGain();
  t.gain.value = 0, t.connect(A.destination);
  const i = [];
  if (e === "white") {
    const n = Sh(A, "pink", t);
    i.push(() => n.stop());
  } else if (e === "brown") {
    const n = Sh(A, "brown", t);
    i.push(() => n.stop());
  } else if (e === "rain") {
    const n = A.createBiquadFilter();
    n.type = "highpass", n.frequency.value = 900, n.connect(t);
    const s = Sh(A, "white", n);
    i.push(() => s.stop());
    const a = window.setInterval(() => {
      const r = A.createOscillator(), g = A.createGain();
      r.frequency.value = 1800 + Math.random() * 1800, g.gain.setValueAtTime(1e-4, A.currentTime), g.gain.exponentialRampToValueAtTime(0.05, A.currentTime + 5e-3), g.gain.exponentialRampToValueAtTime(1e-4, A.currentTime + 0.06), r.connect(g).connect(t), r.start(), r.stop(A.currentTime + 0.08);
    }, 140);
    i.push(() => clearInterval(a));
  } else if (e === "fire") {
    const n = A.createBiquadFilter();
    n.type = "lowpass", n.frequency.value = 500, n.connect(t);
    const s = Sh(A, "brown", n);
    i.push(() => s.stop());
    const a = window.setInterval(() => {
      if (Math.random() > 0.55) return;
      const r = A.createBufferSource();
      r.buffer = boA(A, "white", 0.05);
      const g = A.createBiquadFilter();
      g.type = "bandpass", g.frequency.value = 1200 + Math.random() * 2500;
      const I = A.createGain();
      I.gain.setValueAtTime(0.25 + Math.random() * 0.4, A.currentTime), I.gain.exponentialRampToValueAtTime(1e-4, A.currentTime + 0.04), r.connect(g).connect(I).connect(t), r.start();
    }, 90);
    i.push(() => clearInterval(a));
  } else if (e === "waves") {
    const n = A.createBiquadFilter();
    n.type = "lowpass", n.frequency.value = 700;
    const s = A.createGain();
    s.gain.value = 0.5;
    const a = A.createOscillator(), r = A.createGain();
    a.frequency.value = 0.09, r.gain.value = 0.45, a.connect(r).connect(s.gain), a.start(), n.connect(s).connect(t);
    const g = Sh(A, "pink", n);
    i.push(() => {
      g.stop(), a.stop();
    });
  }
  return { gain: t, stop: () => i.forEach((n) => n()) };
}
function SoA(e, A) {
  let t = BD.get(e);
  if (A <= 0) {
    if (t) {
      t.gain.gain.setTargetAtTime(0, EG().currentTime, 0.3);
      const i = t;
      setTimeout(() => i.stop(), 900), BD.delete(e);
    }
    return;
  }
  t || (t = XHA(e), BD.set(e, t)), t.gain.gain.setTargetAtTime(Math.min(1, A) * 0.6, EG().currentTime, 0.4);
}
function $HA() {
  for (const e of [...BD.keys()]) SoA(e, 0);
}
const Qp = { setNeed: 5, warmthWeights: { comfort: 0.4, tidy: 0.3, memory: 0.3 }, memoryFullAt: 10, energyBonusPct: 10, insistPenalty: 5, setBonus: { cream: { comfortMul: 1.2 }, japanese: { emotionRecoverMul: 1.2 }, cyber: { moodGainMul: 1.2 }, industrial: { energyCostMul: 0.8 } }, saveDelayMs: 800, longPressMs: 300 };
function voA(e) {
  return e?.ui ?? Qp;
}
const RoA = ["energy", "mood", "hunger"], FoA = { energy: "體力", mood: "心情", hunger: "飽足" }, r_A = { energy: ["精神好", "還可以", "有點累", "很累"], mood: ["很開心", "平靜", "有點悶", "低落"], hunger: ["很飽", "還不餓", "有點餓", "很餓"] }, g_A = { energy: "睡覺、淋浴會回復，工作會消耗", mood: "看電視、聽音樂、讀書會變好", hunger: "就是飢餓值，越高越飽；在餐桌吃飯會回復" }, ED = (e) => Math.max(0, Math.min(100, Math.round(Number.isFinite(e) ? e : 0)));
function xoA(e) {
  return RoA.map((A) => {
    const t = ED(e[A]), i = t >= 70 ? 0 : t >= 40 ? 1 : t >= 20 ? 2 : 3, n = r_A[A][i], s = FoA[A], a = A === "hunger" ? "飽足（飢餓值，越高越飽）" : s;
    return { key: A, label: s, value: t, word: n, level: i, hint: g_A[A], aria: `${a} ${t}／100，${n}` };
  });
}
function GoA(e) {
  const A = Math.round(e);
  return A > 0 ? `+${A}` : A < 0 ? `−${Math.abs(A)}` : "±0";
}
function UoA(e) {
  return RoA.map((A, t) => ({ key: A, i: t, v: Math.round(e[A]) })).filter((A) => A.v !== 0).sort((A, t) => Math.abs(t.v) - Math.abs(A.v) || A.i - t.i).map(({ key: A, v: t }) => ({ key: A, text: `${GoA(t)} ${FoA[A]}`, up: t > 0 }));
}
function l_A(e) {
  const A = UoA(e);
  return A.length ? A.map((t) => t.text).join("、") : "數值沒有變化（可能已經到上限了）";
}
function I_A(e, A, t) {
  switch (e) {
    case "sleep":
      return `你在${A}上睡了一覺`;
    case "work":
      return `你在${A}前工作了一陣子`;
    case "eat":
      return `你在${A}吃了一頓飯`;
    case "tv":
      return `你在${A}上看了一會電視`;
    case "read":
      return `你在${A}前讀了一會書`;
    case "shower":
      return `你在${A}沖了個熱水澡`;
    case "music":
      return `你用${A}聽了一會音樂`;
    default:
      return `你在${A}旁邊${t}了一會`;
  }
}
function c_A(e, A, t = Qp) {
  const i = t.warmthWeights, n = (s, a, r, g) => ({ key: s, label: a, value: ED(r), weight: i[s], points: Math.round(ED(r) * i[s]), note: g });
  return [n("comfort", "舒適", e.comfort, "家具越多、同一房湊成滿套越舒適"), n("tidy", "整潔", e.tidy, e.tidyPlaceholder ? `家務功能之後會開放，現在先以固定的 ${ED(e.tidy)} 分計算` : "做家務會讓家更整潔"), n("memory", "回憶物", e.memory, A > 0 ? `牆上掛了 ${A} 張回憶卡（${t.memoryFullAt} 張是滿分）` : `牆上還沒有掛回憶卡（${t.memoryFullAt} 張是滿分）`)];
}
function C_A(e, A, t = Qp) {
  const i = e.energyBonusAt;
  return e.energyBonus ? `溫度 ${i} 以上：${A}的精力恢復 +${t.energyBonusPct}%` : `再 ${Math.max(1, Math.ceil(i - e.total))} 度到 ${i}，${A}的精力恢復會 +${t.energyBonusPct}%`;
}
const gy = (e) => Math.round(Math.abs(e - 1) * 100);
function u_A(e, A, t = Qp) {
  const i = t.setBonus[e] ?? {};
  return i.comfortMul ? `全家的舒適度 +${gy(i.comfortMul)}%` : i.emotionRecoverMul ? `${A}的情緒恢復快 ${gy(i.emotionRecoverMul)}%` : i.moodGainMul ? `你做家具動作時，心情多加 ${gy(i.moodGainMul)}%` : i.energyCostMul ? `你做家具動作時，體力少花 ${gy(i.energyCostMul)}%` : "沒有額外獎勵";
}
function B_A(e, A, t) {
  const i = e.rooms.find((s) => s.id === A), n = voA(e);
  return e.styles.map((s) => ({ id: s.id, name: s.name, count: i?.styleCounts[s.id] ?? 0, need: n.setNeed, full: !!i?.sets.includes(s.id), isTa: e.taStyle?.style === s.id, bonus: u_A(s.id, t, n) }));
}
function E_A(e, A) {
  return e ? `${A}喜歡${e.name}風${e.inferred ? "（從 TA 的喜好推測）" : ""}` : `${A}對裝修風格沒有特別的偏好`;
}
function FC(e, A) {
  return e.rooms.find((t) => t.id === A)?.name ?? { living: "客廳", bedroom: "臥室", kitchen: "廚房", balcony: "陽台" }[A];
}
function Q_A(e, A, t) {
  const i = FC(A, e.room), n = A.styles.find((s) => s.id === e.style)?.name ?? e.style;
  return e.kind === "praise" ? `${i}湊滿${n}風了，${t}拍了照，準備發一則動態。` : `${t}看到${i}變成${n}風，在聊天裡半開玩笑地抗議了一下。`;
}
function CV(e, A, t) {
  return e?.reason === "needs_opinion" ? "這件比較大，要先聽聽 TA 的想法" : e?.reason ? ag(e.reason, { with: e.with, nameOf: A, max: t, fallback: e.error }) : e?.error || ag(void 0);
}
function cE(e) {
  return e instanceof To && e.body && typeof e.body == "object" ? e.body : void 0;
}
function d_A(e, A) {
  return A >= e.expiresAt;
}
function uV(e, A) {
  return typeof e == "number" && Number.isFinite(e) ? e - A : 0;
}
function h_A(e, A, t) {
  return d_A(e, A + t) ? "expired" : "ask";
}
function f_A(e, A) {
  const t = e.expiresAt - A;
  if (t <= 0) return "已經過期了";
  const i = Math.ceil(t / 6e4);
  if (i <= 60) return `${i} 分鐘內回應`;
  const n = Math.ceil(i / 60);
  return n < 24 ? `${n} 小時內回應` : `${Math.round(n / 24)} 天內回應`;
}
function joA(e, A, t, i) {
  return e.via === "legacy" ? `你剛才放進小家的${t}，${A}想先說說看法` : `你想把${t}放進${i}，${A}想先說說看法`;
}
function JoA(e) {
  return `這次的討論已經過期了，${e}先回到收納；想放的話再放一次，TA 會重新說說看法。`;
}
function m_A(e, A, t) {
  const i = cE(e), n = i?.house ?? null;
  return n ? (!n.pending || n.pending.id !== A.id) && /過期/.test(i?.error ?? "過期") ? { house: n, expired: true, text: JoA(t) } : { house: n, expired: false, text: i?.error || "沒有放成功，已經放回原位" } : { house: null, expired: false, text: e instanceof To && i?.error ? i.error : "沒有連上，等一下再試一次" };
}
function p_A(e, A, t, i = Qp) {
  return A !== "against" ? `${t}也覺得不錯，選哪一個都會放進去。` : e.penalized ? `選「堅持」就照你的意思放（已經堅持 ${e.count} 次）。` : e.limit - e.count <= 1 ? `再堅持一次就是第 ${e.limit} 次：${t}會說「這是我們的家」，親密度 −${i.insistPenalty}。` : `選「堅持」就照你的意思放。已經堅持 ${e.count}/${e.limit} 次，第 ${e.limit} 次${t}會說「這是我們的家」，親密度 −${i.insistPenalty}。`;
}
function w_A(e) {
  return e.ourHomeLine ? { line: e.ourHomeLine, delta: e.intimacyDelta < 0 ? `親密度 ${GoA(e.intimacyDelta)}` : "親密度已經是最低了，沒有再下降", note: `你已經堅持了 ${e.insist.count} 次。之後再堅持不會再扣，但 TA 會記得。` } : null;
}
function y_A(e, A) {
  if (!e.conversationId) return null;
  const t = `/chat/${e.conversationId}`;
  return e.sourceMessageId ? `${t}?m=${encodeURIComponent(e.sourceMessageId)}${A ? `&at=${A}` : ""}` : t;
}
function D_A(e, A) {
  const t = new Set(A.map((i) => i.memoryId));
  return e.filter((i) => i.card && !i.retracted && !t.has(i.id)).sort((i, n) => i.card.date === n.card.date ? n.createdAt - i.createdAt : i.card.date < n.card.date ? 1 : -1);
}
function b_A({ stats: e, warmth: A, result: t, onWarmth: i }) {
  const n = xoA(e), s = Math.round(A.total);
  return o.jsxs("section", { className: "hs-stats", "aria-label": "你的生活值", children: [o.jsxs("div", { className: "hs-meters", children: [n.map((a) => o.jsxs("div", { className: `hs-meter lv${a.level} k-${a.key}`, role: "meter", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": a.value, "aria-label": a.aria, children: [o.jsxs("div", { className: "hs-meter-top", "aria-hidden": "true", children: [o.jsx("span", { className: "hs-meter-name", children: a.label }), o.jsx("b", { className: "hs-meter-val", children: a.value }), o.jsx("span", { className: "hs-meter-word", children: a.word })] }), o.jsx("div", { className: "hs-bar", "aria-hidden": "true", children: o.jsx("i", { style: { width: `${a.value}%` } }) })] }, a.key)), o.jsxs("button", { type: "button", className: `hs-warm-pill ${A.energyBonus ? "on" : ""}`, "aria-label": `家的溫度 ${s}，看說明`, onClick: i, children: [o.jsx(QaA, { size: 15, "aria-hidden": "true" }), o.jsx("b", { children: s }), o.jsx("span", { children: "溫度" })] })] }), t?.kind === "error" ? o.jsx("p", { className: "hs-result err", role: "alert", children: t.text }, t.id) : t ? o.jsxs("p", { className: "hs-result ok", role: "status", children: [o.jsx("span", { className: "hs-result-text", children: t.sentence }), o.jsx("span", { className: "hs-deltas", children: t.parts.map((a) => o.jsx("em", { className: a.up ? "up" : "down", children: a.text }, a.key)) })] }, t.id) : o.jsx("p", { className: "hs-result hint", role: "status", children: "點沙發、床、餐桌這些家具，生活值會跟著變" })] });
}
function S_A({ stats: e }) {
  return o.jsxs("section", { className: "card hs-card hs-stats-help", "aria-labelledby": "hs-stats-help-h", children: [o.jsx("h3", { id: "hs-stats-help-h", children: "你的生活值" }), o.jsx("ul", { className: "hs-parts", children: xoA(e).map((A) => o.jsxs("li", { className: `hs-part hs-meter lv${A.level} k-${A.key}`, children: [o.jsxs("div", { className: "hs-part-top", children: [o.jsx("b", { children: A.label }), o.jsx("span", { className: "hs-tag", children: A.word }), o.jsxs("span", { className: "hs-part-num", children: [A.value, "/100"] })] }), o.jsx("div", { className: "hs-bar", "aria-hidden": "true", children: o.jsx("i", { style: { width: `${A.value}%` } }) }), o.jsx("p", { className: "hs-note", children: A.hint })] }, A.key)) }), o.jsx("p", { className: "hs-note", children: "每小時會慢慢回到平常的狀態，和現在幾點無關，熬夜不會被扣分。" })] });
}
function M_A({ warmth: e, frames: A, taName: t, ui: i }) {
  const n = Math.round(e.total), s = c_A(e, A, i), a = e.energyBonusAt;
  return o.jsxs("section", { className: "card hs-card hs-warmth", "aria-labelledby": "hs-warmth-h", children: [o.jsxs("h3", { id: "hs-warmth-h", children: [o.jsx(QaA, { size: 17, "aria-hidden": "true" }), " 家的溫度"] }), o.jsxs("div", { className: "hs-thermo", children: [o.jsx("b", { className: "hs-thermo-num", children: n }), o.jsx("span", { className: "hs-thermo-of", children: "/ 100" }), o.jsxs("div", { className: "hs-thermo-bar", role: "meter", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": n, "aria-label": `家的溫度 ${n}／100`, children: [o.jsx("i", { style: { width: `${Math.max(0, Math.min(100, n))}%` } }), o.jsx("span", { className: "hs-thermo-mark", style: { left: `${a}%` }, "aria-hidden": "true" })] })] }), o.jsx("p", { className: `hs-bonus ${e.energyBonus ? "on" : ""}`, children: C_A(e, t, i) }), o.jsx("ul", { className: "hs-parts", children: s.map((r) => o.jsxs("li", { className: `hs-part k-${r.key}`, children: [o.jsxs("div", { className: "hs-part-top", children: [o.jsx("b", { children: r.label }), r.key === "tidy" && e.tidyPlaceholder && o.jsx("span", { className: "hs-tag soon", children: "之後開放" }), o.jsxs("span", { className: "hs-part-num", children: [r.value, " 分 × ", Math.round(r.weight * 100), "% = ", r.points] })] }), o.jsx("div", { className: "hs-bar", "aria-hidden": "true", children: o.jsx("i", { style: { width: `${r.value}%` } }) }), o.jsx("p", { className: "hs-note", children: r.note })] }, r.key)) })] });
}
function L_A({ house: e, room: A, taName: t, notice: i, onDismiss: n }) {
  const s = B_A(e, A, t), a = FC(e, A), r = (g) => e.styles.find((I) => I.id === g)?.name ?? g;
  return o.jsxs("section", { className: "card hs-card hs-style", "aria-labelledby": "hs-style-h", children: [o.jsxs("h3", { id: "hs-style-h", children: [o.jsx(Jn, { size: 17, "aria-hidden": "true" }), " 裝修風格", o.jsx("span", { className: "more", children: a })] }), o.jsxs("p", { className: "hs-ta-style", children: [o.jsx(wr, { size: 15, "aria-hidden": "true" }), " ", E_A(e.taStyle, t)] }), i && o.jsxs("div", { className: "hs-notice", role: "status", children: [o.jsx("p", { children: i }), o.jsx("button", { type: "button", className: "btn hs-btn ghost", onClick: n, children: "知道了" })] }), o.jsx("ul", { className: "hs-styles", children: s.map((g) => o.jsxs("li", { className: `hs-style-row ${g.full ? "full" : ""} ${g.isTa ? "ta" : ""}`, children: [o.jsxs("div", { className: "hs-part-top", children: [o.jsx("b", { children: g.name }), g.isTa && o.jsx("span", { className: "hs-tag ta", children: "TA 喜歡" }), g.full && o.jsx("span", { className: "hs-tag ok", children: "滿套" }), o.jsxs("span", { className: "hs-part-num", children: [Math.min(g.count, g.need), "/", g.need, g.count > g.need ? `（共 ${g.count} 件）` : ""] })] }), o.jsx("div", { className: "hs-bar", "aria-hidden": "true", children: o.jsx("i", { style: { width: `${Math.min(1, g.count / g.need) * 100}%` } }) }), o.jsx("p", { className: "hs-note", children: g.full ? `滿套獎勵：${g.bonus}` : `${a}再放 ${g.need - g.count} 件${g.name}風就滿套：${g.bonus}` })] }, g.id)) }), o.jsxs("p", { className: "hs-note hs-sets-all", children: ["全家的滿套：", e.sets.length ? e.sets.map((g) => `${FC(e, g.room)}・${r(g.style)}`).join("、") : `還沒有。同一個房間放滿 ${voA(e).setNeed} 件同風格的家具就是滿套。`] })] });
}
function N_A({ house: e, room: A, busy: t, message: i, onPlace: n, onPutAway: s }) {
  const a = FC(e, A), r = e.rooms.find((C) => C.id === A)?.furniture ?? [], g = (e.storage ?? []).filter((C) => !e.catalog[C.key]?.placedIn), I = r.length >= e.grid.maxPerRoom;
  return o.jsxs("section", { className: "card hs-card hs-storage", "aria-labelledby": "hs-storage-h", children: [o.jsxs("h3", { id: "hs-storage-h", children: [o.jsx(Sb, { size: 17, "aria-hidden": "true" }), " 收納", o.jsxs("span", { className: "more", children: [g.length, " 件"] })] }), o.jsxs("p", { className: "hs-note", children: ["點「放進", a, "」會放在", a, "的空位；要調整位置，按房間右上角的「布置」，再按住家具拖動。"] }), i && o.jsx("p", { className: `hs-flash ${i.kind}`, role: i.kind === "error" ? "alert" : "status", children: i.text }, i.id), g.length === 0 ? o.jsx("p", { className: "hs-empty", children: "收納是空的：家裡的家具都擺出來了。" }) : o.jsx("ul", { className: "hs-list", children: g.map((C) => {
    const B = e.catalog[C.key], c = B?.name ?? C.name;
    return o.jsxs("li", { className: "hs-li", children: [o.jsxs("div", { className: "hs-li-main", children: [o.jsx("b", { children: c }), o.jsxs("span", { className: "hs-li-tags", children: [C.source === "ta" || C.source === "you" || C.source === "own" ? o.jsxs("span", { className: `hs-src ${C.source}`, children: [C.source === "ta" ? o.jsx(wr, { size: 12, "aria-hidden": "true" }) : o.jsx(Jl, { size: 12, "aria-hidden": "true" }), C.sourceLabel] }) : o.jsx("span", { className: "hs-src", children: C.sourceLabel }), B && o.jsx("span", { className: "hs-tag", children: `${B.cells[0]}×${B.cells[1]} 格` }), koA(B) && C.source !== "ta" && !C.pending && o.jsx("span", { className: "hs-tag warn", children: "大件・要和 TA 商量" }), C.pending && o.jsx("span", { className: "hs-tag warn", children: "等 TA 表態" })] })] }), o.jsxs("button", { type: "button", className: "btn hs-btn hs-place", disabled: t || I, "aria-label": `把${c}放進${a}`, onClick: () => n(C.key), children: ["放進", a] })] }, C.key);
  }) }), I && o.jsx("p", { className: "hs-note", children: `${a}已經放滿了（最多 ${e.grid.maxPerRoom} 件），先收起一些，或放到別的房間。` }), o.jsxs("h4", { className: "hs-sub-h", children: [a, "裡的家具", o.jsxs("span", { children: [r.length, "/", e.grid.maxPerRoom] })] }), r.length === 0 ? o.jsxs("p", { className: "hs-empty", children: [a, "還是空的。"] }) : o.jsx("ul", { className: "hs-list", children: r.map((C) => {
    const B = e.catalog[C.key], c = B?.name ?? C.key, E = B?.base || C.source === "base";
    return o.jsxs("li", { className: "hs-li", children: [o.jsxs("div", { className: "hs-li-main", children: [o.jsx("b", { children: c }), o.jsxs("span", { className: "hs-li-tags", children: [o.jsxs("span", { className: `hs-src ${C.source}`, children: [C.source === "ta" && o.jsx(wr, { size: 12, "aria-hidden": "true" }), C.sourceLabel] }), C.by === "character" && o.jsx("span", { className: "hs-tag", children: "TA 放的" })] })] }), E ? o.jsxs("span", { className: "hs-tag lock", children: [o.jsx(Hi, { size: 12, "aria-hidden": "true" }), " 不能收起"] }) : o.jsxs("button", { type: "button", className: "btn hs-btn", disabled: t, "aria-label": `把${c}收起來`, onClick: () => s(C.key), children: [o.jsx(PsA, { size: 15, "aria-hidden": "true" }), " 收起來"] })] }, C.key);
  }) })] });
}
const k_A = { love: "很喜歡", ok: "覺得可以", against: "不太想要" };
function v_A({ view: e, taName: A, busy: t, onAnswer: i, onClose: n }) {
  if (!e) return null;
  const { op: s, itemName: a, roomName: r, phase: g } = e, I = g === "failed" ? e.expired ? "這次的討論過期了" : "沒有放成功" : g === "done" ? `${A}的回應` : `${A}對${a}的想法`;
  return o.jsx(Ot, { open: true, onClose: n, title: I, children: o.jsxs("div", { className: "hs-op", "data-phase": g, "data-stance": s.stance, children: [g === "ask" && o.jsxs(o.Fragment, { children: [o.jsx("p", { className: "hs-op-intro", children: joA(s, A, a, r) }), o.jsxs("blockquote", { className: `hs-op-line ${s.stance}`, children: [o.jsxs("span", { className: "hs-op-who", children: [o.jsx(Sr, { size: 14, "aria-hidden": "true" }), " ", A, o.jsx("span", { className: `hs-tag ${s.stance === "against" ? "warn" : "ok"}`, children: k_A[s.stance] })] }), s.line] }), o.jsxs("p", { className: "hs-note", children: [f_A(s, e.now), s.stance === "against" ? "・選「聽你的」，這件先不放，回到收納。" : ""] }), o.jsxs("div", { className: "hs-op-acts", children: [o.jsx("button", { type: "button", className: "btn hs-btn primary", disabled: t, onClick: () => i("defer"), children: "聽你的" }), o.jsx("button", { type: "button", className: "btn hs-btn", disabled: t, onClick: () => i("insist"), children: "堅持" })] }), o.jsx("p", { className: "hs-note", children: p_A(e.insist, s.stance, A, e.ui) }), o.jsx("button", { type: "button", className: "btn hs-btn ghost block", onClick: n, children: "等一下再說" })] }), g === "done" && e.answer && o.jsx(R_A, { answer: e.answer, choice: e.choice, taName: A, itemName: a, roomName: r, onClose: n }), g === "failed" && o.jsxs(o.Fragment, { children: [o.jsx("p", { className: "hs-op-fail", role: "alert", children: e.failText }), o.jsx("button", { type: "button", className: "btn hs-btn primary block", onClick: n, children: "知道了" })] })] }) });
}
function R_A({ answer: e, choice: A, taName: t, itemName: i, roomName: n, onClose: s }) {
  const a = w_A(e);
  return o.jsxs(o.Fragment, { children: [a ? o.jsxs("div", { className: "hs-ourhome", role: "alert", children: [o.jsx(EJA, { size: 22, "aria-hidden": "true" }), o.jsxs("p", { className: "hs-ourhome-line", children: [o.jsxs("b", { children: [t, "："] }), "「", a.line, "」"] }), o.jsx("span", { className: "hs-tag danger", children: a.delta }), o.jsx("p", { className: "hs-note", children: a.note })] }) : o.jsxs("blockquote", { className: "hs-op-line", children: [o.jsxs("span", { className: "hs-op-who", children: [o.jsx(Sr, { size: 14, "aria-hidden": "true" }), " ", t] }), e.line] }), o.jsxs("p", { className: "hs-op-result", role: "status", children: [e.placed ? `${i}放進${n}了。` : `${i}先收回收納了，之後想放還可以再放。`, A === "insist" && e.insist.count > 0 && !a ? `（已經堅持 ${e.insist.count}/${e.insist.limit} 次）` : ""] }), o.jsx("button", { type: "button", className: "btn hs-btn primary block", onClick: s, children: "知道了" })] });
}
const ToA = (e) => e.replaceAll("-", "/");
function F_A({ frames: e, max: A, busy: t, onOpen: i, onUnhang: n, onPick: s }) {
  const a = e.length >= A;
  return o.jsxs("section", { className: "card hs-card hs-wall", "aria-labelledby": "hs-wall-h", children: [o.jsxs("h3", { id: "hs-wall-h", children: [o.jsx(CJA, { size: 17, "aria-hidden": "true" }), " 客廳的回憶牆", o.jsxs("span", { className: "more", children: [e.length, "/", A] })] }), o.jsx("p", { className: "hs-note", children: "把回憶冊裡的回憶卡掛成相框，點相框可以回到那段對話。掛越多張，家的溫度越高。" }), e.length === 0 ? o.jsx("p", { className: "hs-empty", children: "牆上還空著，掛一張你們的回憶吧。" }) : o.jsx("ul", { className: "hs-frames", children: e.map((r) => o.jsxs("li", { className: "hs-frame", children: [o.jsxs("button", { type: "button", className: "hs-frame-btn", disabled: !r.conversationId, "aria-label": r.conversationId ? `回到「${r.title}」那段對話` : `「${r.title}」（沒有原對話可以回去）`, onClick: () => i(r), children: [o.jsx("span", { className: "hs-frame-date", children: ToA(r.date) }), o.jsx("b", { className: "hs-frame-title", children: r.title }), r.line && o.jsx("span", { className: "hs-frame-line", children: r.line }), r.conversationId && o.jsxs("span", { className: "hs-frame-go", "aria-hidden": "true", children: ["回到那一刻 ", o.jsx(Ft, { size: 12 })] })] }), o.jsx("button", { type: "button", className: "btn hs-btn ghost hs-frame-off", disabled: t, "aria-label": `取下「${r.title}」`, onClick: () => n(r), children: "取下" })] }, r.memoryId)) }), o.jsxs("button", { type: "button", className: "btn hs-btn primary block", disabled: a || t, onClick: s, children: [o.jsx(KC, { size: 16, "aria-hidden": "true" }), " 掛上一張"] }), a && o.jsx("p", { className: "hs-note", children: `牆上掛滿了（最多 ${A} 張），先取下一張才能再掛。` })] });
}
function x_A({ open: e, cards: A, error: t, busy: i, onClose: n, onHang: s, onRetry: a }) {
  return o.jsxs(Ot, { open: e, onClose: n, title: "掛哪一張回憶", children: [t && o.jsxs("div", { className: "hs-flash error", role: "alert", children: [o.jsx("p", { children: t }), !A && o.jsx("button", { type: "button", className: "btn hs-btn", onClick: a, children: "再試一次" })] }), !A && !t && o.jsx("p", { className: "hs-empty", children: "翻開回憶冊…" }), A && A.length === 0 && o.jsx("p", { className: "hs-empty", children: "回憶冊裡沒有可以掛的卡片了。重要的時刻會自動留下一張，也可以在聊天裡長按一則訊息，選「收藏為回憶」。" }), A && A.length > 0 && o.jsx("ul", { className: "hs-pick", children: A.map((r) => {
    const g = r.card, I = !!(g.conversationId && g.sourceMessageId);
    return o.jsx("li", { children: o.jsxs("button", { type: "button", className: "hs-pick-card", disabled: i, "aria-label": `把「${g.title}」掛上牆`, onClick: () => s(r.id), children: [o.jsx("span", { className: "hs-frame-date", children: ToA(g.date) }), o.jsx("b", { className: "hs-frame-title", children: g.title }), g.line && o.jsx("span", { className: "hs-frame-line", children: g.line }), o.jsx("span", { className: "hs-note", children: I ? "掛上後點相框可以回到那段對話" : "這張沒有原訊息，掛上後點相框不會跳轉" })] }) }, r.id);
  }) })] });
}
const BV = (e) => {
  const A = new Date(e);
  return `${A.getFullYear() === (/* @__PURE__ */ new Date()).getFullYear() ? "" : `${A.getFullYear()}/`}${A.getMonth() + 1}/${A.getDate()}`;
}, xb = { title: "", body: "", locked: false }, dG = (e) => `yuwen:letter-draft:${e}`;
function EV(e) {
  try {
    const A = localStorage.getItem(dG(e));
    if (!A) return xb;
    const t = JSON.parse(A);
    return { title: String(t.title ?? ""), body: String(t.body ?? ""), locked: t.locked === true };
  } catch {
    return xb;
  }
}
function QV(e, A) {
  try {
    A.title || A.body ? localStorage.setItem(dG(e), JSON.stringify(A)) : localStorage.removeItem(dG(e));
  } catch {
  }
}
function G_A(e) {
  const [A, t] = M.useState(0);
  return M.useEffect(() => {
    if (!e) return;
    let i = true;
    const n = () => {
      oA.get(`/api/characters/${e}/letters?peek=1`).then((a) => i && t(a.unread)).catch(() => {
      });
    };
    n();
    const s = _A.onEvent((a) => a.type === "refresh" && a.scope === `letters:${e}` && n());
    return () => {
      i = false, s();
    };
  }, [e]), A;
}
function dV(e, A) {
  if (e.from === "character") return `${A}寫的・${BV(e.createdAt)}`;
  const t = e.locked ? "上了鎖" : e.readAt ? `${A}讀過了` : "還在路上";
  return `你寫的・${BV(e.createdAt)}・${t}`;
}
const oR = (e, A) => e.title || (e.from === "character" ? "給你的信" : `給${A}的信`);
function U_A({ characterId: e, name: A }) {
  const [t, i] = M.useState(null), [n, s] = M.useState(false), [a, r] = M.useState(null), [g, I] = M.useState(false), [C, B] = M.useState(() => EV(e)), [c, E] = M.useState(false), d = M.useCallback((R) => (s(false), oA.get(`/api/characters/${e}/letters${R ? "?peek=1" : ""}`).then(i).catch(() => s(true))), [e]);
  M.useEffect(() => (i(null), B(EV(e)), d(false), _A.onEvent((R) => R.type === "refresh" && R.scope === `letters:${e}` && void d(true))), [e, d]);
  const f = (R) => {
    B((Y) => {
      const O = { ...Y, ...R };
      return QV(e, O), O;
    });
  }, m = async (R) => {
    if (r(R), !(R.from !== "character" || R.readAt)) try {
      const Y = await oA.post(`/api/letters/${R.id}/read`);
      r((O) => O?.id === R.id ? Y : O), d(true);
    } catch {
    }
  }, p = async (R) => {
    if (confirm(R.from === "character" ? `刪掉${A}寫的這封信？刪了就找不回來。` : "刪掉你寫的這封信？刪了就找不回來。")) try {
      await oA.del(`/api/letters/${R.id}`), r(null), d(true);
    } catch (Y) {
      _A.toast({ title: "沒有刪掉", body: Y.message });
    }
  }, y = t?.bodyMax ?? 3e3, S = t?.titleMax ?? 40, b = [...C.body].length, L = b > y, x = async () => {
    if (!(c || L || !C.body.trim())) {
      E(true);
      try {
        await oA.post(`/api/characters/${e}/letters`, C), _A.toast(C.locked ? { title: "信放進信箱了", body: `這封上了鎖，${A}只知道有一封信` } : { title: "信放進信箱了", body: `${A}過幾個小時會讀，再慢慢回你` }), B(xb), QV(e, xb), I(false), d(true);
      } catch (R) {
        _A.toast({ title: "信沒有放進去", body: R.message });
      } finally {
        E(false);
      }
    }
  }, J = !!(C.title || C.body);
  return o.jsxs("div", { className: "mailbox", children: [o.jsxs("button", { className: "btn primary block", onClick: () => I(true), children: [o.jsx(kJA, { size: 16, "aria-hidden": true }), " ", J ? "繼續寫那封信" : `寫一封信給${A}`] }), n && o.jsxs("p", { className: "small muted mail-note", children: ["信箱打不開。", o.jsx("button", { className: "btn ghost sm", onClick: () => {
    d(false);
  }, children: "再試一次" })] }), !t && !n && o.jsx("p", { className: "small muted center mail-note", children: "正在打開信箱…" }), t?.writing && o.jsxs("p", { className: "mail-writing small", role: "status", children: [o.jsx("span", { className: "dot", "aria-hidden": true }), A, "正在寫信，寫好會放進來。"] }), t && t.letters.length === 0 && !t.writing && o.jsxs("div", { className: "mail-empty", children: [o.jsx(eG, { size: 26, "aria-hidden": true }), o.jsx("div", { children: "信箱是空的" }), o.jsxs("div", { className: "small", children: ["信是慢慢寫、慢慢讀的。你寫的信，", A, "過幾個小時才會讀，再回你一封。"] })] }), t && t.letters.length > 0 && o.jsx("ul", { className: "mail-list", children: t.letters.map((R) => {
    const Y = R.from === "character" && !R.readAt;
    return o.jsx("li", { children: o.jsxs("button", { className: `mail-item ${Y ? "unread" : ""}`, onClick: () => {
      m(R);
    }, "aria-label": `${oR(R, A)}，${dV(R, A)}${Y ? "，還沒讀" : ""}`, children: [o.jsx("span", { className: `mail-ic ${R.from}`, "aria-hidden": true, children: R.locked ? o.jsx(Hi, { size: 17 }) : Y ? o.jsx(eG, { size: 17 }) : o.jsx(bJA, { size: 17 }) }), o.jsxs("span", { className: "mail-main", children: [o.jsxs("span", { className: "mail-title", children: [Y && o.jsx("span", { className: "mail-dot", "aria-hidden": true }), o.jsx("span", { className: "t", children: oR(R, A) }), R.reason === "anniversary" && o.jsx("span", { className: "tag", children: "紀念日" }), R.reason === "reply" && o.jsx("span", { className: "tag gray", children: "回信" })] }), o.jsx("span", { className: "small muted", children: dV(R, A) })] })] }) }, R.id);
  }) }), o.jsx(Ot, { open: !!a, onClose: () => r(null), title: a ? a.from === "character" ? `${A}的信` : "你寫的信" : "", children: a && o.jsxs("div", { className: "letter-read", children: [o.jsxs("article", { className: "letter-paper", children: [o.jsx("h3", { children: oR(a, A) }), o.jsxs("div", { className: "small muted letter-date", children: [new Date(a.createdAt).toLocaleDateString("zh-TW", { year: "numeric", month: "long", day: "numeric" }), a.reason === "anniversary" && a.anniversary ? `・${a.anniversary}` : ""] }), o.jsx("p", { className: "letter-body", children: a.body })] }), a.from === "user" && o.jsx("p", { className: "small muted letter-state", children: a.locked ? o.jsxs(o.Fragment, { children: [o.jsx(Hi, { size: 13, "aria-hidden": true }), " 這封上了鎖：", A, "只知道信箱裡有一封上鎖的信，看不到標題和內容。"] }) : a.readAt ? `${A}讀過這封信了。` : `${A}還沒讀。信是慢慢送的，過幾個小時 TA 才會讀。` }), o.jsxs("button", { className: "btn danger block letter-del", onClick: () => {
    p(a);
  }, children: [o.jsx(Vs, { size: 15, "aria-hidden": true }), " 刪掉這封信"] })] }) }), o.jsx(Ot, { open: g, onClose: () => I(false), title: `寫信給${A}`, children: o.jsxs("div", { className: "letter-write", children: [o.jsxs("label", { className: "field", children: [o.jsxs("span", { children: ["標題", o.jsx("em", { children: "可以不寫" })] }), o.jsx("input", { className: "input", value: C.title, maxLength: S, onChange: (R) => f({ title: R.target.value }), placeholder: "例如：想跟你說的事" })] }), o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "信的內容" }), o.jsx("textarea", { className: "textarea letter-area", value: C.body, rows: 10, onChange: (R) => f({ body: R.target.value }), placeholder: `${A}：

慢慢寫，不用急。`, "aria-describedby": "letter-count" })] }), o.jsxs("div", { id: "letter-count", className: `small letter-count ${L ? "over" : "muted"}`, "aria-live": "polite", children: [b, "／", y, L ? "　太長了，請刪掉一些" : ""] }), o.jsxs("div", { className: "letter-lock", onClick: (R) => !R.target.closest(".toggle") && f({ locked: !C.locked }), children: [o.jsxs("div", { className: "grow", children: [o.jsxs("div", { className: "lk-title", children: [o.jsx(Hi, { size: 14, "aria-hidden": true }), " 上鎖"] }), o.jsxs("div", { className: "small muted", children: ["上鎖後，", A, "只知道有一封上鎖的信，看不到標題和內容。適合寫只想寫下來、不一定要被讀的話。"] })] }), o.jsx(Ci, { on: C.locked, onChange: (R) => f({ locked: R }), label: "這封信上鎖" })] }), o.jsx("button", { className: "btn primary block", disabled: c || L || !C.body.trim(), onClick: () => {
    x();
  }, children: c ? "正在放進信箱…" : "放進信箱" }), o.jsx("p", { className: "small muted letter-hint", children: "草稿會自動留在這台裝置上，關掉也不會不見。" })] }) })] });
}
const j_A = deferredScene("home"), J_A = 9e3, Y_A = 5e3;
function T_A() {
  const { id: e = "" } = Zo(), A = Ct(), t = Lt((G) => G.boot?.characters.find((Z) => Z.id === e)), i = Lt((G) => G.boot?.conversations.find((Z) => Z.type === "direct" && Z.members[0] === e)), [n, s] = M.useState(null), [a, r] = M.useState(null), [g, I] = M.useState("living"), [C, B] = M.useState("room"), c = G_A(e), [E, d] = M.useState(false), [f, m] = M.useState(""), [p, y] = M.useState({}), [S, b] = M.useState(null), [L, x] = M.useState(null), [J, R] = M.useState(null), [Y, O] = M.useState(false), [P, z] = M.useState(null), [q, H] = M.useState(null), [W, _] = M.useState(false), [nA, rA] = M.useState(false), [CA, BA] = M.useState(null), [hA, mA] = M.useState(null), [IA, V] = M.useState(false), EA = M.useRef(null), cA = M.useRef(false), aA = M.useRef(0);
  M.useEffect(() => {
    a?.now && (aA.current = uV(a.now, Date.now()));
  }, [a]);
  const dA = M.useRef({ house: a, name: t?.name ?? "TA", convId: i?.id ?? null });
  dA.current = { house: a, name: t?.name ?? "TA", convId: i?.id ?? null };
  const xA = M.useCallback(() => oA.get(`/api/home/${e}`).then(s), [e]), te = M.useCallback(() => oA.get(`/api/home/${e}/house`).then(r).catch(() => {
  }), [e]);
  M.useEffect(() => {
    xA(), te();
    const G = _A.onEvent((Z) => {
      Z.type !== "refresh" || Z.scope !== `home:${e}` || (xA(), te());
    });
    return () => {
      G(), $HA();
    };
  }, [e, xA, te]), M.useEffect(() => {
    if (!S) return;
    const G = window.setTimeout(() => b((Z) => Z?.id === S.id ? null : Z), J_A);
    return () => window.clearTimeout(G);
  }, [S]), M.useEffect(() => {
    if (!q) return;
    const G = window.setTimeout(() => H((Z) => Z?.id === q.id ? null : Z), Y_A);
    return () => window.clearTimeout(G);
  }, [q]);
  const vA = M.useCallback((G, Z) => {
    const iA = G?.[G.length - 1];
    if (!iA) return;
    const { name: tA, convId: fA } = dA.current, XA = Q_A(iA, Z, tA);
    z(XA), _A.toast({ title: iA.kind === "praise" ? `${tA}拍了一張照片` : `${tA}有話想說`, body: XA, url: iA.kind === "protest" && fA ? `/chat/${fA}` : void 0, page: true });
  }, []), Ae = M.useCallback((G, Z = dA.current.house) => {
    if (!Z) return;
    const iA = Z.catalog[G.key]?.name ?? G.key, tA = Date.now() + aA.current, fA = { op: G, itemName: iA, roomName: FC(Z, G.room), insist: Z.insist, now: tA, ui: Z.ui };
    if (h_A(G, Date.now(), aA.current) === "expired") {
      R({ ...fA, phase: "failed", expired: true, failText: JoA(iA) }), te();
      return;
    }
    R({ ...fA, phase: "ask" });
  }, [te]), Fe = M.useCallback(async (G) => {
    const Z = dA.current.house, iA = Z?.catalog[G];
    if (!(!Z || !iA?.action || cA.current)) {
      cA.current = true;
      try {
        const tA = await oA.post(`/api/home/${e}/interact`, { key: G });
        r((XA) => XA && { ...XA, stats: tA.stats });
        const fA = I_A(tA.action, iA.name, tA.label);
        b({ kind: "ok", key: G, id: Date.now(), title: tA.label, sentence: fA, parts: UoA(tA.delta), line: tA.line }), x({ key: G, text: `${tA.line ? `${tA.line}
` : ""}${fA}（${l_A(tA.delta)}）` });
      } catch (tA) {
        const fA = cE(tA), XA = fA ? fA.error ?? "沒能做這件事，等一下再試一次" : "沒有連上，等一下再試一次";
        b({ kind: "error", key: G, id: Date.now(), text: XA }), x({ key: G, text: XA });
      } finally {
        cA.current = false;
      }
    }
  }, [e]);
  if (!n || !t) return o.jsx("div", { className: "page no-tab" });
  const VA = (/* @__PURE__ */ new Date()).getHours(), DA = VA >= 19 || VA < 6, FA = new Set(n.placed.map((G) => G.id)), ne = t.name, se = (G, Z) => {
    y((iA) => ({ ...iA, [G]: Z })), SoA(G, Z);
  }, pe = (G, Z) => H({ text: G, kind: Z, id: Date.now() }), de = (G) => a?.catalog[G]?.name, Me = async (G) => {
    if (!a) return;
    const Z = a.catalog[G];
    if (!Z) return;
    const iA = MoA(a), tA = FC(a, g), fA = Xh(a, g);
    if (fA.length >= iA.maxPerRoom) return pe(ag("room_full", { max: iA.maxPerRoom }), "error");
    const XA = QG(fA, { key: G, room: g, ...NoA(Z, iA), size: Z.cells }, iA, (ie) => !!a.catalog[ie]?.flat);
    if (!XA) return pe(`${tA}放不下了，換個房間或先收起一些家具`, "error");
    _(true);
    try {
      const ie = await oA.post(`/api/home/${e}/furniture`, { key: G, room: g, ...XA });
      r(ie.house), ie.ok ? (pe(`${Z.name}放進${tA}了`, "ok"), vA(ie.styleEvents, ie.house)) : ie.reason === "needs_opinion" && ie.opinion && (pe(`${Z.name}比較大，先聽聽${ne}的想法`, "ok"), Ae(ie.opinion, ie.house));
    } catch (ie) {
      const $A = cE(ie);
      $A?.house && r($A.house), pe($A ? CV($A, de, a.grid.maxPerRoom) : "沒有連上，等一下再試一次", "error");
    } finally {
      _(false);
    }
  }, Te = async (G) => {
    if (!a) return;
    const Z = a.catalog[G]?.name ?? G;
    _(true);
    try {
      const iA = await oA.del(`/api/home/${e}/furniture/${encodeURIComponent(G)}`);
      r(iA.house), pe(`${Z}收進收納了`, "ok");
    } catch (iA) {
      const tA = cE(iA);
      tA?.house && r(tA.house), pe(tA ? CV(tA, de, a.grid.maxPerRoom) : "沒有連上，等一下再試一次", "error");
    } finally {
      _(false);
    }
  }, yA = async (G) => {
    const Z = J;
    if (Z) {
      O(true);
      try {
        const iA = await oA.post(`/api/home/${e}/opinion/${encodeURIComponent(Z.op.id)}`, { choice: G });
        r(iA.house), R({ ...Z, phase: "done", answer: iA, choice: G }), vA(iA.styleEvents, iA.house);
      } catch (iA) {
        const tA = m_A(iA, Z.op, Z.itemName);
        tA.house && r(tA.house), R({ ...Z, phase: "failed", failText: tA.text, expired: tA.expired });
      } finally {
        O(false);
      }
    }
  }, gA = () => {
    BA(null), mA(null), oA.get(`/api/characters/${e}/album`).then((G) => BA(G.cards ?? [])).catch(() => mA("回憶冊暫時打不開"));
  }, YA = async (G) => {
    V(true);
    try {
      r(await oA.post(`/api/home/${e}/wall`, { memoryId: G })), rA(false), _A.toast({ title: "掛上牆了", body: "客廳的回憶牆多了一個相框", page: true });
    } catch (Z) {
      mA(cE(Z)?.error ?? "沒有掛上去，等一下再試一次");
    } finally {
      V(false);
    }
  }, eA = async (G) => {
    V(true);
    try {
      r(await oA.del(`/api/home/${e}/wall/${encodeURIComponent(G.memoryId)}`));
    } catch (Z) {
      _A.toast({ title: "沒有取下來", body: cE(Z)?.error ?? "等一下再試一次" });
    } finally {
      V(false);
    }
  }, k = async (G) => {
    if (!G.conversationId) return;
    let Z = null;
    if (G.sourceMessageId) try {
      const tA = await oA.get(`/api/memories/${encodeURIComponent(G.memoryId)}/detail`);
      tA.source && tA.source.messageId === G.sourceMessageId && (Z = tA.source.at);
    } catch {
    }
    const iA = y_A(G, Z);
    iA && A(iA);
  }, v = () => {
    B("warm"), requestAnimationFrame(() => EA.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, F = a?.pending && !J ? a.pending : null;
  return o.jsxs("div", { className: "page no-tab hs", children: [o.jsxs("div", { className: "hs-sticky", children: [o.jsx(ai, { title: `和 ${t.name} 的小家`, meta: DA ? "晚上了，窗邊的燈還亮著" : "打開就能回來", right: i && o.jsx("button", { className: "icon-btn", "aria-label": "聊天", onClick: () => A(`/chat/${i.id}`), children: o.jsx(Sr, { size: 20 }) }) }), a && o.jsx(b_A, { stats: a.stats, warmth: a.warmth, result: S, onWarmth: v })] }), o.jsx(M.Suspense, { fallback: o.jsx("div", { className: "r3d-loading", children: "房間的燈正在亮起來…" }), children: a ? o.jsx(j_A, { characterId: e, name: t.name, house: a, extras: n.room, room: g, onRoomChange: I, onHouse: r, onInteract: (G) => {
    Fe(G);
  }, interactLine: L, onOpinion: (G) => Ae(G), onResult: (G) => vA(G.styleEvents, G.house), onFrame: (G) => {
    const Z = a.wall.find((iA) => iA.memoryId === G);
    Z && k(Z);
  }, onNotes: () => {
    B("notes"), document.querySelector(".page")?.scrollTo({ top: 9999, behavior: "smooth" });
  } }) : o.jsx("div", { className: "r3d-loading", children: "房間的燈正在亮起來…" }) }), a && F && o.jsxs("div", { className: "hs-pending", role: "status", children: [o.jsx("p", { children: joA(F, ne, a.catalog[F.key]?.name ?? F.key, FC(a, F.room)) }), o.jsx("button", { type: "button", className: "btn hs-btn primary", onClick: () => Ae(F), children: "看看" })] }), o.jsxs("div", { className: "page-pad", style: { paddingTop: 16 }, children: [o.jsx("div", { className: "hs-tabs", ref: EA, children: o.jsx(fs, { value: C, onChange: B, options: [{ value: "room", label: "布置" }, { value: "warm", label: "溫度" }, { value: "notes", label: `留言匣 ${n.notes.length || ""}` }, { value: "mail", label: `信箱 ${c || ""}` }, { value: "sound", label: "環境音" }] }) }), C === "room" && o.jsxs("div", { className: "hs-panels", children: [a && o.jsx(N_A, { house: a, room: g, busy: W, message: q, onPlace: (G) => {
    Me(G);
  }, onPutAway: (G) => {
    Te(G);
  } }), a && o.jsx(L_A, { house: a, room: g, taName: ne, notice: P, onDismiss: () => z(null) }), o.jsxs("div", { children: [o.jsx("div", { className: "section-title", children: "小家清單（舊版）" }), o.jsxs("button", { className: "btn primary block", onClick: () => d(true), children: [o.jsx(ks, { size: 16 }), " 放一樣東西"] }), o.jsxs("div", { className: "chips", style: { marginTop: 12 }, children: [n.placed.length === 0 && o.jsx("span", { className: "small muted", children: "還沒有東西。也可以在聊天裡說「我們來布置小家吧」，TA 會自己放東西。" }), n.placed.map((G) => {
    const Z = n.catalog.items.find((iA) => iA.id === G.id);
    return Z ? o.jsxs("span", { className: "chip", children: [Z.emoji, " ", Z.name, Z.gift && o.jsx("span", { className: `home-gift ${Z.gift}`, children: Z.gift === "ta" ? "♥ TA 送的" : Z.gift === "you" ? "你送的" : "你買的" }), " ", o.jsx("span", { className: "muted small", children: G.by === "user" ? "你放的" : "TA 放的" })] }, G.id) : null;
  })] })] })] }), C === "warm" && a && o.jsxs("div", { className: "hs-panels", children: [o.jsx(M_A, { warmth: a.warmth, frames: a.wall.length, taName: ne, ui: a.ui }), o.jsx(F_A, { frames: a.wall, max: a.wallMax, busy: IA, onOpen: (G) => {
    k(G);
  }, onUnhang: (G) => {
    eA(G);
  }, onPick: () => {
    rA(true), gA();
  } }), o.jsx(S_A, { stats: a.stats })] }), C === "notes" && o.jsxs("div", { style: { marginTop: 14 }, children: [o.jsxs("div", { className: "row", style: { marginBottom: 14 }, children: [o.jsx("input", { className: "input", value: f, onChange: (G) => m(G.target.value), placeholder: "留一張紙條給 TA" }), o.jsx("button", { className: "btn primary", disabled: !f.trim(), onClick: async () => {
    s(await oA.post(`/api/home/${e}/notes`, { text: f })), m(""), _A.toast({ title: "紙條放進留言匣了", body: "TA 過一陣子會看到，回你一張" });
  }, children: "留下" })] }), n.notes.length === 0 && o.jsx("p", { className: "small muted center", children: "留言匣是空的。" }), n.notes.map((G) => o.jsxs("div", { className: `note ${G.from === "user" ? "mine" : "theirs"}`, children: [o.jsxs("div", { className: "who", children: [G.from === "user" ? "你" : t.name, "・", Mr(G.at)] }), G.text] }, G.id))] }), C === "mail" && o.jsx(U_A, { characterId: e, name: t.name }), C === "sound" && o.jsxs("div", { className: "card", style: { marginTop: 14 }, children: [n.catalog.sounds.map((G) => o.jsxs("div", { className: "mixer-row", children: [o.jsx("span", { className: "small", children: G.name }), o.jsx("input", { className: "slider", type: "range", min: 0, max: 1, step: 0.05, value: p[G.id] ?? 0, onChange: (Z) => se(G.id, Number(Z.target.value)), "aria-label": G.name }), o.jsx("button", { className: "icon-btn", "aria-label": p[G.id] ? "關掉" : "打開", onClick: () => se(G.id, p[G.id] ? 0 : 0.6), children: p[G.id] ? o.jsx(paA, { size: 16 }) : o.jsx(VJA, { size: 16, color: "var(--ink-3)" }) })] }, G.id)), o.jsx("p", { className: "small muted", style: { marginBottom: 0 }, children: "可以同時開好幾種。離開小家就會停。" })] })] }), o.jsx(v_A, { view: J, taName: ne, busy: Y, onAnswer: (G) => {
    yA(G);
  }, onClose: () => R(null) }), a && o.jsx(x_A, { open: nA, cards: CA ? D_A(CA, a.wall) : null, error: hA, busy: IA, onClose: () => rA(false), onHang: (G) => {
    YA(G);
  }, onRetry: gA }), o.jsx(Ot, { open: E, onClose: () => d(false), title: "放什麼呢", children: o.jsx("div", { className: "dress-grid", children: n.catalog.items.map((G) => o.jsxs("button", { className: `dress-item ${FA.has(G.id) ? "on" : ""}`, onClick: async () => {
    if (FA.has(G.id)) s(await oA.post(`/api/home/${e}/remove`, { itemId: G.id }));
    else {
      const Z = await oA.post(`/api/home/${e}/place`, { itemId: G.id });
      s(Z), d(false);
      const iA = YoA(Z, G.id, G.name, t.name);
      if (_A.toast({ title: iA.kind === "placed" ? `${iA.title} ${G.emoji}` : iA.title, body: iA.body }), iA.kind === "pending" && Z.pendingOpinion?.key === G.id) {
        const tA = await oA.get(`/api/home/${e}/house`).catch(() => null);
        tA && (aA.current = uV(tA.now, Date.now()), r(tA), tA.pending?.id === Z.pendingOpinion.id && Ae(tA.pending, tA));
        return;
      }
    }
    te();
  }, children: [o.jsx("span", { style: { fontSize: 30 }, children: G.emoji }), G.name, G.gift && o.jsx("span", { className: `home-gift ${G.gift}`, children: G.gift === "ta" ? "♥ TA 送的" : G.gift === "you" ? "你送的" : "你買的" })] }, G.id)) }) })] });
}
const O_A = { message: "💬", call: "📞", tool: "✦", memory: "📔", order: "🛵", post: "📝", home: "🏠", diary: "📖", plan: "⏰", gift: "🧧", system: "🛡️", life: "🌿", artifact: "✍️" };
function H_A(e) {
  return O_A[e] ?? "•";
}
function hV() {
  const { id: e } = Zo(), A = Lt((C) => C.boot?.characters ?? NQ), [t, i] = M.useState([]), [n, s] = M.useState(e ?? ""), [a, r] = M.useState({});
  M.useEffect(() => {
    oA.get(`/api/footprints${n ? `?characterId=${n}` : ""}`).then(i);
  }, [n]);
  const g = /* @__PURE__ */ new Map();
  for (const C of t) {
    const B = new Date(C.createdAt).toLocaleDateString("zh-TW", { month: "long", day: "numeric", weekday: "short" });
    g.set(B, [...g.get(B) ?? [], C]);
  }
  const I = (C) => A.find((B) => B.id === C)?.name ?? "系統";
  return o.jsxs("div", { className: "page no-tab", children: [o.jsx(ai, { title: "生活足跡", meta: "TA 們不在你眼前的時候，也在過日子" }), o.jsxs("div", { className: "page-pad", style: { paddingTop: 12 }, children: [o.jsxs("div", { className: "chips", style: { marginBottom: 12 }, children: [o.jsx("button", { className: `chip ${n ? "" : "on"}`, onClick: () => s(""), children: "全部" }), A.map((C) => o.jsx("button", { className: `chip ${n === C.id ? "on" : ""}`, onClick: () => s(C.id), children: C.name }, C.id))] }), t.length === 0 && o.jsx(so, { icon: "👣", children: "還沒有足跡。TA 主動找你、打電話、記下事情時都會留在這裡。" }), [...g.entries()].map(([C, B]) => {
    const c = a[C] || B.length <= 3, E = c ? B : B.slice(0, 1);
    return o.jsxs("div", { children: [o.jsx("div", { className: "section-title", children: C }), E.map((d) => o.jsxs("div", { className: "fp", children: [o.jsxs("div", { className: "h", children: [H_A(d.kind), " ", I(d.characterId), "・", d.title] }), o.jsx("div", { className: "d", children: new Date(d.createdAt).toLocaleString("zh-TW", { year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" }) }), d.detail && o.jsx("div", { className: "b", children: d.detail })] }, d.id)), !c && o.jsxs("button", { className: "btn ghost sm", onClick: () => r((d) => ({ ...d, [C]: true })), children: [o.jsx(kQ, { size: 14 }), " 展開其餘 ", B.length - 1, " 則"] })] }, C);
  })] })] });
}
return { T_A, hV };
}
