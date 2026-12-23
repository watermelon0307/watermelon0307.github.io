import { defineModule } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { go } from '../../core/router.mjs';

export default defineModule({
  id: 'fonts', name: '字體庫', en: 'Fonts', icon: 'a-large-small', tint: 'cocoa', group: 'small', order: 5, base: import.meta.url, desc: '字體預覽、比較與收藏', keywords: '字型 字體 ttf otf woff 可變字體 配對',
  // 一個檔案一筆，同一家族的不同粗細靠 family 放在一起。title 是給人看的名稱，file 是 blob
  kinds: [{ kind: 'font', name: '字體', icon: 'a-large-small', color: 'cocoa', recent: false, linkable: false, route: (o) => '#/fonts/' + encodeURIComponent(o.family || o.title), text: (o) => [o.title, o.familyEn, o.note, o.designer].filter(Boolean).join('\n'), sub: (o) => o.style || '', defaults: { family: '', familyEn: '', style: '', weight: 400, italic: false, axes: [], file: null, covers: null, use: 'unknown', note: '', license: '', licenseUrl: '', designer: '', fsType: 0 } }],
  commands: [{ id: 'fonts.add', title: '放一個字體進來', icon: 'a-large-small', keywords: '字型 上傳 ttf otf', run: async () => { go('#/fonts'); (await import('./library.mjs')).pickAndAdd(); } }],
  // 開機只登記名字；字體檔只有正在用的才載入
  onBoot() { const using = [settings.peek('theme.font', ''), settings.peek('fonts.hand', '')].some((id) => String(id).startsWith('user:')); if (store.count('font') || using) import('./library.mjs').then((m) => m.boot()); }
});
