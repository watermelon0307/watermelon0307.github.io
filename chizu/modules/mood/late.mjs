// 工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。

export const tools = [{ name: 'log_mood', title: '記一次心情', icon: 'smile', perm: 'create', keywords: '心情 情緒 今天很累 開心 難過', desc: '使用者要你記下心情時用。value：1 很低落、2 不太好、3 普通、4 不錯、5 很好；note 是他自己說的一句話，原樣保留。不要評論、不要分析、不要下診斷。',
  params: { type: 'object', required: ['value'], properties: { value: { type: 'integer', minimum: 1, maximum: 5 }, note: { type: 'string', description: '可省略' } } }, brief: () => '記一次心情',
  match: async (t) => (await import('./data.mjs')).matchMood(t), run: async (a) => (await import('./data.mjs')).fromTool(a) }];
