import { defineModule } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { go } from '../../core/router.mjs';
import { allThemes, pickTheme } from '../../core/theme.mjs';

export default defineModule({
  id: 'themes', name: '主題工坊', en: 'Themes', icon: 'palette', tint: 'strawberry', group: 'system', order: 3, base: import.meta.url, desc: '十二套主題、日夜、背景、字體，也能自己配一套', keywords: '外觀 UI 切換 佈景 顏色 深色 桌布 CSS 字體 圓角 毛玻璃 游標 音效',
  tools: () => import('./late.mjs').then((m) => m.tools),
  commands: [
    { id: 'themes.new', title: '做一套自己的主題', icon: 'swatch-book', keywords: '配色 自訂 顏色 外觀', run: async () => { go('#/themes'); (await import('./mine.mjs')).openMaker(); } },
    { id: 'themes.back', title: '換背景與桌布', icon: 'wallpaper', keywords: '桌布 照片 底紋 動態 外觀', run: () => go('#/themes/back') },
    { id: 'themes.lucky', title: '隨機換一套主題', icon: 'dices', keywords: '外觀 手氣 換換看', run: () => { const l = allThemes().filter((t) => t.id !== settings.peek('theme.id', 'origin')); pickTheme(l[Math.floor(Math.random() * l.length)].id); } }
  ],
  widgets: [{ id: 'themes.switch', title: '換外觀', desc: '日夜與常用主題', icon: 'palette', sizes: ['s', 'm'], load: () => import('./widget.mjs').then((m) => m.Switch) }],
  settings: [{ id: 'look', title: '外觀', icon: 'palette', order: 2, load: () => import('./settings.mjs') }]
});
