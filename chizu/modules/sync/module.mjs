import { defineModule } from '../../core/registry.mjs';
import { store, ready } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { go } from '../../core/router.mjs';
import { addReminders } from '../../core/remind.mjs';
import { matchTool } from './words.mjs';

const S = { type: 'string' }, run = (name) => async (a, ctx) => (await import('./tools.mjs'))[name](a, ctx), obj = (properties = {}, required = []) => ({ type: 'object', properties, required });
export default defineModule({
  id: 'sync', name: '同步與備份', en: 'Sync', icon: 'cloud-arrow-up', tint: 'sea', group: 'system', order: 4, base: import.meta.url, desc: '備份、搬家、WebDAV、Obsidian、S3', keywords: '備份 匯出 匯入 同步 WebDAV NAS 還原 搬家 Notion Obsidian 雲端 加密 P2P',
  // 兩邊改到同一處時留下的那一份，會跟著同步，所以在哪一台處理都可以
  kinds: [{ kind: 'conflict', name: '同步衝突', icon: 'git-compare', linkable: false, recent: false, route: (o) => '#/sync/conflict/' + o.objectId, text: () => '', defaults: { objectId: null, objectKind: null, path: '', was: null, a: null, b: null, both: false } }],
  badge: () => new Set(store.all('conflict').map((c) => c.objectId)).size,
  tools: [
    { name: 'backup_now', title: '現在備份', icon: 'cloud-arrow-up', perm: 'external', keywords: '備份 存起來 上傳', desc: '把改過的內容放到使用者設定好的每個地點，並留一個還原點。還沒有地點時會說明怎麼加。', params: obj(), match: matchTool('backup_now'), run: run('backupNow') },
    { name: 'sync_now', title: '現在同步', icon: 'refresh-cw', perm: 'external', keywords: '同步 更新 別台', desc: '和其他裝置交換改動：收進別台改的，也放上這台改的。', params: obj(), match: matchTool('sync_now'), run: run('syncNow') },
    { name: 'sync_obsidian', title: '把筆記寫到 Obsidian', icon: 'file-text', perm: 'external', keywords: 'obsidian markdown 筆記 同步', desc: '把筆記寫成 Obsidian 筆記庫裡的 Markdown。需要先加過 Obsidian 地點。', params: obj(), match: matchTool('sync_obsidian'), run: run('syncNotes') },
    { name: 'list_backups', title: '看有哪些備份', icon: 'history', perm: 'read', keywords: '還原點 備份 時間 清單', desc: '列出可以回去的時間點：這台裝置的還原點，和放在各地點的備份。', params: obj({ limit: { type: 'number', description: '最多幾個，預設 10' } }), match: matchTool('list_backups'), run: run('listBackups') },
    { name: 'restore_backup', title: '從備份還原', icon: 'undo-2', perm: 'update', always: true, keywords: '還原 救回 回到 以前', desc: '從某一份備份放回不見的內容。一定會先列出要放回什麼，使用者同意才做；預設只放回不見的，不蓋掉現在的。', params: obj({ backup: { ...S, description: 'list_backups 給的編號；不給就用最近一份' }, find: { ...S, description: '只放回標題含這些字的' }, overwrite: { type: 'boolean', description: '後來改過的也改回當時的樣子，預設不改' } }), match: matchTool('restore_backup'), brief: (a) => a.find || '最近一份備份', preview: async (a) => (await import('./tools.mjs')).previewRestore(a), run: run('restoreBackup') },
    { name: 'import_data', title: '從別的 App 搬進來', icon: 'import', perm: 'create', keywords: '匯入 搬家 notion obsidian flomo keep', desc: '打開搬家的畫面：Notion、Obsidian、Logseq、幕布、flomo、Memos、行事曆、Google Keep、Markdown、CSV、餘溫。檔案要使用者自己選。', params: obj({ from: { ...S, description: '來源：notion obsidian logseq mubu flomo memos ics keep markdown csv warmth chizu' } }), match: matchTool('import_data'), run: run('importData') },
    { name: 'export_data', title: '把資料帶走', icon: 'export', perm: 'read', keywords: '匯出 下載 markdown ics csv', desc: '在這台裝置上把內容打包成檔案，讓使用者下載。', params: obj({ format: { ...S, enum: ['all', 'markdown', 'ics', 'csv'], description: 'all 全部一個檔、markdown 筆記、ics 行事曆、csv 表格' } }), match: matchTool('export_data'), run: run('exportData') }
  ],
  commands: [
    { id: 'sync.now', title: '現在備份', icon: 'cloud-arrow-up', keywords: '同步 上傳 存檔', run: async () => (await import('./tools.mjs')).pressBackup() }, { id: 'sync.import', title: '從別的 App 搬進來', icon: 'import', keywords: '匯入 搬家 notion obsidian flomo keep 幕布 logseq 餘溫', run: () => go('#/sync/import') },
    { id: 'sync.export', title: '把資料帶走', icon: 'export', keywords: '匯出 下載 markdown csv ics 備份檔', run: () => go('#/sync/export') }, { id: 'sync.restore', title: '回到以前', icon: 'history', keywords: '還原 救回 還原點', run: () => go('#/sync/restore') }, { id: 'sync.peer', title: '傳到另一台', icon: 'smartphone', keywords: 'p2p wifi 直接傳 qr 換手機', run: () => go('#/sync/peer') }
  ],
  widgets: [{ id: 'sync.last', title: '上次備份', desc: '現在安不安全、上次是什麼時候', icon: 'cloud-arrow-up', sizes: ['s', 'm'], load: () => import('./widget.mjs').then((m) => m.LastBackup) }],
  onBoot() {
    addReminders('sync', async (range) => (await import('./nudge.mjs')).due(range));
    ready.then(() => setTimeout(async () => { if (settings.peek('sync.on')) (await import('../../sync/index.mjs')).startSync(); else (await import('./nudge.mjs')).consider(); }, 1500));
  }
});
