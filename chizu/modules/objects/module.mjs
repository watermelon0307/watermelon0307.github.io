import { defineModule, kindInfo } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

export default defineModule({
  id: 'objects', name: '萬物', en: 'Objects', icon: 'cube', tint: 'taro', group: 'tool', order: 15, base: import.meta.url, desc: '人物、地點、書、作品、點子，彼此相連', keywords: '人物 地點 物件 書 作品 物品 關聯 關係 種類 合併',
  kinds: [{ ...kindInfo('place'), sub: (o) => (o.address && o.address !== o.title ? o.address : ''), text: (o) => [o.title, o.address, o.note, ...(o.aliases || [])].filter(Boolean).join('\n') }],
  tools: () => import('./late.mjs').then((m) => m.tools),
  commands: [{ id: 'objects.new', title: '新增地點、書或東西', icon: 'cube', keywords: '物件 人物 地點 書 作品 物品', run: async () => { go('#/objects'); (await import('./sheets.mjs')).openNew(); } }, { id: 'objects.merge', title: '整理重複的', icon: 'arrows-merge', keywords: '合併 重複 同一個', run: () => go('#/objects/merge') }],
  slots: { pins: { load: () => import('./nav.mjs'), order: 1 } }, samples: { load: () => import('./samples.mjs').then((m) => m.samples) }
});
