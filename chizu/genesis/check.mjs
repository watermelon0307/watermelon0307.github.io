// 測試：照規格自動把每個事件跑一遍（假資料、不連網），以及在真的畫面上檢查無障礙。結果都帶節點 id，編輯器可以跳過去改。
import { contrast, mix } from '../core/color.mjs';
import { compOf } from './catalog.mjs';
import { normalizeApp } from './normalize.mjs';
import { Runtime, quietUI } from './runtime.mjs';
import { itemTables } from './validate.mjs';
import { fakeRows } from './tables.mjs';
import { rowView } from './scope.mjs';
import { list, walkApp, walkSteps, eachStep, screens } from './spec.mjs';

// 名字是算式的就說是哪一種元件，不要把 {{…}} 給人看
const sayNode = (n, d) => n.name || [n.props?.text, n.props?.label, n.props?.title].find((v) => typeof v === 'string' && v && !v.includes('{{')) || d?.name || n.type;
const places = (spec) => screens(spec).map((s) => s.o);
const today = () => new Date().toLocaleDateString('sv');
/** 有哪些可以試的：每個元件的每個事件、頁打開、資料變動、動作、自動化不在這裡（它是 Flow 的） */
export function testsOf(spec) {
  const out = []; if (spec.on?.open?.length) out.push({ id: 'app.open', title: '打開應用', steps: spec.on.open, screen: null });
  for (const s of places(spec)) for (const ev of ['open', 'close']) if (s.on?.[ev]?.length) out.push({ id: `${s.id}.${ev}`, title: `「${String(s.title || '').includes('{{') ? s.id : s.title || s.id}」${ev === 'open' ? '打開' : '離開'}`, steps: s.on[ev], screen: s.id });
  walkApp(spec, (n, { screen }) => { const d = compOf(n.type); for (const [ev, steps] of Object.entries(n.on || {})) if (steps?.length && !(n.type === 'form' && n.props?.table && ev === 'done')) out.push({ id: `${n.id}.${ev}`, title: `${sayNode(n, d)}：${d?.events.find((e) => e.id === ev)?.name || ev}`, node: n.id, event: ev, screen: screen.id }); if (n.type === 'form' && n.props?.table) out.push({ id: `${n.id}.form`, title: `${n.name || '表單'}：填好送出`, node: n.id, form: n.props.table, screen: screen.id }); });
  for (const t of spec.tables) for (const ev of ['created', 'updated', 'deleted']) if (t.on?.[ev]?.length) out.push({ id: `${t.id}.${ev}`, title: `「${t.name}」${{ created: '新增了一筆', updated: '改了一筆', deleted: '刪了一筆' }[ev]}`, table: t.id, steps: t.on[ev] });
  // 要帶參數的動作，別的地方叫到它時會一起測到；單獨跑只能亂猜參數，會報假的錯
  const called = new Set(); walkSteps(spec, (steps) => eachStep(steps, (s) => s.do === 'run' && called.add(s.action)));
  for (const a of spec.actions || []) if (!list(a.args).length || !called.has(a.id)) out.push({ id: `action.${a.id}`, title: `動作「${a.name || a.id}」`, action: a.id, args: a.args });
  return out;
}
const guess = (n) => ({ number: 3, stepper: 2, slider: 30, rating: 4, date: today(), time: '09:30', check: true, toggle: true, daterange: { start: today(), end: today() }, tagfield: ['測試'], color: '#ffd66b' }[n.type] ?? (Array.isArray(n.props?.options) ? n.props.options[0]?.name ?? n.props.options[0] : '測試'));
/** 跑一個。每次都用全新的假資料，前一個刪掉的東西不會影響下一個 */
export async function runTest(app, t, { rows, answers, wait = 4000 } = {}) {
  const spec = normalizeApp(app).spec, ui = quietUI(answers), rt = new Runtime({ spec, memory: true, rows: rows || fakeRows(spec, 5), ui }), at = Date.now(), screen = places(spec).find((s) => s.id === t.screen), first = (id) => { const s = rt.table(id); return s?.items[0] ? { source: s, item: s.items[0] } : null; };
  const inOf = screen?.of ? first(screen.of) : null, params = inOf ? { id: inOf.item.id } : {}, dialog = spec.dialogs.some((d) => d.id === t.screen), errors = []; let form = null, ctx = { rt, screen: t.screen, params, node: t.node };
  try {
    if (screen) { if (dialog) rt.open(t.screen, params); else rt.show(t.screen, params, { replace: true }); form = rt.form(dialog ? rt.dialogs.peek().at(-1).key : 'p' + rt.page.peek().key + t.screen); ctx.form = form; walkApp({ ...spec, pages: [screen], dialogs: [] }, (n) => { if (n.bind?.startsWith('form.')) form.set(n.bind.slice(5), guess(n)); }); }
    const table = t.node && itemTables(spec).get(t.node), row = table && first(table); if (row) Object.assign(ctx, row, { index: 0 });
    const job = t.action ? rt.run(t.action, Object.fromEntries(list(t.args).map((a) => { const id = typeof a === 'string' ? a : a.id; return [id, /id$/i.test(id) ? guessId(rt, spec) : '測試']; })), ctx)
      : t.form ? submit(rt, spec, t, ctx) : t.table ? rt.play(t.steps, { ...ctx, ...first(t.table), event: { item: first(t.table) && rowView(first(t.table).source, first(t.table).item) } }, t.title) : t.steps ? rt.play(t.steps, ctx, t.title) : rt.fire(t.node, t.event, payload(rt, spec, t, row), ctx);
    let timer; await Promise.race([job, new Promise((_, no) => { timer = setTimeout(() => no(new Error('超過 4 秒還沒做完，可能停在某一步。')), wait); })]).finally(() => clearTimeout(timer)); await new Promise((r) => setTimeout(r));
  } catch (e) { errors.push(e.message); }
  for (const l of rt.log.peek()) if (l.kind === 'error' && !errors.includes(l.text)) errors.push(l.text); rt.stop();
  return { ...t, ok: !errors.length, errors, said: ui.said.filter(([k]) => k !== 'error'), did: rt.log.peek().filter((l) => l.kind === 'step').map((l) => l.step.do), ms: Date.now() - at };
}
const guessId = (rt, spec) => spec.tables.map((t) => rt.table(t.id)?.items[0]?.id).find(Boolean) || '';
function payload(rt, spec, t, row) { const n = nodeIn(spec, t.node), item = row ? rowView(row.source, row.item) : null, of = n.data?.table && rt.table(n.data.table), one = of?.items[0] ? rowView(of, of.items[0]) : null; return { value: { day: today(), change: guess(n) }[t.event] ?? guess(n), item: one || item || null, id: (one || item)?.id, right: true, values: {} }; }
const nodeIn = (spec, id) => { let hit = null; walkApp(spec, (n) => { if (n.id === id) hit = n; }); return hit; };
async function submit(rt, spec, t, ctx) { const s = rt.mustTable(t.form), n = nodeIn(spec, t.node), made = s.create({ title: '測試一筆' }); if (n.on?.done?.length) await rt.fire(t.node, 'done', { item: rowView(rt.table(t.form), made), values: { title: '測試一筆' } }, ctx); }
/** 全部跑一遍。onStep(第幾個, 全部, 結果) */
export async function runTests(app, { onStep, signal, rows, answers } = {}) { const spec = normalizeApp(app).spec, all = testsOf(spec), out = []; for (const [i, t] of all.entries()) { if (signal?.aborted) break; const r = await runTest(app, t, { rows, answers }); out.push(r); onStep?.(i + 1, all.length, r); } return out; }

// ---------- 無障礙（要有真的畫面） ----------
const parse = (c) => { let m = /^rgba?\(([^)]+)\)/.exec(c); if (m) { const v = m[1].split(/[\s,/]+/).map(parseFloat); return [v[0], v[1], v[2], v[3] ?? 1]; } m = /^color\(srgb ([^)]+)\)/.exec(c); if (m) { const v = m[1].split(/[\s/]+/).map(parseFloat); return [v[0] * 255, v[1] * 255, v[2] * 255, v[3] ?? 1]; } return null; };
const hex = ([r, g, b]) => '#' + [r, g, b].map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('');
/** 文字後面實際的底色。底下有圖片或漸層就回 null（量不準，不亂說） */
function backOf(el, root) { let over = null; for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.backgroundImage !== 'none') return null; const c = parse(s.backgroundColor); if (c && c[3] > 0) { const now = hex(c); if (c[3] >= 0.99) return over ? mix(now, over.c, over.a) : now; over = { c: now, a: c[3] }; } if (e === root.parentElement) break; } return null; }
// 按鈕在觸控裝置上會自己放大；用滑鼠的電腦量到的是縮小版，標準放寬，不然全是誤報
export const canMeasureTouch = () => matchMedia('(pointer: coarse)').matches;
const nameOf = (el) => (el.getAttribute('aria-label') || el.getAttribute('title') || el.labels?.[0]?.textContent || (el.getAttribute('aria-labelledby') && document.getElementById(el.getAttribute('aria-labelledby'))?.textContent) || el.closest('label')?.textContent || el.textContent || el.querySelector('img[alt]')?.alt || el.getAttribute('placeholder') || '').trim();
const gid = (el) => el.closest('[data-gid]')?.dataset.gid || null, short = (t) => (t.length > 14 ? t.slice(0, 14) + '…' : t);
/** 在 .gn 上檢查：名稱、圖片說明、點擊大小、字和底色的對比、左右超出 */
export function checkAccess(root) {
  const least = canMeasureTouch() ? 32 : 24;
  const out = [], seen = new Set(), add = (level, node, text, fix) => { const k = node + text; if (!seen.has(k)) { seen.add(k); out.push({ level, node, text, fix }); } }, shown = (e) => e.offsetParent && getComputedStyle(e).visibility !== 'hidden';
  for (const el of root.querySelectorAll('button,a[href],input:not([type=hidden]),textarea,select,[role=button],[role=switch],[role=checkbox]')) {
    if (!shown(el)) continue; const r = el.getBoundingClientRect(), t = nameOf(el), at = gid(el); if (!t) add('error', at, '有一個按鈕或輸入框沒有名稱，看不到畫面的人不知道它是什麼。', '在「內容」填無障礙名稱');
    const pad = getComputedStyle(el, '::after'), extra = pad.content !== 'none' && pad.position === 'absolute' ? Math.max(0, -parseFloat(pad.top) || 0) * 2 : 0, scale = r.width / (el.offsetWidth || 1) || 1; if (Math.min(r.width, r.height) / scale + extra < least && !el.closest('.cz-range,[role=grid],p,label,.gk-checks') && el.type !== 'range') add('warn', at, `「${short(t) || '按鈕'}」只有 ${Math.round(r.width / scale)}×${Math.round(r.height / scale)}，手指不好按。`, '加大尺寸，或改用一般大小的按鈕');
  }
  for (const img of root.querySelectorAll('.gn-n.is-image img')) if (!img.alt) add('warn', gid(img), '這張圖片沒有說明。', '在「內容」填圖片說明');
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = walk.nextNode())) {
    const t = n.data.trim(), el = n.parentElement; if (!t || !shown(el) || el.closest('.ic,[aria-hidden=true],svg,:disabled,.gn-drop,.is-off')) continue; const s = getComputedStyle(el), c = parse(s.color), bg = backOf(el, root); if (!c || !bg) continue;
    const size = parseFloat(s.fontSize), big = size >= 24 || (size >= 18.6 && +s.fontWeight >= 600), k = contrast(c[3] < 1 ? mix(bg, hex(c), c[3]) : hex(c), bg); if (k < (big ? 3 : 4.5) - 0.05) add(k < 3 ? 'error' : 'warn', gid(el), `「${short(t)}」和底色太接近（${k.toFixed(1)}，要 ${big ? 3 : 4.5} 以上），不容易看清楚。`, '把字調深，或換一個底色');
  }
  const page = root.querySelector('.gn-page'), body = root.querySelector('.gn-body'); if (page && body && page.scrollWidth > body.clientWidth + 1) { const wide = [...page.children].find((x) => x.scrollWidth > page.clientWidth + 1); add('warn', wide?.dataset.gid || null, '有東西比畫面寬，會被切到。', '改窄一點，或放進「橫向滑動」'); }
  if (page && !page.querySelector('h1,h2,h3') && !root.querySelector('.gn-head h1')) add('warn', null, '這一頁沒有標題，用螢幕閱讀器的人不知道自己在哪一頁。', '加一個標題，或顯示標題列');
  return out;
}

