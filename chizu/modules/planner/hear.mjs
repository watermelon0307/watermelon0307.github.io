// 認出跟計畫有關、要讀日期和數量的句子：倒推、試算、OKR、把一件事拆開。登記在 late.mjs，真的像在說這些才載入這裡。
import { parseWhen } from '../../nl/index.mjs';
import { nlContext } from '../../ai/rules.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, addDays, addMonths, fmtShort } from '../../core/time.mjs';
import { readNumber, cleanTitle, dueIn } from './smart.mjs';
import { findGoal, goals } from './goals.mjs';

const N = '(\\d+(?:\\.\\d+)?|[一二兩三四五六七八九十百]{1,4})', AMOUNT = `(?:${N}\\s*(?:個)?(半)?\\s*(?:小時|鐘頭|hours?|hrs?|h(?![a-z]))(半)?|(半)\\s*個?\\s*(?:小時|鐘頭)|${N}\\s*分鐘?)`;
const minutesOf = (m, i) => (m[i + 3] ? 30 : m[i + 4] ? readNumber(m[i + 4]) : (readNumber(m[i]) + (m[i + 1] || m[i + 2] ? 0.5 : 0)) * 60), hours = (min) => Math.round((min / 60) * 100) / 100;
const EACH = '(?:每天|一天|每日|天天|每晚)', DO = '(?:都|只|就|先|再|固定|最多|至少|大概|大約|可以|能|會|要|想)*(?:做|花|讀|練|念|唸|寫|學|排|留|抽|撥|安排)?(?:出|個|滿)?';
/** 每天多久、一共多久，和拿掉這兩段之後剩下的話 */
function amounts(text) {
  let rest = text; const take = (re) => { const m = re.exec(rest); if (m) rest = rest.replace(m[0], ' '); return m; };
  const more = take(new RegExp(`${EACH}(?:再|都)?(多|少)(?:做|花|讀|練|寫|排|留)?(?:個)?\\s*${AMOUNT}`, 'i')), each = !more && take(new RegExp(`${EACH}${DO}\\s*${AMOUNT}`, 'i')), all = take(new RegExp(`(?:總共|一共|總計|全部|共|大概|大約|預計|估計|需要|要花|還要|要|得|花)*\\s*${AMOUNT}`, 'i'));
  return { extra: more ? minutesOf(more, 2) * (more[1] === '少' ? -1 : 1) : null, each: each ? minutesOf(each, 1) : null, all: all ? minutesOf(all, 1) : null, rest };
}

// ---------- 從截止日倒推 ----------
const BACK = /(?:從|由)?\s*(?:往回|往前|倒著|倒)(?:排|推算?|算|安排|規劃)|(?:回|逆|反)推/;
const tidy = (s) => s.replace(/[，,。；;：:]/g, ' ').replace(/\s+/g, ' ').trim();
/** 「從 1 月 20 日倒推準備日文檢定，總共 20 小時」→ 事情、日期、一共幾小時、一天最多幾小時 */
export function readBack(text) {
  const h = amounts(text), w = parseWhen(h.rest, nlContext()), cut = w?.span ? `${h.rest.slice(0, w.span[0])} ${h.rest.slice(w.span[1])}` : h.rest;
  const title = tidy(tidy(cut.replace(BACK, ' ')).replace(/^(?:(?:請|麻煩|幫我|我|想要?|要)\s*)+(?=\S)/, '').replace(/(?:^|\s)(?:從|由|到|在|就|要|需要|大概|大約|一共|總共|之?前|以前|截止|的?時間|開始)(?=\s|$)/g, ' ')).replace(/^(?:要?(?:交|考|用)的|準備(?=準備)|的)\s*/, '').replace(/\s+的/g, '的').replace(/\s*(?:的|要|得|時間)$/, '');
  return { title, deadline: w?.date || null, hours: h.all ? hours(h.all) : null, ...(h.each && { per_day: hours(h.each) }) };
}
export function hearBack(text) {
  const s = text.trim(), a = readBack(s); if (/(?:是什麼|怎麼用|什麼意思)[？?]?$/.test(s)) return null;
  // 沒說一共要幾小時：分階段往回排是日曆那邊的事，這裡只接「倒推…」開頭的
  if (!a.hours) { const m = /^(?:幫我|請)*(?:倒推|反推)[：:，,\s]*(.+)$/.exec(s); return m ? { args: { text: m[1] }, score: 0.93 } : null; }
  const ask = [!a.title && { field: 'title', text: '是要準備什麼事？' }, !a.deadline && { field: 'deadline', type: 'date', text: '哪一天要好？', options: [['兩個星期後', addDays(today(), 14)], ['一個月後', addMonths(today(), 1)]].map(([label, value]) => ({ label: `${label}（${fmtShort(value)}）`, value })) }].filter(Boolean);
  return { args: Object.fromEntries(Object.entries(a).filter(([, v]) => v)), score: 0.96, ...(ask.length && { ask }) };
}

// ---------- 試算 ----------
const DAYNO = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 7, 天: 7 }, REST = '(?:都|全部)?\\s*(?:休息|不做|不排|放假|不工作|不念書|不讀書)';
function restIn(s) {
  if (new RegExp(`(?:週|周|星期|禮拜)末${REST}|只(?:有|在|做|排)?平日`).test(s)) return [6, 7];
  const m = new RegExp(`(?:週|周|星期|禮拜)([一二三四五六日天]{1,4})${REST}`).exec(s); return m ? [...new Set([...m[1]].map((c) => DAYNO[c]))].sort() : [];
}
const FINISH = /(?:多久|多少天|幾天|幾週|哪一?天|什麼時候|何時)(?:會|能|可以|才|就|夠)*(?:全部|都)?(?:完成|做完|讀完|寫完|弄完|念完|練完|看完|結束|搞定|好(?=$|[？?])|完(?=$|[？?]))|(?:完成|做完|讀完|寫完|弄完|結束)(?:要|需要|得|會)?(?:多久|幾天|在哪一?天)|來得及/, GUESS = /模擬|試算|假設|假如|如果|要是|推算/;
export function hearSim(text) {
  const s = text.trim(), h = amounts(s), rest = restIn(s), knob = h.each || h.extra || rest.length; if (!FINISH.test(s) || !(knob || /^(?:請|幫我)*(?:模擬|試算)/.test(s)) || !(GUESS.test(s) || h.each || h.extra)) return null;
  const named = [...goals(), ...store.all('project', { archived: false }).filter((p) => p.status !== 'done')].filter((x) => titleOf(x).length > 1 && s.includes(titleOf(x))).sort((a, b) => titleOf(b).length - titleOf(a).length)[0];
  return { args: { ...(named && { goal: named.id }), ...(h.each && { per_day: hours(h.each) }), ...(h.extra && { extra: h.extra }), ...(h.all && { hours: hours(h.all) }), ...(rest.length && { rest }) }, score: 0.95 };
}

// ---------- 把一件事拆開 ----------
const LEAD = '^(?:請|麻煩|幫我|可以|我想|我要|先)*', INTO = '(?:待辦(?:事項|清單)?|幾個?步驟?|步驟|小步驟?|小?任務|小事)', SPAN = '(?:每一?個?|[三四]個?|幾個?)?(月|季|週|周|星期)';
const SPLIT = new RegExp(`${LEAD}(?:把|將)(.*?)(?:拆解?|分解?|切)(?:成|小|開|細)(?:一點)?(?:一些|幾件|好幾件)?(?:可以做的|能做的|具體的?)?(?:(${INTO})|${SPAN})?(?:來做|給我|出來)?$`), SPLIT2 = new RegExp(`${LEAD}(?:拆解|分解|拆開|拆)(?:一下)?[：:「『\\s]*(.{2,40}?)(?:(?:成|為)(${INTO})|成${SPAN})?$`);
// 拆的是一段內容或一群人，不是一件想完成的事
const NOT_A_THING = /(?:筆記|文字|段落?|內容|會議|紀錄|記錄|信件?|郵件|文章|檔案|清單|逐字稿|圖片|照片|畫面|螢幕|句子?|表格|單字|章節?|大家|組員|全班|這些|那些|它|他們|預算|錢)$/;
const bare = (s) => s.replace(/^[「『\s]+|[」』\s]+$/g, '').replace(/^(?:我的)?(?:這個|那個)?(?:目標|計畫)(?:[：:「『\s]+|$)/, '').replace(/[」』]?(?:這件事情?|那件事|這件|這個(?:目標|計畫)?|的?目標)$/, '').replace(/^[「『\s]+|[」』\s]+$/g, '');
export async function hearSplit(text) {
  const s = text.trim().replace(/[。.!！~～]+$/, ''), m = SPLIT.exec(s) || SPLIT2.exec(s); if (!m) return null; const said = m[1].trim(), name = bare(said), into = m[3] ? 'goals' : m[2] ? 'tasks' : undefined, all = goals(), args = { ...(into && { into }) };
  if (!name) return all.length ? { args, score: 0.94, ask: [{ field: 'goal', text: '要拆哪一個目標？', options: all.slice(0, 6).map((g) => ({ label: titleOf(g), value: g.id })) }] } : null;
  if (name.length > 40 || (NOT_A_THING.test(name) && !/目標/.test(said))) return null; const g = findGoal(name) || findGoal(name.replace(/^目標/, '')); if (g) return { args: { goal: g.id, ...args }, score: 0.94 };
  if ((await import('../tasks/tools.mjs')).lookup(name).length) return null;                // 已經是一件待辦：拆它自己（split_task）
  const due = dueIn(name), title = cleanTitle(name), pick = [['兩個星期後', addDays(today(), 14)], ['一個月後', addMonths(today(), 1)], ['三個月後', addMonths(today(), 3)]].map(([label, value]) => ({ label: `${label}（${fmtShort(value)}）`, value }));
  return { args: { goal: title, ...args, ...(due && { due }) }, score: 0.94, ...(!due && { ask: [{ field: 'due', type: 'date', text: `「${title}」什麼時候要好？`, options: [...pick, { label: '還不確定', value: '' }] }] }) };
}
