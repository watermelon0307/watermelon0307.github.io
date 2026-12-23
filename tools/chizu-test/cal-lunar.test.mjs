// 農曆、節氣、節日的對照。獨立資料：JPL DE423 星曆算出的每一次朔與節氣（只留日期）、Node 內建 Intl 的農曆、公開的歷年春節與閏月。
//
// Intl（ICU）逐日對照 1900–2100 的結論：ICU 用近似公式算朔望，下面 ICU_WRONG 這 12 處和實際天象不同，其他每一天都一樣。
// 每一筆都用 JPL 的朔與中氣查過，錯的是 ICU；例如 2027 年正月的朔是 2 月 6 日 23:56（UTC+8），春節是 2 月 6 日，ICU 給 2 月 7 日。
// 另有三個月（1914 十月、1916 正月、1920 十月）照天文算會差一天，但當年頒行的曆書用北京地方時，大家手上的日曆是這個日期，所以以曆書為準。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../../chizu/cal/lunar.mjs';
import { dayNum, dayStr, addDays, weekday } from '../../chizu/cal/day.mjs';

// JPL DE423：1900–2100 每年 24 個節氣是幾號（36 進位，一年 24 個字）
const TERM_DAYS =
  '6k4j6l5k6l6m7n8n8n9o8n7m6l4j6l5l6m6m8n8o8o9o8n8m6l5j6l6l6m7m8o8o8o9o8n8n6l5k7m6l7m7m8o9o9o9o8n8n7l5k6l5k6l6m7n8n8n9o8n7m6l4j6l5l6m6m8n8o8o9o8n8m6l5j6l' +
  '6l6m6m8o8o8o9o8n8n6l5k7m6l7m7m8o9o9o9o8n8n7l5k6l5k6l6m7n8n8n9o8n7m6l4j6l5l6m6m8n8o8o9o8n8m6l5j6l6l6m6m8o8o8o9o8n8n6l5k7m6l7m7m8o9o9o9o8n8n7l5k6l5k6l6m' +
  '7n8n8n9o8m7m6k4j6l5l6m6m8n8o8n9o8n8m6l4j6l5l6m6m8o8o8o9o8n8n6l5k6m6l6m7m8o8o9o9o8n8n6l5k6l5k6l6m7n8n8n8o8m7m6k4j6l5l6l6m8n8o8n9o8n8m6l4j6l5l6m6m8o8o8o' +
  '9o8n8m6l5k6m6l6m7m8o8o9o9o8n8n6l5k6l5k6l6m7n8n8n8o8m7m6k4j6l5k6l6m8n8o8n9o8n7m6l4j6l5l6m6m8o8o8o9o8n8m6l5j6l6l6m7m8o8o9o9o8n8n6l5k6l5k6l6m7n8n8n8o8m7m' +
  '6k4j6l5k6l6m8n8o8n9o8n7m6l4j6l5l6m6m8n8o8o9o8n8m6l5j6l6l6m7m8o8o9o9o8n8n6l5k6l5k6l6m7n8n8n8n7m7m6k4j6l5k6l6m7n8n8n9o8n7m6l4j6l5l6m6m8n8o8o9o8n8m6l5j6l' +
  '6l6m7m8o8o8o9o8n8n6l5k6l5k6l6l7n8n8n8n7m7m6k4j6l5k6l6m7n8n8n9o8n7m6l4j6l5l6m6m8n8o8o9o8n8m6l5j6l6l6m6m8o8o8o9o8n8n6l5k6l5k6l6l7n8n8n8n7m7m6k4j6l5k6l6m' +
  '7n8n8n9o8n7m6l4j6l5l6m6m8n8o8o9o8n8m6l5j6l6l6m6m8o8o8o9o8n8n6l5k6l5k6l6l7n8n8n8n7m7m6k4j6l5k6l6m7n8n8n9o8n7m6l4j6l5l6m6m8n8o8o9o8n8m6l5j6l6l6m6m8o8o8o' +
  '9o8n8n6l5k6l5k5l6l7n8n8n8n7m7m6k4j6l5k6l6m7n8n8n8o8m7m6k4j6l5l6m6m8n8o8n9o8n8m6l4j6l5l6m6m8o8o8o9o8n8n6l5k5l5k5l6l7n7n8n8n7m7m5k4j6l5k6l6m7n8n8n8o8m7m' +
  '6k4j6l5k6l6m8n8o8n9o8n8m6l4j6l5l6m6m8o8o8o9o8n8n6l5k5l5k5l6l7n7n8n8n7m7m5k4j6l5k6l6m7n8n8n8o8m7m6k4j6l5k6l6m8n8o8n9o8n7m6l4j6l5l6m6m8n8o8o9o8n8m6l5k5k' +
  '5k5l6l7n7n8n8n7m7m5k4j6l5k6l6m7n8n8n8o8m7m6k4j6l5k6l6m7n8n8n9o8n7m6l4j6l5l6m6m8n8o8o9o8n8m6l5j5k5k5l6l7n7n7n8n7m7m5k4j6l5k6l6l7n8n8n8n7m7m6k4j6l5k6l6m' +
  '7n8n8n9o8n7m6l4j6l5l6m6m8n8o8o9o8n8m6l5j5k5k5l6l7n7n7n8n7m7m5k4j6l5k6l6l7n8n8n8n7m7m6k4j6l5k6l6m7n8n8n9o8n7m6l4j6l5l6m6m8n8o8o9o8n8m6l5j5k5k5l5l7n7n7n' +
  '8n7m7m5k4j6l5k6l6l7n8n8n8n7m7m6k4j6l5k6l6m7n8n8n9o8n7m6l4j6l5l6m6m8n8o8o9o8n8m6l5j5k5k5l5l7n7n7n8n7m7m5k4j6l5k5l6l7n8n8n8n7m7m6k4j6l5k6l6m7n8n8n9o8n7m' +
  '6l4j6l5l6m6m8n8o8n9o8n8m6l5j5k4k5l5l7n7n7n8n7m7m5k4j6l5k5l6l7n7n8n8n7m7m6k4j6l5k6l6m7n8n8n8o8n7m6k4j6l5l6l6m8n8o8n9o8n8m6l5j5k4k5l5l7n7n7n8n7m7m5k4j6l' +
  '5k5l6l7n7n8n8n7m7m6k4j6l5k6l6m7n8n8n8o8m7m6k4j6l5k6l6m8n8o8n9o8n8m6l4j5k4k5l5l7m7n7n8n7m7m5k4j5l5k5l6l7n7n8n8n7m7m5k4j6l5k6l6m7n8n8n8o8m7m6k4j6l5k6l6m' +
  '7n8o8n9o8n7m6l4j5k4k5l5l7m7n7n8n7m7l5k4j5k5k5l6l7n7n7n8n7m7m5k4j6l5k6l6l7n8n8n8o8m7m6k4j6l5k6l6m7n8n8n9o8n7m6l4j5k4k5l5l7m7n7n8n7m7l5k4i5k5k5l6l7n7n7n' +
  '8n7m7m5k4j6l5k6l6l7n8n8n8n7m7m6k4j6l5k6l6m7n8n8n9o8n7m6l4j5k4k5l5l7m7n7n8n7m7l5k4i5k5k5l5l7n7n7n8n7m7m5k4j6l5k6l6l7n8n8n8n7m7m6k4j6l5k6l6m7n8n8n9o8n7m' +
  '6l4j5k4k5l5l7m7n7n8n7m7l5k4i5k5k5l5l7n7n7n8n7m7m5k4j6l5k6l6l7n8n8n8n7m7m6k4j6l5k6l6m7n8n8n9o8n7m6l4j5k4k5l5l7m7n7n8n7m7l5k4i5k5k5l5l7n7n7n8n7m7m5k4j6l' +
  '5k5l6l7n7n8n8n7m7m6k4j6l5k6l6m7n8n8n9o8n7m6l4j5k4k5l5l7m7n7m8n7m7l5k4i5k4k5l5l7n7n7n8n7m7m5k4j6l5k5l6l7n7n8n8n7m7m6k4j6l5k6l6m7n8n8n8o8n7m6l4j5k4k5k5l' +
  '7m7n7m8n7m7l5k4i5k4k5l5l7m7n7n8n7m7m5k4j6l5k5l6l7n7n8n8n7m7m6k4j6l5k6l6m7n8n8n8o8m7m6k4j5k4j5k5l7m7n7m8n7m7l5k3i5k4k5l5l7m7n7n8n7m7m5k4j5l5k5l6l7n7n8n' +
  '8n7m7m5k4j6l5k6l6l7n8n8n8o8m7m6k4j5k4j5k5l6m7m7m8n7m7l5k3i5k4k5l5l7m7n7n8n7m7l5k4j5k5k5l6l7n7n7n8n7m7m5k4j6l5k6l6l7n8n8n8o8m7m6k4j5k4j5k5l6m7m7m8n7m6l' +
  '5k3i5k4k5l5l7m7n7n8n7m7l5k4i5k5k5l5l7n7n7n8n7m7m5k4j6l5k6l6l7n8n8n8n7m7m6k4j5k4j5k5l6m7m7m8n7m6l5k3i5k4k5l5l7m7n7n8n7m7l5k4i5k5k5l5l7n7n7n8n7m7m5k4j6l' +
  '5k6l6l7n8n8n8n7m7m6k4j5k4j5k5l6m7m7m8n7m6l5k3i5k4k5l5l7m7n7n8n7m7l5k4i5k5k5l5l7n7n7n8n7m7m5k4j6l5k5l6l7n7n8n8n7m7m6k4j5k4j5k5l6m7m7m8n7m6l5k3i5k4k5l5l' +
  '7m7n7n8n7m7l5k4i5k5k5l5l7n7n7n8n7m7m5k4j6l5k5l6l7n7n8n8n7m7m6k4j5k4j5k5l6m7m7m8n7m6l5k3i5k4k5k5l7m7n7m8n7m7l5k4i5k4k5l5l7n7n7n8n7m7m5k4j6l5k5l6l7n7n8n' +
  '8n7m7m6k4j5k4j5k5l6m7m7m7n7m6l5k3i5k4j5k5l7m7n7m8n7m7l5k4i5k4k5l5l7m7n7n8n7m7m5k4j6l5k5l6l7n7n8n8n7m7m6k4j5k4j5k5k6m7m7m7n7l6l5j3i5k4j5k5l6m7m7m8n7m7l' +
  '5k3i5k4k5l5l7m7n7n8n7m7m5k4j5k5k5l6l7n7n7n8n7m7m5k4j5k4j5k5k6m7m7m7n7l6l5j3i5k4j5k5l6m7m7m8n7m7l5k3i5k4k5l5l7m7n7n8n7m7m5k4j5k5k5l5l7n7n7n8n7m7m5k4j5k' +
  '4j5k5k6m7m7m7n7l6l5j3i5k4j5k5l6m7m7m8n7m6l5k3i5k4k5l5l7m7n7n8n7m7l5k4j5k5k5l5l7n7n7n8n7m7m5k4j5k4j5k5k6m7m7m7m6l6l5j3i5k4j5k5l6m7m7m8n7m6l5k3i5k4k5l5l' +
  '7m7n7n8n7m7l5k4i5k5k5l5l7n7n7n8n7m7m5k4j5k4j5k5k6m7m7m7m6l6l5j3i5k4j5k5l6m7m7m8n7m6l5k3i5k4k5l5l7m7n7n8n7m7l5k4i5k5k5l5l7n7n7n8n7m7m5k4j5k4j4k5k6m6m7m' +
  '7m6l6l5j3i5k4j5k5l6m7m7m8n7m6l5k3i5k4k5k5l7m7n7m8n7m7l5k4i5k5k5l5l7n7n7n8n7m7m5k4j5k4j4k5k6m6m7m7m6l6l5j3i5k4j5k5l6m7m7m7n7m6l5k3i5k4k5k5l7m7n7m8n7m7l' +
  '5k4i5k4k5l5l7m7n7n8n7m7m5k4j5k4j4k5k6m6m7m7m6l6l5j3i5k4j5k5l6m7m7m7n7m6l5k3i5k4j5k5l6m7n7m8n7m7l5k4i5k4k5l5l7m7n7n8n7m7m5k4j5k4j4k5k6m6m7m7m6l6l5j3i5k' +
  '4j5k5k6m7m7m7n7l6l5k3i5k4j5k5l6m7m7m8n7m7l5k3i5k4k5l5l7m7n7n8n7m7m5k4j4k4j4k5k6m6m6m7m6l6l4j3i5k4j5k5k6m7m7m7n7l6l5j3i5k4j5k5l6m7m7m8n7m7l5k3i5k4k5l5l' +
  '7m7n7n8n7m7m5k4j4j4j4k4k6m6m6m7m6l6l4j3i5k4j5k5k6m7m7m7n7l6l5j3i5k4j5k5l6m7m7m8n7m6l5k3i5k4k5l5l7m7n7n8n7m7l5k4j4j4j4k4k6m6m6m7m6l6l4j3i5k4j5k5k6m7m7m' +
  '7m6l6l5j3i5k4j5k5l6m7m7m8n7m6l5k3i5k4k5l5l7m7n7n8n7m7l5k4i4j4j4k4k6m6m6m7m6l6l4j3i5k4j5k5k6m6m7m7m6l6l5j3i5k4j5k5l6m7m7m8n7m6l5k3i5k4k5l5l7m7n7n8n7m7l' +
  '5k4i5k5k5l5l7n7n7n8n7m7m';
// JPL DE423：從 1900-01-01 起每個朔望月幾天（1＝30 天、0＝29 天，四個一組寫成十六進位）
const MOONS = { first: '1900-01-01', count: 2488, bits:
  'a5b52ba95d49ba4db2ad5556a9ad4aea57526e9374975536aaad52da95b49ba4dd25d92da95b52b6a56d2ae92f49764b6a5752b6a56b4ada4dd25d92dc95d4ada55aaab5556c9764b72575' +
  '2b6956cab5555aa6d52da95d4aea55d2ad555aaab54b6a5752ba93749b6556aaad52da95d4ada4dd26e92ea96d52daa5b52b6937497a4bb25b52b6a56d2ada55d25e92ec96d4aea56b2ad6' +
  '55b49b64bb25b52ba95b4ab5556aaad92ec96e4aea56d2ad555aaab54baa5b52ba95d49ba55aaab5536a96d4aea4ed26e936a9ad535aa5b52ba95b49ba4bd25d52daa5ad2b6a56d26e92f4' +
  '9754b6a56d2ada55b49ba4bd25d92da95d4ad6556caae92ec9764b6a5752b6956aaad54daa5d52da95d4ada55aaab5556a9754b6a57527693729b5556aa6d52da95d49da2dd26d52daa6b5' +
  '2b6a57527693745764baa4' };
// JPL DE423 的節氣時刻（UTC+8，月日時分，捨去秒）
const TERM_MINUTES = {
  1950: '01060538 01202259 02041720 02191317 03061135 03211235 04051644 04202359 05061024 05212327 06061450 06220735 07080113 07231829 08081055 08240123 09081333 09232243 10090451 10240744 11080743 11230502 12080021 12221813',
  1984: '01061140 01210505 02042318 02191916 03051724 03201824 04042222 04200538 05051550 05210457 06052008 06211302 07070629 07222358 08071617 08230700 09071909 09230432 10081042 10231345 11071345 11221110 12070628 12220022',
  2000: '01060900 01210223 02042040 02191633 03051442 03201535 04041931 04200239 05051250 05210149 06051658 06210947 07070313 07222042 08071302 08230348 09071559 09230127 10080738 10231047 11071048 11220819 12070337 12212137',
  2012: '01060643 01210009 02041822 02191417 03051221 03201314 04041705 04200012 05051019 05202315 06051425 06210708 07070040 07221800 08071030 08230106 09071329 09222248 10080511 10230813 11070825 11220550 12070118 12211911',
  2024: '01060449 01202207 02041627 02191213 03051022 03201106 04041502 04192159 05050810 05202059 06051209 06210450 07062220 07221544 08070809 08222255 09071111 09222043 10080259 10230614 11070620 11220356 12062317 12211720',
  2025: '01051032 01200400 02032210 02181806 03051607 03201701 04042048 04200356 05051357 05210254 06051756 06211042 07070404 07222129 08071351 08230433 09071651 09230219 10080841 10231150 11071204 11220935 12070504 12212303',
  2026: '01051623 01200944 02040402 02182351 03052158 03202245 04050239 04200939 05051948 05210836 06052348 06211624 07070956 07230313 08071942 08231018 09072241 09230805 10081429 10231737 11071752 11221523 12071052 12220450',
  2027: '01052209 01201529 02040946 02190533 03060339 03210424 04050817 04201517 05060125 05211418 06060525 06212210 07071537 07230904 08080126 08231614 09080428 09231401 10082017 10232332 11072338 11222116 12071637 12221042'
};

const range = (from, to) => { const out = []; for (let n = dayNum(from); n <= dayNum(to); n++) out.push(dayStr(n)); return out; };

test('節氣：1900–2100 全部 4824 個的日期和 JPL 星曆一致', () => {
  let i = 0;
  for (let y = 1900; y <= 2100; y++) {
    const list = L.solarTerms(y);
    assert.equal(list.length, 24);
    for (const [k, t] of list.entries()) {
      assert.equal(t.name, L.SOLAR_TERMS[k]);
      assert.equal(+t.date.slice(8), parseInt(TERM_DAYS[i++], 36), `${y} ${t.name}`);
      assert.equal(L.solarTerm(t.date), t.name);
    }
  }
});

test('節氣時刻：和 JPL 差不到兩分鐘', () => {
  for (const [y, text] of Object.entries(TERM_MINUTES)) for (const [i, s] of text.split(' ').entries()) {
    const t = L.solarTerms(+y)[i], min = (hhmm) => +hhmm.slice(0, 2) * 60 + +hhmm.slice(-2);
    assert.equal(t.date.slice(5).replace('-', ''), s.slice(0, 4));
    assert.ok(Math.abs(min(t.time) - min(s.slice(4))) <= 1, `${y} ${t.name} ${t.time} ${s}`);
  }
});

test('每個月的初一都是 JPL 的朔日；閏月裡沒有中氣', () => {
  const bits = [...MOONS.bits].flatMap((c) => [8, 4, 2, 1].map((b) => (parseInt(c, 16) & b ? 30 : 29))), moons = new Set([MOONS.first]);
  let day = MOONS.first;
  for (let i = 1; i < MOONS.count; i++) moons.add((day = addDays(day, bits[i - 1])));
  const odd = [], middle = new Set(range('1900-01-01', '2100-12-31').filter((d) => { const t = L.solarTerm(d); return t && L.SOLAR_TERMS.indexOf(t) % 2 === 1; }));
  for (let y = 1900; y <= 2100; y++) {
    const { months, leapMonth } = L.lunarYear(y);
    assert.equal(months.length, leapMonth ? 13 : 12);
    for (const m of months) {
      if (!moons.has(m.start)) odd.push(m.start);
      if (m.leap) assert.equal(range(m.start, addDays(m.start, m.days - 1)).some((d) => middle.has(d)), false, `${y} ${m.name}`);
    }
  }
  assert.deepEqual(odd, ['1914-11-17', '1916-02-03', '1920-11-10'], '只有這三個月以當年頒行的曆書為準');
});

// ICU 初一差一天的月份：[農曆年, 月, 我們的初一, ICU 的初一]；下面三段是閏月放錯位置（例如 1987 年是閏六月，ICU 說閏七月），兩個月的名稱都不同
const ICU_WRONG = [[1954, 1, '1954-02-03', '1954-02-04'], [1955, 2, '1955-02-22', '1955-02-23'], [1998, 12, '1999-01-17', '1999-01-18'], [2012, 7, '2012-08-17', '2012-08-18'], [2018, 10, '2018-11-08', '2018-11-07'],
  [2027, 1, '2027-02-06', '2027-02-07'], [2030, 1, '2030-02-03', '2030-02-02'], [2070, 2, '2070-03-12', '2070-03-13'], [2097, 7, '2097-08-08', '2097-08-07']];
const ICU_WRONG_LEAP = [['1917-03-23', '1917-05-20'], ['1922-06-25', '1922-08-22'], ['1987-07-26', '1987-09-22']];

test('Intl 農曆逐日對照 1900–2100：只有查證過的那 12 處不同', () => {
  const icu = new Intl.DateTimeFormat('zh-TW-u-ca-chinese', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' }), NAMES = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];
  if (icu.resolvedOptions().calendar !== 'chinese') return;
  const allowed = new Set([...ICU_WRONG.flatMap(([, , a, b]) => { const [from] = [a, b].sort(); return range(from, addDays(from, 29)); }), ...ICU_WRONG_LEAP.flatMap(([a, b]) => range(a, b))]), wrong = [];
  let compared = 0;
  for (let n = dayNum('1900-01-01'); n <= dayNum('2100-12-31'); n++) {
    const p = {};
    for (const { type, value } of icu.formatToParts(n * 86400000)) p[type] = value;
    const l = L.toLunar(dayStr(n)), name = p.month.replace('冬月', '十一月').replace('臘月', '十二月'), month = NAMES.indexOf(name.replace('閏', '')) + 1;
    compared++;
    if (+p.relatedYear !== l.year || month !== l.month || +p.day !== l.day || name.startsWith('閏') !== l.leap) wrong.push(dayStr(n));
  }
  assert.equal(compared, 73414);
  assert.deepEqual(wrong.filter((d) => !allowed.has(d)), []);
  // 初一差一天，那個月 30 天的日名都會跟著差；三段閏月各 59 天。新版 ICU 若修正，不同的只會變少
  assert.equal(allowed.size, 9 * 30 + 3 * 59);
});

test('公開的歷年春節與閏月', () => {
  const spring = '2000-02-05 2001-01-24 2002-02-12 2003-02-01 2004-01-22 2005-02-09 2006-01-29 2007-02-18 2008-02-07 2009-01-26 2010-02-14 2011-02-03 2012-01-23 2013-02-10 2014-01-31 2015-02-19 2016-02-08 2017-01-28 2018-02-16 2019-02-05 2020-01-25 2021-02-12 2022-02-01 2023-01-22 2024-02-10 2025-01-29 2026-02-17 2027-02-06 2028-01-26 2029-02-13 2030-02-03 2031-01-23 2032-02-11 2033-01-31 2034-02-19 2035-02-08'.split(' ');
  for (const d of spring) { assert.equal(L.festivalDate('春節', +d.slice(0, 4)), d); assert.deepEqual(L.festivals(d)[0], '春節'); assert.equal(L.festivals(addDays(d, -1))[0], '除夕'); }
  const leap = { 2001: 4, 2004: 2, 2006: 7, 2009: 5, 2012: 4, 2014: 9, 2017: 6, 2020: 4, 2023: 2, 2025: 6, 2028: 5, 2031: 3, 2033: 11, 2036: 6, 2039: 5, 2042: 2, 2044: 7, 2047: 5, 2050: 3 };
  for (let y = 2000; y <= 2050; y++) assert.equal(L.lunarYear(y).leapMonth, leap[y] ?? 0, `${y} 年的閏月`);
});

test('toLunar：欄位與名稱', () => {
  assert.deepEqual(L.toLunar('2026-12-24'), { year: 2026, month: 11, day: 16, leap: false, monthName: '冬月', dayName: '十六', ganzhi: '丙午', zodiac: '馬', monthDays: 30 });
  const name = (d) => L.lunarText(d);
  assert.equal(name('2027-02-06'), '正月初一');
  assert.equal(name('2027-02-05'), '臘月廿九');
  assert.equal(name('2025-07-25'), '閏六月初一');
  assert.equal(L.lunarText('2025-07-25', { year: true }), '乙巳年閏六月初一');
  assert.deepEqual([1, 9, 10, 11, 15, 19, 20, 21, 23, 29, 30].map(L.lunarDayName), ['初一', '初九', '初十', '十一', '十五', '十九', '二十', '廿一', '廿三', '廿九', '三十']);
  assert.deepEqual([1, 2, 10, 11, 12].map((m) => L.lunarMonthName(m)), ['正月', '二月', '十月', '冬月', '臘月']);
  // 生肖與干支換在春節，不是元旦
  assert.deepEqual([L.toLunar('2024-02-09'), L.toLunar('2024-02-10')].map((l) => l.ganzhi + l.zodiac), ['癸卯兔', '甲辰龍']);
});

test('fromLunar：和 toLunar 互為反函式，沒有的日子回 null', () => {
  for (const d of range('1900-01-01', '2100-12-31')) assert.equal(L.fromLunar(L.toLunar(d)), d);
  assert.equal(L.fromLunar({ year: 2026, month: 8, day: 15 }), '2026-09-25');
  assert.equal(L.fromLunar({ year: 2025, month: 6, day: 1, leap: true }), '2025-07-25');
  assert.equal(L.fromLunar({ year: 2026, month: 6, day: 1, leap: true }), null, '2026 沒有閏六月');
  assert.equal(L.fromLunar({ year: 2026, month: 12, day: 30 }), null, '2026 臘月只有 29 天');
  assert.equal(L.fromLunar({ year: 2300, month: 1, day: 1 }), null);
  assert.equal(L.fromLunar(), null);
});

test('範圍外與壞掉的日期不會出錯', () => {
  for (const d of ['1899-02-09', '2101-01-29', '2026-02-30', '不是日期', '', null, undefined, 20261224]) {
    assert.equal(L.toLunar(d), null, String(d));
    assert.equal(L.lunarText(d), '');
  }
  assert.equal(L.solarTerm('不是日期'), null);
  assert.deepEqual(L.festivals('2026-02-30'), []);
  assert.deepEqual(L.solarTerms(2101), []);
  assert.equal(L.festivalDate('沒這個節', 2026), null);
});

test('台灣常見節日', () => {
  const on = { '2026-01-01': '元旦', '2026-02-14': '情人節', '2026-02-16': '除夕', '2026-02-17': '春節', '2026-02-28': '和平紀念日', '2026-03-03': '元宵節', '2026-04-04': '兒童節', '2026-04-05': '清明節', '2026-05-01': '勞動節', '2026-05-10': '母親節', '2026-06-19': '端午節',
    '2026-08-08': '父親節', '2026-08-19': '七夕', '2026-08-27': '中元節', '2026-09-25': '中秋節', '2026-09-28': '教師節', '2026-10-10': '國慶日', '2026-10-18': '重陽節', '2026-10-31': '萬聖節', '2026-12-22': '冬至', '2026-12-24': '平安夜', '2026-12-25': '聖誕節', '2026-12-31': '跨年夜', '2027-02-05': '除夕' };
  for (const [d, name] of Object.entries(on)) { assert.ok(L.festivals(d).includes(name), `${d} 應該有${name}，現在是 ${L.festivals(d)}`); if (d < '2027') assert.equal(L.festivalDate(name, 2026), d); }
  assert.deepEqual(L.festivals('2026-07-07'), []);
  // 清明不一定是 4 月 5 日
  assert.deepEqual([2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027].map((y) => L.festivalDate('清明節', y).slice(8)), ['04', '04', '05', '05', '04', '04', '05', '05']);
  assert.deepEqual([2023, 2024, 2025, 2026, 2027, 2028].map((y) => L.festivalDate('母親節', y)), ['2023-05-14', '2024-05-12', '2025-05-11', '2026-05-10', '2027-05-09', '2028-05-14']);
  assert.deepEqual([2023, 2024, 2025, 2026, 2027].map((y) => L.festivalDate('中秋節', y)), ['2023-09-29', '2024-09-17', '2025-10-06', '2026-09-25', '2027-09-15']);
  assert.deepEqual([2023, 2024, 2025, 2026, 2027].map((y) => L.festivalDate('端午節', y)), ['2023-06-22', '2024-06-10', '2025-05-31', '2026-06-19', '2027-06-09']);
  // 清明和兒童節同一天時兩個都要有，清明在前
  assert.deepEqual(L.festivals('2025-04-04'), ['清明節', '兒童節']);
});

test('節日的別名、簡體、英文都查得到；下一次', () => {
  for (const [alias, name] of [['中秋', '中秋節'], ['耶誕', '聖誕節'], ['圣诞节', '聖誕節'], ['Christmas', '聖誕節'], ['228', '和平紀念日'], ['過年', '春節'], ['端午', '端午節'], ['媽媽節', '母親節'], ["Mother's Day", '母親節'], ['双十', null], ['雙十節', '國慶日'], ['冬至', '冬至']]) assert.equal(L.festivalName(alias), name, alias);
  assert.equal(L.nextFestival('中秋', '2026-09-25'), '2026-09-25');
  assert.equal(L.nextFestival('中秋', '2026-09-26'), '2027-09-15');
  assert.equal(L.nextFestival('除夕', '2026-12-23'), '2027-02-05');
  assert.equal(L.nextFestival('復活節', '2026-12-23'), '2027-03-28');
  // 一個西曆年可能有兩次臘八、也可能一次都沒有
  assert.equal(L.festivalDate('臘八', 2025), '2025-01-07');
  assert.deepEqual([2025, 2026].map((y) => range(`${y}-01-01`, `${y}-12-31`).filter((d) => L.festivals(d).includes('臘八')).length), [1, 1]);
});

test('黃曆四柱：立春換年柱、節換月柱', () => {
  assert.deepEqual(L.pillars('2024-02-03'), { year: '癸卯', month: '乙丑', day: '丁酉' });
  assert.deepEqual(L.pillars('2024-02-04'), { year: '甲辰', month: '丙寅', day: '戊戌' });
  assert.equal(L.pillars('2000-01-01').day, '戊午');
});

test('全部日期的農曆與節日在半秒內算完', () => {
  const from = process.cpuUsage(); // 量處理器時間而不是時鐘，機器忙的時候才不會誤判
  for (const d of range('2026-01-01', '2035-12-31')) { L.toLunar(d); L.festivals(d); L.solarTerm(d); }
  assert.ok(process.cpuUsage(from).user / 1000 < 500);
  assert.equal(weekday(L.festivalDate('母親節', 2026)), 7);
});
