import { defineModule } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { go } from '../../core/router.mjs';
import { matchMascot } from './words.mjs';

const T = { type: 'string' }, pet = () => import('./pet.mjs');
export default defineModule({
  id: 'mascot', name: '桌寵', en: 'Mascot', icon: 'cat', tint: 'cheese', group: 'system', order: 9, base: import.meta.url, desc: '芝芝的房間：衣服、動作與陪伴', keywords: '寵物 芝芝 桌面寵物 換裝 帽子 衣服 小貓 吉祥物 GIF VRM GLB 3D',
  // type：set 一套搭配、act 自訂動作、body 自己的角色
  kinds: [{ kind: 'mascot', name: '桌寵', icon: 'cat', linkable: false, recent: false, route: () => '#/mascot', defaults: { type: 'set' } }],
  tools: [{ name: 'set_mascot', title: '桌寵芝芝', icon: 'cat', perm: 'update', desc: '控制桌面上的芝芝：叫牠出來或回房間、做一個動作、換帽子衣服毛色、大小、個性。只給要改的項目。可以馬上復原。',
    params: { type: 'object', properties: { show: { type: 'boolean', description: 'true 放到桌面上，false 回房間' }, state: { ...T, description: '動作：待機、休息、閱讀、工作、吃起司、聽歌、創作、提醒、思考、開心、糟糕、打招呼、完成、等待' }, seconds: { type: 'number', description: '動作做幾秒，預設 12' }, hat: { ...T, description: '帽子：原味、藍紋、草莓、抹茶、融化起司、貝雷帽、睡帽、聖誕、新年、柚子、不戴' }, outfit: { ...T, description: '衣服：不穿、圍巾、蝴蝶結、水手領、小領巾、毛衣、圍裙、吊帶褲、小斗篷' }, coat: { ...T, description: '毛色：奶油、焦糖、芝麻、三花、可可' }, size: { ...T, enum: ['s', 'm', 'l'], description: '大小' }, nature: { ...T, enum: ['walk', 'sleepy', 'quiet'], description: '個性：愛散步、愛睡、安靜' }, quiet: { type: 'boolean', description: 'true 關掉所有互動' }, set: { ...T, description: '換上使用者存過的一套搭配，給名稱' } } },
    match: matchMascot, brief: () => '桌寵芝芝', preview: async (a) => (await import('./tools.mjs')).say(a).join('、'), run: async (a) => (await import('./tools.mjs')).setMascot(a) }],
  commands: [
    { id: 'mascot.show', title: '叫芝芝出來', icon: 'cat', keywords: '桌寵 桌面寵物 顯示 打開', when: () => !settings.get('mascot.on', false), run: async () => (await pet()).showPet() },
    { id: 'mascot.hide', title: '讓芝芝回房間', icon: 'house', keywords: '桌寵 桌面寵物 關掉 隱藏 收起', when: () => settings.get('mascot.on', false), run: async () => (await pet()).hidePet() },
    { id: 'mascot.wear', title: '幫芝芝換裝', icon: 'shirt', keywords: '帽子 衣服 毛色 桌寵', run: () => go('#/mascot') }
  ],
  slots: { overlay: { load: () => import('./overlay.mjs'), order: 5 } },
  settings: [{ id: 'mascot', title: '桌寵', icon: 'cat', order: 12, load: () => import('./settings.mjs') }]
});
