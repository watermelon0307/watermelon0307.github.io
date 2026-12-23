// 工具箱：不用登入、點了就用的小工具。開機只載入清單和搜尋列的直接結果，工具本身用到才載入。
import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { ITEMS } from './list.mjs';
import { findDirect } from './finder.mjs';
import { boxTools } from './tools.mjs';
import { arm } from './alarm.mjs';

defineModule({
  id: 'toolbox', name: '工具箱', en: 'Toolbox', icon: 'toolbox', tint: 'caramel', group: 'tool', order: 10, base: import.meta.url,
  desc: '取色、尺規、放大鏡、改名、轉檔、QR', keywords: '取色器 尺規 正規式 批次 JSON',
  tools: boxTools,
  commands: ITEMS.filter((t) => !t.go).map((t) => ({ id: 'toolbox.' + t.id, title: t.name, icon: t.icon, keywords: t.kw, run: () => go('#/toolbox/' + t.id) })),
  finders: [{ id: 'toolbox', title: '直接結果', order: 2, run: async (q) => findDirect(q) }],
  widgets: [{ id: 'toolbox.pins', title: '常用工具', desc: '釘選的和最近用的，點一下就開。', icon: 'toolbox', sizes: ['s', 'm'], load: () => import('./widget.mjs') }, { id: 'toolbox.timer', title: '倒數', desc: '泡麵、烤箱、休息，按一下就開始。', icon: 'timer', sizes: ['s'], load: () => import('./widget-timer.mjs') }],
  onBoot: arm
});
