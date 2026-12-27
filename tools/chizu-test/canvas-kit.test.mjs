// 畫布測試共用的開場（這個檔本身沒有測試項目）：在同源的空白頁裡放一張畫布，記錄所有回呼，並提供滑鼠、觸控、觸控筆的操作。
// 測試頁只在記憶體裡產生，不會留在 chizu/。
import {afterEach} from 'node:test';

// 測試共用一個瀏覽器，畫布的分頁只屬於當次測試。釋放前一次的動畫和繪圖記憶體。
const active=new Set();
afterEach(async()=>{
  const contexts=[...active];
  active.clear();
  await Promise.all(contexts.map(ctx=>ctx.close()));
});
const PAGE = (dark, extra) => `<!doctype html><html lang="zh-Hant" data-mode="${dark ? 'dark' : 'light'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>畫布測試</title>
<link rel="stylesheet" href="/chizu/css/tokens.css"><link rel="stylesheet" href="/chizu/css/themes.css"><link rel="stylesheet" href="/chizu/css/base.css"><link rel="stylesheet" href="/chizu/canvas/canvas.css">
<style>html,body{height:100%}#host{position:fixed;inset:0}${extra || ''}</style></head><body><div id="host"></div><button id="after">外面的按鈕</button></body></html>`;

/** 開一頁並建立畫布。options 是可序列化的設定；setup 是字串，在建立前執行，可以改 options（放函式用） */
export async function board(open, { size = 'desktop', dark = false, reduced = false, dsf = 1, doc = { nodes: [], edges: [], view: { x: 0, y: 0, zoom: 1 } }, options = {}, setup = '', css = '', init, permissions } = {}) {
  const page = await open({ path: '/chizu/canvas/canvas.css', size, dark, reduced, dsf, init, permissions });
  const ctx=page.context();
  active.add(ctx);
  ctx.once('close',()=>active.delete(ctx));
  await page.setContent(PAGE(dark, css), { waitUntil: 'load' });
  await page.evaluate(async ({ doc, options, setup }) => {
    const mod = await import('/chizu/canvas/surface.mjs'), log = (window.log = []);
    Object.assign(window, mod);
    const note = (name) => (...a) => { log.push([name, ...a.map((v) => (v instanceof DataTransfer ? { types: [...v.types], text: v.getData('text/plain'), files: [...v.files].map((f) => f.name) } : JSON.parse(JSON.stringify(v ?? null))))]); };
    const opt = { doc, onChange: note('change'), onSelect: note('select'), onOpen: note('open'), onContext: note('context'), onBlank: note('blank'), onTool: note('tool'), onEdit: note('edit'), onDropExternal: note('drop'), ...options };
    // eslint-disable-next-line no-new-func
    if (setup) new Function('opt', 'log', 'mod', setup)(opt, log, mod);
    window.s = mod.createSurface(document.getElementById('host'), opt);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  }, { doc, options, setup });
  return page;
}

export const frames = (page, n = 2) => page.evaluate((k) => new Promise((ok) => { const f = () => (k-- > 0 ? requestAnimationFrame(f) : ok()); f(); }), n);
/** 等鏡頭真的停下來（慣性、動畫都結束） */
export async function still(page) { await frames(page, 3); await page.waitForFunction(() => !window.s.el.classList.contains('is-moving')); }
export const calls = (page, name) => page.evaluate((k) => window.log.filter((l) => l[0] === k), name);
export const forget = (page) => page.evaluate(() => { window.log.length = 0; });
export const node = (page, id) => page.evaluate((k) => window.s.node(k), id);
export const selection = (page) => page.evaluate(() => window.s.selection);
/** 世界座標 → 頁面座標 */
export const at = (page, x, y) => page.evaluate(([a, b]) => { const p = window.s.toScreen(a, b), r = window.s.el.getBoundingClientRect(); return { x: p.x + r.left, y: p.y + r.top }; }, [x, y]);

/** 滑鼠拖曳：from、to 是世界座標。keys：拖曳時按著的修飾鍵；hold：放開前先停在這裡（回傳後還沒放開） */
export async function drag(page, from, to, { keys = [], steps = 8, button = 'left', hold = false } = {}) {
  const a = await at(page, ...from), b = await at(page, ...to);
  await page.mouse.move(a.x, a.y);
  for (const k of keys) await page.keyboard.down(k);
  await page.mouse.down({ button }); await page.mouse.move(b.x, b.y, { steps });
  await frames(page);
  if (hold) return async () => { await page.mouse.up({ button }); for (const k of keys) await page.keyboard.up(k); await frames(page); };
  await page.mouse.up({ button }); for (const k of keys) await page.keyboard.up(k);
  await frames(page);
  return null;
}
export async function click(page, x, y, opts = {}) { const p = await at(page, x, y); await page.mouse.click(p.x, p.y, opts); await frames(page); }
export async function grip(page, name, side) { const g = page.locator(`.cv-grip.is-on[data-grip="${name}"]${side ? `[data-side="${side}"]` : ''}`).first(), t = await g.evaluate((e) => { const m = new DOMMatrix(getComputedStyle(e).transform), r = window.s.el.getBoundingClientRect(); return { x: m.e + r.left, y: m.f + r.top }; }); return t; }
export async function dragFrom(page, p, dx, dy, { keys = [], steps = 8 } = {}) {
  await page.mouse.move(p.x, p.y); await page.mouse.down();
  for (const k of keys) await page.keyboard.down(k);
  await page.mouse.move(p.x + dx, p.y + dy, { steps }); await frames(page); await page.mouse.up();
  for (const k of keys) await page.keyboard.up(k);
  await frames(page);
}

/** 觸控：直接送出瀏覽器層級的觸控事件，能同時多指 */
export async function touches(page) {
  const cdp = await page.context().newCDPSession(page), on = new Map();
  // 每次只送「有變化的那幾根手指」：放開時送的是離開的那根，不是還留著的
  const send = (type, ids, timestamp) => cdp.send('Input.dispatchTouchEvent', { type, timestamp, touchPoints: ids.map((id) => ({ id, ...on.get(id), radiusX: 8, radiusY: 8, force: 0.5 })) });
  const api = {
    down: async (id, x, y) => { on.set(id, { x, y }); await send('touchStart', [id]); },
    move: async (id, x, y) => { on.set(id, { x, y }); await send('touchMove', [id]); },
    moveAll: async (list) => { for (const [id, x, y] of list) on.set(id, { x, y }); await send('touchMove', list.map((l) => l[0])); },
    up: async (id) => { await send('touchEnd', on.size > 1 ? [id] : []); on.delete(id); },
    cancel: async () => { on.clear(); await send('touchCancel', []); },
    tap: async (x, y) => { await api.down(0, x, y); await api.up(0); await frames(page); },
    // 手勢的時間由觸控事件帶進去，避免把測試機每次等待繪圖或傳輸的時間也算成手指停住。
    doubleTap: async (x, y) => {
      const t = Date.now() / 1000;
      on.set(0, { x, y });
      await Promise.all([
        send('touchStart', [0], t - .22), send('touchEnd', [], t - .16),
        send('touchStart', [0], t - .06), send('touchEnd', [], t)
      ]);
      on.delete(0);
      await frames(page);
    },
    flick: async (a, b) => {
      const t = Date.now() / 1000;
      on.set(0, a);
      await send('touchStart', [0], t - .084);
      for (let i = 1; i <= 6; i++) {
        on.set(0, { x: a.x + (b.x - a.x) * i / 6, y: a.y + (b.y - a.y) * i / 6 });
        await send('touchMove', [0], t - (7 - i) * .012);
      }
      await send('touchEnd', [], t);
      on.delete(0);
      await frames(page);
    },
    drag: async (a, b, { steps = 8, wait = 0, rest = 0 } = {}) => { await api.down(0, a.x, a.y); if (wait) await page.waitForTimeout(wait); for (let i = 1; i <= steps; i++) { await api.move(0, a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps); await page.waitForTimeout(8); } if (rest) await page.waitForTimeout(rest); await api.up(0); await frames(page); }
  };
  return api;
}
/** 觸控筆：有筆壓的指標事件 */
export async function pen(page) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, x, y, force) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !force ? 'none' : 'left', buttons: force ? 1 : 0, clickCount: type === 'mouseMoved' ? 0 : 1, pointerType: 'pen', force });
  return { down: (x, y, f = 0.5) => send('mousePressed', x, y, f), move: (x, y, f = 0.5) => send('mouseMoved', x, y, f), up: (x, y) => send('mouseReleased', x, y, 0) };
}
