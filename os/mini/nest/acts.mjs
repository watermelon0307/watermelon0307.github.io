// 搬家具的規則：找空位、轉向、帶著上面的東西一起走、復原。畫面在 edit.mjs。
import { GOODS } from './goods.mjs';
import { things, trouble, sizeOf, topsOf, boxOf, landing } from './scene.mjs';
import { onFloor, onWall } from './plate.mjs';
import { iso } from './iso.mjs';
import { H, KNEE, ceil } from './shell.mjs';

export const MOST = 140;
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null), r2 = (n) => Math.round(n * 5) / 5, clamp = (v, a, b) => Math.max(a, Math.min(Math.max(a, b), v));
export const BLANK = { w: 38, d: 38, floor: ['plank', '#CDA572'], wall: ['paint', '#F1EBDF'], trim: '#F1ECE2', view: 'garden' };
/** 資料 → 畫得出來的房間（少了什麼就補預設的） */
export const whole = (data) => ({ ...BLANK, ...data });
/** 存之前拿掉用不到的欄位 */
const slim = (o) => { const x = { k: o.k, x: r2(o.x), y: r2(o.y || 0), r: o.r & 3 }; if (o.z) x.z = r2(o.z); for (const k of ['s', 'on', 'c', 'n', 'l', 'p', 'b', 't', 'w']) if (o[k] != null && o[k] !== '' && o[k] !== 0) x[k] = o[k]; return x; };
const top = (room, o, it) => { const attic = room.shape === 'attic'; return o.s === 1 ? (attic ? KNEE : H) : attic ? Math.min(H, ceil(o.x)) : H; };
/** 這件東西腳底中心在畫面上的哪裡 */
export const footOf = (o) => { const [w, d] = sizeOf(o), it = GOODS.get(o.k), z = o.z || 0; return o.s === 1 ? iso(0, o.x + it.w / 2, z) : o.s === 2 ? iso(o.x + it.w / 2, 0, z) : iso(o.x + w / 2, o.y + d / 2, z); };

/** 腳底中心要放在畫面的 p：算出落在哪裡（地上、檯面上、牆上、從上面垂下來） */
export function put(room, o, p, list = things(room)) {
  const it = GOODS.get(o.k), n = { ...o };
  if (it.wall) { const w = onWall(p), len = w.s === 1 ? room.d : room.w; n.s = w.s; n.x = clamp(Math.round(w.u - it.w / 2), 0, len - it.w); n.y = 0; n.r = 0; n.z = it.floor0 ? 0 : clamp(Math.round(w.z * 2) / 2, 0, top(room, n, it) - it.h); return n; }
  delete n.s; const [w, d] = sizeOf(n, it);
  if (it.hang) { const [x, y] = onFloor(p, o.z || 0); n.x = clamp(Math.round(x - w / 2), 0, room.w - w); n.y = clamp(Math.round(y - d / 2), 0, room.d - d); return n; }
  if (it.small) { const t = landing(it, n.r, p, list, o.id); if (t) { const [a, b, c, e] = t.rect; n.x = clamp(r2(t.x - w / 2), a - .4, c + .4 - w); n.y = clamp(r2(t.y - d / 2), b - .4, e + .4 - d); n.z = t.z; n.on = t.on; return n; } }
  delete n.on; n.z = 0; const [x, y] = onFloor(p, 0); n.x = clamp(Math.round(x - w / 2), 0, room.w - w); n.y = clamp(Math.round(y - d / 2), 0, room.d - d); return n;
}
/** 上面放的東西跟著走：from 搬之前、to 搬之後 → 新的孩子們 */
export function carry(from, to, kids) {
  const A = GOODS.get(from.k); if (from.s || to.s) return kids.map((k) => { const along = from.s === 1 ? k.y - from.x : k.x - from.x, deep = from.s === 1 ? k.x : k.y, turned = from.s !== to.s, n = { ...k, z: k.z + (to.z || 0) - (from.z || 0) }, len = from.s === 1 ? sizeOf(k)[1] : sizeOf(k)[0], at = turned ? A.w - along - len : along; if (turned) n.r = (k.r + (to.s === 1 ? 3 : 1)) & 3; if (to.s === 1) { n.x = deep; n.y = to.x + at; } else { n.x = to.x + at; n.y = deep; } return n; });
  const q = (to.r - from.r) & 3, [fw, fd] = sizeOf(from), [tw, td] = sizeOf(to), dz = (to.z || 0) - (from.z || 0);
  return kids.map((k) => { const [w, d] = sizeOf(k); let x = k.x + w / 2 - from.x - fw / 2, y = k.y + d / 2 - from.y - fd / 2; for (let i = 0; i < q; i++) [x, y] = [-y, x]; const n = { ...k, r: (k.r + q) & 3, z: (k.z || 0) + dz }, [w2, d2] = sizeOf(n); n.x = to.x + tw / 2 + x - w2 / 2; n.y = to.y + td / 2 + y - d2 / 2; return n; });
}
/** 離 (cx, cy) 最近、放得下的地方。kids 也要一起放得下 */
export function nearest(room, o, cx, cy, list, far = 99) {
  const it = GOODS.get(o.k), [w, d] = sizeOf(o, it), spots = []; for (let x = 0; x <= room.w - w + .01; x++) for (let y = 0; y <= room.d - d + .01; y++) { const m = Math.hypot(x + w / 2 - cx, y + d / 2 - cy); if (m <= far) spots.push([m, x, y]); }
  spots.sort((a, b) => a[0] - b[0]); for (const [, x, y] of spots) { const n = { ...o, x, y }; if (!trouble(room, n, list)) return n; } return null;
}

/** 新東西先放在合理的地方：書櫃靠牆、相框掛牆上、小東西上桌、吊燈垂在中間 */
export function drop(room, k, near, list = things(room), sel = null) {
  const it = GOODS.get(k), o = { id: 'new', k, x: 0, y: 0, r: 0 }, [cx, cy] = near || [room.w * .5, room.d * .5]; if (it.lamp) o.l = 1;
  if (it.wall) {
    const h = it.floor0 ? 0 : it.cut ? (it.h > 16 ? 0 : 8) : it.tops ? 13 : it.h > 12 ? 1.4 : it.cat === 'open' ? .5 : 13;
    for (const s of [2, 1]) { const len = s === 1 ? room.d : room.w, z = clamp(h, 0, top(room, { s, x: s === 2 && room.shape === 'attic' ? 10 : 0 }, it) - it.h), row = []; for (let x = 0; x + it.w <= len; x++) row.push(x); row.sort((a, b) => Math.abs(a + it.w / 2 - len * .5) - Math.abs(b + it.w / 2 - len * .5)); for (const x of row) { const n = { ...o, s, x, z }, b = boxOf(n); if (!trouble(room, n, list) && !list.some((q) => { const c = boxOf(q); return q.s === s && b[0] < c[3] && c[0] < b[3] && b[1] < c[4] && c[1] < b[4] && b[2] < c[5] && c[2] < b[5]; })) return n; } }
    return { ...o, s: 2, x: Math.max(0, Math.round((room.w - it.w) / 2)), z: clamp(h, 0, H - it.h) };
  }
  if (it.hang) return { ...o, z: H - it.h, x: clamp(Math.round(cx - it.w / 2), room.shape === 'attic' ? 10 : 0, room.w - it.w), y: clamp(Math.round(cy - it.d / 2), 0, room.d - it.d) };
  if (it.small) {
    const hosts = [...(sel ? list.filter((q) => q.id === sel) : []), ...list.filter((q) => q.id !== sel && ['table', 'store', 'cook', 'open'].includes(GOODS.get(q.k).cat) && !q.s)];
    for (const q of hosts) for (const [a, b, c, d, z] of topsOf(q)) if (it.w <= c - a + .4 && it.d <= d - b + .4) for (const [u, v] of [[.5, .5], [.15, .5], [.85, .5], [.3, .2], [.7, .8], [.3, .8], [.7, .2]]) { const n = { ...o, on: q.id, z, x: r2(a + (c - a - it.w) * u), y: r2(b + (d - b - it.d) * v) }; if (!trouble(room, n, list)) return n; }
  }
  if (it.flat) return { ...o, x: clamp(Math.round(cx - it.w / 2), 0, room.w - it.w), y: clamp(Math.round(cy - it.d / 2), 0, room.d - it.d) };
  if (it.against || it.cat === 'store' || it.cat === 'cook' || it.h > 15) {
    for (let x = 0; x + it.w <= room.w; x++) { const n = { ...o, x, y: 0 }; if (!trouble(room, n, list)) return n; } for (let y = 0; y + it.w <= room.d; y++) { const n = { ...o, r: 3, x: 0, y }; if (!trouble(room, n, list)) return n; }
  }
  return nearest(room, { ...o, r: 0 }, cx, cy, list) || nearest(room, { ...o, r: 1 }, cx, cy, list);
}

export class Acts {
  constructor(app, id, tell) { this.app = app; this.s = app.store; this.id = id; this.tell = tell; this.past = []; this.next = []; this.temp = null; }
  get item() { return this.s.get(this.id); }
  /** 現在的房間：伺服器的內容加上手上正在拖的 */
  get room() { const d = whole(this.item?.data); if (this.temp) for (const k in this.temp) if (this.temp[k]) d[k] = this.temp[k]; else delete d[k]; return d; }
  get list() { return things(this.room); }
  get(id) { const o = this.room['o:' + id]; return o && GOODS.has(o.k) ? { id, ...o } : null; }
  kids(id) { return this.list.filter((o) => o.on === id); }
  newId() { const d = this.item?.data || {}; let id; do id = Math.random().toString(36).slice(2, 7); while (d['o:' + id]); return id; }
  hold(objs) { this.temp = objs ? Object.fromEntries(objs.map((o) => ['o:' + o.id, o])) : null; }

  /** 存一筆改動；say 是復原時的說法。對方剛好動了同一件，就照他的 */
  async commit(patch, say) {
    const d = this.item?.data || {}, step = { before: {}, after: {}, say }; for (const k in patch) { step.before[k] = d[k] ?? null; step.after[k] = patch[k]; } if (Object.keys(patch).every((k) => same(step.before[k], patch[k]))) return true;
    this.past.push(step); if (this.past.length > 60) this.past.shift(); this.next = []; const p = this.s.save(this.id, { data: patch }); this.tell?.(); return this.#wait(p, step, patch);
  }
  async #wait(p, step, patch) {
    try { await p; return true; } catch (e) {
      const i = this.past.indexOf(step); if (i >= 0) this.past.splice(i, 1);
      if (e.code === 'CONFLICT') { const k = Object.keys(patch).find((x) => x.startsWith('o:')), o = k && (patch[k] || step.before[k]); this.app.toast(this.app.room.nameOf(e.item?.editor) + '剛剛也動了' + (GOODS.get(o?.k)?.name || '這裡') + '，先照他的'); } else this.app.stage.fail(e);
      this.tell?.(); return false;
    }
  }
  /** 復原或重做：只動「還是我改過的樣子」的那幾件，對方後來改的不碰 */
  async back(redo = false) {
    const from = redo ? this.next : this.past, to = redo ? this.past : this.next, step = from.pop(); if (!step) return; const d = this.item?.data || {}, patch = {}; let left = 0;
    for (const k in step.after) if (same(d[k], step.after[k])) patch[k] = step.before[k]; else left++;
    if (!Object.keys(patch).length) { this.app.toast('後來又被動過，這一步就不改回去了'); this.tell?.(); return; }
    const turned = { before: Object.fromEntries(Object.keys(patch).map((k) => [k, step.after[k]])), after: patch, say: step.say }; to.push(turned); const p = this.s.save(this.id, { data: patch }); this.tell?.(); if (left) this.app.toast('有 ' + left + ' 件後來又被動過，留著沒動');
    try { await p; } catch (e) { const i = to.indexOf(turned); if (i >= 0) to.splice(i, 1); this.app.stage.fail(e); this.tell?.(); }
  }
  pack(objs) { return Object.fromEntries(objs.map((o) => ['o:' + o.id, slim(o)])); }

  // ---------- 動作 ----------
  /** 放一件新的，回傳它的編號（存檔在背後跑，失敗會自己退回去） */
  add(o) { if (this.list.length >= MOST) { this.app.toast('這個房間放滿了，收掉幾件再放'); return null; } const n = { ...o, id: this.newId(), b: this.app.me, t: Math.round(this.s.now() / 1000) }; this.commit(this.pack([n]), '放' + GOODS.get(o.k).name); return n.id; }
  move(from, to, kids) { return this.commit(this.pack([to, ...carry(from, to, kids)]), '搬' + GOODS.get(from.k).name); }
  /** 轉 90 度：原地轉不過去就挪到旁邊最近的空位 */
  turn(id) {
    const o = this.get(id), it = GOODS.get(o.k), room = this.room, kids = this.kids(id), list = this.list.filter((q) => q.on !== id); if (it.wall) return false;
    const [w, d] = sizeOf(o, it), cx = o.x + w / 2, cy = o.y + d / 2, n = { ...o, r: ((o.r || 0) + 1) & 3 }, [w2, d2] = sizeOf(n, it), snap = o.on ? r2 : Math.round; n.x = clamp(snap(cx - w2 / 2), 0, room.w - w2); n.y = clamp(snap(cy - d2 / 2), 0, room.d - d2);
    const ok = !trouble(room, n, list) ? n : o.on || it.hang ? null : nearest(room, n, cx, cy, list, 8); if (!ok) { this.app.toast('這裡轉不過去，先挪開一點'); return false; } return this.commit(this.pack([ok, ...carry(o, ok, kids)]), '轉' + it.name);
  }
  tint(id, slot, i) { const o = this.get(id), it = GOODS.get(o.k), c = it.slots.map((s, n) => o.c?.[n] ?? s[2]); c[slot] = i; return this.commit(this.pack([{ ...o, c }]), '換顏色'); }
  patch(id, p, say) { const o = this.get(id); return o && this.commit(this.pack([{ ...o, ...p }]), say); }
  /** 層次：牆上和地毯誰蓋著誰 */
  layer(id, up) { const o = this.get(id), l = this.list.filter((q) => q.id !== id && (o.s ? q.s === o.s : GOODS.get(q.k).flat)), n = l.map((q) => q.n || 0); return this.patch(id, { n: l.length ? (up ? Math.max(...n) + 1 : Math.min(...n) - 1) : 0 }, up ? '移到前面' : '移到後面'); }
  height(id, by) { const o = this.get(id), it = GOODS.get(o.k), room = this.room, n = { ...o, z: clamp((o.z || 0) + by, 0, top(room, o, it) - it.h) }, why = trouble(room, n, this.list.filter((q) => q.on !== id)); if (why) { this.app.toast(why); return false; } return this.commit(this.pack([n, ...carry(o, n, this.kids(id))]), '調高低'); }
  /** 再放一件一樣的：找旁邊的空位 */
  copy(id) {
    const o = this.get(id), it = GOODS.get(o.k), room = this.room, list = this.list, look = { c: o.c, l: o.l, p: o.p, r: o.r }, [w, d] = sizeOf(o, it); let n = null;
    if (o.s) n = { ...drop(room, o.k, null, list), ...look }; else if (o.on) { const t = drop(room, o.k, null, list, o.on); n = t && { ...t, ...look }; if (n && trouble(room, n, list)) n = { ...t, ...look, r: t.r }; } else if (it.flat || it.hang) n = { ...o, x: clamp(o.x + 2, 0, room.w - w), y: clamp(o.y + 2, 0, room.d - d) }; else n = nearest(room, { ...o, id: 'new' }, o.x + w / 2, o.y + d / 2, list);
    if (!n) { this.app.toast('沒有空位了，先挪出一塊地方'); return null; } delete n.w; return this.add(n);
  }
  /** 換成同一類的別款：盡量留在原地，顏色的色盤一樣就沿用 */
  swap(id, k) {
    const o = this.get(id), A = GOODS.get(o.k), B = GOODS.get(k), room = this.room, kids = this.kids(id), list = this.list.filter((q) => q.id !== id && q.on !== id), c = B.slots.map((x, i) => (A.slots[i]?.[1] === x[1] ? o.c?.[i] ?? A.slots[i][2] : x[2])); let n = { ...o, k, c, l: B.lamp ? o.l ?? 1 : 0, p: B.photos ? (o.p || []).slice(0, B.photos) : null }; if (!n.p?.length) delete n.p;
    if (o.s) { n.x = clamp(Math.round(o.x + (A.w - B.w) / 2), 0, (o.s === 1 ? room.d : room.w) - B.w); n.z = B.floor0 ? 0 : clamp(o.z || 0, 0, top(room, o, B) - B.h); } else { const [w, d] = sizeOf(o, A), [w2, d2] = sizeOf(n, B), snap = o.on ? r2 : Math.round; n.x = clamp(snap(o.x + (w - w2) / 2), 0, room.w - w2); n.y = clamp(snap(o.y + (d - d2) / 2), 0, room.d - d2); if (B.hang) n.z = H - B.h; }
    if (trouble(room, n, list)) n = o.s || o.on || B.hang ? null : nearest(room, n, o.x + sizeOf(o, A)[0] / 2, o.y + sizeOf(o, A)[1] / 2, list, 10); if (!n) { this.app.toast(B.name + '這裡放不下，先挪開一點'); return false; }
    // 上面的東西：新的檯面放得下就跟著上去，放不下的先收起來
    const patch = this.pack([n]); let off = 0; for (const q of kids) { const t = topsOf(n)[0], [w, d] = sizeOf(q); if (t && w <= t[2] - t[0] + .4 && d <= t[3] - t[1] + .4) Object.assign(patch, this.pack([{ ...q, x: clamp(q.x + n.x - o.x, t[0] - .4, t[2] + .4 - w), y: clamp(q.y + n.y - o.y, t[1] - .4, t[3] + .4 - d), z: t[4] }])); else { patch['o:' + q.id] = null; off++; } }
    if (off) this.app.toast('上面有 ' + off + ' 件放不下，先收起來了', { action: { label: '復原', run: () => this.back() } }); return this.commit(patch, '換成' + B.name);
  }
  /** 收走，連同放在上面的 */
  async remove(id) { const o = this.get(id), all = [o, ...this.kids(id)], ok = await this.commit(Object.fromEntries(all.map((q) => ['o:' + q.id, null])), '收走' + GOODS.get(o.k).name); if (ok) this.app.toast('收走了' + GOODS.get(o.k).name + (all.length > 1 ? '和上面的 ' + (all.length - 1) + ' 件' : ''), { action: { label: '復原', run: () => this.back() } }); return ok; }
  /** 改房間大小：靠外面的東西往裡面挪，挪不下就說是哪一件 */
  resize(w, d) {
    const room = { ...this.room, w, d }, patch = { w, d }, done = [], all = this.list.filter((o) => !o.on);
    for (const o of all.sort((a, b) => !!b.s - !!a.s)) {
      const it = GOODS.get(o.k), kids = this.kids(o.id); let n = { ...o };
      if (o.s) n.x = clamp(o.x, 0, (o.s === 1 ? d : w) - it.w); else { const [a, b] = sizeOf(o, it); n.x = clamp(o.x, 0, w - a); n.y = clamp(o.y, 0, d - b); if (trouble(room, n, done)) n = nearest(room, n, n.x + a / 2, n.y + b / 2, done); }
      if (!n || trouble(room, n, o.s ? [] : done)) { this.app.toast(it.name + '會放不下，先收走再改'); return false; } done.push(n); if (n.x !== o.x || n.y !== o.y) Object.assign(patch, this.pack([n, ...carry(o, n, kids)]));
    }
    return this.commit(patch, '改大小');
  }
  /** 換牆面：玻璃屋沒有牆可以開窗，也沒有斜屋頂 */
  wall(style, hex) { const p = { wall: [style, hex] }; if (style === 'glass') { if (this.room.shape) p.shape = null; const cut = this.list.filter((o) => GOODS.get(o.k).cut); for (const o of cut) p['o:' + o.id] = null; if (cut.length) this.app.toast('整面都是玻璃了，原來的窗先收起來', { action: { label: '復原', run: () => this.back() } }); } return this.commit(p, '換牆面'); }
  shape(v) { const room = { ...this.room, shape: v || undefined }, bad = this.list.find((o) => !o.on && trouble(room, o, [])); if (v && bad) { this.app.toast('斜屋頂那邊太低，先把' + GOODS.get(bad.k).name + '往外挪'); return false; } return this.commit({ shape: v || null, ...(v && this.room.wall[0] === 'glass' ? { wall: ['paint', '#F1EBDF'] } : {}) }, '改屋頂'); }
}
