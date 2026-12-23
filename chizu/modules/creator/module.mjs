import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

export default defineModule({
  id: 'creator', name: '創作工坊', en: 'Creator', icon: 'mask-happy', tint: 'strawberry', group: 'make', order: 9, base: import.meta.url, desc: '角色、世界觀、企劃書、直播與影片、創作紀錄', keywords: 'OC 角色 人設 世界觀 GDD 遊戲企劃 VTuber 直播 影片 腳本 委託 著作權 靈感 設定集',
  load: () => import('./view.mjs'), tools: () => import('./tools.mjs').then((m) => m.tools), samples: { load: () => import('./samples.mjs').then((m) => m.samples) },
  kinds: [
    { kind: 'stream', name: '直播企劃', icon: 'radio', color: 'strawberry', route: (o) => '#/creator/live/' + o.id, text: (o) => [o.title, o.goal, ...(o.rundown || []).flatMap((r) => [r.title, r.note]), ...(o.replies || []).map((r) => r.text)].filter(Boolean).join('\n'), sub: (o) => `${o.date || ''} ${o.time || ''}`.trim(), when: (o) => o.date, defaults: () => ({ rundown: [], replies: [], items: [], scene: {}, workId: null, run: null }) },
    { kind: 'vidplan', name: '影片企劃', icon: 'clapperboard', color: 'caramel', route: (o) => '#/creator/video/' + o.id, text: (o) => [o.title, o.hook, o.script, ...(o.outline || []).map((x) => x.text)].filter(Boolean).join('\n'), sub: (o) => o.hook || '', defaults: () => ({ step: 'idea', outline: [], shoot: [], post: [], names: [], script: '', workId: null }) },
    { kind: 'proof', name: '創作紀錄', icon: 'fingerprint', color: 'gray', route: (o) => `#/creator/w/${o.workId}/rights`, text: (o) => [o.title, o.note].filter(Boolean).join('\n'), sub: (o) => o.note || '', defaults: () => ({ items: [], files: [] }) }
  ],
  widgets: [{ id: 'creator.who', title: '今天的角色', desc: '每天換一位，順便想想他', icon: 'user-round', sizes: ['s', 'm'], load: () => import('./widget.mjs').then((m) => m.TodayWho) }, { id: 'creator.work', title: '正在做的作品', desc: '最近改過的那一個', icon: 'book-image', sizes: ['s', 'm'], load: () => import('./widget.mjs').then((m) => m.NowWork) }],
  commands: [
    { id: 'creator.who', title: '新增角色', icon: 'user-round', keywords: 'OC 人設', run: async () => { const p = await (await import('./who-edit.mjs')).addWho({}); if (p) go('#/creator/who/' + p.id); } },
    { id: 'creator.work', title: '新作品', icon: 'book-image', keywords: '世界觀 遊戲 漫畫 小說', run: async () => { go('#/creator'); (await import('./home.mjs')).addWork(); } },
    { id: 'creator.spark', title: '抽靈感', icon: 'dices', keywords: '故事 開頭 抽卡', run: () => go('#/creator/spark') }
  ]
});
