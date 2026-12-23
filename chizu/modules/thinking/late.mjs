// 工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。

const T = { type: 'string' }, load = () => import('./ways.mjs');

export const tools = [{ name: 'start_thinking', title: '開始想一件事', icon: 'lightbulb', perm: 'create', keywords: '想一想 思考 五個為什麼 六頂帽子 反方 腦力激盪', desc: '使用者要自己把一件事想清楚時，幫他選一種問法並打開。way：why5 五個為什麼（找原因）、hats 六頂帽子（做決定）、first 第一性原理（打掉重想）、invert 反過來想（避開失敗）、ten 十年後看（放不下、猶豫）、against 跟反方說話（檢查想法）、free 自由發散（要很多點子）。問題由畫面一題一題問，不要替他回答。',
  params: { type: 'object', required: ['topic'], properties: { topic: { ...T, description: '要想的事，用使用者的話' }, way: { ...T, enum: ['why5', 'hats', 'first', 'invert', 'ten', 'against', 'free'] } } },
  brief: (a) => `開始想：${a.topic}`, match: async (t) => (await load()).match(t), run: async (a) => (await load()).fromTool(a) }];
