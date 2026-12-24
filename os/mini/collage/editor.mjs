// 編一張拼貼：上面是紙（board），下面是工具（tray），改了什麼交給桌面（desk）存。兩個人可以同時開著同一張。
import { h, icon, iconBtn, btn, area, input, field, empty, tone } from '../../social/kit.mjs';
import { prefs } from '../../social/net.mjs';
import { putBlob, dropBlob } from '../../social/media.mjs';
import { Desk, newId, MOST } from './desk.mjs';
import { Board } from './board.mjs';
import { Tray, colorsOf, swatch } from './tray.mjs';
import { artOf, artSize, wordsOf } from './art.mjs';
import { compose, photosOn, wordsFor, fits } from './layouts.mjs';
import { FORMATS, INKS, elements, sizeOf, ratio, paintSheet, paintEl, printOf, bleed } from './paint.mjs';
import { lum } from './ink.mjs';
import { choosePhotos, photoImg } from './photos.mjs';
import { outSheet, jpegOf } from './out.mjs';

export const frozen = (app) => app.room.direct && app.room.info?.peer?.friend === false;
const names = (app) => { const p = app.room.people.map((m) => app.room.nameOf(m.id)); return p.length > 4 ? p.slice(0, 3).join('、') + '等 ' + p.length + ' 個人' : p.join('、'); };
export const dayOf = (x) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(x?.data?.day || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(x?.made || Date.now()); };
export const ctxOf = (app, x) => wordsFor(x?.title, dayOf(x), names(app));
export const nameOf = (app, x) => x.title || wordsFor('', dayOf(x), '').day;
const read = (b) => photoImg(b);

/** 畫成大圖：有照片讀不到時先問 */
export async function render(app, x, px) {
  let lost = 0; const data = x.data, c = await paintSheet(data, px || (FORMATS[data.f] || FORMATS.tall).px, async (b) => { try { return await read(b); } catch { lost++; return null; } });
  if (lost) app.toast('有 ' + lost + ' 張照片讀不到，圖上先空著'); return c;
}
export const shareOut = (app, x) => outSheet(app, { title: '傳出去', name: nameOf(app, x), item: x, make: () => render(app, x) });

/** 清單上的小圖：關掉的時候順手存一張 */
async function saveCover(app, id) {
  const s = app.store, x = s.get(id); if (!x) return; const h1 = printOf(x.data), old = x.data.cover; if (old?.h === h1 || !Object.keys(x.data).some((k) => k.startsWith('e:'))) return;
  const c = await paintSheet(x.data, 620, (b) => read(b).catch(() => null)), j = jpegOf(c, { side: 1400, bytes: 170000 }), b = await putBlob(app.host.at, j.data, '拼貼縮圖'); await s.save(id, { data: { cover: { b, h: h1 } } }, { force: true }); if (old?.b) dropBlob(old.b).catch(() => {});
}

export function openEditor(app, id, { instant = false, hello = false } = {}) {
  const s = app.store, stage = app.stage, ro = frozen(app);
  return app.push((v) => {
    const desk = new Desk(app, id, { say: (t) => app.toast(t) }), item = () => desk.item; let had = !!item(), lostToast = false;
    const board = new Board(desk, { readonly: ro, onpick: (sel) => { tray.pick(sel); hint(null); }, onedit: (el) => act('open', desk.el(el)), onkey: (k) => act(k, desk.el(board.sel)), onmode: (c) => tray.mode(c), oncrop: () => tray.draw(), onlost: () => { if (!lostToast) { lostToast = true; app.toast('有照片讀不到，可能被拿掉了。點它可以換一張。'); } }, onzoom: () => state(), onsettled: () => palette() });
    const tray = new Tray({ desk, board, act: (...a) => act(...a), ctx: () => ctxOf(app, item()), layouts: (t, turn) => relayout(t, turn) }), pill = h('div.cl-pills', { 'aria-live': 'polite' });
    const root = h('div.cl-ed', h('div.cl-main', board.el, pill), ro ? h('p.cl-ro', '你們已經不是好友，這一張只能看和存成圖。') : tray.el);
    v.el.classList.add('cl-edit'); const wide = new ResizeObserver(() => { const w = v.el.offsetWidth; v.el.classList.toggle('side', w >= 760); v.el.classList.toggle('mid', w >= 520 && w < 760); }); wide.observe(v.el); v.on(() => wide.disconnect());

    // ---------- 頂列 ----------
    const head = () => { const x = item(); if (!x) return; v.title(nameOf(app, x), { sub: near() }); v.right(ro ? null : iconBtn('undo', '復原', () => { board.crop(null); desk.undo(); }, { disabled: !desk.past.length }), ro ? null : iconBtn('redo', '重做', () => desk.redo(), { disabled: !desk.next.length }), iconBtn('send', '傳出去', stage.run(async () => { board.select(null); await desk.flush(); shareOut(app, item()); })), iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, menu()))); };
    const menu = () => { const x = item(), mine = x.author === app.me || app.lead; return [!ro && { icon: 'pencil', label: '改名字', run: rename }, !ro && { icon: 'layers', label: '圖層', sub: '一樣一樣選、調上下', run: layers }, board.zoomed ? { icon: 'minimize', label: '看整張', run: () => board.zoom(1) } : { icon: 'maximize', label: '放大看', run: () => board.zoom(2.2) }, !ro && { icon: 'copy', label: '照這張再做一張', run: () => again() }, !ro && mine && { icon: 'trash', label: '刪掉這張', danger: true, bad: true, run: () => toss() }].filter(Boolean); };
    const rename = async () => { const t = await stage.ask({ title: '這張叫什麼', value: item().title, max: 24, placeholder: ctxOf(app, { ...item(), title: '' }).day }); if (t == null) return; await setTitle(t.trim()); };
    const setTitle = async (t) => { const old = ctxOf(app, item()), patch = {}; await s.save(id, { title: t }, { force: true }).catch((e) => stage.fail(e)); const x = item(); if (!x) return; const now = ctxOf(app, x), tpl = fits(x.data.f, photosOn(x.data).length).find((y) => y.id === x.data.tpl?.id); if (tpl && old.title !== now.title) { const fresh = compose(null, tpl, photosOn(x.data).map((p) => ({ ...p, id: null })), now, { turn: x.data.tpl.turn || 0, see: (b) => pics.get(b), id: newId }), next = Object.values(fresh).find((e) => e?.o === 'title'); for (const e of desk.list()) { if (e.o === 'title' && next) { if (e.t === 't') patch['e:' + e.id] = { ...e, s: next.s, size: next.size }; else patch['e:' + e.id] = { ...e, s: now.title }; } if (e.nt && e.n) patch['e:' + e.id] = { ...e, n: now.title }; } desk.commit(patch, { quiet: true }); } };
    const again = async () => { await desk.flush(); const { cover, ...data } = item().data; void cover; const n = await s.add('collage', { title: item().title, data }); app.toast('多了一張一樣的'); v.close(); openEditor(app, n.id); };
    const toss = async () => { const name = nameOf(app, item()); if (!await stage.confirm({ title: '刪掉「' + name + '」？', text: '對方那邊也會一起不見。', ok: '刪掉', danger: true })) return; desk.touched = false; v.close(); try { await s.drop(id); app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(id).catch((e) => stage.fail(e)) } }); } catch (e) { stage.fail(e); } };

    // ---------- 狀態：對方在不在、有沒有存到 ----------
    let tip = null; const hint = (t) => { if (t === tip) return; tip = t; state(); };
    const state = () => { if (!v.alive) return; pill.replaceChildren(...(tip && !ro ? [h('span.cl-pill', { key: 'tip' }, tip)] : [])); head(); };
    const near = () => { const here = ro ? [] : desk.here(); return desk.trouble ? h('span.cl-net', icon('cloud-off'), '還沒存到，連上網路會再送') : here.length ? h('span.cl-near', here.slice(0, 3).map((p) => h('i', { class: tone(p.p) })), h('span.so-clip', { 'data-no-hans': '' }, here.length === 1 ? app.room.nameOf(here[0].p) + '也在拼' : here.length + ' 個人也在拼')) : null; };

    // ---------- 照片的顏色 ----------
    const pics = new Map(); let sigP = '';
    const palette = async () => { if (ro) return; const bs = [...new Set(photosOn(desk.data).map((p) => p.b))].slice(0, 6), sig = bs.join(); if (sig === sigP) return; sigP = sig; const im = await Promise.all(bs.map(async (b) => { const i = await read(b).catch(() => null); if (i) pics.set(b, i); return i; })); if (!v.alive || sig !== sigP) return; tray.own = im.some(Boolean) ? colorsOf(im.filter(Boolean)) : []; if (tray.tab === 'bg' || tray.kind === 't') tray.draw(); };

    // ---------- 動作 ----------
    const top = () => (desk.list().at(-1)?.z || 0) + 1024, room = (n = 1) => { if (desk.list().length + n <= MOST) return true; app.toast('一張最多放 ' + MOST + ' 樣，先拿掉一些。'); return false; };
    const put = (e, id2 = newId()) => { board.mineNow = true; if (desk.commit({ ['e:' + id2]: e })) board.select(id2); return id2; };
    const upd = (e, p, o) => { const n = { ...e, ...p }; for (const k in p) if (p[k] == null || p[k] === '') delete n[k]; board.mineNow = true; return desk.commit({ ['e:' + e.id]: n }, o); };
    const relayout = (tpl, turn) => {
      const p = compose(desk.data, tpl, photosOn(desk.data), ctxOf(app, item()), { turn, see: (b) => pics.get(b), id: newId }), next = { ...desk.data }; for (const k in p) if (p[k] == null) delete next[k]; else next[k] = p[k];
      // 自己寫的字留著；新的版型把照片排到字的位置上，就替它找個空的地方
      for (const e of elements(next)) if (e.t === 't' && !e.o && !e.p) { const z = sizeOf(e), hit = elements(next).some((q) => { if (q.t !== 'p') return false; const y = sizeOf(q), w = Math.min(e.x + z.w / 2, q.x + y.w / 2) - Math.max(e.x - z.w / 2, q.x - y.w / 2), hh = Math.min(e.y + z.h / 2, q.y + y.h / 2) - Math.max(e.y - z.h / 2, q.y - y.h / 2); return w > 0 && hh > 0 && w * hh > z.w * z.h * .12; }); if (hit) p['e:' + e.id] = next['e:' + e.id] = quiet(e, next); }
      board.select(null); desk.commit(p); tray.fmt = null; tray.draw();
    };
    /** 只換紙的形狀：整組一起縮到放得下、擺在中間，彼此的位置不變 */
    const reshape = (f) => {
      const h0 = 1000 * ratio(desk.data), h1 = 1000 * FORMATS[f].r, k = Math.min(1, h1 / h0), r = (n) => Math.round(n * 10) / 10, p = { f, tpl: null };
      for (const e of desk.list()) { const n = { ...e, x: r(500 + (e.x - 500) * k), y: r(h1 / 2 + (e.y - h0 / 2) * k) }; for (const q of ['w', 'h', 'size']) if (e[q]) n[q] = r(e[q] * k); p['e:' + e.id] = n; }
      board.select(null); desk.commit(p); tray.fmt = null; tray.draw();
    };
    /** 找一塊空的地方放字；整張都滿了就放中間，墊一張紙條 */
    const quiet = (n, d = desk.data) => {
      const z = sizeOf(n), H = 1000 * ratio(d), all = elements(d).filter((e) => e.id !== n.id).map((e) => ({ e, z: sizeOf(e) })); let best = null; if (board.zoomed && d === desk.data) return n;
      for (let y = z.h / 2 + 50; y <= H - z.h / 2 - 50; y += 30) for (let x = z.w / 2 + 50; x <= 950 - z.w / 2; x += 30) {
        let over = 0; for (const { e, z: q } of all) { const w = Math.min(x + z.w / 2, e.x + q.w / 2) - Math.max(x - z.w / 2, e.x - q.w / 2), hh = Math.min(y + z.h / 2, e.y + q.h / 2) - Math.max(y - z.h / 2, e.y - q.h / 2); if (w > 0 && hh > 0) over += w * hh; }
        const cost = over / (z.w * z.h) + Math.hypot(x - 500, y - H * .5) / 6000; if (!best || cost < best.cost) best = { x, y, cost, over: over / (z.w * z.h) };
      }
      return best && best.over < .1 ? { ...n, x: Math.round(best.x), y: Math.round(best.y) } : { ...n, p: 'strip', c: INKS[0] };
    };
    const inkNow = () => (lum(desk.data.bg?.c || '#F5EFE3') < .5 ? INKS.at(-1) : INKS[0]);
    const addPhotos = async () => {
      const list = await choosePhotos(app, { max: Math.min(16, MOST - desk.list().length) }); if (!list.length || !v.alive || !desk.data) return; const had0 = photosOn(desk.data).length, [cx, cy] = board.center();
      if (!had0) { const all = list.map((p) => ({ ...p })), tpl = fits(desk.data.f || 'tall', all.length)[0]; if (tpl) { for (const p of all) pics.set(p.b, await read(p.b).catch(() => null)); desk.commit(compose(desk.data, tpl, all, ctxOf(app, item()), { see: (b) => pics.get(b), id: newId })); tray.go('tpl'); return; } }
      const patch = {}, base = top(); list.forEach((p, i) => { const r = p.w / p.h, w = Math.min(420, 380 * Math.sqrt(r)), e = { t: 'p', b: p.b, x: cx + (i % 4 - 1.5) * 46 * (list.length > 1), y: cy + (Math.floor(i / 4) * 70 + (i % 4) * 40) * (list.length > 1), w: Math.round(w), h: Math.round(w / r), pw: p.w, ph: p.h, z: base + i * 1024, m: 'white' }; if (list.length > 1) e.r = [-4, 3, -2, 5][i % 4]; patch['e:' + newId()] = e; });
      if (desk.commit(patch)) { if (list.length === 1) board.select(Object.keys(patch)[0].slice(2)); else { tray.go('tpl'); app.toast('先放在中間了。要重新排好，點一個版型。'); } }
    };
    const act = async (what, e) => {
      if (what === 'photo') return addPhotos();
      if (what === 'shape') return reshape(e);
      if (what === 'text') { if (!room()) return null; const t = await words({ title: '寫字', ok: '放上去' }); if (!t || !desk.data) return null; const [x, y] = board.center(), size = [...t].length > 24 ? 34 : 58, n = { t: 't', s: t, f: 'song', size, x, y, z: top(), c: inkNow() }; if (sizeOf(n).w > 760) n.w = 760; put(quiet(n)); tray.opt.t = 'face'; return tray.draw(); }
      if (what === 'art') { if (!room()) return null; const a = e, n = artSize(a), [x, y] = board.center(), big = Math.max(n.w, n.h), w = Math.round(n.w * Math.min(1.5, (a.group === 'plant' || a.group === 'paper' ? 360 : a.group === 'cut' ? 300 : big * 1.15) / big)), el = { t: 'a', i: a.id, x: x + Math.round((Math.random() - .5) * 60), y: y + Math.round((Math.random() - .5) * 60), w, z: top(), c: a.tints[0], q: 1 + Math.floor(Math.random() * 9000) }; if (a.long) el.h = Math.round(a.h * w / n.w); if (a.group === 'tape') el.r = Math.round((Math.random() - .5) * 16); if (a.date) { const c = ctxOf(app, item()); el.s = c.iso; } put(el); return null; }
      if (!e) return null;
      if (what === 'open') { board.select(e.id); if (board.sel !== e.id) return null; return e.t === 'p' ? board.crop(e.id) : e.t === 't' || artOf(e.i)?.say ? act('words', e) : null; }
      if (what === 'crop') return board.crop(e.id);
      if (what === 'words') { const a = e.t === 'a' ? artOf(e.i) : null, t = a?.date ? await date(wordsOf(a, e.s)) : await words({ title: a ? '上面寫什麼' : '改字', value: a ? wordsOf(a, e.s) : e.g ? '' : e.s.replace(e.o === 'title' ? /\n/g : /$^/, ''), hint: e.g ? e.s : '', max: a?.max, line: !!a }), now = desk.el(e.id); if (t == null || !now) return null; if (e.o === 'title') return setTitle(t.replace(/\s+/g, ' ').trim()); if (!t.trim() && !a) return act('drop', now); if (a?.size) { const w0 = artSize(a, e.s).w, w1 = artSize(a, t).w; return upd(now, { s: t, w: Math.round(now.w * w1 / w0), o: null }); } return upd(now, { s: t, g: null, o: null }); }
      if (what === 'note') { const t = await stage.ask({ title: '寫在底下', value: e.n || '', max: 24 }); const now = desk.el(e.id); return t == null || !now ? null : upd(now, { n: t.trim(), nt: null }); }
      if (what === 'swap') { const [p] = await choosePhotos(app, { max: 1, title: '換一張', ok: '換上去' }), now = desk.el(e.id); if (p && now) upd(now, { b: p.b, pw: p.w, ph: p.h, c: null }); return null; }
      if (what === 'flip') return upd(e, { m: e.m ? null : 1 });
      if (what === 'up' || what === 'down') return stack(e, what === 'up' ? 1 : -1);
      if (what === 'copy') { if (!room()) return null; const { id: i0, o, ...rest } = e; void i0; void o; put({ ...rest, x: e.x + 28, y: e.y + 28, z: top() }); return null; }
      if (what === 'drop') { board.mineNow = true; board.select(null); if (desk.commit({ ['e:' + e.id]: null })) app.toast('拿掉了', { action: { label: '復原', run: () => desk.undo() } }); }
      return null;
    };
    /** 往上／往下疊：跳過沒有碰到的，直接越過下一個真的蓋到它的 */
    const stack = (e, dir) => { const all = desk.list(), i = all.findIndex((x) => x.id === e.id), a = sizeOf(e), touch = (o) => { const b = sizeOf(o); return Math.abs(o.x - e.x) < (a.w + b.w) / 2 && Math.abs(o.y - e.y) < (a.h + b.h) / 2; }; let j = i + dir; while (all[j] && !touch(all[j])) j += dir; if (!all[j]) { app.toast(dir > 0 ? '已經在最上面' : '已經在最下面'); return; } const past = all[j + dir], z = past ? (all[j].z + past.z) / 2 : all[j].z + dir * 1024; upd(e, { z }); };
    /** 寫字的面板。關掉就當作寫好了，不會白打 */
    const words = ({ title, value = '', hint: ph, max = 300, line = false, ok = '好' }) => { let t = value; const l = stage.sheet({ title, focus: true, body: () => field(null, (line ? input : area)({ value, max, rows: 3, tall: 260, placeholder: ph || '寫在這裡', label: title, oninput: (x) => { t = x; }, onenter: line ? () => l.close(true) : null })), foot: [btn(ok, () => l.close(true), { kind: 'main' })] }); return l.done.then(() => (t === value ? null : t)); };
    const date = (value) => { let t = value; const l = stage.sheet({ title: '哪一天', body: () => field(null, input({ type: 'date', value, label: '日期', onchange: (x) => { t = x; } })), foot: [btn('好', () => l.close(true), { kind: 'main' })] }); return l.done.then(() => (/^\d{4}-\d\d-\d\d$/.test(t) && t !== value ? t : null)); };

    // ---------- 圖層 ----------
    const layers = () => {
      const label = (e) => (e.t === 't' ? e.s.replace(/\n/g, ' ') : e.t === 'p' ? '照片' + (e.n ? '：' + e.n : '') : artOf(e.i)?.name || '素材');
      const thumb = (e) => swatch('L' + e.id + (e.b || '') + (e.s || '') + (e.c || '') + (e.m || '') + (e.k || ''), 44, 44, async (c, g) => { const el = { ...e, r: 0 }, z = sizeOf(el), f = 38 / Math.max(z.w, z.h), k = c.width / 44, q = paintEl(el, f * k, e.t === 'p' ? await read(e.b).catch(() => null) : null), p = bleed(el) * f; g.drawImage(q.c, ((44 - z.w * f) / 2 - p) * k, ((44 - z.h * f) / 2 - p) * k); });
      const move = (e, dir) => { const all = desk.list(), i = all.findIndex((x) => x.id === e.id), o = all[i + dir]; if (!o) return; const past = all[i + dir * 2]; upd(e, { z: past ? (o.z + past.z) / 2 : o.z + dir * 1024 }); };
      const l = stage.sheet({ title: '圖層', full: true, onClose: () => off(), body: () => { const all = desk.list().reverse(); return all.length ? h('div.cl-layers', { role: 'list' }, all.map((e, i) => h('div.cl-layer', { key: e.id, role: 'listitem' }, h('button.go', { onclick: () => { l.close(); board.select(e.id); }, 'aria-label': '選' + label(e) }, thumb(e), h('span.so-clip', { 'data-no-hans': '' }, label(e))), iconBtn('arrow-up', '往上', () => move(e, 1), { disabled: !i }), iconBtn('arrow-down', '往下', () => move(e, -1), { disabled: i === all.length - 1 }), iconBtn('trash', '拿掉', () => { desk.commit({ ['e:' + e.id]: null }); app.toast('拿掉了', { action: { label: '復原', run: () => desk.undo() } }); })))) : empty({ small: true, icon: 'layers', title: '紙上還沒有東西' }); } }), off = desk.on(() => l.redraw());
    };

    // ---------- 開始 ----------
    v.on(desk.on(() => { const x = item(); if (!x !== !had) { had = !!x; v.redraw(); } if (!x) return; state(); if (!ro) tray.draw(); }));
    v.draw(() => (item() ? root : h('div', { style: { paddingTop: '56px' } }, empty({ icon: 'trash', title: '這一張已經拿掉了', text: '有人剛剛刪掉了它。', action: { label: '回到全部的拼貼', onclick: () => v.close() } }))));
    v.on(() => { const dirty = desk.touched && !ro; desk.close(); board.close(); if (dirty) Promise.resolve(desk.busy).then(() => new Promise((r) => setTimeout(r, 60))).then(() => saveCover(app, id)).catch((e) => console.warn('[collage]', e)); });
    if (!ro) desk.join(); state(); if (!ro) tray.draw();
    if (!ro) prefs.get('collage.hint').then((x) => { if (x || !v.alive) return; hint(hello ? '點一下選起來，兩指放大、轉方向' : '點一下選起來，就能搬、能改'); prefs.set('collage.hint', 1); setTimeout(() => hint(null), 7000); }, () => {});
  }, null, { instant });
}
