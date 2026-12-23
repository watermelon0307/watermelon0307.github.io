// 連到哪些地方：電腦上的資料夾、雲端硬碟。只讀連線的清單，真的打開時才載入連線的程式。
import { settings } from '../../core/settings.mjs';
import { toast } from '../../core/ui.mjs';

// 能存檔案的服務。整包連線程式很大，左邊的清單不值得為了名字就載入它
const FILES = new Set(['folder', 'obsidian', 'webdav', 'gdrive', 'dropbox', 'onedrive', 's3']);
export const links = () => settings.get('connect.list', []).filter((c) => FILES.has(c.service));
export const canPick = () => typeof globalThis.showDirectoryPicker === 'function';
export async function addComputer() {
  const c = await import('../../connect/index.mjs'); try { const folder = await c.pickFolder(); if (!folder) return null; const conn = await c.addConnection('folder', { name: folder.name, folder, allow: ['read', 'create', 'update'] }); toast(`連上「${conn.name}」了`, { icon: 'check' }); return conn.id; } catch (e) { if (e.name !== 'AbortError') toast([e.message, e.steps?.[0]].filter(Boolean).join('。'), { tone: 'bad' }); return null; }
}
