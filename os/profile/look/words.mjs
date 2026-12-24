// 用一句話配色：從一句話裡找得到的東西（海、車站、下雨、深夜、薄荷綠…）配出背景、氣泡、進場和主色。
// 全部在這台裝置上算，不用連網路。第 n 次按「再一組」給不同的搭配；同一句話、同一個 n，永遠是同一組。
//   compose('下過雨的車站', 0) → { name, look }；withPalette(文字, { bg, soft, acc }) → 別人（AI）給了顏色時用那幾個顏色
import { contrast, isHex, lch, of } from './paint.mjs';
import { styleOf } from './bubbles.mjs';

const turn = (deg) => deg * Math.PI / 180;
/** 看到什麼 → 哪幾張背景、哪幾種氣泡、怎麼進場、進場說什麼、色相（度）、彩度倍率、深（-1）或淺（1） */
const SEEN = [
  [/車站|月台|捷運|火車|鐵道|公車|轉車/, { p: ['river', 'hills', 'field'], b: ['ticket', 'film', 'line'], e: ['ticket', 'slip'], t: '到站了', h: 40 }],
  [/機場|飛機|旅行|旅|遠方|出發|護照|明信片/, { p: ['topo', 'sea', 'hills'], b: ['stamp', 'ticket', 'duo'], e: ['plane', 'stamp'], t: '落地了', h: 35 }],
  [/雨|傘|颱風|潮濕/, { p: ['rain', 'window', 'river'], b: ['line', 'memo', 'plain'], e: ['ripple', 'light'], t: '躲雨來了', h: 228, C: .6 }],
  [/雪|冬|冰|霜|聖誕/, { p: ['snow', 'branch', 'stars'], b: ['lace', 'line', 'stitch'], e: ['slip', 'ripple'], t: '踩著雪來了', h: 246, C: .55, L: 1 }],
  [/海|浪|沙灘|港|碼頭|島|燈塔/, { p: ['sea', 'topo', 'river'], b: ['wave', 'plain', 'shade'], e: ['ripple', 'plane'], t: '上岸了', h: 226 }],
  [/河|湖|溪|水|泳|魚/, { p: ['river', 'sea', 'leaves'], b: ['wave', 'line', 'plain'], e: ['ripple'], t: '游過來了', h: 205, C: .8 }],
  [/山|稜線|雲|霧|登頂|步道/, { p: ['hills', 'topo', 'snow'], b: ['line', 'plain', 'seal'], e: ['leaf', 'plane'], t: '下山了', h: 242, C: .7 }],
  [/森林|森|樹|葉|苔|竹|植物|露營/, { p: ['leaves', 'topo', 'hills'], b: ['twig', 'line', 'torn'], e: ['leaf', 'light'], t: '踩著葉子來了', h: 138 }],
  [/稻|麥|田|鄉|草原|牧|野餐/, { p: ['field', 'hills', 'leaves'], b: ['twig', 'grid', 'memo'], e: ['leaf', 'light'], t: '收工了', h: 92 }],
  [/櫻|梅|花|春|園|玫瑰|桃/, { p: ['branch', 'leaves', 'window'], b: ['lace', 'twig', 'stamp'], e: ['leaf', 'slip'], t: '帶花來了', h: 6, L: 1 }],
  [/星|宇宙|銀河|太空|流星|望遠鏡/, { p: ['stars', 'snow', 'river'], b: ['night', 'line', 'plain'], e: ['ripple', 'plane'], t: '降落了', h: 278, L: -1 }],
  [/月|失眠|凌晨|深夜|半夜|夜/, { p: ['stars', 'river', 'rain'], b: ['night', 'plain', 'film'], e: ['ripple', 'light'], t: '還沒睡', h: 268, L: -1 }],
  [/黃昏|傍晚|夕|落日|晚霞|放學|下班/, { p: ['river', 'field', 'sea'], b: ['shade', 'ticket', 'plain'], e: ['light', 'leaf'], t: '下班了', h: 48, C: 1.2 }],
  [/清晨|早晨|早上|晨|日出|早餐/, { p: ['window', 'sea', 'hills'], b: ['line', 'letter', 'plain'], e: ['light', 'slip'], t: '早', h: 74, L: 1 }],
  [/夏|晴|太陽|冰棒|西瓜|蟬/, { p: ['sea', 'field', 'leaves'], b: ['shade', 'memo', 'comic'], e: ['light', 'ripple'], t: '曬著太陽來了', h: 172, C: 1.2, L: 1 }],
  [/秋|楓|落葉|栗子|柿/, { p: ['field', 'branch', 'leaves'], b: ['twig', 'torn', 'letter'], e: ['leaf'], t: '踩著落葉來了', h: 54, C: 1.1 }],
  [/圖書館|書|讀|小說|詩|字/, { p: ['window', 'xuan', 'linen'], b: ['book', 'letter', 'line'], e: ['slip', 'light'], t: '讀到這一頁', h: 72, C: .6 }],
  [/信|郵|筆|紙|日記|手帳/, { p: ['linen', 'grid', 'xuan'], b: ['letter', 'stamp', 'tape'], e: ['slip', 'stamp'], t: '有你的信', h: 30, C: .7 }],
  [/茶|禪|墨|毛筆|古|廟|和室|水墨/, { p: ['xuan', 'branch', 'hills'], b: ['seal', 'book', 'letter'], e: ['ink', 'leaf'], t: '到了', h: 80, C: .45 }],
  [/咖啡|可可|麵包|餅乾|烘焙|奶/, { p: ['linen', 'window', 'xuan'], b: ['stitch', 'ticket', 'duo'], e: ['slip', 'light'], t: '買咖啡回來了', h: 58, C: .75 }],
  [/電影|底片|膠卷|戲院|攝影|相機|黑白/, { p: ['river', 'linen', 'rain'], b: ['film', 'ticket', 'duo'], e: ['ticket', 'light'], t: '入場了', h: 70, C: .3 }],
  [/城市|街|巷|霓虹|橋|高樓|便利商店|路燈/, { p: ['river', 'rain', 'window'], b: ['film', 'comic', 'plain'], e: ['light', 'ticket'], t: '轉個彎就到', h: 262 }],
  [/遊戲|像素|電動|街機|勇者|魔王/, { p: ['grid', 'stars', 'topo'], b: ['pixel', 'comic', 'plain'], e: ['plane', 'ticket'], t: '上線了', h: 292 }],
  [/漫畫|動畫|熱血|番|同人/, { p: ['grid', 'field', 'sea'], b: ['comic', 'sketch', 'memo'], e: ['ink', 'plane'], t: '登場', h: 24, C: 1.2 }],
  [/畫|速寫|素描|顏料|塗鴉/, { p: ['linen', 'grid', 'xuan'], b: ['sketch', 'shade', 'tape'], e: ['ink', 'slip'], t: '畫到一半', h: 48 }],
  [/學校|教室|考|作業|筆記|課|黑板/, { p: ['grid', 'window', 'leaves'], b: ['grid', 'memo', 'sketch'], e: ['slip', 'plane'], t: '下課了', h: 150, C: .7 }],
  [/音樂|歌|唱片|吉他|鋼琴|耳機|爵士/, { p: ['river', 'window', 'stars'], b: ['shade', 'night', 'duo'], e: ['ripple', 'light'], t: '前奏結束', h: 304 }],
  [/貓|狗|兔|毛|鳥|動物/, { p: ['window', 'linen', 'leaves'], b: ['stitch', 'sketch', 'torn'], e: ['slip', 'leaf'], t: '帶著毛來了', h: 62 }],
  [/毛線|針線|布|棉|手作|編織|毯/, { p: ['linen', 'window', 'grid'], b: ['stitch', 'lace', 'tape'], e: ['slip'], t: '到了', h: 20, C: .7 }],
  [/房間|窗|家|床|沙發|陽台|午後|午睡/, { p: ['window', 'linen', 'leaves'], b: ['line', 'stitch', 'plain'], e: ['light', 'leaf'], t: '到家了', h: 76, L: 1 }],
  [/雜貨|復古|老|舊|懷舊|古董|昭和/, { p: ['linen', 'xuan', 'field'], b: ['duo', 'ticket', 'stamp'], e: ['ticket', 'stamp'], t: '推門進來', h: 66, C: .8 }]
];
/** 直接說了顏色就聽他的 */
const HUES = [[/墨綠|松綠|橄欖/, 140, 1, -1], [/薄荷|湖水|青瓷|青/, 178, 1, 1], [/綠|抹茶/, 142, 1], [/天藍|水藍/, 232, 1, 1], [/靛|藏青|海軍|深藍/, 262, 1.1, -1], [/藍/, 246, 1], [/薰衣草|藤/, 300, .9, 1], [/紫|葡萄/, 302, 1.1], [/粉|藕|櫻/, 6, .9, 1], [/酒紅|暗紅/, 16, 1.2, -1], [/紅|朱/, 26, 1.4], [/橘|橙|南瓜/, 54, 1.4], [/黃|檸檬|蜂蜜|金/, 92, 1.3], [/米|杏|奶茶|燕麥/, 72, .6, 1], [/棕|褐|焦糖|巧克力/, 58, .9, -1], [/灰|銀|石/, 250, .12], [/黑/, 260, .1, -1], [/白/, 240, .1, 1]];
const MOOD = [[/安靜|溫柔|淡|平靜|慢|輕/, .75, 0], [/深|暗|沉|孤單|冷/, .9, -1], [/亮|明亮|透明|乾淨/, 1, 1], [/熱鬧|派對|開心|鮮豔|活潑/, 1.45, 0]];
/** 一個都沒看懂的時候，從這幾種挑一種 */
const ELSE = [0, 6, 10, 12, 16, 18, 21, 29];

const hash = (s) => { let n = 7; for (const c of s) n = (n * 33 + c.codePointAt(0)) >>> 0; return n; };
/** 白字放得上去的主色：太亮就往下壓 */
export const deep = (c) => { const [L, C, h] = lch(c); let l = Math.min(.56, Math.max(.36, L)), v = of(l, Math.min(C, .11), h); while (contrast('#ffffff', v) < 4.9 && l > .2) v = of(l -= .01, Math.min(C, .11), h); return v; };
/** 背景的色調落在這個明暗範圍，紙和風景才好看 */
const tinted = (c) => { const [L, C, h] = lch(c); return of(Math.min(.82, Math.max(.6, L)), Math.min(C, .075), h); };

function read(text) {
  const hue = HUES.find(([re]) => re.test(text)), rest = hue ? text.replace(hue[0], ' ') : text, feel = MOOD.filter(([re]) => re.test(text));   // 「墨綠色森林」的墨是顏色，不是毛筆
  const found = SEEN.map(([re, x]) => [rest.search(re), x]).filter(([i]) => i >= 0).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
  if (!found.length) found.push(SEEN[ELSE[hash(text) % ELSE.length]][1]);
  const first = (k) => found.find((x) => x[k] !== undefined)?.[k], C = (hue ? hue[2] : first('C') ?? 1) * feel.reduce((n, [, x]) => n * x, 1), L = feel.find(([, , x]) => x)?.[2] ?? hue?.[3] ?? found.map((x) => x.L).find(Boolean) ?? 0;
  // 中文的主角在後面（清晨的「海」），前面的是天氣和時間：兩邊都有的先用，再來是主角的
  const back = [...found].reverse(), n = (k, y) => found.filter((x) => x[k].includes(y)).length, all = (k) => [...new Set(back.flatMap((x) => x[k]))]; return { p: all('p').sort((a, b) => n('p', b) - n('p', a)), b: all('b'), e: all('e'), t: found.at(-1).t, h: hue ? hue[1] : first('h'), C, L };
}
/** 氣泡跟背景的關係，一組一種：鄰近色、同一個色相深一點、淡淡的對比色、另一邊的鄰近色。[色相差, 明度, 彩度] */
const PAIR = [[22, .89, .046], [-6, .84, .058], [172, .935, .02], [-34, .9, .04]], DARK = [[10, .38, .045], [-20, .9, .03], [30, .34, .04], [-8, .8, .05]];
/** 這幾種是紙：底留白，顏色放在線上 */
const PAPERY = new Set(['letter', 'book', 'seal', 'sketch', 'grid', 'comic']);
export function compose(text, n = 0) {
  const words = String(text || '').trim(), m = read(words), at = (deg) => turn(m.h + deg), k = m.b[n % m.b.length], C = Math.min(1.4, m.C), [turned, L, c] = (m.L < 0 ? DARK : PAIR)[n % 4];
  const fill = PAPERY.has(k) && L > .6 ? of(.955, .014, at(0)) : k === 'film' || k === 'night' ? of(.32, .04 * C + .004, at(turned)) : of(m.L > 0 && L > .6 ? Math.min(.94, L + .02) : L, c * C + .003, at(turned)), light = lch(fill)[0] > .6;
  const look = { bg: { k: m.p[n % m.p.length], c: of(m.L < 0 ? .64 : m.L > 0 ? .8 : .74, .055 * C + .004, at(0)) }, bubble: { k, c: fill, l: styleOf(k).line ? of(light ? .5 : .84, (light ? .08 : .05) * C + .008, at(light ? 0 : turned)) : null, r: [18, 20, 14, 22][n % 4], t: ['nub', 'nub', 'tail', 'none'][n % 4] }, enter: { k: m.e[n % m.e.length], t: m.t }, acc: deep(of(.52, .085 * C + .012, at(0))) };
  return { name: nameFrom(words), look };
}
/** 顏色由別人給（bg 底、soft 淺色、acc 重點色），紙、氣泡和進場還是照這句話挑 */
export function withPalette(text, p = {}, n = 0) {
  const { name, look } = compose(text, n), hex = (c) => (isHex(String(c).toLowerCase()) ? String(c).toLowerCase() : null), bg = hex(p.bg), soft = hex(p.soft), acc = hex(p.acc);
  return { name, look: { ...look, bg: { ...look.bg, ...(bg ? { c: tinted(bg) } : {}) }, bubble: { ...look.bubble, ...(soft ? { c: soft } : {}), ...(acc && look.bubble.l ? { l: acc } : {}) }, acc: acc ? deep(acc) : look.acc } };
}
/** 主題的名字：就用那句話，拿掉標點，太長就在字詞之間收住 */
export const nameFrom = (text) => [...String(text || '').replace(/[\s,.，。、！？!?「」『』《》（）()]+/g, ' ').trim()].slice(0, 12).join('').trim();
/** 沒有靈感的時候按一下就填進去 */
export const HINTS = ['下過雨的車站', '清晨的海', '圖書館窗邊', '深夜便利商店', '秋天的稻田', '奶奶的雜貨店', '失眠看星星', '薄荷綠的夏天'];
