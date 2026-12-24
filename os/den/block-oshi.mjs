// 個人主頁和次元小窩上的「推角圖鑑」：一排圖版，名字直排在照片旁邊。
import { h, css } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { go } from '../social/go.mjs';
import { open } from './goods/store.mjs';
import { face, names, hue, soon, awayText } from './goods/plate.mjs';

export default {
  async load({ user, mine }) {
    await css(import.meta.url, './goods.css'); let rows; if (mine) { const b = await open(); await b.sync().catch(() => {}); rows = b.oshiList; } else rows = (await rpc('oshi_of', { p_user: user })).rows; return rows.length ? { rows } : null;
  },
  draw({ rows }, { stage, user, mine }) {
    const o = mine ? {} : { user }; return h('div.dg-block.oshi', rows.slice(0, 12).map((x) => h('button.dg-hue', { key: x.id, style: hue(x), 'aria-label': x.name + (soon(x) ? '，' + awayText(x) : ''), onclick: () => go(stage, 'oshi', { ...o, id: x.id, list: mine ? undefined : rows }) }, face(x), h('span.x', names({ name: x.name }, 124, 17), soon(x, 14) && h('em', awayText(x).replace('生日還有 ', ''))))));
  },
  more: (stage, { user, mine }) => go(stage, 'oshi', mine ? {} : { user })
};
