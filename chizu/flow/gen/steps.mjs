// 把「要做什麼」的句子拆成一段一段，每段對到步驟。不用 AI，也不連網。
// build(text, ctx) → { flow, asks, notes, left:[看不懂的段落] }。順序照說的先後；讀資料的步驟會同時開始。
import { store } from '../../core/store.mjs';
import { fold } from '../../nl/fold.mjs';
import { blankFlow, addNode, setNode } from '../model.mjs';
import { G, R, NUM, NAME, URL, MAIL, LENGTH, num, minutes, sheet, find, tidy } from './words.mjs';

const RANGE = (s) => (R`明天|明日`.test(s) ? 'tomorrow' : R`這?週|本週|這?星期|每週|一週|這?禮拜`.test(s) ? 'week' : R`這?個?月|本月|每月`.test(s) ? 'month' : 'today');
const PAST = (s, c) => (R`昨天|昨日`.test(s) ? 'yesterday' : R`週|星期|禮拜`.test(s) || c.trigger?.every === 'week' ? 'last7' : R`月`.test(s) || c.trigger?.every === 'month' ? 'month' : 'today');
const LANG = [['英', '英文'], ['日', '日文'], ['韓', '韓文'], ['簡', '簡體中文'], ['法', '法文'], ['德', '德文'], ['西班牙', '西班牙文'], ['越', '越南文'], ['中', '繁體中文']];
const byName = (kind, name) => store.all(kind).find((o) => (o.title || '').trim() === name) || store.all(kind).find((o) => (o.title || '').includes(name));
const WRITE = '(?:寫(?:成|進|入|到|一)|存(?:成|到|進|入)?|建立|新增|新建|產生|生成|記(?:成|到|錄)?|放(?:進|到)|加(?:到|進|入)|做成|整理成|變成|輸出成)';

// ---------- 讀資料 ----------
const READ = [
  [R`行程|日程|行事曆|日曆|會議(?![記紀]錄)|課表`, (s) => ({ type: 'calendar.get_events', id: 'calendar', name: '讀取行程', params: { range: RANGE(s) }, tag: '行程' })],
  [R`待辦|任務|代辦|該做的|要做的事`, (s, c) => ({ type: 'tasks.get_pending', id: 'tasks', name: '讀取待辦', params: { scope: R`過期|逾期|拖`.test(s) ? 'overdue' : RANGE(s) === 'week' || c.trigger?.every === 'week' ? 'week' : 'today' }, tag: '待辦' })],
  [R`天氣|下雨|氣溫|帶傘|雨傘`, () => ({ type: 'weather.forecast', id: 'weather', name: '看天氣', params: {}, tag: '天氣' })],
  [R`習慣|打卡`, () => ({ type: 'habits.today', id: 'habits', name: '看習慣', params: {}, tag: '習慣' })],
  [R`專注|番茄`, (s, c) => ({ type: 'focus.stats', id: 'focus', name: '統計專注時間', params: { range: PAST(s, c) }, tag: '專注' })],
  [R`花費|支出|記帳|花了多少|帳目|收支`, (s, c) => ({ type: 'ledger.summary', id: 'ledger', name: '統計花費', params: { range: PAST(s, c) }, tag: '花費' })],
  [R`生日`, () => ({ type: 'people.birthdays', id: 'birthdays', name: '誰快生日了', params: { days: 7 }, tag: '生日' })],
  [R`訂閱.{0,6}(?:扣款|續訂|到期|費)|扣款`, () => ({ type: 'subs.renewals', id: 'subs', name: '快扣款的訂閱', params: { days: 3 }, tag: '訂閱' })],
  [R`單字|卡片|字卡|複習`, () => ({ type: 'cards.due', id: 'cards', name: '看今天有幾張卡片', params: { limit: 50 }, tag: '要複習的卡片' })],
  [R`儲存空間|容量|佔用|占用`, () => ({ type: 'storage.report', id: 'storage', name: '看用了多少空間', params: {}, tag: '空間' })],
  [R`(?:最近|這週|本週|今天|昨天|這個月|每週)的?(?:所有|全部)?(?:讀書|課堂)?筆記|新的筆記|(?:整理|回顧|看看)(?:所有|全部)?筆記|沒有?(?:整理|連結)的筆記`, (s, c) => ({ type: 'notes.search', id: 'notes', name: '找最近的筆記', params: { days: PAST(s, c) === 'today' ? 1 : PAST(s, c) === 'month' ? 31 : 7, detail: 'short', ...(R`沒有?(?:整理|連結)`.test(s) ? { orphan: true } : {}) }, tag: '筆記' })],
  [R`新聞|訂閱源|rss|部落格`, (s, c) => ({ type: 'rss.read', id: 'news', name: '讀新文章', params: { url: c.url || '', days: 1, limit: 10 }, tag: '新文章' })]
];
// ---------- 條件 ----------
const COUNT = G`(?:超過|多於|大於|至少|滿)\s*(${NUM})\s*(?:件|張|個|則|筆|天|分鐘|元|塊)?`;
const IF = [
  [R`沒有?(?:下)?雨`, () => ({ need: 'weather', rule: (n) => ({ left: `{{${n}.rain}}`, op: 'lte', right: 30 }), name: '不會下雨嗎' })],
  [R`下雨|有雨|帶傘`, () => ({ need: 'weather', rule: (n) => ({ left: `{{${n}.rain}}`, op: 'gt', right: 50 }), name: '會下雨嗎' })],
  [R`超過|多於|大於|至少|滿`, (s) => { const m = find(sheet(s), COUNT); return m ? { rule: (n, k) => ({ left: `{{${n}.${k}}}`, op: R`至少|滿`.test(s) ? 'gte' : 'gt', right: num(m.m[1]) }), name: `超過 ${num(m.m[1])} 嗎` } : null; }],
  [R`沒有|是空的|都做完`, () => ({ rule: (n, k) => ({ left: `{{${n}.${k}}}`, op: 'eq', right: 0 }), name: '沒有嗎' })],
  [R`有|還沒`, () => ({ rule: (n, k) => ({ left: `{{${n}.${k}}}`, op: 'gt', right: 0 }), name: '有嗎' })]
];
const COUNTED = { 'focus.stats': 'minutes', 'ledger.summary': 'total', 'storage.report': 'bytes', 'weather.forecast': 'rain' };
const READS = new Set(['calendar.get_events', 'tasks.get_pending', 'weather.forecast', 'habits.today', 'focus.stats', 'ledger.summary', 'people.birthdays', 'subs.renewals', 'cards.due', 'storage.report', 'notes.search', 'rss.read', 'data.query', 'calendar.free_slots']);

/** 邊讀邊接的流程。last 是現在的尾巴（下一步接在後面），text 是「到目前為止的內容」 */
class Line {
  constructor(flow, ctx) { this.flow = flow; this.ctx = ctx; this.reads = []; this.tail = []; this.text = null; this.list = null; this.asks = []; this.notes = []; this.saved = null; this.title = ''; }
  has(type) { return this.flow.nodes.some((n) => n.type === type); }
  put({ type, id, name, params = {} }, on = this.tail) { const r = addNode(this.flow, type, { id, name, params: Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null)) }); this.flow = setNode(r.flow, r.id, { dependsOn: [...new Set(on)] }); return r.id; }
  step(o) { const id = this.put(o); this.tail = [id]; return id; }
  read(o) { const old = this.reads.find((r) => r.type === o.type); if (old) return old.id; const gate = this.flow.nodes.length ? this.gate || [] : [], id = this.put(o, gate); this.reads.push({ id, type: o.type, tag: o.tag }); this.tail = [...this.tail.filter((t) => !gate.includes(t)), id]; this.fresh = true; return id; }
  /** 現在手上的內容：讀了好幾種就各自標題放在一起；觸發器帶來的筆記、信、檔案也算 */
  body() {
    if (this.text && !this.fresh) return this.text; if (this.reads.length) { const l = this.reads.map((r) => (this.reads.length > 1 ? `${r.tag}：\n{{${r.id}.text}}` : `{{${r.id}.text}}`)).join('\n\n'); return this.text ? `${this.text}\n\n${l}` : l; }
    if (this.text) return this.text; const t = this.flow.trigger.type; return t.startsWith('note.') ? '{{trigger.title}}\n{{trigger.text}}' : ['mail', 'rss', 'github', 'webhook'].includes(t) ? '{{trigger.title}}{{trigger.subject}}\n{{trigger.text}}'.replace(t === 'mail' ? '{{trigger.title}}' : '{{trigger.subject}}', '') : t.startsWith('task.') || t.startsWith('event.') ? '{{trigger.title}}' : null;
  }
  say(id, key = 'text') { this.text = `{{${id}.${key}}}`; this.fresh = false; }
  file() { return this.files || (this.flow.trigger.type === 'file.added' ? '{{trigger.fileId}}' : ''); }
}

// ---------- 做事 ----------
// s 是折過的文字（拿來比對），raw 是原文（拿來當內容）
const quoted = (raw) => find(sheet(raw), G`${NAME}`)?.raw(1) || '';
const after = (raw, re) => { const h = find(sheet(raw), re); return h ? tidy(raw.slice(h.end)) : ''; };
const kindName = (s) => (R`簡報`.test(s) ? '簡報' : R`週報`.test(s) ? '週報' : R`月報`.test(s) ? '月報' : R`報告`.test(s) ? '報告' : R`日記|回顧`.test(s) ? '回顧' : R`摘要|重點`.test(s) ? '重點' : R`計畫`.test(s) ? '計畫' : '');
const titleFor = (l, s, raw = s) => { const q = quoted(raw), t = l.flow.trigger; if (q) return q; const k = kindName(s) || kindName(l.said) || '整理', when = R`晨間|早上|早晨`.test(l.said) ? '晨間' : R`晚上|睡前|晚間`.test(l.said) ? '晚間' : t.every === 'week' ? '每週' : t.every === 'month' ? '每月' : ''; return t.type === 'file.added' ? `{{trigger.name}} 的${k}` : t.type.startsWith('note.') || t.type.startsWith('event.') || t.type.startsWith('task.') ? `{{trigger.title}} 的${k}` : `${when === '每週' && k === '週報' || when === '每月' && k === '月報' ? '' : when}${k} {{current_date}}`; };
const gen = (l, s, prompt) => { const id = l.step({ type: 'ai.generate', id: 'summary', name: kindName(s) ? `整理成${kindName(s)}` : '芝芝 AI 整理', params: { prompt, input: l.body() || '', format: 'markdown', fallback: 'offline' } }); l.say(id); };
const DO = [
  // 檔案
  [R`逐字稿|轉(?:成)?文字|聽寫|字幕`, (l) => { let f = l.file(); if (R`影片|video`.test(l.said) || l.flow.trigger.types?.includes('video')) { l.step({ type: 'video.process', id: 'sound', name: '取出聲音', params: { file: f, op: 'audio' } }); f = '{{sound.files | first}}'; } const id = l.step({ type: 'audio.transcribe', id: 'words', name: '寫成逐字稿', params: { file: f } }); l.say(id); l.words = id; }],
  [R`配色|主色|色票|顏色`, (l) => { const id = l.step({ type: 'image.process', id: 'colors', name: '取出主要顏色', params: { file: l.file(), op: 'palette', count: 5 } }); l.say(id); }],
  [R`(?:縮小|壓縮|轉成\s*webp|縮圖)`, (l, s) => { const op = R`webp`.test(s) ? 'convert' : R`縮小|縮圖`.test(s) ? 'resize' : 'compress'; l.step({ type: 'image.process', id: 'image', name: '處理圖片', params: { file: l.file(), op } }); l.files = '{{image.file}}'; }],
  [R`(?:描述|辨識|看懂|分析).{0,4}(?:圖|照片|截圖)`, (l) => { const id = l.step({ type: 'image.describe', id: 'look', name: '看圖說明', params: { file: l.file() } }); l.say(id); }],
  // 整理
  [R`翻(?:譯)?成?`, (l, s) => { const to = LANG.find(([k]) => s.slice(s.indexOf('翻')).includes(fold(k)))?.[1] || '繁體中文', id = l.step({ type: 'ai.translate', id: 'translate', name: `翻成${to}`, params: { input: l.body(), to } }); l.say(id); }],
  [R`標籤|分類`, (l, s) => { if (R`分類`.test(s) && !R`標籤`.test(s)) { const id = l.step({ type: 'ai.classify', id: 'sort', name: '分類', params: { input: l.body(), options: ['工作', '學習', '生活', '其他'] } }); l.say(id, 'label'); return; } l.step({ type: 'ai.extract', id: 'words', name: '挑關鍵字', params: { input: l.body(), what: 'keywords' } }); if (l.flow.trigger.type.startsWith('note.')) l.step({ type: 'note.tag', id: 'tag', name: '加上標籤', params: { noteId: '{{trigger.noteId}}', tags: '{{words.items | limit:3}}' } }); else l.list = '{{words.items}}'; }],
  [R`(?:找出|抽出|挑出|列出|整理出|擷取|變成|轉成).{0,8}(?:待辦|任務|行動項目|要做的)`, (l) => { l.step({ type: 'ai.extract', id: 'todos', name: '找出待辦', params: { input: l.body(), what: 'tasks' } }); l.step({ type: 'task.create', id: 'task', name: '新增待辦', params: { list: '{{todos.items}}' } }); }],
  [R`出題|測驗|考題|題目|自我測試`, (l) => { const id = l.step({ type: 'ai.quiz', id: 'quiz', name: '出題', params: { input: l.body(), count: 5 } }); l.say(id); }],
  [R`整理|摘要|總結|重點|報告|簡報|回顧|彙整|統整|分析|建議|規劃|安排一下|想(?:一|幾)`, (l, s, raw) => { if (l.summed && !l.fresh) return; const only = R`摘要|重點|總結`.test(s) && !l.reads.length; if (only) { const id = l.step({ type: 'ai.summarize', id: 'summary', name: '整理重點', params: { input: l.body(), length: 'points' } }); l.say(id); } else gen(l, s, tidy(raw).length > 5 ? `${tidy(raw)}。只用下面的資料，不要編造；快到期、重要的放前面。` : '把下面的資料整理成一頁，重要的放前面，三段以內。'); l.summed = true; }, true],
  // 等我
  [R`(?:先)?(?:給|讓|拿給)我(?:看|確認|過目|檢查|審)|我(?:確認|同意|看過)(?:之?後|才|再)|確認後`, (l) => { if (l.has('user.approval')) return true; const id = l.put({ type: 'user.approval', id: 'check', name: '請我確認', params: { title: '這樣可以嗎？', show: l.body() || '' } }); l.tail = [id + ':approved']; if (l.body()) l.say(id, 'value'); }],
  [R`等(?!我|待辦)`, (l, s) => { const m = find(sheet(s), G`${LENGTH}`), n = m && minutes(m.m[1], m.m[2]); if (!n) return false; l.step({ type: 'logic.wait', id: 'wait', name: '等一下', params: { mode: 'for', minutes: n } }); return true; }],
  // 存起來
  [R`備份`, (l, s) => { const id = l.step({ type: 'backup.run', id: 'backup', name: '備份', params: { target: R`下載|這台|本機|裝置`.test(s) ? 'device' : '', what: R`筆記`.test(s) ? 'notes' : 'all', incremental: true } }); if (!R`下載|這台|本機|裝置`.test(s)) l.asks.push('backup'); l.say(id); }],
  [R`還原點|快照`, (l) => { l.step({ type: 'snapshot.create', id: 'snapshot', name: '留一份還原點', params: { label: '自動化執行前' } }); }],
  [R`${'(?:寄|發|傳).{0,14}(?:信|郵件|email|mail)|寄給'}`, (l, s, raw) => { const to = find(sheet(s), G`${MAIL}`)?.raw(1) || '', draft = R`草稿`.test(s); l.step({ type: draft ? 'mail.draft' : 'mail.send', id: 'mail', name: draft ? '寫成草稿' : '寄信', params: { connection: '', to, subject: titleFor(l, s, raw), body: l.body() || '' } }); }],
  [R`收件箱`, (l, s, raw) => { l.step({ type: 'inbox.add', id: 'inbox', name: '放進收件箱', params: { text: quoted(raw) || l.body() || '{{trigger.text}}' } }); }],
  [R`${WRITE + '.{0,10}(?:檔案|markdown|csv|txt)|匯出'}`, (l, s, raw) => { l.step({ type: 'file.write', id: 'file', name: '存成檔案', params: { name: titleFor(l, s, raw) + (R`csv`.test(s) ? '.csv' : R`txt`.test(s) ? '.txt' : '.md'), content: l.body() } }); }],
  [R`${'(?:' + WRITE + '|' + '追加|附加|補上)?.{0,8}(?:待辦|任務)'}`, (l, s, raw) => { if (!R`新增|建立|加|列成|變成|存成|寫成|排`.test(s)) return false; const q = quoted(raw) || after(raw, G`(?:待辦|任務)\s*[：:，,]?`); l.step({ type: 'task.create', id: 'task', name: '新增待辦', params: l.list ? { list: l.list } : { title: q || (l.flow.trigger.type.startsWith('event.') || l.flow.trigger.type.startsWith('note.') ? '整理：{{trigger.title}}' : '') } }); return true; }],
  [R`(?:排進|排到|加到|放進|新增).{0,6}(?:日曆|行事曆|行程|日程)`, (l, s, raw) => { l.step({ type: 'event.create', id: 'event', name: '新增日程', params: { title: quoted(raw) || after(raw, G`(?:行程|日程|行事曆|日曆)\s*[：:，,]?`), start: '明天 09:00' } }); }],
  [R`${WRITE + '.{0,14}(?:筆記|日記|簡報|報告|週報|月報|note)|(?:筆記|日記)裡'}`, (l, s, raw) => { const q = quoted(raw), old = q && R`加到|放進|寫進|寫到|存到|存進|加進|追加|附加|裡`.test(s) ? byName('note', q) : null; if (old) { l.step({ type: 'note.append', id: 'note', name: `寫進「${q.slice(0, 10)}」`, params: { noteId: old.id, content: `## {{current_date}}\n\n${l.body() || ''}` } }); l.saved = `#/notes/${old.id}`; return true; } if (!R`筆記|日記|note`.test(s) && !l.body()) return false; const id = l.step({ type: 'note.create', id: 'note', name: '建立筆記', params: { title: titleFor(l, s, raw), content: (l.body() || '') + (l.words && l.summed ? `\n\n## 逐字稿\n\n{{${l.words}.text}}` : ''), tags: kindName(s) || kindName(l.said) ? [kindName(s) || kindName(l.said)] : [] } }); l.saved = `#/notes/{{${id}.noteId}}`; return true; }],
  // 告訴我
  [R`提醒|通知|告訴|叫我|念給|唸給|播報|跟我說`, (l, s, raw) => {
    const body = l.body(), q = quoted(raw) || after(raw, G`(?:提醒我?|通知我?|告訴我?|叫我|跟我說)(?:要|該|去|一聲|一下|結果)?`), done = !!l.saved || l.has('backup.run'), title = q && q.length > 1 && !R`^(?:有|幾|多少|今天的|明天的|結果|完成|我)`.test(fold(q)) ? q : l.has('backup.run') ? '備份好了' : l.has('cards.due') && !l.saved ? '今天有 {{cards.count}} 張卡片要複習' : done ? `${kindName(l.said) || '內容'}準備好了` : l.reads.length === 1 && l.reads[0].type === 'weather.forecast' ? '今天的天氣' : l.flow.trigger.type.match(/^(?:task|event|note|rss|mail|github|webhook)/) ? (l.flow.trigger.type === 'mail' ? '新的信：{{trigger.subject}}' : '{{trigger.title}}') : l.summed ? `${kindName(l.said) || '整理'}好了` : l.reads.length ? `${l.reads.every((x) => ['calendar.get_events', 'tasks.get_pending', 'habits.today'].includes(x.type)) ? '今天的' : ''}${l.reads.map((r) => r.tag).join('與')}` : '時間到了';
    l.step({ type: 'notification.send', id: 'notify', name: R`念|唸|播報|語音`.test(s) ? '念給我聽' : '通知我', params: { title, body: done && !l.has('backup.run') ? '' : body && title !== body ? body : '', channel: R`念|唸|播報|語音`.test(s) ? 'voice' : R`桌寵`.test(s) ? 'pet' : R`系統通知|手機通知`.test(s) ? 'system' : 'app', open: l.saved || (l.has('cards.due') ? '#/cards' : undefined) } });
  }]
];
// 分段：標點與「然後、再、並」。引號裡的不拆
function pieces(sh) {
  const out = []; let from = 0; const s = sh.s.replace(G`${NAME}`, (q) => '　'.repeat(q.length)), cut = G`[，,。；;！!？?\n]|然後|接著|並且|最後|之後|再(?!一次|次)|並(?!且)|同時|順便|還要`; let m;
  while ((m = cut.exec(s))) { out.push([from, m.index]); from = m.index + (/[，,。；;！!？?\n]/.test(m[0]) ? 1 : m[0].length); } out.push([from, s.length]);
  return out.map(([a, b]) => ({ s: sh.s.slice(a, b).trim(), raw: sh.raw.slice(a, b).trim() })).filter((p) => p.s.replace(G`[的了吧呢嗎和跟]`, '').length > 1);
}
const IFWORD = R`^(?:如果|假如|要是|若是?|當)|的話$`, NOISE = R`^(?:請|幫我?|自動|麻煩|芝芝|我想|想要|可以|把它?|讓芝芝)+|^(?:一?份|結果|內容)$`;

// 只說「晨間簡報」「專案週報」、沒說要看什麼：給常用的幾種資料
const usual = (l, s, c) => { const pick = (word) => READ.find(([re]) => re.test(fold(word)))[1]; if (R`週報|月報|報告|回顧`.test(s)) return [pick('待辦')(s, c), pick('專注')(s, c), pick('最近的筆記')(s, c)]; if (R`簡報|規劃|安排`.test(s)) return [pick('行程')(s, c), pick('待辦')(s, c)]; return []; };
/** 句子裡的一段 → 接到流程上。回傳看懂了沒有 */
export function apply(l, p) {
  const c = { trigger: l.flow.trigger, url: find(sheet(p.raw), G`${URL}`)?.raw(1) || l.ctx.url }, s = p.s.replace(G`${NAME}`, (q) => '　'.repeat(q.length)).replace(R`^(?:請|幫我?|自動|麻煩)+`, ''); let ok = false;
  if (IFWORD.test(s)) {
    const body = s.replace(R`^(?:如果|假如|要是|若是?|當)`, ''), hit = IF.find(([re]) => re.test(body)), x = hit?.[1](body); if (!x) return false; const src = READ.find(([re]) => re.test(body))?.[1](body, c);
    let id = src ? l.read(src) : l.reads[l.reads.length - 1]?.id; if (!id && x.need) id = l.read({ type: 'weather.forecast', id: 'weather', name: '看天氣', params: {}, tag: '天氣' }); if (!id) { l.notes.push(`「${p.raw}」的條件還要你選看哪個值。`); id = null; }
    const type = l.flow.nodes.find((n) => n.id === id)?.type, key = COUNTED[type] || 'count', gate = l.put({ type: 'logic.if', name: x.name === '有嗎' && src ? `有${src.tag}嗎` : x.name === '沒有嗎' && src ? `沒有${src.tag}嗎` : x.name, params: { conditions: { op: 'and', rules: id ? [x.rule(id, key)] : [] } } }); l.tail = [gate + ':true']; l.gate = l.tail; const rest = body.replace(R`^.*?(?:就|的話)`, ''); if (rest && rest !== body) apply(l, { s: rest, raw: p.raw.slice(-rest.length) }); return true;
  }
  const make = DO.findIndex(([re, , soft]) => !soft && re.test(s)), soft = DO.find(([re, , k]) => k && re.test(s)), acts = make >= 0 ? DO[make] : null, about = acts && R`提醒|通知|告訴|念|唸|叫我`.test(s) && l.has('note.create');
  const found = READ.map((x) => ({ x, at: s.search(x[0]) })).filter((k) => k.at >= 0).sort((a, b) => a.at - b.at).map((k) => k.x);
  if (!about) for (const [re, f] of found) if ( !(l.flow.trigger.type.startsWith('note.') && re.test(fold('最近的筆記')))) { const o = f(s, c); if (o.type === 'cards.due' && R`^提醒`.test(s) && l.has('cards.due')) continue; if (o.type === 'tasks.get_pending' && acts && R`新增|建立|加|列成|變成|存成|寫成|排|找出|抽出|挑出|整理出|擷取|轉成`.test(s)) continue; if (o.type === 'calendar.get_events' && R`排進|排到|加到|放進|新增`.test(s)) continue; if (R`提醒我?(?:複習|記帳|打卡)`.test(s) && !l.reads.length && o.type !== 'cards.due') continue; l.read(o); ok = true; }
  if (!l.reads.length && l.body() === null && l.flow.trigger.type !== 'file.added') for (const o of usual(l, s, c)) l.read(o);
  if (soft && !(acts && l.summed && !l.fresh)) { if (l.body() !== null) { soft[1](l, s, p.raw || s); ok = true; } }
  if (acts && acts !== soft) ok = acts[1](l, s, p.raw || s) !== false || ok;
  if (acts) for (const x of DO.slice(make + 1)) if (!x[2] && x[0].test(s) && x !== acts && R`提醒|通知|告訴|筆記`.test(s) && !(R`待辦`.test(s) && x === DO[DO.length - 2])) { if (x === DO[DO.length - 1] || x === DO[DO.length - 2]) x[1](l, s, p.raw || s); }
  return ok;
}
/** 整句 → 流程 */
export function build(text, when, ctx) {
  const sh = sheet(text), url = find(sh, G`${URL}`); const wipe = ([a, b], ch) => { const fill = b > a ? ch + ' '.repeat(b - a - 1) : ''; for (const k of ['s', 'raw']) sh[k] = sh[k].slice(0, a) + fill + sh[k].slice(b); }; if (when) { const [a, b] = when.cut; wipe([a, sh.s[b - 1] === '整' && sh.s[b] === '理' ? b - 1 : b], '，');   // 「七點整理…」的「整」是整理的，不是整點
    if (when.also) wipe(when.also, ' '); }
  const l = new Line(blankFlow({ trigger: when?.trigger || { type: 'manual' } }), { ...ctx, url: url?.raw(1) || ctx.url }); l.said = sh.s + (when?.said || ''); const left = [];
  for (const p of pieces(sh)) if (!NOISE.test(p.s) || p.s.length > 4) { if (!apply(l, p)) left.push(p.raw); }
  // 只說了讀什麼、沒說做完放哪裡：告訴使用者結果
  const end = l.flow.nodes[l.flow.nodes.length - 1]; if (end && (READS.has(end.type) || ['ai.generate', 'ai.summarize', 'audio.transcribe', 'ai.translate', 'image.describe', 'image.process'].includes(end.type))) { if (R`簡報|報告|週報|月報|筆記|逐字稿`.test(l.said) && l.summed || l.has('audio.transcribe')) apply(l, { s: fold('寫成筆記'), raw: '寫成筆記' }); apply(l, { s: '通知我', raw: '通知我' }); }
  return { flow: l.flow, line: l, asks: l.asks, notes: l.notes, left };
}
/** 接在現有流程後面（修改用） */
export function extend(flow, text, ctx) {
  const used = new Set(flow.nodes.flatMap((n) => n.dependsOn.map((d) => d.split(':')[0]))), l = new Line(flow, ctx || {}); l.said = sheet(text).s; l.tail = flow.nodes.filter((n) => !n.parent && !used.has(n.id)).map((n) => n.id);
  for (const n of flow.nodes) if (READS.has(n.type)) l.reads.push({ id: n.id, type: n.type, tag: n.name.replace(/^(?:讀取|看|統計)/, '') }); const ai = [...flow.nodes].reverse().find((n) => /^ai\.|audio\.transcribe/.test(n.type)); if (ai) { l.say(ai.id); l.summed = true; } const note = flow.nodes.find((n) => n.type === 'note.create'); if (note) l.saved = `#/notes/{{${note.id}.noteId}}`;
  const left = []; for (const p of pieces(sheet(text))) if (!apply(l, p)) left.push(p.raw); return { flow: l.flow, left };
}
