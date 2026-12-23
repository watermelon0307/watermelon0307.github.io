// 工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。

const str = (description) => ({ type: 'string', description });

export const tools = [{ name: 'add_word', title: '加單字', icon: 'book-a', perm: 'create', desc: '把單字加進詞庫，可以一次很多個；card 為 true 就同時變成卡片。', params: { type: 'object', properties: { words: { type: 'array', items: { type: 'object', properties: { word: str('單字'), meaning: str('意思'), reading: str('讀音：假名、注音、音標'), pos: str('詞性'), lang: str('語言代碼：ja en ko zh fr de es it pt ru vi id th'), example: str('例句'), translation: str('例句的翻譯') }, required: ['word'] } }, card: { type: 'boolean', description: '同時放進複習' } }, required: ['words'] },
  bulk: (a) => a.words?.length || 0, brief: (a) => `加 ${a.words?.length || 0} 個單字`, inbox: { label: '加進詞庫', icon: 'book-a', verb: '加成單字', match: (it, text) => /^[^\n]{1,40}$/.test(text.trim()) && /[=＝]/.test(text) }, match: async (t) => (await import('./tools.mjs')).match(t), run: async (a) => (await import('./tools.mjs')).run(a) }];
