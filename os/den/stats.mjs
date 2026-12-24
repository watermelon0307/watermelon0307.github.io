// 坑單統計：都從資料算。一種顏色的長條＋直接寫數字；點年份或評分的柱子看那一格是多少。
import { h, section, empty, waiting, segmented, css } from '../social/kit.mjs';
import { den, count } from './store.mjs';
import { withOne, CATS, STATES, stateName, kindOf, ownCats, groupOf } from './kinds.mjs';
await css(import.meta.url, './den.css');

const pct = (x) => Math.round(x * 100) + '%';
export function openStats(stage, { id, data } = {}) {
  return stage.push((v) => {
    const on = {}; let by = 'years';
    v.title('統計', { sub: id ? den.list(id)?.title : data?.list.title });
    v.draw(() => {
      const l = id ? den.list(id) : data.list; if (!l) return waiting(); const items = id ? den.items(id) : data.items, s = count(items, l.kind), K = kindOf(l.kind);
      if (!s.n) return empty({ icon: 'chart', title: withOne('還沒有可以算的', K) });
      const states = STATES.map(([k]) => [stateName(k, { kind: l.kind }), s.states[k] || 0]).filter((x) => x[1]).sort((a, b) => b[1] - a[1]), own = {}; if (ownCats(l.kind)) for (const i of items) { const g = i.state !== 'wait' && groupOf(i, l.kind); if (g) own[g] = (own[g] || 0) + 1; }
      const cats = (ownCats(l.kind) ? Object.entries(own) : CATS.map((c) => [c[1], s.cats[c[0]] || 0])).filter((x) => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 13);
      const five = l.rate !== 'ten', scores = five ? [0, 1, 2, 3, 4].map((i) => [i + 1 + ' 星', s.scores[i * 2] + s.scores[i * 2 + 1], String(i + 1)]) : s.scores.map((n, i) => [i + 1 + ' 分', n, String(i + 1)]);
      const span = (o) => { const ks = Object.keys(o).map(Number); if (!ks.length) return []; const a = Math.min(...ks), b = Math.max(...ks); if (b - a > 34) { const m = {}; ks.forEach((k) => { const d = Math.floor(k / 5) * 5; m[d] = (m[d] || 0) + o[k]; }); const out = []; for (let d = Math.floor(a / 5) * 5; d <= b; d += 5) out.push([d + '–' + (d + 4) + ' 年', m[d] || 0, String(d)]); return out; } const out = []; for (let y = a; y <= b; y++) out.push([y + ' 年', o[y] || 0, String(y)]); return out; };
      const years = span(s.years), joined = span(s.months), pickBy = years.length && joined.length;
      return [
        h('div.dn-finish', { key: 'f' }, !K.count && s.started ? [h('div', h('b', pct(s.finish)), h('small', '完成率')), h('p', '開始的 ' + s.started + ' ' + K.unit + '，完成 ' + ((s.states.done || 0) + (s.states.again || 0)) + ' ' + K.unit)] : h('div', h('b', String(s.n)), h('small', K.unit === '位' ? '收藏人數' : '全部' + K.one)),
          s.rated && l.rate !== 'off' ? h('div.r', h('b', (s.avg / (five ? 20 : 10)).toFixed(1)), h('small', '平均評分')) : null),
        section('狀態', { key: 's' }, bars(states, s.n)), cats.length > 1 ? section('分類', { key: 'c' }, bars(cats, s.n)) : null,
        years.length || joined.length ? section('年份', { key: 'y' }, pickBy ? segmented([['years', '作品推出'], ['joined', '我的紀錄']], by, (x) => { by = x; delete on.y; v.redraw(); }, { name: 'dn-year', label: '年份' }) : null, cols(pickBy ? (by === 'years' ? years : joined) : years.length ? years : joined, 'y')) : null,
        s.rated && l.rate !== 'off' ? section('評分', { key: 'r' }, cols(scores, 'r')) : null, s.wait ? h('p.so-note.dn-wait', { key: 'w' }, s.wait + ' ' + K.unit + '待確認，沒有算進去。') : null
      ];
    });
    const bars = (rows, all) => { const top = rows[0]?.[1] || 1; return h('div.dn-bars', rows.map(([t, n]) => h('div', { key: t }, h('span', t), h('i', h('u', { style: { width: Math.max(1.5, n / top * 100) + '%' } })), h('b', String(n)), h('small', pct(n / all))))); };
    const cols = (rows, key) => { const top = Math.max(1, ...rows.map((r) => r[1])), best = rows.findIndex((r) => r[1] === top), cur = on[key] ?? best, few = rows.length <= 12, step = rows.length > 16 ? Math.ceil(rows.length / 6) : rows.length > 8 && String(rows[0][2]).length > 3 ? 2 : 1;
      return h('div.dn-cols', { key: key + by, class: rows.length > 20 && 'thin' }, h('p', h('b', rows[cur][0]), ' ' + rows[cur][1]), h('div', rows.map(([t, n, tick], i) => h('button', { key: tick, class: i === cur && 'on', onclick: () => { on[key] = i; v.redraw(); }, 'aria-label': t + '，' + n }, h('span', h('u', { style: { height: n ? Math.max(3, n / top * 100) + '%' : 0 } })), h('small', i % step === 0 ? (few ? tick : "'" + tick.slice(2)) : ' '))))); };
    v.on(id ? den.on(() => v.redraw()) : null);
  });
}
