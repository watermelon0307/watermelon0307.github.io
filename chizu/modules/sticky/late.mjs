// 工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。

const load = () => import('./tools.mjs'), date = (d) => ({ type: 'string', description: d + '，YYYY-MM-DD' });
const tool = (name, title, desc, perm, properties, required, more) => ({ name, title, desc, perm, params: { type: 'object', required, properties }, run: async (a, ctx) => (await load())[name](a, ctx), ...more });

export const tools = [
  tool('create_sticky', '貼便利貼', '在便利貼牆上貼一張或好幾張便利貼。一件事一張，短短的；可以指定顏色、貼在哪個區域、哪面牆、日期', 'create', { text: { type: 'string', description: '一張的內容；第一行是重點' }, texts: { type: 'array', items: { type: 'string' }, description: '一次貼好幾張時用' }, color: { type: 'string', enum: ['黃', '粉', '紫', '綠', '藍', '棕', '灰'] }, wall: { type: 'string', description: '牆的名稱或 id，沒給就是現在打開的或第一面' }, zone: { type: 'string', description: '貼在哪個區域（區域名稱）' }, due: date('截止日'), start: date('開始日') }, [], {
    brief: (a) => (a.texts?.length > 1 ? `貼 ${a.texts.length} 張便利貼` : `貼一張：${String(a.text || a.texts?.[0] || '').slice(0, 24)}`), bulk: (a) => a.texts?.length || 1,
    match: (t) => { const m = /^(?:幫我)?(?:貼|寫|新增|加|記)(?:一)?張?(?:新的)?便利貼[：:，,\s]*(.+)$/.exec(t.trim()); return m ? { args: { text: m[1].trim() }, score: 0.92 } : null; }
  }),
  tool('organize_stickies', '整理便利貼', '把一面牆上的便利貼分堆排整齊：依日期、顏色、內容或負責人。只改位置和區域，不改內容。會先說要分成幾堆', 'update', { wall: { type: 'string', description: '牆的名稱或 id' }, by: { type: 'string', enum: ['date', 'color', 'content', 'person'], description: 'date 日期、color 顏色、content 內容、person 負責人' } }, [], { brief: (a) => `依${{ color: '顏色', content: '內容', person: '負責人' }[a.by] || '日期'}整理便利貼`, preview: async (a, ctx) => (await load()).organize_preview(a, ctx), match: (t) => (/整理.{0,6}(便利貼|便籤)|(便利貼|便籤).{0,8}(整理|分類|排整齊)/.test(t) ? { args: { by: /顏色|顔色/.test(t) ? 'color' : /內容|主題|分類/.test(t) ? 'content' : /誰|負責/.test(t) ? 'person' : 'date' }, score: 0.9 } : null) }),
  tool('sticky_to_task', '便利貼變待辦', '把一張或好幾張便利貼變成待辦，之後兩邊會一起更新。可以順便給期限；要排成日程就把 as 設成 event', 'create', { ids: { type: 'array', items: { type: 'string' } }, find: { type: 'string', description: '便利貼裡的字，沒有 id 時用' }, due: date('期限'), as: { type: 'string', enum: ['task', 'event'] } }, [], { brief: (a) => `把${a.find ? `「${a.find}」` : '便利貼'}變成${a.as === 'event' ? '日程' : '待辦'}`, bulk: (a) => a.ids?.length || 1 })
];
