/* chizu
{
  "id": "mermaid-charts", "name": "Mermaid 圖表", "version": "1.0.0", "author": "芝芝", "icon": "chart-gantt", "chizu": ">=1.0.0",
  "desc": "用幾行文字畫圓餅圖、甘特圖和時間軸。流程圖和心智圖用內建的「圖表」區塊。",
  "blocks": [{ "id": "chart", "name": "Mermaid 圖表", "icon": "chart-gantt", "group": "visual", "keywords": "甘特圖 圓餅圖 時間軸 gantt pie timeline mermaid", "data": { "code": "pie\n  title 一天的時間\n  \"睡覺\" : 8\n  \"上課\" : 7\n  \"通勤\" : 2\n  \"自己的時間\" : 4" } }]
}
*/
const TONES = ['cheese', 'sea', 'matcha', 'strawberry', 'taro', 'caramel', 'cocoa', 'gray'], DAY = 86400000;
const SAMPLES = {
  pie: 'pie\n  title 一天的時間\n  "睡覺" : 8\n  "上課" : 7\n  "通勤" : 2\n  "自己的時間" : 4',
  gantt: `gantt\n  title 作品集\n  dateFormat YYYY-MM-DD\n  section 準備\n  選作品 :done, a1, ${chizu.today()}, 3d\n  寫說明 :active, a2, after a1, 4d\n  section 製作\n  排版 :a3, after a2, 5d\n  印出來 :after a3, 2d`,
  timeline: 'timeline\n  title 認識芝芝\n  第一天 : 寫下第一則筆記\n  第一週 : 排好日程 : 開始記帳\n  第一個月 : 做出自己的小 App'
};
const lines = (code) => String(code).split('\n').map((l, i) => ({ n: i + 1, s: l.replace(/%%.*$/, '').trim() })).filter((l) => l.s), oops = (l, m) => { throw new Error(`第 ${l.n} 行：${m}`); };
function readPie(list) { const out = { type: 'pie', title: '', items: [] }; for (const l of list) { const t = /^title\s+(.+)$/.exec(l.s); if (t) { out.title = t[1]; continue; } const m = /^"([^"]+)"\s*:\s*([\d.]+)$/.exec(l.s); if (!m) oops(l, '要寫成 "名稱" : 數字'); out.items.push({ name: m[1], value: +m[2] }); } if (!out.items.length) throw new Error('還沒有資料，加一行 "名稱" : 數字'); return out; }
function readTimeline(list) { const out = { type: 'timeline', title: '', items: [] }; for (const l of list) { const t = /^title\s+(.+)$/.exec(l.s); if (t) { out.title = t[1]; continue; } if (/^section\s/.test(l.s)) continue; const [when, ...what] = l.s.split(':').map((x) => x.trim()); if (!when && out.items.length) out.items.at(-1).what.push(...what); else out.items.push({ when, what: what.filter(Boolean) }); } if (!out.items.length) throw new Error('還沒有內容，加一行「時間 : 發生的事」'); return out; }
function readGantt(list) {
  const out = { type: 'gantt', title: '', items: [] }, byId = {}; let section = '', prev = null;
  for (const l of list) {
    const t = /^(title|section|dateFormat|axisFormat|excludes|todayMarker|tickInterval)\s+(.+)$/.exec(l.s); if (t) { if (t[1] === 'title') out.title = t[2]; if (t[1] === 'section') section = t[2]; continue; }
    const at = l.s.lastIndexOf(':'); if (at < 0) oops(l, '要寫成 名稱 : 開始日, 天數'); const name = l.s.slice(0, at).trim(), parts = l.s.slice(at + 1).split(',').map((x) => x.trim()).filter(Boolean), flags = []; while (/^(done|active|crit|milestone)$/.test(parts[0])) flags.push(parts.shift()); const id = parts.length > 2 || (parts.length === 2 && !/^\d{4}-|^after /.test(parts[0])) ? parts.shift() : null, [a, b] = parts.length > 1 ? parts : /^\d+[dw]$/.test(parts[0] || '') ? [null, parts[0]] : [parts[0], '1d'];
    let from; if (!a) from = prev?.to; else if (/^after /.test(a)) { const need = a.slice(6).split(/\s+/).map((x) => byId[x]); if (need.some((x) => !x)) oops(l, `找不到「${a.slice(6)}」這個代號`); from = Math.max(...need.map((x) => x.to)); } else from = Date.parse(a + 'T00:00:00Z'); if (!Number.isFinite(from)) oops(l, `看不懂開始日「${a || ''}」，要像 2026-12-24`);
    const len = /^(\d+)([dw])$/.exec(b), to = len ? from + +len[1] * (len[2] === 'w' ? 7 : 1) * DAY : Date.parse(b + 'T00:00:00Z') + DAY; if (!Number.isFinite(to) || to <= from) oops(l, `看不懂「${b}」，要像 5d、2w 或結束日`); prev = { name, section, from, to, flags }; if (id) byId[id] = prev; out.items.push(prev);
  } if (!out.items.length) throw new Error('還沒有工作，加一行「名稱 : 2026-12-24, 5d」'); return out;
}
function read(code) { const l = lines(code); if (!l.length) throw new Error('先寫一點內容，或挑一個範例'); const head = /^(pie|gantt|timeline)\b\s*(.*)$/.exec(l[0].s); if (!head) throw new Error(/^(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|mindmap)/.test(l[0].s) ? '這種圖用內建的「圖表」區塊畫' : '第一行要是 pie、gantt 或 timeline'); const rest = l.slice(1); if (/title\s/.test(head[2])) rest.unshift({ n: l[0].n, s: head[2].replace(/^showData\s*/, '') }); return { pie: readPie, gantt: readGantt, timeline: readTimeline }[head[1]](rest); }

const md = (t) => { const d = new Date(t); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`; };
function drawPie(d) {
  const sum = d.items.reduce((n, x) => n + x.value, 0) || 1, r = 84, c = 90; let at = -Math.PI / 2;
  const cuts = d.items.map((x, i) => { const a = at, b = (at += (x.value / sum) * Math.PI * 2), p = (t, q) => `${(c + Math.cos(t) * q).toFixed(2)} ${(c + Math.sin(t) * q).toFixed(2)}`, fill = TONES[i % 8]; return d.items.length === 1 ? ui.circle(c, c, r, { fill }) : ui.path(`M${p(a, r)}A${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${p(b, r)}L${p(b, 48)}A48 48 0 ${b - a > Math.PI ? 1 : 0} 0 ${p(a, 48)}Z`, { fill, stroke: 'surface', width: 2 }); });
  return ui.row([ui.draw(180, 180, d.items.length === 1 ? [...cuts, ui.circle(c, c, 48, { fill: 'surface' })] : cuts, { label: d.items.map((x) => `${x.name} ${x.value}`).join('、'), max: 180 }), ui.list(d.items.map((x, i) => ui.item(x.name, { icon: 'circle', tone: TONES[i % 8], meta: `${x.value}・${Math.round((x.value / sum) * 100)}%` })))], { gap: 'l', wrap: true });
}
function drawGantt(d) {
  const from = Math.min(...d.items.map((x) => x.from)), to = Math.max(...d.items.map((x) => x.to)), left = 112, W = 640, scale = (W - left - 8) / (to - from), rows = []; let y = 24, last = null;
  const days = (to - from) / DAY, step = [1, 2, 7, 14, 30, 90].find((s) => days / s <= 8) || 180; for (let t = from; t <= to; t += step * DAY) { const x = left + (t - from) * scale; rows.push(ui.line(x, 18, x, 9999, { stroke: 'line-2', width: 1 }), ui.label(x, 12, md(t), { size: 11, fill: 'ink-3', anchor: 'middle' })); }
  for (const x of d.items) { if (x.section !== last) { last = x.section; if (x.section) { rows.push(ui.label(0, y + 16, x.section, { size: 12, bold: true, fill: 'ink-2' })); y += 26; } } const a = left + (x.from - from) * scale, w = Math.max(6, (x.to - x.from) * scale), done = x.flags.includes('done'), tone = x.flags.includes('crit') ? 'strawberry' : done ? 'line' : x.flags.includes('active') ? 'cheese' : 'sea', name = [...x.name].slice(0, 8).join('') + ([...x.name].length > 8 ? '…' : ''); rows.push(ui.label(0, y + 15, name, { size: 13, fill: done ? 'ink-3' : 'ink' }), ui.rect(a, y + 1, w, 20, { r: 5, fill: tone, label: x.name })); y += 28; }
  const now = Date.parse(chizu.today() + 'T00:00:00Z'); if (now >= from && now <= to) rows.push(ui.line(left + (now - from) * scale, 18, left + (now - from) * scale, y, { stroke: 'red', width: 1.5 })); return ui.draw(W, y + 2, rows.map((q) => (q.y2 === 9999 ? { ...q, y2: y } : q)), { label: '甘特圖：' + d.items.map((x) => `${x.name} ${md(x.from)} 到 ${md(x.to - DAY)}`).join('、'), max: 900 });
}
const drawTimeline = (d) => ui.list(d.items.map((x) => ui.item(x.what[0] || x.when, { sub: x.what.slice(1).join('、'), meta: x.what.length ? x.when : '', icon: 'milestone', tone: 'cheese' })));
chizu.block('chart', {
  state: { edit: false },
  view(me) {
    let pic, d = null; try { d = read(me.block.code); pic = d.type === 'pie' ? drawPie(d) : d.type === 'gantt' ? drawGantt(d) : drawTimeline(d); } catch (e) { pic = ui.text(e.message, { size: 's', tone: 'red' }); }
    return ui.col([d?.title && ui.title(d.title), pic, !me.readOnly && (me.state.edit ? ui.col([ui.area('code', { value: me.block.code, mono: true, rows: 7, label: '圖表的內容' }), ui.row([ui.button('圓餅圖', 'use', { value: 'pie', small: true }), ui.button('甘特圖', 'use', { value: 'gantt', small: true }), ui.button('時間軸', 'use', { value: 'timeline', small: true }), ui.space(), ui.button('好了', 'edit', { small: true, icon: 'check' })], { wrap: true })]) : ui.row([ui.space(), ui.button('改內容', 'edit', { small: true, icon: 'pencil', kind: 'plain' })]))]);
  },
  on: { edit(me) { me.state.edit = !me.state.edit; }, code: (me, code) => me.update({ code }, { text: code }), use: (me, k) => me.update({ code: SAMPLES[k] }, { text: SAMPLES[k] }) }
});
