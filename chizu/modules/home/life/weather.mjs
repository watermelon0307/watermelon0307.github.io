// 天氣：衣櫃（今天穿什麼）、旅行（帶什麼）、花園共用。資料來自 open-meteo.com，只送出地名或約一公里精度的座標；純本機模式不連。
//   await forecast(spot, { from, to })→[{ date, low, high, rain, code, text, icon, past? }]　await findSpots('台中')→[{ name, area, lat, lng, tz }]
//   homeSpot()→平常在的地方　await askSpot()→讓使用者選地方　useWeather(spot, { from, to })→{ state, days, error, again, allow }
//   第一次要連出去之前先問：設定 weather.on 沒打開時 useWeather 的 state 是 'ask'，畫面放 <WeatherAsk w=${w} />；forecast 丟 e.code === 'ask'（有存過的照樣給）
import { html, useEffect, useState } from '../../../core/lib.mjs';
import { db } from '../../../core/db.mjs';
import { settings } from '../../../core/settings.mjs';
import { addDays, addMonths, daysOf, diffDays, localTz, today } from '../../../core/time.mjs';
import { Btn, Icon, Input, List, Row, Spinner, dialog, loadCSS } from '../../../core/ui.mjs';

loadCSS(new URL('./life.css', import.meta.url).href);
const TEXT = { 0: '晴', 1: '大致晴朗', 2: '多雲時晴', 3: '陰', 45: '有霧', 48: '有霧', 51: '毛毛雨', 53: '毛毛雨', 55: '毛毛雨', 56: '凍雨', 57: '凍雨', 61: '小雨', 63: '下雨', 65: '大雨', 66: '凍雨', 67: '凍雨', 71: '小雪', 73: '下雪', 75: '大雪', 77: '米雪', 80: '短暫陣雨', 81: '陣雨', 82: '強陣雨', 85: '陣雪', 86: '大陣雪', 95: '雷雨', 96: '雷雨夾冰雹', 99: '雷雨夾冰雹' };
export const isSnow = (c) => (c >= 71 && c <= 77) || c === 85 || c === 86;
export const isWet = (d) => !!d && ((d.rain ?? 0) >= 50 || (d.code >= 51 && !isSnow(d.code)));
export const iconFor = (c) => (c === 0 || c === 1 ? 'sun' : c === 2 ? 'cloud-sun' : c === 3 ? 'cloud' : c === 45 || c === 48 ? 'cloud-fog' : isSnow(c) ? 'cloud-snow' : c >= 95 ? 'cloud-lightning' : 'cloud-rain');
export const FRESH = 3600000;                                                       // 一小時內查過的直接用，不重複問
const AHEAD = 15, KEY = 'life.weather';

const OK = 'weather.on';
/** 使用者答應過查天氣沒有。沒答應就不連，範例資料與別人給的行程也一樣 */
export const mayAsk = () => settings.peek(OK) === true;
export const allowWeather = (on = true) => settings.set(OK, on);

export const homeSpot = () => settings.get('weather.spot', null);
/** 名稱另外存一份：自動化的「查天氣」讀的是 weather.place */
export function setHomeSpot(spot) { settings.set('weather.spot', spot); settings.set('weather.place', spot?.name || ''); }

async function getJSON(url, query, signal) {
  if (settings.peek('ai.localOnly', false)) throw new Error('純本機模式開著，不會連出去查天氣。');
  const { request } = await import('../../../connect/http.mjs');
  return (await request(url, { query, as: 'json', timeout: 15, signal, name: '天氣服務（open-meteo.com）' })).data;
}
const round = (n, k = 100) => Math.round(n * k) / k;

export async function findSpots(name, signal) {
  const q = name.trim().replace(/臺/g, '台'); if (!q) return [];
  for (const word of [...new Set([q, q.replace(/[市縣區鄉鎮]$/, '')])].filter((x) => x.length > 1)) {
    const list = (await getJSON('https://geocoding-api.open-meteo.com/v1/search', { name: word, count: 8, language: 'zh', format: 'json' }, signal))?.results || [];
    if (list.length) return list.map((r) => ({ name: r.name, area: [r.admin1, r.country].filter((x) => x && x !== r.name).join('・'), lat: round(r.latitude), lng: round(r.longitude), tz: r.timezone, iso: r.country_code })).sort((a, b) => (b.tz === localTz()) - (a.tz === localTz()));
  }
  return [];
}
const days = (j) => (j?.daily?.time || []).map((date, i) => { const d = j.daily, r = (v) => (v === null || v === undefined ? null : Math.round(v)), code = d.weather_code?.[i] ?? null; return { date, code, text: TEXT[code] || '', icon: iconFor(code), high: r(d.temperature_2m_max?.[i]), low: r(d.temperature_2m_min?.[i]), rain: r(d.precipitation_probability_max?.[i]), mm: d.precipitation_sum?.[i] ?? null }; });

/** 兩週內是預報；更遠的拿去年同一段日子當參考（past:true） */
async function ask(spot, from, to, signal) {
  const near = to <= addDays(today(), AHEAD), point = { latitude: round(spot.lat), longitude: round(spot.lng), timezone: 'auto' };
  if (near) return days(await getJSON('https://api.open-meteo.com/v1/forecast', { ...point, start_date: from, end_date: to, daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum' }, signal));
  const back = (d) => addMonths(d, -12 * Math.max(1, Math.ceil((diffDays(today(), to) + 6) / 365)));
  const old = days(await getJSON('https://archive-api.open-meteo.com/v1/archive', { ...point, start_date: back(from), end_date: back(to), daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum' }, signal)), dates = daysOf(from, to);
  return old.slice(0, dates.length).map((d, i) => ({ ...d, date: dates[i], past: true, rain: d.mm > 1 ? 60 : 10 }));
}
/** 查過的存起來：沒有網路時拿上次的，at 是什麼時候查的 */
export async function forecast(spot, { from = today(), to = from, signal } = {}) {
  const key = `${round(spot.lat)},${round(spot.lng)}:${from}:${to}`, all = (await db.kvGet(KEY)) || {}, hit = all[key];
  if (hit && (Date.now() - hit.at < FRESH || !mayAsk())) return hit.days;
  if (!mayAsk()) throw Object.assign(new Error('還沒打開「查天氣」。'), { code: 'ask' });
  try {
    const got = await ask(spot, from, to, signal); if (!got.length) throw new Error('天氣服務沒有這個地方的資料。');
    await db.kvSet(KEY, { ...Object.fromEntries(Object.entries(all).sort((a, b) => b[1].at - a[1].at).slice(0, 40)), [key]: { at: Date.now(), days: got } }); return got;
  } catch (e) { if (hit) return hit.days; throw e; }
}
export function useWeather(spot, { from = today(), to = from } = {}) {
  const on = settings.get(OK);
  const [s, set] = useState({ state: spot ? 'loading' : 'none', days: [] }), [turn, setTurn] = useState(0);
  useEffect(() => {
    if (!spot) { set({ state: 'none', days: [] }); return; }
    const ac = new AbortController(); set((o) => ({ ...o, state: 'loading' }));
    forecast(spot, { from, to, signal: ac.signal }).then((d) => set({ state: 'ok', days: d }), (e) => { if (!ac.signal.aborted) set({ state: e.code === 'ask' ? 'ask' : 'bad', days: [], error: e.message }); });
    return () => ac.abort();
  }, [spot?.lat, spot?.lng, from, to, turn, on]);
  return { ...s, again: () => setTurn((n) => n + 1), allow: () => allowWeather() };
}
/** 還沒答應時放在天氣該在的地方：一顆按鈕，旁邊說會送出什麼 */
export const WeatherAsk = ({ w, children = '看這幾天的天氣' }) => (w.state === 'ask' ? html`<p class="lf-sky"><${Btn} size="s" icon="cloud-sun" onClick=${w.allow}>${children}</${Btn}><span>會把大概的位置送到 open-meteo.com</span></p>` : null);

/** 選地方：打地名再上網找。回傳地方；沒選回 undefined */
export const askSpot = ({ title = '你在哪個城市', value = '', save = true } = {}) => dialog(({ close }) => html`<${SpotForm} close=${close} value=${value} save=${save} />`, { title, size: 's' }).done;
function SpotForm({ close, value, save }) {
  const [q, setQ] = useState(value), [list, setList] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const go = async () => { if (!q.trim()) return; setBusy(true); setErr(''); try { setList(await findSpots(q)); } catch (e) { setErr(e.message); } setBusy(false); };
  const pick = (s) => { if (save) { setHomeSpot(s); allowWeather(); } close(s); };
  return html`<div class="lf-pick"><${Input} value=${q} auto icon="map-pin" placeholder="例如：台中、東京" aria-label="城市" onInput=${setQ} onEnter=${go} end=${html`<${Btn} size="s" busy=${busy} onClick=${go}>找</${Btn}>`} />
    ${busy && !list && html`<${Spinner} />`}${err && html`<p class="cz-err" role="alert">${err}</p>`}
    ${list && (list.length ? html`<${List}>${list.map((s) => html`<${Row} key=${s.lat + ',' + s.lng} icon="map-pin" title=${s.name} sub=${s.area} onClick=${() => pick(s)} />`)}</${List}>` : html`<p class="cz-dim">找不到這個地名，換個寫法試試。</p>`)}
    <p class="lf-hint"><${Icon} n="info" /><span>按「找」會把地名送到 open-meteo.com；選好之後，看天氣時也會問它那裡的天氣。只送地名和大概的位置。</span></p></div>`;
}
