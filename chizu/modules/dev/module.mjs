import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

export default defineModule({
  id: 'dev', name: '開發者中心', short: '開發者', en: 'Developer', icon: 'terminal-window', tint: 'cocoa', group: 'system', order: 10, base: import.meta.url, desc: '工具、外掛、Webhook、資料與紀錄', keywords: 'API SDK CLI 開發 日誌 JSON MCP 技能 主控台 程式',
  tools: [{ name: 'show_tool_log', title: '看操作紀錄', perm: 'read', area: 'know', keywords: '日誌 log 執行過什麼', desc: '列出最近執行過的工具：誰叫的、成功還是失敗。', params: { type: 'object', properties: { failed: { type: 'boolean', title: '只看失敗的' }, limit: { type: 'integer', title: '幾筆', default: 20 } } }, match: (t) => (/^(看|打開)?(操作|執行|工具)(紀錄|日誌)$/.test(t.trim()) ? { args: {}, score: 0.93 } : /^(最近)?(有什麼|哪些)(操作|動作)?(失敗|出錯)(了|的)?[？?]?$/.test(t.trim()) ? { args: { failed: true }, score: 0.93 } : null), async run({ failed, limit = 20 }) { const { toolLog } = await import('../../core/registry.mjs'), l = toolLog.peek().filter((e) => e.tool !== 'show_tool_log' && (!failed || !e.ok)).slice(0, Math.min(100, limit)); return { message: l.length ? l.slice(0, 12).map((e) => `- ${e.at.slice(11, 16)} ${e.title}：${e.ok ? e.message || '完成' : e.error}`).join('\n') : failed ? '最近沒有失敗的。' : '還沒有紀錄。', data: l.map(({ tool, title, at, ok, error, source }) => ({ tool, title, at, ok, error, source })), open: '#/dev/log' }; } }],
  commands: [{ id: 'dev.log', title: '看操作紀錄', icon: 'list', keywords: '日誌 log 失敗 錯誤', run: () => go('#/dev/log') }, { id: 'dev.plugin', title: '寫一個外掛', icon: 'code', keywords: '程式 自己做 擴充', run: () => go('#/dev/plugins') }],
  onBoot() {
    return Promise.all([
      import('./api.mjs').then((m) => { if (!('chizu' in window)) Object.defineProperty(window, 'chizu', { value: Object.freeze(m.api), configurable: true }); }),
      import('./hooks.mjs').then((m) => m.bootHooks())
    ]);
  }
});
