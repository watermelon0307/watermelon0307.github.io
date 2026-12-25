// 沒有模型時也聽得懂「換成抹茶主題」「開深色」「字大一點」。開機就載入，所以只有規則，不碰畫面。
import { allThemes, STYLES } from '../../core/theme.mjs';
import { settings } from '../../core/settings.mjs';
const NICK = { 粉紅: 'berry', 粉色: 'berry', 草莓: 'berry', 原味: 'origin', 綠色: 'matcha', 森林: 'pine', 紫色: 'taro', 藍色: 'sea', 黑白: 'plain', 極簡: 'plain', 玻璃: 'glass', 賽博: 'cyber', 霓虹: 'cyber', 起司: 'origin' };
const ABOUT = /主題|外觀|介面|佈景|布景|配色|風格|畫面|樣式|\bUI\b/i, ASK = /換|改|切|用|變|套|開|關|打開|關掉|調|設/;
export function matchLook(text) {
  const s = text.replace(/\s+/g, ''), a = {}; let score = 0; const about = ABOUT.test(s); if (s.length > 40) return null;
  // 「換成日系極簡風格」：整套風格。名字和主題重複的（奶油起司）要說「風格」才算
  const st = STYLES.find((x) => s.includes(x.name) || s.includes(x.name.slice(-2)) && /風格/.test(s)); if (st && ASK.test(s) && (/風格/.test(s) || !allThemes().some((t) => t.name === st.name))) return { args: { style: st.id }, score: 0.95 };
  const hit = allThemes().find((t) => s.includes(t.name)) || allThemes().find((t) => Object.entries(NICK).some(([k, id]) => id === t.id && s.includes(k)));
  if (hit && ASK.test(s) && (about || new RegExp(`^(?:請|幫我|麻煩)*(?:把)?(?:換|改|切換?|變|套)(?:成|到|用|上)?${hit.name}(?:起司|色系)?[吧。！!]*$`).test(s) || Object.entries(NICK).some(([k, id]) => id === hit.id && new RegExp(`^(?:請|幫我|麻煩)*(?:把)?(?:換|改|切換?|變|套)(?:成|到|用|上)?${k}(?:起司|色系)?[吧。！!]*$`).test(s)))) { a.theme = hit.name; score = about ? 0.95 : 0.72; }
  if (/(深色|暗色|夜間|黑夜|夜晚)(模式|主題|外觀|介面)|(開|切|換|改)(成|到|為|啟)?(深色|暗色|夜間|夜晚模式)|關燈模式/.test(s)) { a.mode = /關(掉|閉)?(深色|暗色|夜間)/.test(s) ? 'light' : 'dark'; score = 0.94; }
  else if (/(淺色|亮色|日間|白天)(模式|主題|外觀|介面)|(開|切|換|改)(成|到|為)?(淺色|亮色|日間|白天模式)/.test(s)) { a.mode = 'light'; score = 0.94; }
  else if (/(日夜|外觀|主題|深色)?(跟著|跟隨|依照)系統/.test(s) && (about || /日夜|深色/.test(s))) { a.mode = 'auto'; score = 0.9; }
  if (/毛玻璃|霧面玻璃/.test(s) && ASK.test(s)) { a.glass = !/關|不要|拿掉|取消/.test(s); score = 0.94; }
  if (/(字|文字|字體|字級).{0,3}(放大|大一點|大一些|太小|變大|再大)/.test(s)) { a.scale = step(0.1); score = 0.92; } else if (/(字|文字|字體|字級).{0,3}(縮小|小一點|小一些|太大|變小|再小)/.test(s)) { a.scale = step(-0.1); score = 0.92; }
  if (about || /圓角|邊角/.test(s)) { if (/圓一點|圓潤|更圓|圓角大/.test(s)) { a.round = 'soft'; score = 0.88; } else if (/方一點|方正|直角|圓角小/.test(s)) { a.round = 'sharp'; score = 0.88; } }
  if (about || /密度|版面|排列/.test(s)) { const d = /緊湊|密一點|擠一點/.test(s) ? 'compact' : /寬鬆|鬆一點/.test(s) ? 'loose' : /舒適|標準密度/.test(s) ? 'cozy' : ''; if (d) { a.density = d; score = 0.88; } }
  if (/高對比/.test(s) && ASK.test(s)) { a.contrast = !/關|不要|取消/.test(s); score = 0.92; }
  const font = [['手寫', 'hand'], ['粉圓', 'round'], ['明體', 'serif'], ['黑體', 'noto'], ['系統字', 'system']].find(([k]) => s.includes(k)); if (font && /字/.test(s) && /換|改|用/.test(s) && (about || /字體|字型/.test(s) || /(換|改|用)(成|用)?(手寫字|粉圓|明體|黑體|系統字)[吧。]*$/.test(s))) { a.font = font[1]; score = Math.max(score, 0.88); }
  if (/(背景|桌布).{0,6}(星點|星星)/.test(s)) { a.live = 'stars'; score = 0.88; } else if (/(背景|桌布).{0,6}(海浪|波浪)/.test(s)) { a.live = 'wave'; score = 0.88; } else if (/(背景|桌布).{0,6}(飄|落葉|花瓣|下雪)/.test(s)) { a.live = 'fall'; score = 0.88; }
  if (/(外觀|主題|介面).{0,4}(恢復|還原|重設|重置)|(恢復|還原|重設).{0,4}(外觀|主題|介面)/.test(s)) return { args: { reset: true }, score: 0.95 };
  return Object.keys(a).length ? { args: a, score } : null;
}
const step = (d) => Math.round(Math.max(0.867, Math.min(1.333, settings.peek('theme.scale', 1) + d)) * 100) / 100;
export function matchMake(text) {
  const m = /(?:做|配|設計|弄|生成|產生|來)(?:一|出)?(?:套|個|組)?(.{2,24}?)(?:的|風格的?|感覺的?)?(?:主題|配色|佈景|介面)[吧。！!]*$/.exec(text.replace(/\s+/g, '')); if (!m || /自己/.test(m[1])) return null; const c = /#?[0-9a-f]{6}\b/i.exec(m[1]);
  return { args: c ? { color: '#' + c[0].replace('#', '') } : { feel: m[1].replace(/^(一套|一個|有|像)/, '') }, score: 0.9 };
}
