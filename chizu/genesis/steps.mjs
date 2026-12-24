// 步驟目錄：事件發生後可以做的事。只有資料與「這一步在做什麼」的一句話，真正執行在 runtime.mjs。
//   欄位型別除了 catalog.mjs 那些，還有 cond 條件、steps 步驟、values 每個欄位的值、filter、sort、var 變數、rules 檢查、params 帶過去的值、cases 分岔、as 結果的名字
import { list } from './spec.mjs';

const all = new Map();
const F = (id, label, type = 'text', more) => ({ id, label, type, ...more });
const pick = (id, label, options, def, more) => F(id, label, 'select', { options: options.map(([v, l]) => ({ v, label: l })), default: def, ...more });
const AS = F('as', '結果叫什麼', 'as', { hint: '後面的步驟用 {{名字}} 拿' }), TABLE = F('table', '哪張表', 'table', { required: true }), MOCK = F('mock', '測試時當作收到', 'json', { adv: true });
const S = (group, id, name, icon, fields, say, more) => all.set(id, { id, name, icon, group, fields, say, ...more });
export const STEP_GROUPS = [['data', '資料'], ['screen', '畫面'], ['logic', '判斷與流程'], ['out', '外面的世界']];
const short = (v, n = 18) => { const s = typeof v === 'string' ? v : v === undefined || v === null ? '' : JSON.stringify(v); return s.length > n ? s.slice(0, n) + '…' : s; };
const q = (v) => `「${short(v) || '還沒選'}」`;

S('data', 'create', '新增資料', 'plus', [TABLE, F('values', '每一欄放什麼', 'values'), AS], (s, n) => `在${n.table(s.table)}新增一筆`);
S('data', 'update', '修改資料', 'pencil', [TABLE, F('id', '哪一筆', 'text', { placeholder: '{{item.id}}', hint: '不填就是現在這一筆' }), F('values', '改成什麼', 'values')], (s, n) => `修改${n.table(s.table)}的${Object.keys(s.values || {}).map((f) => n.field(s.table, f)).join('、') || '資料'}`);
S('data', 'delete', '刪除資料', 'trash-2', [TABLE, F('id', '哪一筆', 'text', { placeholder: '{{item.id}}', hint: '不填就是現在這一筆' }), F('confirm', '先問一聲', 'text', { placeholder: '要刪除嗎？' })], (s, n) => `刪除${n.table(s.table)}的一筆${s.confirm ? '（先問）' : ''}`);
S('data', 'query', '查資料', 'search', [TABLE, F('filter', '條件', 'filter'), F('search', '搜尋字'), F('sort', '排序', 'sort'), F('limit', '最多幾筆', 'number'), { ...AS, required: true }], (s, n) => `查${n.table(s.table)}，存成 ${s.as || '…'}`);
S('data', 'set', '設定變數', 'variable', [F('var', '哪個變數', 'var', { required: true }), F('value', '設成')], (s) => `${s.var || '變數'} 設成${q(s.value === '' ? '空的' : s.value)}`);
S('data', 'add', '變數加減', 'diff', [F('var', '哪個變數', 'var', { required: true }), F('by', '加多少', 'text', { default: '1', hint: '減就寫負的' })], (s) => `${s.var || '變數'} 加 ${s.by ?? 1}`);
S('data', 'toggle', '切換開關', 'toggle-right', [F('var', '哪個變數', 'var', { required: true })], (s) => `切換 ${s.var || '變數'}`);
S('data', 'calc', '算一個值', 'calculator', [F('value', '算式', 'text', { placeholder: '{{vars.n * 2}}', required: true }), { ...AS, required: true }], (s) => `算 ${short(s.value)}，存成 ${s.as || '…'}`);
S('data', 'digest', '挑重點', 'list-collapse', [F('text', '哪一段文字', 'longtext'), F('note', '或哪一則筆記', 'text', { placeholder: '{{item.id}}', hint: '放筆記的編號，會讀整則內容' }), { ...AS, required: true }], (s) => `挑出重點、待辦和問題，存成 ${s.as || '…'}`);
S('data', 'clear', '清空表單', 'eraser', [], () => '清空表單');

S('screen', 'go', '換頁', 'arrow-right', [F('page', '哪一頁', 'page', { required: true }), F('params', '帶過去的值', 'params')], (s, n) => `到${n.page(s.page)}`);
S('screen', 'back', '回上一頁', 'arrow-left', [], () => '回上一頁');
S('screen', 'open', '打開對話框', 'app-window', [F('dialog', '哪一個', 'dialog', { required: true }), F('params', '帶過去的值', 'params')], (s, n) => `打開${n.dialog(s.dialog)}`);
S('screen', 'close', '關掉對話框', 'x', [], () => '關掉對話框');
S('screen', 'notify', '顯示通知', 'bell', [F('text', '內容', 'text', { required: true }), pick('tone', '語氣', [['', '一般'], ['ok', '成功'], ['bad', '出錯']], ''), F('push', '也送到系統通知', 'toggle', { hint: '第一次會問你' })], (s) => `顯示${q(s.text)}`);
S('screen', 'url', '打開網址', 'external-link', [F('url', '網址', 'text', { required: true, placeholder: 'https://' })], (s) => `打開 ${short(s.url)}`);
S('screen', 'top', '捲到最上面', 'arrow-up', [], () => '捲到最上面');

S('logic', 'if', '如果', 'split', [F('if', '條件', 'cond', { required: true }), F('then', '成立就', 'steps'), F('else', '不成立就', 'steps')], (s) => `如果 ${sayCond(s.if)}`);
S('logic', 'switch', '看情況', 'git-branch', [F('value', '看哪個值', 'text', { required: true }), F('cases', '情況', 'cases'), F('else', '都不是', 'steps')], (s) => `看 ${short(s.value)} 是什麼`);
S('logic', 'each', '每一筆都做', 'repeat', [F('list', '哪一份清單', 'text', { required: true, placeholder: '{{movies.rows}}' }), F('as', '每一筆叫什麼', 'as', { default: 'row' }), F('steps', '做什麼', 'steps'), F('max', '最多幾次', 'number', { default: 200, adv: true })], (s) => `${short(s.list)} 每一筆都做`);
S('logic', 'repeat', '重複', 'refresh-cw', [F('times', '幾次', 'text', { placeholder: '5' }), F('while', '或：只要成立就繼續', 'cond'), F('steps', '做什麼', 'steps'), F('max', '最多幾次', 'number', { default: 200, adv: true })], (s) => (s.while ? `只要 ${sayCond(s.while)} 就重複` : `重複 ${s.times || 1} 次`));
S('logic', 'check', '檢查', 'shield-check', [F('rules', '要符合', 'rules', { required: true })], (s) => `檢查 ${list(s.rules).length} 件事，不對就停下來`);
S('logic', 'confirm', '問一聲', 'circle-help', [F('title', '問什麼', 'text', { required: true }), F('text', '說明'), F('ok', '確定按鈕', 'text', { default: '確定' }), F('danger', '這件事收不回來', 'toggle'), F('else', '按取消就', 'steps', { adv: true })], (s) => `問${q(s.title)}`);
S('logic', 'ask', '請人填一個值', 'message-square-more', [F('title', '問什麼', 'text', { required: true }), F('placeholder', '提示文字'), F('value', '原本的值'), { ...AS, required: true }], (s) => `問${q(s.title)}，存成 ${s.as || '…'}`);
S('logic', 'run', '執行動作', 'play', [F('action', '哪個動作', 'action', { required: true }), F('args', '帶進去的值', 'params')], (s, n) => `執行${n.action(s.action)}`);
S('logic', 'try', '出錯時接住', 'life-buoy', [F('steps', '做什麼', 'steps'), F('catch', '出錯時', 'steps', { hint: '{{error.message}} 是原因' })], () => '試試看，出錯就換一條路');
S('logic', 'wait', '等一下', 'hourglass', [F('seconds', '幾秒', 'number', { default: 1 })], (s) => `等 ${s.seconds ?? 1} 秒`);
S('logic', 'stop', '停在這裡', 'octagon-x', [], () => '停在這裡');
S('logic', 'fail', '當作出錯', 'circle-alert', [F('message', '原因', 'text', { required: true })], (s) => `停下來並說${q(s.message)}`);
S('logic', 'log', '記到除錯', 'bug', [F('text', '內容', 'text', { required: true })], (s) => `記下 ${short(s.text)}`);

S('out', 'http', '連到網址', 'globe', [F('url', '網址', 'text', { required: true, placeholder: 'https://api.example.com/…' }), pick('method', '方法', [['GET', 'GET 讀'], ['POST', 'POST 送出'], ['PUT', 'PUT 更新'], ['PATCH', 'PATCH 改一部分'], ['DELETE', 'DELETE 刪除']], 'GET'), F('query', '網址參數', 'params'), F('headers', '標頭', 'params', { adv: true, hint: '不要把金鑰寫在這裡，要登入的服務先到「連接」接好' }), F('body', '送出的內容', 'json', { adv: true }), F('connection', '用哪個連接', 'connection', { adv: true }), pick('as_type', '收到的是', [['json', 'JSON'], ['text', '文字']], 'json', { adv: true }), AS, MOCK], (s) => `${s.method || 'GET'} ${short(String(s.url || '').replace(/^https?:\/\//, ''), 26)}`, { need: 'net' });
S('out', 'ai', '請芝芝想', 'sparkles', [F('prompt', '要它做什麼', 'longtext', { required: true }), F('json', '要它回傳的格式', 'json', { adv: true, hint: '例如 { "類別": "" }，不填就是文字' }), { ...AS, required: true }, MOCK], (s) => `請芝芝${short(s.prompt, 22)}`, { need: 'ai' });
S('out', 'flow', '執行流程', 'workflow', [F('flow', '哪一條流程', 'flow', { required: true }), F('data', '帶過去的值', 'params'), F('as', '結果叫什麼', 'as')], () => '執行一條流程', { need: 'flow' });
S('out', 'file', '檔案', 'file-up', [pick('op', '做什麼', [['pick', '請人選檔案'], ['text', '選檔案並讀出文字'], ['save', '存成檔案'], ['export', '匯出一張表'], ['import', '匯入到一張表']], 'pick'), F('table', '哪張表', 'table', { when: { op: ['export', 'import'] } }), F('name', '檔名', 'text', { when: { op: ['save', 'export'] } }), F('content', '內容', 'longtext', { when: { op: ['save'] } }), F('accept', '收哪些檔案', 'text', { when: { op: ['pick', 'text'] }, placeholder: 'image/*' }), pick('format', '格式', [['csv', 'CSV'], ['xlsx', 'Excel'], ['json', 'JSON'], ['md', 'Markdown']], 'csv', { when: { op: ['export'] } }), { ...AS, when: { op: ['pick', 'text'] } }], (s) => ({ pick: '請人選檔案', text: '讀一個檔案的文字', save: `存成 ${short(s.name) || '檔案'}`, export: '匯出一張表', import: '匯入到一張表' })[s.op || 'pick']);
S('out', 'copy', '複製文字', 'copy', [F('text', '內容', 'text', { required: true })], (s) => `複製 ${short(s.text)}`);
S('out', 'share', '分享', 'share-2', [F('text', '內容', 'text', { required: true }), F('url', '網址')], (s) => `分享 ${short(s.text)}`);
S('out', 'speak', '念出來', 'volume-2', [F('text', '內容', 'text', { required: true })], (s) => `念出 ${short(s.text)}`);
S('out', 'sound', '播提示音', 'music-2', [pick('name', '哪一種', [['done', '完成'], ['tap', '輕點'], ['bell', '鈴聲']], 'done')], () => '播一聲提示音');
S('out', 'code', '跑一段程式', 'code-xml', [F('code', '程式', 'code', { required: true, hint: 'input 是帶進去的值，最後 return 結果' }), F('input', '帶進去的值', 'params'), AS], (s) => `跑一段程式${s.as ? `，存成 ${s.as}` : ''}`);

export const steps = () => [...all.values()];
export const stepOf = (id) => all.get(id) || null;
export const makeStep = (id) => ({ do: id, ...Object.fromEntries((all.get(id)?.fields || []).filter((f) => f.default !== undefined).map((f) => [f.id, f.default])) });
export const STEP_ALIAS = { navigate: 'go', goto: 'go', page: 'go', openpage: 'go', goback: 'back', opendialog: 'open', opendrawer: 'open', dialog: 'open', modal: 'open', closedialog: 'close', dismiss: 'close', toast: 'notify', message: 'notify', alert: 'notify', notification: 'notify', link: 'url', openurl: 'url', insert: 'create', addrecord: 'create', createrecord: 'create', save: 'create', edit: 'update', updaterecord: 'update', remove: 'delete', deleterecord: 'delete', find: 'query', fetchrecords: 'query', select: 'query', setvar: 'set', setvariable: 'set', assign: 'set', increment: 'add', calculate: 'calc', compute: 'calc', formula: 'calc', reset: 'clear', clearform: 'clear', condition: 'if', case: 'switch', foreach: 'each', loop: 'repeat', while: 'repeat', validate: 'check', call: 'run', action: 'run', delay: 'wait', sleep: 'wait', exit: 'stop', return: 'stop', throw: 'fail', request: 'http', fetch: 'http', api: 'http', askai: 'ai', llm: 'ai', generate: 'ai', runflow: 'flow', upload: 'file', download: 'file', clipboard: 'copy', script: 'code', js: 'code', javascript: 'code', prompt: 'ask', trycatch: 'try', debug: 'log', print: 'log' };

const OPS = { eq: '是', ne: '不是', gt: '大於', gte: '至少', lt: '小於', lte: '最多', has: '包含', lacks: '不包含', empty: '是空的', filled: '有內容', before: '早於', after: '晚於', matches: '符合' };
/** 條件變成一句話 */
export function sayCond(c) {
  if (!c) return '（還沒設條件）'; if (typeof c === 'string') return short(c.replace(/^\{\{\s*|\s*\}\}$/g, ''), 30); if (typeof c === 'boolean') return c ? '一定' : '永遠不會';
  const rules = Array.isArray(c) ? c : c.rules || []; return rules.map((r) => (r.rules ? `（${sayCond(r)}）` : `${short(String(r.left ?? '').replace(/\{\{\s*|\s*\}\}/g, ''))} ${OPS[r.op] || r.op}${['empty', 'filled'].includes(r.op) ? '' : ' ' + (short(r.right) || '空的')}`)).join(c.op === 'or' ? ' 或 ' : ' 而且 ') || '（還沒設條件）';
}
/** 式子換成看得懂的名字：{{vars.n}} → 幾本　{{books.rows}} → 書　item.state → 狀態。算式太複雜的照原樣 */
function plainly(text, spec) {
  const vars = spec?.vars || [], tables = spec?.tables || [], field = (id) => tables.flatMap((t) => t.fields || []).find((f) => f.id === id)?.name || (id === 'title' ? '名稱' : id);
  const say = (root, key) => (root === 'vars' ? vars.find((v) => v.id === key)?.name || key : ['item', 'record', 'row', 'form'].includes(root) ? (key ? field(key) : '這一筆') : null), whole = (e) => { const m = e.trim().match(/^([\w-]+)(?:\.([\w-]+))?$/); if (!m) return null; const t = tables.find((x) => x.id === m[1]); return t ? (m[2] === 'count' ? `${t.name}的筆數` : t.name) : say(m[1], m[2]); };
  return text.replace(/\{\{([^{}]+)\}\}/g, (m, e) => whole(e.split('|')[0]) ?? m).replace(/\b(vars|item|record|form)\.([\w-]+)/g, (m, root, key) => say(root, key) ?? m);
}
/** 一步變成一句話：describeStep(步驟, 規格) */
export function describeStep(step, spec) {
  const name = (l, id, key = 'name') => `「${short((l || []).find((x) => x.id === id)?.[key] || id) || '還沒選'}」`, tables = spec?.tables || [];
  const names = { table: (id) => name(tables, id), field: (t, id) => tables.find((x) => x.id === t)?.fields?.find((f) => f.id === id)?.name || (id === 'title' ? tables.find((x) => x.id === t)?.titleName || '名稱' : id), page: (id) => name(spec?.pages, id, 'title'), dialog: (id) => name(spec?.dialogs, id, 'title'), action: (id) => name(spec?.actions, id) };
  const d = all.get(step?.do); if (!d) return `不認得的步驟「${step?.do ?? ''}」`; const s = step.var ? { ...step, var: spec?.vars?.find((v) => v.id === step.var)?.name || step.var } : step; return plainly((step.do !== 'if' && step.if ? `如果 ${sayCond(step.if)}，` : '') + d.say(s, names), spec);
}
