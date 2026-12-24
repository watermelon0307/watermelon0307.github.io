// 從一句話聽出研究室要做的事：引用格式、時間軸、矛盾、比較、報告。純函式，不碰資料與畫面，才能單獨測。
import { plain, whensIn } from './events.mjs';

const word = (w) => new RegExp(`(?:^|[^a-z])${w}(?![a-z])`, 'i'), STYLE = [['apa', word('apa')], ['mla', word('mla')], ['chicago', /芝加哥|(?:^|[^a-z])(?:chicago|turabian)(?![a-z])/i], ['ieee', word('ieee')]];
/** 句子裡說的引用格式：大小寫、全形、芝加哥都認 → 'apa' … 或 '' */
export const styleIn = (t) => STYLE.find(([, re]) => re.test(plain(t)))?.[0] || '';
const withStyle = (t, more = {}) => { const style = styleIn(t); return { ...(style ? { style } : null), ...more }; };

// ---------- 引用 ----------
const LIST = '(?:參考書目|參考文獻|引用文獻|文獻清單|bibliography|works cited)';
export function hearBibliography(t) {
  const s = plain(t); if (!new RegExp(`(?:排|產生|列出|做|給我|輸出|匯出).{0,16}${LIST}|${LIST}.{0,4}(?:排|列|輸出|匯出)(?:成|出來|一下|好|$)`, 'i').test(s)) return null;
  const format = /bibtex/i.test(s) ? 'bibtex' : /(?:^|[^a-z])ris(?![a-z])/i.test(s) ? 'ris' : ''; return { args: withStyle(s, format ? { format } : {}), score: 0.88 };
}
const NAMED = `(?:apa|mla|chicago|turabian|芝加哥|ieee)\\s*(?:\\d+|第?\\s*[七九十]+\\s*版)?`, OTHER = /標題|題目|名稱|名字|檔名|檔案|資料夾|標籤|內容|這段|這句|主題|外觀/;
/** 「改成 MLA」「引用格式換成芝加哥」：換平常用的格式。說了要改別的東西（標題改成 MLA）就不是 */
export function hearStyle(t) {
  const s = plain(t).trim(), style = styleIn(s); if (!style || OTHER.test(s) || hearBibliography(s)) return null;
  if (new RegExp(`^(?:請|幫我|麻煩|那|就|還是|再|先|都)*\\s*(?:(?:改|換|切換)(?:成|到|為|用|回)?|改用|用)\\s*${NAMED}\\s*(?:的)?(?:引用)?(?:格式|樣式)?(?:好了|吧|就好|看看|來排)?[。.!！]?$`, 'i').test(s)) return { args: { style }, score: 0.92 };
  return /(?:引用|書目|文獻|引註|citation)/i.test(s) && /改|換|設|切換|用/.test(s) && /格式|樣式|風格|書目|文獻|引註/.test(s) && !/報告|論文(?!格式)|筆記/.test(s) ? { args: { style }, score: 0.92 } : null;
}
export function hearReport(t) {
  const s = plain(t); if (!/研究|來源|文獻|證據/.test(s)) return null; if (/(?:排|整理|變|做|畫|轉)(?:成|出).{0,6}(?:心智圖|思維導圖|心智導圖)/.test(s)) return { args: { as: 'mindmap' }, score: 0.9 };
  return /(?:研究|來源|文獻|證據).{0,30}(?:排成|寫成|整理成|變成|做成|產生).{0,16}報告/.test(s) ? { args: withStyle(s), score: 0.9 } : null;
}

// ---------- 時間軸 ----------
const AXIS = '(?:我的|這個|那個)?(?:研究(?:室|題目)?(?:裡|裡面|上)?的?)?時間軸(?:上|裡面|裡|中)?', ELSE = /照片|相簿|日記|手帳|行程|日曆|族譜|專案|甘特|影片|剪輯|音樂|聲音|劇情|故事|旅行|健康/, ASK = '(?:請|幫我|麻煩|我想|我要)?\\s*';
const ADD = [new RegExp(`^${ASK}(?:把|將)\\s*(.+?)\\s*(?:加|記|放|寫|補|排)(?:進|到|入|上|在)去?\\s*${AXIS}[。.!！]?$`), new RegExp(`^${ASK}(?:在)?\\s*${AXIS}\\s*再?(?:加|記|補|寫|放|新增)(?:上|入|進|下)?\\s*(?:一(?:件|筆|個)(?:事件|事情|事)?)?[:：，,\\s]*(.*)$`), new RegExp(`^${ASK}(?:加|記|補|新增)(?:上|入|下)?\\s*(.+?)\\s*(?:到|進|在)\\s*${AXIS}[。.!！]?$`)];
const bare = (t) => t.replace(/^[\s，,、：:的]+|[\s，,、：:]+$/g, '').replace(/^[「『"《](.+)[」』"》]$/, '$1').replace(/\s*[(（]\s*[)）]\s*/g, '').trim();
/** 「把 1979 年國際兒童年加進研究時間軸」→ { args:{ when, text }, score }。少了哪一個就先問 */
export function hearEvent(t) {
  const raw = String(t || '').trim(); if (!/時間軸/.test(raw) || ELSE.test(raw)) return null; const m = ADD.map((re) => re.exec(raw)).find(Boolean); if (!m) return null; const said = bare(m[1] || '').replace(/^一(?:件|筆|個)(?:事件|事情|事)$/, ''), w = whensIn(said)[0], mine = /研究/.test(raw); if (!mine && !w) return null;
  const when = w ? said.slice(w.i, w.j).trim() : '', text = bare(w ? said.slice(0, w.i) + said.slice(w.j) : said), ask = [...(when ? [] : [{ field: 'when', text: text ? `「${text.slice(0, 20)}」是哪一年，或哪一天？` : '什麼時候發生的？只知道哪一年也可以。', type: 'text' }]), ...(text ? [] : [{ field: 'text', text: '那時候發生了什麼？', type: 'text' }])];
  return { args: { ...(when ? { when } : null), ...(text ? { text } : null) }, score: mine ? 0.95 : 0.8, ...(ask.length ? { ask } : null) };
}
/** 「看研究時間軸」「從來源裡找出有年份的句子」 */
export function hearTimeline(t) {
  const s = plain(t).trim(); if (ELSE.test(s)) return null; const find = /(?:來源|文獻|資料|研究).{0,10}(?:年份|年代|哪一年|事件|時間軸)/.test(s) && /找|挑|抓|整理(?:出|成)|排(?:成|出)|列出/.test(s) && !/書目/.test(s); if (find) return { args: { find: true }, score: 0.9 };
  return new RegExp(`^${ASK}(?:看|看看|看一下|打開|開啟|開|給我看|列出)?\\s*(?:我的|這個)?研究(?:室|題目)?(?:裡|裡面)?的?時間軸(?:上|裡面|裡)?(?:有)?(?:什麼|哪些(?:事件|事)?|長怎樣)?[？?。]?$`).test(s) ? { args: {}, score: 0.94 } : null;
}

// ---------- 矛盾 ----------
const ABOUT = /來源|文獻|資料|論文|證據|說法|研究|主張|觀點|書裡|網頁|文章/, FIGHT = /矛盾|打架|對不上|不一致|不一樣|相反|抵觸|互相衝突|相衝突/, NOT_THIS = /行程|日程|會議|時間|設定|年齡|世界觀|角色|人物|檔案|版本|備份|帳|密碼/;
export function hearClash(t) { const s = plain(t); if (NOT_THIS.test(s)) return null; if (ABOUT.test(s) && FIGHT.test(s) && /有沒有|有無|是不是|是否|哪|找|看|檢查|嗎|會不會|互相|比/.test(s)) return { args: {}, score: 0.9 }; return /(?:找|看|列).{0,6}(?:正反(?:兩邊|兩面|雙方)|矛盾的(?:地方|說法))|^比較(?:一下)?(?:這|那)(?:些|幾個|幾份)?(?:來源|文獻|論文|說法|觀點)/.test(s) ? { args: {}, score: 0.88 } : null; }

// ---------- 比較 ----------
const KNOWN = /^(?:功能|價格|價錢|費用|售價|定位|優點|缺點|優缺點|優劣|規格|速度|效能|續航|重量|大小|尺寸|容量|評價|客服|安全性?|隱私|平台|介面|體驗|外觀|品質|保固|難度|學費|薪水|福利|交通|差異|差別|不同|適合誰)$/;
// 這些有別的功能在比：花費、睡眠、檔案、版本…
const OWN = /^(?:這|那|上|下|本|去|今|明|前|後)[個]?(?:月|週|年|季|天|禮拜|星期|次)|^[一二兩三四五六七八九十\d]+月$|檔案|照片|圖片|筆記|版本|文件|畫布|待辦|花費|支出|收入|體重|睡眠|步數|行程|天氣|氣溫|匯率|時區/;
const FIELD = { 優缺點: ['優點', '缺點'], 優劣: ['優點', '缺點'], 差異: [], 差別: [], 不同: [], 價錢: ['價格'], 售價: ['價格'] }, split = (s) => s.split(/\s*(?:、|，|,|以及|還有|和|跟|與|及|或|\bvs\.?(?![a-z])|\band\b)\s*/i).map((x) => x.replace(/^[「『"《]|[」』"》]$/g, '').trim()).filter(Boolean);
/** 「比較 Notion 和 Obsidian 的功能和價格」→ { args:{ items, fields }, score } */
export function hearCompare(t) {
  const m = /^(?:請|幫我|麻煩|我想要?|我要|可以)*\s*(?:比較(?:一下)?|比一比|對比(?:一下)?)(?!喜歡|想|好|常|會|難|容易|早|晚|貴|便宜|快|慢|多|少)\s*(.{3,80}?)[。.!！？?]?$/.exec(String(t || '').trim()); if (!m) return null; let [body, tail] = [m[1], '']; const cut = /^(.+?)(?:之間|兩者|兩個)?的([^的]{1,30})$/.exec(body) || /^(.+?)[，,：:\s]+(?:要?比|看|從)\s*(.{2,30})$/.exec(body); if (cut) [, body, tail] = cut;
  const items = split(body), said = tail ? split(tail) : []; if (items.length < 2 || items.length > 6 || items.some((x) => x.length > 24 || OWN.test(x) || /^(?:這|那)/.test(x)) || said.some((x) => x.length > 10 || OWN.test(x))) return null;
  const fields = [...new Set(said.flatMap((x) => FIELD[x] || [x]))]; return { args: { items, ...(fields.length ? { fields } : null) }, score: said.some((x) => KNOWN.test(x)) ? 0.9 : said.length ? 0.8 : 0.78 };
}
