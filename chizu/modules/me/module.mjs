// 我的：手機底欄最右邊那一格。帳號、這一週做了什麼、不常用的系統功能都在這裡。
import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

export default defineModule({
  id: 'me', name: '我的', en: 'Me', icon: 'user-round', tint: 'caramel', group: 'system', order: 0, required: true, base: import.meta.url, desc: '帳號、這一週、個人化與設定', keywords: '個人 帳號 會員 虹幣 統計',
  commands: [{ id: 'me', title: '我的', icon: 'user-round', keywords: '帳號 個人 這一週', run: () => go('#/me') }]
});
