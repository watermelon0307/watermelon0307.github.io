import { defineModule } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';

const T = { type: 'string' };
export default defineModule({
  id: 'site', name: '個人網站', en: 'Site', icon: 'globe', tint: 'sea', group: 'tool', order: 14, base: import.meta.url, desc: '把筆記與作品變成一個網站', keywords: '作品集 部落格 發布 履歷 展覽館 知識庫 portfolio',
  // published：上次放上網路的時間、網址與檔案清單，下次更新才知道哪些舊檔要拿掉
  kinds: [{ kind: 'site', name: '網站', icon: 'globe', color: 'sea', route: (o) => '#/site/' + o.id, text: (o) => [o.tagline, o.about, ...(o.items || []).map((x) => x.title)].filter(Boolean).join('\n'), defaults: { items: [], links: [] } }],
  tools: [{
    name: 'build_site', title: '做一個網站', icon: 'globe', perm: 'create', keywords: '網站 作品集 部落格 履歷 知識庫 發布', desc: '用筆記做出一個網站的草稿，不會公開。tag 把某個標籤的筆記都放進去；ids 指定筆記；design：wall 作品牆、cases 案例、magazine 雜誌、book 一本書、garden 知識庫、museum 展覽館、resume 履歷、card 名片。放上網路要由使用者自己按。',
    params: { type: 'object', properties: { title: T, tagline: { ...T, description: '一句介紹' }, design: { ...T, enum: ['wall', 'cases', 'magazine', 'book', 'garden', 'museum', 'resume', 'card'] }, tag: T, ids: { type: 'array', items: T } } },
    brief: (a) => `做一個網站${a.title ? `：${a.title}` : ''}`, match: async (t) => (await import('./tools.mjs')).match(t), run: async (a) => (await import('./tools.mjs')).build(a)
  }],
  commands: [{ id: 'site.new', title: '做一個網站', icon: 'globe', keywords: '作品集 部落格 履歷 portfolio', run: () => go('#/site/new') }],
  samples({ create }) {
    const notes = store.all('note').filter((n) => n.sample && !n.secret).slice(0, 4);
    create('site', { title: '起司的筆記本', tagline: '想到的、學到的、還沒想完的', author: '起司', about: '這裡放我整理過的筆記。還在長，歡迎隨便逛。', email: '', links: [], design: 'garden', palette: 'plant', items: notes.map((n, i) => ({ id: 's' + i, type: 'note', ref: n.id, slug: `note-${i + 1}` })) });
  }
});
