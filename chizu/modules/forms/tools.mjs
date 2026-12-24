// 芝芝、自動化與指令列叫得到的動作。畫面也用同一份邏輯。
import { store } from '../../core/store.mjs';
import { titleOf, canShareWithAI } from '../../core/registry.mjs';
import { askOf, designFrom, makeForm, build, cleanDesign } from './make.mjs';
import { TYPE, rowsOf, formTitle, withoutQuestion } from './model.mjs';
import { isInput, isPick, textOf } from './fill/logic.mjs';
import { statOf, sayOf, splitBy } from './stats.mjs';

const clean = (s) => String(s || '').replace(/[《》「」\s]/g, '').toLowerCase();
export const allForms = () => store.all('form', { archived: false }).filter((f) => !f.forId).sort((a, b) => ((a.lastAnswerAt || a.updatedAt) < (b.lastAnswerAt || b.updatedAt) ? 1 : -1));
/** 用編號或名稱找表單；沒說是哪一份時用最近的 */
export function findForm(key) {
  const list = allForms(); if (!key) { if (!list.length) throw new Error('還沒有表單。可以說「做一份聚餐調查」。'); return list[0]; } const byId = store.peek(key); if (byId?.kind === 'form' && !byId.deletedAt) return byId;
  const k = clean(key).replace(/(的)?(表單|問卷)$/, ''), hit = list.find((f) => clean(f.title) === k) || list.find((f) => clean(f.title).includes(k) || (f.title && k.includes(clean(f.title)))); if (!hit) throw new Error(`找不到「${key}」這份表單。現在有：${list.slice(0, 8).map(formTitle).join('、') || '還沒有任何表單'}`); return hit;
}
// 「做一份…問卷」「聚餐調查，問…」「報名表：姓名、電話」都是要做表單。
// 只說「調查」常常是要去查資料（市場調查），所以要看得出來是在問人，才接。
const LEAD = '^(?:請|麻煩)?(?:你)?(?:幫我|替我|我想要?|我要|想要?)?\\s*', PAPER = '問卷調查|問卷|滿意度調查|意見調查表?|調查表|報名表|報名單|登記表|意見表|回饋表|訂購單|表單';
const MAKE = new RegExp(`${LEAD}(?:做|建立?|設計|新增|弄|出|開|產生|準備|辦)(?:一)?(?:份|個|張|場)?.{0,24}(?:${PAPER}|小考|投票)`), PIECE = new RegExp(`${LEAD}(?:做|設計|弄|出|發|辦)(?:一)?(?:份|個|張).{0,14}調查(?:$|[，,：:])`);
const NAMED = new RegExp(`${LEAD}([^，,：:。]{0,14}?)(${PAPER}|調查|報名|投票|小考)\\s*[，,：:]\\s*(.{2,})$`), INTO = /(?:做|弄|變)成(?:一)?(?:份|個|張)?(?:問卷|表單|調查表?)[。！!]?$/, FOLKS = new RegExp(`${LEAD}調查(?:一下)?(?:大家|同事|同學|朋友|客人|客戶|組員|社員|家人|學生|家長|員工|會員).{2,30}$`);
const ASKS = /^(?:要)?問(?![到過完好了])|想[吃喝去要看玩買知]|哪|幾|什麼|嗎|要不要|有沒有|會不會|可不可以|能不能|喜歡|滿意|意見|建議|姓名|名字|電話|手機|信箱|e-?mail|人數|尺寸|口味|葷|素|品項|數量|地址|預算|年齡|性別|部門|年級|班級|學號/i, LOOKUP = /(?:市場|背景|田野|民意|文獻|資料|事故|意外|犯罪)調查|調查(?:報告|結果|局|員)/;
export function matchCreate(t) {
  const text = t.trim(), hit = (score) => ({ args: { text }, score }); if (LOOKUP.test(text) || /^(?:把|將)?這(?:份|篇|些|個)/.test(text)) return null;
  if (MAKE.test(text) || PIECE.test(text)) return [...text].length > 5 ? hit(0.91) : { args: {}, score: 0.8, ask: [{ field: 'text', text: '想問大家什麼？', options: ['聚餐調查', '活動報名', '意見回饋'].map((v) => ({ value: v, label: v })) }] };
  const [, topic, kind, rest] = NAMED.exec(text) || [];
  if (rest) { const weak = /^(?:調查|報名|投票|小考)$/.test(kind); if (kind === '投票' ? /還是|或/.test(rest) || (topic && ASKS.test(rest)) : ASKS.test(rest) && (!weak || [...topic].length > 1)) return hit(/^(?:要)?問/.test(rest) ? 0.94 : 0.91); }
  return INTO.test(text) && [...text].length > 8 ? hit(0.91) : FOLKS.test(text) ? hit(0.86) : null;
}
export async function create({ text = '', title, questions, look }) {
  if (!text && !questions?.length && !title) throw new Error('說一下想問什麼，例如「聚餐調查，問想吃什麼、哪天有空」。');
  const d = questions?.length ? cleanDesign({ title, questions, thanks: {} }) : await designFrom([title, text].filter(Boolean).join('，')), f = makeForm({ ...d, title: title || d.title, look: look || d.look });
  return { message: `做好《${formTitle(f)}》了，${f.questions.filter(isInput).length} 題。看過沒問題就可以傳給別人填`, ids: [f.id], open: '#/forms/' + f.id, undo: true, data: { id: f.id, 題目: f.questions.map((q) => `${q.title}（${TYPE.get(q.type).name}）`) } };
}
export const matchResults = (t) => { const m = /^(?:看|整理|統計|分析|告訴我|幫我看)?(?:一下)?[《「]?(.{2,30}?)[》」]?的?(?:問卷|表單)?(?:的)?(?:結果|回覆|統計|大家怎麼(?:填|說))(?:怎麼樣|如何|呢)?[？?。]?$/.exec(t.trim()); if (!m) return null; const f = allForms().find((x) => x.title && (clean(x.title).includes(clean(m[1])) || clean(m[1]).includes(clean(x.title)))); return f ? { args: { form: f.id }, score: 0.88 } : null; };
export async function results({ form, question, by }, ctx) {
  const f = findForm(form); if (ctx?.source === 'ai' && !canShareWithAI(f)) throw new Error('這份表單設成不給芝芝看。'); const rows = rowsOf(f), open = `#/forms/${f.id}/answers`; if (!rows.length) return { message: `《${formTitle(f)}》還沒有人填`, ids: [f.id], open, data: { 份數: 0 } };
  const inputs = f.questions.filter(isInput), pick = (k) => inputs.find((q) => q.id === k || clean(q.title).includes(clean(k))), list = question ? [pick(question)].filter(Boolean) : inputs; if (question && !list.length) throw new Error(`沒有「${question}」這一題。題目有：${inputs.map((q) => q.title).join('、')}`);
  const g = by && pick(by); if (by && !(g && isPick(g))) throw new Error('只能依選擇題來分開看。');
  const one = (q, l) => { const s = statOf(q, l); return { 題目: q.title, 結果: sayOf(s), ...(s.kind === 'choice' || s.kind === 'scale' || s.kind === 'date' ? { 明細: Object.fromEntries(s.items.map((o) => [o.name, o.count])) } : {}), ...(s.kind === 'text' ? { 回答: s.items.slice(0, 30).map((x) => x.text.slice(0, 200)) } : {}), ...(s.others?.length ? { 其他: s.others.map((x) => x.text) } : {}) }; };
  return { message: `《${formTitle(f)}》收到 ${rows.length} 份。${list.slice(0, 3).map((q) => `${q.title}：${sayOf(statOf(q, rows))}`).join('；')}`, ids: [f.id], open, data: { 份數: rows.length, 各題: g ? splitBy(g, rows).map((x) => ({ [g.title]: x.name, 份數: x.rows.length, 各題: list.filter((q) => q !== g).map((q) => one(q, x.rows)) })) : list.map((q) => one(q, rows)) } };
}
// 話裡說的是哪一份表單 → 編號；只說「表單」「這份問卷」是最近的一份（回空字串，工具自己找）；對不上現有的任何一份就是 null，不接
function formSaid(name) {
  const list = allForms(), k = clean(name).replace(/的$/, '').replace(/的?(?:表單|問卷調查|問卷|調查表?|表)$/, ''); if (!k || /^(?:這一?[份個張]|那一?[份個張]|我的|剛剛的|最近的)$/.test(k)) return /表單|問卷/.test(name) && list.length ? '' : null; if ([...k].length < 2) return null;
  const hit = list.find((x) => x.title && clean(x.title) === k) || list.find((x) => x.title && (clean(x.title).includes(k) || ([...clean(x.title)].length > 1 && k.includes(clean(x.title))))); return hit ? hit.id : null;
}
const ADD = /^(?:請|麻煩)?(?:幫我)?(?:在|幫|替|給)?[《「]?(.{1,24}?)[》」]?(?:裡面?|上面?|中)?(?:再|多)?(?:加上?|新增|補上?|多問)一題([：:，,\s]*)(.*)$/;
/** 「聚餐調查加一題：會不會喝酒」。表單要對得上現有的；問怎麼加的（怎麼、嗎）是在問，不是要加 */
export function matchAddQuestion(t) {
  const text = t.trim().replace(/[。！!]+$/, ''), m = ADD.exec(text); if (!m || text.length > 60) return null; const colon = /[：:]/.test(m[2]), title = m[3].replace(/^[「『《]|[」』》]$/g, '').trim();
  // 冒號後面是題目，題目本來就常是問句（「你吃素嗎」）；沒有冒號的整句是問句、或接著的是虛字（「表單加一題就夠了」），就不是要加
  if (!colon && (/怎麼|如何|為什麼|可不可以|能不能|[嗎呢?？]$/.test(text) || /^(?:就|也|會|要|的|好|吧|了|才|都|還)/.test(title))) return null;
  const form = formSaid(m[1]); if (form === null) return null;
  return { args: { ...(form && { form }), ...(title && { title }) }, score: 0.9, ...(!title && { ask: [{ field: 'title', text: '要加什麼題目？' }] }) };
}
const LINK = /^(?:請|麻煩)?(?:幫我|給我|我要|我想要?)?(?:拿|做出?|產生|複製|傳)?[《「]?(.{1,24}?)[》」]?的?(?:填寫)?(?:連結|網址)$/, SEND = /^(?:請|麻煩)?(?:幫我|我要|我想要?)?(?:把)?(?:分享|傳出去|發出去|發)[《「]?(.{2,24}?)[》」]?(?:分享出去|傳出去|發出去)?$/;
/** 「給我活動報名表的連結」「分享聚餐問卷」。只說「分享 X」時 X 要說出是表單或問卷，不然筆記、相簿的分享也會被接走 */
export function matchShare(t) {
  const text = t.trim().replace(/[。！!]+$/, ''), a = LINK.exec(text), b = a ? null : SEND.exec(text); if (!(a || b) || text.length > 40) return null; if (b && !/表單|問卷|報名表|調查表/.test(b[1])) return null;
  const form = formSaid((a || b)[1]); return form === null ? null : { args: form ? { form } : {}, score: 0.9 };
}
export async function addQuestion({ form, title, type, options, required, after }) {
  const f = findForm(form), said = askOf(title), d = build({ questions: [{ ...said, ...(type && TYPE.has(type) ? { type } : options?.length ? { type: 'single' } : {}), ...(options?.length && { options }), ...(required !== undefined && { required }) }] }), q = d.questions[0], i = after ? f.questions.findIndex((x) => x.id === after || clean(x.title) === clean(after)) + 1 : f.questions.length;
  store.update(f.id, { questions: [...f.questions.slice(0, i || f.questions.length), q, ...f.questions.slice(i || f.questions.length)] }, { label: `加一題「${q.title}」` }); return { message: `在《${formTitle(f)}》加了一題「${q.title}」（${TYPE.get(q.type).name}）`, ids: [f.id], open: '#/forms/' + f.id, undo: true };
}
export function questionFor(f, key) { const q = f.questions.find((x) => x.id === key || clean(x.title) === clean(key)) || f.questions.find((x) => clean(x.title).includes(clean(key))); if (!q) throw new Error(`《${formTitle(f)}》裡沒有「${key}」這一題。`); return q; }
export async function removeQuestion({ form, question }) { const f = findForm(form), q = questionFor(f, question); store.update(f.id, withoutQuestion(f, q.id), { label: `刪掉「${q.title}」` }); return { message: `刪掉「${q.title}」了，已經收到的回覆還留著`, ids: [f.id], open: '#/forms/' + f.id, undo: true }; }
export async function importAnswers({ text }) { const { receiveText, summary } = await import('./receive.mjs'), r = await receiveText(text), s = summary(r); if (!s.ok) throw new Error(s.text); return { message: s.text, ids: r.ids, open: r.forms.size === 1 ? `#/forms/${[...r.forms][0]}/answers` : '#/forms' }; }
export async function shareLink({ form }) { const f = findForm(form); if (!f.questions.some(isInput)) throw new Error('這份表單還沒有題目，先加幾題再傳。'); const { linkOf } = await import('./send.mjs'), r = await linkOf(f); return { message: r.url ? `《${formTitle(f)}》的連結做好了` : r.why, ids: [f.id], open: `#/forms/${f.id}/share`, data: r.url ? { 連結: r.url } : { 說明: r.why } }; }
export const answerText = (f, r) => f.questions.filter(isInput).map((q) => `${q.title}：${textOf(q, r.answers[q.id]) || '沒有回答'}`).join('\n');
export { titleOf };

// ---------- 已經有的資料庫 → 填資料的那一頁 ----------
// 「幫『書單』做一張表單」：資料庫已經在了，要的是輸入頁，不是一份新的問卷。拿掉名稱和連接的話還剩別的內容，就不是在說這件事
const PAGE = /表單|填寫頁|輸入頁|填資料的(?:頁面?|畫面)/, GLUE = /用表單|幫我|幫忙|幫|替|請|麻煩|給|把|將|用|拿|從|在|我要|我想要?|打開|開啟|開|做|加|弄|建立?|新增|設計|變|改|輸入|填寫|填|登記|資料庫|資料|可以|能|讓|別人|大家|同事|客人|朋友|同學|家人|分享|傳|成|進|到|來|一|個|張|份|頁面?|畫面|的|這|那|新|表單|[\s，,。！!？?「」『』《》]/g;
const TIED = /(?:^|[^我])(?:幫|替|給|把|將|從|在|打開|開啟|用表單(?:來)?(?:填|輸入|新增|登記))(?:我的)?[「『《]?$|[「『《]$/, OWN = /^[」』》]?(?:這個)?(?:資料庫)?的?(?:填寫|輸入)?(?:表單|填寫頁|輸入頁)/;
export async function matchEntry(t) {
  const text = t.trim(); if (!PAGE.test(text) || text.length > 60) return null; const { databases } = await import('../database/build.mjs');
  const hit = databases().map((c) => ({ c, name: titleOf(c) })).filter((x) => [...x.name].length > 1 && text.includes(x.name)).sort((a, b) => b.name.length - a.name.length)[0]; if (!hit) return null;
  const i = text.indexOf(hit.name), before = text.slice(0, i).replace(/幫我|幫忙|請|麻煩/g, ''), after = text.slice(i + hit.name.length); if (!(TIED.test(before) || (/^(?:打開|開啟?|看|用)?$/.test(before) && OWN.test(after)) || /資料庫/.test(text)) || (before + after).replace(GLUE, '')) return null;
  return { args: { database: hit.c.id, ...(/給(?:別人|大家|同事|客人|朋友|同學|家人)|分享|傳/.test(text) && { share: true }) }, score: 0.94 };
}
export async function entryForm({ database, fields, required, title, desc, share }, ctx) {
  const [{ findDb }, { fieldBy }, { defaultView }, { canAsk }] = await Promise.all([import('../database/work.mjs'), import('../database/build.mjs'), import('../../views/source.mjs'), import('../../views/rules.mjs')]), source = findDb(database, ctx);
  const pick = (names) => (names || []).map((n) => { const f = fieldBy(source, n); if (!f) throw new Error(`「${source.name}」沒有「${n}」這個欄位。有的欄位：${source.fields.map((x) => x.name).join('、')}`); if (!f.main && !canAsk(f)) throw new Error(`「${f.name}」會自己算出來，不用填。`); return f.main ? 'title' : f.id; });
  const need = pick(required), show = fields?.length ? [...new Set([...pick(fields), ...need])].filter((id) => id !== 'title') : null, had = source.views?.length ? source.views : [defaultView(source, 'table')], old = had.find((v) => v.type === 'form'), base = old || defaultView(source, 'form'), edit = !old || show || need.length || title || desc;
  const view = { ...base, ...(show && { show }), opts: { ...base.opts, ...(title && { title }), ...(desc && { desc }), ...(need.length && { ask: { ...base.opts?.ask, ...Object.fromEntries(need.map((id) => [id, { ...base.opts?.ask?.[id], need: true }])) } }) } };
  if (edit) source.setViews(old ? had.map((v) => (v.id === old.id ? view : v)) : [...had, view], { undo: true, label: `「${source.name}」的表單` });
  if (share) { const f = (await import('./into.mjs')).makeShared(source.again?.() || source, view, { renew: !!edit }); return { message: `《${formTitle(f)}》可以分享了，別人填好的會直接加進「${source.name}」`, ids: [f.id], open: `#/forms/${f.id}/share`, undo: true }; }
  return { message: old && !edit ? `「${source.name}」的表單在這裡，一次填一筆` : `「${source.name}」的表單好了，一次填一筆`, ids: [source.id], open: `#/database/${source.id}?v=${view.id}`, ...(edit && { undo: true }) };
}
