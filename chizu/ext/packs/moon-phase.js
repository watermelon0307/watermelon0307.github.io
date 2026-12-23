/* chizu
{
  "id": "moon-phase", "name": "月相", "version": "1.0.0", "author": "芝芝", "icon": "moon", "chizu": ">=1.0.0",
  "desc": "今晚的月亮長什麼樣子，也可以放進日曆。",
  "widgets": [{ "id": "tonight", "name": "今晚的月亮", "desc": "月相和下一次滿月", "sizes": ["s", "m"] }],
  "calendars": [{ "id": "phases", "name": "月相", "color": "#8E86C8", "desc": "新月、上弦、滿月、下弦" }]
}
*/
// 月相時刻用天文演算法（Meeus）的主要項計算，和實際相差大約幾分鐘，拿來看是哪一天很夠用
const rad = Math.PI / 180, sin = (d) => Math.sin(d * rad), cos = (d) => Math.cos(d * rad), NAMES = ['新月', '上弦月', '滿月', '下弦月'];
function phaseAt(k) {
  const q = Math.round((((k % 1) + 1) % 1) * 4) % 4, T = k / 1236.85, E = 1 - 0.002516 * T - 0.0000074 * T * T, M = 2.5534 + 29.1053567 * k, m = 201.5643 + 385.81693528 * k + 0.0107582 * T * T, F = 160.7108 + 390.67050284 * k - 0.0016118 * T * T, O = 124.7746 - 1.56375588 * k;
  let j = 2451550.09766 + 29.530588861 * k + 0.00015437 * T * T;
  if (q === 0 || q === 2) { const a = q ? [-0.40614, 0.17302, 0.01614, 0.01043, 0.00734, -0.00515, 0.00209] : [-0.4072, 0.17241, 0.01608, 0.01039, 0.00739, -0.00514, 0.00208]; j += a[0] * sin(m) + a[1] * E * sin(M) + a[2] * sin(2 * m) + a[3] * sin(2 * F) + a[4] * E * sin(m - M) + a[5] * E * sin(m + M) + a[6] * E * E * sin(2 * M) - 0.00111 * sin(m - 2 * F) - 0.00057 * sin(m + 2 * F) - 0.00017 * sin(O); }
  else { const W = 0.00306 - 0.00038 * E * cos(M) + 0.00026 * cos(m); j += -0.62801 * sin(m) + 0.17172 * E * sin(M) - 0.01183 * E * sin(m + M) + 0.00862 * sin(2 * m) + 0.00804 * sin(2 * F) + 0.00454 * E * sin(m - M) + 0.00204 * E * E * sin(2 * M) - 0.0018 * sin(m - 2 * F) - 0.0007 * sin(m + 2 * F) - 0.00017 * sin(O) + (q === 1 ? W : -W); }
  return { q, at: new Date((j - 2440587.5) * 86400000 - 69000) };
}
const kOf = (d) => Math.floor(((d.getFullYear() + (d.getMonth() + d.getDate() / 31) / 12 - 2000) * 12.3685 - 1.5) * 4) / 4;
function phases(from, to) { const out = []; for (let k = kOf(from); out.length < 90; k += 0.25) { const p = phaseAt(k); if (p.at > to) break; if (p.at >= from) out.push(p); } return out; }
const back = (d, n) => new Date(d.getTime() - n * 86400000);
function moonNow(d) { const last = phases(back(d, 31), d).filter((p) => p.q === 0).at(-1) || phases(back(d, 62), d).filter((p) => p.q === 0).at(-1), age = (d - last.at) / 86400000, turn = (age / 29.530588861) * 360, lit = (1 - cos(turn)) / 2, name = turn < 8 || turn > 352 ? '新月' : turn < 82 ? '眉月' : turn < 98 ? '上弦月' : turn < 172 ? '盈凸月' : turn <= 188 ? '滿月' : turn < 262 ? '虧凸月' : turn < 278 ? '下弦月' : '殘月'; return { age, turn, lit, name }; }
function face(turn, r = 50) {
  const right = turn < 180, k = Math.cos(turn * rad), rx = Math.abs(k) * r, c = r + 4, top = `M${c} ${c - r}`, half = `A${r} ${r} 0 0 ${right ? 1 : 0} ${c} ${c + r}`, sweep = right ? (k > 0 ? 0 : 1) : k > 0 ? 1 : 0;
  return [ui.circle(c, c, r, { fill: 'surface-2', stroke: 'line', width: 1 }), ui.path(`${top}${half}A${rx} ${r} 0 0 ${sweep} ${c} ${c - r}Z`, { fill: 'cheese' })];
}
const fmt = (d) => `${d.getMonth() + 1}/${d.getDate()}`;
chizu.widget('tonight', {
  every: 3600,
  view(me) {
    const d = new Date(), m = moonNow(d), next = phases(d, new Date(d.getTime() + 31 * 86400000)), full = next.find((p) => p.q === 2), dark = next.find((p) => p.q === 0), days = (p) => Math.round((new Date(p.at).setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86400000), when = (p) => (days(p) === 0 ? '今天' : days(p) === 1 ? '明天' : `${fmt(p.at)}，${days(p)} 天後`);
    const pic = ui.draw(108, 108, face(m.turn), { label: `${m.name}，亮的部分約 ${Math.round(m.lit * 100)}%`, max: me.size === 's' ? 84 : 108 });
    return ui.row([ui.col([pic], { align: 'center' }), ui.col([ui.title(m.name), ui.text(`亮 ${Math.round(m.lit * 100)}%`, { size: 's', dim: true }), me.size !== 's' && full && ui.text(`滿月 ${when(full)}`, { size: 's' }), me.size !== 's' && dark && ui.text(`新月 ${when(dark)}`, { size: 's' })], { gap: 's' })], { gap: 'l', align: 'center' });
  }
});
chizu.calendar('phases', ({ from, to }) => phases(new Date(from + 'T00:00:00'), new Date(to + 'T23:59:59')).map((p) => ({ date: chizu.today(p.at), title: NAMES[p.q], note: `大約 ${String(p.at.getHours()).padStart(2, '0')}:${String(p.at.getMinutes()).padStart(2, '0')}`, icon: 'moon' })));
