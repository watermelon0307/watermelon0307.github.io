// 路由只選固定項目。預載與切換用同一張表，不把網址裡的服務代號當成檔名。
export const tabs = [
  { v:'models', label:'模型', file:'models', name:'Models' },
  { v:'helpers', label:'助手', file:'helpers', name:'Helpers' },
  { v:'skills', label:'技能', file:'skills', name:'Skills' },
  { v:'connect', label:'連接', file:'connect', name:'Connect' },
  { v:'perms', label:'權限', file:'limits', name:'Perms' },
  { v:'usage', label:'用量', file:'limits', name:'Usage' }
];
const pages = [
  ...tabs,
  { v:'market', label:'MCP 市集', file:'mcp-market', name:'Market', full:true },
  { v:'services', label:'第三方連接', file:'services', name:'Services', full:true },
  { v:'exchange', label:'筆記對照', file:'../notes/exchange', name:'Exchange', full:true }
];
export function sectionAt(key) {
  const id = key === 'keys' ? 'models' : key === 'mcp' ? 'connect' : key;
  return pages.find(t => t.v === id) || tabs[0];
}
