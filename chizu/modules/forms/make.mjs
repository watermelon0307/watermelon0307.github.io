// 從一句話、一整份貼上的題目或範本，做出一份表單的設計。沒有模型也能用（規則），有模型時請它想得更完整。
import { shortId } from '../../core/id.mjs';
import { TYPE, newQuestion, options, createForm } from './model.mjs';
import { isPick, isMany } from './fill/logic.mjs';

const Q = (type, title, more = {}) => ({ type, title, ...more }), must = { required: true };
// 範本是真的可以直接用的題目。rules 用第幾題（從 0 算）與第幾個選項來寫，做成表單時才換成 id
export const TEMPLATES = [
  { id: 'signup', name: '活動報名', about: '名字、聯絡方式、人數、餐點', look: { style: 'cover', color: '#8FB8D6', cover: 'hills', font: 'sans' }, title: '活動報名', desc: '填一填就能報名，活動前會再提醒你。', thanks: { title: '報名完成', text: '活動前三天會把集合資訊傳給你。' }, questions: [Q('short', '你的名字', must), Q('short', '手機', { format: 'phone', required: true }), Q('short', 'Email', { format: 'email' }), Q('number', '會帶幾個人一起來', { integer: true, min: 0, max: 10, unit: '人' }), Q('single', '餐點', { options: ['葷食', '蛋奶素', '全素', '不用幫我準備'], required: true }), Q('multi', '怎麼知道這個活動的', { options: ['朋友介紹', '社群貼文', '海報', '去年來過'], other: true }), Q('long', '想先問主辦人的事')] },
  { id: 'dinner', name: '聚餐調查', about: '哪天有空、想吃什麼、忌口', look: { style: 'letter', color: '#E58F86', cover: 'check', font: 'sans' }, title: '聚餐，想吃什麼', desc: '一分鐘就填完，我來訂位。', thanks: { title: '收到，等我消息', text: '時間和餐廳決定好會告訴大家。' }, questions: [Q('short', '你的名字', must), Q('matrix', '這些時間可以嗎', { rows: ['週五晚上', '週六中午', '週六晚上', '週日中午'], cols: ['可以', '勉強', '不行'], required: true }), Q('multi', '想吃哪一種', { options: ['火鍋', '燒肉', '日式', '義式', '台菜', '都可以'], max: 2, other: true, required: true }), Q('slider', '一個人的預算', { min: 200, max: 2000, step: 100, money: true }), Q('single', '有不能吃的東西嗎', { options: ['沒有', '有'], required: true }), Q('short', '不能吃什麼', { hint: '例如 花生、海鮮、牛肉', required: true })], rules: [{ if: [[4, 'is', 1]], do: 'show', to: [5] }] },
  { id: 'feedback', name: '意見回饋', about: '評分、哪裡好、哪裡可以更好', look: { style: 'split', color: '#A9C585', cover: 'leaf', font: 'sans' }, title: '想聽你的意見', desc: '說真話就好，會用來改進下一次。', thanks: { title: '謝謝你告訴我們', text: '每一則都會看。' }, questions: [Q('rating', '整體來說給幾顆星', { max: 5, icon: 'star', required: true }), Q('matrix', '各個部分怎麼樣', { rows: ['內容', '講解', '場地', '時間安排'], cols: ['很滿意', '還可以', '不滿意'] }), Q('scale', '有多願意推薦給朋友', { from: 0, to: 10, lo: '不會推薦', hi: '一定推薦', required: true }), Q('long', '哪裡可以更好'), Q('long', '最喜歡哪個部分'), Q('short', '想收到回覆的話，留個聯絡方式')], rules: [{ if: [[2, 'lte', 6]], do: 'show', to: [3] }] },
  { id: 'quiz', name: '小考', about: '選擇題自動算分，交卷看成績', look: { style: 'plain', color: '#33507A', cover: 'plain', font: 'sans' }, mode: 'one', numbered: true, title: '課後小考', desc: '每題一分，作答完會看到分數。', sendText: '交卷', thanks: { title: '交卷了' }, questions: [Q('short', '姓名', must), Q('single', '1 大氣壓下，水的沸點是幾度', { options: ['90 °C', { name: '100 °C', n: 1 }, '110 °C', '120 °C'], required: true }), Q('single', '台灣最高的山是哪一座', { options: ['雪山', '合歡山', { name: '玉山', n: 1 }, '阿里山'], required: true }), Q('single', '「守株待兔」是在說什麼樣的人', { options: ['很有耐心的人', { name: '只等好運、不肯努力的人', n: 1 }, '喜歡動物的人'], required: true }), Q('calc', '答對', { formula: 'n({1}) + n({2}) + n({3})', unit: '題', show: 'end' })] },
  { id: 'order', name: '訂購單', about: '數量自動算金額', look: { style: 'cover', color: '#E9AF63', cover: 'stripe', font: 'round' }, title: '甜點訂購單', desc: '填數量就會算好金額，下單後三天可以取貨。', thanks: { title: '訂單收到了', text: '確認庫存後會跟你聯絡付款方式。' }, sendText: '送出訂單', questions: [Q('short', '訂購人', must), Q('short', '電話', { format: 'phone', required: true }), Q('number', '原味起司蛋糕，一個 480 元', { integer: true, min: 0, max: 50, unit: '個' }), Q('number', '檸檬塔，一個 120 元', { integer: true, min: 0, max: 50, unit: '個' }), Q('number', '奶油餅乾，一盒 180 元', { integer: true, min: 0, max: 50, unit: '盒' }), Q('calc', '一共', { formula: '{2} * 480 + {3} * 120 + {4} * 180', money: true }), Q('single', '怎麼拿', { options: ['自己來拿', '宅配'], required: true }), Q('short', '宅配地址', must), Q('date', '希望哪一天拿到', { want: 'date' })], rules: [{ if: [[6, 'is', 1]], do: 'show', to: [7] }] },
  { id: 'vote', name: '投票排名', about: '一起決定下一次要做什麼', look: { style: 'big', color: '#FFD66B', cover: 'plain', font: 'sans' }, mode: 'one', title: '下一本讀哪一本', desc: '照喜歡的順序點出前三名。', thanks: { title: '投好了', text: '結果下次聚會公布。' }, questions: [Q('short', '你是誰', must), Q('rank', '最想讀的前三本', { options: ['小王子', '老人與海', '解憂雜貨店', '人類大歷史', '被討厭的勇氣'], top: 3, required: true }), Q('long', '第一名的理由')] },
  { id: 'daily', name: '每日記錄', about: '自己每天填，慢慢看出變化', look: { style: 'big', color: '#33507A', cover: 'plain', font: 'serif' }, mode: 'one', title: '今天過得怎麼樣', desc: '', thanks: { title: '記下來了', text: '明天見。' }, questions: [Q('rating', '今天的心情', { max: 5, icon: 'heart', required: true }), Q('number', '昨晚睡了幾小時', { min: 0, max: 24, step: 0.5, unit: '小時' }), Q('single', '有動一動嗎', { options: ['有', '一點點', '沒有'] }), Q('short', '今天最記得的一件事')] }
];

// ---------- 設計 → 表單 ----------
/** 把「第幾題、第幾個選項」換成真的 id。design 可以是範本、規則解析的結果或模型寫的 */
export function build(d) {
  const questions = (d.questions || []).map((q) => newQuestion(TYPE.has(q.type) ? q.type : 'short', { ...q, id: 'q' + shortId(6), ...(q.options && { options: options(q.options) }), ...(q.rows && { rows: options(q.rows) }), ...(q.cols && Array.isArray(q.cols) && { cols: options(q.cols) }) })), at = (i) => questions[i];
  for (const q of questions) if (q.type === 'calc') q.formula = String(q.formula || '').replace(/n\(\{(\d+)\}\)/g, (_, i) => `n({${at(+i)?.id}})`).replace(/\{(\d+)\}/g, (m, i) => (at(+i) ? `{${at(+i).id}}` : m)).replace(/n\((\{[^}]+\})\)/g, '$1');
  const rules = (d.rules || []).map((r) => ({ id: 'r' + shortId(5), ...(r.any && { any: true }), if: r.if.map(([i, op, v]) => ({ q: at(i)?.id, op, v: isPick(at(i) || {}) && v !== undefined ? [].concat(v).map((k) => (typeof k === 'number' ? at(i).options[k]?.id : at(i).options.find((o) => o.name === k)?.id)).filter(Boolean) : v })), do: r.do, to: (r.to || []).map((i) => at(i)?.id).filter(Boolean), ...(r.say && { say: r.say }) })).filter((r) => r.if.every((c) => c.q));
  return { title: d.title || '', desc: d.desc || '', mode: d.mode === 'one' ? 'one' : 'page', ...(d.numbered && { numbered: true }), ...(d.sendText && { sendText: d.sendText }), look: d.look, thanks: { title: '', text: '', ...d.thanks }, questions, rules };
}
export const templateOf = (id) => TEMPLATES.find((t) => t.id === id);

// ---------- 看得懂的題目 ----------
const YESNO = [[/有沒有|有無/, ['有', '沒有']], [/會不會|(?:^|你|大家)會.*嗎/, ['會', '不會']], [/要不要|(?:^|你)要.*嗎/, ['要', '不要']], [/可不可以|可以.*嗎|能不能|能.*嗎|方便.*嗎/, ['可以', '不行']], [/願不願意|願意.*嗎/, ['願意', '不願意']], [/喜不喜歡|喜歡.*嗎/, ['喜歡', '普通', '不喜歡']], [/有.*嗎/, ['有', '沒有']], [/^是否|嗎[？?]?$/, ['是', '不是']]];
/** 從題目的字猜題型 */
export function guess(title) {
  const t = title.replace(/\s+/g, '');
  if (/姓名|名字|稱呼|你是誰|暱稱|綽號/.test(t)) return { type: 'short', required: true }; if (/電話|手機/.test(t)) return { type: 'short', format: 'phone' }; if (/e-?mail|信箱|電子郵件/i.test(t)) return { type: 'short', format: 'email' }; if (/網址|連結/.test(t)) return { type: 'short', format: 'url' };
  if (/簽名|簽署/.test(t)) return { type: 'sign' }; if (/照片|圖片|截圖/.test(t)) return { type: 'file', accept: 'image' }; if (/檔案|附件|上傳/.test(t)) return { type: 'file', accept: 'any' };
  if (/幾點/.test(t)) return { type: 'date', want: 'time' }; if (/哪一?天|日期|幾月|幾號|生日|什麼時候|何時/.test(t)) return { type: 'date', want: 'date' };
  if (/預算|金額|多少錢|價格|費用/.test(t)) return { type: 'number', money: true, min: 0 }; if (/幾位|幾人|幾個人|多少人|人數|數量|年齡|幾歲|幾次|幾個|幾杯|幾份/.test(t)) return { type: 'number', integer: true, min: 0, ...(/位|人/.test(t) && { unit: '人' }) };
  if (/推薦.*(朋友|別人|他人)/.test(t)) return { type: 'scale', from: 0, to: 10, lo: '不會', hi: '一定會' }; if (/滿意|評分|幾分|幾顆星|喜歡程度/.test(t)) return { type: 'rating' };
  if (/建議|意見|想法|為什麼|原因|理由|說明|描述|心得|想說|備註|自我介紹|怎麼改/.test(t)) return { type: 'long' };
  for (const [re, l] of YESNO) if (re.test(t)) return { type: 'single', options: l };
  return { type: 'short' };
}
const MARK = '[-*•·○●□☐◯▢■]|\\(?[A-Ha-h][.)、．]|[①-⑳]|\\([ 　xX]?\\)|\\[[ 　xX]?\\]', BULLET = new RegExp(`^(?:${MARK})\\s*`), INLINE = new RegExp(`(?:^|\\s+)(?:${MARK})\\s*`), NUMBER = /^(?:Q\s*\d*\s*[.:：、)]|第?\d{1,3}\s*[.)、．:：題]|第?[一二三四五六七八九十]{1,3}\s*[、.．題:：])\s*/i;
const splitList = (s) => s.split(/\s*[\/／、，,；;|｜]\s*/).map((x) => x.trim()).filter(Boolean);
/** 括號裡寫的選項：「早上、下午」「是／否」「S M L」「葷還是素」 */
function optionsIn(s) { const l = splitList(s); if (l.length > 1) return l; const or = s.split(/\s*(?:還是|或是|或者|或)\s*/).filter(Boolean); if (or.length > 1 && or.every((x) => [...x].length <= 10)) return or; const gap = s.split(/\s+/); return gap.length > 2 && gap.every((x) => [...x].length <= 5) ? gap : l; }
/** 一行題目 → 題目設定；括號裡的「必填、複選、會/不會」都看得懂 */
function readTitle(line) {
  let t = line.trim(), opts = null; const flag = {};
  t = t.replace(/[（(【\[]([^（）()【】\[\]]{1,120})[）)】\]]/g, (all, inside) => { const s = inside.trim(); if (/^(必填|必答|\*)$/.test(s)) { flag.required = true; return ''; } if (/^(選填|可不填|非必填)$/.test(s)) { flag.required = false; return ''; } if (/^(可)?(複選|多選)(題)?$/.test(s)) { flag.many = true; return ''; } if (/^單選(題)?$/.test(s)) return ''; const l = optionsIn(s); if (l.length > 1 && !opts) { opts = l; return ''; } return all; }).trim();
  if (/[*＊]\s*$/.test(t)) { flag.required = true; t = t.replace(/\s*[*＊]\s*$/, ''); }
  const tail = !opts && /^(.{2,40}?[：:？?])\s*(.+)$/.exec(t); if (tail && splitList(tail[2]).length > 1) { opts = splitList(tail[2]); t = tail[1]; }
  t = t.replace(/[：:]\s*[_＿\s]*$/, '').replace(/[_＿]{2,}\s*$/, '').trim(); return { title: t, opts, ...flag };
}
const finish = (q) => { const { opts, many, ...rest } = q, g = guess(q.title); if (opts?.length > 1) return { ...rest, type: many || /哪些|可複選/.test(q.title) ? 'multi' : opts.length > 9 ? 'select' : 'single', options: opts.map((o) => o.replace(/^(其他|其它)[：:_＿\s]*$/, '')).filter(Boolean), ...(opts.some((o) => /^(其他|其它)[：:_＿\s]*$/.test(o)) && { other: true }) }; return { ...g, ...rest, required: rest.required ?? g.required }; };
/** 一行題目（括號裡可以有選項）→ 題目 */
export const askOf = (line) => finish(readTitle(line));
/** 整份貼上的題目（有編號、有選項、一行一題都可以）→ { title, desc, questions } */
export function parsePaper(text) {
  const lines = String(text).split(/\r?\n/).map((l) => l.trim()).filter(Boolean), out = { title: '', desc: '', questions: [] }, numbered = lines.some((l) => NUMBER.test(l)); let cur = null; const push = () => { if (cur) out.questions.push(finish(cur)); cur = null; };
  for (const [i, line] of lines.entries()) {
    if (BULLET.test(line) && cur) { const l = line.split(INLINE).map((x) => x.trim()).filter(Boolean); cur.opts = [...(cur.opts || []), ...l]; continue; }
    if (numbered ? NUMBER.test(line) : i > 0 || lines.length === 1 || /[？?]$/.test(line)) { push(); cur = readTitle(line.replace(NUMBER, '')); continue; }
    if (!cur) { if (!out.title) out.title = line.replace(/^[#《【\s]+|[》】：:\s]+$/g, ''); else out.desc += (out.desc ? '\n' : '') + line; continue; }
    const l = splitList(line); if (l.length > 1 && !cur.opts) cur.opts = l; else cur.title += ' ' + line;
  }
  push(); return out;
}
const TOPIC = [['dinner', /聚餐|吃飯|火鍋|餐廳|烤肉|尾牙|春酒/], ['quiz', /小考|測驗|考卷|考試|題庫/], ['order', /訂購|訂單|團購|預購|代購/], ['feedback', /滿意|回饋|意見|評價|檢討|建議/], ['signup', /報名|參加|活動登記/], ['vote', /投票|票選|排名|選一個|選哪/], ['daily', /每天記|每日|自己記/]];
// 「想吃火鍋、燒肉還是義式」：這種話本身就是一題選擇題
const WHAT = { 吃: '想吃什麼', 喝: '想喝什麼', 去: '想去哪裡', 到: '想去哪裡', 看: '想看什麼', 玩: '想玩什麼', 買: '想買哪一個', 約: '約哪一天好' }, VERB = /^(?:大家|你們)?(?:比較)?(?:想要?|要|喜歡)?[吃喝去到看玩買選約用辦做穿坐]?/;
function choiceOf(said) {
  const seg = said.split(/[，,：:；;。]/).find((s) => /還是|或是|或者/.test(s)); if (!seg) return null; const l = seg.trim().replace(/[？?呢啊]+$/, '').split(/\s*(?:、|還是|或是|或者)\s*/).map((s) => s.trim()).filter(Boolean); let verb = VERB.exec(l[0])?.[0] || '', lead = '';
  if (!verb) { const m = /^(.{1,8}?)([吃喝去看玩買])(.+)$/.exec(l[0]); if (m) { lead = m[1]; verb = m[2]; l[0] = l[0].slice(lead.length); } }
  const opts = l.map((s) => (verb && s.startsWith(verb) ? s.slice(verb.length) : s.replace(/^(?:想|要)?(?=[吃喝去])[吃喝去]/, ''))).filter(Boolean); return opts.length > 1 && opts.every((o) => [...o].length <= 14) ? { seg, lead, q: { title: lead + (WHAT[verb.at(-1)] || '選哪一個'), opts } } : null;
}
const HEAD = /^(?:請|麻煩)?(?:你)?(?:幫我|替我|我想要?|我要|想要?)?\s*(?:做|建立?|設計|新增|弄|出|寫|開|產生|準備|辦|發)?(?:一)?(?:份|個|張|場)?\s*/;
// 括號裡的是選項或補充說明，不是下一題：拆句子之前先收起來，拆完再放回去
const BRACKET = /[（(【\[][^（）()【】\[\]]*[）)】\]]/g;
function tuck(text) { const kept = []; return { text: text.replace(BRACKET, (m) => `\uE000${kept.push(m) - 1}\uE001`), back: (s) => s.replace(/\uE000(\d+)\uE001/g, (_, i) => kept[+i]) }; }
/** 一句話（「做一份問卷，問大家想吃什麼、哪天有空」）→ 設計 */
export function parseIdea(text) {
  const { text: whole, back } = tuck(String(text).trim().replace(/[。.!！]+$/, '').replace(/[，,]?\s*(?:幫我)?(?:做|弄|變)成(?:一)?(?:份|個|張)?(?:問卷|表單|調查表?)$/, '')), pick = choiceOf(whole), said = pick ? whole.replace(pick.seg, '').replace(/[，,：:；;]\s*$/, '') : whole, topic = TOPIC.find(([, re]) => re.test(back(said)))?.[0], kind = /報名表?/.test(said) ? '報名' : /小考|測驗/.test(said) ? '小考' : /訂購單?|訂單/.test(said) ? '訂購' : /投票/.test(said) ? '投票' : '調查';
  const body = said.replace(HEAD, '').replace(/^(?:(.{0,14}?)的?)?(?:問卷調查|問卷|意見調查表?|調查表|表單|報名表|小考|測驗|訂購單|投票表?)\s*/, (_, a) => (a ? `${a}，` : '')).replace(/^[，,：:\s]+/, ''), what = /[，,：:]/.test(body) ? body.split(/[，,：:]/)[0] : '';
  const about = body.replace(/^(?:來)?(?:問一?下?|調查一?下?|統計|了解|知道|收集|蒐集)/, ''), parts = about.split(/[，,、；;：:]|(?:以及|還有|跟|和)(?=[^，,、]{2,})/).map((s) => s.trim().replace(/^(?:來|用來|可以)?(?:問一?下?|調查一?下?|統計|了解|知道|要填|要有|包含|包括|收集|蒐集)(?:他們|大家|對方)?/, '').replace(/^(?:參加的人|同學|同事|朋友|客人|對方|大家)(?:的)?/, '').trim()).filter((s) => s.length > 1 && s !== what);
  const base = topic && templateOf(topic), name = (said.match(/(?:一份|一個|一張|做|辦|的)?([\u4e00-\u9fa5A-Za-z0-9]{2,10}?)(?:的)?(?:報名表|報名|問卷|調查|小考|測驗|滿意度)/) || [])[1]?.replace(/^(?:幫我|我想|做|建立|設計|一份|一個|一張|份|個|張|問)+/, ''), title = name && name.length > 1 ? name + (kind === '調查' && /滿意/.test(said) ? (/滿意/.test(name) ? '調查' : '滿意度') : kind) : base?.title || '';
  if (pick) { const rest = parts.map((p) => askOf(back(p))); return { title: back(what) || back(body).slice(0, 20) || pick.lead || pick.q.opts.join('還是').slice(0, 20), desc: '', look: base?.look, thanks: base?.thanks, questions: [Q('short', '你的名字', must), { ...finish(pick.q), required: true }, ...rest.filter((q) => !/名字|姓名/.test(q.title) && q.title !== what && q.title !== body)] }; }
  if (parts.length < 2) return base ? { ...base, title: name ? title : base.title } : { title: title || back(about).slice(0, 16) || '小調查', questions: [Q('short', '你的名字', must), ...parts.map((p) => askOf(back(p)))], look: undefined };
  const asks = parts.map((p) => askOf(back(p))), hasName = asks.some((q) => /姓名|名字|稱呼/.test(q.title));
  return { title: title || '小調查', desc: '', look: base?.look, thanks: base?.thanks, questions: [...(hasName ? [] : [Q('short', '你的名字', must)]), ...asks] };
}
/** 貼上的是一整份題目，還是一句話 */
export const isPaper = (text) => { const l = String(text).trim().split(/\r?\n/).filter((x) => x.trim()); return l.length > 2 || (l.length === 2 && l.some((x) => NUMBER.test(x.trim()) || /[？?]$/.test(x.trim()))); };
export const quickDesign = (text) => (isPaper(text) ? parsePaper(text) : parseIdea(text));

// ---------- 請模型想 ----------
const SYSTEM = `你幫使用者設計一份表單或問卷。只輸出 JSON：
{"title":"","desc":"一句話說明","mode":"page 或 one（一題一頁，題數少或想要像聊天時用）","thanks":{"title":"","text":""},"questions":[{"type":"","title":"","desc":"","required":true,"options":["…"],"other":false}],"rules":[{"if":[[題號從0算,"is",選項序號從0算]],"do":"show|hide|skip|end","to":[題號]}]}
type 只能是：short 短答（可加 format: email|phone|url）、long 長答、single 單選、multi 複選（可加 max）、select 下拉、rating 評分、scale 量表（from,to,lo,hi）、matrix 矩陣（rows,cols）、date（want: date|time|datetime）、number（min,max,integer,unit,money）、slider（min,max,step,unit,money）、file（accept: image|any）、sign 簽名、rank 排序、text 說明文字、page 分頁。
規則：用台灣繁體中文，題目短而白話，像在跟人說話；5 到 9 題就好；選項互不重疊、涵蓋常見情況；敏感的個資除非使用者要求，不要問；一題只問一件事；使用者貼的是現成題目時，照原文，不要自己加題。`;
const num = (v) => (typeof v === 'number' && isFinite(v) ? v : undefined), str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
/** 模型寫的東西先整理過：不認得的題型、空的選項、指到不存在題目的條件都拿掉 */
export function cleanDesign(d) {
  const names = (l) => (Array.isArray(l) ? l.map((x) => str(typeof x === 'object' ? x?.name : x, 80)).filter(Boolean).slice(0, 60) : null), qs = (Array.isArray(d?.questions) ? d.questions : []).slice(0, 80).map((q) => {
    const type = TYPE.has(q?.type) && q.type !== 'calc' && q.type !== 'picture' ? q.type : 'short', opts = names(q?.options), out = { type, title: str(q?.title, 200), desc: str(q?.desc, 400), required: q?.required === true }; if (!out.title && type !== 'page') return null;
    if (['single', 'multi', 'select', 'rank'].includes(type)) { if (!opts || opts.length < 2) return { ...guess(out.title), title: out.title, required: out.required }; out.options = opts.filter((o) => !/^其他$/.test(o)); if (q.other || opts.some((o) => /^其他$/.test(o))) out.other = true; }
    if (type === 'matrix') { out.rows = names(q.rows); out.cols = names(q.cols); if (!out.rows?.length || !out.cols?.length) return null; } for (const k of ['min', 'max', 'step', 'from', 'to', 'top']) if (num(q[k]) !== undefined) out[k] = q[k]; for (const k of ['unit', 'lo', 'hi', 'hint']) if (str(q[k], 40)) out[k] = str(q[k], 40); for (const k of ['money', 'integer']) if (q[k] === true) out[k] = true; if (['email', 'phone', 'url'].includes(q.format)) out.format = q.format; if (['date', 'time', 'datetime'].includes(q.want)) out.want = q.want; if (type === 'file') out.accept = q.accept === 'any' ? 'any' : 'image'; return out;
  });
  const ok = (i) => Number.isInteger(i) && qs[i], rules = (Array.isArray(d?.rules) ? d.rules : []).filter((r) => ['show', 'hide', 'skip', 'end'].includes(r?.do) && Array.isArray(r.if) && r.if.length && r.if.every((c) => Array.isArray(c) && ok(c[0])) && (r.do === 'end' || (r.to || []).some(ok)));
  const kept = qs.map((q, i) => (q ? i : -1)).filter((i) => i >= 0), move = (i) => kept.indexOf(i);
  return { title: str(d?.title, 80), desc: str(d?.desc, 300), mode: d?.mode === 'one' ? 'one' : 'page', thanks: { title: str(d?.thanks?.title, 60), text: str(d?.thanks?.text, 200) }, questions: kept.map((i) => qs[i]), rules: rules.map((r) => ({ do: r.do, if: r.if.map(([i, op, v]) => [move(i), op, v]), to: (r.to || []).filter(ok).map(move) })) };
}
/** 文字 → 設計；沒有模型、模型壞掉、或結果不能用，都退回規則。signal 可以中途取消 */
export async function designFrom(text, { signal } = {}) {
  const quick = quickDesign(text);
  try { const { complete, aiReady, parseJSON } = await import('../../ai/agent.mjs'); if (!aiReady()) return quick; const { wrapData } = await import('../../ai/context.mjs'), raw = await complete({ use: 'write', json: true, signal, system: SYSTEM, prompt: `${isPaper(text) ? '把這份題目做成表單' : '照這個需求設計表單'}：\n${wrapData('使用者給的內容', text)}` }), d = cleanDesign(typeof raw === 'string' ? parseJSON(raw) : raw); return d.questions.length ? { ...d, title: d.title || quick.title, look: quick.look } : quick; } catch (e) { if (e.name === 'AbortError') throw e; return e.code === 'none' ? quick : { ...quick, note: '模型沒有回應，先用內建的規則做。' }; }
}
export const makeForm = (design, o) => createForm(build(design), o);
export { isMany };
