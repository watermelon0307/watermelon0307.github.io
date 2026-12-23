// 第一次打開看得到的範例：快出發的京都、去過的台南（有花費和回憶）、還沒決定日期的冰島。
import { store } from '../../core/store.mjs';
import { addTrip, saveStop, saveTicket, trips } from './data.mjs';
import { draftPack } from './facts.mjs';

const at = (name, lat, lng) => ({ name, lat, lng });
export function travelSamples({ day }) {
  const o = { sample: true, label: '範例' };
  store.tx('旅行的範例', () => {
    const k = addTrip({ title: '京都・奈良', color: 'sea', start: day(23), end: day(27), budget: 45000, purpose: ['城市走走', '泡湯'], currency: 'JPY', visa: 'free', visaNote: '免簽 90 天', ready: { net: true }, spots: [{ name: '京都', lat: 35.0116, lng: 135.7681, iso: 'JP' }, { name: '奈良', lat: 34.6851, lng: 135.8048, iso: 'JP' }] }, o).id;
    trips.save(k, { packBasis: '5 天・2～10°・泡湯', pack: draftPack({ days: 5, low: 2, high: 10, abroad: true, iso: 'JP', purpose: ['泡湯'] }).map((x, i) => ({ ...x, id: 'p' + i, done: ['護照', '信用卡', '轉接頭', '行動電源'].includes(x.title) })) }, o);
    // [第幾天, 幾點, 哪裡, 緯度, 經度, 待幾分鐘, 備註]
    [[0, '15:30', '錦市場', 35.005, 135.7649, 90, '先吃玉子燒'], [0, null, '鴨川散步', 35.0037, 135.7716, null, ''], [1, '09:00', '清水寺', 34.9949, 135.785, 90, '早點到比較不擠'], [1, null, '二年坂', 34.9983, 135.7808, null, '抹茶'], [1, '12:30', '祇園午餐', 35.0036, 135.7756, 60, '要先預約'], [1, '15:00', '伏見稻荷大社', 34.9671, 135.7727, 120, '走到四辻就好'], [2, '08:30', '嵐山竹林', 35.017, 135.6717, 60, ''], [2, null, '天龍寺', 35.0158, 135.6737, null, ''], [2, '14:00', '金閣寺', 35.0394, 135.7292, 60, ''], [3, '10:00', '奈良公園', 34.6851, 135.843, 120, '鹿仙貝不要一次拿出來'], [3, null, '東大寺', 34.689, 135.8398, null, ''], [null, null, '宇治平等院', 34.8893, 135.8077, null, '順路喝茶'], [null, null, '惠文社書店', 35.0446, 135.7877, null, '']].forEach(([d, time, title, lat, lng, stay, note], order) => saveStop(k, null, { title, date: d === null ? null : day(23 + d), at: time, stay, note, order, spot: at(title, lat, lng) }, o));
    saveTicket(k, null, { type: 'flight', title: '長榮 BR178', from: 'TPE', to: 'KIX', date: day(23), at: '06:30', toDate: day(23), toAt: '10:10', code: 'X7KQ2M', seat: '32A' }, o); saveTicket(k, null, { type: 'stay', title: '京都四條旅館', date: day(23), at: '15:00', toDate: day(27), toAt: '11:00', code: '88213377', seat: '雙人房', address: '京都市下京区四条通', phone: '+81 75 000 0000' }, o); saveTicket(k, null, { type: 'flight', title: '長榮 BR177', from: 'KIX', to: 'TPE', date: day(27), at: '18:20', toDate: day(27), toAt: '20:30', code: 'X7KQ2M', seat: '32A' }, o);
    const n = addTrip({ title: '台南吃三天', color: 'caramel', start: day(-72), end: day(-70), budget: 8000, purpose: ['城市走走'], memo: '最好吃的是第二天早上那碗牛肉湯，老闆說五點就要來排。下次要住久一點，把安平留一整天。', spots: [{ name: '台南', lat: 22.9908, lng: 120.2133, iso: 'TW' }] }, o).id;
    [[0, '國華街', 22.9958, 120.1977], [0, '神農街', 22.9973, 120.1964], [1, '牛肉湯', 22.9995, 120.2029], [1, '安平老街', 23.0012, 120.1606], [1, '四草綠色隧道', 23.0193, 120.1353], [2, '奇美博物館', 22.9347, 120.2260]].forEach(([d, title, lat, lng], order) => saveStop(n, null, { title, date: day(-72 + d), done: true, order, spot: at(title, lat, lng) }, o));
    [[-72, '高鐵來回', 2700, '交通'], [-72, '國華街一路吃', 680, '餐飲'], [-72, '老屋民宿兩晚', 3200, '旅行'], [-71, '牛肉湯', 240, '餐飲'], [-71, '綠色隧道船票', 400, '娛樂'], [-70, '奇美博物館', 400, '娛樂']].forEach(([d, title, amount, category]) => store.create('expense', { title, amount, category, type: 'out', currency: 'TWD', date: day(d), tags: ['台南吃三天'], links: [{ to: n, rel: '旅行' }], sample: true }));
    const i = addTrip({ title: '冰島看極光', color: 'taro', purpose: ['城市走走'], spots: [{ name: '雷克雅維克', lat: 64.1466, lng: -21.9426, iso: 'IS' }] }, o).id; ['藍湖溫泉', '黑沙灘', '傑古沙龍冰河湖'].forEach((title, order) => saveStop(i, null, { title, order }, o));
  });
}
