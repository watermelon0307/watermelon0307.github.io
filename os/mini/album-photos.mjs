// 共享空間裡的照片：縮圖、準備、放上去、挑幾張。相冊、拼貼、回憶冊、週報都用這一支。
//
//   thumb(id)  photo(id)            縮圖／原圖的網址（給 <img>）
//   see(root).put(img, id)          捲到附近才去拿縮圖
//   prepare(file)                   壓縮好的 { data, thumb, w, h, at, shot, key }
//   uploads(room)                   放照片的排隊：一次兩張、斷線自己重試、離開小程式也繼續
//   pickPhotos(app, { min, max })   一頁照片讓人挑，也可以從手機加；回傳 [{ id, w, h, at, text, by }]
//
// 原圖（最長邊 1600）在 warmth_mini_blobs，縮圖（最長邊 400）在 warmth_mini_thumbs，同一個編號。
// 縮圖拿過就留在這台裝置：IndexedDB warmth-social / kv，鍵 th:<編號>，最多 1500 張。
// 一定要成立的事：重新編碼過才送出去，照片裡的定位資訊不會跟著上傳；拍攝時間在這台裝置上讀出來另外存。
import { h, css, icon, btn, waiting, broken } from '../social/kit.mjs';
import { rpc, uuid, pid } from '../social/net.mjs';
import { blobURL, pick, readData, vault } from '../social/media.mjs';
import { MiniStore } from './store.mjs';

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const toBlob = (data) => { const [head, body] = data.split(','), bin = atob(body), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type: /^data:([^;,]+)/.exec(head)?.[1] || 'image/jpeg' }); };

// ---------- 縮圖 ----------
const KEEP = 1500, mem = new Map(), asked = new Map();   // mem：編號 → 網址；asked：編號 → { p, ok, no }
let batch = [], timer = 0, index = null, saveT = 0;
const hold = (id, b) => { const u = URL.createObjectURL(b); mem.set(id, u); if (mem.size > KEEP) { const [k, old] = mem.entries().next().value; mem.delete(k); setTimeout(() => URL.revokeObjectURL(old), 60000); } return u; };
async function keep(id, b) {
  index ||= (await vault.get('kv', 'th:index')) || [];
  if (!index.includes(id)) index.push(id);
  await vault.set('kv', 'th:' + id, { b, at: Date.now() });
  if (index.length > KEEP) for (const old of index.splice(0, 200)) vault.del('kv', 'th:' + old);
  clearTimeout(saveT); saveT = setTimeout(() => vault.set('kv', 'th:index', index), 1500);
}
/** 縮圖的網址。同一批一起問伺服器；很舊的照片沒有縮圖就用原圖 */
export function thumb(id) {
  if (!id) return Promise.reject(new Error('沒有照片'));
  if (mem.has(id)) return Promise.resolve(mem.get(id));
  const old = asked.get(id); if (old) return old.p;
  const j = {}; j.p = new Promise((ok, no) => { j.ok = ok; j.no = no; }); asked.set(id, j); j.p.finally(() => asked.delete(id)).catch(() => {});
  vault.get('kv', 'th:' + id).then((x) => { if (x?.b) { j.ok(hold(id, x.b)); return; } batch.push(id); if (!timer) timer = setTimeout(flush, 24); });
  return j.p;
}
async function flush() {
  timer = 0; const ids = batch.splice(0, 32); if (batch.length) timer = setTimeout(flush, 60);
  try {
    const got = await rpc('album_thumbs', { p_ids: ids });
    for (const id of ids) { const j = asked.get(id); if (got[id]) { const b = toBlob(got[id]); keep(id, b); j?.ok(hold(id, b)); } else blobURL(id).then((u) => j?.ok(u), (e) => j?.no(e)); }
  } catch (e) { for (const id of ids) asked.get(id)?.no(e); }
}
/** 解除好友之後只能看 */
export const locked = (app) => app.room.direct && app.room.info?.peer?.friend === false;
/** 剛在這台裝置做好的縮圖：不用再跟伺服器要一次 */
export function seed(id, thumbData, data) { if (thumbData && !mem.has(id)) { const b = toBlob(thumbData); hold(id, b); keep(id, b); } if (data) vault.set('blob', id, { b: toBlob(data), at: Date.now() }); }

let going = 0; const line = [];
const turn = () => { while (going < 3 && line.length) { going++; const { id, ok, no } = line.pop(); blobURL(id).then(ok, no).finally(() => { going--; turn(); }); } };
/** 原圖的網址。一次最多拿三張，最後要的先拿（使用者正在看的那一張） */
export const photo = (id) => new Promise((ok, no) => { line.push({ id, ok, no }); turn(); });

/** const eye = see(捲動區)：eye.put(img, id) 捲到附近才載入；big＝先縮圖再換原圖；eye.stop() 關頁時停 */
export function see(root) {
  const jobs = new WeakMap(), io = 'IntersectionObserver' in window ? new IntersectionObserver((list) => { for (const x of list) if (x.isIntersecting) { io.unobserve(x.target); load(x.target); } }, { root, rootMargin: '500px 0px' }) : null;
  const show = (img, u) => { img.onload = () => img.classList.add('ok'); img.src = u; };
  const load = (img) => { const j = jobs.get(img); if (!j) return; thumb(j.id).then((u) => { if (jobs.get(img) !== j) return; show(img, u); if (j.big) photo(j.id).then((full) => { if (jobs.get(img) === j && img.isConnected) img.src = full; }, () => {}); }, () => { if (jobs.get(img) === j) img.closest('button,span,div')?.classList.add('lost'); }); };
  return {
    put(img, id, big = false) { const had = jobs.get(img); if (had && had.id === id && had.big === big) return; jobs.set(img, { id, big }); if (had) img.classList.remove('ok'); if (mem.has(id) && !big) { show(img, mem.get(id)); return; } if (io) io.observe(img); else load(img); },
    stop() { io?.disconnect(); }
  };
}

// ---------- 準備一張照片 ----------
/** 相機寫在照片裡的拍攝時間（毫秒）；沒有就是 null */
async function taken(file) {
  try {
    const v = new DataView(await file.slice(0, 262144).arrayBuffer()); if (v.getUint16(0) !== 0xFFD8) return null;
    for (let p = 2; p < v.byteLength - 12;) {
      const m = v.getUint16(p); if ((m & 0xFF00) !== 0xFF00) return null;
      if (m === 0xFFE1 && v.getUint32(p + 4) === 0x45786966) {
        const o = p + 10, le = v.getUint16(o) === 0x4949, u16 = (x) => v.getUint16(x, le), u32 = (x) => v.getUint32(x, le);
        const find = (ifd, want) => { const n = u16(ifd); for (let i = 0; i < n; i++) { const e = ifd + 2 + i * 12; if (u16(e) === want) return e; } return 0; };
        const read = (e) => { if (!e) return null; let s = ''; for (let i = 0; i < 19; i++) s += String.fromCharCode(v.getUint8(o + u32(e + 8) + i)); const t = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)$/.exec(s); return t ? new Date(+t[1], +t[2] - 1, +t[3], +t[4], +t[5], +t[6]).getTime() : null; };
        const ifd0 = o + u32(o + 4), sub = find(ifd0, 0x8769); return (sub && read(find(o + u32(sub + 8), 0x9003))) || read(find(ifd0, 0x0132));
      }
      p += 2 + v.getUint16(p + 2);
    }
  } catch { /* 讀不到就用檔案的時間 */ }
  return null;
}
const hash = (s) => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (b >>> 0).toString(36) + (a >>> 0).toString(36); };
/** 同一張照片再挑一次，認得出來 */
export const keyOf = (file) => hash(file.name + '|' + file.size + '|' + file.lastModified);
const SHOT = /screen ?shot|screenshot|截圖|截屏|螢幕|屏幕|スクリーンショット/i;
const draw = (src, w, hh, max) => { const k = Math.min(1, max / Math.max(w, hh)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(hh * k)); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, 0, 0, c.width, c.height); return c; };
function encode(c, bytes, q0) { for (let k = 0; k < 6; k++) { for (let q = q0; q >= .5; q -= .1) { const d = c.toDataURL('image/jpeg', q); if (d.length <= bytes) return { d, c }; } c = draw(c, c.width, c.height, Math.max(c.width, c.height) * .8); } throw new Error('這張照片縮不下來，換一張試試。'); }
/** File 或 data URL → { data, thumb, w, h, at, shot, key, name } */
export async function prepare(file, { side = 1600, bytes = 320000 } = {}) {
  const raw = typeof file === 'string', url = raw ? file : URL.createObjectURL(file);
  try {
    const im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => (i.naturalWidth ? ok(i) : no(new Error('這張照片讀不出來。'))); i.onerror = () => no(new Error('這張照片讀不出來。')); i.src = url; });
    const w = im.naturalWidth, hh = im.naturalHeight, at = raw ? null : await taken(file), name = raw ? '' : file.name || '';
    const shot = !raw && (SHOT.test(name) || (file.type === 'image/png' && !at && (w / hh > 1.7 || hh / w > 1.7)));
    let big = draw(im, w, hh, side), data, sw = big.width, sh = big.height;
    if (!raw && file.type === 'image/gif' && file.size < 460000) data = await readData(file);   // 會動的圖照原樣
    else { const r = encode(big, bytes, shot ? .92 : .84); data = r.d; big = r.c; sw = big.width; sh = big.height; }
    const thumbData = encode(draw(big, big.width, big.height, 400), 34000, .74).d;
    const last = !raw && file.lastModified > 9e11 && file.lastModified < Date.now() ? file.lastModified : 0;
    return { data, thumb: thumbData, w: sw, h: sh, at: at || last || Date.now(), shot, key: raw ? '' : keyOf(file), name };
  } finally { if (!raw) URL.revokeObjectURL(url); }
}

// ---------- 放上去 ----------
const queues = new Map();
class Uploads {
  constructor(room) { this.room = room; this.jobs = []; this.subs = new Set(); this.run = 0; this.done = 0; window.addEventListener('online', () => this.retry(true)); }
  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  tell(done) { for (const f of [...this.subs]) { try { f(done); } catch (e) { console.warn('[album]', e); } } }
  /** 先準備好、放著等：確認之後 send() 才送。files 是 File[] 或 data URL[] */
  add(files) { const list = files.map((file) => ({ id: uuid(), file, key: typeof file === 'string' ? '' : keyOf(file), name: file.name || '', state: 'make', hold: true })); this.jobs.push(...list); if (this.jobs.every((j) => j.hold)) this.done = 0; this.pump(); return list; }
  /** 確認要放：item(工作) 給那一列的內容；不給 item＝只放檔案 */
  send(list, item) { for (const j of list) { j.item = item; j.hold = false; } this.pump(); this.tell(); }
  drop(list) { const x = new Set([].concat(list)); this.jobs = this.jobs.filter((j) => !x.has(j)); for (const j of x) j.dead = true; this.tell(); }
  retry(auto) { for (const j of this.jobs) if (j.state === 'fail' && (!auto || j.code === 'NET')) { j.state = j.data ? 'wait' : 'make'; j.error = ''; j.tries = 0; } this.pump(); this.tell(); }
  get live() { return this.jobs.filter((j) => !j.hold); }
  pump() {
    while (this.run < 2) {
      const j = this.jobs.find((x) => !x.busy && x.state === 'wait' && !x.hold) || this.jobs.find((x) => !x.busy && x.state === 'make'); if (!j) return;
      j.busy = true; this.run++; this.step(j).finally(() => { j.busy = false; this.run--; this.pump(); });
    }
  }
  async step(j) {
    try {
      if (j.state === 'make') { const r = await prepare(j.file); Object.assign(j, r, { name: j.name || r.name }); j.file = null; j.state = 'wait'; if (!j.dead) this.tell(); return; }
      j.state = 'send'; this.tell();
      const it = j.item?.(j), r = await rpc('album_put', { p_room: this.room, p_id: j.id, p_data: j.data, p_thumb: j.thumb, p_item: it || null, p_name: j.name });
      seed(j.id, j.thumb, j.data); j.state = 'done'; j.out = r; this.jobs = this.jobs.filter((x) => x !== j); this.done++; j.ok?.(j); this.tell(j);
    } catch (e) {
      j.code = e.code; j.tries = (j.tries || 0) + 1;
      if (e.code === 'NET' && navigator.onLine !== false && j.tries < 4) { j.state = 'wait'; await wait(800 * 2 ** j.tries); return; }
      j.state = 'fail'; j.error = e.message; j.no?.(e);
      if (/^LINK_(RATE|LIMIT|NOT_FRIEND|FORBIDDEN)$/.test(e.code)) for (const x of this.jobs) if (!x.hold && x.state === 'wait') { x.state = 'fail'; x.error = e.message; x.code = e.code; }   // 滿了、到上限：後面的不用再一張一張撞
      this.tell();
    }
  }
}
/** 這個聊天室的排隊。放在模組裡，關掉小程式也會繼續放完 */
export function uploads(room) { if (!queues.has(room)) queues.set(room, new Uploads(room)); return queues.get(room); }

// ---------- 別的小程式要看相冊 ----------
/** 相冊的資料（唯讀用）：同一次打開共用一份，關掉小程式時一起關 */
export async function albumStore(app) { if (app.key === 'album') return app.store; if (!app.album) { app.album = new MiniStore(app.room.id, 'album'); app.on(() => { app.album?.close(); app.album = null; }); app.albumP = app.album.open(); } await app.albumP; return app.album; }
export const whenOf = (x) => +x.data.at || x.made;
export const newest = (a, b) => whenOf(b) - whenOf(a) || b.made - a.made || (a.id < b.id ? 1 : -1);
export const brief = (x) => ({ id: x.data.blob, w: x.data.w || 1, h: x.data.h || 1, at: whenOf(x), text: x.body, by: x.author });

/** 挑照片的一頁。value 是已經選的編號；取消回 null */
export async function pickPhotos(app, { title = '選照片', min = 1, max = 12, value = [], ok = '選好了', from, to } = {}) {
  await css(import.meta.url, './album.css');
  const chosen = new Map(), q = uploads(app.room.id), fresh = []; let store = null, error = null, album = null, shown = 120;
  const v = app.stage.push((v) => {
    v.title(title); v.el.classList.add('al-pick'); const eye = see(v.body); v.on(eye.stop); v.on(q.on(() => { v.redraw(); foot(); }));
    const foot = () => v.foot(btn(chosen.size ? ok + '（' + chosen.size + '）' : ok, () => { if (fresh.some((x) => chosen.has(x.id) && !x.sent)) { app.toast('還有照片在放，等一下。'); return; } v.close([...chosen.values()]); }, { kind: 'main', block: true, disabled: chosen.size < min }));
    const flip = (p) => { if (chosen.has(p.id)) chosen.delete(p.id); else if (max === 1) { chosen.clear(); chosen.set(p.id, p); } else if (chosen.size >= max) { app.toast('最多 ' + max + ' 張'); return; } else chosen.set(p.id, p); v.redraw(); foot(); };
    const add = async () => {
      const files = (await pick({ multi: max > 1 })).slice(0, max); if (!files.length || !v.alive) return;
      const jobs = q.add(files);
      for (const j of jobs) { const x = { id: j.id, job: j, by: pid(), text: '' }; fresh.unshift(x); if (chosen.size < max) chosen.set(j.id, x); j.ok = () => { Object.assign(x, { w: j.w, h: j.h, at: j.at, sent: true }); v.redraw(); foot(); }; j.no = (e) => { chosen.delete(x.id); fresh.splice(fresh.indexOf(x), 1); q.drop(j); app.stage.fail(e); v.redraw(); foot(); }; }
      q.send(jobs, null); v.redraw(); foot();
    };
    const cell = (p, no) => { const img = h('img'), going = p.job && !p.sent; if (!going) eye.put(img, p.id); else if (p.job.thumb) { img.src = p.job.thumb; img.classList.add('ok'); } return h('button.al-c', { key: p.id + (going ? (p.job.thumb ? ':b' : ':a') : ''), keep: true, 'aria-pressed': !!no, 'aria-label': '照片' + (p.text ? '：' + p.text : ''), onclick: () => flip(p), class: [no && 'on', going && 'busy'], data: { n: no || null } }, img); };
    v.draw(() => {
      if (!store) return error ? broken(error, load) : waiting();
      const books = store.list('album'), all = store.list('photo', { sort: newest, where: (x) => (!album || x.parent === album) && (!from || whenOf(x) >= from) && (!to || whenOf(x) < to) }).map(brief), order = [...chosen.keys()], no = (id) => order.indexOf(id) + 1;
      return [
        books.length ? h('div.al-tabs', { role: 'tablist' }, [[null, '全部'], ...books.map((b) => [b.id, b.title])].map(([id, t]) => h('button', { key: String(id), role: 'tab', 'aria-selected': album === id, onclick: () => { album = id; shown = 120; v.redraw(); } }, t))) : null,
        h('div.al-grid', { style: { '--n': 4 } }, h('button.al-c.add', { key: 'add', onclick: add, 'aria-label': '從手機加' }, icon('plus', 24), h('small', '從手機')), !album && fresh.map((p) => cell(p, no(p.id))), all.slice(0, shown).map((p) => cell(p, no(p.id)))),
        all.length > shown ? h('div.al-more', btn('更多', () => { shown += 240; v.redraw(); }, { kind: 'text' })) : null,
        !all.length && !fresh.length && !album ? h('p.so-note', { style: { textAlign: 'center', marginTop: '28px' } }, '相冊裡還沒有照片') : null
      ];
    });
    const load = async () => { error = null; try { store = await albumStore(app); v.on(store.on(() => v.redraw())); for (const id of value) { const x = store.list('photo').find((y) => y.data.blob === id); if (x) chosen.set(id, brief(x)); } foot(); } catch (e) { error = e; } if (v.alive) v.redraw(); };
    foot(); load();
  });
  const r = await v.done; if (!Array.isArray(r)) return null;
  return r.map(({ job, sent, ...p }) => (void job, void sent, p));
}
