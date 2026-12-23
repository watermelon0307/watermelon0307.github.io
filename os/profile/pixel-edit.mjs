// 捏像素人與簽名。給填欄位的地方（fieldedit 的 pixel）與裝扮共用。
//   pixelEditor({ stage, v, set, redraw }) → 節點     v＝pixel.mjs 的 spec＋sg（簽名筆畫）；改一下就 set(新的)
//   signPad(v, set)                                    手寫簽名板；存「x,y x,y;…」，240×96 的格子，最多 1200 字
import { h, btn, chips, css, icon } from '../social/kit.mjs';
import { SKIN, DYE, CLOTH, IRIS, HAIR, EYE, FACE, TOP, LOW, ACC, POSE, DEFAULT, fixPixel, randomPixel, drawPixel } from './pixel.mjs';
await css(import.meta.url, './edit-pixel.css');

const TABS = [['hair', '髮型', HAIR, [['hc', '髮色', DYE]]], ['face', '臉', FACE, [['skin', '膚色', SKIN]]], ['eye', '眼睛', EYE, [['ec', '眼睛顏色', IRIS]]], ['top', '上衣', TOP, [['tc', '上衣顏色', CLOTH]]], ['low', '下身', LOW, [['lc', '下身顏色', CLOTH]]], ['acc', '配件', ACC, []], ['pose', '姿勢', POSE, []], ['sign', '簽名', null, []]];
const nameOf = (x) => (typeof x === 'string' ? x : x.n);
let tab = 'hair';
const pic = (spec, scale, pose) => h('canvas', { key: scale + pose + JSON.stringify(spec), keep: true, 'aria-hidden': 'true', ref: (el) => { if (!el.dataset.on) { el.dataset.on = 1; drawPixel(el, spec, { scale, pose }); } } });

/** only＝裝扮間用：不要簽名、不要上面那張大圖 */
export function pixelEditor({ v, set, redraw, only = false }) {
  if (only && tab === 'sign') tab = 'hair';
  const s = fixPixel(v || DEFAULT), sg = typeof v?.sg === 'string' ? v.sg : '', put = (x) => { set({ ...s, ...(sg ? { sg } : {}), ...x }); }, [key, , T, dyes] = TABS.find((x) => x[0] === tab);
  const picked = (k) => (key === 'acc' ? (k === 'none' ? !s.acc.length : s.acc.includes(k)) : (s[key] || 'stand') === k);
  const with_ = (k) => (key === 'acc' ? { ...s, acc: k === 'none' ? [] : [k] } : { ...s, [key]: k });
  const tapOn = (k) => { if (key !== 'acc') return put({ [key]: k }); if (k === 'none') return put({ acc: [] }); put({ acc: s.acc.includes(k) ? s.acc.filter((x) => x !== k) : [...s.acc, k].slice(-3) }); };
  return [
    !only && h('div.px-top', { key: 'top' }, h('div.px-me', pic(s, 4)), h('div.px-act', btn('隨機搭配', () => put(randomPixel()), { icon: 'shuffle', small: true }), v && btn('移除', () => set(null), { kind: 'text', small: true }))),
    chips(TABS.filter(([k]) => !only || k !== 'sign').map(([k, t]) => [k, t]), tab, (k) => { tab = k; redraw(); }, { line: true, key: 'tabs', label: '部位' }),
    dyes.map(([k, label, L]) => h('div.px-dye', { key: k, role: 'radiogroup', 'aria-label': label }, L.map((c, i) => h('button', { key: i, role: 'radio', 'aria-checked': s[k] === i, 'aria-label': label + ' ' + (i + 1), style: { '--c': c }, onclick: () => put({ [k]: i }) })))),
    T ? h('div.px-grid', { key: 'g' + key }, Object.entries(T).map(([k, x]) => h('button', { key: k, 'aria-pressed': picked(k), onclick: () => tapOn(k) }, pic(with_(k), 2, key === 'pose' ? k : ['top', 'low'].includes(key) ? 'stand' : 'bust'), h('span', nameOf(x))))) : signPad(sg, (t) => { const n = { ...s, sg: t }; if (!t) delete n.sg; set(n); })
  ];
}

const LIMIT = 1200;
export function signPad(v, set) {
  let strokes = v ? v.split(';').map((k) => k.trim().split(/\s+/).map((q) => q.split(',').map(Number))) : [], cur = null, cv = null;
  const size = () => strokes.map((k) => k.map((q) => q.join(',')).join(' ')).join(';');
  const paint = () => { if (!cv) return; cv.parentNode.classList.toggle('ink', strokes.length > 0); const g = cv.getContext('2d'); g.clearRect(0, 0, 480, 192); g.lineWidth = 6; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = getComputedStyle(cv).color; for (const k of strokes) { g.beginPath(); k.forEach(([x, y], i) => (i ? g.lineTo(x * 2, y * 2) : g.moveTo(x * 2, y * 2))); if (k.length === 1) g.lineTo(k[0][0] * 2 + .1, k[0][1] * 2); g.stroke(); } };
  const at = (e) => { const r = cv.getBoundingClientRect(); return [Math.max(0, Math.min(240, Math.round((e.clientX - r.left) / r.width * 240))), Math.max(0, Math.min(96, Math.round((e.clientY - r.top) / r.height * 96)))]; };
  const down = (e) => { if (cur || size().length > LIMIT - 40) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch {} cur = [at(e)]; strokes.push(cur); paint(); };
  const move = (e) => { if (!cur) return; const p = at(e), q = cur[cur.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 3 || size().length > LIMIT - 12) return; cur.push(p); paint(); };
  const up = () => { if (!cur) return; if (cur.length === 1) strokes.pop(); cur = null; paint(); set(size()); };
  return h('div.px-sign', { key: 'sign' }, h('div.pad', { key: 'pad', keep: true, ref: (el) => { if (cv) return; cv = el.querySelector('canvas'); if (cv.dataset.on) return; cv.dataset.on = 1; cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, up); el.wipe = () => { strokes = []; paint(); set(''); }; paint(); } }, h('canvas', { width: 480, height: 192, 'aria-label': '簽名板', role: 'img' }), h('span', '在這裡簽名')),
    btn('重寫', (e) => e.currentTarget.parentNode.querySelector('.pad').wipe(), { icon: 'refresh', small: true, key: 'x' }));
}
