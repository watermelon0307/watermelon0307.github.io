// The shell retains the React instance, session and database.
export const inputs = "$Y AT AaA BM BaA Bp CT Ci Ct EM EaA Ep Ft GY GaA Hi IT JaA Jl Jn KC KsA LaA Lt M Mc Mr Ol Ot RE RQ RjA S7 SaA Sc Tl UaA Vf Vl Vs WC XY Xi Yl Zo _A b7 baA caA eG eT eaA ee ff fs go iG jaA kQ kb ks ma maA nT o oA oaA ohA paA pr rT raA rhA rn sT saA tG tJ taA uD uT vE vQ wn wr yb ywProviderModels";
export function create({$Y, AT, AaA, BM, BaA, Bp, CT, Ci, Ct, EM, EaA, Ep, Ft, GY, GaA, Hi, IT, JaA, Jl, Jn, KC, KsA, LaA, Lt, M, Mc, Mr, Ol, Ot, RE, RQ, RjA, S7, SaA, Sc, Tl, UaA, Vf, Vl, Vs, WC, XY, Xi, Yl, Zo, _A, b7, baA, caA, eG, eT, eaA, ee, ff, fs, go, iG, jaA, kQ, kb, ks, ma, maA, nT, o, oA, oaA, ohA, paA, pr, rT, raA, rhA, rn, sT, saA, tG, tJ, taA, uD, uT, vE, vQ, wn, wr, yb, ywProviderModels}) {
function FB(e) {
  return `url("${KsA(e)}")`;
}
function ZsA(e) {
  let A = e >>> 0 || 1;
  return () => {
    A = A + 1831565813 >>> 0;
    let t = A;
    return t = Math.imul(t ^ t >>> 15, t | 1), t ^= t + Math.imul(t ^ t >>> 7, t | 61), ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function qq(e, A = 220) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${A}" height="${A}">
    <filter id="f" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency=".16" numOctaves="2" seed="11" stitchTiles="stitch" result="n"/>
      <feDiffuseLighting in="n" surfaceScale="2.4" diffuseConstant="1" lighting-color="#fff" result="l">
        <feDistantLight azimuth="225" elevation="52"/>
      </feDiffuseLighting>
      <feColorMatrix in="l" type="matrix" values="${e === "light" ? "0 0 0 0 1 0 0 0 0 1 0 0 0 0 1" : "0 0 0 0 .16 0 0 0 0 .26 0 0 0 0 .4"} ${e === "light" ? "2.6 0 0 0 -1.62" : "-2.4 0 0 0 1.22"}"/>
    </filter>
    <rect width="100%" height="100%" filter="url(#f)"/>
  </svg>`;
}
function Vq(e, A, t = 300, i = 420) {
  const n = ZsA(e), s = [];
  for (let a = 0; a < A; a++) {
    const r = n() < 0.16, g = r ? 5 + n() * 5 : 1.4 + n() * 2.6, I = g + 2 + n() * (t - 2 * g - 4), C = g + 2 + n() * (i - 2 * g - 4), B = g * (1.05 + n() * 0.16);
    s.push(`<g transform="translate(${I.toFixed(1)} ${C.toFixed(1)})"><ellipse rx="${g.toFixed(1)}" ry="${B.toFixed(1)}" fill="url(#b)"/><ellipse rx="${g.toFixed(1)}" ry="${B.toFixed(1)}" fill="url(#s)"/><ellipse rx="${g.toFixed(1)}" ry="${B.toFixed(1)}" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="${r ? 0.8 : 0.5}"/>` + (g > 2.2 ? `<ellipse cx="${(-g * 0.36).toFixed(1)}" cy="${(-B * 0.42).toFixed(1)}" rx="${(g * 0.22).toFixed(1)}" ry="${(g * 0.14).toFixed(1)}" fill="#fff" fill-opacity=".9"/>` : "") + "</g>");
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${t}" height="${i}">
    <defs>
      <radialGradient id="b" cx="50%" cy="62%" r="60%">
        <stop offset="0" stop-color="#fff" stop-opacity=".5"/>
        <stop offset=".7" stop-color="#fff" stop-opacity=".16"/>
        <stop offset="1" stop-color="#fff" stop-opacity=".05"/>
      </radialGradient>
      <linearGradient id="s" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#000" stop-opacity=".2"/>
        <stop offset=".55" stop-color="#000" stop-opacity="0"/>
      </linearGradient>
    </defs>
    ${s.join("")}
  </svg>`;
}
function Pq(e, A = 360) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${A}" height="${A}">
    <filter id="c" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
      <feTurbulence type="turbulence" baseFrequency=".012 .017" numOctaves="2" seed="${e}" stitchTiles="stitch"/>
      <feColorMatrix type="matrix" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 -6.5 0 0 0 1.12"/>
      <feGaussianBlur stdDeviation=".7"/>
    </filter>
    <rect width="100%" height="100%" filter="url(#c)"/>
  </svg>`;
}
function jjA(e, A = 0.42) {
  const t = [];
  for (let i = 0; i < 10; i++) {
    const n = Math.PI / 5 * i - Math.PI / 2, s = i % 2 === 0 ? e : e * A;
    t.push(`${(Math.cos(n) * s).toFixed(2)},${(Math.sin(n) * s).toFixed(2)}`);
  }
  return t.join(" ");
}
function qsA(e, A) {
  const t = ZsA(e);
  return Array.from({ length: A }, (i, n) => ({ x: 4 + t() * 92, y: 3 + t() * 94, size: 7 + t() * 9, tone: t(), twinkle: n % 3 === 0, delay: Number((t() * 6).toFixed(1)) }));
}
const _jA = ee("ArrowDown", [["path", { d: "M12 5v14", key: "s699le" }], ["path", { d: "m19 12-7 7-7-7", key: "1idqje" }]]);
const KjA = ee("ArrowUp", [["path", { d: "m5 12 7-7 7 7", key: "hav0vg" }], ["path", { d: "M12 19V5", key: "x0mq9r" }]]);
const zjA = ee("Bike", [["circle", { cx: "18.5", cy: "17.5", r: "3.5", key: "15x4ox" }], ["circle", { cx: "5.5", cy: "17.5", r: "3.5", key: "1noe27" }], ["circle", { cx: "15", cy: "5", r: "1", key: "19l28e" }], ["path", { d: "M12 17.5V14l-3-3 4-3 2 3h2", key: "1npguv" }]]);
const eJA = ee("Clock", [["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }], ["polyline", { points: "12 6 12 12 16 14", key: "68esgv" }]]);
const iaA = ee("Dice5", [["rect", { width: "18", height: "18", x: "3", y: "3", rx: "2", ry: "2", key: "1m3agn" }], ["path", { d: "M16 8h.01", key: "cr5u4v" }], ["path", { d: "M8 8h.01", key: "1e4136" }], ["path", { d: "M8 16h.01", key: "18s6g9" }], ["path", { d: "M16 16h.01", key: "1f9h7w" }], ["path", { d: "M12 12h.01", key: "1mp3jc" }]]);
const hJA = ee("ImageDown", [["path", { d: "M10.3 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10l-3.1-3.1a2 2 0 0 0-2.814.014L6 21", key: "9csbqa" }], ["path", { d: "m14 19 3 3v-5.5", key: "9ldu5r" }], ["path", { d: "m17 22 3-3", key: "1nkfve" }], ["circle", { cx: "9", cy: "9", r: "2", key: "af1f0g" }]]);
const yJA = ee("Lightbulb", [["path", { d: "M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5", key: "1gvzjb" }], ["path", { d: "M9 18h6", key: "x1upvd" }], ["path", { d: "M10 22h4", key: "ceow96" }]]);
const vJA = ee("PhoneMissed", [["line", { x1: "22", x2: "16", y1: "2", y2: "8", key: "1xzwqn" }], ["line", { x1: "16", x2: "22", y1: "2", y2: "8", key: "13zxdn" }], ["path", { d: "M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z", key: "foiqr5" }]]);
const xJA = ee("Reply", [["polyline", { points: "9 17 4 12 9 7", key: "hvgpf2" }], ["path", { d: "M20 18v-2a4 4 0 0 0-4-4H4", key: "5vmcpk" }]]);
const UJA = ee("Scissors", [["circle", { cx: "6", cy: "6", r: "3", key: "1lh9wr" }], ["path", { d: "M8.12 8.12 12 12", key: "1alkpv" }], ["path", { d: "M20 4 8.12 15.88", key: "xgtan2" }], ["circle", { cx: "6", cy: "18", r: "3", key: "fqmcym" }], ["path", { d: "M14.8 14.8 20 20", key: "ptml3r" }]]);
const OJA = ee("Smartphone", [["rect", { width: "14", height: "20", x: "5", y: "2", rx: "2", ry: "2", key: "1yt0o3" }], ["path", { d: "M12 18h.01", key: "mhygvu" }]]);
function k1A(e, A) {
  M.useEffect(() => _A.onEvent((t) => {
    t.type === "stage_up" && (!e || t.characterId === e) && A({ characterId: t.characterId, stage: t.stage, stageName: t.stageName });
  }), [e]);
}
function R1A(e) {
  return e?.enabled ? `presence-${e.presence}` : "";
}
let ny = null;
function F1A(e) {
  let A = 0;
  for (const t of e) A = (A * 31 + t.codePointAt(0)) % 360;
  return A;
}
const Q8 = ["linear-gradient(135deg, #6d5bd0, #2f2a5e)", "linear-gradient(135deg, #e0748c, #6b2f4f)", "linear-gradient(135deg, #3f8fd8, #1c3b6b)", "linear-gradient(135deg, #e39a55, #7a3b2a)", "linear-gradient(135deg, #3aa59a, #1d4a52)", "linear-gradient(135deg, #8b6fd6, #c2618f)"];
function x1A(e) {
  return e.artwork ? { backgroundImage: `url(${e.artwork})` } : { background: Q8[F1A(e.title + (e.artist ?? "")) % Q8.length] };
}
function MaA(e) {
  const A = M.useRef(null), [t, i] = M.useState(false), [n, s] = M.useState(0);
  return M.useEffect(() => () => A.current?.pause(), []), { playing: t, progress: n, toggle: () => {
    if (e) {
      if (!A.current) {
        const r = new Audio(e);
        r.ontimeupdate = () => s(r.duration ? r.currentTime / r.duration : 0), r.onplay = () => i(true), r.onpause = () => i(false), r.onended = () => {
          i(false), s(0);
        }, A.current = r;
      }
      if (!A.current.paused) {
        A.current.pause();
        return;
      }
      ny && ny !== A.current && ny.pause(), ny = A.current, A.current.play().catch(() => i(false));
    }
  } };
}
function G1A({ song: e, mine: A, note: t }) {
  const { playing: i, progress: n, toggle: s } = MaA(e.previewUrl), a = [e.artist, e.album].filter(Boolean).join(" · ");
  return o.jsxs("div", { className: `song ${i ? "playing" : ""}`, children: [o.jsx("div", { className: "art-bg", style: x1A(e) }), o.jsxs("div", { className: "body", children: [o.jsx("div", { className: `art ${e.artwork ? "" : "vinyl"}`, style: e.artwork ? { backgroundImage: `url(${e.artwork})` } : void 0 }), o.jsxs("div", { className: "info", children: [o.jsx("div", { className: "kicker", children: A ? "你分享的歌" : "分享了一首歌" }), o.jsx("div", { className: "t", children: e.title }), a && o.jsx("div", { className: "a", children: a })] }), e.previewUrl && o.jsx("button", { className: "play", onClick: s, "aria-label": i ? "暫停試聽" : "試聽 30 秒", children: i ? o.jsx(rT, { size: 17, fill: "currentColor" }) : o.jsx(vQ, { size: 17, fill: "currentColor", style: { marginLeft: 2 } }) })] }), e.previewUrl && o.jsx("div", { className: "bar", style: { "--p": `${Math.round(n * 100)}%` }, children: o.jsx("i", {}) }), t && o.jsxs("div", { className: "memo", children: ["「", t, "」"] }), o.jsxs("div", { className: "links", children: [o.jsx("a", { href: e.links.apple, target: "_blank", rel: "noreferrer", children: "Apple Music" }), o.jsx("a", { href: e.links.spotify, target: "_blank", rel: "noreferrer", children: "Spotify" }), o.jsx("a", { href: e.links.youtube, target: "_blank", rel: "noreferrer", children: "YouTube" })] })] });
}
const U1A = { frost: { "--cs-frost-light": FB(qq("light")), "--cs-frost-shade": FB(qq("shade")) }, raindrop: { "--cs-rain-a": FB(Vq(7, 46, 300, 420)), "--cs-rain-b": FB(Vq(23, 30, 380, 520)) }, caustic: { "--cs-caus-a": FB(Pq(4, 360)), "--cs-caus-b": FB(Pq(9, 520)) } }, j1A = jjA(9), J1A = qsA(5, 24), Y1A = qsA(12, 14), d8 = "M50 86 C20 62 4 46 4 27 C4 13 15 4 27 4 C37 4 45 9 50 18 C55 9 63 4 73 4 C85 4 96 13 96 27 C96 46 80 62 50 86 Z";
function h8({ list: e, scale: A = 1 }) {
  return o.jsx(o.Fragment, { children: e.map((t, i) => o.jsx("svg", { className: `cs-star cs-bg ${t.twinkle ? "tw" : ""} ${t.tone < 0.42 ? "dim" : ""}`, viewBox: "-10 -10 20 20", style: { left: `${t.x}%`, top: `${t.y}%`, width: t.size * A, height: t.size * A, opacity: 0.5 + t.tone * 0.45, animationDelay: `-${t.delay}s` }, children: o.jsx("polygon", { points: j1A, fill: "currentColor" }) }, i)) });
}
function Wv({ className: e, d: A }) {
  return o.jsx("div", { className: `cs-wave ${e}`, children: o.jsx("svg", { viewBox: "0 0 1200 200", preserveAspectRatio: "none", fill: "currentColor", children: o.jsx("path", { d: A }) }) });
}
const T1A = "M0 60 C150 20 300 100 600 60 C750 20 900 100 1200 60 V200 H0 Z", O1A = "M0 70 C100 110 200 30 300 70 C400 110 500 30 600 70 C700 110 800 30 900 70 C1000 110 1100 30 1200 70 V200 H0 Z", H1A = "M0 50 C75 80 225 20 300 50 C375 80 525 20 600 50 C675 80 825 20 900 50 C975 80 1125 20 1200 50 V200 H0 Z";
function _1A() {
  return o.jsxs(o.Fragment, { children: [o.jsxs("svg", { className: "cs-doodle d1", viewBox: "0 0 60 60", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", children: [o.jsx("path", { d: "M30 54V26" }), o.jsx("path", { d: "M30 34c-2-10-10-14-18-12 0 9 7 15 18 12Z" }), o.jsx("path", { d: "M30 28c1-10 8-15 17-14 1 9-5 16-17 14Z" })] }), o.jsxs("svg", { className: "cs-doodle d2", viewBox: "0 0 60 60", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", children: [o.jsx("path", { d: "M12 26h30v12a12 12 0 0 1-12 12h-6a12 12 0 0 1-12-12Z" }), o.jsx("path", { d: "M42 30h4a5 5 0 0 1 0 10h-4" }), o.jsx("path", { d: "M22 18c-2-3 2-5 0-8M32 18c-2-3 2-5 0-8" })] })] });
}
function W1A({ style: e, scan: A }) {
  if (e === "default") return null;
  let t = null;
  return e === "ink" ? t = o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "cs-cloud" }), o.jsx("div", { className: "cs-grain" })] }) : e === "paper" ? t = o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "cs-cloud" }), o.jsx("div", { className: "cs-grain" }), o.jsx("div", { className: "cs-scan" })] }) : e === "glass" ? t = o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "cs-blob b1" }), o.jsx("div", { className: "cs-blob b2" }), o.jsx("div", { className: "cs-blob b3" })] }) : e === "dream" ? t = o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "cs-blob b1" }), o.jsx("div", { className: "cs-blob b2" }), o.jsx("div", { className: "cs-blob b3" }), o.jsx("div", { className: "cs-caustic" }), o.jsx("div", { className: "cs-float f1" }), o.jsx("div", { className: "cs-float f2" }), o.jsx("div", { className: "cs-float f3" }), o.jsx("div", { className: "cs-grain" }), A && o.jsx("div", { className: "cs-scan" })] }) : e === "neon" ? t = o.jsx("div", { className: "cs-holo" }) : e === "morandi" ? t = o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "cs-grain" }), o.jsx(_1A, {})] }) : e === "terminal" ? t = o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "cs-sweep" }), o.jsx("div", { className: "cs-crt" }), o.jsx("div", { className: "cs-scan" })] }) : e === "tide" ? t = o.jsxs(o.Fragment, { children: [o.jsx(Wv, { className: "w1", d: T1A }), o.jsx(Wv, { className: "w2", d: O1A }), o.jsx(Wv, { className: "w3", d: H1A }), o.jsx("div", { className: "cs-glint g1" }), o.jsx("div", { className: "cs-glint g2" }), o.jsx("div", { className: "cs-glint g3" }), o.jsx("div", { className: "cs-glint g4" }), o.jsx("div", { className: "cs-drop p1" }), o.jsx("div", { className: "cs-drop p2" }), o.jsx("div", { className: "cs-drop p3" }), o.jsx("div", { className: "cs-grain" })] }) : e === "frost" ? t = o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "cs-frost-shade cs-bg" }), o.jsx("div", { className: "cs-frost-light cs-bg" })] }) : e === "raindrop" ? t = o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "cs-rain a cs-bg" }), o.jsx("div", { className: "cs-rain b cs-bg" }), o.jsx("i", { className: "cs-slide s1 cs-bg" }), o.jsx("i", { className: "cs-slide s2 cs-bg" }), o.jsx("i", { className: "cs-slide s3 cs-bg" })] }) : e === "dotgrid" ? t = o.jsx("div", { className: "cs-grain" }) : e === "caustic" ? t = o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "cs-caus a cs-bg" }), o.jsx("div", { className: "cs-caus b cs-bg" }), o.jsx("div", { className: "cs-grain" })] }) : e === "aura" ? t = o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "cs-aura-blob b1 cs-bg" }), o.jsx("div", { className: "cs-aura-blob b2 cs-bg" }), o.jsx("svg", { className: "cs-aura-heart h1 cs-bg", viewBox: "0 0 100 90", children: o.jsx("path", { d: d8 }) }), o.jsx("svg", { className: "cs-aura-heart h2 cs-bg", viewBox: "0 0 100 90", children: o.jsx("path", { d: d8 }) }), o.jsx(h8, { list: J1A })] }) : e === "cyber" ? t = o.jsx("div", { className: "cs-scan" }) : e === "starfog" ? t = o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "cs-fog f1 cs-bg" }), o.jsx("div", { className: "cs-fog f2 cs-bg" }), o.jsx(h8, { list: Y1A, scale: 0.95 })] }) : e === "midnight-purple" || e === "frosty" ? t = o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "cs-blob b1" }), o.jsx("div", { className: "cs-blob b2" })] }) : e === "midnight-blue" || e === "seaside" || e === "bunny" || e === "morning-mist" ? t = o.jsx("div", { className: "cs-grain" }) : e === "green-apple" ? t = o.jsx("div", { className: "cs-apple" }) : e === "cutie" && (t = o.jsxs(o.Fragment, { children: [o.jsx("span", { className: "cs-confetti c1", children: "🍓" }), o.jsx("span", { className: "cs-confetti c2", children: "🌷" }), o.jsx("span", { className: "cs-confetti c3", children: "⭐" })] })), t ? o.jsx("div", { className: "cs-layers", style: U1A[e], "aria-hidden": true, children: t }) : null;
}
function K1A({ stageName: e, percent: A }) {
  const [t, i] = M.useState(() => /* @__PURE__ */ new Date());
  M.useEffect(() => {
    const r = window.setInterval(() => i(/* @__PURE__ */ new Date()), 3e4);
    return () => window.clearInterval(r);
  }, []);
  const n = `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`, s = A == null ? null : Math.max(0, Math.min(100, Math.round(A))), a = s === null ? "" : "▮".repeat(Math.round(s / 10)) + "▯".repeat(10 - Math.round(s / 10));
  return o.jsxs("div", { className: "cs-status", "aria-hidden": true, children: [o.jsxs("span", { children: ["LINK ", o.jsx("b", { children: "OK" }), " · ", n] }), e && o.jsxs("span", { children: [e, " ", o.jsx("b", { children: a }), " ", s, "%"] })] });
}
function Z1A({ text: e }) {
  const A = [...e], t = typeof window < "u" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches, [i, n] = M.useState(t ? A.length : 0);
  M.useEffect(() => {
    if (t) return;
    const a = Math.max(1, Math.ceil(A.length / 70)), r = window.setInterval(() => n((g) => g >= A.length ? g : g + a), 28);
    return () => window.clearInterval(r);
  }, [e]);
  const s = i >= A.length;
  return o.jsxs(o.Fragment, { children: [o.jsx("span", { "aria-hidden": !s, children: A.slice(0, i).join("") }), !s && o.jsx("span", { className: "cs-caret", "aria-hidden": true }), !s && o.jsx("span", { className: "sr-only", children: e })] });
}
function q1A() {
  const [e, A] = M.useState([]), t = M.useCallback((n, s) => {
    const a = Date.now() + Math.random();
    A((r) => [...r, { id: a, x: n, y: s }]), window.setTimeout(() => A((r) => r.filter((g) => g.id !== a)), 1700);
  }, []);
  return { ripples: e.map((n) => o.jsx("span", { className: "cs-ripple", style: { left: n.x, top: n.y }, "aria-hidden": true }, n.id)), fire: t };
}
function V1A({ open: e, onClose: A, ...t }) {
  return o.jsxs(Ot, { open: e, onClose: A, title: "聊天室風格", children: [o.jsx("div", { className: "cs-in-sheet", children: o.jsx(LaA, { ...t }) }), o.jsx("p", { className: "small muted cs-desc", children: "想用自己的圖當背景：在「聊天設定 → 聊天桌布」上傳，風格的氣泡和字色會疊在你的圖上。" })] });
}
const P1A = [{ open: "「", close: "」", kind: "say" }, { open: "『", close: "』", kind: "say" }, { open: "“", close: "”", kind: "say" }, { open: '"', close: '"', kind: "say" }, { open: "（", close: "）", kind: "act" }, { open: "(", close: ")", kind: "act" }, { open: "*", close: "*", kind: "act" }], z1A = 400;
function X1A(e) {
  return /[぀-ヿ㐀-鿿]/.test(e) || /[A-Za-z]{3,}/.test(e);
}
function $1A(e, A, t) {
  const i = Math.min(e.length, A + z1A);
  if (t.open === t.close) {
    const s = e.indexOf(t.close, A + 1);
    return s >= 0 && s < i ? s : -1;
  }
  let n = 0;
  for (let s = A; s < i; s++) {
    const a = e[s];
    if (a === t.open) n++;
    else if (a === t.close && (n--, n === 0)) return s;
  }
  return -1;
}
function AYA(e) {
  const A = [];
  let t = "";
  const i = () => {
    t && A.push({ kind: "plain", text: t }), t = "";
  };
  let n = 0;
  for (; n < e.length; ) {
    const a = P1A.find((r) => r.open === e[n]);
    if (a) {
      const r = $1A(e, n, a), g = r > n ? e.slice(n + 1, r) : "";
      if (r > n + 1 && !/\n\s*\n/.test(g) && (a.kind === "say" || (a.open === "*" ? !/^\s|\s$|\n/.test(g) && g.length <= 200 : X1A(g)))) {
        i(), A.push({ kind: a.kind, text: e.slice(n, r + 1) }), n = r + 1;
        continue;
      }
    }
    t += e[n], n++;
  }
  i();
  const s = A.filter((a) => a.kind !== "plain" || a.text.trim());
  return s.length === 1 && s[0].kind === "act" ? [{ kind: "plain", text: e }] : A.length ? A : [{ kind: "plain", text: e }];
}
function eYA({ meta: e }) {
  const A = e ?? {}, t = String(A.name ?? "表情包"), i = String(A.meaning ?? ""), [n, s] = M.useState(false), a = i ? `${t}（${i}）` : t;
  return n || typeof A.url != "string" ? o.jsxs("div", { className: "stk-fallback", children: ["[", t, "]"] }) : o.jsx("img", { className: "stk-img", src: A.url, alt: a, title: a, loading: "lazy", onError: () => s(true) });
}
function tYA({ image: e, caption: A }) {
  const [t, i] = M.useState(false);
  return typeof e != "string" || !e || t ? o.jsx("div", { className: "shot", "aria-hidden": true }) : o.jsx("a", { className: "shot has-img", href: e, target: "_blank", rel: "noreferrer", "aria-label": `看大圖：${A}`, children: o.jsx("img", { src: e, alt: A, loading: "lazy", onError: () => i(true) }) });
}
const sYA = 1440 * 60 * 1e3;
function RaA({ text: e }) {
  const A = M.useMemo(() => AYA(e), [e]);
  return A.length === 1 && A[0].kind === "plain" ? o.jsx(o.Fragment, { children: e }) : o.jsx(o.Fragment, { children: A.map((t, i) => t.kind === "plain" ? t.text : o.jsx("span", { className: t.kind === "say" ? "t-say" : "t-act", children: t.text }, i)) });
}
function f8(e) {
  const { m: A, sender: t, mine: i, group: n, showName: s, meta: a, me: r, nameOf: g, bubbleMine: I, bubbleTheirs: C, playing: B, onPlay: c, onMenu: E, onAvatar: d, onQuote: f, stickers: m, fresh: p, flash: y, preview: S, typewriter: b, starred: L, onSwipeLeft: x, selecting: J, selected: R, onSelect: Y } = e, O = M.useRef(null), P = !!x && !S && !J && (A.kind === "text" || A.kind === "voice") && !A.meta.recalled, [z, q] = M.useState(false), H = M.useRef(null), W = M.useRef(false), _ = i ? "mine" : "theirs", nA = uD(i ? I : C, _), rA = S || !E || J ? {} : { onContextMenu: (cA) => {
    cA.preventDefault(), E(A, cA.currentTarget.getBoundingClientRect());
  }, onTouchStart: (cA) => {
    const aA = cA.currentTarget;
    W.current = false, P && (O.current = { x: cA.touches[0].clientX, y: cA.touches[0].clientY, dx: 0 }), H.current = window.setTimeout(() => {
      W.current = true, navigator.vibrate?.(8), E(A, aA.getBoundingClientRect());
    }, 430);
  }, onTouchEnd: (cA) => {
    H.current && clearTimeout(H.current), W.current && cA.preventDefault();
    const aA = O.current;
    O.current = null;
    const dA = cA.currentTarget;
    dA.classList.remove("ks-swiping"), dA.style.transform = "", aA && aA.dx <= -56 && !W.current && x?.(A);
  }, onTouchMove: (cA) => {
    H.current && clearTimeout(H.current);
    const aA = O.current;
    if (!aA) return;
    const dA = cA.touches[0].clientX - aA.x, xA = cA.touches[0].clientY - aA.y;
    if (Math.abs(xA) > Math.abs(dA) + 6) {
      O.current = null, cA.currentTarget.classList.remove("ks-swiping"), cA.currentTarget.style.transform = "";
      return;
    }
    aA.dx = dA, dA < 0 && (cA.currentTarget.classList.add("ks-swiping"), cA.currentTarget.style.transform = `translateX(${Math.max(dA, -72)}px)`);
  } };
  if (A.meta.recalled) return o.jsxs("div", { className: "recall-line", children: [i ? "你" : g(A.sender), " 撤回了一則訊息"] });
  if (A.kind === "system") return o.jsx("div", { className: "system-line", children: A.content });
  if (A.kind === "tool") return o.jsxs("div", { className: `chip-line ${A.meta.ok === false ? "err" : ""}`, children: [o.jsx(Jn, { size: 13 }), " ", A.content] });
  if (A.kind === "thinking") return o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "chip-line", children: o.jsxs("button", { onClick: () => q((cA) => !cA), "aria-expanded": z, children: [o.jsx(yJA, { size: 13 }), " ", A.content, " ", z ? o.jsx(eaA, { size: 13 }) : o.jsx(kQ, { size: 13 })] }) }), z && o.jsx("div", { className: "think-body", children: String(A.meta.thinking ?? "") })] });
  if (A.kind === "call") {
    const cA = !!A.meta.missed, aA = !!A.meta.declined;
    return o.jsxs("div", { className: `pill-line call-line ${y ? "v4-flash" : ""}`, "data-id": A.id, ...rA, children: [cA ? o.jsx(vJA, { size: 14, color: "var(--danger)" }) : aA ? o.jsx(tG, { size: 14 }) : o.jsx(vE, { size: 14 }), t && !i ? `${t.name}・` : "", A.content, o.jsx("span", { style: { opacity: 0.6 }, children: ma(A.createdAt) })] });
  }
  const CA = A.meta.action;
  if (A.kind === "action" && CA && (CA.type === "poke" || CA.type === "dice" || CA.type === "rps")) return o.jsxs("div", { className: `pill-line ${y ? "v4-flash" : ""}`, "data-id": A.id, ...rA, children: [CA.type === "poke" ? o.jsx(Bp, { size: 14 }) : o.jsx(iaA, { size: 14 }), i && CA.type !== "poke" ? `你${A.content}` : A.content] });
  const BA = A.meta.quote, hA = BA ? o.jsxs("button", { className: "q", onClick: (cA) => {
    cA.stopPropagation(), f?.(BA.id);
  }, children: [o.jsx("b", { children: BA.sender === "user" ? i ? "你自己" : "你" : g(BA.sender) }), o.jsx("span", { children: BA.text })] }) : null;
  let mA;
  A.kind === "action" && CA?.type === "music" ? mA = o.jsx(G1A, { song: A.meta.song ?? Vf(String(CA.title ?? ""), CA.artist ? String(CA.artist) : void 0), mine: i, note: CA.note ? String(CA.note) : void 0 }) : A.kind === "action" && CA ? mA = o.jsx(rYA, { m: A, mine: i }) : A.kind === "image" ? mA = o.jsxs(o.Fragment, { children: [o.jsx("a", { className: "img-bubble", href: A.content, target: "_blank", rel: "noreferrer", children: o.jsx("img", { src: A.content, alt: "圖片", loading: "lazy" }) }), (A.meta.caption || hA) && o.jsxs("div", { ...nA, className: `${nA.className} img-caption`, children: [hA, A.meta.caption ? String(A.meta.caption) : null] })] }) : A.kind === "sticker" ? mA = A.meta.sticker ? o.jsx(eYA, { meta: A.meta.sticker }) : o.jsx("div", { className: "sticker-big", children: m[A.content]?.emoji ?? A.content }) : A.kind === "voice" ? mA = o.jsxs(o.Fragment, { children: [o.jsxs("div", { ...nA, className: `${nA.className} voice-bubble ${B ? "playing" : ""}`, onClick: () => c?.(A), children: [o.jsx(vQ, { size: 15, fill: "currentColor" }), o.jsx("span", { className: "bars", children: Array.from({ length: Math.min(16, 5 + Number(A.meta.durationSec ?? 3)) }, (cA, aA) => o.jsx("i", { style: { height: 5 + aA * 7 % 13 } }, aA)) }), o.jsxs("span", { style: { fontSize: 12.5, opacity: 0.8 }, children: [String(A.meta.durationSec ?? 3), "″"] })] }), !S && (z ? o.jsx("div", { className: "voice-text", children: A.content }) : o.jsx("button", { className: "to-text", onClick: () => q(true), children: "轉文字" }))] }) : tJ(A.content) && !BA ? mA = o.jsx("div", { className: "emoji-big", children: A.content }) : mA = o.jsxs("div", { ...nA, className: `${nA.className} ${A.content.length > 160 ? "long" : ""}`, children: [hA, b && p && !i && !S ? o.jsx(Z1A, { text: A.content }) : o.jsx(RaA, { text: A.content })] });
  const IA = A.meta.reactions ? [...new Set(Object.values(A.meta.reactions))] : [], V = !S && (n === "last" || n === "solo"), EA = A.kind === "text" || A.kind === "voice" || A.kind === "image";
  return o.jsxs("div", { className: `msg ${_} g-${n} ${IA.length ? "has-react" : ""} ${p ? "fresh" : ""} ${y ? "flash" : ""} ${J ? "selecting" : ""} ${R ? "selected" : ""}`, "data-id": A.id, ...J ? { onClickCapture: (cA) => {
    cA.preventDefault(), cA.stopPropagation(), Y?.(A);
  }, ...EA ? { role: "checkbox", "aria-checked": !!R, tabIndex: 0, onKeyDown: (cA) => {
    (cA.key === " " || cA.key === "Enter") && (cA.preventDefault(), Y?.(A));
  } } : {} } : {}, children: [J && !S && EA && o.jsx("span", { className: "ks-check", "aria-hidden": true }), !S && o.jsx("div", { className: "av-slot", children: V && (i ? o.jsx(go, { src: r.avatar, name: r.name, size: 32, frame: r.frame, frameFit: r.frameFit }) : o.jsx(Xi, { ch: t, size: 32, onClick: d })) }), o.jsxs("div", { className: "col", "data-name": i ? void 0 : t?.name, children: [s && !i && t && o.jsx("div", { className: "who", children: t.name }), o.jsxs("div", { className: "bwrap", ...rA, children: [mA, L && !S && o.jsx("span", { className: "ks-star", "aria-label": "已收進摘句本", children: o.jsx(uT, { size: 11, fill: "currentColor" }) }), IA.length > 0 && o.jsx("div", { className: "reacts", "aria-label": `表情回應：${IA.join(" ")}`, children: IA.map((cA) => o.jsx("span", { children: cA }, cA)) })] }), !S && A.meta.os && o.jsx(aYA, { text: A.meta.os }), !S && a && o.jsxs("div", { className: "meta-line", children: [ma(a.time), a.status && o.jsx("span", { className: "read", children: a.status })] })] })] });
}
function aYA({ text: e }) {
  const [A, t] = M.useState(false);
  return o.jsxs("button", { className: `os ${A ? "open" : ""}`, onClick: () => t((i) => !i), "aria-label": A ? "收起心聲" : "看看心聲", children: [o.jsx("span", { className: "lab", children: "心聲" }), o.jsx("span", { className: "t", children: e })] });
}
function oYA({ m: e }) {
  const A = e.meta.action, t = Math.max(1, Math.round(Number(A.day) || 1)), i = typeof A.date == "string" ? A.date : null, [n, s] = M.useState("idle"), a = !!A.claimed || n === "claimed", r = !a && (n === "stale" || Date.now() - e.createdAt > sYA), g = async () => {
    s("claimed");
    try {
      const I = await oA.post("/api/signin/claim");
      i && I.date !== i && (s("stale"), _A.toast({ title: "這張簽到卡過期了", body: `已經幫你簽好今天的：第 ${I.day} 天` }));
    } catch (I) {
      s("idle"), _A.toast({ title: "簽到沒成功", body: I.message });
    }
  };
  return o.jsxs("div", { className: `acard v4-signin ${a ? "claimed" : ""}`, children: [o.jsxs("div", { className: "head", children: [o.jsx("span", { className: "ic", children: o.jsx(AaA, { size: 20 }) }), o.jsxs("div", { children: [o.jsxs("div", { className: "t", children: ["第 ", t, " 天簽到"] }), o.jsx("div", { className: "sub", children: iG(Number(A.reward), A.bonus) })] })] }), o.jsxs("div", { className: "foot", children: [o.jsx("span", { children: "每日簽到" }), a ? o.jsxs("span", { className: "v4-claimed", children: [o.jsx(Sc, { size: 14 }), " 已領取"] }) : r ? o.jsx("span", { className: "v4-stale", children: "已過期" }) : o.jsx("button", { className: "btn primary sm", onClick: (I) => {
    I.stopPropagation(), g();
  }, children: "領取" })] })] });
}
function rYA({ m: e, mine: A }) {
  const t = e.meta.action;
  if (t.type === "signin") return o.jsx(oYA, { m: e });
  if (t.type === "transfer" || t.type === "redpacket") {
    const i = t.type === "redpacket";
    return o.jsxs("div", { className: `acard ${i ? "redpacket" : "transfer"}`, children: [o.jsxs("div", { className: "head", children: [o.jsx("span", { className: "ic", children: i ? o.jsx(Jl, { size: 20 }) : o.jsx(Ep, { size: 20 }) }), o.jsxs("div", { children: [o.jsxs("div", { className: "amt", children: [String(t.amount), " 元"] }), o.jsx("div", { className: "sub", children: String(t.note || (i ? "恭喜發財" : "轉帳")) })] })] }), o.jsxs("div", { className: "foot", children: [o.jsx("span", { children: i ? "紅包" : "轉帳" }), o.jsx("span", { children: A ? t.status === "returned" ? "TA 退回來了" : t.status === "received" ? "TA 收下了" : "已轉給 TA" : "已存入你的錢包" })] })] });
  }
  if (t.type === "order") {
    const i = t.status === "delivered", n = Number(t.deliverAt ?? 0);
    return o.jsxs("div", { className: "acard order", children: [o.jsxs("div", { className: "head", children: [o.jsx("span", { className: "ic", children: o.jsx(zjA, { size: 20 }) }), o.jsxs("div", { children: [o.jsx("div", { style: { fontWeight: 700 }, children: i ? "外賣已送達" : "外賣配送中" }), o.jsx("div", { className: "sub", children: i ? t.by === "user" ? "TA 收到了" : "趁熱吃" : `預計 ${ma(n)} 送達` })] })] }), o.jsx("div", { className: "items", children: t.items?.join("、") }), t.note ? o.jsxs("div", { className: "items", style: { fontSize: 12, color: "var(--ink-2)" }, children: ["備註：", String(t.note)] }) : null, o.jsxs("div", { className: "foot", children: [o.jsx("span", { children: t.by === "user" ? "你幫 TA 點的" : "TA 幫你點的" }), o.jsxs("span", { children: [String(t.total), " 元"] })] })] });
  }
  if (t.type === "gift") {
    const i = t.by === "user";
    return o.jsxs("div", { className: "acard gift", children: [o.jsxs("div", { className: "head", children: [o.jsx("span", { className: "ic", children: o.jsx(Jl, { size: 20 }) }), o.jsxs("div", { children: [o.jsx("div", { style: { fontWeight: 700 }, children: String(t.item ?? "禮物") }), t.desc ? o.jsx("div", { className: "sub", children: String(t.desc) }) : null] })] }), t.image ? o.jsx("img", { className: "gift-img", src: String(t.image), alt: String(t.item ?? "禮物"), loading: "lazy" }) : null, t.note ? o.jsxs("div", { className: "items", children: ["「", String(t.note), "」"] }) : null, o.jsxs("div", { className: "foot", children: [o.jsx("span", { children: i ? "你送給 TA" : "TA 送給你" }), t.price !== void 0 && i ? o.jsxs("span", { children: [String(t.price), " 元"] }) : o.jsx("span", { children: "已放進我的物品" })] })] });
  }
  return t.type === "photo" ? o.jsxs("figure", { className: `polaroid g-${String(t.gradient ?? "dusk")}`, children: [o.jsx(tYA, { image: t.image, caption: String(t.caption ?? e.content) }), o.jsx("figcaption", { children: String(t.caption ?? e.content) })] }) : t.type === "location" ? o.jsxs("div", { className: "acard location", children: [o.jsx("div", { className: "map", "aria-hidden": true, children: o.jsx("span", { className: "pin" }) }), o.jsxs("div", { className: "items", children: [o.jsx("b", { children: String(t.place ?? e.content) }), t.note ? o.jsx("div", { className: "small muted", children: String(t.note) }) : null] }), o.jsxs("div", { className: "foot", children: [o.jsx("span", { children: "位置" }), o.jsx("span", { children: A ? "你傳的" : "TA 在這裡" })] })] }) : t.type === "remind" ? o.jsxs("div", { className: "acard remind", children: [o.jsxs("div", { className: "head", children: [o.jsx("span", { className: "ic", children: o.jsx(eJA, { size: 20 }) }), o.jsxs("div", { children: [o.jsx("div", { style: { fontWeight: 700 }, children: t.kind === "call" ? "會打電話給你" : "會提醒你" }), o.jsx("div", { className: "sub", children: e.content.replace(/^⏰\s*/, "") })] })] }), o.jsxs("div", { className: "foot", children: [o.jsx("span", { children: "提醒" }), o.jsx("span", { children: new Date(Number(t.at)).toLocaleString("zh-TW", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) })] })] }) : o.jsx("div", { className: "pill-line", children: e.content });
}
function uYA(e) {
  return e < 150 ? "一陣子" : e < 360 ? "幾個小時" : e < 1200 ? "大半天" : e < 2400 ? "一天" : "好幾天";
}
function BYA({ characterId: e, name: A }) {
  const [t, i] = M.useState(null), [n, s] = M.useState(true), [a, r] = M.useState(false);
  return M.useEffect(() => {
    if (i(null), r(false), s(true), !e) return;
    let g = true;
    return oA.get(`/api/characters/${e}/away`).then((I) => g && i(I)).catch(() => {
    }), () => {
      g = false;
    };
  }, [e]), !t?.show || a || !t.lines.length ? null : o.jsxs("section", { className: "away-card", "aria-label": `你不在的時候，${A}的心情`, children: [o.jsxs("header", { children: [o.jsxs("button", { className: "away-toggle", "aria-expanded": n, onClick: () => s((g) => !g), children: [o.jsx(kQ, { size: 15, className: n ? "" : "shut", "aria-hidden": true }), "你不在的這", uYA(t.awayMin)] }), o.jsx("button", { className: "away-x", "aria-label": "關掉這張卡片", onClick: () => r(true), children: o.jsx(rn, { size: 15 }) })] }), n && o.jsx("ul", { children: t.lines.map((g) => o.jsx("li", { children: g.text }, g.id)) })] });
}
function EYA({ open: e, onClose: A, characterId: t, name: i }) {
  const [n, s] = M.useState(null), [a, r] = M.useState(false), g = M.useCallback(() => {
    t && (r(false), oA.get(`/api/characters/${t}/promises`).then(s).catch(() => r(true)));
  }, [t]);
  M.useEffect(() => {
    e && g();
  }, [e, g]);
  const I = async (C) => {
    try {
      await oA.del(`/api/promises/${C}`);
    } catch (B) {
      _A.toast({ title: "取消不了", body: B.message });
    }
    g();
  };
  return o.jsxs(Ot, { open: e, onClose: A, title: "事件時鐘", children: [o.jsxs("p", { className: "small muted clock-lead", children: ["你說「等我十分鐘」「我去洗澡」這類話，", i, "會記著，到時候來關心一下；說「好了」「回來了」就會自動取消。"] }), a && o.jsxs("p", { className: "small muted", children: ["讀不到約定。", o.jsx("button", { className: "btn ghost sm", onClick: g, children: "再試一次" })] }), n && !n.length && o.jsxs("div", { className: "clock-empty", children: [o.jsx(AT, { size: 22, "aria-hidden": true }), o.jsx("div", { children: "現在沒有等著的約定" })] }), n && n.length > 0 && o.jsx("ul", { className: "clock-list", children: n.map((C) => o.jsxs("li", { children: [o.jsxs("div", { className: "clock-main", children: [o.jsxs("div", { className: "clock-text", children: ["「", C.text, "」"] }), o.jsx("div", { className: "small muted", children: C.owner === "user" ? `你說的｜${ma(C.at)} ${i}會來問` : `${i}說的｜${ma(C.at)} 會回來` })] }), o.jsx("button", { className: "btn ghost sm", onClick: () => {
    I(C.id);
  }, "aria-label": `取消約定：${C.text}`, children: "取消" })] }, C.id)) })] });
}
const xaA = (e) => ({ backgroundImage: `linear-gradient(135deg, ${e.join(", ")})` });
function Kv(e) {
  const A = new Date(e), t = /* @__PURE__ */ new Date(), i = `${String(A.getHours()).padStart(2, "0")}:${String(A.getMinutes()).padStart(2, "0")}`, n = A.toDateString() === t.toDateString(), s = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1).toDateString() === A.toDateString();
  return `${n ? "今天" : s ? "明天" : `${A.getMonth() + 1}/${A.getDate()}`} ${i}`;
}
function p8(e) {
  const A = new Date(e), t = (i) => String(i).padStart(2, "0");
  return `${A.getFullYear()}-${t(A.getMonth() + 1)}-${t(A.getDate())}T${t(A.getHours())}:${t(A.getMinutes())}`;
}
function QYA(e) {
  const [A, t] = M.useState(null), i = M.useCallback(() => {
    e && oA.get(`/api/characters/${e}/dates`).then(t).catch(() => {
    });
  }, [e]);
  return M.useEffect(() => {
    t(null), i();
  }, [i]), M.useEffect(() => {
    if (e) return _A.onEvent((n) => {
      n.type === "refresh" && n.scope === `date:${e}` && i();
    });
  }, [e, i]), { view: A, reload: i, setView: t };
}
function w8({ active: e, characterId: A, onEnd: t }) {
  const [i, n] = M.useState(false), s = async () => {
    if (!i && confirm("要結束這次約會嗎？")) {
      n(true);
      try {
        t(await oA.post(`/api/characters/${A}/dates/end`));
      } catch (a) {
        _A.toast({ title: "沒有結束成功", body: a.message });
      } finally {
        n(false);
      }
    }
  };
  return o.jsxs("section", { className: "date-bar", "aria-label": `約會中：${e.sceneName}`, children: [o.jsx("div", { className: "date-bar-wash", style: xaA(e.colors), "aria-hidden": true }), o.jsxs("div", { className: "date-bar-main", children: [o.jsxs("div", { className: "date-bar-name", children: [o.jsx(EM, { size: 14, "aria-hidden": true }), o.jsx("span", { children: e.sceneName }), o.jsxs("span", { className: "date-bar-round", children: [Math.min(e.rounds, e.maxRounds), "／", e.maxRounds] })] }), o.jsx("div", { className: "date-bar-sub", children: e.event ? o.jsxs(o.Fragment, { children: [o.jsx(Jn, { size: 12, "aria-hidden": true }), " ", e.event.title] }) : e.mood })] }), o.jsx("button", { className: "date-bar-end", onClick: () => {
    s();
  }, disabled: i, children: "結束約會" })] });
}
function dYA({ actions: e, onSend: A }) {
  return e.length ? o.jsx("div", { className: "quick-actions", role: "group", "aria-label": "快捷動作", children: e.map((t) => o.jsx("button", { className: "quick-chip glass", onClick: () => A(t.text), children: t.label }, t.id)) }) : null;
}
function hYA({ open: e, onClose: A, characterId: t, name: i, view: n, onView: s }) {
  const [a, r] = M.useState(null), [g, I] = M.useState(false), [C, B] = M.useState(""), [c, E] = M.useState(false), [d, f] = M.useState(null);
  M.useEffect(() => {
    e && (r(null), I(false), f(null), B(p8(Date.now() + 24 * 36e5)));
  }, [e]);
  const m = async (S) => {
    if (!(!t || !a || c)) {
      E(true);
      try {
        const b = await oA.post(`/api/characters/${t}/dates/invite`, { sceneId: a.id, at: S });
        s(b.view), b.status === "busy" ? (f(b.propose ?? null), b.propose || _A.toast({ title: `${i}那個時間不行`, body: "TA 在聊天裡回你了" })) : (_A.toast(b.status === "now" ? { title: "出發", body: `你們到了「${a.name}」` } : { title: "約好了", body: `${Kv(b.at)}・${a.name}` }), A());
      } catch (b) {
        _A.toast({ title: "沒有約成", body: b.message });
      } finally {
        E(false);
      }
    }
  }, p = async (S) => {
    try {
      await oA.del(`/api/dates/${S}`);
    } catch (b) {
      _A.toast({ title: "取消不了", body: b.message });
    }
    t && oA.get(`/api/characters/${t}/dates`).then(s).catch(() => {
    });
  }, y = C ? new Date(C).getTime() : NaN;
  return o.jsxs(Ot, { open: e, onClose: A, title: `約${i}出門`, children: [!n && o.jsx("p", { className: "small muted", children: "讀取中…" }), n && !n.unlocked && o.jsxs("div", { className: "date-locked", children: [o.jsx(Hi, { size: 22, "aria-hidden": true }), o.jsx("div", { children: n.lockedHint ?? "關係更近一點才能約 TA 出門" })] }), n?.unlocked && n.active && o.jsxs("p", { className: "small muted date-lead", children: ["你們正在「", n.active.sceneName, "」約會，結束之後才能再約。"] }), n?.unlocked && !n.active && o.jsxs(o.Fragment, { children: [n.planned.length > 0 && o.jsx("ul", { className: "date-planned", children: n.planned.map((S) => o.jsxs("li", { children: [o.jsx(XY, { size: 16, "aria-hidden": true }), o.jsxs("div", { className: "date-planned-main", children: [o.jsx("div", { children: S.sceneName }), o.jsxs("div", { className: "small muted", children: [Kv(S.at), "・到時候會自己開始"] })] }), o.jsx("button", { className: "btn ghost sm", onClick: () => {
    p(S.id);
  }, "aria-label": `取消約會：${S.sceneName}`, children: "取消" })] }, S.id)) }), o.jsxs("p", { className: "small muted date-lead", children: ["選一個地方。", i, "會看自己那時候有沒有空，沒空會提另一個時間。"] }), o.jsx("div", { className: "date-grid", children: n.scenes.map((S) => o.jsxs("button", { className: `date-card ${a?.id === S.id ? "on" : ""} ${S.locked ? "locked" : ""}`, disabled: S.locked, "aria-pressed": a?.id === S.id, "aria-label": S.locked ? `${S.name}（${S.hint ?? "還不能約"}）` : S.name, onClick: () => {
    r(S), f(null);
  }, children: [o.jsx("span", { className: "date-card-wash", style: xaA(S.colors), "aria-hidden": true }), o.jsxs("span", { className: "date-card-name", children: [S.locked && o.jsx(Hi, { size: 12, "aria-hidden": true }), S.name] }), o.jsx("span", { className: "date-card-mood", children: S.locked ? S.hint : S.mood })] }, S.id)) }), a && o.jsxs("div", { className: "date-pick", children: [o.jsx("p", { className: "date-opening", children: a.opening }), d && o.jsxs("div", { className: "date-propose", role: "status", children: [o.jsxs("div", { children: [i, "那個時間不行，提議改成 ", o.jsx("b", { children: Kv(d) })] }), o.jsx("button", { className: "btn primary sm", disabled: c, onClick: () => {
    m(d);
  }, children: "好，就那時候" })] }), g && o.jsxs("label", { className: "date-time", children: [o.jsx("span", { className: "small muted", children: "什麼時候" }), o.jsx("input", { className: "input", type: "datetime-local", value: C, min: p8(Date.now()), onChange: (S) => B(S.target.value) })] }), o.jsx("div", { className: "date-actions", children: g ? o.jsxs(o.Fragment, { children: [o.jsx("button", { className: "btn", onClick: () => I(false), children: "改成現在" }), o.jsx("button", { className: "btn primary", disabled: c || !Number.isFinite(y), onClick: () => {
    m(y);
  }, children: "約這個時間" })] }) : o.jsxs(o.Fragment, { children: [o.jsx("button", { className: "btn", onClick: () => I(true), children: "約別的時間" }), o.jsx("button", { className: "btn primary", disabled: c, onClick: () => {
    m(null);
  }, children: "現在就去" })] }) })] })] })] });
}
const fYA = { A: "很棒的一天", B: "不錯的約會", C: "平平淡淡", D: "有點可惜" };
function mYA({ result: e, name: A, onClose: t }) {
  return o.jsx(Ot, { open: !!e, onClose: t, title: "約會結束", children: e && o.jsxs("div", { className: "date-result", children: [e.line ? o.jsxs(o.Fragment, { children: [o.jsx("div", { className: `date-grade g-${e.grade}`, "aria-label": `評價 ${e.grade}`, children: e.grade }), o.jsx("div", { className: "date-result-word", children: fYA[e.grade] }), o.jsx("div", { className: "small muted", children: e.sceneName }), o.jsxs("p", { className: "date-result-line", children: ["「", e.line, "」"] }), o.jsxs("p", { className: "small muted", children: [e.points > 0 ? `你和${A}更靠近了一點（親密度 +${e.points}）。` : e.points < 0 ? `這次有點不愉快（親密度 ${e.points}）。` : "這次沒有改變你們的距離。", "這次約會已經收進回憶。"] })] }) : o.jsxs("p", { className: "small muted", children: ["你們還沒說上話就離開了「", e.sceneName, "」，這次不算數。"] }), o.jsx("button", { className: "btn primary block", onClick: t, children: "好" })] }) });
}
const y8 = [{ amount: 52, hint: "吾愛" }, { amount: 131.4, hint: "一生一世" }, { amount: 520, hint: "我愛你" }, { amount: 1314, hint: "一生一世" }];
function pYA({ open: e, onClose: A, characterId: t, name: i, quick: n }) {
  const [s, a] = M.useState("52"), [r, g] = M.useState(""), [I, C] = M.useState(false);
  M.useEffect(() => {
    e && (a("52"), g(""));
  }, [e]);
  const B = n?.length ? n.map((m) => ({ amount: m, hint: y8.find((p) => p.amount === m)?.hint ?? "" })) : y8, c = Number(s), E = Number.isFinite(c) && c > 0, d = i ?? "TA", f = async () => {
    if (!(!t || !E || I)) {
      C(true);
      try {
        const m = await oA.post(`/api/characters/${t}/redpacket`, { amount: c, note: r.trim() }), p = m.decision === "return" ? `${d}把 ${wn(m.replyAmount)} 元退回來了` : m.decision === "bigger" ? `${d}收下了，還回了你 ${wn(m.replyAmount)} 元` : `${d}收下了`;
        _A.toast({ title: "紅包", body: `${p}・餘額 ${wn(m.balance)} 元` }), A();
      } catch (m) {
        _A.toast({ title: "紅包沒送出去", body: m.message });
      } finally {
        C(false);
      }
    }
  };
  return o.jsxs(Ot, { open: e, onClose: A, title: `發紅包給 ${d}`, children: [o.jsxs("div", { className: "rp-face", "aria-hidden": true, children: [o.jsx(Jl, { size: 22 }), o.jsx("div", { className: "rp-amt", children: E ? wn(c) : "—" }), o.jsx("div", { className: "rp-unit", children: "元" })] }), o.jsx("div", { className: "rp-quick", role: "group", "aria-label": "快捷金額", children: B.map((m) => o.jsxs("button", { className: `rp-chip ${c === m.amount ? "on" : ""}`, "aria-pressed": c === m.amount, onClick: () => a(String(m.amount)), children: [o.jsx("b", { children: wn(m.amount) }), m.hint && o.jsx("span", { children: m.hint })] }, m.amount)) }), o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "金額（元）" }), o.jsx("input", { className: "input", inputMode: "decimal", value: s, onChange: (m) => {
    const p = m.target.value.replace(/[^\d.]/g, ""), [y, ...S] = p.split(".");
    a(S.length ? `${y}.${S.join("").slice(0, 1)}` : y);
  } })] }), o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "祝福語" }), o.jsx("input", { className: "input", maxLength: 40, placeholder: "恭喜發財，平安喜樂", value: r, onChange: (m) => g(m.target.value) })] }), o.jsxs("p", { className: "small muted rp-hint", children: [d, "會依個性和你們的關係決定收下、退回，或回你一個更大的。這是虛擬的錢，不是真的。"] }), o.jsx("button", { className: "btn primary block", disabled: I || !E || !t, onClick: () => {
    f();
  }, children: I ? "送出中…" : "塞進紅包" })] });
}
const D8 = { hearts: ["❤️", "💗", "💕", "💖", "🩷"], stars: ["✦", "✧", "⋆", "✦"], snow: ["❄", "❅", "❆", "•"], stageUp: ["💖", "✨", "💗", "✦", "🩷", "✨"] }, b8 = { confetti: 36, hearts: 26, stars: 22, snow: 36, stageUp: 30 }, wYA = 3800, S8 = ["#ff8fa3", "#ffd166", "#7bdff2", "#b8f2a0", "#c3a6ff", "#ffb38a"], tl = (e, A) => {
  const t = Math.sin(e * 127.1 + A * 311.7) * 43758.5453;
  return t - Math.floor(t);
};
function yYA({ fx: e, onDone: A, banner: t }) {
  const i = M.useRef(A);
  i.current = A, M.useEffect(() => {
    const a = window.setTimeout(() => i.current(), wYA);
    return () => window.clearTimeout(a);
  }, []);
  const n = M.useMemo(() => Array.from({ length: b8[e] ?? b8.confetti }, (a, r) => {
    const g = tl(r, 8) * Math.PI * 2, I = 110 + tl(r, 9) * 190, C = { "--x": `${(tl(r, 1) * 100).toFixed(1)}%`, "--y": `${(tl(r, 2) * 80).toFixed(1)}%`, "--delay": `${(tl(r, 3) * (e === "stars" ? 1.6 : e === "stageUp" ? 0.6 : 0.9)).toFixed(2)}s`, "--d": `${(e === "snow" ? 3 : e === "stageUp" ? 1.7 : 2.2) + tl(r, 4) * 1.4}s`, "--dx": `${((tl(r, 5) - 0.5) * 140).toFixed(0)}px`, "--rot": `${((tl(r, 6) - 0.5) * 900).toFixed(0)}deg`, "--s": `${(e === "snow" ? 10 : 16) + tl(r, 7) * 16}px`, "--c": S8[r % S8.length], "--tx": `${(Math.cos(g) * I).toFixed(0)}px`, "--ty": `${(Math.sin(g) * I).toFixed(0)}px` }, B = e === "confetti" ? "" : D8[e][r % D8[e].length];
    return { style: C, glyph: B };
  }), [e]), s = typeof window < "u" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  return e === "stageUp" ? o.jsxs("div", { className: "fx fx-stageUp", children: [!s && n.map((a, r) => o.jsx("span", { style: a.style, "aria-hidden": true, children: a.glyph }, r)), t && o.jsxs("div", { className: "v4-banner", role: "status", children: [o.jsxs("div", { className: "k", children: [o.jsx(wr, { size: 13, fill: "currentColor", "aria-hidden": true }), " 你們更靠近了"] }), o.jsx("div", { className: "t", children: t })] })] }) : s ? null : o.jsx("div", { className: `fx fx-${e}`, "aria-hidden": true, children: n.map((a, r) => o.jsx("span", { style: a.style, children: a.glyph }, r)) });
}
function LYA(e) {
  return e ? { title: "收進摘句本了", body: "在「我」→ 摘句本可以看到", page: true } : { title: "從摘句本拿掉了", body: "", page: true };
}
const NYA = (e) => {
  const A = new Date(e);
  return `${A.getFullYear() === (/* @__PURE__ */ new Date()).getFullYear() ? "" : `${A.getFullYear()}/`}${A.getMonth() + 1}/${A.getDate()} ${String(A.getHours()).padStart(2, "0")}:${String(A.getMinutes()).padStart(2, "0")}`;
};
function kYA(e, A) {
  const t = e.replace(/\s+/g, " "), i = t.toLowerCase().indexOf(A.toLowerCase());
  if (i < 0) return t.slice(0, 80);
  const n = Math.max(0, i - 18), s = Math.min(t.length, i + A.length + 46);
  return o.jsxs(o.Fragment, { children: [n > 0 && "…", t.slice(n, i), o.jsx("mark", { children: t.slice(i, i + A.length) }), t.slice(i + A.length, s), s < t.length && "…"] });
}
function vYA({ open: e, onClose: A, conversationId: t, onPick: i }) {
  const [n, s] = M.useState(""), [a, r] = M.useState(null), [g, I] = M.useState(false), C = M.useRef(null), B = n.trim();
  return M.useEffect(() => {
    if (!e) return;
    s(""), r(null), I(false);
    const c = window.setTimeout(() => C.current?.focus(), 250);
    return () => window.clearTimeout(c);
  }, [e]), M.useEffect(() => {
    if (!e) return;
    if (!B) {
      r(null);
      return;
    }
    let c = true;
    const E = window.setTimeout(() => {
      I(false), oA.get(`/api/conversations/${t}/search?q=${encodeURIComponent(B)}`).then((d) => c && r(d)).catch(() => c && I(true));
    }, 220);
    return () => {
      c = false, window.clearTimeout(E);
    };
  }, [B, e, t]), o.jsxs(Ot, { open: e, onClose: A, title: "搜尋聊天內容", children: [o.jsxs("div", { className: "ks-search", children: [o.jsx(Yl, { size: 16, "aria-hidden": true }), o.jsx("input", { ref: C, className: "input", value: n, onChange: (c) => s(c.target.value), placeholder: "找說過的話…", "aria-label": "搜尋聊天內容", enterKeyHint: "search" }), n && o.jsx("button", { className: "clear", "aria-label": "清除", onClick: () => s(""), children: o.jsx(rn, { size: 15 }) })] }), g && o.jsx("p", { className: "small muted", children: "搜尋沒有成功，再試一次。" }), !B && o.jsx("p", { className: "small muted ks-hint", children: "輸入幾個字，會列出這個聊天裡提到的訊息；點一下就跳回那一則。" }), B && a && !a.length && !g && o.jsxs("div", { className: "ks-empty", children: ["沒有找到「", B, "」"] }), B && a && a.length > 0 && o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "small muted ks-count", children: a.length >= 50 ? "最近的 50 則" : `${a.length} 則` }), o.jsx("ul", { className: "ks-hits", children: a.map((c) => o.jsx("li", { children: o.jsxs("button", { onClick: () => {
    A(), i(c.id, c.createdAt);
  }, children: [o.jsxs("span", { className: "ks-who", children: [c.sender === "user" ? "我" : c.senderName, o.jsx("span", { className: "small muted", children: NYA(c.createdAt) })] }), o.jsx("span", { className: "ks-text", children: kYA(c.text, B) })] }) }, c.id)) })] })] });
}
function RYA(e) {
  const [A, t] = M.useState(/* @__PURE__ */ new Set());
  M.useEffect(() => {
    if (t(/* @__PURE__ */ new Set()), !e) return;
    let n = true;
    return oA.get(`/api/conversations/${e}/quotes`).then((s) => n && t(new Set(s))).catch(() => {
    }), () => {
      n = false;
    };
  }, [e]);
  const i = M.useCallback(async (n) => {
    try {
      const s = await oA.post(`/api/messages/${n}/quote`);
      t((a) => {
        const r = new Set(a);
        return s.saved ? r.add(n) : r.delete(n), r;
      }), navigator.vibrate?.(8), _A.toast(LYA(s.saved));
    } catch (s) {
      _A.toast({ title: "沒有收成功", body: s.message });
    }
  }, []);
  return { starred: A, toggle: i };
}
function FYA(e) {
  return e?.enabled ? e.ambience === "cold" || e.label === "煩躁" ? "angry" : e.ambience === "glow" || e.label === "雀躍" ? "happy" : e.label === "低落" || e.valenceBand === "沉" ? "sad" : e.label === "倦" ? "tired" : "calm" : "calm";
}
function xYA(e, A = 40) {
  const t = /* @__PURE__ */ new Set(["text", "voice", "sticker", "image", "action"]);
  return e.filter((i) => t.has(i.kind) && !i.meta.recalled).slice(-A);
}
function GYA(e, A) {
  return e.kind === "text" || e.kind === "voice" ? { text: e.content, note: false } : e.kind === "image" ? { text: e.meta.caption ? `（傳了一張圖片）${String(e.meta.caption)}` : "（傳了一張圖片）", note: true } : e.kind === "sticker" ? { text: `（傳了一張貼圖：${A(e.content)}）`, note: true } : { text: e.content, note: true };
}
function UYA({ character: e, messages: A, typing: t, feel: i, userName: n, stickerName: s, top: a, onShowList: r }) {
  const g = M.useMemo(() => xYA(A), [A]), I = g[g.length - 1]?.id ?? null, [C, B] = M.useState(0), [c, E] = M.useState(false), d = M.useRef(I);
  M.useEffect(() => {
    if (d.current === I) return;
    const x = g[g.length - 1]?.sender !== "user";
    if (d.current = I, B(0), x) {
      E(true);
      const J = window.setTimeout(() => E(false), 700);
      return () => window.clearTimeout(J);
    }
  }, [I, g]);
  const f = FYA(i), m = Math.max(0, g.length - 1 - C), p = g[m] ?? null, y = p?.sender === "user", S = p ? GYA(p, s) : null, b = m > 0, L = C > 0;
  return o.jsxs("div", { className: "face-stage", children: [o.jsxs("div", { className: "face-top", children: [a, o.jsx("div", { className: "face-tools", children: o.jsxs("button", { type: "button", className: "face-toggle glass", onClick: r, children: [o.jsx(oaA, { size: 14, "aria-hidden": true }), " 訊息列表"] }) })] }), o.jsx("div", { className: "face-mid", children: o.jsx("div", { className: `face-portrait mood-${f} ${c ? "pop" : ""} ${y && !t ? "listening" : ""}`, "aria-label": `${e.name}${i?.enabled && i.label ? `，看起來${i.label}` : ""}`, children: o.jsx(Xi, { ch: e, size: 200 }) }) }), o.jsxs("div", { className: "face-box glass strong", "aria-live": "polite", children: [o.jsxs("div", { className: "face-name", children: [t && C === 0 ? o.jsx("span", { children: e.name }) : p ? o.jsx("span", { className: y ? "mine" : "", children: y ? n : e.name }) : o.jsx("span", { children: e.name }), i?.enabled && i.emoji && !y && o.jsx("span", { title: `心情：${i.label}`, children: i.emoji })] }), t && C === 0 ? o.jsx("div", { className: "face-text note", "aria-label": "正在輸入", children: o.jsxs("span", { className: "typing-dots", children: [o.jsx("i", {}), o.jsx("i", {}), o.jsx("i", {})] }) }) : S ? o.jsx("div", { className: `face-text ${S.note ? "note" : ""}`, children: S.note ? S.text : o.jsx(RaA, { text: S.text }) }) : o.jsx("div", { className: "face-text note", children: "你們面對面坐著。說點什麼吧。" }), o.jsxs("div", { className: "face-nav", children: [o.jsxs("div", { className: "steps", children: [o.jsx("button", { type: "button", "aria-label": "上一句", disabled: !b, onClick: () => B((x) => x + 1), children: o.jsx(pr, { size: 18 }) }), o.jsx("span", { className: "count", children: g.length ? `${m + 1}／${g.length}` : "" }), o.jsx("button", { type: "button", "aria-label": "下一句", disabled: !L, onClick: () => B((x) => Math.max(0, x - 1)), children: o.jsx(Ft, { size: 18 }) })] }), L && o.jsx("button", { type: "button", className: "latest", onClick: () => B(0), children: "回到最新" })] })] })] });
}
const JYA = { width: 390, scale: 2, pad: 18, bubblePadX: 14, bubblePadY: 10, bubbleMaxRatio: 0.74, fontSize: 15.5, lineHeight: 1.55, gap: 10, nameSize: 11.5, metaSize: 10.5, headerHeight: 64, footerHeight: 44, imageMax: 220, captionGap: 4, imageTimeoutMs: 900, maxHeight: 15e3 };
function YYA(e, A, t) {
  const i = [], n = /^[，。、！？；：」』）》〉,.!?;:)\]}…—]/;
  for (const s of e.split(`
`)) {
    if (!s) {
      i.push("");
      continue;
    }
    const a = s.match(/[A-Za-z0-9_'’.-]+|\s+|[^]/gu) ?? [];
    let r = "";
    const g = () => {
      i.push(r.replace(/\s+$/u, "")), r = "";
    };
    for (const I of a) {
      if (t(r + I) <= A) {
        r += I;
        continue;
      }
      if (r && n.test(I)) {
        r += I;
        continue;
      }
      if (r && g(), !/^\s+$/u.test(I)) {
        if (t(I) <= A) {
          r = I;
          continue;
        }
        for (const C of [...I]) r && t(r + C) > A && g(), r += C;
      }
    }
    i.push(r.replace(/\s+$/u, ""));
  }
  return i;
}
function TYA(e, A, t) {
  const i = e.indexOf(A), n = e.indexOf(t);
  return i < 0 || n < 0 ? n >= 0 ? [t] : [] : e.slice(Math.min(i, n), Math.max(i, n) + 1);
}
function oQ(e) {
  const A = e.trim().toLowerCase();
  if (A === "transparent") return [0, 0, 0, 0];
  const t = A.match(/^#([0-9a-f]{3,8})$/);
  if (t) {
    let r = t[1];
    if ((r.length === 3 || r.length === 4) && (r = [...r].map((I) => I + I).join("")), r.length !== 6 && r.length !== 8) return null;
    const g = (I) => parseInt(r.slice(I, I + 2), 16);
    return [g(0), g(2), g(4), r.length === 8 ? g(6) / 255 : 1];
  }
  const i = A.match(/^rgba?\(([^)]+)\)$/);
  if (!i) return null;
  const n = i[1].split(/[\s,/]+/).filter(Boolean);
  if (n.length < 3) return null;
  const s = (r, g) => r.endsWith("%") ? parseFloat(r) / 100 * g : parseFloat(r), a = [s(n[0], 255), s(n[1], 255), s(n[2], 255), n[3] !== void 0 ? s(n[3], 1) : 1];
  return a.some((r) => Number.isNaN(r)) ? null : a;
}
function hf(e, A) {
  const t = (n, s) => [0, 1, 2].map((a) => n[a] * n[3] + s[a] * (1 - n[3])).concat(1);
  let i = oQ(A) ?? [255, 255, 255, 1];
  i[3] < 1 && (i = t(i, [255, 255, 255, 1]));
  for (const n of [...e].reverse()) {
    const s = oQ(n);
    s && (i = t(s, i));
  }
  return `rgb(${Math.round(i[0])}, ${Math.round(i[1])}, ${Math.round(i[2])})`;
}
function OYA(e) {
  if (!e || e === "none") return null;
  const A = [];
  let t = 0, i = 0;
  for (let n = 0; n < e.length; n++) {
    const s = e[n];
    s === "(" ? t++ : s === ")" ? t-- : s === "," && t === 0 && (A.push(e.slice(i, n)), i = n + 1);
  }
  A.push(e.slice(i));
  for (const n of A.reverse()) {
    const s = (n.match(/rgba?\([^)]*\)|#[0-9a-f]{3,8}\b/gi) ?? []).map(oQ).filter((r) => !!r && r[3] > 0);
    if (!s.length) continue;
    const a = [0, 1, 2, 3].map((r) => s.reduce((g, I) => g + I[r], 0) / s.length);
    return `rgba(${a[0]}, ${a[1]}, ${a[2]}, ${a[3]})`;
  }
  return null;
}
function HYA(e, A, t) {
  if (!e) return hf([A], t);
  const i = getComputedStyle(e), n = oQ(i.backgroundColor);
  if (n && n[3] >= 1) return hf([i.backgroundColor], t);
  const s = [], a = OYA(i.backgroundImage);
  return a && s.push(a), n && n[3] > 0 && s.push(i.backgroundColor), hf(s.length ? s : [A], t);
}
function M8(e, A) {
  if (!e) return A;
  const t = getComputedStyle(e), i = t.backgroundColor;
  if (i && i !== "transparent" && !/rgba\([^)]*,\s*0\)$/.test(i)) return i;
  const n = t.backgroundImage.match(/rgba?\([^)]+\)|#[0-9a-f]{3,8}/i);
  return n ? n[0] : A;
}
function _YA(e) {
  if (e && oQ(e)) return e;
  try {
    const A = getComputedStyle(document.body).backgroundColor, t = oQ(A);
    if (t && t[3] > 0) return A;
  } catch {
  }
  return "#ffffff";
}
function WYA(e) {
  const A = e?.querySelector(".chat-scroll") ?? null, t = e?.querySelector(".bubble.mine") ?? null, i = e?.querySelector(".bubble.theirs") ?? null, n = A ? getComputedStyle(A) : null, s = (C, B) => n?.getPropertyValue(C).trim() || B, a = e?.querySelector(".room-wall") ?? null, r = i && parseFloat(getComputedStyle(i).borderTopRightRadius) || 18, g = _YA(s("--bg", "")), I = s("--export-wall", "");
  return { wall: I ? hf([I], g) : HYA(a, s("--fade", "#f1efec"), g), page: g, mineBg: M8(t, "#5b6b8c"), mineFg: t ? getComputedStyle(t).color : "#ffffff", theirsBg: M8(i, "#ffffff"), theirsFg: i ? getComputedStyle(i).color : "#222222", ink: s("--ink", "#222222"), meta: s("--meta", s("--ink-3", "#888888")), font: (i ? getComputedStyle(i).fontFamily : "") || "sans-serif", radius: Math.min(r, 22) };
}
function L8(e, A, t, i, n, s) {
  const a = Math.min(s, i / 2, n / 2);
  e.beginPath(), e.moveTo(A + a, t), e.arcTo(A + i, t, A + i, t + n, a), e.arcTo(A + i, t + n, A, t + n, a), e.arcTo(A, t + n, A, t, a), e.arcTo(A, t, A + i, t, a), e.closePath();
}
const KYA = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", avif: "image/avif", svg: "image/svg+xml" };
function Zv(e) {
  return new Promise((A) => {
    const t = new Image();
    t.crossOrigin = "anonymous", t.onload = () => A(t), t.onerror = () => A(null), t.src = e;
  });
}
async function ZYA(e) {
  if (!/^\/(?!\/)/.test(e)) return Zv(e);
  let A = null;
  try {
    const i = await fetch(e);
    if (!i.ok) return null;
    let n = await i.blob();
    n.type || (n = new Blob([n], { type: KYA[e.split(/[?#]/)[0].split(".").pop()?.toLowerCase() ?? ""] ?? "" })), A = URL.createObjectURL(n);
  } catch {
    return Zv(e);
  }
  const t = await Zv(A);
  return URL.revokeObjectURL(A), t;
}
async function qYA(e, A) {
  let t = 0;
  const i = new Promise((s) => {
    t = window.setTimeout(() => s(null), A);
  }), n = await Promise.race([ZYA(e), i]);
  return window.clearTimeout(t), n;
}
async function N8(e, A, t, i, n = true) {
  const s = JYA, a = document.createElement("canvas"), r = a.getContext("2d");
  if (!r) throw new Error("這個瀏覽器不能畫圖");
  const g = (S, b = 400) => `${b} ${S}px ${A.font}`, I = Math.floor((s.width - s.pad * 2) * s.bubbleMaxRatio), C = s.fontSize * s.lineHeight;
  r.font = g(s.fontSize);
  const B = [];
  let c = s.headerHeight + s.gap, E = 0, d = null;
  const f = (S) => {
    r.font = g(s.fontSize);
    const b = YYA(S, I - s.bubblePadX * 2, (L) => r.measureText(L).width);
    return { lines: b, w: Math.ceil(Math.max(...b.map((L) => r.measureText(L).width), 8)) + s.bubblePadX * 2, h: Math.ceil(b.length * C) + s.bubblePadY * 2 };
  };
  for (const [S, b] of e.entries()) {
    const L = b.image && n ? await qYA(b.image, s.imageTimeoutMs) : null, x = b.image && !L ? "[圖片]" + (b.text ? `
${b.text}` : "") : b.text;
    let { lines: J, w: R, h: Y } = f(x), O = null;
    if (L) {
      const q = Math.min(1, s.imageMax / Math.max(L.naturalWidth, L.naturalHeight));
      R = Math.round(L.naturalWidth * q), Y = Math.round(L.naturalHeight * q), J = [], b.text.trim() && (O = f(b.text));
    }
    const P = !d || d.mine !== b.mine || d.name !== b.name, z = (P ? s.nameSize + 8 : 0) + Y + (O ? s.captionGap + O.h : 0) + s.gap;
    if (c + z + s.footerHeight > s.maxHeight) {
      E = e.length - S;
      break;
    }
    B.push({ item: b, lines: J, img: L, w: R, h: Y, caption: O, showName: P }), c += z, d = b;
  }
  const m = c + (E ? 26 : 0) + s.footerHeight;
  a.width = s.width * s.scale, a.height = Math.ceil(m * s.scale), r.scale(s.scale, s.scale), r.textBaseline = "top", r.fillStyle = hf([A.wall], A.page ?? "#ffffff"), r.fillRect(0, 0, s.width, m), r.fillStyle = A.ink, r.textAlign = "center", r.font = g(16, 600), r.fillText(t, s.width / 2, 18, s.width - s.pad * 2), r.fillStyle = A.meta, r.font = g(s.metaSize + 1), r.fillText(i, s.width / 2, 42, s.width - s.pad * 2);
  const p = (S, b, L, x) => {
    r.fillStyle = S ? A.mineBg : A.theirsBg, r.shadowColor = "rgba(0, 0, 0, 0.12)", r.shadowBlur = 8, r.shadowOffsetY = 2, L8(r, b, L, x.w, x.h, A.radius), r.fill(), r.shadowColor = "transparent", r.shadowBlur = 0, r.shadowOffsetY = 0, r.fillStyle = S ? A.mineFg : A.theirsFg, r.font = g(s.fontSize), r.textAlign = "left", x.lines.forEach((J, R) => r.fillText(J, b + s.bubblePadX, L + s.bubblePadY + R * C + (C - s.fontSize) / 2));
  };
  let y = s.headerHeight + s.gap;
  for (const S of B) {
    const b = S.item.mine, L = b ? s.width - s.pad - S.w : s.pad;
    if (S.showName && (r.fillStyle = A.meta, r.font = g(s.nameSize), r.textAlign = b ? "right" : "left", r.fillText(`${S.item.name}　${S.item.time}`, b ? s.width - s.pad - 4 : s.pad + 4, y), y += s.nameSize + 8), S.img) {
      if (r.save(), L8(r, L, y, S.w, S.h, A.radius), r.clip(), r.drawImage(S.img, L, y, S.w, S.h), r.restore(), S.caption) {
        y += S.h + s.captionGap, p(b, b ? s.width - s.pad - S.caption.w : s.pad, y, S.caption), y += S.caption.h + s.gap;
        continue;
      }
    } else p(b, L, y, S);
    y += S.h + s.gap;
  }
  return r.textAlign = "center", r.fillStyle = A.meta, E && (r.font = g(s.metaSize + 1), r.fillText(`（後面還有 ${E} 則，太長了沒有畫進來）`, s.width / 2, y + 4), y += 26), r.font = g(s.metaSize), r.fillText("餘溫", s.width / 2, y + 14), new Promise((S, b) => {
    try {
      a.toBlob((L) => L ? S(L) : b(new Error("圖片輸出失敗")), "image/png");
    } catch (L) {
      b(L);
    }
  });
}
async function VYA(e, A, t, i) {
  let n;
  try {
    n = await N8(e, A, t, i, true);
  } catch {
    n = await N8(e, A, t, i, false);
  }
  const s = `yuwen-${i.replace(/[^0-9]/g, "") || "chat"}.png`;
  if (GaA()) return await UaA(n, s, t);
  const a = new File([n], s, { type: "image/png" }), r = navigator;
  if (r.share && r.canShare?.({ files: [a] })) try {
    return await r.share({ files: [a], title: t }), "shared";
  } catch (C) {
    if (C.name === "AbortError") return "cancelled";
  }
  const g = URL.createObjectURL(n), I = document.createElement("a");
  return I.href = g, I.download = s, document.body.appendChild(I), I.click(), I.remove(), window.setTimeout(() => URL.revokeObjectURL(g), 4e3), "downloaded";
}
// Use the same conversation-scoped cursor as the main view. Imported,
// restored and batched rows frequently share one millisecond.
function ywOlderURL(conv, at, id, limit) {
  return `/api/conversations/${encodeURIComponent(conv)}/messages?before=${at}&beforeId=${encodeURIComponent(id)}&limit=${limit}`;
}
function ywPrependMessages(current, older) {
  const ids = new Set(current.map(m => m.id)), add = [];
  for (const msg of older) if (!ids.has(msg.id)) {
    ids.add(msg.id);
    add.push(msg);
  }
  return add.length ? add.concat(current) : current;
}
async function PYA(e) {
  if (e.loaded.some(m => m.id === e.target)) return { status: "found", buffer: [] };
  const at = Number.isFinite(e.targetAt) ? e.targetAt : null;
  const pages = [], visited = new Set();
  let first = e.loaded[0];
  while (first && (at === null || first.createdAt >= at)) {
    if (at === null && pages.length >= e.maxPages) return { status: "too-far", buffer: [] };
    if (visited.has(first.id)) return { status: "failed", buffer: [] };
    visited.add(first.id);
    let rows;
    try {
      rows = await e.fetchOlder(first.createdAt, first.id);
    } catch {
      return { status: "failed", buffer: [] };
    }
    if (e.cancelled?.()) return { status: "cancelled", buffer: [] };
    if (!Array.isArray(rows)) return { status: "failed", buffer: [] };
    if (!rows.length) break;
    pages.push(rows);
    if (rows.some(m => m.id === e.target)) return { status: "found", buffer: pages.reverse().flat() };
    first = rows[0];
    if (pages.length % 4 === 0) {
      await new Promise(resolve => setTimeout(resolve, 0));
      if (e.cancelled?.()) return { status: "cancelled", buffer: [] };
    }
  }
  return { status: "gone", buffer: [] };
}
const YaA = 5 * 6e4, eTA = { free: "有空", busy: "在忙", asleep: "睡了" }, tTA = [{ value: "too_warm", label: "太熱情" }, { value: "too_cold", label: "太冷" }, { value: "wrong_voice", label: "不會這樣說話" }, { value: "other", label: "其他" }], iTA = ["text", "voice", "image", "action"], nTA = 100, sTA = 30, sG = (e) => !!e && (e.kind === "tool" || e.kind === "thinking"), vb = (e) => !!e && e.kind !== "system" && e.kind !== "call" && !sG(e) && !e.meta.recalled && !(e.kind === "action" && ["poke", "dice", "rps"].includes(String(e.meta.action?.type))), k8 = (e, A) => !!e && !!A && vb(e) && vb(A) && e.sender === A.sender && Math.abs(A.createdAt - e.createdAt) <= YaA;
// The router already has the direct member. No conversation replay,
// character directory or document-wide mutation observer is needed.
function CohabButton({room, character}) {
  const [loading, setLoading] = M.useState(false);
  const generation = M.useRef(0);
  M.useEffect(() => () => {
    ++generation.current;
    window.__ywCohab?.leaveRoom(room);
  },[room,character]);
  async function launch(event) {
    if (loading) return;
    const mark = ++generation.current;
    setLoading(true);
    try { await window.__ywCohab.openForCharacter(character,room,event.currentTarget); }
    catch {
      if (mark===generation.current)
        _A.toast({title:"同住生活",body:"面板暫時無法載入，請檢查連線後再點一次。"});
    } finally {
      if (mark===generation.current) setLoading(false);
    }
  }
  return o.jsx("button", {type:"button", className:"ywc-chat-btn",
    "aria-label":loading ? "正在開啟同住生活" : "同住生活", "aria-busy":loading,
    title:"同住生活・看房、家務、帳本與日常", onClick:launch, children:loading ? "…" : o.jsx(Mc,{size:21})});
}
function aTA() {
  const { id: e = "" } = Zo();
  return o.jsx(oTA, { id: e }, e);
}
function oTA({ id: e }) {
  const A = Ct(), t = Lt((lA) => lA.boot), i = Lt((lA) => lA.typing[e] ?? RjA), [n, s] = M.useState(null), [a, r] = M.useState([]), [g, I] = M.useState(""), [C, B] = M.useState(false), [c, E] = M.useState(null), [d, f] = M.useState(false), m = RYA(e), [p, y] = M.useState(null), [S, b] = M.useState(false), [L, x] = M.useState(false), [J, R] = M.useState(false), [Y, O] = M.useState(null), [P, z] = M.useState(false), [q, H] = M.useState(null), [W, _] = M.useState(false), [nA, rA] = M.useState(null), [CA, BA] = M.useState(null), [hA, mA] = M.useState(null), [IA, V] = M.useState(false), [EA, cA] = M.useState(true), [aA, dA] = M.useState(() => /* @__PURE__ */ new Set()), [xA, te] = M.useState(null), [vA, Ae] = M.useState(null), [Fe, VA] = M.useState(72), [DA, FA] = M.useState(false), [ne, se] = M.useState(null), [pe, de] = M.useState(false), [Me, Te] = M.useState(false), [yA, gA] = M.useState(null), [YA, eA] = Vl(), k = YA.get("m"), v = Number(YA.get("at")) || null, F = M.useRef(null), G = M.useRef(null), Z = M.useRef(null), iA = M.useRef(/* @__PURE__ */ new Set()), tA = M.useRef(true), fA = M.useRef(() => {
  }), XA = M.useRef(a);
  XA.current = a;
  const ie = M.useMemo(() => new Map(t.characters.map((lA) => [lA.id, lA])), [t.characters]), $A = n?.type === "group", ZA = n ? ie.get(n.members[0]) : void 0, Be = n?.type === "direct" ? n.members[0] ?? null : null, Le = QYA(Be), [Oe, LA] = M.useState(null), Ee = Le.view?.active?.sceneId ?? null, NA = n?.settings.mode ?? null;
  M.useEffect(() => {
    R(false);
  }, [NA, Ee]), M.useEffect(() => {
    k && R(true);
  }, [k, NA, Ee]), M.useEffect(() => {
    Be && oA.get(`/api/conversations/${e}`).then(s).catch(() => {
    });
  }, [Ee, Be, e]);
  const we = baA(Be), { rel: Ne } = SaA(Be), ge = M.useRef(Be);
  ge.current = Be;
  const _e = M.useCallback((lA) => {
    lA.characterId === ge.current && Ae({ fx: "stageUp", key: Date.now(), banner: `關係升到「${lA.stageName}」` });
  }, []);
  k1A(Be, _e);
  const kA = t.user, Ge = M.useMemo(() => ({ avatar: kA.avatar, name: kA.nickname || kA.name || "我", frame: kA.frame, frameFit: kA.frameFit }), [kA]), he = M.useCallback((lA) => lA === "user" ? "你" : ie.get(lA)?.name ?? "TA", [ie]), it = GY(n?.settings.style, kA.chatStyle), ut = it.id !== "default", On = ut ? void 0 : n?.settings.bubbleMine ?? kA.bubbleMine, ps = ut ? void 0 : n?.settings.bubbleTheirs ?? kA.bubbleTheirs, Ma = q1A(), ts = M.useRef(null), Ln = n?.settings.background ?? kA.chatBackground ?? "bg-paper", ni = /^(\/|https?:|data:)/.test(Ln), ws = M.useCallback((lA) => {
    if (!iA.current.has(lA.id) && (iA.current.add(lA.id), r((ce) => [...ce, lA]), dA((ce) => new Set(ce).add(lA.id)), lA.kind === "text" || lA.kind === "voice")) {
      const ce = ohA(lA.content);
      ce && Ae((be) => be?.fx === "stageUp" ? be : { fx: ce, key: Date.now() });
    }
  }, []);
  M.useEffect(() => {
    let lA = true;
    return tA.current = true, iA.current = /* @__PURE__ */ new Set(), dA(/* @__PURE__ */ new Set()), O(null), _A.set({ viewing: e }), oA.get(`/api/conversations/${e}`).then((ce) => lA && s(ce)).catch(() => A("/")), oA.get(`/api/conversations/${e}/messages?limit=50`).then((ce) => {
      lA && (iA.current = new Set(ce.map((be) => be.id)), r(ce), cA(ce.length >= 50), de(true));
    }), oA.post(`/api/conversations/${e}/read`).then(() => _A.refreshLists()), () => {
      lA = false, _A.set({ viewing: null }), ff();
    };
  }, [e, A]), M.useEffect(() => {
    !n || $A || !ZA || oA.get(`/api/characters/${ZA.id}/home`).then((lA) => rA(lA.current ? lA.current.activity : null));
  }, [n, $A, ZA]), M.useEffect(() => _A.onEvent((lA) => {
    if (lA.type === "message" && lA.message.conversationId === e) {
      if (ws(lA.message), oA.post(`/api/conversations/${e}/read`), lA.message.sender !== "user" && n?.settings.autoVoice && (lA.message.kind === "text" || lA.message.kind === "voice")) {
        const ce = ie.get(lA.message.sender);
        ce && kb(lA.message.content, ce);
      }
    } else if (lA.type === "message_update" && lA.message.conversationId === e) r((ce) => ce.map((be) => be.id === lA.message.id ? lA.message : be));
    else if (lA.type === "messages_removed" && lA.conversationId === e) {
      const ce = new Set(lA.ids);
      r((be) => be.filter((He) => !ce.has(He.id)));
    } else lA.type === "refresh" && lA.scope === `conversation:${e}` && oA.get(`/api/conversations/${e}/messages?limit=50`).then((ce) => {
      iA.current = new Set(ce.map((be) => be.id)), r(ce);
    });
  }), [e, n, ie, ws]);
  const is = M.useMemo(() => [...a].reverse().find((lA) => lA.sender !== "user" && lA.turnId)?.turnId ?? null, [a]);
  M.useEffect(() => {
    if (!is) return BA(null);
    oA.get(`/api/turns/${is}`).then((lA) => BA({ turnId: is, ...lA }));
  }, [is, a.length]), M.useLayoutEffect(() => {
    const lA = G.current;
    if (!lA) return;
    const ce = new ResizeObserver(() => VA(lA.offsetHeight));
    return ce.observe(lA), () => ce.disconnect();
  }, [n]), M.useLayoutEffect(() => {
    const lA = F.current;
    lA && tA.current && (lA.scrollTop = lA.scrollHeight);
  }, [a, i.length, Fe]);
  const qo = !!n;
  M.useEffect(() => {
    const lA = F.current;
    if (!lA) return;
    const ce = (be) => {
      tA.current && be.target instanceof HTMLImageElement && (lA.scrollTop = lA.scrollHeight);
    };
    return lA.addEventListener("load", ce, true), () => lA.removeEventListener("load", ce, true);
  }, [qo]);
  const paging = M.useRef(null);
  M.useLayoutEffect(() => {
    const pending = paging.current;
    if (!pending?.restore || pending.head === a[0]?.id) return;
    paging.current = null;
    // Native scroll anchoring may already have moved the scroller. Correct
    // just the residual displacement of the same bubble before the next paint.
    const { root, anchor, top } = pending;
    if (root === F.current && anchor && root.contains(anchor) && !tA.current)
      root.scrollTop += anchor.getBoundingClientRect().top - top;
  }, [a]);
  const Fg = async () => {
    const root = F.current;
    if (!root) return;
    const gap = root.scrollHeight - root.scrollTop - root.clientHeight;
    tA.current = gap < 80;
    x(gap > 480);
    ts.current?.style.setProperty("--cs-scroll", String(Math.round(gap)));
    if (root.scrollTop >= 40 || !EA || !a.length || paging.current || Me) return;
    const first = a[0], pending = paging.current = { root, head: first.id };
    const current = () => root === F.current && paging.current === pending && XA.current[0]?.id === first.id;
    try {
      const rows = await oA.get(ywOlderURL(e, first.createdAt, first.id, 50));
      if (!current()) return;
      if (!Array.isArray(rows)) throw new Error("歷史訊息格式錯誤");
      if (rows.length < 50) cA(false);
      if (!rows.length) return;
      if (rows[0].id === first.id) throw new Error("歷史訊息讀取位置未前進");
      for (const row of rows) iA.current.add(row.id);
      const anchor = root.querySelector("[data-id]");
      Object.assign(pending, { restore: true, anchor, top: anchor?.getBoundingClientRect().top });
      r(messages => ywPrependMessages(messages, rows));
    } catch {
      if (current()) _A.toast({ title: "沒能載入較早的訊息", body: "請再往上捲動重試" });
    } finally {
      if (!pending.restore && paging.current === pending) paging.current = null;
    }
  }, La = () => {
    Z.current && (Z.current.style.height = "auto");
  }, Hn = async (lA) => {
    const ce = (lA ?? g).trim();
    if (!ce) return;
    const be = Y;
    if (I(""), O(null), La(), tA.current = true, it.ripple && ts.current && G.current) {
      const He = ts.current.getBoundingClientRect(), We = (G.current.querySelector(".cbtn.send") ?? G.current).getBoundingClientRect();
      Ma.fire(We.left + We.width / 2 - He.left, We.top + We.height / 2 - He.top);
    }
    try {
      ws(await oA.post(`/api/conversations/${e}/messages`, { text: ce, quoteId: be?.id }));
    } catch (He) {
      _A.toast({ title: "沒送出去", body: He.message }), I(ce), O(be);
    }
  }, Vo = async (lA) => {
    _(true);
    try {
      const ce = new FormData();
      ce.append("file", await Ol(lA, Tl.photo));
      const be = await oA.upload("/api/upload", ce);
      tA.current = true;
      const He = g.trim(), We = Y;
      I(""), O(null), La(), ws(await oA.post(`/api/conversations/${e}/messages`, { image: be.url, text: He, quoteId: We?.id }));
    } catch (ce) {
      _A.toast({ title: "圖片沒送出去", body: ce.message });
    }
    _(false);
  }, Po = () => {
    if (IA) {
      fA.current(), V(false);
      return;
    }
    V(true), fA.current = JaA((lA) => {
      V(false), lA && Hn(lA);
    }, (lA) => I(lA));
  }, Nn = M.useCallback(async (lA) => {
    const ce = ie.get(lA.sender);
    ce && (mA(lA.id), await kb(lA.content, ce), mA(null));
  }, [ie]), Ki = async (lA) => {
    const ce = await oA.put(`/api/conversations/${e}`, { settings: lA });
    s(ce);
  }, na = async (lA) => {
    B(false), tA.current = true, await oA.post(`/api/conversations/${e}/action`, lA);
  }, kr = async (lA, ce) => {
    E(null);
    try {
      const be = await oA.post(`/api/messages/${lA.id}/react`, { emoji: lA.meta.reactions?.user === ce ? null : ce });
      r((He) => He.map((We) => We.id === be.id ? be : We));
    } catch (be) {
      _A.toast({ title: "沒按到", body: be.message });
    }
  }, vr = (lA, ce = false) => {
    const be = F.current?.querySelector(`[data-id="${CSS.escape(lA)}"]`);
    if (!be) return _A.toast({ title: "找不到原訊息", body: "可能是比較早的訊息，往上捲動載入後再點一次" });
    tA.current = false, be.scrollIntoView({ block: "center", behavior: ce ? "auto" : "smooth" }), te(lA), window.setTimeout(() => te((He) => He === lA ? null : He), 1500);
  }, Na = !!n;
  M.useEffect(() => {
    if (!k || !pe || !Na) return;
    let lA = true;
    return (async () => {
      const ce = XA.current;
      ce.length && !ce.some((We) => We.id === k) && Te(true);
      const { status: be, buffer: He } = await PYA({ target: k, targetAt: v, loaded: ce, fetchOlder: (at, id) => oA.get(ywOlderURL(e, at, id, nTA)), maxPages: sTA, cancelled: () => !lA });
      if (!(!lA || be === "cancelled")) {
        if (Te(false), be === "found") {
          if (He.length) {
            const We = He;
            for (const ti of We) iA.current.add(ti.id);
            tA.current = false, r(messages => ywPrependMessages(messages, We));
          }
          gA(k);
        } else be === "failed" ? _A.toast({ title: "沒能跳到那則訊息", body: "載入較早的訊息時出了點問題，等一下再試" }) : be === "too-far" ? _A.toast({ title: "那則訊息太早了", body: "往上捲動載入更早的訊息，就能找到它" }) : _A.toast({ title: "找不到那則訊息", body: "可能已經刪除，或被重說的新版本換掉了" });
        eA((We) => {
          const ti = new URLSearchParams(We);
          return ti.delete("m"), ti.delete("at"), ti;
        }, { replace: true });
      }
    })(), () => {
      lA = false;
    };
  }, [k, v, pe, Na, e, eA]), M.useEffect(() => {
    yA && (gA(null), F.current?.querySelector(`[data-id="${CSS.escape(yA)}"]`) ? vr(yA, true) : _A.toast({ title: "找不到那則訊息", body: "那則訊息現在沒辦法顯示（可能已經撤回）" }));
  }, [yA]);
  const kn = M.useMemo(() => a.filter((lA) => (lA.kind === "text" || lA.kind === "voice" || lA.kind === "image") && !lA.meta.recalled).map((lA) => lA.id), [a]), $ = (lA) => {
    y((ce) => {
      if (!ce || !kn.includes(lA.id)) return ce;
      const be = new Set(ce.ids);
      if (be.has(lA.id)) return be.delete(lA.id), { anchor: null, ids: be };
      if (ce.anchor && ce.anchor !== lA.id) {
        for (const He of TYA(kn, ce.anchor, lA.id)) be.add(He);
        return { anchor: null, ids: be };
      }
      return be.add(lA.id), { anchor: lA.id, ids: be };
    });
  }, SA = async () => {
    if (!(!p?.ids.size || S)) {
      b(true);
      try {
        const lA = a.filter((We) => p.ids.has(We.id)), ce = lA.map((We) => ({ mine: We.sender === "user", name: We.sender === "user" ? Ge.name || "我" : he(We.sender), text: We.kind === "image" ? String(We.meta.caption ?? "") : We.content, image: We.kind === "image" ? We.content : void 0, time: new Date(We.createdAt).toLocaleTimeString("zh-TW", { hour: "2-digit", minute: "2-digit", hour12: false }) })), be = new Date(lA[0].createdAt), He = await VYA(ce, WYA(ts.current), n?.title ?? "聊天", `${be.getFullYear()}/${be.getMonth() + 1}/${be.getDate()}`);
        He !== "cancelled" && (_A.toast(He === "shared" ? { title: "長圖做好了", body: "" } : { title: "長圖已下載", body: `${lA.length} 則訊息` }), y(null));
      } catch (lA) {
        _A.toast({ title: "長圖沒有做成", body: lA.message });
      } finally {
        b(false);
      }
    }
  }, KA = () => {
    const lA = F.current;
    lA && (tA.current = true, lA.scrollTo({ top: lA.scrollHeight, behavior: "smooth" }));
  }, TA = async (lA) => {
    try {
      await oA.post(`/api/messages/${lA.id}/keep`), _A.toast({ title: "已收進回憶冊", body: "之後在回憶冊點這張卡，可以跳回這一則", url: ZA ? `/character/${ZA.id}/memories` : void 0, page: true });
    } catch (ce) {
      _A.toast({ title: "沒收藏到", body: ce.message });
    }
  };
  if (!n) return o.jsx("div", { className: "chatroom" });
  const JA = Be && we?.enabled ? we : null, ke = JA ? eTA[JA.presence] : void 0, fe = Be && Ne?.enabled ? Ne : null, me = fe?.unlocks.call && !fe.unlocks.call.open ? `到「${fe.unlocks.call.stageName}」就能通話` : null, xe = [ke, JA?.emoji ? `心情${JA.label}` : ""].filter(Boolean).join("，"), Qe = async () => {
    if (ZA) {
      if (me) return _A.toast({ title: "通話還沒解鎖", body: me });
      try {
        const lA = await oA.post("/api/calls", { characterId: ZA.id });
        A(`/call/${lA.call.id}`, { state: { line: lA.line } });
      } catch (lA) {
        _A.toast({ title: lA.status === 403 ? "通話還沒解鎖" : "電話沒撥出去", body: lA.message });
      }
    }
  }, Xe = i.map((lA) => ie.get(lA)?.name).filter(Boolean), rt = Xe.length ? o.jsxs(o.Fragment, { children: [o.jsxs("span", { className: "typing-dots", children: [o.jsx("i", {}), o.jsx("i", {}), o.jsx("i", {})] }), " ", $A ? `${Xe.join("、")} ` : "", "正在輸入"] }) : $A ? n.members.map((lA) => ie.get(lA)?.name).join("、") : nA ? o.jsxs(o.Fragment, { children: [o.jsx("span", { className: "dot" }), nA] }) : ZA?.data.relation, je = [...a].reverse().find((lA) => lA.sender === "user" && vb(lA)), ft = !!je && (i.length > 0 || a.some((lA) => lA.createdAt > je.createdAt && lA.sender !== "user" && lA.sender !== "system")), dt = [...a].reverse().find((lA) => vb(lA)), Vt = [];
  let Xt = 0;
  a.forEach((lA, ce) => {
    lA.createdAt - Xt > YaA && Vt.push(o.jsx("div", { className: "sep", children: RE(lA.createdAt) }, `sep-${lA.id}`));
    let be = ce - 1, He = ce + 1;
    // Tool and reasoning runs are never grouped into adjacent bubbles.
    // Only look past such a run on its two visible boundaries.
    if (vb(lA)) {
      while (be >= 0 && sG(a[be])) be--;
      while (He < a.length && sG(a[He])) He++;
    }
    const We = a[be], ti = a[He], ns = k8(We, lA), Rr = k8(lA, ti), ze = ns ? Rr ? "mid" : "last" : Rr ? "first" : "solo", Nc = lA === je ? { time: lA.createdAt, status: ft ? "已讀" : "已送達" } : lA === dt ? { time: lA.createdAt } : null;
    Vt.push(o.jsx(f8, { m: lA, sender: ie.get(lA.sender), mine: lA.sender === "user", group: ze, showName: $A && !ns, meta: Nc, me: Ge, nameOf: he, bubbleMine: On, bubbleTheirs: ps, playing: hA === lA.id, onPlay: Nn, onMenu: (In, Xl) => E({ m: In, rect: Xl }), onAvatar: () => A(`/character/${lA.sender}`), onQuote: vr, stickers: t.stickers, fresh: aA.has(lA.id), typewriter: it.typewriter, starred: m.starred.has(lA.id), onSwipeLeft: (In) => {
      m.toggle(In.id);
    }, selecting: !!p, selected: !!p?.ids.has(lA.id), onSelect: $, flash: xA === lA.id }, lA.id)), lA.meta.crisis && Vt.push(o.jsx(BTA, { resources: lA.meta.crisisKind && t.ywCrisisRes?.[lA.meta.crisisKind] || t.crisisResources }, `cr-${lA.id}`)), CA && CA.count > 1 && lA.turnId === CA.turnId && (!ti || ti.turnId !== CA.turnId) && Vt.push(o.jsxs("div", { className: "variant-bar", children: [o.jsx("button", { "aria-label": "上一版", disabled: CA.active === 0, onClick: () => oA.post(`/api/turns/${CA.turnId}/variant`, { variant: CA.active - 1 }), children: o.jsx(pr, { size: 15 }) }), CA.active + 1, " / ", CA.count, o.jsx("button", { "aria-label": "下一版", disabled: CA.active >= CA.count - 1, onClick: () => oA.post(`/api/turns/${CA.turnId}/variant`, { variant: CA.active + 1 }), children: o.jsx(Ft, { size: 15 }) })] }, `var-${lA.id}`)), Xt = lA.createdAt;
  });
  const yi = n.settings.chapterId, ye = n.settings.mode ?? (n.type === "story" ? "novel" : "chat"), Li = !!Be && !!ZA && (ye === "face" || !!Le.view?.active), Dt = Li && !J && !p, An = n.settings.nowPlaying, ln = n.settings.wallDim ?? 0.12, _n = n.settings.wallBlur ?? 0, ct = c?.m.sender === "user";
  return o.jsxs("div", { ref: ts, className: `chatroom ${An ? "has-np" : ""} ${Dt ? "face-on" : ""}`, "data-chatstyle": ut ? it.id : void 0, style: { "--foot-h": `${Fe}px` }, children: [o.jsx("div", { className: `room-wall ${ni ? "" : `is-preset ${Ln}`}`, style: ni ? { backgroundImage: `url(${Ln})`, filter: _n ? `blur(${_n}px)` : void 0 } : void 0 }), ni && ln > 0 && o.jsx("div", { className: "room-shade", style: { opacity: ln } }), Le.view?.active && o.jsx("div", { className: "date-wall", style: { backgroundImage: `linear-gradient(160deg, ${Le.view.active.colors.join(", ")})` }, "aria-hidden": true }), o.jsx(W1A, { style: it.id, scan: n.settings.styleScan ?? true }), it.statusBar && o.jsx(K1A, { stageName: fe?.stageName, percent: fe ? fe.nextAt ? (fe.points - fe.floor) / Math.max(1, fe.nextAt - fe.floor) * 100 : 100 : null }), Ma.ripples, JA?.ambience === "glow" && o.jsx(lTA, {}), JA?.ambience === "cold" && o.jsx("div", { className: "v4-ambience v4-cold", "aria-hidden": true }), o.jsxs("header", { className: "room-head", children: [o.jsx("div", { className: "side", children: o.jsx("button", { className: "rh-btn glass", "aria-label": "返回", onClick: () => window.history.length > 1 ? A(-1) : A("/"), children: o.jsx(pr, { size: 23 }) }) }), o.jsxs("div", { className: "rh-who glass", children: [o.jsxs("button", { className: `v4-who-main ${R1A(JA)}`, onClick: () => !$A && ZA && A(`/character/${ZA.id}`), "aria-label": $A ? n.title : `${n.title} 的主頁${xe ? `（${xe}）` : ""}`, children: [$A ? o.jsx(rTA, { members: n.members.map((lA) => ie.get(lA)) }) : o.jsx("span", { className: "v4-presence", title: ke, children: o.jsx(Xi, { ch: ZA, size: 38 }) }), o.jsxs("div", { className: "names", children: [o.jsxs("div", { className: "n v4-name", children: [o.jsx("span", { className: "v4-name-t", children: n.title }), JA?.emoji && o.jsx("span", { className: "v4-mood", title: `心情：${JA.label}`, children: JA.emoji })] }), o.jsx("div", { className: "s", children: rt })] })] }), fe && o.jsxs("button", { className: `v4-stage ${fe.pendingEvent ? "has-event" : ""}`, "aria-label": `關係階段：${fe.stageName}，點開看進度`, onClick: () => FA(true), children: [o.jsx(wr, { size: 12, fill: "currentColor" }), o.jsx("span", { className: "v4-stage-t", children: fe.stageName })] })] }), o.jsxs("div", { className: "side r", children: [!$A && ZA && o.jsxs("button", { className: `rh-btn glass ${me ? "v4-locked" : ""}`, "aria-label": me ? `打電話（還沒解鎖：${me}）` : "打電話", onClick: () => {
    Qe();
  }, children: [o.jsx(vE, { size: 19 }), me && o.jsx("span", { className: "v4-lock-badge", "aria-hidden": true, children: o.jsx(Hi, { size: 10, strokeWidth: 2.6 }) })] }), o.jsx("button", { className: "rh-btn glass", "aria-label": "聊天設定", onClick: () => z(true), children: o.jsx(eT, { size: 21 }) })] })] }), An && o.jsx(dTA, { np: An, onClose: () => Ki({ nowPlaying: null }) }), Me && o.jsx("div", { className: "v4-seek glass strong", role: "status", children: "正在找那則訊息…" }), Dt && ZA && o.jsx(UYA, { character: ZA, messages: a, typing: i.length > 0, feel: JA, userName: Ge.name, stickerName: (lA) => t.stickers[lA]?.name ?? lA, top: Be && Le.view?.active ? o.jsx(w8, { active: Le.view.active, characterId: Be, onEnd: (lA) => {
    LA(lA), Le.reload();
  } }) : null, onShowList: () => R(true) }), Li && J && !p && o.jsxs("button", { className: "face-toggle back glass", onClick: () => R(false), children: [o.jsx(RQ, { size: 14, "aria-hidden": true }), " 面對面"] }), o.jsxs("div", { className: "chat-scroll", ref: F, onScroll: Fg, onClick: () => B(false), children: [Be && Le.view?.active && o.jsx(w8, { active: Le.view.active, characterId: Be, onEnd: (lA) => {
    LA(lA), Le.reload();
  } }), Be && ZA && !Le.view?.active && o.jsx(BYA, { characterId: Be, name: ZA.name }), Vt, i.map((lA) => o.jsxs("div", { className: "msg theirs g-solo fresh", children: [o.jsx("div", { className: "av-slot", children: o.jsx(Xi, { ch: ie.get(lA), size: 32 }) }), o.jsx("div", { className: "col", children: o.jsx("div", { className: "bwrap", children: o.jsx("div", { className: "bubble theirs", "aria-label": "正在輸入", children: o.jsxs("span", { className: "typing-dots", children: [o.jsx("i", {}), o.jsx("i", {}), o.jsx("i", {})] }) }) }) })] }, `typing-${lA}`))] }), L && !p && !Dt && o.jsx("button", { className: "ks-bottom glass strong", "aria-label": "回到最新的訊息", onClick: KA, children: o.jsx(_jA, { size: 19 }) }), o.jsxs("div", { className: "room-foot", ref: G, children: [p && o.jsxs("div", { className: "ks-pickbar glass strong", role: "toolbar", "aria-label": "多選訊息", children: [o.jsxs("div", { className: "grow", children: [o.jsxs("b", { children: ["已選 ", p.ids.size, " 則"] }), o.jsx("div", { className: "small muted", children: p.anchor ? "再點另一則，中間整段都會選起來" : "點訊息選取或取消" })] }), o.jsx("button", { className: "btn sm", onClick: () => y(null), children: "取消" }), o.jsxs("button", { className: "btn primary sm", disabled: !p.ids.size || S, onClick: () => {
    SA();
  }, children: [o.jsx(hJA, { size: 15, "aria-hidden": true }), " ", S ? "製作中…" : "匯出長圖"] })] }), C && o.jsxs("div", { className: "tools glass strong", children: [!$A && ZA && o.jsx(_s, { icon: o.jsx(Bp, { size: 21 }), label: "戳一戳", onClick: () => {
    B(false), oA.post(`/api/characters/${ZA.id}/poke`);
  } }), !$A && o.jsx(_s, { icon: o.jsx(Ep, { size: 21 }), label: "轉帳", onClick: () => H("transfer") }), Be && o.jsx(_s, { icon: o.jsx(eG, { size: 21 }), label: "紅包", onClick: () => {
    B(false), H("redpacket");
  } }), Be && o.jsx(_s, { icon: o.jsx(CT, { size: 21 }), label: "商城", onClick: () => A(`/life/mall?to=${Be}`) }), o.jsx(_s, { icon: o.jsx(iaA, { size: 21 }), label: "擲骰子", onClick: () => na({ type: "dice" }) }), o.jsx(_s, { icon: o.jsx(UJA, { size: 21 }), label: "猜拳", onClick: () => na({ type: "rps" }) }), o.jsx(_s, { icon: o.jsx(sT, { size: 21 }), label: "一起聽歌", onClick: () => H("music") }), o.jsx(_s, { icon: o.jsx(EaA, { size: 21 }), label: "貼圖", onClick: () => H("sticker") }), !$A && ZA && o.jsx(_s, { icon: o.jsx(WC, { size: 21 }), label: "背單詞", onClick: async () => {
    B(false);
    try {
      await oA.post("/api/life/vocab/quiz", { characterId: ZA.id });
    } catch (lA) {
      _A.toast({ title: "背單詞", body: lA.message }), A("/life/vocab");
    }
  } }), !$A && o.jsx(_s, { icon: o.jsx(BaA, { size: 21 }), label: "挑穿搭", onClick: () => H("outfit") }), Be && o.jsx(_s, { icon: o.jsx(EM, { size: 21 }), label: "約會", onClick: () => {
    B(false), Le.reload(), H("date");
  } }), Be && o.jsx(_s, { icon: o.jsx(AT, { size: 21 }), label: "事件時鐘", onClick: () => H("clock") }), Be && o.jsx(_s, { icon: o.jsx(OJA, { size: 21 }), label: "TA 的手機", onClick: () => A(`/c/${Be}/phone`) }), !$A && ZA && o.jsx(_s, { icon: o.jsx(Mc, { size: 21 }), label: "小家", onClick: () => A(`/home/${ZA.id}`) }), !$A && ZA && o.jsx(_s, { icon: o.jsx(Jl, { size: 21 }), label: "TA 的主頁", onClick: () => A(`/character/${ZA.id}`) })] }), Y && o.jsxs("div", { className: "quote-chip glass strong", children: [o.jsx("span", { className: "bar" }), o.jsxs("span", { className: "txt", children: [o.jsxs("b", { children: ["回覆 ", he(Y.sender)] }), Y.kind === "image" ? "[圖片]" : Y.kind === "sticker" ? "[貼圖]" : Y.content] }), o.jsx("button", { className: "x", "aria-label": "取消引用", onClick: () => O(null), children: o.jsx(rn, { size: 15 }) })] }), Be && !C && Le.view && (ye === "face" || Le.view.active) && o.jsx(dYA, { actions: Le.view.quickActions, onSend: (lA) => {
    Hn(lA);
  } }), o.jsxs("div", { className: "composer glass", children: [Be && o.jsx(CohabButton, {room:e,character:Be},Be), o.jsx("button", { className: `cbtn plus ${C ? "on" : ""}`, "aria-label": "更多功能", onClick: () => B((lA) => !lA), children: o.jsx(ks, { size: 22 }) }), o.jsx("textarea", { ref: Z, rows: 1, value: g, placeholder: IA ? "正在聽…" : $A ? "在群組裡說點什麼…" : `傳訊息給 ${n.title}…`, onChange: (lA) => {
    I(lA.target.value), lA.target.style.height = "auto", lA.target.style.height = Math.min(120, lA.target.scrollHeight) + "px";
  }, onKeyDown: (lA) => {
    lA.key === "Enter" && !lA.shiftKey && !lA.nativeEvent.isComposing && lA.nativeEvent.keyCode !== 229 && window.matchMedia("(pointer: fine)").matches && (lA.preventDefault(), Hn());
  } }), o.jsxs("label", { className: "cbtn", "aria-label": "傳圖片", style: { cursor: "pointer", opacity: W ? 0.5 : 1 }, children: [o.jsx(KC, { size: 21 }), o.jsx("input", { type: "file", accept: "image/*", hidden: true, disabled: W, onChange: (lA) => {
    const ce = lA.target.files?.[0];
    lA.target.value = "", ce && Vo(ce);
  } })] }), g.trim() || !jaA() ? o.jsx("button", { className: "cbtn send", "aria-label": "傳送", disabled: !g.trim(), onClick: () => {
    Hn();
  }, children: o.jsx(KjA, { size: 20, strokeWidth: 2.4 }) }) : o.jsx("button", { className: `cbtn ${IA ? "rec" : ""}`, "aria-label": "語音輸入", onClick: Po, children: o.jsx(raA, { size: 21 }) })] })] }), vA && o.jsx(yYA, { fx: vA.fx, banner: vA.banner, onDone: () => Ae(null) }, vA.key), c && o.jsx(uTA, { rect: c.rect, mine: ct, current: c.m.meta.reactions?.user, onClose: () => E(null), onReact: (lA) => kr(c.m, lA), preview: o.jsx(f8, { m: c.m, sender: ie.get(c.m.sender), mine: ct, group: "solo", showName: false, me: Ge, nameOf: he, bubbleMine: On, bubbleTheirs: ps, stickers: t.stickers, preview: true }), items: [{ label: "引用回覆", icon: o.jsx(xJA, { size: 17 }), run: () => {
    O(c.m), Z.current?.focus();
  } }, ...!ct && ie.get(c.m.sender) && (c.m.kind === "text" || c.m.kind === "voice") ? [{ label: "朗讀", icon: o.jsx(paA, { size: 17 }), run: () => {
    Nn(c.m);
  } }] : [], ...c.m.kind === "text" || c.m.kind === "voice" ? [{ label: "複製", icon: o.jsx(taA, { size: 17 }), run: () => {
    navigator.clipboard?.writeText(c.m.content);
  } }] : [], ...(c.m.kind === "text" || c.m.kind === "voice") && !c.m.meta.recalled ? [{ label: m.starred.has(c.m.id) ? "從摘句本拿掉" : "收進摘句本", icon: o.jsx(caA, { size: 17 }), run: () => {
    m.toggle(c.m.id);
  } }] : [], ...kn.includes(c.m.id) ? [{ label: "多選", icon: o.jsx(saA, { size: 17 }), run: () => y({ anchor: c.m.id, ids: /* @__PURE__ */ new Set([c.m.id]) }) }] : [], ...Be && iTA.includes(c.m.kind) && !c.m.meta.recalled ? [{ label: "收藏為回憶", icon: o.jsx(BM, { size: 17 }), run: () => {
    TA(c.m);
  } }] : [], ...!ct && c.m.turnId ? [{ label: "重說", icon: o.jsx(IT, { size: 17 }), run: () => {
    oA.post(`/api/turns/${c.m.turnId}/regenerate`);
  } }] : [], ...Be && !ct && c.m.turnId && ie.get(c.m.sender) ? [{ label: "不像 TA", icon: o.jsx(nT, { size: 17 }), run: () => se(c.m) }] : [], { label: "回溯到這裡", icon: o.jsx(maA, { size: 17 }), run: async () => {
    confirm("回溯到這一則？之後的對話會被刪除，因此記下的事也會一併撤回。") && await oA.post(`/api/messages/${c.m.id}/rollback`);
  } }, { label: "刪除", icon: o.jsx(Vs, { size: 17 }), danger: true, run: () => {
    oA.del(`/api/messages/${c.m.id}`);
  } }] }), o.jsx(V1A, { open: q === "style", onClose: () => H(null), value: it, onPick: (lA) => {
    Ki({ style: lA });
  }, scan: n.settings.styleScan ?? true, onScan: (lA) => {
    Ki({ styleScan: lA });
  }, isDefaultForAll: (kA.chatStyle ?? "default") === it.id, onAll: () => {
    _A.saveUser({ chatStyle: it.id });
  } }), o.jsx(vYA, { open: d, onClose: () => f(false), conversationId: e, onPick: (lA, ce) => eA({ m: lA, at: String(ce) }, { replace: true }) }), o.jsxs(Ot, { open: P, onClose: () => z(false), title: $A ? "群組設定" : "聊天設定", children: [o.jsxs("button", { className: "set-row", onClick: () => {
    z(false), f(true);
  }, children: [o.jsx(Yl, { size: 18, "aria-hidden": true }), o.jsxs("div", { className: "grow", children: ["搜尋聊天內容", o.jsx("div", { className: "small muted", children: "找說過的話，點一下跳回那一則" })] }), o.jsx(Ft, { size: 18, color: "var(--ink-3)" })] }), !$A && ZA && o.jsxs("button", { className: "set-row", onClick: () => {
    z(false), H("model");
  }, children: [o.jsxs("div", { className: "grow", children: ["TA 用的模型", o.jsx("div", { className: "small muted", children: hTA(ZA.data.model, t) })] }), o.jsx(Ft, { size: 18, color: "var(--ink-3)" })] }), o.jsxs("div", { className: "field", children: [o.jsx("span", { children: "回覆模式" }), o.jsx(fs, { value: ye, onChange: (lA) => Ki({ mode: lA }), options: Object.entries(t.modes).map(([lA, ce]) => ({ value: lA, label: `${ce.label}` })) }), o.jsxs("div", { className: "small muted", style: { marginTop: 6 }, children: [t.modes[ye]?.range, "：", ye === "chat" ? "像傳訊息一樣的短句連發" : ye === "novel" ? "有動作、神情描寫的小說筆法" : ye === "face" ? "像待在彼此身邊：動作用括號、說的話用引號" : "沉浸式長篇描寫"] })] }), o.jsxs("div", { className: "row", style: { marginBottom: 14 }, children: [o.jsxs("div", { className: "grow", children: ["自動播放語音", o.jsx("div", { className: "small muted", children: "新訊息會用 TA 的聲音念出來" })] }), o.jsx(Ci, { on: !!n.settings.autoVoice, onChange: (lA) => Ki({ autoVoice: lA }) })] }), o.jsxs("button", { className: "set-row", onClick: () => {
    z(false), H("style");
  }, children: [o.jsxs("span", { className: "cs-thumb cs-thumb-mini", "data-chatstyle": it.id, "aria-hidden": true, children: [o.jsx("i", {}), o.jsx("i", {})] }), o.jsxs("div", { className: "grow", children: ["聊天室風格", o.jsxs("div", { className: "small muted", children: [it.name, "・", it.desc] })] }), o.jsx(Ft, { size: 18, color: "var(--ink-3)" })] }), o.jsxs("div", { className: "field", children: [o.jsx("span", { children: "聊天桌布" }), o.jsxs("div", { className: "wall-grid", children: [t.dressup.backgrounds.map((lA) => {
    const ce = (n.settings.background ?? kA.chatBackground ?? "bg-paper") === lA.id, be = yb(lA, t.ownedDressup);
    return o.jsxs("button", { className: `${ce ? "on" : ""} ${be ? "locked" : ""}`, disabled: !!be, "aria-label": be ? `${lA.name}（${be}才能拿到）` : void 0, onClick: () => Ki({ background: lA.id }), children: [be && o.jsxs("span", { className: "dress-lock", children: ["🔒 ", be] }), o.jsx("div", { className: `bg-swatch ${lA.id}` }), lA.name] }, lA.id);
  }), o.jsxs("label", { className: ni ? "on" : "", style: { cursor: "pointer" }, children: [o.jsx("div", { className: "bg-swatch upload", style: ni ? { backgroundImage: `url(${Ln})` } : void 0, children: !ni && o.jsx(KC, { size: 20 }) }), ni ? "我的圖片" : "上傳圖片", o.jsx("input", { type: "file", accept: "image/*", hidden: true, onChange: async (lA) => {
    const ce = lA.target.files?.[0];
    if (!ce) return;
    const be = new FormData();
    be.append("file", await Ol(ce, Tl.wallpaper));
    const He = await oA.upload("/api/upload", be);
    await Ki({ background: He.url });
  } })] })] }), ni && o.jsxs("div", { style: { marginTop: 12 }, children: [o.jsxs("div", { className: "slider-row", children: [o.jsx("span", { className: "lab", children: "暗一點" }), o.jsx("input", { className: "slider", type: "range", min: 0, max: 60, value: Math.round(ln * 100), onChange: (lA) => s({ ...n, settings: { ...n.settings, wallDim: Number(lA.target.value) / 100 } }), onPointerUp: (lA) => Ki({ wallDim: Number(lA.target.value) / 100 }), "aria-label": "桌布暗度" })] }), o.jsxs("div", { className: "slider-row", children: [o.jsx("span", { className: "lab", children: "模糊" }), o.jsx("input", { className: "slider", type: "range", min: 0, max: 20, value: _n, onChange: (lA) => s({ ...n, settings: { ...n.settings, wallBlur: Number(lA.target.value) } }), onPointerUp: (lA) => Ki({ wallBlur: Number(lA.target.value) }), "aria-label": "桌布模糊" })] })] })] }), o.jsxs("div", { className: "field", children: [o.jsxs("span", { children: ["這個對話的氣泡", o.jsx("em", { children: "（預設跟隨「裝扮空間」）" })] }), o.jsxs("div", { className: "chips", children: [o.jsx("button", { className: `chip ${n.settings.bubbleTheirs ? "" : "on"}`, onClick: () => Ki({ bubbleMine: void 0, bubbleTheirs: void 0 }), children: "跟隨全域" }), t.dressup.bubbles.map((lA) => {
    const ce = yb(lA, t.ownedDressup);
    return o.jsx("button", { className: `chip ${n.settings.bubbleTheirs?.preset === lA.id ? "on" : ""} ${ce ? "locked" : ""}`, disabled: !!ce, title: ce ? `${ce}才能拿到` : void 0, onClick: () => Ki({ bubbleMine: { preset: lA.id }, bubbleTheirs: { preset: lA.id } }), children: ce ? `🔒 ${lA.name}（${ce}）` : lA.name }, lA.id);
  })] })] }), $A && o.jsxs("div", { className: "field", children: [o.jsx("span", { children: "成員" }), o.jsx("div", { className: "chips", children: n.members.map((lA) => o.jsxs("button", { className: "chip", onClick: () => A(`/character/${lA}`), children: [o.jsx(go, { src: ie.get(lA)?.avatar, name: ie.get(lA)?.name ?? "?", size: 20 }), " ", ie.get(lA)?.name] }, lA)) })] }), o.jsxs("div", { className: "stack", children: [yi && o.jsxs("button", { className: "btn primary block", onClick: async () => {
    const lA = await oA.post(`/api/story/${yi}/complete`);
    z(false), _A.toast({ title: "本章完成", body: lA.reward ? `獲得貼紙 ${t.stickers[lA.reward]?.emoji ?? ""} ${t.stickers[lA.reward]?.name ?? ""}` : "下一章已解鎖" });
  }, children: [o.jsx($Y, { size: 18 }), " 完成本章"] }), !$A && ZA && o.jsx("button", { className: "btn block", onClick: () => A(`/character/${ZA.id}/memories`), children: "事件簿與規則" }), o.jsx("button", { className: "btn ghost danger block", onClick: async () => {
    if (confirm($A ? "刪除這個群組？" : "清空聊天記錄？清除前會先把重要的事整理進記憶。")) if ($A) await oA.del(`/api/conversations/${e}`), await _A.refreshLists(), A("/");
    else {
      const lA = await oA.post(`/api/conversations/${e}/clear`);
      z(false), iA.current = /* @__PURE__ */ new Set(), r([]), _A.toast({ title: "已清除", body: lA.summarized ? `先幫你記下了 ${lA.summarized} 件事` : "已整理好「上次聊到哪」" });
    }
  }, children: $A ? "刪除群組" : "清空聊天記錄" })] })] }), o.jsx(pYA, { open: q === "redpacket", onClose: () => H(null), characterId: Be, name: ZA?.name }), o.jsx(ETA, { open: q === "transfer", onClose: () => H(null), characterId: ZA?.id, name: ZA?.name }), o.jsx(hYA, { open: q === "date", onClose: () => H(null), characterId: Be, name: ZA?.name ?? "TA", view: Le.view, onView: Le.setView }), o.jsx(mYA, { result: Oe, name: ZA?.name ?? "TA", onClose: () => LA(null) }), o.jsx(EYA, { open: q === "clock", onClose: () => H(null), characterId: Be, name: ZA?.name ?? "TA" }), o.jsx(QTA, { open: q === "music", onClose: () => H(null), onSend: async (lA) => {
    await Ki({ nowPlaying: lA }), await na({ type: "music", title: lA.title, artist: lA.artist });
  } }), ZA && o.jsx(fTA, { open: q === "model", onClose: () => H(null), characterId: ZA.id, current: ZA.data.model }), o.jsx(mTA, { open: q === "outfit", onClose: () => H(null), characterId: ZA?.id }), fe && o.jsx(cTA, { open: DA, onClose: () => FA(false), rel: fe, name: ZA?.name ?? n.title }), o.jsx(CTA, { m: ne, name: ZA?.name ?? "TA", onClose: () => se(null) }), o.jsx(Ot, { open: q === "sticker", onClose: () => H(null), title: "貼圖", children: o.jsx("div", { className: "dress-grid", style: { gridTemplateColumns: "repeat(5, 1fr)" }, children: Object.entries(t.stickers).map(([lA, ce]) => o.jsxs("button", { className: "tool", onClick: () => {
    H(null), na({ type: "sticker", sticker: lA });
  }, children: [o.jsx("span", { style: { fontSize: 32 }, children: ce.emoji }), ce.name] }, lA)) }) })] });
}
function rTA({ members: e }) {
  return o.jsxs("div", { className: "rh-group", children: [o.jsx(Xi, { ch: e[0], size: 26 }), o.jsx(Xi, { ch: e[1], size: 26 })] });
}
const UB = (e, A) => {
  const t = Math.sin(e * 91.7 + A * 233.3) * 43758.5453;
  return t - Math.floor(t);
}, gTA = Array.from({ length: 12 }, (e, A) => {
  const t = 16 + UB(A, 1) * 14;
  return { "--x": `${(4 + UB(A, 2) * 92).toFixed(1)}%`, "--s": `${(14 + UB(A, 3) * 18).toFixed(0)}px`, "--d": `${t.toFixed(1)}s`, "--delay": `${(-UB(A, 4) * t).toFixed(1)}s`, "--dx": `${((UB(A, 5) - 0.5) * 90).toFixed(0)}px`, "--o": (0.3 + UB(A, 6) * 0.3).toFixed(2) };
});
function lTA() {
  return o.jsx("div", { className: "v4-ambience v4-glow", "aria-hidden": true, children: gTA.map((e, A) => o.jsx("i", { style: e }, A)) });
}
function ITA(e) {
  const A = Math.round(e);
  return A > 0 ? `＋${A}` : A < 0 ? `−${Math.abs(A)}` : "0";
}
function cTA({ open: e, onClose: A, rel: t, name: i }) {
  const n = Math.round(t.points), s = t.nextAt === null ? 0 : t.nextAt - t.floor, a = t.nextAt === null || s <= 0 ? 100 : Math.max(0, Math.min(100, (t.points - t.floor) / s * 100)), r = t.nextAt === null ? 0 : Math.max(0, Math.ceil(t.nextAt - t.points)), g = t.nextStageName, I = [...t.log].sort((B, c) => c.at - B.at), C = S7.filter((B) => t.unlocks[B]);
  return o.jsxs(Ot, { open: e, onClose: A, title: `你和 ${i}`, children: [o.jsxs("div", { className: "v4-rel-top", children: [o.jsx("span", { className: "v4-rel-heart", "aria-hidden": true, children: o.jsx(wr, { size: 22, fill: "currentColor" }) }), o.jsxs("div", { className: "grow", children: [o.jsx("div", { className: "v4-rel-stage", children: t.stageName }), o.jsx("div", { className: "v4-rel-days", children: t.days > 0 ? `認識第 ${Math.round(t.days)} 天` : "還沒開始聊天" })] }), o.jsxs("div", { className: "v4-rel-pts", "aria-label": t.nextAt === null ? `親密度 ${n}` : `親密度 ${n}，下一階要 ${t.nextAt}`, children: [n, t.nextAt !== null && o.jsxs("em", { children: [" / ", t.nextAt] })] })] }), o.jsx("div", { className: "v4-bar", role: "progressbar", "aria-label": "到下一階的進度", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": Math.round(a), children: o.jsx("i", { style: { width: `${a}%` } }) }), o.jsxs("div", { className: "v4-bar-ends", children: [o.jsx("span", { children: t.stageName }), o.jsx("span", { children: g ?? "最高階段" })] }), o.jsx("p", { className: "v4-next", children: t.nextAt === null || !g ? "你們已經走到最高的階段了。" : r > 0 ? `再 ${r} 分，就到「${g}」。` : t.pendingEvent ? `分數到了，還差一件事就到「${g}」。` : `分數到了，就快到「${g}」了。` }), t.stageNames.length > 0 && o.jsx("ol", { className: "v4-steps", "aria-label": "關係階段", children: t.stageNames.map((B, c) => o.jsx("li", { className: c < t.stage ? "done" : c === t.stage ? "now" : "", "aria-current": c === t.stage ? "step" : void 0, title: B, children: B }, c)) }), t.pendingEvent && o.jsxs("div", { className: "v4-event", children: [o.jsx(Jn, { size: 17, "aria-hidden": true }), o.jsxs("div", { children: [o.jsx("b", { children: t.pendingEvent.title }), o.jsx("div", { className: "h", children: t.pendingEvent.hint })] })] }), o.jsx("h3", { className: "v4-sec", children: "最近的變化" }), I.length ? o.jsx("ul", { className: "v4-log", children: I.map((B, c) => o.jsxs("li", { children: [o.jsx("span", { className: "r", children: B.reason }), o.jsx("span", { className: "t", children: Mr(B.at) }), o.jsx("span", { className: `d ${B.delta > 0 ? "up" : B.delta < 0 ? "down" : ""}`, children: ITA(B.delta) })] }, `${B.at}-${c}`)) }) : o.jsx("p", { className: "small muted", children: "還沒有紀錄，多聊幾句就會有。" }), C.length > 0 && o.jsxs(o.Fragment, { children: [o.jsx("h3", { className: "v4-sec", children: "會慢慢解鎖的事" }), o.jsx("ul", { className: "v4-unlocks", children: C.map((B) => {
    const c = t.unlocks[B];
    return o.jsxs("li", { className: c.open ? "" : "locked", children: [c.open ? o.jsx(Sc, { size: 14, "aria-hidden": true }) : o.jsx(Hi, { size: 13, "aria-hidden": true }), o.jsx("span", { className: "l", children: b7[B] }), o.jsx("span", { className: "st", children: c.open ? "已解鎖" : `到「${c.stageName}」` })] }, B);
  }) })] })] });
}
function CTA({ m: e, name: A, onClose: t }) {
  const [i, n] = M.useState(null), [s, a] = M.useState(""), [r, g] = M.useState(false), I = e?.id;
  M.useEffect(() => {
    n(null), a(""), g(false);
  }, [I]);
  const C = e && (e.kind === "text" || e.kind === "voice") ? e.content : "", B = async () => {
    if (!(!e || !i || r)) {
      g(true);
      try {
        await oA.post(`/api/messages/${e.id}/ooc`, { reason: i, note: s.trim() }), t(), _A.toast({ title: "收到了", body: `${A} 會在這段對話參考這則回饋` });
      } catch (c) {
        _A.toast({ title: "沒送出去", body: c.message }), g(false);
      }
    }
  };
  return o.jsxs(Ot, { open: !!e, onClose: t, title: `哪裡不像 ${A}？`, children: [C && o.jsx("div", { className: "v4-quote", children: C }), o.jsx("div", { className: "chips v4-ooc-reasons", role: "radiogroup", "aria-label": "原因", children: tTA.map((c) => o.jsx("button", { className: `chip ${i === c.value ? "on" : ""}`, role: "radio", "aria-checked": i === c.value, onClick: () => n(c.value), children: c.label }, c.value)) }), o.jsxs("label", { className: "field", children: [o.jsxs("span", { children: ["補充一句", o.jsx("em", { children: "選填" })] }), o.jsx("input", { className: "input", value: s, maxLength: 60, placeholder: "例：TA 不會這麼快就說喜歡", onChange: (c) => a(c.target.value), onKeyDown: (c) => {
    c.key === "Enter" && !c.nativeEvent.isComposing && B();
  } })] }), o.jsx("p", { className: "small muted", style: { margin: "0 0 12px" }, children: "送出後模型會在這段對話重新生成，可能使用額度。補充只在這段對話使用，請避免填入個資。" }), o.jsx("button", { className: "btn primary block", disabled: !i || r, onClick: () => {
    B();
  }, children: r ? "送出中…" : "送出，請 TA 重說" })] });
}
function _s({ icon: e, label: A, onClick: t }) {
  return o.jsxs("button", { className: "tool", onClick: t, children: [o.jsx("span", { className: "ic", children: e }), A] });
}
function uTA({ rect: e, mine: A, current: t, preview: i, items: n, onClose: s, onReact: a }) {
  const r = M.useRef(null), [g, I] = M.useState({ top: e.top - 56, visibility: "hidden" });
  return M.useLayoutEffect(() => {
    const C = r.current;
    if (!C) return;
    const B = Math.max(12, Math.min(e.top - 56, window.innerHeight - C.offsetHeight - 12));
    I(A ? { top: B, right: Math.max(12, window.innerWidth - e.right) } : { top: B, left: Math.max(12, e.left) });
  }, [e, A]), M.useEffect(() => {
    const C = (B) => B.key === "Escape" && s();
    return window.addEventListener("keydown", C), () => window.removeEventListener("keydown", C);
  }, [s]), o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "mmenu-backdrop", onClick: s }), o.jsxs("div", { ref: r, className: `mmenu ${A ? "right" : ""}`, style: g, role: "menu", children: [o.jsx("div", { className: "react-bar glass strong", children: rhA.map((C) => o.jsx("button", { className: t === C ? "on" : "", "aria-label": `回應 ${C}`, onClick: () => a(C), children: C }, C)) }), o.jsx("div", { className: "mmenu-preview", children: i }), o.jsx("div", { className: "mmenu-list glass strong", children: n.map((C) => o.jsxs("button", { role: "menuitem", className: C.danger ? "danger" : "", onClick: () => {
    s(), C.run();
  }, children: [C.label, C.icon] }, C.label)) })] })] });
}
function BTA({ resources: e }) {
  return o.jsxs("div", { className: "crisis-card", children: ["你不是一個人。如果現在很難受，可以打給願意聽你說話的人：", o.jsx("div", { className: "chips", style: { marginTop: 8 }, children: e.map((A) => o.jsxs("a", { className: "chip", href: `tel:${A.phone}`, children: [A.name, " ", A.phone] }, A.phone)) })] });
}
function ETA({ open: e, onClose: A, characterId: t, name: i }) {
  const confirmation = M.useRef(null);
  M.useEffect(() => {
    const sheet = { tickets: new Map(), busy: false };
    confirmation.current = e ? sheet : null;
    I(false);
    return () => { confirmation.current = null; };
  }, [e, t]);
  const [n, s] = M.useState("52"), [a, r] = M.useState(""), [g, I] = M.useState(false);
  return o.jsxs(Ot, { open: e, onClose: A, title: `轉帳給 ${i ?? "TA"}`, children: [o.jsx("p", { className: "small muted", style: { marginTop: -8 }, children: "虛擬錢包，不會扣真的錢。TA 會收著這筆零用錢，過節時也可能發紅包給你。" }), o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "金額" }), o.jsx("input", { className: "input", inputMode: "numeric", value: n, disabled: g, onChange: (C) => s(C.target.value.replace(/\D/g, "")) })] }), o.jsx("div", { className: "chips", style: { marginBottom: 14 }, children: [52, 99, 131, 520, 1314].map((C) => o.jsx("button", { className: "chip", disabled: g, onClick: () => s(String(C)), children: C }, C)) }), o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "備註" }), o.jsx("input", { className: "input", placeholder: "給你買奶茶", disabled: g, value: a, onChange: (C) => r(C.target.value) })] }), o.jsx("button", { className: "btn primary block", disabled: g || !Number(n), onClick: async () => {
    const sheet = confirmation.current;
    if (!sheet || sheet.busy) return;
    const amount = Number(n), signature = JSON.stringify([t, amount, a]);
    if (!sheet.tickets.has(signature)) sheet.tickets.set(signature, crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join(''));
    sheet.busy = true;
    I(true);
    try {
      await oA.post("/api/life/wallet/transfer?view=receipt", { characterId: t, amount, note: a, opId: sheet.tickets.get(signature) });
    } catch (C) {
      if (sheet !== confirmation.current) return;
      sheet.busy = false;
      I(false);
      _A.toast({ title: "轉帳未確認", body: C.message || "可在這裡重試同一筆轉帳。" });
      return;
    }
    if (sheet === confirmation.current) A();
  }, children: g ? "轉帳中…" : "轉帳" })] });
}
function QTA({ open: e, onClose: A, onSend: t }) {
  const [i, n] = M.useState(""), [s, a] = M.useState(null), [r, g] = M.useState(null), [I, C] = M.useState(""), [B, c] = M.useState(""), [E, d] = M.useState(null), [f, m] = M.useState(false);
  M.useEffect(() => {
    if (!e || !i.trim()) return a(null);
    const y = window.setTimeout(async () => {
      try {
        a(await oA.get(`/api/music/search?q=${encodeURIComponent(i.trim())}`));
      } catch {
        a([]);
      }
    }, 350);
    return () => window.clearTimeout(y);
  }, [i, e]);
  const p = (y) => {
    g(y), C(y.title), c(y.artist ?? "");
  };
  return o.jsxs(Ot, { open: e, onClose: A, title: "一起聽歌", children: [o.jsxs("label", { className: "search-field", children: [o.jsx(Yl, { size: 17 }), o.jsx("input", { className: "input", value: i, onChange: (y) => n(y.target.value), placeholder: "搜尋歌名或歌手" })] }), s && s.length > 0 && o.jsx("div", { className: "song-results", children: s.map((y, S) => o.jsxs("button", { className: r === y ? "on" : "", onClick: () => p(y), children: [o.jsx("span", { className: "th", style: y.artwork ? { backgroundImage: `url(${y.artwork})` } : void 0 }), o.jsxs("span", { className: "grow", style: { minWidth: 0 }, children: [o.jsx("span", { className: "t ellipsis", children: y.title }), o.jsx("span", { className: "a ellipsis", children: [y.artist, y.album].filter(Boolean).join(" · ") })] }), y.previewUrl && o.jsx("span", { className: "small muted", children: "試聽" })] }, `${y.title}-${S}`)) }), s && s.length === 0 && o.jsx("p", { className: "small muted", children: "查不到這首（伺服器連不到 Apple 的歌曲搜尋時也會這樣），可以直接在下面填歌名。" }), o.jsxs("div", { className: "row", style: { gap: 8 }, children: [o.jsxs("label", { className: "field grow", children: [o.jsx("span", { children: "歌名" }), o.jsx("input", { className: "input", value: I, onChange: (y) => {
    C(y.target.value), g(null);
  }, placeholder: "例：晴天" })] }), o.jsxs("label", { className: "field grow", children: [o.jsx("span", { children: "歌手" }), o.jsx("input", { className: "input", value: B, onChange: (y) => {
    c(y.target.value), g(null);
  }, placeholder: "例：周杰倫" })] })] }), o.jsxs("label", { className: "field", children: [o.jsxs("span", { children: ["音樂檔", o.jsx("em", { children: "選填：你自己的音檔，聊天頂端可以播放整首" })] }), o.jsx("input", { type: "file", accept: "audio/*", onChange: (y) => {
    const S = y.target.files?.[0] ?? null;
    d(S), S && !I && C(S.name.replace(/\.[^.]+$/, ""));
  } })] }), o.jsx("button", { className: "btn primary block", disabled: !I.trim() || f, onClick: async () => {
    m(true);
    let y;
    try {
      if (E) {
        const S = new FormData();
        S.append("file", E), y = (await oA.upload("/api/upload/audio", S)).url;
      }
      t({ title: I.trim(), artist: B.trim() || void 0, url: y, startedAt: Date.now(), song: r ?? void 0 }), n(""), C(""), c(""), g(null), d(null), A();
    } catch (S) {
      _A.toast({ title: "上傳失敗", body: S.message });
    }
    m(false);
  }, children: f ? "上傳中…" : "一起聽" })] });
}
function dTA({ np: e, onClose: A }) {
  const t = M.useRef(null), [i, n] = M.useState(false), s = MaA(e.url ? void 0 : e.song?.previewUrl), a = e.url ? i : s.playing, r = !!e.url || !!e.song?.previewUrl, g = e.song?.artwork;
  return o.jsxs("div", { className: `now-playing glass strong ${a ? "playing" : ""}`, children: [o.jsx("div", { className: `art ${g ? "" : "vinyl"}`, style: g ? { backgroundImage: `url(${g})` } : void 0 }), o.jsxs("div", { className: "grow", style: { minWidth: 0 }, children: [o.jsxs("div", { className: "t ellipsis", children: [e.title, e.artist ? o.jsxs("span", { style: { color: "var(--ink-2)", fontWeight: 400 }, children: [" · ", e.artist] }) : null] }), o.jsx("div", { className: "s ellipsis", children: a ? o.jsxs(o.Fragment, { children: [o.jsxs("span", { className: "eq", children: [o.jsx("i", {}), o.jsx("i", {}), o.jsx("i", {})] }), "一起聽中…"] }) : e.url ? "點播放，和 TA 一起聽" : e.song?.previewUrl ? "試聽 30 秒，和 TA 一起聽" : "TA 知道你們在聽這首" })] }), e.url && o.jsx("audio", { ref: t, src: e.url, onPlay: () => n(true), onPause: () => n(false), onEnded: () => n(false) }), r && o.jsx("button", { className: "rh-btn", "aria-label": a ? "暫停" : "播放", onClick: () => {
    if (e.url) return a ? t.current?.pause() : void t.current?.play();
    s.toggle();
  }, children: a ? o.jsx(rT, { size: 18 }) : o.jsx(vQ, { size: 18 }) }), o.jsx("button", { className: "rh-btn", "aria-label": "結束一起聽", onClick: A, children: o.jsx(rn, { size: 16 }) })] });
}
function hTA(e, A) {
  return e?.model ? e.model : A.llm.provider === "mock" ? "離線示範" : A.llm.model;
}
function fTA({ open: e, onClose: A, characterId: t, current: i }) {
  const n = Ct(), [s, a] = M.useState(null), [r, g] = M.useState(i?.providerId ?? ""), [I, C] = M.useState(i?.model ?? ""), [B, c] = M.useState([]);
  M.useEffect(() => {
    e && oA.get("/api/providers").then(a);
  }, [e]), M.useEffect(() => {
    if (!e || !r) return c([]);
    const controller = new AbortController(), {signal} = controller;
    ywProviderModels(r,signal).then(models => { if (!signal.aborted) c(models); },
      () => { if (!signal.aborted) c([]); });
    return () => controller.abort();
  }, [e, r]);
  const E = async (d, f) => {
    await oA.put(`/api/characters/${t}`, { data: { model: d || f ? { providerId: d || void 0, model: f || void 0 } : void 0 } }), await _A.refreshLists(), A();
  };
  return o.jsx(Ot, { open: e, onClose: A, title: "TA 用哪個模型", children: s?.providers.length ? o.jsxs(o.Fragment, { children: [o.jsxs("div", { className: "field", children: [o.jsx("span", { children: "AI 服務" }), o.jsxs("select", { className: "select", value: r, onChange: (d) => {
    g(d.target.value), C("");
  }, children: [o.jsx("option", { value: "", children: "跟隨預設" }), s.providers.map((d) => o.jsxs("option", { value: d.id, children: [d.name, "（", d.model || "未選模型", "）"] }, d.id))] })] }), r && o.jsxs("div", { className: "field", children: [o.jsxs("span", { children: ["模型", o.jsx("em", { children: B.length ? "從服務商的清單挑選" : "可以手動輸入" })] }), o.jsx("input", { className: "input", list: "model-list", value: I, onChange: (d) => C(d.target.value), placeholder: s.providers.find((d) => d.id === r)?.model }), o.jsx("datalist", { id: "model-list", children: B.map((d) => o.jsx("option", { value: d }, d)) })] }), o.jsx("button", { className: "btn primary block", onClick: () => E(r, I), children: "套用" })] }) : o.jsxs(o.Fragment, { children: [o.jsx("p", { className: "muted small", children: "還沒有設定任何 AI 服務，現在是離線示範模式。" }), o.jsx("button", { className: "btn primary block", onClick: () => n("/me/ai/new"), children: "十分鐘設定 AI" })] }) });
}
function mTA({ open: e, onClose: A, characterId: t }) {
  const [i, n] = M.useState("");
  return o.jsxs(Ot, { open: e, onClose: A, title: "讓 TA 幫你挑穿搭", children: [o.jsx("p", { className: "small muted", style: { marginTop: -8 }, children: "TA 會從「日常 › 衣櫥」裡登記的衣服挑一套。" }), o.jsx("div", { className: "chips", style: { marginBottom: 12 }, children: ["上班", "上課", "約會", "運動", "在家"].map((s) => o.jsx("button", { className: `chip ${i === s ? "on" : ""}`, onClick: () => n(s), children: s }, s)) }), o.jsx("button", { className: "btn primary block", onClick: async () => {
    A(), await oA.post("/api/life/wardrobe/pick", { characterId: t, occasion: i });
  }, children: "請 TA 挑" })] });
}
return { aTA };
}
