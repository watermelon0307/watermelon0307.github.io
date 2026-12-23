// 工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。
import { modules, isOn, setOn, moduleList } from '../../core/registry.mjs';

export const tools = [
  { name: 'list_features', title: '看有哪些功能', desc: '列出芝芝有哪些功能模組、目前開著還是收起來。使用者問「你能做什麼」「有沒有某功能」時用。', perm: 'read', quiet: true, params: { type: 'object', properties: { query: { type: 'string', description: '關鍵字，可省略' } } }, run: ({ query = '' }) => { const q = query.trim(), l = moduleList().filter((m) => !q || (m.name + m.desc + (m.keywords || '')).includes(q)); return { message: l.length ? `${l.length} 個功能` : `沒有找到「${q}」相關的功能`, data: l.map((m) => ({ id: m.id, name: m.name, desc: m.desc, on: isOn(m.id), open: '#/' + m.id })) }; } },
  { name: 'toggle_feature', title: '打開或收起功能', desc: '打開或收起一個功能模組。收起來只是不顯示，資料不會刪除。', perm: 'update', params: { type: 'object', required: ['id', 'on'], properties: { id: { type: 'string', description: 'list_features 給的 id' }, on: { type: 'boolean' } } }, brief: (a) => `${a.on ? '打開' : '收起'}「${modules.get(a.id)?.name || a.id}」`, preview: (a) => `${a.on ? '打開' : '收起'}「${modules.get(a.id)?.name || a.id}」。資料不受影響。`, run: ({ id, on }) => { const m = modules.get(id); if (!m) throw new Error('沒有這個功能'); if (m.required && !on) throw new Error(`「${m.name}」是芝芝運作需要的，不能收起來`); setOn(id, on); return { message: `已${on ? '打開' : '收起'}「${m.name}」` }; } }
];
