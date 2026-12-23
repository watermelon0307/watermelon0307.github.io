// 範例衣櫃：看得到怎麼搭、怎麼記
import { store } from '../../core/store.mjs';
import { clothes, dressUp, looks, wears } from './data.mjs';
import { arrange } from './board.mjs';

export function wardrobeSamples({ day }) {
  const o = { sample: true, label: '範例' };
  store.tx('衣櫃範例', () => {
    const g = [['白襯衫', 'shirt', '#f3efe4', 14, -3, 890], ['條紋 T 恤', 'tee', '#8fb0c9', 9, -1, 390], ['奶茶色毛衣', 'sweater', '#cdb08c', 6, -20, 1280], ['灰色帽 T', 'hoodie', '#a9adb2', 11, -2, 790], ['莫蘭迪綠 Polo 衫', 'polo', '#9fb196', 3, -75, 590], ['深藍牛仔褲', 'jeans', '#4a668c', 22, -1, 1490], ['黑色長褲', 'pants', '#3d3c40', 17, -3, 1190], ['卡其長裙', 'maxi', '#c3a877', 5, -34, 990], ['小碎花洋裝', 'dress', '#d99a8f', 2, -92, 1680], ['米色風衣', 'coat', '#d3bb94', 7, -9, 2980], ['深灰開襟衫', 'cardigan', '#7d7f86', 8, -5, 980], ['羽絨外套', 'down', '#66785f', 4, -12, 3200], ['小白鞋', 'sneakers', '#efe9dc', 31, -1, 1980], ['咖啡色樂福鞋', 'loafers', '#80573e', 9, -3, 2280], ['帆布托特包', 'tote', '#dac59d', 25, -1, 480], ['酒紅圍巾', 'scarf', '#a5494a', 3, -16, 650]].map(([title, cut, hex, worn, last, price]) => clothes.add(dressUp({ title, cut, hex, worn, lastWorn: day(last), price, bought: day(-300) }), o));
    const by = (n) => g.find((x) => x.title.includes(n)), set = (...n) => arrange(n.map(by)).map(({ g: _, ...p }) => p);
    looks.add({ title: '上班不用想', fits: ['上班'], pieces: set('白襯衫', '黑色長褲', '風衣', '樂福鞋', '托特') }, o);
    for (const [d, l] of [[-1, ['條紋', '牛仔褲', '小白鞋', '托特']], [-3, ['白襯衫', '黑色長褲', '樂福鞋']], [-5, ['灰色帽 T', '牛仔褲', '開襟衫', '小白鞋']], [-9, ['白襯衫', '卡其長裙', '風衣', '樂福鞋']]]) wears.add({ title: `${day(d)} 的穿搭`, date: day(d), pieces: set(...l) }, o);
  });
}
