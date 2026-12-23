import { defineModule, beforeBulk, listenLater } from '../../core/registry.mjs';
export default defineModule({
  id: 'history', name: '時光機', en: 'History', icon: 'clock-counter-clockwise', tint: 'taro', group: 'system', order: 5, base: import.meta.url, desc: '回到之前的樣子', keywords: '版本 復原 歷史 還原點 快照 備份',
  load: () => import('./view.mjs'), tools: () => import('./tools.mjs').then((m) => m.historyTools),
  commands: [{ id: 'history.point', title: '留一個還原點', icon: 'bookmark', keywords: '快照 備份 時光機 記下現在', run: () => import('./view.mjs').then((m) => m.newPoint()) }],
  onBoot() { listenLater(() => import('./keep.mjs').then((m) => m.startKeep())); beforeBulk.fn = (why) => import('./points.mjs').then((m) => m.pointBefore(why)); }
});
