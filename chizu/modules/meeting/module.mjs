// 會議：開會前排議程，開會中看時間、隨手記，開會後變成待辦。畫面和規則打開才載。
import { defineModule } from '../../core/registry.mjs';
import { effect } from '../../core/lib.mjs';
import { store, ready } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { wordsOf } from './parts.mjs';

const anyLive = () => store.all('meeting', { archived: false }).some((m) => m.state === 'live');
// 沒有會議在開的時候，頂端那一顆不用載
let open; const running = new Promise((ok) => { open = ok; });

export default defineModule({
  id: 'meeting', name: '會議', en: 'Meeting', icon: 'users-three', tint: 'sea', group: 'ai', order: 6, base: import.meta.url, desc: '議程、計時、投票、決定與行動事項', keywords: '會議 會議室 開會 議程 會議紀錄 紀要 決議 投票 提問 白板 逐字稿 週會',
  kinds: [{ kind: 'meeting', name: '會議', icon: 'users-three', color: 'sea', route: (o) => '#/meeting/' + o.id, text: wordsOf, defaults: { state: 'plan', people: [], agenda: [], prep: [], entries: [], polls: [], asks: [], recordings: [] } }],
  commands: [
    { id: 'meeting.new', title: '新會議', icon: 'users-three', keywords: '開會 議程 排會議', run: () => go('#/meeting/new') },
    { id: 'meeting.decisions', title: '翻會議的決定', icon: 'gavel', keywords: '決議 為什麼 原因', run: () => go('#/meeting/decisions') }
  ],
  tools: () => import('./late.mjs').then((m) => m.tools),
  widgets: [{ id: 'meeting.next', title: '下一場會議', desc: '什麼時候、還有什麼沒準備', icon: 'users-three', sizes: ['s', 'm'], load: () => import('./widget.mjs') }],
  slots: { status: { load: () => running.then(() => import('./status.mjs')), order: 1 } },
  onBoot() { ready.then(() => { const off = effect(() => { if (anyLive()) { open(); queueMicrotask(() => off()); } }); }); },
  samples: async (ctx) => (await import('./samples.mjs')).addMeetingSamples(ctx)
});
