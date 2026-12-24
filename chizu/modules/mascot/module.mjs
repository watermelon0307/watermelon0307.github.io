import { defineModule } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { go } from '../../core/router.mjs';

const HAT = { cheese: ['三角起司', '起司'], beret: ['貝雷帽'], nightcap: ['睡帽'], straw: ['草帽'], crown: ['小王冠', '王冠', '皇冠'], flower: ['小花', '花'], beanie: ['毛帽'], phones: ['耳機'], none: ['不戴帽子'] }, NECK = { scarf: ['圍巾'], bow: ['蝴蝶結'], bell: ['鈴鐺'], tie: ['領帶'], none: ['脖子不戴'] }, EYES = { round: ['圓框眼鏡', '眼鏡'], square: ['方框眼鏡'], none: ['不戴眼鏡'] }, COAT = { cream: ['奶油'], milk: ['牛奶'], tabby: ['虎斑'], patch: ['花貓'], ash: ['灰灰', '灰色'], cocoa: ['可可'] };
const find = (map, s) => Object.entries(map).flatMap(([id, l]) => l.map((w) => [w, id])).sort((a, b) => b[0].length - a[0].length).find(([w]) => s.includes(w))?.[1], word = (map, id) => map[id]?.[0], E = (title, map) => ({ type: 'string', title, enum: Object.keys(map) });
export default defineModule({
  id: 'mascot', name: '芝芝的小屋', short: '芝芝小屋', en: 'Mascot', icon: 'house-heart', tint: 'cheese', group: 'system', order: 9, base: import.meta.url, desc: '換裝、動作、桌面陪伴', keywords: '寵物 芝芝 桌面寵物 換裝 帽子',
  tools: [
    { name: 'dress_mascot', title: '幫芝芝換裝', icon: 'cat', perm: 'update', keywords: '帽子 圍巾 眼鏡 毛色 打扮 換衣服', desc: '換芝芝身上的東西。只給要換的；reset 換回原本的樣子。', params: { type: 'object', properties: { hat: E('頭上', HAT), neck: E('脖子', NECK), eyes: E('眼睛', EYES), coat: E('毛色', COAT), reset: { type: 'boolean', title: '換回原本的' } } }, brief: (a) => (a.reset ? '換回原本的' : [word(HAT, a.hat), word(EYES, a.eyes), word(NECK, a.neck), word(COAT, a.coat)].filter(Boolean).join('、')),
      match(t) { const s = t.trim(); if (!/^(幫|替|給|讓)芝芝/.test(s) || !/(戴|穿|換|圍|打|毛色|變成)/.test(s)) return null; if (/(換回|恢復)/.test(s)) return { args: { reset: true }, score: 0.95 }; const a = {}, hat = find(HAT, s), neck = find(NECK, s), eyes = find(EYES, s), coat = /毛|變成|色/.test(s) && find(COAT, s); if (hat) a.hat = hat; if (neck) a.neck = neck; if (eyes) a.eyes = eyes; if (coat) a.coat = coat; return Object.keys(a).length ? { args: a, score: 0.95 } : null; },
      run(a) { const old = settings.peek('mascot.look'), n = a.reset ? undefined : { ...old, ...Object.fromEntries(['hat', 'neck', 'eyes', 'coat'].filter((k) => a[k]).map((k) => [k, a[k]])) }; settings.set('mascot.look', n); return { message: a.reset ? '換回原本的樣子了' : '換好了', open: '#/mascot' }; } },
    { name: 'show_mascot', title: '讓芝芝出來', icon: 'cat', perm: 'update', keywords: '桌寵 陪我 出來 休息', desc: '讓芝芝在畫面下面陪著，或回去休息。', params: { type: 'object', required: ['on'], properties: { on: { type: 'boolean', title: '出來' } } }, brief: (a) => (a.on ? '出來' : '回去休息'), match(t) { const s = t.trim(); return /^(叫|讓|請)?芝芝(出來|來陪我|陪我)(吧|一下)?[。.]?$/.test(s) ? { args: { on: true }, score: 0.94 } : /^(叫|讓|請)?芝芝(回去|去)(休息|睡覺)?(吧)?[。.]?$/.test(s) ? { args: { on: false }, score: 0.94 } : null; }, run({ on }) { settings.set('pet.on', on || undefined); return { message: on ? '來了，在畫面下面' : '回房間休息了' }; } }
  ],
  commands: [{ id: 'mascot.toggle', title: '讓芝芝出來或回去', icon: 'cat', keywords: '桌寵 陪伴', run: () => settings.set('pet.on', !settings.peek('pet.on') || undefined) }, { id: 'mascot.room', title: '幫芝芝換衣服', icon: 'shirt', keywords: '帽子 換裝 衣櫃', run: () => go('#/mascot') }],
  settings: [{ id: 'pet', cat: 'style', title: '桌寵', icon: 'cat', order: 2, words: '芝芝 陪伴 動畫 寵物', load: () => import('./settings.mjs') }],
  slots: { overlay: { load: () => import('./float.mjs'), order: 8 } }
});
