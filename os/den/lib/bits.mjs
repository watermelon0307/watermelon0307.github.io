// 坑單各個畫面共用的控制：計數鍵、半顆星、日期、改進度、看完的那一張、放進清單。
import { h, svg, icon, name, nameOf, btn, chips, field, input, area, select, segmented, row, empty, waiting, broken } from '../../social/kit.mjs';
import { rpc, uuid } from '../../social/net.mjs';
import { go } from '../../social/go.mjs';
import { get, change } from './store.mjs';
import { STATES, UNITS, stateName, unitName, unitOf, countable, next, share, num, today, dayText, okDay, stars, verb } from './base.mjs';
import { cover } from './cover.mjs';

export const KIND_ICON = { anime: 'tv', manga: 'book-open', novel: 'book', series: 'clapperboard', film: 'film', game: 'gamepad', drama: 'headphones', music: 'music', other: 'bookmark' };
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');

/** 「小雨的坑單」「Haru 的坑單」：名字是英文字尾才空一格 */
export const whose = (p, tail) => { const n = nameOf(p); return [name(n), (/[\x21-\x7e\u00c0-\u024f]$/.test(n) ? ' ' : '') + tail]; };

/* ---------- 計數鍵：整顆是進度，按一下多一格 ---------- */
/** 一頁一頁、百分比的不適合加一：按了問「看到哪裡」 */
export const steps = (w) => countable(w) && w.unit !== 'page' && !(w.unit === 'custom' && w.unit_name === '%');
const burst = new Map(); let hot = '';   // 連按的時候，復原要回到第一下之前
export const full = (w) => countable(w) && w.total > 0 && (w.progress || 0) >= w.total;
/** 「第 13 集」「33 小時」 */
export const mark = (n, w) => (['hour', 'custom'].includes(w.unit || unitOf(w.kind)) ? `${num(n)} ${unitName(w)}` : `第 ${num(n)} ${unitName(w)}`);
export function bump(stage, id) {
  const w = get(id); if (!w) return; if (!countable(w) || full(w)) { finish(stage, id); return; } if (!steps(w)) { setProgress(stage, id); return; }
  const n = next(w), old = burst.get(id), was = old && Date.now() - old.at < 6500 ? old.was : { progress: w.progress || 0, state: w.state, started: w.started || null };
  burst.set(id, { at: Date.now(), was }); hot = id; setTimeout(() => { if (hot === id) hot = ''; }, 420); try { navigator.vibrate?.(6); } catch { /* 不支援 */ }
  change(id, { progress: n, ...(w.state !== 'doing' && w.state !== 'done' ? { state: 'doing' } : {}), ...(!w.started && !w.progress ? { started: today() } : {}) }, 900);
  if (w.total && n >= w.total) { setTimeout(() => { const x = get(id); if (x && full(x) && x.state !== 'done') finish(stage, id, was); }, still() ? 0 : 620); return; }
  stage.toast(`看到${mark(n, w)}`.replace('看到', { 看: '看到', 玩: '玩了', 聽: '聽到' }[verb(w.kind)]), { action: { label: '復原', run: () => { burst.delete(id); change(id, was, 0); } } });
}
/** 計數鍵。size：s 封面底下、l 作品頁 */
export function tally(stage, w, { size = 's' } = {}) {
  const can = countable(w), done = full(w), ask = can && !done && !steps(w), n = w.progress || 0, glyph = !can || done ? 'check' : ask ? 'pencil' : 'plus', roll = hot === w.id;
  const text = !can ? h('b.dl-key-t', verb(w.kind) + '完了') : [h('b.dl-key-n', { key: 'n' + n, class: [roll && 'roll', String(num(n)).length > 3 && 'long'] }, num(n)), h('span.dl-key-u', (w.total ? '／' + num(w.total) : '') + (unitName(w) === '%' ? '%' : ' ' + unitName(w)))];
  return h('button.dl-key', { key: 'key' + w.id, class: [size, done && 'full'], style: { '--p': can ? share(w) : 0 }, 'aria-label': `《${w.title}》` + (!can || done ? verb(w.kind) + '完了' : ask ? '改進度，現在' + mark(n, w) : verb(w.kind) + '完' + mark(next(w), w)), ...hold((el) => keyMenu(stage, w.id, el), () => bump(stage, w.id)) },
    h('i.dl-key-f'), h('span.dl-key-x', text), h('span.dl-key-p', roll && h('i', { key: 'ring' + n }), icon(glyph)));
}
function keyMenu(stage, id, el) {
  const w = get(id); if (!w) return; const was = { progress: w.progress || 0, state: w.state };
  stage.menu(el, [countable(w) && { icon: 'pencil', label: '改成第幾' + (['hour', 'custom'].includes(w.unit) ? '…' : unitName(w)), run: () => setProgress(stage, id) }, countable(w) && w.progress > 0 && steps(w) && { icon: 'undo', label: '退一' + unitName(w), run: () => { change(id, { progress: next(w, -1) }, 200); stage.toast('退回' + mark(next(w, -1), w), { action: { label: '復原', run: () => change(id, was, 0) } }); } }, { icon: 'circle-check', label: verb(w.kind) + '完了', run: () => finish(stage, id) }, { icon: 'hourglass', label: '先擱著', run: () => setState(stage, id, 'hold') }].filter(Boolean));
}
/** 按住不放叫 fn(節點)，輕點還是 tap（iPhone 沒有右鍵，要自己數時間）。把回傳的東西攤進屬性裡 */
export function hold(fn, tap) {
  return {
    onclick: (e) => { const el = e.currentTarget; if (el.__held) { el.__held = false; return; } tap?.(e); },
    ref: (el) => {
      el.__hold = fn; if (el.__holding) return; el.__holding = true; let t = 0, x = 0, y = 0; const off = () => clearTimeout(t), go = () => { el.__held = true; el.__hold(el); };
      el.addEventListener('pointerdown', (e) => { el.__held = false; x = e.clientX; y = e.clientY; off(); if (e.button === 0) t = setTimeout(go, 480); });
      el.addEventListener('pointermove', (e) => { if (Math.hypot(e.clientX - x, e.clientY - y) > 9) off(); }); for (const k of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(k, off);
      el.addEventListener('contextmenu', (e) => { e.preventDefault(); off(); if (!el.__held) { go(); setTimeout(() => { el.__held = false; }, 500); } });
    }
  };
}

/* ---------- 星星：半顆一格，可以用滑的 ---------- */
const STAR = 'M24 4.6l5.9 12.3 13.5 1.8-9.9 9.4 2.5 13.4L24 35l-12 6.5 2.5-13.4-9.9-9.4 13.5-1.8z';
const five = () => svg('svg', { viewBox: '0 0 264 48', 'data-so': '', 'aria-hidden': 'true' }, [0, 1, 2, 3, 4].map((i) => svg('path', { d: STAR, transform: `translate(${i * 54} 0)` })));
/** value 1–10（半顆星一格），0＝還沒評 */
export function rate(value, onchange, o = {}) {
  const v = value || 0, set = (el, n) => { el.style.setProperty('--v', n / 10); el.__n = n; const t = el.parentNode?.querySelector('.dl-rate-n'); if (t) t.textContent = stars(n) || '—'; };
  const read = (el, e) => { const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width; return x < 0.035 ? 0 : Math.max(1, Math.min(10, Math.ceil(x * (264 / 270) * 10 + 0.02))); };
  const box = h('div.dl-stars', { role: 'slider', tabindex: '0', 'aria-label': o.label || '評分', 'aria-valuemin': 0, 'aria-valuemax': 5, 'aria-valuenow': v / 2, 'aria-valuetext': v ? stars(v) + ' 顆星' : '還沒評', style: { '--v': v / 10 }, 'data-no-press': '',
    onpointerdown: (e) => { const el = e.currentTarget; el.__drag = e.pointerId; el.__was = v; try { el.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ } set(el, read(el, e)); },
    onpointermove: (e) => { const el = e.currentTarget; if (el.__drag === e.pointerId) set(el, read(el, e)); },
    onpointerup: (e) => { const el = e.currentTarget; if (el.__drag !== e.pointerId) return; el.__drag = null; const n = el.__n; onchange(n === el.__was && Math.abs(e.movementX || 0) < 2 ? 0 : n); },
    onpointercancel: (e) => { const el = e.currentTarget; el.__drag = null; set(el, v); },
    onkeydown: (e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (d) { e.preventDefault(); onchange(Math.max(0, Math.min(10, v + d))); } else if (e.key === 'Home' || e.key === 'Delete') { e.preventDefault(); onchange(0); } else if (e.key === 'End') { e.preventDefault(); onchange(10); } } }, h('span.off', five()), h('span.on', five()));
  return h('div.dl-rate', { key: o.key || 'rate' }, box, h('b.dl-rate-n', { class: !v && 'none' }, stars(v) || '—'));
}
/** 不能按的一排星 */
export const starRow = (r) => h('span.dl-stars.s', { style: { '--v': (r || 0) / 10 }, 'aria-hidden': 'true' }, h('span.off', five()), h('span.on', five()));
/** 小小的分數：4.5 加一顆星 */
export const score = (r) => (r > 0 ? h('span.dl-score', { 'aria-label': stars(r) + ' 顆星' }, stars(r), icon('star', 'fill')) : null);

/* ---------- 日期：記得多少寫多少 ---------- */
/** 回傳 'YYYY-MM-DD'、'YYYY-MM'、'YYYY'、''（不寫），取消是 null。exact＝一定要有哪一天 */
export async function pickDay(stage, { title, value = '', exact = false } = {}) {
  const now = today(), y0 = +now.slice(0, 4); let how = exact || !value || value.length === 10 ? 'd' : value.length === 7 ? 'm' : 'y', d = value.length === 10 ? value : now, y = +(value.slice(0, 4) || y0), m = +(value.slice(5, 7) || now.slice(5, 7)), err = '';
  const years = Array.from({ length: 90 }, (_, i) => [y0 - i, y0 - i + ' 年']);
  const s = stage.sheet({ title, body: () => [
    !exact && segmented([['d', '記得哪一天'], ['m', '記得月份'], ['y', '只記得年份']], how, (v) => { how = v; err = ''; s.redraw(); }, { name: 'dl-day' }),
    h('div.dl-day', { key: how }, how === 'd' ? field('日期', input({ type: 'date', value: d, oninput: (v) => { d = v; err = ''; } }), { error: err }) : field(how === 'm' ? '年月' : '年份', h('div.dl-day-2', { id: 'dl-ym' }, select(years, y, (v) => { y = +v; }, { label: '年' }), how === 'm' && select(Array.from({ length: 12 }, (_, i) => [i + 1, i + 1 + ' 月']), m, (v) => { m = +v; }, { label: '月' }))))
  ], foot: () => [value && !exact && btn('不寫日期', () => s.close(''), { kind: 'ghost' }), btn('就是這天', () => ok(), { kind: 'main' })] });
  const ok = () => { const v = how === 'd' ? d : how === 'm' ? y + '-' + String(m).padStart(2, '0') : String(y); if (!okDay(v)) { err = '這個日期不對'; s.redraw(); return; } s.close(v); };
  const r = await s.done; return typeof r === 'string' ? r : null;
}
const yesterday = () => today(new Date(Date.now() - 864e5));
/** 今天、昨天、其他日子、不記得（exact 沒有這一格） */
export function dayChips(stage, value, onchange, { title = '哪一天', none = '不記得', exact = false } = {}) {
  const other = value && value !== today() && value !== yesterday();
  return chips([['t', '今天'], ['y', '昨天'], ['o', other ? dayText(value) : '其他日子'], ...(exact ? [] : [['', none]])], value === today() ? 't' : value === yesterday() ? 'y' : other ? 'o' : '', async (k) => { if (k === 'o' || (k == null && other)) { const v = await pickDay(stage, { title, value: other ? value : '', exact }); if (v != null) onchange(v); } else if (k != null) onchange(k === 't' ? today() : k === 'y' ? yesterday() : ''); }, { label: title, off: true });
}

/* ---------- 改狀態、改進度、看完 ---------- */
export const stateBar = (value, kind, onchange, o = {}) => segmented(STATES.map(([k]) => [k, stateName(k, kind)]), value, onchange, { name: 'dl-state', label: '狀態', ...o });
/** 換狀態，順手補上看得出來的日期；看完另外問評分 */
export function setState(stage, id, to) {
  const w = get(id); if (!w || w.state === to) return; const was = { state: w.state, started: w.started || null, finished: w.finished || null, progress: w.progress || 0 };
  if (to === 'done') { finish(stage, id, was); return; }
  change(id, { state: to, ...(to === 'doing' && !w.started ? { started: today() } : {}) }, 200);
  stage.toast('移到' + stateName(to, w.kind), { action: { label: '復原', run: () => change(id, was, 0) } });
}
/** 「看到第 12 集，共 28 集」：像句子一樣填 */
export async function setProgress(stage, id) {
  const w = get(id); if (!w) return; let p = num(w.progress || 0), t = w.total ? num(w.total) : '', u = w.unit || unitOf(w.kind), un = w.unit_name || '';
  const view = () => ({ ...w, unit: u, unit_name: un }), clean = (v) => Math.max(0, Math.min(99999, Math.round((parseFloat(v) || 0) * 10) / 10));
  const s = stage.sheet({ title: '進度', body: () => { const each = !['hour', 'custom'].includes(u), name = unitName(view());
    return [h('div.dl-say', h('label', h('span', each ? { 看: '看到第', 玩: '玩到第', 聽: '聽到第' }[verb(w.kind)] : '已經'), input({ key: 'p', type: 'text', mode: 'decimal', value: p, max: 7, label: '進度', oninput: (v) => { p = v; }, onenter: () => ok() }), h('span', name)), h('label', h('span', '總共'), input({ key: 't', type: 'text', mode: 'decimal', value: t, max: 7, placeholder: '不知道', label: '總數', oninput: (v) => { t = v; }, onenter: () => ok() }), h('span', name))),
      h('div.dl-units', { key: 'u', style: { marginTop: '18px' } }, chips(UNITS, u, (v) => { u = v; s.redraw(); }, { label: '單位' })), u === 'custom' && h('div', { key: 'un', style: { marginTop: '14px' } }, input({ value: un, max: 6, placeholder: '單位，例如 關、集數、%', label: '自訂單位', oninput: (v) => { un = v; } }))]; },
  focus: '.dl-say input', foot: () => [btn('記下', () => ok(), { kind: 'main' })] });
  s.body.querySelector('.dl-say input')?.select?.();
  const ok = () => { const total = clean(t), progress = total ? Math.min(total, clean(p)) : clean(p), was = { progress: w.progress || 0, total: w.total || null, unit: w.unit, unit_name: w.unit_name || null, state: w.state };
    s.close(); change(id, { progress, total: total || null, unit: u, unit_name: u === 'custom' ? un.trim() || null : null, ...(progress && w.state === 'want' ? { state: 'doing', started: w.started || today() } : {}) }, 0);
    if (total > 1 && progress >= total && w.state !== 'done') finish(stage, id, was); else stage.toast('記下了', { action: { label: '復原', run: () => change(id, was, 0) } }); };
}
/** 看完的那一張：評分、哪一天、一句話。was＝復原要回到的樣子 */
export async function finish(stage, id, was) {
  const w = get(id); if (!w) return; was ||= { state: w.state, progress: w.progress || 0, finished: w.finished || null, started: w.started || null }; was = { ...was, finished: w.finished || null, rating: w.rating || null, say: w.say || null };
  let r = w.rating || 0, say = w.say || '', day = w.finished || (['doing', 'hold'].includes(w.state) || was.state === 'doing' ? today() : ''); const v = verb(w.kind);
  const save = (extra) => { s.close(extra || true); change(id, { state: 'done', ...(w.total ? { progress: w.total } : {}), rating: r || null, say: say.trim() || null, finished: day || null }, 0); };
  const s = stage.sheet({ title: v + '完了', body: () => [
    h('div.dl-fin', cover(w, { size: 74 }), h('div', h('b.so-clip3', w.title), rate(r, (n) => { r = n; s.redraw(); }))),
    h('div', { key: 'say', style: { marginTop: '20px' } }, field('一句短評', area({ value: say, max: 300, rows: 1, placeholder: '選填', oninput: (t) => { say = t; } }))),
    h('div', { key: 'day', style: { marginTop: '18px' } }, h('p.dl-lab', v + '完的日子'), dayChips(stage, day, (x) => { day = x; s.redraw(); }, { title: v + '完的日子' }))
  ], foot: () => [btn('發動態', () => save('post'), { icon: 'send', class: 'fit' }), btn('收進' + stateName('done', w.kind), () => save(), { kind: 'main' })] });
  const out = await s.done; if (!out) return; if (out === 'post') { go(stage, 'compose', { type: 'progress', card: { t: 'work', id } }); return; }
  stage.toast('收好了', { action: { label: '復原', run: () => change(id, was, 0) } });
}

/* ---------- 放進清單 ---------- */
/** 挑一張我的清單，把作品放進去；也可以新開一張 */
export async function addTo(stage, ids) {
  let lists = null, error = null; const load = () => { error = null; return rpc('lists').then((r) => { lists = r.lists; s.redraw(); }, (e) => { error = e; s.redraw(); }); };
  const { listCover } = await import('./listcover.mjs');
  const s = stage.sheet({ title: '放進清單', body: () => (!lists ? (error ? broken(error, load) : waiting()) : [lists.length ? h('div.so-list.flat', lists.map((l) => row({ key: l.id, lead: listCover(l, { size: 40 }), title: l.title, sub: l.n + ' 部', chevron: false, onclick: stage.run(async () => { const r = await rpc('list_add', { p_id: l.id, p_works: ids.slice(0, 300) }); s.close(); stage.toast(!r.n ? '已經在「' + l.title + '」裡了' : '放進「' + l.title + '」了', { action: { label: '打開', run: () => go(stage, 'list', { id: l.id }) } }); }) }))) : empty({ small: true, icon: 'list', title: '還沒有清單', text: '把想推薦的排成一張，放上封面。' })]), foot: () => [btn('新的清單', stage.run(async () => {
    const title = await stage.ask({ title: '清單的名字', max: 40, placeholder: '入坑指南', allowEmpty: false, ok: '建立' }); if (!title) return;
    const id = uuid(); await rpc('list_save', { p_id: id, p_list: { title, items: [] } }); if (ids.length) await rpc('list_add', { p_id: id, p_works: ids.slice(0, 300) }); s.close(); go(stage, 'list', { id }); }), { icon: 'plus', kind: lists?.length ? 'ghost' : 'main' })] });
  load(); await s.done;
}
