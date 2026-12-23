import { defineModule } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { go } from '../../core/router.mjs';
import { agentTools } from './tools.mjs';
import { agentSamples } from './samples.mjs';
import { personaList } from '../../ai/personas.mjs';

const open = (page) => () => go('#/agents' + (page ? '/' + page : ''));
const words = (...list) => list.flat().filter(Boolean).join('\n');
// 內建助手與技能被改過時，另存一筆蓋上去的資料（base 是原本的代號）；網址與名稱都回到原本那一個
export default defineModule({
  id: 'agents', name: 'AI 中心', en: 'AI center', icon: 'sparkles', tint: 'cheese', group: 'ai', order: 2, base: import.meta.url, desc: '助手、小隊、模型、技能、權限與紀錄', keywords: '模型 MCP Skills 技能 權限 代理 API Key 憑證 小隊 人格', alias: ['ai', 'AI', '助手', '模型'],
  kinds: [
    { kind: 'persona', name: '助手', icon: 'users-three', color: 'cheese', route: (o) => '#/agents/persona/' + (o.base || o.id), text: (o) => words(o.title, o.role, o.desc, o.nature, o.prompt, o.greeting, o.tips), sub: (o) => o.role || o.desc || '' },
    { kind: 'skill', name: '技能', icon: 'graduation-cap', color: 'matcha', route: (o) => '#/agents/skills/' + (o.base || o.id), text: (o) => words(o.title, o.desc, o.body), sub: (o) => o.desc || '' },
    { kind: 'team', name: '小隊', icon: 'users-three', color: 'taro', route: (o) => '#/agents/team/' + o.id, text: (o) => words(o.title, o.desc, (o.roles || []).map((r) => r.prompt)), sub: (o) => o.desc || `${(o.roles || []).length} 個角色`, defaults: { desc: '', mode: 'order', perms: ['read', 'create'], roles: [], runs: [] } },
    { kind: 'flownode', name: '自訂節點', icon: 'puzzle', color: 'caramel', route: (o) => '#/agents/nodes/' + o.id, text: (o) => words(o.title, o.desc, (o.fields || []).map((f) => f.label), o.code), sub: (o) => o.desc || '' }
  ],
  tools: agentTools,
  commands: [
    { id: 'agents.new', title: '新增助手', icon: 'user-plus', keywords: '人格 角色 代理 建立', run: async () => { const { addPersona } = await import('./persona-file.mjs'); addPersona({ go }); } },
    { id: 'agents.team', title: '組一隊助手', icon: 'users-three', keywords: '小隊 代理集群 多代理 分工', run: async () => (await import('./team-new.mjs')).newTeam({ go }) },
    { id: 'agents.models', title: '模型設定', icon: 'brain', keywords: 'API Key 連線 本機模型 用量 上限 路由', run: open('models') },
    { id: 'agents.mcp', title: 'MCP 工具', icon: 'blocks', keywords: '連接 服務 萬物互聯', run: open('mcp') },
    { id: 'agents.skills', title: '技能', icon: 'graduation-cap', keywords: 'SKILL.md 做法 匯入', run: open('skills') },
    { id: 'agents.keys', title: '憑證', icon: 'key-round', keywords: '金鑰 API Key token 密碼 機密', run: open('keys') },
    { id: 'agents.perms', title: 'AI 權限', icon: 'shield-check', keywords: '授權 允許 收回 確認', run: open('perms') },
    { id: 'agents.log', title: '操作紀錄', icon: 'receipt-text', keywords: 'AI 做了什麼 歷史 復原 日誌', run: open('log') },
    { id: 'agents.nodes', title: '自訂節點工坊', icon: 'puzzle', keywords: 'Flow 節點 開發 程式', run: open('nodes') },
    { id: 'agents.local', title: '開關純本機模式', icon: 'hard-drive', keywords: '離線 隱私 不連外', run: async () => { const on = !settings.peek('ai.localOnly', false), { toast } = await import('../../core/ui.mjs'); settings.set('ai.localOnly', on); toast(on ? '純本機模式開著，AI 不會把內容送出這台裝置' : '純本機模式關掉了', { icon: 'hard-drive' }); } },
    { id: 'agents.stop', title: '緊急停止所有 MCP 工具', icon: 'octagon-x', keywords: '停掉 中止 外部', run: async () => { const [{ mcp, syncTools }, { toast }] = await Promise.all([import('../../ai/mcp.mjs'), import('../../core/ui.mjs')]); try { (await mcp()).stop(true); syncTools(); toast('MCP 已全部停下，要到 MCP 工具頁才會再打開', { icon: 'octagon-x' }); } catch (e) { toast(e.message, { tone: 'bad' }); } } }
  ],
  // 在搜尋列打助手的名字，就能直接找他說話
  finders: [{ id: 'agents', title: '助手', order: 7, run: async (q) => { const t = q.trim().toLowerCase(); if (t.length < 2) return []; return personaList().filter((p) => [p.title, p.role].some((x) => (x || '').toLowerCase().includes(t))).slice(0, 4).map((p) => ({ id: 'talk-' + p.id, icon: p.icon, title: `跟${p.title}說`, sub: p.desc, run: async () => (await import('./kit.mjs')).talkTo(p.id) })); } }],
  samples: agentSamples
});
