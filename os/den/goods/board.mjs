// 虛擬收藏的編輯器：痛包、書櫃、票根簿、郵票冊共用。美術在各自的檔案裡，這裡管拖、轉、縮、對齊、上下層、復原、自動儲存。
//   K（一種收藏）＝ { key, name, W, size(body)→高, blank(), back(g,body), front(g,body), clip(body)→svg path|null, sprite(it,body)→{w,h,photo,draw(g,im)},
//                    label(it), tabs:[{id,label,icon,draw(ed)}], tools(ed,it), pose?(body,held)→Map, drag?(ed,it,x,y), drop?(ed,it), max }
// 座標一律用板子的單位（寬 1000），x、y 是中心；角度是弧度。畫面多大都換算回來，平板放大也不會偏。
import { h, icon, iconBtn, paint, range, css, waiting, broken } from '../../social/kit.mjs';
import { rpc, uuid } from '../../social/net.mjs';
import { vault as disk, putMedia, save } from '../../social/media.mjs';
import { pickAudience, audienceIcon, audienceText } from '../../social/audience.mjs';
import { book, open, follow } from './store.mjs';
import { canvas, photo, fonts, bytes } from './ink.mjs';

export const uidOf = () => Math.random().toString(36).slice(2, 8);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), clone = (x) => JSON.parse(JSON.stringify(x)), DEG = Math.PI / 180;
const dpr = () => Math.min(3, window.devicePixelRatio || 1) * (document.documentElement.classList.contains('wos-wide') ? 1.35 : 1);
const near = (r) => { const t = Math.round(r / (90 * DEG)) * 90 * DEG; return Math.abs(r - t) < 4 * DEG ? t : r; };
const norm = (r) => { let a = r % (Math.PI * 2); if (a > Math.PI) a -= Math.PI * 2; if (a < -Math.PI) a += Math.PI * 2; return +a.toFixed(4); };
const own = (it) => ({ x: it.x, y: it.y, r: it.r || 0, s: it.s || 1 });
const poses = (K, body, held) => (K.pose ? K.pose(body, held) : new Map(body.items.map((it) => [it.id, own(it)])));
const PAD = 26;

/** 存著的內容先洗過再畫：別人的、舊版的，都可能少欄位或塞了怪東西 */
export function wash(K, x) { const raw = x && typeof x === 'object' ? x : {}, d = K.clean({ ...K.blank(), ...raw }), seen = new Set(); d.items = (Array.isArray(raw.items) ? raw.items : []).filter((it) => it && typeof it === 'object' && typeof it.id === 'string' && it.id && !seen.has(it.id) && seen.add(it.id)).slice(0, K.max || 80).map((it) => K.fix(it, d)).filter(Boolean); return d; }
/** 整張畫出來：存圖、封面、給別人看的都走這裡 */
export const frameOf = (K, body) => K.frame?.(body) || { x: 0, y: 0, w: K.W, h: K.size(body) };
export async function render(K, body, scale = 1) {
  await fonts(); const f = frameOf(K, body), ids = [...new Set(body.items.flatMap((it) => (it.m ? [it.m] : [])))], ims = new Map(await Promise.all(ids.map(async (id) => [id, await photo(id)]))), k = Math.min(scale, Math.sqrt(15.5e6 / (f.w * f.h))), c = canvas(f.w * k, f.h * k), g = c.getContext('2d'); g.scale(k, k); g.translate(-f.x, -f.y); (K.room || K.back)(g, body, f); const at = poses(K, body), clip = K.clip?.(body);
  g.save(); if (clip) g.clip(new Path2D(clip)); for (const it of body.items) { const p = at.get(it.id); if (!p) continue; g.save(); g.translate(p.x, p.y); g.rotate(p.r || 0); g.scale(p.s || 1, p.s || 1); K.sprite(it, body).draw(g, ims.get(it.m) || null); g.restore(); } g.restore(); K.front?.(g, body); return c;
}
/** 點在圖上的哪一件：px、py 是圖的寬高比例 0–1 */
export function touchAt(K, body, px, py) { const f = frameOf(K, body), x = f.x + px * f.w, y = f.y + py * f.h, at = poses(K, body); for (let i = body.items.length - 1; i >= 0; i--) { const it = body.items[i], p = at.get(it.id); if (!p) continue; const s = K.sprite(it, body), t = -(p.r || 0), dx = x - p.x, dy = y - p.y, u = (dx * Math.cos(t) - dy * Math.sin(t)) / (p.s || 1), w = (dx * Math.sin(t) + dy * Math.cos(t)) / (p.s || 1); if (Math.abs(u) <= s.w / 2 && Math.abs(w) <= s.h / 2) return it; } return null; }
export async function snapshot(stage, K, body, title) { const c = await render(K, body, 2.4), b = await bytes(c); c.width = c.height = 0; if (await save(b, (title || K.name).replace(/[\\/:*?"<>|]/g, ' ').slice(0, 40) + '.png', 'image/png')) stage.toast('圖片存好了'); }

// ---------- 這台裝置上的草稿 ----------
const keyOf = (id) => 'den:page:' + id;
/** 一頁的內容：先看這台有沒有還沒送出去的，再跟伺服器拿 */
export async function pageBody(id, meta) { const old = await disk.get('kv', keyOf(id)); if (old && (old.dirty || (meta && old.ver === meta.ver))) return old; const r = await rpc('vault_one', { p_id: id }), v = { body: r.row.body, ver: r.row.ver, title: r.row.title }; disk.set('kv', keyOf(id), v); return { ...v, row: r.row }; }

/** 打開編輯器。o：{ id 舊的那一頁, body 新的從這裡開始, title } */
export function edit(stage, K, o = {}) {
  return stage.push((v) => {
    css(import.meta.url, '../goods.css'); v.el.classList.add('dg-edit'); const pid = o.id || uuid();
    let b = book(), meta = b.pages.get(pid) || null, body = null, title = o.title ?? meta?.title ?? '', ver = 0, error = null, state = '', sel = null, tab = K.tabs[0].id, k = 1, H = 0, back = [], next = [], timer = 0, dirty = false, art = false, sending = null, held = null, only = 0;
    const nodes = new Map(), area = h('div.dg-area', { tabindex: '-1' }), bg = h('canvas.dg-bg', { 'aria-hidden': 'true' }), fg = h('canvas.dg-fg', { 'aria-hidden': 'true' }), box = h('div.dg-items', { 'data-audit': 'off' }), over = h('div.dg-over'), room = h('canvas.dg-room', { 'aria-hidden': 'true' }), board = h('div.dg-board', { role: 'group', 'aria-label': K.name + '，按 Tab 選東西，方向鍵移動' }, bg, box, fg, over), dock = h('div.dg-dock'), said = h('div.so-sr', { role: 'status', 'aria-live': 'polite' });
    const frame = h('div.dg-sel', { hidden: true }, h('button.dg-turn', { 'aria-label': '拖著旋轉和縮放', tabindex: '-1' }, icon('rotate', 16))), gx = h('i.dg-gx', { hidden: true }), gy = h('i.dg-gy', { hidden: true }); over.append(gx, gy, frame); area.append(room, board);

    // ---------- 給各種收藏用的把手 ----------
    const ed = {
      stage, v, get book() { return b; }, get body() { return body; }, get sel() { return sel && body.items.find((x) => x.id === sel); }, get k() { return k; }, get H() { return H; }, pid, board,
      /** 改一下再畫；every＝先記住現在的樣子，可以復原 */
      set(fn, { bg: base = false, quiet = false } = {}) { if (!quiet) mark(); fn(body); if (base) { H = 0; fit(); } draw(); touch(); redraw(); },
      patch(id, x, q) { ed.set((d) => { const it = d.items.find((y) => y.id === id); if (it) Object.assign(it, x); for (const [a, c] of Object.entries(it || {})) if (c === undefined) delete it[a]; }, q); },
      add(it, { select = true } = {}) { if (body.items.length >= (K.max || 80)) { stage.toast('這一頁放滿了，再開一頁'); return null; } const x = { id: uidOf(), ...it }; ed.set((d) => d.items.push(x)); if (select) pickOne(x.id); nodes.get(x.id)?.classList.add('new'); setTimeout(() => nodes.get(x.id)?.classList.remove('new'), 400); return x; },
      remove(id = sel) { const it = body.items.find((x) => x.id === id); if (!it) return; ed.set((d) => { d.items = d.items.filter((x) => x.id !== id); K.gone?.(d, it); }); pickOne(null); stage.toast('拿掉了', { action: { label: '復原', run: () => undo() } }); },
      select: (id) => pickOne(id), tab: (id) => { tab = id; pickOne(null); redraw(); }, redraw: () => redraw(), say: (t) => paint(said, t), refresh: () => { nodes.forEach((n) => { n.__sig = ''; }); draw(); }
    };

    // ---------- 記住、復原 ----------
    const mark = () => { back.push(JSON.stringify(body)); if (back.length > 60) back.shift(); next = []; bar(); };
    const hop = (from, to) => { if (!from.length) return; to.push(JSON.stringify(body)); body = JSON.parse(from.pop()); if (sel && !body.items.some((x) => x.id === sel)) pickOne(null); H = 0; fit(); draw(); touch(); bar(); redraw(); };
    const undo = () => hop(back, next), redo = () => hop(next, back);
    const bar = () => { v.title(title || K.name, { sub: { '': '', wait: '儲存中', ok: '已儲存', off: '先存在這台裝置', bad: '沒有存到，等一下再試' }[state] }); v.right(iconBtn('undo', '復原', undo, { disabled: !back.length }), iconBtn('redo', '重做', redo, { disabled: !next.length }), iconBtn('more', '更多', (e) => more(e.currentTarget))); };
    /** 有改動：這台馬上記，停手一秒多再送 */
    const touch = () => { dirty = art = true; only = 0; disk.set('kv', keyOf(pid), { body, ver, title, dirty: true }); clearTimeout(timer); timer = setTimeout(() => send(), 1300); if (state !== 'wait') { state = 'wait'; bar(); } };
    const send = async (extra = {}) => {
      clearTimeout(timer); if (sending) { await sending; if (!dirty && !Object.keys(extra).length) return; } const was = JSON.stringify(body); dirty = false;
      sending = (async () => { try { const r = await b.putPage({ id: pid, kind: K.key, title, body, ver, ...extra }); if (r.newer) { await clash(r.row); return; } ver = r.row.ver; meta = b.pages.get(pid); if (JSON.stringify(body) === was) { state = 'ok'; disk.set('kv', keyOf(pid), { body, ver, title }); } } catch (e) { dirty = true; state = e.code === 'NET' ? 'off' : 'bad'; if (e.code !== 'NET') { if (v.alive) stage.fail(e); } else if (v.alive) { clearTimeout(timer); timer = setTimeout(() => send(), 15000); } } })();
      await sending; sending = null; if (v.alive) bar();
    };
    /** 別台裝置先改過了：問要留哪一份，不偷偷蓋掉 */
    const clash = async (row) => { ver = row.ver; if (!v.alive || only) return; const c = await stage.choose({ title: '另一台裝置也改過這一頁', items: [{ id: 'mine', icon: 'smartphone', title: '用這台的' }, { id: 'theirs', icon: 'monitor', title: '用另一台的' }] }); if (c === 'theirs') { back.push(JSON.stringify(body)); body = tidy(row.body); title = row.title; H = 0; fit(); draw(); state = 'ok'; disk.set('kv', keyOf(pid), { body, ver, title }); bar(); redraw(); } else { only = 1; dirty = true; await b.putPage({ id: pid, kind: K.key, title, body, ver }).then((r) => { ver = r.row.ver; state = 'ok'; dirty = false; }); } };
    /** 離開時：把還沒送的送完，再做一張封面 */
    const leave = async () => { clearTimeout(timer); if (!body || !art) return; const shot = clone(body); try { if (dirty || sending) await send(); const c = await render(K, shot, .56), w = c.width, hh = c.height, file = await bytes(c, 'image/jpeg', .86); c.width = c.height = 0; await b.putPage({ id: pid, cover: await putMedia(file, { name: 'cover.jpg', w, h: hh }) }); } catch (e) { if (e.code !== 'NET') console.warn('[den] 封面', e.message); } };

    // ---------- 大小 ----------
    function fit() {
      const w = area.clientWidth, hh = area.clientHeight - (K.lift || 0); if (!w || !hh || !body) return; const full = K.size(body), a = (w - 2 * (K.edge ?? 14)) / K.W, z = (hh - (K.room ? 0 : 28)) / full, n = K.tall && z < a * .62 ? a : Math.min(a, z); if (Math.abs(n - k) < .0005 && H === full) return; k = n; H = full; board.classList.toggle('roll', full * k > hh);
      board.style.width = K.W * k + 'px'; board.style.height = H * k + 'px'; const clip = K.clip?.(body); if (clip) { const q = k; box.style.clipPath = `path("${scalePath(clip, q)}")`; } else box.style.clipPath = ''; base(); nodes.forEach((n) => { n.__sig = ''; }); draw();
    }
    const base = () => {
      const d = dpr(), far = K.room && !board.classList.contains('roll'); room.hidden = !far; if (far) { const w = area.clientWidth, hh = area.clientHeight; room.width = Math.round(w * d); room.height = Math.round(hh * d); const x = (w - K.W * k) / 2, y = K.lift ? hh - K.lift - H * k : (hh - H * k) / 2, g = room.getContext('2d'); g.scale(k * d, k * d); g.translate(x / k, y / k); K.room(g, body, { x: -x / k, y: -y / k, w: w / k, h: hh / k }); }
      for (const [c, fn] of [[bg, far ? null : K.back], [fg, K.front]]) { c.hidden = !fn; if (!fn) continue; c.width = Math.round(K.W * k * d); c.height = Math.round(H * k * d); const g = c.getContext('2d'); g.scale(k * d, k * d); fn(g, body); }
    };
    const redress = () => { base(); };
    ed.redress = redress;

    // ---------- 每一件 ----------
    const near0 = (it) => K.sprite(it, body);
    function put(it, p, z) {
      let n = nodes.get(it.id); if (!n) { n = h('div.dg-it', { role: 'button', tabindex: '0' }, h('canvas')); n.__id = it.id; nodes.set(it.id, n); n.addEventListener('keydown', keys); n.addEventListener('focus', () => { if (!held && sel !== it.id && n.matches(':focus-visible')) pickOne(it.id); }); }
      const s = near0(it), label = (K.label?.(it) || '一件') + (z != null ? '，第 ' + (z + 1) + ' 層' : ''); if (n.__label !== label) { n.setAttribute('aria-label', label); n.__label = label; } n.setAttribute('aria-pressed', String(sel === it.id)); n.__s = s; n.__p0 = p;
      const lift = held?.id === it.id && K.pose; n.style.transform = `translate3d(${p.x * k}px, ${p.y * k}px, 0)` + (lift ? ' scale(1.03)' : ''); n.classList.toggle('held', held?.id === it.id); if (box.children[z] !== n && z != null) box.insertBefore(n, box.children[z] || null);
      const sig = JSON.stringify([it, p.r, p.s, K.sig?.(body, it)]); if (n.__sig === sig) return; n.__sig = sig; ink(n, it, s, p);
    }
    /** 畫這一件：轉的角度直接畫進去，光才會一直從上面來 */
    async function ink(n, it, s, p) {
      const sig = n.__sig, im = s.photo ? n.__im?.id === it.m ? n.__im.im : undefined : null, go = (img) => {
        const c = n.firstChild, d = dpr(), r = p.r || 0, q = p.s || 1, w = s.w * q, hh = s.h * q, W = Math.abs(w * Math.cos(r)) + Math.abs(hh * Math.sin(r)) + PAD * 2 * Math.max(1, q), T = Math.abs(w * Math.sin(r)) + Math.abs(hh * Math.cos(r)) + PAD * 2 * Math.max(1, q); c.width = Math.max(1, Math.round(W * k * d)); c.height = Math.max(1, Math.round(T * k * d)); c.style.width = W * k + 'px'; c.style.height = T * k + 'px'; c.style.transform = ''; n.style.width = w * k + 'px'; n.style.height = hh * k + 'px'; n.style.margin = -hh * k / 2 + 'px 0 0 ' + -w * k / 2 + 'px'; c.style.left = (w - W) * k / 2 + 'px'; c.style.top = (hh - T) * k / 2 + 'px'; n.__at = { r, q };
        const g = c.getContext('2d'); g.setTransform(k * d, 0, 0, k * d, c.width / 2, c.height / 2); g.rotate(r); g.scale(q, q); s.draw(g, img);
      }; if (im !== undefined) { go(im); return; } if (!n.__at) go(null); const got = await photo(it.m); if (n.__sig !== sig || !n.isConnected) return; n.__im = { id: it.m, im: got }; go(got);
    }
    function draw() { if (!body || !H) return; const at = poses(K, body, held), seen = new Set(); body.items.forEach((it, i) => { const p = at.get(it.id); if (!p) return; seen.add(it.id); put(it, p, i); }); nodes.forEach((n, id) => { if (!seen.has(id)) { n.remove(); nodes.delete(id); } }); ring(); }
    /** 選到的框 */
    function ring() { const n = sel && nodes.get(sel); if (!n || !n.__p0 || (held && K.pose)) { frame.hidden = true; return; } const p = n.__p0, s = n.__s, w = s.w * (p.s || 1) * k + 8, hh = s.h * (p.s || 1) * k + 8; frame.hidden = false; frame.classList.toggle('fix', !!K.pose); frame.style.width = w + 'px'; frame.style.height = hh + 'px'; frame.style.transform = `translate3d(${p.x * k - w / 2}px, ${p.y * k - hh / 2}px, 0) rotate(${p.r || 0}rad)`; }
    function pickOne(id) { if (sel === id) { ring(); return; } const old = nodes.get(sel); old?.setAttribute('aria-pressed', 'false'); sel = id; nodes.get(id)?.setAttribute('aria-pressed', 'true'); ring(); redraw(); }

    // ---------- 手指 ----------
    const spot = (e) => { const r = board.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * K.W, y: (e.clientY - r.top) / r.height * H }; };
    const inside = (it, q) => { const n = nodes.get(it.id), p = n?.__p0; if (!p) return false; const s = n.__s, a = -(p.r || 0), dx = q.x - p.x, dy = q.y - p.y, x = (dx * Math.cos(a) - dy * Math.sin(a)) / (p.s || 1), y = (dx * Math.sin(a) + dy * Math.cos(a)) / (p.s || 1), m = 14 / k / 4; return s.round ? Math.hypot(x, y) <= s.w / 2 + m : Math.abs(x) <= s.w / 2 + m && Math.abs(y) <= s.h / 2 + m; };
    const hit = (q) => { for (let i = body.items.length - 1; i >= 0; i--) if (inside(body.items[i], q)) return body.items[i]; return null; };
    const fingers = new Map(); let act = null;
    const start = (it, q, id, grab) => { act = { id, it: it.id, from: q, off: grab || { x: it.x - q.x, y: it.y - q.y }, was: JSON.stringify(body), moved: false }; };
    const guide = (x, y) => { gx.hidden = x == null; gy.hidden = y == null; if (x != null) gx.style.transform = `translate3d(${x * k}px,0,0)`; if (y != null) gy.style.transform = `translate3d(0,${y * k}px,0)`; };
    /** 靠近別的東西的中線、邊線，或板子的中線時吸過去 */
    const stick = (it, x, y) => {
      const n = nodes.get(it.id), s = n.__s, q = it.s || 1, flat = Math.abs(Math.sin((it.r || 0) * 2)) < .02, side = flat && Math.abs(Math.sin(it.r || 0)) > .5, w = (side ? s.h : s.w) * q / 2, hh = (side ? s.w : s.h) * q / 2, tol = 7 / k, xs = [], ys = [], c = K.center?.(body) || { x: K.W / 2, y: H / 2 }; xs.push([c.x, c.x]); ys.push([c.y, c.y]);
      for (const o of body.items) { if (o.id === it.id) continue; const m = nodes.get(o.id), t = m?.__s; if (!t) continue; const a = t.w * (o.s || 1) / 2, z = t.h * (o.s || 1) / 2; if (Math.abs(o.x - x) > 420 && Math.abs(o.y - y) > 420) continue; xs.push([o.x, o.x]); ys.push([o.y, o.y]); if (flat) { xs.push([o.x - a + w, o.x - a], [o.x + a - w, o.x + a], [o.x + a + w, o.x + a], [o.x - a - w, o.x - a]); ys.push([o.y - z + hh, o.y - z], [o.y + z - hh, o.y + z], [o.y + z + hh, o.y + z], [o.y - z - hh, o.y - z]); } }
      for (const [a, z] of K.lines?.(body, it, hh) || []) ys.push([a, z]); const best = (list, val) => list.reduce((m, z) => (Math.abs(z[0] - val) < Math.abs((m?.[0] ?? 1e9) - val) ? z : m), null), bx = best(xs, x), by = best(ys, y), okx = bx && Math.abs(bx[0] - x) < tol, oky = by && Math.abs(by[0] - y) < tol; guide(okx ? bx[1] : null, oky ? by[1] : null); return { x: okx ? bx[0] : x, y: oky ? by[0] : y };
    };
    const move = (it, x, y) => { if (K.drag) { K.drag(ed, it, x, y); held = { id: it.id, x, y }; draw(); return; } const m = K.limit?.(body, it) || { x0: 20, y0: 20, x1: K.W - 20, y1: H - 20 }, p = stick(it, clamp(x, m.x0, m.x1), clamp(y, m.y0, m.y1)); it.x = +p.x.toFixed(1); it.y = +p.y.toFixed(1); put(it, own(it), null); ring(); };
    const live = (it, r, s) => { const n = nodes.get(it.id), a = n.__at || { r: 0, q: 1 }; it.r = norm(r); it.s = +clamp(s, K.min || .4, K.big || 3).toFixed(3); n.__p0 = own(it); n.firstChild.style.transform = `rotate(${it.r - a.r}rad) scale(${it.s / a.q})`; ring(); };
    const done = () => { guide(null, null); if (!act) return; const it = body.items.find((x) => x.id === act.it), moved = act.moved, was = act.was; act = null; held = null; if (!it || !moved) { draw(); return; } K.drop?.(ed, it, JSON.parse(was).items.find((x) => x.id === it.id)); if (JSON.stringify(body) !== was) { back.push(was); if (back.length > 60) back.shift(); next = []; nodes.forEach((n) => { n.__sig = n.__id === it.id ? '' : n.__sig; }); draw(); touch(); bar(); redraw(); } else draw(); };
    board.addEventListener('pointerdown', (e) => {
      if (e.button || !body) return; const q = spot(e); fingers.set(e.pointerId, q);
      if (e.target.closest('.dg-turn') && sel) { const it = ed.sel, p = own(it); act = { id: e.pointerId, it: it.id, turn: true, a: Math.atan2(q.y - p.y, q.x - p.x) - p.r, d: Math.hypot(q.x - p.x, q.y - p.y) / p.s, was: JSON.stringify(body), moved: false }; e.preventDefault(); grab(e); return; }
      if (fingers.size === 2 && sel && !K.pose) { const [a, z] = [...fingers.values()], it = ed.sel; act = { two: true, id: e.pointerId, it: it.id, a: Math.atan2(z.y - a.y, z.x - a.x) - (it.r || 0), d: Math.hypot(z.x - a.x, z.y - a.y) / (it.s || 1), c: { x: it.x - (a.x + z.x) / 2, y: it.y - (a.y + z.y) / 2 }, was: act?.was || JSON.stringify(body), moved: act?.moved }; grab(e); return; }
      const it = hit(q); if (!it) { act = { blank: true, id: e.pointerId, from: q }; return; } const p = nodes.get(it.id).__p0; if (sel !== it.id) pickOne(it.id); start(it, q, e.pointerId, { x: p.x - q.x, y: p.y - q.y }); nodes.get(it.id).focus({ preventScroll: true }); grab(e);
    });
    const grab = (e) => { try { board.setPointerCapture(e.pointerId); } catch { /* 已經放開了 */ } };
    board.addEventListener('pointermove', (e) => {
      if (!fingers.has(e.pointerId)) return; const q = spot(e); fingers.set(e.pointerId, q); if (!act || act.blank) return; const it = body.items.find((x) => x.id === act.it); if (!it) return;
      if (act.two) { if (fingers.size < 2) return; const [a, z] = [...fingers.values()]; act.moved = true; it.x = clamp((a.x + z.x) / 2 + act.c.x, 0, K.W); it.y = clamp((a.y + z.y) / 2 + act.c.y, 0, H); nodes.get(it.id).style.transform = `translate3d(${it.x * k}px, ${it.y * k}px, 0)`; live(it, near(Math.atan2(z.y - a.y, z.x - a.x) - act.a), Math.hypot(z.x - a.x, z.y - a.y) / act.d); return; }
      if (e.pointerId !== act.id) return; if (act.turn) { act.moved = true; const r = Math.atan2(q.y - it.y, q.x - it.x) - act.a; live(it, e.shiftKey ? Math.round(r / (15 * DEG)) * 15 * DEG : near(r), Math.hypot(q.x - it.x, q.y - it.y) / act.d); return; }
      if (!act.moved && Math.hypot(q.x - act.from.x, q.y - act.from.y) * k < 4) return; act.moved = true; if (!K.pose) held = { id: it.id }; move(it, q.x + act.off.x, q.y + act.off.y);
    });
    const up = (e) => { if (!fingers.delete(e.pointerId)) return; if (act?.blank) { if (Math.hypot(spot(e).x - act.from.x, spot(e).y - act.from.y) * k < 8) pickOne(null); act = null; return; } if (act?.two) { if (fingers.size) return; done(); return; } if (act?.id === e.pointerId) done(); };
    board.addEventListener('pointerup', up); board.addEventListener('pointercancel', up);
    /** 從下面的盒子拖一件上來：手指往上滑出盒子，就變成在板子上拖 */
    ed.pull = (make) => ({ onpointerdown: (e) => { if (e.button) return; const el = e.currentTarget, y0 = e.clientY, x0 = e.clientX, id = e.pointerId; let on = false; const mv = (m) => { if (m.pointerId !== id) return; if (!on) { if (y0 - m.clientY > 12 && y0 - m.clientY > Math.abs(m.clientX - x0) * 1.2) { const q = spot(m), it = make(q); if (!it) { end(); return; } const x = { id: uidOf(), x: q.x, y: q.y, ...it }; if (body.items.length >= (K.max || 80)) { stage.toast('這一頁放滿了，再開一頁'); end(); return; } on = true; el.__pulled = true; const was = JSON.stringify(body); body.items.push(x); draw(); pickOne(x.id); act = { id, it: x.id, from: q, off: { x: 0, y: 0 }, was, moved: true }; fingers.set(id, q); try { el.releasePointerCapture(id); } catch { /* 沒抓著 */ } } else return; } const q = spot(m); fingers.set(id, q); const it = body.items.find((y) => y.id === act?.it); if (it) move(it, q.x, q.y); }, end = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', fin); removeEventListener('pointercancel', fin); setTimeout(() => { el.__pulled = false; }, 0); }, fin = (m) => { if (m.pointerId !== id) return; end(); if (on) { fingers.delete(id); done(); } }; addEventListener('pointermove', mv); addEventListener('pointerup', fin); addEventListener('pointercancel', fin); } });

    // ---------- 鍵盤 ----------
    const shift = (it, dx, dy) => { if (K.nudge?.(ed, it, dx, dy)) return; const m = K.limit?.(body, it) || { x0: 20, y0: 20, x1: K.W - 20, y1: H - 20 }; ed.patch(it.id, { x: clamp(it.x + dx, m.x0, m.x1), y: clamp(it.y + dy, m.y0, m.y1) }); };
    const layer = (it, d) => ed.set((x) => { const i = x.items.findIndex((y) => y.id === it.id), j = clamp(i + d, 0, x.items.length - 1); x.items.splice(j, 0, x.items.splice(i, 1)[0]); });
    const turn = (it, d) => ed.patch(it.id, { r: norm((it.r || 0) + d * DEG) }), grow = (it, f) => ed.patch(it.id, { s: +clamp((it.s || 1) * f, K.min || .4, K.big || 3).toFixed(3) });
    Object.assign(ed, { shift, layer, turn, grow });
    const twin = (it) => ed.add(K.twin ? K.twin(body, it) : { ...clone(it), id: uidOf(), x: clamp(it.x + 46, 20, K.W - 20), y: clamp(it.y + 46, 20, H - 20) });
    function keys(e) {
      const it = body.items.find((x) => x.id === e.currentTarget.__id); if (!it || e.isComposing) return; const st = e.shiftKey ? 40 : 8, d = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key]; let ok = true;
      if (d) shift(it, ...d); else if (e.key === 'Delete' || e.key === 'Backspace') ed.remove(it.id); else if (e.key === 'PageUp' && !K.pose) layer(it, 1); else if (e.key === 'PageDown' && !K.pose) layer(it, -1); else if (!K.pose && e.key === '[') turn(it, -5); else if (!K.pose && e.key === ']') turn(it, 5); else if (!K.pose && (e.key === '+' || e.key === '=')) grow(it, 1.08); else if (!K.pose && e.key === '-') grow(it, 1 / 1.08); else if (e.key === 'Enter' || e.key === ' ') pickOne(it.id); else if (e.key === 'Escape' && sel) { pickOne(null); e.stopPropagation(); } else ok = false; if (ok) { e.preventDefault(); nodes.get(it.id)?.focus({ preventScroll: true }); }
    }
    v.el.addEventListener('keydown', (e) => { if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return; e.preventDefault(); if (e.shiftKey) redo(); else undo(); });

    // ---------- 下面的工具 ----------
    const tool = (glyph, label, run, x = {}) => h('button.dg-tool', { key: x.key || label, onclick: run, disabled: !!x.disabled, class: [x.bad && 'bad', x.on && 'on'], 'aria-pressed': x.on == null ? undefined : !!x.on }, icon(glyph, x.flip ? 'flip' : undefined), h('span', label)); ed.tool = tool;
    const turnRow = (it) => [
      h('div.dg-slide', { key: 'size' }, h('span', '大小'), range(Math.round((it.s || 1) * 100), (n, end) => slide(it.id, { s: n / 100 }, end), { min: Math.round((K.min || .4) * 100), max: Math.round((K.big || 3) * 100), label: '大小', key: 'rs' }), h('output', Math.round((it.s || 1) * 100) + '%')),
      h('div.dg-slide', { key: 'turn' }, h('span', '角度'), range(Math.round((it.r || 0) / DEG), (n, end) => slide(it.id, { r: norm((Math.abs(n) < 3 ? 0 : n) * DEG) }, end), { min: -180, max: 180, label: '角度', key: 'rr' }), h('output', Math.round((it.r || 0) / DEG) + '°'))];
    let sliding = null; const slide = (id, x, end) => { const it = body.items.find((y) => y.id === id); if (!it) return; if (!sliding) { sliding = JSON.stringify(body); } Object.assign(it, x); if (end) { back.push(sliding); sliding = null; next = []; nodes.get(id).__sig = ''; draw(); touch(); bar(); redraw(); } else { live(it, it.r || 0, it.s || 1); paintOut(it); } };
    const paintOut = (it) => { const o = dock.querySelectorAll('.dg-slide output'); if (o[0]) o[0].textContent = Math.round((it.s || 1) * 100) + '%'; if (o[1]) o[1].textContent = Math.round((it.r || 0) / DEG) + '°'; };
    const redraw = () => { if (!v.alive || !body) return; clearTimeout(ed.t); ed.t = setTimeout(() => {
      if (!v.alive) return; const it = ed.sel, i = it ? body.items.indexOf(it) : -1, now = K.tabs.find((t) => t.id === tab) || K.tabs[0];
      const pad = [['arrow-left', '往左一點', -8, 0], ['arrow-right', '往右一點', 8, 0], ['arrow-up', '往上一點', 0, -8], ['arrow-down', '往下一點', 0, 8]];
      paint(dock, it ? h('div.dg-pane.sel', { key: 'sel' }, h('header.dg-dh', { key: 'h' }, h('b.so-clip', K.label?.(it) || ''), h('button.so-tb', { onclick: () => pickOne(null) }, '完成')),
        h('div.dg-tools', { key: 'tools' }, K.acts?.(ed, it), tool('copy', '複製', () => twin(it)), !K.pose && [tool('chevron-up', '往前', () => layer(it, 1), { disabled: i === body.items.length - 1 }), tool('chevron-down', '往後', () => layer(it, -1), { disabled: !i })], tool('trash', '拿掉', () => ed.remove(it.id), { bad: true }), h('div.dg-pad', { key: 'pad', role: 'group', 'aria-label': '微調位置' }, pad.map(([g, l, x, y]) => h('button', { key: l, 'aria-label': l, onclick: () => shift(it, x, y) }, icon(g))))),
        K.tools?.(ed, it), !K.pose && turnRow(it))
        : h('div.dg-pane', { key: 'tab' + now.id }, now.draw(ed)),
      !it && h('nav.dg-tabs', { key: 'nav', role: 'tablist' }, K.tabs.map((t) => h('button', { key: t.id, role: 'tab', 'aria-selected': t.id === now.id, onclick: () => { tab = t.id; redraw(); } }, icon(t.icon), h('span', t.label)))), said);
    }, 0); };

    // ---------- 更多 ----------
    const more = (a) => stage.menu(a, [
      { icon: 'pencil', label: '改名字', run: async () => { const t = await stage.ask({ title: '這一頁叫什麼', value: title, max: 40, placeholder: K.name }); if (t == null) return; title = t; await send(); bar(); K.titled?.(ed, t); if (K.titled) redress(); } },
      { icon: 'image', label: '存成圖片', run: stage.run(() => snapshot(stage, K, body, title)) },
      { icon: audienceIcon(meta || { who: 'me' }), label: '誰看得到', sub: audienceText(meta || { who: 'me' }), run: async () => { const a2 = await pickAudience(stage, { title: '誰看得到這一頁', value: meta || { who: 'me' } }); if (a2) { await send(a2).catch(() => {}); meta = b.pages.get(pid); stage.toast(audienceText(a2) + (a2.who === 'me' ? '看得到' : '')); } } },
      { icon: 'copy', label: '複製一頁', run: stage.run(async () => { const id = uuid(); await b.putPage({ id, kind: K.key, title: (title || K.name).slice(0, 36) + ' 副本', body: clone(body), ver: 0, cover: meta?.cover }); stage.toast('多了一頁副本'); }) }, '-',
      { icon: 'trash', label: '刪掉這一頁', bad: true, run: stage.run(async () => { clearTimeout(timer); art = dirty = false; if (sending) await sending; if (b.pages.has(pid)) { await b.drop('page', [pid]); stage.toast('刪掉了', { action: { label: '復原', run: stage.run(() => b.drop('page', [pid], true)) } }); } disk.del('kv', keyOf(pid)); v.close(); }) }]);

    // ---------- 開始 ----------
    const tidy = (x) => wash(K, x);
    const load = async () => {
      error = null; v.draw(() => waiting()); try { b = await open(); if (o.id) { const got = await pageBody(pid, b.pages.get(pid)); body = tidy(got.body); ver = got.ver || 0; title = got.title ?? title; dirty = !!got.dirty; } else body = tidy(o.body); await fonts(); } catch (e) { error = e; if (v.alive) v.draw(() => broken(e, load)); return; }
      if (!v.alive) return; follow(v, b, () => { meta = b.pages.get(pid); redraw(); }); v.draw(() => null); v.body.classList.add('dg-work'); v.body.replaceChildren(area, dock); area.classList.toggle('stand', !!K.lift); board.classList.toggle('sheet', !K.room); area.style.setProperty('--lift', (K.lift || 0) + 'px'); bar(); const ro = new ResizeObserver(() => { H = 0; fit(); }); ro.observe(area); v.on(() => ro.disconnect()); fit(); redraw(); if (dirty) touch(); if (o.start) o.start(ed);
    };
    v.on(() => { leave(); nodes.clear(); }); v.title(title || K.name); load(); ed.undo = undo; ed.redo = redo; ed.snapshot = () => snapshot(stage, K, body, title); board.__ed = ed;
  });
}
/** clip-path 的 path() 只收像素：把路徑裡的數字乘上比例。弧線的旗標和角度不能乘 */
export function scalePath(d, k) { return d.replace(/([MLHVCSQTAZ])([^MLHVCSQTAZ]*)/gi, (_, c, a) => { const n = a.trim().split(/[\s,]+/).filter(Boolean).map(Number); return c + n.map((x, i) => (c.toUpperCase() === 'A' && i % 7 > 1 && i % 7 < 5 ? x : +(x * k).toFixed(2))).join(' '); }); }
