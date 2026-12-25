import { defineModule } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { go } from '../../core/router.mjs';
import { allThemes, pickTheme } from '../../core/theme.mjs';
import { matchLook, matchMake } from './words.mjs';

const T = { type: 'string' };
export default defineModule({
  id: 'themes', name: '主題工坊', en: 'Themes', icon: 'palette', tint: 'strawberry', group: 'system', order: 3, base: import.meta.url, desc: '十四套主題、背景、字體，也能自己配一套', keywords: '外觀 UI 切換 佈景 顏色 深色 桌布 CSS 字體 圓角 毛玻璃 游標 音效',
  tools: [
    { name: 'change_look', title: '切換外觀', icon: 'palette', perm: 'update', desc: '切換整個介面的外觀：介面風格、主題、日夜、毛玻璃、圓角、資訊密度、高對比、字體、字的大小、圖示、背景。只給要改的項目。這是可以馬上改回來的小事。',
      params: { type: 'object', properties: { theme: { ...T, description: '主題名稱：奶油起司、純白、莓果牛奶、松林、午夜、抹茶、芋泥、海鹽、黑糖、焦糖、薄荷、星空、液態玻璃、賽博芝芝，或使用者自己做的主題名稱' }, mode: { ...T, enum: ['light', 'dark', 'auto'], description: '白天、夜晚、跟著系統' }, glass: { type: 'boolean', description: '毛玻璃' }, round: { ...T, enum: ['sharp', 'normal', 'soft'], description: '圓角：方、標準、圓' }, density: { ...T, enum: ['compact', 'cozy', 'loose'], description: '資訊密度：緊湊、舒適、寬鬆' }, contrast: { type: 'boolean', description: '高對比' }, style: { ...T, enum: ['cream', 'zen', 'journal', 'desk'], description: '介面風格（主題、密度、圓角一起換）：奶油起司、日系極簡、生活手帳、沉浸工作台' }, font: { ...T, enum: ['noto', 'system', 'round', 'hand', 'serif'], description: '思源黑體、系統字、粉圓、芫荽手寫、明體' }, scale: { type: 'number', minimum: 0.85, maximum: 1.35, description: '字的大小，1 是標準' }, icons: { ...T, enum: ['line', 'tint'], description: '圖示：線條、淡彩' }, live: { ...T, enum: ['none', 'flow', 'stars', 'fall', 'wave'], description: '會動的背景' }, paper: { ...T, enum: ['none', 'grid', 'dots', 'lines', 'wash', 'fiber'], description: '底紋' }, reset: { type: 'boolean', description: '全部恢復預設' } } },
      match: matchLook, brief: (a) => `切換外觀${a.theme ? '：' + a.theme : ''}`, preview: async (a) => (await import('./tools.mjs')).previewLook(a), run: async (a) => (await import('./tools.mjs')).changeLook(a) },
    { name: 'make_theme', title: '做一套主題', icon: 'swatch-book', perm: 'create', desc: '用一個顏色或一段描述做出一套新主題（自動推算其他顏色並確保字看得清楚），存起來並套用。',
      params: { type: 'object', properties: { name: { ...T, description: '主題名稱' }, color: { ...T, description: '主色 #rrggbb' }, feel: { ...T, description: '想要的感覺，例如「雨天的咖啡店」' } } }, match: matchMake, run: async (a) => (await import('./tools.mjs')).makeTheme(a) }
  ],
  commands: [
    { id: 'themes.new', title: '做一套自己的主題', icon: 'swatch-book', keywords: '配色 自訂 顏色 外觀', run: async () => { go('#/themes'); (await import('./mine.mjs')).openMaker(); } },
    { id: 'themes.back', title: '換背景與桌布', icon: 'wallpaper', keywords: '桌布 照片 底紋 動態 外觀', run: () => go('#/themes/back') },
    { id: 'themes.lucky', title: '隨機換一套主題', icon: 'dices', keywords: '外觀 手氣 換換看', run: () => { const l = allThemes().filter((t) => t.id !== settings.peek('theme.id', 'origin')); pickTheme(l[Math.floor(Math.random() * l.length)].id); } }
  ],
  widgets: [{ id: 'themes.switch', title: '換外觀', desc: '日夜與常用主題', icon: 'palette', sizes: ['s', 'm'], load: () => import('./widget.mjs').then((m) => m.Switch) }],
  settings: [{ id: 'look', cat: 'style', title: '外觀', icon: 'palette', order: 1, words: '主題 風格 工坊 字體 背景 深色 夜晚 圓角 密度 高對比 預覽 桌布', load: () => import('./settings.mjs') }]
});
