// 工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。
import { PRESETS, SOUNDS } from './sounds.mjs';

const tools = () => import('./tools.mjs');
const names = SOUNDS.map((s) => s.name).join('、'), combos = PRESETS.map((p) => p.name).join('、');

const list = [
  {
    name: 'play_noise', title: '播放白噪音', perm: 'create', icon: 'waves', core: true, keywords: '環境音 雨聲 海浪 壁爐 助眠 背景音',
    desc: `播放背景環境音，可以指定幾分鐘後慢慢停掉。sound 填一種聲音或組合的名字；要自己混就用 mix。聲音有：${names}。內建組合有：${combos}。使用者存過的組合也可以用名字叫。都不填就放上次的。`,
    params: { type: 'object', properties: { sound: { type: 'string', title: '聲音或組合的名字' }, mix: { type: 'array', title: '自己混的聲音', items: { type: 'object', properties: { sound: { type: 'string', title: '聲音', description: '聲音的名字' }, volume: { type: 'number', title: '音量', minimum: 0, maximum: 1 } }, required: ['sound'] } }, minutes: { type: 'integer', title: '幾分鐘後停', minimum: 1, maximum: 720 }, volume: { type: 'number', title: '總音量', description: '0 到 1', minimum: 0, maximum: 1 } } },
    brief: (a) => `播放「${a.sound || (a.mix || []).map((m) => m.sound).join('、') || '上次的聲音'}」${a.minutes ? `，${a.minutes} 分鐘後停` : ''}`, match: async (t) => (await tools()).matchPlay(t), run: async (a) => (await tools()).play(a)
  },
  { name: 'stop_noise', title: '停掉白噪音', perm: 'create', icon: 'volume-x', keywords: '關掉 停止 安靜', desc: '把正在播的背景環境音慢慢關掉。', params: { type: 'object', properties: {} }, brief: () => '停掉白噪音', match: async (t) => (await tools()).matchStop(t), run: async () => (await tools()).stop() }
];
export { list as tools };
