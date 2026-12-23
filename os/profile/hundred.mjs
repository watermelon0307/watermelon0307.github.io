// 100 問：一次一題，隨時可以停；每一題自己選要不要公開。放上名片後，別人只看得到選了公開的題目。
//   openHundred(stage)
// 每答一題就存那一題，不用按儲存；離線時留在這台裝置，連上再送。
import { h, btn, iconBtn, row, list, section, area, switchRow, waiting, broken, css } from '../social/kit.mjs';
import { rpc, cache } from '../social/net.mjs';
import { GROUPS, LIST } from './hundred-list.mjs';
import { placeRow } from './oncard.mjs';
await css(import.meta.url, './qa.css');

const N = LIST.length;
/** 還沒送出去的回答：{ 題號: { a, on } } */
const pend = () => cache('hundredwait', 200000);

export function openHundred(stage) {
  let got = null, error = null; const box = cache('hundred', 300000);
  const load = async () => { const w = pend().get(); if (w && Object.keys(w).length) { const r = await rpc('card_hundred', { p_patch: w }); pend().set({}); return r; } return rpc('card_hundred'); };
  return stage.push((v) => {
    v.title('100 問', { big: true }); const place = placeRow(stage, v, 'hundred', { on: true });
    const read = async () => { try { const r = await load(); if (!v.alive) return; got = r.items || {}; box.set(got); error = null; } catch (e) { const old = box.get(); if (!got && old && e.code === 'NET') got = { ...old, ...pend().get() }; else if (!got) error = e; } if (v.alive) v.redraw(); };
    const done = (g) => g.q.filter((_, i) => got[g.k + String(i + 1).padStart(2, '0')]).length;
    const next = () => { const i = LIST.findIndex((x) => !got[x.id]); return i < 0 ? 0 : i; };
    v.draw(() => {
      if (error) return broken(error, read); if (!got) return waiting();
      const n = LIST.filter((x) => got[x.id]).length, open = LIST.filter((x) => got[x.id]?.on).length;
      v.foot(btn(n === 0 ? '開始作答' : n === N ? '重新看一遍' : '繼續第 ' + (next() + 1) + ' 題', () => answer(stage, got, next(), box), { kind: 'main', block: true }));
      return [h('div.hq-top', { key: 'top' }, h('p.so-num', h('b', n), h('i', '／' + N)), h('span', open ? '公開 ' + open + ' 題' : '尚未公開')),
        h('div.hq-map', { key: 'map', 'aria-hidden': 'true' }, LIST.map((x) => h('i', { key: x.id, class: got[x.id] ? (got[x.id].on ? 'pub' : 'on') : '' }))),
        section(null, { key: 'g' }, list(GROUPS.map((g, i) => row({ key: g.k, title: g.t, sub: g.s, value: done(g) + '／10', onclick: () => { const s = i * 10, k = LIST.slice(s, s + 10).findIndex((x) => !got[x.id]); answer(stage, got, s + (k < 0 ? 0 : k), box); } })))),
        n > 0 && section(null, { key: 'all' }, list(row({ title: '選擇公開題目', value: open + ' 題', onclick: () => choose(stage, got, box) }), place()))];
    });
    read();
  });
}
const put = async (got, id, a, on, box) => {
  if (a) got[id] = { a, on: !!on }; else delete got[id]; box.set(got); const w = pend().get() || {}; w[id] = a ? { a, on: !!on } : { a: '' }; pend().set(w);
  try { await rpc('card_hundred', { p_patch: { [id]: w[id] } }); const x = pend().get() || {}; delete x[id]; pend().set(x); } catch (e) { if (e.code !== 'NET') { const x = pend().get() || {}; delete x[id]; pend().set(x); throw e; } }
};
function answer(stage, got, start, box) {
  let i = start, dir = 1, a = '', on = false, was = ''; const take = () => { const x = got[LIST[i].id]; a = x?.a || ''; on = x ? x.on : false; was = a + '|' + on; };
  take();
  const keep = async () => { const t = a.trim(); if (t + '|' + on === was || (!t && !was.split('|')[0])) return; was = t + '|' + on; try { await put(got, LIST[i].id, t, on, box); } catch (e) { stage.fail(e); throw e; } };
  stage.push((v) => {
    const move = async (d) => { await keep().catch(() => {}); if (!v.alive) return; if (i + d < 0) return; if (i + d >= N) { v.close(); return; } dir = d; i += d; take(); v.redraw.now(); v.body.scrollTop = 0; };
    v.guard(async () => { await keep().catch(() => {}); return true; });
    v.draw(() => {
      const q = LIST[i], g = GROUPS.find((x) => x.k === q.g);
      v.title(g.t); v.right(h('span.hq-at.so-num', (i + 1) + ' / ' + N)); v.foot(iconBtn('chevron-left', '上一題', () => move(-1), { disabled: !i, class: 'fit hq-prev' }), btn(a.trim() ? '下一題' : '跳過', () => move(1), { kind: a.trim() ? 'main' : 'ghost' }));
      return h('div.hq-card', { key: q.id, class: dir > 0 ? 'fwd' : 'bwd' }, h('span.no', { 'aria-hidden': 'true' }, String(i + 1)), h('h2', q.q), area({ value: a, max: 200, rows: 4, tall: 260, placeholder: '輸入答案', label: q.q, key: 'a' + q.id, oninput: (t) => { const had = !!a.trim(); a = t; if (had !== !!t.trim()) v.redraw(); } }),
        a.trim() && list(switchRow({ key: 'pub' + q.id, title: '公開這一題', on, onchange: (x) => { on = x; } })));
    });
  });
}
function choose(stage, got, box) {
  stage.push((v) => {
    v.title('選擇公開題目'); const l = LIST.filter((x) => got[x.id]);
    const flip = async (x, on) => { await put(got, x.id, got[x.id].a, on, box); v.redraw(); };
    v.draw(() => list(l.map((x) => row({ key: x.id, title: x.q, sub: got[x.id].a, wrap: true, class: 'hq-pick', square: true, checked: got[x.id].on, onclick: stage.run(() => flip(x, !got[x.id].on)) }))));
  });
}
