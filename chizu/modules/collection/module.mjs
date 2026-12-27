import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { media, states } from './model.mjs';

const str = { type: 'string' }, id = { ...str, description: '用 list_works 查到的作品 id' };
const params = (properties, ...required) => ({ type: 'object', properties, required });
const filters = {
  media: { ...str, enum: media.map(m => m.v), description: '書籍、電影、動畫、漫畫、音樂、遊戲、影集' },
  status: { ...str, enum: states.map(s => s.v), description: '待開始、進行中、暫停、已完成' },
  favorite: { type: 'boolean' }
};
const count = { type: 'integer', minimum: 0, maximum: 9999999 };
const fields = { ...filters, title: str, creator: str, review: str, tags: { type: 'array', items: str },
  progress: count, total: count, rating: { type: 'integer', minimum: 0, maximum: 5 } };
const run = action => async (args, ctx) => (await import('./tools.mjs')).run(action, args, ctx);
const preview = async (args, ctx) => (await import('./tools.mjs')).preview(args, ctx);
export default defineModule({
  id: 'collection', name: '收藏館', en: 'Collection', icon: 'books', tint: 'strawberry', group: 'life', order: 10, base: import.meta.url, desc: '電影、動畫、漫畫、書、音樂、遊戲', keywords: '追番 電影 書單 遊戲 TRPG 影集 心得 評分',
  area: 'know',
  widgets: [{ id: 'collection.current', title: '收藏館', desc: '最近進行中的作品', icon: 'books', sizes: ['s', 'm', 'l'], load: () => import('./widget.mjs').then(m => m.default) }],
  commands: [{ id: 'collection.new', title: '新增作品', icon: 'books', keywords: '收藏館 追劇 書單', run: () => go('#/collection?new=1') }],
  tools: [
    { name: 'list_works', title: '搜尋收藏館', desc: '查作品、創作者、心得或標籤，可篩選作品類型、狀態與最愛。最多回傳最近更新的 50 部。', perm: 'read',
      params: params({ ...filters, query: str }), run: run('list'),
      match(text) {
        const m = /^(?:搜尋|查看|打開|列出)(?:我的)?收藏館[：: ]*(.*)$/.exec(text);
        return m && { args: { query: m[1] }, score: 0.99 };
      } },
    { name: 'add_work', title: '新增作品', desc: '把作品加入收藏館。進度依類型記頁、分鐘、集、話、首或遊戲百分比。總數不明可留空。', perm: 'create',
      params: params(fields, 'title', 'media'), run: run('add'),
      match(text) {
        const m = /^(?:收藏館新增|收藏)[：: ]*(書籍?|電影|動畫|漫畫|音樂|遊戲|影集)[：: ]*《([^》]+)》$/.exec(text);
        return m && { args: { title: m[2], media: media.find(x => x.label.startsWith(m[1])).v }, score: 0.99 };
      } },
    { name: 'update_work', title: '更新作品', desc: '更新收藏館作品的進度、狀態、評分或心得。先查 id，只傳要改的欄位。評分 1 到 5 星，0 取消。', perm: 'update',
      params: params({ id, ...fields }, 'id'), preview, run: run('update'),
      async match(text) {
        const m = /^(?:收藏館[：: ]*)?《([^》]+)》(?:看到|讀到|聽到|玩到|進度)[第 ]*([0-9]+) *(頁|分鐘|集|話|首|%|％)$/.exec(text);
        if (!m) return null;
        return (await import('./tools.mjs')).matchProgress(m[1], Number(m[2]), m[3].replace('％', '%'));
      } },
    { name: 'remove_work', title: '移除作品', desc: '把指定的收藏館作品移到垃圾桶。先查作品 id。', perm: 'delete',
      params: params({ id }, 'id'), preview: (args, ctx) => preview(args, { ...ctx, remove: true }), run: run('remove') }
  ]
});
