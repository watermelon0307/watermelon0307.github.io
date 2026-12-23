// 對外讀取：天氣、任意網址、訂閱來源。送出請求一律走 connect/http.mjs，失敗的原因（沒網路、對方沒開放、帳密錯）說法才會一致。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { db } from '../../core/db.mjs';
import { dateOf } from '../../core/time.mjs';
import { defineNode } from '../registry.mjs';
import { hostOf } from './perms.mjs';
import { pointOf } from './triggers.mjs';
import { bullets, clampNum, clip, show, fail, toText, hasVar, joinParts, dayTitle, num, sizeText, oneLine, asList } from './util.mjs';

// ---------- 天氣 ----------
const WMO = { 0: '晴', 1: '大致晴朗', 2: '多雲時晴', 3: '陰', 45: '有霧', 48: '有霧', 51: '毛毛雨', 53: '毛毛雨', 55: '毛毛雨', 56: '凍雨', 57: '凍雨', 61: '小雨', 63: '下雨', 65: '大雨', 66: '凍雨', 67: '凍雨', 71: '小雪', 73: '下雪', 75: '大雪', 77: '米雪', 80: '短暫陣雨', 81: '陣雨', 82: '強陣雨', 85: '陣雪', 86: '大陣雪', 95: '雷雨', 96: '雷雨夾冰雹', 99: '雷雨夾冰雹' };
const WET = (c) => c >= 51 && c !== 77 && !(c >= 71 && c <= 75) && c !== 85 && c !== 86;
const WEATHER = '天氣服務（open-meteo.com）';
const FORECAST = { date: '2026-12-24', weather: '短暫陣雨', high: 21, low: 16, rain: 60, mm: 3.2, uv: 4, sunrise: '06:32', sunset: '17:11' };
const getJSON = async (url, query, signal) => { const { request } = await import('../../connect/http.mjs'); return (await request(url, { query, as: 'json', timeout: 15, signal, name: WEATHER })).data; };
// 同一個地名很多地方都有，優先挑使用者所在的時區；查過的記下來，不用每次都問
const variants = (s) => { const t = s.trim(), out = [t], bare = t.replace(/^(台灣|臺灣)/, ''); out.push(bare, bare.replace(/[市縣區鄉鎮]$/, ''), bare.replace(/臺/g, '台'), bare.replace(/台/g, '臺')); const m = /^(.{2,3}[市縣])(.+)$/.exec(bare); if (m) out.push(m[2], m[1].replace(/[市縣]$/, '')); return [...new Set(out.filter((x) => x && x.length > 1))]; };
async function geocode(name, signal) {
  const key = 'flow.geo', known = (await db.kvGet(key)) || {}; if (known[name]) return known[name]; const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  for (const q of variants(name)) {
    const list = (await getJSON('https://geocoding-api.open-meteo.com/v1/search', { name: q, count: 10, language: 'zh', format: 'json' }, signal))?.results || []; if (!list.length) continue;
    const best = list.find((r) => r.timezone === zone) || list[0], hit = { lat: best.latitude, lng: best.longitude, name: best.name, area: [best.admin1, best.country].filter((x) => x && x !== best.name).join('、') }; await db.kvSet(key, { ...Object.fromEntries(Object.entries(known).slice(-80)), [name]: hit }); return hit;
  }
  throw fail(`查不到「${clip(name, 16)}」這個地方。換個寫法，例如「台中」「東京」，或直接填座標「24.14,120.68」。`, 'notfound');
}
const home = () => String(settings.peek('weather.place', '') || settings.peek('places.home', '') || '').trim();
async function spotOf(place, signal) {
  const own = place ?? ''; const p = typeof own === 'object' || typeof own === 'string' ? pointOf({ place: own }) : null; if (p) return p;
  const o = typeof own === 'string' && store.peek(own); const name = (o ? o.address || o.title : typeof own === 'object' ? own.address || own.title || own.name : String(own)).trim() || home(); if (!name) throw fail('還沒填地點，例如「台北」。'); const g = await geocode(name, signal); return { ...g, name: o?.title || g.name };
}
const dayLine = (d, i, rel) => `${rel ? dayTitle(d.date) : i === 0 ? '今天' : dayTitle(d.date)}：${d.weather}，${d.low}–${d.high}°C${d.rain !== null ? `，降雨 ${d.rain}%` : ''}`;
defineNode({
  type: 'weather.forecast', name: '查天氣', desc: '某個地方未來幾天的天氣', icon: 'cloud-sun', group: 'data', keywords: '天氣 下雨 溫度 氣象 帶傘',
  fields: [{ id: 'place', label: '地點', type: 'place', required: true, vars: true, placeholder: '台北', hint: '地名、存過的地點，或座標。' }, { id: 'days', label: '幾天', type: 'number', default: 1, min: 1, max: 16 }],
  outputs: [{ id: 'forecast', name: '每天的天氣', type: 'list', sample: [{ title: '今天：短暫陣雨', ...FORECAST }] }, { id: 'text', name: '排好的文字', type: 'longtext', sample: '台北今天短暫陣雨，16–21°C，降雨機率 60%，記得帶傘。' }, { id: 'rain', name: '今天降雨機率（%）', type: 'number', sample: 60 }, { id: 'high', name: '今天最高溫', type: 'number', sample: 21 }, { id: 'low', name: '今天最低溫', type: 'number', sample: 16 }, { id: 'place', name: '地點', type: 'text', sample: '台北' }],
  perm: 'weather.read', level: 'external', once: false,
  summary: (p) => { const n = num(p.days) || 1, o = typeof p.place === 'string' ? store.peek(p.place)?.title : p.place?.title || p.place?.name; return `${o ? clip(o, 14) : show(p.place, '還沒填地點')}・${n > 1 ? `${n} 天` : '今天'}`; },
  preview: async ({ params: p }) => `會把地點「${placeName(p.place)}」送到 open-meteo.com 查天氣，不會送出其他資料。`,
  run: async ({ params: p, signal, log }) => {
    const spot = await spotOf(p.place, signal), days = clampNum(p.days, 1, 1, 16);
    const j = await getJSON('https://api.open-meteo.com/v1/forecast', { latitude: round(spot.lat), longitude: round(spot.lng), daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,uv_index_max,sunrise,sunset', timezone: 'auto', forecast_days: days }, signal), d = j?.daily; if (!d?.time?.length) throw fail('天氣服務沒有回傳這個地方的資料，晚點再試一次。', 'server');
    const forecast = d.time.map((date, i) => { const code = d.weather_code?.[i], r = (v) => (v === null || v === undefined ? null : Math.round(v)); return { title: `${dayTitle(date).split('・')[0]}：${WMO[code] || '不明'}`, date, weather: WMO[code] || '不明', code, high: r(d.temperature_2m_max?.[i]), low: r(d.temperature_2m_min?.[i]), rain: r(d.precipitation_probability_max?.[i]), mm: d.precipitation_sum?.[i] ?? null, uv: r(d.uv_index_max?.[i]), sunrise: d.sunrise?.[i]?.slice(11, 16) || '', sunset: d.sunset?.[i]?.slice(11, 16) || '' }; });
    const f = forecast[0], wet = (f.rain ?? 0) >= 50 || WET(f.code), tip = wet ? '，記得帶傘' : f.high >= 33 ? '，很熱，多喝水' : f.low <= 12 ? '，偏冷，多穿一點' : f.uv >= 8 ? '，紫外線很強，記得防曬' : ''; const first = `${spot.name || '這裡'}今天${f.weather}，${f.low}–${f.high}°C${f.rain !== null ? `，降雨機率 ${f.rain}%` : ''}${tip}。`;
    log?.(`查到${spot.name || '這個位置'}${spot.area ? `（${spot.area}）` : ''}的天氣`); return { forecast, rain: f.rain ?? 0, high: f.high, low: f.low, place: spot.name || '', text: days > 1 ? joinParts([first, bullets(forecast.slice(1).map((x, i) => dayLine(x, i + 1, true)))]) : first };
  }
});
const round = (n) => Math.round(n * 1000) / 1000;                                      // 約一百公尺，查天氣夠用，不必送出精確的位置
const placeName = (v) => (typeof v === 'object' && v ? v.title || v.name || '座標' : store.peek(v)?.title || toText(v) || home() || '還沒填');

// ---------- 任意網址 ----------
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], HAS_BODY = (p) => !['GET', 'HEAD'].includes(p.method || 'GET');
const TEXT_MAX = 200000, HARD_MAX = 20 * 1024 * 1024;
const AS = [{ v: 'auto', label: '自動判斷' }, { v: 'json', label: 'JSON' }, { v: 'text', label: '文字' }, { v: 'file', label: '檔案' }];
const isLocal = (url) => /^https?:\/\/(localhost|127(\.\d+){3}|\[::1\])([:/?#]|$)/i.test(url);
const connName = (id) => settings.peek('connect.list', []).find((c) => c.id === id)?.name || '';
// 內容裡的變數逐格代入：文字裡有引號、換行時，整段 JSON 才不會壞掉
function fillJSON(raw, resolveIn) { let t; try { t = JSON.parse(raw); } catch { return null; } const go = (v) => (typeof v === 'string' ? resolveIn(v) : Array.isArray(v) ? v.map(go) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, go(x)])) : v); return JSON.stringify(go(t)); }
async function bodyFrom(ctx) {
  const p = ctx.params, raw = ctx.node?.params?.body; if (!HAS_BODY(p) || p.body === undefined || p.body === null || p.body === '') return {}; if (typeof p.body !== 'string') return { body: JSON.stringify(p.body), type: 'application/json' };
  if (typeof raw === 'string' && hasVar(raw) && /^\s*[[{]/.test(raw)) { const { resolve } = await import('../expr.mjs'), done = fillJSON(raw, (s) => resolve(s, ctx.scope)); if (done) return { body: done, type: 'application/json' }; }
  return { body: p.body, type: /^\s*[[{]/.test(p.body) ? 'application/json' : 'text/plain;charset=utf-8' };
}
const secretsIn = (v) => [...new Set([...JSON.stringify(v ?? '').matchAll(/\{\{\s*secret:\s*([^{}]+?)\s*\}\}/g)].map((m) => m[1]))];
defineNode({
  type: 'http.request', name: '連到網址', desc: '向一個網址讀資料或送資料', icon: 'globe', group: 'data', keywords: 'http api 網址 請求 webhook fetch rest',
  fields: [
    { id: 'method', label: '方式', type: 'select', default: 'GET', options: METHODS.map((v) => ({ v, label: { GET: 'GET 讀取', POST: 'POST 送出', PUT: 'PUT 取代', PATCH: 'PATCH 修改', DELETE: 'DELETE 刪除' }[v] })) },
    { id: 'url', label: '網址', type: 'text', required: true, vars: true, placeholder: 'https://api.example.com/items', hint: '要用 https。對方要開放網頁直接連線才連得到。' },
    { id: 'connection', label: '用這個連線的身分', type: 'connection', service: 'http', hint: '金鑰由連線帶上，不用寫在流程裡。' },
    { id: 'query', label: '網址參數', type: 'map', vars: true, advanced: true }, { id: 'headers', label: '標頭', type: 'map', vars: true, advanced: true, hint: '金鑰寫成 {{secret:名稱}}，送出那一刻才會換成真的值，而且只送到那組金鑰允許的主機。' },
    { id: 'body', label: '內容', type: 'longtext', vars: true, when: HAS_BODY, placeholder: '{ "title": "{{trigger.note.title}}" }' },
    { id: 'as', label: '回來的是', type: 'select', default: 'auto', options: AS, advanced: true }, { id: 'timeoutSeconds', label: '最多等幾秒', type: 'number', default: 30, min: 3, max: 300, advanced: true }, { id: 'anyStatus', label: '對方回報錯誤也繼續', type: 'toggle', default: false, advanced: true, hint: '開了之後，404、500 不會讓流程停下來，用「狀態碼」自己判斷。' }
  ],
  outputs: [{ id: 'data', name: '回來的資料', type: 'json', sample: { ok: true, items: [{ id: 1, title: '範例' }] } }, { id: 'status', name: '狀態碼', type: 'number', sample: 200 }, { id: 'text', name: '回來的文字', type: 'longtext', sample: '{"ok":true,"items":[{"id":1,"title":"範例"}]}' }],
  perm: (p) => 'network.request:' + (p.connection && !/^\s*(https?:|\{\{)/i.test(p.url || '') ? p.connection : hostOf(p.url)), level: 'external', once: (p) => HAS_BODY(p || {}),
  summary: (p) => (p.url ? `${p.method || 'GET'} ${hostOf(p.url) === '*' ? show(p.url) : clip(hostOf(p.url), 26)}` : '還沒填網址'),
  preview: async ({ params: p }) => { const used = secretsIn([p.headers, p.query, p.body, p.url]); return joinParts([`會用 ${p.method || 'GET'} 連到 ${clip(String(p.url || '').replace(/\?.*$/, ''), 80)}${p.connection ? `，用「${connName(p.connection) || '已中斷的連線'}」的身分` : ''}。`, HAS_BODY(p) && p.body ? `送出的內容：\n${clip(toText(p.body), 600)}` : '', used.length ? `會帶上機密：${used.join('、')}（這裡不會顯示內容）` : '']); },
  run: async (ctx) => {
    const { params: p, signal, log } = ctx, url = String(p.url || '').trim(); if (!url) throw fail('還沒填網址。'); if (!p.connection && !/^https:\/\//i.test(url) && !isLocal(url)) throw fail(/^http:/i.test(url) ? '只能連 https 開頭的網址。沒有加密的連線，內容在路上可能被看到或改掉。' : '網址要從 https:// 開始。', 'url');
    // 網址是變數算出來的時候，執行前核對一次：只能連到你允許過的對象
    const allowed = ctx.flow?.granted, host = hostOf(url), perm = 'network.request:' + host; if (!p.connection && ctx.mode === 'live' && Array.isArray(allowed) && allowed.length && !allowed.includes(perm) && !allowed.includes('network.request:*')) throw fail(`你沒有允許這條流程連到 ${host}。`, 'permission', { perm });
    const [{ request }, { secrets }] = await Promise.all([import('../../connect/http.mjs'), import('../../core/secrets.mjs')]), { body, type } = await bodyFrom(ctx), at = p.connection ? null : new URL(url).hostname, put = async (v) => (typeof v === 'string' && /\{\{\s*secret:/.test(v) ? (at ? secrets.fill(v, at) : needPlain()) : toText(v));
    const headers = {}; for (const [k, v] of Object.entries(p.headers || {})) if (k.trim() && v !== '' && v !== null) headers[k.trim()] = await put(v); const query = {}; for (const [k, v] of Object.entries(p.query || {})) if (k.trim() && v !== '' && v !== null && v !== undefined) query[k.trim()] = await put(v);
    if (body !== undefined && type && !Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')) headers['Content-Type'] = type;
    const cut = new AbortController(), stop = () => cut.abort(); signal?.addEventListener('abort', stop, { once: true }); let tooBig = false; const onProgress = (_, got) => { if (got > HARD_MAX) { tooBig = true; cut.abort(); } };
    const o = { method: p.method || 'GET', headers, query, as: 'bytes', timeout: clampNum(p.timeoutSeconds, 30, 3, 300), signal: cut.signal, onProgress, ...(body !== undefined ? { body: await put(body) } : {}), ...(p.anyStatus ? { accept: { includes: () => true } } : {}) };
    try {
      const r = p.connection ? await (await import('../../connect/connections.mjs')).requestWith(p.connection, { url, ...o }) : await request(await put(url), { ...o, cors: { message: `${host} 沒有開放網頁直接連線`, steps: ['看看對方有沒有提供開放網頁連線的 API 網址', '那是你自己的伺服器時，在伺服器加上允許這個網頁的設定（CORS）', '不能改的話，用「自己的轉接」，或改用對方提供的 MCP'] } });
      return await unpack(r, p, log);
    } catch (e) { if (tooBig) throw fail(`對方回傳的內容超過 ${sizeText(HARD_MAX)}，太大了，已經停止下載。請加上參數少拿一點。`, 'quota'); throw e; } finally { signal?.removeEventListener('abort', stop); }
  }
});
const needPlain = () => { throw fail('用連線的身分連線時，金鑰由連線帶上，標頭裡不用再寫 {{secret:…}}。', 'setup'); };
async function unpack(r, p, log) {
  const bytes = r.data || new Uint8Array(), kind = r.type || '', as = p.as || 'auto'; if (as === 'file' || (as === 'auto' && /^(image|audio|video)\/|pdf|zip|octet-stream/.test(kind))) { const [{ blobs }, { extOfMime }] = await Promise.all([import('../../core/blobs.mjs'), import('../../fmt/media.mjs')]); const name = fileNameOf(r, p.url, extOfMime(kind)), id = await blobs.put(new Blob([bytes], { type: kind.split(';')[0] }), { name }); return { data: { id, name, mime: kind.split(';')[0], size: bytes.length }, status: r.status, text: `${name}（${sizeText(bytes.length)}）` }; }
  const full = new TextDecoder().decode(bytes); let data = null, text = full; if (as !== 'text' && (as === 'json' || /json/.test(kind) || /^\s*[[{]/.test(full))) { try { data = JSON.parse(full); } catch { if (as === 'json') throw fail(`回來的不是 JSON。開頭是「${oneLine(full, 60)}」`, 'format'); } }
  if (full.length > TEXT_MAX) { text = full.slice(0, TEXT_MAX) + '\n…（太長，後面省略）'; log?.(`回應有 ${sizeText(bytes.length)}，文字只留前面 ${TEXT_MAX / 10000} 萬字`, 'warn'); } return { data: data ?? text, status: r.status, text };
}
const fileNameOf = (r, url, ext) => { const h = r.headers?.get?.('content-disposition') || '', m = /filename\*?=(?:UTF-8'')?"?([^";]+)/i.exec(h); let n = m ? m[1] : ''; try { n = decodeURIComponent(n || new URL(r.url || url).pathname.split('/').pop() || ''); } catch { /* 檔名解不開就用預設的 */ } return n && /\.\w{1,6}$/.test(n) ? n : `${n || '下載的檔案'}.${ext || 'bin'}`; };

// ---------- 訂閱來源 ----------
export const articleOf = (i) => ({ id: i.id, title: i.title, link: i.link, text: i.summary || '', at: i.at || null, date: i.at ? dateOf(i.at) : null, author: i.author || '', image: i.image || '', tags: i.tags || [] });
/** 讀一個訂閱。有選連線就照那個連線的設定（網址、怎麼讀），沒有就直接讀 */
export async function readRss({ url, connection, limit = 20, days = 0, signal }) {
  if (connection) { const { runAction, connection: find } = await import('../../connect/connections.mjs'), { serviceOf } = await import('../../connect/registry.mjs'), c = find(connection), a = c && serviceOf(c.service)?.actions.find((x) => /^(read|list|items|latest|entries)/.test(x.id) && x.outputs?.[0]?.type === 'list'); if (c && a) { const out = await runAction(connection, a.id, { url, limit, days }, { signal }); return asList(out?.items || out?.[a.outputs[0].id]).map((i) => ({ ...articleOf(i), text: i.text || i.summary || '' })); } }
  if (!url) throw fail('還沒填訂閱網址。'); const { readFeed } = await import('../../connect/feed.mjs'); return (await readFeed(url, { limit, days, signal })).items.map(articleOf);
}
defineNode({
  type: 'rss.read', name: '讀取訂閱', desc: '網站、部落格或播客的最新文章', icon: 'rss', group: 'data', keywords: 'rss atom 部落格 新聞 播客 文章',
  fields: [{ id: 'url', label: '訂閱網址', type: 'text', required: true, vars: true, when: (p) => !p.connection, placeholder: 'https://example.com/feed.xml', hint: '貼訂閱的網址。貼到網站首頁時，會幫你找那一頁的訂閱。' }, { id: 'connection', label: '用連好的訂閱', type: 'connection', service: 'rss', advanced: true }, { id: 'limit', label: '最多幾篇', type: 'number', default: 10, min: 1, max: 100 }, { id: 'days', label: '最近幾天', type: 'number', min: 0, max: 365, placeholder: '不限', advanced: true }],
  outputs: [{ id: 'items', name: '文章清單', type: 'list', sample: [{ id: 'a1', title: '打光的三個小習慣', link: 'https://example.com/light', text: '先決定主光從哪裡來……', at: '2026-12-24T06:00:00+08:00', author: '小安' }] }, { id: 'text', name: '排好的文字', type: 'longtext', sample: '- [打光的三個小習慣](https://example.com/light)\n  先決定主光從哪裡來……' }, { id: 'count', name: '幾篇', type: 'number', sample: 1 }],
  perm: (p) => 'rss.read:' + (p.connection ? p.connection : hostOf(p.url)), level: 'external', once: false,
  summary: (p) => `${p.connection ? clip(connName(p.connection) || '已中斷的連線', 18) : p.url ? clip(hostOf(p.url) === '*' ? '前面給的網址' : hostOf(p.url), 22) : '還沒填網址'}・${show(p.limit ?? 10)} 篇`,
  preview: async ({ params: p }) => `會連到 ${p.connection ? connName(p.connection) || '選好的訂閱' : hostOf(p.url)} 讀最新的文章，不會送出你的資料。`,
  run: async ({ params: p, signal }) => { const items = await readRss({ url: String(p.url || '').trim(), connection: p.connection, limit: clampNum(p.limit, 10, 1, 100), days: num(p.days) || 0, signal }); return { items, count: items.length, text: items.length ? items.map((i) => `- [${i.title}](${i.link})${i.text ? `\n  ${oneLine(i.text, 160)}` : ''}`).join('\n') : num(p.days) ? `最近 ${p.days} 天沒有新文章。` : '這個訂閱目前沒有文章。' }; }
});
