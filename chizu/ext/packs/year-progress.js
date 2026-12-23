/* chizu
{
  "id": "year-progress", "name": "今年過了多少", "version": "1.0.0", "author": "芝芝", "icon": "hourglass", "chizu": ">=1.0.0",
  "desc": "一天一格，看得到今年還剩多少。",
  "widgets": [{ "id": "year", "name": "今年過了多少", "desc": "365 個格子，過完的填滿", "sizes": ["s", "m", "l"] }]
}
*/
const DAY = 86400000, utc = (y, m, d) => Date.UTC(y, m, d);
chizu.widget('year', {
  every: 3600,
  view(me) {
    const t = new Date(), y = t.getFullYear(), all = (utc(y + 1, 0, 1) - utc(y, 0, 1)) / DAY, n = (utc(y, t.getMonth(), t.getDate()) - utc(y, 0, 1)) / DAY + 1, rate = Math.floor((n / all) * 1000) / 10, left = all - n;
    if (me.size === 's') return ui.row([ui.ring(n, { max: all, text: `${Math.round(rate)}%`, size: 88, label: `今年過了 ${rate}%`, tone: 'cheese' }), ui.text(left ? `還有 ${left} 天` : '今天是最後一天', { dim: true })], { gap: 'l' });
    const first = new Date(y, 0, 1).getDay(), cell = 12, shapes = Array.from({ length: all }, (_, i) => { const at = i + ((first + 6) % 7); return ui.rect(Math.floor(at / 7) * cell, (at % 7) * cell, 9, 9, { r: 2, fill: i + 1 === n ? 'cheese' : i < n ? 'cheese-soft' : 'line-2' }); });
    return ui.col([ui.row([ui.num(rate, { unit: '%', label: `${y} 年` }), ui.num(left, { unit: '天', size: 'm', label: '還剩下' })], { spread: true, align: 'end' }), ui.draw(53 * cell + 4, 7 * cell, shapes, { label: `${y} 年過了 ${n} 天，還有 ${left} 天`, max: 900 })]);
  }
});
