// 放一張卡片進動態：先選哪一種，再從自己的東西裡挑一個。
//   await pickCard(stage) → { t, id } 或 null
// 有些東西要到它自己的畫面才挑得到（遊戲成績）：帶過去，在那裡按「發動態」會回到正在寫的這一則（compose.mjs 的 attach）。
import { h, icon, row, finder, empty, waiting, okImg } from '../social/kit.mjs';
import { rpc, pid } from '../social/net.mjs';
import { mediaURL } from '../social/media.mjs';
import { pickFriends } from '../social/share.mjs';
import { go } from '../social/go.mjs';
import { CARDS } from '../link/cards.mjs';

const tidy = (...t) => t.filter(Boolean).join('　');
/** 種類 → [怎麼叫, 自己的有哪些, 還沒有的時候 [一句話, 去哪裡]] */
const MINE = {
  oshi: ['推角', async () => (await rpc('oshi_of')).rows.map((x) => ({ id: x.id, title: x.name, sub: x.work, cover: x.cover || x.photos?.[0] })), ['圖鑑裡還沒有推角', 'oshi']],
  goods: ['周邊', async () => (await rpc('goods_of', { p_user: pid() })).rows.map((x) => ({ id: x.id, title: x.name, sub: tidy(x.chara, x.work), cover: x.photos?.[0] })), ['還沒記過周邊', 'goods']],
  list: ['清單', async () => (await rpc('lists')).lists.map((x) => ({ id: x.id, title: x.title, sub: x.n != null ? x.n + ' 部' : '', cover: x.first?.find((w) => w.cover)?.cover })), ['還沒整理過清單', 'library']],
  intro: ['自我介紹卡', async () => (await rpc('cards')).cards.map((x) => ({ id: x.id, title: x.title || '沒有標題', sub: x.line, cover: x.photo })), ['還沒做過名片', 'cards']]
};
const tile = (t, id) => { const [, glyph, tone] = CARDS[t], box = h('span.so-tile', { class: [tone, id && 'cv'], key: id || 'i', keep: true }, icon(glyph)); if (id) mediaURL(id).then((u) => { if (okImg(u)) box.replaceChildren(h('img', { src: u, alt: '' })); }, () => { /* 沒有封面就留著圖示 */ }); return box; };

async function pickMine(stage, t) {
  const [title, load, [none, to]] = MINE[t]; let all = null, miss = null, q = '';
  const l = stage.sheet({ title, body: () => {
    if (!all) return miss ? empty({ small: true, title: '沒有讀到', text: miss.code === 'MISSING' ? '伺服器更新之後再試。' : '檢查網路，再試一次。', action: miss.code === 'MISSING' ? null : { label: '再試一次', onclick: read } }) : waiting();
    if (!all.length) return empty({ small: true, title: none, action: { label: '去看看', onclick: () => { l.close(); go(stage, to); } } });
    const key = q.trim().toLowerCase(), some = all.filter((x) => !key || (x.title + ' ' + (x.sub || '')).toLowerCase().includes(key)).slice(0, 80);
    return [all.length > 8 && finder({ value: q, placeholder: '搜尋' + title, oninput: (v) => { q = v; l.redraw(); } }), some.length ? h('div.so-list.flat', some.map((x) => row({ key: x.id, lead: tile(t, x.cover), title: h('span', { 'data-no-hans': '' }, x.title), sub: x.sub && h('span', { 'data-no-hans': '' }, x.sub), chevron: false, onclick: () => l.close({ t, id: x.id }) }))) : h('p.so-note', '沒有符合的')];
  } });
  const read = async () => { miss = null; try { all = await load(); } catch (e) { miss = e; } if (l.open) { l.el.classList.toggle('full', all?.length > 8); l.redraw(); } };
  read(); const r = await l.done; return r?.t ? r : null;
}
async function pickWork(stage) {
  let mod = null; try { mod = await import('../den/lib/works.mjs'); } catch { /* 坑單還沒載到：到它自己的畫面去挑 */ }   // lint-ok 次元小窩提供
  if (!mod?.pickWorks) { await go(stage, 'library'); return null; }
  const got = await mod.pickWorks(stage, { one: true, max: 1 }), x = Array.isArray(got) ? got[0] : got; return x?.id ? { t: 'work', id: x.id } : null;
}

export async function pickCard(stage) {
  const t = await stage.choose({ title: '放一張卡片', items: [
    { id: 'work', icon: 'film', title: '作品進度' }, { id: 'oshi', icon: 'heart', title: '推角' }, { id: 'goods', icon: 'shopping-bag', title: '周邊' }, { id: 'list', icon: 'library', title: '清單' }, { id: 'score', icon: 'gamepad', title: '遊戲成績' },
    { id: 'intro', icon: 'contact', title: '自我介紹卡' }, { id: 'home', icon: 'house', title: '我的主頁' }, { id: 'person', icon: 'id-card', title: '好友的名片' }] });
  if (t === 'work') return pickWork(stage);
  if (t === 'score') { await go(stage, 'arcade'); return null; }
  if (t === 'home') return { t, id: pid() };
  if (t === 'person') { const got = await pickFriends(stage, { title: '誰的名片', one: true }); return got ? { t, id: got[0] } : null; }
  return MINE[t] ? pickMine(stage, t) : null;
}
