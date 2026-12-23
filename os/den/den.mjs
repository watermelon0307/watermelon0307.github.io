// 次元小窩的首頁：把坑單、推角、周邊、收藏最近的樣子放在同一頁，再往裡面走。
// 每一塊的畫法在各自的 block-*.mjs（個人主頁用的是同一份）；還沒有東西的就只留一列入口。
import { h, row, list, section } from '../social/kit.mjs';
import { me, watch } from '../social/net.mjs';
import { go } from '../social/go.mjs';

const ROOMS = [
  ['library', '坑單', 'library', 't4', '記下在看的作品', () => import('./block-lists.mjs')],
  ['oshi', '推角圖鑑', 'heart', 't3', '放第一位喜歡的角色', () => import('./block-oshi.mjs')],
  ['goods', '周邊收藏', 'package', 't1', '記下第一件周邊', () => import('./block-goods.mjs')],
  ['vault', '虛擬收藏', 'archive', 't5', '排一面痛包或票根', () => import('./block-vault.mjs')]
];
export function openDen(stage) {
  return stage.push((v) => {
    const got = new Map(); v.title('次元小窩', { big: true });
    const read = () => Promise.all(ROOMS.map(async ([key, , , , , load]) => {   // 一塊載不到不影響別塊
      try { const b = (await load()).default, data = await b.load({ user: me()?.id, mine: true }); got.set(key, data ? { b, data } : null); } catch (e) { if (!got.has(key)) got.set(key, null); console.warn('[den] ' + key, e); }
      if (v.alive) v.redraw();
    }));
    v.draw(() => {
      const full = ROOMS.filter(([key]) => got.get(key)), rest = ROOMS.filter(([key]) => !got.get(key));
      return [
        full.map(([key, title]) => { const { b, data } = got.get(key); return section(title, { key, more: { label: '全部', onclick: () => go(stage, key) } }, b.draw(data, { stage, user: me().id, mine: true, person: me() })); }),
        full.length ? h('div', { key: 'gap', style: { height: '14px' } }) : null,
        list(rest.map(([key, title, glyph, tone, sub]) => row({ key, icon: glyph, tone, title, sub: got.has(key) ? sub : '', onclick: () => go(stage, key) })),
          row({ key: 'archive', icon: 'scroll', tone: 't7', title: '興趣檔案', onclick: () => go(stage, 'archive') }), row({ key: 'match', icon: 'users', tone: 't2', title: '同好匹配', onclick: () => go(stage, 'match') }), row({ key: 'arcade', icon: 'gamepad', tone: 't6', title: '小遊戲', onclick: () => go(stage, 'arcade') }), row({ key: 'oc', icon: 'feather', tone: 't0', title: 'OC 圖鑑', sub: '存在這台裝置', onclick: () => window.WOS.go('Anima.html#ocs') }))
      ];
    });
    read(); v.on(watch(['home'], read).stop); v.onShow?.(() => { if (got.size === ROOMS.length) read(); });
  });
}
