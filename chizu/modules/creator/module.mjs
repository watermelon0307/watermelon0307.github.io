import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'creator', name: '創作工坊', en: 'Creator', icon: 'mask-happy', tint: 'strawberry', group: 'make', order: 9, base: import.meta.url, desc: '角色、世界觀、企劃書、版本與著作權', keywords: 'OC 角色 世界觀 GDD 遊戲企劃 VTuber',
  hidden: true, noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
