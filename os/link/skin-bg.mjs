// 一個聊天室自己的背景：只有我看得到；要對方也用同一張，得送邀請、對方答應。
import { h, btn } from '../social/kit.mjs';
import { pid, rpc } from '../social/net.mjs';
import { bgPicker } from '../profile/backdrops-pick.mjs';
import { backdrop, backKey } from '../profile/backdrops.mjs';
import { ready } from '../profile/bubble.mjs';
import { scene } from '../profile/outfit.mjs';
import { outfit } from '../profile/wear.mjs';

export function openRoomBg(stage, C, X, saved) {
  return stage.push((v) => {
    const room = () => C.look?.room || {}, mine = C.look?.people?.[pid()] || {}, st = { g: 'wall', photos: [] }; let was = room().own ? room().bg : null, now = was; const base = outfit.get()?.now?.bg || null;
    const top = h('div.of-top'); v.head.after(top); v.el.classList.add('of'); v.title('聊天背景');
    const paint = () => top.replaceChildren(scene({ ...mine, bg: now || base }, { card: false, lines: [[false, '這張好看嗎'], [true, '好看，就這張']] })), dirty = () => backKey(was) !== backKey(now);
    const group = C.info?.kind === 'group';
    const save = async () => { await rpc('wear_room', { p_room: C.id, p_what: 'bg', p_bg: now }); if (!now) { const k = 'warmth.link.bg.' + X.uid(), o = X.ls(k) || {}; delete o[C.id]; X.ls(k, Object.keys(o).length ? o : null); } was = now; C.look = { ...(C.look || { people: {} }), room: { ...room(), bg: now || base, own: !!now } }; saved(); if (v.alive) { stage.toast(now ? '換好了，只有你看得到' : '改回跟著裝扮'); v.redraw(); } };
    const ask = () => { X.queue('card', '[背景] 一起用這張背景', { card: { t: 'backdrop', bg: was } }); X.over.close(); setTimeout(() => { if (X.S.chat === C && !C.dom?.list?.isConnected) X.root.querySelector('.lk-top [data-a="back"]')?.click(); }, 60); };
    v.draw(() => {
      if (dirty()) v.foot(btn('用這張', stage.run(save), { kind: 'main' })); else if (was) v.foot(btn(group ? '邀請大家一起用' : '邀請對方一起用', ask, { icon: 'send' })); else v.foot();
      return h('div.of-p.bg', { key: 'p' }, bgPicker({ stage, value: now, st, none: '跟著裝扮', first: base ? backdrop(base) : null, put: (bg) => { now = bg; paint(); v.redraw(); }, slide: (bg, end) => { now = bg; paint(); if (end) v.redraw(); }, redraw: () => v.redraw(), alive: () => v.alive }));
    });
    paint(); ready().then(() => { if (v.alive) paint(); }, () => {});
  });
}
