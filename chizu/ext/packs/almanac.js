/* chizu
{
  "id": "almanac", "name": "農民曆", "version": "1.0.0", "author": "芝芝", "icon": "scroll-text", "chizu": ">=1.0.0",
  "desc": "農曆、干支、節氣、沖煞，還有拜拜的日子。",
  "config": [{ "id": "days", "type": "select", "label": "拜拜的日子", "default": "1,15", "options": [{ "v": "1,15", "label": "初一、十五" }, { "v": "2,16", "label": "初二、十六（做牙）" }, { "v": "1,2,15,16", "label": "都要" }] }],
  "widgets": [{ "id": "day", "name": "農民曆", "desc": "今天的農曆與沖煞", "sizes": ["s", "m"] }],
  "calendars": [{ "id": "worship", "name": "拜拜的日子", "color": "#C2703D", "desc": "初一十五，或初二十六" }]
}
*/
const BRANCH = '子丑寅卯辰巳午未申酉戌亥', ANIMAL = '鼠牛虎兔龍蛇馬羊猴雞狗豬', TWELVE = '建除滿平定執破危成收開閉';
// 建除十二神的字義；順不順照老口訣「建滿平收黑，除危定執黃，成開皆可用，閉破不相當」
const MEAN = { 建: '開始', 除: '去舊', 滿: '圓滿', 平: '平常', 定: '安定', 執: '固守', 破: '衝破', 危: '小心', 成: '成就', 收: '收成', 開: '開展', 閉: '收藏' }, GOOD = '除危定執成開', BAD = '破閉';
const HARM = { 申: '南', 子: '南', 辰: '南', 亥: '西', 卯: '西', 未: '西', 寅: '北', 午: '北', 戌: '北', 巳: '東', 酉: '東', 丑: '東' };
async function look(date) {
  const l = await chizu.lunar(date); if (!l) return null; const day = l.pillars.day[1], month = l.pillars.month[1], god = TWELVE[(BRANCH.indexOf(day) - BRANCH.indexOf(month) + 12) % 12];
  return { ...l, god, clash: ANIMAL[(BRANCH.indexOf(day) + 6) % 12], harm: HARM[day], mood: GOOD.includes(god) ? '順' : BAD.includes(god) ? '不宜大事' : '平' };
}
async function nextTerm(date) { const y = +date.slice(0, 4), all = [...(await chizu.terms(y)), ...(await chizu.terms(y + 1))], t = all.find((x) => x.date >= date), n = Math.round((Date.parse(t.date) - Date.parse(date)) / 86400000); return { name: t.name, n }; }
chizu.widget('day', {
  async start(me) { const d = chizu.today(); me.state.day = await look(d); me.state.term = await nextTerm(d); },
  view(me) {
    const d = me.state.day, t = me.state.term; if (!d) return ui.empty('這一天查不到', '農曆資料從 1899 到 2101 年'); const head = ui.col([ui.text(`${d.monthName}${d.dayName}`, { size: 'xl', serif: true }), ui.text(`${d.pillars.year}年 ${d.pillars.month}月 ${d.pillars.day}日・屬${d.zodiac}`, { size: 's', dim: true })], { gap: 'none' });
    const term = ui.text(t.n ? `再 ${t.n} 天${t.name}` : `今天${t.name}`, { size: 's' }); if (me.size === 's') return ui.col([head, term]);
    return ui.col([head, ui.list([ui.item(`${d.god}日`, { sub: MEAN[d.god], meta: d.mood }), ui.item(`沖${d.clash}`, { meta: `煞${d.harm}` }), ui.item(t.n ? t.name : `今天${t.name}`, { meta: t.n ? `再 ${t.n} 天` : '' })]), ui.text('民間的說法，參考就好', { size: 's', dim: true })]);
  }
});
chizu.calendar('worship', async ({ from, to }) => {
  const want = String(chizu.config.days || '1,15').split(',').map(Number), out = []; for (let t = Date.parse(from), end = Date.parse(to); t <= end; t += 86400000) { const date = new Date(t).toISOString().slice(0, 10), l = await chizu.lunar(date); if (l && want.includes(l.day)) out.push({ date, title: `${l.monthName}${l.dayName}`, note: l.day === 2 || l.day === 16 ? '做牙' : '拜拜', icon: 'flame' }); } return out;
});
