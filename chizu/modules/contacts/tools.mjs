// 芝芝用說的操作名片夾：找人、加人、改資料、記下聯絡過。
import { parseBirthday } from '../../nl/index.mjs';
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { titleOf } from '../../core/registry.mjs';
import { addDays, atISO, dateOf, fmtDate, fmtRelDay, isDate, nowISO, today } from '../../core/time.mjs';
import { emails, phones } from '../../text/numbers.mjs';
import { birthdayLine, compare, digits, importPeople, lastOf, listOf, logContact, nextOf, people, phoneKey, saveGift, showPhone, val } from './data.mjs';
import { fromWords, readCard } from './scan.mjs';

const plain = (s) => String(s || '').toLowerCase().replace(/[\s「」『』"“”]/g, ''), clean = (t) => t.trim().replace(/^(?:請|麻煩|幫我|可以|芝芝)+[，,\s]*/, '').replace(/[。.!！]+$/, '').trim();
const called = (p) => [titleOf(p), p.nick].filter(Boolean).map(plain), short = (p) => (/^[\u4e00-\u9fff]{3}$/.test(titleOf(p)) ? titleOf(p).slice(1) : '');
export function findAll(q) {
  const byId = store.peek(q); if (byId?.kind === 'person' && !byId.deletedAt) return [byId]; const k = plain(q), all = people(); if (!k) return []; const hit = all.filter((p) => called(p).includes(k)); if (hit.length) return hit;
  const n = digits(q), near = all.filter((p) => called(p).some((c) => c.includes(k)) || short(p) === k); return near.length ? near : n.length > 5 ? all.filter((p) => listOf(p.phones).some((x) => phoneKey(val(x)) === phoneKey(n))) : [];
}
function one(q) { const l = findAll(q); if (l.length === 1) return l[0]; if (!l.length) throw new Error(`名片夾裡沒有「${q}」。可以說「新增聯絡人 ${q}」。`); throw new Error(`有 ${l.length} 位很像：${l.slice(0, 6).map((p) => `「${titleOf(p)}」${p.company ? `（${p.company}）` : ''}`).join('、')}，說完整一點。`); }
/** 句子裡提到名片夾的誰。名字長的先比，「林小安」不會被當成「小安」 */
function personIn(text) {
  let best = null; const t = text.toLowerCase(); for (const p of people()) for (const n of [titleOf(p), p.nick, short(p)]) { if (!n || n.length < 2) continue; const at = t.indexOf(n.toLowerCase()); if (at >= 0 && n.length > (best?.name.length || 0)) best = { p, name: text.slice(at, at + n.length), at }; } return best;
}
const ref = (p) => (findAll(titleOf(p)).length === 1 ? titleOf(p) : p.id), open = (p) => '#/contacts/' + p.id, re = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ---------- 找人 ----------
const ASKS = /電話|手機|號碼|信箱|e-?mail|地址|住址|住哪|生日|喜歡什麼|喜好|哪(?:間|家)公司|在哪(?:裡)?(?:上班|工作)|\bline\b|\big\b|聯絡方式|怎麼聯絡|上次.{0,6}(?:聯絡|見|聊)|多久沒|下次.{0,4}聊什麼/i;
// 「寫一張生日卡片給小安」「打電話給小安」有一樣的字，但那是要做的事
const TO_DO = /^(?:記得|要|想|得|該|去|再|先|等等|晚點|明天|今天|週末)*(?:寫|買|送|準備|訂|做|畫|挑|選|寄|辦|包|打(?!聽)|撥|回|傳|約|幫|替|陪|帶|還|拿|交|借|辦|慶祝|安排|規劃|錄|拍|烤|印|(?:跟|和)(?=.+(?:拿|要|借|說|講|討論|約)))(?!過|了)/;
export function matchFind(text) {
  const t = clean(text), hit = personIn(t); if (!hit || phones(t).length || emails(t).length || /改成|換成|加上|新增|提醒/.test(t) || TO_DO.test(t)) return null; const rest = t.replace(hit.name, '');
  if (/^(?:你知道|記得|請問|這個|那個)*(?:是|到底是)?(?:誰|哪位|什麼人)(?:啊|呀)?[?？]?$/.test(rest) || (ASKS.test(rest) && (rest.length < 12 || /[?？嗎]$|什麼時候|幾號|多少|哪/.test(rest)))) return { args: { name: ref(hit.p) }, score: 0.94 }; return /^(?:找|查|看)(?:一下)?$/.test(rest.trim()) ? { args: { name: ref(hit.p) }, score: 0.86 } : null;
}
export function find({ name }) {
  const p = one(name), b = birthdayLine(p), last = lastOf(p.id), next = nextOf(p.id), tel = listOf(p.phones).map((x) => showPhone(val(x))), mail = listOf(p.emails).map(val);
  const parts = [tel[0] && `電話 ${tel[0]}`, mail[0], b && `生日${b.main}${b.sub ? `（${b.sub}）` : ''}`, last && `上次${fmtRelDay(last.at)}${last.how}`, next && `下次${fmtRelDay(next)}`, p.next && `想聊「${p.next}」`].filter(Boolean);
  return { message: parts.length ? `${titleOf(p)}：${parts.join('，')}` : `找到「${titleOf(p)}」了，還沒有填聯絡方式。`, ids: [p.id], open: open(p), data: { name: titleOf(p), nick: p.nick, company: p.company, role: p.role, phones: p.phones, emails: p.emails, addresses: p.addresses, socials: p.socials, birthday: b?.main, nextBirthday: b?.sub, likes: p.likes, met: p.met, note: p.note, groups: p.tags, lastContact: last && { date: dateOf(last.at), how: last.how }, nextMeeting: next && dateOf(next), wantToTalk: p.next, gifts: (p.gifts || []).slice(0, 12) } };
}

// ---------- 加人 ----------
/** 「王小明 0912345678 ming@example.com 好好工作室」→ 欄位 */
function loose(rest) {
  const tel = phones(rest)[0], mail = emails(rest)[0]; let s = rest; for (const x of [tel, mail].filter(Boolean).sort((a, b) => b.span[0] - a.span[0])) s = s.slice(0, x.span[0]) + ' ' + s.slice(x.span[1]);
  s = s.replace(/(?:的)?(?:電話|手機|號碼|信箱|e-?mail)(?:是|為)?/gi, ' ').replace(/[，,、：:；;]+/g, ' ').trim(); const co = /(?:公司|在)[是:：\s]*(\S{2,20})/.exec(s); if (co) s = s.replace(co[0], ' '); const name = s.trim().split(/\s{2,}|\s(?=[\u4e00-\u9fff])/)[0]?.replace(/^(?:叫做?|是)\s*/, '').trim();
  return { ...(name && name.length <= 24 && { name }), ...(tel && { phone: tel.number }), ...(mail && { email: mail.value }), ...(co && { company: co[1] }) };
}
export function matchAdd(text) {
  const t = clean(text), m = /^(?:新增|加入?|存|建立|記下?)(?:一?[位個張])?(?:新的?)?(?:聯絡人|朋友|名片|人物|客戶)(?!的?(?:資料|清單|名單|表|管理|系統|分?組|群|問卷|意見|回饋|關係|聚|生日))\s*[:：,，]?\s*(.*)$/.exec(t) || /^(?:把|將)?\s*(.+?)\s*(?:加進|加到|存進|存到|放進|加入)\s*(?:我的)?(?:名片夾|聯絡人|通訊錄)(?:裡)?$/.exec(t); if (m) { const a = loose(m[1]); return a.name ? { args: a, score: 0.94 } : { args: a, score: 0.85, ask: [{ field: 'name', text: '他叫什麼名字？' }] }; }
  const says = /^(?:記一下|記下|存)?\s*([\u4e00-\u9fffA-Za-z ]{2,16}?)的(?:電話|手機|號碼|信箱|e-?mail)(?:是|為|:|：)?\s*\S+/i.exec(t); if (says && !personIn(t)) { const a = loose(t.replace(/^(?:記一下|記下|存)\s*/, '')); if (a.name && (a.phone || a.email)) return { args: a, score: 0.9 }; } return null;
}
/** 收件箱：名片的文字、名片的照片、vCard */
export function inboxCard(item, text) {
  if (/BEGIN:VCARD/i.test(item.content || '')) return { score: 0.97, args: { inbox: item.id }, why: '這是聯絡人的檔案' }; const pic = item.files?.some((f) => /^image\//.test(f.mime || '')), words = pic ? item.ocr || '' : text || ''; if (pic && !words) return /名片|business\s?card/i.test([item.title, ...(item.files || []).map((f) => f.name)].join(' ')) ? { score: 0.8, args: { inbox: item.id }, why: '檔名寫著名片' } : null;
  if (words.length < 12 || words.length > 700 || words.split('\n').filter((l) => l.trim()).length > 16) return null; const p = fromWords(words); if (!p?.title || !(p.phones.length || p.emails.length)) return null; const more = [p.company, p.role, p.addresses.length, p.phones.length && p.emails.length].filter(Boolean).length; return more >= 2 ? { score: 0.92, args: { inbox: item.id }, why: '看起來像名片' } : null;
}
async function draftFrom(a) {
  let d = null, card = null; if (a.inbox) { const it = store.peek(a.inbox), pic = it?.files?.find((f) => /^image\//.test(f.mime || '')); if (!it) throw new Error('找不到收件箱裡的那一筆。'); card = pic?.blobId || pic?.id || null; const words = [it.content, it.ocr].filter(Boolean).join('\n'); d = words ? fromWords(words) : null; if (!d && card) { const b = await blobs.blob(card); if (b) d = (await readCard(b)).person; } } else if (a.text) d = fromWords(a.text);
  const add = (k, v, label) => (v ? { [k]: [{ label, value: v }, ...listOf(d?.[k]).filter((x) => digits(val(x)) !== digits(v) || val(x) !== v)] } : {});
  return { phones: [], emails: [], ...d, ...(a.name && { title: a.name.trim() }), ...(a.company && { company: a.company }), ...(a.role && { role: a.role }), ...(a.note && { note: a.note }), ...(a.birthday && bornOf(a)), ...(a.group && { tags: [a.group] }), ...add('phones', a.phone, '手機'), ...add('emails', a.email, '個人'), ...(card && { cards: [card] }) };
}
const bornOf = (a) => { const m = /^(\d{4}|-)-(\d\d)-(\d\d)$/.exec(a.birthday); if (!m || +m[2] < 1 || +m[2] > 12 || +m[3] < 1 || +m[3] > 31 || (m[1] !== '-' && !isDate(a.birthday))) throw new Error('生日要寫成 2000-05-01，不知道年份就寫 --05-01。'); return { birthday: a.birthday, birthdayLunar: !!a.lunar }; };
export async function add(a) {
  const d = await draftFrom(a); if (!d.title) throw new Error('沒看到名字，告訴我他叫什麼。'); const [row] = compare([d]); if (row.state === 'same') return { message: `「${titleOf(row.had)}」已經在名片夾裡了，資料都一樣。`, ids: [row.had.id], open: open(row.had) };
  const r = await importPeople([row]), p = store.peek(r.ids[0]); return { message: row.had ? `「${titleOf(p)}」本來就有，把新的資料補上去了。` : `把「${titleOf(p)}」存進名片夾了。`, ids: r.ids, open: open(p) };
}

// ---------- 改資料 ----------
const dayIn = (s) => { const m = /(?:(\d{4})\s*[年/.-]\s*)?(\d{1,2})\s*[月/.-]\s*(\d{1,2})/.exec(s); return m && +m[2] <= 12 && +m[3] <= 31 ? `${m[1] || '-'}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : null; };
export function matchUpdate(text, ctx) {
  const t = clean(text), hit = personIn(t); if (!hit || /[?？]$|嗎$|什麼|幾號|哪天/.test(t)) return null;
  // 「小安農曆八月初三生日」「3/5 是小安生日」；「小安媽媽生日」說的不是小安
  const born = ctx?.now && parseBirthday(text, ctx); if (born?.who.replace(/的$/, '') === hit.name) return { args: { name: ref(hit.p), birthday: `${born.year || '-'}-${born.md}`, ...(born.lunar && { lunar: true }) }, score: 0.96 };
  const n = re(hit.name), name = ref(hit.p), when = new RegExp(`^${n}(?:的)?生日(?:是|在|改成|:|：)?\\s*(農曆)?\\s*(.+)$`).exec(t), day = when && dayIn(when[2]); if (day) return { args: { name, birthday: day, ...(when[1] && { lunar: true }) }, score: 0.94 };
  // 「下次跟小安聊天要約哪裡」是在問，「聊天」也不是要聊的事
  const next = !/(?:哪裡|哪兒|哪|什麼時候|幾點|怎麼辦|如何|[嗎呢])$/.test(t) && new RegExp(`^下次(?:跟|和|見到|遇到|碰到|找)?${n}(?:時|的時候)?(?:要|可以|記得)*(?:聊(?!天(?![氣文堂使才空]))|問|說|講|提|拿|還)(.+)$`).exec(t); if (next) return { args: { name, next: t.replace(new RegExp(`^下次(?:跟|和|見到|遇到|碰到|找)?${n}(?:時|的時候)?(?:要|可以|記得)*聊?`), '').trim() }, score: 0.94 };
  const has = /(?:電話|手機|號碼|信箱|e-?mail)/i.test(t) && new RegExp(`^(?:把|將)?${n}`).test(t), tel = has && phones(t)[0], mail = has && emails(t)[0]; if (tel || mail) return { args: { name, ...(tel && { phone: tel.number }), ...(mail && { email: mail.value }) }, score: 0.93 };
  const like = new RegExp(`^${n}(?:很|最|超)?(?:喜歡|愛吃|愛喝|不吃|不喝|對(?=.+過敏))(.{1,30})$`).exec(t); return like ? { args: { name, likes: t.slice(hit.at + hit.name.length).replace(/^(?:很|最|超)?(?:喜歡|(?=愛))/, '').trim() }, score: 0.9 } : null;
}
const plus = (list, v, label, same) => (listOf(list).some((x) => same(val(x), v)) ? null : [...listOf(list), { label, value: v }]);
/** 要改什麼：畫面上的預覽和真的去改都用這一份，兩邊才不會不一樣。rows 是給人看的前後對照 */
function changes(a) {
  const p = one(a.name), patch = {}, did = [], rows = [], show = (v) => (Array.isArray(v) ? v.map((x) => (typeof x === 'string' ? x : val(x))).join('、') : v == null || v === '' ? '' : String(v)) || '（沒有）'; const put = (k, v, say, title) => { patch[k] = v; did.push(say); rows.push({ title, before: show(p[k]), after: show(v) }); };
  if (a.phone) { const l = plus(p.phones, a.phone, p.phones?.length ? '其他' : '手機', (x, y) => phoneKey(x) === phoneKey(y)); if (l) put('phones', l, `電話 ${showPhone(a.phone)}`, '電話'); } if (a.email) { if (!/^\S+@\S+\.\S+$/.test(a.email)) throw new Error(`「${a.email}」不像 Email。`); const l = plus(p.emails, a.email, '個人', (x, y) => x.toLowerCase() === y.toLowerCase()); if (l) put('emails', l, a.email, 'Email'); }
  // 和現在一樣的不算要改：不然會請人確認一件不會變的事，改完還說「記下了」
  const same = (x, y) => String(x ?? '').trim() === String(y ?? '').trim(), paced = (n) => (n > 0 ? `每 ${n} 天` : n === 0 ? '不再提起' : '（沒有）');
  for (const [k, say] of [['company', '公司'], ['role', '職稱'], ['met', '怎麼認識的'], ['next', '下次想聊']]) if (a[k] && !same(a[k], p[k])) put(k, a[k], `${say}「${a[k]}」`, say); if (a.likes && !p.likes?.includes(a.likes)) put('likes', [p.likes, a.likes].filter(Boolean).join('、'), `喜好「${a.likes}」`, '喜好');
  if (a.birthday) { const born = bornOf(a); if (born.birthday !== p.birthday || born.birthdayLunar !== !!p.birthdayLunar) { Object.assign(patch, born); did.push(`生日${birthdayLine(patch)?.main || ''}`); rows.push({ title: '生日', before: birthdayLine(p)?.main || '（沒有）', after: birthdayLine(born)?.main || a.birthday }); } }
  if (Number.isFinite(a.every)) { const n = Math.max(0, Math.round(a.every)); if (n !== (p.every ?? null) && (n || p.every)) { put('every', n, n ? `每 ${n} 天提一次` : '不再提起', '幾天聯絡一次'); Object.assign(rows.at(-1), { before: paced(p.every), after: paced(n) }); } } if (a.group && !p.tags?.includes(a.group)) put('tags', [...(p.tags || []), a.group], `群組「${a.group}」`, '群組');
  return { p, patch, did, rows };
}
export function previewUpdate(a) { const { p, rows } = changes(a); return rows.length ? { text: `「${titleOf(p)}」的名片`, changes: rows } : { none: `「${titleOf(p)}」本來就是這樣，沒有要改的。` }; }
export function update(a) {
  const { p, patch, did } = changes(a);
  if (!did.length) return { message: `「${titleOf(p)}」本來就是這樣，沒有要改的。`, ids: [p.id], open: open(p) }; store.update(p.id, patch, { label: `修改「${titleOf(p)}」` }); return { message: `「${titleOf(p)}」記下了${did.join('、')}。`, ids: [p.id], open: open(p) };
}

// ---------- 記下聯絡過 ----------
const HOWS = [[/視訊|開會/, '視訊'], [/電話/, '電話'], [/訊息|傳訊|聊\s?line/i, '訊息'], [/寄信|寫信/, '寄信'], [/見面|碰面|吃飯|喝咖啡|喝茶|看展|看電影|逛|聊|見了/, '見面']], DAYS = { 今天: 0, 剛剛: 0, 剛才: 0, 昨天: -1, 昨晚: -1, 前天: -2 };
export function matchLog(text) {
  const t = clean(text), hit = personIn(t); if (!hit || /明天|後天|下週|下禮拜|下個|想要|打算|提醒|[?？]$|嗎$|什麼時候|\d\s*(?:元|塊)/.test(t)) return null; const n = re(hit.name), name = ref(hit.p), word = Object.keys(DAYS).find((d) => t.includes(d)), date = word ? addDays(today(), DAYS[word]) : undefined, when = date && date !== today() ? { date } : {};
  const got = new RegExp(`${n}(?:今天|昨天|剛剛)?送(?:給)?(?:了)?我(?:了)?\\s*(.{1,30})$`).exec(t), gave = new RegExp(`^(?:我)?(?:今天|昨天|剛剛)?(?:我)?送(?:了|給)*${n}(?:了)?\\s*(.{1,30})$`).exec(t); if (got || gave) return { args: { name, gift: (got || gave)[1].replace(/^(?:一?[個件本束盒張支瓶包份]|了)/, '').trim(), dir: got ? 'in' : 'out', ...when }, score: 0.92 };
  // 「昨天沒跟小安吃飯」「忘了打給小安」是沒聯絡到；聊了什麼的那一段裡有「不、沒」不算
  if (/沒有?|還沒|不想|不要|不用|不能|不會|不必|沒辦法|忘了|忘記|取消|來不及/.test(t.split(/聊了?|談了?|說了?|討論了?/)[0])) return null;
  const how = HOWS.find(([r]) => r.test(t))?.[1]; if (!how || !new RegExp(`(?:跟|和|與|打給|打電話給|傳訊息給|寫信給|見了?)\\s*${n}`).test(t)) return null; const note = /(?:聊了?|談了?|說了?|討論了?)\s*(.{2,60})$/.exec(t)?.[1]?.replace(/^(?:一下|到|了)/, ''), past = !!word || /[了過]/.test(t) || /^記/.test(t);
  return past ? { args: { name, how, ...(note && note !== '天' && { note }), ...when }, score: /^記|聯絡過/.test(t) ? 0.95 : 0.88 } : null;
}
const logDay = (a) => { const day = a.date && isDate(a.date) ? a.date : today(); if (day > today()) throw new Error('這是以後的日子。要約時間的話，可以說「幫我排」。'); return day; };
export function previewLog(a) { const p = one(a.name), day = logDay(a), when = day === today() ? '今天' : fmtDate(day, { week: false }); return `會在「${titleOf(p)}」的名片加一筆：${a.gift ? `${when}${a.dir === 'in' ? '他送你' : '你送他'}${a.gift}` : `${when}${a.how || '見面'}${a.note ? `，聊了${a.note}` : ''}`}。其他資料不動。`; }
export function log(a) {
  const p = one(a.name), day = logDay(a);
  if (a.gift) { saveGift(p.id, { dir: a.dir === 'in' ? 'in' : 'out', what: a.gift, date: day, price: null, note: a.note || '' }); return { message: a.dir === 'in' ? `記下來了：${titleOf(p)}送你${a.gift}。` : `記下來了：你送${titleOf(p)}${a.gift}。`, ids: [p.id], open: open(p) }; }
  logContact(p.id, { how: a.how || '見面', note: a.note || '', at: day === today() ? nowISO() : atISO(day, '12:00') }); return { message: `記下來了：${day === today() ? '今天' : fmtDate(day, { week: false })}和${titleOf(p)}${a.how || '見面'}${a.note ? `，聊了${a.note}` : ''}。`, ids: [p.id], open: open(p) };
}
