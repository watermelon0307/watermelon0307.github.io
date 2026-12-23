// 次元小窩的資料：一份 kind='nest' 的坑單。每一樣東西是裡面的一筆：x.t＝哪一樣、ord＝排第幾、hide＝不給別人看、x.off＝自己也不擺。
// 誰進得來看那一份坑單的 see（只有自己、好友、公開），由伺服器擋；hide 的那幾筆伺服器根本不會給別人。
//
//   await room()                → { list, door, parts:[{ t, name, off, hide, x, raw }], see }（自己的）
//   await setPart('music', {…}) → 改一樣。off、hide、ord 直接給，其他的放進 x
//   await theirs(user)          → 他讓我看的小窩（同樣的樣子）；沒給我看是 null
//
// 坑單、推角、周邊、票根、OC 不抄進來，畫的時候才去讀那一份，所以誰看得到照那一份自己的設定。
import { uid } from '../social/net.mjs';
import { den } from './store.mjs';

/** 房間裡可以擺的：[代號, 名稱, 圖示, 東西放在哪一種坑單] */
export const PARTS = [
  ['now', '正在看', 'play', 'main'], ['oshi', '推角', 'heart', 'oshi'], ['shelf', '書架', 'library', 'main'], ['cabinet', '玻璃櫃', 'gem', 'goods'],
  ['ticket', '票根', 'ticket', 'vault'], ['oc', 'OC', 'sparkles', 'oc'], ['music', '正在聽', 'music', ''], ['notice', '公告', 'pin', ''], ['mates', '同好', 'users', '']
];
const PART = new Map(PARTS.map((p, i) => [p[0], { t: p[0], name: p[1], icon: p[2], from: p[3], nth: i }]));
export const partOf = (t) => PART.get(t);
/** 只有自己看得到、不能打開的：同好是自己的筆記和好友名單 */
export const ALWAYS_MINE = ['mates'];
export const SEE = [['me', '僅自己可見'], ['friends', '好友'], ['public', '公開']];
export const seeName = (s) => (s === 'picked' ? '部分好友' : SEE.find((x) => x[0] === s)?.[1] || '僅自己可見');

let making = null;
export async function nestList() { await den.ready(); return den.lists({ kind: 'nest' })[0] || (making ||= den.putList({ kind: 'nest', title: '次元小窩', rate: 'off', fields: [] }).finally(() => { making = null; })); }
const shape = (list, items) => {
  const by = new Map(); for (const i of items) if (i.x?.t && (!by.has(i.x.t) || by.get(i.x.t).at < i.at)) by.set(i.x.t, i);
  const door = by.get('door')?.x || {};
  return { list, door, birth: by.get('birth') || null, by, see: list?.see || 'me' };
};
/** 還沒存過的那幾樣用預設：全部擺出來，同好除外都給進得來的人看 */
export function room() {
  const list = den.lists({ kind: 'nest' })[0] || null, r = shape(list, list ? den.items(list.id) : []);
  r.parts = PARTS.map(([t, name, icon, from], n) => { const i = r.by.get(t); return { t, name, icon, from, off: !!i?.x.off, hide: ALWAYS_MINE.includes(t) || !!i?.hide, ord: i?.ord ?? n * 100, x: i?.x || {}, raw: i || null }; }).sort((a, b) => a.ord - b.ord);
  return r;
}
const queue = new Map();
/** 改一樣。同一樣的連續兩次會排隊，不會建出兩筆 */
export function setPart(t, { off, hide, ord, ...x } = {}) {
  const run = async () => {
    const l = await nestList(), had = room().by.get(t), p = had ? { id: had.id } : { list: l.id, title: partOf(t)?.name || { door: '門口', birth: '生日', look: '主題' }[t] || t, state: 'done', 'x.t': t, hide: ALWAYS_MINE.includes(t) || t === 'birth' || t === 'look' };
    if (hide !== undefined) p.hide = !!hide; if (ord !== undefined) p.ord = ord; if (off !== undefined) p['x.off'] = off ? true : null;
    for (const k in x) p['x.' + k] = x[k] === '' || x[k] === undefined ? null : x[k];
    return den.put(p);
  };
  const next = (queue.get(t) || Promise.resolve()).catch(() => {}).then(run); queue.set(t, next); return next;
}
/** 開門之前先把每一樣都存一筆：客人那邊「沒收到的」就是「主人沒有給看的」，才不會把沒存過當成可以看 */
async function lay() { const l = await nestList(), r = room(), add = r.parts.filter((p) => !p.raw).map((p) => ({ list: l.id, title: p.name, state: 'done', 'x.t': p.t, hide: p.hide, ord: p.ord })); if (add.length) await den.put(add); if (!r.by.has('door')) await setPart('door', {}); }
/** 照這個順序排 */
export async function arrange(ids) { await lay(); const by = room().by; await den.put(ids.map((t, n) => ({ id: by.get(t).id, ord: n * 100 }))); }
/** 分享要登入、要伺服器有這個功能 */
export async function setSee(see) { if (see !== 'me') await lay(); const l = await nestList(); return den.share(l.id, { see }); }

/** 他讓我看的小窩。坑單、推角這些也只拿得到他給我看的 */
export async function theirs(user) {
  const faces = await den.of(user), l = faces.find((x) => x.raw === 'nest'); if (!l) return null;
  const d = await den.open({ id: l.id }); if (!d) return null;
  const r = shape(d.list, d.items); r.faces = faces;
  r.parts = PARTS.map(([t, name, icon, from], n) => { const i = r.by.get(t); return { t, name, icon, from, off: !i || !!i.x.off, ord: i?.ord ?? n * 100, x: i?.x || {}, raw: i || null }; }).filter((p) => !p.off).sort((a, b) => a.ord - b.ord);
  return r;
}
/** 他有沒有開門給我看：好友頁、名片頁先問一聲，沒有就不放那一列 */
export const open = (user) => den.of(user).then((l) => l.some((x) => x.raw === 'nest'), () => false);
export const signedIn = () => !!uid();
