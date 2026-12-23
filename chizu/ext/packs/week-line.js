/* chizu
{
  "id": "week-line", "name": "這週一句話", "version": "1.0.0", "author": "芝芝", "icon": "quote", "chizu": ">=1.0.0",
  "desc": "看看這週完成了什麼，請芝芝寫一句給你。",
  "permissions": [{ "id": "read:task", "why": "數這週完成了幾件" }, { "id": "ai", "why": "按「寫一句」時，把完成的標題交給模型" }],
  "widgets": [{ "id": "week", "name": "這週一句話", "desc": "完成的事，加上一句話", "sizes": ["s", "m"] }]
}
*/
const monday = () => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return chizu.today(d); };
chizu.widget('week', {
  watch: ['task'],
  async start(me) { const from = monday(), s = me.state; s.week = from; s.list = await chizu.data.list('task', { where: { status: 'done' }, since: from, by: 'doneAt', sort: '-doneAt', limit: 100 }); const kept = await chizu.store.get('line'); s.line = kept?.week === from ? kept.text : ''; },
  view(me) {
    const { list, line } = me.state; if (!list.length) return ui.empty('這週還沒有完成的事', '打勾一件，這裡就會出現', { icon: 'circle-check' });
    return ui.col([ui.num(list.length, { unit: '件', label: '這週完成了' }), line ? ui.text(line, { serif: true, size: 'l' }) : me.size !== 's' && ui.list(list.slice(0, 3).map((t) => ui.item(t.title, { icon: 'check', tone: 'matcha' }))), ui.button(line ? '換一句' : '寫一句', 'write', { icon: 'sparkles', small: true, block: !line })]);
  },
  on: { async write(me) { const { list, week } = me.state, text = String(await chizu.ai(`這是我這週完成的事：\n${list.slice(0, 30).map((t) => '- ' + t.title).join('\n')}\n\n用繁體中文寫一句 30 字以內、溫暖但不誇張的話給我。只回那一句，不要引號。`, { max: 200 })).trim().slice(0, 120); me.state.line = text; await chizu.store.set('line', { week, text }); } }
});
