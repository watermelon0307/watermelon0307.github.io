import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'dev', name: '開發者中心', en: 'Developer', icon: 'terminal-window', tint: 'cocoa', group: 'system', order: 10, base: import.meta.url, desc: 'API、Webhook、MCP、技能、日誌', keywords: 'API SDK CLI 開發',
  noStyle: true, load: () => import('../../core/ui/soon.mjs')   // STUB
});
