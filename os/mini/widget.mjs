// 共同小組件：把這個聊天室的約定、寵物、紀念日放到手機的主畫面。這裡先看得到放上去的樣子，選大小，按「放上去」。
//   沒有伺服器資料（apps.mjs 寫 local）：內容和樣子跟主畫面用同一份（os/shared/friend-widget.mjs），擺在哪裡由主畫面決定。
//   放上去就是同意在這台裝置的主畫面顯示，第一次會先問；只顯示這個聊天室（紀念日是這一位朋友）的。
import { h, btn, icon, section, segmented } from '../social/kit.mjs';
import { CFG, J, NAME, cfg, css, fill, needPet, now, save } from '../shared/friend-widget.mjs';
import { KEY, pull } from '../shared/plans.mjs';
import { lockBar, locked } from './parts.mjs';

const HOME = 'warmth.home.widgets', cells = { s: 1, m: 2, l: 4 }, size = { plan: 'm', pet: 's', day: 's' };
/** 外殼裡的主畫面：蓋住了也還在，用它自己的「新增」才會排好位置。單獨打開聊天室時沒有 */
const desk = () => { try { for (const f of top.document.querySelectorAll('iframe')) { const w = f.contentWindow, i = w?.WOS?.page === 'Home' && w.WOS.instance?.(); if (i?.wAdd) return i; } } catch { /* 不在餘溫裡 */ } return null; };
const shelf = () => desk()?.state.wl || J(HOME)?.list || [];
/** 主畫面上顯示這個聊天室的那一個 */
const placed = (kind, key) => { const c = cfg(); return c.on[kind] ? shelf().find((w) => w.k === 'lk' + kind && c.who[w.id] === key) : null; };

async function put(kind, key, sz) {
  const c = cfg(), d = desk(), k = 'lk' + kind;
  if (d) {
    const id = 'w' + d.state.wseq; c.on[kind] = true; c.who[id] = key; if (!save(c)) return '這台裝置存不了設定';
    d.wAdd(k, sz); await new Promise((r) => setTimeout(r, 160)); if (d.state.wl.some((w) => w.id === id)) return '';
    const n = cfg(); delete n.who[id]; save(n); return '主畫面放滿了，先移除一些小組件';
  }
  // 沒有主畫面在旁邊：寫進它的設定，回到主畫面就有
  const o = J(HOME) || { v: 1, seq: 4, list: [['w1', 'wx'], ['w3', 'bottle'], ['w2', 'mail']].map(([id, x]) => ({ id, k: x, sz: 's', p: 0 })) }, list = o.list || [], page = [0, 1, 2, 3, 4].find((p) => list.filter((w) => w.p === p).reduce((n, w) => n + (cells[w.sz] || 1), cells[sz]) <= (p ? 6 : 4));
  if (page == null) return '主畫面放滿了，先移除一些小組件';
  const seq = Math.max(+o.seq || 0, list.length + 1), id = 'w' + seq; c.on[kind] = true; c.who[id] = key; if (!save(c)) return '這台裝置存不了設定';
  try { localStorage.setItem(HOME, JSON.stringify({ v: 1, seq: seq + 1, list: [...list, { id, k, sz, p: page }] })); return ''; } catch { return '這台裝置存不了設定'; }
}
function take(id) {
  const d = desk(), c = cfg(); if (d) d.wRm(id); else { const o = J(HOME); if (o?.list) localStorage.setItem(HOME, JSON.stringify({ ...o, list: o.list.filter((w) => w.id !== id) })); }
  delete c.who[id]; save(c);
}

export default {
  open(app) {
    css(); const room = app.room, peer = room.direct ? room.info.peer?.id : null, keyOf = (kind) => (kind === 'day' ? peer : room.id);
    app.page((v) => {
      v.title('共同小組件', { sub: room.title }); const again = () => v.alive && v.redraw(); needPet(again).catch(() => {});
      const add = async (kind) => {
        if (!cfg().on[kind] && !await app.stage.confirm({ title: '放到主畫面？', text: '拿到你手機的人也看得到。只在這台裝置，隨時能收起。', ok: '放上去' })) return;
        const bad = await put(kind, keyOf(kind), size[kind]); again(); if (bad) app.toast(bad); else app.toast('放到主畫面了', { action: { label: '去看看', run: () => window.WOS?.home?.() } });
      };
      const one = (kind) => {
        const see = now(kind, keyOf(kind)), on = placed(kind, keyOf(kind)), sz = on ? on.sz : size[kind];
        if (!on && (locked(app) || (kind === 'day' && see.k === 'st'))) return null;   // 不是好友了：沒有新的內容可以放，只留還在主畫面上的讓人收起
        return section(NAME[kind], { key: kind }, h('div.mi-wg', h('div.at', h('div.wg', { class: sz }, h('div.wlk', { key: kind + sz, 'data-lk-size': sz, keep: true, ref: (e) => fill(e, see, kind, sz) }))),
          h('footer', on ? h('span.on', icon('check'), '已在主畫面') : segmented([['s', '小'], ['m', '中']], sz, (k) => { size[kind] = k; v.redraw(); }, { label: '大小' }),
            on ? btn('收起', () => { take(on.id); v.redraw(); }, { small: true }) : see.none && kind === 'pet' ? btn('去領養', () => app.open('pet'), { small: true, kind: 'main' }) : btn('放上去', app.run(() => add(kind)), { small: true, kind: 'main' }))));
      };
      v.draw(() => { const l = [one('plan'), one('pet'), peer && one('day')].filter(Boolean); return [lockBar(app), l.length ? l : h('p.so-wait', { key: 'none' }, '主畫面上沒有這個聊天室的')]; });
      const hear = (e) => { if (!e.key || [KEY, CFG, HOME].includes(e.key)) again(); }; addEventListener('storage', hear); addEventListener('warmth:plans', again); v.on(() => { removeEventListener('storage', hear); removeEventListener('warmth:plans', again); });
      v.onShow(() => { v.redraw(); pull(true).then(again); }); pull(true).then(again);
    });
  }
};
