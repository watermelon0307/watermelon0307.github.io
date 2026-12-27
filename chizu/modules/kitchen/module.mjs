import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

// 食譜、食材和庫存各只有一份，在相同帳號的 Bluu. 內編輯。
export default defineModule({
  id: 'kitchen', name: '小廚房', en: 'Bluu. Kitchen', icon: 'cooking-pot', tint: 'caramel', group: 'life',
  order: 3, base: import.meta.url, desc: '和布嚕一起打開冰箱、排餐單、找食譜，或把採買交給芝芝',
  commands: [{ id: 'kitchen.open', title: 'Bluu. 小廚房', keywords: '布嚕 布噜 冰箱 採買 食材 食譜 餐單', icon: 'cooking-pot', run: () => go('#/kitchen') }]
});
