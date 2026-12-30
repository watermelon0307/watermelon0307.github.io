/* WEATHER BOTTLE｜天氣瓶 — 核心（os/weather-bottle/wb-core.js）
   不碰畫面：天氣狀態怎麼判斷、每種狀態瓶子裡長什麼樣（一組連續的數值）、月相、天氣資料的讀取與快取、
   預覽、外觀與虹幣、收藏。瀏覽器裡是 window.WBCore；Node 裡可以直接 require（tools/device-test/weather-bottle.test.js）。

   資料誠實原則（整個天氣瓶都照這幾條）：
   ・真實天氣只來自 Open-Meteo（不用金鑰）。沒有拿到資料就說沒有，絕不自己編一個天氣。
   ・連不上時用上次存下來的那一份，並標明「離線 · 最後更新 HH:MM」；太舊（超過 STALE_MS）就只用那一份裡「這個小時的預報」，連預報也沒有就顯示空瓶。
   ・預覽（晴天／雨天／雪天／星夜…）一定標「示意預覽，非即時氣象資料」，時間到自動回到即時天氣。
   ・新霓市是餘溫裡的虛構城市：來源是 warmth.neon.save，一律標「新霓市」，沒有溫度就不顯示溫度。
   ・位置只存在這台裝置（localStorage warmth.bottle.v1），座標取到小數兩位（約 1 公里）；查天氣時只把這組座標傳給 Open-Meteo。
   ・打開「自動定位」時城市改讀 warmth.local.locate.v1（小數一位，約 10 公里），使用者自己選的城市原封不動留著。 */
(function (root, factory) {
  var C = factory();
  if (typeof module === 'object' && module.exports) module.exports = C;
  if (root) root.WBCore = C;
})(typeof window !== 'undefined' ? window : typeof self !== 'undefined' ? self : null, function () {
  'use strict';

  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var sstep = function (a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
  function rgb(hex) { var n = parseInt(hex.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
  function mix3(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
  function hex(c) { return '#' + c.map(function (v) { var s = Math.round(clamp(v, 0, 1) * 255).toString(16); return s.length < 2 ? '0' + s : s; }).join(''); }

  /* ───────────── 14 種狀態 ───────────── */
  var STATES = [
    ['clear', '晴天'], ['cloudy', '多雲'], ['overcast', '陰天'], ['drizzle', '小雨'], ['rain', '大雨'], ['storm', '雷雨'], ['snow', '下雪'],
    ['fog', '起霧'], ['wind', '大風'], ['dust', '沙塵'], ['sunrise', '日出'], ['sunset', '日落'], ['night', '晴朗夜晚'], ['rainbow', '雨後放晴']
  ];
  var STATE_NAME = {}; STATES.forEach(function (s) { STATE_NAME[s[0]] = s[1]; });
  // 四款代表瓶（預覽用的捷徑）
  var SIGNATURE = [['clear', '晴天'], ['drizzle', '雨天'], ['snow', '雪天'], ['night', '星夜']];

  /* ───────────── WMO 天氣代碼 ───────────── */
  var WMO = {
    0: '晴', 1: '大致晴朗', 2: '局部多雲', 3: '陰', 45: '霧', 48: '霧凇', 51: '毛毛雨', 53: '毛毛雨', 55: '毛毛雨（密）', 56: '凍毛毛雨', 57: '凍毛毛雨',
    61: '小雨', 63: '中雨', 65: '大雨', 66: '凍雨', 67: '凍雨（強）', 71: '小雪', 73: '中雪', 75: '大雪', 77: '雪粒', 80: '陣雨', 81: '陣雨（中）', 82: '強陣雨',
    85: '陣雪', 86: '強陣雪', 95: '雷雨', 96: '雷雨夾冰雹', 99: '強雷雨夾冰雹'
  };
  function wmoName(code) { return WMO[code] || '—'; }
  // 預報列表用的小圖形種類（線條圖示，不是瓶子本身）
  function wmoGlyph(code, isDay) {
    if (code === 0 || code === 1) return isDay === false || isDay === 0 ? 'moon' : 'sun';
    if (code === 2) return isDay === false || isDay === 0 ? 'mooncloud' : 'suncloud';
    if (code === 3) return 'cloud';
    if (code === 45 || code === 48) return 'fog';
    if (code >= 95) return 'storm';
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
    if (code >= 51 && code <= 82) return 'rain';
    return 'cloud';
  }
  var LIGHT_RAIN = { 51: 1, 53: 1, 55: 1, 56: 1, 57: 1, 61: 1, 80: 1 };
  var HEAVY_RAIN = { 63: 1, 65: 1, 66: 1, 67: 1, 81: 1, 82: 1 };
  var SNOW = { 71: 0.4, 73: 0.7, 75: 1, 77: 0.35, 85: 0.6, 86: 1 };

  /* ───────────── 月相（平均朔望月；和實際朔望最多差半天左右） ───────────── */
  var SYNODIC = 29.530588853, NEW0 = Date.UTC(2000, 0, 6, 18, 14, 0);
  var MOON_NAMES = ['新月', '眉月', '上弦月', '盈凸月', '滿月', '虧凸月', '下弦月', '殘月'];
  function moon(ms) {
    var days = (ms - NEW0) / 864e5, p = days / SYNODIC; p -= Math.floor(p);
    var illum = (1 - Math.cos(2 * Math.PI * p)) / 2;
    var i = p < 0.03 || p > 0.97 ? 0 : p < 0.22 ? 1 : p < 0.28 ? 2 : p < 0.47 ? 3 : p < 0.53 ? 4 : p < 0.72 ? 5 : p < 0.78 ? 6 : 7;
    return { phase: p, illum: illum, age: p * SYNODIC, name: MOON_NAMES[i], waxing: p < 0.5 };
  }

  /* ───────────── 太陽在瓶子裡的位置：只用日出、日落時間（不需要天文算法） ─────────────
     f：白天走了幾成（0 日出、1 日落）；el：高度角（度，夜裡是負的）；night：0 白天…1 深夜（黃昏與清晨平滑過渡） */
  function sun(now, sunrise, sunset) {
    if (!(sunrise > 0) || !(sunset > sunrise)) { var h = new Date(now).getHours() + new Date(now).getMinutes() / 60; sunrise = now - (h - 6) * 36e5; sunset = sunrise + 12 * 36e5; }
    var day = sunset - sunrise, f, el;
    if (now >= sunrise && now <= sunset) { f = (now - sunrise) / day; el = 62 * Math.sin(Math.PI * f); }
    else {
      var nightLen = 864e5 - day, g = now > sunset ? (now - sunset) / nightLen : 1 - (sunrise - now) / nightLen;
      g = clamp(g, 0, 1); f = now > sunset ? 1 : 0; el = -34 * Math.sin(Math.PI * g);
      return { f: f, g: g, el: el, isDay: false, night: sstep(-1, -9, el) };
    }
    return { f: f, g: 0, el: el, isDay: true, night: 0 };
  }

  /* ───────────── 判斷現在是 14 種裡的哪一種 ─────────────
     snap：{ code, precip（這一刻的降水 mm）, wind（km/h）, gust, cloud（%）, isDay, temp, dust（μg/m³，可能沒有）, sunrise, sunset（毫秒）,
             recent：[{ t（毫秒）, precip }]（最近幾個小時的逐時降水，用來判斷「雨剛停」） }
     回傳 { id, k（強度 0…1）, why } */
  var SUNRISE_WIN = [-20 * 6e4, 40 * 6e4], SUNSET_WIN = [-45 * 6e4, 25 * 6e4];
  var WIND_STRONG = 39, GUST_STRONG = 62, DUST_HIGH = 150, AFTER_RAIN_MS = 90 * 6e4;
  function rainedRecently(snap, now) {
    var L = snap.recent || [], sum = 0;
    // Open-Meteo 的逐時降水是「這個整點之前一小時」的累積：整點落在最近 90 分鐘內的那幾格＝雨是最近才下的
    for (var i = 0; i < L.length; i++) { var t = L[i].t; if (t <= now + 5 * 6e4 && t > now - AFTER_RAIN_MS) sum += +L[i].precip || 0; }
    return sum >= 0.2;
  }
  function deriveState(snap, now) {
    var c = +snap.code, pr = +snap.precip || 0, wind = +snap.wind || 0, gust = +snap.gust || 0, cloud = snap.cloud == null ? null : +snap.cloud;
    var S = sun(now, snap.sunrise, snap.sunset), isDay = snap.isDay == null ? S.isDay : !!snap.isDay;
    if (c >= 95) return { id: 'storm', k: c >= 96 ? 1 : 0.8, why: 'code' };
    if (SNOW[c]) return { id: 'snow', k: SNOW[c], why: 'code' };
    if (HEAVY_RAIN[c]) return { id: 'rain', k: clamp(0.6 + pr / 12, 0.6, 1), why: 'code' };
    if (LIGHT_RAIN[c]) return pr >= 4 ? { id: 'rain', k: clamp(0.6 + pr / 12, 0.6, 1), why: 'precip' } : { id: 'drizzle', k: clamp(0.35 + pr / 4, 0.35, 1), why: 'code' };
    if (c === 45 || c === 48) return { id: 'fog', k: 1, why: 'code' };
    if (snap.dust != null && +snap.dust >= DUST_HIGH) return { id: 'dust', k: clamp(+snap.dust / 400, 0.5, 1), why: 'dust' };
    if (wind >= WIND_STRONG || gust >= GUST_STRONG) return { id: 'wind', k: clamp((Math.max(wind, gust * 0.62) - 30) / 30, 0.5, 1), why: 'wind' };
    // 以下都是沒有降水、沒有霧的天空：0 晴、1 大致晴朗、2 局部多雲、3 陰
    var open = c <= 2 && (cloud == null || cloud < 85);
    if (open && snap.sunrise > 0 && now - snap.sunrise >= SUNRISE_WIN[0] && now - snap.sunrise <= SUNRISE_WIN[1]) return { id: 'sunrise', k: 1, why: 'time' };
    if (open && snap.sunset > 0 && now - snap.sunset >= SUNSET_WIN[0] && now - snap.sunset <= SUNSET_WIN[1]) return { id: 'sunset', k: 1, why: 'time' };
    if (open && isDay && pr === 0 && rainedRecently(snap, now)) return { id: 'rainbow', k: 1, why: 'after-rain' };
    if (!isDay && (c <= 1 || (c === 2 && cloud != null && cloud < 40))) return { id: 'night', k: 1, why: 'code' };
    if (c === 3 || (cloud != null && cloud >= 85)) return { id: 'overcast', k: clamp(((cloud == null ? 100 : cloud) - 60) / 40, 0.5, 1), why: 'code' };
    if (c === 2 || (cloud != null && cloud >= 35)) return { id: 'cloudy', k: clamp(((cloud == null ? 60 : cloud) - 20) / 60, 0.3, 1), why: 'code' };
    return { id: 'clear', k: 1, why: 'code' };
  }

  /* ───────────── 一句提醒（照資料說，不照心情說） ───────────── */
  function tip(id, snap, now) {
    var t = snap && snap.temp != null ? +snap.temp : null;
    if (id === 'drizzle') return '記得帶傘';
    if (id === 'rain') return '雨很大，帶把大一點的傘';
    if (id === 'storm') return '打雷了，盡量待在室內';
    if (id === 'snow') return t != null && t <= -5 ? '很冷，圍巾手套都帶上' : '路會滑，穿暖一點';
    if (id === 'fog') return '能見度低，慢慢走';
    if (id === 'wind') return '風很大，帽子抓好';
    if (id === 'dust') return '空氣不好，戴上口罩';
    if (id === 'sunrise') return '天亮了，早安';
    if (id === 'sunset') return '抬頭看看晚霞';
    if (id === 'rainbow') return '雨停了，找找彩虹';
    if (id === 'night') { var m = moon(now || Date.now()); return m.name === '新月' ? '沒有月亮，星星特別清楚' : '今晚是' + m.name; }
    if (t != null && t >= 32) return '很熱，記得補水和防曬';
    if (t != null && t <= 8) return '偏冷，多加一件外套';
    if (id === 'overcast') return '天色偏暗，帶件薄外套';
    if (id === 'cloudy') return '雲多，光線很柔和';
    return '適合出門走走';
  }

  /* ───────────── 每種狀態在瓶子裡的樣子 ─────────────
     全部是連續的數值：換狀態時畫面只是把這組數值慢慢推過去（wb.js 的 tween），沒有硬切。
     顏色是 sRGB 的 [r,g,b]（0…1）。夜裡的版本由 nightOf() 從白天的版本算出來（星夜、日出、日落、雨後放晴本來就只有一種）。 */
  function L(o) {
    var d = {
      top: '#5AA7F2', mid: '#8CC8FA', hor: '#D9F0FF', sunc: '#FFF6D8', sun: 1, halo: 0.8, sunEl: 50, sunX: 0.34,
      moon: 0, stars: 0, meteor: 0, light: '#FFF3D6', lightI: 1.1, amb: '#BFDFFF', ambI: 0.6,
      cloud: 0.2, ccol: '#FFFFFF', cshade: '#C3D6EE', cspeed: 1, rain: 0, snow: 0, thunder: 0, fog: 0, fogc: '#E6EDF2', wind: 0.12, leaves: 0, dust: 0,
      rainbow: 0, beads: 0, gfog: 0, wet: 0, ripple: 0.12, cover: 0, glow: 0
    };
    for (var k in o) d[k] = o[k];
    ['top', 'mid', 'hor', 'sunc', 'light', 'amb', 'ccol', 'cshade', 'fogc'].forEach(function (k) { if (typeof d[k] === 'string') d[k] = rgb(d[k]); });
    return d;
  }
  var LOOKS = {
    clear: L({}),
    cloudy: L({ top: '#6FA6DC', mid: '#A5C6E6', hor: '#E3EEF7', sun: 0.45, halo: 0.45, lightI: 0.9, cloud: 0.62, cshade: '#B5C6DC' }),
    overcast: L({ top: '#7C8DA3', mid: '#9BAABB', hor: '#C3CCD6', sun: 0, halo: 0, light: '#DCE4EE', lightI: 0.58, amb: '#C5D0DE', ambI: 0.74, cloud: 0.96, ccol: '#CDD5DF', cshade: '#6F7C92', cspeed: 0.6, fogc: '#C9D1DA' }),
    drizzle: L({ top: '#6E86A3', mid: '#93A8BF', hor: '#C2CFDB', sun: 0, halo: 0, light: '#D5DEEA', lightI: 0.52, amb: '#B9C7D8', ambI: 0.72, cloud: 0.86, ccol: '#C6CFDB', cshade: '#74839A', cspeed: 0.8, rain: 0.38, ripple: 0.6, beads: 0.34, wet: 0.7, fogc: '#C2CDD8' }),
    rain: L({ top: '#4C5E78', mid: '#6B7E96', hor: '#98A8B9', sun: 0, halo: 0, light: '#C5D0E0', lightI: 0.42, amb: '#9FB0C6', ambI: 0.7, cloud: 1, ccol: '#A3AEBF', cshade: '#4A566B', cspeed: 1.2, rain: 1, ripple: 1, beads: 0.9, gfog: 0.16, wet: 1, wind: 0.3, fogc: '#9FADBC', fog: 0.18 }),
    storm: L({ top: '#232A42', mid: '#434D69', hor: '#737C92', sun: 0, halo: 0, light: '#B4C0DA', lightI: 0.32, amb: '#7C8AA8', ambI: 0.66, cloud: 1, ccol: '#6B748C', cshade: '#1D2233', cspeed: 1.6, rain: 0.92, thunder: 1, ripple: 1, beads: 0.75, gfog: 0.06, wet: 1, wind: 0.55, fogc: '#5E6880', fog: 0.12 }),
    snow: L({ top: '#869FBF', mid: '#AFC3D9', hor: '#DDE7F1', sun: 0.12, halo: 0.35, sunc: '#FFFFFF', light: '#FFF8F0', lightI: 0.7, amb: '#BFD0E8', ambI: 0.78, cloud: 0.8, ccol: '#F1F5FA', cshade: '#A9B9D0', cspeed: 0.5, snow: 0.8, gfog: 0.2, cover: 1, ripple: 0.02, fogc: '#E6EDF4', fog: 0.14 }),
    fog: L({ top: '#98A8B6', mid: '#B7C3CD', hor: '#D3DBE0', sun: 0.2, halo: 0.6, sunc: '#FFFFFF', light: '#E4EAEE', lightI: 0.56, amb: '#CCD5DC', ambI: 0.82, cloud: 0.45, ccol: '#E3E8EC', cshade: '#B5C0CA', cspeed: 0.35, fog: 1, gfog: 0.1, wet: 0.25, ripple: 0.04, fogc: '#CFD8DE' }),
    wind: L({ top: '#5E9FE0', mid: '#93C3EE', hor: '#DCEFFB', sun: 0.9, halo: 0.6, cloud: 0.42, cspeed: 3.4, wind: 1, leaves: 1, ripple: 0.5 }),
    dust: L({ top: '#C39A54', mid: '#D9B777', hor: '#EBD3A0', sun: 0.62, halo: 0.9, sunc: '#FFD9A0', light: '#FFD79A', lightI: 0.72, amb: '#E4C58E', ambI: 0.78, cloud: 0.2, ccol: '#EED9AA', cshade: '#BFA070', cspeed: 1.6, dust: 1, fog: 0.5, fogc: '#E3C78D', wind: 0.55 }),
    sunrise: L({ top: '#7FA9E0', mid: '#F7C2C9', hor: '#FFD3A1', sunc: '#FFE7C4', sun: 1, halo: 1, sunEl: 7, sunX: -0.46, light: '#FFD2B0', lightI: 0.82, amb: '#E6CBE2', ambI: 0.66, cloud: 0.3, ccol: '#FFE6DC', cshade: '#C9A3C4', cspeed: 0.7, fogc: '#FFE1CC', fog: 0.1, glow: 0.5 }),
    sunset: L({ top: '#3B2F6E', mid: '#B0508A', hor: '#FF9A5C', sunc: '#FFBE82', sun: 1, halo: 1, sunEl: 5, sunX: 0.46, stars: 0.18, light: '#FF9E70', lightI: 0.76, amb: '#B77FB4', ambI: 0.6, cloud: 0.34, ccol: '#FFBC98', cshade: '#7C4E86', cspeed: 0.7, fogc: '#E08A70', fog: 0.08, glow: 0.7 }),
    night: L({ top: '#070C24', mid: '#12204A', hor: '#27407A', sun: 0, halo: 0, sunEl: -30, moon: 1, stars: 1, meteor: 1, light: '#A9C0FF', lightI: 0.42, amb: '#3F5290', ambI: 0.56, cloud: 0.07, ccol: '#56678F', cshade: '#232E52', cspeed: 0.5, fogc: '#27407A', glow: 1 }),
    rainbow: L({ top: '#5BA6EE', mid: '#9AD0F8', hor: '#E6F6FF', sun: 1, halo: 0.9, sunX: 0.42, sunEl: 40, lightI: 1.06, cloud: 0.3, rainbow: 1, beads: 0.62, wet: 0.85, ripple: 0.1 })
  };
  var NAVY = rgb('#0A1130'), MOONLIGHT = rgb('#9DB4F0'), NIGHT_AMB = rgb('#3A4A82');
  function nightOf(d, id) {
    var k = id === 'snow' ? 0.6 : id === 'fog' ? 0.66 : 0.78, o = {};
    for (var key in d) o[key] = d[key];
    o.top = mix3(d.top, NAVY, k + 0.1); o.mid = mix3(d.mid, NAVY, k); o.hor = mix3(d.hor, NAVY, k - 0.1);
    o.sun = 0; o.halo = 0; o.sunEl = -30;
    var open = 1 - clamp(d.cloud, 0, 1);
    o.moon = clamp(open * 1.15, 0, 1) * (d.fog > 0.6 ? 0.5 : 1); o.stars = open * open * (1 - d.fog * 0.8) * (1 - d.dust * 0.8);
    o.light = MOONLIGHT; o.lightI = d.lightI * 0.42; o.amb = mix3(d.amb, NIGHT_AMB, 0.72); o.ambI = d.ambI * 0.74;
    o.ccol = mix3(d.ccol, NAVY, 0.6); o.cshade = mix3(d.cshade, NAVY, 0.7); o.fogc = mix3(d.fogc, NAVY, k - 0.14);
    o.glow = 1;
    return o;
  }
  var ONE_LOOK = { sunrise: 1, sunset: 1, night: 1, rainbow: 1 };
  var NUM_KEYS = ['sun', 'halo', 'sunEl', 'sunX', 'moon', 'stars', 'meteor', 'lightI', 'ambI', 'cloud', 'cspeed', 'rain', 'snow', 'thunder', 'fog', 'wind', 'leaves', 'dust', 'rainbow', 'beads', 'gfog', 'wet', 'ripple', 'cover', 'glow'];
  var COL_KEYS = ['top', 'mid', 'hor', 'sunc', 'light', 'amb', 'ccol', 'cshade', 'fogc'];
  function blendLook(a, b, t) {
    var o = {}; NUM_KEYS.forEach(function (k) { o[k] = lerp(a[k], b[k], t); }); COL_KEYS.forEach(function (k) { o[k] = mix3(a[k], b[k], t); });
    return o;
  }
  function cloneLook(a) { return blendLook(a, a, 0); }
  /** 這個狀態的目標樣子。ctx：{ k 強度, night 0…1, sunF 白天走了幾成, sunEl, wind km/h, cloud %, temp, precip, moonPhase, live（false＝預覽，用預設的構圖） } */
  function lookFor(id, ctx) {
    ctx = ctx || {};
    var base = LOOKS[id] || LOOKS.clear, k = ctx.k == null ? 1 : clamp(ctx.k, 0, 1), o;
    if (ONE_LOOK[id]) o = cloneLook(base);
    else { var n = clamp(ctx.night || 0, 0, 1); o = n <= 0 ? cloneLook(base) : n >= 1 ? cloneLook(nightOf(base, id)) : blendLook(base, nightOf(base, id), n); }
    // 強度
    if (id === 'drizzle') { o.rain = lerp(0.22, 0.55, k); o.ripple = lerp(0.4, 0.8, k); o.beads = lerp(0.22, 0.45, k); }
    if (id === 'rain') { o.rain = lerp(0.72, 1, k); o.beads = lerp(0.7, 0.95, k); }
    if (id === 'snow') { o.snow = lerp(0.4, 1, k); }
    if (id === 'cloudy') { o.cloud = lerp(0.42, 0.74, k); o.sun *= lerp(1.5, 0.8, k); o.sun = clamp(o.sun, 0, 1); }
    if (id === 'overcast') { o.cloud = lerp(0.86, 1, k); }
    if (id === 'wind') { o.wind = lerp(0.72, 1, k); o.leaves = lerp(0.6, 1, k); }
    if (id === 'dust') { o.dust = lerp(0.6, 1, k); o.fog = lerp(0.32, 0.56, k); }
    if (ctx.live) {
      // 即時天氣：太陽跟著真正的時間走；風吹草動跟著真正的風速；冷的時候玻璃會起霧
      if (ctx.sunF != null && !ONE_LOOK[id] && o.sun > 0) { o.sunX = lerp(-0.44, 0.44, clamp(ctx.sunF, 0, 1)); o.sunEl = clamp(ctx.sunEl == null ? 50 : ctx.sunEl, 4, 62); }
      if (ctx.wind != null && id !== 'wind') o.wind = Math.max(o.wind * 0.6, clamp((ctx.wind - 4) / 38, 0.06, 0.85));
      if (ctx.cloud != null && id === 'clear') o.cloud = clamp(0.1 + ctx.cloud / 100 * 0.4, 0.1, 0.4);
      if (ctx.temp != null && ctx.temp <= 3) o.gfog = Math.max(o.gfog, clamp(0.2 + (3 - ctx.temp) / 30, 0.2, 0.5));
      if (ctx.temp != null && ctx.temp <= 0 && id !== 'snow' && ctx.keepSnow) o.cover = Math.max(o.cover, 0.5);
    }
    o.moonPhase = ctx.moonPhase == null ? 0.5 : ctx.moonPhase;
    return o;
  }
  /** 還沒有任何天氣資料時的瓶子：安靜的中性玻璃（淡淡的霧白天光，沒有太陽、雲、雨雪），不暗示任何天氣 */
  function neutralLook() {
    var o = cloneLook(L({ top: '#C9D4DE', mid: '#DCE4EA', hor: '#EEF2F5', sun: 0, halo: 0, cloud: 0, light: '#F2F5F8', lightI: 0.7, amb: '#DCE4EC', ambI: 0.8, wind: 0.05, ripple: 0.03, fogc: '#EEF2F5' }));
    o.moonPhase = 0.5; return o;
  }

  /* ───────────── 外觀（瓶身） ───────────── */
  // [id, 名稱, 一句話, 價格（虹幣；0＝免費）]。造型的幾何在 wb-shapes.js。
  var SKINS = [
    ['classic', '經典圓形瓶', '圓肚、軟木塞、麻繩小吊牌', 0],
    ['wish', '心願瓶', '細長的許願小瓶，掛著一顆星星', 80],
    ['potion', '暗夜魔藥瓶', '錐形瓶身、水晶瓶塞，玻璃帶一點夜紫', 120],
    ['bear', '奶油小熊瓶', '奶油色瓶蓋上有兩隻圓耳朵', 120],
    ['furin', '日式風鈴瓶', '玻璃鐘形，底下的短冊會跟著風晃', 150],
    ['hourglass', '星辰沙漏瓶', '上下兩顆玻璃球，星砂慢慢落下', 180]
  ];
  // 瓶子裡的小世界：地景選一個，住客可以複選
  var BIOMES = [['meadow', '草地'], ['garden', '花園'], ['forest', '森林'], ['city', '微縮城市']];
  var RESIDENTS = [['house', '小屋'], ['rabbit', '兔子'], ['bear', '小熊']];

  /* ───────────── 設定（localStorage warmth.bottle.v1） ───────────── */
  var CFG_KEY = 'warmth.bottle.v1', WX_KEY = 'warmth.bottle.wx';
  var CFG0 = { v: 1, city: null, city2: null, dual: false, src: 'real', skin: 'classic', own: {}, biome: 'meadow', residents: ['house'],
    quality: 'auto', reduce: 'auto', sound: false, clink: true, haptic: true, motion: false, refresh: 30 };
  var REFRESH_CHOICES = [15, 30, 60];
  function cleanCity(c) {
    if (!c || typeof c !== 'object') return null;
    var lat = +c.lat, lon = +c.lon;
    if (!(lat >= -90 && lat <= 90) || !(lon >= -180 && lon <= 180)) return null;
    var o = { name: String(c.name || '').slice(0, 40) || '我的城市', admin: String(c.admin || '').slice(0, 40), country: String(c.country || '').slice(0, 40), lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100, here: !!c.here };
    if (c.auto) o.auto = true;
    if (c.located) o.located = true;
    return o;
  }
  /* ───── 還沒選城市時：依手機設定的國家／地區（時區，其次是語言）帶一座城市 ─────
     只看這台裝置自己的時區和語言設定，不定位、不查 IP、不連網。一個國家只有一個時區的（例如中國、日本）就用首都或最大的城市。
     使用者自己選了城市就不再變；沒選過的話，換了時區（出國）會跟著換。 */
  var REGION_TZ = {
    'Asia/Taipei': ['台北', '台灣', 25.03, 121.57], 'Asia/Shanghai': ['北京', '中國', 39.9, 116.41], 'Asia/Chongqing': ['重慶', '中國', 29.56, 106.55],
    'Asia/Harbin': ['哈爾濱', '中國', 45.8, 126.53], 'Asia/Urumqi': ['烏魯木齊', '中國', 43.83, 87.62], 'PRC': ['北京', '中國', 39.9, 116.41],
    'Asia/Hong_Kong': ['香港', '中國香港', 22.32, 114.17], 'Asia/Macau': ['澳門', '中國澳門', 22.2, 113.54], 'Asia/Singapore': ['新加坡', '新加坡', 1.35, 103.82],
    'Asia/Kuala_Lumpur': ['吉隆坡', '馬來西亞', 3.14, 101.69], 'Asia/Tokyo': ['東京', '日本', 35.68, 139.69], 'Asia/Seoul': ['首爾', '韓國', 37.57, 126.98],
    'Asia/Bangkok': ['曼谷', '泰國', 13.76, 100.5], 'Asia/Manila': ['馬尼拉', '菲律賓', 14.6, 120.98], 'Asia/Jakarta': ['雅加達', '印尼', -6.21, 106.85],
    'Asia/Ho_Chi_Minh': ['胡志明市', '越南', 10.82, 106.63], 'Asia/Saigon': ['胡志明市', '越南', 10.82, 106.63], 'Asia/Kolkata': ['新德里', '印度', 28.61, 77.21],
    'Asia/Calcutta': ['新德里', '印度', 28.61, 77.21], 'Asia/Dubai': ['杜拜', '阿聯', 25.2, 55.27],
    'Europe/London': ['倫敦', '英國', 51.51, -0.13], 'Europe/Paris': ['巴黎', '法國', 48.86, 2.35], 'Europe/Berlin': ['柏林', '德國', 52.52, 13.4],
    'Europe/Madrid': ['馬德里', '西班牙', 40.42, -3.7], 'Europe/Rome': ['羅馬', '義大利', 41.9, 12.5], 'Europe/Amsterdam': ['阿姆斯特丹', '荷蘭', 52.37, 4.9],
    'Europe/Moscow': ['莫斯科', '俄羅斯', 55.76, 37.62], 'America/New_York': ['紐約', '美國', 40.71, -74.01], 'America/Chicago': ['芝加哥', '美國', 41.88, -87.63],
    'America/Denver': ['丹佛', '美國', 39.74, -104.99], 'America/Los_Angeles': ['洛杉磯', '美國', 34.05, -118.24], 'America/Vancouver': ['溫哥華', '加拿大', 49.28, -123.12],
    'America/Toronto': ['多倫多', '加拿大', 43.65, -79.38], 'America/Sao_Paulo': ['聖保羅', '巴西', -23.55, -46.63], 'America/Mexico_City': ['墨西哥城', '墨西哥', 19.43, -99.13],
    'Australia/Sydney': ['雪梨', '澳洲', -33.87, 151.21], 'Australia/Melbourne': ['墨爾本', '澳洲', -37.81, 144.96], 'Australia/Brisbane': ['布里斯本', '澳洲', -27.47, 153.03],
    'Australia/Perth': ['伯斯', '澳洲', -31.95, 115.86], 'Pacific/Auckland': ['奧克蘭', '紐西蘭', -36.85, 174.76]
  };
  // 時區對不到時，看語言設定的地區（zh-TW、ja-JP…）
  var REGION_LANG = { TW: 'Asia/Taipei', CN: 'Asia/Shanghai', HK: 'Asia/Hong_Kong', MO: 'Asia/Macau', SG: 'Asia/Singapore', MY: 'Asia/Kuala_Lumpur', JP: 'Asia/Tokyo', KR: 'Asia/Seoul',
    TH: 'Asia/Bangkok', PH: 'Asia/Manila', ID: 'Asia/Jakarta', VN: 'Asia/Ho_Chi_Minh', IN: 'Asia/Kolkata', AE: 'Asia/Dubai', GB: 'Europe/London', FR: 'Europe/Paris', DE: 'Europe/Berlin',
    ES: 'Europe/Madrid', IT: 'Europe/Rome', NL: 'Europe/Amsterdam', RU: 'Europe/Moscow', US: 'America/New_York', CA: 'America/Toronto', BR: 'America/Sao_Paulo', MX: 'America/Mexico_City',
    AU: 'Australia/Sydney', NZ: 'Pacific/Auckland' };
  var REGION_BARE = { ja: 'JP', ko: 'KR', th: 'TH', vi: 'VN', id: 'ID', ms: 'MY', ru: 'RU', de: 'DE', fr: 'FR', es: 'ES', it: 'IT', nl: 'NL' };
  /** tz：時區（例 Asia/Taipei）；langs：語言清單（例 ['zh-TW']）。都對不到回 null（照舊請使用者自己選） */
  function regionCity(tz, langs) {
    var key = REGION_TZ[tz] ? tz : null;
    (langs || []).some(function (l) {
      if (key) return true;
      var m = /^([a-z]{2,3})(?:-(?:Hant|Hans))?(?:-([A-Z]{2}))?/i.exec(String(l || '')); if (!m) return false;
      var lang = m[1].toLowerCase(), cc = m[2] ? m[2].toUpperCase() : (lang === 'zh' ? (/Hant/i.test(l) ? 'TW' : 'CN') : REGION_BARE[lang]);
      key = REGION_LANG[cc] || null; return !!key;
    });
    var r = key && REGION_TZ[key];
    return r ? cleanCity({ name: r[0], country: r[1], lat: r[2], lon: r[3], auto: true }) : null;
  }
  function deviceRegionCity() {
    var tz = '', langs = [];
    // 只需要時區名稱。支援 Temporal 時不必為了桌面天氣建立整份日期格式器。
    // 每次重新讀取，換時區後不用重開頁面。舊瀏覽器接著走原來的路徑。
    try { if (typeof Temporal !== 'undefined') tz = Temporal.Now.timeZoneId(); } catch (e) { /* 下方再試 */ }
    if (!tz || typeof tz !== 'string') {
      tz = '';
      try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { /* 略過 */ }
    }
    try { var N = typeof navigator !== 'undefined' ? navigator : null; if (N) langs = (N.languages && N.languages.length ? N.languages : [N.language]).filter(Boolean); } catch (e) { /* 略過 */ }
    return regionCity(tz, langs);
  }
  /* ───── 自動定位（yw-locate.js）打開、而且天氣跟著走時的那座城市 ─────
     只讀不寫：這份資料跟身分走、只留在這台裝置，不能混進會同步的 warmth.bottle.v1。 */
  var LOCATE_KEY = 'warmth.local.locate.v1';
  function locatedCity(ls) {
    try {
      var d = JSON.parse((ls || window.localStorage).getItem(LOCATE_KEY) || 'null');
      if (!d || d.v !== 1 || d.on !== true || d.follow === false || !d.city) return null;
      return cleanCity({ name: d.city.name, lat: d.city.lat, lon: d.city.lon, located: true });
    } catch (e) { return null; }
  }
  /** 畫面用的設定：城市先看自動定位，再看使用者自己選的，最後是手機地區 */
  function cleanCfg(o, ls) {
    var c = savedCfg(o), at = locatedCity(ls);
    if (at) { c.mine = c.city; c.city = at; }
    return c;
  }
  /** 存回去用的設定：不含自動定位的城市 */
  function savedCfg(o) {
    var c = {}, k; for (k in CFG0) c[k] = CFG0[k];
    if (o && o.city && o.city.located) o = Object.assign({}, o, { city: null });
    if (!o || typeof o !== 'object') { c.own = {}; c.residents = ['house']; c.city = deviceRegionCity(); return c; }
    c.city = cleanCity(o.city); c.city2 = cleanCity(o.city2);
    if (!c.city || c.city.auto) c.city = deviceRegionCity() || null;   // 沒自己選過：跟著手機的國家／地區
    c.dual = !!o.dual && !!c.city2;
    c.src = o.src === 'neon' ? 'neon' : 'real';
    c.own = {}; if (o.own && typeof o.own === 'object') SKINS.forEach(function (s) { if (o.own[s[0]]) c.own[s[0]] = +o.own[s[0]] || 1; });
    c.skin = SKINS.some(function (s) { return s[0] === o.skin && (s[3] === 0 || c.own[s[0]]); }) ? o.skin : 'classic';
    c.biome = BIOMES.some(function (b) { return b[0] === o.biome; }) ? o.biome : 'meadow';
    c.residents = Array.isArray(o.residents) ? RESIDENTS.map(function (r) { return r[0]; }).filter(function (r) { return o.residents.indexOf(r) >= 0; }) : ['house'];
    c.quality = o.quality === '2d' ? 'eco' : ['auto', 'high', 'eco'].indexOf(o.quality) >= 0 ? o.quality : 'auto';   // 2D 已經拿掉：以前選 2D 的人換成最省電的 3D
    c.reduce = o.reduce === true || o.reduce === false ? o.reduce : 'auto';
    c.sound = !!o.sound; c.clink = o.clink !== false; c.haptic = o.haptic !== false; c.motion = !!o.motion;
    c.refresh = REFRESH_CHOICES.indexOf(+o.refresh) >= 0 ? +o.refresh : 30;
    return c;
  }
  function makeStore(ls, current) {
    const balanceKey = 'warmth.coins', historyKey = 'warmth.coinlog';
    const active = () => !current || current();
    function read(k) { try { return active() ? JSON.parse(ls.getItem(k) || 'null') : null; } catch { return null; } }
    function write(k, v) { try { if (!active()) return false; ls.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }
    function balance(raw) {
      if (raw == null) return 1280;
      return raw.trim() && Number.isSafeInteger(+raw) && +raw >= 0 ? +raw : null;
    }
    function config(raw) {
      const data = raw == null ? {} : JSON.parse(raw);
      if (!data || typeof data !== 'object' || Array.isArray(data) ||
          (data.own != null && (typeof data.own !== 'object' || Array.isArray(data.own)))) throw Error('format');
      return data;
    }
    function encode(data, cfg) {
      // Preserve extensions and ownership of skins unknown to this build.
      return JSON.stringify({...data, ...cfg, own:{...data.own, ...cfg.own}});
    }
    // Local storage has no multi-key transaction. Check the exact snapshots,
    // debit last, and undo only our own writes if storage rejects any key.
    // Never overwrite an intervening change while compensating.
    function commit(changes) {
      const done = [];
      try {
        for (const [key, before, after] of changes) {
          if (!active() || ls.getItem(key) !== before) throw Error('changed');
          if (before === after) continue;
          ls.setItem(key, after);
          done.push([key,before,after]);
          if (ls.getItem(key) !== after) throw Error('write');
        }
        if (!active() || changes.some(([key,,value]) => ls.getItem(key) !== value)) throw Error('changed');
        return {ok:true};
      } catch {
        let restored = true;
        for (const [key, before, after] of done.reverse()) {
          try {
            if (!active()) { restored = false; continue; }
            const seen = ls.getItem(key);
            if (seen === before) continue;
            if (seen !== after) { restored = false; continue; }
            if (before == null) ls.removeItem(key); else ls.setItem(key, before);
            if (ls.getItem(key) !== before) restored = false;
          } catch { restored = false; }
        }
        return {ok:false, err:restored ? 'save' : 'check'};
      }
    }
    var S = {
      cfg: function () { return cleanCfg(read(CFG_KEY), active() ? ls : {getItem: () => null}); },
      update: function (patch) {
        try {
          if (!active()) return {ok:false, err:'profile'};
          const before = ls.getItem(CFG_KEY), data = config(before);
          const cfg = savedCfg({...savedCfg(data), ...patch});
          const result = commit([[CFG_KEY,before,encode(data,cfg)]]);
          return result.ok ? {ok:true,cfg:S.cfg()} : result;
        } catch { return {ok:false,err:'format'}; }
      },
      set: function (patch) { return S.update(patch).cfg || S.cfg(); },
      read: read, write: write,
      coins: function () { try { return active() ? balance(ls.getItem(balanceKey)) : null; } catch { return null; } },
      owned: function (id) { var s = SKINS.filter(function (x) { return x[0] === id; })[0]; return !!s && (s[3] === 0 || !!S.cfg().own[id]); },
      /** Local game tokens only. Re-entering the same redemption is safe. */
      buy: function (id, now, equip) {
        const skin = SKINS.find(item => item[0] === id);
        if (!skin) return {ok:false,err:'unknown'};
        try {
          if (!active()) return {ok:false,err:'profile'};
          const prior = ls.getItem(CFG_KEY), data = config(prior), cfg = savedCfg(data);
          const saved = ls.getItem(balanceKey), coins = balance(saved), price = skin[3];
          if (coins == null) return {ok:false,err:'format'};
          if (price === 0 || cfg.own[id]) {
            const result = equip && cfg.skin !== id ? S.update({skin:id}) : {ok:true};
            return result.ok ? {ok:true,already:true,coins} : result;
          }
          if (coins < price) return {ok:false,err:'coins',need:price-coins,coins};
          const previous = ls.getItem(historyKey), log = previous == null ? [] : JSON.parse(previous);
          if (!Array.isArray(log)) return {ok:false,err:'format'};
          const at = now || Date.now();
          const tx = { id:'W' + at.toString(36).toUpperCase() + '-' + id, at, kind:'shop',
            n:'天氣瓶外觀 · ' + skin[1], amt:-price };
          cfg.own[id] = at;
          if (equip) cfg.skin = id;
          const result = commit([
            [CFG_KEY, prior, encode(data,cfg)],
            [historyKey, previous, JSON.stringify([tx].concat(log).slice(0,40))],
            [balanceKey, saved, String(coins-price)]
          ]);
          return result.ok ? {ok:true,coins:coins-price} : result;
        } catch { return {ok:false,err:'format'}; }
      }
    };
    return S;
  }

  /* ───────────── 天氣資料（Open-Meteo） ───────────── */
  var API = 'https://api.open-meteo.com/v1/forecast', GEO = 'https://geocoding-api.open-meteo.com/v1/search', AIR = 'https://air-quality-api.open-meteo.com/v1/air-quality';
  var STALE_MS = 3 * 36e5;            // 存下來的「現在天氣」最多用這麼久；更舊就改用那份資料裡這個小時的預報
  var MIN_GAP_MS = 60 * 1000;         // 手動重新整理也至少隔這麼久（免費服務，客氣一點）
  var RETRY_MS = [2 * 6e4, 5 * 6e4, 15 * 6e4];
  function locKey(c) { return c ? c.lat.toFixed(2) + ',' + c.lon.toFixed(2) : ''; }
  function forecastUrl(c) {
    return API + '?latitude=' + c.lat.toFixed(2) + '&longitude=' + c.lon.toFixed(2) +
      '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,precipitation,wind_speed_10m,wind_gusts_10m,is_day,cloud_cover' +
      '&hourly=temperature_2m,precipitation_probability,precipitation,weather_code,is_day' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset' +
      '&past_days=1&forecast_days=7&timeformat=unixtime&timezone=auto';
  }
  function airUrl(c) { return AIR + '?latitude=' + c.lat.toFixed(2) + '&longitude=' + c.lon.toFixed(2) + '&current=dust&timeformat=unixtime&timezone=auto'; }
  function geoUrl(q) { return GEO + '?name=' + encodeURIComponent(q) + '&count=8&language=zh&format=json'; }
  // Open-Meteo 的時間：timeformat=unixtime 時是秒；萬一是 ISO 字串（當地時間）就用 utc_offset_seconds 換回來
  function tms(v, off) {
    if (typeof v === 'number') return v * 1000;
    if (typeof v === 'string') { var m = /^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d):(\d\d))?/.exec(v); if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) - (off || 0) * 1000; }
    return NaN;
  }
  var num = function (v) { return typeof v === 'number' && isFinite(v) ? v : null; };
  /** 把 Open-Meteo 的回應整理成小小的一份（只留用得到的；逐時留前 3 小時到後 48 小時）。格式不對回 null，不猜。 */
  function parseForecast(j, now) {
    if (!j || typeof j !== 'object' || j.error || !j.current || typeof j.current !== 'object') return null;
    var off = +j.utc_offset_seconds || 0, cu = j.current, code = num(cu.weather_code), temp = num(cu.temperature_2m);
    if (code == null || temp == null) return null;
    var out = { off: off, tz: String(j.timezone || ''), cur: { t: tms(cu.time, off), temp: temp, feels: num(cu.apparent_temperature), hum: num(cu.relative_humidity_2m), code: code, precip: num(cu.precipitation) || 0, wind: num(cu.wind_speed_10m) || 0, gust: num(cu.wind_gusts_10m) || 0, isDay: cu.is_day == null ? null : cu.is_day ? 1 : 0, cloud: num(cu.cloud_cover) }, hourly: [], daily: [] };
    if (!isFinite(out.cur.t)) out.cur.t = now;
    var h = j.hourly;
    if (h && Array.isArray(h.time)) for (var i = 0; i < h.time.length; i++) {
      var t = tms(h.time[i], off); if (!isFinite(t) || t < now - 4 * 36e5 || t > now + 48 * 36e5) continue;
      var ht = num(h.temperature_2m && h.temperature_2m[i]), hc = num(h.weather_code && h.weather_code[i]);
      if (ht == null || hc == null) continue;
      out.hourly.push({ t: t, temp: ht, pop: num(h.precipitation_probability && h.precipitation_probability[i]), precip: num(h.precipitation && h.precipitation[i]) || 0, code: hc, isDay: h.is_day && h.is_day[i] != null ? (h.is_day[i] ? 1 : 0) : null });
    }
    var d = j.daily;
    if (d && Array.isArray(d.time)) for (var k = 0; k < d.time.length; k++) {
      var dt = tms(d.time[k], off), hi = num(d.temperature_2m_max && d.temperature_2m_max[k]), lo = num(d.temperature_2m_min && d.temperature_2m_min[k]), dc = num(d.weather_code && d.weather_code[k]);
      if (!isFinite(dt) || hi == null || lo == null || dc == null) continue;
      out.daily.push({ t: dt, hi: hi, lo: lo, code: dc, pop: num(d.precipitation_probability_max && d.precipitation_probability_max[k]), sunrise: tms(d.sunrise && d.sunrise[k], off), sunset: tms(d.sunset && d.sunset[k], off) });
    }
    return out;
  }
  function parseDust(j) { var v = j && j.current ? num(j.current.dust) : null; return v; }
  function parseGeo(j) {
    var L0 = j && Array.isArray(j.results) ? j.results : [];
    return L0.map(function (r) { return cleanCity({ name: r.name, admin: r.admin1 || '', country: r.country || '', lat: r.latitude, lon: r.longitude }); }).filter(Boolean);
  }
  // 那一刻前後的日出、日落（毫秒）
  function sunTimes(data, now) {
    var D = (data && data.daily) || [], best = null;
    for (var i = 0; i < D.length; i++) { var d = D[i]; if (!(d.sunrise > 0) || !(d.sunset > 0)) continue; if (!best || Math.abs((d.sunrise + d.sunset) / 2 - now) < Math.abs((best.sunrise + best.sunset) / 2 - now)) best = d; }
    return best ? { sunrise: best.sunrise, sunset: best.sunset } : { sunrise: 0, sunset: 0 };
  }
  // 離現在最近的那一格逐時預報（差超過一小時就當作沒有）
  function hourAt(data, now) { var H = (data && data.hourly) || [], best = null; for (var i = 0; i < H.length; i++) if (Math.abs(H[i].t - now) <= 36e5 && (!best || Math.abs(H[i].t - now) < Math.abs(best.t - now))) best = H[i]; return best; }
  /** 現在畫面該顯示什麼。entry＝存下來的那份 { at, data, dust, err }；回傳
      { status:'live'|'offline'|'empty', source:'current'|'forecast'|null, at, age, snap, state, look 用的 ctx, hourly, daily, err }
      live：資料還新（at 之後沒超過 fresh 毫秒）而且上次更新沒有失敗；offline：上次更新失敗或資料過期，用存下來的；empty：什麼都沒有。 */
  function view(entry, now, freshMs) {
    if (!entry || !entry.data || !entry.data.cur) return { status: 'empty', source: null, at: 0, age: Infinity, snap: null, state: null, hourly: [], daily: [], err: entry && entry.err || '' };
    var data = entry.data, age = now - entry.at, ST = sunTimes(data, now), recent = (data.hourly || []).filter(function (h) { return h.t <= now && h.t > now - 4 * 36e5; }).map(function (h) { return { t: h.t, precip: h.precip }; });
    var failed = !!entry.err, fresh = age <= (freshMs || 30 * 6e4) + 5 * 6e4, status = !failed && fresh ? 'live' : 'offline';
    var snap = null, source = null;
    if (age <= STALE_MS) {
      snap = { code: data.cur.code, precip: data.cur.precip, wind: data.cur.wind, gust: data.cur.gust, cloud: data.cur.cloud, isDay: age <= 20 * 6e4 ? data.cur.isDay : null, temp: data.cur.temp, feels: data.cur.feels, hum: data.cur.hum, dust: entry.dust == null ? null : entry.dust };
      source = 'current';
    } else {
      var h = hourAt(data, now);
      if (h) { snap = { code: h.code, precip: h.precip, wind: 0, gust: 0, cloud: null, isDay: null, temp: h.temp, feels: null, hum: null, dust: null }; source = 'forecast'; }
    }
    var out = { status: status, source: source, at: entry.at, age: age, snap: snap, state: null, hourly: (data.hourly || []).filter(function (x) { return x.t + 36e5 > now; }).slice(0, 25), daily: (data.daily || []).filter(function (x) { return x.t + 864e5 > now - 36e5; }).slice(0, 7), err: entry.err || '', sunrise: ST.sunrise, sunset: ST.sunset, off: typeof data.off === 'number' ? data.off : null };
    if (snap) { snap.sunrise = ST.sunrise; snap.sunset = ST.sunset; snap.recent = recent; out.state = deriveState(snap, now); out.tip = tip(out.state.id, snap, now); }
    return out;
  }
  /** 要不要去問一次伺服器。 */
  function shouldRefresh(entry, now, intervalMin, force) {
    if (!entry || !entry.at) return !(entry && entry.tried && now - entry.tried < retryGap(entry));
    if (entry.tried && entry.err && now - entry.tried < retryGap(entry)) return false;       // 剛失敗過：照退避時間等
    if (force) return now - Math.max(entry.at, entry.tried || 0) >= MIN_GAP_MS;
    return now - entry.at >= clamp(+intervalMin || 30, 15, 60) * 6e4;
  }
  function retryGap(entry) { return RETRY_MS[Math.min(RETRY_MS.length - 1, Math.max(0, (entry.fails || 1) - 1))]; }
  /** 天氣資料的讀取與快取。env：{ fetch(url) → Promise<{ ok, status, json() }>, now() → 毫秒, store（makeStore 的結果）, online() → bool } */
  function makeWeather(env) {
    var mem = null, flying = Object.create(null), subs = [];
    function all() { if (!mem) { var o = env.store.read(WX_KEY); mem = o && typeof o === 'object' ? o : {}; } return mem; }
    function save() {
      var o = all(), ks = Object.keys(o);
      if (ks.length > 4) ks.sort(function (a, b) { return (o[a].seen || o[a].at || 0) - (o[b].seen || o[b].at || 0); }).slice(0, ks.length - 4).forEach(function (k) { delete o[k]; });
      env.store.write(WX_KEY, o);
    }
    function emit(key) { subs.slice().forEach(function (fn) { try { fn(key); } catch (e) { /* 略過 */ } }); }
    // One deadline covers request headers and the body. A transport ignoring
    // AbortSignal must not keep the entry in flight or commit a late result.
    var air = Object.create(null), queries = new Set();
    var timeout = Number(env.timeoutMs) > 0 ? Number(env.timeoutMs) : 12000;
    function profile() { return !env.current || env.current(); }
    function getJson(url, signal) {
      var controller = typeof AbortController === 'function' ? new AbortController() : null;
      var done = false, timer, resolve, reject;
      var promise = new Promise(function (ok, fail) { resolve = ok; reject = fail; });
      function finish(err, value) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (signal) signal.removeEventListener('abort', cancel);
        if (err) reject(err); else resolve(value);
      }
      function stop(name) {
        if (done) return;
        var e = new Error(name);
        e.name = name;
        finish(e);
        if (controller) controller.abort();
      }
      function cancel() { stop('AbortError'); }
      if ((signal && signal.aborted) || !profile()) cancel();
      else {
        if (signal) signal.addEventListener('abort', cancel, { once: true });
        timer = setTimeout(function () { stop('TimeoutError'); }, timeout);
        Promise.resolve().then(function () {
          if (done) return;
          return env.fetch(url, controller ? { signal: controller.signal } : {});
        }).then(async function (r) {
          if (done) return;
          var data;
          try { data = await r.json(); } catch (e) { if (r.ok) throw e; }
          if (!r.ok || (data && data.error)) {
            var error = new Error('HTTP ' + r.status);
            error.status = r.status;
            error.limit = r.status === 429 || /limit/i.test((data && data.reason) || '');
            throw error;
          }
          finish(null, data);
        }).catch(function (e) { finish(e || new Error('network')); });
      }
      return { result: promise, cancel: cancel };
    }
    function stopRequest(table, key) {
      var request = table[key];
      if (!request) return;
      delete table[key];
      request.cancel();
    }
    function stopPlace(key) {
      stopRequest(flying, key);
      stopRequest(air, key);
    }
    function updateAir(city, key) {
      stopRequest(air, key);
      var request = air[key] = getJson(airUrl(city));
      request.result.then(function (reply) {
        if (air[key] !== request || !profile()) return;
        var value = parseDust(reply), entry = all()[key];
        if (!entry || value == null) return;
        entry.dust = value;
        entry.dustAt = env.now();
        save();
        emit(key);
      }).catch(function () { /* An optional reading never invalidates the forecast. */ })
        .finally(function () { if (air[key] === request) delete air[key]; });
    }
    var W = {
      entry: function (city) { return city && profile() ? all()[locKey(city)] || null : null; },
      view: function (city, intervalMin) { return view(W.entry(city), env.now(), clamp(+intervalMin || 30, 15, 60) * 6e4); },
      on: function (fn) { subs.push(fn); return function () { var i = subs.indexOf(fn); if (i >= 0) subs.splice(i, 1); }; },
      /** Failure leaves the last usable reading available offline. */
      refresh: function (city, opts) {
        opts = opts || {};
        var now = env.now(), iv = opts.interval || 30;
        if (!city || !profile()) return Promise.resolve(view(null, now));
        var key = locKey(city), cur = W.entry(city);
        if (flying[key]) return flying[key].promise;
        if (!shouldRefresh(cur, now, iv, opts.force)) return Promise.resolve(W.view(city, iv));
        function fail(err) {
          var o = all(), e = o[key] || (o[key] = { at: 0, data: null });
          e.tried = env.now();
          e.fails = (e.fails || 0) + 1;
          e.err = err && err.limit ? 'limit' : (env.online && !env.online()) ? 'offline'
            : err && err.name === 'TimeoutError' ? 'timeout' : 'network';
          save(); emit(key); return W.view(city, iv);
        }
        if (env.online && !env.online()) return Promise.resolve(fail(null));
        var request = flying[key] = getJson(forecastUrl(city));
        // 自動定位的城市：關掉或已經到別的城市之後才回來的不收，不然那座城市的約略座標又會被存下來
        function active() { return flying[key] === request && profile() && (!city.located || !env.located || env.located() === key); }
        request.promise = request.result.then(function (j) {
          if (!active()) return W.view(city, iv);
          var t = env.now(), data = parseForecast(j, t);
          if (!data) throw new Error('format');
          var o = all(), prev = o[key] || {};
          o[key] = { at: t, seen: t, data: data, dust: prev.dust == null || t - (prev.dustAt || 0) > 3 * 36e5 ? null : prev.dust, dustAt: prev.dustAt || 0, tried: t, fails: 0, err: '' };
          save(); emit(key);
          if (active()) updateAir(city, key);
          return W.view(city, iv);
        }).catch(function (e) {
          return active() && e.name !== 'AbortError' ? fail(e) : W.view(city, iv);
        }).finally(function () { if (flying[key] === request) delete flying[key]; });
        return request.promise;
      },
      search: function (q, opts) {
        q = String(q || '').trim(); if (!q || !profile()) return Promise.resolve([]);
        var request = getJson(geoUrl(q), opts && opts.signal);
        queries.add(request);
        return request.result.then(function (data) { return profile() ? parseGeo(data) : []; })
          .finally(function () { queries.delete(request); });
      },
      forget: function (city) {
        if (!city || !profile()) return;
        var key = locKey(city);
        stopPlace(key);
        delete all()[key];
        save();
        emit(key);
      },
      cancel: function () {
        Object.keys(flying).forEach(stopPlace);
        Object.keys(air).forEach(stopPlace);
        queries.forEach(function (q) { q.cancel(); });
        queries.clear();
      },
      _reset: function () {
        // A storage event in another window may replace or remove just one
        // place. Preserve independent requests for other places.
        var prior = mem;
        mem = null;
        if (!profile()) { W.cancel(); return; }
        if (!prior) return;
        var next = all();
        Object.keys(flying).concat(Object.keys(air)).forEach(function (key) {
          if (JSON.stringify(prior[key]) !== JSON.stringify(next[key])) stopPlace(key);
        });
      }
    };
    return W;
  }

  /* ───────────── 新霓市（餘溫裡的虛構城市）：來源是 warmth.neon.save ───────────── */
  var NEON_MAP = { clear: 'clear', cloudy: 'overcast', rain: 'drizzle', storm: 'rain', snow: 'snow', fog: 'fog', rainbow: 'rainbow', meteor: 'night' };
  function neonView(save) {
    if (!save || save.v !== 1 || typeof save.min !== 'number') return { status: 'empty', fictional: true };
    var min = ((save.min % 1440) + 1440) % 1440, h = min / 60, night = h < 5.5 ? 1 : h < 6.5 ? 1 - (h - 5.5) : h < 18.5 ? 0 : h < 19.5 ? h - 18.5 : 1;
    var id = NEON_MAP[save.wx] || 'clear';
    if (id === 'clear' && night >= 1) id = 'night';
    else if (id === 'clear' && h >= 5.8 && h < 6.8) id = 'sunrise';
    else if (id === 'clear' && h >= 18.2 && h < 19.2) id = 'sunset';
    return { status: 'live', fictional: true, state: { id: id, k: 0.8, why: 'neon' }, night: night, sunF: clamp((h - 6) / 13, 0, 1), sunEl: h >= 6 && h <= 19 ? 62 * Math.sin(Math.PI * (h - 6) / 13) : -20, day: +save.day || 1, clock: p2(Math.floor(h)) + ':' + p2(Math.floor(min % 60)), meteor: save.wx === 'meteor' };
  }

  /* ───────────── 預覽：一定有期限，時間到回到即時天氣 ───────────── */
  var PREVIEW_MS = 12000;
  function makePreview(nowFn) {
    var cur = null;
    return {
      start: function (id, ms) { if (!STATE_NAME[id]) return false; cur = { id: id, until: nowFn() + (ms || PREVIEW_MS) }; return true; },
      stop: function () { cur = null; },
      /** 現在在預覽哪一種（過期就是 null） */
      active: function () { if (cur && nowFn() >= cur.until) cur = null; return cur ? cur.id : null; },
      left: function () { return cur ? Math.max(0, cur.until - nowFn()) : 0; }
    };
  }

  /* ───────────── 文字 ───────────── */
  function hhmm(ms, off) { var d = off == null ? new Date(ms) : new Date(ms + off * 1000); return off == null ? p2(d.getHours()) + ':' + p2(d.getMinutes()) : p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()); }
  /** 「最後更新」的寫法：今天只寫時間，昨天寫「昨天 HH:MM」，更早寫日期 */
  function stamp(at, now) {
    if (!at) return '';
    var a = new Date(at), n = new Date(now), d0 = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime(), t = p2(a.getHours()) + ':' + p2(a.getMinutes());
    if (at >= d0) return t;
    if (at >= d0 - 864e5) return '昨天 ' + t;
    return (a.getMonth() + 1) + '/' + a.getDate() + ' ' + t;
  }
  /** 狀態列那一行字：即時／離線／沒有資料 */
  function statusLine(v, now) {
    if (v && v.status === 'empty' && v.err === 'timeout') return '天氣服務回應逾時，稍後再試';
    if (!v || v.status === 'empty') return v && v.err === 'limit' ? '天氣服務今天的查詢額度用完了' : v && (v.err === 'offline' || v.err === 'network') ? '連不上天氣服務' : '還沒有天氣資料';
    var s = stamp(v.at, now);
    if (v.status === 'live') return '即時天氣 · ' + s + ' 更新';
    return '離線 · 最後更新 ' + s + (v.source === 'forecast' ? '（顯示那時的預報）' : '');
  }
  function cityLabel(c) { return c ? (c.here ? '目前位置' : c.name) : ''; }

  /* ───────────── 收藏（IndexedDB warmth-bottle／shots；只在瀏覽器裡用） ───────────── */
  var SHOT_MAX = 24;
  function makeShots(idb, current) {
    let connected;
    const active = () => !current || current();
    function db() {
      if (connected) return connected;
      const opened = new Promise((resolve, reject) => {
        if (!active()) throw Error('profile');
        let blocked = false;
        const request = idb.open('warmth-bottle', 1);
        request.onupgradeneeded = () => {
          if (!active() || blocked) { request.transaction.abort(); return; }
          request.result.createObjectStore('shots', {keyPath:'id'});
        };
        request.onblocked = () => { blocked = true; reject(Error('blocked')); };
        request.onerror = () => reject(request.error || Error('open'));
        request.onsuccess = () => {
          const connection = request.result;
          if (!active() || blocked) { connection.close(); reject(Error('profile')); return; }
          connection.onclose = () => { if (connected === opened) connected = null; };
          connection.onversionchange = () => { connection.close(); connection.onclose(); };
          resolve(connection);
        };
      });
      connected = opened;
      opened.catch(() => { if (connected === opened) connected = null; });
      return opened;
    }
    async function tx(mode, fn) {
      const connection = await db();
      return new Promise((resolve, reject) => {
        if (!active()) throw Error('profile');
        const transaction = connection.transaction('shots',mode);
        let reply, error;
        const abort = reason => {
          error = reason;
          try { transaction.abort(); } catch { reject(error); }
        };
        transaction.onabort = () => reject(error || transaction.error || Error('aborted'));
        transaction.oncomplete = () => active() ? resolve(reply?.result) : reject(Error('profile'));
        try { reply = fn(transaction.objectStore('shots'), abort); }
        catch (e) { abort(e); }
      });
    }
    return {
      max: SHOT_MAX,
      close() {
        const opening = connected;
        connected = null;
        opening?.then(d => d.close(), () => {});
      },
      async list() {
        const rows = await tx('readonly', store => store.getAll());
        return rows.sort((a,b) => b.at - a.at);
      },
      // Keep the existing store and cap. A new snapshot may replace only
      // the specific entry the user reviewed, within the same transaction.
      async add(o, replaceId) {
        if (replaceId != null && (typeof replaceId !== 'string' || !replaceId)) throw Error('invalid');
        var rec = { id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), at: Date.now(), img: String(o.img || ''), state: o.state || '', name: o.name || '', city: o.city || '', temp: o.temp == null ? null : +o.temp, skin: o.skin || 'classic', preview: !!o.preview, fictional: !!o.fictional };
        if (!/^data:image\/(png|jpeg|webp);base64,/.test(rec.img) || rec.img.length > 400000) return Promise.reject(new Error('image'));
        await tx('readwrite', (store, abort) => {
          const count = store.count();
          count.onsuccess = () => {
            if (!active()) return abort(Error('profile'));
            if (count.result < SHOT_MAX) { store.add(rec); return; }
            if (count.result > SHOT_MAX || !replaceId) return abort(Error('full'));
            const chosen = store.count(replaceId);
            chosen.onsuccess = () => {
              if (!active()) return abort(Error('profile'));
              if (chosen.result !== 1) return abort(Error('changed'));
              store.delete(replaceId);
              store.add(rec);
            };
          };
        });
        return rec;
      },
      remove(id) { return tx('readwrite', store => store.delete(id)); }
    };
  }

  return {
    STATES: STATES, STATE_NAME: STATE_NAME, SIGNATURE: SIGNATURE, SKINS: SKINS, BIOMES: BIOMES, RESIDENTS: RESIDENTS, REFRESH_CHOICES: REFRESH_CHOICES,
    LOOKS: LOOKS, NUM_KEYS: NUM_KEYS, COL_KEYS: COL_KEYS, CFG_KEY: CFG_KEY, WX_KEY: WX_KEY, LOCATE_KEY: LOCATE_KEY, STALE_MS: STALE_MS, MIN_GAP_MS: MIN_GAP_MS, PREVIEW_MS: PREVIEW_MS,
    clamp: clamp, lerp: lerp, sstep: sstep, rgb: rgb, hex: hex, mix3: mix3,
    wmoName: wmoName, wmoGlyph: wmoGlyph, moon: moon, sun: sun, deriveState: deriveState, tip: tip,
    lookFor: lookFor, neutralLook: neutralLook, blendLook: blendLook, cloneLook: cloneLook,
    cleanCfg: cleanCfg, savedCfg: savedCfg, locatedCity: locatedCity, cleanCity: cleanCity, regionCity: regionCity, makeStore: makeStore, makeWeather: makeWeather, makePreview: makePreview, makeShots: makeShots,
    locKey: locKey, forecastUrl: forecastUrl, airUrl: airUrl, geoUrl: geoUrl, parseForecast: parseForecast, parseGeo: parseGeo, parseDust: parseDust,
    view: view, shouldRefresh: shouldRefresh, sunTimes: sunTimes, neonView: neonView, statusLine: statusLine, stamp: stamp, hhmm: hhmm, cityLabel: cityLabel
  };
});
