// 作品討論室的字：哪一種作品、怎麼數、第幾話怎麼念。沒有畫面、不連網路。
// 種類的代號跟坑單一樣（os/den/lib），從坑單挑進來不用再對。
export const KINDS = [['anime', '動畫'], ['series', '影集'], ['film', '電影'], ['manga', '漫畫'], ['novel', '小說'], ['game', '遊戲'], ['drama', '廣播劇'], ['other', '其他']];
export const UNITS = ['話', '集', '章', '卷', '回', '幕', '關', '頁'];
const OWN = { ep: '集', ch: '話', vol: '卷', sec: '章', page: '頁' };   // 坑單的單位 → 這裡的字
const FIRST = { anime: '話', series: '集', manga: '話', novel: '章', game: '章', drama: '集', other: '章' };
/** 這種作品在哪一刻：影像說幾分幾秒，書說第幾頁，遊戲都不好說 */
export const spot = (t) => (['anime', 'series', 'film', 'drama'].includes(t.data.k) ? 'time' : ['manga', 'novel'].includes(t.data.k) && t.data.unit !== '頁' ? 'page' : '');
export const kindName = (k) => (KINDS.find(([x]) => x === k) || KINDS.at(-1))[1];
export const firstUnit = (k) => FIRST[k] || '章';
export const fromWork = (w) => ({ k: KINDS.some(([x]) => x === w.kind) ? w.kind : 'other', unit: OWN[w.unit] || firstUnit(w.kind), n: +w.total > 0 && +w.total <= 9999 ? Math.round(+w.total) : null, by: w.creator || w.author || '' });
/** 一次看完的（電影）：只有看之前和看完之後 */
export const whole = (t) => t.data.k === 'film';
export const total = (t) => (whole(t) ? 1 : +t.data.n > 0 ? +t.data.n : 0);

const D = '零一二三四五六七八九';
export const zh = (n) => (n < 0 || n > 99 || n % 1 ? String(n) : n < 10 ? D[n] : (n < 20 ? '' : D[Math.floor(n / 10)]) + '十' + (n % 10 ? D[n % 10] : ''));
/** 標題：第九話；三位數改用數字 */
export const head = (t, u) => (!u ? '閒聊' : whole(t) ? '看完之後' : u > 99 ? `第 ${u} ${t.data.unit}` : `第${zh(u)}${t.data.unit}`);
/** 句子裡：第 9 話 */
export const at = (t, u) => (!u ? '閒聊' : whole(t) ? '看完之後' : `第 ${u} ${t.data.unit}`);
/** 看到哪裡：看到第 9 話、看完了、還沒開始 */
export const place = (t, u) => (!u ? '還沒開始看' : total(t) && u >= total(t) ? '看完了' : '看到' + at(t, u));
export const mmss = (s) => (s >= 3600 ? Math.floor(s / 3600) + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') : Math.floor(s / 60)) + ':' + String(s % 60).padStart(2, '0');
/** 「12:34」「1:02:03」「754」（秒）→ 秒；看不懂回 null */
export function secs(v) {
  const m = /^(?:(\d{1,2})[:：])?(\d{1,3})[:：](\d{1,2})$/.exec(v.trim()); if (m) return +m[3] < 60 ? (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] : null;
  return /^\d{1,2}$/.test(v.trim()) ? +v * 60 : /^\d{3,4}$/.test(v.trim()) && +v.trim().slice(-2) < 60 ? +v.trim().slice(0, -2) * 60 + +v.trim().slice(-2) : null;   // 「12」當成 12 分，「1234」當成 12:34
}
/** 字裡提到後面的第幾話：寫第 5 話的留言卻提到「第 8 話」，提醒他封到第 8 話 */
export function ahead(t, text, u) {
  if (whole(t)) return 0; let far = 0;
  for (const m of text.matchAll(/第\s*([0-9０-９]{1,4}|[一二三四五六七八九十百零兩]{1,5})\s*([話集章卷回幕關頁])/g)) { if (m[2] !== t.data.unit) continue; const n = num(m[1]); if (n > u && n > far && n <= (total(t) || 9999)) far = n; }
  return far;
}
export function num(s) {
  const d = s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)); if (/^\d+$/.test(d)) return +d;
  let sum = 0, cur = 0; for (const c of s.replace(/兩/g, '二')) { if (c === '百') { sum += (cur || 1) * 100; cur = 0; } else if (c === '十') { sum += (cur || 1) * 10; cur = 0; } else cur = Math.max(0, D.indexOf(c)); } return sum + cur;
}
const LAT = /[A-Za-z0-9\u00C0-\u024F]/, HAN = /[\u3400-\u9fff]/, glue = (a, b) => (a && b && ((LAT.test(a.at(-1)) && HAN.test(b[0])) || (HAN.test(a.at(-1)) && LAT.test(b[0]))) ? a + ' ' + b : a + b);
/** say`${名字}還沒看到`：英文名字、數字跟中文之間自己空一格 */
export const say = (s, ...v) => s.reduce((out, t, i) => (i ? glue(glue(out, String(v[i - 1] ?? '')), t) : t), '');
/** 小藍、阿哲和 Mina；太多人就「小藍、阿哲等 12 個人」 */
export const names = (list, max = 3) => (list.length > max ? say`${list.slice(0, max - 1).join('、')}等 ${list.length} 個人` : list.length < 2 ? list[0] || '' : say`${list.slice(0, -1).join('、')}和${list.at(-1)}`);

/** 頁邊記號：看書的人用鉛筆留在旁邊的那種 */
export const MARKS = [['same', '同感'], ['cry', '哭了'], ['laugh', '笑了'], ['shock', '嚇到'], ['what', '看不懂']];
export const VERDICT = { yes: '猜中了', half: '對一半', no: '沒猜中' };
