import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
// 證件夾是密碼箱裡「證件」的專門畫面：同一把鎖、同一份資料
export default defineModule({
  id: 'idcards', name: '證件夾', en: 'ID cards', icon: 'identification-card', tint: 'cocoa', group: 'small', order: 14, base: import.meta.url, desc: '證件加密存放、到期提醒', keywords: '證件 護照 身分證 健保卡 駕照 會員卡',
  commands: [{ id: 'idcards.new', title: '新增證件', icon: 'id-card', keywords: '身分證 護照 會員卡', run: () => go('#/idcards/new') }]
});
