// 主頁上的方塊：有哪些、怎麼畫。文字、照片牆、日子、正在、連結、留言板寫在這裡，其他幾塊由各自的功能提供：
//
//   export default {
//     async load({ user, mine }) → 資料，沒有東西就回 null（主頁就不放這一塊）
//     draw(資料, { stage, user, mine, person }) → 節點，不超過 220px 高、不用寫標題（主頁會寫）
//     more(stage, { user, mine })             → 標題右邊「全部」按下去要開的畫面
//   }
//
// 檔案載不到（還沒做好、舊版快取）就當作沒有這一塊，不影響整頁。
import { h, svg, icon, avatar, name, nameOf, pic, time } from '../social/kit.mjs';
import { mediaURL } from '../social/media.mjs';

/** 種類 → 名字、圖示、預設標題、能不能半寬、能不能放很多塊、從哪裡載入 */
export const KINDS = {
  text: { name: '文字', icon: 'type', half: true, many: true },
  photos: { name: '照片牆', icon: 'images', half: true, many: true },
  now: { name: '正在', icon: 'headphones', title: '正在', half: true, many: true },
  dates: { name: '倒數與紀念', icon: 'calendar', title: '日子', half: true, many: true },
  links: { name: '連結', icon: 'link', title: '連結', half: true, many: true },
  guests: { name: '留言板', icon: 'sticky-note', title: '留言板' },
  moments: { name: '動態', icon: 'camera', title: '動態', load: () => import('../moments/block.mjs') },         // lint-ok 朋友圈提供
  cards: { name: '名片', icon: 'id-card', title: '名片', load: () => import('./block-cards.mjs') },              // lint-ok 名片提供
  lists: { name: '坑單', icon: 'library', title: '坑單', load: () => import('../den/block-lists.mjs') },         // lint-ok 次元小窩提供
  oshi: { name: '推角', icon: 'heart', title: '推角', load: () => import('../den/block-oshi.mjs') },             // lint-ok 次元小窩提供
  goods: { name: '周邊', icon: 'package', title: '周邊', load: () => import('../den/block-goods.mjs') },         // lint-ok 次元小窩提供
  vault: { name: '收藏', icon: 'archive', title: '收藏', load: () => import('../den/block-vault.mjs') },         // lint-ok 次元小窩提供
  gifts: { name: '禮物', icon: 'gift', title: '收到的禮物', load: () => import('./block-gifts.mjs') },           // lint-ok 禮物提供
  anon: { name: '匿名箱', icon: 'mail', title: '匿名箱', load: () => import('../moments/block-anon.mjs') }       // lint-ok 朋友圈提供
};
/** 別組提供的那幾塊：載檔案、拿資料。{ b, data }；沒有就是 null */
export async function fetchBlock(type, who) {
  try { const b = (await KINDS[type].load()).default, data = b?.load ? await b.load(who) : null; return data == null ? { b, data: null } : { b, data }; } catch (e) { if (!/dynamically imported module|Importing a module/i.test(e?.message || '')) console.warn('[profile] ' + type, e); return null; }
}

/** 同一個編號永遠歪同樣的角度：紙條、照片看起來是一張一張放上去的 */
export const lean = (seed, max) => { let n = 7; for (const c of String(seed)) n = (n * 33 + c.charCodeAt(0)) >>> 0; return ((n % 1000) / 500 - 1) * max; };
const paras = (t) => String(t).split(/\n/).map((x) => x.trim()).filter(Boolean);

// ---------- 文字 ----------
const text = (d) => (d.look === 'quote' ? h('blockquote.pf-quote', { 'data-no-hans': '' }, h('p', d.text), d.by && h('footer', d.by))
  : d.look === 'list' ? h('ul.pf-points', { 'data-no-hans': '' }, paras(d.text).map((x) => h('li', x.replace(/^[-*・•‧]\s*/, ''))))
    : h('div.pf-text', { class: d.text.length > 60 && 'long', 'data-no-hans': '' }, paras(d.text).map((x) => h('p', x))));

// ---------- 照片 ----------
const shot = (x, o) => pic(() => mediaURL(x.id), { key: x.id, alt: x.cap || '照片', ...o });
const ratio = (x) => Math.max(.62, Math.min(1.9, (x.w || 1) / (x.h || 1)));
/** 每排兩到三張、照原本的比例排成等高的一面牆 */
function rows(items) { const out = []; let row = [], sum = 0; for (const x of items) { row.push(x); sum += ratio(x); if (sum >= 2.1 || row.length === 3) { out.push(row); row = []; sum = 0; } } if (row.length) { if (row.length === 1 && out.length && out.at(-1).length < 3 && ratio(row[0]) < 1.3) out.at(-1).push(row[0]); else out.push(row); } return out; }
function photos(d, { stage }) {
  const all = d.items, see = (i) => () => stage.viewer(all.map((x) => ({ src: () => mediaURL(x.id), text: x.cap })), i), n = all.length;
  if (d.look === 'film') return h('div.pf-film', { tabindex: '0', role: 'group', 'aria-label': n + ' 張照片，左右捲動' }, h('div.strip', all.map((x, i) => shot(x, { onclick: see(i), ratio: Math.max(.75, ratio(x)) }))));
  if (d.look === 'pile') return h('button.pf-pile', { onclick: see(0), 'aria-label': '看 ' + n + ' 張照片' }, all.slice(0, 5).reverse().map((x, i, list) => h('span.print', { key: x.id, style: { '--a': (list.length - 1 === i ? -1.4 : lean(x.id, 9) + (i % 2 ? 4 : -4)) + 'deg', '--x': (i % 2 ? 1 : -1) * (list.length - 1 - i) * 12 + 'px', aspectRatio: String(Math.max(.8, Math.min(1.25, ratio(x)))) } }, shot(x, {}))), n > 1 && h('i.n', n + ' 張'));
  if (d.look === 'wall') return h('div.pf-rows', rows(all).map((r, k) => h('div', { key: 'r' + k }, r.map((x) => h('figure', { key: x.id, style: { flex: ratio(x) + ' 1 0' } }, shot(x, { onclick: see(all.indexOf(x)), ratio: ratio(x) }), x.cap && h('figcaption', { 'data-no-hans': '' }, x.cap))))));
  return h('div.pf-grid', { class: 'g' + n }, all.map((x, i) => shot(x, { onclick: see(i), ratio: n === 1 ? ratio(x) : 1 })));
}

// ---------- 日子 ----------
/** 每年都有的算下一次；過去的算到今天第幾天；以後的倒數 */
export function count(x) {
  if (x.y) { const r = time.yearly(x.d); return { n: r.days, before: r.days ? '還有' : '', unit: r.days ? '天' : '就是今天', at: r.next, years: r.years }; }
  const t = time.fromKey(x.d), g = time.dayGap(t); return g > 0 ? { n: g, before: '還有', unit: '天', at: t } : g === 0 ? { n: 0, before: '', unit: '就是今天', at: t } : { n: -g + 1, before: '第', unit: '天', at: t };
}
const dates = (d) => h('ol.pf-dates', { class: 'n' + d.items.length }, d.items.map((x, i) => { const c = count(x); return h('li', { key: i, class: !c.n && 'now' }, h('span.t', { 'data-no-hans': '' }, x.t), h('span.c', c.before && h('i', c.before), c.n > 0 && h('b', c.n.toLocaleString('en')), h('i', c.unit)), h('time', x.y ? time.date(c.at) : time.fullDate(c.at))); }));

// ---------- 正在 ----------
export const DOING = { watch: ['在看', 'film'], listen: ['在聽', 'headphones'], play: ['在玩', 'gamepad'], read: ['在讀', 'book-open'] };
/** 沒有放封面的時候畫一個東西：書、唱片、卡帶、票券，標題就印在上面 */
const thing = (x, i) => h('span.obj', { class: ['w-' + x.k, 't' + ((x.t.charCodeAt(0) + i * 3) % 8), x.img && 'img'], 'aria-hidden': 'true' }, x.k === 'listen' && h('i.disc'), h('span.face', x.img ? pic(() => mediaURL(x.img), { key: x.img }) : h('em', { 'data-no-hans': '' }, x.t)));
const now = (d) => h('div.pf-now', { class: 'n' + Math.min(d.items.length, 3), ...(d.items.length > 2 ? { tabindex: '0', role: 'group', 'aria-label': d.items.length + ' 樣，左右捲動' } : {}) }, d.items.map((x, i) => h('figure', { key: i }, thing(x, i), h('figcaption', h('small', DOING[x.k][0]), h('b', { 'data-no-hans': '' }, x.t), x.by && h('span', { 'data-no-hans': '' }, x.by)))));

// ---------- 連結 ----------
export const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
const links = (d) => h('ul.pf-links', d.items.map((x, i) => h('li', { key: i }, h('a', { href: x.u, target: '_blank', rel: 'noopener noreferrer nofollow' }, h('span', h('b', { 'data-no-hans': '' }, x.t || host(x.u)), x.t && h('small', { 'data-no-hans': '' }, host(x.u))), icon('arrow-up-right')))));

// ---------- 留言板的字條 ----------
/** 六種紙：0 便條 1 格紙 2 橫線 3 牛皮 4 花箋 5 票券 */
export const PAPERS = ['便條', '格紙', '橫線', '牛皮紙', '花箋', '票券'];
const sprig = () => svg('svg.sprig', { viewBox: '0 0 60 72', 'data-so': '', 'aria-hidden': 'true' }, svg('path', { d: 'M54 70C46 50 34 30 12 8M46 52c-2-10 2-18 10-24c2 10-2 18-10 24zM41 42c-10 2-18-1-24-8c10-3 18 0 24 8zM33 30c-1-9 2-16 9-21c2 9-1 16-9 21zM28 24c-9 1-15-2-20-9c9-2 15 1 20 9zM12 8c-1-3-1-5 0-7' }));
/** 一張字條。n＝留言，who＝寫的人；o：{ clip 只看前幾行, tools 名字右邊的按鈕, onphoto, onwho 點名字 } */
export function slip(n, who, o = {}) {
  const long = n.body.length;
  return h('article.pf-slip', { class: ['p' + (n.paper % PAPERS.length), o.clip && 'clip', n.hidden && 'off', n.secret && 'secret', long < 14 && !n.photo && 'short'], style: { '--a': (o.flat ? 0 : lean(n.id, .9)) + 'deg' } }, n.paper % PAPERS.length === 4 && sprig(), n.pin && h('i.pin', { title: '釘住了' }),
    n.photo && pic(() => mediaURL(n.photo), { key: n.photo, class: 'ph', ratio: 1.3, onclick: o.onphoto, alt: '附的照片' }), n.body && h('p.tx', { 'data-no-hans': '' }, n.body),
    h('footer', h(o.onwho ? 'button.by' : 'span.by', { onclick: o.onwho }, !o.clip && avatar(who, 28), h('b', name(nameOf(who)))), n.secret && h('span.st', icon('lock', 12), '悄悄話'), n.hidden && h('span.st', icon('eye-off', 12), '收起來了'), n.held && h('span.st', icon('shield', 12), '被檢舉，暫時收起'), h('time', time.ago(n.at)), o.tools));
}
export const byId = (people) => new Map((people || []).map((p) => [p.id, p]));
function guests(b, { d, onbook, onwrite }) {
  const g = d.guests || { n: 0, notes: [], people: [] }, who = byId(g.people);
  return h('div.pf-book', g.notes.length ? h('button.fan', { onclick: onbook, class: 'k' + g.notes.length, 'aria-label': '打開留言板，' + g.n + ' 張字條' }, g.notes.map((n) => h('span', { key: n.id }, slip(n, who.get(n.by), { clip: true })))) : h('p.none', d.mine ? '還沒有人留言' : '還沒有字條，留第一張吧'),
    d.can.write && !d.mine && h('button.add', { onclick: onwrite }, icon('feather', 17), '寫一張'));
}
const DRAW = { text, photos, dates, now, links };
/** 一塊的內容。got＝別組那幾塊拿回來的 Map(type → { b, data })。沒有東西回 null */
export function inside(b, c) {
  if (b.type === 'guests') return guests(b, c);
  if (DRAW[b.type]) return b.data ? DRAW[b.type](b.data, c) : null;
  const x = c.got?.get(b.type); if (!x || x.data == null) return null;
  try { return h('div.pf-ext', x.b.draw(x.data, { stage: c.stage, user: c.d.id, mine: c.d.mine, person: c.d.person })); } catch (e) { console.warn('[profile] ' + b.type, e); return null; }
}
export const titleOf = (b) => b.title || KINDS[b.type]?.title || '';
