// 獨立執行，完成或關閉建議後立即結束。只收到畫面選取的標題、標籤、摘要及連線。
import { knowledgeGaps } from '../../graph/gaps.mjs';
self.onmessage = ({ data: { nodes, edges, options } }) => {
  self.postMessage(knowledgeGaps(nodes, edges, options));
};
