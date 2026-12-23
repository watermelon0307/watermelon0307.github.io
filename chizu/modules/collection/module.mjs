import { defineModule } from '../../core/registry.mjs';
import { addReminders } from '../../core/remind.mjs';
import { go } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { N, P, S, T, kit } from '../home/life/tool.mjs';

const { run, say, inbox } = kit(() => import('./tools.mjs'), () => import('./say.mjs'));
const kind = S('哪一種', { enum: ['movie', 'anime', 'comic', 'book', 'music', 'game', 'trpg', 'web'], description: 'movie 電影或影集、anime 動畫、comic 漫畫、book 書、music 專輯或歌、game 遊戲、trpg 跑團、web 網頁' }), state = S('狀態', { enum: ['want', 'doing', 'done', 'pause', 'drop'], description: 'want 想看、doing 正在看、done 看完、pause 暫停、drop 放棄' });

export default defineModule({
  id: 'collection', name: '收藏館', en: 'Collection', icon: 'books', tint: 'strawberry', group: 'life', order: 10, base: import.meta.url, desc: '電影、動畫、漫畫、書、音樂、遊戲', keywords: '追番 電影 書單 遊戲 TRPG 片單 專輯 漫畫 收藏 評分 心得',
  // 不另外定義種類：每一種收藏是一個 collection（system 是 collection、part 是哪一種），每一件是 record，資料庫、搜尋、匯出都認得。
  // 食譜、旅行、願望、相簿已經有自己的家，這裡只把它們擺上架，不另存一份。
  tools: [
    T('add_to_collection', '收一件進收藏館', 'create', 'library-big', '把一部電影、動畫、漫畫、書、專輯、遊戲、跑團模組或網頁收進收藏館。title 只放作品名稱。已經收過的會改狀態，不會重複。', P({ title: S('作品名稱'), kind, state, creator: S('作者、導演、演出者'), year: N('年份'), total: N('總集數、頁數或話數'), score: N('0–10 分'), note: S('心得'), url: S('網址') }, ['title']), { keywords: '收藏 想看 看完 書單 片單', match: say('addItem'), inbox: inbox('addItem', '收進收藏館', 'library-big'), brief: (a) => `收藏「${a.title}」`, run: run('addItem') }),
    T('update_progress', '更新看到哪', 'update', 'circle-plus', '更新收藏的進度：看到第幾集、讀到第幾頁、玩了幾小時。at 是新的進度；step 是加多少；或直接改 state。', P({ title: S('哪一件'), at: N('看到第幾集／頁／話'), step: N('加多少'), state }, ['title']), { keywords: '追番 看到第幾集 讀到 進度', match: say('progress'), preview: run('seeProgress'), brief: (a) => `更新「${a.title}」的進度`, run: run('progress') }),
    T('rate_item', '評分', 'update', 'star', '幫收藏的一件作品評分，可以順便寫心得。score 是 0–10。', P({ title: S('哪一件'), score: N('0–10 分', { minimum: 0, maximum: 10 }), note: S('心得') }, ['title', 'score']), { keywords: '評分 打分 幾顆星', match: say('rate'), preview: run('seeRate'), brief: (a) => `給「${a.title}」${a.score} 分`, run: run('rate') }),
    T('list_collection', '看收藏', 'read', 'library-big', '列出收藏館裡的東西：可以挑種類、狀態、年份、找字，或看這週更新的動畫（week=true）。', P({ kind, state, text: S('找什麼'), year: N('哪一年看完的'), week: { type: 'boolean', title: '這週更新的動畫' }, sort: S('排序', { enum: ['recent', 'score'] }) }), { keywords: '看過哪些 在追什麼 書單 推薦', match: say('list'), run: run('list') }),
    T('lend_item', '借出與歸還', 'update', 'hand-helping', '記下收藏借給誰；back=true 是還回來了。', P({ title: S('哪一件'), who: S('借給誰'), back: { type: 'boolean', title: '已經還了' } }, ['title']), { keywords: '借給 還我 借出', match: say('lend'), preview: run('seeLend'), brief: (a) => (a.back ? `「${a.title}」還回來了` : `「${a.title}」借給${a.who || ''}`), run: run('lend') })
  ],
  commands: [
    { id: 'collection.add', title: '收一件', icon: 'library-big', keywords: '收藏 想看 書 電影 動畫 掃條碼', run: () => go('#/collection?add=1') },
    { id: 'collection.stats', title: '收藏的一年', icon: 'chart-column', keywords: '統計 看了幾本', run: () => go('#/collection/stats') }
  ],
  widgets: [{ id: 'collection.now', title: '追到哪', desc: '正在看的，一碰加一集', icon: 'library-big', sizes: ['s', 'm', 'l'], load: () => import('./widget.mjs').then((m) => m.Now) }],
  samples: async (ctx) => (await import('./samples.mjs')).collectionSamples(ctx),
  badge: () => 0,
  onBoot() { addReminders('collection', async (range) => (store.all('record', { archived: false }).some((r) => r.home === '#/collection/anime' && r.props?.remind) ? (await import('./tools.mjs')).reminders(range) : [])); }
});
