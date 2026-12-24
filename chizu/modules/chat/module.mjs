import { defineModule } from '../../core/registry.mjs';
import { chatTools } from './tools.mjs';
export default defineModule({
  id: 'chat', name: '芝芝助手', short: '芝芝 AI', en: 'Chizu', icon: 'cat', tint: 'cheese', group: 'ai', order: 1, required: true, base: import.meta.url, alias: ['AI', '助手', '對話'], desc: '說一句，芝芝幫你做',
  kinds: [{ kind: 'chat', name: '對話', icon: 'chat-circle-dots', noSearch: false, route: (o) => '#/chat/' + o.id, text: (o) => (o.messages || []).map((m) => m.text || (m.parts || []).filter((p) => p.t === 'text').map((p) => p.text).join('\n')).join('\n') }],
  tools: chatTools,
  commands: [{ id: 'ai', title: '叫芝芝', icon: 'cat', keys: ['mod+j', 'mod+shift+space'], keywords: 'ai 助手 對話 喚醒', run: () => import('../../shell/ai.mjs').then((m) => m.toggleAI()) }, { id: 'ai-new', title: '開新對話', icon: 'note-pencil', keywords: 'ai 清空', run: async () => { (await import('./session.mjs')).newChat(); (await import('../../shell/ai.mjs')).toggleAI(true); } }]
});
