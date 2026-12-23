// 請 AI 寫一個聊天室小程式。用的是使用者自己選的 AI（YWMaker，跟 APP 工坊同一個接頭），花的是做的人自己的額度。
// 送出去的只有：使用者在這裡打的描述、這個小程式自己的程式碼、它的錯誤訊息。聊天內容、成員名字、小程式裡存的資料都不會送。
const SYS = `你替一個聊天室做小工具，給一小群朋友一起用。只輸出一份 HTML，不要解釋，不要 Markdown。

格式：
<title>2 到 8 個字的名字</title>
<meta name="description" content="10 個字以內的說明">
內容 HTML、一個 <style>（可省略）、一個 <script>。不要寫 <!doctype>、<html>、<head>、<body>。

執行環境：沙盒裡的手機網頁，寬約 390px，也可能是平板。完全沒有網路：不能載入任何外部檔案、字型、圖片、套件，不能 fetch。不能用 alert、confirm、prompt、localStorage、window.open、表單送出、iframe。

存資料一律用全域的 room（大家共用，會同步）：
room.me 我的編號；room.people [{id,name}]；room.name(id) 名字
room.all('votes') → 這一類的所有資料（舊到新），每筆有 id、by（誰寫的）、at（毫秒）、mine（是不是我寫的）和你存的欄位
await room.add('votes', {…}) → 新的 id；room.set(id, {改的欄位})（給 null 是拿掉欄位）；room.del(id)
room.on(fn) 一開始和每次資料變了都會叫 fn，畫面一律在這裡重畫
room.now() 伺服器時間（毫秒），計時、比日期都用它；room.toast('短句')
分類名稱是小寫英文。my_ 開頭的（例如 my_vote）只有寫的人能改，投票、打卡用這種。luck_ 開頭的，伺服器會加上 luck（0 到 1 的亂數），之後誰都不能改；抽籤、隨機一律用這個，不要用 Math.random 決定結果。
一筆最多 6000 字，全部最多 1500 筆。不同人的東西存成不同筆，不要把所有人塞進同一筆，會互相蓋掉。

畫面用全域的 ui：
ui.h('button.main', {onclick}, '字', 子元素…) 建元素；ui.put(容器, …內容) 換掉內容；await ui.ask('問題', '確定的字') → true/false；ui.day(時間)、ui.ago(時間)、ui.key(時間)=YYYY-MM-DD；ui.icon('x'|'plus'|'minus'|'check'|'trash'|'left'|'right'|'up'|'down'|'star'|'heart') 線條圖示
朋友打的字只能用 ui.h 或 textContent 放進畫面，不要用 innerHTML。
輸入框放在不會重畫的地方，免得打到一半被清掉。

樣式已經有了，直接用：h1 h2 h3 small .muted .big（大數字）.num .card .list（裡面每個子元素是一列）.row（橫排）.grow .wrap .empty .space（上方留白）.bar>i（進度條）；button、button.main（一個畫面只用一個）、button.wide、button.quiet、button.chip（配 aria-pressed）；input、select、textarea、label。
顏色只用變數：--ink --ink2 --ink3 --line --solid --surface2 --acc --acc-soft --sel --bad，淺色深色都會自己換。不要漸層、發光、陰影、骰子、表情符號當圖示。

要求：繁體中文，字少而清楚。沒有資料時說明第一步做什麼。名字很長、二十個人、同時有人在用都要正常。可按的東西至少 44px 高。刪除之前先用 ui.ask 問。不要做成登入頁，不要跟人要密碼、信用卡、證件。`;

let loading = null;
/** 這一頁還沒有 YWMaker 就載入。沒有接上 AI 時 info().ready 是 false */
export const maker = () => (window.YWMaker ? Promise.resolve(window.YWMaker) : (loading ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('../ai-maker.js', import.meta.url).href; s.onload = () => ok(window.YWMaker); s.onerror = () => { loading = null; s.remove(); no(new Error('AI 沒有載入，檢查網路再試')); }; document.head.append(s); })));
/** { ready, text }：能不能用、這次大概花多少（給按鈕下面那一句） */
export async function price(old = '') { const M = await maker(), i = await M.info(true); return { ready: !!M.live && i.ready, text: M.live && i.ready ? M.costText(old ? Math.max(3500, Math.min(16000, old.length)) : 4500, false, i) : '' }; }

const clean = (t, n) => String(t || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim().slice(0, n);
export function read(html) {
  return { title: clean(/<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1], 16), about: clean(/<meta[^>]*name=["']?description["']?[^>]*content=["']([^"']*)["']/i.exec(html)?.[1], 40) };
}
/** want 想要什麼、html 目前的程式（改版時）、error 剛剛的錯誤 → { html, title, about } */
export async function make({ want, html = '', error = '' }) {
  if (html.length > 100000) throw new Error('這個程式太大，AI 沒辦法整份修改');
  const M = await maker();
  const prompt = !html ? '做這個工具：\n' + want : '這是目前的程式：\n' + html + '\n\n' + (error ? '執行時出現這個錯誤，找出原因修好：' + error + '\n' : '') + (want ? '照這個要求改，其他保持原樣：' + want + '\n' : '') + '輸出改好的完整程式。已經存在的資料分類和欄位名稱不要改，大家的舊資料才讀得到。';
  let r; try { r = await M.ask({ system: SYS, prompt: prompt.slice(0, 120000), maxTokens: 12000, long: true, timeoutMs: 240000 }); }
  catch (e) { throw e.code === 'quota' ? new Error('AI 額度不夠，補充之後再試') : e.code === 'timeout' ? new Error('AI 想太久了，把描述寫短一點再試') : e; }
  if (r.truncated) throw new Error('寫到一半就停了，把要求拆小一點再試');
  const raw = String(r.text), out = (/```(?:html)?\s*([\s\S]*?)```/i.exec(raw)?.[1] || raw.slice(Math.max(0, raw.search(/<(title|meta|style|div|main|section|h1|!doctype|html)\b/i)))).trim();
  if (!/<script[\s>]/i.test(out) || out.length < 120) throw new Error('AI 沒有寫出能用的程式，換個說法再試'); if (out.length > 150000) throw new Error('程式太大了，把要求拆小一點再試');
  return { html: out, ...read(out) };
}
