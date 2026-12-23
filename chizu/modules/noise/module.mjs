import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { PRESETS, SOUNDS } from './sounds.mjs';

const player = () => import('./player.mjs'), tools = () => import('./tools.mjs');
// 沒在播就不用下載狀態列：第一次有聲音時播放器會叫一聲
const heard = typeof addEventListener === 'function' ? new Promise((ok) => addEventListener('chizu-noise', ok, { once: true })) : Promise.resolve();
const names = SOUNDS.map((s) => s.name).join('、'), combos = PRESETS.map((p) => p.name).join('、');

export default defineModule({
  id: 'noise', name: '白噪音', en: 'Noise', icon: 'waves', tint: 'sea', group: 'small', order: 23, base: import.meta.url, desc: '雨聲、咖啡店、壁爐，自己調', keywords: '環境音 雨聲 放鬆 助眠 海浪 白噪音 專心 睡覺',
  commands: [
    { id: 'noise.toggle', title: '播放／停止白噪音', icon: 'waves', keywords: '環境音 雨聲 播放 停止', run: () => player().then((m) => m.toggleNoise()) },
    { id: 'noise.open', title: '調白噪音', icon: 'sliders-vertical', keywords: '環境音 混音 組合', run: () => go('#/noise') }
  ],
  tools: [
    {
      name: 'play_noise', title: '播放白噪音', perm: 'create', icon: 'waves', core: true, keywords: '環境音 雨聲 海浪 壁爐 助眠 背景音',
      desc: `播放背景環境音，可以指定幾分鐘後慢慢停掉。sound 填一種聲音或組合的名字；要自己混就用 mix。聲音有：${names}。內建組合有：${combos}。使用者存過的組合也可以用名字叫。都不填就放上次的。`,
      params: { type: 'object', properties: { sound: { type: 'string', title: '聲音或組合的名字' }, mix: { type: 'array', title: '自己混的聲音', items: { type: 'object', properties: { sound: { type: 'string', title: '聲音', description: '聲音的名字' }, volume: { type: 'number', title: '音量', minimum: 0, maximum: 1 } }, required: ['sound'] } }, minutes: { type: 'integer', title: '幾分鐘後停', minimum: 1, maximum: 720 }, volume: { type: 'number', title: '總音量', description: '0 到 1', minimum: 0, maximum: 1 } } },
      brief: (a) => `播放「${a.sound || (a.mix || []).map((m) => m.sound).join('、') || '上次的聲音'}」${a.minutes ? `，${a.minutes} 分鐘後停` : ''}`, match: async (t) => (await tools()).matchPlay(t), run: async (a) => (await tools()).play(a)
    },
    { name: 'stop_noise', title: '停掉白噪音', perm: 'update', icon: 'volume-x', keywords: '關掉 停止 安靜', desc: '把正在播的背景環境音慢慢關掉。', params: { type: 'object', properties: {} }, brief: () => '停掉白噪音', preview: async () => (await tools()).nowText(), match: async (t) => (await tools()).matchStop(t), run: async () => (await tools()).stop() }
  ],
  widgets: [{ id: 'noise.quick', title: '白噪音', desc: '點一下就放', icon: 'waves', sizes: ['s', 'm'], load: () => import('./quick.mjs').then((m) => m.Quick) }],
  slots: { status: { load: () => heard.then(() => import('./quick.mjs')).then((m) => m.Status), order: 6 } }
});
