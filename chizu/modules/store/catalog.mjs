// 商店裡附的外掛。每一個都是照外掛的規則寫的（core/plugins.mjs），沒有特權，按「看程式」就看得到全部，也能拿去改。
const num = (title, d) => ({ type: 'number', title, default: d }), str = (title, d, more) => ({ type: 'string', title, default: d, ...more }), O = (properties, required) => ({ type: 'object', properties, ...(required && { required }) });
const CITY = { 台北: [25.04, 121.56], 新北: [25.01, 121.46], 桃園: [24.99, 121.3], 新竹: [24.81, 120.97], 台中: [24.15, 120.67], 嘉義: [23.48, 120.45], 台南: [22.99, 120.21], 高雄: [22.63, 120.3], 宜蘭: [24.76, 121.75], 花蓮: [23.98, 121.6], 台東: [22.76, 121.14], 澎湖: [23.57, 119.58], 金門: [24.43, 118.32], 香港: [22.32, 114.17], 東京: [35.68, 139.69], 大阪: [34.69, 135.5], 首爾: [37.57, 126.98], 新加坡: [1.35, 103.82], 倫敦: [51.51, -0.13], 紐約: [40.71, -74.01] };
const MONEY = { USD: '美元', JPY: '日圓', EUR: '歐元', KRW: '韓元', CNY: '人民幣', HKD: '港幣', GBP: '英鎊', AUD: '澳幣', SGD: '新加坡幣', THB: '泰銖', VND: '越南盾', TWD: '台幣' };

export default [
  { id: 'weather', name: '天氣', desc: '今天會不會下雨、要不要帶外套。資料來自 Open-Meteo。', icon: 'cloud-sun', tint: 'sea', version: '1.0', perms: ['net'], hosts: ['api.open-meteo.com'],
    opts: O({ city: str('城市', '台北', { enum: Object.keys(CITY) }) }),
    lib: `const CITY = ${JSON.stringify(CITY)};
const SKY = [[0, '晴天'], [1, '晴時多雲'], [2, '多雲'], [3, '陰天'], [48, '有霧'], [57, '毛毛雨'], [67, '下雨'], [77, '下雪'], [82, '陣雨'], [86, '陣雪'], [99, '雷雨']];
const sky = (c) => SKY.find(([n]) => c <= n)?.[1] || '';
async function look(city) {
  const [lat, lon] = CITY[city];
  const r = await api.fetch('https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon
    + '&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=5');
  const days = r.daily.time.map((d, i) => ({ d, sky: sky(r.daily.weather_code[i]), hi: Math.round(r.daily.temperature_2m_max[i]), lo: Math.round(r.daily.temperature_2m_min[i]), rain: r.daily.precipitation_probability_max[i] || 0 }));
  return { now: Math.round(r.current.temperature_2m), sky: sky(r.current.weather_code), days };
}
const tip = (t) => (t.rain >= 50 ? '記得帶傘' : t.hi - t.lo >= 10 ? '早晚溫差大，帶件外套' : t.hi >= 33 ? '很熱，多喝水' : t.lo <= 14 ? '會冷，穿暖一點' : '');`,
    widgets: [{ id: 'now', title: '天氣', desc: '現在的溫度和接下來幾天', sizes: ['s', 'm'], every: 60, code: `const w = await look(input.opts.city), t = w.days[0];
return {
  title: input.opts.city, big: w.now + '°', unit: w.sky,
  text: [t.lo + '–' + t.hi + '°，降雨 ' + t.rain + '%', tip(t)].filter(Boolean).join('。'),
  list: w.days.slice(1, 4).map((x) => ({ title: ['週日','週一','週二','週三','週四','週五','週六'][new Date(x.d + 'T00:00').getDay()] + '　' + x.sky, sub: x.lo + '–' + x.hi + '°　' + x.rain + '%' }))
};` }],
    actions: [{ id: 'ask', title: '今天的天氣', desc: '查城市現在的天氣和今天的降雨機率', say: ['今天天氣', '今天天氣如何', '今天天氣怎麼樣', '今天會下雨嗎', '要帶傘嗎', '{city}天氣'], params: O({ city: str('城市', undefined, { enum: Object.keys(CITY) }) }), code: `const city = input.args.city || input.opts.city, w = await look(city), t = w.days[0];
return city + '現在 ' + w.now + ' 度，' + w.sky + '。今天 ' + t.lo + '–' + t.hi + ' 度，降雨機率 ' + t.rain + '%' + (tip(t) ? '，' + tip(t) : '') + '。';` }] },
  { id: 'rate', name: '匯率換算', desc: '出國、網購時看多少錢。每天更新一次，來自 open.er-api.com。', icon: 'currency', tint: 'matcha', version: '1.0', perms: ['net'], hosts: ['open.er-api.com'],
    opts: O({ base: str('我用的錢', 'TWD', { enum: Object.keys(MONEY), enumNames: Object.values(MONEY) }), watch: { type: 'array', title: '首頁要看哪些', items: { type: 'string' }, default: ['日圓', '美元', '韓元'] } }),
    lib: `const NAME = ${JSON.stringify(MONEY)};
const code = (s) => { const t = String(s || '').trim(); if (!t) return null; return NAME[t.toUpperCase()] ? t.toUpperCase() : Object.keys(NAME).find((k) => NAME[k] === t || NAME[k].startsWith(t) || (t === '日幣' && k === 'JPY') || (t === '美金' && k === 'USD') || (t === '韓幣' && k === 'KRW') || (t === '泰幣' && k === 'THB')); };
const rates = async (b) => { const r = await api.fetch('https://open.er-api.com/v6/latest/' + b); if (!r.rates) throw new Error('匯率沒有拿到'); return r.rates; };
const show = (n) => (n >= 100 ? Math.round(n).toLocaleString() : n.toFixed(n >= 1 ? 2 : 4));`,
    widgets: [{ id: 'watch', title: '匯率', desc: '幾種錢現在換多少', sizes: ['s', 'm'], every: 360, code: `const b = input.opts.base, r = await rates(b);
return { list: input.opts.watch.map(code).filter(Boolean).map((k) => { const one = 1 / r[k], n = one < 0.1 ? 100 : 1; return { title: (n > 1 ? n + ' ' : '1 ') + NAME[k], sub: show(one * n) + ' ' + NAME[b] }; }) };` }],
    actions: [{ id: 'turn', title: '換算匯率', desc: '把一筆錢換成另一種', say: ['{amount}{from}換{to}', '{amount}{from}換成{to}', '{amount}{from}是多少{to}', '{amount}{from}多少錢'], params: O({ amount: num('多少', 100), from: str('從', '日圓', { enum: [...Object.values(MONEY), '日幣', '美金', '韓幣', '泰幣'] }), to: str('換成', undefined, { enum: [...Object.values(MONEY), '日幣', '美金', '韓幣', '泰幣'] }) }, ['amount', 'from']), code: `const a = code(input.args.from), b = code(input.args.to) || input.opts.base;
if (!a) throw new Error('不認得「' + input.args.from + '」');
const r = await rates(a);
return Number(input.args.amount).toLocaleString() + ' ' + NAME[a] + '＝' + show(input.args.amount * r[b]) + ' ' + NAME[b];` }] },
  { id: 'wiki', name: '查維基', desc: '問一個詞，唸開頭那一段給你。', icon: 'landmark', tint: 'gray', version: '1.0', perms: ['net'], hosts: ['zh.wikipedia.org'],
    actions: [{ id: 'look', title: '查維基百科', desc: '查一個詞在維基百科的開頭說明', say: ['維基{q}', '查維基{q}', '維基百科{q}'], params: O({ q: str('要查什麼') }, ['q']), code: `const u = 'https://zh.wikipedia.org/w/api.php?action=query&format=json&origin=*&variant=zh-tw&prop=extracts&exintro=1&explaintext=1&exchars=500&generator=search&gsrlimit=1&gsrsearch=' + encodeURIComponent(input.args.q);
const p = Object.values((await api.fetch(u)).query?.pages || {})[0];
if (!p) return '維基百科沒有「' + input.args.q + '」。';
return { title: p.title, text: p.extract, open: 'https://zh.wikipedia.org/wiki/' + encodeURIComponent(p.title) };` }] },
  { id: 'report', name: '週報', desc: '把這幾天做完的事、參加的活動和專注時間寫成一篇筆記。', icon: 'file-text', tint: 'cheese', version: '1.0', perms: ['read', 'write'],
    opts: O({ days: num('往回看幾天', 7) }),
    actions: [{ id: 'write', title: '寫這週的週報', desc: '整理最近完成的待辦、日程和專注，寫成筆記', say: ['寫週報', '寫這週的週報', '幫我寫週報', '整理這週做了什麼'], code: `const from = Date.now() - input.opts.days * 864e5, after = (t) => t && Date.parse(t) >= from && Date.parse(t) <= Date.now();
const done = (await api.list('task', { limit: 2000 })).filter((t) => t.status === 'done' && after(t.doneAt));
const events = (await api.list('event', { limit: 2000 })).filter((e) => after(e.startAt)).sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));
const focus = (await api.list('session', { limit: 2000 })).filter((s) => s.type === 'focus' && after(s.startAt)).reduce((n, s) => n + s.minutes, 0);
if (!done.length && !events.length) return '這幾天還沒有完成的事可以寫。';
const projects = new Map();
for (const t of done) { const p = t.projectId ? (await api.get(t.projectId))?.title : null, k = p || '其他'; projects.set(k, [...(projects.get(k) || []), t.title]); }
const md = ['## 完成的事', ...[...projects].flatMap(([k, l]) => (projects.size > 1 ? ['### ' + k] : []).concat(l.map((x) => '- ' + x)))];
if (events.length) md.push('## 參加的', ...events.map((e) => '- ' + e.startAt.slice(5, 10).replace('-', '/') + ' ' + e.title));
if (focus) md.push('## 專注', '一共 ' + (focus >= 60 ? Math.floor(focus / 60) + ' 小時 ' : '') + (focus % 60 ? focus % 60 + ' 分鐘' : ''));
md.push('## 下週', '- ');
const id = await api.create('note', { title: '週報 ' + input.today.slice(5).replace('-', '/'), icon: 'file-text', markdown: md.join('\\n\\n').replace(/\\n\\n- /g, '\\n- ') });
return { text: '週報寫好了，' + done.length + ' 件完成的事', open: '#/notes/' + id };` }] },
  { id: 'copy', name: '抄成文字', desc: '今天的待辦和日程變成一段字，貼到聊天室給別人看。', icon: 'copy', tint: 'strawberry', version: '1.0', perms: ['read'],
    actions: [{ id: 'today', title: '複製今天的清單', desc: '把今天的日程和待辦變成文字並複製', say: ['複製今天的清單', '今天的待辦抄成文字'], code: `const T = input.today;
const events = (await api.list('event', { limit: 2000 })).filter((e) => e.startAt?.slice(0, 10) === T).sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));
const tasks = (await api.list('task', { limit: 2000 })).filter((t) => t.due && t.due <= T && !['done', 'cancelled'].includes(t.status) || t.doneAt?.slice(0, 10) === T);
if (!events.length && !tasks.length) return '今天沒有東西可以抄。';
const s = [Number(T.slice(5, 7)) + '/' + Number(T.slice(8)), ...events.map((e) => (e.allDay ? '整天' : e.startAt.slice(11, 16)) + ' ' + e.title), ...tasks.map((t) => (t.status === 'done' ? '✓ ' : '□ ') + t.title)].join('\\n');
return { text: s, copy: s, title: '今天的清單' };` }] },
  { id: 'words', name: '今天寫了多少', desc: '算出今天在筆記裡多寫了幾個字，自己訂一個目標。', icon: 'pen-line', tint: 'taro', version: '1.0', perms: ['read'],
    opts: O({ goal: num('一天想寫幾個字', 500) }),
    widgets: [{ id: 'count', title: '今天寫的字', desc: '離目標還有多少', sizes: ['s', 'm'], code: `const count = (s) => (s.match(/[\\u4e00-\\u9fff\\u3040-\\u30ff]|[A-Za-z0-9]+/g) || []).length;
const total = (await api.list('note', { limit: 2000 })).reduce((n, x) => n + count(x.text), 0);
// 每天第一次看的時候記下當時的總字數，之後相減
let base = await api.load();
if (base?.day !== input.today) { base = { day: input.today, total }; await api.save(base); }
const n = Math.max(0, total - base.total), goal = input.opts.goal || 500;
return { big: n.toLocaleString(), unit: '字', bar: n / goal, text: n >= goal ? '今天寫夠了' : '還差 ' + (goal - n) + ' 個字' };` }] },
  { id: 'year', name: '今年走到哪', desc: '一條線看出一年過了多少。', icon: 'hourglass', tint: 'caramel', version: '1.0', perms: [],
    widgets: [{ id: 'bar', title: '今年', desc: '過了幾成、還剩幾天', sizes: ['s', 'm'], every: 720, code: `const d = new Date(input.today + 'T00:00'), y = d.getFullYear(), a = new Date(y, 0, 1), z = new Date(y + 1, 0, 1), p = (d - a) / (z - a);
return { title: y + ' 年', big: Math.floor(p * 100) + '%', bar: p, text: '還有 ' + Math.round((z - d) / 864e5) + ' 天' };` }] },
  { id: 'stale', name: '放很久的事', desc: '找出很久沒動的待辦，看看還要不要做。', icon: 'archive', tint: 'cocoa', version: '1.0', perms: ['read'],
    opts: O({ days: num('幾天沒動算很久', 21) }),
    widgets: [{ id: 'list', title: '放很久的事', desc: '最久沒動的幾件待辦', sizes: ['s', 'm', 'l'], code: `const old = Date.now() - input.opts.days * 864e5;
const l = (await api.list('task', { limit: 2000 })).filter((t) => t.status === 'todo' && !t.repeat && Date.parse(t.updatedAt) < old).sort((a, b) => Date.parse(a.updatedAt) - Date.parse(b.updatedAt));
if (!l.length) return '沒有放太久的事。';
return { list: l.slice(0, 12).map((t) => ({ title: t.title, sub: Math.floor((Date.now() - Date.parse(t.updatedAt)) / 864e5) + ' 天', open: '#/tasks/' + t.id })) };` }] },
  { id: 'random', name: '隨手翻一篇', desc: '每天從舊筆記裡抽一篇給你重看。', icon: 'shuffle', tint: 'strawberry', version: '1.0', perms: ['read'],
    widgets: [{ id: 'one', title: '隨手翻一篇', desc: '今天抽到的舊筆記', sizes: ['s', 'm'], code: `const l = (await api.list('note', { limit: 2000 })).filter((n) => n.text.trim().length > 20 && Date.now() - Date.parse(n.updatedAt) > 3 * 864e5).sort((a, b) => (a.id < b.id ? -1 : 1));
if (!l.length) return '寫滿幾天的筆記以後，這裡會抽一篇給你看。';
// 同一天抽到同一篇
let h = 7; for (const c of input.today) h = (h * 31 + c.charCodeAt(0)) >>> 0;
const n = l[h % l.length], body = n.text.replace(n.title, '').replace(/[#*>=~\`]/g, '').trim();
return { title: n.title || '沒有標題', text: body.slice(0, 160), open: '#/notes/' + n.id };` }] },
  { id: 'space', name: '中英文空格', desc: '在標題的中文和英文、數字中間補上空格，讀起來比較鬆。', icon: 'text-cursor-input', tint: 'gray', version: '1.0', perms: ['read', 'write'],
    actions: [{ id: 'fix', title: '補上中英文空格', desc: '整理待辦、日程和筆記的標題', params: O({ what: str('整理哪一種', 'task', { enum: ['task', 'note', 'event'], enumNames: ['待辦', '筆記', '日程'] }) }), code: `const C = '[\\\\u4e00-\\\\u9fff\\\\u3040-\\\\u30ff]', a = new RegExp('(' + C + ')([A-Za-z0-9])', 'g'), b = new RegExp('([A-Za-z0-9])(' + C + ')', 'g');
let n = 0;
for (const o of await api.list(input.args.what || 'task', { limit: 2000 })) {
  const t = (o.title || '').replace(a, '$1 $2').replace(b, '$1 $2').replace(/ {2,}/g, ' ');
  if (t !== (o.title || '')) { await api.update(o.id, { title: t }); n++; }
}
return n ? '整理了 ' + n + ' 個標題' : '都已經整齊了';` }] },
  { id: 'github', name: 'GitHub 專案', desc: '盯著一個公開專案：星星、待處理的問題、最後一次更新。', icon: 'git-branch', tint: 'cocoa', version: '1.0', perms: ['net'], hosts: ['api.github.com'],
    opts: O({ repo: { type: 'string', title: '專案', description: '寫成 擁有者/名稱', default: 'preactjs/preact' } }),
    widgets: [{ id: 'repo', title: 'GitHub 專案', desc: '星星和最後更新', sizes: ['s', 'm'], every: 120, code: `const r = await api.fetch('https://api.github.com/repos/' + input.opts.repo);
const days = Math.floor((Date.now() - Date.parse(r.pushed_at)) / 864e5);
return { title: r.full_name, big: r.stargazers_count.toLocaleString(), unit: '顆星', text: '待處理 ' + r.open_issues_count + ' 件。' + (days ? days + ' 天前更新' : '今天有更新'), open: r.html_url };` }] },
  { id: 'hn', name: 'Hacker News', desc: '科技圈現在在聊什麼，英文標題。', icon: 'newspaper', tint: 'caramel', version: '1.0', perms: ['net'], hosts: ['hacker-news.firebaseio.com'],
    widgets: [{ id: 'top', title: 'Hacker News', desc: '現在最熱的幾篇', sizes: ['m', 'l'], every: 60, code: `const at = 'https://hacker-news.firebaseio.com/v0/', ids = (await api.fetch(at + 'topstories.json')).slice(0, 10);
const l = await Promise.all(ids.map((id) => api.fetch(at + 'item/' + id + '.json')));
return { list: l.filter(Boolean).map((x) => ({ title: x.title, sub: x.score + ' 分', open: x.url && x.url.startsWith('https:') ? x.url : 'https://news.ycombinator.com/item?id=' + x.id })) };` }] }
];
// 主題：六個主色從一個顏色推出來，加進來以後在主題工坊可以再改
export const THEMES = [['earl', '伯爵茶', '奶茶與舊書', '#c9a27c'], ['hydrangea', '繡球花', '下過雨的藍紫', '#a3b1ee'], ['moss', '苔蘚', '雨後的石頭路', '#8aab6e'], ['bean', '豆沙', '帶灰的紅', '#e0a39b'], ['dusk', '夕燒', '傍晚的橘粉', '#f6a57c'], ['lavender', '薰衣草', '淡淡的紫', '#c3b0ec'], ['cement', '清水模', '沒有顏色的灰', '#b9bcc0'], ['lake', '湖水', '偏綠的藍', '#8fd0cc']];
