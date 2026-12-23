// 工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。

const T = { type: 'string' }, load = () => import('./data.mjs');

export const tools = [
  { name: 'add_wish', title: '掛一個願望', icon: 'leaf', perm: 'create', keywords: '願望 想買 想去 想做 送禮 許願', desc: '加進願望樹。type：want 想要的東西、go 想去的地方、do 想做的事、be 想成為的樣子、gift 要送人的（person 寫送給誰）。貴的東西可以 wait: true，先放三十天再決定。',
    params: { type: 'object', required: ['title'], properties: { title: T, type: { ...T, enum: ['want', 'go', 'do', 'be', 'gift'] }, price: { type: 'number', description: '台幣' }, why: { ...T, description: '為什麼想要' }, url: T, person: { ...T, description: '送給誰' }, wait: { type: 'boolean' } } },
    brief: (a) => `掛上願望：${a.title}`, match: async (t) => (await load()).matchAdd(t), run: async (a) => (await load()).fromTool(a) },
  { name: 'save_for_wish', title: '為願望存錢', icon: 'piggy-bank', perm: 'update', keywords: '存錢 存了 願望', desc: '某個願望又存了多少錢。amount 可以是負的（拿出來用）。', params: { type: 'object', required: ['title', 'amount'], properties: { title: { ...T, description: '哪個願望' }, amount: { type: 'number' } } },
    preview: async (a) => (await load()).previewSave(a), match: async (t) => (await load()).matchSave(t), run: async (a) => (await load()).saveTool(a) }
];
