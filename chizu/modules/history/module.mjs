import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { toast } from '../../core/ui/overlay.mjs';
import { fmtRelDay, dateOf, timeOf } from '../../core/time.mjs';

export default defineModule({
  id: 'history', name: '時光機', en: 'History', icon: 'clock-counter-clockwise', tint: 'taro', group: 'system', order: 5, base: import.meta.url, desc: '回到之前的樣子', keywords: '版本 復原 歷史',
  tools: [{ name: 'save_checkpoint', title: '現在留一份', icon: 'bookmark', perm: 'create', keywords: '快照 備份 時光機 存檔點', desc: '把現在所有內容留一份在時光機，之後可以整個回到這個時候。大改之前用。', params: { type: 'object', properties: { name: { type: 'string', title: '名字' } } }, brief: (a) => a.name || '', match: (t) => (/^(幫我)?(現在)?(留一份|存一份|做個快照|建立快照|留個存檔點)(快照)?[。.]?$/.test(t.trim()) ? { args: {}, score: 0.95 } : null),
    async run({ name }) { const c = await (await import('../../core/checkpoint.mjs')).checkpoint(name?.trim() || '自己留的', { keep: true }); return { message: `留好了：${fmtRelDay(dateOf(c.at))} ${timeOf(c.at)}，${c.count} 筆`, open: '#/history/days' }; } }],
  commands: [{ id: 'history.open', title: '回到之前的樣子', icon: 'clock-counter-clockwise', keywords: '時光機 版本 復原 還原 歷史 剛才', run: () => go('#/history') }],
  onBoot() {
    // 重新整理時不再啟動舊頁的自動快照。瀏覽器暫存的頁面仍可在返回後繼續。
    let closed = false;
    const leave = e => {
      if (!e.persisted) { closed = true; clearTimeout(timer); removeEventListener('pagehide', leave); }
    };
    const timer = setTimeout(async () => {
      try {
        const { daily } = await import('../../core/checkpoint.mjs');
        if (!closed) await daily();
      } catch (error) {
        if (!closed) {
          console.warn('自動快照未完成', error);
          toast('自動快照未完成，可以到時光機手動留一份。', { tone:'bad' });
        }
      } finally { removeEventListener('pagehide', leave); }
    }, 15000);
    addEventListener('pagehide', leave);
  }
});
