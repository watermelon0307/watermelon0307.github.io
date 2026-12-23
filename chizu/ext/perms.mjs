// 外掛的權限：認得哪些、用白話怎麼說、現在能不能用。沒有寫在說明書裡的一律不行；寫了的，使用者可以一項一項關。
//
//   read:note　create:task　update:event　delete:task　　讀、建立、修改、刪除某一種內容
//   net:api.example.com　net:@url　　　　　　　　　　　　連到這個網站；@url 是使用者在設定欄位 url 填的那個網站
//   tool:create_task　　　　　　　　　　　　　　　　　　使用芝芝的某個工具（工具自己的權限也會再檢查一次）
//   ai　notify　clipboard　save　open　　　　　　　　　　問 AI、通知、複製、存檔、打開頁面
const ACTS = {
  ai: ['請 AI 幫忙寫或整理', '會用到你設定的模型和額度', 'sparkles', 'mid'], notify: ['傳通知給你', '', 'bell', 'low'], clipboard: ['把文字放進剪貼簿', '只能放進去，不能讀你複製了什麼', 'copy', 'low'],
  save: ['存檔到這台裝置', '每次都是下載，不會動到其他檔案', 'download', 'low'], open: ['打開芝芝的頁面或網址', '', 'arrow-square-out', 'low']
};
const DATA = { read: ['讀取', '看得到內容', 'eye', 'low'], create: ['新增', '', 'plus', 'low'], update: ['修改', '改之前會先問你', 'pencil', 'mid'], delete: ['刪除', '一定會先問你，放進垃圾桶，救得回來', 'trash', 'high'] };
// 健康、證件、密碼這些寫了也不給；外掛自己的紀錄也不能互相看
export const NEVER = new Set(['health', 'vault', 'password', 'idcard', 'secret', 'ext', 'extdata', 'persona', 'chat', 'convo']);
const HOST = /^(?=.{4,200}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/;

export function parsePerm(id) {
  const s = String(id || '').trim(); if (Object.prototype.hasOwnProperty.call(ACTS, s)) return { id: s, type: 'act', act: s };
  const m = /^([a-z]+):(.+)$/.exec(s); if (!m) return null; const [, head, rest] = m;
  if (Object.prototype.hasOwnProperty.call(DATA, head)) return /^[a-z][a-zA-Z0-9]{1,30}$/.test(rest) && !NEVER.has(rest) ? { id: s, type: 'data', act: head, kind: rest } : null;
  if (head === 'net') { const host = rest.toLowerCase(); return /^@[a-z][a-zA-Z0-9]{0,39}$/.test(rest) ? { id: 'net:' + rest, type: 'net', host: rest } : HOST.test(host) && !/^(localhost|.*\.local|.*\.internal)$/.test(host) ? { id: 'net:' + host, type: 'net', host } : null; }
  return head === 'tool' && /^[a-z][a-z0-9_]{1,63}$/.test(rest) ? { id: s, type: 'tool', tool: rest } : null;
}
/** 給人看的說法。names：{ kind(id)→名稱, tool(name)→名稱, host(@欄位)→網站 }，拿不到時顯示原本的代號 */
export function sayPerm(id, names = {}) {
  const p = typeof id === 'string' ? parsePerm(id) : id; if (!p) return { title: String(id), note: '不認得的權限', icon: 'circle-help', level: 'high' };
  if (p.type === 'act') { const [title, note, icon, level] = ACTS[p.act]; return { title, note, icon, level }; }
  if (p.type === 'data') { const [verb, note, icon, level] = DATA[p.act]; return { title: `${verb}${names.kind?.(p.kind) || p.kind}`, note, icon, level }; }
  if (p.type === 'net') { const host = p.host[0] === '@' ? names.host?.(p.host) : p.host; return { title: host ? `連到 ${host}` : '連到你填的網址', note: '只能連這個網站，不會帶你的登入狀態', icon: 'globe', level: 'mid' }; }
  return { title: `使用「${names.tool?.(p.tool) || p.tool}」`, note: '每次用之前會照這個工具的權限問你', icon: 'wrench', level: 'mid' };
}

export const STATES = { on: '允許', ask: '先問我', off: '不行' };
const ASK_FIRST = (p) => p.type === 'tool' || p.act === 'update' || p.act === 'delete' || p.act === 'ai';
export const defaultState = (id) => { const p = parsePerm(id); return !p ? 'off' : ASK_FIRST(p) ? 'ask' : 'on'; };
/** 可以選的狀態：刪除和使用工具不能設成「一直允許」 */
export const choices = (id) => { const p = parsePerm(id); return !p ? ['off'] : p.act === 'delete' || p.type === 'tool' ? ['ask', 'off'] : ['on', 'ask', 'off']; };
export const defaultGrants = (perms) => Object.fromEntries((perms || []).map((p) => [p.id, defaultState(p.id)]));
/** 現在能不能做 → 'on' | 'ask' | 'off' | 'none'（說明書沒寫） */
export function stateOf(manifest, grants, id) {
  if (!manifest.permissions?.some((p) => p.id === id)) return 'none';
  const s = grants?.[id]; return choices(id).includes(s) ? s : s === 'on' ? 'ask' : defaultState(id);
}
/** 新版比舊版多要了哪些 */
export const addedPerms = (before, next) => { const had = new Set((before?.permissions || []).map((p) => p.id)); return (next?.permissions || []).filter((p) => !had.has(p.id)); };
/** 更新後的設定：原本的照舊，多出來的用預設值，不要的拿掉 */
export const carryGrants = (grants, next) => Object.fromEntries((next.permissions || []).map((p) => [p.id, grants?.[p.id] ?? defaultState(p.id)]));
