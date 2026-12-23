import { defineModule } from '../../core/registry.mjs';
import { store, ready } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { go } from '../../core/router.mjs';
import { addReminders } from '../../core/remind.mjs';

export default defineModule({
  id: 'sync', name: '同步與備份', en: 'Sync', icon: 'cloud-arrow-up', tint: 'sea', group: 'system', order: 4, base: import.meta.url, desc: '備份、搬家、WebDAV、Obsidian、S3', keywords: '備份 匯出 匯入 同步 WebDAV NAS 還原 搬家 Notion Obsidian 雲端 加密 P2P',
  // 兩邊改到同一處時留下的那一份，會跟著同步，所以在哪一台處理都可以
  kinds: [{ kind: 'conflict', name: '同步衝突', icon: 'git-compare', linkable: false, recent: false, route: (o) => '#/sync/conflict/' + o.objectId, text: () => '', defaults: { objectId: null, objectKind: null, path: '', was: null, a: null, b: null, both: false } }],
  badge: () => new Set(store.all('conflict').map((c) => c.objectId)).size,
  tools: () => import('./late.mjs').then((m) => m.tools),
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
