// 圖譜怎麼跟著主題走：把設計變數讀成實際顏色與字體，主題一換就通知重畫。canvas 不認得 CSS 變數，所以要先換算。
//   readTheme(元素) → { key, dark, bg, surface, ink, …, tone:{ taro:{ base, soft, ink } }, nodes:[八格節點色], font:{ ui, title, hand, num }, weight:{ title, medium, plain }, stroke（圖示線條粗細）, scale（全站字級）, calm（少一點動畫） }
//   watchTheme(fn) → 取消監看的函式。fn(true) 代表字型剛載入完，量過的文字寬度要重量
import { parse, over, palette, isDark, mix, toHex, BRAND } from './color.mjs';
import { ensureFont } from '../core/fonts.mjs';

const SOFT = { cheese: '#fff1c9', caramel: '#fcefdc', taro: '#f3eff9', matcha: '#edf4e4', strawberry: '#fcebec', sea: '#e8f2f8', cocoa: '#f1ece6' };
const INK = { cheese: '#72510e', caramel: '#7f4a16', taro: '#5b4a86', matcha: '#466130', strawberry: '#953c47', sea: '#2c5c78', cocoa: '#5d5046' };
const PLAIN = { bg: '#fff9ed', surface: '#ffffff', 'surface-2': '#f8f3e9', raised: '#ffffff', ink: '#443b32', 'ink-2': '#6a5f54', 'ink-3': '#746859', line: 'rgba(68,59,50,.19)', 'line-2': 'rgba(68,59,50,.105)', accent: '#ffd66b', 'accent-ink': '#443b32', 'accent-2': '#e9af63', 'accent-soft': '#fff1c9', 'accent-line': '#e3b144' };
const SYSTEM = "'Inter','Noto Sans TC',-apple-system,BlinkMacSystemFont,'PingFang TC','Noto Sans CJK TC','Microsoft JhengHei',system-ui,sans-serif";
const FONT = { ui: SYSTEM, title: SYSTEM, num: `'JetBrains Mono',${SYSTEM}`, hand: "'Kaiti TC','DFKai-SB',cursive" };

let dot;
// oklch() 之類的新寫法：畫一個點再讀回來，讓瀏覽器自己換算
function byPixel(value) {
  dot ||= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  dot.clearRect(0, 0, 1, 1); dot.fillStyle = '#000'; dot.fillStyle = value; dot.fillRect(0, 0, 1, 1);
  return [...dot.getImageData(0, 0, 1, 1).data].map((v) => v / 255);
}

class Probe {
  constructor(root) {
    this.el = document.createElement('i');
    this.el.style.cssText = 'position:absolute;width:0;height:0;visibility:hidden;pointer-events:none;transition:none';
    root.appendChild(this.el);
    this.style = getComputedStyle(this.el);
  }
  color(value, fallback) {
    this.el.style.color = fallback; this.el.style.color = value;
    const seen = this.style.color;
    return parse(seen) || byPixel(seen);
  }
  font(value) { this.el.style.fontFamily = value; return this.style.fontFamily; }
  done() { this.el.remove(); }
}

// 圖後面真正的底色：可能放在頁面上，也可能放在卡片裡。淡出節點、文字描邊都要和它一樣，才不會看到一圈白邊
function paperBehind(el, fallback) {
  const layers = [];
  for (let n = el; n; n = n.parentElement) {
    const c = parse(getComputedStyle(n).backgroundColor);
    if (!c || c[3] === 0) continue;
    layers.push(c);
    if (c[3] > 0.98) return layers.reduceRight((under, top) => over(top, under), c);
  }
  return layers.reduceRight((under, top) => over(top, under), fallback);
}

// 手寫字體平常不下載，選了手寫造型才去拿。給 text 就等到那些字真的能畫（匯出用）
export async function needHand(theme, text = '') {
  await ensureFont('hand');
  if (text) await document.fonts?.load(`16px ${theme.font.hand}`, text).catch(() => null);
}

export function readTheme(el) {
  const p = new Probe(el), bg = paperBehind(el, p.color(`var(--bg, ${PLAIN.bg})`, PLAIN.bg)), t = { bg };
  for (const [name, fallback] of Object.entries(PLAIN)) if (name !== 'bg') t[name.replace(/-(\w)/g, (_, c) => c.toUpperCase())] = over(p.color(`var(--${name}, ${fallback})`, fallback), bg);
  t.dark = isDark(bg);
  t.tone = {};
  for (const name of Object.keys(SOFT)) t.tone[name] = { base: p.color(`var(--${name}, ${BRAND[name] || '#a8988a'})`, BRAND[name] || '#a8988a'), soft: over(p.color(`var(--${name}-soft, ${SOFT[name]})`, SOFT[name]), bg), ink: p.color(`var(--${name}-ink, ${INK[name]})`, INK[name]) };
  t.tone.mint = mint(t);
  t.font = Object.fromEntries(Object.entries(FONT).map(([name, stack]) => [name, p.font(`var(--f-${name}, ${stack})`)]));
  t.weight = { title: thick(p.style, '--w-t', 600), medium: thick(p.style, '--w-m', 500), plain: 400 };        // 只有一種粗細的字型，設計變數會把這兩個調成 400
  t.stroke = Math.max(0.75, Math.min(4, parseFloat(p.style.getPropertyValue('--sw')) || 1.75));               // 圖示線條的粗細
  p.done();
  t.nodes = palette(Object.fromEntries(Object.entries(t.tone).map(([k, v]) => [k, v.base])), t.dark);
  t.other = mix(t.ink3, bg, t.dark ? 0.35 : 0.42);
  t.calm = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off';
  t.scale = Math.max(0.8, Math.min(1.8, parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1));
  // 畫圖會用到的都算進來：其中一個變了才需要重畫
  t.key = [t.bg, t.ink, t.ink2, t.ink3, t.raised, t.surface, t.accent, t.accentInk, t.accent2, t.accentSoft, t.accentLine, ...t.nodes].map(toHex).join('') + [t.font.ui, t.font.title, t.font.num, t.font.hand, t.weight.title, t.weight.medium, t.stroke, t.scale, t.calm].join('|');
  t.of = (value) => named(t, value, el);
  return t;
}
const thick = (style, name, fallback) => { const v = parseInt(style.getPropertyValue(name), 10); return v >= 100 && v <= 900 ? v : fallback; };
// 設計變數沒有薄荷青：從抹茶綠和海鹽藍之間取
function mint({ tone: { matcha, sea } }) { return { base: mix(matcha.base, sea.base, 0.5), soft: mix(matcha.soft, sea.soft, 0.5), ink: mix(matcha.ink, sea.ink, 0.5) }; }

// 使用者資料裡的顏色：色名、色碼、var(--…)。看不懂就回 null，由呼叫端決定預設色
function named(t, value, el) {
  if (typeof value !== 'string' || !value) return null;
  if (t.tone[value]) return t.tone[value].base;
  const direct = parse(value);
  if (direct || !/^var\(--[\w-]+\)$/.test(value) || !el.isConnected) return direct;
  const p = new Probe(el), c = p.color(value, 'transparent');
  p.done();
  return c[3] ? c : null;
}

const listeners = new Set();
let watching = false;
const tell = (fonts) => { for (const f of [...listeners]) f(fonts === true); };
// 有些主題的顏色會慢慢轉過去：換的當下先讀一次，轉完再讀一次
const changed = () => { tell(); setTimeout(tell, 320); };
function start() {
  watching = true;
  const seen = new MutationObserver(changed), only = { attributes: true, attributeFilter: ['class', 'style', 'data-mode', 'data-theme', 'data-motion', 'data-font', 'data-glass'] };
  seen.observe(document.documentElement, only);
  if (document.body) seen.observe(document.body, only);
  for (const q of ['(prefers-color-scheme: dark)', '(prefers-reduced-motion: reduce)']) matchMedia(q).addEventListener('change', changed);
  document.fonts?.addEventListener?.('loadingdone', () => tell(true));
}
export function watchTheme(fn) {
  if (!watching) start();
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
