// 第一次打開看得到的範例：一隻貓、一隻狗，有疫苗、驅蟲、體重和正在吃的藥。
import { store } from '../../core/store.mjs';
import { addSupply, pets, records } from './data.mjs';
import { RECORDS } from './facts.mjs';

export function petsSamples({ day }) {
  const o = { sample: true, label: '範例' };
  store.tx('寵物範例', () => {
    const mimi = pets.add({ title: '咪咪', kind: 'cat', breed: '橘白米克斯', sex: 'f', fixed: true, born: day(-1180), home: day(-1090), chip: '900138000412755', coat: '橘白，尾巴尖是白的', food: '早晚各一包主食罐，加一匙水', allergy: '雞肉會起疹子', likes: '摸下巴、紙箱、窗邊', fears: '吸塵器、打雷', vet: '巷口動物醫院', vetPhone: '02-2345-6789', sos: '市區 24 小時動物醫院', sosPhone: '02-2700-0000', daily: [{ id: 'd1', name: '早餐', at: '08:00' }, { id: 'd2', name: '清貓砂', at: '20:00' }, { id: 'd3', name: '晚餐', at: '18:30' }], order: 0 }, o).id;
    const dou = pets.add({ title: '豆豆', kind: 'dog', breed: '柴犬', sex: 'm', fixed: true, born: day(-2320), home: day(-2250), coat: '赤柴，右前腳有白襪', food: '早晚各 120 公克飼料', likes: '撿球、坐車', fears: '鞭炮', vet: '巷口動物醫院', vetPhone: '02-2345-6789', daily: [{ id: 'e1', name: '早餐', at: '07:40' }, { id: 'e2', name: '散步', at: '19:00' }, { id: 'e3', name: '晚餐', at: '18:30' }], order: 1 }, o).id;
    const put = (petId, kind, title, ago, more) => records.add({ petId, kind, title, icon: RECORDS[kind].icon, date: day(-ago), ...more }, o);
    put(mimi, 'vaccine', '三合一', 341, { next: day(24), clinic: '巷口動物醫院', cost: 900 }); put(mimi, 'vaccine', '狂犬病', 341, { next: day(24), clinic: '巷口動物醫院', cost: 250 }); put(mimi, 'deworm', '體外驅蟲', 25, { next: day(5) }); put(mimi, 'visit', '健康檢查', 98, { clinic: '巷口動物醫院', cost: 2600, note: '牙結石有一點，其他都正常' }); put(mimi, 'med', '皮膚藥', 3, { dose: '半顆', times: ['08:00', '20:00'], until: day(4) });
    [[330, 3.9], [240, 4.1], [150, 4.2], [96, 4.25], [60, 4.3], [31, 4.4], [6, 4.35]].forEach(([n, w]) => put(mimi, 'weight', `${w} 公斤`, n, { weight: w }));
    addSupply({ kind: 'food', title: '室內貓飼料 3 公斤', petIds: [mimi], lasts: 30, opened: day(-25), stock: 0 }, o); addSupply({ kind: 'litter', title: '豆腐砂 6 公升', petIds: [mimi], lasts: 14, opened: day(-5), stock: 2 }, o); addSupply({ kind: 'can', title: '主食罐 80 公克', petIds: [mimi], perDay: 2, stock: 30, countedAt: day(-2) }, o); addSupply({ kind: 'food', title: '成犬飼料 7 公斤', petIds: [dou], lasts: 58, opened: day(-20), stock: 1 }, o);
    put(dou, 'vaccine', '八合一', 120, { next: day(245), clinic: '巷口動物醫院', cost: 1100 }); put(dou, 'deworm', '心絲蟲預防', 12, { next: day(18) }); put(dou, 'groom', '洗澡', 9, { next: day(21) }); [[200, 10.2], [90, 10.6], [12, 10.5]].forEach(([n, w]) => put(dou, 'weight', `${w} 公斤`, n, { weight: w }));
  });
}
