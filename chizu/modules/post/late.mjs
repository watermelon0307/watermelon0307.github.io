// 工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。

const T = { type: 'string' };

export const tools = [
  { name: 'write_letter', title: '寫信給未來', icon: 'mail-plus', perm: 'create', keywords: '寫信 未來 時間膠囊 寄給自己', desc: '寫一封到某天才打得開的信。預設先放成草稿讓使用者看過再寄；使用者明確說「直接寄」時 send 才給 true，寄出後內容會加密，到那天之前在芝芝裡拆不開。',
    params: { type: 'object', properties: { body: { ...T, description: '信的內容' }, date: { ...T, description: '哪一天送到，YYYY-MM-DD' }, to: { ...T, description: '收件人名字；寄給未來的自己就不用給' }, send: { type: 'boolean', description: '直接封起來寄出' } } },
    brief: (a) => `寫信給${a.to || '未來的自己'}${a.date ? `，${a.date} 送到` : ''}`, match: async (t, c) => (await import('./tools.mjs')).match(t, c), run: async (a) => (await import('./tools.mjs')).write(a) },
  { name: 'list_letters', title: '看看信箱', icon: 'mailbox', perm: 'read', keywords: '信箱 收到的信 在路上', desc: '信箱裡有哪些信：到了還沒拆的、在路上的（只有送達日期，內容讀不到）、拆開過的。', match: (t) => (/(信箱|郵局).{0,6}(有|什麼|幾封|信)|有(沒有)?(新的)?信(到|寄到)/.test(t) && !/郵件|mail/i.test(t) ? { args: {}, score: 0.7 } : null), run: async () => (await import('./tools.mjs')).list() }
];
