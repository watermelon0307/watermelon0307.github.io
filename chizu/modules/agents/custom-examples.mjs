// 自訂節點的範例和「能用的寫法」。每一個範例都是跑得動的，拿來改就好。
const F = (id, label, type, more) => ({ id, label, type, ...more }), O = (id, name, type) => ({ id, name, type });
export const EXAMPLES = [
  { title: '算閱讀時間', desc: '依字數估計要讀幾分鐘', icon: 'book-open', group: 'data', fields: [F('text', '文字', 'longtext', { required: true }), F('speed', '每分鐘讀幾個字', 'number', { default: 400 })], outputs: [O('minutes', '分鐘', 'number'), O('chars', '字數', 'number')], perm: [],
    code: `// 空白不算字數
const text = String(input.text || '').replace(/\\s+/g, '');
const speed = Number(input.speed) || 400;

console.log('總共', text.length, '字');

return {
  minutes: Math.max(1, Math.round(text.length / speed)),
  chars: text.length
};
` },
  { title: '挑出電話和信箱', desc: '從一段文字裡找聯絡方式，去掉重複', icon: 'contact', group: 'data', fields: [F('text', '文字', 'longtext', { required: true })], outputs: [O('phones', '電話', 'list'), O('emails', '電子郵件', 'list')], perm: [],
    code: `const text = String(input.text || '');
const unique = (list) => [...new Set(list || [])];

// 台灣的手機和市話，中間有沒有橫線都認得
const phones = text.match(/0\\d{1,3}[-\\s]?\\d{3,4}[-\\s]?\\d{3,4}/g);
const emails = text.match(/[\\w.+-]+@[\\w-]+(\\.[\\w-]+)+/g);

return { phones: unique(phones), emails: unique(emails) };
` },
  { title: '排成表格', desc: '把一串資料變成 Markdown 表格', icon: 'table', group: 'data', fields: [F('rows', '資料', 'list', { required: true, hint: '前一步交出的清單' }), F('columns', '要哪幾欄', 'tags', { hint: '不填就全部' })], outputs: [O('table', '表格', 'longtext'), O('count', '幾列', 'number')], perm: [],
    code: `const rows = (input.rows || []).map((r) => (typeof r === 'object' && r ? r : { 內容: r }));
if (!rows.length) return { table: '', count: 0 };

const columns = input.columns?.length ? input.columns : Object.keys(rows[0]);
const cell = (v) => String(v ?? '').replace(/\\|/g, '／').replace(/\\n/g, ' ');

const lines = [
  '| ' + columns.join(' | ') + ' |',
  '| ' + columns.map(() => '---').join(' | ') + ' |',
  ...rows.map((r) => '| ' + columns.map((c) => cell(r[c])).join(' | ') + ' |')
];

return { table: lines.join('\\n'), count: rows.length };
` },
  { title: '看 GitHub 最新版本', desc: '查一個專案最近發布了什麼', icon: 'git-branch', group: 'data', fields: [F('repo', '專案', 'text', { required: true, hint: '擁有者/名稱，例如 preactjs/preact' })], outputs: [O('version', '版本', 'text'), O('notes', '更新內容', 'longtext'), O('url', '網址', 'text')], perm: ['network.request:api.github.com'],
    code: `const repo = String(input.repo || '').trim();
if (!/^[\\w.-]+\\/[\\w.-]+$/.test(repo)) throw new Error('專案要寫成「擁有者/名稱」');

const r = await api.fetch('https://api.github.com/repos/' + repo + '/releases/latest');
if (r.status === 404) throw new Error('找不到這個專案，或它還沒有發布過版本');

return { version: r.data.tag_name, notes: r.data.body || '', url: r.data.html_url };
` },
  { title: '換個語氣', desc: '請模型把一段話改成指定的語氣', icon: 'wand-sparkles', group: 'action', fields: [F('text', '原本的話', 'longtext', { required: true }), F('tone', '語氣', 'select', { default: '客氣', options: ['客氣', '輕鬆', '正式', '簡短'].map((v) => ({ v, label: v })) })], outputs: [O('text', '改好的話', 'longtext')], perm: ['ai.generate'],
    code: `const text = String(input.text || '').trim();
if (!text) throw new Error('沒有要改的內容');

const answer = await api.ai(
  '把下面這段話改成「' + input.tone + '」的語氣，意思不要變，只輸出改好的文字：\\n\\n' + text
);

return { text: String(answer).trim() };
` }
];
export const HELP = [
  { title: '拿資料、交出結果', items: [['input.text', '使用者在「文字」那一格填的內容'], ['return { result: 1 };', '交出結果，代號要和「交出什麼」一樣'], ["throw new Error('沒有找到資料');", '停下來，這句話會顯示在執行紀錄']] },
  { title: '看過程', items: [["console.log('目前', input);", '寫進執行紀錄，試跑時也看得到']] },
  { title: '要先打開才能用', items: [["const r = await api.fetch('https://api.example.com/data');", '連網站，回傳 { status, data, text }'], ["await api.fetch(url, { method: 'POST', headers: { Authorization: 'Bearer {{secret:名稱}}' }, json: { a: 1 } });", '送資料；金鑰寫名稱就好，內容不會出現在程式裡'], ["const answer = await api.ai('用一句話總結：' + input.text);", '請模型寫字'], ["await api.tool('create_task', { title: '買牛奶' });", '用芝芝的功能，照你的權限設定先問']] },
  { title: '常用的寫法', items: [["input.list.filter((x) => x.done);", '只留下符合的'], ["[...new Set(input.list)];", '去掉重複'], ["new Date().toISOString().slice(0, 10);", '今天的日期'], ["JSON.parse(input.text);", '文字變成資料']] }
];
