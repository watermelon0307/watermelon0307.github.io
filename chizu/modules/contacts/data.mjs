// 聯絡人的資料：電話格式、群組、上次聯絡、生日、匯入匯出。
import { computed } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { blobs } from '../../core/blobs.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, addDays, diffDays, dateOf, fmtDate, nowISO } from '../../core/time.mjs';
import { toLunar, LUNAR_DAYS, LUNAR_MONTHS } from '../../cal/index.mjs';
import { shortId } from '../../core/id.mjs';
import { birthdaysIn } from '../calendar/layers.mjs';
import { mergePlan } from '../objects/merge.mjs';
import { toVCard } from './vcard.mjs';

export const val = (x) => (typeof x === 'string' ? x : x?.value || x?.number || x?.email || ''), listOf = (l) => (Array.isArray(l) ? l : l ? [l] : []).filter((x) => val(x));
export const people = () => store.all('person').filter((p) => !p.me), mine = () => store.all('person').find((p) => p.me) || null;
export const digits = (v) => String(v || '').replace(/[^\d+]/g, ''), phoneKey = (v) => digits(v).replace(/^\+?886/, '0').replace(/\D/g, '').slice(-9), telUrl = (v) => 'tel:' + String(v).replace(/[^\d+*#,;]/g, ''), smsUrl = (v) => 'sms:' + digits(v);
/** 照台灣的習慣分段好讀；已經有分段的照原樣 */
export function showPhone(v) { const s = String(v || '').trim(); if (/[\s-]/.test(s)) return s; const m = /^(\+886|0)(9\d{2})(\d{3})(\d{3})$/.exec(s); if (m) return m[1] === '0' ? `0${m[2]} ${m[3]} ${m[4]}` : `+886 ${m[2]} ${m[3]} ${m[4]}`; const l = /^(0[2-8])(\d{3,4})(\d{4})$/.exec(s); return l ? `${l[1]} ${l[2]} ${l[3]}` : s; }
export const lineOf = (p) => [p.role, p.company].filter(Boolean).join('・') || p.nick || showPhone(val(listOf(p.phones)[0])) || val(listOf(p.emails)[0]) || '';
export const groupsOf = (list) => { const n = new Map(); for (const p of list) for (const t of p.tags || []) n.set(t, (n.get(t) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hant')); };

// ---------- 照注音分段 ----------
const BPMF = [...'ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙㄧㄨㄩㄚㄛㄜㄝㄞㄟㄠㄡㄢㄣㄤㄥㄦ'];
// 瀏覽器的排序資料裡每一段前面都有一個看不見的分界字，拿它來比就知道一個字落在哪一段；沒有注音排序的瀏覽器改用筆畫
const sorter = (() => { const make = (co, marks) => { const c = new Intl.Collator(`zh-Hant-TW-u-co-${co}`, { numeric: true }), of = (ch) => { let last = null; for (const [mark, name] of marks) { if (c.compare('\ufdd0' + mark, ch) > 0) break; last = name; } return last; }; return { c, of }; }; try { const z = make('zhuyin', BPMF.map((b) => [b, b])); if (z.of('八') === 'ㄅ' && z.of('小') === 'ㄒ' && z.of('安') === 'ㄢ') return z; } catch { /* 沒有注音排序 */ } try { const s = make('stroke', Array.from({ length: 40 }, (_, i) => [String.fromCharCode(0x2801 + i), `${i + 1} 畫`])); if (s.of('一') === '1 畫' && s.of('小') === '3 畫') return s; } catch { /* 都沒有 */ } return { c: new Intl.Collator('zh-Hant-TW', { numeric: true }), of: () => null }; })();
export const sectionOf = (name) => { const ch = [...String(name || '').trim()][0] || '#'; if (/[a-z]/i.test(ch)) return ch.toUpperCase(); return /[\u3400-\u9fff]/.test(ch) ? sorter.of(ch) || '中文' : '#'; };
export function sections(list) { const by = new Map(); for (const p of [...list].sort((a, b) => sorter.c.compare(titleOf(a), titleOf(b)))) { const k = sectionOf(titleOf(p)); (by.get(k) || by.set(k, []).get(k)).push(p); } return [...by].map(([key, items]) => ({ key, items })).sort((a, b) => (/^[A-Z#]/.test(a.key) ? 1 : 0) - (/^[A-Z#]/.test(b.key) ? 1 : 0)); }

// ---------- 上次聯絡、好久沒聯絡 ----------
const lastSeen = computed(() => {
  const now = nowISO(), names = new Map(), last = new Map(), next = new Map(), count = new Map(), all = people(); for (const p of all) for (const n of [p.title, p.nick]) if (n) names.set(n.replace(/\s/g, ''), p.id);
  const mark = (id, at, how) => { if (!id || !at) return; if (at <= now) { count.set(id, (count.get(id) || 0) + 1); if (!last.has(id) || last.get(id).at < at) last.set(id, { at, how }); } else if (!next.has(id) || next.get(id) > at) next.set(id, at); };
  for (const e of [...store.all('event'), ...store.all('gathering')]) if (!e.recurrence) for (const w of e.participants || e.guests || []) mark(w.personId || names.get(String(w.name || '').replace(/\s/g, '')), e.startAt, titleOf(e));
  for (const p of all) for (const l of p.log || []) mark(p.id, l.at, l.how); const byMail = new Map(all.flatMap((p) => listOf(p.emails).map((e) => [val(e).toLowerCase(), p.id]))); for (const m of store.all('mail')) { const x = m.msgs?.[m.msgs.length - 1]; if (x && !m.bulk) mark(byMail.get(x.mine ? x.to?.[0]?.email : x.from?.email), x.at, '信件'); }
  return { last, next, count };
});
export const lastOf = (id) => lastSeen.value.last.get(id) || null, nextOf = (id) => lastSeen.value.next.get(id) || null;
export const EVERY = [[0, '不提醒'], [7, '每週'], [14, '兩週'], [30, '每個月'], [90, '每一季'], [180, '半年']];
/** 可以問候一下的人：自己設過多久聯絡一次的，或以前常往來、最近三個月都沒有的。快要見面的不列 */
export function neglected(now = today()) {
  if (!settings.get('contacts.nudge', true)) return []; const { last, next, count } = lastSeen.value;
  return people().map((p) => { if (p.quiet || (p.nudgeAfter && p.nudgeAfter > now)) return null; const l = last.get(p.id), since = l ? dateOf(l.at) : dateOf(p.createdAt), days = diffDays(since, now), limit = p.every || (count.get(p.id) >= 2 ? 90 : 0), soon = next.get(p.id); if (!limit || days < limit || (soon && diffDays(now, dateOf(soon)) <= 14)) return null; return { p, days, limit, rate: days / limit }; }).filter(Boolean).sort((a, b) => b.rate - a.rate);
}
export const later = (id, days = 14) => store.update(id, { nudgeAfter: addDays(today(), days) }, { label: '晚點再提' });
export function logContact(id, { how = '見面', note = '', at = nowISO(), next } = {}) { const p = store.peek(id); if (!p) throw new Error('找不到這個人'); return store.update(id, { log: [{ id: shortId(8), at, how, note: note.trim() }, ...(p.log || [])].sort((a, b) => (a.at < b.at ? 1 : -1)), nudgeAfter: null, ...(next !== undefined ? { next } : {}) }, { label: `記下和「${titleOf(p)}」聯絡過` }); }
export function saveGift(id, g) { const p = store.peek(id), rest = (p.gifts || []).filter((x) => x.id !== g.id); return store.update(id, { gifts: [...rest, { ...g, id: g.id || shortId(8) }].sort((a, b) => ((a.date || '') < (b.date || '') ? 1 : -1)) }, { label: '禮物紀錄' }); }

// ---------- 生日 ----------
export function nextBirthday(p, from = today()) { const y = +from.slice(0, 4); for (const k of [y, y + 1, y + 2]) { let b = null; try { b = birthdaysIn(p, k).find((x) => x.date >= from); } catch { return null; } if (b) return { ...b, days: diffDays(from, b.date) }; } return null; }
/** 生日讀起來的樣子：國曆寫年月日，農曆另外寫出這次是哪一天 */
export function birthdayLine(p) {
  const m = /^(?:(\d{4})|-)-(\d\d)-(\d\d)$/.exec(p.birthday || ''); if (!m) return null; const b = nextBirthday(p), born = +m[1] > 1 ? m[1] : '', count = b && (b.days === 0 ? '就是今天' : b.days <= 60 ? `還有 ${b.days} 天` : ''), turn = b?.age > 0 && (b.days === 0 ? `${b.age} 歲` : `下次 ${b.age} 歲`);
  if (!p.birthdayLunar) return { main: `${born ? born + ' 年 ' : ''}${+m[2]} 月 ${+m[3]} 日`, sub: [count, turn].filter(Boolean).join('・') };
  const l = born ? toLunar(p.birthday) : { month: +m[2], day: +m[3] }; return { main: l ? `農曆 ${LUNAR_MONTHS[l.month - 1]}${LUNAR_DAYS[l.day - 1]}${born ? `（${l.year || born} 年）` : ''}` : p.birthday, sub: [b && `這次是 ${fmtDate(b.date, { week: false })}`, count, turn].filter(Boolean).join('・') };
}
export const upcomingBirthdays = (within = 30, from = today()) => people().map((p) => ({ p, b: p.birthday ? nextBirthday(p, from) : null })).filter((x) => x.b && x.b.days <= within).sort((a, b) => a.b.days - b.b.days);
export function birthdayReminders({ from, to }) {
  const lead = settings.peek('contacts.bday', 1); if (lead < 0) return []; const out = [], add = (p, b, before) => { const [y, m, d] = addDays(b.date, -before).split('-').map(Number), at = new Date(y, m - 1, d, 9, 0).getTime(); if (at >= from && at <= to) out.push({ key: `bday-${p.id}-${b.date}-${before}`, at, title: before ? `${before === 1 ? '明天' : `${before} 天後`}是${titleOf(p)}的生日` : `今天是${titleOf(p)}的生日`, body: [b.age > 0 && `${b.age} 歲`, p.likes && `喜歡${p.likes}`].filter(Boolean).join('・'), icon: 'cake', open: '#/contacts/' + p.id }); };
  const day = dateOf(new Date(from).toISOString()); for (const { p, b } of upcomingBirthdays(lead + 4, day)) { add(p, b, 0); if (lead) add(p, b, lead); } return out;
}

// ---------- 從名片來的 ----------
/** 名片上讀到的字（text/ 的 parseCard）→ 聯絡人的欄位 */
export function fromCard(c) {
  const phones = [...new Set([...(c.phones || []), c.phone].filter(Boolean))].map((value) => ({ label: /^(?:\+?886|0)\s?-?9/.test(value.replace(/[()\s-]/g, '')) ? '手機' : '公司', value })); if (c.fax) phones.push({ label: '傳真', value: c.fax });
  return { title: c.name || c.englishName || '', ...(c.name && c.englishName && { nick: c.englishName }), company: c.company || '', role: c.title || '', phones, emails: c.email ? [{ label: '公司', value: c.email }] : [], addresses: c.address ? [{ label: '公司', value: c.address }] : [], socials: c.url ? [{ label: '網站', value: c.url }] : [] };
}

// ---------- 匯入匯出 ----------
const fromB64 = (s, type) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Blob([u], { type }); };
/** 和已經有的人比對：{ draft, had, state:'new'|'more'|'same' } */
export function compare(drafts) {
  const all = store.all('person', { archived: true }), by = new Map(); for (const p of all) for (const k of [...listOf(p.phones).map((x) => 't' + phoneKey(val(x))), ...listOf(p.emails).map((x) => 'm' + val(x).toLowerCase()), p.uid && 'u' + p.uid, 'u' + p.id, 'n' + titleOf(p).replace(/\s/g, '').toLowerCase()].filter(Boolean)) if (k.length > 2 && !by.has(k)) by.set(k, p);
  return drafts.map((d) => { const keys = [d.uid && 'u' + d.uid, ...listOf(d.phones).map((x) => 't' + phoneKey(val(x))), ...listOf(d.emails).map((x) => 'm' + val(x).toLowerCase()), 'n' + d.title.replace(/\s/g, '').toLowerCase()], had = keys.map((k) => k && k.length > 2 && by.get(k)).find(Boolean) || null; return { draft: d, had, state: !had ? 'new' : Object.keys(mergePlan(had, tidy(d)).patch).length || (d.photo && !had.avatar) ? 'more' : 'same' }; });
}
const tidy = ({ photo, photoUrl, ...d }) => Object.fromEntries(Object.entries(d).filter(([, v]) => v !== '' && v != null && !(Array.isArray(v) && !v.length)));
export async function importPeople(rows, { group } = {}) {
  const pics = new Map(); for (const r of rows) if (r.draft.photo?.data) { try { pics.set(r, await blobs.put(fromB64(r.draft.photo.data, r.draft.photo.mime), { name: `${r.draft.title}.jpg` })); } catch { /* 照片壞掉就只留資料 */ } }
  let made = 0, filled = 0; const ids = []; store.tx(`匯入 ${rows.length} 位聯絡人`, () => { for (const r of rows) { const d = tidy(r.draft), tags = group ? [...new Set([...(d.tags || []), group])] : d.tags, avatar = pics.get(r); if (r.had) { const now = store.peek(r.had.id), { patch } = mergePlan(now, { ...d, ...(tags && { tags }) }); store.update(r.had.id, { ...patch, ...(avatar && !now.avatar && { avatar }) }); ids.push(r.had.id); filled++; } else { ids.push(store.create('person', { ...d, ...(tags && { tags }), ...(avatar && { avatar }) }).id); made++; } } });
  return { made, filled, ids };
}
async function photo64(id) { const b = id && await blobs.blob(id); if (!b) return null; try { const bmp = await createImageBitmap(b), k = Math.min(1, 360 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); return { mime: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.82).split(',')[1] }; } catch { return null; } }
export async function vcfOf(list) { const out = []; for (const p of list) out.push(toVCard(p, { photo: p.avatar ? await photo64(p.avatar) : null })); return out.join(''); }
