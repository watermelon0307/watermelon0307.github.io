// 衣服的種類：屬於哪一類、多暖、適合什麼場合、認得哪些說法。純資料，推薦的規則和測試也用得到。
export const TYPES = [{ v: 'top', label: '上衣' }, { v: 'bottom', label: '下身' }, { v: 'dress', label: '洋裝' }, { v: 'outer', label: '外套' }, { v: 'shoes', label: '鞋子' }, { v: 'bag', label: '包包' }, { v: 'acc', label: '配件' }];
export const typeName = (v) => TYPES.find((t) => t.v === v)?.label || '衣服';
// [代號, 名稱, 屬於哪一類, 暖度, 適合的場合, 認得的說法]
export const CUTS = [
  ['tee', 'T 恤', 'top', 1, '休閒 居家', 'T恤|t恤|t-?shirt|短袖|棉T'], ['shirt', '襯衫', 'top', 2, '上班 正式 休閒', '襯衫|襯衣|牛津'], ['polo', 'Polo 衫', 'top', 1, '上班 休閒', 'polo'], ['tank', '背心', 'top', 1, '休閒 運動', '背心|無袖|細肩帶|吊嘎'], ['sweater', '毛衣', 'top', 3, '上班 休閒', '毛衣|針織衫|高領|針織'], ['hoodie', '帽 T', 'top', 3, '休閒 運動', '帽T|帽t|連帽|大學T|大學t|衛衣'],
  ['pants', '長褲', 'bottom', 2, '上班 正式 休閒', '長褲|西裝褲|寬褲|休閒褲|棉褲|褲子'], ['jeans', '牛仔褲', 'bottom', 2, '休閒 上班', '牛仔褲|丹寧'], ['shorts', '短褲', 'bottom', 0, '休閒 運動 居家', '短褲'], ['skirt', '短裙', 'bottom', 1, '休閒 上班', '短裙|百褶裙|裙子'], ['maxi', '長裙', 'bottom', 2, '休閒 上班', '長裙'], ['sweats', '運動褲', 'bottom', 2, '運動 居家 休閒', '運動褲|棉褲|緊身褲|瑜珈褲|內搭褲'],
  ['dress', '洋裝', 'dress', 2, '休閒 正式 上班', '洋裝|連身裙|連衣裙|禮服'],
  ['jacket', '外套', 'outer', 3, '休閒', '外套|夾克|風衣外套|牛仔外套|皮衣'], ['blazer', '西裝外套', 'outer', 2, '上班 正式', '西裝外套|西裝|西外'], ['cardigan', '開襟衫', 'outer', 2, '上班 休閒', '開襟|罩衫|針織外套'], ['coat', '大衣', 'outer', 4, '上班 正式 休閒', '大衣|風衣'], ['down', '羽絨外套', 'outer', 5, '休閒', '羽絨|鋪棉'],
  ['sneakers', '球鞋', 'shoes', 1, '休閒 運動 上班', '球鞋|布鞋|運動鞋|小白鞋|帆布鞋|鞋子'], ['loafers', '皮鞋', 'shoes', 1, '上班 正式', '皮鞋|樂福鞋|高跟鞋|平底鞋|牛津鞋'], ['boots', '靴子', 'shoes', 3, '休閒 上班', '靴子|短靴|長靴|雪靴|雨鞋'], ['sandals', '涼鞋', 'shoes', 0, '休閒 居家', '涼鞋|拖鞋'],
  ['tote', '托特包', 'bag', 0, '上班 休閒', '托特|帆布袋|購物袋|包包'], ['backpack', '後背包', 'bag', 0, '休閒 運動 上班', '後背包|背包'], ['handbag', '小包', 'bag', 0, '正式 休閒', '小包|側背包|斜背包|手提包|皮包'],
  ['cap', '帽子', 'acc', 1, '休閒 運動', '帽子|棒球帽|毛帽|漁夫帽|草帽'], ['scarf', '圍巾', 'acc', 2, '上班 休閒', '圍巾|披肩|絲巾'], ['glasses', '眼鏡', 'acc', 0, '休閒 上班', '眼鏡|墨鏡|太陽眼鏡'], ['belt', '皮帶', 'acc', 0, '上班 正式', '皮帶|腰帶']
].map(([id, name, type, warm, for_, words]) => ({ id, name, type, warm, fits: for_.split(' '), words: new RegExp(words, 'i') }));
export const cutOf = (id) => CUTS.find((c) => c.id === id) || CUTS[0];
/** 名稱裡認出是哪一種：「米色針織外套」→ 開襟衫（取最長的說法） */
export function cutFrom(text) {
  let best = null, len = 0; for (const c of CUTS) { const m = c.words.exec(text || ''); if (m && m[0].length > len) { best = c; len = m[0].length; } } return best;
}
export const OCCASIONS = ['休閒', '上班', '正式', '運動', '約會', '居家'];
export const SEASONS = ['春', '夏', '秋', '冬'];
export const CARE = [{ v: 'machine', label: '機洗', icon: 'washing-machine' }, { v: 'hand', label: '手洗', icon: 'droplets' }, { v: 'dry', label: '送洗', icon: 'shirt' }];
export const seasonsFor = (warm) => (warm <= 1 ? ['夏', '春', '秋'] : warm === 2 ? ['春', '秋', '冬'] : ['秋', '冬']);
