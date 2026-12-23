// 第一次打開看得到的範例：兩個人輪流的家事、三台設備、幾件家裡的事。Wi-Fi 沒有放假密碼。
import { store } from '../../core/store.mjs';
import { chores, gear, info } from './data.mjs';
import { choreIcon, gearIcon } from './facts.mjs';

export function homeSamples({ day }) {
  const o = { sample: true, label: '範例' }, two = ['我', '小安'];
  store.tx('家的範例', () => {
    // [家事, 幾天, 固定星期, 幾天前做的, 輪到第幾個, 其他]
    [['倒垃圾', null, [1, 2, 4, 5, 6], 1, 0, { at: '19:20', note: '垃圾車停在巷口' }], ['洗衣服', 4, null, 4, 1], ['吸地', 3, null, 2, 0], ['拖地', 7, null, 3, 1], ['洗廁所', 14, null, 15, 0], ['換床單', 14, null, 6, 1], ['清冰箱', 30, null, 11, 0], ['刷爐台', 7, null, 5, 1]].forEach(([title, every, days, ago, turn, more], i) => {
      const step = every || 2, log = Array.from({ length: Math.min(6, Math.floor(30 / step)) }, (_, k) => ({ at: day(-ago - k * step), who: two[(turn + k + 1) % 2] })).reverse(); chores.add({ title, icon: choreIcon(title), every, days, last: day(-ago), who: two, turn, log, order: i, start: day(-60), ...more }, o);
    });
    gear.add({ title: '客廳冷氣', icon: gearIcon('冷氣'), place: '客廳', model: 'CS-LJ50', service: '原廠客服', phone: '0800-000-123', bought: day(-900), parts: [{ id: 'a1', name: '洗濾網', every: 30, last: day(-33), stock: 0 }, { id: 'a2', name: '請人清洗', every: 365, last: day(-190), stock: 0 }], repairs: [{ id: 'r1', at: day(-190), what: '不冷，清洗加補冷媒', cost: 2800, service: '王師傅' }] }, o);
    gear.add({ title: '濾水器', icon: gearIcon('濾水器'), place: '廚房', model: 'S301', parts: [{ id: 'b1', name: '換濾心', every: 180, last: day(-162), stock: 1 }], repairs: [] }, o); gear.add({ title: '除濕機', icon: gearIcon('除濕機'), place: '臥室', parts: [{ id: 'c1', name: '洗濾網', every: 14, last: day(-6), stock: 0 }], repairs: [] }, o);
    info.add({ title: 'Home-5G', kind: 'wifi', icon: 'wifi', ssid: 'Home-5G', guest: true, order: 0 }, o); info.add({ title: '社區管理室', kind: 'phone', icon: 'phone', phone: '02-2345-0000', note: '24 小時', order: 1 }, o); info.add({ title: '水電林師傅', kind: 'phone', icon: 'phone', phone: '0912-000-345', order: 2 }, o);
    info.add({ title: '垃圾車', kind: 'note', icon: 'sticky-note', note: '週一二四五六，晚上 7:20 在巷口。回收是週一和週五。', guest: true, order: 3 }, o); info.add({ title: '熱水器', kind: 'note', icon: 'sticky-note', note: '洗澡前先開廚房旁邊的開關，用完關掉。', guest: true, order: 4 }, o);
  });
}
