import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { N, P, S, T, kit } from '../home/life/tool.mjs';

const { run, say } = kit(() => import('./tools.mjs'), () => import('./say.mjs'));

export default defineModule({
  id: 'gallery', name: '展覽館', en: 'Gallery', icon: 'frame-corners', tint: 'cocoa', group: 'make', order: 12, base: import.meta.url, desc: '把收藏與作品策成一場展覽', keywords: '展覽 作品集 博物館 美術館 策展 海報 我的美術展覽館 遊戲收藏館 生活博物館',
  // 展覽只記「哪一件掛在哪裡、多大、說明牌寫什麼」，作品本身留在收藏館、相冊、手帳；外殼的 visibility 一律是 private，要給人看只能匯出成檔案。
  kinds: [{ kind: 'exhibition', name: '展覽', icon: 'frame', color: 'cocoa', route: (o) => '#/gallery/' + o.id, text: (o) => [o.title, o.sub, o.intro, ...(o.sections || []).flatMap((s) => [s.title, s.text])].filter(Boolean).join('\n'), sub: (o) => `${(o.sections || []).reduce((n, s) => n + s.items.length, 0)} 件`, defaults: { sub: '', intro: '', theme: 'custom', venue: 'white', wall: '', light: '', sections: [], year: null, source: '' } }],
  tools: [T('create_exhibition', '策一場展', 'create', 'frame', '把自己的作品、角色、收藏、照片或回憶策成一場展覽，自動分區、排大小、寫說明牌。直接辦好，預設只有使用者自己看得到。', P({ from: S('用什麼展：art 我的美術展覽（自己的角色、作品、畫的圖、畫布、手寫）、cast 創作工坊的角色、made 自己開發的遊戲、game 遊戲收藏（玩過的加自己做的）、life 生活博物館或回憶（照片、日記、重要的日子）、days 只有重要的日子、year 年度展，其他是收藏與相簿', { enum: ['art', 'cast', 'made', 'game', 'life', 'days', 'movie', 'anime', 'book', 'comic', 'music', 'trpg', 'photos', 'album', 'year'] }), name: S('from=album 時是相簿名稱，from=cast 時是作品名稱，其他可以寫關鍵字，例如「台南」'), year: N('年度展、回憶、照片只要哪一年'), title: S('展名，不填就自己取'), venue: S('展場', { enum: ['white', 'corridor', 'salon', 'cinema', 'library', 'plinth', 'records', 'paper'] }) }, ['from']), { keywords: '展覽 策展 博物館 美術館', match: say('create'), brief: (a) => `策一場展${a.title ? `「${a.title}」` : ''}`, run: run('create') })],
  commands: [{ id: 'gallery.new', title: '策一場展', icon: 'frame', keywords: '展覽 博物館', run: () => go('#/gallery/new') }],
  widgets: [{ id: 'gallery.now', title: '展覽中', desc: '最近一場展的海報', icon: 'frame', sizes: ['s', 'm'], load: () => import('./widget.mjs').then((m) => m.OnShow) }],
  samples: async (ctx) => (await import('./samples.mjs')).gallerySamples(ctx)
});
