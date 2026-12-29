import { defineModule } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { go } from '../../core/router.mjs';
export default defineModule({
  id: 'agents', name: 'AI 中心', en: 'AI center', icon: 'sparkle', tint: 'cheese', group: 'ai', order: 2, base: import.meta.url, alias: ['ai'], desc: '模型、助手、技能、連接與權限', keywords: '模型 MCP Skills 技能 權限 代理 助手 API Key 金鑰 用量',
  onBoot(){
    if(settings.peek('mcp.restore')!==true)return;
    const restore=()=>{
      if(settings.peek('mcp.restore')===true)import('../../ai/mcp.mjs').then(m=>m.mcp()).catch(()=>{});
    };
    if(globalThis.navigator?.onLine===false)window.addEventListener('online',restore,{once:true});
    else restore();
  },
  commands: [
    { id: 'ai.model', title: '連接 AI 模型', icon: 'cpu', keywords: 'API Key 金鑰 OpenAI Claude Gemini Ollama', run: () => go('#/agents/models') },
    { id:'ai.helpers',title:'管理專項助手',icon:'users-three',keywords:'查帳 分帳 管家 角色 切換',run:()=>go('#/agents/helpers') },
    { id: 'ai.skills', title: '看技能', icon: 'sparkle', keywords: 'Skills SKILL.md', run: () => go('#/agents/skills') },
    { id: 'ai.services', title: '管理第三方連接', icon:'plug',keywords:'Memos Flomo Obsidian Home Assistant WebDAV S3 連線',run:()=>go('#/agents/services') },
    { id:'ai.market',title:'MCP 市集',icon:'store',keywords:'探索 收藏 連接 服務 工具',run:()=>go('#/agents/market') },
    { id: 'ai.mcp', title: '接 MCP 服務', icon: 'plug-2', keywords: 'MCP Server 外部工具', run: () => go('#/agents/connect') }
  ]
});
