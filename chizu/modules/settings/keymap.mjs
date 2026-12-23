// 快捷鍵的規則：從鍵盤事件讀出組合、這個組合能不能用、跟誰撞到。畫面在 keys.mjs。
import { commandList, tools, defineCommand, runTool, isOn } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { isMac, toast, alertBox } from '../../core/ui.mjs';

const ALONE = new Set(['control', 'shift', 'alt', 'meta', 'capslock', 'fn', 'os', 'altgraph', 'process', 'dead', 'unidentified', 'numlock']);
// 字母和數字看實體鍵位：Mac 的 Option 會把字母變成符號，中文輸入法也會改掉 e.key
export function comboOf(e) {
  if (ALONE.has(e.key.toLowerCase())) return ''; const c = e.code || '', key = /^Key[A-Z]$/.test(c) ? c.slice(3).toLowerCase() : /^Digit\d$/.test(c) ? c.slice(5) : e.key === ' ' ? 'space' : e.key === 'Escape' ? 'esc' : e.key.toLowerCase();
  return [(isMac ? e.metaKey : e.ctrlKey) && 'mod', isMac && e.ctrlKey && 'ctrl', e.altKey && 'alt', e.shiftKey && 'shift', key].filter(Boolean).join('+');
}
export const tidy = (combo) => { const p = String(combo).toLowerCase().split('+'), k = p.pop(); return [...['mod', 'ctrl', 'alt', 'shift'].filter((m) => p.includes(m)), k].join('+'); };
const GONE = new Set(['mod+n', 'mod+t', 'mod+w', 'mod+shift+n', 'mod+shift+t', 'mod+shift+w', 'mod+q', ...(isMac ? ['mod+h', 'mod+m', 'mod+space', 'mod+`', 'mod+tab'] : ['alt+f4', 'mod+tab', 'mod+shift+tab', 'alt+tab', 'alt+space'])]);
const FIXED = { 'mod+z': '復原', 'mod+shift+z': '重做', 'mod+y': '重做', 'mod+c': '複製', 'mod+v': '貼上', 'mod+x': '剪下', 'mod+a': '全選' };
const TAKES = { 'mod+p': '列印', 'mod+s': '儲存網頁', 'mod+f': '在頁面裡尋找', 'mod+g': '找下一個', 'mod+l': '跳到網址列', 'mod+d': '加入書籤', 'mod+r': '重新整理', 'mod+shift+r': '重新整理', 'mod+h': '瀏覽紀錄', 'mod+j': '下載項目', 'mod+o': '開啟檔案', 'mod+u': '看原始碼', 'f1': '說明', 'f3': '尋找', 'f5': '重新整理', 'f6': '網址列', 'f11': '全螢幕', 'f12': '開發人員工具' };
const EDITING = new Set(['esc', 'enter', 'tab', 'backspace', 'delete', 'space', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'home', 'end', 'pageup', 'pagedown']);

export const keysOf = (c, custom = settings.get('keys.custom', {})) => { const own = custom[c.id]; return own === '' ? [] : own ? [own] : [].concat(c.keys || []); };
export const flowKeys = () => store.all('flow').filter((f) => f.trigger?.type === 'hotkey' && f.trigger.keys).map((f) => ({ id: f.id, title: f.title || '未命名流程', icon: f.icon || 'workflow', keys: f.trigger.keys, flow: true }));
export const takenBy = (combo, self) => [...commandList(), ...flowKeys()].find((c) => c.id !== self && (c.flow ? [c.keys] : keysOf(c)).some((k) => tidy(k) === combo)) || null;
// → { level: 'ok' | 'warn' | 'bad', text, other }；bad 不能存（other 有值時可以搶過來）
export function judge(combo, self) {
  const parts = combo.split('+'), key = parts.at(-1), plain = !parts.some((p) => ['mod', 'ctrl', 'alt'].includes(p));
  if (!key || parts.includes('ctrl')) return { level: 'bad', text: '在 Mac 上請用 ⌘ 或 ⌥ 搭配一個鍵。' };
  if (GONE.has(combo)) return { level: 'bad', text: '這個組合被瀏覽器自己用掉了，芝芝收不到。' };
  if (FIXED[combo]) return { level: 'bad', text: `這個是「${FIXED[combo]}」，不能改。` };
  if (plain && EDITING.has(key)) return { level: 'bad', text: '這個鍵打字和操作都要用，請搭配 Ctrl、Alt 或 Shift。'.replace('Ctrl、Alt', isMac ? '⌘、⌥' : 'Ctrl、Alt') };
  const other = takenBy(combo, self); if (other) return { level: 'bad', text: `已經是「${other.title}」的快捷鍵。`, other };
  if (TAKES[combo]) return { level: 'warn', text: `會蓋掉瀏覽器的「${TAKES[combo]}」。` };
  if (plain && !/^f\d+$/.test(key)) return { level: 'warn', text: '只有一個鍵：沒有在打字時按到就會執行。' };
  return { level: 'ok', text: '可以用。' };
}
export const setKeys = (id, combo) => settings.set('keys.custom', (v = {}) => { const n = { ...v }; if (combo === undefined) delete n[id]; else n[id] = combo; return n; });

// 工具也能綁快捷鍵：只有不用填東西、不會刪除或送出去的才行（按錯了也不會出事）
export const bindable = () => [...tools.values()].filter((t) => isOn(t.module || '') !== false && !t.params?.required?.length && ['read', 'create', 'update'].includes(t.perm) && !t.always && !t.hidden);
export const toolCommand = (t) => ({ id: 'tool:' + t.name, title: t.title, icon: t.icon || 'wand-sparkles', module: t.module, keywords: t.keywords || t.desc, tool: true, run: async () => { try { const r = await runTool(t.name, {}, { source: 'user' }); if (r.open) go(r.open); const m = r.message || '做好了'; if (m.length > 60 || m.includes('\n')) alertBox(t.title, m); else toast(m, { undo: !!r.undoId }); } catch (e) { toast(e.message, { tone: 'warn' }); } } });
// 開機時把綁過的工具登記回來，不然快捷鍵不會動
export function restoreToolKeys() { for (const id of Object.keys(settings.peek('keys.custom', {}))) if (id.startsWith('tool:')) { const t = tools.get(id.slice(5)); if (t) defineCommand(toolCommand(t)); } }
