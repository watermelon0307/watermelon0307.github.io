// 模板工坊：每一份都填得起來而且有內容、變數與重複、把筆記存成模板。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TEMPLATES, GROUPS } from '../../chizu/modules/notes/templates/list.mjs';
import { fillTemplate, varsFor, templateFrom, sayDate, fillBlocks } from '../../chizu/modules/notes/templates/fill.mjs';
import { loadGroup, templateOf } from '../../chizu/modules/notes/templates/index.mjs';
import { nearest } from '../../chizu/modules/notes/templates/make.mjs';
import { TYPES } from '../../chizu/modules/notes/data.mjs';
import { mdToBlocks } from '../../chizu/fmt/md.mjs';
import { blocksToText } from '../../chizu/fmt/blocks.mjs';
test.after(() => setTimeout(() => process.exit(process.exitCode || 0), 50));
const now = '2026-12-24T09:00:00+08:00', fill = (body, values = {}, vars = '') => fillTemplate({ body, vars }, values, { now }), loadAll = async () => Object.assign({}, ...(await Promise.all(GROUPS.map((g) => loadGroup(g.id)))));

test('一百份以上，編號不重複，每一份都不靠填空就能用，沒有漏掉的大括號', async () => {
  const all = await loadAll();
  assert.ok(TEMPLATES.length >= 100, String(TEMPLATES.length)); assert.equal(new Set(TEMPLATES.map((t) => t.id)).size, TEMPLATES.length); assert.equal(new Set(TEMPLATES.map((t) => t.title)).size, TEMPLATES.length); const kinds = new Set(TYPES.map((t) => t.id));
  for (const t of TEMPLATES) { const n = fillTemplate({ ...t, body: all[t.id] }, {}, { now }), s = [n.title, ...n.blocks.map((b) => [b.content, b.title, b.caption, JSON.stringify(b.rows || '')].filter(Boolean).join(' '))].join('\n'); assert.ok(kinds.has(n.type || 'block_document'), t.id + ' 類型 ' + n.type); assert.ok(n.title.trim(), t.id + ' 沒有標題'); assert.ok(n.blocks.length >= 4 || blocksToText(n.blocks).length > 60 || n.blocks.some((b) => b.rows?.length >= 4), `${t.title} 太空了`); assert.ok(!/\{\{|\}\}|undefined|NaN/.test(s), `${t.title} 有沒填好的地方：${/.{12}(\{\{|\}\}|undefined|NaN).{12}/.exec(s)?.[0]}`); }
});
test('兩份模板的骨架不會長得一樣', async () => { const all = await loadAll(), seen = new Map(); for (const t of TEMPLATES) { const k = fillTemplate({ ...t, body: all[t.id] }, {}, { now }).blocks.map((b) => b.type + ':' + (b.content || JSON.stringify(b.rows || ''))).join('|'); assert.ok(!seen.has(k), `${t.title} 和 ${seen.get(k)} 一樣`); seen.set(k, t.title); } });
test('變數：日期的各種樣子、往後幾天、沒填的用後面那段字、選項才出現的段落', () => {
  assert.equal(sayDate('2026-12-24', 'long'), '2026年12月24日・星期四'); const n = fill('# {{topic||還沒取名}}\n\n{{date+7}}、{{date|weekday}}\n\n{{?level=困難}}\n\n先拆小。\n\n{{/?}}\n\n{{start+90m}}', { level: '困難', start: '23:00' }, 'topic:主題 date level:難度=簡單/困難 start');
  assert.equal(n.title, '還沒取名'); const t = blocksToText(n.blocks); assert.match(t, /2026-12-31、星期四/); assert.match(t, /先拆小/); assert.match(t, /00:30/); assert.ok(!/先拆小/.test(blocksToText(fill('{{?level=困難}}\n\n先拆小。\n\n{{/?}}\n\n尾巴', { level: '簡單' }).blocks)));
});
test('數字與清單會重複那一段', () => { const t = blocksToText(fill('{{#days}}\n\n## 第 {{n}} 天 {{day|short}}\n\n{{/days}}\n\n{{#people}}\n\n- {{item}}\n\n{{/people}}', { days: 3, people: '小安、阿哲', date: '2026-12-30' }, 'date days:天數# people:誰*').blocks); assert.match(t, /第 1 天 12\/30[\s\S]*第 3 天 1\/1/); assert.match(t, /小安[\s\S]*阿哲/); });
test('自己寫的中文變數會變成要填的欄位', () => { assert.deepEqual(varsFor('{{客戶}} {{日期}}').map((v) => v.id).sort(), ['date', '客戶'].sort()); assert.equal(blocksToText(fillBlocks(mdToBlocks('給 {{客戶}} 的報價').blocks, { 客戶: '小安' })).trim(), '給 小安 的報價'); });
test('把筆記存成模板：今天的日期變成變數，勾選與待辦連結拿掉；選只留架構就沒有內文', () => {
  const src = { title: '2026-12-24 站立會議', type: 'meeting', tags: ['會議'], blocks: [...mdToBlocks('## 決定\n\n先做首頁。\n\n- [x] 交初稿').blocks].map((b) => (b.type === 'checkbox' ? { ...b, taskId: 'task_1', due: '2026-12-30' } : b)) };
  const t = templateFrom(src, { today: '2026-12-24' }), s = JSON.stringify(t); assert.match(s, /\{\{date/); assert.ok(!/task_1|"checked":true/.test(s)); assert.match(s, /先做首頁/); assert.ok(!/先做首頁/.test(JSON.stringify(templateFrom(src, { clear: true, today: '2026-12-24' }))));
});
test('用一句話找最接近的、用名稱叫得到', async () => { const t = nearest('我要準備面試')[0]; assert.match(t.title + t.desc, /面試/); assert.equal((await templateOf('康乃爾筆記'))?.id, TEMPLATES.find((x) => x.title.includes('康乃爾')).id); assert.equal(await templateOf('根本沒有這份模板啦'), null); });

test('規格寫的名字和常見的別名都叫得到對的那一份', async () => {
  await (await import('../../chizu/core/find.mjs')).warmFind(); const { templateOf } = await import('../../chizu/modules/notes/templates/index.mjs'), { nearest } = await import('../../chizu/modules/notes/templates/make.mjs');
  const want = { 每日筆記: 'daily', 生活日記: 'diary', 課堂筆記: 'lesson', 讀書心得: 'book', 會議紀錄: 'meeting', 靈感收集: 'idea', 遊戲策劃: 'gdd', 'OC 人設': 'oc', 動畫分鏡: 'storyboard', 開發日誌: 'devlog', 專案需求: 'prd', 康乃爾筆記法: 'cornell', 卡片盒筆記法: 'zettel', PARA: 'para', GTD: 'gtd', '5W1H': 'w5h1', OKR: 'okr', SWOT: 'swot', 學習錯題: 'mistake', 閱讀摘錄: 'quotes', 原創角色設定: 'oc', 劇本創作: 'script', 遊戲開發文件: 'gdd', 学习错题: 'mistake', 日記: 'diary' };
  for (const [name, id] of Object.entries(want)) assert.equal((await templateOf(name))?.id, id, name); assert.equal(nearest('幫我做一份遊戲策劃案')[0]?.id, 'gdd');
});
