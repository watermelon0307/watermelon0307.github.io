// MCP：第三方工具的共用插座。連線、權限、工具清單都在「MCP 工具」那一頁，這裡只負責把人帶過去。
import { defineService } from '../registry.mjs';

export default defineService({
  id: 'mcp', name: 'MCP 服務', logo: 'mcp', group: 'dev', desc: '接上別人做好的工具，芝芝和流程都能用', keywords: 'model context protocol 工具 伺服器 server',
  how: 'mcp', cors: 'needs-setup', reach: 'mcp', page: 'mcp',
  why: 'MCP 是一種共通的工具插座。加好之後，它的每個工具都會變成流程裡可以用的步驟。',
  auth: { type: 'none', fields: [], help: [] },
  test: async () => ({ who: '', note: '' })
});
