// 工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。
import { store } from '../../core/store.mjs';
import { foldText } from '../../core/find.mjs';
import { matchLook, matchMake } from './words.mjs';

// 「把動漫收藏館改成抹茶風格」說的是使用者自己做的那個應用（造物的 modify_app 會接），不是整個芝芝
const ofApp = (t) => { const s = foldText(t), verb = s.search(/改|换|換|变|變|调|調|设|設|套用/); return store.all('app').some((a) => { const at = a.title?.length > 1 ? s.indexOf(foldText(a.title)) : -1; return at >= 0 && at < verb; }); };

const T = { type: 'string' };

export const tools = [
  { name: 'change_look', title: '切換外觀', icon: 'palette', perm: 'update', desc: '切換整個介面的外觀：主題、日夜、毛玻璃、圓角、疏密、字體、字的大小、圖示、背景。只給要改的項目。這是可以馬上改回來的小事。',
    params: { type: 'object', properties: { theme: { ...T, description: '主題名稱：原味、草莓、抹茶、芋泥、海鹽、黑糖、焦糖、薄荷、星空、液態玻璃、瑞士極簡、賽博芝芝，或使用者自己做的主題名稱' }, mode: { ...T, enum: ['light', 'dark', 'auto'], description: '白天、夜晚、跟著系統' }, glass: { type: 'boolean', description: '毛玻璃' }, round: { ...T, enum: ['sharp', 'normal', 'soft'], description: '圓角：方、標準、圓' }, dense: { type: 'boolean', description: '緊湊' }, font: { ...T, enum: ['noto', 'system', 'round', 'hand', 'serif'], description: '思源黑體、系統字、粉圓、芫荽手寫、明體' }, scale: { type: 'number', minimum: 0.85, maximum: 1.35, description: '字的大小，1 是標準' }, icons: { ...T, enum: ['line', 'tint'], description: '圖示：線條、淡彩' }, live: { ...T, enum: ['none', 'flow', 'stars', 'fall', 'wave'], description: '會動的背景' }, paper: { ...T, enum: ['none', 'grid', 'dots', 'lines', 'wash'], description: '底紋' }, reset: { type: 'boolean', description: '全部恢復預設' } } },
    match: (t) => (ofApp(t) ? null : matchLook(t)), brief: (a) => `切換外觀${a.theme ? '：' + a.theme : ''}`, preview: async (a) => (await import('./tools.mjs')).previewLook(a), run: async (a) => (await import('./tools.mjs')).changeLook(a) },
  { name: 'make_theme', title: '做一套主題', icon: 'swatch-book', perm: 'create', desc: '用一個顏色或一段描述做出一套新主題（自動推算其他顏色並確保字看得清楚），存起來並套用。',
    params: { type: 'object', properties: { name: { ...T, description: '主題名稱' }, color: { ...T, description: '主色 #rrggbb' }, feel: { ...T, description: '想要的感覺，例如「雨天的咖啡店」' } } }, match: matchMake, run: async (a) => (await import('./tools.mjs')).makeTheme(a) }
];
