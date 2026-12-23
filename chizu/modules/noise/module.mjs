import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

const player = () => import('./player.mjs');
// 沒在播就不用下載狀態列：第一次有聲音時播放器會叫一聲
const heard = typeof addEventListener === 'function' ? new Promise((ok) => addEventListener('chizu-noise', ok, { once: true })) : Promise.resolve();

export default defineModule({
  id: 'noise', name: '白噪音', en: 'Noise', icon: 'waves', tint: 'sea', group: 'small', order: 23, base: import.meta.url, desc: '雨聲、咖啡店、壁爐，自己調', keywords: '環境音 雨聲 放鬆 助眠 海浪 白噪音 專心 睡覺',
  commands: [
    { id: 'noise.toggle', title: '播放／停止白噪音', icon: 'waves', keywords: '環境音 雨聲 播放 停止', run: () => player().then((m) => m.toggleNoise()) },
    { id: 'noise.open', title: '調白噪音', icon: 'sliders-vertical', keywords: '環境音 混音 組合', run: () => go('#/noise') }
  ],
  tools: () => import('./late.mjs').then((m) => m.tools),
  widgets: [{ id: 'noise.quick', title: '白噪音', desc: '點一下就放', icon: 'waves', sizes: ['s', 'm'], load: () => import('./quick.mjs').then((m) => m.Quick) }],
  slots: { status: { load: () => heard.then(() => import('./quick.mjs')).then((m) => m.Status), order: 6 } }
});
