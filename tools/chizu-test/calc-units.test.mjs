// 單位換算：跟獨立的單位程式庫（pint）與台灣的法定值對照、看懂一句話、不能換的有白話說明。
import test from 'node:test';
import assert from 'node:assert/strict';
import { CURRENCIES, UNITS, UNIT_KINDS, UnitError, convert, convertCurrency, findUnit, formatAmount, parseUnit } from '../../chizu/calc/units.mjs';

const near = (got, want, why, tolerance = 1e-6) => assert.ok(Math.abs(got - want) <= tolerance * Math.abs(want) || Math.abs(got - want) < 1e-12, `${why}：得到 ${got}，應該是 ${want}`);
const unit = (kind, id) => UNITS.find((u) => u.kind === kind && u.id === id);

test('3.7 個單位等於多少基準單位：跟 pint 0.26 算的一樣', () => {
  const lines = `length/m: nm=3.7e-09 um=3.7e-06 mm=0.0037 cm=0.037 dm=0.37 km=3700 in=0.09398 ft=1.12776 yd=3.38328 mi=5954.5728 nmi=6852.4 au=553512121590 ly=3.500470274855e+16 pc=1.141700705143e+17
area/m2: mm2=3.7e-06 cm2=0.00037 are=370 ha=37000 km2=3700000 in2=0.002387092 ft2=0.343741248 yd2=3.093671232 mi2=9582956.008243
volume/l: ml=0.0037 dl=0.37 kl=3700 mm3=3.7e-06 cm3=0.0037 m3=3700 gal=14.0060236008 ukgal=16.820533 qt=3.5015059002 pt=1.7507529501 floz=0.1094220593812 bbl=588.2529912336 in3=0.0606321368 ft3=104.7723323904
weight/g: ug=3.7e-06 mg=0.0037 kg=3700 t=3700000 oz=104.8932355625 lb=1678.291769 st=23496.084766 ston=3356583.538 lton=3759373.56256 ct=0.74 gr=0.239755967
temperature/c: f=-15.72222222222 k=-269.45
speed/mps: kmh=1.027777777778 mph=1.654048 kn=1.903444444444 fps=1.12776 lightspeed=1109232094.6
time/s: ns=3.7e-09 us=3.7e-06 ms=0.0037 min=222 h=13320 day=319680 week=2237760
data/byte: bit=0.4625 kb=3700 mb=3700000 gb=3700000000 tb=3700000000000 pb=3.7e+15 kib=3788.8 mib=3879731.2 gib=3972844748.8 tib=4068193022771 kbit=462.5 mbit=462500 gbit=462500000
bitrate/bps: kbps=3700 mbps=3700000 gbps=3700000000 bs=29.6 kbs=29600 mbs=29600000 gbs=29600000000
energy/j: kj=3700 mj=3700000 cal=15.4808 kcal=15480.8 wh=13320 kwh=13320000 btu=3903.7072 ev=5.9280535458e-19
power/w: kw=3700 mw=3700000 ps=2721.345375 hp=2759.089524854 btuh=1.084363111111 kcalh=4.300222222222
pressure/pa: hpa=370 kpa=3700 mpa=3700000 mbar=370 bar=370000 atm=374902.5 mmhg=493.2928334355 torr=493.2927631579 psi=25510.60198472 kgcm2=362846.05 cmh2o=362.84605 inhg=12529.63796926
angle/deg: rad=211.9943841984 arcmin=0.06166666666667 arcsec=0.001027777777778 grad=3.33 turn=1332
fuel/kml: mpg=1.573031717492 ukmpg=1.309822902758`.split('\n');
  for (const line of lines) {
    const [head, body] = line.split(': '), [kind, base] = head.split('/');
    for (const item of body.split(' ')) { const [id, want] = item.split('='), a = unit(kind, id), b = unit(kind, base); near(convert(3.7, a, b), +want, `${kind} ${id}`); near(convert(+want, b, a), 3.7, `${kind} ${id} 換回來`); }
  }
});

test('台灣與日常單位', () => {
  for (const [n, a, b, want] of [[1, '坪', '平方公尺', 3.305785], [1, '甲', '公頃', 0.969917], [1, '甲', '坪', 2934], [1, '分地', '坪', 293.4], [1, '台尺', '公分', 30.30303], [1, '台斤', '公克', 600], [1, '兩', '公克', 37.5], [16, '兩', '台斤', 1], [10, '錢', '兩', 1], [1, '擔', '台斤', 100], [1, '市斤', '公克', 500], [1, '杯', '毫升', 240], [1, '碗', '毫升', 240], [1, '米杯', '毫升', 180], [1, '大匙', '小匙', 3], [1, '小匙', '毫升', 5], [1, '大匙', 'cc', 15], [1, '度水', '公升', 1000], [1, '度電', '千焦', 3600], [1, '才', '平方台尺', 1], [1, '馬力', '瓦', 735.49875], [1, '時辰', '小時', 2], [1, '刻鐘', '分鐘', 15]]) near(convert(n, a, b), want, `${n} ${a} → ${b}`, 1e-6);
  assert.equal(convert(3, 'km', 'mi'), 1.864113576712);
  assert.deepEqual([convert(100, '°C', '°F'), convert(-40, 'F', 'C'), convert(0, 'C', 'K'), convert(8, 'L/100km', 'km/L'), convert(12.5, 'km/L', 'L/100km')], [212, -40, 273.15, 12.5, 8]);
});

test('看懂一句話', () => {
  const r = (text, options) => { const a = parseUnit(text, options); return a && (a.error ? `錯誤：${a.error}` : a.text); };
  for (const [text, want] of [['3 公里換英里', '3 公里 = 1.86411 英里'], ['一坪是幾平方公尺', '1 坪 = 3.30579 平方公尺'], ['350F 是幾度C', '350 °F = 176.667 °C'], ['3km to mi', '3 公里 = 1.86411 英里'], ['100公分等於多少英吋？', '100 公分 = 39.3701 英吋'], ['多少公分是 1 英吋', '1 英吋 = 2.54 公分'], ['5 呎 8 吋是幾公分', '5 英呎 8 英吋 = 172.72 公分'], [`5'8" to cm`, '5 英呎 8 英吋 = 172.72 公分'], ['兩坪半是幾平方公尺', '2.5 坪 = 8.26446 平方公尺'], ['半斤八兩是幾公克', '0.5 台斤 8 台兩 = 600 公克'], ['1/2 杯是幾毫升', '0.5 杯 = 120 毫升'], ['攝氏 30 度是華氏幾度', '30 °C = 86 °F'], ['零下 10 度C 是華氏幾度', '-10 °C = 14 °F'], ['時速 100 公里是每秒幾公尺', '100 公里每小時 = 27.7778 公尺每秒'], ['1 小時 30 分是幾分鐘', '1 小時 30 分鐘 = 90 分鐘'], ['3萬公尺是幾公里', '30,000 公尺 = 30 公里'], ['30㎡是幾坪', '30 平方公尺 = 9.075 坪'], ['摄氏30度是华氏几度', '30 °C = 86 °F'], ['8 盎司是幾毫升', '8 液盎司 = 236.588 毫升'], ['8 盎司是幾公克', '8 盎司 = 226.796 公克'], ['一度電是幾焦耳', '1 度電 = 3,600,000 焦耳'], ['180 度是幾弧度', '180 度 = 3.14159 弧度']]) assert.equal(r(text), want, text);
  assert.deepEqual(['跑步 3 公里', '買 3 公斤米', '3 點開會', 'meeting 3 點', '今天', '', '100', '一斤多少錢'].map((t) => parseUnit(t)), Array(8).fill(null)); // 不是在問換算
  const bare = parseUnit('3 公里');
  assert.deepEqual([bare.to, bare.result, bare.others.some((o) => o.unit.id === 'mi' && o.text === '1.86411 英里')], [null, null, true]);
  assert.match(parseUnit('10 才是幾立方公尺').text, /立方公尺/);
  assert.match(parseUnit('一碗是幾 cc').note, /碗大小不一定/);
});

test('不能換的說明原因', () => {
  for (const [args, pattern] of [[[3, '公里', '公斤'], /公里是長度.*公斤是重量/], [[1, '公升', '公斤'], /水的話/], [[1, '什麼東西', '公尺'], /不認得單位「什麼東西」/], [[-300, '°C', '°F'], /絕對零度/], [['abc', 'm', 'km'], /不是數字/], [[0, 'L/100km', 'km/L'], /大於 0/]]) assert.throws(() => convert(...args), (e) => e instanceof UnitError && pattern.test(e.message), String(args));
  assert.match(parseUnit('3 公里換公斤').error, /不能互相換算/);
  assert.match(parseUnit('-300 度C 是幾度F').error, /絕對零度/);
});

test('貨幣：不內建匯率，要使用者自己填', () => {
  assert.equal(convertCurrency(100, 32.1), 3210);
  assert.equal(convertCurrency('0.1', '0.2'), 0.02);
  for (const rate of [0, -1, '', null, 'x', Infinity]) assert.throws(() => convertCurrency(1, rate), /請先填匯率/);
  assert.throws(() => convertCurrency('一百', 1), /金額不是數字/);
  const ask = parseUnit('100 美金換台幣');
  assert.deepEqual([ask.needsRate, ask.result, /沒有內建/.test(ask.error)], [true, null, true]);
  assert.equal(parseUnit('100 美金換台幣', { rates: { USD: 32.1 } }).text, '100 美金 = 3,210 台幣');
  assert.equal(parseUnit('NT$1,000 換日圓', { rates: { JPY: 0.2 } }).result, 5000);
  near(parseUnit('100 美金是多少歐元', { rates: { USD: 32, EUR: 35 } }).result, 91.42857142857, '美金換歐元');
  assert.ok(CURRENCIES.every((c) => /^[A-Z]{3}$/.test(c.code) && c.name));
});

test('單位表：編號不重複、每一個名稱都找得回自己、給選單用的資料齊全', () => {
  assert.equal(new Set(UNITS.map((u) => `${u.kind}/${u.id}`)).size, UNITS.length);
  for (const u of UNITS) { assert.equal(findUnit(u.name, u.kind)?.id, u.id, u.name); assert.equal(findUnit(u.symbol, u.kind)?.id, u.id, `${u.name} 的符號 ${u.symbol}`); assert.ok(convert(1, u, UNITS.find((x) => x.kind === u.kind)) > 0 || u.kind === 'temperature'); }
  for (const k of UNIT_KINDS) assert.ok(k.common.every((id) => k.units.some((u) => u.id === id)), k.name);
  assert.deepEqual([findUnit('KM').id, findUnit(' 公里 ').id, findUnit('kilometers').id, findUnit('℃').id, findUnit('MB').id, findUnit('Mb').id, findUnit('沒這個')], ['km', 'km', 'km', 'c', 'mb', 'mbit', null]);
});

test('給人看的數字', () => {
  for (const [n, want] of [[0, '0'], [1234.5678, '1,234.57'], [0.000123456789, '0.000123457'], [12, '12'], [-1500000, '-1,500,000'], [1e-9, '1×10^-9'], [1.23456789e20, '1.23457×10^20'], [0.1 + 0.2, '0.3']]) assert.equal(formatAmount(n), want);
});
