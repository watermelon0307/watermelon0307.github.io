// 衣櫃的工具：給芝芝、指令列、自動化用的動作。
import { today } from '../../core/time.mjs';
import { colorsFromWords } from '../../core/color.mjs';
import { forecast, homeSpot, isWet } from '../home/life/weather.mjs';
import { arrange } from './board.mjs';
import { clothes, dressUp, inCloset, situation, wear, wearOn } from './data.mjs';
import { FEELS, idleDays, outfits, packFor } from './pick.mjs';
import { typeName } from './kinds.mjs';

const find = (name) => inCloset().find((g) => g.title === name) || inCloset().find((g) => g.title.includes(name) || name.includes(g.title));
export function addClothes({ items, text }) {
  const list = (items?.length ? items : String(text || '').split(/[、，,;；\n]+|\s{2,}/).map((title) => ({ title }))).filter((x) => x.title?.trim()); if (!list.length) throw new Error('要加哪一件？說個名稱就好，例如「米色針織外套」。');
  const rows = list.map((x) => { const hex = x.color ? (colorsFromWords(x.color)[0]?.hex || colorsFromWords(x.color)[0]) : colorsFromWords(x.title)[0]?.hex || colorsFromWords(x.title)[0]; return clothes.add(dressUp({ title: x.title.trim(), ...(typeof hex === 'string' && { hex }), size: x.size || '', brand: x.brand || '', price: x.price ?? null, bought: x.bought || null })); });
  return { message: `${rows.map((r) => r.title).join('、')}掛進衣櫃了。`, ids: rows.map((r) => r.id), open: rows.length === 1 ? '#/wardrobe/' + rows[0].id : '#/wardrobe/closet', undo: true };
}
export async function suggest({ occasion, date } = {}) {
  const day = date || today(), all = inCloset(), sit = situation(day), spot = homeSpot(); let air = null; if (spot) air = (await forecast(spot, { from: day, to: day }).catch(() => []))[0];
  const mild = FEELS[1], list = outfits(all, { ...sit, ...(occasion && { occasion, because: null }), low: air?.low ?? mild.low, high: air?.high ?? mild.high, wet: isWet(air), guess: !air }, 3); if (!list.length) return { message: all.length ? '現在能穿的湊不出一套。洗衣籃裡的洗好了嗎？' : '衣櫃裡還沒有衣服。先告訴我你有哪些，例如「白襯衫、牛仔褲、小白鞋」。', open: '#/wardrobe' };
  const [a, ...more] = list; return { message: `${a.items.map((g) => g.title).join('＋')}。${a.why.join('，')}。${air ? '' : '還沒設定城市，我先當作舒服的天氣來配。'}${more[0] ? `\n不喜歡的話：${more[0].items.slice(0, 3).map((g) => g.title).join('＋')}。` : ''}`, data: list.map((o) => ({ items: o.items.map((g) => g.title), why: o.why })), ids: a.items.map((g) => g.id), open: '#/wardrobe' };
}
export function logWear({ items, date }) {
  const got = items.map(find).filter(Boolean), miss = items.filter((n) => !find(n)); if (!got.length) throw new Error(`衣櫃裡沒有「${items.join('、')}」。`); const old = wearOn(date || today())[0];
  wear(arrange(got), { date: date || today() }); return { message: `記下來了：${got.map((g) => g.title).join('＋')}${old ? '（換掉原本記的那套）' : ''}。${miss.length ? `衣櫃裡沒有${miss.join('、')}。` : ''}`, ids: got.map((g) => g.id), open: '#/wardrobe', undo: true };
}
export function idle() { const l = inCloset().map((g) => ({ g, n: idleDays(g, today()) })).filter((x) => x.n >= 60).sort((a, b) => b.n - a.n); return { message: l.length ? `有 ${l.length} 件兩個月以上沒穿：${l.slice(0, 5).map((x) => `${x.g.title}（${x.g.lastWorn ? x.n + ' 天' : '還沒穿過'}）`).join('、')}。` : '每一件都有在穿。', data: l.map((x) => ({ name: x.g.title, days: x.n, type: typeName(x.g.type) })), ids: l.map((x) => x.g.id), open: '#/wardrobe/idle' }; }
export const pack = ({ days = 3, low = 18, high = 26, occasions }) => { const l = packFor(inCloset(), { days, low, high, occasions: occasions?.length ? occasions : ['休閒'], day: today() }); return { message: l.length ? `${days} 天帶這些就夠：${l.map((g) => g.title).join('、')}。` : '衣櫃裡還沒有衣服。', data: l.map((g) => g.title), ids: l.map((g) => g.id), open: '#/wardrobe/pack' }; };
