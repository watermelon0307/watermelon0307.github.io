import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'agents', name: 'AI 中心', en: 'AI center', icon: 'sparkle', tint: 'cheese', group: 'ai', order: 2, base: import.meta.url, alias: ['ai'], desc: '八位助手、模型、知識庫、權限與紀錄', keywords: '模型 MCP Skills 權限 代理 API Key',
  noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
