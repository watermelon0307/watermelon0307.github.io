// 自己做的東西當材料：角色、作品、畫的圖、做的遊戲、重要的日子。三座館各是一個一按就開的起點。
import { store } from '../../core/store.mjs';
import { assets } from '../assets/data.mjs';
import { dayOf, photos } from '../album/data.mjs';
import { itemsOf } from '../collection/data.mjs';
import { ROLES, mine, people, typeOf, workOf, works } from '../creator/data.mjs';
import { mine as marked } from '../keepsake/data.mjs';
import { written } from '../memories/gather.mjs';
import { hasPicture } from './works.mjs';

const raws = (l) => l.map((x) => x.raw || x), early = (a, b) => ((a.date || '') < (b.date || '') ? -1 : 1), rank = (p) => { const i = ROLES.findIndex((r) => r.id === p.role); return i < 0 ? 99 : i; };
const cast = (workId) => people.all().filter((p) => !workId || p.work?.[0] === workId).sort((a, b) => rank(a) - rank(b)), games = () => works().filter((w) => typeOf(w).id === 'game'), kept = (shelf) => itemsOf(shelf).filter((x) => x.state !== 'want' && x.state !== 'drop');
/** 重要的日子：紀念冊的日子和回憶館寫下來的回憶 */
export const bigDays = (year) => [...marked(), ...store.all('memory', { archived: false }).filter((m) => m.date || m.note || m.photos?.length)].filter((o) => !year || (o.date || '').startsWith(year)).sort(early);
const parts = (list) => list.filter(([, l]) => l.length).map(([title, l]) => ({ title, list: l }));
const PARTS = {
  art: () => parts([
    ['角色', raws(cast()).filter(hasPicture)], ['作品', works().filter((w) => w.cover)], ['畫的圖', raws(assets.all().filter((a) => a.license === 'own' && ['pic', 'texture', 'ui'].includes(a.kind || 'other'))).filter(hasPicture)],
    ['手寫', store.all('note', { archived: false }).filter((n) => n.type === 'ink' && hasPicture(n))], ['畫布', store.all('canvas', { archived: false }).filter((o) => o.mode !== 'flow' && hasPicture(o))], ['分鏡與動畫', [...mine('shots'), ...mine('motion')].filter(hasPicture)]
  ]),
  made: () => { const own = games(), ids = new Set(own.map((w) => w.id)); return parts([['自己做的遊戲', own], ['遊戲裡的角色', raws(cast().filter((p) => ids.has(p.work?.[0]))).filter(hasPicture)]]); },
  game: () => [...PARTS.made(), ...parts([['玩過的遊戲', kept('game')], ['跑過的團', kept('trpg')]])],
  life: (y) => { const inY = (d) => !y || (d || '').startsWith(y); return parts([['重要的日子', bigDays(y)], ['照片', photos().filter((o) => inY(dayOf(o))).sort((a, b) => (dayOf(a) < dayOf(b) ? -1 : 1))], ['寫下來的', written().filter((p) => inY(p.date) && p.text.length > 14)]]); }
};
/** 三座館：掛什麼、還沒有東西時該先去哪裡放 */
export const MUSEUMS = [
  { id: 'my:art', part: 'art', title: '我的美術展覽館', icon: 'palette', theme: 'art', sub: '自己畫的、自己想的', none: '先放一張角色立繪或自己畫的圖', go: '#/creator' },
  { id: 'my:game', part: 'game', title: '我的遊戲收藏館', icon: 'gamepad-2', theme: 'game', sub: '玩過的，和自己做的', none: '先收一款玩過的遊戲', go: '#/collection/game' },
  { id: 'my:life', part: 'life', title: '我的生活博物館', icon: 'images', theme: 'life', sub: '照片、日記和重要的日子', none: '先放幾張照片，或寫一個重要的日子', go: '#/album' }
];
/** 來源的名字變成材料：my:art、my:game、my:life（可以加 /年份）、made、days、cast:作品 */
export function ownSource(id) {
  const [k, rest = ''] = String(id).split(':'), [v, year] = rest.split('/');
  if (k === 'my') { const m = MUSEUMS.find((x) => x.part === v); return m && { id, title: year ? `${year} 年的回憶` : m.title, sub: m.sub, theme: m.theme, unit: '件', own: true, sections: PARTS[m.part](year) }; }
  if (k === 'made') return { id, title: '我做的遊戲', theme: 'game', unit: '件', own: true, sections: PARTS.made() };
  if (k === 'days') return { id, title: '重要的日子', theme: 'life', unit: '個日子', own: true, list: bigDays(v) };
  if (k === 'cast') { const w = v && workOf(v); return v && !w ? null : { id, title: w ? `《${w.title}》的角色` : '我的角色', theme: 'art', unit: '位角色', own: true, list: raws(cast(v)) }; }
  return null;
}
/** 可以拿來展的角色：每個作品一份；只有一個作品時不用再列一份「全部」 */
export function castSources() { const ids = [...new Set(people.all().map((p) => p.work?.[0] || ''))], known = ids.filter((x) => x && workOf(x)); return [...(ids.length > 1 ? ['cast:'] : []), ...known.map((x) => 'cast:' + x)]; }
export const findCast = (name) => works().find((w) => w.title === name) || works().find((w) => w.title.includes(name) || name.includes(w.title)) || null;
