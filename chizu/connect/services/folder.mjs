// 這台電腦上的資料夾：最簡單的備份位置，也能放在 iCloud、Dropbox、堅果雲的同步資料夾裡。
import { defineService } from '../registry.mjs';
import { folderFiles, canPickFolder } from '../folder.mjs';
import { fileActions } from '../filein.mjs';
import { fail } from '../errors.mjs';

export default defineService({
  id: 'folder', name: '本地資料夾', icon: 'folder', group: 'files', desc: '直接讀寫這台電腦上的一個資料夾', keywords: '資料夾 備份 電腦 本機 finder',
  how: 'folder', cors: 'ok',
  why: '芝芝只碰你選的那個資料夾，內容不會離開這台電腦。資料夾如果在 iCloud 或 Dropbox 裡，會由它們接著同步。',
  usable: () => (canPickFolder() ? null : fail('unsupported', '這個瀏覽器不能直接讀寫資料夾', { steps: ['在電腦上用 Chrome 或 Edge 打開芝芝', '手機可以改用 Google 雲端硬碟、Dropbox 或 WebDAV'] })),
  auth: { type: 'none', folder: true, fields: [], help: [{ text: '選一個你自己建立的資料夾。系統資料夾和整個磁碟，瀏覽器不讓網頁用。' }, { text: '瀏覽器問要不要讓網站編輯檔案時，選「每次造訪都允許」，流程才能在背景寫進去。' }] },
  test: async (conn) => { const h = await conn.folder(); const list = await folderFiles.list(conn, ''); return { who: h.name, note: `${list.length} 個項目` }; },
  files: { ...folderFiles, tryWrite: true }, actions: fileActions(folderFiles)
});
