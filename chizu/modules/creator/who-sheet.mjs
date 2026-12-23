// 角色設定圖：四種版型，畫在 canvas 上，存成圖片或 PDF。畫面上看到什麼，存出去就是什麼。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { inkOn, mix } from '../../core/color.mjs';
import { Btn, Options, Spinner, sheet, toast } from '../../core/ui.mjs';
import { attempt } from '../home/life/kit.mjs';
import { roleName } from './data.mjs';
import { artImage, looksOf, pictureOf } from './portrait.mjs';
import { page, savePDF, savePNG } from './paper.mjs';
import { toneOf } from './kit.mjs';

const INK = '#2f2a25', SOFT = '#8a8178', HAIR = '#e3dccf', PAPER = '#fffdf8';
const factsOf = (p) => [['定位', roleName(p.role)], ['身分', p.job], ['年齡', Number.isFinite(p.age) ? `${p.age} 歲` : ''], ['生日', p.birthday], ['身高', p.height], ['種族', p.species], ['性別', p.sex]].filter(([, v]) => v);
const reading = (p) => (p.names || []).map((n) => n.text).join('　') || p.reading || '';
const tint = (c, t) => mix(c, '#ffffff', t);

function swatches(s, list, { x, y, size, gap = 14, round = false, label = true }) {
  list.forEach((c, i) => { const left = x + i * (size + gap); s.rect({ x: left, y, w: size, h: size, r: round ? size / 2 : 8, fill: c.hex, stroke: mix(c.hex, '#2a2320', 0.16) }); if (label) { s.words(c.name || '', { x: left, y: y + size + 6, w: size, size: 13, color: INK, max: 1, align: 'center' }); s.words(c.hex.toUpperCase(), { x: left, y: y + size + 26, w: size, size: 11, color: SOFT, max: 1, align: 'center' }); } });
}
/** 橫的跨頁：左邊整張立繪，右邊像設定集的內頁 */
async function spread(p, w, { face, outfit }, scale) {
  const s = page(1600, 1000, { bg: PAPER, scale }), c = toneOf(p, toneOf(w)), art = await artImage(p, { face, outfit }), faces = looksOf(p, 'face').slice(0, 5);
  s.rect({ x: 0, y: 0, w: 640, h: 1000, fill: tint(c, 0.74) }); s.rect({ x: 0, y: 860, w: 640, h: 140, fill: tint(c, 0.6) }); s.image(art, { x: 40, y: 50, w: 560, h: 910, fit: 'stand' });
  let y = s.words(p.title, { x: 720, y: 74, size: 78, weight: 800, lh: 96 }); const read = reading(p); if (read) y = s.words(read, { x: 724, y: y + 2, w: 800, size: 20, color: SOFT, max: 1 });
  if (p.line) y = s.words(p.line, { x: 722, y: y + 22, w: 780, size: 26, lh: 42, max: 2, serif: true, color: mix(c, '#2a2320', 0.55) });
  y += 30; s.line(722, y, 1520, y, HAIR); y += 20; const facts = factsOf(p); facts.forEach(([k, v], i) => { const col = i % 3, row = Math.floor(i / 3); s.words(k, { x: 722 + col * 266, y: y + row * 62, size: 14, color: SOFT }); s.words(v, { x: 722 + col * 266, y: y + 21 + row * 62, w: 250, size: 20, weight: 600, max: 1 }); }); y += Math.ceil(facts.length / 3) * 62 + 10;
  if (p.traits?.length) y = s.words(p.traits.join('　'), { x: 722, y, w: 790, size: 18, color: INK, max: 1 }) + 14;
  const room = faces.length ? 610 : 760; for (const [name, text] of [['個性與動機', p.persona], ['外貌', p.look]]) if (text && y < room - 60) { s.words(name, { x: 722, y, size: 14, color: SOFT }); y = s.words(text, { x: 722, y: y + 22, w: 790, size: 17, lh: 29, max: Math.max(1, Math.min(4, Math.floor((room - y - 30) / 29))) }) + 14; }
  if (faces.length) { const size = 132; for (const [i, l] of faces.entries()) { const x = 722 + i * 160; s.rect({ x, y: 654, w: size, h: size, r: 14, fill: tint(c, 0.8) }); s.image(await artImage(p, { face: l.mood || l.id, outfit, crop: 'face' }), { x, y: 654, w: size, h: size, r: 14, at: [0.5, 0.08] }); s.words(l.name, { x, y: 790, w: size, size: 14, color: SOFT, align: 'center', max: 1 }); } }
  if (p.palette?.length) swatches(s, p.palette.slice(0, 7), { x: 722, y: 846, size: 74, gap: 26 }); s.words(w?.title || '', { x: 1220, y: 952, w: 300, size: 13, color: SOFT, align: 'right', max: 1 }); return s;
}
/** 直的介紹卡：適合貼到社群 */
async function poster(p, w, { face, outfit }, scale) {
  const s = page(1080, 1440, { bg: PAPER, scale }), c = toneOf(p, toneOf(w)), deep = mix(c, '#2a2320', 0.12), on = inkOn(deep); s.rect({ x: 0, y: 0, w: 1080, h: 900, fill: tint(c, 0.66) }); s.rect({ x: 0, y: 0, w: 132, h: 900, fill: deep });
  s.upright((w?.title || p.title).slice(0, 14), { x: 66, y: 60, size: 30, color: on }); s.image(await artImage(p, { face, outfit }), { x: 190, y: 40, w: 830, h: 1180, at: [0.5, 0] }); s.rect({ x: 0, y: 900, w: 1080, h: 540, fill: PAPER });
  const wide = Math.min(620, s.width(p.title, { size: 92, weight: 800 }) + 30); s.words(p.title, { x: 72, y: 934, w: 760, size: 92, weight: 800, lh: 108, max: 1 }); s.words(reading(p), { x: 72 + wide, y: 998, w: 940 - wide, size: 20, color: SOFT, max: 1 }); if (p.palette?.length) swatches(s, p.palette.slice(0, 5), { x: 1080 - 72 - Math.min(5, p.palette.length) * 46, y: 846, size: 40, gap: 6, round: true, label: false });
  let y = 1064; if (p.line) y = s.words(p.line, { x: 74, y, w: 930, size: 28, lh: 46, max: 2, serif: true, color: mix(c, '#2a2320', 0.55) }) + 14; s.line(74, y, 1006, y, HAIR); y += 22;
  factsOf(p).slice(0, 6).forEach(([k, v], i) => { const col = i % 3, row = Math.floor(i / 3); s.words(k, { x: 74 + col * 312, y: y + row * 70, size: 16, color: SOFT }); s.words(v, { x: 74 + col * 312, y: y + 24 + row * 70, w: 294, size: 23, weight: 600, max: 1 }); }); if (p.traits?.length) s.words(p.traits.join('　'), { x: 74, y: 1376, w: 930, size: 19, color: SOFT, max: 1 }); return s;
}
/** 給畫師看的三視圖：腳底對齊，旁邊是色票 */
async function turn(p, w, _, scale) {
  const s = page(1800, 1100, { bg: '#ffffff', scale }), sides = [['front', '正面'], ['side', '側面'], ['back', '背面']]; s.words(p.title, { x: 60, y: 44, size: 40, weight: 800 }); s.words([p.height, p.job].filter(Boolean).join('　'), { x: 62, y: 100, size: 18, color: SOFT });
  for (let i = 0; i <= 8; i++) s.line(60, 170 + i * 100, 1480, 170 + i * 100, i === 8 ? '#b9b0a4' : '#efeae1'); for (const [i, [k, name]] of sides.entries()) { const pic = p.turn?.[k]?.[0]; s.image(await pictureOf(pic?.blobId || pic?.url), { x: 70 + i * 470, y: 160, w: 450, h: 812, fit: 'stand' }); s.words(name, { x: 70 + i * 470, y: 990, w: 450, size: 20, align: 'center', color: SOFT }); }
  (p.palette || []).slice(0, 8).forEach((c, i) => { s.rect({ x: 1540, y: 170 + i * 98, w: 78, h: 78, r: 10, fill: c.hex, stroke: mix(c.hex, '#2a2320', 0.16) }); s.words(c.name || '', { x: 1636, y: 182 + i * 98, w: 140, size: 18, max: 1 }); s.words(c.hex.toUpperCase(), { x: 1636, y: 210 + i * 98, size: 15, color: SOFT }); }); return s;
}
/** 表情差分表 */
async function faces(p, w, { outfit }, scale) {
  const list = [{ name: '平常' }, ...looksOf(p, 'face')].slice(0, 12), cols = list.length > 9 ? 4 : 3, cell = cols === 4 ? 270 : 360, rows = Math.ceil(list.length / cols), s = page(60 + cols * cell + (cols - 1) * 20 + 60, 190 + rows * (cell + 62) + 30, { bg: PAPER, scale }), c = toneOf(p, toneOf(w)); s.words(p.title, { x: 60, y: 48, size: 46, weight: 800 }); s.words('表情', { x: 60 + s.width(p.title, { size: 46, weight: 800 }) + 22, y: 72, size: 22, color: SOFT });
  for (const [i, l] of list.entries()) { const x = 60 + (i % cols) * (cell + 20), y = 150 + Math.floor(i / cols) * (cell + 62); s.rect({ x, y, w: cell, h: cell, r: 18, fill: tint(c, 0.78) }); s.image(await artImage(p, { face: l.mood || l.id, outfit, crop: 'bust' }), { x, y, w: cell, h: cell, r: 18, at: [0.5, 0.04] }); s.words(l.name, { x, y: y + cell + 10, w: cell, size: 20, align: 'center', max: 1 }); } return s;
}
export const LAYOUTS = [{ id: 'spread', name: '設定集', icon: 'book-open', draw: spread }, { id: 'poster', name: '介紹卡', icon: 'rectangle-vertical', draw: poster }, { id: 'faces', name: '表情表', icon: 'grid-3x3', draw: faces, when: (p) => looksOf(p, 'face').length > 0 }, { id: 'turn', name: '三視圖', icon: 'rotate-3d', draw: turn, when: (p) => ['front', 'side', 'back'].some((k) => p.turn?.[k]?.length) }];
export const layoutsFor = (p) => LAYOUTS.filter((l) => !l.when || l.when(p));

function Export({ p, w, look }) {
  const list = layoutsFor(p), [id, set] = useState(list[0].id), box = useRef(), [busy, setBusy] = useState(false), cur = list.find((l) => l.id === id), opts = { p, w, look };
  useEffect(() => { let live = true; setBusy(true); document.fonts?.ready.then(() => cur.draw(p, w, look, 0.8)).then((s) => { if (!live || !box.current) return; s.canvas.setAttribute('role', 'img'); s.canvas.setAttribute('aria-label', `${p.title}的${cur.name}`); box.current.replaceChildren(s.canvas); }).catch((e) => toast(e.message, { tone: 'bad' })).finally(() => live && setBusy(false)); return () => { live = false; }; }, [id]);
  const png = () => attempt(async () => savePNG(await cur.draw(opts.p, opts.w, opts.look, 2), `${p.title} ${cur.name}`)), pdf = () => attempt(async () => { const pages = []; for (const l of list) pages.push(await l.draw(p, w, look, 1.6)); await savePDF(pages, `${p.title} 設定`); });
  return html`<div class="cr-export"><${Options} label="版型" cols=${list.length} value=${id} onChange=${set} options=${list.map((l) => ({ v: l.id, label: l.name, icon: l.icon }))} /><div class="cr-paper" ref=${box}><${Spinner} /></div><div class="cr-export-f"><${Btn} icon="file-text" onClick=${pdf}>全部存成 PDF</${Btn}><${Btn} kind="primary" icon="download" busy=${busy} onClick=${png}>存成圖片</${Btn}></div></div>`;
}
export const exportSheet = (p, w, look = {}) => sheet(() => html`<${Export} p=${p} w=${w} look=${look} />`, { title: '設定圖', size: 'l' }).done;
