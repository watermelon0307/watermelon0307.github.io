// 開始寫外掛用的起點：每一個都是完整、馬上能跑的程式，改字就是自己的
const head = (id, name, icon, desc, parts) => `/* chizu
{
  "id": "${id}", "name": "${name}", "version": "1.0.0", "author": "我", "icon": "${icon}", "chizu": ">=1.0.0",
  "desc": "${desc}",
${parts}
}
*/
`;
export const STARTERS = [
  { id: 'widget', name: '小工具', icon: 'layers', desc: '放在今日頁，按了會記住', source: head('my-water', '喝水', 'glass-water', '今天喝了幾杯。', '  "config": [{ "id": "goal", "type": "number", "label": "一天幾杯", "default": 8 }],\n  "widgets": [{ "id": "cups", "name": "喝水", "sizes": ["s", "m"] }]') + `chizu.widget('cups', {
  async start(me) { me.state.n = await chizu.store.get(chizu.today(), 0); },
  view(me) {
    const goal = chizu.config.goal || 8;
    return ui.col([
      ui.num(me.state.n, { unit: '／ ' + goal + ' 杯' }),
      ui.progress(me.state.n / goal),
      ui.row([ui.button('喝一杯', 'add'), me.state.n > 0 && ui.button('少一杯', 'less')])
    ]);
  },
  on: {
    async add(me) { me.state.n++; await chizu.store.set(chizu.today(), me.state.n); },
    async less(me) { me.state.n--; await chizu.store.set(chizu.today(), me.state.n); }
  }
});
` },
  { id: 'tasks', name: '讀待辦的小工具', icon: 'list-checks', desc: '要權限才看得到內容', source: head('my-next', '下一件事', 'arrow-right', '只看最急的那一件。', '  "permissions": [{ "id": "read:task", "why": "找出最急的一件" }, "open"],\n  "widgets": [{ "id": "next", "name": "下一件事", "sizes": ["s", "m"] }]') + `chizu.widget('next', {
  watch: ['task'],
  async start(me) {
    const list = await chizu.data.list('task', { where: { status: 'todo' }, limit: 200 });
    me.state.task = list.filter((t) => t.due).sort((a, b) => (a.due < b.due ? -1 : 1))[0] || list[0];
  },
  view(me) {
    const t = me.state.task;
    if (!t) return ui.empty('都做完了', '休息一下');
    return ui.col([ui.title(t.title), ui.text(t.due ? '期限 ' + t.due : '沒有期限', { dim: true }), ui.button('打開', 'open')]);
  },
  on: { open: (me) => chizu.open('#/tasks/' + me.state.task.id) }
});
` },
  { id: 'block', name: '筆記區塊', icon: 'blocks', desc: '插在筆記裡，內容跟著筆記存', source: head('my-choice', '二選一', 'scale', '寫下兩邊的理由，看哪邊多。', '  "blocks": [{ "id": "choice", "name": "二選一", "icon": "scale", "data": { "a": "", "b": "" } }]') + `const count = (s) => (s || '').split('\\n').filter((x) => x.trim()).length;
chizu.block('choice', {
  view(me) {
    const { a, b } = me.block, n = count(a), m = count(b);
    if (me.readOnly) return ui.grid([ui.text(a || '（沒有寫）'), ui.text(b || '（沒有寫）')], { min: 160 });
    return ui.col([
      ui.grid([
        ui.area('a', { value: a, label: '做', placeholder: '一行一個理由' }),
        ui.area('b', { value: b, label: '不做', placeholder: '一行一個理由' })
      ], { min: 160 }),
      ui.text(n === m ? '兩邊一樣多' : n > m ? '「做」多 ' + (n - m) + ' 個' : '「不做」多 ' + (m - n) + ' 個', { dim: true })
    ]);
  },
  on: {
    a: (me, v) => me.update({ a: v }, { text: v + '\\n' + (me.block.b || '') }),
    b: (me, v) => me.update({ b: v }, { text: (me.block.a || '') + '\\n' + v })
  }
});
` },
  { id: 'importer', name: '匯入', icon: 'file-up', desc: '把別的格式變成待辦或筆記', source: head('my-lines', '一行一件事', 'list-plus', '純文字的每一行變成一件待辦。', '  "importers": [{ "id": "lines", "name": "純文字清單", "accept": [".txt"], "makes": "task", "sample": { "name": "清單.txt", "text": "買牛奶\\n繳電話費\\n回信給老師" } }]') + `chizu.importer('lines', ({ text }) => {
  const lines = text.split(/\\r?\\n/).map((s) => s.trim()).filter(Boolean);
  return { kind: 'task', items: lines.map((title) => ({ title })), note: lines.length + ' 行' };
});
` },
  { id: 'source', name: '資料來源', icon: 'table-properties', desc: '從網址讀資料，變成資料庫', source: head('my-feed', '我的資料', 'cloud-download', '讀一個 JSON 網址。', '  "permissions": [{ "id": "net:@url", "why": "讀你填的網址" }],\n  "config": [{ "id": "url", "type": "url", "label": "JSON 網址", "required": true }],\n  "sources": [{ "id": "list", "name": "清單" }]') + `chizu.source('list', async () => {
  const data = await chizu.net.json(chizu.config.url), rows = Array.isArray(data) ? data : data.items || [];
  return { rows };                                   // 欄位會照第一筆自己認
});
` },
  { id: 'node', name: '自動化步驟', icon: 'workflow', desc: '在流程裡多一個步驟', source: head('my-pick', '抽一個', 'dices', '從清單裡隨機抽一個。', '  "nodes": [{ "id": "pick", "name": "抽一個", "icon": "dices", "params": [{ "id": "list", "label": "清單，一行一個", "type": "longtext" }], "outputs": [{ "id": "picked", "label": "抽到的" }] }]') + `chizu.node('pick', ({ list }) => {
  const all = String(list || '').split('\\n').map((s) => s.trim()).filter(Boolean);
  if (!all.length) throw new Error('清單是空的');
  return { picked: all[Math.floor(Math.random() * all.length)] };
});
` }
];
