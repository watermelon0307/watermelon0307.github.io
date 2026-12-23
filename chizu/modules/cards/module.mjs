// 知識卡片。開機只載入這份設定；畫面、匯入、排程都是要用的時候才拿。
import { defineModule } from '../../core/registry.mjs';
import { signal } from '../../core/lib.mjs';
export const dueNow = signal(0);                                                     // 今天還有幾張，由 boot.mjs 在閒下來時算

export default defineModule({
  id: 'cards', name: '知識卡', en: 'Flashcards', icon: 'cards-three', tint: 'cheese', group: 'learn', order: 2, base: import.meta.url, desc: '閃卡、背單字、間隔複習', keywords: 'Anki 單字 背單字 複習 閃卡 記憶 考試 牌組 quiz',
  badge: () => dueNow.value || null,
  slots: { overlay: { load: () => import('./overlay.mjs'), order: 4 } },
  onBoot() { (globalThis.requestIdleCallback || ((f) => setTimeout(f, 1500)))(() => import('./boot.mjs').then((m) => m.watch(dueNow)).catch((e) => console.warn('知識卡的提醒沒有載入', e)), { timeout: 5000 }); },
  commands: [
    { id: 'cards-review', title: '開始複習', icon: 'cards-three', keywords: '背單字 今天的卡片 review', run: () => import('./session.mjs').then((m) => m.openReview()) },
    { id: 'cards-new', title: '新增卡片', icon: 'square-plus', keywords: '閃卡 字卡 做卡片', run: () => import('./edit.mjs').then((m) => m.openEditor()) },
    { id: 'cards-make', title: '從筆記或文字出卡', icon: 'wand-sparkles', keywords: '自動出題 筆記變卡片', run: () => import('../../core/router.mjs').then((m) => m.go('#/cards/make')) },
    { id: 'cards-import', title: '匯入牌組', icon: 'file-down', keywords: 'Anki apkg CSV Quizlet', run: () => import('../../core/router.mjs').then((m) => m.go('#/cards/import')) }
  ],
  tools: () => import('./late.mjs').then((m) => m.tools),
  widgets: [{ id: 'cards-due', title: '今天要複習', desc: '還有幾張，點一下開始', icon: 'cards-three', sizes: ['s', 'm'], load: () => import('./widgets.mjs').then((m) => m.DueWidget) }],
  settings: [{ id: 'cards', title: '知識卡', icon: 'cards-three', order: 40, load: () => import('./settings.mjs') }],
  samples: { load: () => import('./samples.mjs').then((m) => m.default) }
});
