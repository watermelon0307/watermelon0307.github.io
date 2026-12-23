// 公開之前看一遍。只提醒，不幫人決定；真的不能放的才擋
import { entryOf } from './data.mjs';

const luhn = (s) => { let sum = 0, two = false; for (let i = s.length - 1; i >= 0; i--) { let d = +s[i]; if (two && (d *= 2) > 9) d -= 9; sum += d; two = !two; } return sum % 10 === 0; };
const RULES = [
  ['電話號碼', (t) => /(^|\D)(09\d{2}[-\s]?\d{3}[-\s]?\d{3}|0[2-8][-\s]\d{3,4}[-\s]?\d{4})(?!\d)/.test(t)],
  ['身分證字號', (t) => /(^|[^A-Za-z0-9])[A-Z][12]\d{8}(?!\d)/.test(t)],
  ['卡號', (t) => (t.match(/\d(?:[ -]?\d){12,15}/g) || []).some((x) => luhn(x.replace(/\D/g, '')))],
  ['住址', (t) => /[\u4e00-\u9fff]{1,3}[縣市].{0,14}[路街巷弄].{0,10}\d+\s?號/.test(t)],
  ['密碼或金鑰', (t) => /(密碼|password|passwd|token|api[ _-]?key|金鑰)\s*[:：=]\s*\S{4,}/i.test(t)]
];
/** 這段文字裡像個資的東西 */
export function privateBits(text, own = '') { const t = String(text || ''), out = RULES.filter(([, hit]) => hit(t)).map((r) => r[0]); if ((t.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) || []).some((m) => m.toLowerCase() !== own.toLowerCase())) out.push('電子郵件'); return out; }

/** → [{ tone: 'bad'|'warn', text, item?, panel? }]，bad 表示還不能公開 */
export function review(site) {
  const out = [], live = site.items.filter((x) => !x.hide).map((x) => ({ x, e: entryOf(x) })), ok = live.filter((r) => r.e.ok), gone = live.length - ok.length;
  if (!ok.length) out.push({ tone: 'bad', text: '還沒有放東西進來', panel: 'items' });
  if (gone) out.push({ tone: 'warn', text: `${gone} 則筆記上了鎖或已經刪掉，不會放進去`, item: live.find((r) => !r.e.ok).x.id });
  for (const { x, e } of ok) { const bits = privateBits([e.title, e.summary, e.text, x.text, ...(x.images || []).flatMap((m) => [m.alt, m.caption])].join('\n'), site.email); if (bits.length) out.push({ tone: 'warn', text: `「${e.title}」裡好像有${bits.join('、')}`, item: x.id }); }
  const mine = privateBits([site.about, site.tagline].join('\n'), site.email); if (mine.length) out.push({ tone: 'warn', text: `「關於」裡好像有${mine.join('、')}`, panel: 'info' });
  const noAlt = ok.filter(({ x }) => (x.images || []).length > 1 && x.images.some((m) => !m.alt)); if (noAlt.length) out.push({ tone: 'warn', text: `${noAlt.length} 件作品的圖還沒有說明文字，看不見圖的人會不知道是什麼`, item: noAlt[0].x.id });
  const bare = ok.find(({ x }) => (x.type === 'link' && !x.url) || (x.type !== 'note' && !x.title)); if (bare) out.push({ tone: 'warn', text: bare.x.type === 'link' && !bare.x.url ? '有連結還沒填網址，先不會出現' : '有作品還沒有標題', item: bare.x.id });
  if (!site.tagline && !site.about) out.push({ tone: 'warn', text: '還沒有一句介紹，搜尋結果和分享時會空空的', panel: 'info' });
  return out;
}
