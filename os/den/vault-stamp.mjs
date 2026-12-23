// 興趣郵票：齒孔、面額、郵戳；一張、四方連、一整版。
//   d＝{ f 版型, t 名稱, v 面額, y 年份, i 圖, c 顏色, m 蓋不蓋郵戳, d 郵戳日期, p 郵戳地名, n 'one'｜'four'｜'sheet' }
import { h, iconBtn, waiting, empty, time } from '../social/kit.mjs';
import { den, pieces, piece, photo, mix, inkOn, nothing, ghost, ship, shoot, nameplate } from './made.mjs';
import { maker, fit, dots } from './vault-maker.mjs';
import { mark } from './vault-seal.mjs';
export const FORMS = [['port', '直式'], ['land', '橫式'], ['square', '方連'], ['oval', '橢圓框'], ['line', '線畫框']];
const SIZE = { port: [170, 220], land: [230, 170], square: [180, 180], oval: [170, 220], line: [180, 230] };
const one = (d, hit) => { const f = SIZE[d.f] ? d.f : 'port', [w, hh] = SIZE[f], c = d.c || '#5F7FB0'; return h('div.sp', { class: f, style: { width: w + 'px', height: hh + 'px', '--c': c, '--dk': mix(c, '#141C28', .5), '--p': mix(c, '#FFFFFF', .88), '--k': inkOn(c) } }, h('div.paper', h('span.art', d.i ? photo(d.i) : nameplate(d.t || '郵票', c, {})), h('b.v', String(d.v || '8')), h('span.t', { 'data-no-hans': '' }, d.t || '名稱'), h('span.y', d.y || String(new Date().getFullYear())), h('span.co', '餘溫')), hit && h('span.hit', mark({ k: 'post', t: d.p || '餘溫', d: d.d, c: '#2B3442', s: 5 }, 118))); };
export function face(d, w) { const [bw, bh] = SIZE[d.f] || SIZE.port, cols = d.n === 'four' ? 2 : d.n === 'sheet' ? (bw > 200 ? 2 : 3) : 1, rows = d.n === 'four' ? 2 : d.n === 'sheet' ? (bw > 200 ? 4 : 3) : 1; if (cols === 1) return fit(one(d, d.m !== 0), bw, bh, w * bw / 230);
  const sheet = d.n === 'sheet', pad = sheet ? 26 : 0, top = sheet ? 58 : 0, W = bw * cols + pad * 2, H = bh * rows + pad * 2 + top - (sheet ? 10 : 0); return fit(h('div.sp-sheet', { class: sheet && 'full', style: { padding: `${top || pad}px ${pad}px ${pad}px` } }, sheet && h('div.hd', h('b', { 'data-no-hans': '' }, d.t || '名稱'), h('span', (d.y || new Date().getFullYear()) + ' 年發行・全張 ' + cols * rows + ' 枚')), h('div.g', { style: { gridTemplateColumns: `repeat(${cols}, ${bw}px)` } }, Array.from({ length: cols * rows }, (_, i) => one(d, d.m !== 0 && i === cols * rows - 1)))), W, H, w); }
export const look = (p, w = 300) => face(p.d, w); export const mini = (w) => face({ f: 'port', c: '#6FAEA6', t: '夏', v: '8', m: 0 }, w);
const wide = (d) => (d.n === 'sheet' ? 300 : d.n === 'four' ? 270 : 240), FIELDS = (d) => [{ k: 'n', label: '排法', kind: 'pick', options: [['one', '一張'], ['four', '四方連'], ['sheet', '一整版']] }, { k: 'i', label: '圖片', kind: 'pic' }, { k: 't', label: '名稱', max: 14, half: 1 }, { k: 'v', label: '面額', max: 5, half: 1, ph: '8' }, { k: 'c', label: '顏色', kind: 'color' }, { k: 'y', label: '發行年', max: 4, half: 1, mode: 'numeric', ph: '2026' }, { k: 'p', label: '郵戳地名', max: 8, half: 1, ph: '臺北' }, { k: 'd', label: '郵戳日期', kind: 'date' }, { k: 'm', label: '蓋郵戳', kind: 'switch' }];
export const edit = (stage, { id, d } = {}) => maker(stage, { id, t: 'stamp', name: '郵票', d: { f: 'port', n: 'one', c: '#5F7FB0', v: '8', m: 1, d: time.dayKey(), ...d }, forms: FORMS, look: face, wide, thumb: () => 62, fields: FIELDS, title: (x) => x.t, shoot: (x) => h('div.sp-shot', face(x, wide(x) * 1.2)), scale: 5 });
export function openStamps(stage) {
  return stage.push((v) => {
    let ok = false; v.title('興趣郵票').right(iconBtn('plus', '新郵票', () => edit(stage))); den.ready().then(() => { ok = true; v.redraw(); });
    v.draw(() => { if (!ok) return waiting(); const l = pieces('stamp'); if (!l.length) return nothing({ art: ghost(['M30 20h60v80H30z', 'M38 28h44v52H38zM38 90h16M74 90h8', 'M82 74a16 16 0 1 0 .1 0M82 80a10 10 0 1 0 .1 0M58 84c8-4 8 4 14 0M58 94c8-4 8 4 14 0']), title: '集郵冊還是空的', action: { label: '做一張', onclick: () => edit(stage) } });
      // 集郵冊：黑色內頁，一條一條的透明護郵條
      const lines = []; let line = [], n = 0; for (const p of l) { const w = p.d.n === 'sheet' ? 3 : p.d.f === 'land' || p.d.n === 'four' ? 1.500 : 1; if (n + w > 3) { lines.push(line); line = []; n = 0; } line.push(p); n += w; } if (line.length) lines.push(line); while (lines.length < 4) lines.push([]);
      const k = Math.min(1.500, ((v.body.clientWidth || innerWidth) - 40) / 350); return h('div.sp-book', { style: { '--kk': k } }, lines.map((x, i) => h('div', { key: i, class: x[0]?.d.n === 'sheet' && 'big' }, x.map((p) => h('button', { key: p.id, onclick: () => see(stage, p.id), 'aria-label': p.title }, face(p.d, (p.d.n === 'sheet' ? 190 : p.d.n === 'four' ? 120 : 128) * k)))))); });
    v.on(den.on(() => v.redraw()));
  });
}
export const see = (stage, id) => stage.push((v) => { v.title('').right(iconBtn('pencil', '編輯', () => edit(stage, { id })), iconBtn('share', '分享', () => { const p = piece(id); ship(stage, { id, name: p.title, make: () => shoot(h('div.sp-shot', face(p.d, wide(p.d) * 1.2)), { scale: 5 }) }); })); v.draw(() => { const p = piece(id); return p ? h('div.tk-see', h('div.big', face(p.d, p.d.n === 'one' || !p.d.n ? 300 : Math.min(360, (v.body.clientWidth || innerWidth) - 40))), h('p.sp-cap', { 'data-no-hans': '' }, [p.title, p.d.y, p.d.v && '面額 ' + p.d.v].filter(Boolean).join('・'))) : empty({ title: '這張郵票已經刪掉了' }); }); v.on(den.on(() => v.redraw())); });
export { dots };
