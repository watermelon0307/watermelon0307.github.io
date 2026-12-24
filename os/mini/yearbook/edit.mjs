// 改一頁：字、照片（換、裁、圖說、順序）、停留的地方、數字、版型、寫給對方的那一頁。
// ctx { app, id, get() 這本, book: Bound, change(patch, o), page(id) 最新的一頁, put(id, 改法, 說一句) }。
// 每次存都拿最新的那一頁再改自己動到的欄位，所以兩個人同時改同一頁的不同地方，兩邊都留著。
import { h, icon, btn, iconBtn, row, list, field, input, area, range, setRange, empty, waiting, time } from '../../social/kit.mjs';
import { prefs } from '../../social/net.mjs';
import { choosePhotos, photoImg } from '../collage/photos.mjs';
import { windowOf } from '../collage/paint.mjs';
import { facts } from '../collage/facts.mjs';
import { plus } from '../calendar/days.mjs';
import { TEMPLATES, templateOf, suits, seat, paintSpread, dots, fits } from './spread.mjs';
import { diaryOf, sentence, tripOf, timeline } from './compile.mjs';
import { shot } from './shots.mjs';

const LABEL = { h: ['標題', 40, ''], s: ['內文', 400, ''], q: ['小字', 40, '哪一天，在哪裡'] };
const OWN = { give: { s: ['題獻', 80, '寫給誰，寫一兩句'], q: ['誰寫的', 20, ''] }, chapter: { h: ['章名', 12, '十一月'], q: ['副標', 24, '2026'], s: ['這一章的開頭', 180, '不寫也可以'] }, quiet: { h: ['一句話', 40, '直的寫在旁邊'], q: ['日期', 30, ''] }, proof: { h: ['寫在旁邊', 40, ''] }, corner: { h: ['白筆寫的', 24, '一句就好'] }, trip: { h: ['去了哪裡', 8, '花蓮'], q: ['哪幾天', 30, ''], s: ['一段話', 120, '不寫也可以'] }, line: { h: ['標題', 24, '這段日子'] }, nums: { h: ['標題', 24, ''] }, dots: { h: ['標題', 24, '每一天'], q: ['底下的小字', 40, ''] }, quote: { s: ['那一句', 320, '把那一句抄在這裡'], q: ['誰在哪一天寫的', 40, ''] }, letter: { h: ['標題', 40, ''], s: ['內文', 1100, '寫長一點的'] }, end: { s: ['最後想說的話', 240, ''] }, index: { h: ['標題', 12, '目次'] }, grid: { h: ['標題', 24, ''], s: ['一段話', 200, ''], q: ['日期', 30, ''] }, one: { h: ['標題', 40, ''], s: ['發生了什麼', 400, ''], q: ['哪一天，在哪裡', 40, ''] } };
export const fieldsOf = (t) => templateOf(t).fields.filter((k) => 'hsq'.includes(k)).map((k) => [k, ...(OWN[t]?.[k] || LABEL[k])]);
const sheet = (app, o) => { const l = app.stage.sheet(o); l.el?.classList.add('yb-sheet'); return l; }, same = (a, b) => (a || '') === (b || '');
const phOf = (p) => { const o = { b: p.b, w: Math.round(p.w), h: Math.round(p.h) }; if (p.by) o.by = p.by; const s = String(p.cap || '').trim(); if (s) o.s = [...s].slice(0, 40).join(''); return o; };

// ---------- 字 ----------
/** 這一頁的字。打到一半關掉會先收著，下次打開還在；對方也改了同一欄會先給你看 */
export function words(c, id, at) {
  const { app } = c, p0 = c.page(id); if (!p0) return null; const fs = fieldsOf(p0.t); if (!fs.length) return null; const key = 'draft:book:' + id, saved = prefs.peek(key), v = {}, was = {}; let other = null, tight = false, done = false; for (const [k] of fs) { was[k] = p0[k] || ''; v[k] = saved?.[k] ?? was[k]; } const dirty = () => fs.some(([k]) => !same(v[k], was[k]));
  const note = () => prefs.set(key, { ...v }, 1500), clear = () => { if (prefs.peek(key) != null) prefs.set(key, null); };
  const l = sheet(app, { title: templateOf(p0.t).name, full: fs.some((f) => f[2] > 600), focus: at ? '#yb-f-' + at : undefined, onClose: () => { if (!done && !dirty()) clear(); }, body: () => [
    other && h('div.yb-other', { key: 'other' }, h('p.so-note', '對方剛剛也改了這裡。再按一次，會換成你的。'), fs.filter(([k]) => !same(other[k], was[k])).map(([k]) => h('p', { key: k, 'data-no-hans': '' }, other[k] || '（清空了）'))),
    tight && h('div.yb-other', { key: 'tight' }, h('p.so-note', '這一頁放不下這麼多字，後面的會印不出來。刪短一點，或是換成「長信」。')),
    fs.map(([k, name, max, hint]) => field(name, max > 60 ? area({ key: k, id: 'yb-f-' + k, value: v[k], max, rows: max > 600 ? 10 : 3, tall: max > 600 ? 440 : 220, raw: true, label: name, placeholder: hint, oninput: (t) => { v[k] = t; tight = false; note(); } }) : input({ key: k, id: 'yb-f-' + k, value: v[k], max, raw: true, label: name, placeholder: hint, oninput: (t) => { v[k] = t; note(); } }), { count: max > 60 })),
    p0.t === 'quote' && btn('從日記挑一句', () => { l.close(); quotes(c, id); }, { kind: 'soft', block: true, icon: 'notebook' })
  ], foot: btn('寫上去', app.run(async () => {
    const now = c.page(id);  if (!now) { app.toast('這一頁剛剛被拿掉了'); return l.close(); } if (!other && fs.some(([k]) => !same(now[k], was[k]) && !same(now[k], v[k]) && !same(v[k], was[k]))) { other = now; l.redraw(); return; }
    const mine = Object.fromEntries(fs.filter(([k]) => !same(v[k], was[k])).map(([k]) => [k, v[k].trim() || undefined])); if (!tight && mine.s && !(await fits({ ...now, ...mine }, c.book.st, c.book.opts(now, 2)))) { tight = true; l.redraw(); return; } if (!Object.keys(mine).length || await c.put(id, (p) => ({ ...p, ...mine }))) { done = true; clear(); l.close(); }
  }), { kind: 'main', block: true }) });
  if (saved && dirty()) app.toast('上次寫到一半的還在', { action: { label: '不要了', run: () => { clear(); done = true; l.close(); words(c, id, at); } } }); return l;
}
/** 從大家都看得到的日記挑一句 */
async function quotes(c, id) {
  const { app } = c, x = c.get(); let all = null; const l = sheet(app, { title: '從日記挑一句', full: true, body: () => (!all ? waiting('正在翻日記…') : !all.length ? empty({ small: true, icon: 'notebook', title: '這段時間沒有看得到的日記', text: '封起來的、輪流寫還沒打開的，不會出現在這裡。' }) : list(all.map((e) => row({ key: e.x.id, wrap: true, title: e.say, sub: app.room.nameOf(e.x.author) + '，' + time.date(time.fromKey(e.day)), chevron: false, onclick: app.run(async () => { if (await c.put(id, (p) => ({ ...p, s: e.say, q: (app.room.person(e.x.author).nickname || '') + '，' + dots(e.day) }), '換上去了')) l.close(); }) })))) });
  const f = await facts(app, time.fromKey(x.data.from), time.fromKey(plus(x.data.to, 1))).catch(() => null); all = f ? diaryOf(f.stores.diary, x.data.from, x.data.to).map((e) => ({ ...e, say: sentence(e.x.body) || [...e.x.body.replace(/\s+/g, ' ').trim()].slice(0, 80).join('') })).filter((e) => e.say).reverse() : []; if (l.open) l.redraw();
}
/** 寫給對方的那一頁：字和照片都只有本人能放 */
export function letter(c, pid, id) {
  const { app } = c; if (pid !== app.me) return app.toast('這一頁由' + app.room.nameOf(pid) + '自己寫'); const key = 'draft:book:say:' + c.id, had = c.get()?.data['say:' + pid] || ''; let t = prefs.peek(key) ?? had, tight = false; const drop = () => { if (prefs.peek(key) != null) prefs.set(key, null); }, mine = () => (c.page(id)?.ph || []).find((x) => x.p === pid);
  const pic = app.run(async () => { const [x] = await choosePhotos(app, { max: 1, title: '放一張照片', ok: '放上去' }); if (x && await c.put(id, (q) => ({ ...q, ph: [...(q.ph || []).filter((y) => y.p !== pid), { ...phOf(x), s: undefined, p: pid }] }))) l.redraw(); });
  const l = sheet(app, { title: '我的這一頁', body: () => { const m = id && mine(); return [h('p.so-note', { key: 'n', style: { margin: '0 0 12px' } }, '會跟著這本書一起裝訂。只有你能改這一頁。'), tight && h('div.yb-other', { key: 'tight' }, h('p.so-note', '這一頁放不下這麼多字，後面的會印不出來。刪短一點比較好。')), field('', area({ id: 'yb-say', value: t, max: 340, rows: 7, tall: 320, raw: true, label: '我的這一頁', placeholder: '寫給一起做這本書的人', oninput: (v) => { t = v; tight = false; prefs.set(key, v, 1500); } }), { count: true }),
    id && h('div.yb-own', { key: 'pic' }, m ? shot('own' + m.b, m.b + JSON.stringify(m.f || 0), 60, 76, (px) => square(m, px, 76 / 60)) : null, btn(m ? '換一張照片' : '放一張照片', pic, { kind: 'soft', icon: 'image' }), m && btn('拿掉', app.run(async () => { if (await c.put(id, (q) => ({ ...q, ph: (q.ph || []).filter((y) => y.p !== pid) }), '照片拿掉了')) l.redraw(); }), { kind: 'text' }))]; },
  foot: btn('寫上去', app.run(async () => { const x = c.get(), p = c.page(id); if (!tight && p && t.trim() && !(await fits(p, c.book.st, { ...c.book.opts(p, 2), say: (q) => (q === pid ? t.trim() : '') }))) { tight = true; l.redraw(); return; } if (same(x?.data['say:' + pid], t.trim()) || await c.change({ data: { ['say:' + pid]: t.trim() || null } })) { drop(); l.close(); } }), { kind: 'main', block: true }) });
  return l;
}
const square = async (x, px, tall = 1) => { const im = await photoImg(x.b), o = document.createElement('canvas'), hh = Math.round(px * tall); o.width = px; o.height = hh; o.getContext('2d').drawImage(im, ...windowOf(im.naturalWidth, im.naturalHeight, px, hh, x.f), 0, 0, px, hh); return o; };

// ---------- 照片 ----------
/** 點一格照片：沒有就挑，有就裁、寫圖說 */
export async function photoAt(c, id, i, slot) {
  const { app } = c, p = c.page(id); if (!p) return; const had = (p.ph || []).filter((x) => x?.b), t = templateOf(p.t); if (had[i]) return had[i].p && had[i].p !== app.me ? app.toast('這張是' + app.room.nameOf(had[i].p) + '放的') : onePhoto(c, id, i, slot); if (p.t === 'faces') return letter(c, app.me, id);
  const got = await choosePhotos(app, { max: Math.max(1, t.max - had.length), title: '挑照片' }); if (!got.length) return; await c.put(id, (q) => ({ ...q, ph: [...(q.ph || []), ...got.map(phOf)].slice(0, Math.max(t.max, (q.ph || []).length)) }));
}
/** 裁切框：看到的就是頁面上那一格 */
function cropper(im, ratio, f0) {
  const box = h('canvas.yb-crop', { tabindex: '0', role: 'application', 'aria-label': '移動照片：方向鍵移動，加號減號縮放' }), iw = im.naturalWidth, ih = im.naturalHeight, down = new Map(); let f = [...(f0 || [.5, .5, 1])], W = 0, slider = null;
  const draw = () => { if (!W) return; const d = Math.min(3, window.devicePixelRatio || 1) * 1.2, w = Math.round(W * d), hh = Math.round(w / ratio); if (box.width !== w || box.height !== hh) { box.width = w; box.height = hh; } const g = box.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, ...windowOf(iw, ih, w, hh, f), 0, 0, w, hh); };
  const hold = () => { const [x, y, w, hh] = windowOf(iw, ih, 1000, 1000 / ratio, f); f[0] = (x + w / 2) / iw; f[1] = (y + hh / 2) / ih; }, zoom = (s) => { f[2] = Math.min(4, Math.max(1, s)); hold(); if (slider) setRange(slider, f[2]); draw(); }, move = (dx, dy) => { const [, , w] = windowOf(iw, ih, 1000, 1000 / ratio, f), k = w / W; f[0] -= dx * k / iw; f[1] -= dy * k / ih; hold(); draw(); };
  const at = (e) => { const r = box.getBoundingClientRect(), k = r.width / box.offsetWidth || 1; return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; };
  box.addEventListener('pointerdown', (e) => { try { box.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ } down.set(e.pointerId, at(e)); }); for (const t of ['pointerup', 'pointercancel']) box.addEventListener(t, (e) => down.delete(e.pointerId));
  box.addEventListener('pointermove', (e) => { const old = down.get(e.pointerId); if (!old) return; const now = at(e), other = [...down].find(([k]) => k !== e.pointerId)?.[1]; if (other) { const a = Math.hypot(old[0] - other[0], old[1] - other[1]), b = Math.hypot(now[0] - other[0], now[1] - other[1]); move((now[0] - old[0]) / 2, (now[1] - old[1]) / 2); if (a > 8) zoom(f[2] * b / a); } else move(now[0] - old[0], now[1] - old[1]); down.set(e.pointerId, now); });
  box.addEventListener('wheel', (e) => { e.preventDefault(); zoom(f[2] * Math.exp(-e.deltaY * .0016)); }, { passive: false }); box.addEventListener('keydown', (e) => { const s = { ArrowLeft: [14, 0], ArrowRight: [-14, 0], ArrowUp: [0, 14], ArrowDown: [0, -14] }[e.key]; if (s) move(...s); else if (e.key === '+' || e.key === '=') zoom(f[2] * 1.1); else if (e.key === '-') zoom(f[2] / 1.1); else return; e.preventDefault(); });
  const ob = new ResizeObserver(() => { if (box.clientWidth && box.clientWidth !== W) { W = box.clientWidth; draw(); } }); ob.observe(box); box.style.aspectRatio = String(ratio); box.style.maxWidth = Math.round(Math.min(1, ratio / .95) * 100) + '%'; slider = range(f[2], (v) => zoom(v), { min: 1, max: 4, step: .01, label: '縮放' });
  return { box, slider, get value() { return Math.abs(f[0] - .5) < .004 && Math.abs(f[1] - .5) < .004 && f[2] < 1.01 ? null : f.map((v) => Math.round(v * 1000) / 1000); }, stop: () => ob.disconnect() };
}
async function onePhoto(c, id, i, slot) {
  const { app } = c, p = c.page(id), me = (p.ph || [])[i]; if (!me) return; const im = await photoImg(me.b).catch(() => null), n = p.ph.length, bare = p.t === 'chapter'; let s = me.s || ''; const crop = im && slot ? cropper(im, slot.w / slot.h, me.f) : null;
  /** 找到同一張（對方可能剛換過順序） */
  const on = (q, fn) => { const ph = [...(q.ph || [])], k = ph[i]?.b === me.b ? i : ph.findIndex((x) => x.b === me.b); if (k < 0) return null; return { ...q, ph: fn(ph, k) }; }, keep = (x) => { const o = { ...x, s: s.trim() || undefined, f: crop ? crop.value || undefined : x.f }; return o; };
  const save = async () => !me || c.put(id, (q) => on(q, (ph, k) => { ph[k] = keep(ph[k]); return ph; })), swap = (d) => app.run(async () => { if (await c.put(id, (q) => on(q, (ph, k) => { const j = k + d; ph[k] = keep(ph[k]); delete ph[k].f; if (ph[j]) { ph[j] = { ...ph[j], f: undefined }; [ph[k], ph[j]] = [ph[j], ph[k]]; } return ph; }))) l.close(); });
  const l = sheet(app, { title: '這張照片', onClose: () => crop?.stop(), body: () => [crop ? h('div.yb-cropbox', { key: 'crop' }, crop.box) : h('p.so-lead', '這張照片讀不出來，可以換一張。'), crop && h('div.yb-zoom', { key: 'zoom' }, icon('image'), crop.slider), !bare && p.t !== 'proof' && p.t !== 'corner' && field('圖說', input({ key: 's', value: s, max: 40, raw: true, label: '圖說', placeholder: '在哪裡、誰拍的時候在笑', oninput: (v) => { s = v; } })),
    h('div.yb-acts', { key: 'acts' }, act('換一張', 'image', app.run(async () => { const [x] = await choosePhotos(app, { max: 1, title: '換一張', ok: '換上去' }); if (x && await c.put(id, (q) => on(q, (ph, k) => { ph[k] = { ...phOf(x), ...(q.t === 'faces' && { p: ph[k].p }) }; return ph; }))) l.close(); })), n > 1 && p.t !== 'faces' && i > 0 && act('往前', 'arrow-left', swap(-1)), n > 1 && p.t !== 'faces' && i < n - 1 && act('往後', 'arrow-right', swap(1)), act('拿掉', 'trash', app.run(async () => { if (await c.put(id, (q) => on(q, (ph, k) => ph.filter((_, j) => j !== k)), '照片拿掉了')) l.close(); })))],
  foot: btn('好了', app.run(async () => { if (await save()) l.close(); }), { kind: 'main', block: true }) }); return l;
}
const act = (label, glyph, fn) => h('button.yb-act', { key: label, onclick: fn }, icon(glyph), h('span', label));
/** 這個跨頁所有的照片：加、看順序 */
export function photos(c, id, slots) {
  const { app } = c, p = c.page(id); if (!p) return null; const t = templateOf(p.t); if (!t.max) { app.toast('「' + t.name + '」不放照片。要放的話先換版型。'); return null; } const have = () => (c.page(id)?.ph || []).filter((x) => x?.b); if (!have().length) return photoAt(c, id, 0, slots?.(0));
  const add = app.run(async () => { const room = MOSTPH - have().length, got = await choosePhotos(app, { max: Math.max(1, room), title: '加照片' }); if (!got.length) return; const n = have().length + got.length; if (await c.put(id, (q) => { const ph = [...(q.ph || []), ...got.map(phOf)], fit = templateOf(q.t).max >= ph.length ? q.t : next(ph.length); return { ...q, t: fit, ph: seat(fit, ph) }; }, n > t.max ? '放不下了，換成「' + templateOf(next(n)).name + '」' : '')) l.redraw(); });
  const l = sheet(app, { title: '這一頁的照片', body: () => { const ph = have(); return [h('div.yb-pics', { key: 'g' }, ph.map((x, i) => h('button', { key: x.b + i, 'aria-label': '第 ' + (i + 1) + ' 張' + (x.s ? '：' + x.s : ''), onclick: () => { l.close(); onePhoto(c, id, i, slots?.(i)); } }, shot('p' + x.b, x.b + JSON.stringify(x.f || 0), 96, 96, (px) => square(x, px)), h('i', String(i + 1))))), h('p.so-note', { key: 'n' }, (ph.length > t.max ? '「' + t.name + '」放得下前 ' + t.max + ' 張，後面的先收著。' : '') + '點一張可以裁切、寫圖說、換順序。')]; }, foot: btn('再加照片', add, { kind: 'main', block: true, icon: 'image-plus' }) }); return l;
}
const MOSTPH = 18, next = (n) => (n <= 2 ? 'pair' : n === 3 ? 'three' : n <= 9 ? 'grid' : 'proof');

// ---------- 一件一件的：停留的地方、時間軸、數字 ----------
export function events(c, id) {
  const { app } = c, p0 = c.page(id), trip = p0.t === 'trip', most = trip ? 8 : 9; let ev = (p0.ev || []).map((e) => ({ ...e })), k = 0; ev.forEach((e) => { e.k = k++; }); const add = () => { if (ev.length >= most) return app.toast('最多放 ' + most + ' 件'); ev.push({ d: '', s: '', k: k++ }); l.redraw(); return null; };
  const again = app.run(async () => { const x = c.get(), f = await facts(app, time.fromKey(x.data.from), time.fromKey(plus(x.data.to, 1))); if (trip) { const ts = (f.stores.travel?.list('trip') || []).filter((t) => t.data.from); if (!ts.length) return app.toast('旅行手帳裡還沒有寫日期的旅行'); const got = await app.stage.choose({ title: '從哪一趟帶過來', items: ts.map((t) => ({ value: t.id, title: t.title || t.data.dest, sub: dots(t.data.from) })) }), t = ts.find((y) => y.id === got); if (!t) return; ev = tripOf(f.stores.travel, t).ev; } else ev = timeline(f.news.filter((e) => e.w > 1), x.data.from, x.data.to); if (!ev.length) app.toast('那裡還沒有記到什麼'); ev = ev.map((e) => ({ ...e, k: k++ })); l.redraw(); });
  const l = sheet(app, { title: trip ? '停留的地方' : '時間軸', full: true, body: () => [h('div.yb-rows', { key: 'rows' }, ev.map((e, i) => h('div.yb-line', { key: e.k }, input({ key: 'd', value: e.d || '', max: 8, raw: true, label: trip ? '哪一天' : '日期', placeholder: trip ? '第一天' : '12.20', oninput: (v) => { e.d = v; } }), input({ key: 's', value: e.s, max: 16, raw: true, label: '寫什麼', placeholder: trip ? '七星潭' : '一起去看海', oninput: (v) => { e.s = v; } }), iconBtn('x', '拿掉第 ' + (i + 1) + ' 件', () => { ev.splice(i, 1); l.redraw(); }, { key: 'x' })))),
    h('div.so-btns', { key: 'more', style: { marginTop: '16px' } }, btn('加一件', add, { kind: 'soft', icon: 'plus' }), btn(trip ? '從旅行手帳帶' : '重新挑', again, { kind: 'soft', icon: 'refresh' }))],
  foot: btn('好了', app.run(async () => { const out = ev.filter((e) => e.s.trim()).map((e) => ({ ...(e.d?.trim() && { d: e.d.trim() }), s: e.s.trim() })); if (await c.put(id, (p) => ({ ...p, ev: out }))) l.close(); }), { kind: 'main', block: true }) }); if (!ev.length) add(); return l;
}
export function numbers(c, id) {
  const { app } = c; let nu = (c.page(id).nu || []).map((e) => ({ ...e })), k = 0; nu.forEach((e) => { e.k = k++; }); const add = () => { if (nu.length >= 7) return app.toast('最多放 7 個'); nu.push({ l: '', v: '', u: '', k: k++ }); l.redraw(); return null; };
  const again = app.run(async () => { const x = c.get(), f = await facts(app, time.fromKey(x.data.from), time.fromKey(plus(x.data.to, 1))); nu = [...f.nums.slice(0, 7).map((u) => ({ l: u.l, v: u.u === 'day' ? dots(u.v).slice(5) : String(u.v), u: u.u === 'day' ? '' : u.u, k: k++ }))]; if (!nu.length) app.toast('這段時間還沒有可以數的'); l.redraw(); });
  const l = sheet(app, { title: '數字', full: true, body: () => [h('p.so-note', { key: 'n', style: { margin: '0 0 12px' } }, '第一個會印得最大。'), h('div.yb-rows', { key: 'rows' }, nu.map((e, i) => h('div.yb-line.three', { key: e.k }, input({ key: 'v', value: String(e.v ?? ''), max: 9, raw: true, label: '數字', placeholder: '2,418', oninput: (v) => { e.v = v; } }), input({ key: 'u', value: e.u || '', max: 3, raw: true, label: '單位', placeholder: '則', oninput: (v) => { e.u = v; } }), input({ key: 'l', value: e.l, max: 12, raw: true, label: '數什麼', placeholder: '訊息', oninput: (v) => { e.l = v; } }), iconBtn('x', '拿掉第 ' + (i + 1) + ' 個', () => { nu.splice(i, 1); l.redraw(); }, { key: 'x' })))),
    h('div.so-btns', { key: 'more', style: { marginTop: '16px' } }, btn('自己加一個', add, { kind: 'soft', icon: 'plus' }), btn('重新算', again, { kind: 'soft', icon: 'refresh' }))],
  foot: btn('好了', app.run(async () => { const out = nu.filter((e) => String(e.v).trim() && e.l.trim()).map((e) => ({ l: e.l.trim(), v: String(e.v).trim(), ...(e.u?.trim() && { u: e.u.trim() }) })); if (await c.put(id, (p) => ({ ...p, nu: out }))) l.close(); }), { kind: 'main', block: true }) }); if (!nu.length) add(); return l;
}

// ---------- 版型 ----------
/** 這一頁換成別的版型：直接用這一頁的照片和字畫給你看 */
export function templates(c, id) {
  const { app, book } = c, w = Math.min(app.stage.root.offsetWidth, 560), cw = Math.floor((w - 40 - 16) / 2); if (!c.page(id)) return null;
  const l = sheet(app, { title: '換版型', full: true, body: () => { const p = c.page(id), st = book.st; if (!p) return h('p.so-lead', '這一頁剛剛被拿掉了。'); const n = (p.ph || []).length; return h('div.yb-tpls', suits(p).map((t) => { const q = shape(p, t.id); return h('button', { key: t.id, 'aria-pressed': t.id === p.t, 'aria-label': t.name, onclick: app.run(async () => { if (t.id === p.t && !canFlip(t.id)) return l.close(); if (await c.put(id, (x) => (t.id === x.t ? { ...x, m: x.m ? undefined : 1 } : shape(x, t.id)), t.id === p.t ? '左右對調了' : '')) l.close(); return null; }) }, shot('t' + t.id, JSON.stringify([q, st.cloth, st.face, st.look]), cw, Math.round(cw * 2 / 3), (px) => paintSpread(q, st, { px, edit: !n, who: book.opts(p, 2).who, say: book.opts(p, 2).say })), h('span', t.name, t.id === p.t && canFlip(t.id) ? h('small', '再點一次左右對調') : n > t.max && t.max ? h('small', '會先收起 ' + (n - t.max) + ' 張') : null)); })); } }); return l;
}
const FLIP = new Set(['bleed', 'one', 'quiet', 'three', 'grid', 'quote']); export const canFlip = (t) => FLIP.has(t);
/** 換版型：照片照長寬重新坐，放不下的留在後面收著，換回來還在 */
export function shape(p, t) { const q = { ...p, t }; if (q.ph?.length) q.ph = seat(t, q.ph.map(({ f, ...x }) => { void f; return x; })); return q; }
/** 加一頁：先挑版型，再填 */
export function newPage(c, after) {
  const { app, book } = c, w = Math.min(app.stage.root.offsetWidth, 560), cw = Math.floor((w - 40 - 16) / 2), who = app.room.people.map((p) => p.id).sort();
  const l = sheet(app, { title: '加一頁', full: true, body: () => h('div.yb-tpls', TEMPLATES.filter((t) => !['end', 'index'].includes(t.id) || !book.pages.some((p) => p.t === t.id)).map((t) => { const q = { t: t.id, ...(t.id === 'faces' && { who: who.slice(0, 2) }) }; return h('button', { key: t.id, 'aria-label': t.name, onclick: app.run(async () => { const photo = t.max && !['chapter', 'faces', 'index', 'quote'].includes(t.id) ? await choosePhotos(app, { max: t.max, title: t.name }) : []; if (t.min && !photo.length) return; const id = await c.insert({ ...q, ph: seat(t.id, photo.map(phOf)) }, after); if (id) { l.close(); if (t.id === 'line' || t.id === 'nums') (t.id === 'line' ? events : numbers)(c, id); else if (fieldsOf(t.id).length && !photo.length) words(c, id); } }) }, shot('n' + t.id, t.id + book.st.cloth, cw, Math.round(cw * 2 / 3), (px) => paintSpread(q, book.st, { px, edit: true, who: book.opts(q, 2).who, say: () => '' })), h('span', t.name)); })) }); return l;
}
