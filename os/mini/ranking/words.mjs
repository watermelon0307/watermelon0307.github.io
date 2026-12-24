// 年度榜單的字：六套獎項、怎麼念名次、票數。沒有畫面、不連網路。
export const SETS = [
  ['anime', '動漫', ['最佳動畫', '最佳漫畫', '最催淚', '年度角色', '最好的反派', '年度片頭曲', '忘不掉的一句台詞', '最可惜的作品']],
  ['screen', '影視和書', ['最佳電影', '最佳影集', '最佳小說', '最好的結局', '年度配樂', '最想再看一次', '看到一半走掉的']],
  ['food', '吃喝', ['年度餐廳', '年度早餐', '最好喝的一杯', '年度宵夜', '貴但值得', '自己煮得最好的一道', '不會再去的']],
  ['us', '我們', ['年度出門', '最好笑的一天', '年度照片', '年度臨時起意', '最常講的一句話', '年度雷包', '明年還想一起做的事']],
  ['music', '音樂', ['年度歌曲', '年度專輯', '循環最多次', '年度現場', '開車聽的', '深夜聽的', '年度新人']],
  ['game', '遊戲', ['年度遊戲', '最好的劇情', '最佳配樂', '玩最久的', '最好的合作', '最難的一關', '買了沒玩的']]
];
/** 印刷的配色：底、紙、點綴 */
export const INKS = [['ink', '墨'], ['red', '朱'], ['blue', '藍'], ['pine', '松']];
const D = '零一二三四五六七八九';
export const zh = (n) => (n < 0 || n > 99 || n % 1 ? String(n) : n < 10 ? D[n] : (n < 20 ? '' : D[Math.floor(n / 10)]) + '十' + (n % 10 ? D[n % 10] : ''));
export const place = (r) => (r === 1 ? '首獎' : `第${zh(r)}名`);
const LAT = /[A-Za-z0-9\u00C0-\u024F]/, HAN = /[\u3400-\u9fff]/, glue = (a, b) => (a && b && ((LAT.test(a.at(-1)) && HAN.test(b[0])) || (HAN.test(a.at(-1)) && LAT.test(b[0]))) ? a + ' ' + b : a + b);
/** say`${名字}投了`：英文名字、數字跟中文之間自己空一格 */
export const say = (s, ...v) => s.reduce((out, t, i) => (i ? glue(glue(out, String(v[i - 1] ?? '')), t) : t), '');
export const names = (list, max = 3) => (list.length > max ? say`${list.slice(0, max - 1).join('、')}等 ${list.length} 個人` : list.length < 2 ? list[0] || '' : say`${list.slice(0, -1).join('、')}和${list.at(-1)}`);
/** 一個標題多寬（中文一格，英文數字大約半格） */
export const wide = (s) => [...String(s)].reduce((a, c) => a + (/[\u2e80-\uffef]/.test(c) ? 1 : /[A-Z0-9MWmw@%&]/.test(c) ? .68 : /[ilj.,'’ |!:;]/.test(c) ? .3 : .52), 0);
const words = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('zh-Hant', { granularity: 'word' }) : null;
/** 不能拆開的一小塊：一個詞、一個英文字；標點跟著前面那一塊 */
function blocks(t) {
  const out = []; for (const p of words ? Array.from(words.segment(t), (x) => x.segment) : t.match(/[A-Za-z0-9'’.-]+|\s+|./gsu) || []) if (out.length && (/^[\s，。、：；！？」』）〉》】!?,.:;)\]]+$/.test(p) || /[「『（〈《【([]$/.test(out.at(-1)))) out[out.length - 1] += p; else out.push(p); return out;
}
/** 把一個名字折成最少行、每行差不多長（一行最多 max 格寬）。不拆開詞，有標點就盡量斷在標點 */
export function lines(s, max) {
  const t = String(s).trim(), w = wide(t); if (w <= max) return [t];
  const u = blocks(t), n = Math.min(4, u.length, Math.ceil(w / max - .04)), goal = w / n, end = (x) => (/[\u2e80-\uffef]\s$/.test(x) ? 7 : /[\s，。、：；！？）」』】]$/.test(x) ? 2.2 : 0);
  let best = [{ c: 0, at: [] }];   // best[i]：前 i 塊排成 k 行最好的排法
  for (let k = 1; k <= n; k++) { const now = []; for (let i = k; i <= u.length; i++) for (let j = k - 1; j < i; j++) { if (!best[j]) continue; const x = u.slice(j, i).join(''), y = wide(x.trim()), c = best[j].c + (y - goal) ** 2 + (y > max ? (y - max) * 30 : 0) - (i < u.length ? end(x) : 0); if (!now[i] || c < now[i].c) now[i] = { c, at: [...best[j].at, x.trim()] }; } best = now; }
  return best[u.length].at.filter(Boolean);
}
export const dayEnd = (t) => { const d = new Date(t); d.setHours(23, 59, 0, 0); return d.getTime(); };
export const day = (t) => { const d = new Date(t); return d.getMonth() + 1 + ' 月 ' + d.getDate() + ' 日'; };
