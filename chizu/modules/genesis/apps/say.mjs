// 聽得出一句話在說哪個應用、要對它做什麼。只比對，不動資料；話已經換成繁體（ai/hant.mjs）。
// 句子裡有自己應用的名字，優先當成在說那個應用。名字前後的字決定是刪、改、匯出、加一筆還是問。
import { store } from '../../../core/store.mjs';
import { foldText } from '../../../core/find.mjs';
import { peekApps } from './list.mjs';

const ASKING = '(?:請問?|麻煩|拜託|芝芝|可不可以|可以|能不能|幫我|幫忙|幫|我想要?|我要|想要?|直接|順便|再|[，,\\s])*', END = '(?:吧|了|好了|謝謝|[。！!～~\\s])*$';
const before = (re) => new RegExp(`^${ASKING}(?:${re})\\s*$`, 'i'), after = (re) => new RegExp(`^\\s*(?:${re})${END}`, 'i'), INSIDE = '(?:裡面?|裏面?|中|內)?的?\\s*';
/** 話裡說到的應用（名字長的優先）和它前後的字；沒說到就是 null */
export function aboutApp(text) {
  const f = foldText(text), hit = peekApps().map((app) => ({ app, at: app.title.length > 1 ? f.indexOf(foldText(app.title)) : -1 })).filter((x) => x.at >= 0).sort((a, b) => b.app.title.length - a.app.title.length)[0]; if (!hit) return null;
  return { app: hit.app, head: text.slice(0, hit.at).replace(/[「『《\s]+$/, ''), tail: text.slice(hit.at + hit.app.title.length).replace(/^[」』》\s]*(?:(?:這一?個|這款|那個)?(?:應用程式|應用|App)\s*)?/i, '') };
}
/** 這個應用裡叫這個名字的資料：名字整個出現在話裡的優先；沒有的話，只說了一部分、又剛好只有一筆的也算（what） */
function rowsIn(app, text, what = '') {
  const mine = new Set(Object.values(app.tables || {})), f = foldText(text), w = foldText(what.trim()), all = store.all('record').filter((r) => mine.has(r.collectionId) && r.title?.trim().length > 1), l = all.filter((r) => f.includes(foldText(r.title.trim()))).sort((a, b) => b.title.length - a.title.length);
  if (l.length || w.length < 2) return l.filter((r) => r.title === l[0].title); const part = all.filter((r) => foldText(r.title).includes(w)); return part.length === 1 ? part : [];
}
const partOf = (app, text) => { const f = foldText(text), s = app.spec || {}; return [...(s.pages || []).map((p) => p.title), ...(s.tables || []).flatMap((t) => (t.fields || []).map((x) => x.name))].some((n) => n && f.includes(foldText(n))); };

// ---------- 刪除 ----------
const DROP = '刪掉|刪除|刪了?|移除|拿掉|去掉|丟掉|不要|解除安裝|(?:丟|移)[到進]垃圾桶';
/** 整個應用、裡面的一筆，或它的一頁一欄 → { app } ｜ { app, rows } ｜ { app, change } */
export function dropIn(text) {
  const x = aboutApp(text); if (!x) return null; const whole = (before(DROP).test(x.head) && after('').test(x.tail)) || (before('(?:把|將)?').test(x.head) && after(`整個?(?:${DROP})|(?:${DROP})`).test(x.tail)); if (whole) return { app: x.app };
  const m = before(DROP).test(x.head) ? [null, x.tail] : before('(?:把|將|從|在)?').test(x.head) ? new RegExp(`^(.*?)(?:給我|都|全部)?(?:${DROP})(.*?)${END}`).exec(x.tail) : null; if (!m) return null;
  const what = (m[1] || m[2] || '').replace(new RegExp('^' + INSIDE), '').replace(/^(?:那一?|這一?)?[部本個筆張件篇]?/, '').trim(); if (!what) return null; const rows = rowsIn(x.app, what, partOf(x.app, what) ? '' : what); if (rows.length) return { app: x.app, rows }; return /(?:欄位?|頁面?|分頁|按鈕|搜尋|篩選|統計|圖表|提醒)$/.test(what) || partOf(x.app, what) ? { app: x.app, change: `拿掉${what.replace(/(?:這一?|那一?)?(?:個|頁|欄)?的?欄位?$/, '')}` } : null;
}

// ---------- 匯出 ----------
const SAVE = '匯出|輸出|導出|下載|備份|打包|分享|存', AS = [['csv', /csv/i], ['xlsx', /excel|xlsx|試算表/i], ['pwa', /pwa|離線網頁/i], ['html', /html|網頁/i], ['spec', /json|規格|spec/i]];
/** 匯出成什麼：說了格式照格式；說「資料、備份」就連資料一起 */
export function exportIn(text) {
  const x = aboutApp(text); if (!x) return null; const rest = '(?:的?(?:全部|所有)?(?:資料|內容|記錄|紀錄))?\\s*(?:(?:成|為|做|到|給)?.{0,14})?';
  const front = before(`(?:把|將)?(?:${SAVE})(?:一份)?`).test(x.head) && after(rest).test(x.tail), back = before('(?:把|將)?').test(x.head) && new RegExp(`^(?:的?(?:全部|所有)?(?:資料|內容|記錄|紀錄))?\\s*(?:給我)?(?:${SAVE})(?:起來|下來|一份)?(?:成|為|做|到|給)?.{0,14}${END}`, 'i').test(x.tail); if (!front && !back) return null;
  const as = AS.find(([, re]) => re.test(x.tail))?.[0] || 'file'; if (as === 'file' && back && /^存/.test(x.tail) && !/檔/.test(x.tail)) return null; return { app: x.app, as, data: ['csv', 'xlsx'].includes(as) || /資料|內容|記錄|紀錄|備份/.test(text) };
}

// ---------- 改樣子、加一筆 ----------
const PART = /欄位|(?:^|[一個])欄|頁面?(?:$|叫|：)|分頁|月曆|行事曆|看板|圖表|統計|搜尋|篩選|按鈕|提醒|通知|匯出|深色|夜間|時間軸|排行|年度回顧|封面牆|助手|密碼/, TURN = '改成|改為|改用|改叫|改名|改一下|改|換成|換上|換個|換|變成|變|調成|調整|設成|套用|用上';
const ADD = '加入|加上|加進|新增|增加|加|多', NOTE = '記錄|記下|記上|記|登記|登錄|放進|放|補上|補', ONE = '(?:了|一下)?\\s*(?:(?:一|兩|幾|\\d+)?\\s*(?:部|本|筆|則|項|條|張|篇|位|隻|件|首|間|家|題|盆|箱|道|場|款|份))', SOME = '(?:一?個|一種)';
const known = async (word) => { const { guessField } = await import('../generate/words.mjs'); return word.length <= 6 && !!guessField(word, { strict: true }); };
const isRecordWord = (app, s) => (app.spec?.tables || []).some((t) => foldText(s).startsWith(foldText(t.name)));
/** 要改這個應用的樣子或欄位 → { app, change }；change 沒有就是只說要改、沒說改什麼 */
export async function changeIn(text) {
  const x = aboutApp(text); if (!x) return null; const drop = dropIn(text); if (drop) return drop.change ? { app: x.app, change: drop.change } : null;
  if (before('改造|修改|調整|美化|改一下|更新一下').test(x.head)) { const rest = x.tail.replace(/^[，,：:\s]+/, ''); return { app: x.app, change: rest && !after('').test(rest) ? rest : '' }; } if (!before('(?:把|將|給|幫|替|在|讓|對)?').test(x.head)) return null;
  const s = x.tail.replace(/^[，,：:\s]+/, '').replace(/(?:嗎|呢|好不好|可以嗎)?[?？]*$/, ''), inner = s.replace(new RegExp('^' + INSIDE), '').replace(new RegExp('^' + ASKING), ''); if (new RegExp(`^(?:的?(?:整個)?(?:外觀|風格|顏色|主題|樣子|字體|字|名字|名稱|標題|背景|首頁)?\\s*)(?:${TURN})`).test(s)) return rowsIn(x.app, s).length ? null : { app: x.app, change: s.replace(/^的/, '') };
  const m = new RegExp(`^(?:幫我|再|要|想要)*(?:${ADD}|放)(.+)$`).exec(inner); if (m && !new RegExp(`^${ONE}`).test(m[1])) { const what = m[1].replace(new RegExp(`^(?:了|一下|上)?\\s*${SOME}?`), '').replace(/[。！!]$/, '').trim(); if (PART.test(m[1]) || /^一?[頁欄]/.test(m[1]) || (!isRecordWord(x.app, what) && !/[，,：:\d]/.test(what) && await known(what))) return { app: x.app, change: inner }; }
  if (editIn(text)) return null; if (/^(?:每天|每週|每個?月|每晚|早上|晚上).{0,12}(?:提醒|通知)/.test(inner)) return { app: x.app, change: inner }; return partOf(x.app, inner) && new RegExp(`(?:${TURN})(?!.*[?？嗎])`).test(inner) && !rowsIn(x.app, inner).length ? { app: x.app, change: inner } : null;
}
/** 要在這個應用記一筆 → { app, text } */
export async function addIn(text) {
  const x = aboutApp(text); if (!x || /[?？]$|嗎$/.test(text.trim())) return null; const clean = (s) => s.replace(new RegExp(`^(?:${ONE}|${SOME})`), '').replace(/^(?:新的|叫做?|[：:，,\s])+/, '').replace(/[。！!]+$/, '').trim();
  const into = new RegExp(`^${ASKING}(?:把|將)?(?:(?:${ADD}|${NOTE})(?=.+(?:到|進)$))?(.+?)(?:${ADD}|${NOTE}|存)?(?:到|進|進去|在)$`).exec(x.head); if (into && after('(?:裡面?|裏面?|中|內)?(?:去)?').test(x.tail)) { const y = clean(into[1]); return y ? { app: x.app, text: y } : null; }
  if (!before('(?:在|往|到|給|幫|替|對)?').test(x.head)) return null; const m = new RegExp(`^[，,：:\\s]*${INSIDE}(?:幫我|再|要|想要?)*(?:${ADD}|${NOTE})(?:進去?)?(.+)$`).exec(x.tail); if (!m || await changeIn(text)) return null; let y = clean(m[1]); for (const t of x.app.spec?.tables || []) if (foldText(y).startsWith(foldText(t.name)) && /^[：:，,\s]/.test(y.slice(t.name.length))) y = clean(y.slice(t.name.length)); return y ? { app: x.app, text: y } : null;
}
/** 要改裡面的一筆：「把動漫收藏館的星空故事改成已看完」→ { app, rows, to } */
export function editIn(text) { const x = aboutApp(text); if (!x || !before('(?:把|將|在)?').test(x.head)) return null; const m = new RegExp(`^${INSIDE}(.+?)(?:改成|改為|換成|變成|設成|標成|標記成|標記為|設為)(.+?)${END}`).exec(x.tail), rows = m ? rowsIn(x.app, m[1], m[1].replace(/的[^的]{1,6}$/, '')) : [], name = rows[0]?.title, at = name ? foldText(m[1]).indexOf(foldText(name)) : -1; if (rows.length !== 1) return null;
  return { app: x.app, rows, field: (at >= 0 ? m[1].slice(at + name.length) : /的([^的]{1,6})$/.exec(m[1])?.[1] || '').replace(/^的/, '').trim(), to: m[2].trim() }; }

// ---------- 問 ----------
const QUESTION = /幾|多少|哪|誰|平均|總共|一共|加起來|總和|合計|總額|最[高低多少大小貴新舊近早晚長短久好差愛想]|前\s*[\d一二兩三四五六七八九十]+\s*[名筆部本個]|排行|排名|列出|清單|有什麼|有沒有|有.{1,20}嗎/;
/** 在問這個應用裡的資料 → { app, ask }（拿掉應用的名字，剩下的就是問題） */
export function askIn(text) { const x = aboutApp(text); if (!x) return null; const ask = (x.head + x.tail).replace(/^(?:請問?|麻煩|芝芝|幫我|幫忙|我想知道|告訴我|[，,\s])+/, '').replace(new RegExp('^(?:在|的|裡面?|裏面?|中|內)+'), '').trim(); return QUESTION.test(ask) ? { app: x.app, ask } : null; }
/** 沒說是哪個應用，但整句都在問某個應用的選項，也只有一個應用對得上：「想看的有幾部」。有一個字對不上就不搶 */
export async function askAny(text) {
  const ask = text.trim(); if (ask.length > 24 || !/有(?:幾|多少)|(?:幾|多少)[部本個筆集首張隻件款組位人種]?[了呢嗎？?]*$|哪些|列出/.test(ask) || aboutApp(ask)) return null; const [{ readAsk }, { appTables }] = await Promise.all([import('./ask.mjs'), import('../../../genesis/install.mjs')]);
  const fits = (t) => { if (t.kind || !t.source) return false; const q = readAsk(t, ask); return !q.lost.length && !q.search && Object.keys(q.where).some((name) => t.fields.find((f) => f.name === name)?.options?.length); }, hit = peekApps().filter((app) => appTables(app).some(fits));
  return hit.length === 1 ? { app: hit[0], ask, guess: true } : null;
}

// ---------- 做一個新的 ----------
const MAKE = new RegExp(`^${ASKING}(?:做|建立|建|生成|產生|設計|弄|寫|開發|打造)(?:出|一?[個款套支本座間]|\\s)*([^，,。：:；;！!？?\\n]{0,24}?(?:App|應用程式|應用|小工具|小軟體|軟體|小程式|管理器|管理員|管理系統|管理工具|管理本|收藏館|收藏冊|收藏櫃|圖書館|博物館|展示館|(?:記|紀)錄(?:本|器|工具|冊|簿)|日記本|記帳本|帳本|手帳本?|圖鑑|小遊戲|遊戲|計算機|計算器|產生器|轉盤|題庫|儀表板|(?:的|小)工具|[^作]工坊|追蹤器|倒數器|打卡器|小幫手))(?=$|[，,。、：:！!？?\\s]|讓|可以|能|來|用來|拿來|給)`, 'i'), NOUN = /(?:App|應用|小工具|小軟體|軟體)(?:$|[，,。、：:])/i;
// 「記錄看過的展覽，做成一個小軟體」：要做什麼先說，做成軟體後說
const INTO = new RegExp(`^${ASKING}(?:把|將)?(.{2,40}?)[，,、\\s]*(?:可以|幫我)?(?:做|弄|寫|變|設計)成(?:一?[個款套支])?(?:我的|自己的)?(App|應用程式|應用|小工具|小軟體|軟體|小程式|工具)(?:給我(?:用)?)?[。！!]?$`, 'i');
/** 「我要做一個 OC 管理器，能記錄…」→ 要做的東西；說的是資料庫、流程、筆記那些就不是 */
export function makeIn(text) { const into = INTO.exec(text.trim()); if (into && !/筆記|簡報|這[個張份段]|影片|照片/.test(into[1])) return `做一個${into[2]}，${into[1].trim()}`; const s = text.trim(), bare = s.replace(new RegExp('^' + ASKING), ''), m = MAKE.exec(s) || (/^(?:一個|一款|一套|一支)/.test(bare) && NOUN.exec(bare.slice(0, 32))); return m && !/資料庫|資料表|表格|自動化|流程|筆記|簡報|問卷|表單|網站|待辦|任務|提醒|行程|日程|專案|會議/.test(s.split(/[，,。]/)[0]) ? s.replace(new RegExp(`^${ASKING}(?=做|建|生|產|設|弄|寫|開|打)`), '') : null; }
