import { defineModule } from '../../core/registry.mjs';
import { addReminders } from '../../core/remind.mjs';
import { go } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { B, L, N, P, S, T, kit } from '../home/life/tool.mjs';

const { run, say, inbox } = kit(() => import('./tools.mjs'), () => import('./say.mjs')), song = kit(() => import('./playlist-tools.mjs'), () => import('./playlist-say.mjs'));
const kind = S('哪一種', { enum: ['movie', 'anime', 'comic', 'book', 'music', 'playlist', 'game', 'trpg', 'web'], description: 'movie 電影或影集、anime 動畫、comic 漫畫、book 書、music 專輯或歌、playlist 歌單、game 遊戲、trpg 跑團、web 網頁' }), state = S('狀態', { enum: ['want', 'doing', 'done', 'pause', 'drop'], description: 'want 想看、doing 正在看、done 看完、pause 暫停、drop 放棄' });

export default defineModule({
  id: 'collection', name: '收藏館', en: 'Collection', icon: 'books', tint: 'strawberry', group: 'life', order: 10, base: import.meta.url, desc: '電影、動畫、漫畫、書、音樂、遊戲', keywords: '追番 電影 書單 遊戲 TRPG 片單 專輯 漫畫 收藏 評分 心得',
  // 不另外定義種類：每一種收藏是一個 collection（system 是 collection、part 是哪一種），每一件是 record，資料庫、搜尋、匯出都認得。
  // 食譜、旅行、願望、相簿已經有自己的家，這裡只把它們擺上架，不另存一份。
  tools: [
    T('add_to_collection', '收一件進收藏館', 'create', 'library-big', '把一部電影、動畫、漫畫、書、專輯、遊戲、跑團模組或網頁收進收藏館。title 只放作品名稱。已經收過的只改有給的欄位，不會重複。state 沒說就不要填。', P({ title: S('作品名稱'), kind, state, creator: S('作者、導演、演出者'), year: N('年份'), total: N('總集數、頁數或話數'), at: N('看到第幾集／頁／話'), date: S('哪天看完的 YYYY-MM-DD，今天就不用填'), score: N('0–10 分', { minimum: 0, maximum: 10 }), note: S('心得'), url: S('網址') }, ['title']), { keywords: '收藏 想看 看完 書單 片單', match: say('addItem'), inbox: inbox('addItem', '收進收藏館', 'library-big'), brief: (a) => `收藏「${a.title}」`, run: run('addItem') }),
    T('update_progress', '更新看到哪', 'update', 'circle-plus', '更新收藏的進度：看到第幾集、讀到第幾頁、玩了幾小時。at 是新的進度；step 是加多少；或直接改 state。', P({ title: S('哪一件'), at: N('看到第幾集／頁／話'), step: N('加多少'), state }, ['title']), { keywords: '追番 看到第幾集 讀到 進度', match: say('progress'), preview: run('seeProgress'), brief: (a) => `更新「${a.title}」的進度`, run: run('progress') }),
    T('rate_item', '評分', 'update', 'star', '幫收藏的一件作品評分，可以順便寫心得。score 是 0–10。', P({ title: S('哪一件'), score: N('0–10 分', { minimum: 0, maximum: 10 }), note: S('心得') }, ['title', 'score']), { keywords: '評分 打分 幾顆星', match: say('rate'), preview: run('seeRate'), brief: (a) => `給「${a.title}」${a.score} 分`, run: run('rate') }),
    T('list_collection', '看收藏', 'read', 'library-big', '列出收藏館裡的東西：可以挑種類、狀態、年份、找字，或看這週更新的動畫（week=true）。kind 是 playlist 時列出歌單；再給 text 就列那一份的歌。', P({ kind, state, text: S('找什麼'), year: N('哪一年看完的'), week: { type: 'boolean', title: '這週更新的動畫' }, sort: S('排序', { enum: ['recent', 'score'] }) }), { keywords: '看過哪些 在追什麼 書單 推薦', match: say('list'), run: run('list') }),
    T('make_playlist', '做一份歌單、加歌', 'create', 'list-music', '做一份歌單，或把歌加進已經有的歌單（title 給那一份的名稱）。songs 一首一個字串，寫「歌名 - 演出者」；影音庫裡有同名的檔案會自己接上。', P({ title: S('歌單的名稱'), songs: L('歌', { type: 'string' }) }, ['title']), { keywords: '歌單 播放清單 加歌', match: song.say('makeList'), brief: (a) => [a.title, a.songs?.length && `${a.songs.length} 首`].filter(Boolean).join('・'), run: song.run('makeList') }),
    T('edit_playlist', '改歌單', 'update', 'list-music', '從歌單拿掉幾首、把一首移到第幾個，或改歌單的名稱。', P({ playlist: S('哪一份歌單'), remove: L('要拿掉的歌名', { type: 'string' }), move: S('要換位置的歌名'), to: N('移到第幾首'), rename: S('新的名稱') }, ['playlist']), { keywords: '歌單 拿掉 換順序 改名', match: song.say('editList'), preview: song.run('seeEdit'), brief: (a) => `改歌單「${a.playlist || ''}」`, run: song.run('editList') }),
    T('play_playlist', '放歌單', 'read', 'play', '播放一份歌單，放完一首接下一首。只有影音庫裡有檔案的歌放得出來。', P({ playlist: S('哪一份歌單'), song: S('從哪一首開始'), shuffle: B('隨機順序') }), { keywords: '播放歌單 聽歌 隨機播放', match: song.say('playList'), brief: (a) => a.playlist || '歌單', run: song.run('playList') }),
    T('lend_item', '借出與歸還', 'update', 'hand-helping', '記下收藏借給誰；back=true 是還回來了。', P({ title: S('哪一件'), who: S('借給誰'), back: { type: 'boolean', title: '已經還了' } }, ['title']), { keywords: '借給 還我 借出', match: say('lend'), preview: run('seeLend'), brief: (a) => (a.back ? `「${a.title}」還回來了` : `「${a.title}」借給${a.who || ''}`), run: run('lend') }),
    T('remove_from_collection', '從收藏館刪掉', 'delete', 'trash-2', '把一件收藏或一份歌單移到垃圾桶，可以復原。只是不想看了，請改用 update_progress 的 state: drop。', P({ title: S('哪一件'), kind }, ['title']), { keywords: '刪除收藏 刪除歌單', match: say('drop'), preview: run('seeDrop'), brief: (a) => `刪掉「${a.title}」`, run: run('drop') })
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
