import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

const linesOf = (o) => (o.doc?.nodes || []).flatMap((n) => [n.data?.place, n.data?.title, n.data?.ask, ...(n.data?.lines || []).map((l) => l.text), ...(n.data?.options || []).map((x) => x.text)]);
export default defineModule({
  id: 'story', name: '劇情與分鏡', en: 'Story', icon: 'film-slate', tint: 'taro', group: 'make', order: 10, base: import.meta.url, desc: '分支劇情可以試玩，分鏡播成動態腳本，動畫存成 GIF', keywords: '分鏡 劇情 分支 多結局 視覺小說 Twine Renpy Yarn 動畫 關鍵影格 動態腳本 storyboard',
  load: () => import('./view.mjs'),
  kinds: [
    { kind: 'story', name: '劇情', icon: 'split', color: 'taro', route: (o) => '#/story/s/' + o.id, text: (o) => [o.title, ...linesOf(o)].filter(Boolean).join('\n'), sub: (o) => `${(o.doc?.nodes || []).filter((n) => n.type === 'end').length} 個結局`, defaults: () => ({ workId: null, vars: [], doc: { nodes: [], edges: [] }, seen: [] }) },
    { kind: 'shots', name: '分鏡', icon: 'clapperboard', color: 'caramel', route: (o) => '#/story/b/' + o.id, text: (o) => [o.title, ...(o.shots || []).flatMap((s) => [s.scene, s.act, s.line, s.sound])].filter(Boolean).join('\n'), sub: (o) => `${(o.shots || []).length} 格`, defaults: () => ({ workId: null, ratio: '16:9', shots: [] }) },
    { kind: 'motion', name: '動畫', icon: 'film', color: 'sea', route: (o) => '#/story/m/' + o.id, text: (o) => [o.title, ...(o.layers || []).map((l) => l.name)].filter(Boolean).join('\n'), sub: (o) => `${o.length || 0} 秒`, defaults: () => ({ workId: null, w: 1280, h: 720, fps: 24, length: 3, bg: '#ffffff', layers: [] }) }
  ],
  tools: () => import('./tools.mjs').then((m) => m.tools),
  samples: { load: () => import('./samples.mjs').then((m) => m.samples) },
  commands: [
    { id: 'story.new', title: '新的分支劇情', icon: 'split', keywords: '視覺小說 劇本 選項 結局', run: () => go('#/story/new/story') },
    { id: 'story.board', title: '新的分鏡', icon: 'clapperboard', keywords: '動態腳本 storyboard 鏡頭', run: () => go('#/story/new/shots') },
    { id: 'story.motion', title: '新的動畫', icon: 'film', keywords: '關鍵影格 GIF 動圖', run: () => go('#/story/new/motion') }
  ]
});
