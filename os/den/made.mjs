// 推角圖鑑、周邊、虛擬收藏共用的東西：放哪一份坑單、怎麼讀、字牌、挑圖、存圖與分享。
//
//   await home('vault')                    → 那一種收藏的坑單（沒有就建）；'oshi' 推角、'goods' 周邊、'vault' 虛擬收藏
//   people() goods()                       → 整理成好用樣子的推角、周邊（所有同種的坑單合在一起）
//   pieces('bag') piece(id)                → 虛擬收藏的一件：{ id, t 種類, title, d 內容, show 好友看得到, raw }
//   await keep({ id?, t, title, d, … })    → 存一件。每個 x. 欄位最多 8000 位元組（伺服器的上限），大的要拆開放
//   plate(p)                               → 推角的圖；沒有圖就用名字與應援色排一張字牌（不用站上的角色頭像）
//   await art(stage)                       → 挑一張圖：新照片、推角相冊、周邊照片。回傳圖片編號
//   ship(stage, { make, name, id })        → 分享：存成圖片、傳給好友、放到主頁
//
// 隱私：虛擬收藏一律先標「不公開」（hide），本人按了「放到主頁」那一件才給好友看。誰看得到由伺服器 __den_see 判斷。
// 周邊的價格、放在哪裡、來源、備註預設也不給別人看（坑單的 priv）。
import { h, svg, icon, btn, pic, waiting, field, input, row, chips, list as rowsBox } from '../social/kit.mjs';
import { rpc, uuid } from '../social/net.mjs';
import { pickPhotos, shrink, save } from '../social/media.mjs';
import { pickRooms, sendText } from '../social/share.mjs';
import { css } from '../social/kit.mjs';
import { den } from './store.mjs';
import { kindOf } from './kinds.mjs';
await css(import.meta.url, './made.css');
export { den };

// ---------- 坑單 ----------
/** 周邊坑單裡，預設只有自己看得到的欄位 */
export const PRIVATE = ['note', 'f.cost', 'f.place', 'x.cur', 'x.ship', 'x.back', 'x.from', 'x.shop', 'x.due', 'x.at', 'x.book', 'x.bell'];
const NEW = { oshi: () => ({ title: '推角圖鑑', fields: kindOf('oshi').fields, rate: 'off' }), goods: () => ({ title: '周邊收藏', fields: kindOf('goods').fields, rate: 'off', priv: PRIVATE }), vault: () => ({ title: '虛擬收藏', fields: [], rate: 'off' }) };
export const home = (kind) => den.one(kind, NEW[kind]());
const all = (kind) => den.lists({ kind }).flatMap((l) => den.items(l.id, { sort: 'born' }));

// ---------- 顏色 ----------
export const COLORS = ['#7FA3C9', '#5F7FB0', '#8E8CC4', '#A98BBF', '#C98FAE', '#D08484', '#D3A06F', '#D2BC74', '#8FB48E', '#6FAEA6', '#8C98A8', '#5C6675'];
export const isColor = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
// x. 開頭的欄位伺服器只管大小，裡面長什麼樣由寫的人決定。別人的推角、收藏讀進來先對一次形狀和顏色：
// 壞掉的一筆不會讓整面牆打不開，顏色也不能換成 url(…) 去載外面的圖
const arr = (x) => (Array.isArray(x) ? x : []), rec = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : null), str = (x) => (typeof x === 'string' ? x : typeof x === 'number' ? String(x) : ''), hue = (c) => (isColor(c) ? c : ''), few = (o) => Object.fromEntries(Object.entries(o).filter(([, x]) => x));
export const seed = (s) => { let n = 7; for (const ch of String(s)) n = (n * 33 + ch.codePointAt(0)) >>> 0; return n; };
export const colorOf = (p) => (isColor(p?.color) ? p.color : COLORS[seed(p?.name || p?.title || '') % COLORS.length]);
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), hex = (a) => '#' + a.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, k) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * k)); };
export const lum = (c) => { const [r, g, b] = rgb(c).map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
/** 這個底色上看得清楚的字 */
export const inkOn = (c) => (lum(c) > .36 ? mix(c, '#141C28', .84) : '#FBF9F5');
/** 十二個應援色加自選 */
export const swatches = (value, onchange) => h('div.md-sw', { role: 'radiogroup', 'aria-label': '顏色', key: 'sw' }, COLORS.map((c) => h('button', { key: c, role: 'radio', 'aria-checked': String(value || '').toLowerCase() === c.toLowerCase(), 'aria-label': c, style: { '--c': c }, onclick: () => onchange(c) })),
  h('label', { key: 'own', class: value && !COLORS.some((c) => c.toLowerCase() === value.toLowerCase()) ? 'on' : '', style: { '--c': value || '#8C98A8' }, 'aria-label': '自選顏色' }, icon('palette', 18), h('input', { type: 'color', value: isColor(value) ? value : '#7fa3c9', oninput: (e) => onchange(e.currentTarget.value) })));

// ---------- 推角 ----------
export const FANS = [['in', '本命'], ['doing', '推'], ['want', '想了解'], ['fade', '淡了'], ['done', '畢業']];
export const fanName = (s) => FANS.find((x) => x[0] === s)?.[1] || '推';
/** 伺服器或這台的一筆 → 一位（或一團、一對）推角 */
export const asPerson = (i) => { const x = i.x || {}; return { id: i.id, list: i.list, name: i.title, k: ['group', 'cp'].includes(x.k) ? x.k : 'solo', work: str(i.f.work) || i.series || '', birth: str(i.f.birth), cv: str(i.f.cv), color: hue(x.c), since: i.since || '', state: i.state === 'wait' ? 'doing' : i.state, why: i.note || '', cover: i.cover || '', form: str(x.f), mem: arr(x.mem).map(rec).filter((m) => m && str(m.n)).map((m) => ({ n: str(m.n), c: hue(m.c), i: str(m.i), top: !!m.top })), pair: rec(x.pair) && { a: str(x.pair.a), b: str(x.pair.b), ca: hue(x.pair.ca), cb: hue(x.pair.cb) },
  days: arr(x.days).map(rec).filter((d) => d && str(d.id)).map((d) => ({ id: str(d.id), n: str(d.n), d: str(d.d), y: d.y !== false })), hist: arr(x.hist).map(rec).filter((e) => e && str(e.d)).map((e) => ({ d: str(e.d), s: str(e.s), ...(str(e.t) ? { t: str(e.t) } : {}) })), pics: arr(x.pics).map(rec).filter((q) => q && str(q.i)).map((q) => few({ i: str(q.i), k: str(q.k), by: str(q.by), src: str(q.src), n: str(q.n), d: str(q.d) })), cal: rec(x.cal) || {}, same: str(x.same), ord: i.ord ?? null, hide: !!i.hide, at: i.at, born: i.born, raw: i }; };
const place = { in: 0, doing: 1, want: 2, fade: 3, out: 3, hold: 3, heard: 2, done: 4 };
export const people = (o = {}) => all('oshi').map(asPerson).filter((p) => !o.k || p.k === o.k).sort((a, b) => place[a.state] - place[b.state] || (a.ord ?? 1e15) - (b.ord ?? 1e15) || a.born - b.born);
export const person = (id) => { const i = den.item(id); return i ? asPerson(i) : null; };
/** CP 的名字：左右順序由本人決定，中間是一條線 */
export const cpName = (p) => (p.pair ? [p.pair.a, p.pair.b].filter(Boolean).join(' × ') : p.name);

// ---------- 周邊 ----------
export const TYPES = ['徽章', '立牌', '小卡', '色紙', '掛件', '玩偶', '海報', '其他'];
export const HAVE = [['done', '已收'], ['hold', '預購'], ['doing', '待到貨'], ['want', '願望'], ['out', '已轉讓'], ['ret', '已退款']];   // 退款＝狀態一樣是 out，另外記 x.ret；錢算出去也算回來
export const haveName = (s) => HAVE.find((x) => x[0] === s)?.[1] || (s === 'drop' ? '不收了' : '待確認');
/** 還在手上，或已經付錢在等：痛包、祭壇、紀念冊挑周邊時只看這些 */
export const kept = (g) => ['done', 'hold', 'doing'].includes(g.state);
export const asGood = (i) => { const x = i.x || {}, at = rec(x.at); return { id: i.id, list: i.list, name: i.title, type: TYPES.includes(i.f.type) ? i.f.type : i.f.type === '吧唧' ? '徽章' : '其他', num: Math.max(1, +i.f.num || 1), cost: i.f.cost ?? null, cur: str(x.cur) || 'TWD', ship: x.ship ?? null, back: x.back ?? null, since: i.since || '', state: i.state, ret: i.state === 'out' && !!x.ret, st: i.state === 'out' && x.ret ? 'ret' : i.state, series: i.topic || '', set: i.series || '', ver: i.sub || '', who: str(x.who) || i.tags.find((t) => t !== '最愛') || '', mm: x.mm || null, from: str(x.from), shop: str(x.shop), due: str(x.due), place: str(i.f.place), at: at && { ...(str(at.c) ? { c: str(at.c) } : {}), ...(+at.n ? { n: +at.n } : {}) }, note: i.note || '', cover: i.cover || (typeof i.f.pic === 'string' ? i.f.pic : '') || '', fav: i.tags.includes('最愛'), book: rec(x.book), bell: str(x.bell), born: i.born, raw: i }; };
export const goods = () => all('goods').map(asGood);

// ---------- 虛擬收藏 ----------
export const KINDS = { altar: '角色祭壇', bag: '痛包', shelf: '虛擬書櫃', ticket: '電子票根', album: '角色紀念冊', seal: '紀念章', doll: '娃娃衣櫃', poster: '展覽海報', stamp: '興趣郵票', card: '收藏卡冊' };
const tidy = (d) => { const o = { ...rec(d) }; if (o.c != null && !isColor(o.c)) delete o.c; return o; };
export const asPiece = (i) => ({ id: i.id, list: i.list, t: str(i.x.t), title: i.title, d: tidy(i.x.d), x: i.x, cover: i.cover || '', show: !i.hide, born: i.born, at: i.at, raw: i });
export const pieces = (t) => all('vault').map(asPiece).filter((p) => !t || p.t === t);
export const piece = (id) => { const i = den.item(id); return i ? asPiece(i) : null; };
/** 新的一律先不公開 */
export async function keep({ id, t, title, d, cover, ...x }) {
  const p = { ...(id ? { id } : { list: (await home('vault')).id, 'x.t': t, state: 'done', hide: true }) };
  if (title !== undefined || !id) p.title = title || KINDS[t]; if (d !== undefined) p['x.d'] = d; if (cover !== undefined) p.cover = cover || null;
  for (const k in x) p['x.' + k] = x[k];
  for (const k in p) if (k.startsWith('x.') && p[k] != null && new TextEncoder().encode(JSON.stringify(p[k])).length > 7900) throw Object.assign(new Error('這一件放太多東西了，拿掉一些再存。'), { code: 'LOCAL' });
  return asPiece(await den.put(p));
}
/** 刪掉一件，下面跳出「復原」 */
export async function toss(stage, id, text = '已刪除') { const undo = await den.drop(id); stage.toast(text, { action: { label: '復原', run: () => undo() } }); }

// ---------- 字牌與圖 ----------
const SCRIBBLE = ['M4 12c3-7 7-8 8-3s-5 8-5 3 8-9 13-3', 'M3 13c4-3 7-3 10 0s6 3 9-1', 'M12 3v18M4 8l16 8M20 8L4 16', 'M12 20C3 13 4 6 8 6c3 0 4 3 4 3s1-3 4-3c4 0 5 7-4 14z', 'M12 3c1 6 3 8 9 9-6 1-8 3-9 9-1-6-3-8-9-9 6-1 8-3 9-9z'];
export const scribble = (n, o = {}) => svg('svg.md-scr', { viewBox: '0 0 24 24', 'data-so': '', 'aria-hidden': 'true', ...o }, svg('path', { d: SCRIBBLE[n % SCRIBBLE.length] }));
const single = (t) => /^[\x20-\x7e]+$/.test(t);
/** 名字排成的一張牌：應援色的水彩底、直排宋體、一點手寫的筆畫。o.flat＝小尺寸只留名字的頭一兩個字 */
export function nameplate(name, color, o = {}) {
  const n = [...String(name || '')], s = seed(name), latin = single(name), c = hue(color) || COLORS[s % COLORS.length];
  return h('span.md-np', { key: 'np', class: ['v' + (s % 3), latin && 'latin', o.flat ? 'flat' : n.length > 16 ? 'long xl' : n.length > 9 ? 'long' : n.length > 4 ? 'mid' : 'few'], style: { '--c': c, '--k': inkOn(mix(c, '#FFFFFF', s % 3 === 1 ? .08 : .58)) } }, h('b', { 'data-no-hans': '' }, o.flat ? (latin ? n.slice(0, 2).join('') : n[0] || '？') : name), !o.flat && scribble(s >>> 4), !o.flat && o.sub && h('small', { 'data-no-hans': '' }, o.sub));
}
/** 一位推角的圖。團推沒有圖就把成員拼在一起，CP 沒有圖就是兩張半邊 */
export function plate(p, o = {}) {
  const color = colorOf(p);
  if (p.cover) return h('span.md-pic', { key: 'c' + p.cover, class: o.class }, pic(() => den.imageURL(p.cover), { key: p.cover, alt: p.name }));
  if (p.k === 'cp' && p.pair) return h('span.md-duo', { key: 'duo', class: o.class }, nameplate(p.pair.a, p.pair.ca || color, { flat: o.flat }), nameplate(p.pair.b, p.pair.cb || mix(color, '#2B3440', .3), { flat: o.flat }));
  if (p.k === 'group' && p.mem.length > 1 && !o.flat) return h('span.md-team', { key: 'team', class: o.class, style: { '--n': Math.min(5, p.mem.length) } }, p.mem.slice(0, 5).map((m) => (m.i ? pic(() => den.imageURL(m.i), { key: m.i }) : nameplate(m.n, m.c || color, { key: m.n }))));
  return nameplate(p.name, color, { sub: o.sub === false ? '' : p.work, flat: o.flat });
}
/** 已經存好的一張圖 */
export const photo = (id, o = {}) => pic(() => den.imageURL(id), { key: id, ...o });

/** 挑一張圖，回傳編號（多張 multi 回傳陣列）。keepAlpha：去背過的圖留著透明 */
export async function art(stage, { title = '選一張圖', multi = false, max = 12, side = 1100, bytes = 300000, alpha = false, square = false, fresh = false } = {}) {
  await den.ready();
  const lib = fresh ? [] : library(), from = lib.length ? await stage.choose({ title, items: [{ id: 'new', icon: 'image-plus', title: '從相簿' }, { id: 'lib', icon: 'images', title: '從收藏', value: lib.length + ' 張' }] }) : 'new';
  if (!from) return multi ? [] : null;
  if (from === 'lib') return fromLib(stage, lib, { multi, max });
  const got = await pickPhotos({ multi, max, side, bytes, alpha, square }), out = []; if (got.length) stage.toast(got.length > 1 ? '正在放入 ' + got.length + ' 張' : '正在放入');
  for (const x of got) out.push(await den.saveImage(x.data)); return multi ? out : out[0] || null;
}
/** 收藏裡已經有的圖：推角、相冊、周邊 */
export function library() { const seen = new Set(), out = [], push = (id, t) => { if (id && !seen.has(id)) { seen.add(id); out.push({ id, t }); } }; for (const p of people()) { push(p.cover, p.name); for (const x of p.pics) push(x.i, x.n || p.name); } for (const g of goods()) push(g.cover, g.name); return out; }
async function fromLib(stage, lib, { multi, max }) {
  const on = new Set(), s = stage.sheet({ title: '從收藏挑', full: lib.length > 9, body: () => h('div.md-grid', lib.slice(0, 240).map((x) => h('button', { key: x.id, 'aria-label': x.t || '圖片', 'aria-pressed': on.has(x.id), onclick: () => { if (!multi) return s.close([x.id]); on.has(x.id) ? on.delete(x.id) : on.size < max && on.add(x.id); s.redraw(); foot(); } }, photo(x.id), h('i.so-check', { class: on.has(x.id) ? 'on' : '' }, icon('check'))))) });
  const foot = () => multi && s.foot(btn('選好了' + (on.size ? '（' + on.size + '）' : ''), () => s.close([...on]), { kind: 'main', block: true, disabled: !on.size })); foot();
  const r = await s.done; return Array.isArray(r) ? (multi ? r : r[0]) : multi ? [] : null;
}

/** 這一頁內容的寬：扣掉左右留白（平板的留白比較寬，內容欄還會置中，所以量裡面那一層） */
export const inner = (v, max = 720) => Math.min(max, (v.inner?.clientWidth || v.body.clientWidth || innerWidth) - 2 * (parseFloat(getComputedStyle(v.body).getPropertyValue('--pad')) || 20));

// ---------- 小裝飾 ----------
/** 細線畫的空位圖：沒有東西時不留白 */
export const ghost = (d, o = {}) => svg('svg.md-ghost', { viewBox: o.box || '0 0 120 120', 'data-so': '', 'aria-hidden': 'true' }, [].concat(d).map((x, i) => svg('path', { key: i, d: x })));
/** 帶細線插圖的空畫面 */
export const nothing = ({ art: a, title, text, action }) => h('div.md-none', { key: 'none' }, a, h('h2', title), text && h('p', text), action && btn(action.label, action.onclick, { kind: 'main', icon: action.icon }));

// ---------- 存圖、傳出去 ----------
/** 把一個節點做成圖片。圖都讀完才拍，免得存出一張缺圖的 */
export async function shoot(node, o = {}) {
  const box = h('div.md-shoot', { 'aria-hidden': 'true' }, node), root = o.root || document.querySelector('.so') || document.body; root.append(box);
  try { await ready(node); const { snap } = await import('../social/snap.mjs'); return await snap(o.pick ? o.pick(node) : node, { scale: 3, ...o }); } finally { box.remove(); }
}
export async function ready(node, ms = 9000) {
  const t = Date.now();
  while (Date.now() - t < ms) { const wait = [...node.querySelectorAll('.so-pic > img')].filter((x) => !x.classList.contains('ok') && x.parentNode?.querySelector('.so-i') == null); if (!wait.length) break; await new Promise((r) => setTimeout(r, 80)); }
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
}
const asData = (b) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(new Error('圖片讀不出來')); r.readAsDataURL(b); });
/** 圖片傳進聊天室 */
export async function sendPicture(stage, blob) {
  const to = await pickRooms(stage, { title: '傳給好友', note: true }); if (!to) return 0;
  const url = await asData(blob), im = await shrink(url, { side: 1500, bytes: 400000 }); let n = 0, last = null;
  for (const r of to) { try { await rpc('send', { p_room: r.id, p_kind: 'image', p_body: '', p_meta: { img: im.data, w: im.w, h: im.h }, p_client_id: uuid() }); if (to.note) await sendText(r.id, to.note); n++; } catch (e) { last = e; } }
  if (last) stage.fail(last); else stage.toast(n > 1 ? '已傳給 ' + n + ' 個聊天' : '已傳給「' + to[0].name + '」'); return n;
}
/** 好友看不看得到這一件 */
export const shown = (id) => { const i = den.item(id), l = i && den.list(i.list); return !!i && !i.hide && !!l && l.see !== 'me'; };
/** 佈置過的主頁不一定有「收藏」那一格：把這一件真的擺上去。'draft'＝有還沒發布的草稿，先放進草稿；'full'＝挑滿六件了；'me'＝主頁或那一格本來就只給自己看 */
async function seat(id, again = 1) {
  const { rpc } = await import('../social/net.mjs'), now = await rpc('home', {}), box = (now.doc?.mods || []).find((m) => m.t === 'vault'); if (now.see === 'me' || box?.see === 'me') return 'me'; if (!now.set || box?.x?.l?.some((x) => x.id === id)) return '';
  const r = await rpc('home', { p_draft: true }), mods = r.doc.mods.map(({ x, ...m }) => m), v = mods.find((m) => m.t === 'vault'), l = v?.d?.l; if (v && !l) return r.dirty ? 'draft' : ''; if (l?.includes(id)) return r.dirty ? 'draft' : ''; if (l?.length >= 6) return 'full';
  if (v) v.d = { ...v.d, l: [...l, id] }; else mods.push({ i: 'v' + Date.now().toString(36).slice(-6), t: 'vault', w: 'f', see: 'all', d: {} });
  const x = await rpc('home_save', { p_doc: { ...r.doc, mods }, p_publish: !r.dirty, p_rev: r.rev }); if (x.newer) return again ? seat(id, 0) : 'bad'; return r.dirty ? 'draft' : '';   // 別的裝置剛好也在改主頁：重讀一次再放
}
export async function setShown(stage, id, on) {
  const i = den.item(id), l = den.list(i.list);
  if (!on) { await den.put({ id, hide: true }); den.sync(); stage.toast('已收回，僅自己可見'); return false; }
  if (!den.signedIn || den.state === 'local') { stage.toast(den.signedIn ? '伺服器更新後才能公開' : '先登入 WARMTH 帳號，才能給好友看'); return false; }
  if (l.see === 'me') { if (!(await stage.confirm({ title: '放到主頁', text: '好友看得到這一件，其他收藏仍然僅自己可見。', ok: '放上去' }))) return false; }
  await den.put({ id, hide: false }); await den.sync(); if (l.see === 'me') await den.share(l.id, { see: 'friends' }); if (den.state !== 'ok') { stage.toast('連上網路後，好友就看得到'); return true; }
  const how = await seat(id).catch((e) => { console.warn('[den] 放到主頁', e?.code || '', e?.message || e); return 'bad'; }), look = { label: '去看看', run: async () => (await import('../social/go.mjs')).go(stage, ['draft', 'full', 'bad'].includes(how) ? 'homeedit' : 'home') };
  stage.toast(how === 'bad' ? '好友看得到這一件了，主頁沒有更新' : how === 'draft' ? '已放進主頁草稿，發布後好友看得到' : how === 'full' ? '主頁的收藏已選滿 6 件' : how === 'me' ? '已放到主頁，目前僅自己可見' : '已放到主頁，好友可見', { action: look }); return true;
}
/** 分享面板。make() 回傳 Blob；給 id 才有「放到主頁」 */
export async function ship(stage, { make, name = '收藏', id, title = '分享' }) {
  const on = id && shown(id), k = await stage.choose({ title, items: [{ id: 'save', icon: 'download', title: '存成圖片' }, { id: 'send', icon: 'send', title: '傳給好友' }, id && { id: 'show', icon: 'house', title: on ? '從主頁收回' : '放到主頁', value: on ? '好友可見' : '僅自己' }] }); if (!k) return;
  try {
    if (k === 'show') { await setShown(stage, id, !on); return; }
    stage.toast('正在製作圖片', { ms: 8000 }); const blob = await make(); stage.toast('圖片好了', { ms: 900 });
    if (k === 'save') await save(blob, name.replace(/[\\/:*?"<>|]/g, ' ') + '.png', 'image/png'); else await sendPicture(stage, blob);
  } catch (e) { stage.fail(e); }
}
/** 直接放在頁面上、可以左右滑的一排選項（左右剛好對齊內容） */
export const strip = (options, value, onchange, o = {}) => h('div.md-line', { key: o.key || 'strip', ref: (el) => { if (el.__seen) return; el.__seen = 1; requestAnimationFrame(() => { const c = el.querySelector('[aria-checked="true"]'); if (c) c.parentNode.scrollLeft = c.offsetLeft - (el.clientWidth - c.offsetWidth) / 2; }); } }, chips(options, value, onchange, { ...o, line: true, key: undefined }));
/** 名稱欄位＋說明的小表單列（很多地方都一樣） */
export const text = (label, value, set, o = {}) => field(label, input({ value, raw: true, max: 40, ...o, oninput: set }), o);
export { h, svg, icon, btn, pic, waiting, field, input, row, rowsBox };

/** 編輯中的一件：改了就自動存，離開前補存最後一次。d＝x.d 的內容，more＝另外拆開存的 x. 欄位（函式，存的時候才讀） */
export function draft(stage, v, { id, t, title, d = {}, more }) {
  const a = { id: id || null, d, dirty: false, timer: 0, gone: false,
    touch() { a.dirty = true; clearTimeout(a.timer); a.timer = setTimeout(() => a.save().catch((e) => stage.fail(e)), 700); },
    async save() { clearTimeout(a.timer); if (!a.dirty || a.gone) return a.id; a.dirty = false; const r = await keep({ ...(a.id ? { id: a.id } : { t }), title: typeof title === 'function' ? title() : title, d: a.d, ...(more ? more() : {}) }); a.id = r.id; return a.id; },
    async drop() { a.gone = true; clearTimeout(a.timer); if (a.id) await toss(stage, a.id); v.close(); } };
  v.on(() => { a.save().catch((e) => stage.fail(e)); }); return a;
}
/** 編輯器底部的一排工具：[圖示, 名稱, 做什麼, { on, disabled }] */
export const tools = (l) => h('div.md-tools', l.filter(Boolean).map(([g, t, run, o = {}]) => h('button', { key: t, onclick: run, disabled: !!o.disabled, 'aria-pressed': o.on }, icon(g), t)));
