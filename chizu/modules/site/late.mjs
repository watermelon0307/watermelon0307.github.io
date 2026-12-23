// 工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。

const T = { type: 'string' };

export const tools = [{
  name: 'build_site', title: '做一個網站', icon: 'globe', perm: 'create', keywords: '網站 作品集 部落格 履歷 知識庫 發布', desc: '用筆記做出一個網站的草稿，不會公開。tag 把某個標籤的筆記都放進去；ids 指定筆記；design：wall 作品牆、cases 案例、magazine 雜誌、book 一本書、garden 知識庫、museum 展覽館、resume 履歷、card 名片。放上網路要由使用者自己按。',
  params: { type: 'object', properties: { title: T, tagline: { ...T, description: '一句介紹' }, design: { ...T, enum: ['wall', 'cases', 'magazine', 'book', 'garden', 'museum', 'resume', 'card'] }, tag: T, ids: { type: 'array', items: T } } },
  brief: (a) => `做一個網站${a.title ? `：${a.title}` : ''}`, match: async (t) => (await import('./tools.mjs')).match(t), run: async (a) => (await import('./tools.mjs')).build(a)
}];
