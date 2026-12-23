// 服務的登錄處：每個服務一檔（services/*.mjs），這裡負責整理格式、把每個動作變成 Flow 的節點。
// 格式：
//   { id, name, logo（icons/brands.mjs 的 id）, icon（沒有標誌時用）, group, desc（一句話，說用途）, hosts:[固定的主機], how:'direct'|'mcp'|'folder'|'local', cors:'ok'|'needs-setup'|'blocked',
//     prep（連之前要先準備什麼，一句話）, why（能不能從網頁直接連的說明）, can:['mail'|'calendar'|'message'…]（除了自己的動作還能做什麼）,
//     auth:{ type:'token'|'basic'|'oauth'|'url'|'none', fields:[Field＋secret:true], help:[步驟], oauth:{ provider, scopes } },
//     tidy(config)→整理過的設定, hostsOf(config)→[主機], errors:{ 狀態碼: 說法 }, corsHelp:{ message, steps, copy, kind }, other:[{ title, text, open }]（連不上時的其他辦法）,
//     test(conn)→{ who, note, warn }（不行就丟 ConnectError）, actions:[Action], files:{ list, get, put, remove, mkdir, putMany?, tryWrite? }, sign(conn, url)→標頭, revoke(conn) }
//   Action = { id, name, desc, icon, level, fields, outputs, once, keywords, run(conn, params, { signal, log, progress })→輸出, preview(params, conn)→文字 }
//   help 的步驟 = '文字' 或 { text, link:{ label, url }, copy:文字或函式, code:文字或函式 }
import { defineNode } from '../flow/registry.mjs';

export const GROUPS = [
  { id: 'files', name: '檔案與備份' }, { id: 'notes', name: '筆記' }, { id: 'plan', name: '日曆與信件' },
  { id: 'send', name: '通知與訊息' }, { id: 'life', name: '訂閱與家裡' }, { id: 'dev', name: '開發與 AI' }
];
export const LEVELS = ['read', 'create', 'update', 'delete', 'share', 'external'];
export const LEVEL_NAMES = { read: '讀取', create: '建立', update: '修改', delete: '刪除', share: '分享', external: '傳送' };

const services = new Map();
let runner = null;                                                                 // connections.mjs 接上：(service, action, ctx) → 結果
export const setRunner = (fn) => { runner = fn; };
export const serviceOf = (id) => services.get(id) || null;
export const serviceList = () => [...services.values()];

export function defineService(def) {
  const s = { icon: 'plug', group: 'dev', desc: '', hosts: [], how: 'direct', cors: 'ok', can: [], actions: [], errors: {}, ...def };
  s.auth = { type: 'none', fields: [], help: [], ...def.auth };
  s.actions = s.actions.map((a) => ({ icon: s.icon, level: 'read', desc: '', fields: [], outputs: [], ...a }));
  if (s.files && !s.can.includes('files')) s.can = [...s.can, 'files'];
  services.set(s.id, s);
  s.actions.forEach((a) => defineNode(nodeOf(s, a)));
  return s;
}
export const actionOf = (serviceId, actionId) => serviceOf(serviceId)?.actions.find((a) => a.id === actionId) || null;

function nodeOf(s, a) {
  return {
    type: `service.${s.id}.${a.id}`, name: a.name, desc: a.desc || `${s.name}：${a.name}`, icon: a.icon, logo: s.logo, service: s.id, group: a.level === 'read' ? 'data' : 'action', keywords: `${s.name} ${s.id} ${a.keywords || ''}`,
    fields: [{ id: 'connection', label: `用哪個 ${s.name}`, type: 'connection', service: s.id, required: true, hint: '在「第三方連接」連好的帳號' }, ...a.fields],
    outputs: a.outputs, perm: permOf(s.id, a.level), level: a.level, once: a.once ?? ['external', 'share'].includes(a.level),
    run: (ctx) => runner(s, a, ctx),
    preview: async (ctx) => { const { connection, ...params } = ctx.params; return a.preview ? a.preview(params) : `會在 ${s.name}「${a.name}」`; }
  };
}
// 權限代號與白話：'service.github.create' → 「GitHub：建立 issue」
export const permOf = (serviceId, level) => `service.${serviceId}.${level}`;
export function permName(perm) {
  const [, id, level] = /^service\.([\w-]+)\.(\w+)$/.exec(perm || '') || [], s = serviceOf(id);
  if (!s) return '';
  return `${s.name}：${s.actions.filter((a) => a.level === level).map((a) => a.name).join('、') || LEVEL_NAMES[level]}`;
}

// 這個服務用得到哪幾種權限、各自包含哪些動作。檔案存取也算：備份與同步會用
export function levelsOf(s) {
  const files = s.files ? { read: '讀取檔案', update: '寫入檔案', delete: '刪除檔案' } : {};
  return LEVELS.map((id) => ({ id, name: LEVEL_NAMES[id], does: [...new Set([...s.actions.filter((a) => a.level === id).map((a) => a.name), ...(files[id] && !s.actions.some((a) => a.level === id && a.file) ? [files[id]] : [])])] })).filter((l) => l.does.length);
}
// 預設只開讀取；只能送出的服務（Discord、ntfy）不開傳送就沒有意義，所以一起開
export function defaultAllow(s) { const l = levelsOf(s).map((x) => x.id); return s.allow || (l.includes('read') ? ['read'] : l); }

// 一眼看得出怎麼連：direct 直接連｜setup 要先設定｜mcp 走 MCP｜folder 選資料夾
const REACH = { direct: { label: '直接連', icon: 'check', tone: 'ok' }, setup: { label: '要先設定', icon: 'wrench', tone: 'cocoa' }, mcp: { label: '走 MCP', icon: 'plug', tone: 'taro' }, folder: { label: '選資料夾', icon: 'folder-open', tone: 'sea' } };
export function reachOf(s) {
  const id = s.reach || (s.how === 'mcp' ? 'mcp' : s.how === 'folder' ? 'folder' : s.cors === 'ok' && !s.prep ? 'direct' : 'setup');
  return { id, ...REACH[id] };
}
export const REACHES = Object.entries(REACH).map(([id, r]) => ({ id, ...r }));

// 欄位分成一般設定與機密兩包
export const fieldsOf = (s, config = {}) => s.auth.fields.filter((f) => !f.when || f.when(config));
export function splitValues(s, values) {
  const config = {}, secret = {};
  for (const f of s.auth.fields) { const v = values[f.id]; if (v === undefined) continue; if (f.secret) { if (String(v).trim()) secret[f.id] = String(v).trim(); } else config[f.id] = typeof v === 'string' ? v.trim() : v; }
  return { config, secret };
}
