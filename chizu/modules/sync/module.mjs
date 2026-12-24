import { defineModule } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { go } from '../../core/router.mjs';
import { effect } from '../../core/lib.mjs';
import { syncNote } from '../../shell/state.mjs';

const hot = (t, re) => (re.test(t.trim()) ? { args: {}, score: 0.95 } : null);
export default defineModule({
  id: 'sync', name: '同步與備份', en: 'Sync', icon: 'cloud-arrow-up', tint: 'sea', group: 'system', order: 4, base: import.meta.url, desc: '備份、搬家、WebDAV、Obsidian、S3', keywords: '備份 匯出 匯入 同步 WebDAV 搬家 換手機 雲端',
  tools: [
    { name: 'sync_now', title: '現在同步', icon: 'cloud-arrow-up', perm: 'external', keywords: '同步 更新 其他裝置', desc: '立刻和使用者設定好的地方同步一次。', params: { type: 'object', properties: {} }, brief: () => '', match: (t) => hot(t, /^(幫我)?(現在|立刻|馬上)?同步(一下)?[。.]?$/), async run() { if (!settings.peek('sync.to')) return { message: '還沒有設定要同步到哪裡', open: '#/sync' }; const r = await (await import('./run.mjs')).sync({ ask: true }); return { message: r?.got ? `同步好了，拿到 ${r.got} 樣新的` : '同步好了，兩邊一樣' }; } },
    { name: 'open_backup', title: '備份', icon: 'download', perm: 'read', keywords: '備份 匯出全部 搬家 換手機 還原', desc: '打開備份頁面，讓使用者把全部內容存成檔案，或放回備份。', params: { type: 'object', properties: {} }, brief: () => '', match: (t) => hot(t, /^(幫我)?(我要)?(備份|還原備份|搬到新手機|換手機)(一下|全部|資料)?[。.]?$/), run() { const l = settings.peek('backup.last'); return { message: l ? '打開備份了' : '還沒有備份過，在這裡存一份', open: '#/sync' }; } }
  ],
  commands: [{ id: 'sync.open', title: '備份與同步', icon: 'cloud-arrow-up', keywords: '備份 還原 搬家 webdav', run: () => go('#/sync') }],
  onBoot() {
    let on = false; const begin = async () => { if (on) return; on = true; const R = await import('./run.mjs'); effect(() => { const s = R.state.value; syncNote.value = !R.target() ? null : s.busy ? { text: '同步中' } : s.error ? { text: s.error.offline ? '離線中，連上再同步' : '同步停住了', bad: !s.error.offline } : settings.get('sync.last') ? { text: '已同步' } : null; }); setTimeout(R.start, 3000); };
    effect(() => { if (settings.get('sync.to')) begin(); });
  }
});
