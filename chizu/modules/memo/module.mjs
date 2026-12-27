import { defineModule } from '../../core/registry.mjs';
import { host } from '../notes/memo.mjs';

export default defineModule({
  id: 'memo', name: '備忘錄', en: 'Memo', icon: 'notepad', tint: 'cheese', group: 'small', order: 3, base: import.meta.url,
  desc: host() ? '查看、搜尋、整理餘溫備忘錄' : '快速記下想法，在筆記裡繼續編輯', keywords: '速記 便條 memo 備忘',
  noStyle: true, load: () => import('./view.mjs')
});
