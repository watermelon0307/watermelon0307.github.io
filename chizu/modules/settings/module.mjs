import { defineModule, settled } from '../../core/registry.mjs';
import { effect } from '../../core/lib.mjs';
import { go } from '../../core/router.mjs';
import { OWN, findSettings, hashOf, atOf } from './sections.mjs';
import { lockCfg, locked, lockNow, startLock } from './lock.mjs';

// 沒有設鎖的人不用下載鎖的畫面；設好了就先備著，要鎖的那一刻才不會空著
const wanted = new Promise((ok) => { const off = effect(() => { if (lockCfg.value.on || locked.value) { ok(); queueMicrotask(() => off()); } }); });
startLock();                                                                        // 越早開始越好：鎖著的時候按鍵不能傳到底下
export default defineModule({
  id: 'settings', name: '設定', en: 'Settings', icon: 'gear-six', group: 'system', order: 2, base: import.meta.url, required: true, desc: '語言、時間、提醒、隱私與快捷鍵', keywords: '偏好 選項 快捷鍵 上鎖 通知 時區',
  load: () => import('./view.mjs'), settings: OWN, tools: () => import('./tools.mjs').then((m) => m.settingTools),
  commands: [
    { id: 'settings', title: '打開設定', icon: 'settings', keys: 'mod+,', keywords: '偏好 選項', run: () => go('#/settings') },
    { id: 'keys', title: '看全部快捷鍵', icon: 'keyboard', keywords: '熱鍵 組合鍵', run: () => go('#/settings/keys') },
    { id: 'lock', title: '現在就上鎖', icon: 'lock', keys: 'alt+l', keywords: '鎖定 隱私 密碼', anywhere: true, when: () => lockCfg.value.on, run: () => lockNow(true) }
  ],
  finders: [{ id: 'settings', title: '設定', order: 40, run: (q) => (q.trim().length < 2 ? [] : findSettings(q, 5).map((h) => ({ id: 'set-' + h.s.id + h.title, icon: h.s.icon, title: h.title, sub: h.item ? `設定・${h.s.title}` : '設定', run: () => go(hashOf(h.s.id, atOf(h.item))) }))) }],
  slots: { overlay: { load: () => wanted.then(() => import('./lock-view.mjs')), order: 99 } },
  // 使用者替工具設的快捷鍵：工具都登記好才接得上
  onBoot: () => settled.then(() => import('./keymap.mjs')).then((m) => m.restoreToolKeys())
});
