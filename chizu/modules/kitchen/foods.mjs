// 食材常識與讀字：放哪一格、大概能放幾天、在賣場哪一區、畫成什麼樣子；把「牛奶 雞蛋10顆 吐司 12/30 冷凍 水餃」讀成一樣一樣。純函式。
import { addDays, isDate } from '../../core/time.mjs';

export const PLACES = [{ v: 'cold', label: '冷藏', icon: 'refrigerator' }, { v: 'frozen', label: '冷凍', icon: 'snowflake' }, { v: 'dry', label: '常溫', icon: 'package' }];
export const placeName = (v) => PLACES.find((p) => p.v === v)?.label || '冷藏';
export const AISLES = [['veg', '蔬菜水果'], ['meat', '肉類海鮮'], ['dairy', '蛋奶豆腐'], ['bread', '麵包'], ['frozen', '冷凍'], ['dry', '米麵乾貨'], ['sauce', '調味醬料'], ['snack', '零食飲料'], ['home', '日用品'], ['other', '其他']];
export const aisleName = (v) => AISLES.find((a) => a[0] === v)?.[1] || '其他';

// 名稱與別名｜圖:顏色｜走道｜平常放哪｜冷藏幾天｜冷凍幾天｜常溫幾天。天數是沒開封、買回來當天算起的大概值，畫面上一律寫「約」
const TABLE = `
牛奶 鮮奶 鮮乳 低脂奶 全脂奶|carton:#8fb9d6|dairy|cold|7||
豆漿 米漿 燕麥奶 杏仁奶 堅果奶|carton:#d9b98a|dairy|cold|6||
優格 優酪乳 養樂多 布丁 奶酪|tub:#f0b9bf|dairy|cold|14||
起司 乳酪 乳酪絲 起司片 芝士|cheese|dairy|cold|21|60|
奶油 奶油塊 無鹽奶油|block:#ffe08f|dairy|cold|60|180|
鮮奶油 動物性鮮奶油|carton:#f0c9a0|dairy|cold|6||
雞蛋 蛋 土雞蛋 白殼蛋 鴨蛋|egg|dairy|cold|28||
皮蛋 鹹蛋 滷蛋|egg|dairy|cold|30||20
豆腐 嫩豆腐 板豆腐 雞蛋豆腐 百頁豆腐|tofu|dairy|cold|5||
豆干 豆皮 油豆腐 素雞 麵筋|block:#e2b877|dairy|cold|7|60|
高麗菜 包心菜 捲心菜 大白菜 白菜|cabbage|veg|cold|14||
青菜 菠菜 空心菜 地瓜葉 小白菜 青江菜 油菜 A菜 芥藍 莧菜 萵苣 生菜 蘿蔓 水蓮|leafy:#8fb765|veg|cold|4||
蔥 青蔥 蔥花 韭菜 芹菜 香菜 九層塔 羅勒 薄荷|leafy:#79a857|veg|cold|6|60|
花椰菜 青花菜 綠花椰 西蘭花|broccoli|veg|cold|6|90|
紅蘿蔔 胡蘿蔔|carrot:#f0a05c|veg|cold|21||
白蘿蔔 蘿蔔 山藥 牛蒡 蘆筍 茭白筍 竹筍|carrot:#f1ead9|veg|cold|10||
小黃瓜 黃瓜 絲瓜 櫛瓜 苦瓜 大黃瓜|carrot:#93bd6c|veg|cold|6||
番茄 牛番茄 小番茄 聖女番茄 西紅柿|round:#e9786c|veg|cold|7||4
青椒 甜椒 彩椒 辣椒 糯米椒|round:#8dba62|veg|cold|8||
茄子|carrot:#9a83b8|veg|cold|6||
洋蔥|onion:#d9a9b0|veg|dry|30||30
蒜 大蒜 蒜頭 蒜末 蒜泥 紅蔥頭|onion:#f3ecdd|veg|dry|45||30
薑 老薑 嫩薑 薑片 薑絲|potato:#dfbd84|veg|dry|21||21
馬鈴薯 洋芋 土豆|potato:#e0bd86|veg|dry|21||21
地瓜 番薯 芋頭 南瓜|potato:#d99a68|veg|dry|21||14
玉米 玉米筍|corn|veg|cold|5|90|
香菇 菇 金針菇 杏鮑菇 蘑菇 鴻喜菇 木耳 秀珍菇 洋菇|mushroom|veg|cold|6|60|
豆芽 豆芽菜 四季豆 豌豆 毛豆 秋葵 碗豆|leafy:#a9c77e|veg|cold|4|90|
蘋果 水梨 梨子|round:#e58a7c|veg|cold|21||7
橘子 柳橙 柳丁 橙子 葡萄柚 柚子 金桔|round:#f3ae5c|veg|cold|14||7
檸檬 萊姆|round:#f5d864|veg|cold|21||7
香蕉|banana|veg|dry|5||4
葡萄 藍莓 櫻桃 荔枝 龍眼|grape|veg|cold|6||
草莓 覆盆子|berry|veg|cold|3|90|
芒果 木瓜 水蜜桃 桃子 柿子 哈密瓜 西瓜 鳳梨 芭樂 火龍果 奇異果 蓮霧 酪梨 百香果|round:#f2b36b|veg|cold|5||3
雞胸肉 雞胸 雞肉 雞腿 雞腿肉 雞翅 雞里肌 雞絞肉 全雞|chicken|meat|cold|2|120|
豬肉 豬絞肉 絞肉 五花肉 梅花肉 里肌肉 豬排 排骨 豬腳 肉片 肉絲 豬肉片|meat:#eaa09a|meat|cold|2|120|
牛肉 牛排 牛絞肉 牛肉片 牛腱 牛小排 羊肉|meat:#d9807a|meat|cold|3|150|
魚 鮭魚 鯛魚 鱈魚 鯖魚 虱目魚 秋刀魚 魚片 鮪魚排 吳郭魚 鱸魚|fish|meat|cold|2|90|
蝦 蝦仁 蝦子 草蝦 白蝦|shrimp|meat|cold|2|90|
花枝 透抽 小卷 魷魚 章魚 蛤蜊 蛤蠣 牡蠣 蚵仔 干貝 蟹 螃蟹|shrimp|meat|cold|2|60|
火腿 培根 熱狗 香腸 德式香腸 臘肉|ham|meat|cold|10|60|
貢丸 魚丸 火鍋料 甜不辣 魚板 蟹肉棒|bag:#e9c0a4|frozen|frozen|5|90|
水餃 餃子 餛飩 鍋貼 小籠包 包子 饅頭 燒賣|dumpling|frozen|frozen|3|90|
冰淇淋 雪糕 冰棒 冰塊|icecream|frozen|frozen||120|
冷凍蔬菜 冷凍薯條 薯條 冷凍披薩 披薩|bag:#a8c9dd|frozen|frozen|3|120|
吐司 土司|toast|bread|dry|10|30|4
麵包 法國麵包 貝果 可頌 餐包|bun|bread|dry|5|30|3
蛋糕 甜點 泡芙 蛋塔|bun|bread|cold|3|30|1
飯 白飯 剩飯 剩菜 便當 小菜 滷味|bowl:#9cc0d6|other|cold|3|30|
湯 高湯 雞湯 排骨湯 火鍋湯|bowl:#e0a670|other|cold|3|60|
沙拉 三明治 飯糰 壽司|bowl:#a9c77e|other|cold|1||
米 白米 糙米 燕麥 燕麥片 麥片 五穀米|sack:#e8d6b0|dry|dry|||180
麵條 麵線 義大利麵 麵 烏龍麵 米粉 冬粉 河粉 拉麵 意麵|noodle|dry|dry|7|60|180
泡麵 杯麵|bag:#e9a27e|dry|dry|||150
麵粉 太白粉 地瓜粉 玉米粉 泡打粉 酵母|sack:#efe8db|dry|dry|||180
罐頭 鮪魚罐頭 玉米罐頭 玉米粒 番茄罐頭 鮪魚|can:#8fb3c9|dry|dry|3||720
紅豆 綠豆 黑豆 花豆 黃豆 薏仁|sack:#cf9384|dry|dry|||300
海苔 紫菜 昆布 乾香菇 蝦米 柴魚|bag:#8aa67a|dry|dry|||180
醬油 醬油膏 蠔油 烏醋 醋 白醋 米酒 料理酒 味醂|bottle:#8c6a55|sauce|dry|||365
油 沙拉油 橄欖油 香油 麻油 葵花油|bottle:#e9c668|sauce|dry|||365
鹽 糖 砂糖 黑糖 冰糖 胡椒 胡椒粉 白胡椒 五香粉 味精 雞粉 肉桂粉|jar:#efe9df|sauce|dry|||720
番茄醬 辣椒醬 沙茶醬 豆瓣醬 芝麻醬 花生醬 烤肉醬|bottle:#df7f6b|sauce|cold|90||
美乃滋 沙拉醬 千島醬 和風醬|bottle:#f6ecc8|sauce|cold|60||
果醬 蜂蜜 楓糖 煉乳|jar:#eaa257|sauce|cold|120||365
味噌 泡菜 咖哩塊 咖哩 酸菜|jar:#d99260|sauce|cold|90||
咖啡 咖啡豆 咖啡粉 茶葉 茶包 可可粉|sack:#a88468|snack|dry|||180
果汁 柳橙汁 蘋果汁 蔬果汁|carton:#f0b35e|snack|cold|7||
可樂 汽水 氣泡水 水 礦泉水 運動飲料 茶 綠茶 紅茶 飲料|bottle:#9fc7bd|snack|dry|||180
啤酒 紅酒 白酒 清酒 威士忌|bottle:#c69a5b|snack|dry|||365
餅乾 洋芋片 零食 巧克力 糖果 牛奶糖 堅果 果乾 科學麵|bag:#f0c275|snack|dry|||90
衛生紙 面紙 濕紙巾 廚房紙巾 垃圾袋 保鮮膜 鋁箔紙|roll|home|dry|||
洗衣精 洗碗精 洗髮精 沐浴乳 洗手乳 牙膏 牙刷 清潔劑 漂白水 柔軟精 肥皂|bottle:#a9cbe0|home|dry|||
貓砂 飼料 貓罐頭 狗糧 貓糧 罐罐|sack:#c9b7dd|home|dry|||
電池 燈泡 口罩 棉花棒 刮鬍刀|box:#c9c5bd|home|dry|||`;

const ENTRIES = TABLE.trim().split('\n').flatMap((line) => {
  const [names, look, aisle, place, cold, frozen, dry] = line.split('|'), [art, tint] = look.split(':'), n = (v) => (v ? +v : null);
  return names.split(' ').map((name) => ({ name, art, tint, aisle, place, days: { cold: n(cold), frozen: n(frozen), dry: n(dry) } }));
}).sort((a, b) => b.name.length - a.name.length);
const UNKNOWN = { name: '', art: 'box', tint: '#d9cdb8', aisle: 'other', place: 'cold', days: {} };
/** 名稱裡找得到的最長一個詞：「林鳳營全脂鮮乳」→ 鮮乳、「番茄醬」→ 番茄醬（不是番茄） */
export function foodInfo(name) {
  const s = String(name || '').replace(/臺/g, '台').toUpperCase(); let hit = null, at = -1;
  for (const e of ENTRIES) { const i = s.lastIndexOf(e.name.toUpperCase()); if (i < 0) continue; if (!hit || (e.name.length === hit.name.length && i > at)) { hit = e; at = i; } else if (e.name.length < hit.name.length) break; }
  return hit || UNKNOWN;
}
export const isKnown = (name) => foodInfo(name) !== UNKNOWN;
export const keepsFor = (name, place) => foodInfo(name).days[place] ?? null;

// ---------- 讀數量 ----------
const CN = { 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 半: 0.5 };
export function numberOf(s) {
  if (!s) return null; s = s.trim(); if (/^\d+(\.\d+)?$/.test(s)) return +s;
  let m = /^(\d+)?\s*(?:又|\s)?\s*(\d+)\s*[/／]\s*(\d+)$/.exec(s); if (m && +m[3]) return (+m[1] || 0) + m[2] / m[3];
  const u = { '½': 0.5, '⅓': 1 / 3, '⅔': 2 / 3, '¼': 0.25, '¾': 0.75 }; m = /^(\d+)?([½⅓⅔¼¾])$/.exec(s); if (m) return (+m[1] || 0) + u[m[2]];
  if (s in CN) return CN[s]; m = /^([一二兩三四五六七八九])?十([一二三四五六七八九])?$/.exec(s); if (m) return (m[1] ? CN[m[1]] : 1) * 10 + (m[2] ? CN[m[2]] : 0);
  m = /^([一二兩三四五六七八九十])(?:又|個)?半$/.exec(s); return m ? CN[m[1]] + 0.5 : null;
}
export const NUM = '(?:\\d+\\s*(?:又|\\s)\\s*\\d+\\s*[/／]\\s*\\d+|\\d+\\s*[/／]\\s*\\d+|\\d+(?:\\.\\d+)?[½⅓⅔¼¾]?|[½⅓⅔¼¾]|[一二兩三四五六七八九]?十[一二三四五六七八九]?|[一二兩三四五六七八九半])';
export const COUNT = '顆|個|盒|瓶|罐|包|袋|條|根|支|枝|把|片|塊|份|杯|串|尾|隻|打|束|株|朵|粒|碗|鍋|桶|箱|捲|組|張|瓣|棵|球|枚';
export const WEIGHT = '公斤|台斤|公克|毫升|公升|kg|KG|Kg|g|G|ml|ML|mL|cc|CC|L|斤|兩|克';

const DATE = /(\d{4})\s*[/.\-年]\s*(\d{1,2})\s*[/.\-月]\s*(\d{1,2})日?|(\d{1,2})\s*[/月]\s*(\d{1,2})日?|(?:^|\D)(20\d{2})(\d{2})(\d{2})(?!\d)/;
const SOON = [[/大後天/, 3], [/後天/, 2], [/明天/, 1], [/今天/, 0]];
const two = (n) => String(n).padStart(2, '0');
/** 「12/30」「2027.1.5」「20270105」「三天後」「後天」。沒寫年份時：過了兩個月以上的當成明年 */
export function dateIn(text, today) {
  const m = DATE.exec(text);
  if (m) {
    const y = m[1] || m[6], mo = m[2] || m[4] || m[7], d = m[3] || m[5] || m[8]; let out = `${y || today.slice(0, 4)}-${two(mo)}-${two(d)}`; if (!isDate(out)) return null;
    if (!y && out < addDays(today, -60)) out = `${+today.slice(0, 4) + 1}-${two(mo)}-${two(d)}`; if (!isDate(out)) return null;
    const lead = m[6] && !/^\d/.test(m[0]) ? 1 : 0; return { date: out, span: [m.index + lead, m.index + m[0].length] };
  }
  const n = new RegExp(`(${NUM})\\s*(天|日|週|周|星期|個?月)\\s*(?:後|內|以內)?(?:到期)?`).exec(text), v = n && numberOf(n[1]);
  if (v && /後|內|到期|可以放/.test(text)) return { date: addDays(today, Math.round(v * (/天|日/.test(n[2]) ? 1 : /月/.test(n[2]) ? 30 : 7))), span: [n.index, n.index + n[0].length] };
  for (const [re, k] of SOON) { const s = re.exec(text); if (s) return { date: addDays(today, k), span: [s.index, s.index + s[0].length] }; }
  return null;
}
const cut = (s, [a, b]) => s.slice(0, a) + ' ' + s.slice(b);
const PLACE_WORD = [[/冷凍庫?|冰凍/, 'frozen'], [/常溫|室溫|櫃子裡?/, 'dry'], [/冷藏室?/, 'cold']];
/** 「冷凍水餃」→ 冷凍的水餃；「冷凍蔬菜」本身就是一種東西，名字留著 */
function placeIn(w) {
  for (const [re, place] of PLACE_WORD) { const m = re.exec(w); if (m) return { place, rest: foodInfo(w).name.startsWith('冷凍') ? w : cut(w, [m.index, m.index + m[0].length]).trim() }; }
  return null;
}
const NOISE = /(?:有效期限|保存期限|效期|到期日?|過期|期限|前?(?:要|得)(?:吃|喝|用)完|前(?:吃|喝|用)完|以前|之前)(?:是|到)?[：:]?/g;

/** 一個詞裡的名稱、數量、大小：「雞蛋10顆」「2瓶牛奶」「雞胸肉600g」「牛奶x2」 */
export function readOne(word) {
  let s = word.trim(), qty = null, unit = '', size = '', m;
  if ((m = new RegExp(`(\\d+(?:\\.\\d+)?|[一二兩三四五六七八九半])\\s*(${WEIGHT})(?![a-zA-Z])`).exec(s))) { size = m[0].replace(/\s/g, ''); s = s.replace(m[0], ' '); }
  if ((m = new RegExp(`(${NUM})\\s*(${COUNT})(?:裝)?`).exec(s)) && numberOf(m[1])) { qty = numberOf(m[1]); unit = m[2]; s = s.replace(m[0], ' '); } else if ((m = /[x×*＊]\s*(\d+)\s*$/i.exec(s)) || (m = /^(\d+)\s*[x×*]\s*/i.exec(s)) || (m = /\s(\d{1,2})$/.exec(s))) { qty = +m[1]; s = s.replace(m[0], ' '); }
  return { name: s.replace(/[（(【［\]）)】］]/g, ' ').replace(/^(?:的|了|有)|的$/g, '').replace(/\s+/g, ' ').trim(), qty, unit, size };
}
const onlyQty = (w) => new RegExp(`^(?:[x×*]?\\s*${NUM}\\s*(?:${COUNT}|${WEIGHT})?|${COUNT}|${WEIGHT})$`, 'i').test(w);

const VERB = /^\s*(?:請|幫我|麻煩|我|把|將)*(?:今天|昨天|前天|剛剛?|剛才|早上|下午|晚上|又|再)*(?:[在去]\S{1,6}?)?(?:買(?:了|回來的?|的)?|(?:放|加|補)(?:了|進|入|上|\s)|新增|收到)(?:冰箱)?\s*|^\s*(?:請|幫我|麻煩|我|把|將)+/;
// 「放冰箱」「收進冷凍庫了」說的是放哪裡，不是東西的名字；「冷凍」留下來，後面會認成放哪一格
const PUT_IN = /(?:都|已經|先|全部)*(?:放|丟|收|存|冰|塞)(?:進|到|在|入)?(?:了)?\s*(?:冰箱(?:的)?)?(冰箱|冷凍庫?|冷藏室?|冷藏庫|冰庫|冷凍室)?(?:裡面?|去)?(?:了|吧|喔)?(?=[\s，,、。；;]|$)/g;
const placed = (text) => text.replace(PUT_IN, (m, where) => (/冰箱|冷|冰庫/.test(m) ? (/冷凍|冰庫/.test(where || m) ? ' 冷凍 ' : ' ') : m));
/** 一整串 → [{ name, qty, unit, size, place, expire, guess }]。today 是今天的日期 */
export const parseFoods = (text, today) => readFoods(text, today).map((x) => fillIn(x, today));
/** 只有句子裡說了的，沒說的留空（place、expire 是 null） */
export function readFoods(text, today) {
  const out = [], parts = placed(String(text || '').replace(/\u3000/g, ' ')).replace(VERB, '').replace(/(\S)(?:和|跟|還有|以及)(?=\S)/g, '$1、').split(/[，,、;；\n]+/);
  for (const part of parts) {
    let lead = null; const first = out.length;
    for (const raw of part.trim().split(/\s+/).filter(Boolean)) {
      let w = raw.replace(NOISE, ' ').trim(), expire = null, place = null; const last = out.at(-1), when = dateIn(w, today);
      if (when) { expire = when.date; w = cut(w, when.span).trim(); }
      const at = placeIn(w); if (at) { place = at.place; w = at.rest; }
      if (!w) {                                                                     // 只有日期或只有「冷凍」：說的是前一樣；寫在最前面就是後面全部
        if (place && (lead || out.length === first)) lead = place; else if (place) last.place = place;
        if (expire && last) last.expire = expire; continue;
      }
      if (last && out.length > first && onlyQty(w)) {
        const q = readOne('_ ' + w); if (q.size) last.size = q.size; else if (new RegExp(`^(?:${COUNT})$`).test(w)) last.unit = w; else { last.qty = q.qty || numberOf(w.replace(/^[x×*]\s*/i, '')) || last.qty; last.unit = q.unit || last.unit; }
        if (expire) last.expire = expire; continue;
      }
      const one = readOne(w); if (one.name) out.push({ ...one, place: place || lead, expire });
    }
  }
  return out;
}
/** 寫回一行：「牛奶 2 瓶 12/28 到期」。工具的卡片上看到的就是這個 */
export const foodText = (list) => list.map((x) => [x.place === 'frozen' ? '冷凍' : x.place === 'dry' ? '常溫' : '', x.name, x.size, x.qty ? `${x.qty}${x.unit ? ' ' + x.unit : ''}` : x.unit, x.expire && `${x.expire.slice(0, 4) === new Date().toLocaleDateString('sv').slice(0, 4) ? '' : x.expire.slice(0, 4) + '/'}${+x.expire.slice(5, 7)}/${+x.expire.slice(8)} 到期`].filter(Boolean).join(' ')).join('、');
/** 沒寫的用常識補上：放哪一格、大概幾天（guess＝估的） */
export function fillIn(x, today) {
  const info = foodInfo(x.name), place = x.place || info.place, days = info.days[place]; const guess = !x.expire && !!days;
  return { name: x.name, qty: x.qty || 1, unit: x.unit || '', size: x.size || '', place, expire: x.expire || (days ? addDays(today, days) : null), guess };
}
