import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

export default defineModule({
  id: 'wardrobe', name: '衣櫃', en: 'Wardrobe', icon: 'coat-hanger', tint: 'taro', group: 'life', order: 4, base: import.meta.url, desc: '衣服、穿搭、洗滌與季節', keywords: '衣服 穿搭 洗衣 配件 打包',
  tools: () => import('./late.mjs').then((m) => m.tools),
  commands: [
    { id: 'wardrobe.today', title: '今天穿什麼', icon: 'coat-hanger', keywords: '穿搭 衣服 天氣', run: () => go('#/wardrobe') },
    { id: 'wardrobe.add', title: '加一件衣服', icon: 'shirt', keywords: '衣櫃 新衣服 拍照', run: async () => { go('#/wardrobe/closet'); (await import('./closet.mjs')).addClothes(); } },
    { id: 'wardrobe.wash', title: '看洗衣籃', icon: 'washing-machine', keywords: '洗衣服 洗滌', run: () => go('#/wardrobe/wash') }
  ],
  widgets: [{ id: 'wardrobe.today', title: '今天穿什麼', desc: '照天氣和行程配好的一套', icon: 'shirt', sizes: ['s', 'm'], load: () => import('./widget.mjs').then((m) => m.LookBox) }],
  samples: async (ctx) => (await import('./samples.mjs')).wardrobeSamples(ctx)
});
