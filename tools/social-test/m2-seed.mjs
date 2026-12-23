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
