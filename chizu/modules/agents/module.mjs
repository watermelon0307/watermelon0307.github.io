import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
export default defineModule({
  id: 'agents', name: 'AI 中心', en: 'AI center', icon: 'sparkle', tint: 'cheese', group: 'ai', order: 2, base: import.meta.url, alias: ['ai'], desc: '模型、助手、技能、連接與權限', keywords: '模型 MCP Skills 技能 權限 代理 助手 API Key 金鑰 用量',
  commands: [
    { id: 'ai.model', title: '連接 AI 模型', icon: 'cpu', keywords: 'API Key 金鑰 OpenAI Claude Gemini Ollama', run: () => go('#/agents/models') },
    { id: 'ai.skills', title: '看技能', icon: 'sparkle', keywords: 'Skills SKILL.md', run: () => go('#/agents/skills') },
    { id: 'ai.mcp', title: '接 MCP 服務', icon: 'plug-2', keywords: 'MCP Server 外部工具', run: () => go('#/agents/connect') }
  ]
});
