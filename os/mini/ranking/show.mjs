// 頒獎：一項一個信封。掀開封口，卡片抽出來，上面是得獎的名字；再點一下換下一個信封。
import { h, btn, textBtn } from '../../social/kit.mjs';
import { prefs } from '../../social/net.mjs';
import { names, say, zh } from './words.mjs';
import { envelope, fit, ink, pile, winner } from './press.mjs';
import { who, why } from './year.mjs';
import { openPoster } from './poster.mjs';

export function openShow(app, id) {
  const { store: s, poll } = app; let i = 0, open = false, at = 0;
  return app.push((v) => {
    v.on(poll.on(() => v.redraw())); v.el.classList.add('ranking-stage'); let list = [];
    const done = () => prefs.set('ranking:seen:' + id, 1, 50);
    const step = () => { if (Date.now() - at < 420) return; at = Date.now(); if (!open) open = true; else if (i < list.length - 1) { i++; open = false; } else { done(); openPoster(app, id, true); return; } if (i === list.length - 1 && open) done(); v.redraw.now(); };
    v.right(textBtn('直接看結果', () => { done(); v.close(); }));
    v.draw(() => {
      const y = s.get(id); if (!y) { v.foot(); return h('div.so-empty', h('h2', '這份榜單已經收掉了')); }
      v.el.dataset.ink = ink(y); list = (poll.results(y) || []).filter((r) => r.list.length); if (!list.length) { v.foot(); return h('div.ranking-wait', { role: 'status' }, '正在開票'); }
      i = Math.min(i, list.length - 1); const { aw, list: all } = list[i], win = all.filter((x) => x.r === 1), rest = all.filter((x) => x.r > 1).slice(0, 4), W = Math.min(v.el.clientWidth || 390, 480) - 48, run = poll.nominees(aw), by = win.length === 1 && run.length > 1 ? s.get(win[0].id)?.author : null, dy = Math.round(Math.max(18, Math.min(116, (v.el.clientHeight || 844) - 724)));
      v.title(`第${zh(i + 1)}項`, { sub: `共${zh(list.length)}項` });
      v.foot(btn(!open ? '拆開' : i < list.length - 1 ? '下一項' : '印成海報', step, { kind: 'main', key: 'go' }));
      return h('div.ranking-act', { key: 'act', class: open && 'open' },
        h('header', { key: 'h' + i }, h('h1', { 'data-no-hans': '', 'aria-label': aw.title }, fit(aw.title, { width: W, max: 58, min: 26, rows: 7, same: true })), h('p', { 'data-no-hans': '' }, run.length > 1 ? '入圍：' + run.map((x) => x.title).join('、') : '')),
        h('div.sc', { key: 's' + i, style: { '--dy': dy + 'px' }, onclick: step }, pile(list.length - 1 - i), envelope(winner(win, { width: Math.min(W, 340) - 52 }))),
        h('div.rs', { key: 'r' + i, 'aria-live': 'polite' }, open ? [h('p', { key: 'why' }, win.length > 1 ? `${zh(win.length)}個並列，都是 ${win[0].p} 分` : why(win[0])), credit(app, y, aw, win, by), rest.length ? h('ol', { key: 'ol', 'data-no-hans': '' }, rest.map((x) => h('li', { key: x.id }, h('i', String(x.r)), h('b', x.t), h('span', x.p + ' 分')))) : null] : null));
    });
  });
}
/** 誰提名的；公開投票的話，還有誰把它放第一 */
function credit(app, y, aw, win, by) {
  const ids = win.map((x) => x.id), fans = y.data.open ? (app.poll.of(y)?.ballots || []).filter((b) => b.a === aw.id && ids.includes(b.top[0])).map((b) => who(app, b.p)) : [];
  const t = [by && say`${who(app, by)}提名的`, fans.length && say`${names(fans, 4)}放第一`].filter(Boolean).join('，'); return t ? h('p', { key: 'by', 'data-no-hans': '' }, t) : null;
}
