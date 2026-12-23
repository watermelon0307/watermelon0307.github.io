// 從餘溫帶進來。按了才讀那邊的手帳，只讀不改；先列出會帶進什麼，選好再放進來。
import { html, useState } from '../../core/lib.mjs';
import { sheet, Btn, Toggle, Field, Empty, toast, loadCSS } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { isDate, today, dateOf } from '../../core/time.mjs';
import { addMood, allMoods } from '../mood/data.mjs';
import { PageView } from './page.mjs';
import { makeStroke } from './brushes.mjs';
import { inkEl } from './penmode.mjs';
import { stickerRatio, stickerOf } from './stickers.mjs';
import { newBook, elId, settle } from './data.mjs';
import { keepPhoto } from './photos.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const KEY = 'warmth.diary', S = 560 / 480, DX = (400 - 340 * S) / 2;                      // 那邊的紙是 340×480，等比放大後左右差一點點，置中
const FEEL = { happy: [5, '開心'], spark: [5, '雀躍'], calm: [4, '平靜'], miss: [3, '想念'], tired: [2, '疲憊'], blue: [2, '低落'] };
const STK = { bow: 'mark.bow', bow2: 'mark.bow', bow3: 'mark.bow', heart: 'mark.heart', star: 'mark.star', moon: 'sky.moon', cloud: 'sky.cloud', envelope: 'desk.envelope', cat: 'life.cat', bunny: 'fest.rabbit', berry: 'food.strawberry', cherry: 'plant.berries', cake: 'food.shortcake', macaron: 'food.donut', pudding: 'food.pudding', flower: 'mark.bloom', rose: 'plant.rose', leaf: 'mark.leafy', crown: 'mark.crown', note: 'life.note', sparkle: 'mark.spark', gem: 'mark.spark', ticket: 'life.ticket' };
const PEN = { fountain: 'fountain', gel: 'ball', pencil: 'pencil', brush: 'brush', marker: 'hilite', water: 'water', pastel: 'crayon', cream: 'crayon', outline: 'double' }, FRAME = { polaroid: 'polaroid', plain: 'white', film: 'film', stamp: 'stamp', circle: 'circle', round: 'round', torn: 'torn', tape: 'white' };
const PAPER = { cotton: 'coldpress', tracing: 'tracing', kraft: 'kraft', vintage: 'old', washi: 'cotton' }, RULE = { line: 'ruled-warm', grid: 'grid', dot: 'dots', dots: 'dots' };
const color = (c, d = '#3A342E') => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : d), n = (v, d) => (Number.isFinite(+v) ? +v : d);
const face = (s) => (/Serif|Song|Ming/i.test(s || '') ? 'serif' : /Huninn|Round|YuanTi/i.test(s || '') ? 'round' : /Sans|Inter/i.test(s || '') ? 'noto' : 'hand');
/** 紙上寫了「12月3日」就用那一天；沒寫就用本子開始的那一天 */
export function dayOf(items, made) {
  const y = made.slice(0, 4), T = today(); for (const it of items) { const m = it.k === 'text' && /(?:(20\d\d)\s*[年/.-]\s*)?(\d{1,2})\s*[月/.-]\s*(\d{1,2})\s*日?/.exec(it.t || ''); if (!m) continue; const d = `${m[1] || y}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`; if (isDate(d) && d <= T) return d; } return made;
}
/** 一頁換成這裡的格式。照片先留著原本的字串，真的要帶進來時才解開。lost＝沒有對應、留在那邊的東西 */
export function convert(pg, made = today()) {
  const els = [], photos = []; let lost = 0; const put = (it, w, h, more) => { const k = n(it.s, 1) * S; els.push({ id: elId(), x: n(it.x, 170) * S + DX - (w * k) / 2, y: n(it.y, 240) * S - (h * k) / 2, w: w * k, h: h * k, ...(n(it.r, 0) && { r: n(it.r, 0) }), ...(n(it.op, 1) < 1 && { o: n(it.op, 1) }), ...more }); };
  for (const it of pg.items || []) {
    if (!it || it.hide) continue; const w = n(it.w, 60), h = n(it.h, 60), k = n(it.s, 1) * S;
    if (it.k === 'text') { if (!String(it.t || '').trim()) continue; const size = Math.max(9, n(it.fs, 14) * k); put(it, w, h, { t: 'text', text: String(it.t), font: face(it.font), size, lh: Math.round(size * 1.5), color: color(it.c), ...(it.align === 'center' && { align: 'center' }) }); const e = els.at(-1); els[els.length - 1] = { ...settle(e), y: e.y }; }
    else if (it.k === 'photo') { if (!/^data:image\//.test(it.src || '')) { lost++; continue; } put(it, w, h, { t: 'photo', frame: FRAME[it.frame] || 'white', ...(it.cap && { cap: String(it.cap) }) }); photos.push([els.at(-1).id, it.src]); }
    else if (it.k === 'tape') put(it, w, h, { t: 'shape', k: 'rect', fill: color(it.c, '#FFE0A0'), o: 0.72 });
    else if (it.k === 'stk') { const s = STK[it.sk]; if (!s || !stickerOf(s)) { lost++; continue; } const ww = Math.max(18, w), hh = ww * stickerRatio(s); put(it, ww, hh, { t: 'sticker', s }); }
    else if (it.k === 'stamp' && it.st === 'date') put(it, w, w, { t: 'stamp', s: 'round', color: color(it.c, '#B24E43') });
    else if (it.k === 'ink') { const ss = (it.strokes || []).filter((x) => x?.b !== 'erase' && x?.pts?.length > 1).map((x) => makeStroke(x.pts.map((p, i) => ({ x: n(p[0], 0) * S + DX, y: n(p[1], 0) * S, p: p[2] == null ? 0.6 : p[2], t: p[3] || i * 8 })), { b: PEN[x.b] || 'ball', c: color(x.c), w: Math.max(0.8, n(x.sz, 2) * S) }, true)); if (ss.length) els.push(inkEl(ss)); }
    else lost++;
  }
  return { page: { date: dayOf(pg.items || [], made), style: 'cream', layout: null, paper: PAPER[pg.paper] && !RULE[pg.rule] ? PAPER[pg.paper] : pg.paper === 'kraft' ? 'kraft' : RULE[pg.rule] || 'ivory', elements: els, from: 'warmth:' + pg.id }, photos, lost };
}
/** 讀那邊存在這台裝置的手帳。沒有就回傳 null */
export function readWarmth(raw = localStorage.getItem(KEY)) {
  if (!raw) return null; let d; try { d = JSON.parse(raw); } catch { throw new Error('餘溫的手帳讀不出來，檔案可能壞了。先在餘溫打開看看。'); }
  const list = Array.isArray(d?.books) ? d.books : [], shut = (b) => !!(b.vault || b.priv || b.pin || b.pinh), had = new Set(store.all('journal').map((p) => p.from).filter(Boolean));
  const books = list.filter((b) => b && !shut(b)).map((b) => { const t = new Date(b.created || Date.now()), made = isNaN(t) ? today() : dateOf(t.toISOString()), pages = (b.pages || []).filter((p) => p?.items?.some((x) => (x.k === 'ink' ? x.strokes?.length : true)) && !had.has('warmth:' + p.id)); return { id: b.id, title: String(b.title || '手帳').slice(0, 40), sample: !!b.sample, made, pages: pages.map((p) => convert(p, made)) }; }).filter((b) => b.pages.length);
  const kept = new Set(allMoods().map((m) => m.date)), moods = Object.entries(d?.moods || {}).filter(([k, v]) => isDate(k) && k <= today() && FEEL[v?.m] && !kept.has(k)).map(([date, v]) => ({ date, value: FEEL[v.m][0], note: [FEEL[v.m][1], v.note].filter(Boolean).join('：') }));
  return { books, moods, locked: list.filter((b) => b && shut(b)).length };
}
const toFile = (src) => { const [, type, b64, body] = /^data:([^;,]+)[^,]*?(;base64)?,(.*)$/s.exec(src) || []; if (!type) throw new Error('照片讀不出來'); const s = b64 ? atob(body) : decodeURIComponent(body); return new File([Uint8Array.from(s, (c) => c.charCodeAt(0))], '餘溫的照片.' + (type.split('/')[1] || 'jpg').replace('jpeg', 'jpg'), { type }); };
/** 真的放進來。照片先存好，再一次寫進資料，復原只要一步 */
export async function bringIn({ books, moods }, onStep) {
  const total = books.reduce((s, b) => s + b.pages.length, 0); let i = 0, bad = 0; const ready = [];
  for (const b of books) { const pages = []; for (const p of b.pages) { let els = p.page.elements; for (const [id, src] of p.photos) { try { const { taken, ...ph } = await keepPhoto(toFile(src)); els = els.map((e) => (e.id === id ? { ...e, ...ph } : e)); } catch { bad++; } } pages.push({ ...p.page, elements: els }); onStep?.(++i, total); } ready.push([b, pages]); }
  store.tx('從餘溫帶進來', () => { for (const [b, pages] of ready) { const book = newBook({ title: b.title, style: 'cream' }); pages.forEach((p, order) => store.create('journal', { ...p, bookId: book.id, order })); } for (const m of moods) addMood(m.value, { date: m.date, note: m.note }); });
  return { pages: total, bad };
}
function Bring({ close }) {
  const [d, setD] = useState(null), [bad, setBad] = useState(''), [off, setOff] = useState(() => new Set()), [mood, setMood] = useState(true), [step, setStep] = useState(null);
  const read = () => { try { const x = readWarmth(); setD(x || { none: true }); if (x) setOff(new Set(x.books.filter((b) => b.sample).map((b) => b.id))); } catch (e) { setBad(e.message); } }, list = d?.books?.filter((b) => !off.has(b.id)) || [], n = list.reduce((s, b) => s + b.pages.length, 0), lost = list.reduce((s, b) => s + b.pages.reduce((t, p) => t + p.lost, 0), 0), moods = mood ? d?.moods || [] : [];
  const run = async () => { setStep([0, n]); try { const r = await bringIn({ books: list, moods }, (a, b) => setStep([a, b])); close(); toast(`帶進 ${r.pages} 頁了${r.bad ? `，有 ${r.bad} 張照片打不開` : ''}`, { undo: true }); go('#/journal/shelf'); } catch (e) { setStep(null); setBad(e.message || '沒有帶成功，再試一次。'); } };
  if (step) return html`<div class="jn-busy"><p>第 ${step[0]} 頁，共 ${step[1]} 頁</p><progress max=${step[1] || 1} value=${step[0]}></progress></div>`;
  if (!d) return html`<div class="jn-tray"><p>讀這台裝置上餘溫的手帳，選好要帶哪幾本再放進來。那邊的不會變。</p>${bad && html`<p class="jn-bad" role="alert">${bad}</p>`}<${Btn} kind="primary" block onClick=${read}>讀取</${Btn}></div>`;
  if (d.none || (!d.books.length && !d.moods.length)) return html`<${Empty} small icon="notebook" title=${d.none ? '這台裝置上沒有餘溫的手帳' : '沒有新的可以帶進來'} text=${d.locked ? `另外有 ${d.locked} 本上了鎖，不會列出來。` : d.none ? '要在同一個瀏覽器用過餘溫的手帳才讀得到。' : ''} />`;
  return html`<div class="jn-tray">${d.books.map((b) => html`<section key=${b.id} class="jn-from"><${Field} row label=${b.title} hint=${`${b.pages.length} 頁${b.sample ? '・範例本' : ''}`}><${Toggle} label=${`帶「${b.title}」進來`} on=${!off.has(b.id)} onChange=${(on) => { const s = new Set(off); on ? s.delete(b.id) : s.add(b.id); setOff(s); }} /></${Field}>${!off.has(b.id) && html`<div class="jn-strip">${b.pages.slice(0, 8).map((p, i) => html`<${PageView} key=${i} page=${p.page} w=${84} />`)}</div>`}</section>`)}
    ${d.moods.length > 0 && html`<${Field} row label="心情" hint=${`${d.moods.length} 天，放進心情盒`}><${Toggle} label="帶心情進來" on=${mood} onChange=${setMood} /></${Field}>`}
    <p class="jn-say">${['沒有寫日期的頁，會放在本子開始的那一天，之後可以改。', lost > 0 && `有 ${lost} 個貼紙或印章這裡沒有，不會帶過來。`, d.locked > 0 && `另外 ${d.locked} 本上了鎖，沒有列出來。`].filter(Boolean).join('')}</p>${bad && html`<p class="jn-bad" role="alert">${bad}</p>`}
    <${Btn} kind="primary" block disabled=${!n && !moods.length} onClick=${run}>${n ? `帶進 ${n} 頁` : '帶進心情'}</${Btn}></div>`;
}
export const askBring = () => sheet(({ close }) => html`<${Bring} close=${close} />`, { title: '從餘溫帶進來', size: 'm' }).done;
