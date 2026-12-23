// 展場、主題、牆色、燈光。展場的程式等走進去才載。
import { inkOn, mix } from '../../core/color.mjs';

export const WALLS = [['chalk', '粉白', '#f2ede4'], ['sand', '沙', '#dccdb6'], ['sage', '灰綠', '#a3b19c'], ['mist', '霧藍', '#9db2c0'], ['clay', '陶土', '#b9765c'], ['wine', '酒紅', '#6d2f39'], ['forest', '森林', '#2f4c41'], ['navy', '夜藍', '#2a3a53'], ['plum', '紫灰', '#564862'], ['ink', '墨', '#25201d']].map(([v, label, c]) => ({ v, label, c }));
export const LIGHTS = [{ v: 'day', label: '自然光', icon: 'sun' }, { v: 'spot', label: '投射燈', icon: 'lamp' }, { v: 'dim', label: '夜間', icon: 'moon' }];
const walk = (k) => () => import('./hall-walk.mjs').then((m) => m[k]), room = (k) => () => import('./hall-room.mjs').then((m) => m[k]), wall = (k) => () => import('./hall-wall.mjs').then((m) => m[k]);
export const HALLS = [
  { v: 'white', label: '白牆美術館', sub: '一面長牆，慢慢走過去', wall: 'chalk', light: 'spot', load: walk('White') }, { v: 'corridor', label: '長廊', sub: '往前走，作品在兩邊', wall: 'forest', light: 'spot', load: room('Corridor') },
  { v: 'salon', label: '沙龍', sub: '整面牆掛得滿滿的', wall: 'wine', light: 'spot', load: wall('Salon') }, { v: 'cinema', label: '放映廳', sub: '坐下來，一幕一幕放', wall: 'wine', light: 'dim', load: room('Cinema') },
  { v: 'library', label: '閱覽室', sub: '書架上抽一本來看', wall: 'sage', light: 'day', load: wall('Library') }, { v: 'plinth', label: '展台', sub: '立體擺出來，一件一個台子', wall: 'mist', light: 'spot', load: walk('Plinth') },
  { v: 'records', label: '唱片行', sub: '挑一張放上唱盤', wall: 'sand', light: 'day', load: wall('Records') }, { v: 'paper', label: '紙上展', sub: '像翻一本圖錄', wall: 'chalk', light: 'day', load: wall('Paper') }
];
export const THEMES = [{ v: 'movie', label: '電影博物館', hall: 'cinema' }, { v: 'book', label: '私人圖書館', hall: 'library' }, { v: 'art', label: '美術展覽館', hall: 'white' }, { v: 'game', label: '遊戲收藏館', hall: 'plinth' }, { v: 'music', label: '音樂收藏館', hall: 'records' }, { v: 'life', label: '生活博物館', hall: 'corridor' }, { v: 'year', label: '年度回顧', hall: 'paper' }, { v: 'custom', label: '自己的展', hall: 'salon' }];
export const themeOf = (ex) => THEMES.find((t) => t.v === ex?.theme) || THEMES.at(-1), hallOf = (ex) => HALLS.find((h) => h.v === ex?.venue) || HALLS[0];
export const lookOf = (ex) => { const hall = hallOf(ex); return { hall, wall: WALLS.find((w) => w.v === (ex?.wall || hall.wall)) || WALLS[0], light: ex?.light || hall.light }; };
/** 牆色加上燈光之後真正的顏色；所有展場都吃這幾個變數 */
export function roomVars(ex) {
  const { wall, light } = lookOf(ex), c = light === 'dim' ? mix(wall.c, '#0c0907', 0.66) : light === 'spot' ? mix(wall.c, '#2a1c10', 0.1) : wall.c;
  return { '--wall': c, '--on': inkOn(c), '--deep': mix(c, '#0c0907', 0.36), '--pale': mix(c, '#ffffff', light === 'dim' ? 0.07 : 0.24), '--base': wall.c, '--lit': light === 'dim' ? '44%' : light === 'spot' ? '88%' : '100%', '--glow': light === 'day' ? 0 : light === 'spot' ? 0.42 : 0.3, '--sheen': `rgba(255,255,255,${light === 'day' ? 0.32 : light === 'spot' ? 0.05 : 0})`, '--floor': mix('#c9a880', '#120d09', light === 'dim' ? 0.8 : light === 'spot' ? 0.3 : 0.04) };
}
