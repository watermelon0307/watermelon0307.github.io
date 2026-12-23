// 第一次打開看得到的範例：兩個窗台、六盆植物，各有一段澆水紀錄。
import { store } from '../../core/store.mjs';
import { plants } from './data.mjs';

export function gardenSamples({ day }) {
  // [名字, 種類, 哪裡, 幾天前來的, 盆子, 顏色, 幾天前澆的（近到遠）, 其他]
  const list = [['小綠', '黃金葛', '客廳窗邊', 420, 'cup', '#d98f5f', [11, 21, 31, 42], { note: '從朋友家剪來的' }], ['阿龜', '龜背芋', '客廳窗邊', 260, 'round', '#f3efe6', [4, 17, 30, 44], { feed: 70 }], ['虎虎', '虎尾蘭', '客廳窗邊', 700, 'box', '#8a8f96', [9, 36]], ['圓圓', '石蓮', '書桌', 95, 'bowl', '#7fa3b8', [27, 49]], ['檸檬', '檸檬', '陽台', 180, 'cup', '#d98f5f', [2, 9, 15], { feed: 34 }], ['小薄', '薄荷', '陽台', 60, 'box', '#8fa87c', [4, 8, 12, 15, 19]]];
  store.tx('花園範例', () => list.forEach(([title, species, place, ago, pot, color, water, more = {}], i) => { const { feed, ...rest } = more; plants.add({ title, species, place, pot, color, since: day(-ago), watered: day(-water[0]), order: i, log: [...water.map((n, j) => ({ id: `w${i}${j}`, kind: 'water', at: day(-n) })), ...(feed ? [{ id: `f${i}`, kind: 'feed', at: day(-feed) }] : [])].sort((a, b) => (a.at < b.at ? -1 : 1)), ...rest }, { sample: true, label: '範例' }); }));
}
