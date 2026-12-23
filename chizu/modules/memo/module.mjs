import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

const first = (s) => String(s || '').split('\n').map((x) => x.trim()).find(Boolean) || '';
export default defineModule({
  id: 'memo', name: '便簽', en: 'Memo', icon: 'notepad-text', tint: 'cheese', group: 'small', order: 3, base: import.meta.url, desc: '極簡速記，寫完就走', keywords: '速記 便條 便利貼',
  // tornAt：撕掉的時間，有值就不在本子上，30 天內可以拿回來
  kinds: [{ kind: 'memo', name: '便簽', icon: 'notepad-text', color: 'cheese', route: (o) => '#/memo/' + o.id, text: (o) => [first(o.content), o.content].filter(Boolean).join('\n'), sub: (o) => (o.tornAt ? '撕掉了' : ''), defaults: { content: '', color: 'cheese', tornAt: null } }],
  tools: () => import('./late.mjs').then((m) => m.tools),
  commands: [{ id: 'memo.new', title: '寫一張便簽', icon: 'notepad-text', keywords: '速記 便條', run: () => go('#/memo') }],
  widgets: [{ id: 'memo.pad', title: '便簽', desc: '在今日頁直接寫', icon: 'notepad-text', sizes: ['s', 'm'], load: () => import('./widget.mjs').then((m) => m.Pad) }],
  samples({ create }) { create('memo', { content: '影印店三點關門' }); create('memo', { content: '牛奶\n蛋\n垃圾袋（大）', color: 'sea' }); create('memo', { content: '小安說的那本書：《夜晚的潛水艇》', color: 'strawberry' }); }
});
