// 生活七樣的純邏輯：一行字怎麼讀、天數怎麼算、行李怎麼列。不開瀏覽器。
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFoods } from '../../chizu/modules/kitchen/foods.mjs';
import { needFor, readRecipe, sameFood, whatToCook } from '../../chizu/modules/kitchen/recipe-text.mjs';
import { outfits, packFor } from '../../chizu/modules/wardrobe/pick.mjs';
import { readPut, readThings } from '../../chizu/modules/things/words.mjs';
import { every, nextWater } from '../../chizu/modules/garden/care.mjs';
import { ageText, dueOf, weightNote } from '../../chizu/modules/pets/facts.mjs';
import { finished, nextOf, partState, readChore, turnOf } from '../../chizu/modules/home/facts.mjs';
import * as trip from '../../chizu/modules/travel/facts.mjs';

const DAY = '2026-12-23';

test('廚房：一行字拆成好幾樣，數量和到期日各歸各的', () => {
  const list = parseFoods('牛奶 2 瓶 12/30 雞蛋 10 顆 冷凍 水餃', DAY), of = (n) => list.find((x) => x.name === n);
  assert.deepEqual([of('牛奶').qty, of('牛奶').unit, of('牛奶').expire], [2, '瓶', '2026-12-30']); assert.equal(of('雞蛋').qty, 10); assert.equal(of('水餃').place, 'frozen');
});
test('廚房：番茄不會被當成番茄醬，家裡有的不用再買', () => {
  assert.ok(sameFood('雞肉', '雞胸肉')); assert.ok(!sameFood('番茄', '番茄醬')); assert.ok(!sameFood('蔥', '洋蔥'));
  const r = readRecipe('番茄炒蛋（2人份）\n材料：\n番茄 2顆\n雞蛋 3顆\n鹽 少許\n作法：\n1. 炒 3 分鐘。'); assert.equal(r.items.length, 3);
  const foods = [{ title: '雞蛋', qty: 10, unit: '顆' }], need = needFor([{ recipe: { ...r, id: 'a' }, serves: 2 }], foods); assert.deepEqual(need.buy.map((x) => x.name), ['番茄']); assert.deepEqual(need.home.map((x) => x.name), ['雞蛋']); assert.equal(whatToCook([{ ...r, id: 'a' }], foods).length, 1);
});
test('衣櫃：冷天有外套，四天三夜不會帶光整個衣櫃', () => {
  const g = (id, title, cut, type, hex) => ({ id, title, cut, type, hex }), all = [g('1', '白襯衫', 'shirt', 'top', '#f5f2ea'), g('2', '毛衣', 'sweater', 'top', '#e3d2b4'), g('3', '牛仔褲', 'jeans', 'bottom', '#3d5a80'), g('4', '短褲', 'shorts', 'bottom', '#c2b280'), g('5', '大衣', 'coat', 'outer', '#4b3f35'), g('6', '球鞋', 'sneakers', 'shoes', '#ffffff'), g('7', '黑長褲', 'pants', 'bottom', '#222222')];
  const [best] = outfits(all, { low: 8, high: 13, occasion: '休閒', day: DAY }), ids = (best.items || best.pieces || best.list || Object.values(best)).flat().map((x) => x?.id || x); assert.ok(ids.includes('5'), '沒有外套'); assert.ok(!ids.includes('4'), '冷天穿短褲');
  const bag = packFor(all, { days: 4, low: 8, high: 13, day: DAY }).map((x) => x.id); assert.ok(bag.includes('5')); assert.ok(!bag.includes('4'));
});
test('收納：放在哪裡讀得出來，數量的單位不會變成另一樣東西', () => {
  assert.deepEqual(readThings('電池 3 顆 捲尺').map((x) => [x.name, x.qty]), [['電池', 3], ['捲尺', 1]]); const p = readPut('護照放在書房的抽屜'); assert.ok(JSON.stringify(p).includes('護照')); assert.ok(JSON.stringify(p).includes('抽屜'));
});
test('花園：照實際澆的間隔慢慢學，冬天比夏天隔更久', () => {
  const p = { species: 'pothos', since: '2026-01-01', log: [] }; assert.ok(every(p, '2026-01-10') > every(p, '2026-07-10'));
  const log = ['2026-10-01', '2026-10-19', '2026-11-06', '2026-11-24', '2026-12-12'].map((at, i) => ({ id: String(i), kind: 'water', at })), mine = { ...p, log }; assert.ok(every(mine, '2026-12-12') > every(p, '2026-12-12')); assert.equal(nextWater(mine, '2026-12-13'), '2026-12-28'); assert.equal(every({ ...mine, fixed: 5 }, '2026-12-12'), 5);
});
test('寵物：幾歲、下次疫苗只看最新的一次、體重掉太多會說', () => {
  assert.match(ageText('2021-03-05', DAY), /^5 歲/); const due = dueOf([{ id: 'a', kind: 'vaccine', title: '三合一', date: '2025-01-05', next: '2026-01-05' }, { id: 'b', kind: 'vaccine', title: '三合一', date: '2026-01-06', next: '2027-01-06' }]); assert.equal(due.length, 1); assert.equal(due[0].next, '2027-01-06');
  assert.ok(weightNote([{ date: '2026-11-01', weight: 5 }, { date: '2026-12-20', weight: 4.3 }])); assert.ok(!weightNote([{ date: '2026-11-01', weight: 5 }, { date: '2026-12-20', weight: 5.02 }])?.bad);
});
test('家：做好了換下一個人，出門那幾天不催', () => {
  const c = { title: '洗廁所', every: 14, last: '2026-12-08', who: ['我', '小安'], turn: 0, log: [] }, after = { ...c, ...finished(c, null, DAY) }; assert.equal(turnOf(after), '小安'); assert.equal(nextOf(after, DAY), '2027-01-06'); assert.ok(nextOf(c, DAY, { from: '2026-12-20', to: '2026-12-27' }) > '2026-12-27');
  assert.equal(readChore('每兩週洗廁所').every, 14); assert.deepEqual(readChore('每週一四倒垃圾').days, [1, 4]); assert.equal(partState({ last: '2026-11-20', every: 30 }, DAY).left, -3);
});
test('旅行：訂位信讀得出航班、住宿、高鐵，一般的話不會亂認', () => {
  const air = trip.readBooking('長榮航空 訂位代號：X7KQ2M\nBR178 TPE → KIX\n2027/01/15 06:30 - 10:10 座位 32A', DAY); assert.deepEqual([air.type, air.from, air.to, air.date, air.at, air.toAt, air.code, air.seat], ['flight', 'TPE', 'KIX', '2027-01-15', '06:30', '10:10', 'X7KQ2M', '32A']);
  const bed = trip.readBooking('飯店：京都四條旅館\n入住 2027年1月15日 15:00\n退房 2027年1月18日 11:00\n訂單編號：88213377', DAY); assert.deepEqual([bed.type, bed.title, bed.date, bed.toDate], ['stay', '京都四條旅館', '2027-01-15', '2027-01-18']); assert.equal(trip.readBooking('明天要買牛奶 12/24', DAY), null);
});
test('旅行：行李照天氣和目的列，重新起草不會弄丟裝好的', () => {
  const cold = trip.draftPack({ days: 5, low: 2, high: 9, wet: true, abroad: true, iso: 'GB', purpose: ['泡湯'] }), has = (t) => cold.some((x) => x.title.includes(t)); for (const t of ['護照', '保暖的外套', '雨傘', '泳衣', '轉接頭']) assert.ok(has(t), t); assert.ok(!trip.draftPack({ days: 2, low: 25, high: 32, iso: 'TW' }).some((x) => /護照|外套|轉接頭/.test(x.title)));
  let n = 0; const next = trip.mergePack([{ id: 'a', title: '雨傘', done: true }, { id: 'b', title: '相機', own: true }, { id: 'c', title: '拖鞋' }], trip.draftPack({ days: 3 }), () => 'n' + n++).map((x) => x.title); assert.ok(next.includes('雨傘') && next.includes('相機') && !next.includes('拖鞋')); assert.equal(new Set(next).size, next.length);
});
test('旅行：時差照夏令時間算，有寫時間的排前後，地圖連結讀得出座標', () => {
  assert.equal(trip.timeGap('Europe/Paris', 'Asia/Taipei', '2026-07-01'), -360); assert.equal(trip.timeGap('Europe/Paris', 'Asia/Taipei', '2026-12-24'), -420); assert.deepEqual(trip.sortDay([{ id: 'a', order: 0, at: '14:00' }, { id: 'b', order: 1 }, { id: 'c', order: 2, at: '09:00' }]).map((x) => x.id), ['c', 'b', 'a']);
  const p = trip.readPlace('https://www.google.com/maps/place/%E6%B8%85%E6%B0%B4%E5%AF%BA/@34.9948,135.7850,17z/data=!3d34.9946662!4d135.7846611'); assert.deepEqual([p.name, p.lat, p.lng], ['清水寺', 34.9946662, 135.7846611]); assert.ok(trip.readPlace('https://maps.app.goo.gl/abc').short); assert.deepEqual([trip.readStop('下午三點半 錦市場').at, trip.readStop('下午三點半 錦市場').title], ['15:30', '錦市場']);
});
