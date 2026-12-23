// 常見植物的養法：夏天與冬天大約幾天澆一次、多久施肥、喜歡什麼光、長什麼樣子、貓狗能不能靠近。
// 這些是一般家裡的養法當起點，之後會照你實際澆水的時間慢慢改（見 care.mjs）。
// [名稱|別名, 畫成什麼樣子, 夏天幾天, 冬天幾天, 生長季幾週施肥一次, 幾年換一次盆, 光, 貓狗（1 有毒、0 沒有、空＝不確定）, 一句提醒, 花或果的顏色]
const LIGHT = { b: '明亮、不直曬', s: '半天以上的太陽', d: '光線弱也可以', h: '太陽越多越好' };
const ROWS = `
黃金葛|綠蘿 vine 7 12 4 2 d 1 葉子有點垂再澆也來得及
心葉蔓綠絨|蔓綠絨 vine 7 12 4 2 b 1 藤太長就剪，插水裡會長根
常春藤 vine 5 9 4 2 b 1 怕悶熱，夏天放通風的地方
毬蘭 vine 9 16 6 3 b 0 花梗不要剪，明年會從同一個地方開
龜背芋|電信蘭 monstera 7 14 4 2 b 1 葉子灰塵擦掉，會長得比較快
觀音蓮|海芋 monstera 6 11 4 2 b 1 冬天掉葉子是在休息
彩葉芋 monstera 4 10 4 2 b 1 冬天會整株睡著，春天再長
虎尾蘭 snake 14 28 8 3 d 1 寧可乾一點，水太多會爛根
蘆薈 aloe 14 28 8 3 s 1 土全乾再澆
石蓮|多肉|多肉植物 succulent 12 25 8 2 s 0 水澆在土上，不要積在葉心
熊童子 succulent 14 30 8 2 s  夏天會休眠，少澆一點
翡翠木|玉樹|發財木 jade 14 28 8 3 s 1 葉子軟了就是渴了
仙人掌 cactus 14 35 8 3 h 0 冬天幾乎不用澆
琴葉榕 tree 8 14 4 2 b 1 不喜歡搬家，找到好位置就別動它
橡皮樹|印度橡膠樹|黑金剛 tree 8 14 4 2 b 1 葉子可以用濕布擦亮
馬拉巴栗|發財樹 tree 10 20 6 2 b 0 莖裡會存水，寧可少澆
福祿桐 tree 6 12 4 2 b 1 突然掉葉通常是換了環境
咖啡樹 tree 5 9 4 2 b 1 怕太陽直曬，也怕冷
白鶴芋|和平百合 lily 5 9 4 2 d 1 渴了會整株垂下來，澆完就站起來
孔雀竹芋|竹芋 calathea 4 8 4 2 b 0 晚上葉子會立起來，是正常的
網紋草 calathea 3 6 4 1 b 0 很怕乾，一渴就倒
粗肋草 calathea 7 13 4 2 d 1 光線弱也長得不錯
波士頓蕨|腎蕨 fern 3 6 4 2 b 0 喜歡空氣濕，可以常噴水
鐵線蕨 fern 2 4 4 2 b 0 土不能乾掉
鹿角蕨 fern 5 9 4 3 b 0 整個泡水 10 分鐘最省事
吊蘭|空氣鳳梨 spider 5 9 4 2 b 0 小小的寶寶剪下來就能再種一盆
黃椰子|散尾葵 palm 5 9 4 2 b 0 葉尖乾掉可以剪掉
袖珍椰子 palm 6 11 6 2 d 0 長得慢，不用急著換盆
開運竹|富貴竹|萬年青 bamboo 7 10 6 3 d 1 水耕的話，一週換一次水
薄荷 herb 2 4 4 1 s 1 常摘頂端，會越長越多
九層塔|羅勒 herb 2 4 3 1 h 0 花苞摘掉，葉子才會一直長
迷迭香 herb 5 10 6 2 h 0 土乾了再澆，喜歡通風
薰衣草 herb 6 12 6 1 h 1 怕濕，雨季搬進來 #9b8bd0
香菜|蔥|青蔥|韭菜 grass 2 4 3 1 s  剪了會再長
蝴蝶蘭|蘭花 orchid 8 12 3 2 b 0 水苔乾了再澆，花謝了剪到第三節 #e7a3c4
長壽花 flower 8 14 4 1 s 1 花謝剪掉，很快會再開 #f0785a
聖誕紅 flower 5 8 4 1 s 1 想要它紅，晚上要全暗 #e2584f
玫瑰|月季 flower 3 5 2 1 h 0 花謝剪到第二片五出葉 #e8718d
繡球花|繡球 flower 2 5 4 1 s 1 開花時很會喝水 #88a8e0
茉莉|茉莉花 flower 3 6 3 1 h 0 太陽夠才會開花 #fbf6ea
梔子花|桅子花 flower 3 6 3 1 s 1 喜歡酸一點的土 #fbf6ea
九重葛 flower 4 8 4 2 h  乾一點反而會開花 #d9569b
非洲堇 flower 5 9 3 1 b 0 從底下吸水，葉子不要弄濕 #9a7fd1
番茄|小番茄 fruit 2 4 2 1 h 1 結果期每天看一下土 #e2584f
草莓 fruit 2 4 2 1 h 0 果子墊高才不會爛 #e2584f
辣椒 fruit 3 5 2 1 h 1 摘了會再結 #dd4b3e
檸檬|金桔|柑橘 fruit 4 7 3 2 h 1 黃葉多半是缺肥 #f3c33c`;

const list = ROWS.trim().split('\n').map((row) => {
  const m = /^(\S+) (\S+) (\d+) (\d+) (\d+) (\d+) (\w) ([01]?) ?(.*?)(?: (#[0-9a-f]{6}))?$/.exec(row), [, names, shape, summer, winter, feed, pot, light, toxic, tip, bloom] = m, all = names.split('|');
  return { name: all[0], names: all, shape, summer: +summer, winter: +winter, feedWeeks: +feed, potYears: +pot, light: LIGHT[light], toxic: toxic === '' ? null : toxic === '1', tip, bloom: bloom || null };
});
export const SPECIES = list;
export const OTHER = { name: '其他植物', names: [], shape: 'bush', summer: 6, winter: 11, feedWeeks: 4, potYears: 2, light: LIGHT.b, toxic: null, tip: '手指插進土裡一節，乾了再澆', bloom: null };
/** 「黃金葛小盆」「多肉」→ 那一種；認不出來回 null */
export function speciesOf(text) {
  const s = String(text || '').trim(); if (!s) return null;
  return list.find((x) => x.names.includes(s)) || list.map((x) => ({ x, n: Math.max(0, ...x.names.filter((n) => s.includes(n)).map((n) => n.length)) })).sort((a, b) => b.n - a.n).find((r) => r.n)?.x || (s.length > 1 && list.find((x) => x.names.some((n) => n.startsWith(s)))) || null;
}
export const careOf = (plant) => speciesOf(plant?.species) || { ...OTHER, name: plant?.species || OTHER.name };
export const SHAPES = [['vine', '垂藤'], ['monstera', '大葉子'], ['snake', '直立'], ['succulent', '多肉'], ['cactus', '仙人掌'], ['tree', '小樹'], ['fern', '蕨類'], ['palm', '椰子'], ['herb', '香草'], ['flower', '開花'], ['fruit', '結果'], ['bush', '小灌木']].map(([v, label]) => ({ v, label }));

/** 哪裡不對勁 → 常見的原因與先做的事 */
export const TROUBLES = [
  { v: 'yellow', label: '葉子變黃', why: '最常見是水太多。先停幾天，等土乾到第二節手指再澆；只有最下面一兩片黃是正常老化。' },
  { v: 'dry', label: '葉尖乾枯', why: '空氣太乾或肥太多。離冷氣遠一點，這個月先不要施肥。' },
  { v: 'soft', label: '莖葉軟爛', why: '可能爛根了。拿出來看，黑軟的根剪掉，換乾淨的土，三天後再澆水。' },
  { v: 'droop', label: '整株垂下來', why: '先摸土：乾的就澆透；濕的就別再澆，放到通風的地方。' },
  { v: 'bugs', label: '有蟲', why: '先跟其他盆隔開。用濕紙巾擦掉，葉背也要擦，三天後再檢查一次。' },
  { v: 'spots', label: '長斑點', why: '把有斑的葉子剪掉，澆水不要弄濕葉子，讓它吹得到風。' },
  { v: 'leggy', label: '一直抽高', why: '光線不夠。往窗邊移一點，太長的剪掉會從下面再長。' },
  { v: 'drop', label: '一直掉葉', why: '多半是剛搬動或溫差大。先不要再移動，等兩週看看。' }];
