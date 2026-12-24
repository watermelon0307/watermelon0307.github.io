import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { fmtRelDay, dateOf, timeOf } from '../../core/time.mjs';

export default defineModule({
  id: 'history', name: '時光機', en: 'History', icon: 'clock-counter-clockwise', tint: 'taro', group: 'system', order: 5, base: import.meta.url, desc: '回到之前的樣子', keywords: '版本 復原 歷史',
  tools: [{ name: 'save_checkpoint', title: '現在留一份', icon: 'bookmark', perm: 'create', keywords: '快照 備份 時光機 存檔點', desc: '把現在所有內容留一份在時光機，之後可以整個回到這個時候。大改之前用。', params: { type: 'object', properties: { name: { type: 'string', title: '名字' } } }, brief: (a) => a.name || '', match: (t) => (/^(幫我)?(現在)?(留一份|存一份|做個快照|建立快照|留個存檔點)(快照)?[。.]?$/.test(t.trim()) ? { args: {}, score: 0.95 } : null),
    async run({ name }) { const c = await (await import('../../core/checkpoint.mjs')).checkpoint(name?.trim() || '自己留的', { keep: true }); return { message: `留好了：${fmtRelDay(dateOf(c.at))} ${timeOf(c.at)}，${c.count} 筆`, open: '#/history/days' }; } }],
  commands: [{ id: 'history.open', title: '回到之前的樣子', icon: 'clock-counter-clockwise', keywords: '時光機 版本 復原 還原 歷史 剛才', run: () => go('#/history') }],
  onBoot() { setTimeout(() => import('../../core/checkpoint.mjs').then((c) => c.daily()), 15000); }
});
