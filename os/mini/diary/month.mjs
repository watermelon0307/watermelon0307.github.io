// 哪幾天有寫：一個月一頁。點有寫的那天翻過去，點空的那天可以補寫。
import { h, icon, btn, time, tone } from '../../social/kit.mjs';
import { swap, dayOf } from './data.mjs';

export function openMonth(app, d, b, { go, write }) {
  const xs = d.sorted(b).filter((x) => !x.data.skip), by = new Map(), today = d.today(); for (const x of xs) { const k = dayOf(x); if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
  const base = new Date(d.s.now()); let y = base.getFullYear(), m = base.getMonth(); const oldest = [...by.keys()].sort()[0] || today, free = b.state !== 'full' && d.mine(b), t = swap(b) ? null : d.turn(b), my = swap(b) || t.who === app.me || t.late;
  const step = (n) => { const q = new Date(y, m + n, 1); y = q.getFullYear(); m = q.getMonth(); l.title(y + ' 年 ' + (m + 1) + ' 月'); l.redraw(); };
  const tap = (k) => { const got = by.get(k); if (got) { const shut = got.find((x) => x.sealed), open = got.find((x) => !x.sealed); l.close(); go(shut ? 'seal' + k : open.id); } else if (k === today && swap(b)) { l.close(); go('now'); } else if (free && my) { l.close(); write({ day: k }); } };
  const l = app.stage.sheet({ title: y + ' 年 ' + (m + 1) + ' 月', body: () => {
    const last = y + '-' + String(m + 1).padStart(2, '0') >= today.slice(0, 7), early = y + '-' + String(m + 1).padStart(2, '0') <= oldest.slice(0, 7), n = [...by.keys()].filter((k) => k.startsWith(y + '-' + String(m + 1).padStart(2, '0'))).length;
    return [h('div.dia-cal', { key: y + '-' + m }, h('div.wk', ['日', '一', '二', '三', '四', '五', '六'].map((w) => h('span', w))), h('div.days', time.monthGrid(y, m).map((c) => { const got = c.in && by.get(c.key), can = c.in && c.key <= today && (got || (free && my) || (c.key === today && swap(b))); return h('button', { key: c.key, class: [!c.in && 'off', got && 'got', c.key === today && 'today'], disabled: !can, 'aria-label': time.fullDate(c.at) + (got ? '，寫了 ' + got.length + ' 頁' : can ? '，補寫' : ''), onclick: () => tap(c.key) }, h('b', String(c.day)), h('span', (got || []).slice(0, 4).map((x) => h('i', { key: x.id, class: [tone(x.author), x.sealed && 'shut'] })))); }))),
      h('div.dia-calnav', h('button.so-ib', { 'aria-label': '上個月', disabled: early, onclick: () => step(-1) }, icon('chevron-left')), h('span', n ? '這個月寫了 ' + n + ' 天' : '這個月還沒寫'), h('button.so-ib', { 'aria-label': '下個月', disabled: last, onclick: () => step(1) }, icon('chevron-right')))];
  }, foot: xs.length ? [btn('扉頁', () => { l.close(); go('title'); }), btn('最後一頁', () => { l.close(); go(d.pages(b).at(-1).key); })] : null });
}
