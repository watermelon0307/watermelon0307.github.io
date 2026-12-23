// 分類：預設有哪些、圖示、從字猜是哪一類。分類存的是名稱，刪掉設定也看得懂以前的帳。
// 使用者自己改過的清單在 settings 'ledger.cats' = { out:[{ name, icon, off }], in:[…] }，由呼叫的人傳進來。
const C = (name, icon, words) => ({ name, icon, words: words ? new RegExp(words, 'i') : null });
export const OUT = [
  C(
    '餐飲',
    'utensils',
    '早餐|早午餐|午餐|晚餐|中餐|宵夜|點心|下午茶|飲料|手搖|咖啡|拿鐵|奶茶|紅茶|綠茶|果汁|豆漿|便當|滷味|鹽酥雞|火鍋|鍋物|燒烤|燒肉|烤肉|壽司|拉麵|牛肉麵|泡麵|炒飯|水餃|漢堡|披薩|牛排|小吃|甜點|蛋糕|麵包|冰淇淋|水果|零食|餐廳|食堂|外送|聚餐|吃飯|午飯|晚飯|早飯|麥當勞|肯德基|摩斯|星巴克|路易莎|五十嵐|50嵐|清心|麻古|八方雲集|鼎泰豐|壽司郎|藏壽司|85度c|cama|uber ?eats|foodpanda|必勝客|達美樂|subway|三明治|吐司|蛋餅|飯糰|沙拉|豆花|雞排|炸雞|啤酒|牛奶|雞蛋|買菜|菜市場|餅乾|巧克力|糖果|珍奶|奶蓋|珍珠|滷蛋|茶葉蛋|小菜|吃到飽|自助餐|鹹酥雞|臭豆腐|鍋貼|煎餃|湯包|小籠包|涼麵|丼|咖哩|義大利麵|關東煮|雞腿|早點|居酒屋|餐飲|食物|lunch|dinner|breakfast|brunch|coffee|snack|(?:飯|麵|湯|粥|餅|糕|糖|茶|酒|肉|鍋|飲|餐)$'
  ),
  C(
    '交通',
    'bus',
    '捷運|公車|客運|火車|區間車|船票|坐車|搭車|車資|車錢|機車|輪胎|機油|驗車|高鐵|台鐵|自強號|計程車|小黃|uber(?! ?eats)|加油|油錢|停車|過路費|etag|車票|月票|youbike|ubike|gogoro|共享機車|共享汽車|租車|保養車|洗車|交通|通勤|taxi|metro|parking'
  ),
  C(
    '日用',
    'shopping-basket',
    '全聯|家樂福|好市多|costco|大潤發|愛買|超市|美廉社|衛生紙|洗髮|沐浴|牙膏|牙刷|洗衣精|洗碗精|垃圾袋|清潔|日用|生活用品|寶雅|屈臣氏|康是美|大創|小北|超商|便利商店|7-?11|7-?eleven|全家(?!人|福)|萊爾富'
  ),
  C('購物', 'shopping-bag', '蝦皮|momo|pchome|淘寶|亞馬遜|amazon|網購|手機殼|耳機|充電|3c|家電|相機|滑鼠|鍵盤|螢幕|記憶卡|隨身碟|硬碟|電池|無印|誠品|購物'),
  C('居家', 'house', '房租|房東|租金|房貸|管理費|家具|傢俱|ikea|宜得利|特力屋|燈泡|修繕|修理|水電行|搬家|居家|床單|窗簾|rent$'),
  C('水電網路', 'plug-zap', '水費|電費|瓦斯|電話費|手機費|電信|網路費|第四台|水電|中華電|台灣大|遠傳'),
  C('娛樂', 'clapperboard', '電影|ktv|唱歌|課金|抽卡|夾娃娃|遊戲|steam|點數卡|演唱會|音樂祭|展覽|看展|門票|樂園|酒吧|桌遊|密室|漫畫|玩具|扭蛋|娛樂|威秀|ps5|switch|movie'),
  C(
    '學習',
    'book-open',
    '買書|書店|書籍|(?:^|[^a-z\\u4e00-\\u9fff]|本|二手|教科|參考)書(?:$|費|[^店桌包櫃架])|課程|上課|補習|學費|文具|影印|報名費|講座|教材|學習|博客來'
  ),
  C('醫療', 'stethoscope', '看醫生|看診|掛號|診所|醫院|牙醫|洗牙|藥局|藥房|藥(?!妝)|中醫|皮膚科|眼科|耳鼻喉|健檢|健保|口罩|眼鏡|隱形眼鏡|維他命|保健|醫療|復健|疫苗'),
  C('服飾', 'shirt', '衣服|褲|裙子|外套|大衣|夾克|毛衣|襯衫|圍巾|手套|鞋子|球鞋|襪子|內衣|帽子|包包|飾品|uniqlo|優衣庫|zara|h&m|服飾|洋裝|t恤'),
  C('美容', 'scissors', '剪髮|剪頭髮|染髮|燙髮|美髮|保養品|化妝|美甲|指甲|按摩|美容|面膜'),
  C('運動', 'dumbbell', '健身|瑜珈|瑜伽|游泳|球場|羽球|籃球|運動|登山|場地費'),
  C('訂閱', 'repeat', 'netflix|spotify|youtube ?premium|icloud|disney|kkbox|google ?one|adobe|訂閱|會員費|月費|年費'),
  C('旅行', 'plane', '機票|住宿|飯店|旅館|民宿|訂房|airbnb|booking|簽證|旅行|旅遊|行李|伴手禮|網卡'),
  C('禮物', 'gift', '禮物|紅包|白包|禮金|捐款|孝親|請客|送禮|聖誕禮|生日禮'),
  C('寵物', 'paw-print', '貓砂|貓糧|貓罐|罐罐|狗糧|飼料|寵物|獸醫|貓咪|狗狗'),
  C('保險稅費', 'landmark', '保險|保費|稅|規費|罰單|手續費|年金|勞保'),
  C('其他', 'circle-dashed', null)
];
export const IN = [
  C('薪水', 'banknote', '薪水|薪資|月薪|工資|發薪|入薪'),
  C('獎金', 'trophy', '獎金|年終|三節|績效|中獎|獎學金'),
  C('兼職', 'briefcase', '兼職|打工|接案|稿費|外快|家教|案子尾款|尾款|訂金'),
  C('投資', 'trending-up', '股利|股息|配息|利息|投資|賣股'),
  C('退款', 'undo-2', '退款|退費|退稅|報帳|補助|回饋'),
  C('紅包', 'gift', '紅包|禮金|壓歲錢|零用錢'),
  C('賣東西', 'store', '賣掉|賣出|賣了|二手賣'),
  C('其他收入', 'coins', null)
];
// 別的功能或舊資料寫進來的英文代號
const ALIAS = {
  food: '餐飲',
  transit: '交通',
  transport: '交通',
  home: '居家',
  shopping: '購物',
  leisure: '娛樂',
  fun: '娛樂',
  health: '醫療',
  study: '學習',
  wear: '服飾',
  gift: '禮物',
  life: '日用',
  other: '其他',
  travel: '旅行',
  salary: '薪水',
  bonus: '獎金',
  invest: '投資',
  income: '其他收入'
};
export const catName = (v, type = 'out') => ALIAS[v] || v || (type === 'in' ? '其他收入' : '其他');
const same = (t) => (t === 'in' ? IN : OUT);

/** 使用者看到的清單：自己的順序與圖示，加上預設裡還沒動過的 */
export function catList(type = 'out', mine) {
  const base = same(type),
    own = mine?.[type === 'in' ? 'in' : 'out'] || [],
    seen = new Set(own.flatMap((c) => [c.name, c.was])); // was：預設分類改過名字，舊名字不用再列
  const all = [...own.map((c) => ({ ...base.find((b) => b.name === (c.was || c.name)), ...c })), ...base.filter((b) => !seen.has(b.name))],
    other = all.filter((c) => /^其他/.test(c.name));
  return [...all.filter((c) => !/^其他/.test(c.name)), ...other].filter((c) => !c.off); // 「其他」一定在最後
}
export function catIcon(name, type = 'out', mine) {
  const own = [...(mine?.out || []), ...(mine?.in || [])].find((c) => c.name === name);
  return own?.icon || [...same(type), ...OUT, ...IN].find((c) => c.name === name)?.icon || 'tag';
}

/** 從字猜分類；猜不到回 null（不要硬塞「其他」，讓呼叫的人知道沒有把握） */
export function guessCategory(text, type = 'out', mine) {
  const t = String(text || '');
  if (!t.trim()) return null;
  const list = mine?.[type === 'in' ? 'in' : 'out'] || [],
    own = list
      .filter((c) => !c.off)
      .map((c) => c.name)
      .sort((a, b) => b.length - a.length)
      .find((n) => t.includes(n));
  if (own) return own;
  const hit = same(type).find((c) => c.words?.test(t))?.name,
    now = hit && list.find((c) => c.was === hit || c.name === hit);
  return !hit || now?.off ? null : now?.name || hit;
}
const SHOPS =
  /全聯|家樂福|好市多|costco|大潤發|愛買|美廉社|寶雅|屈臣氏|康是美|大創|7-?11|7-?eleven|全家(?!人|福)|萊爾富|麥當勞|肯德基|摩斯(?:漢堡)?|星巴克|路易莎|50嵐|清心福全|麻古茶坊|八方雲集|鼎泰豐|壽司郎|藏壽司|85度c|必勝客|達美樂|ikea|宜得利|特力屋|uniqlo|誠品|博客來|蝦皮|momo|pchome|無印良品/i;
export const shopIn = (text) => SHOPS.exec(String(text || ''))?.[0] || '';
