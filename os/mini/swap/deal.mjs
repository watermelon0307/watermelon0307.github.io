// 一輪交換走到哪裡：還在報名、輪到我寫、等對方、可以拆了、拆開了。沒有畫面、不連網路。
import { marks, myMark } from '../store.mjs';

/** 放得進清單的東西：代號、名字、圖示、看完之後怎麼說、第二行填什麼 */
export const KINDS = [['work', '作品', 'clapperboard', '看完', '作者或製作'], ['song', '歌', 'music', '聽了', '歌手'], ['book', '書', 'book-open', '讀完', '作者'], ['place', '地方', 'map-pin', '去過', '在哪裡'], ['recipe', '菜', 'utensils', '煮過', '怎麼煮、哪裡看來的'], ['other', '其他', 'sparkles', '試過', '補充一下']];
export const kindOf = (k) => KINDS.find(([x]) => x === k) || KINDS.at(-1);
/** 蓋章的時候說的感想。不用分數 */
export const FEEL = [['love', '很喜歡'], ['good', '不錯'], ['cry', '哭了'], ['huh', '還在想'], ['no', '不合胃口']];
export const THEMES = ['冬天看的', '哭一場也好', '深夜一個人聽', '我的入坑作', '下雨天去的地方', '不用動腦的', '小時候的', '只有我覺得好看'];
export const frozen = (app) => app.room.direct && app.room.info?.peer?.friend === false;

const D = '零一二三四五六七八九';
export const zh = (n) => (n < 0 || n > 99 || n % 1 ? String(n) : n < 10 ? D[n] : (n < 20 ? '' : D[Math.floor(n / 10)]) + '十' + (n % 10 ? D[n % 10] : ''));
const LAT = /[A-Za-z0-9\u00C0-\u024F]/, HAN = /[\u3400-\u9fff]/, glue = (a, b) => (a && b && ((LAT.test(a.at(-1)) && HAN.test(b[0])) || (HAN.test(a.at(-1)) && LAT.test(b[0]))) ? a + ' ' + b : a + b);
/** say`${名字}給你的`：英文名字、數字跟中文之間自己空一格 */
export const say = (s, ...v) => s.reduce((out, t, i) => (i ? glue(glue(out, String(v[i - 1] ?? '')), t) : t), '');
export const names = (list, max = 3) => (list.length > max ? say`${list.slice(0, max - 1).join('、')}等 ${list.length} 個人` : list.length < 2 ? list[0] || '' : say`${list.slice(0, -1).join('、')}和${list.at(-1)}`);
export const called = (app, id) => (id === app.me ? '我' : app.room.nameOf(id));
/** 寫在信封、章上面的名字：自己也寫名字，不寫「我」 */
export const signed = (app, id) => app.room.nameOf(id);

/** 第幾次：照開始的先後數 */
export const nth = (app, r) => app.store.list('round').filter((x) => x.made < r.made || (x.made === r.made && x.id < r.id)).length + 1;
export const theme = (app, r) => r.title || `第${zh(nth(app, r))}次交換`;
export const dayEnd = (t) => { const d = new Date(t); d.setHours(23, 59, 0, 0); return d.getTime(); };
export const short = (t) => { const d = new Date(t); return d.getMonth() + 1 + '.' + d.getDate(); };
/** 這一輪的說明：第三次，每份最多 5 樣，12 月 28 日以前 */
export const facts = (app, r) => [r.title ? `第${zh(nth(app, r))}次` : null, `每份最多 ${r.data.n || 5} 樣`, r.due && new Date(r.due).getMonth() + 1 + ' 月 ' + new Date(r.due).getDate() + ' 日以前'].filter(Boolean).join('，');

/** 這一輪現在的樣子（從我這邊看） */
export function look(app, r) {
  const s = app.store, me = app.me, pair = r.data.mode === 'pair', all = r.data.mode === 'all', picks = s.list('pick', { parent: r.id }), mine = picks.find((p) => p.author === me) || null, rest = picks.filter((p) => p !== mine);
  const until = pair ? null : Date.parse(r.data.until || '') || null, over = r.state === 'done' || (r.state === 'drawn' && !!until && until <= s.now());
  const who = pair ? app.room.people.map((p) => p.id) : r.state ? (r.data.who || []) : marks(r, 'join').map((m) => m.p), here = who.filter((id) => app.room.people.some((p) => p.id === id)), inn = who.includes(me);
  const open = pair ? !!mine && !mine.fresh && rest.some((p) => !p.sealed) : over && picks.some((p) => !p.sealed);
  const mineTo = (p) => all || pair || p.data.to === me, toMe = open ? rest.filter((p) => !p.sealed && mineTo(p)) : [];
  const step = !pair && !r.state ? 'join' : open ? (inn && !mine && r.state === 'drawn' ? 'late' : 'open') : !inn ? 'out' : mine ? 'wait' : 'write';
  return { r, pair, all, picks, mine, rest, who, here, inn, open, over, until, toMe, step, lack: here.filter((id) => !picks.some((p) => p.author === id)) };
}
/** 收到的人蓋過的章：{ 第幾樣: { r 感想, t 一句, d 時間 } } */
export const stamps = (p, who) => (who ? marks(p, 'done').find((m) => m.p === who)?.v : myMark(p, 'done')) || {};
/** 這張清單是寫給誰的 */
export const reader = (app, p) => (p.data.to && p.data.to !== 'all' ? p.data.to : null);
/** 我收到的、還沒動的東西：[{ r, p, i, it }]，新的在前面 */
export function todo(app) {
  const out = [];
  for (const r of app.store.list('round', { sort: (a, b) => b.made - a.made })) { const l = look(app, r); if (l.open) for (const p of l.toMe) { const got = stamps(p); (p.data.items || []).forEach((it, i) => { if (!got[i]) out.push({ r, p, i, it }); }); } }
  return out;
}
/** 一句話最多寫幾個字：蓋章的標記有大小上限，東西越多一句就越短 */
export const room = (n) => Math.min(120, Math.floor((1900 / Math.max(1, n) - 48) / 3));
export const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
export const link = (u) => { const x = String(u || '').trim(); if (!x) return ''; const y = /^https?:\/\//i.test(x) ? x : 'https://' + x; try { const z = new URL(y); return z.hostname.includes('.') && /^https?:$/.test(z.protocol) ? z.href : null; } catch { return null; } };
