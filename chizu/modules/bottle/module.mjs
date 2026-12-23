import { defineModule } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { play } from '../../core/sound.mjs';

const first = (s) => String(s || '').split('\n').map((x) => x.trim()).find(Boolean) || '';
export default defineModule({
  id: 'bottle', name: '靈感瓶', en: 'Idea bottle', icon: 'milk', tint: 'taro', group: 'small', order: 20, base: import.meta.url, desc: '隨機撈起一個舊點子', keywords: '靈感 隨機 點子 抽籤',
  // draws 被抽到幾次、drawnAt 上次抽到的時間：越久沒見到的越容易被搖出來
  kinds: [{ kind: 'idea', name: '點子', icon: 'lightbulb', color: 'taro', route: (o) => '#/bottle/' + o.id, text: (o) => [first(o.content), o.content].filter(Boolean).join('\n'), defaults: { content: '', color: 'taro', draws: 0, drawnAt: null } }],
  tools: [
    { name: 'draw_idea', title: '搖一個舊點子', icon: 'milk', perm: 'read', keywords: '靈感瓶 抽一個點子 隨機靈感', desc: '從靈感瓶隨機拿一張以前丟進去的點子，越久沒看到的越容易抽到。count 給 2 就是抽兩張放在一起想。',
      params: { type: 'object', properties: { count: { type: 'integer', minimum: 1, maximum: 3 } } }, match: (t) => (/(抽|搖|撈|倒|來).{0,3}(一|兩|二|個|張|些)?.{0,3}(點子|靈感)|靈感瓶.{0,4}(搖|抽)/.test(t) && !/(丟|放|記|加|存)/.test(t) ? { args: { count: /兩|二|2/.test(t) ? 2 : 1 }, score: 0.88 } : null), run: async (a) => (await import('./draw.mjs')).fromTool(a) },
    { name: 'drop_idea', title: '丟進靈感瓶', icon: 'lightbulb', perm: 'create', keywords: '靈感 點子 丟進瓶子', desc: '把一句點子丟進靈感瓶，以後會隨機再遇到。使用者說「丟進靈感瓶」或只是一個還沒用處的點子時用。',
      params: { type: 'object', required: ['content'], properties: { content: { type: 'string' } } }, brief: (a) => `丟進靈感瓶：${a.content.slice(0, 30)}`, match: (t) => { const m = /^(?:請|幫我)*(?:把)?(.*?)(?:丟|放|存|記)(?:進|到|在)靈感瓶(?:裡)?[：:，,\s]*(.*)$/s.exec(t.trim()), c = m && (m[2] || m[1]).trim(); return c ? { args: { content: c }, score: 0.92 } : null; },
      run: ({ content }) => { if (!content?.trim()) throw new Error('點子是空的'); const o = store.create('idea', { content: content.trim().slice(0, 1000) }, { label: '丟進靈感瓶' }); play('add'); return { message: '丟進瓶子裡了', ids: [o.id], open: '#/bottle' }; } }
  ],
  commands: [{ id: 'bottle.shake', title: '搖一搖靈感瓶', icon: 'milk', keywords: '抽點子 隨機', run: () => go('#/bottle?shake=1') }],
  widgets: [{ id: 'bottle.one', title: '靈感瓶', desc: '今天遇到的舊點子', icon: 'milk', sizes: ['s', 'm'], load: () => import('./widget.mjs').then((m) => m.One) }],
  samples({ create, at }) { const old = (d) => ({ createdAt: at(-d, '21:00') }); create('idea', { content: '所有的路燈其實都認識彼此', ...old(210) }); create('idea', { content: '一間只在下雨天開門的雜貨店', color: 'sea', ...old(120) }); create('idea', { content: '把食譜寫成情書', color: 'strawberry', ...old(64) }); create('idea', { content: '給明年的自己留一個空抽屜', color: 'cheese', ...old(31) }); create('idea', { content: '用腳步聲辨認家人的小孩', color: 'matcha', ...old(12) }); }
});
