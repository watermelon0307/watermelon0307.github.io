// 流程室：打字就長出流程圖。資料和畫布是同一種（kind 'canvas'），這裡只是一邊文字、一邊圖的畫面。
import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

export default defineModule({
  id: 'flowroom', name: '流程室', en: 'Flowcharts', icon: 'tree-structure', tint: 'caramel', group: 'small', order: 27, base: import.meta.url, desc: '打字就長出流程圖，也懂 Mermaid', keywords: '流程圖 循序圖 類別圖 狀態圖 mermaid uml flowchart',
  commands: [{ id: 'flowroom.new', title: '畫流程圖', icon: 'tree-structure', keywords: '流程圖 mermaid flowchart', run: () => go('#/flowroom') }]
});
