// 共享筆記、檔案庫的測試材料：在瀏覽器裡畫幾張像照片的圖、幾頁真的會有人寫的筆記，放進聊天室。
import { randomUUID } from 'node:crypto';

/** 在頁面裡畫：'river' 'room' 'stew' 'tent' 'street' 'cat' → [{ data, w, h }] */
export const scenes = (page, names) => page.evaluate((names) => {
  const rnd = (seed) => { let n = seed; return () => { n = (n * 16807) % 2147483647; return n / 2147483647; }; };
  const make = (w, h, seed, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), r = rnd(seed); fn(g, w, h, r); const px = g.getImageData(0, 0, w, h); for (let i = 0; i < px.data.length; i += 4) { const k = (r() - .5) * 13; px.data[i] += k; px.data[i + 1] += k; px.data[i + 2] += k; } g.putImageData(px, 0, 0); return { data: c.toDataURL('image/jpeg', .82), w, h }; };
  const wash = (g, w, h, cs) => { const k = g.createLinearGradient(0, 0, 0, h); cs.forEach((c, i) => k.addColorStop(i / (cs.length - 1), c)); g.fillStyle = k; g.fillRect(0, 0, w, h); }, soft = (g, b, fn) => { g.save(); g.filter = 'blur(' + b + 'px)'; fn(); g.restore(); };
  const art = {
    river: () => make(1200, 675, 7, (g, w, h, r) => { wash(g, w, h, ['#b8c4cf', '#d9d4cb', '#e9d9c2']); ['#8d9a9c', '#74847f', '#5b6d63'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 24) g.lineTo(x, h * (.36 + i * .07) - Math.sin(x / 170 + i * 2) * 38 - r() * 7); g.lineTo(w, h); g.fill(); }); g.fillStyle = '#a9b6b8'; g.beginPath(); g.moveTo(w * .3, h * .58); g.lineTo(w * .62, h * .58); g.lineTo(w * .98, h); g.lineTo(w * .02, h); g.fill(); soft(g, 3, () => { for (let i = 0; i < 90; i++) { g.fillStyle = ['#c9d2d1', '#8fa0a1', '#e8dcc6'][i % 3]; g.globalAlpha = .4; g.fillRect(w * (.1 + r() * .8), h * (.6 + r() * .4), 40 + r() * 120, 2 + r() * 3); } }); g.globalAlpha = 1; g.fillStyle = '#4d4a45'; g.fillRect(0, h * .545, w, 11); for (let i = 0; i < 13; i++) g.fillRect(i * w / 12, h * .545, 9, 46); }),
    room: () => make(960, 720, 11, (g, w, h, r) => { wash(g, w, h, ['#d9cfbd', '#c8baa2']); g.fillStyle = '#efe7d6'; g.fillRect(w * .5, h * .1, w * .42, h * .46); g.strokeStyle = '#8a7658'; g.lineWidth = 7; for (let i = 0; i < 5; i++) g.strokeRect(w * .5 + i * w * .084, h * .1, w * .084, h * .46); for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(w * .5, h * (.1 + i * .115)); g.lineTo(w * .92, h * (.1 + i * .115)); g.stroke(); } g.fillStyle = '#b9a877'; g.beginPath(); g.moveTo(0, h * .66); g.lineTo(w, h * .6); g.lineTo(w, h); g.lineTo(0, h); g.fill(); g.strokeStyle = '#6f6547'; g.lineWidth = 9; for (const [a, b] of [[.2, .02], [.55, .42], [.86, .9]]) { g.beginPath(); g.moveTo(w * a, h * .64); g.lineTo(w * b, h); g.stroke(); } soft(g, 2, () => { g.fillStyle = '#5a4634'; g.fillRect(w * .16, h * .66, w * .28, 16); g.fillStyle = '#7c6146'; g.fillRect(w * .18, h * .68, w * .24, 38); g.fillStyle = '#7f9a8f'; g.beginPath(); g.arc(w * .3, h * .635, 20, 0, 7); g.fill(); }); }),
    stew: () => make(1200, 675, 5, (g, w, h, r) => { wash(g, w, h, ['#6b5444', '#57432f']); soft(g, 26, () => { g.fillStyle = '#2b2018'; g.beginPath(); g.ellipse(w * .5, h * .6, 400, 250, 0, 0, 7); g.fill(); }); g.fillStyle = '#34414a'; g.beginPath(); g.arc(w * .5, h * .54, 292, 0, 7); g.fill(); g.fillStyle = '#4b5a63'; g.beginPath(); g.arc(w * .5, h * .53, 276, 0, 7); g.fill(); g.fillStyle = '#9c3f24'; g.beginPath(); g.arc(w * .5, h * .535, 246, 0, 7); g.fill(); for (let i = 0; i < 46; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 212, x = w * .5 + Math.cos(a) * d, y = h * .535 + Math.sin(a) * d; g.fillStyle = ['#7a3a22', '#c9622f', '#d98a3d', '#8b4a2e', '#e0b25a', '#5b6b3a'][i % 6]; g.beginPath(); g.ellipse(x, y, 20 + r() * 25, 16 + r() * 17, r() * 3, 0, 7); g.fill(); } soft(g, 5, () => { g.globalAlpha = .35; g.fillStyle = '#ffe9cf'; for (let i = 0; i < 10; i++) { g.beginPath(); g.ellipse(w * (.38 + r() * .24), h * (.3 + r() * .4), 30 + r() * 40, 6 + r() * 8, -.5, 0, 7); g.fill(); } }); }),
    tent: () => make(900, 1200, 3, (g, w, h, r) => { wash(g, w, h, ['#1d2a3f', '#3c4c63', '#8b7f7d', '#c99b72']); for (let i = 0; i < 130; i++) { g.fillStyle = '#e8eef6'; g.globalAlpha = .3 + r() * .7; g.fillRect(r() * w, r() * h * .45, 2, 2); } g.globalAlpha = 1; ['#46525c', '#2f3b41'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 18) g.lineTo(x, h * (.58 + i * .08) - Math.abs(Math.sin(x / 90 + i)) * 60 - r() * 22); g.lineTo(w, h); g.fill(); }); g.fillStyle = '#e3a65c'; g.beginPath(); g.moveTo(w * .5, h * .62); g.lineTo(w * .84, h * .84); g.lineTo(w * .16, h * .84); g.fill(); g.fillStyle = '#7e4c2b'; g.beginPath(); g.moveTo(w * .5, h * .62); g.lineTo(w * .57, h * .84); g.lineTo(w * .43, h * .84); g.fill(); g.fillStyle = '#20282a'; g.fillRect(0, h * .84, w, h * .16); }),
    street: () => make(900, 1200, 9, (g, w, h, r) => { wash(g, w, h, ['#c4cdd3', '#dcd7cd']); for (const s of [0, 1]) for (let i = 0; i < 5; i++) { const x = s ? w - i * 90 : i * 90, t = h * (.12 + i * .075); g.fillStyle = ['#5e4a3a', '#6f5946', '#4f4034', '#7a6450', '#5a493b'][i]; g.beginPath(); g.moveTo(s ? w : 0, t - 60); g.lineTo(x + (s ? -92 : 92), t); g.lineTo(x + (s ? -92 : 92), h * .74); g.lineTo(s ? w : 0, h * .96); g.fill(); g.fillStyle = '#d9b36c'; g.globalAlpha = .75; g.fillRect(x + (s ? -64 : 34), t + 90, 30, 74); g.globalAlpha = 1; } g.fillStyle = '#9a9489'; g.beginPath(); g.moveTo(w * .46, h * .56); g.lineTo(w * .54, h * .56); g.lineTo(w, h); g.lineTo(0, h); g.fill(); g.fillStyle = '#a4473c'; g.beginPath(); g.arc(w * .47, h * .52, 13, 0, 7); g.arc(w * .56, h * .5, 12, 0, 7); g.fill(); }),
    cat: () => make(960, 720, 13, (g, w, h) => { wash(g, w, h, ['#c9b9a6', '#a78f78']); g.fillStyle = '#e9e2d6'; g.fillRect(0, h * .72, w, h * .28); g.fillStyle = '#4a4440'; g.beginPath(); g.ellipse(w * .5, h * .66, 190, 170, 0, 0, 7); g.fill(); g.beginPath(); g.arc(w * .5, h * .4, 104, 0, 7); g.fill(); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(w * .5 + s * 96, h * .38); g.lineTo(w * .5 + s * 88, h * .19); g.lineTo(w * .5 + s * 28, h * .28); g.fill(); g.fillStyle = '#c9a94f'; g.beginPath(); g.ellipse(w * .5 + s * 40, h * .39, 15, 18, 0, 0, 7); g.fill(); g.fillStyle = '#1d1a18'; g.beginPath(); g.ellipse(w * .5 + s * 40, h * .39, 4, 16, 0, 0, 7); g.fill(); g.fillStyle = '#4a4440'; } })
  };
  return names.map((n) => art[n]());
}, names);
export const blobs = async (who, room, shots) => { const out = []; for (const s of shots) { const id = randomUUID(); await who.rpc('mini_blob_put', { p_room: room, p_id: id, p_data: s.data, p_name: 'photo.jpg' }); out.push({ id, w: s.w, h: s.h }); } return out; };
export const put = async (who, room, app, kind, item, id = randomUUID(), ver = null) => (await who.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: id, p_item: item, p_ver: ver })).item;
export const mark = (who, id, kind, value = true) => who.rpc('mini_mark', { p_id: id, p_kind: kind, p_value: value });
/** 直接改資料庫（只有測試用：把時間往回撥）。連的是這次測試自己開的那一個資料庫 */
export async function sql(text, ...args) {
  const { createRequire } = await import('node:module'), pg = createRequire(process.env.SOCIAL_DEPS || import.meta.url)('pg');
  const c = new pg.Client({ database: process.env.DEV_DB }); await c.connect(); try { return (await c.query(text, args)).rows; } finally { await c.end(); }
}
export async function until(frame, what, fn, arg, ms = 9000) { try { await frame.waitForFunction(fn, arg, { timeout: ms, polling: 100 }); } catch { throw new Error('沒有等到：' + what); } }
export function check(ok, what) { if (!ok) throw new Error('不對：' + what); console.log('  ✓ ' + what); }
const img = (p, s) => '![' + s + '](mini:' + p.id + '#' + p.w + 'x' + p.h + ')';

/** 一本已經用了一陣子的筆記。a、b、c 三個人輪流寫；回傳 { 標題: 編號 } */
export async function notebook(a, b, c, room) {
  const [river, stew, roomPic, street, tent] = await blobs(a, room, await scenes(a.p, ['river', 'stew', 'room', 'street', 'tent'])), ids = {}; let pos = 0;
  const page = async (who, title, body, o = {}) => { const x = await put(who, room, 'notes', 'page', { title, body, parent: o.up ? ids[o.up] : null, pos: (pos += 1024), data: { ...(o.icon ? { icon: o.icon } : {}), ...(o.tone != null ? { tone: o.tone } : {}), ...(o.cover ? { cover: o.cover.id } : {}), ...(o.pics ? { pics: o.pics.map((p) => p.id) } : {}) } }); ids[title] = x.id; };
  await page(a, '新人必讀', `歡迎。先看完這一頁，其他的慢慢來。

## 這裡是做什麼的

我們四個從 2019 年開始每年一起出門一次，平常就在這裡丟連結、排時間、吵要吃什麼。

## 大家說好的事

1. 訂了什麼就寫進筆記，**不要只講在聊天裡**。
1. 改到別人寫的地方沒關係，版次裡都找得到。
1. 帳當天記，隔天就忘了。

## 有問題找誰

| 什麼事 | 找誰 |
|---|---|
| 住宿、交通 | 予安 |
| 吃的 | 美緒 |
| 錢 | 阿原 |

## 先看這幾頁

- [[京都五天]]
- [[露營清單]]`, { icon: 'door', tone: 0 });
  await page(b, '京都五天', `十二月二十六日出發，三十日回來。飛機已經開票，剩住宿和幾間要預約的店。

## 出發前

- [x] 機票
- [x] 換日圓，每個人先換兩萬
- [ ] 住宿兩間選一間，看 [[住宿比較]]
- [ ] 帶什麼看 [[要帶的東西]]

## 為什麼是這個時候

去年去的時候楓葉剛掉光，路上一半的店在準備過年。那幾天的京都很安靜，早上七點的河邊只有遛狗的人。

> 冬天的京都不是給人看的，是給人住的。

所以這次==不排滿==，每天最多兩個地方，剩下的時間走路。

${img(river, '去年十二月二十八日早上，鴨川')}

---

花費先抓一個人 **三萬五**，含機票。細目阿原會貼在這裡。`, { icon: 'plane', tone: 5, cover: river, pics: [river] });
  await page(a, '住宿比較', `兩間都還能免費取消，二十號之前要決定。

| | 高瀨川那間 | 西陣的町家 |
|---|---:|---:|
| 四晚總價 | 28,400 | 33,600 |
| 離車站 | 走路 6 分 | 公車 25 分 |
| 幾個房間 | 2 | 3 |
| 可以煮飯 | 不行 | 可以 |

${img(roomPic, '西陣那間的一樓')}

## 我的意見

町家貴五千，但是有廚房，而且可以晚上坐在一樓喝酒。

## 美緒的意見

投高瀨川。冬天等公車等二十分鐘會吵架。`, { up: '京都五天', pics: [roomPic] });
  await page(c, '要帶的東西', `## 每個人

- [x] 護照，效期看一下
- [x] 防風的外套
- [ ] 好走的鞋，會走很多石板路
- [ ] 充電器，日本是兩孔的
- [ ] 常用的藥
    - [ ] 胃藥
    - [ ] 止痛藥

## 分著帶

- [ ] 延長線，*阿原*
- [ ] 底片相機，*予安*
- [ ] 保溫瓶兩個，*美緒*`, { up: '京都五天' });
  await page(b, '每天的行程', `# 二十六日，到了

下午四點半落地，出關大概五點半。直接去住的地方放行李。

## 晚餐

[先斗町那一帶](https://www.example.com/pontocho)現場排，不預約。

# 二十七日，北邊

## 早上：下鴨神社

七點半出門，趁糺之森還沒有人。

${img(street, '')}

## 下午：惠文社

> 這間書店我可以待三個小時。

隔壁有咖啡。||美緒生日的禮物在這裡買，她不知道||

# 二十八日，留白

什麼都不排。下雨的話看 [[雨天備案]]。

# 二十九日，伏見

1. 早上爬到四辻就好，不用上山頂
1. 中午吃魚三樓，**要預約**
1. 下午去月桂冠喝酒

\`\`\`
JR 奈良線  京都 → 稻荷   5 分  150 円
京阪本線   伏見稻荷 → 中書島  8 分
\`\`\`

# 三十日，回家

十一點的飛機，七點前要出門。`, { up: '京都五天', pics: [street] });
  await page(c, '雨天備案', `- 錦市場從頭走到尾
- 京都國立近代美術館，*星期一休*
- 澡堂：船岡溫泉`, { up: '每天的行程' });
  await page(c, '讀書會紀錄', `每個月最後一個星期天，輪流選書。

| 月 | 書 | 誰選的 |
|---|---|---|
| 十月 | 雪國 | 美緒 |
| 十一月 | 看不見的城市 | 予安 |
| 十二月 | 山之四季 | 阿原 |`, { icon: 'book-open', tone: 2 });
  await page(a, '十一月，看不見的城市', `## 大家最喜歡的一座城

- 予安：**芝諾比亞**，因為樓梯都通不到地方
- 美緒：**埃爾西莉亞**，用線綁起來的那座
- 阿原：睡著了，沒看完`, { up: '讀書會紀錄' });
  await page(c, '番茄燉牛肉', `**幾人份**　4 人
**要多久**　兩個半小時，大部分在等

## 材料

- [ ] 牛腱一公斤，切大塊
- [ ] 番茄六顆
- [ ] 洋蔥兩顆
- [ ] 紅酒半瓶
- [ ] 月桂葉兩片

## 做法

1. 牛肉擦乾，煎到==每一面都焦==，不要翻太勤。
1. 洋蔥炒軟，加番茄，炒到出水。
1. 倒紅酒，煮滾之後轉最小火。
1. 燉兩個小時，中間不要一直開蓋子。

## 下次可以改的

- 番茄先燙過去皮，口感比較好`, { icon: 'utensils', tone: 1, cover: stew });
  await page(b, '露營清單', `${img(tent, '上次在武陵')}

- [ ] 帳篷兩頂
- [ ] 營燈，電池另外帶
- [ ] 卡式爐和瓦斯兩罐`, { icon: 'flame', tone: 6, pics: [tent] });
  await page(a, '家裡的事', `Wi-Fi 密碼 ||maple-0417||

垃圾車晚上七點四十，星期三、日沒有。`, { icon: 'house', tone: 4 });
  return ids;
}

// ---------- 檔案庫 ----------
const U8 = (s) => Buffer.from(s, 'utf8');
/** 用瀏覽器自己印幾份真的 PDF（有內嵌中文字型、好幾頁） */
async function pdfs(browser, list) {
  const page = await (await browser.newContext()).newPage(), out = {};
  for (const [name, html] of Object.entries(list)) { await page.setContent('<!doctype html><meta charset="utf-8"><style>@page{size:A4;margin:22mm 20mm}body{font:12pt/1.9 serif;color:#222}h1{font-size:22pt;margin:0 0 6mm}h2{font-size:14pt;margin:8mm 0 2mm}table{border-collapse:collapse;width:100%}td,th{border:.4pt solid #888;padding:2mm 3mm;text-align:left}.b{page-break-before:always}</style>' + html); out[name] = await page.pdf({ format: 'A4', printBackground: true }); }
  await page.context().close(); return out;
}
/** 在頁面裡做：一段有起伏的聲音（wav）、三秒的影片（webm） */
const reels = (page) => page.evaluate(async () => {
  const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s); };
  const rate = 16000, secs = 42, n = rate * secs, buf = new DataView(new ArrayBuffer(44 + n * 2)), w = (o, s) => [...s].forEach((c, i) => buf.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); buf.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); buf.setUint32(16, 16, true); buf.setUint16(20, 1, true); buf.setUint16(22, 1, true); buf.setUint32(24, rate, true); buf.setUint32(28, rate * 2, true); buf.setUint16(32, 2, true); buf.setUint16(34, 16, true); w(36, 'data'); buf.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) { const t = i / rate, env = Math.max(0, Math.sin(t * 1.9) * .5 + Math.sin(t * .47 + 1) * .4 + Math.sin(t * 5.3) * .16); buf.setInt16(44 + i * 2, Math.sin(t * 6.283 * (180 + 60 * Math.sin(t * 2))) * env * 26000, true); }
  const c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d'); let k = 0; const paint = () => { const s = g.createLinearGradient(0, 0, 0, 360); s.addColorStop(0, '#8fa7b8'); s.addColorStop(1, '#d9cdb8'); g.fillStyle = s; g.fillRect(0, 0, 640, 360); g.fillStyle = '#5b6d63'; g.beginPath(); g.moveTo(0, 360); for (let x = 0; x <= 640; x += 16) g.lineTo(x, 210 - Math.sin(x / 90 + k / 30) * 26); g.lineTo(640, 360); g.fill(); g.fillStyle = '#f1ede4'; g.beginPath(); g.arc(120 + k * 4, 96, 26, 0, 7); g.fill(); k++; };
  paint(); document.body.append(c); const type = ['video/webm;codecs=vp8', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)), rec = new MediaRecorder(c.captureStream(24), { mimeType: type, videoBitsPerSecond: 900000 }), bits = []; rec.ondataavailable = (e) => e.data.size && bits.push(e.data); const end = new Promise((ok) => { rec.onstop = ok; }); rec.start(200); const t = setInterval(paint, 41); await new Promise((r) => setTimeout(r, 3000)); clearInterval(t); rec.stop(); await end; c.remove();
  return { wav: b64(new Uint8Array(buf.buffer)), webm: b64(new Uint8Array(await new Blob(bits).arrayBuffer())) };
});
/** 一整箱真的會有人放的檔案：[{ name, mimeType, buffer }]，可以直接交給檔案選擇 */
export async function papers(a) {
  const { createRequire } = await import('node:module'), F = createRequire(import.meta.url)('../../vendor/fflate/fflate.umd.js'), [river, room, street, tent, stew, cat] = await scenes(a.p, ['river', 'room', 'street', 'tent', 'stew', 'cat']), jpg = (s) => Buffer.from(s.data.split(',')[1], 'base64'), { wav, webm } = await reels(a.p);
  const pdf = await pdfs(a.ctx.browser(), {
    ticket: '<h1>電子機票收據</h1><p>旅客：林予安<br>訂位代號：QX7R2M</p><table><tr><th>日期</th><th>航班</th><th>起飛</th><th>抵達</th></tr><tr><td>12 月 26 日</td><td>CI 156</td><td>桃園 13:05</td><td>大阪 16:40</td></tr><tr><td>12 月 30 日</td><td>CI 157</td><td>大阪 11:10</td><td>桃園 13:25</td></tr></table><h2>行李</h2><p>托運 23 公斤一件，手提 7 公斤一件。請在起飛前兩小時完成報到。</p>',
    lease: '<h1>房屋租賃契約書</h1><p>立契約書人出租人陳美華（以下簡稱甲方）與承租人林予安（以下簡稱乙方），就下列房屋之租賃事宜，雙方同意訂立本契約，條款如下。</p><h2>第一條　房屋標示</h2><p>臺北市大安區和平東路二段某號三樓，全部。</p><h2>第二條　租賃期間</h2><p>自民國一百一十六年二月一日起至一百一十七年一月三十一日止，計一年。</p><h2>第三條　租金</h2><p>每月新臺幣貳萬捌仟元整，乙方應於每月五日前匯入甲方指定帳戶。</p><div class="b"><h2>第四條　擔保金</h2><p>擔保金為兩個月租金，計新臺幣伍萬陸仟元整，乙方於簽訂本契約之同時給付甲方。</p><h2>第五條　稅費</h2><p>房屋稅、地價稅由甲方負擔；水費、電費、瓦斯費、網路費由乙方負擔。</p></div><div class="b"><h2>第六條　修繕</h2><p>房屋或附屬設備損壞時，應由甲方負責修繕，但因乙方故意或過失所致者不在此限。</p></div>'
  });
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"', xml = (t) => U8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + t), rn = (t, pr = '') => '<w:r>' + (pr ? '<w:rPr>' + pr + '</w:rPr>' : '') + '<w:t xml:space="preserve">' + t + '</w:t></w:r>', wp = (inner, pr = '') => '<w:p>' + (pr ? '<w:pPr>' + pr + '</w:pPr>' : '') + inner + '</w:p>', li = (id, t, d = 0) => wp(t, '<w:numPr><w:ilvl w:val="' + d + '"/><w:numId w:val="' + id + '"/></w:numPr>'), tr = (r) => '<w:tr>' + r.map((x) => '<w:tc><w:tcPr/>' + wp(rn(x)) + '</w:tc>').join('') + '</w:tr>';
  const docx = Buffer.from(F.zipSync({
    '[Content_Types].xml': xml('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'), 'word/media/image1.jpeg': jpg(room),
    'word/_rels/document.xml.rels': xml('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId7" Type="image" Target="media/image1.jpeg"/><Relationship Id="rId8" Type="hyperlink" Target="https://example.com/" TargetMode="External"/></Relationships>'),
    'word/styles.xml': xml('<w:styles ' + W + '><w:style w:type="paragraph" w:styleId="a"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="a3"><w:name w:val="Title"/><w:basedOn w:val="a"/></w:style><w:style w:type="paragraph" w:styleId="2"><w:name w:val="heading 2"/><w:basedOn w:val="a"/><w:pPr><w:outlineLvl w:val="1"/></w:pPr></w:style></w:styles>'),
    'word/numbering.xml': xml('<w:numbering ' + W + '><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="decimal"/></w:lvl><w:lvl w:ilvl="1"><w:numFmt w:val="lowerLetter"/></w:lvl></w:abstractNum><w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num></w:numbering>'),
    'word/document.xml': xml('<w:document ' + W + '><w:body>' + wp(rn('會議紀錄', '<w:b/>'), '<w:pStyle w:val="a3"/>') + wp(rn('時間：', '<w:b/>') + rn('十二月十二日晚上八點')) + wp(rn('到的人：', '<w:b/>') + rn('予安、阿原、美緒')) + wp('')
      + wp(rn('住宿'), '<w:pStyle w:val="2"/>') + wp(rn('投票的結果是高瀨川那間，') + rn('阿原', '<w:b/>') + rn('負責訂，') + rn('二十號之前要付清', '<w:highlight w:val="yellow"/>') + rn('。') + '<w:del><w:r><w:delText>這句刪掉了</w:delText></w:r></w:del>') + wp('<w:r><w:drawing><wp:inline><wp:extent cx="4572000" cy="3429000"/><a:graphic><a:graphicData><a:blip r:embed="rId7"/></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>')
      + wp(rn('交通'), '<w:pStyle w:val="2"/>') + li(1, rn('第一天直接坐電車到京都')) + li(1, rn('不買周遊券，') + rn('算過不划算', '<w:strike/>') + rn('算過差兩百')) + li(1, rn('大阪那天再買'), 1) + li(1, rn('回程的特急先劃位'))
      + '<w:tbl>' + tr(['哪一段', '多少', '誰買']) + tr(['關西機場到京都', '3,600', '予安']) + tr(['京都到伏見', '420', '各自']) + '</w:tbl>'
      + wp(rn('下次什麼時候再講'), '<w:pStyle w:val="2"/>') + li(2, rn('出發前三天，線上十五分鐘')) + li(2, rn('保險的單子 *放在* 檔案庫 [合約]')) + '<w:sectPr/></w:body></w:document>')
  }));
  const cell = (ref, v) => (typeof v === 'number' ? '<c r="' + ref + '"><v>' + v + '</v></c>' : '<c r="' + ref + '" t="inlineStr"><is><t>' + v + '</t></is></c>'), grid = (rows) => '<?xml version="1.0"?><worksheet><sheetData>' + rows.map((r, i) => '<row r="' + (i + 1) + '">' + r.map((v, k) => cell('ABCDEFG'[k] + (i + 1), v)).join('') + '</row>').join('') + '</sheetData></worksheet>';
  const xlsx = Buffer.from(F.zipSync({ 'xl/workbook.xml': U8('<?xml version="1.0"?><workbook xmlns:r="r"><sheets><sheet name="花費" sheetId="1" r:id="rId1"/><sheet name="每個人" sheetId="2" r:id="rId2"/></sheets></workbook>'), 'xl/_rels/workbook.xml.rels': U8('<?xml version="1.0"?><Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>'),
    'xl/worksheets/sheet1.xml': U8(grid([['項目', '誰付的', '日圓', '台幣', '備註'], ['住宿四晚', '阿原', 132000, 28400, '高瀨川那間'], ['機票三張', '予安', 0, 31350, '已開票'], ['河豚', '美緒', 27000, 5810, '二十八日晚上，要先付訂金'], ['電車、公車', '大家', 9600, 2065, ''], ['下鴨神社的甜點', '美緒', 2400, 516, '']])), 'xl/worksheets/sheet2.xml': U8(grid([['名字', '先付了', '該付'], ['予安', 31350, 22714], ['阿原', 28400, 22714], ['美緒', 6326, 22714]])) }));
  const zip = Buffer.from(F.zipSync({ '底片掃描/R0012.jpg': jpg(river), '底片掃描/R0013.jpg': jpg(cat), '說明.txt': U8('武陵那次的，先傳小圖，大圖要的話跟我說。') }));
  const f = (name, mimeType, buffer) => ({ name, mimeType, buffer: Buffer.from(buffer) });
  return {
    ticket: f('電子機票_林予安_CI156_1226.pdf', 'application/pdf', pdf.ticket), lease: f('租約 2027 和平東路三樓.pdf', 'application/pdf', pdf.lease), docx: f('12.12 會議紀錄.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', docx), xlsx: f('京都花費.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xlsx),
    river: f('IMG_2041.jpg', 'image/jpeg', jpg(river)), room: f('西陣那間的一樓.jpg', 'image/jpeg', jpg(room)), street: f('IMG_2077.jpg', 'image/jpeg', jpg(street)), tent: f('武陵的營地.jpg', 'image/jpeg', jpg(tent)), stew: f('IMG_2102.jpg', 'image/jpeg', jpg(stew)), cat: f('阿原家的貓.jpg', 'image/jpeg', jpg(cat)),
    wav: f('團練錄音 第二首.wav', 'audio/wav', Buffer.from(wav, 'base64')), webm: f('河邊走路.webm', 'video/webm', Buffer.from(webm, 'base64')), zip: f('武陵底片掃描.zip', 'application/zip', zip),
    txt: f('歌詞草稿.txt', 'text/plain', U8('第二首，副歌還沒定\n\n你把窗戶留一條縫\n風就認得路\n我把燈留在樓梯口\n你就不用摸黑\n\n（這裡空八拍）\n\n後來每個冬天\n都從那條縫進來\n我們坐著不說話\n聽水壺慢慢響')), md: f('器材清單.md', 'text/markdown', U8('# 器材清單\n\n- [x] 鼓棒兩副\n- [ ] 9 號電池\n- [ ] 效果器的線，**短的那條**\n\n| 誰 | 帶什麼 |\n|---|---|\n| 阿原 | 貝斯、線 |\n| 予安 | 鍵盤 |\n')), csv: f('通訊錄.csv', 'text/csv', U8('名字,電話,備註\n陳師傅,0912-000-111,"修水管，要先打電話"\n房東陳小姐,02-2700-0000,\n')),
    html: f('報名頁<img src=x onerror=alert(1)>.html', 'text/html', U8('<!doctype html><script>parent.HACKED=1;top.HACKED=1</script><h1>報名</h1>')), svg: f('標誌.svg', 'image/svg+xml', U8('<svg xmlns="http://www.w3.org/2000/svg" onload="top.HACKED=1"><script>top.HACKED=1</script><circle r="9"/></svg>'))
  };
}
/** 按一顆會叫出檔案選擇的按鈕，把檔案交給它 */
export async function give(a, button, files) { const [c] = await Promise.all([a.p.waitForEvent('filechooser'), button.click()]); await c.setFiles([files].flat()); }
