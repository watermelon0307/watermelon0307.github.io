// 聊天氣泡：樣式清單、配色、把設定穿到一顆氣泡上。長相在 os/link/skin.css（sk-），房間和預覽用同一份。
// 設定 { k:樣式, c:底色或 null（跟著系統配色）, l:線色或 null（自動）, r:圓角 0–24, t:'none' 四角一樣 | 'nub' 收一個角 | 'tail' 小尾巴 }。
// 每個底色都算一組白天、一組晚上：晚上開聊天不會有一塊亮得刺眼的氣泡，字永遠讀得清楚（≥ 4.5 : 1）。
import { contrast, ink, isHex, lch, lineOf, mix, night, nightLine, of } from './paint.mjs';

/** round＝可以調圓角和角的形狀；under＝線會走到字的下面，字色要連線一起算；line＝有線色可以選 */
export const BUBBLES = [
  { k: 'plain', name: '素面', round: true, c: null, l: null, r: 18, t: 'nub' },
  { k: 'line', name: '細線', round: true, line: true, c: '#c9daec', l: null, r: 18, t: 'nub' },
  { k: 'duo', name: '雙框', line: true, c: '#ebddb4', l: '#9a7b3e' },
  { k: 'letter', name: '信紙', line: true, under: true, c: '#f4eee0', l: '#b9705c' },
  { k: 'grid', name: '方格紙', line: true, under: true, c: '#eef2ec', l: '#7f9a86' },
  { k: 'memo', name: '折角', line: true, c: '#efe3a8', l: null },
  { k: 'stamp', name: '郵票', line: true, c: '#dccbe0', l: '#7b5c86' },
  { k: 'ticket', name: '票根', line: true, c: '#f0d3b4', l: '#a0603c' },
  { k: 'torn', name: '撕邊', line: true, c: '#d8d6d0', l: null },
  { k: 'stitch', name: '縫線', round: true, line: true, c: '#bfd9d6', l: '#fbfaf5', r: 16, t: 'none' },
  { k: 'tape', name: '紙膠帶', line: true, under: true, c: '#ddb3ae', l: '#f3dcd8' },
  { k: 'lace', name: '花邊', line: true, c: '#e9d5dc', l: '#ffffff' },
  { k: 'shade', name: '疊色', line: true, c: '#cfe3d4', l: '#d98f74' },
  { k: 'pixel', name: '像素', line: true, c: '#c5c0e0', l: '#4d4678' },
  { k: 'sketch', name: '手繪', line: true, c: '#fbfaf5', l: '#4a5563' },
  { k: 'twig', name: '枝葉', line: true, c: '#dde6cc', l: '#6d8a55' },
  { k: 'comic', name: '對白', line: true, under: true, c: '#ffffff', l: '#27313d' },
  { k: 'book', name: '書頁', line: true, c: '#efe9dc', l: '#6b5a45' },
  { k: 'wave', name: '青海波', line: true, c: '#d3e2ea', l: '#4f7d9c' },
  { k: 'seal', name: '落款', line: true, c: '#f3efe4', l: '#b0483a' },
  { k: 'film', name: '底片', line: true, c: '#33363b', l: '#d9d5c8' },
  { k: 'night', name: '星空', line: true, under: true, c: '#2c3a5c', l: '#e6dcae' }
];
const BY = Object.fromEntries(BUBBLES.map((b) => [b.k, b]));
export const styleOf = (k) => BY[k] || BUBBLES[0];
export const preset = (k) => { const b = styleOf(k); return { k: b.k, c: b.c, l: b.l, r: b.r ?? 12, t: b.t || 'none' }; };
export const FILLS = [['#c9daec', '霧藍'], ['#bfd9d6', '天青'], ['#cfe3d4', '薄荷'], ['#dde6cc', '嫩葉'], ['#a9b88f', '苔'], ['#ebddb4', '麥'], ['#f0d3b4', '杏'], ['#d9a58c', '陶'], ['#ddb3ae', '豆沙'], ['#e9d5dc', '藕粉'], ['#c5c0e0', '藤'], ['#d8d6d0', '石'], ['#fbfaf5', '紙白'], ['#2f3a4a', '墨'], ['#2f4a41', '松'], ['#6b3440', '酒'], ['#5a4636', '棕']];
/** 主色：送出鈕、連結、沒有自己挑底色的氣泡 */
export const ACCENTS = [['#517398', '霧藍'], ['#3a7a81', '青'], ['#457a5f', '松綠'], ['#687636', '橄欖'], ['#8e6a17', '蜂蜜'], ['#a35f2a', '杏'], ['#a65a48', '陶'], ['#b04a4f', '朱'], ['#a35977', '玫瑰'], ['#7a659c', '藤'], ['#56607a', '墨藍'], ['#6b6259', '棕灰']];
export const LINES = [['#4a5563', '墨'], ['#557da6', '藍'], ['#4f7d6b', '松綠'], ['#9a7b3e', '金'], ['#a0603c', '赭'], ['#b0483a', '朱'], ['#7b5c86', '紫'], ['#ffffff', '白']];

const memo = new Map();
/** 一組設定 → 白天與晚上各四個顏色（底、字、線、字下面的淡線）；c 是 null 時回傳 null，顏色交給系統配色 */
export function tones(cfg) {
  if (!isHex(cfg?.c)) return null;
  const key = cfg.k + cfg.c + (cfg.l || ''); if (memo.has(key)) return memo.get(key);
  const s = styleOf(cfg.k), line = isHex(cfg.l) ? cfg.l : lineOf(cfg.c);
  // 細線：顏色在線上，底只留一點點；底片、星空：永遠是深的
  const day = s.k === 'line' ? (lch(cfg.c)[0] > .6 ? mix(cfg.c, '#ffffff', .72) : cfg.c) : s.k === 'film' || s.k === 'night' ? dark(cfg.c) : cfg.c, dayLine = s.k === 'line' ? (isHex(cfg.l) ? cfg.l : lineOf(cfg.c)) : line;
  const nite = s.k === 'film' || s.k === 'night' ? dark(cfg.c) : night(day), out = { d: set(day, dayLine, s), n: set(nite, s.k === 'film' || s.k === 'night' ? dayLine : nightLine(dayLine), s) };
  memo.set(key, out); if (memo.size > 200) memo.delete(memo.keys().next().value); return out;
}
const dark = (c) => { const [L, C, h] = lch(c); return L <= .42 ? c : of(.3, Math.min(C, .05), h); };
function set(fill, line, s) {
  const text = ink(fill); let t = { tape: .34, comic: .3, grid: .2 }[s.k] || .26, soft = mix(fill, line, t);
  while (s.under && contrast(text, soft) < 5 && t > .02) soft = mix(fill, line, t *= .6);   // 字下面的線太深就調淡，不讓字變難讀
  return { bg: fill, ink: text, line, soft: s.under && contrast(text, soft) < 4.6 ? fill : soft };
}
/** 群組裡別人的氣泡：只留一點點他的顏色，形狀用素面，一屏才不會太花 */
export const calmed = (cfg) => { if (!isHex(cfg?.c)) return null; const [L, C, h] = lch(cfg.c); return { k: 'plain', c: of(L > .6 ? .945 : .9, Math.min(C, .021), h), l: null, r: 18, t: 'nub' }; };

const VARS = [['bg', 'bg'], ['ink', 'ink'], ['line', 'line'], ['soft', 'soft']], WAS = '__sk';
/** 把設定穿到一顆氣泡上（cfg＝null 就脫掉）。mine＝我說的（角與尾巴在右邊）；seal＝落款印章裡的那個字 */
export function dress(node, cfg, { mine = false, seal = '' } = {}) {
  for (const c of node[WAS] || []) node.classList.remove(c); node[WAS] = null;
  for (const v of ['--sk-r', ...VARS.flatMap(([n]) => ['--sk-' + n, '--skn-' + n])]) node.style.removeProperty(v);
  if (!cfg) return node;
  const s = styleOf(cfg.k), colour = tones(cfg), on = ['sk-b', 'sk-' + s.k, mine && 'sk-me', colour && 'sk-c', s.round && cfg.t !== 'none' && 'sk-' + (cfg.t || 'nub')].filter(Boolean);
  node.classList.add(...on); node[WAS] = on;
  if (s.round) node.style.setProperty('--sk-r', Math.min(24, Math.max(0, cfg.r ?? 18)) + 'px');
  if (colour) for (const [n, key] of VARS) { node.style.setProperty('--sk-' + n, colour.d[key]); node.style.setProperty('--skn-' + n, colour.n[key]); }
  if (s.k === 'seal') node.dataset.seal = seal || '印'; else delete node.dataset.seal;
  return node;
}
/** 主色 → 白天、晚上各一組：btn 按鈕的底、ink 按鈕上的字、acc 直接寫在底色上的字 */
export function accent(c) {
  const [L, C, h] = lch(c), read = (base, step) => { let l = L, v = c; while (contrast(v, base) < 4.6 && l > .08 && l < .98) v = of(l += step, C, h); return v; }, deep = of(Math.min(.76, Math.max(.52, L)), Math.min(C, .11), h);
  return { d: { btn: c, ink: ink(c), acc: read('#e6ecf3', -.02) }, n: { btn: deep, ink: ink(deep), acc: read('#2c3342', .02) } };
}
/** 把主色套在一塊畫面上；null＝拿掉 */
export function tint(el, c) {
  const a = isHex(c) ? accent(c) : null; el.classList.toggle('sk-acc', !!a);
  for (const k of ['btn', 'ink', 'acc']) for (const [n, p] of [['d', '--ac-'], ['n', '--acn-']]) if (a) el.style.setProperty(p + k, a[n][k]); else el.style.removeProperty(p + k);
  return el;
}
/** 兩份設定是不是一樣。伺服器會把鍵重新排過、把 null 拿掉，所以先整理成同一種寫法再比 */
const flat = (x) => JSON.stringify(x ?? null, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([, y]) => y != null).sort(([p], [q]) => (p < q ? -1 : 1))) : v));
export const same = (a, b) => flat(a) === flat(b);
