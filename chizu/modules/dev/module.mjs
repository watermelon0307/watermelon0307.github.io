import { defineModule } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { go } from '../../core/router.mjs';

const late = (f) => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 8000 }) : setTimeout(f, 3000));
export default defineModule({
  id: 'dev', name: '開發者中心', en: 'Developer', icon: 'terminal-window', tint: 'cocoa', group: 'system', order: 10, base: import.meta.url, desc: '寫外掛、試工具、看紀錄、接別的程式', keywords: 'API SDK CLI MCP Webhook 開發 外掛 插件 日誌 腳本',
  kinds: [{ kind: 'extdraft', name: '外掛草稿', icon: 'hammer', color: 'cocoa', route: (o) => '#/dev/make/' + o.id, text: (o) => o.title, linkable: false, recent: false, defaults: { source: '' } }],
  commands: [{ id: 'dev.make', title: '寫外掛', icon: 'hammer', keywords: '開發 插件 程式 小工具', run: () => go('#/dev') }, { id: 'dev.tools', title: '試跑工具', icon: 'square-play', keywords: 'API Playground 開發', run: () => go('#/dev/tools') }, { id: 'dev.logs', title: '執行紀錄', icon: 'scroll-text', keywords: '日誌 log 錯誤', run: () => go('#/dev/logs') }],
  // 只有使用者自己打開過才會接，沒開過的人不會載入這些程式
  onBoot: () => late(() => { if (settings.peek('api.on')) import('../../ext/bridge.mjs').then((m) => m.startBridge()); if (settings.peek('api.socket')?.on) import('../../ext/socket.mjs').then((m) => m.startSocket()); }),
  load: () => import('./view.mjs')
});
