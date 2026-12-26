// 外面的資料與其他功能的統計：天氣、網路請求、訂閱來源、檔案、記憶卡、習慣、專注、收支、空間、生日、訂閱。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { blobs, blobIdsIn } from '../../core/blobs.mjs';
import { db } from '../../core/db.mjs';
import { today, addDays, dateOf, diffDays, fmtRelDay, fmtDuration } from '../../core/time.mjs';
import { defineNode } from '../registry.mjs';
import { hostOf, hostText } from './perms.mjs';
import { pointOf, FILE_TYPES } from './triggers.mjs';
import { fileRow, kindOfFile, FILE_KIND } from './shape.mjs';
import { PAST, daySpan, dayTitle, bullets, clampNum, clip, show, fail, money, sizeText, hasVar, stopped } from './util.mjs';

const LIMIT = (def, max = 500) => ({ id: 'limit', label: '筆數上限', type: 'number', default: def, min: 1, max, advanced: true });
const COUNT = (name, sample) => ({ id: 'count', name, type: 'number', sample });
const TEXT = (sample) => ({ id: 'text', name: '文字結果', type: 'longtext', sample });
const PASTDAYS = { id: 'range', label: '時間範圍', type: 'select', default: 'week', options: PAST }, pastName = (p) => PAST.find((r) => r.v === (p.range || 'week'))?.label || '這週';
const get = async () => import('../../connect/http.mjs');

// ---------- 天氣 ----------
const SKY = [[0, '晴天'], [1, '晴時多雲'], [2, '多雲'], [3, '陰天'], [48, '有霧'], [57, '毛毛雨'], [67, '下雨'], [77, '下雪'], [82, '陣雨'], [86, '陣雪'], [99, '雷雨']], skyOf = (c) => SKY.find(([n]) => c <= n)?.[1] || '';
const DAY = { date: '2026-12-24', sky: '陣雨', high: 21, low: 16, rain: 70 };
export async function locate(v, signal) {
  const own = pointOf({ place: v }); if (own) return own;
  const o = typeof v === 'string' && store.peek(v), name = String(o ? o.address || titleOf(o) : v || '').trim(); if (!name) throw fail('還沒填是天氣地點。');
  const { request } = await get(), r = await request('https://geocoding-api.open-meteo.com/v1/search', { query: { name: name.replace(/[市縣]$/, ''), count: 1, language: 'zh', format: 'json' }, signal, name: '天氣服務' });
  const hit = r.data?.results?.[0]; if (!hit) throw fail(`找不到「${clip(name, 16)}」，請輸入城市名稱`, 'notfound'); return { lat: hit.latitude, lng: hit.longitude, name: hit.name || name };
}
defineNode({
  type: 'weather.forecast', name: '查天氣', desc: '查詢天氣、溫度與降雨機率', icon: 'cloud-sun', group: 'data', keywords: '天氣 下雨 溫度 帶傘 氣象',
  fields: [{ id: 'place', label: '哪裡', type: 'place', required: true, vars: true, placeholder: '台北', hint: '城市名稱或已存地點' }, { id: 'days', label: '天數', type: 'number', default: 1, min: 1, max: 7 }],
  outputs: [{ id: 'forecast', name: '每日天氣', type: 'list', sample: [DAY] }, TEXT('台北今天陣雨，16–21 度，降雨機率 70%'), { id: 'rain', name: '今天的降雨機率（%）', type: 'number', sample: 70 }, { id: 'high', name: '今天最高溫', type: 'number', sample: 21 }, { id: 'low', name: '今天最低溫', type: 'number', sample: 16 }],
  perm: 'weather.read', summary: (p) => `${show(typeof p.place === 'string' && store.peek(p.place) ? titleOf(store.peek(p.place)) : p.place?.name || p.place, '還沒填地點')}${p.days > 1 ? `・${p.days} 天` : ''}`,
  run: async ({ params: p, signal }) => {
    const at = await locate(p.place, signal), { request } = await get(), n = clampNum(p.days, 1, 1, 7);
    const r = await request('https://api.open-meteo.com/v1/forecast', { query: { latitude: at.lat, longitude: at.lng, daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max', timezone: 'auto', forecast_days: n }, signal, name: '天氣服務' }), d = r.data?.daily; if (!d?.time) throw fail('天氣服務無回應，請稍後重試', 'server');
    const list = d.time.map((date, i) => ({ date, sky: skyOf(d.weather_code[i]), high: Math.round(d.temperature_2m_max[i]), low: Math.round(d.temperature_2m_min[i]), rain: d.precipitation_probability_max?.[i] ?? 0 })), line = (x) => `${x.sky}，${x.low}–${x.high} 度，降雨機率 ${x.rain}%`;
    return { forecast: list, text: list.length > 1 ? `${at.name}\n${bullets(list.map((x) => `${fmtRelDay(x.date)}：${line(x)}`))}` : `${at.name}${fmtRelDay(list[0].date)}${line(list[0])}`, rain: list[0].rain, high: list[0].high, low: list[0].low };
  }
});

// ---------- 網路 ----------
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((v) => ({ v, label: v })), writes = (p) => (p.method || 'GET') !== 'GET';
defineNode({
  type: 'http.request', name: '網址請求', desc: '讀取或傳送網路資料', icon: 'globe', group: 'data', keywords: 'http api 網址 請求 fetch webhook json',
  fields: [
    { id: 'method', label: '方式', type: 'select', default: 'GET', options: METHODS }, { id: 'url', label: '網址', type: 'text', required: true, vars: true, placeholder: 'https://api.example.com/v1/items' },
    { id: 'connection', label: '使用連線', type: 'connection', hint: '金鑰由連線提供', advanced: true },
    { id: 'headers', label: '標頭', type: 'map', vars: true, advanced: true, hint: '金鑰以 {{secret:名稱}} 引用，傳送時才帶入' }, { id: 'query', label: '查詢參數', type: 'map', vars: true, advanced: true },
    { id: 'body', label: '傳送內容', type: 'longtext', vars: true, when: writes, hint: 'JSON 或一般文字都可以。' }, { id: 'as', label: '接收格式', type: 'select', default: 'auto', advanced: true, options: [{ v: 'auto', label: '自動判斷' }, { v: 'json', label: 'JSON' }, { v: 'text', label: '文字' }] }
  ],
  outputs: [{ id: 'data', name: '接收資料', type: 'json', sample: { ok: true } }, { id: 'text', name: '接收文字', type: 'longtext', sample: '{"ok":true}' }, { id: 'status', name: '狀態碼', type: 'number', sample: 200 }],
  perm: (p) => 'network.request:' + hostOf(p.url), level: 'external', once: writes, summary: (p) => (p.url ? `${p.method || 'GET'} ${hostText(hostOf(p.url))}` : '還沒填網址'),
  preview: async ({ params: p }) => `會用 ${p.method || 'GET'} 連到 ${p.url}${writes(p) && p.body ? `，送出：\n${clip(typeof p.body === 'string' ? p.body : JSON.stringify(p.body), 300)}` : ''}`,
  run: async ({ params: p, signal, fill }) => {
    const { request } = await get(), method = p.method || 'GET', host = hostOf(p.url), send = async (o) => (o ? Object.fromEntries(await Promise.all(Object.entries(o).filter(([k]) => k.trim()).map(async ([k, v]) => [k, await fill(String(v ?? ''), host)]))) : {});
    const url = await fill(String(p.url).trim(), host), headers = await send(p.headers), query = await send(p.query), raw = writes(p) && p.body !== undefined && p.body !== '' ? p.body : null, body = raw === null ? null : typeof raw === 'string' ? await fill(raw, host) : JSON.stringify(raw);
    if (body && !Object.keys(headers).some((k) => /^content-type$/i.test(k))) headers['Content-Type'] = /^\s*[[{]/.test(body) ? 'application/json' : 'text/plain;charset=utf-8';
    const opt = { url, method, headers, query, body, as: 'text', signal }, r = p.connection ? await (await import('../../connect/index.mjs')).requestWith(p.connection, opt) : await request(url, { ...opt, url: undefined });
    let data = null; if (p.as !== 'text') { try { data = JSON.parse(r.data); } catch { if (p.as === 'json') throw fail('回應不是 JSON，請改以文字接收', 'format', { status: r.status }); } } return { data: data ?? r.data, text: r.data || '', status: r.status };
  }
});
const POST = { title: '打光的三個小習慣', link: 'https://example.com/light', summary: '先決定主光從哪裡來……', at: '2026-12-24T06:00:00+08:00' };
defineNode({
  type: 'rss.read', name: '讀取訂閱', desc: '讀取網站最新文章', icon: 'rss', group: 'data', keywords: 'rss atom 新聞 部落格 播客 文章',
  fields: [{ id: 'url', label: '訂閱網址', type: 'text', required: true, vars: true, placeholder: 'https://example.com/feed.xml' }, { id: 'days', label: '天數範圍', type: 'number', min: 0, max: 365, placeholder: '不限' }, LIMIT(10, 100)],
  outputs: [{ id: 'items', name: '文章清單', type: 'list', sample: [POST] }, TEXT('- [打光的三個小習慣](https://example.com/light)'), COUNT('幾篇', 1)],
  perm: (p) => 'rss.read:' + hostOf(p.url), summary: (p) => (p.url ? hostText(hostOf(p.url)) : '還沒填網址'),
  run: async ({ params: p, signal }) => { const { readFeed, feedText } = await import('../../connect/feed.mjs'), r = await readFeed(p.url, { limit: clampNum(p.limit, 10, 1, 100), days: Number(p.days) || 0, signal }); return { items: r.items, text: r.items.length ? feedText(r.items) : '沒有新文章。', count: r.items.length }; }
});

// ---------- 檔案 ----------
/** 檔案編號、物件、輸出（{ blobId }、fileRow）→ 檔案那一筆；找不到時說明 */
export async function fileOf(v) {
  const x = Array.isArray(v) ? v[0] : v, id = typeof x === 'string' && x.startsWith('blob_') ? x : [...blobIdsIn(typeof x === 'string' ? store.peek(x) : x)][0], got = id && (await blobs.get(id));
  if (!got) throw fail('找不到這個檔案，可能已刪除，請重新選擇', 'notfound'); return got;
}
/** 檔案 → 文字（文字檔、文件、試算表、PDF、電子書） */
export async function fileText(b, { signal } = {}) {
  const ext = /\.([a-z0-9]+)$/i.exec(b.name || '')?.[1]?.toLowerCase() || '', kind = kindOfFile(b.mime, b.name);
  if (ext === 'pdf' || kind === 'pdf') {
    const pdf = await import('../../../vendor/pdfjs/pdf.min.mjs'); pdf.GlobalWorkerOptions.workerSrc = new URL('../../../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
    const doc = await pdf.getDocument({ data: new Uint8Array(await b.blob.arrayBuffer()), isEvalSupported: false }).promise, out = [];
    for (let i = 1; i <= doc.numPages; i++) { stopped(signal); const c = await (await doc.getPage(i)).getTextContent(); out.push(c.items.map((t) => t.str + (t.hasEOL ? '\n' : '')).join('').trim()); } doc.destroy();
    const text = out.filter(Boolean).join('\n\n'); if (!text) throw fail(`「${b.name}」為掃描圖片，無文字可讀`, 'format'); return text;
  }
  if (['xlsx', 'docx', 'pptx'].includes(ext)) return officeText(ext, new Uint8Array(await b.blob.arrayBuffer()), b.name);
  if (['image', 'audio', 'video'].includes(kind)) throw fail(`「${b.name}」是${FILE_KIND[kind]}，無文字可讀。${kind === 'image' ? '可改用「看圖說明」。' : kind === 'audio' ? '可改用「錄音轉文字」。' : ''}`, 'format');
  if (/^(doc|ppt|xls|odt|ods|odp|epub|rtf|zip)$/.test(ext) || /officedocument|msword|epub/.test(b.mime)) throw fail(`還讀不了 .${ext || '這種'} 檔案，請另存為 PDF 或純文字`, 'unsupported');
  const text = await b.blob.text(); if (/\u0000/.test(text.slice(0, 2000))) throw fail(`「${b.name}」不是文字檔，讀不出內容。`, 'format'); return text;
}
// Office 檔其實是一包 XML：只取文字，不管排版
async function officeText(ext, bytes, name) {
  const { unzip, decodeUtf8 } = await import('../../fmt/zip.mjs'), files = unzip(bytes, { filter: ({ name: n }) => /^(word\/document|ppt\/slides\/slide\d+|xl\/(sharedStrings|workbook|worksheets\/sheet\d+))\.xml$/.test(n) }), xml = (n) => (files[n] ? new DOMParser().parseFromString(decodeUtf8(files[n]), 'application/xml') : null);
  const all = (node, tag) => [...node.getElementsByTagName('*')].filter((e) => e.localName === tag), words = (node) => all(node, 't').map((t) => t.textContent).join('');
  if (ext === 'docx') { const d = xml('word/document.xml'); if (!d) throw fail(`「${name}」打不開，檔案可能壞了。`, 'format'); return all(d, 'p').map(words).join('\n').replace(/\n{3,}/g, '\n\n').trim(); }
  const order = (l) => l.sort((a, b) => +/(\d+)\.xml$/.exec(a)[1] - +/(\d+)\.xml$/.exec(b)[1]);
  if (ext === 'pptx') return order(Object.keys(files)).map((n, i) => `## 第 ${i + 1} 頁\n${all(xml(n), 'p').map(words).filter(Boolean).join('\n')}`).join('\n\n');
  const shared = xml('xl/sharedStrings.xml'), pool = shared ? all(shared, 'si').map(words) : [], names = xml('xl/workbook.xml') ? all(xml('xl/workbook.xml'), 'sheet').map((e) => e.getAttribute('name')) : [];
  return order(Object.keys(files).filter((n) => /worksheets/.test(n))).map((n, i) => `## ${names[i] || `工作表 ${i + 1}`}\n${all(xml(n), 'row').map((r) => all(r, 'c').map((c) => { const v = all(c, 'v')[0]?.textContent ?? ''; return c.getAttribute('t') === 's' ? pool[+v] ?? '' : c.getAttribute('t') === 'inlineStr' ? words(c) : v; }).join('\t')).join('\n')}`).join('\n\n');
}
defineNode({
  type: 'file.read', name: '讀取檔案', desc: '讀取文件中的文字', icon: 'file-text', group: 'data', keywords: '檔案 pdf txt markdown csv 內容 讀取',
  fields: [{ id: 'fileId', label: '檔案', type: 'file', required: true, vars: true }],
  outputs: [{ id: 'text', name: '檔案文字', type: 'longtext', sample: '第一章　森林的光\n早晨的光從左上方斜斜進來……' }, { id: 'name', name: '檔名', type: 'text', sample: '企劃書.pdf' }, { id: 'size', name: '大小（位元組）', type: 'number', sample: 482113 }],
  perm: 'files.read', summary: (p) => (p.fileId ? (hasVar(p.fileId) ? '前面給的檔案' : '選好的檔案') : '還沒選檔案'),
  run: async ({ params: p, signal }) => { const b = await fileOf(p.fileId); return { text: await fileText(b, { signal }), name: b.name, size: b.size }; }
});
const FILE = { id: 'blob_sample', name: '企劃書.pdf', mime: 'application/pdf', kind: 'pdf', size: 482113, at: '2026-12-24T09:30:00+08:00' };
// 放大量檔案時不能把內容全部讀進記憶體：只逐筆拿資訊
async function fileList() { const out = []; for (const id of await db.keys('blobs')) { const b = await db.get('blobs', id); if (b) out.push(fileRow(b)); } return out; }
defineNode({
  type: 'file.list', name: '找檔案', desc: '列出存在芝芝裡的檔案', icon: 'folder-open', group: 'data', keywords: '檔案 清單 附件 圖片 影片',
  fields: [{ id: 'query', label: '檔名包含', type: 'text', vars: true }, { id: 'types', label: '檔案種類', type: 'multi', default: [], options: FILE_TYPES, hint: '不選就是全部。' }, { id: 'days', label: '最近加入', type: 'number', min: 1, max: 3650, placeholder: '不限' }, LIMIT(50)],
  outputs: [{ id: 'files', name: '檔案清單', type: 'list', sample: [FILE] }, COUNT('幾個', 1), TEXT('- 企劃書.pdf（471 KB）')],
  perm: 'files.read', summary: (p) => [p.query && `「${show(p.query)}」`, p.types?.length && p.types.map((t) => FILE_KIND[t]).join('、'), p.days && `最近 ${show(p.days)} 天`].filter(Boolean).join('・') || '全部檔案',
  run: async ({ params: p }) => { const q = String(p.query || '').trim().toLowerCase(), since = Number(p.days) > 0 ? addDays(today(), 1 - Number(p.days)) : null, all = (await fileList()).filter((f) => (!q || f.name.toLowerCase().includes(q)) && (!p.types?.length || p.types.includes(f.kind)) && (!since || (f.at && dateOf(f.at) >= since))).sort((a, b) => Date.parse(b.at || 0) - Date.parse(a.at || 0)), files = all.slice(0, clampNum(p.limit, 50, 1, 500)); return { files, count: all.length, text: files.length ? bullets(files.map((f) => `${f.name}（${sizeText(f.size)}）`)) : '沒有符合的檔案。' }; }
});
defineNode({
  type: 'storage.report', name: '空間用量', desc: '統計檔案數量與用量', icon: 'hard-drive', group: 'data', keywords: '空間 容量 儲存 檔案大小',
  outputs: [{ id: 'files', name: '檔案數', type: 'number', sample: 126 }, { id: 'bytes', name: '占用（位元組）', type: 'number', sample: 734003200 }, { id: 'groups', name: '依種類', type: 'list', sample: [{ name: '影片', count: 4, bytes: 512000000 }] }, TEXT('126 個檔案，共 700 MB\n- 影片：4 個，488 MB')],
  perm: 'storage.read', summary: () => '檔案與占用',
  run: async () => { const list = await fileList(), by = new Map(); for (const f of list) { const g = by.get(f.kind) || { kind: f.kind, name: FILE_KIND[f.kind], count: 0, bytes: 0 }; g.count++; g.bytes += f.size; by.set(f.kind, g); } const groups = [...by.values()].sort((a, b) => b.bytes - a.bytes), bytes = list.reduce((n, f) => n + f.size, 0); return { files: list.length, bytes, groups, text: list.length ? `${list.length} 個檔案，共 ${sizeText(bytes)}\n${bullets(groups.map((g) => `${g.name}：${g.count} 個，${sizeText(g.bytes)}`))}` : '還沒有存任何檔案。' }; }
});

// ---------- 學習與習慣 ----------
defineNode({
  type: 'cards.due', name: '待複習卡片', desc: '今日待複習的記憶卡', icon: 'layers', group: 'data', keywords: '記憶卡 複習 單字 間隔',
  fields: [{ id: 'deckId', label: '卡組', type: 'object', kinds: ['deck'], hint: '不選就是全部。' }, LIMIT(50)],
  outputs: [{ id: 'cards', name: '卡片清單', type: 'list', sample: [{ id: 'card_sample', front: '木漏れ日', back: '從樹葉間灑下來的陽光', deck: '日文單字' }] }, COUNT('幾張', 12), TEXT('有 12 張要複習\n- 日文單字：12 張')],
  perm: 'cards.read', summary: (p) => (p.deckId ? clip(titleOf(store.peek(p.deckId)) || '已刪掉的卡組', 16) : '全部卡組'),
  run: async ({ params: p }) => {
    const { dueCards } = await import('../../text/index.mjs'), all = dueCards(store.all('card', { archived: false }).filter((c) => !p.deckId || c.deckId === p.deckId).map((c) => ({ ...c, ...c.srs, id: c.id })), new Date()), by = new Map(); for (const c of all) by.set(c.deckId, (by.get(c.deckId) || 0) + 1);
    const deck = (id) => (store.peek(id) ? titleOf(store.peek(id)) : '沒有分組'); return { cards: all.slice(0, clampNum(p.limit, 50, 1, 500)).map((c) => ({ id: c.id, front: c.front, back: c.back, deck: deck(c.deckId) })), count: all.length, text: all.length ? `有 ${all.length} 張要複習\n${bullets([...by].map(([id, n]) => `${deck(id)}：${n} 張`))}` : '今天沒有要複習的卡片。' };
  }
});
defineNode({
  type: 'habits.today', name: '今日習慣', desc: '哪些做了、哪些還沒', icon: 'sprout', group: 'data', keywords: '習慣 打卡 今天',
  outputs: [{ id: 'left', name: '未完成', type: 'list', sample: [{ id: 'habit_sample', title: '看書十分鐘' }] }, { id: 'done', name: '已完成', type: 'list', sample: [{ id: 'habit_sample2', title: '喝水' }] }, COUNT('還有幾個', 1), TEXT('今天做了 1 個，還有 1 個\n- 看書十分鐘')],
  perm: 'habits.read', summary: () => '做了沒',
  run: async () => { const h = await import('../../modules/habits/data.mjs'), d = today(), list = h.running().filter((x) => h.isDue(x, d) || h.doneOn(x, d)), row = (x) => ({ id: x.id, title: titleOf(x), value: h.valOn(x, d), target: h.goalOf(x), unit: x.unit || '次' }), done = list.filter((x) => h.doneOn(x, d)).map(row), left = list.filter((x) => !h.doneOn(x, d)).map(row); return { left, done, count: left.length, text: !list.length ? '今天沒有要做的習慣。' : left.length ? `今天做了 ${done.length} 個，還有 ${left.length} 個\n${bullets(left.map((x) => x.title + (x.target > 1 ? `（${x.value}／${x.target} ${x.unit}）` : '')))}` : `今天的 ${done.length} 個習慣都做完了。` }; }
});
defineNode({
  type: 'habits.report', name: '習慣報告', desc: '完成率與最常做的習慣', icon: 'chart-column', group: 'data', keywords: '習慣 週報 月報 完成率 習慣島',
  fields: [{ id: 'range', label: '時間範圍', type: 'select', default: 'week', options: [{ v: 'week', label: '這週' }, { v: 'month', label: '這個月' }] }],
  outputs: [{ id: 'pct', name: '完成率', type: 'number', sample: 80 }, COUNT('做到幾次', 12), { id: 'habits', name: '各個習慣', type: 'list', sample: [{ id: 'habit_sample', title: '看書十分鐘', days: 5 }] }, TEXT('這週完成率 80%，做到 12 次\n- 看書十分鐘：5 天')],
  perm: 'habits.read', summary: (p) => (p.range === 'month' ? '這個月' : '這週'),
  run: async ({ params: p }) => { const R = await import('../../modules/habits/stats.mjs'), m = p.range === 'month', r = R.report(...R.spanOf(m ? 'month' : 'week')), l = r.per.map((x) => ({ id: x.h.id, title: titleOf(x.h), days: x.n })), w = m ? '這個月' : '這週'; return { pct: r.pct ?? 0, count: r.ok, habits: l, text: r.ok ? `${w}完成率 ${r.pct ?? 0}%，做到 ${r.ok} 次\n${bullets(l.map((x) => `${x.title}：${x.days} 天`))}` : `${w}還沒有習慣紀錄。` }; }
});
defineNode({
  type: 'focus.stats', name: '專注統計', desc: '統計專注時間與分布', icon: 'timer', group: 'data', keywords: '專注 番茄鐘 工時 時間統計',
  fields: [PASTDAYS],
  outputs: [{ id: 'minutes', name: '總分鐘數', type: 'number', sample: 320 }, { id: 'groups', name: '時間分布', type: 'list', sample: [{ name: '遊戲美術', minutes: 200 }] }, TEXT('這週專注 5 小時 20 分\n- 遊戲美術：3 小時 20 分')],
  perm: 'focus.read', summary: pastName,
  run: async ({ params: p }) => { const [from, to] = daySpan(p.range || 'week'), list = store.all('session').filter((s) => s.startAt && s.type !== 'break' && dateOf(s.startAt) >= from && dateOf(s.startAt) <= to), by = new Map(), name = (s) => { const o = store.peek(s.projectId) || store.peek(s.taskId); return o ? titleOf(o) : s.title || '沒有指定'; }; for (const s of list) by.set(name(s), (by.get(name(s)) || 0) + (s.minutes || 0)); const groups = [...by].map(([n, m]) => ({ name: n, minutes: Math.round(m) })).sort((a, b) => b.minutes - a.minutes), minutes = groups.reduce((n, g) => n + g.minutes, 0); return { minutes, groups, text: minutes ? `${pastName(p)}專注 ${fmtDuration(minutes)}\n${bullets(groups.slice(0, 12).map((g) => `${g.name}：${fmtDuration(g.minutes)}`))}` : `${pastName(p)}還沒有專注紀錄。` }; }
});

// ---------- 生活 ----------
defineNode({
  type: 'ledger.summary', name: '統計收支', desc: '花了多少、花在哪裡', icon: 'wallet', group: 'data', keywords: '記帳 支出 收入 花費 預算',
  fields: [{ ...PASTDAYS, default: 'month' }],
  outputs: [{ id: 'total', name: '支出總額', type: 'number', sample: 8420 }, { id: 'income', name: '收入總額', type: 'number', sample: 32000 }, { id: 'groups', name: '依分類', type: 'list', sample: [{ name: '吃飯', amount: 3200, count: 18 }] }, TEXT('這個月支出 NT$8,420\n- 吃飯：NT$3,200')],
  perm: 'ledger.read', summary: (p) => pastName({ range: p.range || 'month' }),
  run: async ({ params: p }) => { const M = await import('../../modules/ledger/data.mjs'), range = p.range || 'month', [from, to] = daySpan(range), cur = M.base(), list = M.pick({ from, to }), t = M.total(list), groups = M.byCat(list).map((g) => ({ name: g.cat.name, amount: M.round(g.amount), count: g.n })), total = M.round(t.out), income = M.round(t.in), name = pastName({ range }); return { total, income, groups, text: list.length ? `${name}支出 ${money(total, cur)}${income ? `，收入 ${money(income, cur)}` : ''}${t.miss ? `（另有 ${t.miss} 筆外幣沒有匯率，沒有算進來）` : ''}\n${bullets(groups.slice(0, 12).map((g) => `${g.name}：${money(g.amount, cur)}`))}`.trim() : `${name}沒有記帳。` }; }
});
// 下一次生日：國曆或農曆；2/29 平年算 2/28；只寫月日也可以
async function nextBirthday(o, from) {
  const m = /^(?:(\d{4})-)?(\d{2})-(\d{2})$/.exec(o.birthday || ''); if (!m) return null; const [, y, mo, d] = m, Y = +from.slice(0, 4), pad = (n) => String(n).padStart(2, '0');
  if (o.birthdayLunar) { const { fromLunar } = await import('../../cal/lunar.mjs'); for (const yy of [Y - 1, Y, Y + 1]) for (const day of [+d, +d - 1]) { try { const x = fromLunar({ year: yy, month: +mo, day }), date = typeof x === 'string' ? x : x?.date; if (date) { if (date >= from) return { date, age: y ? yy - +y : null }; break; } } catch { /* 那年沒有這一天 */ } } return null; }
  for (const yy of [Y, Y + 1]) { const leap = yy % 4 === 0 && (yy % 100 !== 0 || yy % 400 === 0), date = `${yy}-${mo}-${mo === '02' && d === '29' && !leap ? '28' : pad(+d)}`; if (date >= from) return { date, age: y ? yy - +y : null }; } return null;
}
defineNode({
  type: 'people.birthdays', name: '近期生日', desc: '接下來幾天有誰生日', icon: 'cake', group: 'data', keywords: '生日 聯絡人 朋友 家人 禮物',
  fields: [{ id: 'days', label: '天數範圍', type: 'number', default: 14, min: 0, max: 366 }],
  outputs: [{ id: 'people', name: '名單', type: 'list', sample: [{ id: 'person_sample', title: '小安', date: '2026-12-30', days: 6, age: 25 }] }, COUNT('幾個人', 1), TEXT('- 小安：12月30日，還有 6 天')],
  perm: 'people.read', summary: (p) => `${p.days ?? 14} 天內`,
  run: async ({ params: p }) => { const T = today(), n = clampNum(p.days, 14, 0, 366), out = []; for (const o of store.all('person', { archived: false })) { const b = await nextBirthday(o, T); if (!b) continue; const left = diffDays(T, b.date); if (left <= n) out.push({ id: o.id, title: titleOf(o), date: b.date, days: left, age: b.age }); } out.sort((a, b) => a.days - b.days); return { people: out, count: out.length, text: out.length ? bullets(out.map((x) => `${x.title}：${dayTitle(x.date).split('・')[0]}，${x.days ? `還有 ${x.days} 天` : '就是今天'}`)) : `${n} 天內沒有人生日。` }; }
});
defineNode({
  type: 'subs.renewals', name: '即將扣款', desc: '固定支出與訂閱', icon: 'repeat', group: 'data', keywords: '訂閱 會員 扣款 續訂 帳單 固定支出 房租 分期',
  fields: [{ id: 'days', label: '天數範圍', type: 'number', default: 7, min: 0, max: 366 }],
  outputs: [{ id: 'items', name: '訂閱清單', type: 'list', sample: [{ id: 'record_sample', title: '音樂', amount: 149, currency: 'TWD', next: '2026-12-28', days: 4 }] }, COUNT('幾個', 1), TEXT('- 音樂：NT$149，還有 4 天')],
  perm: 'subs.read', summary: (p) => `${p.days ?? 7} 天內`,
  run: async ({ params: p }) => { const M = await import('../../modules/ledger/data.mjs'), T = today(), n = clampNum(p.days, 7, 0, 366), end = addDays(T, n), home = new Set(store.all('collection').filter((c) => c.system === 'subs').map((c) => c.id)), old = store.all('record', { archived: false }).filter((r) => home.has(r.collectionId) && r.props?.next && r.props.next >= T && r.props.next <= end && !r.props.paused).map((r) => ({ id: r.id, title: titleOf(r), amount: +r.props.amount || 0, currency: r.props.currency || 'TWD', next: r.props.next, days: diffDays(T, r.props.next) })), fixed = M.ahead(T, end).filter((x) => x.sub.type === 'out').map(({ sub: s, date }) => ({ id: s.id, title: M.nameOf(s), amount: s.amount, currency: s.currency || M.base(), next: date, days: diffDays(T, date) })), items = [...fixed, ...old].sort((a, b) => a.days - b.days); return { items, count: items.length, text: items.length ? bullets(items.map((x) => `${x.title}：${money(x.amount, x.currency)}，${x.days ? `還有 ${x.days} 天` : '就是今天'}`)) : `${n} 天內沒有要扣款的。` }; }
});
