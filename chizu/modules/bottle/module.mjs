import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

const first = (s) => String(s || '').split('\n').map((x) => x.trim()).find(Boolean) || '';
export default defineModule({
  id: 'bottle', name: '靈感瓶', en: 'Idea bottle', icon: 'milk', tint: 'taro', group: 'small', order: 20, base: import.meta.url, desc: '隨機撈起一個舊點子', keywords: '靈感 隨機 點子 抽籤',
  // draws 被抽到幾次、drawnAt 上次抽到的時間：越久沒見到的越容易被搖出來
  kinds: [{ kind: 'idea', name: '點子', icon: 'lightbulb', color: 'taro', route: (o) => '#/bottle/' + o.id, text: (o) => [first(o.content), o.content, o.url].filter(Boolean).join('\n'), defaults: { content: '', color: 'taro', url: '', draws: 0, drawnAt: null } }],
  tools: () => import('./late.mjs').then((m) => m.tools),
  commands: [{ id: 'bottle.shake', title: '搖一搖靈感瓶', icon: 'milk', keywords: '抽點子 隨機', run: () => go('#/bottle?shake=1') }],
  widgets: [{ id: 'bottle.one', title: '靈感瓶', desc: '今天遇到的舊點子', icon: 'milk', sizes: ['s', 'm'], load: () => import('./widget.mjs').then((m) => m.One) }],
  samples({ create, at }) { const old = (d) => ({ createdAt: at(-d, '21:00') }); create('idea', { content: '所有的路燈其實都認識彼此', ...old(210) }); create('idea', { content: '一間只在下雨天開門的雜貨店', color: 'sea', ...old(120) }); create('idea', { content: '把食譜寫成情書', color: 'strawberry', ...old(64) }); create('idea', { content: '給明年的自己留一個空抽屜', color: 'cheese', ...old(31) }); create('idea', { content: '用腳步聲辨認家人的小孩', color: 'matcha', ...old(12) }); }
});
