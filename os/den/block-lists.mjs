// 主頁和次元小窩上的坑單：層板上站著正在看的幾本，最右邊是最近那張清單。手上沒有在看的，就擺最近看完的。
import { h, css } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { go } from '../social/go.mjs';
import { stateName, statusText, progressText, verb } from './lib/base.mjs';
import { cover } from './lib/cover.mjs';
import { listCover } from './lib/listcover.mjs';
import { score } from './lib/bits.mjs';

const PHONE = 4, WIDE = 7;   // 手機一排四格、平板七格，清單佔最後一格
const say = (w) => (w.state === 'done' ? score(w.rating) || verb(w.kind) + '完' : progressText(w) || stateName(w.state, w.kind));
export default {
  async load({ user, mine }) {
    const [d] = await Promise.all([rpc('library_home', { p_user: mine ? null : user }), css(import.meta.url, './library.css')]); if (!d) return null;
    const works = d.doing.length ? d.doing : d.recent || []; return works.length || d.list ? { ...d, works } : null;
  },
  draw(d, { stage }) {
    const l = d.list, room = PHONE - (l ? 1 : 0), works = d.works.slice(0, WIDE - (l ? 1 : 0)), open = (w) => go(stage, 'work', { id: w.id }), list = () => go(stage, 'list', { id: l.id }), n = works.length, far = (i) => i >= room && 'far';
    if (n + (l ? 1 : 0) === 1) {   // 只有一樣：封面放大，字排在旁邊
      const w = works[0]; return h('button.dl-home1', { onclick: w ? () => open(w) : list }, w ? cover(w, { size: 104 }) : listCover(l, { size: 112 }), h('span', h('b.so-clip3', { 'data-no-hans': '' }, w ? w.title : l.title), h('small', w ? statusText(w) : l.n + ' 部的清單'), w && w.state === 'doing' && w.total ? h('i', { style: { '--p': Math.min(1, (w.progress || 0) / w.total) } }) : null));
    }
    return h('div.dl-home', { style: { '--n': Math.min(n, room) + (l ? 1 : 0), '--w': n + (l ? 1 : 0) } }, h('div.dl-home-b', works.map((w, i) => h('button', { key: w.id, class: far(i), 'aria-label': w.title + '，' + statusText(w), onclick: () => open(w) }, cover(w), w.state === 'doing' && w.total ? h('i.dl-bk-p', { style: { '--p': Math.min(1, (w.progress || 0) / w.total) } }) : null)), l && h('button', { key: 'list', 'aria-label': '清單「' + l.title + '」，' + l.n + ' 部', onclick: list }, listCover(l))),
      h('div.dl-home-c', { 'aria-hidden': 'true' }, works.map((w, i) => h('span', { key: w.id, class: far(i), onclick: () => open(w) }, h('b', { 'data-no-hans': '' }, w.title), h('small', say(w)))), l && h('span', { key: 'list', onclick: list }, h('b', { 'data-no-hans': '' }, l.title), h('small', l.n + ' 部的清單'))));
  },
  more: (stage, { user, mine }) => go(stage, 'library', mine ? {} : { user })
};
