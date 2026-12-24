// 工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。

const DAY = (title) => ({ type: 'string', format: 'date', title, description: 'YYYY-MM-DD' }), P = (name) => (args) => import('./tools.mjs').then((m) => m.preview[name](args));
const T = (name) => (args, ctx) => import('./tools.mjs').then((m) => m.run[name](args, ctx)), M = (name) => (text, ctx) => import('./tools.mjs').then((m) => m.match[name](text, ctx));

export const tools = [
  { name: 'start_recording', title: '打開錄音筆', perm: 'read', icon: 'mic', keywords: '錄音 錄下來 會議錄音', desc: '打開錄音筆，準備好錄音。不會自己開始錄：一定要使用者按下錄音鍵。使用者說有其他人在場時 others 填 true。', params: { type: 'object', properties: { others: { type: 'boolean', title: '有其他人在場' } } }, brief: () => '打開錄音筆，等你按下去', match: M('start_recording'), run: T('start_recording') },
  { name: 'list_recordings', title: '找錄音', perm: 'read', icon: 'audio-lines', keywords: '錄音 列出 找', desc: '列出錄音，新的在前。query 會找名稱、標記和逐字稿；from、to 是哪幾天錄的。', params: { type: 'object', properties: { query: { type: 'string', title: '找什麼' }, from: DAY('從哪一天'), to: DAY('到哪一天'), limit: { type: 'integer', title: '最多幾段', minimum: 1, maximum: 50 } } }, brief: (a) => `找錄音${a.query ? `「${a.query}」` : ''}`, match: M('list_recordings'), run: T('list_recordings') },
  { name: 'recording_to_note', title: '錄音變成筆記', perm: 'create', icon: 'notebook-pen', keywords: '錄音 筆記 逐字稿 整理 心智圖', desc: '把一段錄音變成筆記，裡面有聲音、重點、標記和逐字稿；as 給 mindmap 就變成心智圖（要先有文字）。不給 id 就用最新的一段。', params: { type: 'object', properties: { id: { type: 'string', title: '錄音編號' }, as: { type: 'string', enum: ['note', 'mindmap'], title: '變成哪一種' } } }, brief: (a) => `把錄音變成${a.as === 'mindmap' ? '心智圖' : '筆記'}`, match: M('recording_to_note'), run: T('recording_to_note') },
  { name: 'join_recordings', title: '錄音接成一段', perm: 'create', always: true, icon: 'merge', keywords: '錄音 合併 接起來', desc: '把兩段以上的錄音照錄的先後接成一段新的，標記和逐字稿一起接上；原本的不動。', params: { type: 'object', required: ['ids'], properties: { ids: { type: 'array', items: { type: 'string' }, title: '哪幾段（編號）' }, title: { type: 'string', title: '新的名稱' } } }, dry: (a) => new Set(a.ids || []).size < 2, brief: (a) => `把 ${a.ids?.length || 0} 段錄音接成一段`, preview: P('join_recordings'), match: M('join_recordings'), run: T('join_recordings') }
];
