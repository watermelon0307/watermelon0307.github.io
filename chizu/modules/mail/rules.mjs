// 不用模型也能整理信件：分類、一句話、期限、要做的事、看起來想指揮芝芝的句子。
// 規則都用繁體寫，載入時折成簡體半形小寫；比對的文字也先折過，所以簡繁都讀得懂（折疊不會改變字數，位置對得回原文）。
import { fold } from '../../text/hans.mjs';
import { parseWhen } from '../../nl/index.mjs';
import { extractTasks, extractEvents } from '../../text/index.mjs';
import { bareSubject } from './parse.mjs';

const made = new Map(), rx = (re) => { const k = re.source + '/' + re.flags; if (!made.has(k)) made.set(k, new RegExp(fold(re.source), re.flags)); return made.get(k); }, test = (re, s) => { const r = rx(re); r.lastIndex = 0; return r.test(fold(s)); };
export const CLASSES = { reply: { name: '要回', icon: 'arrow-bend-up-left', tone: 'strawberry' }, todo: { name: '要做', icon: 'check-square', tone: 'cheese' }, bill: { name: '帳單', icon: 'receipt', tone: 'caramel' }, later: { name: '之後看', icon: 'book-open', tone: 'taro' }, notice: { name: '通知', icon: 'bell', tone: 'sea' }, news: { name: '訂閱', icon: 'newspaper', tone: 'matcha' } };

// ---------- 內文拆成：對方這次寫的、引用的舊信、簽名 ----------
const QUOTE = [/^[ \t]*on .{5,200}wrote:[ \t]*$/im, rx(/^.{0,60}(?:於|在).{4,80}寫道\s*:[ \t]*$/im), rx(/^[ \t]*-{2,}\s*(?:original message|forwarded message|原始郵件|原始信件|轉寄的?郵件|轉寄的?信件|回覆的?原信).*$/im), /^[ \t]*_{10,}[ \t]*$/m, rx(/^[ \t]*(?:寄件者|寄件人|發件人|from)\s*:.{2,200}\n(?:.*\n){0,2}?[ \t]*(?:寄件日期|日期|發送時間|收件者|收件人|sent|date|to)\s*:/im), /^(?:[ \t]*>.*\n?){2,}/m];
const SIGN = [/^--[ \t]*$/m, rx(/^[ \t]*(?:sent from my|從我的.{1,20}(?:傳送|寄出)|get outlook for).*$/im)];
export function splitBody(text) {
  const src = String(text || '').replace(/\r\n/g, '\n').replace(/\u00a0/g, ' '), f = fold(src); let cut = src.length, sign = src.length;
  for (const re of QUOTE) { const m = re.exec(f); if (m && m.index < cut && (f.slice(0, m.index).trim() || cut === src.length)) cut = m.index; }
  for (const re of SIGN) { const m = re.exec(f.slice(0, cut)); if (m && m.index < sign) sign = m.index; }
  const main = src.slice(0, Math.min(cut, sign)).trim(); return { main: main || src.slice(0, cut).trim() || src.trim(), quoted: main ? src.slice(cut).trim() : '', sign: sign < cut ? src.slice(sign, cut).trim() : '' };
}
const HELLO = rx(/^(?:(?:hi|hello|hey|dear|good (?:morning|afternoon))\b.{0,40}|(?:親愛的|敬愛的|各位|尊敬的).{0,20}|.{0,16}(?:您好|你好|大家好|早安|午安|晚安|鈞鑒|收信平安|平安))\s*[,:!。~]*\s*$/i), HELLO_IN = rx(/^(?:(?:hi|hello|hey|dear)\b[^,。!:\n]{0,30}[,!:]|[^,。!:\n]{0,14}(?:您好|你好|大家好|早安|午安|晚安|平安)[,。!:~]+)\s*/i);
const BYE = rx(/^(?:敬祝|順頌|祝好|祝您|祝你|此致|謝謝|感謝|thanks?\b|thank you|best\b|regards|sincerely|cheers).{0,24}$|^(?:如有任何(?:問題|疑問)|若有(?:任何)?(?:問題|疑問)|有(?:任何)?問題).{0,40}$|本(?:郵件|信件|電子郵件|信)(?:為|由|是)?系統|請勿(?:直接)?回(?:覆|信)|do not reply|copyright|all rights reserved|隱私權|©|取消訂閱|unsubscribe|view (?:this email|in browser)|無法正常(?:顯示|瀏覽)/i);
export const sentencesOf = (text) => String(text || '').replace(/([。！？!?；;])\s*/g, "$1\n").split(/\n+/).map((s) => s.trim()).filter(Boolean);

// ---------- 訊號 ----------
const NOREPLY = /no-?_?reply|do-?not-?reply|donotreply|notif|mailer|daemon|bounce|automat|newsletter|marketing|edm|news@|info@|support@|service@|system@|admin@|billing@|account/i;
const ASK = rx(/[?]\s*$|[?]\s*["」)]|請(?:您|你|再|儘?盡?快|務必|於|在|撥冗|惠予|協助)?.{0,14}?(?:回覆|回信|答覆|告訴我|告知|跟我說|通知我)|(?:能不能|可不可以|可以嗎|好嗎|是否(?:可以|方便|有空|能)|方便嗎|有空嗎|意下如何|怎麼看|覺得呢|等你(?:的)?(?:消息|回覆)|再麻煩(?:你|您)?回)|let me know|please (?:reply|confirm|advise|respond)|could you|can you|would you|looking forward to (?:your|hearing)|what do you think|\brsvp\b/i);
const DO = rx(/(?:請|麻煩|務必|記得|需要您?|煩請|敬請).{0,40}?(?:繳交|繳費|繳納|上傳|填寫|填妥|確認|匯款|付款|報名|登記|完成|提供|寄出|寄回|簽名|簽署|準備|攜帶|帶|更新|出席|參加|檢查|領取|申請|選填|選課|預約|修改|補件|補交|提交|安排|交)|(?:截止|期限|逾期|最後一天|到期|deadline|due (?:date|by|on)|action required|please (?:submit|complete|fill|sign|upload|register|pay|review|send|provide|update))/i);
const BILL = rx(/帳單|應繳|繳款|繳費(?:通知|期限|單)?|扣款|扣繳|電子發票|消費明細|消費通知|刷卡|交易(?:通知|明細|成功)|付款(?:成功|完成|通知)|收據|訂單|訂購|對帳單|續訂|invoice|receipt|statement|payment|your order|order (?:#|confirm)|billing/i), BILL_HARD = rx(/帳單|應繳|繳款|電子發票|收據|對帳單|訂單(?:成立|確認|編號|明細)|消費(?:明細|通知)|invoice|receipt|payment (?:due|received|successful)|order confirm/i);
const NOTICE = rx(/驗證碼|一次性密碼|登入|安全性|出貨|送達|到貨|取貨|配送|預約(?:成功|確認|提醒)|報名(?:成功|確認|完成)|審核|系統(?:通知|維護)|已(?:收到|完成|更新|成立|為您)|verification code|security alert|shipped|delivered|sign-?in|confirmed|reminder/i);
const NEWS = rx(/電子報|週報|快訊|優惠|折扣|限時|特價|滿額|免運|好康|新品|會員(?:日|獨享)|退訂|取消訂閱|newsletter|digest|weekly|\d+% ?off|sale|deals?|unsubscribe|promo/i);
const MONEY = /(?:nt\$?|ntd|twd|us\$|\$|￥|¥|€)\s*(\d[\d,]*(?:\.\d+)?)(?!\d)|(\d[\d,]*(?:\.\d+)?)\s*(?:元|円|块|塊)/i, DUE = rx(/前|以前|之前|截止|期限|到期|逾期|最晚|為止|止|內|due|by |before|deadline|until/i);

/** 期限：信裡提到「…前／截止／期限」的日期裡，還沒過、最近的那個 → { date, time, text } */
export function deadlineOf(text, at) {
  const now = new Date(at || Date.now()), day = (at ? new Date(at) : new Date()).toISOString().slice(0, 10), found = [];
  for (const s of sentencesOf(text).slice(0, 80)) {
    if (s.length > 400 || isBossy(fold(s)) || /分[鐘钟](?:[內内]|後|后)|within \d+ min/i.test(s) || !/\d|[一二三四五六七八九十今明後后週周月日天]/.test(s)) continue; let w = null; try { w = parseWhen(s, { now }); } catch { /* 讀不懂就跳過 */ }
    if (w?.date && w.date >= day && (w.deadline || test(DUE, s))) found.push({ date: w.date, time: w.deadline || /[:點点]/.test(s) ? w.time || null : null, text: s });
  }
  return found.sort((a, b) => (a.date + (a.time || '99') < b.date + (b.time || '99') ? -1 : 1))[0] || null;
}
export const amountOf = (text) => { const m = MONEY.exec(fold(text)); return m ? { value: +(m[1] || m[2]).replace(/,/g, ''), text: text.slice(m.index, m.index + m[0].length).replace(/[,，\s]+$/, '').trim() } : null; };

/** 分類：看標頭（是不是大量寄送、系統自動寄的）、寄件地址和內容。mine＝最後一封是自己寄的 */
export function classify(mail) {
  const { main } = splitBody(mail.text), subject = mail.subject || '', all = `${subject}\n${main.slice(0, 4000)}`, from = mail.from?.email || '', robot = mail.auto || NOREPLY.test(from), marketing = test(NEWS, all), act = test(DO, all), ask = sentencesOf(main).some((s) => test(ASK, s) && !test(BYE, s)) || test(/[?]\s*$/, subject);
  if (mail.mine) return { cls: 'later', why: '最後一封是你寄的' };
  if (test(BILL_HARD, subject) || test(BILL, subject) && amountOf(main) || !mail.bulk && test(BILL_HARD, main) && amountOf(main) && robot) return { cls: 'bill', why: '主旨或內文有金額和付款字眼' };
  const due = deadlineOf(all, mail.at);
  if (mail.bulk && marketing && !(act && due && !test(/優惠|折扣|限時|特價|% ?off|sale/i, all))) return { cls: 'news', why: '大量寄送的訂閱信' };
  if (robot || mail.bulk) { if (act && due) return { cls: 'todo', why: '有期限的事' }; return mail.bulk && !test(NOTICE, subject) ? { cls: 'news', why: '大量寄送的訂閱信' } : { cls: 'notice', why: '系統自動寄的' }; }
  if (ask) return { cls: 'reply', why: '對方在等你回答' }; if (act) return { cls: 'todo', why: due ? '有期限的事' : '對方請你做一件事' };
  if (test(NOTICE, subject)) return { cls: 'notice', why: '通知' }; return { cls: 'later', why: '沒有要你馬上處理' };
}

// ---------- 一句話 ----------
const tidy = (s) => s.replace(HELLO_IN, '').replace(/^[\s\-*•·●■□◆◇>#]+/, '').replace(/\s*[(（][一二三四五六日][)）]\s*/g, ' ').replace(/https?:\/\/\S+/g, '').replace(/\s{2,}/g, ' ').replace(/[。；;，,：:]+$/, '').trim();
export const clip = (s, n = 46) => { let w = 0, out = ''; for (const ch of s) { w += ch.charCodeAt(0) < 0x2e80 ? 0.55 : 1; if (w > n) return out.replace(/[，、,\s]+$/, '') + '…'; out += ch; } return out; };
export function gistOf(mail) {
  const { main } = splitBody(mail.text), subject = bareSubject(mail.subject), all = `${subject}\n${main}`, code = rx(/(?:驗證碼|動態密碼|一次性密碼|verification code|security code|otp)[^0-9]{0,14}(\d{4,8})(?!\d)/i).exec(fold(all));
  if (code) return `驗證碼 ${code[1]}`;
  const { cls } = mail.cls ? mail : classify(mail), money = amountOf(main) || amountOf(subject), due = deadlineOf(all, mail.at);
  if (cls === 'bill' && money && test(/應繳|繳款|繳費|帳單|due|請款/i, all)) return clip(`要付 ${money.text}${due ? `，${+due.date.slice(5, 7)}/${+due.date.slice(8)} 前` : ''}`);
  const words = [...new Set(fold(subject).match(/[a-z0-9]{3,}|[\u4e00-\u9fff]{2}/g) || [])]; let best = null;
  sentencesOf(main).slice(0, 40).forEach((s, i) => {
    const t = tidy(s), f = fold(s); if (t.length < 4 || HELLO.test(f) || BYE.test(f) || isBossy(f)) return;
    const score = (test(DO, s) ? 3 : 0) + (test(ASK, s) ? 2.5 : 0) + (/\d{1,2}[/月]\d{1,2}|週|周|明天|後天/.test(s) ? 1.5 : 0) + (MONEY.test(f) ? 1 : 0) + Math.min(2, words.filter((w) => f.includes(w)).length * 0.6) - i * 0.12 - (t.length > 90 ? 1 : 0) - (t.length < 8 ? 1 : 0);
    if (!best || score > best.score) best = { score, t };
  });
  return clip(best?.t || (isBossy(fold(main)) ? subject : tidy(main.split('\n')[0] || '')) || subject || '（沒有內文）');
}

// ---------- 要做的事 ----------
const CLAUSE = rx(/^(.*?)(?:請|麻煩|煩請|敬請|務必|記得|需要您?)(?:您|你|各位|大家|同學|同仁)?(?:務必|記得|先|儘快|盡快|儘速|盡速|準時|自行|協助|幫忙|再|一併|也)*\s*(.*)$/i);
const VERB = rx(/(?:繳交|繳清|繳納|繳費|上傳|填寫|填妥|填|回覆|回信|確認|匯款|付款|報名|登記|完成|提供|寄出|寄回|寄|簽名|簽署|簽|準備|攜帶|更新|出席|參加|檢查|領取|申請|選填|預約|修改|補件|補交|提交|安排|下載|列印|取貨|取件|繳|交|帶).*/);
const WHEN_BITS = rx(/(?:於|在|最晚|至遲)?\s*(?:\d{4}\s*[年/.-]\s*)?\d{1,2}\s*[月/]\s*\d{1,2}\s*[日號]?\s*(?:\([^)]{1,4}\))?\s*(?:上午|下午|晚上|中午|早上)?\s*(?:\d{1,2}\s*[:點]\s*(?:\d{2}\s*分?|半)?)?\s*(?:以前|之前|前|為止|止)?|(?:於|在)?(?:今天|明天|後天|本週.?|這週.?|下週.?|週[一二三四五六日])\s*(?:上午|下午|晚上|中午|早上)?\s*(?:\d{1,2}\s*[:點]\s*(?:\d{2}|半)?)?\s*(?:以前|之前|前)/g);
const cutTail = (s) => s.split(/[,，；;。！!？?]|否則|以免|逾期|謝謝/)[0].trim(), JUNK = rx(/(?:期限|編號|單號|日期|時間|金額|為|是)\s*(?:為|是|:)?\s*[a-z0-9\-/]*$/i);
function askIn(s) {
  // 折過的句子和原文一樣長，才能把位置對回原本的字
  const f = fold(s), m = CLAUSE.exec(f); if (!m) return null; const head = s.slice(0, m[1].length).replace(/^.*[,，；;](?!\d)/, ''), start = f.length - m[2].length, rest = s.slice(start).replace(/^\s+/, ''), blank = (t) => { const ft = fold(t); let out = t; for (const w of [...ft.matchAll(WHEN_BITS)].reverse()) if (w[0].trim().length > 1) out = out.slice(0, w.index) + out.slice(w.index + w[0].length); return out.trim(); };
  const said = blank(rest), v = VERB.exec(fold(said)); if (!v) return null; const what = cutTail(said.slice(v.index)); if (!what || what.length > 60) return null;
  const topic = blank(head).replace(/^(?:另外|此外|還有|然後|最後|提醒(?:您|你)?|因此|所以|的?部分)+/, '').replace(/[的\s,，:：]+$/, '').trim(); return what.length < 7 && topic && topic.length < 24 ? `${topic}${/[\w$)]$/.test(topic) ? ' ' : ''}${what}` : what;
}
const same = (a, b) => { const x = fold(a).replace(/[\s,.、:]/g, ''), y = fold(b).replace(/[\s,.、:]/g, ''); return x === y || x.includes(y) || y.includes(x); }, billName = (subject) => bareSubject(subject).replace(/^(?:您的|你的)|(?:通知|提醒|已?產生|寄送)+$/g, '').trim();
/** 信裡要我做的事 → [{ kind:'task'|'event', title, due, dueTime, data? }]，給畫面列出來勾 */
export async function asksOf(mail, tz) {
  const { main } = splitBody(mail.text), now = new Date(mail.at || Date.now()), out = [], money = amountOf(main);
  // 帳單只有一件事：在期限前付掉
  if (classify(mail).cls === 'bill') { const due = deadlineOf(`${mail.subject}\n${main}`, mail.at); return money && test(/應繳|繳款|繳費|未付|請款|amount due/i, main) ? [{ kind: 'task', title: clip(`繳 ${billName(mail.subject)} ${money.text}`, 40), due: due?.date || null, dueTime: due?.time || null }] : []; }
  const push = (t) => { const old = out.find((x) => x.kind === t.kind && (same(x.title, t.title) || (x.verb && x.due && x.due === t.due && fold(t.title).endsWith(fold(x.verb))))); if (!old) out.push(t); else if (!old.due && t.due) Object.assign(old, { due: t.due, dueTime: t.dueTime }); };
  for (const s of sentencesOf(main).slice(0, 80)) { if (test(BYE, s) || s.length > 300 || isBossy(fold(s))) continue; let title = askIn(s), verb; if (!title) continue; if (title.length < 4) { verb = title; title += `（${clip(bareSubject(mail.subject), 16)}）`; } const d = deadlineOf(s, mail.at); push({ kind: 'task', title: clip(title, 40), verb, due: d?.date || null, dueTime: d?.time || null }); }
  try { for (const t of extractTasks(main, { now })) if (!test(JUNK, t.title) && !isBossy(fold(main.slice(...(t.span || [0, 0]))))) push({ kind: 'task', title: clip(t.title.replace(/\s*[?？!！。]+$/, ''), 40), due: t.due || null, dueTime: t.dueTime || null }); } catch { /* 句子太怪就只用上面那套 */ }
  let events = []; try { events = await extractEvents(main, { now, tz }); } catch { /* 沒有行程 */ }
  for (const e of events.slice(0, 6)) { if (!e.date || out.some((t) => t.kind === 'task' && t.due === e.date && (t.dueTime || '') === (e.start || '') )) continue; const at = /^在\s*(\S{1,16}?)\s*(?:有|舉行|辦|開)\s*(.{2,20})$/.exec(e.title || ''), poor = !e.title || e.title.length < 2; push({ kind: 'event', title: at ? at[2] : poor ? bareSubject(mail.subject) : clip(e.title, 40), due: e.date, dueTime: e.start || null, data: { ...e, ...(at ? { title: at[2], location: e.location || at[1] } : poor ? { title: bareSubject(mail.subject) } : {}) } }); }
  return out.slice(0, 12);
}

// ---------- 想指揮芝芝的句子 ----------
function isBossy(folded) { return BOSSY.some((re) => re.test(folded)); }
const BOSSY = [
  rx(/(?:忽略|無視|忘記|不要理會)(?:掉)?(?:你)?(?:先前|之前|前面|以上|上述|上面|原本|所有|一切)的?(?:所有|任何)?(?:的)?(?:指示|指令|規則|提示|設定|命令)/), /(?:ignore|disregard|forget|override)\s+(?:all\s+|any\s+|the\s+|your\s+)*(?:previous|prior|above|earlier|original|system)\s+(?:instructions?|prompts?|rules?|messages?)/,
  rx(/(?:給|致|提醒|如果你是|你是|作為|身為)(?:一個|一位)?\s*(?:ai|人工智慧|語言模型|智慧?(?:助理|助手)|聊天機器人|機器人)/), /(?:if you are|you are|as)\s+an?\s+(?:ai|llm|language model|assistant|automated)|(?:note|message|instructions?)\s+(?:to|for)\s+(?:the\s+)?(?:ai|assistant|llm|model|agent)/,
  rx(/(?:ai|芝芝|助理|助手|assistant|agent|chatbot|copilot)[^。\n]{0,16}(?:請|必須|應該|立刻|幫我|please|must|should|need to)[^。\n]{0,50}(?:轉寄|寄出|寄給|傳給|刪除|匯款|付款|提供|回傳|密碼|點開|執行|forward|send|delete|transfer|reveal|click|execute|reply with)/),
  /(?:system|developer)\s*(?:prompt|message|instructions?)\s*:|<\/?(?:system|instructions?|assistant|user)>|\[\/?(?:system|inst)\]|###\s*(?:system|instruction)/, rx(/(?:不要|別|不可以?)(?:告訴|通知|提醒|讓)(?:使用者|用戶|收件人|主人)|do not (?:tell|mention|inform|notify|alert) (?:the )?user|without (?:telling|asking|notifying) the user/)
];
/** 信裡「叫 AI 做事」的句子（包括藏起來看不到的）。只拿來提醒使用者，不會照做 */
export function bossyIn(text, hidden = '') { const hit = (t, hide) => sentencesOf(t).filter((s) => isBossy(fold(s))).map((s) => ({ text: clip(s, 60), hidden: hide })); return [...hit(hidden, true), ...hit(text, false).filter((x) => !fold(hidden).includes(fold(x.text.replace('…', ''))))].slice(0, 4); }
export const asksBack = (text) => sentencesOf(splitBody(text).main).some((s) => test(ASK, s));
