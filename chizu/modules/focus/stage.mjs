// 專注時看到的畫面：自己的小島，或八個場景之一。居民做的事跟著這一段的類型走，休息時牠們也休息。
import { html, useRef, useEffect, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { reduced, cx } from '../../core/ui.mjs';
import { playVisible } from '../../pixel/frames.mjs';
import { studyKey,studyInfo } from './study-room.mjs';
import { Reading } from './reading.mjs';
import { SCENES as pixels, SH, drawScene, kit, drawDesk } from '../../pixel/scenes.mjs';
import { drawFolk, ACTS, FW, FEET } from '../../pixel/folk.mjs';
import { drawDeco } from '../../pixel/deco.mjs';
import { fx } from '../../pixel/room.mjs';
import { TIMES, tint, mix } from '../../pixel/isle.mjs';
import { IsleScene, bake, dpr } from '../habits/scene.mjs';
import * as W from '../habits/world.mjs';
import { ACT, REST } from './acts.mjs';
import { site } from './yard.mjs';

export const SEAT = 138;
export const SCENES={...pixels,[studyKey]:studyInfo};
export const sceneNow = () => { const s = settings.get('focus.scene', 'isle'); return SCENES[s] ? s : 'isle'; };
export const sceneName = (id) => (id === 'isle' ? '我的小島' : SCENES[id].name);
/** 坐在畫面裡的自己 */
export const me = () => { const m = settings.get('focus.me', {}), l = W.folk(), f = l.find((x) => x.who === m.who) || l.find((x) => x.who === 'sprout') || l[0]; return { who: f?.who || 'sprout', hat: m.hat ?? f?.hat ?? '', name: f?.title || '小芽' }; };
const RESTING = ['sleep', 'picnic', 'sip'];
export const poseOf = (kind, act) => (kind === 'focus' ? ACT[act]?.pose || 'write' : kind === 'break' ? 'sip' : 'idle');
export const doing = (kind, act) => (kind === 'focus' ? ACT[act]?.doing || ACT.other.doing : kind === 'break' ? REST.doing : '');

/** 小島上的樣子：做什麼就在哪裡，旁邊是正在蓋的那一棟 */
export function isleModel(kind, act = 'other') {
  const a = kind === 'break' ? REST : ACT[act] || ACT.other, s = site(), m = me(), rest = W.folk().filter((f) => f.who !== m.who).slice(0, 2), work = kind === 'focus', spot = [[0.0, 0.3], [-0.22, 0.46], [0.24, 0.5]], build = act === 'work' && work;
  return { isle: a.isle, size: 1, theme: W.land(), plants: [], items: [...a.props.map(([id, u, v], i) => ({ i: a.isle + id + i, id, u, v })), { i: 'site', id: 'site', of: s.id, p: s.p, u: 0.52, v: -0.1 }],
    folk: [m, ...rest.map((f) => ({ who: f.who, hat: f.hat, name: f.title }))].map((f, i) => ({ ...f, ...(kind && kind !== 'over' && { pose: kind === 'break' ? RESTING[i % 3] : a.pose, u: build ? [0.28, 0.76, 0.5][i] : spot[i][0], v: build ? [0.14, 0.12, 0.26][i] : spot[i][1] }) })) };
}

const kept = new Map(), pic = (k, make) => { let c = kept.get(k); if (!c) { if (kept.size > 400) kept.clear(); kept.set(k, (c = bake(make()))); } return c; };
/**
 * folk：[{ who, hat, pose, dx 離座位多遠, desk, say, name }]；full 鋪滿整個容器，上下用牆和地板接出去。
 * deco：[{ id, dx }] 自習室一起解鎖的裝飾
 */
export function RoomScene({ id = 'rain', folk = [], deco = [], height = 260, full, label, onPick, children }) {
  const box = useRef(), cv = useRef(), S = useRef({ t0: performance.now(), seat: {} }), [size, setSize] = useState([0, 0]), [time, setTime] = useState(W.timeNow()), d = dpr(), sc = SCENES[id] || SCENES.rain, dim = sc.night ? 0 : TIMES[time].night;
  useEffect(() => { const el = box.current, put = () => setSize([el.clientWidth, el.clientHeight]), ro = new ResizeObserver(put), t = setInterval(() => setTime(W.timeNow()), 60000); ro.observe(el); put(); return () => { ro.disconnect(); clearInterval(t); }; }, []);
  const [w, hh] = size, h = full ? hh : height, k = !w ? 1 : full ? Math.max(1, Math.min(Math.floor((w * d) / 150), Math.max(1, Math.floor((h * d * (w > h ? 0.84 : 0.58)) / SH)))) : Math.max(1, Math.min(Math.round((h * d) / SH), Math.max(1, Math.floor((w * d) / 150)))), CW = Math.max(1, Math.ceil((w * d) / k)), CH = full ? Math.ceil((h * d) / k) : SH, oy = full ? Math.round((CH - SH) * (w > h ? 0.6 : 0.5)) : 0;
  Object.assign(S.current, { folk, deco, sc, k, CW, CH, oy, dim }); const bk = id + CW + dim;
  useEffect(() => { if (!w) return; S.current.bg = bake(drawScene(id, CW, dim)); S.current.draw?.(); }, [bk, w > 0]);
  useEffect(() => {
    if (!w) return; const x = cv.current.getContext('2d'), s = S.current;
    s.draw = (t = performance.now() - s.t0 + 4000) => {
      if (!s.bg) return; const { k: z, CW: ww, CH: ch, oy: y0, sc: c } = s, top = tint(c.top, s.dim), floor = tint(c.floor, s.dim); x.imageSmoothingEnabled = false; x.setTransform(z, 0, 0, z, 0, 0); if (y0) { x.fillStyle = top; x.fillRect(0, 0, ww, y0); } if (ch > y0 + SH) { x.drawImage(s.bg, 0, SH - 1, ww, 1, 0, y0 + SH, ww, ch - y0 - SH); } x.setTransform(z, 0, 0, z, 0, y0 * z); x.drawImage(s.bg, 0, 0); c.live(kit(x, ww, t, s.dim, c.night));
      const mid = ww >> 1; for (const e of s.deco) { const g = pic('d' + e.id, () => drawDeco(e.id, { night: !!c.night })); x.drawImage(g, mid + e.dx - (g.width >> 1), (e.y ?? SEAT - 6) - g.height + 2); }
      for (const [i, f] of s.folk.entries()) {
        const P = ACTS[f.pose] || ACTS.idle, n = reduced.peek() ? 0 : Math.floor(t / P.ms + i * 1.7) % P.n, X = mid + (f.dx || 0) - (FW >> 1); x.drawImage(pic(`${f.who}${f.hat || ''}${f.pose}${n}`, () => drawFolk({ kind: f.who, hat: f.hat }, f.pose, n)), X, SEAT - FEET);
        if (f.desk) x.drawImage(pic('k' + f.desk, () => drawDesk(f.desk)), X + FW - 7, SEAT - 9); const every = { sleep: 1700, music: 1400 }[f.pose]; if (every && !reduced.peek()) { const q = (t % every) / every; x.drawImage(pic((f.pose === 'sleep' ? 'zz' : 'note') + Math.floor(q * 4), () => fx(f.pose === 'sleep' ? 'zz' : 'note', f.pose === 'sleep' ? '#C6D2F0' : '#E2A35E', [0, 0, 0.6, 0.9][Math.floor(q * 4)])), X + 24, Math.round(SEAT - 34 - q * 12)); }
      }
    };
    s.draw();
    const stop = !reduced.peek() ? playVisible(cv.current, 60, () => s.draw()) : null;
    return () => { stop?.(); s.draw = null; };
  }, [w, k, CW, CH, id, reduced.value]);
  useEffect(() => { S.current.draw?.(); }); const u = k / d;
  return html`<div ref=${box} class=${cx('fo-sc', full && 'is-full')} style=${{ height: full ? undefined : (SH * k) / d + 'px', background: tint(sc.top, dim) }}><canvas ref=${cv} width=${CW * k} height=${CH * k} style=${{ width: CW * u + 'px', height: CH * u + 'px' }} role="img" aria-label=${label || sc.name} />
    ${w > 0 && folk.map((f) => f.say && html`<p class="fo-say" key=${f.who + f.dx} style=${{ left: ((CW >> 1) + (f.dx || 0)) * u + 'px', top: (oy + SEAT - 34) * u + 'px' }}>${f.say}</p>`)}${children}</div>`;
}

/** 首頁和沉浸畫面用的那一塊 */
export function Stage({ scene = sceneNow(), kind, act, height, full, label, paused, poster }) {
  if(scene===studyKey)return html`<${Reading} kind=${kind} act=${act} height=${height} full=${full} label=${label} paused=${paused} poster=${poster}/>`;
  if (scene === 'isle') return full ? html`<${FullIsle} kind=${kind} act=${act} label=${label} />` : html`<${IsleScene} model=${isleModel(kind, act)} height=${height} label=${label || '我的小島'} />`;
  const m = me(); return html`<${RoomScene} id=${scene} height=${height} full=${full} label=${label} folk=${[{ ...m, pose: poseOf(kind, act) }]} />`;
}
// 全螢幕的小島：天空往上接、海往下接
function FullIsle({ kind, act, label }) {
  const box = useRef(), [h, setH] = useState(0), at = W.timeNow(), t = TIMES[at], own = W.LAND[W.land()].sea, sea = own ? (at === 'day' ? own : mix(t.sea, own, 0.3)) : t.sea; useEffect(() => { const el = box.current, put = () => setH(el.clientHeight * (el.clientWidth > el.clientHeight ? 0.78 : 0.5)), ro = new ResizeObserver(put); ro.observe(el); put(); return () => ro.disconnect(); }, []);
  return html`<div ref=${box} class="fo-sc is-full is-isle" style=${{ '--sky': t.sky[0], '--sea': sea }}>${h > 0 && html`<${IsleScene} model=${isleModel(kind, act)} height=${h} label=${label || '我的小島'} />`}</div>`;
}
export const inkOf = (scene) => (scene === 'isle' ? (W.timeNow() === 'night' ? '#F3F1FA' : '#46424A') : SCENES[scene].ink);
