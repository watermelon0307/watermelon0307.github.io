// 分鏡表 PDF：一頁幾格自己選。A4 橫式，畫面、鏡頭、動作、台詞、音效、秒數都在。
import { html, useState } from '../../core/lib.mjs';
import { Btn, Field, Options, sheet } from '../../core/ui.mjs';

import { attempt } from '../home/life/kit.mjs';
import { page, savePDF } from '../creator/paper.mjs';
import { loadShots, ratioOf } from './camera.mjs';
import { clock, secondsOf } from './data.mjs';
import { speaker } from './board.mjs';

const SOFT = '#877e74', LINE = '#ddd5c8', GRID = { 1: [1, 1], 2: [2, 1], 3: [3, 1], 4: [2, 2], 6: [3, 2], 8: [4, 2], 9: [3, 3], 12: [4, 3] };
/** 一頁的版面（純計算）：每格的位置與畫面大小 */
export function cellsFor(per, ratio, W = 1123, H = 794) { const [cols, rows] = GRID[per], m = 40, top = 74, gap = 18, w = (W - m * 2 - gap * (cols - 1)) / cols, h = (H - top - 34 - gap * (rows - 1)) / rows, text = Math.min(h * 0.46, per === 1 ? 130 : per > 8 ? 74 : 104), ph = Math.min(h - text, w / ratio), pw = ph * ratio; return Array.from({ length: per }, (_, i) => ({ x: m + (i % cols) * (w + gap), y: top + Math.floor(i / cols) * (h + gap), w, h, pw, ph })); }
export async function boardPages(b, cast, per = 6) {
  const shots = b.shots || [], imgs = await loadShots(shots), cells = cellsFor(per, ratioOf(b.ratio)), pages = [], total = Math.ceil(shots.length / per);
  for (let p = 0; p < total; p++) {
    const s = page(1123, 794, { scale: 1.7 }); s.words(b.title, { x: 40, y: 24, w: 760, size: 21, weight: 700, max: 1 }); s.words(`${shots.length} 格　${clock(secondsOf(b))}　第 ${p + 1}/${total} 頁`, { x: 780, y: 30, w: 303, size: 13, color: SOFT, align: 'right' }); s.line(40, 62, 1083, 62, LINE);
    shots.slice(p * per, (p + 1) * per).forEach((shot, i) => {
      const c = cells[i], n = p * per + i + 1, small = per > 6 ? 10.5 : 12, img = imgs.get(shot.id); s.rect({ x: c.x, y: c.y, w: c.pw, h: c.ph, fill: img ? '#ffffff' : '#f6f2ea' }); if (img) s.image(img, { x: c.x, y: c.y, w: c.pw, h: c.ph, fit: shot.pic ? 'cover' : 'contain', at: [0.5, 0.5] }); s.rect({ x: c.x, y: c.y, w: c.pw, h: c.ph, stroke: '#b8ad9f' });
      let y = c.y + c.ph + 7; const bottom = c.y + c.h, room = () => Math.max(0, Math.floor((bottom - y) / (small * 1.5))), put = (text, o = {}) => { const max = Math.min(o.max || 9, room()); if (text && max) y = s.words(text, { x: c.x, y, w: c.w, size: small, lh: small * 1.5, ...o, max }); };
      s.words(`${n}`, { x: c.x, y, size: small + 3, weight: 800, lh: small * 1.6 }); s.words([shot.size, shot.move !== '固定' && shot.move, shot.angle && shot.angle !== '平視' && shot.angle, shot.scene].filter(Boolean).join('・'), { x: c.x + 26, y, w: c.w - 90, size: small, lh: small * 1.6, color: SOFT, max: 1 }); s.words(`${shot.sec} 秒`, { x: c.x + c.w - 60, y, w: 60, size: small, lh: small * 1.6, align: 'right', color: SOFT }); y += small * 1.7;
      put(shot.act, { max: 3 }); if (shot.line) put((speaker(cast, shot) ? speaker(cast, shot) + '：' : '') + shot.line, { weight: 600, max: 3 }); if (shot.sound) put('音　' + shot.sound, { color: SOFT, max: 1 });
    }); pages.push(s);
  } return pages;
}
function Ask({ b, cast, close }) { const [per, set] = useState(6), n = Math.ceil((b.shots || []).length / per), [busy, setBusy] = useState(false); return html`<div class="sy-ask"><${Field} label="一頁幾格"><${Options} cols=${4} label="一頁幾格" value=${per} onChange=${set} options=${Object.keys(GRID).map((k) => ({ v: +k, label: k }))} /></${Field}><${Btn} kind="primary" size="l" block icon="download" busy=${busy} onClick=${async () => { setBusy(true); await attempt(async () => savePDF(await boardPages(b, cast, per), `${b.title} 分鏡`)); setBusy(false); close(); }}>存成 PDF，共 ${n} 頁</${Btn}></div>`; }
export const exportBoard = (b, cast) => sheet(({ close }) => html`<${Ask} b=${b} cast=${cast} close=${close} />`, { title: '分鏡表', size: 's' });
