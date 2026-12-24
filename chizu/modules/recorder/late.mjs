// 工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。

const T = (name) => (args) => import('./tools.mjs').then((m) => m.run[name](args)), M = (name) => (text, ctx) => import('./tools.mjs').then((m) => m.match[name](text, ctx));

export const tools = [
  { name: 'start_recording', title: '打開錄音筆', perm: 'read', icon: 'mic', keywords: '錄音 錄下來 會議錄音', desc: '打開錄音筆，準備好錄音。不會自己開始錄：一定要使用者按下錄音鍵。使用者說有其他人在場時 others 填 true。', params: { type: 'object', properties: { others: { type: 'boolean', title: '有其他人在場' } } }, brief: () => '打開錄音筆，等你按下去', match: M('start_recording'), run: T('start_recording') },
  { name: 'list_recordings', title: '找錄音', perm: 'read', icon: 'audio-lines', keywords: '錄音 列出 找', desc: '列出錄音，新的在前。query 會找名稱、標記和逐字稿。', params: { type: 'object', properties: { query: { type: 'string', title: '找什麼' }, limit: { type: 'integer', title: '最多幾段', minimum: 1, maximum: 50 } } }, brief: (a) => `找錄音${a.query ? `「${a.query}」` : ''}`, match: M('list_recordings'), run: T('list_recordings') },
  { name: 'recording_to_note', title: '錄音變成筆記', perm: 'create', icon: 'notebook-pen', keywords: '錄音 筆記 逐字稿 整理 心智圖', desc: '把一段錄音變成筆記，裡面有聲音、重點、標記和逐字稿；as 給 mindmap 就變成心智圖（要先有文字）。不給 id 就用最新的一段。', params: { type: 'object', properties: { id: { type: 'string', title: '錄音編號' }, as: { type: 'string', enum: ['note', 'mindmap'], title: '變成哪一種' } } }, brief: (a) => `把錄音變成${a.as === 'mindmap' ? '心智圖' : '筆記'}`, match: M('recording_to_note'), run: T('recording_to_note') }
];
