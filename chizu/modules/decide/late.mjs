// 工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。

const T = () => import('./tools.mjs'), S = { type: 'string' }, N = { type: 'number' };

export const tools = [
  { name: 'pick_random', title: '隨機抽', icon: 'shuffle', perm: 'read', keywords: '抽籤 轉盤 骰子 硬幣 隨機 選一個', desc: '公平地隨機抽：從選項裡抽一個或好幾個、排出隨機順序、擲骰子、丟硬幣、抽數字，或從使用者存好的清單（list）抽。不要自己編結果，一定要用這個工具。', params: { type: 'object', properties: { options: { type: 'array', items: S, title: '選項' }, count: { ...N, title: '抽幾個' }, list: { ...S, title: '存好的清單名稱' }, how: { ...S, enum: ['coin', 'dice'], title: '硬幣或骰子' }, sides: { ...N, title: '骰子幾面' }, from: { ...N, title: '數字從' }, to: { ...N, title: '數字到' }, weights: { type: 'array', items: N, title: '每個選項放幾份' } } }, match: async (t) => (await T()).matchPick(t), run: async (a) => (await T()).pick(a) },
  { name: 'start_decision', title: '開一間決策室', icon: 'scales', perm: 'create', keywords: '決定 選擇 比較 利弊 要不要', desc: '把一個需要認真想的決定整理成決策室：選項、在意的事與比重。分數由使用者自己打，不要替他打分或替他決定。', params: { type: 'object', required: ['question'], properties: { question: { ...S, title: '要決定什麼' }, options: { type: 'array', items: S, title: '選項' }, criteria: { type: 'array', items: { type: 'object', properties: { name: S, weight: { ...N, description: '1 到 5' } } }, title: '在意的事' }, by: { ...S, title: '什麼時候以前（YYYY-MM-DD）' }, note: { ...S, title: '背景' } } }, brief: (a) => `想清楚：${a.question}`, match: async (t) => (await T()).matchDecision(t), run: async (a) => (await T()).decision(a) }
];
