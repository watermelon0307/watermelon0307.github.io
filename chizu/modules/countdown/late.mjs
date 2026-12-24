// 工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。

const T = { type: 'string' };

export const tools = [
  { name: 'add_countdown', title: '加一個倒數', icon: 'hourglass', perm: 'create', keywords: '倒數 紀念日 生日 還有幾天', desc: '加一個倒數日或紀念日。until＝等某一天到來，since＝從某一天起過了幾天，yearly＝每年都過（生日、週年）。農曆生日請給 lunar，節日請給 festival。',
    params: { type: 'object', required: ['title'], properties: { title: { ...T, description: '名稱，例如「N3 考試」' }, date: { ...T, description: 'YYYY-MM-DD' }, mode: { ...T, enum: ['until', 'since', 'yearly'] }, lunar: { type: 'object', description: '農曆月日', properties: { month: { type: 'integer' }, day: { type: 'integer' } } }, festival: { ...T, description: '節日名稱，例如「中秋節」' }, remind: { type: 'array', items: { type: 'integer' }, description: '提前幾天提醒，0 是當天' }, replace: { type: 'boolean', description: '已經有同名的那一天、日子又不一樣時：true 改成新的日子，false 另外加一個' } } },
    brief: (a) => `加倒數：${a.title}`, match: async (t, c) => (await import('./tools.mjs')).matchAdd(t, c), run: async (a) => (await import('./tools.mjs')).add(a) },
  { name: 'days_until', title: '還有幾天', icon: 'calendar-days', perm: 'read', keywords: '還有幾天 過了幾天 距離', desc: '算離某一天（日期、節日或已經加過的倒數）還有幾天、或已經過了幾天。不給 what 就列出全部的倒數。',
    params: { type: 'object', properties: { what: { ...T, description: '日期 YYYY-MM-DD、節日名稱或倒數的名稱' } } }, match: async (t, c) => (await import('./tools.mjs')).matchDays(t, c), run: async (a) => (await import('./tools.mjs')).days(a) }
];
