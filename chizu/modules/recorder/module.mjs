import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

// 沒在錄音就不用下載狀態列和鎖定畫面：錄音機開始時會叫一聲
const used = typeof addEventListener === 'function' ? new Promise((ok) => addEventListener('chizu-rec', ok, { once: true })) : Promise.resolve();
/** 上次分頁關掉、當掉時沒存完的錄音，開機後安靜地接回來 */
async function bringBack() {
  const { ready } = await import('../../core/store.mjs'); await ready; const { leftovers } = await import('./keep.mjs'); if (!(await leftovers()).length) return;
  const [{ rescue }, { toast }, { clock }] = await Promise.all([import('./data.mjs'), import('../../core/ui.mjs'), import('../media/logic.mjs')]), got = await rescue(); if (got.length) toast(`找回一段沒存完的錄音，${clock(got[0].duration)}`, { icon: 'mic', action: { label: '看看', run: () => go('#/recorder/' + got[0].id) } });
}

export default defineModule({
  id: 'recorder', name: '錄音筆', en: 'Recorder', icon: 'record', tint: 'strawberry', group: 'small', order: 8, base: import.meta.url, desc: '按一下就錄，邊錄邊有文字', keywords: '錄音 會議錄音 訪談 語音備忘錄 剪輯 降噪 轉檔', alias: ['錄音機', '語音備忘錄'],
  onBoot: () => { if (typeof indexedDB !== 'undefined') setTimeout(() => bringBack().catch((e) => console.error('錄音沒救回來', e)), 1500); },
  samples: () => import('./samples.mjs').then((m) => m.addSample()),
  commands: [{ id: 'recorder.start', title: '開始錄音', icon: 'mic', keywords: '錄音 錄下來 會議', run: () => { go('#/recorder'); return import('./desk.mjs').then((m) => m.start()); } }],
  tools: () => import('./late.mjs').then((m) => m.tools),
  widgets: [{ id: 'recorder.quick', title: '一鍵錄音', desc: '按一下就錄', icon: 'mic', sizes: ['s', 'm'], load: () => import('./quick.mjs').then((m) => m.Quick) }],
  slots: { status: { load: () => used.then(() => import('./quick.mjs')).then((m) => m.Status), order: 2 }, overlay: { load: () => used.then(() => import('./lock.mjs')), order: 40 } }
});
