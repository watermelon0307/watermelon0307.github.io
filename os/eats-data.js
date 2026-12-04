/* WARMTH EATS 資料：新霓市的 9 家餐廳、87 道料理（每道都有 3D 模型）、客製選項、分類、外送員、活動。
   全部是虛擬商品與虛擬配送，價格單位是虹幣。 */

export const DISTRICTS = [
  { id: 'center', n: '霓虹中心區', en: 'NEON CENTRAL', x: 50, y: 46, c: '#7C6CFF' },
  { id: 'academy', n: '學院區', en: 'ACADEMY', x: 24, y: 24, c: '#4FB39A' },
  { id: 'harbor', n: '星港娛樂區', en: 'STARPORT', x: 78, y: 30, c: '#E0609A' },
  { id: 'green', n: '綠帶住宅區', en: 'GREENBELT', x: 26, y: 72, c: '#7FB069' },
  { id: 'seawall', n: '海堤外區', en: 'SEAWALL', x: 78, y: 78, c: '#5B8FD6' }
];
export const DIST = Object.fromEntries(DISTRICTS.map((d) => [d.id, d]));

// 分類：照「暖食」規劃的 24 類，加上餘溫自己的「夢幻料理」「宵夜」。s 是首頁捷徑用的短名。
// 沒有餐廳的分類照實標「製作中」，不放假店家。
export const CATS = [
  { id: 'bento', n: '中式快餐', s: '便當', d: 'M3 7h18v11H3zM3 12h18M12 7v11' },
  { id: 'noodle', n: '拉麵米粉', s: '麵食', d: 'M4 12h16a8 8 0 0 1-16 0zM8 12V4M11 12V3.5M15 8c1.5-1.6 3.5-1.6 5 0' },
  { id: 'burger', n: '漢堡炸雞', s: '速食', d: 'M4.5 11c0-4 3.4-6.5 7.5-6.5s7.5 2.5 7.5 6.5zM4 14h16M5 17h14a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z' },
  { id: 'drink', n: '奶茶果茶', s: '奶茶', d: 'M7 7h10l-1.2 13H8.2zM6 7h12M13 7l2-4M8 12h8' },
  { id: 'dessert', n: '蛋糕甜品', s: '甜品', d: 'M5 14h14l-1.5 6h-11zM6 14c0-3.5 2.7-6 6-6s6 2.5 6 6M12 8V5M10.5 4.5h3' },
  { id: 'jp', n: '日式料理', s: '日式', d: 'M4 13h16a8 8 0 0 1-16 0zM7 13V5M10 13V4M15 9c1-2 3-2 4 0' },
  { id: 'hotpot', n: '火鍋麻辣燙', s: '火鍋', d: 'M4 11h16v3a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6zM2.5 11h19M9 8c0-1.6 1-2.2 1-3.8M14 8c0-1.6 1-2.2 1-3.8' },
  { id: 'market', n: '生鮮超市', s: '超市', d: 'M3.5 5h2.2l2 10h10.3l1.8-7H7M9 19.5a1 1 0 1 0 0 .1M17 19.5a1 1 0 1 0 0 .1' },
  { id: 'kr', n: '韓式料理', s: '韓式', d: 'M5 11h14v2a7 7 0 0 1-14 0zM3.5 11h17M8 8c0-1.5 1-2 1-3.5M12 8c0-1.5 1-2 1-3.5M16 8c0-1.5 1-2 1-3.5' },
  { id: 'western', n: '西式料理', s: '西式', d: 'M7 4v7a2 2 0 0 1-2 2M7 4v16M4 4v6M10 4v6M16 4c-2 2-2 7 0 9v7' },
  { id: 'pizza', n: '披薩', s: '披薩', d: 'M12 21L3.5 6a14 14 0 0 1 17 0zM9 9.5h.1M14 11h.1M12 15h.1' },
  { id: 'dumpling', n: '餃子包點', s: '餃子', d: 'M3.5 14c2-5 5-7 8.5-7s6.5 2 8.5 7zM3.5 14h17M8 9.5l1 3M12 8v4M16 9.5l-1 3' },
  { id: 'snackbar', n: '燒烤小吃', s: '小吃', d: 'M5 19L17 7M8 16l-2-2M11 13l-2-2M14 10l-2-2M17 7l2-2' },
  { id: 'brunch', n: '早餐早午餐', s: '早餐', d: 'M12 6a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM12 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM3 12h1M20 12h1' },
  { id: 'veg', n: '沙拉輕食', s: '輕食', d: 'M6 18c0-7 5-12 13-13-1 8-6 13-13 13zM6 18l6-6' },
  { id: 'curry', n: '咖哩料理', s: '咖哩', d: 'M3.5 12h17a8.5 7 0 0 1-17 0zM6 12c1-3 4-4 6-2 2-2 5-1 6 2' },
  { id: 'seafood', n: '海鮮料理', s: '海鮮', d: 'M3 12c3-5 9-6 13-2l4-3v10l-4-3c-4 4-10 3-13-2zM8 11.5h.1' },
  { id: 'cafe', n: '咖啡飲品', s: '咖啡', d: 'M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h1.5a2.5 2.5 0 0 1 0 5H16M9 3c-1 1.2 1 2 0 3.4M12 3c-1 1.2 1 2 0 3.4' },
  { id: 'icecream', n: '冰淇淋', s: '冰品', d: 'M8 11l4 10 4-10M7 11a5 5 0 0 1 10 0z' },
  { id: 'fruit', n: '新鮮水果', s: '水果', d: 'M12 8c-4-2-8 1-7 6 1 4 4 7 7 5 3 2 6-1 7-5 1-5-3-8-7-6zM12 8c0-2 1-4 3-4' },
  { id: 'bakery', n: '麵包烘焙', s: '麵包', d: 'M4 15c0-5 3.6-8 8-8s8 3 8 8v3H4zM9 9l1 4M13 8.5l.5 4M16.5 10l-.8 3.5' },
  { id: 'snack', n: '零食糖果', s: '零食', d: 'M8 8l8 8M7 12a5 5 0 0 1 5-5 5 5 0 0 1 5 5 5 5 0 0 1-5 5 5 5 0 0 1-5-5zM4 4l3 3M20 20l-3-3' },
  { id: 'store', n: '便利商店', s: '便利店', d: 'M4 9l1.5-5h13L20 9M4 9h16v11H4zM4 9c0 1.7 1.8 3 4 3s4-1.3 4-3c0 1.7 1.8 3 4 3s4-1.3 4-3M10 20v-4h4v4' },
  { id: 'flower', n: '鮮花禮品', s: '鮮花', d: 'M12 13a3 3 0 1 1 0-6 3 3 0 0 1 0 6zM12 13v8M12 7V4M9 10H6M15 10h3M8 17c2 0 4 1 4 4M16 17c-2 0-4 1-4 4' },
  { id: 'dream', n: '夢幻料理', s: '夢幻', d: 'M12 3l1.9 4.6L19 8.3l-3.8 3.4 1 5-4.2-2.6-4.2 2.6 1-5L5 8.3l5.1-.7z' },
  { id: 'night', n: '宵夜', s: '宵夜', d: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z' }
];
// 首頁捷徑的 8 類（照規劃：便當、麵食、速食、奶茶、甜品、日式、火鍋、超市）
export const HOME_CATS = ['bento', 'noodle', 'burger', 'drink', 'dessert', 'jp', 'hotpot', 'market'];
export const PLAN = { restaurants: 102, items: 3060 };

export const COURIERS = [
  { id: 'kumquat', n: '小橘', v: '電動機車', c: '#F2994A', line: '路上都是霓虹，我騎慢一點但不會遲到。' },
  { id: 'gaku', n: '阿岳', v: '單車', c: '#4FB39A', line: '學院區的坡我最熟。' },
  { id: 'sora', n: '宙', v: '懸浮滑板', c: '#7C6CFF', line: '空中車道今天很順。' },
  { id: 'lily', n: '莉莉', v: '貓耳安全帽機車', c: '#E0609A', line: '保溫袋關好了，等等見。' }
];

// 角色（聊天伺服器連不上時用的預設三人）與各自喜歡的口味標籤
export const CAST = [
  { id: 'yan', n: '沈硯', c: '#6E6A8A', like: ['咖啡', '苦', '茶', '抹茶'], cake: '黑森林蛋糕' },
  { id: 'bai', n: '江逾白', c: '#F0A868', like: ['甜', '草莓', '奶', '蛋糕'], cake: '草莓鮮奶油蛋糕' },
  { id: 'zhou', n: '顧聞舟', c: '#7FA59B', like: ['湯', '麵', '熱', '辣'], cake: '水果塔' }
];

// ---------------------------------------------------------------- 餐廳
const svg = (inner, c1, c2) => `<svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="14" fill="${c1}"/>${inner.replace(/C2/g, c2)}</svg>`;
export const R = [
  { id: 'tsukimi', n: 'TSUKIMI 月見拉麵屋', s: '月見拉麵屋', en: 'TSUKIMI', cat: ['jp', 'night', 'bento', 'noodle', 'dumpling', 'icecream'], dist: 'harbor', at: [82, 26], open: [11, 26], c1: '#24366B', c2: '#F2C14E', c3: '#F4EFE6',
    staff: { n: '月島 汐', r: '店長', line: '湯頭熬了十二個小時，趁熱喝。' }, desc: '港邊的深夜拉麵屋，豚骨湯和月見蛋是招牌。',
    logo: svg('<path d="M30 11a10 10 0 1 0 7 17 12 12 0 0 1-7-17z" fill="C2"/><path d="M9 29h30a15 15 0 0 1-30 0z" fill="#F4EFE6"/><path d="M14 33h20" stroke="#24366B" stroke-width="2" stroke-linecap="round"/>', '#24366B', '#F2C14E'),
    pack: { bg: '#24366B', pat: 'wave', c2: '#30457F', mark: 'TSUKIMI', ink: '#F2C14E', sub: '月見拉麵屋' } },
  { id: 'mimi', n: 'MIMI SWEETS 蜜兔甜品屋', s: '蜜兔甜品屋', en: 'MIMI SWEETS', cat: ['dessert', 'icecream'], dist: 'green', at: [22, 66], open: [10, 21], c1: '#F2A6C2', c2: '#E0485A', c3: '#FFF4EC',
    staff: { n: '蜜糖', r: '甜點師', line: '今天的草莓很甜，鮮奶油是早上打的。' }, desc: '粉色小店，草莓蛋糕、芭菲和兔兔大福。',
    logo: svg('<path d="M17 22c-2-7-1-13 2-13s3 6 2 13M31 22c2-7 1-13-2-13s-3 6-2 13" fill="#FFF4EC"/><path d="M24 39c-8-5-12-9-12-14a6 6 0 0 1 12-2 6 6 0 0 1 12 2c0 5-4 9-12 14z" fill="C2"/>', '#F2A6C2', '#E0485A'),
    pack: { bg: '#FFF4EC', pat: 'dots', c2: '#F7C9D8', mark: 'MIMI', ink: '#E0485A', sub: 'SWEETS' } },
  { id: 'cloud', n: 'CLOUD TEA 雲朵茶研所', s: '雲朵茶研所', en: 'CLOUD TEA', cat: ['drink'], dist: 'academy', at: [20, 20], open: [10, 23], c1: '#5B7FD6', c2: '#FFFFFF', c3: '#EAF2FF',
    staff: { n: '白霧', r: '茶研員', line: '甜度冰塊照你的習慣調，珍珠剛煮好。' }, desc: '學院區的手搖茶研究室，珍珠每兩小時煮一鍋。',
    logo: svg('<path d="M14 32a7 7 0 0 1 1-14 9 9 0 0 1 17-1 7.5 7.5 0 0 1 2 15z" fill="C2"/><path d="M20 14c-1-2 1-3 0-5M26 13c-1-2 1-3 0-5" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" fill="none"/>', '#5B7FD6', '#FFFFFF'),
    pack: { bg: '#FFFFFF', pat: 'stripes', c2: '#DCE7FF', mark: 'CLOUD', ink: '#5B7FD6', sub: 'TEA LAB' } },
  { id: 'noir', n: 'NOIR CAFÉ 黑薔薇茶館', s: '黑薔薇茶館', en: 'NOIR CAFÉ', cat: ['cafe', 'dessert', 'western'], dist: 'center', at: [47, 42], open: [12, 24], c1: '#1C1C24', c2: '#B0304A', c3: '#C9A063',
    staff: { n: '薇奧拉', r: '管家', line: '歡迎回來，今天的紅茶泡三分半。' }, desc: '中心區巷子裡的哥德風茶館，黑森林和薔薇拿鐵。',
    logo: svg('<path d="M24 12c6 0 9 4 9 9 0 6-4 9-9 9s-9-3-9-9c0-5 3-9 9-9z" fill="C2"/><path d="M24 16c3 0 4 2.5 4 5s-2 4-4 4-4-1.6-4-4M24 30v9M24 34c-3-1-5-3-6-6M24 35c3-1 5-2.5 6-5" stroke="#C9A063" stroke-width="1.8" fill="none" stroke-linecap="round"/>', '#1C1C24', '#B0304A'),
    pack: { bg: '#1C1C24', pat: 'rose', c2: '#2A2532', c3: '#B0304A', mark: 'NOIR', ink: '#C9A063', sub: 'CAFÉ' } },
  { id: 'bonmatin', n: 'BON MATIN 晨光麵包房', s: '晨光麵包房', en: 'BON MATIN', cat: ['bakery', 'brunch', 'cafe', 'western'], dist: 'green', at: [30, 76], open: [7, 19], c1: '#E2A55A', c2: '#8A5A2A', c3: '#FFF6E6',
    staff: { n: '麥香', r: '烘焙師', line: '可頌是今天第三爐，還有一點溫的。' }, desc: '綠帶的早晨麵包房，可頌、鹽麵包和厚片吐司。',
    logo: svg('<path d="M8 31h32" stroke="#FFF6E6" stroke-width="2.4" stroke-linecap="round"/><path d="M14 31a10 10 0 0 1 20 0z" fill="#FFF6E6"/><path d="M24 12v4M13 16l2.5 3M35 16l-2.5 3" stroke="#FFF6E6" stroke-width="2.4" stroke-linecap="round"/><path d="M18 37h12" stroke="C2" stroke-width="2.4" stroke-linecap="round"/>', '#E2A55A', '#8A5A2A'),
    pack: { bg: '#F6E7CC', pat: 'check', c2: '#EED6AE', mark: 'BON MATIN', ink: '#8A5A2A', sub: 'BOULANGERIE', size: 64 } },
  { id: 'neon24', n: 'NEON 24 霓虹便利店', s: '霓虹便利店', en: 'NEON 24', cat: ['store', 'night', 'bento', 'icecream', 'snack', 'snackbar'], dist: 'center', at: [55, 50], open: [0, 24], c1: '#1B1D2B', c2: '#2BD4A8', c3: '#FF4FA3',
    staff: { n: '阿凜', r: '夜班店員', line: '關東煮的蘿蔔剛好入味。' }, desc: '永遠亮著的便利店，飯糰、關東煮和霜淇淋。',
    logo: svg('<rect x="9" y="13" width="30" height="22" rx="6" fill="none" stroke="C2" stroke-width="2.4"/><text x="24" y="30" text-anchor="middle" font-family="Arial Black, sans-serif" font-size="13" font-weight="900" fill="#FF4FA3">24</text>', '#1B1D2B', '#2BD4A8'),
    pack: { bg: '#1B1D2B', pat: 'neon', c2: '#2BD4A8', c3: '#FF4FA3', mark: 'NEON 24', ink: '#2BD4A8', sub: 'ALWAYS OPEN' } },
  { id: 'dream', n: 'DREAM KITCHEN 幻夢食堂', s: '幻夢食堂', en: 'DREAM KITCHEN', cat: ['dream', 'dessert', 'snack'], dist: 'seawall', at: [80, 82], open: [15, 27], c1: '#2A2350', c2: '#9B7BEA', c3: '#8FE3D6',
    staff: { n: '星屑', r: '主廚', line: '今晚的果凍裝了一整片星空。' }, desc: '舊港口燈塔下的夢幻食堂，星空果凍和寶石琥珀糖。',
    logo: svg('<path d="M24 9l2.6 6.4 6.9.6-5.3 4.5 1.6 6.8L24 23.6l-5.8 3.7 1.6-6.8-5.3-4.5 6.9-.6z" fill="C2"/><path d="M15 33c3 3 15 3 18 0M12 38c5 3 19 3 24 0" stroke="#8FE3D6" stroke-width="2" fill="none" stroke-linecap="round"/>', '#2A2350', '#FFE38A'),
    pack: { bg: '#2A2350', pat: 'stars', c2: '#3A3170', c3: '#FFE38A', mark: 'DREAM', ink: '#8FE3D6', sub: 'KITCHEN' } },
  { id: 'seoul', n: 'SEOUL TABLE 首爾餐桌', s: '首爾餐桌', en: 'SEOUL TABLE', cat: ['kr', 'hotpot', 'night', 'snackbar', 'icecream', 'burger'], dist: 'harbor', at: [72, 36], open: [11, 25], c1: '#D7263D', c2: '#FFF1E0', c3: '#2B2420',
    staff: { n: '朴秀妍', r: '老闆娘', line: '炸雞醬是自己熬的，辣度可以調。' }, desc: '星港的韓式小館，炸雞、石鍋拌飯和部隊鍋。',
    logo: svg('<path d="M11 24h26a13 13 0 0 1-26 0z" fill="C2"/><path d="M18 19c0-2.5 2-3 2-5.5M24 19c0-2.5 2-3 2-5.5M30 19c0-2.5 2-3 2-5.5" stroke="#FFF1E0" stroke-width="2" fill="none" stroke-linecap="round"/>', '#D7263D', '#FFF1E0'),
    pack: { bg: '#FFF1E0', pat: 'stripes', c2: '#F7D9C8', mark: 'SEOUL', ink: '#D7263D', sub: 'TABLE' } },
  { id: 'stack', n: 'STACK & CO. 疊疊漢堡', s: '疊疊漢堡', en: 'STACK & CO.', cat: ['burger', 'night', 'western'], dist: 'academy', at: [30, 28], open: [10, 24], c1: '#F2B705', c2: '#D9381E', c3: '#2B2420',
    staff: { n: '傑克', r: '烤肉師', line: '肉排現點現煎，起司要融才好吃。' }, desc: '學院區學生最愛的漢堡店，肉排每份現煎。',
    logo: svg('<path d="M12 21c0-6 5-9 12-9s12 3 12 9z" fill="C2"/><rect x="11" y="24" width="26" height="4" rx="2" fill="#2B2420"/><path d="M12 31h24a4 4 0 0 1-4 5H16a4 4 0 0 1-4-5z" fill="C2"/>', '#F2B705', '#D9381E'),
    pack: { bg: '#F2B705', pat: 'check', c2: '#E8A800', mark: 'STACK', ink: '#2B2420', sub: '& CO.' } }
];
export const REST = Object.fromEntries(R.map((r) => [r.id, r]));

// ---------------------------------------------------------------- 模型小工具
const bowl = (o = {}) => Object.assign({ r: 2.3, h: 1.35, c: '#F4EFE6', band: '#24366B', pat: 'wave' }, o);
const ramen = (broth, extra, o = {}) => ({ c: 'bowl', cp: bowl(o.bowl), hot: 1, L: [['broth', broth], ['noodles', o.nd || {}]].concat(extra) });
const tea = (layers, o = {}) => ({ c: 'cup', cp: Object.assign({ kind: o.kind || 'tall' }, o.cp || {}), cold: o.hot ? 0 : 1, hot: o.hot ? 1 : 0, L: [['drink', Object.assign({ layers, lid: 'film', straw: o.straw || '#F2A6C2', ice: o.hot ? null : { n: 3 } }, o.d || {})]] });
const plate = (c, L, o = {}) => ({ c: 'plate', cp: Object.assign({ r: 2.4, c: c || '#FFFFFF' }, o), L });
const cake = (o) => ({ c: 'plate', cp: { r: 2.5, c: o.plate || '#FFFFFF', rim: o.rim }, L: [['slice', o]] });

// ---------------------------------------------------------------- 料理
// t：客製選項類型；e：吃法提示；tg：口味標籤（推薦、角色喜好用）；s：季節活動
export const ITEMS = [
  // ---- 月見拉麵屋
  { id: 'tk-tonkotsu', r: 'tsukimi', n: '豚骨拉麵', p: 180, t: 'ramen', tg: ['湯', '麵', '熱', '濃郁'], sig: 1, d: '乳白豚骨湯、兩片炙燒叉燒、溏心蛋與魚板。',
    m: ramen({ c: '#EBD3AC' }, [['chashu', { at: [200, 0.42], ry: 0.4 }], ['chashu', { at: [242, 0.5], ry: 0.9 }], ['egg', { at: [40, 0.5], ry: 0.6 }], ['nori', { at: [160, 0.82], ry: 3.14 }], ['naruto', { at: [100, 0.5] }], ['menma', { at: [320, 0.42] }], ['scallion', { at: [0, 0.15], spread: 0.6 }]]) },
  { id: 'tk-miso', r: 'tsukimi', n: '味噌拉麵', p: 175, t: 'ramen', tg: ['湯', '麵', '熱', '濃郁'], d: '白味噌加炒過的豆芽、玉米和一塊奶油。',
    m: ramen({ c: '#D9A066', oil: 1.2 }, [['sprouts', { at: [210, 0.35] }], ['corn', { at: [60, 0.5] }], ['chashu', { at: [140, 0.5], ry: 0.3 }], ['cubes', { at: [300, 0.3], c: '#FFE9A0', n: 1, s: 0.42, pile: 0 }], ['scallion', { at: [0, 0.2] }]], { nd: { c: '#F0CF7A', thick: 0.07 } }) },
  { id: 'tk-shoyu', r: 'tsukimi', n: '醬油拉麵', p: 165, t: 'ramen', tg: ['湯', '麵', '熱'], d: '清澈的雞骨醬油湯，細麵、筍乾、魚板。',
    m: ramen({ c: '#B5793E', oil: 0.6 }, [['chashu', { at: [210, 0.45], ry: 0.5 }], ['menma', { at: [300, 0.45] }], ['naruto', { at: [80, 0.45] }], ['nori', { at: [150, 0.82], ry: 3.1 }], ['scallion', { at: [20, 0.15] }]], { nd: { thick: 0.045, n: 20 }, bowl: { band: '#8C2F2A', pat: 'line' } }) },
  { id: 'tk-tsukimi', r: 'tsukimi', n: '月見拉麵', p: 170, t: 'ramen', tg: ['湯', '麵', '熱'], sig: 1, d: '正中央一顆生蛋黃像滿月，配芝麻與海苔。',
    m: ramen({ c: '#E9D3A8' }, [['moonEgg', { at: [0, 0] }], ['nori', { at: [180, 0.8], ry: 3.1 }], ['nori', { at: [205, 0.8], ry: 3.5 }], ['scallion', { at: [90, 0.55], spread: 0.4 }], ['sesame', { at: [0, 0.3], spread: 1 }]], { bowl: { c: '#1E2238', band: '#F2C14E', pat: 'stars' } }) },
  { id: 'tk-chashudon', r: 'tsukimi', n: '叉燒飯', p: 150, t: 'def', tg: ['飯', '熱', '濃郁'], d: '三片厚切叉燒鋪在白飯上，淋醬汁加溏心蛋。',
    m: { c: 'bowl', cp: bowl({ r: 2.0, h: 1.2, band: '#B0304A', pat: 'line', fill: 0.62 }), hot: 1, L: [['rice', { r: 1.55, h: 0.5 }], ['chashu', { at: [200, 0.25, 0.42], ry: 0.2, tilt: -0.2 }], ['chashu', { at: [250, 0.3, 0.42], ry: 0.8, tilt: -0.25 }], ['chashu', { at: [150, 0.3, 0.42], ry: -0.4, tilt: -0.2 }], ['egg', { at: [40, 0.4, 0.4], kind: 'jammy' }], ['scallion', { at: [0, 0, 0.45], spread: 0.5 }]] } },
  { id: 'tk-gyoza', r: 'tsukimi', n: '日式煎餃', p: 90, t: 'def', tg: ['炸', '熱'], d: '底部煎出薄薄的羽根，皮脆餡多汁。', m: plate('#F4EFE6', [['gyoza', { n: 6 }]], { r: 2.2, rim: '#24366B' }) },
  { id: 'tk-onsen', r: 'tsukimi', n: '溫泉蛋', p: 35, t: 'def', tg: ['蛋', '熱'], d: '六十三度慢煮，蛋白像布丁，醬汁是柴魚高湯。',
    m: { c: 'bowl', cp: bowl({ r: 1.25, h: 0.85, band: '#24366B', pat: 'dots', fill: 0.55 }), hot: 1, L: [['broth', { c: '#E6C489', oil: 0.3 }], ['moonEgg', { at: [0, 0] }], ['scallion', { at: [0, 0.3], spread: 0.3, n: 14 }]] } },
  { id: 'tk-bento', r: 'tsukimi', n: '日式玉子燒便當', p: 160, t: 'bento', tg: ['飯', '蛋', '炸'], d: '玉子燒、唐揚雞、梅子飯和小菜。',
    m: { c: 'bento', cp: { w: 4.6, d: 3.2, cells: [[0, 0, 0.55, 1], [0.55, 0, 0.45, 0.5], [0.55, 0.5, 0.45, 0.5]] }, L: [['riceBlock', { cell: 0, ume: 1, sesame: 1 }], ['tamago', { cell: 1 }], ['karaage', { cell: 2, n: 3, spread: 0.3 }], ['broccoli', { cell: 0, dx: 0.6, dz: -0.8, n: 1 }], ['pickle', { cell: 1, dx: 0.5, dz: 0.3, n: 2 }]] } },
  { id: 'tk-karaage', r: 'tsukimi', n: '唐揚炸雞', p: 110, t: 'def', tg: ['炸', '熱'], d: '醬油薑汁醃一晚，外皮酥、裡面嫩，附檸檬。', m: plate('#F4EFE6', [['lettuce', { pos: [-0.3, 0, -0.2], r: 0.9 }], ['karaage', { n: 5, spread: 0.6 }], ['lemon', { pos: [1.1, 0, 0.6], rot: [0, -0.6, 0] }]], { rim: '#24366B' }) },
  { id: 'tk-matcha', r: 'tsukimi', n: '抹茶冰淇淋', p: 70, t: 'icecream', tg: ['抹茶', '冰', '甜'], d: '宇治抹茶冰淇淋，微苦回甘。', m: { c: 'bowl', cp: bowl({ r: 1.3, h: 0.8, c: '#FFFFFF', band: '#6B8F5E', pat: 'line', fill: 0.85 }), cold: 1, L: [['scoop', { c: '#8DB360', r: 0.5, pos: [0, -0.15, 0] }], ['wafer', { pos: [0.35, 0.1, -0.2] }]] } },

  // ---- 蜜兔甜品屋
  { id: 'mm-shortcake', r: 'mimi', n: '草莓鮮奶油蛋糕', p: 120, t: 'cake', tg: ['甜', '草莓', '奶', '蛋糕'], sig: 1, s: ['strawberry'], d: '兩層海綿蛋糕夾整顆草莓，上面一朵鮮奶油。', m: cake({ rim: '#F2A6C2', top: [['rosette', { d: 0.7 }], ['berry', { d: 0.72, y: 0.2 }]] }) },
  { id: 'mm-macaron', r: 'mimi', n: '馬卡龍禮盒', p: 140, t: 'def', tg: ['甜', '杏仁'], d: '玫瑰、開心果、檸檬、薰衣草和杏桃五種口味。', m: { c: 'board', cp: { w: 4.2, d: 2.6, c: '#F7D9E4' }, L: [['macarons', {}]] } },
  { id: 'mm-pudding', r: 'mimi', n: '焦糖布丁', p: 75, t: 'def', tg: ['甜', '蛋', '奶'], d: '蒸烤的硬式布丁，焦糖熬到微苦。', m: plate('#FFFFFF', [['pudding', { cream: 1 }]], { r: 1.8, rim: '#F2A6C2' }) },
  { id: 'mm-parfait', r: 'mimi', n: '草莓芭菲', p: 150, t: 'def', tg: ['甜', '草莓', '冰', '奶'], s: ['strawberry'], d: '穀片、鮮奶油、草莓果醬一層層疊到杯口。',
    m: { c: 'cup', cp: { kind: 'parfait' }, cold: 1, L: [['parfait', {}], ['scoop', { pos: [0, -0.25, 0], c: '#F9C6D3' }], ['berry', { pos: [0.45, 0.3, 0.2] }], ['wafer', { pos: [-0.4, 0.1, 0] }]] } },
  { id: 'mm-tart', r: 'mimi', n: '水果塔', p: 130, t: 'cake', tg: ['甜', '水果', '草莓'], d: '奶油酥塔皮、卡士達與當季水果。', m: plate('#FFFFFF', [['tart', {}]], { rim: '#F2A6C2' }) },
  { id: 'mm-daifuku', r: 'mimi', n: '兔兔大福', p: 80, t: 'def', tg: ['甜', '草莓', 'Q'], sig: 1, d: '白玉麻糬包紅豆沙和整顆草莓，捏成兔子。', m: plate('#F7D3DF', [['daifuku', { bunny: 1, pos: [-0.55, 0, -0.15] }], ['daifuku', { cut: 1, pos: [0.65, 0, 0.3] }]], { r: 2.1, rim: '#E0485A' }) },
  { id: 'mm-matchaparfait', r: 'mimi', n: '抹茶芭菲', p: 150, t: 'def', tg: ['抹茶', '甜', '冰'], d: '抹茶凍、紅豆、白玉和抹茶冰淇淋。',
    m: { c: 'cup', cp: { kind: 'goblet' }, cold: 1, L: [['parfait', { layers: [['matcha', 0.5], ['cream', 0.4], ['azuki', 0.35], ['cream', 0.35], ['jelly', 0.4]] }], ['scoop', { pos: [0, -0.25, 0], c: '#8DB360' }], ['mochi', { pos: [0.5, 0.2, 0.2], s: 0.35 }], ['mochi', { pos: [-0.45, 0.2, 0.3], s: 0.35 }]] } },
  { id: 'mm-millecrepe', r: 'mimi', n: '草莓千層', p: 125, t: 'cake', tg: ['甜', '草莓', '奶', '蛋糕'], s: ['strawberry'], d: '二十層手煎可麗餅皮，夾薄薄的草莓鮮奶油。',
    m: cake({ rim: '#F2A6C2', frost: '#F6DCA0', h: 1.3, layers: Array.from({ length: 16 }, (_, i) => i % 2 ? { c: '#FFF8F2', h: 0.6, k: 'cream' } : { c: '#F2CF86', h: 0.8, k: 'crust' }), top: [['berry', { d: 0.6, y: 0 }], ['berry', { d: 0.85, a: 0.25, y: 0, half: 1 }]] }) },
  { id: 'mm-souffle', r: 'mimi', n: '舒芙蕾鬆餅', p: 140, t: 'pancake', tg: ['甜', '蛋', '奶'], d: '三顆蓬鬆的舒芙蕾，搖一下會晃。', m: plate('#FFFFFF', [['souffle', {}], ['bowlBerries', { pos: [1.2, 0, 0.6], n: 3, spread: 0.3 }]], { rim: '#F2A6C2' }) },

  // ---- 雲朵茶研所
  { id: 'ct-brownsugar', r: 'cloud', n: '黑糖波霸鮮奶', p: 70, t: 'tea', tg: ['甜', '奶', '冰', 'Q'], sig: 1, d: '杯壁掛滿黑糖虎紋，波霸現煮。', m: tea([{ c: '#F6EEE2', h: 1 }], { d: { tiger: '#5A2E14', pearls: { n: 32, c: '#2A1712', r: 0.16 }, film: { bg: '#FFFFFF', mark: 'CLOUD', ink: '#5B7FD6', size: 70 } } }) },
  { id: 'ct-pearl', r: 'cloud', n: '珍珠奶茶', p: 60, t: 'tea', tg: ['甜', '奶', '茶', 'Q'], d: '錫蘭紅茶加鮮奶，珍珠彈牙。', m: tea([{ c: '#C99A6A', h: 1 }], { d: { pearls: { n: 28, c: '#2A1712' }, film: { bg: '#FFFFFF', mark: 'CLOUD', ink: '#5B7FD6', size: 70 } } }) },
  { id: 'ct-thickmilk', r: 'cloud', n: '厚乳奶茶', p: 65, t: 'tea', tg: ['奶', '茶', '濃郁'], d: '濃縮牛乳和阿薩姆，奶味很厚。', m: tea([{ c: '#D9B48A', h: 1 }], { d: { mix: 0.4, film: { bg: '#FFFFFF', mark: 'CLOUD', ink: '#5B7FD6', size: 70 } } }) },
  { id: 'ct-cheesegreen', r: 'cloud', n: '芝士奶蓋綠茶', p: 70, t: 'tea', tg: ['茶', '奶', '清爽'], d: '茉莉綠茶上一層微鹹的芝士奶蓋。', m: tea([{ c: '#D8DE9A', h: 1 }], { d: { clearLiquid: 1, foam: { c: '#FFF6E0', h: 0.55, dust: '#E8C98A' }, lid: '', straw: '' } }) },
  { id: 'ct-strawberry', r: 'cloud', n: '草莓果粒氣泡飲', p: 75, t: 'tea', tg: ['草莓', '清爽', '冰', '酸甜'], s: ['strawberry'], d: '草莓果泥打底，加氣泡水和果粒。', m: tea([{ c: '#E8455E', h: 0.3 }, { c: '#FFD6DE', h: 0.7 }], { kind: 'glass', d: { clearLiquid: 1, bubbles: 1, balls: [{ n: 9, c: '#D8203A', r: 0.13, kind: 'cube' }], lid: 'dome', straw: '#E8455E' } }) },
  { id: 'ct-peach', r: 'cloud', n: '蜜桃烏龍氣泡飲', p: 75, t: 'tea', tg: ['茶', '清爽', '冰', '水果'], d: '炭焙烏龍、白桃果肉與氣泡水。', m: tea([{ c: '#F4A57A', h: 0.35 }, { c: '#FBE3C8', h: 0.65 }], { kind: 'glass', d: { clearLiquid: 1, bubbles: 1, fruit: { kind: 'peach', n: 3 }, lid: 'dome', straw: '#F4A57A' } }) },
  { id: 'ct-butterfly', r: 'cloud', n: '夢幻漸層蝶豆花', p: 80, t: 'tea', tg: ['清爽', '冰', '酸甜'], sig: 1, d: '藍色的蝶豆花遇到檸檬會慢慢變紫。', m: tea([{ c: '#F2C6E8', h: 0.3 }, { c: '#9B7BEA', h: 0.35 }, { c: '#3E4FC9', h: 0.35 }], { kind: 'glass', d: { clearLiquid: 1, mix: 0.3, fruit: { kind: 'lemon', n: 2 }, lid: 'dome', straw: '#9B7BEA' } }) },
  { id: 'ct-taro', r: 'cloud', n: '芋泥波波鮮奶', p: 75, t: 'tea', tg: ['甜', '奶', 'Q'], d: '手壓芋泥抹滿杯壁，加鮮奶和波波。', m: tea([{ c: '#B79CD6', h: 0.35 }, { c: '#F6F0F8', h: 0.65 }], { d: { cloud: '#B79CD6', pearls: { n: 24, c: '#3A2A36' }, film: { bg: '#FFFFFF', mark: 'CLOUD', ink: '#5B7FD6', size: 70 } } }) },
  { id: 'ct-mango', r: 'cloud', n: '楊枝甘露', p: 85, t: 'tea', tg: ['水果', '甜', '冰'], d: '芒果、柚子果粒、西米露和椰奶。', m: tea([{ c: '#FFB43A', h: 0.6 }, { c: '#FFF6E0', h: 0.4 }], { kind: 'glass', d: { mix: 0.25, balls: [{ n: 26, c: '#FFFDF4', r: 0.06, kind: 'crystal' }, { n: 12, c: '#FFD9A0', r: 0.09, kind: 'crystal' }], lid: 'dome', straw: '#FFB43A' } }) },
  { id: 'ct-tieguanyin', r: 'cloud', n: '鐵觀音拿鐵', p: 70, t: 'tea', tg: ['茶', '奶', '苦'], d: '重焙鐵觀音和鮮奶分層，喝前搖一搖。', m: tea([{ c: '#EFE2CF', h: 0.6 }, { c: '#7A4A26', h: 0.4 }], { d: { mix: 0.05, film: { bg: '#FFFFFF', mark: 'CLOUD', ink: '#5B7FD6', size: 70 } } }) },

  // ---- 黑薔薇茶館
  { id: 'nr-blackforest', r: 'noir', n: '黑森林蛋糕', p: 140, t: 'cake', tg: ['巧克力', '苦', '蛋糕', '莓果'], sig: 1, d: '可可海綿、櫻桃鮮奶油，外面裹巧克力削片。',
    m: cake({ plate: '#1C1C24', rim: '#C9A063', frost: '#3A2016', side: '#3A2016', topTex: 'choc', sideTex: 'choc', layers: [{ c: '#4A2A1C', h: 3, k: 'sponge' }, { c: '#FFF8F2', h: 2, k: 'berry' }, { c: '#4A2A1C', h: 3, k: 'sponge' }, { c: '#FFF8F2', h: 1.2, k: 'cream' }], top: [['rosette', { d: 0.7, c: '#FFF8F2' }], ['cherry', { d: 0.72, y: 0.28 }], ['shavings', { d: 0.4, y: 0, spread: 0.4 }]] }) },
  { id: 'nr-rosetea', r: 'noir', n: '薔薇紅茶', p: 90, t: 'def', tg: ['茶', '花', '熱'], d: '大吉嶺加乾燥玫瑰，茶色像紅寶石。', m: { c: 'cup', cp: { kind: 'teacup', c: '#1C1C24', band: '#B0304A', pat: 'rose' }, hot: 1, L: [['drink', { layers: [{ c: '#9C3A2A', h: 1 }], clearLiquid: 1, level: 0.8 }], ['petals', { pos: [0, 0.05, 0], n: 4, spread: 0.4, c: '#D9506E' }]] } },
  { id: 'nr-berrytart', r: 'noir', n: '莓果塔', p: 130, t: 'cake', tg: ['莓果', '甜', '酸甜'], d: '黑可可塔皮、覆盆子卡士達和滿滿莓果。', m: plate('#1C1C24', [['tart', { fill: '#E8A0B8', fruit: ['berry', 'blueberry', 'berry', 'blueberry', 'berry', 'blueberry'] }]], { rim: '#C9A063' }) },
  { id: 'nr-mousse', r: 'noir', n: '巧克力慕斯', p: 120, t: 'cake', tg: ['巧克力', '苦', '甜'], d: '七十趴黑巧克力慕斯，鏡面淋面和金箔。', m: plate('#1C1C24', [['cake', { r: 0.95, h: 0.95, cuts: 1, glaze: '#2E1710', layers: [{ c: '#5A3324', h: 4, k: 'cream' }, { c: '#3A2016', h: 1, k: 'sponge' }], top: [['berry', { y: 0, s: 0.7 }], ['sprinkles', { colors: ['#E8C472'], n: 10, spread: 0.3, y: 0 }]] }]], { r: 2.0, rim: '#C9A063' }) },
  { id: 'nr-teaset', r: 'noir', n: '哥德風下午茶套餐', p: 320, t: 'def', tg: ['茶', '甜', '蛋糕'], sig: 1, d: '三層架：小三明治與司康、馬卡龍、莓果塔。', m: { L: [['stand', {}]] } },
  { id: 'nr-latte', r: 'noir', n: '拿鐵', p: 85, t: 'coffee', tg: ['咖啡', '奶'], d: '雙份濃縮配綿密奶泡，拉花由你挑。', m: { c: 'cup', cp: { kind: 'mug', c: '#1C1C24', band: '#C9A063', pat: 'line' }, hot: 1, L: [['drink', { layers: [{ c: '#6B4226', h: 1 }], foam: { c: '#FFF4E4', h: 0.25, art: 'heart', base: '#B7804E' } }]] } },
  { id: 'nr-roselatte', r: 'noir', n: '薔薇拿鐵', p: 95, t: 'coffee', tg: ['咖啡', '奶', '花'], d: '玫瑰糖漿與拿鐵，奶泡上一朵玫瑰。', m: { c: 'cup', cp: { kind: 'teacup', c: '#F4E6EA', band: '#B0304A', pat: 'rose' }, hot: 1, L: [['drink', { layers: [{ c: '#C98A8A', h: 1 }], foam: { c: '#FFF0F2', h: 0.22, art: 'rose', base: '#C9708A' } }]] } },
  { id: 'nr-chocolate', r: 'noir', n: '巧克力', p: 100, t: 'def', tg: ['巧克力', '苦', '甜'], d: '比利時黑巧克力片，一格一格剝著吃。', m: plate('#1C1C24', [['chocolate', { cols: 4, rows: 3, foil: 1 }]], { r: 2.2, rim: '#C9A063' }) },
  { id: 'nr-cocoa', r: 'noir', n: '熱可可', p: 80, t: 'def', tg: ['巧克力', '甜', '熱'], d: '濃熱可可上漂著棉花糖。', m: { c: 'cup', cp: { kind: 'mug', c: '#B0304A' }, hot: 1, L: [['drink', { layers: [{ c: '#5A3324', h: 1 }], level: 0.85 }], ['marshmallows', { pos: [0, 0.02, 0], n: 6, spread: 0.45 }]] } },
  { id: 'nr-scone', r: 'noir', n: '司康', p: 70, t: 'def', tg: ['麵包', '奶'], d: '外酥內鬆的英式司康，附凝脂奶油。', m: plate('#1C1C24', [['scone', { pos: [-0.55, 0, -0.1] }], ['scone', { pos: [0.6, 0, 0.25], s: 0.9 }], ['rosette', { pos: [0.2, 0, -0.9], c: '#FFF4DC', r: 0.3 }]], { rim: '#C9A063' }) },

  // ---- 晨光麵包房
  { id: 'bm-croissant', r: 'bonmatin', n: '法式奶油可頌', p: 55, t: 'def', tg: ['麵包', '奶', '酥'], sig: 1, d: '發酵奶油折二十七層，咬下去會掉屑。', m: { c: 'board', cp: { w: 4, d: 2.8 }, L: [['croissant', {}]] } },
  { id: 'bm-saltbread', r: 'bonmatin', n: '鹽麵包', p: 45, t: 'def', tg: ['麵包', '鹹'], d: '底部的奶油烤到焦脆，表面撒海鹽。', m: { c: 'board', cp: { w: 3.6, d: 2.6 }, L: [['saltBread', { ry: 0.3 }]] } },
  { id: 'bm-melonpan', r: 'bonmatin', n: '菠蘿麵包', p: 45, t: 'def', tg: ['麵包', '甜', '酥'], d: '酥皮格紋烤得金黃，裡面軟綿。', m: { c: 'board', cp: { w: 3.6, d: 2.6 }, L: [['melonpan', {}]] } },
  { id: 'bm-toast', r: 'bonmatin', n: '奶油厚片吐司', p: 60, t: 'def', tg: ['麵包', '奶', '甜'], d: '四公分厚片，奶油和蜂蜜。', m: plate('#FFFFFF', [['toast', { honey: 1 }]], { rim: '#E2A55A' }) },
  { id: 'bm-anpan', r: 'bonmatin', n: '紅豆麵包', p: 45, t: 'def', tg: ['麵包', '甜'], d: '十勝紅豆粒餡，表面黑芝麻。', m: { c: 'board', cp: { w: 3.4, d: 2.6 }, L: [['bun', { fill: '#5B2E35' }]] } },
  { id: 'bm-club', r: 'bonmatin', n: '總匯三明治', p: 85, t: 'def', tg: ['麵包', '蛋', '鹹'], d: '火腿、蛋沙拉、番茄和生菜。', m: plate('#FFFFFF', [['sandwich', {}]], { rim: '#E2A55A' }) },
  { id: 'bm-hamegg', r: 'bonmatin', n: '火腿蛋可頌三明治', p: 95, t: 'def', tg: ['麵包', '蛋', '鹹'], d: '可頌夾火腿、半熟炒蛋和起司。', m: { c: 'board', cp: { w: 4, d: 2.8 }, L: [['lettuce', { pos: [0, 0, 0.05], r: 0.75, half: 1 }], ['cheese', { pos: [0.1, 0.12, 0.1], size: 0.8 }], ['croissant', {}]] } },
  { id: 'bm-cinnamon', r: 'bonmatin', n: '肉桂捲', p: 60, t: 'def', tg: ['麵包', '甜'], d: '錫蘭肉桂與黑糖，淋糖霜。', m: plate('#FFFFFF', [['cinnamon', {}]], { rim: '#E2A55A' }) },
  { id: 'bm-latte', r: 'bonmatin', n: '晨光拿鐵', p: 80, t: 'coffee', tg: ['咖啡', '奶'], d: '中焙配方豆，早上第一杯。', m: { c: 'cup', cp: { kind: 'mug', c: '#FFF6E6', band: '#E2A55A', pat: 'line' }, hot: 1, L: [['drink', { layers: [{ c: '#6B4226', h: 1 }], foam: { c: '#FFF4E4', h: 0.25, art: 'leaf', base: '#B7804E' } }]] } },
  { id: 'bm-pancake', r: 'bonmatin', n: '蜂蜜鬆餅', p: 95, t: 'pancake', tg: ['甜', '蛋', '奶'], d: '三片厚鬆餅、奶油和一整罐蜂蜜。', m: plate('#FFFFFF', [['pancakes', { syrup: '#E0A22E', s: 1.3 }]], { rim: '#E2A55A' }) },

  // ---- 霓虹便利店
  { id: 'n24-salmon', r: 'neon24', n: '鮭魚飯糰', p: 35, t: 'def', tg: ['飯', '鹹'], d: '鹽烤鮭魚碎，海苔另外包，吃前再拉開。', m: { L: [['onigiri', { fill: '#F28A5C', wrap: '#E0609A', label: '鮭魚' }]] } },
  { id: 'n24-tuna', r: 'neon24', n: '鮪魚美乃滋飯糰', p: 35, t: 'def', tg: ['飯', '鹹'], d: '鮪魚和美乃滋，便利店經典。', m: { L: [['onigiri', { fill: '#F2E2C0', wrap: '#3A7BD5', label: '鮪魚' }]] } },
  { id: 'n24-oden', r: 'neon24', n: '關東煮', p: 90, t: 'def', tg: ['湯', '熱'], sig: 1, d: '白蘿蔔、蛋、蒟蒻、竹輪和魚丸。', m: { c: 'bowl', cp: bowl({ r: 1.9, h: 1.2, c: '#FFFFFF', band: '#2BD4A8', pat: 'stripe' }), hot: 1, L: [['broth', { c: '#E6C489', oil: 0.4 }], ['oden', { pos: [0, 0, 0] }]] } },
  { id: 'n24-bento', r: 'neon24', n: '炸雞便當', p: 120, t: 'bento', tg: ['飯', '炸'], d: '兩塊炸雞腿、白飯、青花菜和醃蘿蔔。', m: { c: 'bento', cp: { w: 4.6, d: 3.2, wood: 0, c: '#1B1D2B', cells: [[0, 0, 0.5, 1], [0.5, 0, 0.5, 0.62], [0.5, 0.62, 0.5, 0.38]] }, L: [['riceBlock', { cell: 0, sesame: 1 }], ['chicken', { cell: 1, n: 2, spread: 0.3 }], ['broccoli', { cell: 2, n: 2 }], ['pickle', { cell: 2, dx: 0.4, n: 2 }]] } },
  { id: 'n24-pudding', r: 'neon24', n: '便利店布丁', p: 30, t: 'def', tg: ['甜', '蛋', '奶'], d: '倒扣在盤上會晃的雞蛋布丁。', m: plate('#FFFFFF', [['pudding', { c: '#FFE08A' }]], { r: 1.6, rim: '#2BD4A8' }) },
  { id: 'n24-softserve', r: 'neon24', n: '霜淇淋', p: 40, t: 'icecream', tg: ['奶', '冰', '甜'], d: '北海道牛乳霜淇淋，脆餅甜筒。', m: { L: [['cone', { c: '#FFF8EC' }]] } },
  { id: 'n24-chips', r: 'neon24', n: '洋芋片', p: 45, t: 'def', tg: ['鹹', '酥'], d: '海鹽口味，切得很薄。', m: plate('#1B1D2B', [['chips', { n: 18 }]], { r: 2.2, rim: '#2BD4A8' }) },
  { id: 'n24-gummy', r: 'neon24', n: '小熊軟糖', p: 40, t: 'def', tg: ['甜', 'Q', '水果'], d: '六種水果口味的小熊。', m: plate('#FFFFFF', [['gummies', { n: 8, s: 1.6 }]], { r: 2.2, rim: '#FF4FA3' }) },
  { id: 'n24-greentea', r: 'neon24', n: '綠茶', p: 30, t: 'def', tg: ['茶', '清爽', '冰'], d: '無糖綠茶，瓶身冰到起霧。', m: { c: 'cup', cp: { kind: 'bottle', label: { y: 0.8, y1: 2.3, print: { bg: '#E8F4E0', pat: 'stripes', c2: '#CFE5C2', mark: '綠茶', ink: '#3F7A3A', size: 96, sub: 'NEON 24' } }, capc: '#3F8A4A' }, cold: 1, L: [['drink', { layers: [{ c: '#C9D98A', h: 1 }], clearLiquid: 1, level: 0.92 }]] } },
  { id: 'n24-sweetpotato', r: 'neon24', n: '烤地瓜', p: 50, t: 'def', tg: ['甜', '熱'], d: '石頭慢烤到流蜜，剝開來是金黃色。', m: { c: 'board', cp: { w: 3.8, d: 2.6, c: '#C9A06A' }, hot: 1, L: [['sweetPotato', {}]] } },

  // ---- 幻夢食堂
  { id: 'dk-galaxy', r: 'dream', n: '星空果凍', p: 95, t: 'def', tg: ['甜', '清爽', 'Q', '夢幻'], sig: 1, d: '藍莓汁和蝶豆花做成的夜空，裡面藏著星星。', m: plate('#FFFFFF', [['jelly', { c: '#3B3AA8', inner: 'stars', core: 'galaxy' }]], { r: 2.0, rim: '#9B7BEA' }) },
  { id: 'dk-amber', r: 'dream', n: '寶石琥珀糖', p: 80, t: 'def', tg: ['甜', '夢幻'], d: '洋菜和糖晾乾三天，外脆內軟像寶石。', m: plate('#2A2350', [['amber', {}]], { r: 2.1, rim: '#8FE3D6' }) },
  { id: 'dk-cotton', r: 'dream', n: '雲朵棉花糖', p: 60, t: 'def', tg: ['甜', '夢幻'], d: '三種顏色的糖絲捲成一朵雲。', m: { L: [['cotton', {}]] } },
  { id: 'dk-rainbow', r: 'dream', n: '虹彩氣泡飲', p: 85, t: 'tea', tg: ['清爽', '冰', '夢幻', '酸甜'], d: '四層果汁慢慢倒，星星冰塊會發光。', m: tea([{ c: '#8FB8FF', h: 0.25 }, { c: '#9FE3B0', h: 0.25 }, { c: '#FFC46B', h: 0.25 }, { c: '#FF8AB4', h: 0.25 }], { kind: 'heart', d: { clearLiquid: 1, bubbles: 1, ice: { n: 3, shape: 'star', c: '#FFF8D0' }, lid: 'dome', straw: '#FF8AB4' } }) },
  { id: 'dk-petalcake', r: 'dream', n: '玻璃花瓣蛋糕', p: 150, t: 'cake', tg: ['甜', '花', '夢幻'], sig: 1, d: '透明果凍封住一整朵花，底下是海綿蛋糕。', m: plate('#FFFFFF', [['jelly', { c: '#FFE8F2', op: 0.38, inner: 'petals', base: '#F7D9A0' }]], { r: 2.0, rim: '#FFB4D8' }) },
  { id: 'dk-moonmochi', r: 'dream', n: '月光麻糬', p: 70, t: 'def', tg: ['甜', 'Q', '夢幻'], d: '會微微發光的麻糬，裡面是卡士達。', m: plate('#2A2350', [['mochi', { glow: '#FFF6C8', pos: [-0.6, 0, -0.2], fill: '#FFE38A' }], ['mochi', { glow: '#D8F4FF', pos: [0.55, 0, -0.25], c: '#EAF6FF', fill: '#FFE38A' }], ['mochi', { glow: '#FFD8EC', pos: [0, 0, 0.55], c: '#FFE8F2', fill: '#FFE38A' }]], { r: 2.1, rim: '#8FE3D6' }) },
  { id: 'dk-tanghulu', r: 'dream', n: '銀河冰糖葫蘆', p: 75, t: 'def', tg: ['甜', '酸甜', '水果', '夢幻'], d: '葡萄和草莓裹上銀河色的糖殼。', m: { L: [['tanghulu', { tint: ['#7C6CFF', '#E0609A', '#5B8FD6', '#9B7BEA', '#FF8AB4'] }]] } },
  { id: 'dk-aurora', r: 'dream', n: '極光果凍飲', p: 90, t: 'tea', tg: ['清爽', '冰', 'Q', '夢幻'], d: '極光色的果凍丁在汽水裡漂。', m: tea([{ c: '#7C6CFF', h: 0.3 }, { c: '#4FB3D6', h: 0.35 }, { c: '#8FE3B0', h: 0.35 }], { kind: 'goblet', d: { clearLiquid: 1, bubbles: 1, balls: [{ n: 14, c: '#9FE3E0', r: 0.14, kind: 'cube' }, { n: 8, c: '#C9B3FF', r: 0.13, kind: 'cube' }], lid: '', straw: '#8FE3D6' } }) },
  { id: 'dk-meteor', r: 'dream', n: '流星巧克力', p: 85, t: 'def', tg: ['巧克力', '甜', '夢幻'], d: '星星形狀的巧克力，拖著金色尾巴。', m: plate('#2A2350', [['chocStar', { s: 1.4 }]], { r: 2.2, rim: '#FFE38A' }) },
  { id: 'dk-dreamsouffle', r: 'dream', n: '夢境舒芙蕾', p: 140, t: 'pancake', tg: ['甜', '蛋', '夢幻'], d: '粉彩糖霜和會發光的星星糖。', m: plate('#FFFFFF', [['souffle', {}], ['sprinkles', { pos: [0, 0.95, 0], onSurf: false, star: 1, glow: 1, n: 24, spread: 0.7, lift: 0.5 }]], { r: 2.3, rim: '#9B7BEA' }) },

  // ---- 首爾餐桌
  { id: 'sl-chicken', r: 'seoul', n: '韓式炸雞', p: 160, t: 'def', tg: ['炸', '辣', '甜'], sig: 1, d: '炸兩次的雞腿塊，裹甜辣醬和芝麻。', m: plate('#FFF1E0', [['chicken', { n: 6, glaze: '#C8401E', sesame: 1 }]], { r: 2.5, rim: '#D7263D' }) },
  { id: 'sl-tteokbokki', r: 'seoul', n: '辣炒年糕', p: 90, t: 'def', tg: ['辣', 'Q', '熱'], d: '年糕、魚板和水煮蛋，醬汁收到濃稠。', m: plate('#2B2420', [['tteok', { sauce: 1, n: 9 }], ['fishcake', { pos: [0.4, 0, 0.3], n: 2 }], ['egg', { pos: [-0.6, 0.1, 0.5], kind: 'boiled', tilt: -0.6 }], ['scallion', { pos: [0, 0.2, 0], spread: 0.7, n: 20 }], ['sesame', { pos: [0, 0.18, 0], spread: 0.8, n: 40 }]], { r: 2.4, rim: '#D7263D' }) },
  { id: 'sl-kimbap', r: 'seoul', n: '紫菜飯捲', p: 80, t: 'def', tg: ['飯', '鹹'], d: '蛋、紅蘿蔔、菠菜和醃蘿蘿，刷芝麻油。', m: { c: 'board', cp: { w: 4.4, d: 2.8, c: '#C9955F' }, L: [['kimbap', { n: 6 }]] } },
  { id: 'sl-bibimbap', r: 'seoul', n: '石鍋拌飯', p: 150, t: 'def', tg: ['飯', '辣', '熱'], d: '石鍋燒到鍋巴滋滋響，拌開再吃。', m: { c: 'stone', cp: { r: 2.0, h: 1.2 }, hot: 1, L: [['rice', { r: 1.5, h: 0.32 }], ['bibim', { pos: [0, 0.18, 0] }]] } },
  { id: 'sl-eomuk', r: 'seoul', n: '魚板湯', p: 70, t: 'def', tg: ['湯', '熱'], d: '昆布高湯煮波浪魚板，加一點蔥。', m: { c: 'bowl', cp: bowl({ r: 1.9, h: 1.15, c: '#FFF1E0', band: '#D7263D', pat: 'line' }), hot: 1, L: [['broth', { c: '#EAD2A2', oil: 0.3 }], ['fishcake', { pos: [0, 0.14, 0], n: 3, s: 1.3 }], ['scallion', { pos: [0.3, 0.15, 0], spread: 0.5, n: 24 }]] } },
  { id: 'sl-budae', r: 'seoul', n: '部隊鍋', p: 220, t: 'hotpot', tg: ['辣', '湯', '熱', '麵'], sig: 1, d: '泡麵、午餐肉、熱狗、泡菜、豆腐和起司。',
    m: { c: 'pot', cp: { r: 2.5, h: 1.1, c: '#C9CDD6' }, hot: 1, L: [['broth', { c: '#E0562A', oil: 1.4 }], ['instant', { pos: [0, 0, 0] }], ['spam', { at: [210, 0.6], n: 3 }], ['sausage', { at: [120, 0.6], n: 5 }], ['tofu', { at: [30, 0.62], n: 2 }], ['kimchi', { at: [300, 0.6], n: 4 }], ['enoki', { at: [80, 0.75], s: 0.8 }], ['cheese', { pos: [0, 0.3, 0], size: 1.0 }], ['scallion', { pos: [0, 0.35, 0], spread: 1.2, n: 30 }]] } },
  { id: 'sl-pajeon', r: 'seoul', n: '海鮮煎餅', p: 140, t: 'def', tg: ['鹹', '酥', '熱'], d: '蔥段、花枝和蝦，邊緣煎到酥脆。', m: plate('#FFF1E0', [['pajeon', {}]], { r: 2.4, rim: '#D7263D' }) },
  { id: 'sl-bingsu', r: 'seoul', n: '雪冰', p: 130, t: 'icecream', tg: ['冰', '甜', '水果'], d: '牛奶冰刨成雪花，芒果丁和煉乳。', m: { c: 'bowl', cp: bowl({ r: 2.2, h: 1.0, c: '#FFFFFF', band: '#FFB43A', pat: 'dots', fill: 0.9 }), cold: 1, L: [['snow', { r: 1.75 }], ['cubes', { pos: [0, 1.0, 0], c: '#FFB03A', n: 12, spread: 0.7, pile: 0.25 }], ['drizzle', { pos: [0, 0.05, 0], c: '#FFF8EA', r: 1.4, h: 1.3, dome: 1, n: 2 }]] } },
  { id: 'sl-bananamilk', r: 'seoul', n: '香蕉牛奶', p: 45, t: 'def', tg: ['奶', '甜', '冰'], d: '小時候的味道，裝在牛奶盒裡。', m: { c: 'cup', cp: { kind: 'milkbox', mat: 'paper', c: '#FFE38A', print: { bg: '#FFE38A', pat: 'dots', c2: '#FFF1B8', mark: 'BANANA', ink: '#7A5A10', size: 80, sub: 'MILK' } }, cold: 1, L: [['drink', { layers: [{ c: '#FFE9A0', h: 1 }], lid: '', straw: '#FFFFFF' }]] } },

  // ---- 疊疊漢堡
  { id: 'st-cheese', r: 'stack', n: '經典起司堡', p: 130, t: 'burger', tg: ['肉', '起司', '熱'], sig: 1, d: '牛肉排、切達起司、生菜番茄。', m: plate('#2B2420', [['burger', { stack: ['patty', 'cheese', 'lettuce', 'tomato'] }]], { r: 2.3, rim: '#F2B705' }) },
  { id: 'st-double', r: 'stack', n: '雙層牛肉堡', p: 170, t: 'burger', tg: ['肉', '起司', '熱'], d: '兩片肉排夾兩片起司。', m: plate('#2B2420', [['burger', { stack: ['patty', 'cheese', 'patty', 'cheese', 'lettuce'] }]], { r: 2.3, rim: '#F2B705' }) },
  { id: 'st-teriyaki', r: 'stack', n: '照燒雞腿堡', p: 140, t: 'burger', tg: ['肉', '甜', '熱'], d: '去骨雞腿排刷照燒醬。', m: plate('#2B2420', [['burger', { stack: ['chicken', 'sauce', 'lettuce'], sauce: '#6A2A10' }]], { r: 2.3, rim: '#F2B705' }) },
  { id: 'st-avocado', r: 'stack', n: '酪梨培根堡', p: 160, t: 'burger', tg: ['肉', '鹹', '熱'], d: '牛肉排、厚切培根和熟成酪梨。', m: plate('#2B2420', [['burger', { stack: ['patty', 'bacon', 'avocado', 'lettuce'] }]], { r: 2.3, rim: '#F2B705' }) },
  { id: 'st-fries', r: 'stack', n: '薯條', p: 55, t: 'def', tg: ['炸', '鹹', '酥'], d: '帶皮粗薯，炸兩次。', m: { L: [['fries', { box: '#D9381E', mark: 'STACK' }]] } },
  { id: 'st-rings', r: 'stack', n: '洋蔥圈', p: 60, t: 'def', tg: ['炸', '酥'], d: '甜洋蔥裹啤酒麵衣（無酒精）。', m: plate('#2B2420', [['rings', { n: 5 }]], { r: 2.1, rim: '#F2B705' }) },
  { id: 'st-nuggets', r: 'stack', n: '雞塊', p: 65, t: 'def', tg: ['炸', '肉'], d: '六塊雞塊，附蜂蜜芥末醬。', m: plate('#2B2420', [['nuggets', { n: 6, s: 1.45 }]], { r: 2.2, rim: '#F2B705' }) },
  { id: 'st-vanilla', r: 'stack', n: '香草奶昔', p: 70, t: 'def', tg: ['奶', '甜', '冰'], d: '馬達加斯加香草，濃到吸管會站著。', m: { c: 'cup', cp: { kind: 'goblet' }, cold: 1, L: [['drink', { layers: [{ c: '#FFF4DC', h: 1 }], cream: '#FFFBF4', lid: '', straw: '#D9381E', strawW: 0.17 }], ['cherry', { pos: [0, 0.7, 0] }]] } },
  { id: 'st-strawberry', r: 'stack', n: '草莓奶昔', p: 75, t: 'def', tg: ['草莓', '奶', '甜', '冰'], s: ['strawberry'], d: '新鮮草莓打進香草冰淇淋。', m: { c: 'cup', cp: { kind: 'goblet' }, cold: 1, L: [['drink', { layers: [{ c: '#F7A8C2', h: 1 }], cream: '#FFFBF4', lid: '', straw: '#FFFFFF', strawW: 0.17 }], ['berry', { pos: [0, 0.7, 0] }]] } },

  // ---- 季節限定（依日期開放）
  { id: 'mm-snowcake', r: 'mimi', n: '雪人草莓蛋糕', p: 180, t: 'cake', tg: ['甜', '草莓', '蛋糕'], s: ['xmas'], d: '聖誕限定：雪白糖霜的草莓蛋糕和兩個小雪人。', m: plate('#FFFFFF', [['cake', { r: 1.45, h: 1.15, cuts: 8, top: [['berry', { ring: 8, d: 0.78, y: 0 }], ['snowman', { x: -0.3, y: 0, s: 0.9 }], ['snowman', { x: 0.35, z: 0.2, y: 0, s: 0.7, scarf: '#3F8A4A' }]] }]], { r: 2.4, rim: '#3F8A4A' }) },
  { id: 'bm-stollen', r: 'bonmatin', n: '聖誕星星肉桂捲', p: 70, t: 'def', tg: ['麵包', '甜'], s: ['xmas'], d: '聖誕限定：肉桂捲撒上金色星星糖。', m: plate('#FFFFFF', [['cinnamon', {}], ['sprinkles', { pos: [0, 0.68, 0], star: 1, colors: ['#FFD23A', '#FFFFFF'], n: 20, spread: 0.75 }]], { rim: '#3F8A4A' }) }
];
export const ITEM = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

// 活動：date-gated；月份 1~12
export const EVENTS = [
  { id: 'strawberry', n: '草莓午後茶會', sub: '冬季草莓季 · 全城甜點店一起辦', from: [11, 15], to: [3, 31], c1: '#F7C9D8', c2: '#E0485A', ink: '#5A1E2A', hero: 'mm-shortcake' },
  { id: 'xmas', n: '聖誕限定', sub: '雪人蛋糕和星星肉桂捲', from: [12, 1], to: [12, 25], c1: '#DDEBD8', c2: '#3F8A4A', ink: '#1E3A1E', hero: 'mm-snowcake' }
];
export function eventOn(ev, d = new Date()) {
  const m = d.getMonth() + 1, day = d.getDate(), v = m * 100 + day, a = ev.from[0] * 100 + ev.from[1], b = ev.to[0] * 100 + ev.to[1];
  return a <= b ? v >= a && v <= b : v >= a || v <= b;
}
export function eventSoon(ev, d = new Date()) { const t = new Date(d.getFullYear() + (ev.from[0] < d.getMonth() + 1 ? 1 : 0), ev.from[0] - 1, ev.from[1]); const days = Math.ceil((t - d) / 864e5); return days > 0 && days <= 14 ? days : 0; }
// 季節限定商品只在活動期間能點
export function available(item, d = new Date()) {
  const lim = (item.s || []).filter((s) => s !== 'strawberry');
  return !lim.length || lim.every((s) => { const ev = EVENTS.find((e) => e.id === s); return !ev || eventOn(ev, d); });
}
// 營業時間（open: [開, 關]，關門時間超過 24 表示跨夜）
export function isOpen(r, d = new Date()) { const h = d.getHours() + d.getMinutes() / 60, [a, b] = r.open; return b > 24 ? h >= a || h < b - 24 : h >= a && h < b; }
export function hoursText(r) { const [a, b] = r.open; if (a === 0 && b === 24) return '24 小時'; const f = (x) => String(x % 24).padStart(2, '0') + ':00'; return f(a) + '–' + (b > 24 ? '隔天 ' : '') + f(b); }

// ---------------------------------------------------------------- 客製選項（t：one 單選、multi 多選、num 數量、text 文字）
export const OPT = {
  tea: [
    { k: 'cup', n: '杯身', o: [['tall', '透明杯', 0], ['bear', '小熊杯', 15], ['heart', '愛心杯', 15], ['milkbox', '牛奶盒', 10]] },
    { k: 'bearlid', n: '小熊杯蓋', when: { cup: 'bear' }, o: [['beret', '奶油圓帽', 0], ['cap', '棒球帽', 0]], d: 'beret' },
    { k: 'topper', n: '吸管吊飾', when: { cup: 'bear' }, o: [['none', '不要', 0], ['berry', '草莓', 5]], d: 'none' },
    { k: 'size', n: '容量', o: [['M', '中杯', 0], ['L', '大杯', 10]] },
    { k: 'sugar', n: '甜度', o: [['100', '正常糖', 0], ['70', '少糖', 0], ['50', '半糖', 0], ['30', '微糖', 0], ['0', '無糖', 0]], d: '50' },
    { k: 'ice', n: '冰塊', o: [['n', '正常冰', 0], ['l', '少冰', 0], ['m', '微冰', 0], ['0', '去冰', 0], ['w', '溫', 0], ['h', '熱', 0]], d: 'l' },
    { k: 'top', n: '加料（最多三樣）', t: 'multi', max: 3, o: [['pearl', '珍珠', 10], ['boba', '波霸', 10], ['coco', '椰果', 10], ['grass', '仙草凍', 10], ['pud', '布丁', 15], ['taro', '芋圓', 15], ['cap', '奶蓋', 20]] }
  ],
  ramen: [
    { k: 'firm', n: '麵條硬度', o: [['soft', '軟', 0], ['n', '普通', 0], ['firm', '硬', 0], ['xf', '超硬', 0]], d: 'n' },
    { k: 'rich', n: '湯頭濃度', o: [['light', '清爽', 0], ['n', '普通', 0], ['rich', '濃厚', 0]], d: 'n' },
    { k: 'spice', n: '辣度', o: [['0', '不辣', 0], ['1', '小辣', 0], ['2', '中辣', 0], ['3', '大辣', 0]], d: '0' },
    { k: 'add', n: '加點', t: 'multi', o: [['chashu', '叉燒', 35], ['egg', '溏心蛋', 20], ['nori', '海苔', 10], ['corn', '玉米', 10], ['negi', '蔥加量', 5]] },
    { k: 'size', n: '麵量', o: [['n', '普通', 0], ['l', '大碗', 20]], d: 'n' }
  ],
  cake: [
    { k: 'cand', n: '蠟燭', t: 'num', min: 0, max: 9, d: 0 },
    { k: 'plaque', n: '巧克力牌', t: 'text', max: 10, ph: '例如：生日快樂' },
    { k: 'fork', n: '叉子', t: 'num', min: 0, max: 6, d: 1 }
  ],
  coffee: [
    { k: 'temp', n: '溫度', o: [['h', '熱', 0], ['i', '冰', 0]], d: 'h' },
    { k: 'milk', n: '奶', o: [['whole', '鮮奶', 0], ['oat', '燕麥奶', 10], ['none', '不加奶', 0]], d: 'whole' },
    { k: 'shot', n: '濃度', o: [['1', '單份', 0], ['2', '雙份', 15]], d: '1' },
    { k: 'art', n: '拉花', o: [['heart', '愛心', 0], ['tulip', '鬱金香', 0], ['leaf', '葉子', 0], ['swan', '天鵝', 0], ['bear', '小熊', 0], ['bunny', '兔子', 0], ['cat', '貓咪', 0], ['rose', '玫瑰', 0], ['none', '不拉花', 0]] },
    { k: 'syrup', n: '糖漿', t: 'multi', o: [['van', '香草', 10], ['car', '焦糖', 10], ['haz', '榛果', 10]] }
  ],
  bento: [
    { k: 'rice', n: '飯量', o: [['s', '少飯', 0], ['n', '正常', 0], ['l', '多飯', 10]], d: 'n' },
    { k: 'add', n: '加點', t: 'multi', o: [['egg', '荷包蛋', 15], ['broc', '多一份青菜', 10]] }
  ],
  pancake: [
    { k: 'stack', n: '份量', o: [['2', '兩份', 0], ['3', '三份', 20], ['4', '四份', 35]], d: '3' },
    { k: 'syrup', n: '淋醬', o: [['maple', '楓糖', 0], ['honey', '蜂蜜', 0], ['choc', '巧克力', 0], ['berry', '莓果', 0]], d: 'maple' },
    { k: 'butter', n: '奶油', o: [['y', '加奶油', 0], ['n', '不要', 0]], d: 'y' },
    { k: 'top', n: '配料', t: 'multi', o: [['berry', '草莓', 20], ['blue', '藍莓', 20], ['cream', '鮮奶油', 15]] }
  ],
  icecream: [
    { k: 'flavor', n: '口味', o: [['def', '店家原味', 0], ['van', '香草', 0], ['mat', '抹茶', 0], ['str', '草莓', 0], ['choc', '巧克力', 0]], d: 'def' },
    { k: 'top', n: '配料', t: 'multi', o: [['spr', '彩色糖珠', 5], ['wafer', '威化捲', 10]] }
  ],
  burger: [
    { k: 'bun', n: '麵包', o: [['plain', '原味', 0], ['brioche', '奶油布里歐', 10], ['black', '竹炭', 10]], d: 'plain' },
    { k: 'cheese', n: '起司', o: [['d', '照原本', 0], ['0', '不要起司', 0], ['2', '多一片', 15]], d: 'd' },
    { k: 'veg', n: '蔬菜', t: 'multi', o: [['nolet', '不要生菜', 0], ['notom', '不要番茄', 0], ['onion', '加洋蔥', 0]] },
    { k: 'add', n: '加點', t: 'multi', o: [['bacon', '培根', 25], ['avo', '酪梨', 25], ['patty', '多一片肉', 45]] }
  ],
  hotpot: [
    { k: 'soup', n: '湯底', o: [['spicy', '辣', 0], ['mild', '不辣', 0]], d: 'spicy' },
    { k: 'add', n: '加料', t: 'multi', o: [['cheese', '起司', 20], ['ramen', '泡麵', 20], ['tteok', '年糕', 20], ['spam', '午餐肉', 25]] }
  ],
  def: [{ k: 'size', n: '份量', o: [['n', '一般', 0], ['l', '加大', 20]], d: 'n' }]
};
export function optsOf(item) { return OPT[item.t] || OPT.def; }
export function defaults(item) { const sel = {}; optsOf(item).forEach((g) => { sel[g.k] = g.t === 'multi' ? [] : g.t === 'num' ? (g.d || 0) : g.t === 'text' ? '' : (g.d != null ? g.d : g.o[0][0]); }); return sel; }
export const shown = (g, sel) => !g.when || Object.keys(g.when).every((k) => (sel || {})[k] === g.when[k]);
export function priceOf(item, sel) {
  let p = item.p; optsOf(item).forEach((g) => { if (!shown(g, sel)) return; const v = sel[g.k]; if (g.t === 'multi') (v || []).forEach((x) => { const o = g.o.find((q) => q[0] === x); if (o) p += o[2] || 0; }); else if (g.o) { const o = g.o.find((q) => q[0] === v); if (o) p += o[2] || 0; } });
  return p;
}
export function selText(item, sel) {
  const out = []; optsOf(item).forEach((g) => { if (!shown(g, sel)) return; const v = sel[g.k]; if (g.t === 'multi') { (v || []).forEach((x) => { const o = g.o.find((q) => q[0] === x); if (o) out.push(o[1]); }); } else if (g.t === 'num') { if (v && g.k === 'cand') out.push(v + ' 根蠟燭'); else if (g.k === 'fork' && v !== (g.d || 0)) out.push(v + ' 支叉子'); } else if (g.t === 'text') { if (v) out.push('「' + v + '」'); } else { const o = g.o.find((q) => q[0] === v); if (o && v !== (g.d != null ? g.d : g.o[0][0])) out.push(o[1]); } });
  if (sel && sel._note) out.push('備註：' + sel._note);
  return out.join('、');
}

// ---------------------------------------------------------------- 選項改模型
const clone = (o) => JSON.parse(JSON.stringify(o));
const drinkOf = (m) => (m.L || []).find((l) => l[0] === 'drink');
export function modelOf(item, sel) {
  const m = clone(item.m); sel = sel || defaults(item);
  const L = m.L || (m.L = []);
  if (item.t === 'tea') {
    const d = drinkOf(m)[1], hot = sel.ice === 'w' || sel.ice === 'h';
    if (sel.cup && sel.cup !== 'tall') m.cp.kind = sel.cup;
    if (m.cp.kind === 'bear') { d.lid = sel.bearlid === 'cap' ? 'cap' : 'bear'; d.strawStripe = 1; d.straw = '#F28AA8'; d.topper = sel.topper === 'berry' ? 'berry' : ''; }
    if (m.cp.kind === 'milkbox') { d.lid = ''; m.cp.c = '#FFFFFF'; m.cp.print = { bg: '#FFFFFF', pat: 'stripes', c2: '#EEF2FA', mark: REST[item.r].en.split(' ')[0], ink: REST[item.r].c1, size: 60 }; }
    if (hot) { m.cold = 0; m.hot = 1; d.ice = null; if (m.cp.kind === 'tall' || m.cp.kind === 'glass') { m.cp.kind = 'paper'; m.cp.c = '#FFFFFF'; m.cp.print = { bg: '#FFFFFF', pat: 'stripes', c2: '#EEF2FA', mark: REST[item.r].en.split(' ')[0], ink: REST[item.r].c1, size: 60 }; d.lid = 'flat'; } }
    else d.ice = { n: { n: 5, l: 3, m: 1, 0: 0 }[sel.ice] ?? 3, s: (d.ice && d.ice.s) || 0.36, shape: (d.ice && d.ice.shape) || 'cube', c: d.ice && d.ice.c };
    const balls = d.balls || (d.pearls ? [d.pearls] : []); delete d.pearls;
    const T = { pearl: { n: 22, c: '#2A1712', r: 0.12 }, boba: { n: 16, c: '#2A1712', r: 0.17 }, coco: { n: 14, c: '#F6F2E0', r: 0.11, kind: 'cube' }, grass: { n: 10, c: '#2A2420', r: 0.13, kind: 'cube' }, pud: { n: 6, c: '#FFD86E', r: 0.16, kind: 'cube' }, taro: { n: 12, c: '#B79CD6', r: 0.14 } };
    (sel.top || []).forEach((k) => { if (k === 'cap') { d.foam = { c: '#FFF6E0', h: 0.5 }; if (d.lid === 'film') d.lid = 'dome'; } else if (T[k]) balls.push(T[k]); });
    d.balls = balls;
    if (sel.size === 'L') m.s = 1.08;
  } else if (item.t === 'ramen') {
    const b = L.find((l) => l[0] === 'broth'), nd = L.find((l) => l[0] === 'noodles');
    if (b) { const c = b[1].c; if (sel.rich === 'rich') { b[1].c = shade(c, -0.08); b[1].oil = (b[1].oil || 1) * 1.6; } if (sel.rich === 'light') { b[1].c = shade(c, 0.08); b[1].oil = (b[1].oil || 1) * 0.5; } }
    if (nd) { nd[1] = Object.assign({}, nd[1]); if (sel.size === 'l') nd[1].n = (nd[1].n || 16) + 8; if (sel.firm === 'soft') nd[1].c = '#F7E2AE'; if (sel.firm === 'xf') nd[1].c = '#E9C77A'; }
    const sp = +sel.spice || 0; if (sp) L.push(['chili', { pos: [0, 0.02, 0], n: 10 * sp, spread: 1.4 }]);
    (sel.add || []).forEach((k, i) => { if (k === 'chashu') L.push(['chashu', { at: [280, 0.5], ry: 1.2 }]); if (k === 'egg') L.push(['egg', { at: [70, 0.55], ry: 2.1 }]); if (k === 'nori') L.push(['nori', { at: [130, 0.84], ry: 2.6 }]); if (k === 'corn') L.push(['corn', { at: [330, 0.5] }]); if (k === 'negi') L.push(['scallion', { at: [180, 0.2], spread: 0.6, n: 50 }]); });
  } else if (item.t === 'cake') {
    const host = L.find((l) => ['slice', 'cake', 'tart', 'jelly'].includes(l[0])), n = Math.min(9, +sel.cand || 0), txt = String(sel.plaque || '').slice(0, 10);
    if (host) {
      const k = host[0], hp = host[1], put = (key, q, i, cnt) => {
        if (k === 'slice') (hp.top = hp.top || []).push([key, key === 'plaque' ? Object.assign({ d: 0.42, a: 0.1, y: 0 }, q) : Object.assign({ d: 0.3 + (i % 3) * 0.17, a: (Math.floor(i / 3) - 1) * 0.16, y: 0 }, q)]);
        else if (k === 'cake') { const r = (hp.r || 1.5) * 0.62, a = (i || 0) / Math.max(1, cnt) * Math.PI * 2; (hp.top = hp.top || []).push([key, key === 'plaque' ? Object.assign({ x: 0, z: 0.35, y: 0 }, q) : Object.assign({ x: Math.cos(a) * r, z: Math.sin(a) * r, y: 0 }, q)]); }
        else { const y = k === 'tart' ? 0.48 : (hp.h || 1.25) + (hp.base ? 0.2 : 0) - 0.05, r = 0.45, a = (i || 0) / Math.max(1, cnt) * Math.PI * 2; L.push([key, Object.assign(key === 'plaque' ? { pos: [0, y, 0.25] } : { pos: [Math.cos(a) * r, y, Math.sin(a) * r] }, q)]); }
      };
      for (let i = 0; i < n; i++) put('candle', { c: ['#F7A8C2', '#9FD3FF', '#FFE38A', '#B7E3A8'][i % 4] }, i, n);
      if (txt) put('plaque', { text: txt });
    }
  } else if (item.t === 'coffee') {
    const d = drinkOf(m)[1];
    if (sel.temp === 'i') { m.cp = { kind: 'glass' }; m.cold = 1; m.hot = 0; d.foam = null; d.ice = { n: 4 }; d.layers = sel.milk === 'none' ? [{ c: '#3A2214', h: 1 }] : [{ c: sel.milk === 'oat' ? '#EADBC2' : '#F2E8DA', h: 0.65 }, { c: '#4A2A18', h: 0.35 }]; d.mix = 0.08; d.straw = '#1C1C24'; d.lid = ''; }
    else { if (sel.milk === 'none') { d.layers = [{ c: '#2E1A10', h: 1 }]; d.foam = { c: '#B7804E', h: 0.08 }; } else if (d.foam) { d.foam = Object.assign({}, d.foam, { art: sel.art === 'none' ? null : (sel.art || d.foam.art), c: sel.milk === 'oat' ? '#FBF0DF' : d.foam.c }); if (sel.shot === '2') d.foam.base = '#9A6438'; } }
  } else if (item.t === 'bento') {
    const r = L.find((l) => l[0] === 'riceBlock'); if (r) r[1].h = { s: 0.4, n: 0.55, l: 0.72 }[sel.rice] || 0.55;
    (sel.add || []).forEach((k) => { if (k === 'egg') L.push(['friedEgg', { cell: 0, dy: (r ? r[1].h : 0.55), s: 0.55 }]); if (k === 'broc') L.push(['broccoli', { cell: 1, dx: -0.5, n: 1 }]); });
  } else if (item.t === 'pancake') {
    const pc = L.find((l) => l[0] === 'pancakes'), sf = L.find((l) => l[0] === 'souffle');
    const syr = { maple: '#B8692A', honey: '#E0A22E', choc: '#4A2A1C', berry: '#C2283A' }[sel.syrup] || '#B8692A';
    if (pc) { pc[1].n = +sel.stack || 3; pc[1].syrup = syr; pc[1].butter = sel.butter !== 'n'; }
    if (sf) { sf[1].n = Math.min(4, +sel.stack || 3); L.push(['drizzle', { pos: [0, 0.95, 0], onSurf: false, c: syr, r: 0.9, h: 0.1, n: 2 }]); }
    const top = (pc || sf) ? 1 : 0, yTop = pc ? (pc[1].n * 0.3 + 0.2) : 1.1;
    (sel.top || []).forEach((k, i) => { if (!top) return; if (k === 'berry') L.push(['berry', { pos: [0.3 - i * 0.2, yTop, 0.1], s: 0.8 }]); if (k === 'blue') L.push(['blueberry', { pos: [-0.2, yTop - 0.05, -0.2], n: 7, spread: 0.6 }]); if (k === 'cream') L.push(['creamTop', { pos: [0, yTop - 0.05, 0], r: 0.45, h: 0.5 }]); });
  } else if (item.t === 'icecream') {
    const col = { van: '#FFF2D8', mat: '#8DB360', str: '#F9B6C8', choc: '#6A3E2A' }[sel.flavor];
    L.forEach((l) => { if (col && (l[0] === 'scoop' || l[0] === 'cone')) l[1].c = col; if (col && l[0] === 'snow') l[1].c = col; });
    (sel.top || []).forEach((k) => { if (k === 'spr') L.push(['sprinkles', { pos: [0, 0.95, 0], n: 30, spread: 0.45, lift: 0.4 }]); if (k === 'wafer') L.push(['wafer', { pos: [-0.3, 0.3, 0.2] }]); });
  } else if (item.t === 'burger') {
    const b = L.find((l) => l[0] === 'burger')[1], st = b.stack.slice();
    if (sel.bun === 'brioche') b.bun = '#F2B25A'; if (sel.bun === 'black') b.bun = '#3A3634';
    let s2 = st; if (sel.cheese === '0') s2 = s2.filter((x) => x !== 'cheese'); if (sel.cheese === '2') s2.splice(s2.indexOf('patty') + 1 || 1, 0, 'cheese');
    const veg = sel.veg || []; if (veg.includes('nolet')) s2 = s2.filter((x) => x !== 'lettuce'); if (veg.includes('notom')) s2 = s2.filter((x) => x !== 'tomato'); if (veg.includes('onion')) s2.push('onion');
    (sel.add || []).forEach((k) => { if (k === 'bacon' && !s2.includes('bacon')) s2.push('bacon'); if (k === 'avo' && !s2.includes('avocado')) s2.push('avocado'); if (k === 'patty') s2.unshift('patty'); });
    b.stack = s2;
  } else if (item.t === 'hotpot') {
    const b = L.find((l) => l[0] === 'broth'); if (b && sel.soup === 'mild') b[1].c = '#EAD2A2';
    (sel.add || []).forEach((k) => { if (k === 'cheese') L.push(['cheese', { pos: [0.6, 0.32, -0.4], size: 0.8 }]); if (k === 'ramen') L.push(['instant', { pos: [0.5, 0.05, 0.5], s: 0.6 }]); if (k === 'tteok') L.push(['tteok', { at: [250, 0.5], n: 5, spread: 0.6 }]); if (k === 'spam') L.push(['spam', { at: [170, 0.55], n: 2 }]); });
  } else if (sel.size === 'l') m.s = 1.12;
  return m;
}
function shade(hex, k) { const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255; const f = (c) => Math.max(0, Math.min(255, Math.round(k > 0 ? c + (255 - c) * k : c * (1 + k)))); return '#' + [f(r), f(g), f(b)].map((c) => c.toString(16).padStart(2, '0')).join(''); }

// 吃法：依照模型裡的部件決定互動方式與聲音
export const SND = { karaage: 'crunch', chicken: 'crunch', fries: 'crunch', chips: 'crunch', rings: 'crunch', nuggets: 'crunch', croissant: 'flaky', toast: 'crunch', melonpan: 'flaky', scone: 'flaky', amber: 'crunch', chocolate: 'snap', chocStar: 'snap', tanghulu: 'crunch', gyoza: 'crunch', pajeon: 'crunch', kimbap: 'soft', onigiri: 'soft', burger: 'soft', sandwich: 'soft', tteok: 'chewy', gummies: 'chewy', mochi: 'chewy', daifuku: 'chewy', noodles: 'slurp', broth: 'sip', drink: 'sip', pudding: 'jiggle', jelly: 'jiggle', souffle: 'soft', pancakes: 'soft', cotton: 'fluff', macarons: 'crunch', macaron: 'crunch', tart: 'flaky', slice: 'soft', cake: 'soft', snow: 'ice', scoop: 'soft', cone: 'crunch', parfait: 'soft' };
export function eatHint(item) {
  const ks = (item.m.L || []).map((l) => l[0]);
  if (ks.includes('drink')) return '按住吸、搖一搖讓它混合';
  if (ks.includes('noodles')) return '用筷子夾起麵、用湯匙喝湯';
  if (ks.includes('slice')) return '從蛋糕尖端一口一口吃';
  if (ks.some((k) => ['pudding', 'jelly', 'scoop', 'snow', 'parfait', 'souffle'].includes(k))) return '用湯匙挖，點一下會晃';
  return '點一下咬一口，小塊的可以整塊拿起來';
}

// ---------------------------------------------------------------- 成分提示（過敏原）
// 依料理名稱、描述與口味標籤推出可能含有的常見過敏原；虛擬餐點，給「不吃什麼」的篩選與提醒用。
export const ALLERGENS = [
  ['milk', '乳製品', /奶|起司|芝士|乳(?!白)|拿鐵|奶油|鮮奶|布丁|霜淇淋|冰淇淋|慕斯|舒芙蕾|可頌|司康|奶昔|香蕉牛奶/],
  ['egg', '蛋', /蛋|玉子|布丁|舒芙蕾|鬆餅|美乃滋|千層|可頌|蛋糕|馬卡龍|塔/],
  ['gluten', '麩質（小麥）', /麵|拉麵|麵包|吐司|可頌|三明治|鬆餅|蛋糕|塔|司康|煎餃|餃|漢堡|堡|炸雞|唐揚|雞塊|洋蔥圈|千層|肉桂捲|煎餅|年糕/],
  ['soy', '大豆', /醬油|味噌|豆|照燒|拉麵|叉燒/],
  ['nut', '堅果', /杏仁|馬卡龍|堅果|花生|核桃/],
  ['seafood', '海鮮', /魚|鮭|鮪|海鮮|蝦|魚板|關東煮|紫菜|海苔/],
  ['sesame', '芝麻', /芝麻|拌飯|飯捲/]
];
export function allergensOf(item) {
  if (!item) return [];
  const txt = (item.n || '') + ' ' + (item.d || '') + ' ' + (item.tg || []).join(' ');
  return ALLERGENS.filter((a) => a[2].test(txt)).map((a) => ({ id: a[0], n: a[1] }));
}

