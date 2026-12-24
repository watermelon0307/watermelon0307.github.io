// 聊天裡的卡片。大部分種類長一樣：左邊封面或圖示，右邊小字寫種類、標題、一句話，點了打開那一個。
//
// 加一種：伺服器寫 warmth_link__card_<種類>(我, 聊天室, 客戶端給的)，回傳 { id, title, sub, cover, body }：
//   title 標題（最多 60 字） · sub 一句話（最多 80 字，可以沒有） · cover 封面的個人媒體編號（可以沒有） · body 列表預覽，例如「[坑單] 2026 夏番」
// 然後在下面的 CARDS 加一行。想要自己的畫法（禮物、合併轉發、名片）就在自己的檔案再登記一次 X.card('card:<種類>', …)，後登記的蓋掉先登記的。
// 同一張卡片也用在朋友圈的動態裡：linkCard(card, stage) 直接給一個可以點的節點。
import { h, icon, okImg } from '../social/kit.mjs';
import { mediaURL } from '../social/media.mjs';
import { go } from '../social/go.mjs';

/** 種類 → [小字, 圖示, 色, (卡片) => [go.mjs 的畫面, 參數]] */
export const CARDS = {
  person: ['名片', 'id-card', 't0', (c) => ['person', { id: c.id }]],
  intro: ['自我介紹卡', 'contact', 't3', (c) => ['card', { id: c.id, key: c.k }]],
  home: ['個人主頁', 'house', 't1', (c) => ['home', { user: c.id }]],
  room: ['群聊邀請', 'users', 't4', (c) => ['join', { code: c.code || c.id }]],
  moment: ['動態', 'aperture', 't5', (c) => ['moment', { id: c.id }]],
  list: ['坑單', 'library', 't4', (c) => ['list', { id: c.id }]],
  work: ['作品', 'film', 't7', (c) => ['work', { id: c.id, list: c.list }]],
  oshi: ['推角', 'heart', 't3', (c) => ['oshi', { id: c.id, user: c.user }]],
  goods: ['周邊', 'shopping-bag', 't1', (c) => ['goods', { id: c.id, user: c.user }]],
  score: ['遊戲成績', 'gamepad', 't2', (c) => ['arcade', { game: c.game, id: c.id }]],
  theme: ['主題', 'palette', 't6', (c) => ['workshop', { id: c.id }]],
  gift: ['禮物', 'gift', 't3', (c) => ['gifts', { id: c.id }]],
  bundle: ['聊天記錄', 'messages', 't0', (c) => ['bundle', { id: c.id }]],
  ticket: ['電影票', 'ticket', 't1', (c) => ['ticket', { id: c.id, room: c.room }]],
  anon: ['匿名箱', 'mail', 't5', (c) => ['anon', { code: c.id }]]
};
const meta = (t) => CARDS[t] || ['卡片', 'package', 't7', null];
/** 卡片的內容（不含可以點的外框）：封面或圖示＋三行字 */
export function cardBody(c) {
  const [label, glyph, tone] = meta(c.t);
  return [c.cover ? cover(c.cover, glyph, tone) : h('span.so-tile', { class: tone, key: 'i' }, icon(ICON[glyph] || glyph)),
    h('span.x', { key: 'x' }, h('small', label), h('b', c.title || c.name || label), c.sub && h('small.s', c.sub))];
}
const ICON = { aperture: 'camera' };   // 圖示集沒有的，換一個意思相近的
/** 封面：先放圖示，圖拿到了再換上去；拿不到就一直是圖示 */
function cover(id, glyph, tone) {
  const box = h('span.so-tile', { class: [tone, 'cv'], key: id, keep: true }, icon(ICON[glyph] || glyph));
  mediaURL(id).then((u) => { if (okImg(u)) box.replaceChildren(h('img', { src: u, alt: '' })); }, () => {}); return box;
}
/** 給朋友圈、收藏、搜尋結果用：一張可以點的卡片 */
export const linkCard = (c, stage, o = {}) => h('button.so-linkcard', { key: o.key || c.t + c.id, onclick: () => open(stage, c), 'aria-label': (meta(c.t)[0] + '：' + (c.title || c.name || '')).slice(0, 80) }, cardBody(c));
export function open(stage, c) { const to = meta(c.t)[3]; if (!to) { stage.toast('更新 WARMTH 之後才打得開這張卡片'); return null; } return go(stage, ...to(c)); }

export default function (X) {
  X.act('card-open', (b) => { const c = X.S.chat?.msgs.find((m) => String(m.id) === b.dataset.id)?.meta?.card; if (c) X.over.open((stage) => open(stage, c)); });
  for (const t of Object.keys(CARDS)) X.card('card:' + t, (m) => (m.meta?.card ? h('button.lk-minicard.card', { 'data-a': m.pending ? 'noop' : 'card-open', 'data-menu': '1', 'data-id': m.id }, cardBody(m.meta.card)) : null));
}
