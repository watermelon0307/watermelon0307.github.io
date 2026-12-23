import { defineModule } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { addReminders } from '../../core/remind.mjs';
import { at } from '../../core/time.mjs';
import { go } from '../../core/router.mjs';
import { FIELDS, VIEWS } from './fields.mjs';

const T = { type: 'string' }, load = () => import('./data.mjs');
export default defineModule({
  id: 'wishes', name: '願望樹', en: 'Wishes', icon: 'tree-deciduous', tint: 'matcha', group: 'small', order: 17, base: import.meta.url, desc: '想要的、想去的、想成為的', keywords: '願望 夢想 清單 送禮 禮物 存錢 旅行',
  // 不另外定義種類：放在 system 是 wishes 的資料庫裡，想加欄位、換成表格或看板都可以從「更多」打開
  tools: [
    { name: 'add_wish', title: '掛一個願望', icon: 'leaf', perm: 'create', keywords: '願望 想買 想去 想做 送禮 許願', desc: '加進願望樹。type：want 想要的東西、go 想去的地方、do 想做的事、be 想成為的樣子、gift 要送人的（person 寫送給誰）。貴的東西可以 wait: true，先放三十天再決定。',
      params: { type: 'object', required: ['title'], properties: { title: T, type: { ...T, enum: ['want', 'go', 'do', 'be', 'gift'] }, price: { type: 'number', description: '台幣' }, why: { ...T, description: '為什麼想要' }, url: T, person: { ...T, description: '送給誰' }, wait: { type: 'boolean' } } },
      brief: (a) => `掛上願望：${a.title}`, match: async (t) => (await load()).matchAdd(t), run: async (a) => (await load()).fromTool(a) },
    { name: 'save_for_wish', title: '為願望存錢', icon: 'piggy-bank', perm: 'update', keywords: '存錢 存了 願望', desc: '某個願望又存了多少錢。amount 可以是負的（拿出來用）。', params: { type: 'object', required: ['title', 'amount'], properties: { title: { ...T, description: '哪個願望' }, amount: { type: 'number' } } },
      preview: async (a) => (await load()).previewSave(a), match: async (t) => (await load()).matchSave(t), run: async (a) => (await load()).saveTool(a) }
  ],
  commands: [{ id: 'wishes.new', title: '掛一個願望', icon: 'leaf', keywords: '願望 想買 想去', run: async () => { go('#/wishes'); (await import('./edit.mjs')).openEdit(); } }],
  samples({ create, day }) {
    const book = store.all('collection').find((c) => c.system === 'wishes') || create('collection', { title: '願望', system: 'wishes', home: '#/wishes', icon: 'tree-deciduous', fields: FIELDS, views: VIEWS });
    const add = (title, props) => create('record', { collectionId: book.id, home: '#/wishes', title, props: { state: 'want', ...props } });
    add('去花蓮看海', { type: 'go', price: 9000, saved: 6300, why: '想在石頭上坐一整個下午，什麼都不用回覆。', stars: 5 }); add('一台好的檯燈', { type: 'want', price: 3200, until: day(12), state: 'wait', why: '晚上寫字眼睛不會酸。', stars: 3 }); add('把日文唸到 N3', { type: 'be', why: '想自己看懂那本書的後記。', stars: 5 }); add('學會煮媽媽的滷肉', { type: 'do', done: day(-20), state: 'done', stars: 4 }); add('手沖咖啡壺', { type: 'gift', forName: '小安', price: 980 });
  },
  onBoot() { addReminders('wishes', ({ from, to }) => store.all('record').filter((r) => r.home === '#/wishes' && r.props?.state === 'wait' && r.props.until).map((r) => ({ key: `wish-${r.id}-${r.props.until}`, at: +at(r.props.until, '19:00'), title: `還想要「${r.title}」嗎`, body: '說好放三十天再決定的', icon: 'leaf', open: '#/wishes/' + r.id })).filter((r) => r.at >= from && r.at <= to)); }
});
