import { defineModule } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { go } from '../../core/router.mjs';

const pet = () => import('./pet.mjs');
export default defineModule({
  id: 'mascot', name: '桌寵', en: 'Mascot', icon: 'cat', tint: 'cheese', group: 'system', order: 9, base: import.meta.url, desc: '芝芝的房間：衣服、動作與陪伴', keywords: '寵物 芝芝 桌面寵物 換裝 帽子 衣服 小貓 吉祥物 GIF VRM GLB 3D Live2D',
  // type：set 一套搭配、act 自訂動作、body 自己的角色
  kinds: [{ kind: 'mascot', name: '桌寵', icon: 'cat', linkable: false, recent: false, route: () => '#/mascot', defaults: { type: 'set' } }],
  tools: () => import('./late.mjs').then((m) => m.tools),
  commands: [
    { id: 'mascot.show', title: '叫芝芝出來', icon: 'cat', keywords: '桌寵 桌面寵物 顯示 打開', when: () => !settings.get('mascot.on', false), run: async () => (await pet()).showPet() },
    { id: 'mascot.hide', title: '讓芝芝回房間', icon: 'house', keywords: '桌寵 桌面寵物 關掉 隱藏 收起', when: () => settings.get('mascot.on', false), run: async () => (await pet()).hidePet() },
    { id: 'mascot.wear', title: '幫芝芝換裝', icon: 'shirt', keywords: '帽子 衣服 毛色 桌寵', run: () => go('#/mascot') }
  ],
  slots: { overlay: { load: () => import('./overlay.mjs'), order: 5 } },
  settings: [{ id: 'mascot', title: '桌寵', icon: 'cat', order: 12, load: () => import('./settings.mjs') }]
});
