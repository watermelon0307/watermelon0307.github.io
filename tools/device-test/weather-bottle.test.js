/* 天氣瓶（os/weather-bottle/wb-core.js）的測試——不用瀏覽器、不碰網路：
   天氣代碼＋時間 → 14 種狀態（含日出／日落的時段、雨後放晴）、離線時只用存下來的資料（絕不自己生一種天氣）、
   月相、預覽一定會回到即時、快取與更新頻率、城市座標只留兩位小數、兌換外觀只扣一次。
   Open-Meteo 的回應全部是這裡自己造的假資料（fixture），fetch 是假的。 */
'use strict';
const path = require('path');
const C = require(path.join(__dirname, '../../os/weather-bottle/wb-core.js'));
const SH = require(path.join(__dirname, '../../os/weather-bottle/wb-shapes.js'));

const MIN = 6e4, HOUR = 36e5;
// 一個固定的「現在」：當地正午（日出 06:00、日落 18:00）
const NOON = Date.UTC(2026, 5, 10, 4, 0, 0), SR = NOON - 6 * HOUR, SS = NOON + 6 * HOUR;
const snap = (o, t) => Object.assign({ code: 0, precip: 0, wind: 8, gust: 14, cloud: 10, isDay: null, temp: 22, dust: null, sunrise: SR, sunset: SS, recent: [] }, o);
const st = (o, now) => C.deriveState(snap(o), now == null ? NOON : now).id;

function memStore() { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; }, _m: m }; }
// 造一份 Open-Meteo 的回應（timeformat=unixtime）
function fixture(now, o) {
  o = Object.assign({ code: 2, temp: 21, precip: 0, wind: 10, cloud: 50, isDay: 1 }, o || {});
  const h0 = Math.floor(now / HOUR) * 3600, H = { time: [], temperature_2m: [], precipitation_probability: [], precipitation: [], weather_code: [], is_day: [] };
  for (let i = -24; i < 72; i++) { H.time.push(h0 + i * 3600); H.temperature_2m.push(o.temp + (i > 0 ? 1 : 0)); H.precipitation_probability.push(30); H.precipitation.push(i <= 0 && i > -2 ? (o.recent || 0) : 0); H.weather_code.push(i >= 4 ? 61 : o.code); H.is_day.push(1); }
  const D = { time: [], weather_code: [], temperature_2m_max: [], temperature_2m_min: [], precipitation_probability_max: [], sunrise: [], sunset: [] };
  for (let i = -1; i < 7; i++) { D.time.push(Math.floor(SR / 1000) - 6 * 3600 + i * 86400); D.weather_code.push(o.code); D.temperature_2m_max.push(o.temp + 4); D.temperature_2m_min.push(o.temp - 4); D.precipitation_probability_max.push(40); D.sunrise.push(Math.floor(SR / 1000) + i * 86400); D.sunset.push(Math.floor(SS / 1000) + i * 86400); }
  return { utc_offset_seconds: 28800, timezone: 'Asia/Taipei', current: { time: Math.floor(now / 1000), temperature_2m: o.temp, apparent_temperature: o.temp + 1, relative_humidity_2m: 60, weather_code: o.code, precipitation: o.precip, wind_speed_10m: o.wind, wind_gusts_10m: o.wind + 8, is_day: o.isDay, cloud_cover: o.cloud }, hourly: H, daily: D };
}
// 假的環境：時間自己撥、fetch 自己決定回什麼
function world(start) {
  const w = { now: start, online: true, calls: [], reply: null, ls: memStore() };
  w.store = C.makeStore(w.ls);
  w.wx = C.makeWeather({
    now: () => w.now, store: w.store, online: () => w.online,
    fetch: (url) => { w.calls.push(url); const r = w.reply ? w.reply(url) : null; if (r instanceof Error) return Promise.reject(r); const body = r || { error: true, reason: 'no fixture' }; return Promise.resolve({ ok: !body.error && !body.__status, status: body.__status || (body.error ? 400 : 200), json: () => Promise.resolve(body) }); }
  });
  return w;
}
const TPE = { name: '台北', lat: 25.0478, lon: 121.5319 };
const forecastCalls = (w) => w.calls.filter((u) => /api\.open-meteo\.com\/v1\/forecast/.test(u)).length;
const tick = () => new Promise((r) => setTimeout(r, 0));

module.exports = async function (t) {
  t.section('天氣代碼 → 狀態');
  t.eq(C.STATES.length, 14, '一共 14 種狀態');
  t.eq(st({ code: 95 }), 'storm', '95 雷雨');
  t.eq(st({ code: 99 }), 'storm', '99 雷雨夾冰雹');
  t.eq(st({ code: 71 }), 'snow', '71 小雪');
  t.eq(st({ code: 86 }), 'snow', '86 陣雪');
  t.eq(st({ code: 65, precip: 6 }), 'rain', '65 大雨');
  t.eq(st({ code: 82, precip: 9 }), 'rain', '82 強陣雨');
  t.eq(st({ code: 61, precip: 0.6 }), 'drizzle', '61 小雨');
  t.eq(st({ code: 51, precip: 0.1 }), 'drizzle', '51 毛毛雨');
  t.eq(st({ code: 61, precip: 5 }), 'rain', '代碼是小雨但這一刻降水很大 → 大雨');
  t.eq(st({ code: 45 }), 'fog', '45 霧');
  t.eq(st({ code: 48 }), 'fog', '48 霧淞');
  t.eq(st({ code: 3, cloud: 100 }), 'overcast', '3 陰');
  t.eq(st({ code: 2, cloud: 60 }), 'cloudy', '2 多雲');
  t.eq(st({ code: 0, cloud: 5 }), 'clear', '0 晴');
  t.eq(st({ code: 1, cloud: 20 }), 'clear', '1 大致晴朗');
  t.eq(st({ code: 0, cloud: 92 }), 'overcast', '代碼晴但雲量 92% → 陰');
  t.eq(st({ code: 0, wind: 45 }), 'wind', '風速 45 km/h → 大風');
  t.eq(st({ code: 0, wind: 20, gust: 70 }), 'wind', '陣風 70 km/h → 大風');
  t.eq(st({ code: 0, wind: 30, gust: 40 }), 'clear', '風 30 km/h 還不算大風');
  t.eq(st({ code: 61, precip: 1, wind: 50 }), 'drizzle', '下雨比大風優先');
  t.eq(st({ code: 0, dust: 320 }), 'dust', '沙塵濃度高 → 沙塵');
  t.eq(st({ code: 0, dust: 40 }), 'clear', '沙塵濃度低不算');
  t.eq(st({ code: 0, dust: null }), 'clear', '沒有沙塵資料就不會是沙塵');
  t.eq(st({ code: 0 }, SS + 3 * HOUR), 'night', '晴＋入夜 → 晴朗夜晚');
  t.eq(st({ code: 3, cloud: 100 }, SS + 3 * HOUR), 'overcast', '陰天的夜晚仍然是陰天（畫面會用夜色）');
  t.eq(st({ code: 0, isDay: 0 }, NOON), 'night', '資料說是夜晚（is_day=0）就照資料');

  t.section('日出、日落的時段');
  t.eq(st({ code: 0 }, SR - 21 * MIN), 'night', '日出前 21 分還是夜晚');
  t.eq(st({ code: 0 }, SR - 19 * MIN), 'sunrise', '日出前 19 分 → 日出');
  t.eq(st({ code: 1 }, SR + 39 * MIN), 'sunrise', '日出後 39 分 → 日出');
  t.eq(st({ code: 0 }, SR + 41 * MIN), 'clear', '日出後 41 分 → 晴天');
  t.eq(st({ code: 0 }, SS - 46 * MIN), 'clear', '日落前 46 分還是晴天');
  t.eq(st({ code: 0 }, SS - 44 * MIN), 'sunset', '日落前 44 分 → 日落');
  t.eq(st({ code: 2, cloud: 40 }, SS + 24 * MIN), 'sunset', '日落後 24 分 → 日落');
  t.eq(st({ code: 0 }, SS + 26 * MIN), 'night', '日落後 26 分 → 夜晚');
  t.eq(st({ code: 3, cloud: 100 }, SR + 10 * MIN), 'overcast', '陰天沒有日出的顏色');
  t.eq(st({ code: 61, precip: 1 }, SS), 'drizzle', '下雨時不顯示日落');
  t.eq(st({ code: 0, sunrise: 0, sunset: 0, isDay: 1 }, NOON), 'clear', '沒有日出日落資料：照資料的白天／夜晚，不會壞');

  t.section('雨後放晴');
  const r = (ago, mm) => [{ t: NOON - ago, precip: mm }];
  t.eq(st({ code: 1, recent: r(30 * MIN, 1.2) }), 'rainbow', '半小時前那一格有雨、現在放晴、白天 → 雨後放晴');
  t.eq(st({ code: 1, recent: r(80 * MIN, 0.4) }), 'rainbow', '80 分鐘內都算剛停');
  t.eq(st({ code: 1, recent: r(100 * MIN, 3) }), 'clear', '超過 90 分鐘就不算');
  t.eq(st({ code: 1, recent: r(30 * MIN, 0.1) }), 'clear', '只有 0.1 mm 不算下過雨');
  t.eq(st({ code: 1, precip: 0.3, recent: r(30 * MIN, 2) }), 'clear', '這一刻還有降水 → 還沒放晴');
  t.eq(st({ code: 3, cloud: 100, recent: r(30 * MIN, 2) }), 'overcast', '雨停了但還是陰天 → 不會有彩虹');
  t.eq(st({ code: 0, recent: [{ t: SS + 3 * HOUR - 30 * MIN, precip: 2 }] }, SS + 3 * HOUR), 'night', '夜裡沒有彩虹');
  t.eq(st({ code: 61, precip: 1, recent: r(30 * MIN, 2) }), 'drizzle', '還在下 → 小雨');

  t.section('月相');
  const full = C.moon(Date.UTC(2024, 0, 25, 17, 54)), neu = C.moon(Date.UTC(2024, 0, 11, 11, 57));
  t.ok(full.illum > 0.99 && full.name === '滿月', '2024-01-25 是滿月');
  t.ok(neu.illum < 0.01 && neu.name === '新月', '2024-01-11 是新月');
  const q1 = C.moon(Date.UTC(2024, 0, 18, 3, 53));
  t.ok(Math.abs(q1.illum - 0.5) < 0.12 && q1.waxing, '2024-01-18 上弦，大約亮一半、正在變圓（用平均朔望月，容許半天左右的誤差）');
  t.ok(C.moon(Date.UTC(2026, 11, 24, 1, 28)).illum > 0.98, '2026-12-24 滿月');
  t.ok(C.moon(Date.UTC(2030, 5, 15, 18, 41)).illum > 0.97, '2030-06-15 滿月（幾年後也不會跑掉太多）');
  const ph = C.moon(NOON).phase; t.ok(ph >= 0 && ph < 1, '相位在 0…1 之間');

  t.section('太陽的位置');
  const s0 = C.sun(NOON, SR, SS);
  t.ok(s0.isDay && Math.abs(s0.f - 0.5) < 1e-9 && s0.el > 60 && s0.night === 0, '正午：走到一半、最高、不是夜晚');
  t.ok(C.sun(SS + 4 * HOUR, SR, SS).night === 1, '入夜四小時 → 全黑');
  const tw = C.sun(SS + 12 * MIN, SR, SS).night; t.ok(tw > 0 && tw < 1, '剛日落 → 半明半暗');

  t.section('每一種狀態都有完整的畫面數值');
  C.STATES.forEach(function (s) {
    [0, 1].forEach(function (n) {
      const L = C.lookFor(s[0], { night: n, live: false });
      const okN = C.NUM_KEYS.every((k) => typeof L[k] === 'number' && isFinite(L[k])), okC = C.COL_KEYS.every((k) => Array.isArray(L[k]) && L[k].length === 3 && L[k].every((v) => v >= 0 && v <= 1));
      t.ok(okN && okC, s[1] + (n ? '（夜）' : '') + ' 的數值齊全');
    });
  });
  const NL = C.neutralLook();
  t.ok(NL.sun === 0 && NL.rain === 0 && NL.snow === 0 && NL.cloud === 0 && NL.fog === 0 && NL.thunder === 0 && NL.moon === 0 && NL.stars === 0 && NL.rainbow === 0, '沒有資料時的瓶子：沒有太陽、雲、雨、雪、霧、月亮——不暗示任何天氣');
  t.ok(C.lookFor('rain', { live: false }).rain > C.lookFor('drizzle', { live: false }).rain, '大雨的雨比小雨密');
  t.ok(C.lookFor('night', {}).moon === 1 && C.lookFor('night', {}).stars === 1 && C.lookFor('night', {}).meteor === 1, '晴朗夜晚有月亮、星星、流星');
  t.ok(C.lookFor('rainbow', {}).rainbow === 1 && C.lookFor('rainbow', {}).beads > 0.3, '雨後放晴有彩虹和水珠');
  t.eq(SH.ids.join(','), 'classic,wish,potion,bear,furin,hourglass', '六款瓶身');
  t.ok(SH.ids.every((id) => { const s = SH.get(id); return s.prof.length > 20 && s.rIn(s.waterY + 0.1) > 0.2 && s.top > s.bottom; }), '每款瓶身都有輪廓與內部空間');

  t.section('資料：解析與座標');
  t.eq(C.parseForecast({ error: true, reason: 'x' }, NOON), null, '錯誤回應 → 不解析');
  t.eq(C.parseForecast({ current: { time: 1, temperature_2m: 20 } }, NOON), null, '缺天氣代碼 → 不解析（不猜）');
  t.eq(C.parseForecast(null, NOON), null, '空的 → 不解析');
  const pf = C.parseForecast(fixture(NOON, { code: 61, temp: 18, precip: 0.7 }), NOON);
  t.ok(pf && pf.cur.code === 61 && pf.cur.temp === 18 && pf.cur.precip === 0.7 && pf.hourly.length > 24 && pf.daily.length >= 7, '正常回應 → 現在、逐時、逐日');
  const cc = C.cleanCity({ name: '台北', lat: 25.047812, lon: 121.531944 });
  t.ok(cc.lat === 25.05 && cc.lon === 121.53, '城市座標只留兩位小數（約一公里）');
  t.eq(C.cleanCity({ name: 'x', lat: 200, lon: 0 }), null, '不合理的座標 → 不收');
  const url = C.forecastUrl(cc);
  t.ok(/latitude=25\.05&longitude=121\.53&/.test(url) && !/台北|name=/.test(url), '送出去的只有約略經緯度，沒有城市名');
  t.ok(/^https:\/\/api\.open-meteo\.com\//.test(url) && /^https:\/\/air-quality-api\.open-meteo\.com\//.test(C.airUrl(cc)) && /^https:\/\/geocoding-api\.open-meteo\.com\//.test(C.geoUrl('台北')), '只連 Open-Meteo 的三個網域');

  t.section('即時 → 離線 → 過期：只用存下來的資料');
  let w = world(NOON);
  let v = w.wx.view(TPE, 30);
  t.ok(v.status === 'empty' && v.state === null && v.snap === null, '還沒抓過：空的，沒有狀態');
  t.eq(C.statusLine(v, w.now), '還沒有天氣資料', '空的時候的說明');
  w.reply = (u) => (/air-quality/.test(u) ? { current: { dust: 3 } } : fixture(w.now, { code: 2, temp: 21, cloud: 55 }));
  v = await w.wx.refresh(TPE, { interval: 30 }); await tick();
  t.ok(v.status === 'live' && v.state.id === 'cloudy' && v.snap.temp === 21 && v.at === NOON, '抓到了：即時、多雲、21 度、記下時間');
  t.ok(v.off === 28800 && C.hhmm(Date.UTC(2026, 0, 1, 0, 0), v.off) === '08:00', '帶著那座城市的時區：預報的時間用當地時間寫，裝置在別的時區也不會差一天');
  t.ok(/^即時天氣 · \d\d:\d\d 更新$/.test(C.statusLine(v, w.now)), '即時的說明帶更新時間');
  t.ok(JSON.parse(w.ls.getItem(C.WX_KEY))['25.05,121.53'].at === NOON, '存進這台裝置（warmth.bottle.wx），鍵是約略座標');
  // 斷線
  w.online = false; w.now = NOON + 40 * MIN; w.reply = () => new Error('net');
  v = await w.wx.refresh(TPE, { interval: 30 });
  t.ok(v.status === 'offline' && v.at === NOON && v.snap.temp === 21 && v.state.id === 'cloudy' && v.source === 'current', '斷線：離線，顯示 40 分鐘前存的那份（同一個溫度、同一種天氣），時間是當時的');
  t.ok(/^離線 · 最後更新 \d\d:\d\d$/.test(C.statusLine(v, w.now)), '離線的說明帶最後更新時間');
  // 超過三小時：不再把舊的「現在」當現在，改用那份資料裡這個小時的預報
  w.now = NOON + 5 * HOUR;
  v = w.wx.view(TPE, 30);
  t.ok(v.status === 'offline' && v.source === 'forecast' && v.state.id === 'drizzle' && v.snap.temp === 22, '五小時後還是離線：用存下來的預報裡這個小時那一格（小雨、22 度）');
  t.ok(/顯示那時的預報/.test(C.statusLine(v, w.now)), '說明裡寫明是那時的預報');
  // 連預報都沒有涵蓋到的時間：什麼都不顯示
  w.now = NOON + 9 * 24 * HOUR;
  v = w.wx.view(TPE, 30);
  t.ok(v.status === 'offline' && v.snap === null && v.state === null, '九天後：存的資料涵蓋不到 → 沒有狀態（不自己生一種天氣）');
  // 完全沒有快取、又連不上
  w = world(NOON); w.online = false;
  v = await w.wx.refresh(TPE, {});
  t.ok(v.status === 'empty' && v.state === null && v.err === 'offline', '沒有快取又沒網路：空的，記下原因');
  t.eq(C.statusLine(v, w.now), '連不上天氣服務', '說明是「連不上」');
  w = world(NOON); w.reply = () => ({ error: true, reason: 'Daily API request limit exceeded.', __status: 429 });
  v = await w.wx.refresh(TPE, {});
  t.ok(v.status === 'empty' && v.err === 'limit', '服務說額度用完：空的，原因是額度');
  t.eq(C.statusLine(v, w.now), '天氣服務今天的查詢額度用完了', '說明是「額度用完」');
  w = world(NOON); w.reply = () => ({ hello: 'world' });
  v = await w.wx.refresh(TPE, {});
  t.ok(v.status === 'empty' && v.state === null, '回來的格式不對：當作沒有資料');
  // 連續十次失敗，view 永遠不會冒出狀態
  w = world(NOON); w.reply = () => new Error('boom'); let invented = false;
  for (let i = 0; i < 10; i++) { w.now += 20 * MIN; v = await w.wx.refresh(TPE, { force: true }); if (v.state || v.snap) invented = true; }
  t.ok(!invented, '失敗十次也不會出現任何天氣');

  t.section('快取與更新頻率');
  w = world(NOON); w.reply = (u) => (/air-quality/.test(u) ? { current: { dust: 3 } } : fixture(w.now));
  await w.wx.refresh(TPE, { interval: 30 }); await tick();
  t.eq(forecastCalls(w), 1, '第一次：抓一次');
  w.now += 10 * MIN; await w.wx.refresh(TPE, { interval: 30 });
  t.eq(forecastCalls(w), 1, '10 分鐘後：不重抓');
  w.now += 19 * MIN; await w.wx.refresh(TPE, { interval: 30 });
  t.eq(forecastCalls(w), 1, '29 分鐘：還沒到');
  w.now += 2 * MIN; await w.wx.refresh(TPE, { interval: 30 }); await tick();
  t.eq(forecastCalls(w), 2, '31 分鐘：重抓');
  w.now += 20 * MIN; await w.wx.refresh(TPE, { interval: 15 }); await tick();
  t.eq(forecastCalls(w), 3, '頻率設 15 分鐘：20 分鐘後重抓');
  w.now += 30 * 1000; await w.wx.refresh(TPE, { force: true });
  t.eq(forecastCalls(w), 3, '手動重新整理：一分鐘內不重抓');
  w.now += 40 * 1000; await w.wx.refresh(TPE, { force: true }); await tick();
  t.eq(forecastCalls(w), 4, '手動重新整理：超過一分鐘可以');
  t.ok(!C.shouldRefresh({ at: NOON }, NOON + 10 * MIN, 5, false) && C.shouldRefresh({ at: NOON }, NOON + 16 * MIN, 5, false), '頻率最短 15 分鐘');
  t.ok(!C.shouldRefresh({ at: NOON }, NOON + 59 * MIN, 600, false) && C.shouldRefresh({ at: NOON }, NOON + 61 * MIN, 600, false), '頻率最長 60 分鐘');
  w.now += 31 * MIN; const before = forecastCalls(w);
  await Promise.all([w.wx.refresh(TPE, {}), w.wx.refresh(TPE, {}), w.wx.refresh(TPE, {})]); await tick();
  t.eq(forecastCalls(w) - before, 1, '同時要三次只會送一個請求');
  // 失敗後退避
  w = world(NOON); w.reply = () => new Error('down');
  await w.wx.refresh(TPE, {}); const c1 = w.calls.length;
  w.now += 60 * 1000; await w.wx.refresh(TPE, {});
  t.eq(w.calls.length, c1, '剛失敗：一分鐘內不再試');
  w.now += 70 * 1000; await w.wx.refresh(TPE, {});
  t.eq(w.calls.length, c1 + 1, '兩分鐘後再試一次');
  w.now += 3 * MIN; await w.wx.refresh(TPE, {});
  t.eq(w.calls.length, c1 + 1, '第二次失敗後要等五分鐘');
  // 最多記四個地點
  w = world(NOON); w.reply = (u) => (/air-quality/.test(u) ? { current: {} } : fixture(w.now));
  for (let i = 0; i < 6; i++) { w.now += MIN; await w.wx.refresh({ name: 'c' + i, lat: 10 + i, lon: 20 }, {}); }
  t.eq(Object.keys(JSON.parse(w.ls.getItem(C.WX_KEY))).length, 4, '只留最近四個地點的資料');

  t.section('沙塵要有真的資料');
  w = world(NOON); w.reply = (u) => (/air-quality/.test(u) ? { current: { dust: 420 } } : fixture(w.now, { code: 1, cloud: 20 }));
  v = await w.wx.refresh(TPE, {}); await tick(); await tick();
  t.eq(w.wx.view(TPE, 30).state.id, 'dust', '空氣品質 API 回報沙塵濃度高 → 沙塵');
  w = world(NOON); w.reply = (u) => (/air-quality/.test(u) ? new Error('x') : fixture(w.now, { code: 1, cloud: 20 }));
  v = await w.wx.refresh(TPE, {}); await tick(); await tick();
  t.eq(w.wx.view(TPE, 30).state.id, 'clear', '拿不到沙塵資料 → 照一般天氣（不會憑空變沙塵）');

  t.section('預覽一定會回到即時');
  let clock = 1000; const pv = C.makePreview(() => clock);
  t.eq(pv.active(), null, '一開始沒有預覽');
  t.ok(pv.start('snow'), '預覽下雪');
  t.eq(pv.active(), 'snow', '預覽中');
  clock += C.PREVIEW_MS - 1; t.eq(pv.active(), 'snow', '期限前還在');
  clock += 2; t.eq(pv.active(), null, '期限一到自動結束');
  t.eq(pv.left(), 0, '剩餘時間歸零');
  pv.start('night', 5000); pv.start('rain', 5000); t.eq(pv.active(), 'rain', '換一種預覽');
  pv.stop(); t.eq(pv.active(), null, '手動回到即時');
  t.ok(!pv.start('tornado') && pv.active() === null, '不存在的狀態不能預覽');
  t.ok(C.PREVIEW_MS > 0 && C.PREVIEW_MS <= 60000, '預覽的期限不超過一分鐘');

  t.section('新霓市是虛構的');
  const nv = C.neonView({ v: 1, min: 14 * 60, day: 3, wx: 'rain' });
  t.ok(nv.fictional === true && nv.status === 'live' && nv.state.id === 'drizzle' && nv.temp === undefined, '標示為虛構，沒有溫度');
  t.eq(C.neonView({ v: 1, min: 23 * 60, day: 3, wx: 'clear' }).state.id, 'night', '新霓市的深夜 → 晴朗夜晚');
  t.ok(C.neonView(null).status === 'empty' && C.neonView(null).fictional, '沒有遊戲進度 → 空的');

  t.section('設定與兌換外觀');
  let ls = memStore(), S = C.makeStore(ls);
  const c0 = S.cfg().city;
  t.ok(S.cfg().skin === 'classic' && (c0 === null || c0.auto === true) && S.cfg().sound === false && S.cfg().motion === false, '預設：經典瓶、城市跟著國家／地區（或沒有）、不出聲、不讀動作感應');

  t.section('依國家／地區帶城市，可以自己改');
  t.eq(C.regionCity('Asia/Taipei', ['en-US']).name, '台北', '時區優先：台灣時區 → 台北');
  t.eq(C.regionCity('Asia/Shanghai', []).name, '北京', '中國時區 → 北京');
  t.eq(C.regionCity('Asia/Hong_Kong', []).name, '香港', '香港時區 → 香港');
  t.eq(C.regionCity('Etc/UTC', ['ja-JP']).name, '東京', '時區對不到 → 看語言地區 ja-JP');
  t.eq(C.regionCity('Etc/UTC', ['zh-Hant']).name, '台北', '只有 zh-Hant → 台北');
  t.eq(C.regionCity('Etc/UTC', ['zh-CN']).name, '北京', 'zh-CN → 北京');
  t.ok(C.regionCity('Etc/UTC', ['xx']) === null && C.regionCity('', []) === null, '都對不到 → 不亂猜');
  const rc = C.regionCity('Asia/Seoul', []);
  t.ok(rc.auto === true && rc.lat === 37.57 && !rc.here, '自動帶的城市有標記 auto');
  const mine = C.cleanCity({ name: '高雄', lat: 22.63, lon: 120.3 });
  t.ok(C.cleanCfg({ city: mine }).city.name === '高雄' && !C.cleanCfg({ city: mine }).city.auto, '自己選的城市不會被地區蓋掉');
  t.eq(S.set({ skin: 'potion' }).skin, 'classic', '沒有的外觀換不上');
  t.ok(S.owned('classic') && !S.owned('potion'), '經典圓形瓶本來就有');
  ls.setItem('warmth.coins', '150');
  let b = S.buy('potion', 1700000000000);
  t.ok(b.ok && b.coins === 30 && ls.getItem('warmth.coins') === '30' && S.owned('potion'), '兌換暗夜魔藥瓶：扣 120、擁有');
  t.eq(JSON.parse(ls.getItem('warmth.coinlog'))[0].amt, -120, '錢包明細記了一筆');
  b = S.buy('potion', 1700000001000);
  t.ok(b.ok && b.already && ls.getItem('warmth.coins') === '30', '再按一次不會重複扣');
  b = S.buy('hourglass', 1700000002000);
  t.ok(!b.ok && b.err === 'coins' && b.need === 150 && ls.getItem('warmth.coins') === '30' && !S.owned('hourglass'), '餘額不夠：不扣、不給');
  t.eq(S.set({ skin: 'potion' }).skin, 'potion', '擁有之後可以換上');
  t.eq(C.cleanCfg({ refresh: 7, quality: 'ultra', biome: 'moon', residents: ['house', 'dragon', 'bear'] }).refresh, 30, '不合法的更新頻率 → 30 分鐘');
  t.eq(C.cleanCfg({ residents: ['house', 'dragon', 'bear'] }).residents.join(','), 'house,bear', '不存在的住客會被拿掉');
  t.eq(C.SKINS.length, 6, '六款外觀');
  t.eq(C.SKINS.filter((s) => s[3] === 0).map((s) => s[0]).join(','), 'classic', '只有經典圓形瓶免費');
};
