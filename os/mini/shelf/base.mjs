// 坑單、片單、書單共用的小工具：編號、進度紀錄、存檔時的衝突、長清單、照片、日期。
import { h, field, iconBtn, input, segmented, time } from '../../social/kit.mjs';
import { prefs } from '../../social/net.mjs';
import { pickPhotos, putBlob, dropBlob, mediaURL, shrink } from '../../social/media.mjs';
import { crop } from '../../social/crop.mjs';

/** 同樣的內容算出同樣的編號：兩個人同時加同一部，伺服器只會留一筆 */
export function kin(...parts) {
  let a = 1779033703, b = 3144134277, c = 1013904242, d = 2773480762;
  for (const ch of parts.join('\u0001')) { const k = ch.codePointAt(0); a = b ^ Math.imul(a ^ k, 597399067); b = c ^ Math.imul(b ^ k, 2869860233); c = d ^ Math.imul(c ^ k, 951274213); d = a ^ Math.imul(d ^ k, 2716044179); }
  a = Math.imul(c ^ (a >>> 18), 597399067); b = Math.imul(d ^ (b >>> 22), 2869860233); c = Math.imul(a ^ (c >>> 17), 951274213); d = Math.imul(b ^ (d >>> 19), 2716044179);
  const x = [a ^ b ^ c ^ d, b ^ a, c ^ a, d ^ a].map((n) => (n >>> 0).toString(16).padStart(8, '0')).join('');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-4${x.slice(13, 16)}-8${x.slice(17, 20)}-${x.slice(20)}`;
}
/** 用固定的編號新增；以前刪掉過同一個，就給它新的編號 */
export async function addOnce(store, kind, patch, id) {
  try { return await store.add(kind, patch, id); } catch (e) { if (e.code !== 'LINK_GONE') throw e; return store.add(kind, patch); }
}

// ---------- 進度紀錄：「哪一天到哪裡」壓成一小段字，跟著每個人自己的標記走 ----------
const D0 = Date.UTC(2020, 0, 1) / 864e5, no = (key) => Math.round(Date.parse(key) / 864e5 - D0), key = (n) => new Date((n + D0) * 864e5).toISOString().slice(0, 10);
/** [{ d:'2026-12-23', n:12 }, …]，舊的在前 */
export const readLog = (s) => String(s || '').split(',').map((x) => { const [d, n] = x.split(':'); return { d: d ? key(parseInt(d, 36)) : '', n: +n }; }).filter((x) => x.d && Number.isFinite(x.n));
/** 記一筆。同一天只留最後一次；太長就把舊的抽掉一半，頭尾留著 */
export function writeLog(s, day, n, most = 110) {
  let l = readLog(s).filter((x) => x.d !== day); l.push({ d: day, n }); l.sort((a, b) => (a.d < b.d ? -1 : 1));
  if (l.length > most) l = l.filter((_, i) => i === 0 || i > l.length - most / 2 || i % 2);
  return l.map((x) => no(x.d).toString(36) + ':' + x.n).join(',');
}

// ---------- 存一張編輯過的表 ----------
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null), blank = (v) => (v === '' || v === undefined || (Array.isArray(v) && !v.length) ? null : v);
/** 只送我改過的欄位。同一欄對方也剛改過，問要留哪一個；對方改別欄會自動合在一起 */
export async function commit(app, base, next) {
  const s = app.store, patch = {}, data = {}; let now = s.get(base.id); if (!now) throw new Error('這個剛剛被刪掉了。');
  for (const k in next) if (k !== 'data' && !same(blank(next[k]), blank(base[k]))) patch[k] = next[k];
  for (const k in next.data || {}) if (!same(blank(next.data[k]), blank(base.data[k]))) data[k] = blank(next.data[k]);
  const clash = () => [...Object.keys(patch).filter((k) => !same(blank(now[k]), blank(base[k])) && !same(blank(now[k]), blank(patch[k]))), ...Object.keys(data).filter((k) => !same(now.data[k], base.data[k]) && !same(now.data[k], data[k])).map((k) => 'data.' + k)];
  const settle = async () => { const c = clash(); if (!c.length) return; const who = app.room.nameOf(now.editor), got = await app.stage.choose({ title: who + '剛剛也改了這裡', text: '同一個地方改成了不一樣的內容。', items: [{ id: 'mine', icon: 'pencil', title: '用我寫的' }, { id: 'theirs', icon: 'users', title: '留' + who + '寫的' }] }); if (!got) throw Object.assign(new Error('還沒存。'), { code: 'CANCEL' }); if (got === 'theirs') for (const k of c) k.startsWith('data.') ? delete data[k.slice(5)] : delete patch[k]; };
  await settle();
  for (let i = 0; i < 3; i++) {
    const p = { ...patch, ...(Object.keys(data).length ? { data } : {}) }; if (!Object.keys(p).length) return now;
    try { return await s.save(base.id, p, { force: i > 0 }); } catch (e) { if (e.code !== 'CONFLICT' || !e.item) throw e; now = e.item; await settle(); }
  }
  throw new Error('大家同時在改，等一下再試。');
}
/** 刪掉，留一個復原 */
export async function toss(app, id, text = '刪掉了') {
  await app.store.drop(id); app.toast(text, { action: { label: '復原', run: () => app.store.restore(id).catch((e) => app.stage.fail(e)) } });
}

// ---------- 畫面 ----------
/** 長清單：先畫一段，捲到底再接下去。const more = pages(24); [more.cut(list).map(…), more.tail(list, v.redraw)] */
export function pages(first = 24, step = first) {
  let n = first, io = null;
  return { cut: (l) => l.slice(0, n), reset: () => { n = first; },
    tail: (l, redraw) => { if (l.length <= n) return null; return h('div.shelf-more', { key: 'more', 'aria-hidden': 'true', ref: (el) => { io?.disconnect(); io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { io.disconnect(); n += step; redraw(); } }, { rootMargin: '700px' }); io.observe(el); }, gone: () => io?.disconnect() }); } };
}
/** 選一張照片、裁好、放進這個聊天室。取消回 null */
export async function photo(app, { ratio, title = '調整照片', side = 900, camera } = {}) {
  const [p] = await pickPhotos({ multi: false, side: 1600, camera }); if (!p) return null;
  const cut = ratio ? await crop(app.stage, p.data, { ratio, title, side }) : p.data; if (!cut) return null;
  const id = await putBlob(app.room.id, cut, ''), im = new Image(); im.src = cut; await im.decode().catch(() => {});
  return { id, w: im.naturalWidth || 1, h: im.naturalHeight || 1, data: cut };
}
/** 我的坑單裡那張封面照片，複製一份到這個聊天室 → { id, data }；沒有照片或帶不過來是 null */
export async function copyCover(app, w) {
  if (!w.cover) return null; try { const u = await mediaURL(w.cover); if (!u) return null; const { data } = await shrink(u, { side: 640, bytes: 160000 }); return { id: await putBlob(app.room.id, data, ''), data }; } catch { return null; }
}
/** 換掉的照片順手清掉；別人放的清不掉就留給每天的清理 */
export const forget = (id) => { if (id) dropBlob(id).catch(() => {}); };
/** 「我、小魚和阿哲」 */
export const people = (app, ids, me = '我') => { const l = ids.map((p) => (p === app.me ? me : app.room.nameOf(p))); return l.length < 3 ? l.join('、') : l.slice(0, -1).join('、') + '和' + l[l.length - 1]; };
/** 「12 月 6 日 六」 */
export const dayText = (k) => { const t = time.fromKey(k); return Number.isNaN(t) ? '' : time.date(t) + ' ' + time.weekShort(t); };
export const dayField = (label, value, onchange, o = {}) => field(label, input({ type: 'date', value: value || '', min: o.min, max: o.max, onchange, label }), o);
/** 一行欄位並排 */
export const pair = (...kids) => h('div.shelf-pair', kids);
/** 還沒送出去的東西先記在這台：離開再回來還在 */
export const draft = (name) => ({ get: () => prefs.peek?.('draft:' + name) ?? null, set: (v) => prefs.set('draft:' + name, v, 900), clear: () => prefs.set('draft:' + name, null, 0) });
/** 分段控制，按鈕加高到 44 */
export const seg = (...a) => h('div.shelf-seg', segmented(...a));
/** 一件東西自己那一頁的「⋯」：只放跟這件東西有關的事 */
export const itemMenu = (app, items) => iconBtn('more', '更多', (e) => app.stage.menu(e.currentTarget, items()));
/** 誰可以刪別人寫的話：群組的管理員。只有兩個人的聊天室，各管各的 */
export const keeper = (app) => app.lead && !app.room.direct;

/** 手指還按著的時候直接改畫面，順便改掉 h() 記得的樣子：放手重畫（或沒存成功）才會照真的資料改回來，字也不會多一份 */
export const live = {
  text(el, t) { const n = el.firstChild; if (n?.nodeType === 3) n.nodeValue = n.__t = String(t); else el.replaceChildren(...h('i', String(t)).childNodes); },
  style(el, o) { for (const k in o) el.style.setProperty(k, o[k]); if (el.__p) el.__p.sty = { ...el.__p.sty, ...o }; },
  attr(el, k, v) { if (v == null) el.removeAttribute(k); else el.setAttribute(k, v); if (el.__p) { if (v == null) delete el.__p.at[k]; else el.__p.at[k] = String(v); } },
  cls(el, k, on) { el.classList.toggle(k, on); if (el.__p) { const l = new Set(el.__p.cls.split(' ').filter(Boolean)); if (on) l.add(k); else l.delete(k); el.__p.cls = [...l].join(' '); } }
};
