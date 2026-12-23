// 今天的軌道：一條從 0 點到 24 點的線，跑過的打勾或標錯，還沒到的是空心圈，細線指著現在。
import { html, useMemo, useRef } from '../../core/lib.mjs';
import { today, dateOf, timeOf, hm } from '../../core/time.mjs';
import { Icon, menu, useNow, useSize, cx } from '../../core/ui.mjs';
import { stateInfo } from '../../flow/index.mjs';
import { flows, upcoming, clock } from './parts.mjs';

const minutes = (iso) => { const [h, m] = timeOf(iso).split(':').map(Number); return h * 60 + m; };
const RANK = { failed: 5, timed_out: 5, approval: 4, partial: 3, running: 2, waiting: 2, retrying: 2, queued: 2, paused: 2, completed: 1 };
const worst = (list) => list.reduce((a, b) => ((RANK[b.status] || 0) > (RANK[a.status] || 0) ? b : a));
const MARK = { completed: 'check', failed: 'x', timed_out: 'x', partial: 'minus', cancelled: 'minus', rolled_back: 'undo-2', approval: 'shield-check' };

// 今天剩下的時間裡，啟用中的流程各會在幾點跑
export function todayAhead(now) {
  const from = hm(now), out = [];
  for (const f of flows()) if (f.enabled) for (const at of upcoming(f, 24)) { if (dateOf(at) !== today()) break; if (timeOf(at) >= from) out.push({ at, flow: f }); }
  return out.sort((a, b) => (a.at < b.at ? -1 : 1));
}
// 靠太近的併成一顆，數字寫有幾次
function group(items, gap) {
  const out = [];
  for (const it of items.sort((a, b) => a.min - b.min)) { const last = out.at(-1); if (last && it.min - last.min < gap && !it.ahead === !last.ahead) last.list.push(it); else out.push({ min: it.min, ahead: it.ahead, list: [it] }); }
  return out;
}
export function DayLine({ runs = [], go }) {
  const box = useRef(), { w } = useSize(box), now = useNow(60000), nowMin = now.getHours() * 60 + now.getMinutes(), ahead = todayAhead(now);
  const done = useMemo(() => runs.filter((r) => r.mode === 'live' && dateOf(r.startedAt) === today()), [runs]);
  const items = [...done.map((r) => ({ min: minutes(r.startedAt), status: r.status, name: r.name, at: clock(r.startedAt), href: '#/flow/run/' + r.id })), ...ahead.map((x) => ({ min: minutes(x.at), ahead: true, name: x.flow.title, at: timeOf(x.at), href: '#/flow/edit/' + x.flow.id }))];
  const marks = group(items, w ? (24 / w) * 1440 : 60), next = ahead[0];
  const open = (e, g) => (g.list.length === 1 ? go(g.list[0].href) : menu(e.currentTarget, g.list.slice(0, 20).map((x) => ({ label: x.name, hint: `${x.at}${x.ahead ? '' : '・' + stateInfo(x.status).name}`, icon: x.ahead ? 'clock' : stateInfo(x.status).icon, run: () => go(x.href) })), { title: g.ahead ? '接下來' : '執行過的' }));
  const label = (g) => (g.list.length === 1 ? `${g.list[0].at} ${g.list[0].name}，${g.ahead ? '還沒到' : stateInfo(g.list[0].status).name}` : `${g.list.length} 次，${g.ahead ? '還沒到' : '已執行'}`);
  return html`<div class="fs-day"><p><b>今天</b><span>${next ? html`接下來 <time>${timeOf(next.at)}</time> ${next.flow.title}` : done.length ? '今天的都跑完了' : '今天沒有排定的執行'}</span></p>
    <div class="fs-rail" ref=${box} role="group" aria-label="今天的執行"><i class="fs-past" style=${{ width: (nowMin / 14.4).toFixed(2) + '%' }} />${[0, 6, 12, 18, 24].map((h) => html`<small key=${h} style=${{ left: (h / 24) * 100 + '%' }}>${h}</small>`)}
      ${marks.map((g) => { const s = g.ahead ? null : worst(g.list); return html`<button type="button" key=${(g.ahead ? 'a' : 'd') + g.min} class=${cx('fs-pt', g.ahead ? 'is-ahead' : 't-' + stateInfo(s.status).tone, g.list.length > 1 && 'is-many')} style=${{ left: (g.min / 14.4).toFixed(2) + '%' }} title=${label(g)} aria-label=${label(g)} onClick=${(e) => open(e, g)}><i>${g.list.length > 1 ? g.list.length : !g.ahead && html`<${Icon} n=${MARK[s.status] || 'loader'} />`}</i></button>`; })}
      <u style=${{ left: (nowMin / 14.4).toFixed(2) + '%' }} aria-hidden="true"><em>${hm(now)}</em></u></div></div>`;
}
