/* chizu
{
  "id": "pomodoro-stats", "name": "番茄統計", "version": "1.0.0", "author": "芝芝", "icon": "timer", "chizu": ">=1.0.0",
  "desc": "這週每天專注了多久，哪個時段最順。",
  "permissions": [{ "id": "read:session", "why": "把每天的專注時間加起來" }, { "id": "open", "why": "按「開始專注」時打開專注頁" }],
  "config": [{ "id": "goal", "type": "number", "label": "每天想專注幾分鐘", "default": 100 }],
  "widgets": [{ "id": "week", "name": "番茄統計", "desc": "七天的專注時間", "sizes": ["s", "m", "l"] }]
}
*/
const NAMES = '日一二三四五六', dayAt = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d; };
const long = (m) => (m < 60 ? `${m} 分` : m % 60 ? `${Math.floor(m / 60)} 小時 ${m % 60} 分` : `${m / 60} 小時`);

function bars(days, goal, w, h) {
  const top = Math.max(goal, 1, ...days.map((d) => d.min)), step = w / 7, wide = Math.min(28, step * 0.6), base = h - 20, y = (m) => base - (m / top) * (base - 16);
  return ui.draw(w, h, [
    goal > 0 && ui.line(0, y(goal), w, y(goal), { stroke: 'line', width: 1 }),
    ...days.flatMap((d, i) => { const x = step * i + step / 2, tall = Math.max(d.min ? 3 : 1, base - y(d.min)); return [ui.rect(x - wide / 2, base - tall, wide, tall, { r: Math.min(4, tall / 2), fill: d.min ? (i === 6 ? 'cheese' : 'cheese-soft') : 'line' }), d.min > 0 && ui.label(x, base - tall - 5, String(d.min), { size: 11, anchor: 'middle', fill: 'ink-2' }), ui.label(x, h - 4, d.name, { size: 12, anchor: 'middle', fill: i === 6 ? 'ink' : 'ink-3', bold: i === 6 })]; })
  ], { label: '七天的專注時間：' + days.map((d) => `${d.name} ${d.min} 分`).join('、'), max: 460 });
}
chizu.widget('week', {
  watch: ['session'],
  async start(me) {
    const from = chizu.today(dayAt(-6)), list = (await chizu.data.list('session', { since: from, by: 'startAt', limit: 3000 })).filter((s) => (s.type || 'focus') === 'focus' && s.minutes > 0), sum = {}, slots = {};
    for (const s of list) { const d = new Date(s.startAt), key = chizu.today(d); sum[key] = (sum[key] || 0) + s.minutes; const h = Math.floor(d.getHours() / 2) * 2; slots[h] = (slots[h] || 0) + s.minutes; }
    me.state.days = Array.from({ length: 7 }, (_, i) => { const d = dayAt(i - 6); return { name: i === 6 ? '今天' : NAMES[d.getDay()], min: Math.round(sum[chizu.today(d)] || 0) }; }); me.state.best = Object.entries(slots).sort((a, b) => b[1] - a[1])[0]?.[0];
  },
  view(me) {
    const { days, best } = me.state, total = days.reduce((n, d) => n + d.min, 0), goal = +chizu.config.goal || 0, now = days[6].min; if (!total) return ui.col([ui.empty('這週還沒有專注紀錄', '跑完一顆番茄，這裡就會有長條', { icon: 'timer' }), ui.button('開始專注', 'go', { icon: 'play', block: true })]);
    const head = ui.row([ui.num(now, { unit: '分鐘', label: goal ? (now >= goal ? '今天達到目標了' : `離今天的目標還有 ${goal - now} 分`) : '今天' }), me.size !== 's' && ui.num(long(total), { size: 'm', label: '這七天' })], { spread: true, align: 'end' });
    if (me.size === 's') return ui.col([head, goal > 0 && ui.progress(now, { max: goal, label: '今天的進度', tone: 'cheese' })]); return ui.col([head, bars(days, goal, 320, me.size === 'l' ? 170 : 130), best !== undefined && ui.text(`最常在 ${best}:00 到 ${+best + 2}:00 專注`, { size: 's', dim: true })]);
  },
  on: { go: () => chizu.open('#/focus') }
});
