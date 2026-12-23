import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

const T = (name) => (args) => import('./tools.mjs').then((m) => m.run[name](args)), M = (name) => (text) => import('./tools.mjs').then((m) => m.match[name](text));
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
  captures: [{ id: 'recorder', title: '錄音', icon: 'record', order: 55, run: ({ close } = {}) => { close?.(); go('#/recorder'); } }],
  tools: [
    { name: 'start_recording', title: '打開錄音筆', perm: 'read', icon: 'mic', keywords: '錄音 錄下來 會議錄音', desc: '打開錄音筆，準備好錄音。不會自己開始錄：一定要使用者按下錄音鍵。使用者說有其他人在場時 others 填 true。', params: { type: 'object', properties: { others: { type: 'boolean', title: '有其他人在場' } } }, brief: () => '打開錄音筆，等你按下去', match: M('start_recording'), run: T('start_recording') },
    { name: 'list_recordings', title: '找錄音', perm: 'read', icon: 'audio-lines', keywords: '錄音 列出 找', desc: '列出錄音，新的在前。query 會找名稱、標記和逐字稿。', params: { type: 'object', properties: { query: { type: 'string', title: '找什麼' }, limit: { type: 'integer', title: '最多幾段', minimum: 1, maximum: 50 } } }, brief: (a) => `找錄音${a.query ? `「${a.query}」` : ''}`, match: M('list_recordings'), run: T('list_recordings') },
    { name: 'recording_to_note', title: '錄音變成筆記', perm: 'create', icon: 'notebook-pen', keywords: '錄音 筆記 逐字稿 整理', desc: '把一段錄音變成筆記，裡面有聲音、重點、標記和逐字稿。不給 id 就用最新的一段。', params: { type: 'object', properties: { id: { type: 'string', title: '錄音編號' } } }, brief: () => '把錄音變成筆記', match: M('recording_to_note'), run: T('recording_to_note') }
  ],
  widgets: [{ id: 'recorder.quick', title: '一鍵錄音', desc: '按一下就錄', icon: 'mic', sizes: ['s', 'm'], load: () => import('./quick.mjs').then((m) => m.Quick) }],
  slots: { status: { load: () => used.then(() => import('./quick.mjs')).then((m) => m.Status), order: 2 }, overlay: { load: () => used.then(() => import('./lock.mjs')), order: 40 } }
});
