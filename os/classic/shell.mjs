// Classic application UI. Loaded with the renderer on first route activation.
// Shared services and account state are supplied by the existing host.
export const inputs = "CS Ct D1A DaA Eu GY GaA HJ HsA HyA JaA Lt M MYA NQ OD OoA OsA QS Qr RjA S7 SYA TC Tl To UaA VY Va Vf Vl Vm X2A YwViewGuard Ze Zo _A _E _J _w b7 bYA c7 ee fG fa ff fh gM gWA hDA i1 iJ ia jaA kb m3 mQ moA nJ o oA ohA pC pV pt rhA tJ uS validateAngelBackup wb wjA yb ywCallAssets ywDesktopBoot ywLifeCalHm ywNI ywParkedInbox ywProviderModels ywReviewCharacter ywSessionOwner ywValidPlan ywViewGroup ywViewStatus zx";
export function create({CS, Ct, D1A, DaA, Eu, GY, GaA, HJ, HsA, HyA, JaA, Lt, M, MYA, NQ, OD, OoA, OsA, QS, Qr, RjA, S7, SYA, TC, Tl, To, UaA, VY, Va, Vf, Vl, Vm, X2A, YwViewGuard, Ze, Zo, _A, _E, _J, _w, b7, bYA, c7, ee, fG, fa, ff, fh, gM, gWA, hDA, i1, iJ, ia, jaA, kb, m3, mQ, moA, nJ, o, oA, ohA, pC, pV, pt, rhA, tJ, uS, validateAngelBackup, wb, wjA, yb, ywCallAssets, ywDesktopBoot, ywLifeCalHm, ywNI, ywParkedInbox, ywProviderModels, ywReviewCharacter, ywSessionOwner, ywValidPlan, ywViewGroup, ywViewStatus, zx}) {
function KsA(e) {
  return `data:image/svg+xml,${encodeURIComponent(e.replace(/\s+/g, " ").trim())}`;
}
const VI = 160, PY = 80, zY = 86, FI = (e, A = "") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VI} ${VI}" width="${VI}" height="${VI}">${A ? `<defs>${A}</defs>` : ""}${e}</svg>`, bo = (e, A, t = 52.5, i = "") => `<circle cx="${PY}" cy="${zY}" r="${t}" fill="none" stroke="${e}" stroke-width="${A}" ${i}/>`, zq = (e) => bo(e, 8.4) + bo("#fff", 6);
function _v(e, A, t, i) {
  let n = "";
  for (let s = 0; s < e; s++) {
    const a = Math.PI * 2 * s / e - Math.PI / 2;
    n += `<circle cx="${(PY + Math.cos(a) * A).toFixed(1)}" cy="${(zY + Math.sin(a) * A).toFixed(1)}" r="${t}" ${i}/>`;
  }
  return n;
}
const CD = (e) => `${e}<g transform="translate(${VI} 0) scale(-1 1)">${e}</g>`, Xq = (e, A, t) => CD(`<path d="M35 60 L26 21.6 L62.2 37.1 Z" fill="${e}" stroke="${A}" stroke-width="4" stroke-linejoin="round"/><path d="M38 49.8 L33.5 30.6 L51.6 38.3 Z" fill="${t}"/>`), $q = { "frame-catblack": () => FI(Xq("#232327", "#232327", "#4b4b54") + bo("#232327", 6)), "frame-catwhite": () => FI(Xq("#ffffff", "#ead6dd", "#f7c3d0") + zq("#ead6dd")), "frame-bunny": () => FI(CD('<ellipse cx="55" cy="24" rx="10" ry="23" transform="rotate(-16 55 24)" fill="#fff" stroke="#ead9de" stroke-width="2"/><ellipse cx="55.6" cy="26" rx="4.6" ry="15" transform="rotate(-16 55.6 26)" fill="#f8cbd6"/>') + zq("#ead9de")), "frame-bear": () => FI(CD('<circle cx="39" cy="45" r="14.5" fill="#b98b63"/><circle cx="39" cy="45" r="7.5" fill="#ecd0b2"/>') + bo("#b98b63", 6)), "frame-lace": () => FI(_v(22, 57.5, 7.4, 'fill="#fff" stroke="#edd7de" stroke-width="1.3"') + bo("#fff", 9, 54) + _v(22, 57.5, 1.7, 'fill="#f0d5dd"') + bo("#edd7de", 1.2, 49.6) + bo("#f3e1e6", 1, 53.5, 'stroke-dasharray="1.5 3"')), "frame-gingham": () => FI(_v(20, 57, 8.2, 'fill="url(#g)" stroke="#ee8fae" stroke-width="1.4"') + bo("url(#g)", 12, 55) + bo("#ee8fae", 1.4, 49.2) + bo("#fff", 1.8, 52, 'stroke-dasharray="4 3"'), '<pattern id="g" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#fff"/><rect width="4" height="8" fill="#f59fba" fill-opacity=".55"/><rect width="8" height="4" fill="#f59fba" fill-opacity=".55"/></pattern>'), "frame-halo": () => FI(CD('<g fill="#fff" stroke="#e3dfd2" stroke-width="1.5"><ellipse cx="22" cy="92" rx="13" ry="6.5" transform="rotate(-28 22 92)"/><ellipse cx="20" cy="101" rx="12" ry="6" transform="rotate(-8 20 101)"/><ellipse cx="23" cy="109.5" rx="10" ry="5" transform="rotate(14 23 109.5)"/></g>') + bo("#f4e3a6", 3) + '<ellipse cx="80" cy="25" rx="22" ry="6.5" fill="none" stroke="#f1cb5c" stroke-width="4.5"/><ellipse cx="80" cy="24" rx="22" ry="6.5" fill="none" stroke="#fbe9a8" stroke-width="1.5"/>'), "frame-online": () => FI(bo("#9ccc65", 5) + `<rect x="42" y="124" width="76" height="25" rx="6" fill="#8bc34a"/><g fill="#fff"><rect x="52" y="139" width="3" height="5" rx="1"/><rect x="57" y="135.5" width="3" height="8.5" rx="1"/><rect x="62" y="132" width="3" height="12" rx="1"/></g><text x="92" y="142" text-anchor="middle" font-size="13.5" font-weight="700" fill="#fff" font-family="-apple-system, 'PingFang TC', 'Noto Sans TC', sans-serif">在線中</text>`) }, A8 = /* @__PURE__ */ new Map();
function JjA(e) {
  if (!e || !$q[e]) return null;
  let A = A8.get(e);
  return A || (A = { src: KsA($q[e]()), scale: VI, dx: VI / 2 - PY, dy: VI / 2 - zY }, A8.set(e, A)), A;
}

const aQ = ee("Activity", [["path", { d: "M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2", key: "169zse" }]]);
const HjA = ee("ArchiveRestore", [["rect", { width: "20", height: "5", x: "2", y: "3", rx: "1", key: "1wp1u1" }], ["path", { d: "M4 8v11a2 2 0 0 0 2 2h2", key: "tvwodi" }], ["path", { d: "M20 8v11a2 2 0 0 1-2 2h-2", key: "1gkqxj" }], ["path", { d: "m9 15 3-3 3 3", key: "1pd0qc" }], ["path", { d: "M12 12v9", key: "192myk" }]]);
const PsA = ee("Archive", [["rect", { width: "20", height: "5", x: "2", y: "3", rx: "1", key: "1wp1u1" }], ["path", { d: "M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8", key: "1s80jp" }], ["path", { d: "M10 12h4", key: "a56b0p" }]]);
const WjA = ee("ArrowLeft", [["path", { d: "m12 19-7-7 7-7", key: "1l729n" }], ["path", { d: "M19 12H5", key: "x3x0zl" }]]);
const ZjA = ee("Bath", [["path", { d: "M10 4 8 6", key: "1rru8s" }], ["path", { d: "M17 19v2", key: "ts1sot" }], ["path", { d: "M2 12h20", key: "9i4pu4" }], ["path", { d: "M7 19v2", key: "12npes" }], ["path", { d: "M9 5 7.621 3.621A2.121 2.121 0 0 0 4 5v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5", key: "14ym8i" }]]);
const qjA = ee("BatteryFull", [["rect", { width: "16", height: "10", x: "2", y: "7", rx: "2", ry: "2", key: "1w10f2" }], ["line", { x1: "22", x2: "22", y1: "11", y2: "13", key: "4dh1rd" }], ["line", { x1: "6", x2: "6", y1: "11", y2: "13", key: "1wd6dw" }], ["line", { x1: "10", x2: "10", y1: "11", y2: "13", key: "haxvl5" }], ["line", { x1: "14", x2: "14", y1: "11", y2: "13", key: "c6fn6x" }]]);
const VjA = ee("BatteryLow", [["rect", { width: "16", height: "10", x: "2", y: "7", rx: "2", ry: "2", key: "1w10f2" }], ["line", { x1: "22", x2: "22", y1: "11", y2: "13", key: "4dh1rd" }], ["line", { x1: "6", x2: "6", y1: "11", y2: "13", key: "1wd6dw" }]]);
const PjA = ee("BatteryMedium", [["rect", { width: "16", height: "10", x: "2", y: "7", rx: "2", ry: "2", key: "1w10f2" }], ["line", { x1: "22", x2: "22", y1: "11", y2: "13", key: "4dh1rd" }], ["line", { x1: "6", x2: "6", y1: "11", y2: "13", key: "1wd6dw" }], ["line", { x1: "10", x2: "10", y1: "11", y2: "13", key: "haxvl5" }]]);
const zsA = ee("BedDouble", [["path", { d: "M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8", key: "1k78r4" }], ["path", { d: "M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4", key: "fb3tl2" }], ["path", { d: "M12 4v6", key: "1dcgq2" }], ["path", { d: "M2 18h20", key: "ajqnye" }]]);
const up = ee("Bell", [["path", { d: "M10.268 21a2 2 0 0 0 3.464 0", key: "vwvbt9" }], ["path", { d: "M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326", key: "11g9vi" }]]);
const BM = ee("BookHeart", [["path", { d: "M16 8.2A2.22 2.22 0 0 0 13.8 6c-.8 0-1.4.3-1.8.9-.4-.6-1-.9-1.8-.9A2.22 2.22 0 0 0 8 8.2c0 .6.3 1.2.7 1.6A226.652 226.652 0 0 0 12 13a404 404 0 0 0 3.3-3.1 2.413 2.413 0 0 0 .7-1.7", key: "1t75a8" }], ["path", { d: "M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20", key: "k3hazp" }]]);
const WC = ee("BookOpen", [["path", { d: "M12 7v14", key: "1akyts" }], ["path", { d: "M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z", key: "ruj8y" }]]);
const XsA = ee("Bookmark", [["path", { d: "m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z", key: "1fy3hk" }]]);
const t8 = ee("Bot", [["path", { d: "M12 8V4H8", key: "hb8ula" }], ["rect", { width: "16", height: "12", x: "4", y: "8", rx: "2", key: "enze0r" }], ["path", { d: "M2 14h2", key: "vft8re" }], ["path", { d: "M20 14h2", key: "4cs60a" }], ["path", { d: "M15 13v2", key: "1xurst" }], ["path", { d: "M9 13v2", key: "rq6x2g" }]]);
const $sA = ee("Briefcase", [["path", { d: "M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16", key: "jecpp" }], ["rect", { width: "20", height: "14", x: "2", y: "6", rx: "2", key: "i6l2r4" }]]);
const AaA = ee("CalendarCheck", [["path", { d: "M8 2v4", key: "1cmpym" }], ["path", { d: "M16 2v4", key: "4m81vk" }], ["rect", { width: "18", height: "18", x: "3", y: "4", rx: "2", key: "1hopcy" }], ["path", { d: "M3 10h18", key: "8toen8" }], ["path", { d: "m9 16 2 2 4-4", key: "19s6y9" }]]);
const XY = ee("CalendarClock", [["path", { d: "M21 7.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.5", key: "1osxxc" }], ["path", { d: "M16 2v4", key: "4m81vk" }], ["path", { d: "M8 2v4", key: "1cmpym" }], ["path", { d: "M3 10h5", key: "r794hk" }], ["path", { d: "M17.5 17.5 16 16.3V14", key: "akvzfd" }], ["circle", { cx: "16", cy: "16", r: "6", key: "qoo3c4" }]]);
const XjA = ee("CalendarHeart", [["path", { d: "M3 10h18V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h7", key: "136lmk" }], ["path", { d: "M8 2v4", key: "1cmpym" }], ["path", { d: "M16 2v4", key: "4m81vk" }], ["path", { d: "M21.29 14.7a2.43 2.43 0 0 0-2.65-.52c-.3.12-.57.3-.8.53l-.34.34-.35-.34a2.43 2.43 0 0 0-2.65-.53c-.3.12-.56.3-.79.53-.95.94-1 2.53.2 3.74L17.5 22l3.6-3.55c1.2-1.21 1.14-2.8.19-3.74Z", key: "1t7hil" }]]);
const $jA = ee("CalendarPlus", [["path", { d: "M8 2v4", key: "1cmpym" }], ["path", { d: "M16 2v4", key: "4m81vk" }], ["path", { d: "M21 13V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8", key: "3spt84" }], ["path", { d: "M3 10h18", key: "8toen8" }], ["path", { d: "M16 19h6", key: "xwg31i" }], ["path", { d: "M19 16v6", key: "tddt3s" }]]);
const i8 = ee("CameraOff", [["line", { x1: "2", x2: "22", y1: "2", y2: "22", key: "a6p6uj" }], ["path", { d: "M7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16", key: "qmtpty" }], ["path", { d: "M9.5 4h5L17 7h3a2 2 0 0 1 2 2v7.5", key: "1ufyfc" }], ["path", { d: "M14.121 15.121A3 3 0 1 1 9.88 10.88", key: "11zox6" }]]);
const Db = ee("Camera", [["path", { d: "M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z", key: "1tc9qg" }], ["circle", { cx: "12", cy: "13", r: "3", key: "1vg3eu" }]]);
const Sc = ee("Check", [["path", { d: "M20 6 9 17l-5-5", key: "1gmf2c" }]]);
const kQ = ee("ChevronDown", [["path", { d: "m6 9 6 6 6-6", key: "qrunsl" }]]);
const pr = ee("ChevronLeft", [["path", { d: "m15 18-6-6 6-6", key: "1wnfg3" }]]);
const Ft = ee("ChevronRight", [["path", { d: "m9 18 6-6-6-6", key: "mthhwq" }]]);
const eaA = ee("ChevronUp", [["path", { d: "m18 15-6-6-6 6", key: "153udz" }]]);
const $Y = ee("CircleCheck", [["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }], ["path", { d: "m9 12 2 2 4-4", key: "dzmm74" }]]);
const AJA = ee("CircleX", [["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }], ["path", { d: "m15 9-6 6", key: "1uzhvr" }], ["path", { d: "m9 9 6 6", key: "z0biqf" }]]);
const AT = ee("Clock3", [["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }], ["polyline", { points: "12 6 12 12 16.5 12", key: "1aq6pp" }]]);
const n8 = ee("CloudFog", [["path", { d: "M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242", key: "1pljnt" }], ["path", { d: "M16 17H7", key: "pygtm1" }], ["path", { d: "M17 21H9", key: "1u2q02" }]]);
const tJA = ee("CloudLightning", [["path", { d: "M6 16.326A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 .5 8.973", key: "1cez44" }], ["path", { d: "m13 12-3 5h4l-3 5", key: "1t22er" }]]);
const nJA = ee("CloudRain", [["path", { d: "M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242", key: "1pljnt" }], ["path", { d: "M16 14v6", key: "1j4efv" }], ["path", { d: "M8 14v6", key: "17c4r9" }], ["path", { d: "M12 16v6", key: "c8a4gj" }]]);
const sJA = ee("Cloud", [["path", { d: "M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z", key: "p7xjir" }]]);
const aJA = ee("CookingPot", [["path", { d: "M2 12h20", key: "9i4pu4" }], ["path", { d: "M20 12v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8", key: "u0tga0" }], ["path", { d: "m4 8 16-4", key: "16g0ng" }], ["path", { d: "m8.86 6.78-.45-1.81a2 2 0 0 1 1.45-2.43l1.94-.48a2 2 0 0 1 2.43 1.46l.45 1.8", key: "12cejc" }]]);
const taA = ee("Copy", [["rect", { width: "14", height: "14", x: "8", y: "8", rx: "2", ry: "2", key: "17jyea" }], ["path", { d: "M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2", key: "zix9uf" }]]);
const s8 = ee("Download", [["path", { d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", key: "ih7n3h" }], ["polyline", { points: "7 10 12 15 17 10", key: "2ggqvy" }], ["line", { x1: "12", x2: "12", y1: "15", y2: "3", key: "1vk2je" }]]);
const oJA = ee("Droplets", [["path", { d: "M7 16.3c2.2 0 4-1.83 4-4.05 0-1.16-.57-2.26-1.71-3.19S7.29 6.75 7 5.3c-.29 1.45-1.14 2.84-2.29 3.76S3 11.1 3 12.25c0 2.22 1.8 4.05 4 4.05z", key: "1ptgy4" }], ["path", { d: "M12.56 6.6A10.97 10.97 0 0 0 14 3.02c.5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a6.98 6.98 0 0 1-11.91 4.97", key: "1sl1rz" }]]);
const rJA = ee("Dumbbell", [["path", { d: "M14.4 14.4 9.6 9.6", key: "ic80wn" }], ["path", { d: "M18.657 21.485a2 2 0 1 1-2.829-2.828l-1.767 1.768a2 2 0 1 1-2.829-2.829l6.364-6.364a2 2 0 1 1 2.829 2.829l-1.768 1.767a2 2 0 1 1 2.828 2.829z", key: "nnl7wr" }], ["path", { d: "m21.5 21.5-1.4-1.4", key: "1f1ice" }], ["path", { d: "M3.9 3.9 2.5 2.5", key: "1evmna" }], ["path", { d: "M6.404 12.768a2 2 0 1 1-2.829-2.829l1.768-1.767a2 2 0 1 1-2.828-2.829l2.828-2.828a2 2 0 1 1 2.829 2.828l1.767-1.768a2 2 0 1 1 2.829 2.829z", key: "yhosts" }]]);
const eT = ee("Ellipsis", [["circle", { cx: "12", cy: "12", r: "1", key: "41hilf" }], ["circle", { cx: "19", cy: "12", r: "1", key: "1wjl8i" }], ["circle", { cx: "5", cy: "12", r: "1", key: "1pcz8c" }]]);
const gJA = ee("ExternalLink", [["path", { d: "M15 3h6v6", key: "1q9fwt" }], ["path", { d: "M10 14 21 3", key: "gplh6r" }], ["path", { d: "M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6", key: "a6xqqp" }]]);
const bb = ee("FileUp", [["path", { d: "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z", key: "1rqfz7" }], ["path", { d: "M14 2v4a2 2 0 0 0 2 2h4", key: "tnqrlb" }], ["path", { d: "M12 12v6", key: "3ahymv" }], ["path", { d: "m15 15-3-3-3 3", key: "15xj92" }]]);
const cJA = ee("Flower2", [["path", { d: "M12 5a3 3 0 1 1 3 3m-3-3a3 3 0 1 0-3 3m3-3v1M9 8a3 3 0 1 0 3 3M9 8h1m5 0a3 3 0 1 1-3 3m3-3h-1m-2 3v-1", key: "3pnvol" }], ["circle", { cx: "12", cy: "8", r: "2", key: "1822b1" }], ["path", { d: "M12 10v12", key: "6ubwww" }], ["path", { d: "M12 22c4.2 0 7-1.667 7-5-4.2 0-7 1.667-7 5Z", key: "9hd38g" }], ["path", { d: "M12 22c-4.2 0-7-1.667-7-5 4.2 0 7 1.667 7 5Z", key: "ufn41s" }]]);
const tT = ee("Footprints", [["path", { d: "M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0Z", key: "1dudjm" }], ["path", { d: "M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0Z", key: "l2t8xc" }], ["path", { d: "M16 17h4", key: "1dejxt" }], ["path", { d: "M4 13h4", key: "1bwh8b" }]]);
const Jl = ee("Gift", [["rect", { x: "3", y: "8", width: "18", height: "4", rx: "1", key: "bkv52" }], ["path", { d: "M12 8v13", key: "1c76mn" }], ["path", { d: "M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7", key: "6wjy6b" }], ["path", { d: "M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5", key: "1ihvrl" }]]);
const uJA = ee("GlassWater", [["path", { d: "M5.116 4.104A1 1 0 0 1 6.11 3h11.78a1 1 0 0 1 .994 1.105L17.19 20.21A2 2 0 0 1 15.2 22H8.8a2 2 0 0 1-2-1.79z", key: "p55z4y" }], ["path", { d: "M6 12a5 5 0 0 1 6 0 5 5 0 0 0 6 0", key: "mjntcy" }]]);
const BJA = ee("Globe", [["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }], ["path", { d: "M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20", key: "13o1zl" }], ["path", { d: "M2 12h20", key: "9i4pu4" }]]);
const Bp = ee("Hand", [["path", { d: "M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2", key: "1fvzgz" }], ["path", { d: "M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2", key: "1kc0my" }], ["path", { d: "M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8", key: "10h0bg" }], ["path", { d: "M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15", key: "1s1gnw" }]]);
const QJA = ee("HeartPulse", [["path", { d: "M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z", key: "c3ymky" }], ["path", { d: "M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27", key: "1uw2ng" }]]);
const wr = ee("Heart", [["path", { d: "M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z", key: "c3ymky" }]]);
const dJA = ee("Hourglass", [["path", { d: "M5 22h14", key: "ehvnwv" }], ["path", { d: "M5 2h14", key: "pdyrp9" }], ["path", { d: "M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22", key: "1d314k" }], ["path", { d: "M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2", key: "1vvvr6" }]]);
const Mc = ee("House", [["path", { d: "M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8", key: "5wwlr5" }], ["path", { d: "M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z", key: "1d0kgt" }]]);
const KC = ee("ImagePlus", [["path", { d: "M16 5h6", key: "1vod17" }], ["path", { d: "M19 2v6", key: "4bpg5p" }], ["path", { d: "M21 11.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7.5", key: "1ue2ih" }], ["path", { d: "m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21", key: "1xmnt7" }], ["circle", { cx: "9", cy: "9", r: "2", key: "af1f0g" }]]);
const fJA = ee("Images", [["path", { d: "M18 22H4a2 2 0 0 1-2-2V6", key: "pblm9e" }], ["path", { d: "m22 13-1.296-1.296a2.41 2.41 0 0 0-3.408 0L11 18", key: "nf6bnh" }], ["circle", { cx: "12", cy: "8", r: "2", key: "1822b1" }], ["rect", { width: "16", height: "16", x: "6", y: "2", rx: "2", key: "12espp" }]]);
const mJA = ee("Info", [["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }], ["path", { d: "M12 16v-4", key: "1dtifu" }], ["path", { d: "M12 8h.01", key: "e9boi3" }]]);
const pJA = ee("KeyRound", [["path", { d: "M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z", key: "1s6t7t" }], ["circle", { cx: "16.5", cy: "7.5", r: ".5", fill: "currentColor", key: "w0ekpg" }]]);
const wJA = ee("Languages", [["path", { d: "m5 8 6 6", key: "1wu5hv" }], ["path", { d: "m4 14 6-6 2-3", key: "1k1g8d" }], ["path", { d: "M2 5h12", key: "or177f" }], ["path", { d: "M7 2h1", key: "1t2jsx" }], ["path", { d: "m22 22-5-10-5 10", key: "don7ne" }], ["path", { d: "M14 18h6", key: "1m8k6r" }]]);
const naA = ee("LayoutGrid", [["rect", { width: "7", height: "7", x: "3", y: "3", rx: "1", key: "1g98yp" }], ["rect", { width: "7", height: "7", x: "14", y: "3", rx: "1", key: "6d4xhi" }], ["rect", { width: "7", height: "7", x: "14", y: "14", rx: "1", key: "nxv5o0" }], ["rect", { width: "7", height: "7", x: "3", y: "14", rx: "1", key: "1bb6yr" }]]);
const saA = ee("ListChecks", [["path", { d: "m3 17 2 2 4-4", key: "1jhpwq" }], ["path", { d: "m3 7 2 2 4-4", key: "1obspn" }], ["path", { d: "M13 6h8", key: "15sg57" }], ["path", { d: "M13 12h8", key: "h98zly" }], ["path", { d: "M13 18h8", key: "oe0vm4" }]]);
const aaA = ee("ListTodo", [["rect", { x: "3", y: "5", width: "6", height: "6", rx: "1", key: "1defrl" }], ["path", { d: "m3 17 2 2 4-4", key: "1jhpwq" }], ["path", { d: "M13 6h8", key: "15sg57" }], ["path", { d: "M13 12h8", key: "h98zly" }], ["path", { d: "M13 18h8", key: "oe0vm4" }]]);
const DJA = ee("LockOpen", [["rect", { width: "18", height: "11", x: "3", y: "11", rx: "2", ry: "2", key: "1w4ew1" }], ["path", { d: "M7 11V7a5 5 0 0 1 9.9-1", key: "1mm8w8" }]]);
const Hi = ee("Lock", [["rect", { width: "18", height: "11", x: "3", y: "11", rx: "2", ry: "2", key: "1w4ew1" }], ["path", { d: "M7 11V7a5 5 0 0 1 10 0v4", key: "fwvmzm" }]]);
const eG = ee("Mail", [["rect", { width: "20", height: "16", x: "2", y: "4", rx: "2", key: "18n3k1" }], ["path", { d: "m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7", key: "1ocrg3" }]]);
const EM = ee("MapPin", [["path", { d: "M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0", key: "1r0f0z" }], ["circle", { cx: "12", cy: "10", r: "3", key: "ilqhr7" }]]);
const SJA = ee("MapPinned", [["path", { d: "M18 8c0 3.613-3.869 7.429-5.393 8.795a1 1 0 0 1-1.214 0C9.87 15.429 6 11.613 6 8a6 6 0 0 1 12 0", key: "11u0oz" }], ["circle", { cx: "12", cy: "8", r: "2", key: "1822b1" }], ["path", { d: "M8.714 14h-3.71a1 1 0 0 0-.948.683l-2.004 6A1 1 0 0 0 3 22h18a1 1 0 0 0 .948-1.316l-2-6a1 1 0 0 0-.949-.684h-3.712", key: "q8zwxj" }]]);
const iT = ee("Map", [["path", { d: "M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z", key: "169xi5" }], ["path", { d: "M15 5.764v15", key: "1pn4in" }], ["path", { d: "M9 3.236v15", key: "1uimfh" }]]);
const nT = ee("MessageCircleWarning", [["path", { d: "M7.9 20A9 9 0 1 0 4 16.1L2 22Z", key: "vv11sd" }], ["path", { d: "M12 8v4", key: "1got3b" }], ["path", { d: "M12 16h.01", key: "1drbdi" }]]);
const Sr = ee("MessageCircle", [["path", { d: "M7.9 20A9 9 0 1 0 4 16.1L2 22Z", key: "vv11sd" }]]);
const MJA = ee("MessageSquareText", [["path", { d: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z", key: "1lielz" }], ["path", { d: "M13 8H7", key: "14i4kc" }], ["path", { d: "M17 12H7", key: "16if0g" }]]);
const oaA = ee("MessagesSquare", [["path", { d: "M14 9a2 2 0 0 1-2 2H6l-4 4V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2z", key: "p1xzt8" }], ["path", { d: "M18 9h2a2 2 0 0 1 2 2v11l-4-4h-6a2 2 0 0 1-2-2v-1", key: "1cx29u" }]]);
const o8 = ee("MicOff", [["line", { x1: "2", x2: "22", y1: "2", y2: "22", key: "a6p6uj" }], ["path", { d: "M18.89 13.23A7.12 7.12 0 0 0 19 12v-2", key: "80xlxr" }], ["path", { d: "M5 10v2a7 7 0 0 0 12 5", key: "p2k8kg" }], ["path", { d: "M15 9.34V5a3 3 0 0 0-5.68-1.33", key: "1gzdoj" }], ["path", { d: "M9 9v3a3 3 0 0 0 5.12 2.12", key: "r2i35w" }], ["line", { x1: "12", x2: "12", y1: "19", y2: "22", key: "x3vr5v" }]]);
const raA = ee("Mic", [["path", { d: "M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z", key: "131961" }], ["path", { d: "M19 10v2a7 7 0 0 1-14 0v-2", key: "1vc78b" }], ["line", { x1: "12", x2: "12", y1: "19", y2: "22", key: "x3vr5v" }]]);
const gaA = ee("Minus", [["path", { d: "M5 12h14", key: "1ays0h" }]]);
const laA = ee("Moon", [["path", { d: "M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z", key: "a7tn18" }]]);
const sT = ee("Music2", [["circle", { cx: "8", cy: "18", r: "4", key: "1fc0mg" }], ["path", { d: "M12 18V2l7 4", key: "g04rme" }]]);
const aT = ee("Newspaper", [["path", { d: "M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2", key: "7pis2x" }], ["path", { d: "M18 14h-8", key: "sponae" }], ["path", { d: "M15 18h-5", key: "95g1m2" }], ["path", { d: "M10 6h8v4h-8V6Z", key: "smlsk5" }]]);
const oT = ee("NotebookPen", [["path", { d: "M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4", key: "re6nr2" }], ["path", { d: "M2 6h4", key: "aawbzj" }], ["path", { d: "M2 10h4", key: "l0bgd4" }], ["path", { d: "M2 14h4", key: "1gsvsf" }], ["path", { d: "M2 18h4", key: "1bu2t1" }], ["path", { d: "M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z", key: "pqwjuv" }]]);
const Sb = ee("Package", [["path", { d: "M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z", key: "1a0edw" }], ["path", { d: "M12 22V12", key: "d0xqtd" }], ["path", { d: "m3.3 7 7.703 4.734a2 2 0 0 0 1.994 0L20.7 7", key: "yx3hmr" }], ["path", { d: "m7.5 4.27 9 5.15", key: "1c824w" }]]);
const r8 = ee("Palette", [["circle", { cx: "13.5", cy: "6.5", r: ".5", fill: "currentColor", key: "1okk4w" }], ["circle", { cx: "17.5", cy: "10.5", r: ".5", fill: "currentColor", key: "f64h9f" }], ["circle", { cx: "8.5", cy: "7.5", r: ".5", fill: "currentColor", key: "fotxhn" }], ["circle", { cx: "6.5", cy: "12.5", r: ".5", fill: "currentColor", key: "qy21gx" }], ["path", { d: "M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z", key: "12rzf8" }]]);
const rT = ee("Pause", [["rect", { x: "14", y: "4", width: "4", height: "16", rx: "1", key: "zuxfzm" }], ["rect", { x: "6", y: "4", width: "4", height: "16", rx: "1", key: "1okwgv" }]]);
const NJA = ee("PawPrint", [["circle", { cx: "11", cy: "4", r: "2", key: "vol9p0" }], ["circle", { cx: "18", cy: "8", r: "2", key: "17gozi" }], ["circle", { cx: "20", cy: "16", r: "2", key: "1v9bxh" }], ["path", { d: "M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10Z", key: "1ydw1z" }]]);
const gT = ee("Pencil", [["path", { d: "M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z", key: "1a8usu" }], ["path", { d: "m15 5 4 4", key: "1mk7zo" }]]);
const tG = ee("PhoneOff", [["path", { d: "M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-3.33-2.67m-2.67-3.34a19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91", key: "z86iuo" }], ["line", { x1: "22", x2: "2", y1: "2", y2: "22", key: "11kh81" }]]);
const vE = ee("Phone", [["path", { d: "M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z", key: "foiqr5" }]]);
const IaA = ee("Pin", [["path", { d: "M12 17v5", key: "bb1du9" }], ["path", { d: "M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z", key: "1nkz8b" }]]);
const vQ = ee("Play", [["polygon", { points: "6 3 20 12 6 21 6 3", key: "1oa8hb" }]]);
const lT = ee("Plug", [["path", { d: "M12 22v-5", key: "1ega77" }], ["path", { d: "M9 8V2", key: "14iosj" }], ["path", { d: "M15 8V2", key: "18g5xt" }], ["path", { d: "M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z", key: "osxo6l" }]]);
const ks = ee("Plus", [["path", { d: "M5 12h14", key: "1ays0h" }], ["path", { d: "M12 5v14", key: "s699le" }]]);
const caA = ee("Quote", [["path", { d: "M16 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z", key: "rib7q0" }], ["path", { d: "M5 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z", key: "1ymkrd" }]]);
const IT = ee("RefreshCw", [["path", { d: "M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8", key: "v9h5vc" }], ["path", { d: "M21 3v5h-5", key: "1q7to0" }], ["path", { d: "M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16", key: "3uifl3" }], ["path", { d: "M8 16H3v5", key: "1cv678" }]]);
const FJA = ee("Repeat2", [["path", { d: "m2 9 3-3 3 3", key: "1ltn5i" }], ["path", { d: "M13 18H7a2 2 0 0 1-2-2V6", key: "1r6tfw" }], ["path", { d: "m22 15-3 3-3-3", key: "4rnwn2" }], ["path", { d: "M11 6h6a2 2 0 0 1 2 2v10", key: "2f72bc" }]]);
const Mb = ee("RotateCcw", [["path", { d: "M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8", key: "1357e3" }], ["path", { d: "M3 3v5h5", key: "1xhq8a" }]]);
const GJA = ee("RotateCw", [["path", { d: "M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8", key: "1p45f6" }], ["path", { d: "M21 3v5h-5", key: "1q7to0" }]]);
const Yl = ee("Search", [["circle", { cx: "11", cy: "11", r: "8", key: "4ej97u" }], ["path", { d: "m21 21-4.3-4.3", key: "1qie3q" }]]);
const CaA = ee("Send", [["path", { d: "M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z", key: "1ffxy3" }], ["path", { d: "m21.854 2.147-10.94 10.939", key: "12cjpa" }]]);
const uaA = ee("Settings", [["path", { d: "M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z", key: "1qme2f" }], ["circle", { cx: "12", cy: "12", r: "3", key: "1v7zrd" }]]);
const jJA = ee("Share", [["path", { d: "M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8", key: "1b2hhj" }], ["polyline", { points: "16 6 12 2 8 6", key: "m901s6" }], ["line", { x1: "12", x2: "12", y1: "2", y2: "15", key: "1p0rca" }]]);
const JJA = ee("ShieldAlert", [["path", { d: "M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z", key: "oel41y" }], ["path", { d: "M12 8v4", key: "1got3b" }], ["path", { d: "M12 16h.01", key: "1drbdi" }]]);
const cT = ee("ShieldCheck", [["path", { d: "M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z", key: "oel41y" }], ["path", { d: "m9 12 2 2 4-4", key: "dzmm74" }]]);
const BaA = ee("Shirt", [["path", { d: "M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z", key: "1wgbhj" }]]);
const CT = ee("ShoppingBag", [["path", { d: "M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z", key: "hou9p0" }], ["path", { d: "M3 6h18", key: "d0wm0j" }], ["path", { d: "M16 10a4 4 0 0 1-8 0", key: "1ltviw" }]]);
const YJA = ee("Signal", [["path", { d: "M2 20h.01", key: "4haj6o" }], ["path", { d: "M7 20v-4", key: "j294jx" }], ["path", { d: "M12 20v-8", key: "i3yub9" }], ["path", { d: "M17 20V8", key: "1tkaf5" }], ["path", { d: "M22 4v16", key: "sih9yq" }]]);
const TJA = ee("SkipForward", [["polygon", { points: "5 4 15 12 5 20 5 4", key: "16p6eg" }], ["line", { x1: "19", x2: "19", y1: "5", y2: "19", key: "futhcm" }]]);
const EaA = ee("Smile", [["circle", { cx: "12", cy: "12", r: "10", key: "1mglay" }], ["path", { d: "M8 14s1.5 2 4 2 4-2 4-2", key: "1y1vjs" }], ["line", { x1: "9", x2: "9.01", y1: "9", y2: "9", key: "yxxnd0" }], ["line", { x1: "15", x2: "15.01", y1: "9", y2: "9", key: "1p4y9e" }]]);
const Jn = ee("Sparkles", [["path", { d: "M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z", key: "4pj2yx" }], ["path", { d: "M20 3v4", key: "1olli1" }], ["path", { d: "M22 5h-4", key: "1gvqau" }], ["path", { d: "M4 17v2", key: "vumght" }], ["path", { d: "M5 18H3", key: "zchphs" }]]);
const uT = ee("Star", [["path", { d: "M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z", key: "r04s7s" }]]);

const QM = ee("Sun", [["circle", { cx: "12", cy: "12", r: "4", key: "4exip2" }], ["path", { d: "M12 2v2", key: "tus03m" }], ["path", { d: "M12 20v2", key: "1lh1kg" }], ["path", { d: "m4.93 4.93 1.41 1.41", key: "149t6j" }], ["path", { d: "m17.66 17.66 1.41 1.41", key: "ptbguv" }], ["path", { d: "M2 12h2", key: "1t8f8n" }], ["path", { d: "M20 12h2", key: "1q8mjw" }], ["path", { d: "m6.34 17.66-1.41 1.41", key: "1m8zz5" }], ["path", { d: "m19.07 4.93-1.41 1.41", key: "1shlcs" }]]);
const _JA = ee("Sunrise", [["path", { d: "M12 2v8", key: "1q4o3n" }], ["path", { d: "m4.93 10.93 1.41 1.41", key: "2a7f42" }], ["path", { d: "M2 18h2", key: "j10viu" }], ["path", { d: "M20 18h2", key: "wocana" }], ["path", { d: "m19.07 10.93-1.41 1.41", key: "15zs5n" }], ["path", { d: "M22 22H2", key: "19qnx5" }], ["path", { d: "m8 6 4-4 4 4", key: "ybng9g" }], ["path", { d: "M16 18a4 4 0 0 0-8 0", key: "1lzouq" }]]);
const WJA = ee("Sunset", [["path", { d: "M12 10V2", key: "16sf7g" }], ["path", { d: "m4.93 10.93 1.41 1.41", key: "2a7f42" }], ["path", { d: "M2 18h2", key: "j10viu" }], ["path", { d: "M20 18h2", key: "wocana" }], ["path", { d: "m19.07 10.93-1.41 1.41", key: "15zs5n" }], ["path", { d: "M22 22H2", key: "19qnx5" }], ["path", { d: "m16 6-4 4-4-4", key: "6wukr" }], ["path", { d: "M16 18a4 4 0 0 0-8 0", key: "1lzouq" }]]);
const Vs = ee("Trash2", [["path", { d: "M3 6h18", key: "d0wm0j" }], ["path", { d: "M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6", key: "4alrt4" }], ["path", { d: "M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2", key: "v07s0e" }], ["line", { x1: "10", x2: "10", y1: "11", y2: "17", key: "1uufr5" }], ["line", { x1: "14", x2: "14", y1: "11", y2: "17", key: "xtxkd" }]]);
const daA = ee("TrendingDown", [["polyline", { points: "22 17 13.5 8.5 8.5 13.5 2 7", key: "1r2t7k" }], ["polyline", { points: "16 17 22 17 22 11", key: "11uiuu" }]]);
const haA = ee("TrendingUp", [["polyline", { points: "22 7 13.5 15.5 8.5 10.5 2 17", key: "126l90" }], ["polyline", { points: "16 7 22 7 22 13", key: "kwv8wd" }]]);
const faA = ee("TriangleAlert", [["path", { d: "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3", key: "wmoenq" }], ["path", { d: "M12 9v4", key: "juzpu7" }], ["path", { d: "M12 17h.01", key: "p32p05" }]]);
const maA = ee("Undo2", [["path", { d: "M9 14 4 9l5-5", key: "102s5s" }], ["path", { d: "M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11", key: "f3b9sd" }]]);
const KJA = ee("UserPlus", [["path", { d: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2", key: "1yyitq" }], ["circle", { cx: "9", cy: "7", r: "4", key: "nufk8" }], ["line", { x1: "19", x2: "19", y1: "8", y2: "14", key: "1bvyxn" }], ["line", { x1: "22", x2: "16", y1: "11", y2: "11", key: "1shjgl" }]]);
const dM = ee("User", [["path", { d: "M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2", key: "975kel" }], ["circle", { cx: "12", cy: "7", r: "4", key: "17ys0d" }]]);
const RQ = ee("Users", [["path", { d: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2", key: "1yyitq" }], ["circle", { cx: "9", cy: "7", r: "4", key: "nufk8" }], ["path", { d: "M22 21v-2a4 4 0 0 0-3-3.87", key: "kshegd" }], ["path", { d: "M16 3.13a4 4 0 0 1 0 7.75", key: "1da9ce" }]]);

const qJA = ee("Utensils", [["path", { d: "M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2", key: "cjf0a3" }], ["path", { d: "M7 2v20", key: "1473qp" }], ["path", { d: "M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7", key: "j28e5" }]]);
const paA = ee("Volume2", [["path", { d: "M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z", key: "uqj9uw" }], ["path", { d: "M16 9a5 5 0 0 1 0 6", key: "1q6k2b" }], ["path", { d: "M19.364 18.364a9 9 0 0 0 0-12.728", key: "ijwkga" }]]);
const Ep = ee("Wallet", [["path", { d: "M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1", key: "18etb6" }], ["path", { d: "M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4", key: "xoc0q4" }]]);
const PJA = ee("Wind", [["path", { d: "M12.8 19.6A2 2 0 1 0 14 16H2", key: "148xed" }], ["path", { d: "M17.5 8a2.5 2.5 0 1 1 2 4H2", key: "1u4tom" }], ["path", { d: "M9.8 4.4A2 2 0 1 1 11 8H2", key: "75valh" }]]);
const rn = ee("X", [["path", { d: "M18 6 6 18", key: "1bl5f8" }], ["path", { d: "m6 6 12 12", key: "d8bk6v" }]]);
const Lb = ee("Zap", [["path", { d: "M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z", key: "1xq2db" }]]), g8 = ["#d9735f", "#c39b62", "#7a9e7e", "#6f86c6", "#b77ba8", "#5aa3c8", "#d08b5b", "#8b7fd1"];
function l8(e) {
  let A = 0;
  for (const t of e) A = A * 31 + t.codePointAt(0) >>> 0;
  return g8[A % g8.length];
}
function go({ src: e, name: A, size: t = 44, frame: i, frameFit: n, status: s, onClick: a }) {
  const r = n ?? Va.default, g = CS(i) ? { src: i, scale: r.scale, dx: 0, dy: r.dy } : JjA(i);
  return o.jsxs("div", { className: `avatar ${!g && i && i !== "frame-none" ? i : ""}`, style: { width: t, height: t, cursor: a ? "pointer" : void 0 }, onClick: a, children: [e ? o.jsx("img", { className: "img", src: e, alt: A, loading: "lazy" }) : o.jsx("div", { className: "img", style: { background: `linear-gradient(140deg, ${l8(A)}, ${l8(A + "x")})`, fontSize: t * 0.42 }, children: [...A][0] ?? "?" }), g && o.jsx("img", { className: "frame-img", src: g.src, alt: "", "aria-hidden": true, draggable: false, style: { width: `${g.scale}%`, height: `${g.scale}%`, left: `${50 + g.dx}%`, top: `${50 + g.dy}%` } }), s && o.jsx("span", { className: "status" })] });
}
function Xi({ ch: e, size: A = 44, status: t, onClick: i }) {
  return e ? o.jsx(go, { src: e.avatar, name: e.name, size: A, frame: e.data.frame, frameFit: e.data.frameFit, status: t, onClick: i }) : o.jsx(go, { name: "?", size: A });
}
function ai({ title: e, meta: A, right: t, onBack: i, back: n = true }) {
  const s = Ct();
  return o.jsxs("div", { className: "topbar", children: [n && o.jsx("button", { className: "icon-btn", "aria-label": "返回", onClick: () => i ? i() : window.history.length > 1 ? s(-1) : s("/"), children: o.jsx(pr, { size: 24 }) }), o.jsxs("div", { className: "title", "data-text": typeof e == "string" ? e : void 0, children: [e, A && o.jsx("span", { className: "meta", children: A })] }), t] });
}
function zJA() {
  const e = Lt((n) => n.boot?.conversations?.reduce((s, a) => s + a.unread, 0) ?? 0), A = Lt((n) => n.boot?.user.world === "neon"), [t, i] = M.useState(0);
  return M.useEffect(() => {
    const n = () => {
      oA.get("/api/feed/unread").then((s) => i(s.count)).catch(() => {
      });
    };
    return n(), _A.onEvent((s) => (s.type === "feed" || s.type === "refresh" && s.scope === "feed-seen") && n());
  }, []), o.jsxs("nav", { className: "tabbar", children: [o.jsxs(pC, { to: "/", end: true, children: [o.jsx(Sr, { size: 22 }), "消息", e > 0 && o.jsx("span", { className: "dot", children: e > 99 ? "99+" : e })] }), o.jsxs(pC, { to: "/feed", children: [o.jsx(Jn, { size: 22 }), "廣場", t > 0 && o.jsx("span", { className: "dot", "aria-label": `${t} 則回覆你的留言`, children: t > 99 ? "99+" : t })] }), o.jsxs(pC, { to: "/life", children: [o.jsx(QM, { size: 22 }), "日常"] }), A && o.jsxs(pC, { to: "/city", children: [o.jsx(iT, { size: 22 }), "城市"] }), o.jsxs(pC, { to: "/me", children: [o.jsx(dM, { size: 22 }), "我的"] })] });
}
function Ot({ open: e, onClose: A, title: t, children: i }) {
  return M.useEffect(() => {
    if (!e) return;
    const n = (s) => s.key === "Escape" && A();
    return window.addEventListener("keydown", n), () => window.removeEventListener("keydown", n);
  }, [e, A]), e ? o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "sheet-backdrop", onClick: A }), o.jsxs("div", { className: "sheet", role: "dialog", "aria-modal": "true", children: [o.jsx("div", { className: "grab" }), t && o.jsx("h2", { children: t }), i] })] }) : null;
}
function Ci({ on: e, onChange: A, label: t }) {
  return o.jsx("button", { className: `toggle ${e ? "on" : ""}`, role: "switch", "aria-checked": e, "aria-label": t, onClick: () => A(!e) });
}
function fs({ value: e, options: A, onChange: t }) {
  return o.jsx("div", { className: "seg", role: "radiogroup", children: A.map((i) => o.jsx("button", { className: i.value === e ? "on" : "", role: "radio", "aria-checked": i.value === e, onClick: () => t(i.value), children: i.label }, i.value)) });
}
function so({ icon: e, children: A }) {
  return o.jsxs("div", { className: "empty", children: [o.jsx("div", { className: "big", children: e }), A] });
}
function XJA() {
  const e = Lt((n) => n.toasts), A = Ct(), { pathname: t } = ia(), i = M.useRef(t);
  return M.useEffect(() => {
    i.current !== t && (i.current = t, _A.leftPage());
  }, [t]), o.jsx("div", { className: "toasts", "aria-live": "polite", children: e.map((n) => o.jsxs("div", { className: "toast", onClick: () => {
    n.url && A(n.url), _A.set({ toasts: _A.get().toasts.filter((s) => s.id !== n.id) });
  }, children: [n.avatar !== void 0 && o.jsx(go, { src: n.avatar, name: n.title, size: 34 }), o.jsxs("div", { className: "grow", children: [o.jsx("div", { className: "t ellipsis", children: n.title }), o.jsx("div", { className: "b ellipsis", children: n.body })] })] }, n.id)) });
}
function Ut({ icon: e, color: A, title: t, desc: i, right: n, onClick: s }) {
  const a = o.jsxs(o.Fragment, { children: [e && o.jsx("span", { className: "ic", style: { background: A ?? "var(--accent)" }, children: e }), o.jsxs("span", { className: "grow", children: [o.jsx("span", { style: { display: "block" }, children: t }), i && o.jsx("span", { className: "small muted", children: i })] }), n] });
  return s ? o.jsx("button", { className: "list-item", onClick: s, style: { cursor: "pointer" }, children: a }) : o.jsx("div", { className: "list-item", children: a });
}
function $JA(e, A, t) {
  const i = t.bounds.width > 0 ? t.pixelWidth / t.bounds.width : 0, n = t.bounds.height > 0 ? t.pixelHeight / t.bounds.height : 0;
  return { sx: (e.left - A - t.bounds.left) * i, sy: (e.top - A - t.bounds.top) * n, sw: (e.width + A * 2) * i, sh: (e.height + A * 2) * n };
}
function A1A(e, A, t) {
  if (!(A > 0 && t > 0)) return { left: e.left, top: e.top, width: 0, height: 0 };
  const i = Math.max(e.width / A, e.height / t), n = A * i, s = t * i;
  return { left: e.left + (e.width - n) / 2, top: e.top + (e.height - s) / 2, width: n, height: s };
}
const e1A = 2;
function t1A(e) {
  const t = Math.min(e.distortionPx * e1A, e.maxDisplacementPx) * (1 + e.dispersionPx * 0.03);
  return Math.ceil(t + e.blurPx + 2);
}
const i1A = 2048;
function I8(e, A, t) {
  const i = (n) => Math.min(i1A, Math.max(1, Math.ceil(n * t - 1e-6)));
  return { w: i(e), h: i(A) };
}
function s1A(e, A) {
  const t = Math.min(1.8, Math.max(1, e)), i = Math.min(1.25, Math.max(0, A / 24));
  return (t - 1) / 0.5 * i;
}
function waA(e) {
  const A = [];
  let t = 0, i = "";
  for (const n of e) n === "(" ? t++ : n === ")" && t--, n === "," && t === 0 ? (A.push(i.trim()), i = "") : i += n;
  return i.trim() && A.push(i.trim()), A;
}
const a1A = /^(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\)|transparent|[a-z]+)(?:\s+(-?[\d.]+)%)?$/;
function c8(e) {
  const A = [];
  for (const t of e) {
    const i = a1A.exec(t.trim());
    if (!i) return null;
    A.push({ color: i[1], at: i[2] !== void 0 ? Number(i[2]) / 100 : null });
  }
  if (A.length < 2) return null;
  A[0].at === null && (A[0].at = 0), A[A.length - 1].at === null && (A[A.length - 1].at = 1);
  for (let t = 1; t < A.length - 1; t++) {
    if (A[t].at !== null) continue;
    let i = t;
    for (; A[i].at === null; ) i++;
    const n = A[t - 1].at, s = A[i].at;
    for (let a = t; a < i; a++) A[a].at = n + (s - n) * (a - t + 1) / (i - t + 1);
  }
  return A.map((t) => ({ color: t.color, at: Math.min(1, Math.max(0, t.at)) }));
}
const ty = (e) => Number(e.replace("%", "")) / 100;
function o1A(e) {
  const A = /^(linear|radial)-gradient\((.*)\)$/s.exec(e.trim());
  if (!A) return null;
  const t = waA(A[2]);
  if (A[1] === "linear") {
    let B = 180;
    const c = /^(-?[\d.]+)deg$/.exec(t[0]);
    if (c) B = Number(c[1]), t.shift();
    else if (/^to /.test(t[0])) {
      const d = { "to top": 0, "to right": 90, "to bottom": 180, "to left": 270 };
      if (!(t[0] in d)) return null;
      B = d[t[0]], t.shift();
    }
    const E = c8(t);
    return E ? { type: "linear", angleDeg: B, stops: E } : null;
  }
  let i = 0.5, n = 0.5, s = 0.5, a = 0.5, r = false;
  const g = t[0];
  if (/\bat\s/.test(g) || /^(circle|ellipse)\b/.test(g) || /^-?[\d.]+%\s+-?[\d.]+%$/.test(g)) {
    const [B, c] = g.split(/\s*at\s*/), E = B.trim().split(/\s+/).filter(Boolean);
    if (E.length === 2 && E.every((d) => d.endsWith("%"))) i = ty(E[0]), n = ty(E[1]);
    else if (E[0] === "circle" || E.length === 0 || E[0] === "") r = true;
    else if (E[0] === "ellipse") r = false;
    else return null;
    if (c) {
      const d = c.trim().split(/\s+/);
      if (d.length !== 2 || !d.every((f) => f.endsWith("%"))) return null;
      s = ty(d[0]), a = ty(d[1]);
    }
    t.shift();
  } else r = false;
  const C = c8(t);
  return C ? { type: "radial", rx: i, ry: n, cx: s, cy: a, circle: r, stops: C } : null;
}
function C8(e) {
  return !e || e === "none" ? [] : waA(e).map(o1A).filter((A) => !!A);
}
function r1A(e) {
  const A = e.trim().toLowerCase();
  if (A === "transparent") return [0, 0, 0, 0];
  const t = /^rgba?\(([^)]*)\)$/.exec(A);
  if (t) {
    const n = t[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return n.length < 3 || n.some((s) => !Number.isFinite(s)) ? null : [n[0], n[1], n[2], n.length > 3 ? n[3] : 1];
  }
  const i = /^#([0-9a-f]{3,8})$/.exec(A);
  if (i) {
    let n = i[1];
    (n.length === 3 || n.length === 4) && (n = n.replace(/./g, (a) => a + a));
    const s = (a) => parseInt(n.slice(a, a + 2), 16);
    return [s(0), s(2), s(4), n.length === 8 ? s(6) / 255 : 1];
  }
  return null;
}
function u8(e) {
  const A = e.map((t) => r1A(t.color));
  return e.map((t, i) => {
    const n = A[i];
    if (!n || n[3] !== 0) return t;
    let s = -1;
    for (let r = 1; r < e.length && s < 0; r++) A[i - r] && A[i - r][3] > 0 ? s = i - r : A[i + r] && A[i + r][3] > 0 && (s = i + r);
    if (s < 0) return t;
    const a = A[s];
    return { color: `rgba(${a[0]}, ${a[1]}, ${a[2]}, 0)`, at: t.at };
  });
}
function B8(e, A, t, i, n, s) {
  for (const a of [...A].reverse()) {
    if (e.save(), a.type === "linear") {
      const r = a.angleDeg * Math.PI / 180, g = Math.sin(r), I = -Math.cos(r), C = Math.abs(n * g) + Math.abs(s * I), B = t + n / 2, c = i + s / 2, E = e.createLinearGradient(B - g * C / 2, c - I * C / 2, B + g * C / 2, c + I * C / 2);
      for (const d of u8(a.stops)) E.addColorStop(d.at, d.color);
      e.fillStyle = E, e.fillRect(t, i, n, s);
    } else {
      const r = t + a.cx * n, g = i + a.cy * s;
      let I = a.rx * n, C = a.ry * s;
      if (a.circle && (I = C = Math.max(Math.hypot(r - t, g - i), Math.hypot(t + n - r, g - i), Math.hypot(r - t, i + s - g), Math.hypot(t + n - r, i + s - g))), I > 0 && C > 0) {
        e.beginPath(), e.rect(t, i, n, s), e.clip(), e.translate(r, g), e.scale(I, C);
        const B = e.createRadialGradient(0, 0, 0, 0, 0, 1);
        for (const c of u8(a.stops)) B.addColorStop(c.at, c.color);
        e.fillStyle = B, e.fillRect((t - r) / I, (i - g) / C, n / I, s / C);
      }
    }
    e.restore();
  }
}
const df = (e) => {
  const A = e.getBoundingClientRect();
  return { left: A.left, top: A.top, width: A.width, height: A.height };
};
function g1A(e) {
  try {
    const A = document.createElement("canvas");
    A.width = A.height = 1;
    const t = A.getContext("2d");
    return t ? (t.drawImage(e, 0, 0, 1, 1), t.getImageData(0, 0, 1, 1), true) : false;
  } catch {
    return false;
  }
}
class hM {
  set = /* @__PURE__ */ new Set();
  add(A) {
    return this.set.add(A), () => {
      this.set.delete(A);
    };
  }
  emit() {
    for (const A of [...this.set]) A();
  }
  clear() {
    this.set.clear();
  }
}
const Sl = (() => {
  let e = null, A = 0;
  const t = new hM();
  return { attach(i) {
    return e = i, A++, t.emit(), () => {
      e === i && (e = null, A++, t.emit());
    };
  }, bump() {
    A++, t.emit();
  }, get() {
    return { canvas: e, revision: A };
  }, subscribe(i) {
    return t.add(i);
  } };
})(), c1A = 1e3, iy = 0.5;
function yaA(e) {
  let A = e;
  return () => (A = A * 16807 % 2147483647) / 2147483647;
}
const u1A = ["#19f0ff", "#ff2bd6", "#ff8a3d"];
function B1A() {
  const e = M.useMemo(() => {
    const A = yaA(3), t = [];
    let i = 0;
    for (; i < 420; ) {
      const n = 18 + A() * 34, s = 30 + A() * 110, a = 150 - s;
      t.push({ x: i, y: a, w: n, h: s });
      for (let r = a + 6; r < 146; r += 7) for (let g = i + 4; g < i + n - 3; g += 6) A() < 0.16 && t.push({ x: g, y: r, w: 2, h: 2.5, c: u1A[A() < 0.62 ? 0 : A() < 0.6 ? 1 : 2], o: 0.5 + A() * 0.5 });
      A() < 0.25 && t.push({ x: i + n / 2 - 0.5, y: a - 14, w: 1, h: 14, c: "#ff2bd6", o: 0.9 }), i += n + 2;
    }
    return t;
  }, []);
  return o.jsxs("svg", { className: "skyline", viewBox: "0 0 410 150", preserveAspectRatio: "none", children: [o.jsx("defs", { children: o.jsxs("linearGradient", { id: "cy-bd", x1: "0", y1: "0", x2: "0", y2: "1", children: [o.jsx("stop", { offset: "0", stopColor: "#0d1430" }), o.jsx("stop", { offset: "1", stopColor: "#04060d" })] }) }), e.map((A, t) => o.jsx("rect", { x: A.x.toFixed(1), y: A.y.toFixed(1), width: A.w.toFixed(1), height: A.h.toFixed(1), fill: A.c ?? "url(#cy-bd)", opacity: A.o }, t))] });
}
function E1A({ fx: e, paused: A }) {
  const t = M.useRef(null);
  return M.useEffect(() => {
    const i = t.current;
    if (!i) return;
    const n = i.getContext("2d");
    if (!n) return;
    const s = Sl.attach(i), a = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches, r = () => n.clearRect(0, 0, i.width, i.height);
    if (A || e === "lite" || a) return r(), s;
    const g = Math.min(2, window.devicePixelRatio || 1);
    let I = 0, C = 0;
    const B = () => {
      if (I === i.clientWidth && C === i.clientHeight) return;
      I = i.clientWidth, C = i.clientHeight, i.width = Math.round(I * g), i.height = Math.round(C * g), n.setTransform(g, 0, 0, g, 0, 0), Sl.bump();
    };
    B();
    const c = new ResizeObserver(B);
    c.observe(i);
    const E = getComputedStyle(document.documentElement), d = ["--cy-cyan", "--cy-mag", "--cy-ember"].map((S) => E.getPropertyValue(S).trim() || "#19f0ff"), f = yaA(11), m = Array.from({ length: 38 }, (S, b) => ({ x: f(), y: f(), v: 0.12 + f() * 0.38, s: 1 + f() * 2.2, c: d[b % 7 === 0 ? 2 : b % 3 === 0 ? 1 : 0], ch: f() < 0.35 ? "0123456789ABCDEF"[Math.floor(f() * 16)] : "", ph: f() * 6.28 }));
    // Render the 38 constant glyphs and glows once. Every frame varies only
    // their coordinates and alpha. In particular, do not blur 38 layers
    // over the full viewport for each animation frame.
    const tiles = document.createElement("canvas");
    const side = Math.ceil(40 * g), columns = 8;
    tiles.width = columns * side;
    tiles.height = Math.ceil(m.length / columns) * side;
    const ink = tiles.getContext("2d");
    if (!ink) return () => { c.disconnect(); r(); s(); };
    ink.font = "600 9px ui-monospace, Menlo, monospace";
    ink.shadowBlur = 8;
    m.forEach((b, index) => {
      b.left = index % columns * side;
      b.top = Math.floor(index / columns) * side;
      ink.setTransform(g, 0, 0, g, b.left + 16 * g, b.top + 23 * g);
      ink.fillStyle = ink.shadowColor = b.c;
      if (b.ch) ink.fillText(b.ch, 0, 0);
      else ink.fillRect(0, 0, b.s, b.s);
    });
    let p = 0;
    const y = time => {
      if (I && C && !document.hidden) {
        n.clearRect(0, 0, I, C);
        for (const b of m) {
          let top = (b.y * C - time / 16 * b.v) % C;
          if (top < 0) top += C;
          n.globalAlpha = 0.22 + 0.55 * Math.max(0, Math.sin(time / 700 + b.ph));
          n.drawImage(tiles, b.left, b.top, side, side, b.x * I - 16, top - 23, side / g, side / g);
        }
        n.globalAlpha = 1;
        Sl.bump();
      }
      p = requestAnimationFrame(y);
    };
    return p = requestAnimationFrame(y), () => {
      cancelAnimationFrame(p);
      tiles.width = tiles.height = 1;
      c.disconnect(); r(); s();
    };
  }, [e, A]), o.jsxs("div", { className: "cy-backdrop", "aria-hidden": "true", "data-paused": A || e === "lite" || undefined, children: [o.jsx("div", { className: "glow" }), o.jsx(B1A, {}), o.jsx("div", { className: "grid" }), o.jsx("canvas", { ref: t })] });
}
function Q1A(e) {
  let A = e;
  return () => (A = A * 16807 % 2147483647) / 2147483647;
}
function d1A(e, A) {
  e.beginPath(), e.moveTo(0, A * 0.35), e.bezierCurveTo(-A * 0.9, -A * 0.25, -A * 0.35, -A * 0.95, 0, -A * 0.4), e.bezierCurveTo(A * 0.35, -A * 0.95, A * 0.9, -A * 0.25, 0, A * 0.35), e.fill();
}
function E8(e, A) {
  e.beginPath(), e.moveTo(0, -A), e.quadraticCurveTo(0, 0, A, 0), e.quadraticCurveTo(0, 0, 0, A), e.quadraticCurveTo(0, 0, -A, 0), e.quadraticCurveTo(0, 0, 0, -A), e.fill();
}
function h1A({ ui: e, fx: A, paused: t }) {
  const i = M.useRef(null);
  return M.useEffect(() => {
    const n = i.current, s = n?.getContext("2d");
    if (!n || !s) return;
    const a = Sl.attach(n), r = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches, g = () => s.clearRect(0, 0, n.width, n.height);
    if (t || A === "lite" || r) return g(), a;
    const I = Math.min(2, window.devicePixelRatio || 1);
    let C = 0, B = 0;
    const c = () => {
      if (C === n.clientWidth && B === n.clientHeight) return;
      C = n.clientWidth, B = n.clientHeight, n.width = Math.round(C * I), n.height = Math.round(B * I), s.setTransform(I, 0, 0, I, 0, 0), Sl.bump();
    };
    c();
    const E = new ResizeObserver(c);
    E.observe(n);
    const d = OsA[e], f = d.kind, m = Q1A(d.seed), p = d.count, y = { stars: [0.5, 1.3], glow: [1.5, 3.5], hearts: [4, 5], sparkle: [3, 4] }, [S, b] = y[f], L = Array.from({ length: p }, () => ({ x: m(), y: m(), s: S + m() * b, v: 0.08 + m() * 0.3, ph: m() * 6.28, k: m() }));
    let x = { t0: 0, x: 0, y: 0, next: 3e3 }, J = 0;
    const R = (Y) => {
      if (!document.hidden) {
        s.clearRect(0, 0, C, B);
        for (const O of L) if (f === "stars") {
          const P = 0.25 + 0.65 * (0.5 + 0.5 * Math.sin(Y / (900 + O.k * 1400) + O.ph));
          s.globalAlpha = P, s.fillStyle = O.k < 0.15 ? "#ffd9a8" : O.k < 0.4 ? "#b9d6ff" : "#ffffff", s.beginPath(), s.arc(O.x * C, O.y * B * 0.75, O.s, 0, 6.283), s.fill();
        } else {
          let P = (O.y * B - Y / 22 * O.v) % (B + 20);
          P < -10 && (P += B + 20);
          const z = O.x * C + Math.sin(Y / 2400 + O.ph) * 14;
          if (s.globalAlpha = 0.25 + 0.4 * (0.5 + 0.5 * Math.sin(Y / 1300 + O.ph)), s.save(), s.translate(z, P), f === "glow") {
            const q = s.createRadialGradient(0, 0, 0, 0, 0, O.s * 2.2);
            q.addColorStop(0, "rgba(255,255,255,0.95)"), q.addColorStop(1, "rgba(160,205,255,0)"), s.fillStyle = q, s.beginPath(), s.arc(0, 0, O.s * 2.2, 0, 6.283), s.fill();
          } else s.rotate(Math.sin(Y / 1800 + O.ph) * 0.3), f === "hearts" ? (s.fillStyle = O.k < 0.55 ? "rgba(255,120,170,0.9)" : O.k < 0.8 ? "rgba(190,150,255,0.85)" : "rgba(255,255,255,0.95)", O.k < 0.8 ? d1A(s, O.s) : E8(s, O.s * 0.8)) : (s.fillStyle = "rgba(255,255,255,0.95)", E8(s, O.s * 0.8));
          s.restore();
        }
        if (f === "stars" && (!x.t0 && Y > x.next && (x = { t0: Y, x: 0.2 + Math.random() * 0.7, y: 0.05 + Math.random() * 0.3, next: 0 }), x.t0)) {
          const O = (Y - x.t0) / 900;
          if (O >= 1) x = { t0: 0, x: 0, y: 0, next: Y + 7e3 + Math.random() * 5e3 };
          else {
            const P = x.x * C - O * 160, z = x.y * B + O * 70, q = s.createLinearGradient(P, z, P + 70, z - 30);
            q.addColorStop(0, "rgba(255,255,255,0.9)"), q.addColorStop(1, "rgba(160,200,255,0)"), s.globalAlpha = 1 - O, s.strokeStyle = q, s.lineWidth = 1.4, s.beginPath(), s.moveTo(P, z), s.lineTo(P + 70, z - 30), s.stroke();
          }
        }
        s.globalAlpha = 1;
      }
      document.hidden || Sl.bump(), J = requestAnimationFrame(R);
    };
    return J = requestAnimationFrame(R), () => {
      cancelAnimationFrame(J), E.disconnect(), g(), a();
    };
  }, [e, A, t]), o.jsxs("div", { className: "ui-backdrop", "aria-hidden": "true", "data-paused": t || A === "lite" || undefined, children: [o.jsx("i", { className: "aur a1" }), o.jsx("i", { className: "aur a2" }), o.jsx("i", { className: "aur a3" }), o.jsx("canvas", { ref: i })] });
}
function f1A(e) {
  let A = e;
  return () => (A = A * 16807 % 2147483647) / 2147483647;
}
const PI = f1A(5), m1A = Array.from({ length: 14 }, (e, A) => {
  const t = A / 14 * Math.PI * 2 + PI() * 0.4, i = 140 + PI() * 120;
  return { dx: Math.cos(t) * i, dy: Math.sin(t) * i, delay: PI() * 0.35, s: 3 + PI() * 4 };
}), p1A = Array.from({ length: 18 }, () => ({ x: PI() * 100, y: PI() * 100, d: PI() * 1.6, s: 0.6 + PI() * 1.2 }));
function w1A({ ui: e }) {
  const A = OsA[e].kind;
  return o.jsxs(o.Fragment, { children: [o.jsxs("div", { className: `deco deco-${e}`, "aria-hidden": "true", children: [e === "sky" && o.jsxs(o.Fragment, { children: [o.jsx("i", { className: "rays" }), o.jsx("i", { className: "cloud c1" }), o.jsx("i", { className: "cloud c2" })] }), p1A.map((t, i) => o.jsx("i", { className: A === "hearts" ? i % 3 === 0 ? "spark" : "heart" : A === "stars" ? "star" : "mote", style: { left: `${t.x}%`, top: `${A === "hearts" ? 40 + t.y * 0.6 : t.y * 0.8}%`, animationDelay: `${t.d}s`, "--s": t.s } }, i))] }), o.jsxs("div", { className: "core", "aria-hidden": "true", children: [m1A.map((t, i) => o.jsx("i", { className: "m", style: { "--dx": `${t.dx}px`, "--dy": `${t.dy}px`, animationDelay: `${t.delay}s`, width: t.s, height: t.s } }, i)), o.jsx("i", { className: "ring r1" }), o.jsx("i", { className: "ring r2" }), o.jsx("i", { className: "ring r3" }), o.jsx("i", { className: "orb" })] }), o.jsxs("div", { className: "brand", "aria-hidden": "true", children: [o.jsx("div", { className: "w", children: "餘溫" }), o.jsx("div", { className: "s", children: "AFTERGLOW · 有些溫度，會留下來" })] })] });
}
function y1A() {
  return o.jsxs("div", { className: "soft-emb", "aria-hidden": "true", children: [o.jsx("i", { className: "ring r1" }), o.jsx("i", { className: "ring r2" }), o.jsx("i", { className: "orb" })] });
}

function b1A() {
  try {
    sessionStorage.setItem(DaA, "1");
  } catch {
  }
}
const S1A = [["> AFTERGLOW.OS v0.4", "// BOOT"], ["> NEURAL LINK ........", "OK"], ["> MEMORY CORE ........", "ONLINE"], ["> EMOTION ENGINE .....", "ONLINE"], ["> RENDER .............", "NEON"], ["> SYNC: 餘溫", "▮▮▮▮▮▮▮▯"]];
function M1A({ ui: e, lite: A, onDone: t }) {
  const i = M.useRef(false), n = () => {
    i.current || (i.current = true, b1A(), t());
  };
  return M.useEffect(() => {
    const s = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches, a = window.setTimeout(n, A || s ? 900 : e === "cyber" ? 2700 : 2750), r = () => n();
    return window.addEventListener("keydown", r), () => {
      window.clearTimeout(a), window.removeEventListener("keydown", r);
    };
  }, [A]), e !== "cyber" ? o.jsxs("div", { className: `ui-boot${A ? " lite" : ""}`, onClick: n, children: [o.jsx(w1A, { ui: e }), o.jsx("button", { type: "button", className: "skip", "aria-label": "跳過開場動畫", children: "跳過" })] }) : o.jsxs("div", { className: `cy-boot${A ? " lite" : ""}`, onClick: n, children: [o.jsx("div", { className: "log", "aria-hidden": "true", children: S1A.map(([s, a]) => o.jsxs("div", { children: [s, " ", o.jsx("b", { children: a })] }, s)) }), o.jsx("div", { className: "reticle", "aria-hidden": "true", children: o.jsxs("svg", { viewBox: "0 0 240 240", children: [o.jsx("g", { className: "r1", fill: "none", stroke: "#19f0ff", strokeWidth: "1.2", children: o.jsx("circle", { cx: "120", cy: "120", r: "104", strokeDasharray: "40 14 4 14", opacity: "0.85" }) }), o.jsx("g", { className: "r2", fill: "none", stroke: "#ff2bd6", strokeWidth: "1", children: o.jsx("circle", { cx: "120", cy: "120", r: "88", strokeDasharray: "2 6", opacity: "0.85" }) }), o.jsx("path", { d: "M120 0 V18 M120 222 V240 M0 120 H18 M222 120 H240", stroke: "#19f0ff", strokeWidth: "1", opacity: "0.7" }), o.jsx("polygon", { points: "120,62 170,91 170,149 120,178 70,149 70,91", fill: "none", stroke: "#ff8a3d", strokeWidth: "1", opacity: "0.65" })] }) }), o.jsx("i", { className: "sweep", "aria-hidden": "true" }), o.jsxs("div", { className: "logo", "aria-hidden": "true", children: [o.jsx("div", { className: "w", "data-t": "餘溫", children: "餘溫" }), o.jsxs("div", { className: "s", children: ["AFTERGLOW ", o.jsx("b", { children: "//" }), " 有些溫度會留下來"] })] }), o.jsx("i", { className: "flash", "aria-hidden": "true" }), o.jsx("button", { type: "button", className: "skip", "aria-label": "跳過開場動畫", children: "SKIP ▸▸" })] });
}
function L1A({ ui: e, onStart: A, onSkip: t }) {
  return e !== "cyber" ? o.jsxs("div", { className: "welcome cy-prologue soft", children: [o.jsx(y1A, {}), o.jsx("div", { className: "cap", children: "序章 · PROLOGUE" }), o.jsx("h1", { className: "ob-h", children: "連線建立。" }), o.jsx("p", { className: "line", children: "有些溫度，會留下來。" }), o.jsxs("div", { className: "acts", children: [o.jsx("button", { type: "button", className: "btn primary", onClick: A, children: "開始連線" }), o.jsx("button", { type: "button", className: "btn ghost", onClick: t, children: "跳過教學" })] }), o.jsx("div", { className: "sig", children: "AFTERGLOW · 餘溫" })] }) : o.jsxs("div", { className: "welcome cy-prologue", children: [o.jsx("div", { className: "emb", "aria-hidden": "true", children: o.jsxs("svg", { viewBox: "0 0 168 168", children: [o.jsx("g", { className: "spin", fill: "none", stroke: "var(--cy-cyan)", strokeWidth: "1.2", children: o.jsx("circle", { cx: "84", cy: "84", r: "78", strokeDasharray: "30 10 4 10" }) }), o.jsx("g", { className: "spin2", fill: "none", stroke: "var(--cy-mag)", strokeWidth: "1", children: o.jsx("circle", { cx: "84", cy: "84", r: "64", strokeDasharray: "2 5" }) }), o.jsx("polygon", { points: "84,40 122,62 122,106 84,128 46,106 46,62", fill: "rgba(25,240,255,0.08)", stroke: "var(--cy-cyan)", strokeWidth: "1" }), o.jsx("path", { d: "M84 6 V22 M84 146 V162 M6 84 H22 M146 84 H162", stroke: "var(--cy-cyan)", opacity: "0.7" }), o.jsx("circle", { className: "core", cx: "84", cy: "84", r: "9", fill: "var(--cy-ember)" }), o.jsx("circle", { cx: "84", cy: "84", r: "18", fill: "none", stroke: "var(--cy-ember)", opacity: "0.5" })] }) }), o.jsx("div", { className: "cap", children: "序章 // PROLOGUE" }), o.jsx("h1", { className: "ob-h", "data-text": "連線建立。", children: "連線建立。" }), o.jsx("p", { className: "line", children: "有些溫度，會留下來。" }), o.jsxs("div", { className: "acts", children: [o.jsx("button", { type: "button", className: "btn primary", onClick: A, children: "開始連線 ▸▸" }), o.jsx("button", { type: "button", className: "btn ghost", onClick: t, children: "[ 跳過教學 ]" })] }), o.jsxs("div", { className: "sig", children: ["AFTERGLOW ", o.jsx("b", { children: "//" }), " 餘溫"] })] });
}
const N1A = 300 * 1e3;
function baA(e) {
  const [A, t] = M.useState(null);
  return M.useEffect(() => {
    if (!e) {
      t(null);
      return;
    }
    let i = true;
    const n = () => {
      oA.get(`/api/characters/${e}/state`).then((r) => i && t(r)).catch(() => {
      });
    };
    n();
    const s = window.setInterval(n, N1A), a = _A.onEvent((r) => {
      r.type === "refresh" && (r.scope === `state:${e}` || r.scope === "all") && n();
    });
    return () => {
      i = false, window.clearInterval(s), a();
    };
  }, [e]), A;
}
function SaA(e) {
  const [A, t] = M.useState(null), [i, n] = M.useState(0), s = M.useCallback(() => n((a) => a + 1), []);
  return M.useEffect(() => {
    if (!e) {
      t(null);
      return;
    }
    let a = true;
    return oA.get(`/api/characters/${e}/relationship`).then((r) => a && t(r)).catch(() => {
    }), () => {
      a = false;
    };
  }, [e, i]), M.useEffect(() => {
    if (e) return _A.onEvent((a) => {
      (a.type === "refresh" && (a.scope === `relationship:${e}` || a.scope === "all") || a.type === "stage_up" && a.characterId === e) && s();
    });
  }, [e, s]), { rel: A, reload: s };
}
function v1A() {
  const [e, A] = M.useState(null);
  M.useEffect(() => {
    let i = true;
    oA.get("/api/signin").then((s) => i && A(s)).catch(() => {
    });
    const n = _A.onEvent((s) => {
      s.type === "refresh" && (s.scope === "signin" || s.scope === "all") && oA.get("/api/signin").then((a) => i && A(a)).catch(() => {
      });
    });
    return () => {
      i = false, n();
    };
  }, []);
  const t = M.useCallback(async () => {
    try {
      const i = await oA.post("/api/signin/claim");
      return A(i), i;
    } catch {
      return null;
    }
  }, []);
  return { signin: e, claim: t };
}
function LaA({ value: e, onPick: A, scan: t, onScan: i, isDefaultForAll: n, onAll: s }) {
  return o.jsxs("div", { children: [o.jsx("div", { className: "cs-grid", role: "radiogroup", "aria-label": "聊天室風格", children: gM.map((a) => o.jsxs("button", { role: "radio", "aria-checked": e.id === a.id, className: `cs-pick ${e.id === a.id ? "on" : ""}`, onClick: () => A(a.id), children: [a.isNew && o.jsx("span", { className: "cs-new", "aria-label": "新的風格", children: "新" }), o.jsxs("span", { className: "cs-thumb", "data-chatstyle": a.id, "aria-hidden": true, children: [o.jsx("i", {}), o.jsx("i", {}), o.jsx("i", {})] }), a.name] }, a.id)) }), o.jsx("p", { className: "small muted cs-desc", children: e.desc }), e.scanToggle && o.jsxs("div", { className: "cs-row", children: [o.jsxs("div", { className: "grow", children: ["掃描線", o.jsx("div", { className: "small muted", children: "像舊螢幕的細橫紋" })] }), o.jsx(Ci, { on: t, onChange: i })] }), s && o.jsxs("div", { className: "cs-row", children: [o.jsx("div", { className: "grow small muted", children: n ? "所有聊天都預設用這個風格。" : "只套用在這個聊天。" }), !n && o.jsx("button", { className: "btn sm", onClick: s, children: "全部聊天都用" })] })] });
}
const Nb = (e) => String(e).padStart(2, "0");
function ma(e) {
  const A = new Date(e);
  return `${Nb(A.getHours())}:${Nb(A.getMinutes())}`;
}
function NaA(e) {
  const A = new Date(e);
  A.setHours(0, 0, 0, 0);
  const t = /* @__PURE__ */ new Date();
  return t.setHours(0, 0, 0, 0), Math.round((t.getTime() - A.getTime()) / 864e5);
}
function kaA(e) {
  if (!e) return "";
  const A = NaA(e);
  if (A === 0) return ma(e);
  if (A === 1) return "昨天";
  if (A < 7) return ["週日", "週一", "週二", "週三", "週四", "週五", "週六"][new Date(e).getDay()];
  const t = new Date(e);
  return `${t.getMonth() + 1}/${t.getDate()}`;
}
function RE(e) {
  const A = NaA(e), t = new Date(e);
  return A === 0 ? ma(e) : A === 1 ? `昨天 ${ma(e)}` : A < 7 ? `${["週日", "週一", "週二", "週三", "週四", "週五", "週六"][t.getDay()]} ${ma(e)}` : `${t.getFullYear()}/${t.getMonth() + 1}/${t.getDate()} ${ma(e)}`;
}
function Mr(e) {
  const A = Math.round((Date.now() - e) / 1e3);
  return A < 60 ? "剛剛" : A < 3600 ? `${Math.floor(A / 60)} 分鐘前` : A < 86400 ? `${Math.floor(A / 3600)} 小時前` : kaA(e);
}
function vaA(e) {
  const A = 480 - 440 * (e / 100);
  return e <= 0 ? "不主動找你" : A >= 90 ? `大約每 ${Math.round(A / 60)} 小時找你一次` : `大約每 ${Math.round(A / 10) * 10} 分鐘找你一次`;
}
const fM = "這個瀏覽器裡";
function iG(e, A, t = false) {
  const i = Math.round(Number(e) || 0);
  return i > 0 ? t ? `＋${i}` : `零錢 ＋${i}` : t || !A?.name ? "限定禮物" : `限定禮物：${A.kind === "frame" ? "頭像框" : A.kind === "sticker" ? "貼紙" : ""}「${A.name}」`;
}
function uD(e, A) {
  const t = e ?? {}, i = {};
  return t.bg && (i.background = t.bg), t.color && (i.color = t.color), t.radius !== void 0 && (i.borderRadius = t.radius), t.border && (i.border = t.border), t.shadow && (i.boxShadow = t.shadow), t.fontSize && (i.fontSize = t.fontSize), { className: `bubble ${A} ${t.preset && t.preset !== "bubble-classic" ? t.preset : ""}`, style: i };
}
const FaA = "yuwen:budget-banner-dismissed";
function cYA() {
  try {
    return localStorage.getItem(FaA) ?? "";
  } catch {
    return "";
  }
}
function CYA() {
  const e = Ct(), [A, t] = M.useState(null), [i, n] = M.useState(false);
  if (M.useEffect(() => {
    let g = true;
    return oA.get("/api/usage/budget").then((I) => g && t(I)).catch(() => {
    }), () => {
      g = false;
    };
  }, []), !A || i || A.level !== "near" && A.level !== "over" || A.ratio === null) return null;
  const s = `${A.month}:${A.level}`;
  if (cYA() === s) return null;
  const a = Math.round(A.ratio * 100), r = () => {
    try {
      localStorage.setItem(FaA, s);
    } catch {
    }
    n(true);
  };
  return o.jsxs("div", { className: `card usage-banner ${A.level}`, role: "status", children: [o.jsx("span", { className: "ic", "aria-hidden": true, children: o.jsx(faA, { size: 17 }) }), o.jsxs("span", { className: "txt", children: [A.level === "over" ? "AI 用量超過預算了" : "AI 用量快到預算了", o.jsxs("span", { className: "small", children: ["這個月估算已用 ", a, "%"] })] }), o.jsx("button", { className: "btn sm", onClick: () => e("/me/diagnostics"), children: "看用量" }), o.jsx("button", { className: "usage-x", "aria-label": "這個月不再提醒", onClick: r, children: o.jsx(rn, { size: 16 }) })] });
}
function m8() {
  // 保留外層路由與回呼，WARMTH OS 前台時不重建藏在下面的整個舊訊息頁。
  const cls=(pG("class")||"").split(/\s+/);
  if (!cls.includes("wos-legacy") && (cls.includes("wos-on") || cls.includes("wos-boot"))) return null;
  return o.jsx(ywLegacyInbox,{});
}
function ywLegacyInbox() {
  const e = Ct(), A = Lt((E) => E.boot), [t, i] = M.useState(false), [n, s] = M.useState({}), a = new Map(A.characters.map((E) => [E.id, E])), { signin: r, claim: g } = v1A(), [I, C] = M.useState(false), B = async () => {
    C(true);
    const E = await g();
    if (C(false), !E) return _A.toast({ title: "簽到沒成功", body: "等一下再試一次" });
    const d = E.rewards[E.day - 1] ?? 0, f = d <= 0 && !E.bonus ? "簽到禮已經放進錢包" : iG(d, E.bonus), m = typeof E.balance == "number" ? `，錢包現在有 ${Math.round(E.balance)}` : "";
    _A.toast({ title: `簽到成功・第 ${E.day} 天`, body: `${f}${m}` });
  };
  M.useEffect(() => {
    let active=true;
    Promise.all(A.characters.slice(0,12).map(async ch=>{
      try {
        const data=await oA.get(`/api/widget/${encodeURIComponent(ch.id)}?view=activity`);
        return [ch.id,data?.activity?.activity];
      } catch { return [ch.id,null]; }
    })).then(rows=>{ if (active) s(Object.fromEntries(rows)); });
    return ()=>{active=false;};
  }, [A.characters]);
  const c = A.conversations;
  return o.jsxs("div", { className: "page", children: [o.jsx("div", { className: "hero-head", children: o.jsxs("div", { children: [o.jsx("h1", { "data-text": "消息", "data-en": "MSG // INBOX", children: "消息" }), o.jsxs("div", { className: "sub", children: [A.user.nickname ? `${A.user.nickname}，` : "", "有人在想你"] })] }) }), o.jsx(CYA, {}), r && !r.claimed && o.jsxs("div", { className: "card v4-signin-bar", role: "group", "aria-label": "今日簽到", children: [o.jsx("span", { className: "ic", "aria-hidden": true, children: o.jsx(AaA, { size: 17 }) }), o.jsxs("span", { className: "txt", children: ["今日簽到", o.jsxs("b", { children: ["第 ", r.day, " 天"] }), o.jsx("span", { className: "rw", children: (r.rewards[r.day - 1] ?? 0) <= 0 && !r.bonus ? "簽到禮" : iG(r.rewards[r.day - 1] ?? 0, r.bonus, true) })] }), o.jsx("button", { className: "btn primary sm", disabled: I, onClick: () => {
    B();
  }, children: "領取" })] }), o.jsxs("div", { className: "stories", children: [o.jsxs("button", { className: "story", onClick: () => e("/character/new"), children: [o.jsx("span", { className: "avatar", style: { width: 56, height: 56, border: "1.5px dashed var(--ink-3)", display: "grid", placeItems: "center", color: "var(--ink-3)" }, children: o.jsx(ks, { size: 22 }) }), o.jsx("span", { className: "name", children: "新角色" })] }), A.characters.map((E) => o.jsxs("button", { className: "story", onClick: () => e(`/character/${E.id}`), children: [o.jsx(Xi, { ch: E, size: 56, status: true }), o.jsx("span", { className: "name", children: E.name }), n[E.id] && o.jsx("span", { className: "act", children: n[E.id] })] }, E.id))] }), o.jsxs("div", { className: "conv-list", children: [c.length === 0 && o.jsx(so, { icon: "💌", children: "還沒有對話。點右下角建立第一個角色吧。" }), c.map((E) => {
    const d = E.members.map((f) => a.get(f));
    return o.jsxs("button", { className: `conv ${E.pinned ? "pinned" : ""}`, onClick: () => e(`/chat/${E.id}`), children: [E.type === "group" ? o.jsxs("div", { className: "group-av", children: [o.jsx(Xi, { ch: d[0], size: 34 }), o.jsx(Xi, { ch: d[1], size: 34 })] }) : o.jsx(Xi, { ch: d[0], size: 50 }), o.jsxs("div", { className: "grow", children: [o.jsxs("div", { className: "top", children: [o.jsx("span", { className: "name ellipsis", children: E.title }), E.type === "group" && o.jsx("span", { className: "tag gray", children: "群組" }), E.type === "story" && o.jsx("span", { className: "tag", children: "劇情" }), d[0]?.kind === "memorial" && E.type === "direct" && o.jsx("span", { className: "tag gray", children: "AI 重現" }), o.jsx("span", { className: "time", children: kaA(E.lastMessageAt) })] }), o.jsxs("div", { className: "row", children: [o.jsx("span", { className: "preview ellipsis grow", children: E.preview || " " }), E.unread > 0 && o.jsx("span", { className: "badge", children: E.unread })] })] })] }, E.id);
  })] }), o.jsx("button", { className: "fab", "aria-label": "新增", onClick: () => i(true), children: o.jsx(ks, { size: 26 }) }), o.jsx(Ot, { open: t, onClose: () => i(false), title: "新增", children: o.jsxs("div", { className: "list", children: [o.jsx(Ut, { icon: o.jsx(KJA, { size: 16 }), title: "建立角色", desc: "名字、關係、性格、樣貌、聲音、開場白，全部由你決定", onClick: () => e("/character/new") }), o.jsx(Ut, { icon: o.jsx(bb, { size: 16 }), color: "#6f86c6", title: "從聊天記錄匯入", desc: "上傳 LINE／微信記錄，還原一個人（或整個群組）的說話方式", onClick: () => e("/import") }), o.jsx(Ut, { icon: o.jsx(RQ, { size: 16 }), color: "#7a9e7e", title: "建立群聊", desc: "把幾個角色拉進同一個群，故事由你展開", onClick: () => e("/group/new") }), o.jsx(Ut, { icon: o.jsx(BM, { size: 16 }), color: "#b77ba8", title: "主線劇情", desc: "雨季來信・三位官方男主", onClick: () => e("/story") })] }) })] });
}
function wn(e) {
  return `${Math.round(e * 10) / 10}`;
}

async function Ol(e, A) {
  const f = await ywNI.sniff(e), ty2 = String(e.type || "");
  if (f === "gif" || ty2 === "image/gif" || ty2 === "image/svg+xml") return e;
  if (f === "unknown" && !ty2.startsWith("image/")) return e;
  const nm2 = SYA(e.name || "image", A.type);
  let d;
  try {
    d = await MYA(e);
  } catch {
    const W = await ywNI.seeLib(), r = W ? await W.prep(e, { purpose: "chat", maxSide: A.maxSide, type: A.type, quality: A.quality, alpha: A.type === "image/png" }) : null;
    if (r && r.ok) return new File([r.blob], nm2, { type: r.type || A.type });
    throw new Error(r && r.text || (f === "heic" ? "這張是 HEIC，這台裝置解不開，請先轉成 JPG" : "這張圖讀不出來"));
  }
  const { source: t, w: i, h: n, done: s } = d;
  try {
    const a = bYA(i, n, A.maxSide), g = document.createElement("canvas");
    g.width = a.w, g.height = a.h;
    const I = g.getContext("2d");
    if (!I) throw new Error("這台裝置沒辦法處理圖片");
    A.type === "image/jpeg" && (I.fillStyle = "#fff", I.fillRect(0, 0, a.w, a.h)), I.imageSmoothingQuality = "high", I.drawImage(t, 0, 0, a.w, a.h);
    const C = await new Promise((B) => g.toBlob(B, A.type, A.quality));
    if (!C) throw new Error("這張圖轉不過來，換一張試試");
    return new File([C], nm2, { type: A.type });
  } finally {
    s();
  }
}

// The desktop class can wake the external store before the hash router
// commits its transition. Never remount the previous call in that gap
// or attach a newly granted camera to a route already being replaced.
function callRouteChanging(path) {
  const hash=location.hash.slice(1).split(/[?#]/,1)[0];
  const target=hash.startsWith("/") ? hash : "/"+hash;
  return path!==target && (path.startsWith("/call/") || target.startsWith("/call/"));
}
function pTA() {
  const { id: e = "" } = Zo(), A = ia(), t = Ct(), i = Lt((IA) => IA.boot), [n, s] = M.useState(null), [a, r] = M.useState(A.state?.line ?? ""), [g, I] = M.useState(""), [C, B] = M.useState(false), [c, E] = M.useState(false), [d, f] = M.useState(false), [m, p] = M.useState(""), [y, S] = M.useState(0), [b, L] = M.useState(false), x = M.useRef(null), J = M.useRef(null), R = M.useRef(() => {
  }), Y = M.useRef(false), O = M.useRef(""), P = M.useRef(null), z = M.useRef(null), q = n ? i.characters.find((IA) => IA.id === n.characterId) : void 0;
  const [media, setMedia]=M.useState(()=>ywCallAssets.ready?'ready':'loading');
  const session = M.useRef(null);
  const current = (owner) => owner && session.current === owner && owner.id === e &&
    !owner.ending && !owner.closed && !callRouteChanging(A.pathname) && window.YWIdn?.isCurrent?.() !== false;
  const releaseCamera = (owner) => {
    if (!owner || owner !== session.current) return;
    owner.camera = null;
    owner.stopPreview?.(); owner.stopPreview = null;
    cancelAnimationFrame(owner.frame);
    const stream = J.current;
    J.current = null;
    if (x.current) x.current.srcObject = null;
    if (globalThis.ywCam?.id === owner.id) globalThis.ywCam = null;
    if (stream) for (const track of stream.getTracks()) {
      track.onmute = track.onunmute = track.onended = null;
      track.stop();
    }
  };
  const releaseMedia = (owner) => {
    if (!owner || owner !== session.current) return;
    releaseCamera(owner);
    owner.answer?.abort();
    clearTimeout(P.current); P.current = null; O.current = "";
    if (owner.asr) {
      document.removeEventListener("yw-asr-status", owner.asr);
      if (window.__ywCallErr === owner.asr) window.__ywCallErr = null;
      owner.asr = null;
    }
    R.current(); ff(); window.YWCall?.stop(owner.id); z.current?.stop();
  };
  M.useEffect(() => {
    const owner = session.current = { id: e };
    setSpoken(null); setRevision(null); I(""); p(""); f(false);
    if (_A.get().incoming?.callId === e) _A.set({ incoming: null });
    const hide = () => {
      if (owner !== session.current) return;
      owner.closed = true;
      releaseMedia(owner);
      E(false); B(false);
    };
    const restore = ev => {
      if (ev.persisted && !owner.left && owner === session.current) owner.closed = false;
    };
    const leave = () => { owner.left = true; hide(); };
    const cancel = event => {
      if (owner!==session.current || owner.closed || event.detail?.id!==e) return;
      leave();
      z.current?.stop();
      t("/",{replace:true});
    };
    window.addEventListener("yw:call-cancelled",cancel);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", restore);
    document.addEventListener("yw:owner-leaving", leave);
    const load = new AbortController();
    fh("GET", `/api/calls/${e}`, void 0, load.signal).then((IA) => {
      if (!current(owner) || load.signal.aborted) return;
      owner.opening=IA.status==='active';
      s(IA);
    }).catch(() => {
      if (!current(owner) || load.signal.aborted) return;
      _A.toast({ title: "無法讀取通話", body: "請回到聊天，從通話記錄重新開啟。" });
      BA();
    });
    return () => {
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", restore);
      document.removeEventListener("yw:owner-leaving", leave);
      window.removeEventListener("yw:call-cancelled",cancel);
      owner.closed = true;
      load.abort();
      releaseMedia(owner);
      if (session.current === owner) session.current = null;
    };
  }, [e]), M.useEffect(()=>{
    if (media!=='loading') return;
    const owner=session.current;
    let live=true;
    const update=value=>{
      if (live && owner===session.current && !owner.left) setMedia(value);
    };
    ywCallAssets.load().then(()=>update('ready'),()=>update('error'));
    return ()=>{live=false;};
  },[e,media]), M.useEffect(()=>{
    const owner=session.current;
    if (!current(owner) || media!=='ready' || n?.status!=='active' || n.id!==e) return;
    let mounted=true;
    ywCallAssets.visuals(()=>mounted && current(owner) && !owner.left);
    return ()=>{mounted=false;};
  },[e,media,n?.id,n?.status]), M.useEffect(()=>{
    const owner=session.current;
    if (!current(owner) || media!=='ready' || !n || owner.opening==null) return;
    const play=owner.opening;
    owner.opening=null;
    let saved=null;
    try {
      saved=sessionStorage.getItem("yw.call.line."+e);
      if (saved) sessionStorage.removeItem("yw.call.line."+e);
    } catch {}
    const first=A.state?.line ?? saved;
    if (play && n.status==='active' && first && q) H(first,q);
  },[e,media,n,q]), M.useEffect(() => {
    if (n?.status !== "ringing") {
      z.current?.stop();
      return;
    }
    return z.current = wTA(n?.characterId), window.YWRing || navigator.vibrate?.([400, 200, 400, 1200, 400, 200, 400]), () => z.current?.stop();
  }, [n?.status]), M.useEffect(() => {
    if (n?.status !== "active" || !n.startedAt) return;
    const IA = setInterval(() => S(Math.floor((Date.now() - n.startedAt) / 1e3)), 1e3);
    return () => clearInterval(IA);
  }, [n?.status, n?.startedAt]);
  // Only a final, submitted voice turn is editable. A correction is a new
  // user-confirmed message. It cannot rewrite what a provider already heard.
  const [spoken,setSpoken]=M.useState(null),[revision,setRevision]=M.useState(null);
  const writing=revision?.id===e;
  const typeInput=M.useRef(null);
  const mine=(text,language)=>{
    if(!current(session.current))return;
    I(text);
    setSpoken(language&&text?{id:e,language,text}:null);
  };
  const revise=()=>{
    const call=window.YWCall;
    if(!current(session.current)||spoken?.id!==e||spoken.text!==g||call?.state?.id!==e)return;
    if(m){
      f(true);typeInput.current?.focus();
      _A.toast({title:"輸入框裡還有草稿",body:"請先送出或清空草稿。"});
      return;
    }
    const locale=spoken.language.split("-")[0];
    const prefix=({zh:"更正，",yue:"更正，",nan:"更正，",ja:"言い直すね。",ko:"정정할게요. ",
      en:"I meant to say, ",de:"Ich meinte, ",fr:"Je voulais dire, ",es:"Quise decir, ",
      it:"Intendevo dire, ",pt:"Eu quis dizer, ",vi:"Ý mình là, ",ru:"Уточню. "})[locale]||"";
    const seed=prefix+g;
    call.interrupt();
    setRevision({id:e,prefix,seed,original:g});
    p(seed);f(true);
    typeInput.current?.focus();
  };
  const canSendEdit=!!m.trim()&&(!writing||
    ![revision.prefix,revision.seed,revision.original].some(t=>m.trim()===t.trim()));
  const submitText=event=>{
    event.preventDefault();
    if(!current(session.current)||!canSendEdit||event.nativeEvent?.isComposing)return;
    if(revision){
      if(m.trim().length>1000){
        _A.toast({title:"更正內容太長",body:"請縮短到 1000 字元內，原稿已保留。"});
        typeInput.current?.focus();
        return;
      }
      if(!writing||!window.YWCall||window.YWCall.send(ywCX(),m,true)===false)return;
      setRevision(null);
    }else _(m);
    p("");
  };
  const cancelEdit=()=>{setRevision(null);p("");f(false);};
  const ywCX = () => ({ id: e, ch: q, me: i.user && (i.user.nickname || i.user.name) || "", line: r, mine, busy: L, mic: B, typing: f, micOn: C, toast: (IA) => _A.toast(IA) }), H = (IA, V = q) => {
    if (window.YWCall) return window.YWCall.speak(ywCX(), IA, V);
    r(IA), V && (Y.current = true, kb(IA, V).finally(() => {
      Y.current = false;
    }));
  }, W = async () => {
    const owner = session.current;
    if (!current(owner) || owner.answering) return;
    owner.answering = true;
    const request = owner.answer = new AbortController();
    window.YWAudioUnlock?.();
    window.YWCall?.unlock();
    try {
      const IA = await fh("POST", `/api/calls/${e}/answer`, {}, request.signal);
      if (!current(owner) || request.signal.aborted) return;
      if (!IA?.call) throw Error("call");
      s(IA.call);
      if (IA.call.status === "active" && IA.line) H(IA.line);
    } catch {
      if (current(owner) && !request.signal.aborted) _A.toast({ title: "接聽失敗", body: "請再試一次。" });
    } finally { owner.answering = false; owner.answer = null; }
  }, _ = async (IA) => {
    const owner = session.current;
    if (!current(owner)) return;
    if (window.YWCall) return window.YWCall.send(ywCX(), IA);
    if (IA.trim()) {
      I(IA), L(true);
      try {
        const V = await oA.post(`/api/calls/${e}/say`, { text: IA });
        if (current(owner) && V.line) H(V.line);
      } catch {
        if (current(owner)) _A.toast({ title: "訊息未送出", body: "請稍後再試。" });
      } finally {
        if (current(owner)) L(false);
      }
    }
  }, nA = () => {
    const owner = session.current;
    if (!current(owner)) return;
    window.YWAudioUnlock?.();
    if (window.YWCall) return window.YWCall.toggleMic(ywCX());
    if (window.__ywCallErr) document.removeEventListener("yw-asr-status", window.__ywCallErr), window.__ywCallErr = null;
    if (C) {
      R.current(), B(false);
      return;
    }
    if (!jaA()) {
      _A.toast(window.YWVoiceHint ? window.YWVoiceHint("unsupported") : { title: "這個瀏覽器不支援語音辨識", body: "可以點「打字」改用文字說話" }), f(true);
      return;
    }
    B(true);
    window.__ywCallErr = owner.asr = (ywE) => {
      if (!current(owner)) return;
      const ywD = ywE.detail || {};
      if (ywD.state !== "error" || !["not-allowed", "service-not-allowed", "audio-capture", "audio-session", "language-not-supported", "no-start", "network-repeat", "insecure", "no-device", "unknown"].includes(ywD.error)) return;
      document.removeEventListener("yw-asr-status", window.__ywCallErr), window.__ywCallErr = null;
      try {
        R.current();
      } catch {
      }
      B(false), f(true), _A.toast(window.YWVoiceHint ? window.YWVoiceHint(ywD.error) : { title: "麥克風沒有開成功", body: String(ywD.error) });
    };
    document.addEventListener("yw-asr-status", window.__ywCallErr);
    const IA = () => {
      P.current && clearTimeout(P.current), P.current = window.setTimeout(() => {
        const EA = O.current.trim();
        O.current = "", EA && _(EA);
      }, 1200);
    }, V = (EA) => Y.current ? EA.replace(/[\s，。,.!?！？]/g, "").length < 4 ? false : (ff(), Y.current = false, true) : true;
    R.current = JaA((EA) => {
      current(owner) && V(EA) && (O.current += (O.current ? "，" : "") + EA, I(O.current), IA());
    }, (EA) => {
      current(owner) && V(EA) && (I(O.current + (O.current ? "，" : "") + EA), P.current && clearTimeout(P.current));
    }, true);
  }, rA = async () => {
    const owner = session.current;
    if (!current(owner)) return;
    if (c || J.current) {
      releaseCamera(owner);
      E(false);
      return;
    }
    if (owner.camera) return;
    const request = owner.camera = {};
    const valid = () => current(owner) && owner.camera === request;
    let ywS = null;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new DOMException("camera api unavailable", "SecurityError");
      try {
        request.rate = window.YWCallExtra?.cameraProfile?.().fps || 24;
        ywS = await navigator.mediaDevices.getUserMedia({
          video: { facingMode:"user", frameRate:{ideal:request.rate} }, audio:false
        });
      } catch (ywX) {
        if (ywX?.name !== "OverconstrainedError" || !valid()) throw ywX;
        request.rate = null;
        ywS = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      if (!valid()) {
        ywS.getTracks().forEach((IA) => IA.stop());
        ywS = null;
        return;
      }
      const ywT = ywS.getVideoTracks()[0];
      if (!ywT || ywT.readyState === "ended") throw new DOMException("no video track", "NotFoundError");
      J.current = ywS;
      const ywP = (k) => {
        const v = x.current;
        if (J.current !== ywS || !v) return;
        const paused = !!(k || camera.suspended || ywT?.enabled === false);
        if (v.hasAttribute("data-paused") !== paused) v.toggleAttribute("data-paused", paused);
      };
      const camera = globalThis.ywCam = { on:true, since:Date.now(), id:e, track:ywT, revision:0, suspended:false };
      if (ywT) {
        owner.stopPreview = window.YWCallExtra?.watchCamera?.(camera, () => ywP(ywT.muted), request.rate);
        ywT.onmute = () => { camera.revision++; ywP(1); };
        ywT.onunmute = () => ywP(0);
        ywT.onended = () => {
          if (J.current !== ywS) return;
          releaseCamera(owner), E(false), _A.toast({ title: "鏡頭被系統關掉了", body: "可能是別的 App 用了相機。想再開，按一次「鏡頭」。" });
        };
      }
      E(true);
      const ywV = (k) => {
        if (!current(owner) || J.current !== ywS) return;
        const v = x.current;
        if (v) {
          v.srcObject !== J.current && J.current && (v.srcObject = J.current), ywP(ywT?.muted);
          return;
        }
        if (k > 0) owner.frame = requestAnimationFrame(() => ywV(k - 1));
      };
      owner.frame = requestAnimationFrame(() => ywV(60));
    } catch (ywX) {
      ywS?.getTracks().forEach((IA) => IA.stop());
      if (!valid()) return;
      const ywN = String(ywX?.name || ""), ywA2 = ["鏡頭沒有權限", "到「設定」→ App → Safari（或你用的瀏覽器）→ 相機，改成允許。"], ywB = ["這台裝置找不到相機", "通話照常，只是開不了鏡頭。"], ywC = ["相機正被別的地方用", "可能是 FaceTime、相機 App 或分割畫面的另一邊。關掉再按一次「鏡頭」。"], ywM = { NotAllowedError: ywA2, PermissionDeniedError: ywA2, NotFoundError: ywB, DevicesNotFoundError: ywB, NotReadableError: ywC, TrackStartError: ywC, AbortError: ywC, OverconstrainedError: ["這台相機不支援需要的設定", "已經換成最基本的設定再試，還是開不起來。"], SecurityError: ["這個頁面不能用相機", "這裡被擋住了。直接打開餘溫再試一次。"] }[ywN] || ["相機開不起來", "錯誤：" + (ywN || String(ywX?.message || ywX).slice(0, 60)) + "。可以再按一次「鏡頭」試試。"];
      _A.toast({ title: ywM[0], body: ywM[1] });
    } finally {
      if (owner.camera === request) owner.camera = null;
    }
  }, ywVid = M.useEffect(() => {
    try {
      const k = sessionStorage.getItem("yw.call.video");
      if (media==='ready' && k && k === String(e) && n && n.status === "active" && !c) {
        sessionStorage.removeItem("yw.call.video");
        rA();
      }
    } catch {
    }
  }, [n?.status,media]), CA = async () => {
    const owner = session.current;
    if (!current(owner)) return;
    owner.ending = true;
    releaseMedia(owner);
    E(false); B(false);
    try {
      if (n?.status === "ringing") {
        await oA.post(`/api/calls/${e}/decline`);
        if (session.current !== owner || owner.closed || window.YWIdn?.isCurrent?.() === false) return;
        // Answer could have won the race just before the decline arrived.
        const state = await oA.get(`/api/calls/${e}`);
        if (state?.status === "active" && session.current === owner && !owner.closed)
          await oA.post(`/api/calls/${e}/end`);
      } else await oA.post(`/api/calls/${e}/end`);
      if (session.current === owner && !owner.closed) BA();
    } catch {
      owner.ending = false;
      if (current(owner)) _A.toast({ title: "未能確認掛斷", body: "鏡頭與麥克風已關閉，請再按一次掛斷。" });
    }
  }, BA = () => {
    const IA = _A.get().boot?.conversations?.find((V) => V.type === "direct" && V.members[0] === n?.characterId);
    t(IA ? `/chat/${IA.id}` : "/", { replace: true });
  }, hA = (IA) => `${String(Math.floor(IA / 60)).padStart(2, "0")}:${String(IA % 60).padStart(2, "0")}`, mA = n?.status;
  if (media!=='ready' || !n) {
    // A failed optional download must not leave a ringing call without
    // an exit. Keep decline/hang-up on the original, verified call path.
    return o.jsx("div",{className:"call",children:o.jsx(ywViewStatus,{
      busy:media!=='error',retry:()=>setMedia('loading'),
      call:{end:n?CA:null,ringing:n?.status==='ringing'}
    })});
  }
  return o.jsxs("div", { ref: window.YWCall?.view, className: ("call " + (window.YWCharacterTheme?.className(n?.characterId) || "")).trim(), children: [o.jsx("div", { className: `blur-bg ${q?.avatar ? "" : "mono"}`, style: q?.avatar ? { backgroundImage: `url(${q.avatar})` } : void 0 }), c && o.jsx("video", { ref: x, className: "self-view", autoPlay: true, playsInline: true, muted: true }), c && o.jsxs("div", { className: "self-note", "aria-live": "polite", children: [o.jsx("span", { children: "相機被系統" }), o.jsx("span", { children: "暫停了" })] }), o.jsxs("div", { className: "top", children: [o.jsx("div", { className: mA === "ringing" ? "pulse" : "", style: { display: "inline-block" }, children: o.jsx(Xi, { ch: q, size: 108 }) }), o.jsx("h2", { children: q?.name ?? "…" }), o.jsxs("div", { className: "st", children: [mA === "ringing" && (n?.kind === "wake" ? n.video ? "打視訊叫你起床…" : "打來叫你起床…" : n?.video ? "邀請你視訊通話…" : "邀請你語音通話…"), mA === "active" && (b ? "對方正在說話…" : hA(y)), (mA === "ended" || mA === "declined") && "通話已結束", mA === "missed" && "未接來電"] })] }), mA === "active" && o.jsxs("div", { className: "subs", "aria-live": "polite", children: [o.jsx("div", { children: a }), g && o.jsxs("div", { className: "me", children: ["你：", g,
      !writing&&spoken?.id===e&&spoken.text===g&&o.jsxs("button",{
        type:"button",className:"yc-revise",onClick:revise,"aria-label":"更正我的語音字幕，另送一句",
        children:[o.jsx("svg",{"aria-hidden":true,width:14,height:14,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:1.8,strokeLinejoin:"round",children:o.jsx("path",{d:"M15 4l5 5M4 20l5-1L21 7a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L5 15z"})}),"更正"]
      })] })] }), o.jsxs("div", { className: "ctrls", children: [mA === "ringing" && o.jsxs(o.Fragment, { children: [o.jsxs("div", { className: "row3", style: { marginBottom: 34 }, children: [o.jsxs("div", { className: "cbtn", children: [o.jsx("span", { className: "c", children: o.jsx(o8, { size: 24 }) }), "麥克風（已關閉）"] }), o.jsxs("div", { className: "cbtn", children: [o.jsx("span", { className: "c", children: o.jsx(i8, { size: 24 }) }), "鏡頭（已關閉）"] })] }), o.jsxs("div", { className: "row3", children: [o.jsxs("button", { className: "cbtn", onClick: CA, children: [o.jsx("span", { className: "c red", children: o.jsx(tG, { size: 28 }) }), "拒接"] }), o.jsxs("button", { className: "cbtn", onClick: () => { try { sessionStorage.removeItem("yw.call.video"); } catch {} W(); }, children: [o.jsx("span", { className: "c green", children: o.jsx(vE, { size: 28 }) }), n?.video ? "語音接聽" : "接聽"] }), n?.video && o.jsxs("button", { className: "cbtn", onClick: () => { try { sessionStorage.setItem("yw.call.video", String(e)); } catch {} W(); }, children: [o.jsx("span", { className: "c green", children: o.jsxs("svg", { "aria-hidden": true, width: 28, height: 28, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", children: [o.jsx("rect", { x: 2, y: 6, width: 14, height: 12, rx: 2.4 }), o.jsx("path", { d: "m16 10.6 6-3.2v9.2l-6-3.2" })] }) }), "視訊接聽"] })] })] }), mA === "active" && o.jsxs(o.Fragment, { children: [d && o.jsxs("form", { className: "typebox", onSubmit:submitText, children: [
    writing&&o.jsx("button",{className:"yc-drop-edit",type:"button","aria-label":"取消更正",onClick:cancelEdit,children:"取消"}),
    o.jsx(writing?"textarea":"input", {ref:typeInput, autoFocus: true, value: m, dir:"auto",
      rows:writing?2:void 0, onKeyDown:writing?(ev)=>{
        if(ev.key==="Enter"&&!ev.nativeEvent.isComposing&&(ev.metaKey||ev.ctrlKey)){
          ev.preventDefault();
          ev.currentTarget.form.requestSubmit();
        }
      }:void 0,onChange: (IA) => p(IA.target.value),
      "aria-label":writing?"更正後另送一句":"打字跟 TA 說",placeholder:writing?"更正後另送一句":"打字跟 TA 說…" }),
    o.jsx("button", { className: "cbtn", type: "submit", disabled:writing&&!canSendEdit,"aria-label":writing?"送出更正":"送出", children: o.jsx("span", { className: "c", style: { width: 42, height: 42 }, children: o.jsx(CaA, { size: 18 }) }) })] }), o.jsxs("div", { className: "row3", children: [o.jsxs("button", { className: "cbtn", onClick: nA, children: [o.jsx("span", { className: `c ${C ? "on" : ""}`, children: C ? o.jsx(raA, { size: 24 }) : o.jsx(o8, { size: 24 }) }), C ? "麥克風開" : "麥克風關"] }), o.jsxs("button", { className: "cbtn", onClick: () => f((IA) => !IA), children: [o.jsx("span", { className: `c ${d ? "on" : ""}`, children: o.jsx(MJA, { size: 24 }) }), "打字"] }), o.jsxs("button", { className: "cbtn", onClick: rA, children: [o.jsx("span", { className: `c ${c ? "on" : ""}`, children: c ? o.jsx(Db, { size: 24 }) : o.jsx(i8, { size: 24 }) }), c ? "鏡頭開" : "鏡頭關"] })] }), o.jsx("div", { className: "row3", style: { marginTop: 26 }, children: o.jsxs("button", { className: "cbtn", onClick: CA, children: [o.jsx("span", { className: "c red", children: o.jsx(tG, { size: 28 }) }), "掛斷"] }) })] }), (mA === "ended" || mA === "missed" || mA === "declined") && o.jsx("div", { className: "row3", children: o.jsxs("button", { className: "cbtn", onClick: BA, children: [o.jsx("span", { className: "c", children: o.jsx(pr, { size: 26 }) }), "回到聊天"] }) })] })] });
}
function wTA(ywc) {
  if (window.YWRing) try {
    return window.YWRing.play("in", ywc);
  } catch {
  }
  try {
    const e = window.AudioContext ?? window.webkitAudioContext, A = new e();
    let t = false;
    const i = (s, a) => {
      const r = A.createOscillator(), g = A.createGain();
      r.type = "sine", r.frequency.value = a, g.gain.setValueAtTime(0, s), g.gain.linearRampToValueAtTime(0.12, s + 0.03), g.gain.exponentialRampToValueAtTime(1e-3, s + 0.5), r.connect(g).connect(A.destination), r.start(s), r.stop(s + 0.55);
    }, n = () => {
      if (t) return;
      const s = A.currentTime;
      [0, 0.18, 0.36].forEach((a, r) => i(s + a, [784, 988, 1175][r])), [1, 1.18, 1.36].forEach((a, r) => i(s + a, [784, 988, 1175][r])), setTimeout(n, 3200);
    };
    return n(), { stop: () => {
      t || (t = true, A.state !== "closed" && A.close().catch(() => {
      }));
    } };
  } catch {
    return { stop: () => {
    } };
  }
}
function TaA(e) {
  return e.sick || e.moodKey === "sick" ? "生病了" : e.moodKey === "content" ? "都還好" : e.stateWords[e.moodKey] ?? "都還好";
}
const MTA = { robot: { label: "機械寵物", emoji: "🤖" } }, LTA = "屬於新霓市世界包，要先在「我」開啟世界包", NTA = { surge: "⇡", up: "↑", down: "↓", flat: "" }, kTA = /* @__PURE__ */ new Set(["hurt", "anger", "jealousy"]), x8 = 1440 * 60 * 1e3, qv = 320, jB = 84, sy = 6, G8 = 9, Vv = 0.05, Pv = 25, zv = 15, rQ = (e) => Number.isFinite(e) ? Math.min(1, Math.max(0, e)) : 0, Ea = (e) => e.toFixed(1);
function _aA(e) {
  const [A, t] = M.useState(null), [i, n] = M.useState(false), [s, a] = M.useState(0), r = M.useCallback(() => {
    n(false), a((g) => g + 1);
  }, []);
  return M.useEffect(() => {
    t(null), n(false);
  }, [e]), M.useEffect(() => {
    if (!e) return;
    let g = true;
    const I = (B) => {
      oA.get(`/api/characters/${e}/inner`).then((c) => {
        g && (t(c), n(false));
      }).catch(() => {
        g && !B && n(true);
      });
    };
    I(false);
    const C = _A.onEvent((B) => {
      B.type === "refresh" && (B.scope === `state:${e}` || B.scope === "all") && I(true);
    });
    return () => {
      g = false, C();
    };
  }, [e, s]), { view: A, failed: i, reload: r };
}
function KaA({ avatar: e, name: A, frame: t, fit: i, onChange: n }) {
  const s = CS(t), [a, r] = M.useState(i ?? Va.default), [g, I] = M.useState(false), C = M.useRef(null), B = M.useRef(i);
  B.current = i, M.useEffect(() => {
    r(B.current ?? Va.default);
  }, [t]);
  const c = async (d) => {
    if (!g) {
      I(true);
      try {
        const f = new FormData();
        f.append("file", await Ol(d, Tl.frame));
        const m = await oA.upload("/api/upload", f);
        await n({ frame: m.url, frameFit: a });
      } catch (f) {
        _A.toast({ title: "沒有上傳成功", body: f.message });
      } finally {
        I(false);
      }
    }
  }, E = () => {
    n({ frameFit: a });
  };
  return o.jsxs("div", { className: "fr-custom", children: [o.jsx("div", { className: "fr-title", children: "自訂頭像框" }), o.jsx("p", { className: "small muted fr-hint", children: "上傳一張中間透明的圖（PNG），它會疊在頭像上面。圖只存在你這裡，不會被分享出去。" }), o.jsxs("div", { className: "fr-row", children: [o.jsx("div", { className: "fr-preview", children: o.jsx(go, { src: e, name: A, size: 92, frame: s ? t : void 0, frameFit: a }) }), o.jsxs("div", { className: "fr-ctrls", children: [o.jsxs("button", { type: "button", className: "btn sm", disabled: g, onClick: () => C.current?.click(), children: [o.jsx(KC, { size: 15, "aria-hidden": true }), " ", g ? "上傳中…" : s ? "換一張" : "上傳圖片"] }), s && o.jsx("button", { type: "button", className: "btn ghost sm", disabled: g, onClick: () => {
    n({ frame: "frame-none" });
  }, children: "不用了" })] })] }), s && o.jsxs(o.Fragment, { children: [o.jsxs("label", { className: "fr-slider", children: [o.jsx("span", { children: "大小" }), o.jsx("input", { className: "slider", type: "range", min: Va.scaleMin, max: Va.scaleMax, value: a.scale, onChange: (d) => r((f) => ({ ...f, scale: Number(d.target.value) })), onPointerUp: E, onKeyUp: E, "aria-label": "頭像框大小" })] }), o.jsxs("label", { className: "fr-slider", children: [o.jsx("span", { children: "上下" }), o.jsx("input", { className: "slider", type: "range", min: Va.dyMin, max: Va.dyMax, value: a.dy, onChange: (d) => r((f) => ({ ...f, dy: Number(d.target.value) })), onPointerUp: E, onKeyUp: E, "aria-label": "頭像框上下位置" })] })] }), o.jsx("input", { ref: C, type: "file", accept: "image/png,image/webp,image/*", hidden: true, onChange: (d) => {
    const f = d.target.files?.[0];
    d.target.value = "", f && c(f);
  } })] });
}
const O8 = [["recall", "說了又撤回", "欲言又止時偶爾收回，你只會看到「撤回了一則訊息」"], ["quote", "引用你的話回覆", "你連發好幾則時，會標出 TA 在回哪一句"], ["react", "對你的訊息按表情", "看到好笑、難過的事會先按個表情；你按 TA 的訊息，TA 也可能注意到"], ["innerVoice", "心聲", "沒說出口的真心話，聊天裡點開才看得到"], ["kaomoji", "顏文字", "偶爾用 (´▽`) 這類顏文字"]], H8 = { relation: "", gender: "", appearance: "", persona: "", background: "", personality: { rational: 50, humor: 50, empathy: 65, clingy: 55, candor: 55 }, speech: { catchphrases: [], emojis: [], length: "short", callUser: "", notes: "" }, voice: { provider: "browser", rate: 1, pitch: 1 }, opening: "", anniversaries: [] }, A5A = [{ key: "rational", label: "理性值", lo: "感性、跟著情緒走", hi: "冷靜、講道理" }, { key: "humor", label: "幽默度", lo: "說話正經", hi: "愛開玩笑、會接梗" }, { key: "empathy", label: "共情力", lo: "不太會安慰人", hi: "很能接住你的情緒" }, { key: "clingy", label: "黏人度", lo: "給你空間", hi: "很黏、常主動找你" }, { key: "candor", label: "坦率度", lo: "口是心非、傲嬌", hi: "直球、想什麼說什麼" }], e5A = [{ name: "溫柔體貼", p: { rational: 55, humor: 45, empathy: 90, clingy: 60, candor: 70 }, length: "medium" }, { name: "傲嬌嘴硬", p: { rational: 70, humor: 40, empathy: 55, clingy: 40, candor: 15 }, length: "short" }, { name: "陽光小狗", p: { rational: 30, humor: 85, empathy: 70, clingy: 90, candor: 95 }, length: "short" }, { name: "成熟穩重", p: { rational: 85, humor: 40, empathy: 75, clingy: 35, candor: 65 }, length: "medium" }, { name: "毒舌損友", p: { rational: 60, humor: 90, empathy: 45, clingy: 50, candor: 85 }, length: "short" }];
const i5A = ["relation", "gender", "age", "occupation", "appearance", "persona", "background", "personality", "speech", "opening", "birthday", "district", "tags", "likes", "dislikes", "landmines", "secrets", "routine", "neverDo", "economy", "growth", "circle", "homeStyle"];
const ZaA = [{ value: "stranger", label: "陌生人", hint: "從零開始認識，一切慢慢來" }, { value: "acquaintance", label: "同事／同學／鄰居", hint: "本來就認識，見面會打招呼" }, { value: "childhood", label: "青梅竹馬", hint: "從小一起長大，熟到不用客氣" }, { value: "ex", label: "前任", hint: "曾經在一起過，現在重新聯絡" }, { value: "contract", label: "契約婚姻", hint: "名義上已經是一對，感情才正要開始" }], s5A = [{ value: "", label: "自動判斷" }, { value: "romance", label: "戀愛" }, { value: "bond", label: "情誼（親情／友情）" }], a5A = 12, Za = { likes: 12, dislikes: 12, landmines: 6, secrets: 10, neverDo: 3, tagLen: 12 };
const mh = (e) => new Date(e).toLocaleDateString("zh-TW");
const l5A = ["mem", "album", "rules", "open"];
const gQ = { life: { color: "#7ee0c3", glyph: "生" }, work: { color: "#7aa6f0", glyph: "工" }, date: { color: "#ff7ab6", glyph: "約" }, fun: { color: "#ffc24a", glyph: "玩" }, hidden: { color: "#b18cff", glyph: "？" } }, oy = 1e3, ph = 1100;
function E5A(e) {
  let A = e;
  return () => (A = A * 16807 % 2147483647) / 2147483647;
}
function Q5A(e, A, t) {
  let i = false;
  for (let n = 0, s = t.length - 1; n < t.length; s = n++) {
    const [a, r] = t[n], [g, I] = t[s];
    r > A != I > A && e < (g - a) * (A - r) / (I - r) + a && (i = !i);
  }
  return i;
}
function d5A(e) {
  const A = e.length;
  return [e.reduce((t, i) => t + i[0], 0) / A, e.reduce((t, i) => t + i[1], 0) / A];
}
function h5A({ view: e, selected: A, onPick: t, zoom: i }) {
  const n = M.useRef(null), s = M.useMemo(() => {
    const g = E5A(17), I = [], C = { center: [90, 26], harbor: [70, 30], alley: [110, 14], academy: [60, 20], green: [14, 12], seawall: [40, 16] };
    for (const B of e.districts) {
      const [c, E] = C[B.id] ?? [40, 16];
      let d = 0, f = 0;
      for (; f < c && d < c * 20; ) {
        d++;
        const m = g() * oy, p = g() * ph;
        Q5A(m, p, B.poly) && (e.places.some((y) => Math.hypot(y.x - m, y.y - p) < 34) || (I.push({ x: m, y: p, w: E * (0.5 + g()), h: E * (0.5 + g()), c: B.color }), f++));
      }
    }
    return I;
  }, [e.districts, e.places]), a = M.useMemo(() => {
    const g = /* @__PURE__ */ new Map();
    for (const I of e.characters) I.placeId && g.set(I.placeId, [...g.get(I.placeId) ?? [], I]);
    return g;
  }, [e.characters]);
  M.useEffect(() => {
    const g = n.current;
    !g || i !== "close" || g.scrollTo({ left: (g.scrollWidth - g.clientWidth) * 0.55, top: (g.scrollHeight - g.clientHeight) * 0.45 });
  }, [i]), M.useEffect(() => {
    const g = n.current, I = e.places.find((C) => C.id === A);
    !g || !I || i !== "close" || g.scrollTo({ left: I.x / oy * g.scrollWidth - g.clientWidth / 2, top: I.y / ph * g.scrollHeight - g.clientHeight / 2, behavior: "smooth" });
  }, [A, i, e.places]);
  const r = i === "close";
  return o.jsx("div", { className: `city2d ${r ? "close" : "fit"}`, ref: n, children: o.jsxs("svg", { viewBox: `0 0 ${oy} ${ph}`, role: "group", "aria-label": `${e.name}地圖`, children: [o.jsxs("defs", { children: [o.jsxs("linearGradient", { id: "c2-sky", x1: "0", y1: "0", x2: "0", y2: "1", children: [o.jsx("stop", { offset: "0", stopColor: "#0b1030" }), o.jsx("stop", { offset: "1", stopColor: "#060a1c" })] }), o.jsxs("linearGradient", { id: "c2-sea", x1: "0", y1: "0", x2: "0", y2: "1", children: [o.jsx("stop", { offset: "0", stopColor: "#0e2a55" }), o.jsx("stop", { offset: "1", stopColor: "#081633" })] }), o.jsx("pattern", { id: "c2-streets", width: "38", height: "38", patternUnits: "userSpaceOnUse", patternTransform: "rotate(-12)", children: o.jsx("path", { d: "M0 0H38M0 0V38", stroke: "rgba(255,255,255,0.09)", strokeWidth: "1.4" }) }), o.jsxs("filter", { id: "c2-glow", x: "-30%", y: "-30%", width: "160%", height: "160%", children: [o.jsx("feGaussianBlur", { stdDeviation: "5", result: "b" }), o.jsxs("feMerge", { children: [o.jsx("feMergeNode", { in: "b" }), o.jsx("feMergeNode", { in: "SourceGraphic" })] })] }), o.jsx("clipPath", { id: "c2-avatar", children: o.jsx("circle", { r: "20" }) })] }), o.jsx("rect", { width: oy, height: ph, fill: "url(#c2-sky)" }), o.jsx("path", { d: `M0 1040 Q250 1020 500 1050 T1000 1060 V${ph} H0Z`, fill: "url(#c2-sea)" }), [0, 1, 2].map((g) => o.jsx("path", { className: `c2-wave w${g}`, d: `M-40 ${1068 + g * 12} q40 -8 80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0 t80 0`, fill: "none", stroke: "rgba(120,200,255,0.35)", strokeWidth: "1.6" }, g)), e.districts.map((g) => o.jsxs("g", { children: [o.jsx("polygon", { points: g.poly.map((I) => I.join(",")).join(" "), fill: g.color, fillOpacity: "0.1" }), o.jsx("polygon", { points: g.poly.map((I) => I.join(",")).join(" "), fill: "url(#c2-streets)" })] }, g.id)), s.map((g, I) => o.jsx("rect", { x: g.x - g.w / 2, y: g.y - g.h / 2, width: g.w, height: g.h, rx: "2", fill: g.c, fillOpacity: "0.16", stroke: g.c, strokeOpacity: "0.28", strokeWidth: "1" }, I)), e.districts.map((g) => o.jsx("polygon", { points: g.poly.map((I) => I.join(",")).join(" "), fill: "none", stroke: g.color, strokeOpacity: "0.75", strokeWidth: "2.4", strokeLinejoin: "round", filter: "url(#c2-glow)" }, g.id)), o.jsx("path", { d: "M120 600 C 320 560, 420 520, 560 520 S 820 480, 960 360", fill: "none", stroke: "rgba(255,255,255,0.22)", strokeWidth: "5", strokeLinecap: "round" }), o.jsx("path", { d: "M470 640 C 480 760, 420 860, 420 880 M560 520 C 560 400, 520 300, 560 280 S 700 160, 880 180", fill: "none", stroke: "rgba(255,255,255,0.18)", strokeWidth: "4", strokeLinecap: "round" }), e.districts.map((g) => {
    const [I, C] = d5A(g.poly);
    return o.jsxs("g", { className: "c2-dname", transform: `translate(${I} ${C + (g.id === "seawall" ? 40 : 0)})`, children: [o.jsx("text", { textAnchor: "middle", fill: g.color, fontSize: r ? 30 : 46, fontWeight: "800", opacity: "0.55", children: g.name }), o.jsx("text", { y: r ? 22 : 32, textAnchor: "middle", fill: g.color, fontSize: r ? 11 : 16, letterSpacing: "4", opacity: "0.5", children: g.en })] }, g.id);
  }), e.places.map((g) => {
    const I = gQ[g.type] ?? gQ.life, C = g.id === A, B = a.get(g.id) ?? [];
    return o.jsxs("g", { className: `c2-place ${g.open ? "" : "closed"} ${C ? "sel" : ""}`, transform: `translate(${g.x} ${g.y})`, onClick: () => t(g.id), role: "button", tabIndex: 0, "aria-label": `${g.name}${g.open ? "" : "（現在沒開）"}${B.length ? `，${B.map((c) => c.name).join("、")}在這裡` : ""}`, onKeyDown: (c) => (c.key === "Enter" || c.key === " ") && t(g.id), children: [o.jsx("circle", { r: r ? 30 : 44, fill: "transparent" }), o.jsx("circle", { className: "halo", r: C ? 30 : 22, fill: I.color, fillOpacity: C ? 0.35 : 0.2 }), o.jsx("circle", { r: "14", fill: "#0b1030", stroke: I.color, strokeWidth: "3", strokeDasharray: g.open ? void 0 : "4 4", filter: g.open ? "url(#c2-glow)" : void 0 }), o.jsx("text", { y: "5", textAnchor: "middle", fontSize: "14", fontWeight: "800", fill: I.color, children: I.glyph }), (r || C) && o.jsx("text", { className: "c2-label", y: "34", textAnchor: "middle", fontSize: "15", fontWeight: "700", children: g.name }), B.slice(0, 3).map((c, E) => o.jsxs("g", { className: "c2-ta", transform: `translate(${(E - (Math.min(B.length, 3) - 1) / 2) * 34} -44)`, children: [o.jsx("circle", { className: "ping", r: "24", fill: "none", stroke: "#ffd27a", strokeWidth: "2" }), o.jsx("circle", { r: "22", fill: "#ffd27a" }), c.avatar ? o.jsx("image", { href: c.avatar, x: "-20", y: "-20", width: "40", height: "40", clipPath: "url(#c2-avatar)", preserveAspectRatio: "xMidYMid slice" }) : o.jsx("text", { y: "7", textAnchor: "middle", fontSize: "20", fontWeight: "800", fill: "#3a2410", children: c.name.slice(0, 1) })] }, c.id))] }, g.id);
  })] }) });
}
function f5A(e) {
  const A = (Math.floor(e) % 1440 + 1440) % 1440;
  return `${String(Math.floor(A / 60)).padStart(2, "0")}:${String(A % 60).padStart(2, "0")}`;
}
function m5A(e) {
  return `第 ${e.day} 天・星期${e.weekdayName}・${e.seasonName}`;
}
function qaA(e) {
  const A = Math.max(0, Math.round(e));
  if (A < 60) return `${A} 分`;
  const t = Math.floor(A / 60), i = A % 60;
  return i === 0 ? `${t} 小時` : `${t} 小時 ${i} 分`;
}
function W8(e) {
  return e === "late" || e === "night" ? "moon" : e === "dawn" ? "sunrise" : e === "dusk" ? "sunset" : "sun";
}
function p5A(e) {
  return e === "sync" ? "同步步調" : "自己的步調";
}
function w5A(e) {
  return e === "sync" ? "跟著真實時間走，輕鬆玩" : "每個動作都會讓時間往前走";
}
function K8(e, A) {
  return !e || e.day !== A.day ? null : Math.max(0, A.minute - e.minute);
}
function $v(e, A) {
  return e ? { ...e, day: A.day, minute: A.minute, hour: A.hour, time: A.time, band: A.band, pace: A.pace } : null;
}
function y5A(e) {
  switch (e) {
    case "season":
      return "這個季節不開，換季再來";
    case "weather":
      return "今天的天氣看不到，換個晴朗的夜晚再來";
    case "typhoon":
      return "颱風天，店家都關了";
    default:
      return "現在沒開，晚點再來";
  }
}
function VaA(e) {
  if (!e) return "";
  const A = [], t = (i, n) => n !== 0 && A.push(`${i} ${n > 0 ? "+" : "−"}${Math.abs(n)}`);
  return t("體力", e.energy), t("心情", e.mood), t("飽足", e.hunger), A.join("、");
}
const AR = { from: 300, to: 540, step: 30 }, D5A = 420;
function PaA() {
  const e = [];
  for (let A = AR.from; A <= AR.to; A += AR.step) e.push(A);
  return e;
}
function b5A(e) {
  return (e && e.length ? [...e].sort((t, i) => t - i) : PaA()).map((t) => ({ minute: t, label: f5A(t) }));
}
function Z8(e, A) {
  const t = A && A.length ? [...A].sort((s, a) => s - a) : PaA(), i = typeof e == "number" && Number.isFinite(e) ? e : D5A;
  let n = t[0];
  for (const s of t) Math.abs(s - i) < Math.abs(n - i) && (n = s);
  return n;
}
function S5A(e) {
  const A = /^c:(\d+)$/.exec(e ?? "");
  return A ? Number.parseInt(A[1], 10) : null;
}
function q8(e) {
  return Number.isFinite(e.day) ? e.day : S5A(e.date);
}
function M5A(e, A) {
  const t = q8(e), i = q8(A);
  return t !== null && i !== null && t !== i ? t - i : t === null || i === null ? e.date < A.date ? -1 : e.date > A.date ? 1 : 0 : (e.at ?? 0) - (A.at ?? 0);
}
function L5A(e, A = "desc") {
  const t = [...e].sort(M5A);
  return A === "asc" ? t : t.reverse();
}
function N5A(e) {
  const A = [];
  for (const t of e) {
    const i = A.find((n) => n.section === t.section);
    i ? i.texts.push(t.text) : A.push({ section: t.section, heading: t.heading, texts: [t.text] });
  }
  return A;
}
function ET(e) {
  return !!e && e.lines.length > 0;
}
function k5A(e, A) {
  return ET(e) ? A == null || e.day > A : false;
}
const v5A = "還沒有晨報。睡一覺或按「下一天」之後，這裡會列出新的一天發生了什麼。", V8 = "新霓市只開放 18 歲以上。請先勾選「我已滿 18 歲，了解以上內容」，才能開啟。", R5A = "這次沒有成功，請稍後再試一次。";
function qC(e, A, t) {
  switch (e) {
    case "adult_required":
      return V8;
    case "world_off":
      return "新霓市目前是關閉的。開啟之後才能使用。";
    case "nickname_invalid": {
      const i = t?.nicknameMin ?? 1, n = t?.nicknameMax ?? 12;
      return `這個暱稱不能用。請換一個 ${i}–${n} 個字的名字，不要放網址、特殊符號或敏感的詞。`;
    }
    case "sync_pace":
      return "目前是「同步步調」，跟著真實時間走，不用睡覺換日。想自己決定幾點睡，請先切到「自己的步調」。";
    case "catchup_failed":
      return "城市這一天還沒結算完，請稍後再試一次。";
    case "settle_failed":
      return "這一天的結算沒有成功，什麼都沒有改變，晚點再試一次。";
  }
  return e && /[一-鿿]/.test(e) ? e : A === 403 ? V8 : R5A;
}
function P8(e, A) {
  return e.changed ? `睡醒了。現在是第 ${e.day} 天 ${e.time}${typeof e.energy == "number" ? `，體力 ${e.energy}` : ""}。` : e.capped ? A?.trim() || "今天睡的次數到了上限，這一覺會睡到真實的明天。" : qC(e.reason);
}
function F5A(e) {
  return [...e.replace(/\s+/g, " ").trim()].length;
}
function x5A(e) {
  const A = F5A(e.nickname);
  return e.checked ? A < Math.max(1, e.min) ? { ok: false, reason: "empty", count: A } : A > e.max ? { ok: false, reason: "too_long", count: A } : { ok: true, reason: null, count: A } : { ok: false, reason: "unchecked", count: A };
}
function zaA(e) {
  const A = e.filter((t) => t.kind === "memorial").length;
  return A > 0 ? `你有 ${A} 位「已離開的人」，他們不會進城。` : "「已離開的人」永遠不會被放進新霓市。";
}
function z8(e, A) {
  return e ? A && !A.needed ? "enable" : "intro" : "disable";
}
const G5A = { moon: laA, sunrise: _JA, sun: QM, sunset: WJA }, U5A = ["self", "sync"];
function j5A({ clock: e, weather: A, spent: t, busy: i, onPace: n, onSleep: s, onOpenReport: a, error: r, note: g }) {
  const [I, C] = M.useState(null), B = e.pace === "sync", c = G5A[W8(e.band.id)], [E, d] = M.useState(false), f = M.useRef(e.time);
  return M.useEffect(() => {
    if (f.current === e.time) return;
    f.current = e.time, d(true);
    const m = setTimeout(() => d(false), 520);
    return () => clearTimeout(m);
  }, [e.time]), o.jsxs(o.Fragment, { children: [o.jsxs("section", { className: "neon-daybar", "aria-label": "新霓市的時間與日期", children: [o.jsxs("div", { className: "neon-daybar-row", children: [o.jsx("span", { className: "neon-sky", "data-icon": W8(e.band.id), "aria-hidden": true, children: o.jsx(c, { size: 22 }) }), o.jsxs("div", { className: "neon-when", children: [o.jsx("p", { className: "neon-date", children: m5A(e) }), o.jsxs("p", { className: "neon-band", children: [o.jsx("span", { children: e.band.name }), A && o.jsx("span", { children: A.name }), typeof t == "number" && t > 0 && o.jsx("span", { className: "neon-spent", children: `+${qaA(t)}` })] })] }), o.jsx("p", { className: `neon-time${E ? " bump" : ""}`, role: "status", "aria-label": `城市時間 ${e.time}`, children: e.time }), a && o.jsx("button", { type: "button", className: "btn neon-btn icon", "aria-label": "看今天的晨報", onClick: a, children: o.jsx(aT, { size: 18, "aria-hidden": true }) })] }), o.jsxs("div", { className: "neon-daybar-row", children: [o.jsx("div", { className: "neon-pace", role: "radiogroup", "aria-label": "步調", title: w5A(e.pace), children: U5A.map((m) => o.jsx("button", { type: "button", className: m === e.pace ? "on" : "", role: "radio", "aria-checked": m === e.pace, disabled: i, onClick: () => m !== e.pace && n(m), children: p5A(m) }, m)) }), o.jsxs("button", { type: "button", className: "btn neon-btn", disabled: i || B, "aria-label": "睡覺並設定鬧鐘", onClick: () => C("sleep"), children: [o.jsx(zsA, { size: 16, "aria-hidden": true }), "睡覺"] }), o.jsxs("button", { type: "button", className: "btn neon-btn", disabled: i || B, "aria-label": "直接跳到下一天", onClick: () => C("next-day"), children: [o.jsx(TJA, { size: 16, "aria-hidden": true }), "下一天"] })] }), B && o.jsx("p", { className: "neon-note", children: "同步步調跟著真實時間走，不用睡覺換日。想自己決定幾點睡，切到「自己的步調」。" }), e.sleeping && o.jsx("p", { className: "neon-note", children: e.sleeping.text }), g && o.jsx("p", { className: "neon-note", children: g }), r && o.jsx("p", { className: "neon-error", role: "alert", children: r })] }), o.jsx(XaA, { open: I !== null, mode: I ?? "sleep", clock: e, busy: !!i, onClose: () => C(null), onConfirm: (m) => {
    const p = I ?? "sleep";
    C(null), s(p, m);
  } })] });
}
function XaA({ open: e, mode: A, clock: t, busy: i, onClose: n, onConfirm: s }) {
  const a = b5A(t.alarmOptions), [r, g] = M.useState(() => Z8(t.alarmMin, t.alarmOptions));
  M.useEffect(() => {
    e && g(Z8(t.alarmMin, t.alarmOptions));
  }, [e, t.alarmMin, t.alarmOptions]);
  const I = A === "next-day";
  return o.jsxs(Ot, { open: e, onClose: n, children: [o.jsxs("div", { className: "neon-sheet-head", children: [o.jsx("h3", { children: I ? "下一天" : "睡覺" }), o.jsx("button", { type: "button", className: "neon-close", "aria-label": "關閉", onClick: n, children: o.jsx(rn, { size: 18, "aria-hidden": true }) })] }), o.jsx("p", { className: "neon-note", children: I ? "回住處睡一覺，直接跳到下一天。今天剩下的時間會跳過，不罰。" : "回住處睡一覺，明天照鬧鐘起床。熬太晚的話，醒來會比鬧鐘晚一些。" }), o.jsx("p", { className: "neon-hint", id: "neon-alarm-hint", children: "鬧鐘設得越早，起床時體力回得越少。醒來之後會告訴你實際的時間與體力。" }), o.jsx("div", { className: "neon-alarm", role: "radiogroup", "aria-label": "鬧鐘", "aria-describedby": "neon-alarm-hint", children: a.map((C) => o.jsx("button", { type: "button", className: `neon-alarm-btn${C.minute === r ? " on" : ""}`, role: "radio", "aria-checked": C.minute === r, "aria-label": `鬧鐘 ${C.label}`, onClick: () => g(C.minute), children: C.label }, C.minute)) }), o.jsx("button", { type: "button", className: "btn primary block neon-btn", disabled: i, onClick: () => s(r), children: i ? "睡著了…" : I ? "跳到下一天" : "睡覺" })] });
}
function oG({ rev: e, onOpenBook: A }) {
  if (e.day === null) return null;
  const t = e.incomeJiao !== 0 || e.expenseJiao !== 0 || !!e.stocks;
  return o.jsxs("section", { className: "rev-card", "aria-label": "昨日營收", children: [o.jsxs("div", { className: "rev-head", children: [o.jsxs("h3", { children: [o.jsx(Ep, { size: 15, "aria-hidden": true }), " 昨日營收・第 ", e.day, " 天"] }), t && o.jsx("span", { className: `rev-net ${e.netJiao >= 0 ? "up" : "down"}`, children: e.netText })] }), t ? o.jsxs(o.Fragment, { children: [o.jsxs("div", { className: "rev-row", children: [o.jsxs("span", { children: ["收入 ", e.incomeText] }), o.jsxs("span", { children: ["支出 ", e.expenseText] })] }), e.kinds.length > 0 && o.jsx("div", { className: "rev-kinds", children: e.kinds.map((i) => o.jsxs("span", { className: "tag", children: [i.label, " ", i.text] }, i.kind)) }), e.stocks && o.jsxs("div", { className: "rev-row", children: [o.jsxs("span", { children: ["股市：買進 ", e.stocks.boughtText, "、賣出 ", e.stocks.soldText] }), o.jsxs("span", { className: e.stocks.realizedYuan >= 0 ? "up" : "down", children: ["已實現損益 ", e.stocks.realizedText] })] })] }) : o.jsx("p", { className: "small muted", children: "昨天沒有收支。" }), A && o.jsx("button", { type: "button", className: "btn block", onClick: A, children: "打開帳本日記" })] });
}
function $aA({ report: e }) {
  return o.jsx(o.Fragment, { children: N5A(e.lines).map((A) => o.jsxs("div", { className: "neon-sec", children: [o.jsx("h4", { children: A.heading }), A.texts.map((t, i) => o.jsx("p", { children: t }, i))] }, A.section)) });
}
function J5A({ report: e }) {
  const [A, t] = M.useState(false), i = e.lines.find((n) => n.section !== "today")?.text ?? "";
  return o.jsxs("li", { className: "neon-hist-item", children: [o.jsxs("button", { type: "button", className: "neon-hist-btn", "aria-expanded": A, onClick: () => t((n) => !n), children: [o.jsx("span", { className: "neon-hist-day", children: `第 ${e.day} 天` }), o.jsx("span", { className: "neon-hist-peek", children: i }), A ? o.jsx(eaA, { size: 16, "aria-hidden": true }) : o.jsx(kQ, { size: 16, "aria-hidden": true })] }), A && o.jsx("div", { className: "neon-hist-body", children: ET(e) ? o.jsx($aA, { report: e }) : o.jsx("p", { className: "neon-note", children: "這一天沒有留下紀錄。" }) })] });
}
function Y5A({ report: e, away: A, headline: t, history: i, showHistory: n, onToggleHistory: s, revenue: a }) {
  const r = !!i && i.length > 0;
  return o.jsxs("div", { className: "neon-report", children: [A.days > 0 && A.line && o.jsx("p", { className: "neon-away", children: A.line }), t && o.jsx("p", { className: "neon-headline", children: t }), a && a.day !== null && o.jsx(oG, { rev: a }), ET(e) ? o.jsx($aA, { report: e }) : o.jsx("p", { className: "neon-empty", role: "note", children: v5A }), s && o.jsx("button", { type: "button", className: "btn neon-btn block neon-more", "aria-expanded": !!n, onClick: s, children: n ? "收起之前的晨報" : "看之前的晨報" }), n && (r ? o.jsx("ol", { className: "neon-hist", "aria-label": "之前的晨報，由新到舊", children: L5A(i, "desc").map((g) => o.jsx(J5A, { report: g }, g.date)) }) : o.jsx("p", { className: "neon-note", children: i ? "還沒有之前的晨報。" : "載入中…" }))] });
}
function T5A({ open: e, onClose: A, report: t, ...i }) {
  return o.jsxs(Ot, { open: e, onClose: A, children: [o.jsxs("div", { className: "neon-sheet-head", children: [o.jsx("h3", { children: t ? `第 ${t.day} 天的晨報` : "晨報" }), o.jsx("button", { type: "button", className: "neon-close", "aria-label": "關閉晨報", onClick: A, children: o.jsx(rn, { size: 18, "aria-hidden": true }) })] }), o.jsx(Y5A, { report: t, ...i })] });
}
const O5A = { unchecked: "先勾選上面的「我已滿 18 歲」，才能開啟。", empty: "還要取一個城市暱稱。", too_long: "暱稱太長了，請縮短一點。" };
function H5A({ intro: e, departed: A, checked: t, nickname: i, busy: n, error: s, onChecked: a, onNickname: r, onSubmit: g, onDecline: I }) {
  const C = x5A({ checked: t, nickname: i, min: e.nicknameMin, max: e.nicknameMax });
  return o.jsxs("form", { className: "neon-intro", onSubmit: (B) => {
    B.preventDefault(), C.ok && !n && g();
  }, children: [o.jsx("p", { className: "neon-intro-text", id: "neon-intro-text", children: e.text }), o.jsx("p", { className: "neon-intro-note", children: zaA(A) }), o.jsxs("label", { className: "neon-check", children: [o.jsx("input", { type: "checkbox", checked: t, onChange: (B) => a(B.target.checked), "aria-describedby": "neon-intro-text" }), o.jsx("span", { children: e.checkboxLabel })] }), o.jsxs("div", { className: "neon-field", children: [o.jsxs("label", { className: "neon-field-label", htmlFor: "neon-nickname", children: [o.jsx("span", { children: e.nicknameLabel }), o.jsx("em", { children: "必填" })] }), o.jsx("input", { id: "neon-nickname", className: "neon-input", type: "text", required: true, value: i, autoComplete: "off", "aria-describedby": "neon-nickname-hint", "aria-invalid": C.reason === "too_long", onChange: (B) => r(B.target.value) }), o.jsx("p", { className: "neon-hint", id: "neon-nickname-hint", children: e.nicknameHint }), o.jsx("span", { className: "neon-count", children: `${C.count} / ${e.nicknameMax}` })] }), s && o.jsx("p", { className: "neon-error", role: "alert", children: s }), o.jsxs("div", { className: "neon-acts", children: [o.jsx("button", { type: "button", className: "btn neon-btn", disabled: n, onClick: I, children: e.declineLabel }), o.jsx("button", { type: "submit", className: "btn primary neon-btn", disabled: !C.ok || n, "aria-describedby": "neon-intro-block", children: n ? "開啟中…" : "開啟新霓市" })] }), C.reason && o.jsx("p", { className: "neon-hint", id: "neon-intro-block", children: O5A[C.reason] })] });
}
function _5A({ open: e, intro: A, characters: t, onClose: i, onDone: n, onDeclined: s }) {
  const [a, r] = M.useState(false), [g, I] = M.useState(A.nickname ?? ""), [C, B] = M.useState(false), [c, E] = M.useState(null);
  M.useEffect(() => {
    e && (r(false), I(A.nickname ?? ""), E(null));
  }, [e, A.nickname]);
  const d = (p) => {
    const y = p instanceof To ? p.status : void 0;
    E(qC(p instanceof Error ? p.message : void 0, y, { nicknameMin: A.nicknameMin, nicknameMax: A.nicknameMax }));
  }, f = async () => {
    B(true), E(null);
    try {
      await oA.post("/api/neon/intro", { adult: a, nickname: g }), n();
    } catch (p) {
      d(p);
    } finally {
      B(false);
    }
  }, m = async () => {
    B(true);
    try {
      await oA.post("/api/neon/intro", { decline: true }), s?.(), i();
    } catch (p) {
      d(p);
    } finally {
      B(false);
    }
  };
  return o.jsxs(Ot, { open: e, onClose: i, children: [o.jsxs("div", { className: "neon-sheet-head", children: [o.jsx(cT, { size: 20, "aria-hidden": true }), o.jsx("h3", { children: A.title }), o.jsx("button", { type: "button", className: "neon-close", "aria-label": "關閉說明", onClick: i, children: o.jsx(rn, { size: 18, "aria-hidden": true }) })] }), o.jsx(H5A, { intro: A, departed: t, checked: a, nickname: g, busy: C, error: c, onChecked: r, onNickname: I, onSubmit: () => {
    f();
  }, onDecline: () => {
    m();
  } })] });
}
function AoA(e, A) {
  const [t, i] = M.useState(null), [n, s] = M.useState(false), [a, r] = M.useState(false), g = M.useCallback(() => {
    _A.load().then(A);
  }, [A]), I = M.useCallback(async () => {
    try {
      return await oA.get("/api/neon/intro");
    } catch (d) {
      return _A.toast({ title: "開不了新霓市", body: qC(d instanceof Error ? d.message : void 0, d instanceof To ? d.status : void 0) }), null;
    }
  }, []), C = M.useCallback(async () => {
    r(true);
    const d = await I();
    r(false), d && (i(d), s(true));
  }, [I]), B = M.useCallback(async () => {
    r(true);
    const d = await I();
    try {
      if (!d) return;
      z8(true, d) === "enable" ? (await _A.saveUser({ world: "neon" }), A()) : (i(d), s(true));
    } catch (f) {
      _A.toast({ title: "開不了新霓市", body: qC(f instanceof Error ? f.message : void 0, f instanceof To ? f.status : void 0) });
    } finally {
      r(false);
    }
  }, [I, A]), c = M.useCallback(async () => {
    z8(false, null) === "disable" && (await _A.saveUser({ world: "real" }), A());
  }, [A]);
  return { requestOn: B, showCard: C, turnOff: c, card: t ? o.jsx(_5A, { open: n, intro: t, characters: e, onClose: () => s(false), onDone: () => {
    s(false), g();
  }, onDeclined: () => {
    t.enabled && c();
  } }) : null, busy: a };
}
const rG = { splash: "always", motion: "on" }, W5A = "yw.look";
function K5A(e) {
  const A = e && typeof e == "object" ? e : {}, t = A.splash === "always" || A.splash === "daily" || A.splash === "off" ? A.splash : rG.splash, i = A.motion === "on" || A.motion === "off" ? A.motion : rG.motion;
  return { splash: t, motion: i };
}
function Z5A() {
  try {
    return typeof localStorage > "u" ? null : localStorage;
  } catch {
    return null;
  }
}
function gG() {
  try {
    return K5A(JSON.parse(Z5A()?.getItem(W5A) ?? "null"));
  } catch {
    return { ...rG };
  }
}
const q5A = /^\{([A-Za-z0-9_.-]+)\}$/, V5A = /[{}]/;
function eoA(e) {
  if (typeof e != "string") return null;
  const A = q5A.exec(e);
  return A ? A[1] : null;
}
const P5A = (e, A) => Object.prototype.hasOwnProperty.call(e, A);
function z5A(e) {
  const A = {}, t = [], i = /* @__PURE__ */ new Map(), n = (s, a) => {
    const r = i.get(s);
    if (r) return r;
    const g = e[s];
    if (typeof g == "number") {
      const d = Number.isFinite(g) ? { value: g } : { error: { kind: "type", token: s } };
      return i.set(s, d), d;
    }
    if (typeof g != "string") {
      const d = { error: { kind: "type", token: s } };
      return i.set(s, d), d;
    }
    const I = eoA(g);
    if (I === null) {
      const d = V5A.test(g) ? { error: { kind: "unsupported", token: s } } : { value: g };
      return i.set(s, d), d;
    }
    const C = a.indexOf(I);
    if (C >= 0 || I === s) {
      const d = C >= 0 ? [...a.slice(C), s] : [s];
      for (let f = 0; f < d.length; f++) {
        const m = d[f], p = [...d.slice(f), ...d.slice(0, f), m];
        i.set(m, { error: { kind: "cycle", token: m, chain: p } });
      }
      return i.get(s);
    }
    if (!P5A(e, I)) {
      const d = { error: { kind: "missing", token: s, ref: I } };
      return i.set(s, d), d;
    }
    const B = n(I, [...a, s]), c = i.get(s);
    if (c) return c;
    let E;
    return "value" in B ? E = { value: B.value } : B.error.kind === "missing" ? E = { error: { kind: "missing", token: s, ref: B.error.ref } } : B.error.kind === "cycle" ? E = { error: { kind: "missing", token: s, ref: I } } : E = { error: { ...B.error, token: s } }, i.set(s, E), E;
  };
  for (const s of Object.keys(e)) {
    const a = n(s, []);
    "value" in a ? A[s] = a.value : t.push(a.error);
  }
  return { ok: t.length === 0, values: A, errors: t };
}
function X5A(e) {
  switch (e.kind) {
    case "cycle":
      return `循環參照：${e.chain.join(" → ")}`;
    case "missing":
      return `${e.token} 參照了不存在的 {${e.ref}}`;
    case "unsupported":
      return `${e.token}：字串中夾參照不支援（整個值只能是一個 {token}）`;
    case "type":
      return `${e.token}：值必須是有限的數字或字串`;
  }
}
const ng = { bevelPx: [1, 48], thicknessPx: [0, 80], ior: [1, 1.8], distortionPx: [0, 32], maxDisplacementPx: [0, 48], dispersionPx: [0, 3], blurPx: [0, 24], tintOpacity: [0, 1], saturation: [0, 2], edgeStrength: [0, 2], edgeWidthPx: [0.2, 4], lightAngleRad: [-Math.PI, Math.PI], highlightStrength: [0, 2], shadowOpacity: [0, 1] }, toA = 200, $5A = ["auto", "webgl", "svg", "native", "css", "solid"], AOA = ["auto", "high", "balanced", "low"], eOA = ["auto", "static", "live"], lG = ["mode", "radius", "bevelPx", "thicknessPx", "ior", "distortionPx", "maxDisplacementPx", "dispersionPx", "blurPx", "tint", "tintOpacity", "saturation", "edgeStrength", "edgeWidthPx", "lightAngleRad", "highlightStrength", "shadowOpacity", "quality", "refresh"], tOA = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, Ir = (e) => !!e && typeof e == "object" && !Array.isArray(e);
function X8(e, A, [t, i], n) {
  typeof A != "number" ? n.push(`${e}：必須是數字（拿到 ${typeof A}）`) : Number.isFinite(A) ? A < 0 && t >= 0 ? n.push(`${e}：不可以是負值（${A}）`) : (A < t || A > i) && n.push(`${e}：超出範圍 ${t}–${i}（${A}）`) : n.push(`${e}：不可以是 NaN 或 Infinity`);
}
function iOA(e) {
  if (!Ir(e)) return { ok: false, errors: ["material：必須是物件"] };
  const A = [];
  for (const t of Object.keys(e)) lG.includes(t) || A.push(`${t}：不支援的欄位`);
  for (const t of lG) t in e || A.push(`${t}：缺少欄位`);
  if ("mode" in e && !$5A.includes(e.mode) && A.push(`mode：不認得 ${String(e.mode)}`), "quality" in e && !AOA.includes(e.quality) && A.push(`quality：不認得 ${String(e.quality)}`), "refresh" in e && !eOA.includes(e.refresh) && A.push(`refresh：不認得 ${String(e.refresh)}`), "tint" in e && !(typeof e.tint == "string" && tOA.test(e.tint)) && A.push("tint：必須是 #rrggbb 顏色"), "radius" in e) {
    const t = e.radius;
    !Array.isArray(t) || t.length !== 4 ? A.push("radius：必須是 4 個數字（左上、右上、右下、左下）") : t.forEach((i, n) => X8(`radius[${n}]`, i, [0, toA], A));
  }
  for (const [t, i] of Object.entries(ng)) t in e && X8(t, e[t], i, A);
  return A.length ? { ok: false, errors: A } : { ok: true, value: e };
}
function ioA(e, A, t) {
  if (A !== void 0) {
    if (!Ir(A)) {
      t.push(`${e}：必須是物件`);
      return;
    }
    for (const [i, n] of Object.entries(A)) typeof n != "string" && (typeof n == "number" && Number.isFinite(n) || t.push(`${e}.${i}：值必須是有限的數字或字串`));
  }
}
function noA(e, A, t) {
  if (A !== void 0) {
    if (!Ir(A)) {
      t.push(`${e}：必須是物件`);
      return;
    }
    for (const [i, n] of Object.entries(A)) {
      if (!Ir(n) || n.kind !== "glass" || !Ir(n.props)) {
        t.push(`${e}.${i}：材質必須是 { kind: "glass", props: {…} }`);
        continue;
      }
      for (const [s, a] of Object.entries(n.props)) lG.includes(s) ? s === "radius" && Array.isArray(a) ? (a.length !== 4 || a.some((r) => !(typeof r == "string" || typeof r == "number" && Number.isFinite(r)))) && t.push(`${e}.${i}.radius：必須是 4 個值`) : typeof a == "string" || typeof a == "number" && Number.isFinite(a) || t.push(`${e}.${i}.${s}：值必須是有限的數字或字串`) : t.push(`${e}.${i}.${s}：不支援的欄位`);
    }
  }
}
function nOA(e) {
  const A = [];
  if (!Ir(e)) return { ok: false, errors: ["document：必須是物件"] };
  e.schemaVersion !== 1 && A.push(`schemaVersion：只支援 1（拿到 ${String(e.schemaVersion)}）`);
  const t = e.manifest;
  if (!Ir(t)) A.push("manifest：缺少");
  else for (const n of ["id", "name", "version", "minAppVersion", "license"]) (typeof t[n] != "string" || !t[n]) && A.push(`manifest.${n}：必須是字串`);
  Ir(e.tokens) ? ioA("tokens", e.tokens, A) : A.push("tokens：缺少"), Ir(e.materials) ? noA("materials", e.materials, A) : A.push("materials：缺少");
  const i = e.accessibility;
  (!Ir(i) || typeof i.respectReduceMotion != "boolean" || typeof i.respectSystemFontScale != "boolean") && A.push("accessibility：缺少或型別錯");
  for (const n of Object.keys(e)) ["schemaVersion", "manifest", "tokens", "materials", "accessibility"].includes(n) || A.push(`${n}：不支援的欄位`);
  return { ok: A.length === 0, errors: A };
}
function soA(e) {
  const A = [];
  if (!Ir(e)) return { ok: false, errors: ["layer：必須是物件"] };
  (typeof e.id != "string" || !e.id) && A.push("id：必須是字串"), e.source !== "ui-style" && e.source !== "player" && A.push(`source：不認得 ${String(e.source)}`), ioA("tokens", e.tokens, A), noA("materials", e.materials, A);
  for (const t of Object.keys(e)) ["id", "source", "tokens", "materials"].includes(t) || A.push(`${t}：不支援的欄位`);
  return { ok: A.length === 0, errors: A };
}
function sOA(e) {
  let A = 2166136261;
  for (let t = 0; t < e.length; t++) A ^= e.charCodeAt(t), A = Math.imul(A, 16777619);
  return (A >>> 0).toString(36);
}
function aoA(e, A) {
  return sOA(JSON.stringify([e, A]));
}
function ooA(e) {
  if (e && typeof e == "object" && !Object.isFrozen(e)) {
    Object.freeze(e);
    for (const A of Object.values(e)) ooA(A);
  }
  return e;
}
function aOA(e, A) {
  const t = [], i = nOA(e);
  t.push(...i.errors.map((B) => `官方基礎 ${B}`));
  for (const B of A) {
    const c = soA(B);
    t.push(...c.errors.map((E) => `${B?.id ?? "layer"} ${E}`));
  }
  if (t.length) return { ok: false, errors: t };
  const n = {}, s = {};
  for (const [B, c] of Object.entries(e.tokens)) n[B] = c, s[B] = "official";
  const a = {};
  for (const [B, c] of Object.entries(e.materials)) {
    a[B] = { ...c.props };
    for (const E of Object.keys(c.props)) s[`material:${B}.${E}`] = "official";
  }
  for (const B of A) {
    for (const [c, E] of Object.entries(B.tokens ?? {})) n[c] = E, s[c] = B.id;
    for (const [c, E] of Object.entries(B.materials ?? {})) {
      a[c] = { ...a[c] ?? {}, ...E.props };
      for (const d of Object.keys(E.props)) s[`material:${c}.${d}`] = B.id;
    }
  }
  const r = z5A(n);
  t.push(...r.errors.map(X5A));
  const g = {}, I = (B, c) => {
    const E = eoA(c);
    if (E === null) return c;
    if (Object.prototype.hasOwnProperty.call(r.values, E)) return r.values[E];
    t.push(`${B} 參照的 {${E}} 解不出來`);
  };
  for (const [B, c] of Object.entries(a)) {
    const E = {};
    for (const [f, m] of Object.entries(c)) if (f === "radius") {
      const p = Array.isArray(m) ? m : [m, m, m, m];
      E.radius = p.map((y, S) => I(`${B}.radius[${S}]`, y));
    } else E[f] = I(`${B}.${f}`, m);
    const d = iOA(E);
    d.ok ? g[B] = d.value : t.push(...d.errors.map((f) => `${B}.${f}`));
  }
  return t.length ? { ok: false, errors: t } : { ok: true, snapshot: ooA({ revision: aoA(e, A), tokens: r.values, materials: g, sources: s }) };
}
class oOA {
  last = null;
  cache = /* @__PURE__ */ new Map();
  get current() {
    return this.last;
  }
  compile(A, t) {
    const i = aoA(A, t), n = this.cache.get(i);
    if (n) return this.last = n, { ok: true, snapshot: n };
    const s = aOA(A, t);
    return s.ok ? (this.cache.set(i, s.snapshot), this.cache.size > 32 && this.cache.delete(this.cache.keys().next().value), this.last = s.snapshot, s) : { ok: false, errors: s.errors, snapshot: this.last };
  }
}
const rOA = { schemaVersion: 1, manifest: { id: "warmth.official", name: "餘溫官方", version: "1.0.0", minAppVersion: "0.1.0", license: "proprietary" }, tokens: { "glass.radius": 22, "glass.bevel": 18, "glass.thickness": 24, "glass.ior": 1.5, "glass.distortion": 14, "glass.maxDisplacement": 24, "glass.dispersion": 0.6, "glass.blur": 1.5, "glass.tintOpacity": 0.16, "glass.saturation": 1.12, "glass.edge": 1, "glass.edgeWidth": 0.62, "glass.lightAngle": -2.38, "glass.highlight": 1, "glass.shadow": 0.18, "color.glassTint": "#ffffff" }, materials: { "glass.card": { kind: "glass", props: { mode: "auto", radius: "{glass.radius}", bevelPx: "{glass.bevel}", thicknessPx: "{glass.thickness}", ior: "{glass.ior}", distortionPx: "{glass.distortion}", maxDisplacementPx: "{glass.maxDisplacement}", dispersionPx: "{glass.dispersion}", blurPx: "{glass.blur}", tint: "{color.glassTint}", tintOpacity: "{glass.tintOpacity}", saturation: "{glass.saturation}", edgeStrength: "{glass.edge}", edgeWidthPx: "{glass.edgeWidth}", lightAngleRad: "{glass.lightAngle}", highlightStrength: "{glass.highlight}", shadowOpacity: "{glass.shadow}", quality: "auto", refresh: "auto" } } }, accessibility: { respectSystemFontScale: true, respectReduceMotion: true } }, gOA = { night: { "color.glassTint": "#16224a", "glass.tintOpacity": 0.3 }, sky: { "color.glassTint": "#ffffff", "glass.tintOpacity": 0.26, "glass.shadow": 0.08 }, pink: { "color.glassTint": "#fff3f8", "glass.tintOpacity": 0.28, "glass.shadow": 0.08 }, cyber: { "color.glassTint": "#0a1030", "glass.tintOpacity": 0.34, "glass.dispersion": 1.6, "glass.edge": 1.35, "glass.distortion": 18, "glass.radius": 14 } };
const QT = "yw.theme.player.v1";
function RC() {
  return { schemaVersion: 1, tokens: {}, materials: {}, surfaces: { meProfileCard: false } };
}
function dT() {
  try {
    return typeof localStorage > "u" ? null : localStorage;
  } catch {
    return null;
  }
}
function hT(e) {
  if (!e || typeof e != "object") return RC();
  const A = e;
  if (A.schemaVersion !== 1) return RC();
  const t = A.tokens && typeof A.tokens == "object" ? A.tokens : {}, i = A.materials && typeof A.materials == "object" ? A.materials : {};
  if (!soA({ id: "player", source: "player", tokens: t, materials: i }).ok) return RC();
  const n = A.surfaces && typeof A.surfaces == "object" ? A.surfaces : {};
  return { schemaVersion: 1, tokens: { ...t }, materials: { ...i }, surfaces: { meProfileCard: n.meProfileCard === true } };
}
function cOA(e = dT()) {
  try {
    const A = e?.getItem(QT);
    return A ? hT(JSON.parse(A)) : RC();
  } catch {
    return RC();
  }
}
function COA(e, A = dT()) {
  try {
    return A ? (A.setItem(QT, JSON.stringify(hT(e))), true) : false;
  } catch {
    return false;
  }
}
function uOA(e = dT()) {
  try {
    e?.removeItem(QT);
  } catch {
  }
  return RC();
}
const BOA = new oOA();
let Ph = RC(), IG = false, eR = true;
const cG = /* @__PURE__ */ new Set(), $8 = () => cG.forEach((e) => e());
function AV() {
  IG || (IG = true, Ph = cOA());
}
const ZI = { draft() {
  return AV(), Ph;
}, setDraft(e) {
  AV(), Ph = hT(e), eR = COA(Ph), $8();
}, reset() {
  Ph = uOA(), IG = true, eR = true, $8();
}, persisted() {
  return eR;
}, subscribe(e) {
  return cG.add(e), () => {
    cG.delete(e);
  };
} }, wh = /* @__PURE__ */ new Map();
function roA(e) {
  return M.useSyncExternalStore((A) => {
    const t = new MutationObserver(A);
    return t.observe(document.documentElement, { attributes: true, attributeFilter: [e] }), () => t.disconnect();
  }, () => document.documentElement.getAttribute(e) ?? void 0, () => {
  });
}
function eV(e) {
  const [A, t] = M.useState(() => typeof window < "u" && !!window.matchMedia?.(e).matches);
  return M.useEffect(() => {
    const i = window.matchMedia?.(e);
    if (!i) return;
    const n = () => t(i.matches);
    return n(), i.addEventListener?.("change", n), () => i.removeEventListener?.("change", n);
  }, [e]), A;
}
function fT() {
  const e = roA("data-fx") === "lite", A = eV("(prefers-reduced-motion: reduce)"), t = eV("(prefers-reduced-transparency: reduce)"), [i, n] = M.useState(() => gG().motion === "off");
  return M.useEffect(() => {
    const s = () => n(gG().motion === "off");
    return window.addEventListener("yw-look", s), () => window.removeEventListener("yw-look", s);
  }, []), { lite: e, reducedMotion: A || i, reducedTransparency: t };
}
function QOA(e) {
  return !e.webgl || e.failed ? "flat" : e.reducedMotion || e.lite || e.still ? "still" : "spin";
}
// Keep 3D off the first paint. Reuse the worker and per-tab capability
// cache used by the full 3D viewer, including on legacy-only pages.
let graphicsTask;
function graphicsReady() {
  if (!graphicsTask) {
    graphicsTask = import("../w3d-gpu.js").then(module => module.detectGPU())
      .catch(() => null).finally(() => { graphicsTask = undefined; });
  }
  return graphicsTask;
}
function graphicsPreference() {
  const fluid = window.WarmthFluid;
  if (fluid?.policy.dataSaver || fluid?.policy.lowQuality || fluid?.config.mode === "fast") return "manual";
  if (fluid?.config.mode === "ultra") return "quality";
  return fluid?.policy.software ? "manual" : "auto";
}
function observeGraphics(change) {
  window.addEventListener("warmth:fluid", change);
  return () => window.removeEventListener("warmth:fluid", change);
}
function useSceneGraphics() {
  const mode = M.useSyncExternalStore(observeGraphics, graphicsPreference);
  const [gpu, setGPU] = M.useState(null);
  M.useEffect(() => {
    if (mode === "manual" || gpu) return;
    let live = true;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        graphicsReady().then(result => {
          if (live) setGPU(result || { ok: false });
        });
      });
    });
    return () => { live = false; cancelAnimationFrame(frame); };
  }, [mode, gpu]);
  if (mode === "manual") return false;
  if (!gpu) return null;
  return !!gpu.ok && (!gpu.soft || mode === "quality");
}
function hOA({ kind: e }) {
  const A = M.useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return e === "paid" ? o.jsxs("svg", { className: "coin3d-flat", viewBox: "0 0 64 64", "aria-hidden": true, focusable: "false", children: [o.jsxs("defs", { children: [o.jsxs("radialGradient", { id: `${A}g`, cx: "38%", cy: "32%", r: "75%", children: [o.jsx("stop", { offset: "0", stopColor: "#fff1c2" }), o.jsx("stop", { offset: "0.45", stopColor: "#f1c35a" }), o.jsx("stop", { offset: "1", stopColor: "#a8711f" })] }), o.jsxs("linearGradient", { id: `${A}s`, x1: "0", y1: "0", x2: "1", y2: "1", children: [o.jsx("stop", { offset: "0", stopColor: "#ff4d5e" }), o.jsx("stop", { offset: "0.33", stopColor: "#ffe15a" }), o.jsx("stop", { offset: "0.66", stopColor: "#4de08a" }), o.jsx("stop", { offset: "1", stopColor: "#b36bff" })] })] }), o.jsx("path", { d: "M32 2.5l4.3 2.2 4.8-.6 3.6 3.2 4.7 1.2 2.1 4.3 4 2.7.4 4.8 2.9 3.9-1.2 4.7 1.2 4.7-2.9 3.9-.4 4.8-4 2.7-2.1 4.3-4.7 1.2-3.6 3.2-4.8-.6L32 61.5l-4.3-2.2-4.8.6-3.6-3.2-4.7-1.2-2.1-4.3-4-2.7-.4-4.8-2.9-3.9 1.2-4.7-1.2-4.7 2.9-3.9.4-4.8 4-2.7 2.1-4.3 4.7-1.2 3.6-3.2 4.8.6z", fill: `url(#${A}g)`, stroke: "#8a5a14", strokeWidth: "1" }), o.jsx("circle", { cx: "32", cy: "32", r: "24.5", fill: "none", stroke: `url(#${A}s)`, strokeWidth: "2.2" }), o.jsx("path", { d: "M30 21l9 15H21z", fill: "#fff8e6", fillOpacity: "0.9", stroke: "#fffdf5", strokeWidth: "0.8" }), o.jsx("path", { d: "M12 34l13-3", stroke: "#fffdf5", strokeWidth: "1.8", strokeLinecap: "round" }), o.jsx("path", { d: "M36 30l14-5M36.5 31.5l14.5-2M37 33l14.5 1M37 34.5l14 4", stroke: `url(#${A}s)`, strokeWidth: "1.6", strokeLinecap: "round" })] }) : o.jsxs("svg", { className: "coin3d-flat", viewBox: "0 0 64 64", "aria-hidden": true, focusable: "false", children: [o.jsx("defs", { children: o.jsxs("radialGradient", { id: `${A}g`, cx: "38%", cy: "32%", r: "75%", children: [o.jsx("stop", { offset: "0", stopColor: "#f4f8ff" }), o.jsx("stop", { offset: "0.5", stopColor: "#b9c7da" }), o.jsx("stop", { offset: "1", stopColor: "#6d7d96" })] }) }), o.jsx("circle", { cx: "32", cy: "32", r: "29.5", fill: `url(#${A}g)`, stroke: "#56657d", strokeWidth: "1" }), o.jsx("circle", { cx: "32", cy: "32", r: "24.5", fill: "none", stroke: "#3ef0ff", strokeWidth: "2.2" }), o.jsx("path", { d: "M14 37a18 18 0 0 1 36 0", fill: "none", stroke: "#3ef0ff", strokeWidth: "2.6", strokeLinecap: "round" }), o.jsx("path", { d: "M19 37a13 13 0 0 1 26 0", fill: "none", stroke: "#4c8dff", strokeWidth: "2.6", strokeLinecap: "round" }), o.jsx("path", { d: "M24 37a8 8 0 0 1 16 0", fill: "none", stroke: "#a36bff", strokeWidth: "2.6", strokeLinecap: "round" }), o.jsx("path", { d: "M17 46v-6h4v-3h4v5h3v-8h4v6h4v-4h4v4h3v6z", fill: "#e3ebf6", stroke: "#8796ad", strokeWidth: "0.6" })] });
}
function zI({ kind: e, size: A = 64, still: t = false, label: i, className: n }) {
  const s = fT(), a = M.useRef(null), r = M.useRef(null), g = useSceneGraphics(), [C, B] = M.useState(false), [c, E] = M.useState(false), d = g === null ? "flat" : QOA({ webgl: g, failed: c, reducedMotion: s.reducedMotion, lite: s.lite, still: t }), f = d === "spin";
  M.useEffect(() => {
    if (!g || c) return;
    const p = a.current;
    if (!p) return;
    let y = true;
    const S = Math.min(2, window.devicePixelRatio || 1);
    return p.width = Math.round(A * S), p.height = Math.round(A * S), loadWarmthCoin().then((b) => y ? b.mountCoin(p, e, f) : null).then((b) => {
      if (!y) return b?.dispose();
      r.current = b, B(true);
    }).catch(() => {
      y && E(true);
    }), () => {
      y = false, r.current?.dispose(), r.current = null, B(false);
    };
  }, [g, c, e, A]), M.useEffect(() => {
    r.current?.setSpin(f);
  }, [f, C]);
  const m = d !== "flat" && C;
  return o.jsxs("span", { className: `coin3d coin3d-${e}${n ? ` ${n}` : ""}`, "data-coin": e, "data-mode": m ? d : "flat", style: { width: A, height: A }, ...i ? { role: "img", "aria-label": i } : { "aria-hidden": true }, children: [!m && o.jsx(hOA, { kind: e }), d !== "flat" && o.jsx("canvas", { ref: a, className: "coin3d-canvas", style: { opacity: m ? 1 : 0 }, "aria-hidden": true })] });
}
const yh = "清除", pHA = () => window.__yuwenLocal;
const foA = [{ slot: "location", label: "住哪裡", example: "例如：高雄", color: "#6f86c6", icon: o.jsx(EM, { size: 16 }) }, { slot: "job", label: "工作", example: "例如：出版社編輯", color: "#c39b62", icon: o.jsx($sA, { size: 16 }) }, { slot: "living", label: "居住狀況", example: "例如：一個人住", color: "#7a9e7e", icon: o.jsx(Mc, { size: 16 }) }, { slot: "health", label: "健康", example: "例如：感冒中", color: "#d9735f", icon: o.jsx(QJA, { size: 16 }) }, { slot: "relationship", label: "感情狀態", example: "例如：單身", color: "#b77ba8", icon: o.jsx(RQ, { size: 16 }) }], yHA = 864e5;

function lQ() {
  return typeof Notification > "u" ? "unsupported" : Notification.permission;
}
async function poA(e) {
  return lQ() === "unsupported" || await Notification.requestPermission() !== "granted" ? false : (await moA(), await oA.post("/api/push/subscribe", { endpoint: "local-notification" }), true);
}
const LHA = { ok: "WebGL 折射：取樣 App 擁有的來源", requested: "依設定", "unsupported-backend": "SVG／原生後端這一版還沒有，改用毛玻璃", "no-webgl": "這台裝置不支援 WebGL", shader: "shader 編譯失敗", "context-lost": "WebGL context 遺失，等待恢復", tainted: "來源圖片不能讀取像素（跨來源）", "no-source": "沒有可取樣的背景來源", "reduced-motion": "已開啟減少動態", "reduced-transparency": "已開啟減少透明度", lite: "省電模式", "over-limit": "同時開的玻璃太多" };
class kHA {
  surfaces = /* @__PURE__ */ new Set();
  animators = /* @__PURE__ */ new Set();
  raf = 0;
  frameTimes = [];
  costs = [];
  listening = false;
  onAny = () => this.invalidateAll();
  onVisibility = () => {
    document.hidden || this.invalidateAll();
  };
  listen(A) {
    A === this.listening || typeof window > "u" || (this.listening = A, A ? (document.addEventListener("scroll", this.onAny, { capture: true, passive: true }), window.addEventListener("resize", this.onAny), document.addEventListener("visibilitychange", this.onVisibility)) : (document.removeEventListener("scroll", this.onAny, { capture: true }), window.removeEventListener("resize", this.onAny), document.removeEventListener("visibilitychange", this.onVisibility)));
  }
  add(A) {
    return this.surfaces.add(A), this.listen(true), A.dirty = true, this.request(), () => {
      this.surfaces.delete(A), this.surfaces.size === 0 && this.animators.size === 0 && this.listen(false);
    };
  }
  addAnimator(A) {
    return this.animators.add(A), this.request(), () => {
      this.animators.delete(A);
    };
  }
  invalidate(A) {
    A.dirty = true, this.request();
  }
  invalidateAll() {
    for (const A of this.surfaces) A.dirty = true;
    this.request();
  }
  request() {
    this.raf || typeof requestAnimationFrame > "u" || (this.raf = requestAnimationFrame(this.tick));
  }
  tick = (A) => {
    if (this.raf = 0, document.hidden) return;
    for (const i of [...this.animators]) i(A);
    const t = [...this.surfaces].filter((i) => i.dirty && i.visible);
    if (t.length) {
      const i = performance.now();
      for (const n of t) n.measure();
      for (const n of t) n.dirty = false, n.draw();
      this.costs.push(performance.now() - i), this.costs.length > 240 && this.costs.shift(), this.frameTimes.push(A);
    }
    (this.animators.size || [...this.surfaces].some((i) => i.dirty && i.visible)) && this.request();
  };
  stats(A = performance.now()) {
    this.frameTimes = this.frameTimes.filter((s) => A - s <= 1e3);
    const t = [...this.costs].sort((s, a) => s - a), i = (s) => t.length ? t[Math.min(t.length - 1, Math.floor(s * t.length))] : 0, n = [...this.surfaces];
    return { fps: this.frameTimes.length, p50: i(0.5), p95: i(0.95), surfaces: n.length, visible: n.filter((s) => s.visible).length };
  }
  resetStats() {
    this.costs = [], this.frameTimes = [];
  }
}
const gg = new kHA(), vHA = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`, RHA = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vUv;
uniform sampler2D uScene;
uniform vec2  uCard;        // 卡片尺寸（繪製像素）
uniform float uPad;         // 貼圖四周多取的 padding（繪製像素）
uniform vec4  uRadius;      // 左上、右上、右下、左下（繪製像素）
uniform float uBevel;
uniform float uDistortion;  // 已乘上繪製比例與折射係數
uniform float uMaxDisp;
uniform float uDispersion;
uniform float uBlur;
uniform float uScale;
uniform vec3  uTint;
uniform float uTintOpacity;
uniform float uSaturation;
uniform float uEdge;
uniform float uEdgeWidth;
uniform float uLightAngle;  // y 向上的弧度
uniform float uHighlight;
uniform float uShadow;

const float PI = 3.14159265;

float sdRoundRect(vec2 p, vec2 halfSize, float radius) {
  vec2 q = abs(p) - halfSize + vec2(radius);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
}
float cornerRadius(vec2 p) {
  float r = p.x < 0.0 ? (p.y > 0.0 ? uRadius.x : uRadius.w) : (p.y > 0.0 ? uRadius.y : uRadius.z);
  return min(r, min(uCard.x, uCard.y) * 0.5);
}
float sdf(vec2 p) { return sdRoundRect(p, uCard * 0.5, cornerRadius(p)); }
float angleDelta(float a, float b) { return atan(sin(a - b), cos(a - b)); }
float gaussian(float x) { return exp(-(x * x)); }

vec3 sampleScene(vec2 uv) {
  if (uBlur <= 0.001) return texture2D(uScene, uv).rgb;
  vec2 r = vec2(uBlur * uScale) / (uCard + vec2(2.0 * uPad));
  vec3 s = texture2D(uScene, uv).rgb * 2.0;
  s += texture2D(uScene, uv + vec2(-r.x, -r.y)).rgb;
  s += texture2D(uScene, uv + vec2( r.x, -r.y)).rgb;
  s += texture2D(uScene, uv + vec2(-r.x,  r.y)).rgb;
  s += texture2D(uScene, uv + vec2( r.x,  r.y)).rgb;
  return s / 6.0;
}

void main() {
  vec2 px = vUv * uCard;
  vec2 p = px - uCard * 0.5;
  float d = sdf(p);
  float aa = max(1.0, 0.5 * uScale);
  float mask = 1.0 - smoothstep(-aa, aa, d);
  if (mask <= 0.001) { gl_FragColor = vec4(0.0); return; }

  float e = 1.0;
  vec2 g = vec2(sdf(p + vec2(e, 0.0)) - sdf(p - vec2(e, 0.0)), sdf(p + vec2(0.0, e)) - sdf(p - vec2(0.0, e)));
  float gLen = length(g);
  vec2 normal = gLen > 1e-4 ? g / gLen : vec2(0.0);

  float depth = max(-d, 0.0);
  float bevel = max(min(uBevel * uScale, min(uCard.x, uCard.y) * 0.5), 1.0);
  float prof = 1.0 - smoothstep(0.0, bevel, depth);
  prof = prof * prof * (0.6 + 0.4 * prof);
  float amount = min(uDistortion * prof, uMaxDisp);
  vec2 padded = uCard + vec2(2.0 * uPad);
  vec2 uv = (px + vec2(uPad)) / padded;
  vec2 off = normal * amount / padded;

  vec3 color;
  if (uDispersion > 0.001) {
    float k = uDispersion * 0.03;
    color.r = sampleScene(uv + off * (1.0 + k)).r;
    color.g = sampleScene(uv + off).g;
    color.b = sampleScene(uv + off * (1.0 - k)).b;
  } else {
    color = sampleScene(uv + off);
  }

  float lum = dot(color, vec3(0.299, 0.587, 0.114));
  color = mix(vec3(lum), color, uSaturation);
  color = mix(color, uTint, uTintOpacity);

  float ang = atan(p.y, p.x);
  float ul = gaussian(angleDelta(ang, uLightAngle) / 0.60);
  float lr = gaussian(angleDelta(ang, uLightAngle + PI) / 0.62);
  float rim = gaussian((d + 3.0 * uScale) / (3.0 * uScale));
  color *= 1.0 - uShadow * rim * (0.35 + 0.65 * lr);
  float hairline = gaussian((d + 0.55 * uScale) / (uEdgeWidth * uScale));
  float glint = hairline * (ul * 0.66 + lr * 0.48) * uEdge * uHighlight;
  color = mix(color, vec3(1.0), clamp(glint, 0.0, 0.76));

  gl_FragColor = vec4(color * mask, mask);
}
`, FHA = ["uScene", "uCard", "uPad", "uRadius", "uBevel", "uDistortion", "uMaxDisp", "uDispersion", "uBlur", "uScale", "uTint", "uTintOpacity", "uSaturation", "uEdge", "uEdgeWidth", "uLightAngle", "uHighlight", "uShadow"];
function woA(e) {
  let A = e.replace("#", "");
  A.length === 3 && (A = A.replace(/./g, (i) => i + i));
  const t = parseInt(A, 16);
  return Number.isFinite(t) ? [(t >> 16 & 255) / 255, (t >> 8 & 255) / 255, (t & 255) / 255] : [1, 1, 1];
}
const UHA = 4;
const rV = [{ value: "follow", label: "跟著我的說法" }, { value: "neutral", label: "中性" }, { value: "taiwan", label: "台灣用語" }], JHA = "1126-0109-dd0c615e", aR = () => window.__yuwenLocal;
const THA = () => {
};
async function ywTestProvider(config) {
  const controller = new AbortController();
  let timer;
  try {
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error("timeout"));
      }, 45000);
    });
    const result = await Promise.race([fh("POST", "/api/providers/test", config, controller.signal), timeout]);
    if (typeof result?.ok !== "boolean" || (result.ok && (!Array.isArray(result.models) || !Number.isFinite(result.latencyMs)))) {
      return { ok: false, models: [], error: { code: "invalid_response", hint: "模型測試回應格式不完整，請確認服務端點。" } };
    }
    return result;
  } catch {
    const error = controller.signal.aborted
      ? { code: "test_timeout", hint: "模型測試逾時，請稍後重試。" }
      : { code: "test_unavailable", hint: "未取得模型測試結果，請檢查連線後重試。" };
    return { ok: false, models: [], error };
  } finally {
    clearTimeout(timer);
  }
}
function Rb({ r: e }) {
  return e === "…" ? o.jsx("p", { className: "small muted", style: { marginTop: 10 }, children: "測試中…" }) : e.ok ? o.jsxs("div", { className: "ok-box", style: { marginTop: 10 }, children: [o.jsx($Y, { size: 15, style: { verticalAlign: -3 } }), " 連線成功（", (e.latencyMs / 1e3).toFixed(1), " 秒）", e.reply ? `：「${e.reply.slice(0, 40)}」` : "", e.models.length > 0 && o.jsxs("div", { className: "small", style: { color: "var(--ink-2)", marginTop: 4 }, children: ["可用模型 ", e.models.length, " 個"] })] }) : o.jsxs("div", { className: "err-box", style: { marginTop: 10 }, children: [o.jsx(AJA, { size: 15, style: { verticalAlign: -3 } }), " 連線失敗 ", o.jsx("span", { className: "mono", children: e.error?.code }), o.jsx("div", { className: "hint", children: e.error?.hint }), o.jsx("div", { className: "mono", style: { color: "var(--ink-3)", marginTop: 4 }, children: e.error?.message })] });
}
const A_A = 800, e_A = 300, lV = ["living", "bedroom", "kitchen", "balcony"];
function MoA(e) {
  return { cols: e.grid.cols, rows: e.grid.rows, maxPerRoom: e.grid.maxPerRoom, width: e.roomSize.width, depth: e.roomSize.depth };
}
function Fb(e) {
  return { cw: e.width / e.cols, cd: e.depth / e.rows };
}
function LoA(e) {
  return { cols: e.cols, rows: e.rows, maxPerRoom: e.maxPerRoom, sizeMax: [e.cols, e.rows], bigAt: [e.cols + 1, e.rows + 1] };
}
function ry(e, A) {
  return HyA(e, { width: A.width, depth: A.depth }, A);
}
function t_A(e, A, t) {
  return _J(e, A, { width: t.width, depth: t.depth }, t);
}
function i_A(e, A, t) {
  const i = (Math.round(e.rot) % 360 + 360) % 360, n = Math.round(i / 90) % 4, [s, a] = TC(A, n), { cw: r, cd: g } = Fb(t);
  return { gx: Math.round((e.x + t.width / 2) / r - s / 2), gy: Math.round((e.z + t.depth / 2) / g - a / 2), rot: n };
}
function IV(e, A, t) {
  const [i, n] = TC(e, A), { cw: s, cd: a } = Fb(t);
  return [i * s, n * a];
}
function cV(e, A, t, i) {
  return Vm(e, A, LoA(t), i);
}
function QG(e, A, t, i) {
  return HJ(e, A, LoA(t), i);
}
function n_A(e, A, t, i) {
  const n = ((e.rot + A) % 4 + 4) % 4, s = i && i.size[0] === e.size[0] && i.size[1] === e.size[1] ? i : e;
  if (i && s === i && n === i.rot) return { gx: i.gx, gy: i.gy, rot: n };
  const [a, r] = TC(s.size, s.rot), [g, I] = TC(s.size, n), C = (E) => Math.abs(E - Math.round(E)) > 1e-9 ? n % 2 ? Math.floor(E) : Math.ceil(E) : Math.round(E), B = C(s.gx + a / 2 - g / 2), c = C(s.gy + r / 2 - I / 2);
  return { gx: Math.min(Math.max(0, B), Math.max(0, t.cols - g)), gy: Math.min(Math.max(0, c), Math.max(0, t.rows - I)), rot: n };
}
function NoA(e, A) {
  return t_A({ x: e.at[0], z: e.at[1], rot: e.at[2] }, e.cells, A);
}
function s_A(e, A = () => true) {
  return Array.isArray(e.storage) ? e.storage.map((t) => t.key).filter((t) => !e.catalog[t]?.placedIn && A(t)) : Object.entries(e.catalog).filter(([t, i]) => !i.placedIn && !i.base && A(t)).sort((t, i) => t[1].name.localeCompare(i[1].name, "zh-Hant")).map(([t]) => t);
}
function koA(e) {
  return !!e?.big && !e.placedIn && e.gift?.source !== "ta";
}
function Xh(e, A) {
  return e.rooms.find((t) => t.id === A)?.furniture ?? [];
}
function ag(e, A = {}) {
  switch (e) {
    case "out_of_bounds":
      return "放不下：超出房間了";
    case "overlap": {
      const t = A.with ? A.nameOf?.(A.with) ?? null : null;
      return t ? `會撞到${t}，換個位置看看` : "會撞到別的家具，換個位置看看";
    }
    case "room_full":
      return A.max ? `這個房間已經放滿了（最多 ${A.max} 件）` : "這個房間已經放滿了";
    case "base_item":
      return "這是基本家具，一直都在家裡，不能收起來；可以搬到別的房間。";
    case "not_placed":
      return "這件家具已經不在家裡了";
    case "unknown_item":
      return "找不到這件家具";
    case "unknown_room":
      return "沒有這個房間";
    default:
      return A.fallback ?? "沒有放成功，已經放回原位";
  }
}
const a_A = { set: (e, A) => setTimeout(e, A), clear: (e) => clearTimeout(e) };
class o_A {
  queue = /* @__PURE__ */ new Map();
  inflight = /* @__PURE__ */ new Map();
  waiting = [];
  timer = null;
  running = Promise.resolve();
  delay;
  send;
  timers;
  constructor(A, t, i = a_A) {
    this.delay = A, this.send = t, this.timers = i;
  }
  push(A, t) {
    this.queue.set(A, t), this.timer !== null && this.timers.clear(this.timer), this.timer = this.timers.set(() => {
      this.timer = null, this.flush();
    }, this.delay);
  }
  busy(A) {
    return this.queue.has(A) || (this.inflight.get(A) ?? 0) > 0;
  }
  busyKeys() {
    return /* @__PURE__ */ new Set([...this.queue.keys(), ...[...this.inflight].filter(([, A]) => A > 0).map(([A]) => A)]);
  }
  release(A) {
    const t = (this.inflight.get(A) ?? 0) - 1;
    t > 0 ? this.inflight.set(A, t) : this.inflight.delete(A);
  }
  drop(A) {
    this.queue.delete(A);
    let t = null;
    for (const i of this.waiting) i.key !== A || i.cancelled || (i.sending ? t = i.sending : (i.cancelled = true, this.release(A)));
    return this.waiting = this.waiting.filter((i) => !i.cancelled), t ?? Promise.resolve();
  }
  flush() {
    this.timer !== null && (this.timers.clear(this.timer), this.timer = null);
    const A = [...this.queue.entries()].map(([t, i]) => ({ key: t, value: i, cancelled: false, sending: null }));
    this.queue.clear();
    for (const t of A) this.inflight.set(t.key, (this.inflight.get(t.key) ?? 0) + 1), this.waiting.push(t);
    return this.running = this.running.then(async () => {
      for (const t of A) t.cancelled || (t.sending = Promise.resolve().then(() => this.send(t.key, t.value)).then(() => {
      }, () => {
      }), await t.sending, this.waiting = this.waiting.filter((i) => i !== t), this.release(t.key));
    }), this.running;
  }
  dispose() {
    this.timer !== null && this.timers.clear(this.timer), this.timer = null;
  }
}
function YoA(e, A, t, i) {
  const n = e?.houseStatus ?? (e?.pendingOpinion?.key === A ? "pending" : "placed");
  return n === "pending" ? { kind: "pending", title: `${t}比較大，先聽聽${i}的想法`, body: `還沒有放進去，回應${i}的看法之後才會放好。` } : n === "no_room" ? { kind: "no_room", title: `${t}沒有放進去`, body: "客廳已經放不下了，先收起一些家具，或在家裡放到別的房間。" } : { kind: "placed", title: `${t}放好了`, body: `${i}看到了，去聊天看看 TA 怎麼說` };
}
const fV = (e) => String(e).padStart(2, "0"), hG = (e) => `${e.getFullYear()}-${fV(e.getMonth() + 1)}-${fV(e.getDate())}`, __A = 60;

const Gb = (e) => ({ characterId: e, title: "", content: "", keywords: [], exclude: [], regex: false, prob: 100, group: "", sticky: 0, cooldown: 0, enabled: true }), P_A = [{ icon: "place", label: "加一個地點的範例", make: (e) => ({ ...Gb(e), title: "老地方", content: "你們常去的那間店：巷口的咖啡店，習慣坐靠窗第二桌。TA 通常點熱拿鐵，會幫你多要一包糖。", keywords: ["老地方", "咖啡店"] }) }, { icon: "person", label: "加一個人物的範例", make: (e) => ({ ...Gb(e), title: "阿哲", content: "TA 的大學室友，現在在同一間公司。嘴很賤但很講義氣，常拿 TA 開玩笑；你們三個一起吃過幾次飯。", keywords: ["阿哲", "室友"] }) }];
const yV = { schedule: o.jsx(XY, { size: 26 }), memo: o.jsx(oT, { size: 26 }), search: o.jsx(Yl, { size: 26 }), music: o.jsx(sT, { size: 26 }), diary: o.jsx(BM, { size: 26 }), chatlog: o.jsx(oaA, { size: 26 }), photos: o.jsx(fJA, { size: 26 }), track: o.jsx(SJA, { size: 26 }), wallet: o.jsx(Ep, { size: 26 }) }, AWA = ["dawn", "dusk", "ocean", "sunset", "sea", "mint", "peach", "night", "lilac", "sand", "rose"], DV = (e) => `pg-${AWA.includes(e) ? e : "default"}`, eWA = (e) => new Date(e).toLocaleTimeString("zh-TW", { hour: "2-digit", minute: "2-digit", hour12: false });
const rR = [{ key: "ta", label: "捏 TA" }, { key: "me", label: "介紹我自己" }, { key: "rel", label: "選關係" }];
function gR(e) {
  const A = e?.data.growth?.startRelation;
  if (A) return A;
  const t = e?.data.relation ?? "";
  return /前任|前男友|前女友|分手/.test(t) ? "ex" : /契約|協議結婚|假結婚/.test(t) ? "contract" : /青梅竹馬|從小|一起長大/.test(t) ? "childhood" : /同事|同學|鄰居|學長|學姊|學姐|學弟|學妹|室友|常客|認識/.test(t) ? "acquaintance" : "stranger";
}
function bV(e) {
  location.hash = `#${e}`;
}

function HoA(e) {
  try {
    e ? localStorage.setItem(fG, e) : localStorage.removeItem(fG);
  } catch {
  }
}
async function lR() {
  await _A.saveUser({ onboarded: true }), HoA(null);
}
function IR({ step: e, skipRel: A }) {
  const t = rR.findIndex((i) => i.key === e);
  return o.jsx("ol", { className: "ob-steps", "aria-label": `第 ${t + 1} 步，共 ${rR.length} 步`, children: rR.map((i, n) => o.jsxs("li", { className: `${n === t ? "now" : n < t ? "done" : ""}${i.key === "rel" && A ? " skip" : ""}`, "aria-current": n === t ? "step" : void 0, children: [o.jsx("b", { children: n + 1 }), i.label] }, i.key)) });
}
function lWA() {
  const e = Lt((DA) => DA.boot), A = e?.user, [t, i] = M.useState(() => {
    const DA = OoA();
    return DA ? (bV(DA), _A.get().boot?.providersConfigured ? "notify" : "ai") : "ta";
  }), [n, s] = M.useState(false), [a, r] = M.useState(""), [g, I] = M.useState(""), [C, B] = M.useState(null), [c, E] = M.useState(null), [d, f] = M.useState(!!A?.adult), [m, p] = M.useState(A?.name ?? ""), [y, S] = M.useState(A?.nickname ?? ""), [b, L] = M.useState(A?.sleepStart || "23:30"), [x, J] = M.useState(A?.sleepEnd || "08:00"), [R, Y] = M.useState(A?.occupation ?? ""), [O, P] = M.useState(A?.personality ?? ""), [z, q] = M.useState(A?.about ?? ""), [H, W] = M.useState(A?.meetStory ?? ""), [_, nA] = M.useState(""), [rA, CA] = M.useState("stranger"), [BA, hA] = M.useState(false), mA = (e?.characters ?? []).filter((DA) => DA.kind === "official"), IA = c === "draft" && !!C, V = e?.llm.provider === "mock", EA = gR(C), cA = (DA) => {
    r(""), i(DA);
  }, aA = (DA) => B((FA) => FA && { ...FA, data: { ...FA.data, ...DA } }), dA = async () => {
    if (!n) {
      s(true), r("");
      try {
        const DA = await oA.post("/api/characters/generate", { prompt: g.trim() });
        if (!DA.data || Object.keys(DA.data).length === 0) throw new Error("AI 這次沒有產生可用的內容，請再試一次。");
        const FA = { name: DA.name?.trim() ?? "", data: DA.data };
        B(FA), E("draft"), CA(gR(FA)), hA(false);
      } catch (DA) {
        r(DA.message || "生成失敗，請再試一次");
      }
      s(false);
    }
  }, xA = async (DA) => {
    if (!n) {
      if (!d) return r("請先勾選「我已滿 18 歲」才能繼續。");
      if (!DA) {
        if (!c) return r("先用一句話生成一個 TA、選一位官方角色，或按「先跳過」。");
        if (IA) {
          if (!C.name.trim()) return r("請幫 TA 取個名字。");
          const FA = _E({ age: C.data.age, relation: C.data.relation, growth: C.data.growth, kind: "custom" });
          if (FA) return r(FA);
        }
      }
      s(true);
      try {
        await _A.saveUser({ adult: true }), DA && E(null), cA("me");
      } catch (FA) {
        r(FA.message);
      }
      s(false);
    }
  }, te = async () => {
    if (!n) {
      s(true), r("");
      try {
        const DA = IA ? `（聊天對象：${C.name}${C.data.relation ? `，${C.data.relation}` : ""}）` : "", FA = await oA.post("/api/user/generate", { prompt: `${_.trim()}${DA}`, ...c && c !== "draft" ? { characterId: c } : {} });
        if (!FA.occupation && !FA.personality && !FA.about && !FA.meetStory) throw new Error("AI 這次沒有產生可用的內容，請再試一次。");
        FA.occupation && Y(FA.occupation), FA.personality && P(FA.personality), FA.about && q(FA.about), FA.meetStory && W(FA.meetStory);
      } catch (DA) {
        r(DA.message || "生成失敗，請再試一次");
      }
      s(false);
    }
  }, vA = async () => {
    let DA = "/";
    if (IA) {
      const FA = await oA.post("/api/characters", { name: C.name.trim(), kind: "custom", avatar: null, data: { ...C.data, growth: { ...C.data.growth, enabled: true, startRelation: rA } } });
      await _A.refreshLists().catch(() => {
      }), FA.conversationId && (DA = `/chat/${FA.conversationId}`);
    } else if (c) {
      const FA = _A.get().boot?.conversations?.find((ne) => ne.type === "direct" && ne.members[0] === c);
      DA = FA ? `/chat/${FA.id}` : `/character/${c}`;
    }
    HoA(DA), bV(DA), cA(_A.get().boot?.providersConfigured ? "notify" : "ai");
  }, Ae = async () => {
    if (!n) {
      s(true), r("");
      try {
        await _A.saveUser({ name: m.trim(), nickname: y.trim(), sleepStart: b, sleepEnd: x, occupation: R.trim(), personality: O.trim(), about: z.trim(), meetStory: H.trim() }), IA ? (BA || CA(gR(C)), cA("rel")) : await vA();
      } catch (DA) {
        r(DA.message);
      }
      s(false);
    }
  }, Fe = async () => {
    if (!n) {
      s(true), r("");
      try {
        await vA();
      } catch (DA) {
        r(DA.message || "建立失敗，請再試一次");
      }
      s(false);
    }
  }, VA = a && o.jsx("div", { className: "ve-err", role: "alert", children: a });
  return t === "ai" ? o.jsxs("div", { className: "welcome", children: [o.jsx("div", { className: "logo", children: "餘溫" }), o.jsx("p", { className: "slogan", children: "讓 TA 真的懂你：接上一個 AI。" }), o.jsxs("p", { style: { color: "var(--ink-2)", lineHeight: 1.8 }, children: ["跟著引導走：選一家 AI → 照著步驟申請金鑰 → 貼上 → 自動幫你測通不通。完全沒經驗也不怕，大約十分鐘。", o.jsx("br", {}), o.jsxs("span", { className: "small muted", children: ["金鑰只存在這個瀏覽器裡。", "也可以先用離線示範模式逛逛，之後在「我的 › AI 與語音」設定。"] })] }), o.jsx("button", { className: "btn primary block", style: { marginTop: 20 }, onClick: async () => {
    await lR(), location.assign("#/me/ai/new");
  }, children: "現在設定（推薦）" }), o.jsx("button", { className: "btn ghost block", style: { marginTop: 8 }, onClick: () => cA("notify"), children: "先用離線示範看看" })] }) : t === "notify" ? o.jsxs("div", { className: "welcome", children: [o.jsx("div", { className: "logo", children: "餘溫" }), o.jsx("p", { className: "slogan", children: "最後一步：讓 TA 們找得到你。" }), o.jsxs("p", { style: { color: "var(--ink-2)", lineHeight: 1.8 }, children: ["開啟通知後，只要這個頁面還開著（切到別的分頁也行），TA 主動傳訊息、打電話叫你起床時就會跳通知。關掉頁面時 TA 找不到你，下次打開會補上。", lQ() === "unsupported" && o.jsxs(o.Fragment, { children: [o.jsx("br", {}), o.jsx("span", { className: "small muted", children: "iPhone 需要先用 Safari「分享 › 加入主畫面」，從主畫面打開後才能開啟通知。" })] })] }), o.jsx("button", { className: "btn primary block", style: { marginTop: 20 }, onClick: async () => {
    const DA = _A.get().boot;
    DA?.vapidPublicKey && lQ() === "default" && await poA(DA.vapidPublicKey).catch(() => false), await lR();
  }, children: "開啟通知" }), o.jsx("button", { className: "btn ghost block", style: { marginTop: 8 }, onClick: () => {
    lR();
  }, children: "之後再說" })] }) : t === "me" ? o.jsx("div", { className: "ob-scroll", children: o.jsxs("div", { className: "welcome ob", children: [o.jsx(IR, { step: "me", skipRel: !IA }), o.jsx("h1", { className: "ob-h", children: "介紹我自己" }), o.jsx("p", { className: "ob-sub", children: "TA 們會照這些認識你。都可以之後在「我的」再改，不想填的留空就好。" }), o.jsxs("div", { className: "ob-ai", children: [o.jsx("input", { className: "input", value: _, maxLength: 200, "aria-label": "用一句話介紹自己", placeholder: "一句話介紹自己，例：在台北當設計師，愛貓", onChange: (DA) => nA(DA.target.value) }), o.jsxs("button", { type: "button", className: "btn", onClick: te, disabled: n, children: [o.jsx(Jn, { size: 14, "aria-hidden": "true" }), " ", n ? "填寫中…" : "AI 幫我填"] })] }), V && o.jsx("p", { className: "ve-note", children: "目前是離線示範模式，AI 幫你填的會是一組固定範例。" }), o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "你的名字" }), o.jsx("input", { className: "input", value: m, onChange: (DA) => p(DA.target.value), placeholder: "TA 們會知道你是誰" })] }), o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "希望被怎麼叫" }), o.jsx("input", { className: "input", value: y, onChange: (DA) => S(DA.target.value), placeholder: "小名、暱稱" })] }), o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "職業" }), o.jsx("input", { className: "input", value: R, maxLength: 60, onChange: (DA) => Y(DA.target.value), placeholder: "例：設計師、大學生" })] }), o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "個性" }), o.jsx("input", { className: "input", value: O, maxLength: 200, onChange: (DA) => P(DA.target.value), placeholder: "例：慢熟，熟了之後話很多" })] }), o.jsxs("label", { className: "field", children: [o.jsx("span", { children: "關於我" }), o.jsx("textarea", { className: "textarea", style: { minHeight: 64 }, value: z, onChange: (DA) => q(DA.target.value), placeholder: "興趣、近況，想讓 TA 知道的事" })] }), o.jsxs("label", { className: "field", children: [o.jsxs("span", { children: ["我們怎麼認識的", o.jsx("em", { children: IA ? `你和${C.name}` : "選填" })] }), o.jsx("textarea", { className: "textarea", style: { minHeight: 64 }, value: H, onChange: (DA) => W(DA.target.value), placeholder: "例：常去 TA 的店買咖啡，聊著聊著就熟了" })] }), o.jsxs("div", { className: "row", children: [o.jsxs("label", { className: "field grow", children: [o.jsx("span", { children: "通常幾點睡" }), o.jsx("input", { className: "input", type: "time", value: b, onChange: (DA) => L(DA.target.value) })] }), o.jsxs("label", { className: "field grow", children: [o.jsx("span", { children: "通常幾點起" }), o.jsx("input", { className: "input", type: "time", value: x, onChange: (DA) => J(DA.target.value) })] })] }), o.jsx("p", { className: "small muted", style: { marginTop: -4 }, children: "睡覺時段 TA 們不會打擾你（除非你請 TA 叫你起床）。聊幾天之後，TA 們會自己學會你的作息。" }), VA, o.jsxs("div", { className: "ob-nav", children: [o.jsxs("button", { type: "button", className: "btn", onClick: () => cA("ta"), disabled: n, children: [o.jsx(pr, { size: 16, "aria-hidden": "true" }), " 上一步"] }), o.jsx("button", { type: "button", className: "btn primary", onClick: Ae, disabled: n, children: n ? "請稍候…" : IA ? "下一步" : "完成" })] })] }) }) : t === "rel" && C ? o.jsx("div", { className: "ob-scroll", children: o.jsxs("div", { className: "welcome ob", children: [o.jsx(IR, { step: "rel", skipRel: false }), o.jsxs("h1", { className: "ob-h", children: ["你和", C.name, "，從哪裡開始？"] }), o.jsx("p", { className: "ob-sub", children: "這決定你們一開始有多熟。之後關係會隨著相處慢慢往前走；想要一開始就全部開放，可以在角色設定裡關掉養成模式。" }), o.jsx("div", { role: "radiogroup", "aria-label": "初始關係", children: ZaA.map((DA) => o.jsxs("button", { type: "button", role: "radio", "aria-checked": rA === DA.value, className: `ob-pick${rA === DA.value ? " on" : ""}`, onClick: () => {
    CA(DA.value), hA(true);
  }, children: [o.jsx("span", { className: "ob-radio", "aria-hidden": "true" }), o.jsxs("span", { className: "grow", children: [o.jsxs("span", { className: "ob-pick-t", children: [DA.label, " ", DA.value === EA && o.jsx("span", { className: "tag", children: "建議" })] }), o.jsx("span", { className: "ob-pick-d", children: DA.hint })] })] }, DA.value)) }), o.jsxs("p", { className: "ve-note tight", children: ["「建議」是依 TA 的人設推的", C.data.relation ? `（${C.data.relation}）` : "", "，可以自己改。"] }), VA, o.jsxs("div", { className: "ob-nav", children: [o.jsxs("button", { type: "button", className: "btn", onClick: () => cA("me"), disabled: n, children: [o.jsx(pr, { size: 16, "aria-hidden": "true" }), " 上一步"] }), o.jsx("button", { type: "button", className: "btn primary", onClick: Fe, disabled: n, children: n ? "建立中…" : `建立${C.name}，開始聊天` })] })] }) }) : o.jsx("div", { className: "ob-scroll", children: o.jsxs("div", { className: "welcome ob", children: [o.jsx("div", { className: "logo", children: "餘溫" }), o.jsx("p", { className: "slogan", children: "有些人離開了，溫度還在。" }), o.jsx(IR, { step: "ta", skipRel: false }), o.jsx("h1", { className: "ob-h", children: "捏一個 TA" }), o.jsx("p", { className: "ob-sub", children: "用一句話說說你想要誰陪你，AI 會幫你把人設補完，之後隨時可以改。" }), o.jsxs("div", { className: "ob-ai", children: [o.jsx("input", { className: "input", value: g, maxLength: 500, "aria-label": "用一句話描述 TA", placeholder: "例：嘴硬心軟的書店店長", onChange: (DA) => I(DA.target.value), onKeyDown: (DA) => {
    DA.key === "Enter" && !DA.nativeEvent.isComposing && (DA.preventDefault(), dA());
  } }), o.jsxs("button", { type: "button", className: "btn primary", onClick: dA, disabled: n, children: [o.jsx(Jn, { size: 14, "aria-hidden": "true" }), " ", n ? "生成中…" : C ? "重新生成" : "AI 幫我填"] })] }), V && o.jsx("p", { className: "ve-note", children: "目前是離線示範模式，會回一組固定範例；接上自己的 AI 之後才會照你寫的生成。" }), C && o.jsxs("div", { className: `ob-preview${c === "draft" ? " on" : ""}`, children: [o.jsxs("div", { className: "row", style: { gap: 12, marginBottom: 12 }, children: [o.jsx(go, { name: C.name || "?", size: 48 }), o.jsxs("label", { className: "field grow", style: { marginBottom: 0 }, children: [o.jsx("span", { children: "名字" }), o.jsx("input", { className: "input", value: C.name, maxLength: 40, onChange: (DA) => B({ ...C, name: DA.target.value }) })] })] }), o.jsxs("div", { className: "row", style: { gap: 10, alignItems: "flex-start" }, children: [o.jsxs("label", { className: "field grow", style: { marginBottom: 0 }, children: [o.jsx("span", { children: "你們的關係" }), o.jsx("input", { className: "input", value: C.data.relation ?? "", onChange: (DA) => aA({ relation: DA.target.value }) })] }), o.jsxs("label", { className: "field", style: { marginBottom: 0, width: 84, flexShrink: 0 }, children: [o.jsx("span", { children: "年齡" }), o.jsx("input", { className: "input", value: C.data.age ?? "", onChange: (DA) => aA({ age: DA.target.value }) })] })] }), (!!C.data.tags?.core?.length || !!C.data.tags?.contrast) && o.jsxs("div", { className: "ob-p-tags", children: [(C.data.tags?.core ?? []).map((DA) => o.jsx("span", { className: "tag", children: DA }, DA)), C.data.tags?.contrast && o.jsxs("span", { className: "small muted", children: ["反差：", C.data.tags.contrast] })] }), C.data.persona && o.jsx("p", { className: "ob-p-text", children: C.data.persona }), C.data.opening && o.jsx("p", { className: "ob-p-open", children: C.data.opening }), c !== "draft" && o.jsx("div", { className: "ob-p-actions", children: o.jsx("button", { type: "button", className: "btn sm", onClick: () => E("draft"), children: "就選 TA" }) })] }), mA.length > 0 && o.jsxs(o.Fragment, { children: [o.jsx("div", { className: "ob-or", children: "或是先認識一位官方角色" }), o.jsx("div", { role: "radiogroup", "aria-label": "官方角色", children: mA.map((DA) => o.jsxs("button", { type: "button", role: "radio", "aria-checked": c === DA.id, className: `ob-pick${c === DA.id ? " on" : ""}`, onClick: () => E(c === DA.id ? null : DA.id), children: [o.jsx(go, { src: DA.avatar, name: DA.name, size: 40 }), o.jsxs("span", { className: "grow", children: [o.jsx("span", { className: "ob-pick-t", children: DA.name }), DA.data.tagline && o.jsx("span", { className: "ob-pick-d", children: DA.data.tagline })] }), o.jsx("span", { className: "ob-radio", "aria-hidden": "true" })] }, DA.id)) })] }), o.jsxs("label", { className: "ob-adult", children: [o.jsx("input", { type: "checkbox", checked: d, onChange: (DA) => f(DA.target.checked) }), o.jsxs("span", { children: ["我已滿 18 歲。", o.jsx("span", { className: "muted", children: "這裡的角色可能發展出戀愛關係，未成年請不要使用。" })] })] }), VA, o.jsx("div", { className: "ob-nav", children: o.jsx("button", { type: "button", className: "btn primary", onClick: () => xA(false), disabled: n || !d || !c, children: "下一步" }) }), o.jsx("button", { type: "button", className: "btn ghost block", style: { marginTop: 8 }, onClick: () => xA(true), disabled: n || !d, children: "先跳過，之後再建立角色" })] }) });
}
function IWA() {
  const [e, A] = M.useState(""), [t, i] = M.useState("");
  return o.jsxs("div", { className: "welcome", children: [o.jsx("div", { className: "logo", children: "餘溫" }), o.jsx("p", { className: "slogan", children: "請輸入密碼" }), o.jsxs("form", { onSubmit: async (n) => {
    n.preventDefault();
    try {
      await oA.post("/api/login", { password: e }), await _A.load();
    } catch (s) {
      i(s.message);
    }
  }, children: [o.jsx("input", { className: "input", type: "password", autoFocus: true, value: e, onChange: (n) => A(n.target.value) }), t && o.jsx("p", { className: "small", style: { color: "var(--danger)" }, children: t }), o.jsx("button", { className: "btn primary block", style: { marginTop: 14 }, children: "進入" })] })] });
}
const dWA = (e) => new Date(e).toLocaleDateString("zh-TW");
function MWA() {
  return o.jsx(o.Fragment, {});
}
function LWA() {
  return o.jsx(o.Fragment, {});
}
function NWA() {
  return o.jsx(o.Fragment, {});
}
function kWA() {
  return null;
}
const vWA = [{ token: "glass.distortion", field: "distortionPx", label: "位移", range: ng.distortionPx, step: 0.5, unit: "px" }, { token: "glass.dispersion", field: "dispersionPx", label: "色散", range: ng.dispersionPx, step: 0.1, unit: "px" }, { token: "glass.blur", field: "blurPx", label: "模糊", range: ng.blurPx, step: 0.5, unit: "px" }, { token: "glass.bevel", field: "bevelPx", label: "倒角", range: ng.bevelPx, step: 1, unit: "px" }, { token: "glass.thickness", field: "thicknessPx", label: "厚度", range: ng.thicknessPx, step: 1, unit: "px" }, { token: "glass.ior", field: "ior", label: "折射率", range: ng.ior, step: 0.01, unit: "" }, { token: "glass.radius", field: "radius", label: "圓角", range: [0, Math.min(48, toA)], step: 1, unit: "px" }, { token: "glass.tintOpacity", field: "tintOpacity", label: "染色", range: ng.tintOpacity, step: 0.01, unit: "" }, { token: "glass.saturation", field: "saturation", label: "飽和", range: ng.saturation, step: 0.01, unit: "" }, { token: "glass.edge", field: "edgeStrength", label: "邊光", range: ng.edgeStrength, step: 0.05, unit: "" }], RWA = [{ value: "auto", label: "自動" }, { value: "webgl", label: "WebGL" }, { value: "css", label: "CSS" }, { value: "solid", label: "純色" }], FWA = [{ value: "scene", label: "場景" }, { value: "backdrop", label: "App 背景" }, { value: "wallpaper", label: "桌布" }], _oA = "yw.glasslab.source";
const jWA = /* @__PURE__ */ new Set(["/", "/feed", "/feed/explore", "/feed/clubs", "/feed/messages", "/feed/notes", "/feed/saved", "/feed/me", "/feed/settings", "/life", "/city", "/me"]), JWA = /^\/(chat|call)\//;

function pG(e, read) {
  return M.useSyncExternalStore((A) => {
    const t = new MutationObserver(A);
    return t.observe(document.documentElement, { attributes: true, attributeFilter: [e] }), () => t.disconnect();
  }, read || (() => document.documentElement.getAttribute(e) ?? void 0));
}
function backdropPaused() {
  return document.hidden || window.WarmthFluid?.policy?.motion === false ||
    window.WarmthFluid?.policy?.light === true;
}
function observeBackdrop(change) {
  const release = observeGraphics(change);
  document.addEventListener("visibilitychange", change);
  return () => {
    document.removeEventListener("visibilitychange", change);
    release();
  };
}
function WoA({ paused: e0 }) {
  const hidden = M.useSyncExternalStore(observeBackdrop, backdropPaused);
  const classic = (pG("class") || "").split(/\s+/).includes("wos-legacy");
  M.useEffect(() => {
    if (!classic) return;
    // Use the same short, rate-limited probe as the WOS navigator.
    const sample = () => window.WarmthFluid?.sample?.();
    window.addEventListener("hashchange", sample);
    sample();
    return () => window.removeEventListener("hashchange", sample);
  }, [classic]);
  const paused = hidden || !classic || e0;
  const fx = pG("data-fx") === "lite" ? "lite" : "full";
  const ui = Eu(pG("data-ui"));
  return ui === "cyber" ? o.jsx(E1A, { fx, paused }) : o.jsx(h1A, { ui, fx, paused });
}

const ywClassicCharacters = ywViewGroup("./os/classic/characters.mjs", () => ({A5A, CS, Ci, Ct, DJA, Db, EM, Ft, Gb, H8, Hi, HjA, IT, IaA, Jn, KC, KaA, Lt, M, Mb, O8, OD, Ol, Ot, P_A, RQ, Sc, Sr, Tl, To, Vl, Vs, WC, Xi, Yl, Za, ZaA, Ze, Zo, _A, _E, __A, _aA, _w, a5A, ai, bb, c7, dJA, dM, e5A, fM, fs, gT, go, hG, i5A, iJ, kQ, kb, ks, l5A, m3, maA, mh, nJ, nT, o, oA, pJA, pV, rn, s5A, so, uS, vQ, vaA, yb, ywReviewCharacter, ywSessionOwner}));
const _8 = ywClassicCharacters("_8");
const c5A = ywClassicCharacters("c5A");
const C5A = ywClassicCharacters("C5A");
const B5A = ywClassicCharacters("B5A");
const Z_A = ywClassicCharacters("Z_A");
const V_A = ywClassicCharacters("V_A");
const X_A = ywClassicCharacters("X_A");
const ywClassicDaily = ywViewGroup("./os/classic/daily.mjs", () => ({$jA, BaA, CT, Ct, Jn, Lt, M, Mc, Mr, NQ, Nb, Ot, Qr, Sc, Vs, WC, Xi, XjA, _A, aaA, ai, cJA, dWA, fs, i1, ks, o, oA, oJA, oT, rJA, saA, so, tT, taA, ywLifeCalHm, ywValidPlan, zI}));
const CHA = ywClassicDaily("CHA");
const uHA = ywClassicDaily("uHA");
const BHA = ywClassicDaily("BHA");
const EHA = ywClassicDaily("EHA");
const hWA = ywClassicDaily("hWA");
const dHA = ywClassicDaily("dHA");
const hHA = ywClassicDaily("hHA");
const fHA = ywClassicDaily("fHA");
const mHA = ywClassicDaily("mHA");
const q_A = ywClassicDaily("q_A");
const ywClassicPersonal = ywViewGroup("./os/classic/personal.mjs", () => ({$JA, A1A, AoA, B8, BM, BOA, Bp, C8, Ci, Ct, DV, Db, Eu, FHA, FWA, Ft, GY, Hi, HsA, I8, JHA, Jn, KaA, LHA, LaA, Lb, Lt, M, Mb, Mr, NJA, NQ, Ol, Ot, PjA, RHA, RWA, Rb, Sl, Sr, THA, TaA, Tl, UHA, Ut, VY, VjA, Vs, Xi, YJA, Yl, ZI, Zo, _A, _oA, aQ, aR, aaA, ai, bb, c1A, cT, caA, df, eWA, fM, fT, faA, foA, fs, g1A, gJA, gM, gOA, gg, go, hM, iT, iy, ks, lQ, lT, mJA, naA, o, oA, pHA, poA, pr, qjA, r8, rOA, rT, rV, rn, roA, s1A, s8, sT, t1A, t8, tT, uD, uJA, uT, up, vHA, vQ, vWA, wJA, wb, wh, woA, yHA, yV, yb, yh, ywTestProvider, zx}));
const OHA = ywClassicPersonal("OHA");
const _HA = ywClassicPersonal("_HA");
const UWA = ywClassicPersonal("UWA");
const ZHA = ywClassicPersonal("ZHA");
const qHA = ywClassicPersonal("qHA");
const WHA = ywClassicPersonal("WHA");
const rWA = ywClassicPersonal("rWA");
const oV = ywClassicPersonal("oV");
const ywClassicCity = ywViewGroup("./os/classic/city.mjs", () => ({$sA, $v, AoA, Ct, EaA, Hi, JJA, Jl, Jn, K8, Lb, Lt, M, Mc, Ot, P8, PJA, QM, Qr, RQ, T5A, To, VaA, Vl, WC, WjA, XaA, Xi, ZjA, _A, aJA, aQ, aT, daA, deferredScene, fs, gQ, gaA, h5A, haA, iT, j5A, k5A, ks, n8, nJA, o, oA, oG, qC, qJA, qaA, rn, sJA, tJA, uT, wr, y5A, zI, zaA, zsA}));
const TOA = ywClassicCity("TOA");
const ywClassicSocial = ywViewGroup("./os/classic/social.mjs", () => ({BJA, CaA, Ct, FJA, Ft, Jn, KC, Lt, M, Mc, Mr, Ol, RQ, Sr, Tl, Vl, XsA, Yl, _A, dM, eT, fa, ia, jJA, o, oA, pC, rn, uaA, up, validateAngelBackup, wr}));
const IHA = ywClassicSocial("IHA");
const ywClassicChat = ywViewGroup("./os/classic/chat.mjs", () => ({$Y, AT, AaA, BM, BaA, Bp, CT, Ci, Ct, EM, EaA, Ep, Ft, GY, GaA, Hi, IT, JaA, Jl, Jn, KC, KsA, LaA, Lt, M, Mc, Mr, Ol, Ot, RE, RQ, RjA, S7, SaA, Sc, Tl, UaA, Vf, Vl, Vs, WC, XY, Xi, Yl, Zo, _A, b7, baA, caA, eG, eT, eaA, ee, ff, fs, go, iG, jaA, kQ, kb, ks, ma, maA, nT, o, oA, oaA, ohA, paA, pr, rT, raA, rhA, rn, sT, saA, tG, tJ, taA, uD, uT, vE, vQ, wn, wr, yb, ywProviderModels}));
const aTA = ywClassicChat("aTA");
const ywClassicProfile = ywViewGroup("./os/classic/profile.mjs", () => ({$Y, Bp, Ct, Ea, Ep, Ft, G8, Hi, IaA, Jn, Lt, M, Mc, Mr, NQ, NTA, Ot, Pv, QS, RE, SaA, Sc, Sr, TaA, Ut, Vl, Vs, Vv, WC, XY, Xi, Zo, _A, _aA, ai, b7, baA, eT, ee, fs, gT, jB, kTA, laA, mQ, ma, naA, o, oA, oT, pr, qv, rQ, sy, tT, vE, vQ, vaA, wr, x8, zv}));
const $TA = ywClassicProfile("$TA");
const u5A = ywClassicProfile("u5A");
const ywClassicResidence = ywViewGroup("./os/classic/residence.mjs", () => ({Ci, Ct, Ft, Hi, Jl, Jn, KC, Lt, M, MoA, Mr, NQ, NoA, Ot, PsA, QG, Sb, Sr, To, Vs, Xh, YoA, Zo, _A, ag, ai, deferredScene, eG, ee, fs, kQ, koA, ks, o, oA, paA, so, wr}));
const T_A = ywClassicResidence("T_A");
const hV = ywClassicResidence("hV");
const ywClassicPet = ywViewGroup("./os/classic/pet.mjs", () => ({LTA, M, MTA, To, _A, ai, o, oA}));
const yWA = ywClassicPet("yWA");
const ywClassicMarket = ywViewGroup("./os/classic/market.mjs", () => ({CT, Ct, Jl, Jn, KC, Lt, M, Mc, Mr, Ol, Ot, Qr, Sb, Tl, Vl, Xi, YoA, _A, ai, ee, fs, hDA, i1, o, oA, rn, so, wn, zI}));
const QHA = ywClassicMarket("QHA");
const QWA = ywClassicMarket("QWA");
const ywClassicServices = ywViewGroup("./os/classic/services.mjs", () => ({AT, Ci, Lt, M, NQ, Ot, Rb, Vs, _A, aQ, ai, ee, fM, fh, ks, lQ, lT, o, oA, up, ywTestProvider}));
const PHA = ywClassicServices("PHA");
const zHA = ywClassicServices("zHA");
// Leave the route listener mounted for incoming calls. Suspend the inbox
// and its unread subscription together when returning to the desktop.
function useClassicLists(path) {
  // The OS class changes synchronously. A React route transition can
  // still contain the previous pathname until the next commit.
  const parked=pG("class",()=>callRouteChanging(path) || ywParkedInbox(path) || ywDesktopBoot());
  const deferred=Lt(state=>state.boot?.listsDeferred===true);
  const [failed,fail]=M.useState(false);
  M.useEffect(()=>{
    if (parked || !deferred || ywDesktopBoot()) { fail(false); return; }
    if (failed) return;
    let active=true;
    _A.refreshLists().catch(()=>{ if (active) fail(true); });
    return ()=>{ active=false; };
  },[parked,deferred,failed]);
  if (parked) return {show:false,waiting:null};
  if (!deferred) return {show:true};
  return {show:false,waiting:o.jsx(ywViewStatus,{busy:!failed,lists:true,retry:()=>fail(false)})};
}
function YWA({bridge}={}) {
  const e = ia(), A = Ct(), t = Lt((i) => i.incoming);
  const lists=useClassicLists(e.pathname);
  return M.useEffect(() => {
    t && !e.pathname.startsWith("/call/") && A(`/call/${t.callId}`);
  }, [t, e.pathname, A]), M.useEffect(() => {
    const i = (n) => {
      n.data?.type === "navigate" && typeof n.data.url == "string" && A(n.data.url);
    };
    navigator.serviceWorker?.addEventListener("message", i);
    bridge?.connected(A);
    return () => navigator.serviceWorker?.removeEventListener("message", i);
  }, [A]), o.jsxs("div", { className: "app", children: [o.jsx(WoA, { paused: JWA.test(e.pathname) }), lists.show ? o.jsxs(X2A, { children: [o.jsx(pt, { path: "/", element: o.jsx(m8, {}) }), o.jsx(pt, { path: "/chat/:id", element: o.jsx(aTA, {}) }), o.jsx(pt, { path: "/call/:id", element: o.jsx(YwViewGuard, {children:o.jsx(pTA, {}, e.pathname)}) }), o.jsx(pt, { path: "/character/new", element: o.jsx(_8, {}) }), o.jsx(pt, { path: "/character/:id", element: o.jsx($TA, {}) }), o.jsx(pt, { path: "/character/:id/edit", element: o.jsx(_8, {}) }), o.jsx(pt, { path: "/character/:id/memories", element: o.jsx(c5A, {}) }), o.jsx(pt, { path: "/group/new", element: o.jsx(C5A, {}) }), o.jsx(pt, { path: "/story", element: o.jsx(u5A, {}) }), o.jsx(pt, { path: "/import", element: o.jsx(B5A, {}) }), o.jsx(pt, { path: "/feed/*", element: o.jsx(IHA, {}) }), o.jsx(pt, { path: "/city", element: o.jsx(TOA, {}) }), o.jsx(pt, { path: "/life", element: o.jsx(CHA, {}) }), o.jsx(pt, { path: "/life/journal", element: o.jsx(uHA, {}) }), o.jsx(pt, { path: "/life/plans", element: o.jsx(BHA, {}) }), o.jsx(pt, { path: "/life/period", element: o.jsx(EHA, {}) }), o.jsx(pt, { path: "/life/wallet", element: o.jsx(QHA, {}) }), o.jsx(pt, { path: "/life/mall", element: o.jsx(QWA, {}) }), o.jsx(pt, { path: "/quotes", element: o.jsx(hWA, {}) }), o.jsx(pt, { path: "/pet", element: o.jsx(yWA, {}) }), o.jsx(pt, { path: "/life/plant", element: o.jsx(dHA, {}) }), o.jsx(pt, { path: "/life/workout", element: o.jsx(hHA, {}) }), o.jsx(pt, { path: "/life/vocab", element: o.jsx(fHA, {}) }), o.jsx(pt, { path: "/life/wardrobe", element: o.jsx(mHA, {}) }), o.jsx(pt, { path: "/me", element: o.jsx(OHA, {}) }), o.jsx(pt, { path: "/me/dressup", element: o.jsx(_HA, {}) }), o.jsx(pt, { path: "/studio", element: o.jsx("div", { id: "theme-studio-route" }) }), o.jsx(pt, { path: "/me/glass", element: o.jsx(UWA, {}) }), o.jsx(pt, { path: "/me/ai", element: o.jsx(ZHA, {}) }), o.jsx(pt, { path: "/me/ai/new", element: o.jsx(qHA, {}) }), o.jsx(pt, { path: "/me/mcp", element: o.jsx(zHA, {}) }), o.jsx(pt, { path: "/me/diagnostics", element: o.jsx(PHA, {}) }), o.jsx(pt, { path: "/home/:id", element: o.jsx(T_A, {}) }), o.jsx(pt, { path: "/footprints", element: o.jsx(hV, {}) }), o.jsx(pt, { path: "/footprints/:id", element: o.jsx(hV, {}) }), o.jsx(pt, { path: "/character/:id/diary", element: o.jsx(Z_A, {}) }), o.jsx(pt, { path: "/character/:id/persona", element: o.jsx(V_A, {}) }), o.jsx(pt, { path: "/character/:id/lore", element: o.jsx(X_A, {}) }), o.jsx(pt, { path: "/c/:id/phone", element: o.jsx(rWA, {}) }), o.jsx(pt, { path: "/life/todos", element: o.jsx(q_A, {}) }), o.jsx(pt, { path: "/me/about", element: o.jsx(WHA, {}) }), o.jsx(pt, { path: "/widget", element: o.jsx(oV, {}) }), o.jsx(pt, { path: "/widget/:id", element: o.jsx(oV, {}) }), MWA(), LWA(), NWA(), o.jsx(pt, { path: "*", element: o.jsx(m8, {}) })] }) : lists.waiting, lists.show && jWA.has(e.pathname) && o.jsx(zJA, {}), o.jsx(kWA, {}), o.jsx(XJA, {})] });
}
function TWA({bridge}={}) {
  const e = Lt((B) => B.boot), A = Lt((B) => B.needLogin), t = Lt((B) => B.error), i = Eu(pG("data-ui")), [n] = M.useState(i), [s, a] = M.useState(D1A), [r, g] = M.useState(gWA);
  M.useEffect(() => {
    const B = () => _A.set({ needLogin: true });
    window.addEventListener("yw-auth", B);
    bridge?.mounted();
    return () => window.removeEventListener("yw-auth", B);
  }, []);
  const I = s && o.jsx(M1A, { ui: n, lite: VY() === "lite", onDone: () => a(false) }), C = (B) => o.jsxs(o.Fragment, { children: [o.jsxs("div", { className: "app", children: [o.jsx(WoA, { paused: false }), B] }), I] });
  return A ? C(o.jsx(IWA, {})) : t ? C(o.jsxs("div", { className: "welcome", children: [o.jsx("div", { className: "logo", children: "餘溫" }), o.jsxs("p", { className: "slogan", children: ["連不上伺服器：", t] }), o.jsx("button", { className: "btn primary", onClick: () => _A.load(), children: "再試一次" })] })) : e ? !e.user.onboarded && !new URLSearchParams(location.search).has("skipOnboarding") ? C(r ? o.jsx(lWA, {}) : o.jsx(L1A, { ui: i, onStart: () => g(true), onSkip: () => {
    _A.saveUser({ onboarded: true });
  } })) : o.jsxs(o.Fragment, { children: [o.jsx(wjA, { children: o.jsx(YWA, {bridge}) }), I] }) : C(null);
}

// Existing routes keep their own 2D fallback. Only a mounted 3D route
// requests the renderer. Don't keep a rejected promise for future visits.
let coinModuleTask, sceneTask, loadedScenes;
// WebKit can issue two requests if two icons mount in the same render.
function loadWarmthCoin() {
  return coinModuleTask ??= import("../scenes/coin.mjs").catch(error => {
    coinModuleTask = undefined;
    throw error;
  });
}
function loadWarmthScenes() {
  if (!sceneTask) sceneTask = import("../scenes/views.mjs").then(module => {
    loadedScenes = module.createScenes({ A_A, Bp, Ct, Fb, GJA, IV, M, Mb, MoA, NoA, PsA, QG, Sb, Sc, To, WC, Xh, ag, cV, e_A, gG, gQ, gT, i_A, koA, lV, n_A, o, oA, o_A, rn, ry, s_A, homeBase: "/api/home/" });
    return loadedScenes;
  }).catch(error => {
    sceneTask = undefined;
    throw error;
  });
  return sceneTask;
}
function deferredScene(name) {
  // Room edits stay mounted if a power or network preference changes.
  // A user can always opt in to this room, even after a failed probe.
  if (name === "home") {
    return function Room(props) {
      const [opened, setOpened] = M.useState(false);
      const ready = useSceneGraphics();
      M.useEffect(() => { if (ready) setOpened(true); }, [ready]);
      if (opened) return o.jsx(WarmthScene, props);
      let language;
      try { language = window.WarmthI18n?.lang?.() || localStorage.getItem("warmth.lang"); } catch {}
      const [light, preparing, open] = ({
        "zh-Hans": ["轻量显示已开启，家具和留言仍可查看。","正在准备房间…","打开 3D 房间"],
        en: ["Lightweight view. Furniture and notes are still available.","Preparing room…","Open 3D room"],
        ja: ["軽量表示中も家具やメモを確認できます。","部屋を準備中…","3D の部屋を開く"],
        ko: ["간편 보기에서도 가구와 메모를 확인할 수 있어요.","방 준비 중…","3D 방 열기"]
      })[language] || ["目前使用輕量顯示，可直接查看家具和留言。","正在準備房間…","開啟 3D 房間"];
      return o.jsxs("div", { className: "r3d-loading r3d-preview",
        style: { alignContent: "center", gap: 16, textAlign: "center", padding: 20 }, children: [
        o.jsx("span", { role: "status", children: ready === false ? light : preparing }),
        o.jsx("button", { type: "button", className: "btn", onClick: () => setOpened(true), children: open })
      ] });
    };
  }
  return WarmthScene;
  function WarmthScene(props) {
    const [views, setViews] = M.useState(() => loadedScenes);
    const [retry, setRetry] = M.useState(0);
    const [failed, setFailed] = M.useState(false);
    M.useEffect(() => {
      if (views) return;
      let current = true;
      loadWarmthScenes().then(result => {
        if (current) setViews(result);
      }, () => {
        if (current) setFailed(true);
      });
      return () => { current = false; };
    }, [retry, views]);
    if (views) return o.jsx(views[name], props);
    const city = name === "city";
    if (failed) return o.jsxs("div", {
      className: city ? "city-loading" : "r3d-loading", role: "alert",
      children: ["3D 場景暫時無法載入。連線後可以再試一次。",
        o.jsx("button", { type: "button", className: "btn", children: "重新載入場景", onClick: () => {
          setFailed(false);
          setRetry(current => current + 1);
        } })]
    });
    return o.jsx("div", { className: city ? "city3d city-loading" : "r3d-loading",
      role: "status", children: city ? "城市的燈正在亮起來…" : "房間的燈正在亮起來…" });
  };
}
return TWA;
}
