import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { N, P, S, T, kit } from '../home/life/tool.mjs';

const { run, say } = kit(() => import('./tools.mjs'), () => import('./say.mjs')), OCC = ['休閒', '上班', '正式', '運動', '約會', '居家'];
export default defineModule({
  id: 'wardrobe', name: '衣櫃', en: 'Wardrobe', icon: 'coat-hanger', tint: 'taro', group: 'life', order: 4, base: import.meta.url, desc: '衣服、穿搭、洗滌與季節', keywords: '衣服 穿搭 洗衣 配件 打包',
  tools: [
    T('add_clothes', '加衣服', 'create', 'shirt', '把衣服掛進衣櫃。名稱裡的款式和顏色會自己認，例如「米色針織外套」。', P({ text: S('一件或好幾件，用頓號分開'), items: { type: 'array', title: '一件一件寫', items: P({ title: S('名稱'), color: S('顏色'), size: S('尺寸'), brand: S('品牌'), price: N('價格'), bought: S('買的日期 YYYY-MM-DD') }, ['title']) } }), { keywords: '買了衣服 新衣服', match: say('add'), brief: (a) => a.text || a.items?.map((i) => i.title).join('、'), run: run('addClothes') }),
    T('suggest_outfit', '今天穿什麼', 'read', 'coat-hanger', '依天氣、今天的行程、顏色和最近穿過的，從衣櫃裡配一套。', P({ occasion: S('場合', { enum: OCC }), date: S('哪一天 YYYY-MM-DD，不填是今天') }), { keywords: '穿搭 怎麼穿 配衣服', match: say('suggest'), run: run('suggest') }),
    T('log_outfit', '記下今天穿的', 'create', 'calendar-heart', '把穿過的衣服記進穿搭日曆，順便更新穿過幾次。', P({ items: { type: 'array', title: '穿了哪些', items: S('衣服名稱') }, date: S('日期 YYYY-MM-DD') }, ['items']), { keywords: '今天穿了', match: say('worn'), brief: (a) => a.items?.join('＋'), run: run('logWear') }),
    T('unworn_clothes', '很久沒穿的', 'read', 'hourglass', '兩個月以上沒穿的衣服。', P({}), { keywords: '斷捨離 沒在穿', match: say('idle'), run: run('idle') }),
    T('pack_clothes', '出門帶哪些衣服', 'read', 'luggage', '依天數、氣溫和場合，從衣櫃裡挑要帶的衣服。', P({ days: N('去幾天', { minimum: 1, maximum: 60 }), low: N('最低溫'), high: N('最高溫'), occasions: { type: 'array', title: '場合', items: S('場合', { enum: OCC }) } }), { keywords: '打包 行李 旅行', match: say('pack'), run: run('pack') })
  ],
  commands: [
    { id: 'wardrobe.today', title: '今天穿什麼', icon: 'coat-hanger', keywords: '穿搭 衣服 天氣', run: () => go('#/wardrobe') },
    { id: 'wardrobe.add', title: '加一件衣服', icon: 'shirt', keywords: '衣櫃 新衣服 拍照', run: async () => { go('#/wardrobe/closet'); (await import('./closet.mjs')).addClothes(); } },
    { id: 'wardrobe.wash', title: '看洗衣籃', icon: 'washing-machine', keywords: '洗衣服 洗滌', run: () => go('#/wardrobe/wash') }
  ],
  widgets: [{ id: 'wardrobe.today', title: '今天穿什麼', desc: '照天氣和行程配好的一套', icon: 'shirt', sizes: ['s', 'm'], load: () => import('./widget.mjs').then((m) => m.LookBox) }],
  samples: async (ctx) => (await import('./samples.mjs')).wardrobeSamples(ctx)
});
