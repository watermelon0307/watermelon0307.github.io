// 給芝芝用的動作：辦一場活動、時間投票與統計
import { store } from '../../core/store.mjs';
import { today, addDays, addMinutes, atISO } from '../../core/time.mjs';
import { parseSchedule } from '../../nl/index.mjs';
import { TYPES, typeOf, createGathering, setTime, titleFor, whenOf, whenText, votesOf, vote, busyIn, formFor, countText, row, myName } from './model.mjs';
import { candidates, makeSlot, rank, slotLabel } from './poll.mjs';
import { takeReplies, pollText } from './share.mjs';
import { linkOf } from '../forms/send.mjs';
import { describe } from './detail.mjs';

const KIND = [['reunion', /同學會|校友|聚首/], ['party', /慶生|生日|派對/], ['trip', /出遊|旅行|露營|爬山|一日遊|踏青|郊遊|出去玩/], ['club', /社團|社課|幹部|迎新|開會/], ['dinner', /聚餐|吃飯|火鍋|烤肉|晚餐|午餐|聚會|喝酒|尾牙|春酒|唱歌/]];
export const kindOf = (text) => KIND.find(([, re]) => re.test(text))?.[0] || 'other', clean = (s) => String(s || '').replace(/[《》「」\s]/g, '').toLowerCase();
export function findEvent(name) { const l = store.all('gathering', { archived: false }).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)), k = clean(name), g = !k ? l[0] : store.peek(name)?.kind === 'gathering' ? store.peek(name) : l.find((x) => clean(titleFor(x)) === k) || l.find((x) => clean(titleFor(x)).includes(k) || k.includes(clean(titleFor(x)))); if (!g) throw new Error(name ? `找不到叫「${name}」的活動。` : '還沒有任何活動，先約一場。'); return g; }
export const matchPlan = (t) => { const s = t.trim(); return /^(?:請|麻煩)?(?:幫我|替我|我想|我要)?\s*(?:揪團?|辦|規劃|安排|約(?=.*(?:聚|吃|玩|唱|慶|露營|爬山|火鍋|烤肉))|籌備)/.test(s) && kindOf(s) !== 'other' && !/會議|待辦|提醒/.test(s) ? { args: { text: s }, score: /揪|辦|籌備|投票/.test(s) ? 0.93 : 0.62 } : null; };
const slotFrom = (o, t) => { if (o && typeof o === 'object') return makeSlot(o.date, o.time ?? null, o.minutes || t.min); const s = String(o), iso = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?/.exec(s); if (iso) return makeSlot(iso[1], iso[2] || null, t.min); const i = parseSchedule(s, { now: new Date() }).items?.[0]; return i?.date ? makeSlot(i.date, i.start || null, i.durationMin && i.durationMin !== 60 ? i.durationMin : t.min) : null; };
export async function plan({ text = '', title, type, place, people, date, time, minutes, options, bring, agenda, desc }) {
  const i = text ? parseSchedule(text, { now: new Date() }).items?.[0] || {} : {}, kind = TYPES.some((t) => t.id === type) ? type : kindOf(text + (title || '')), t = typeOf(kind), poll = /投票|哪天|哪一天|什麼時候|喬時間|約時間/.test(text), names = (people?.length ? people : (i.participants || []).map((p) => p.name)).filter((n) => n && n !== myName());
  let name = (title || String(i.title || '').replace(/^(?:請|幫我|替我|我想|我要)*(?:揪團?|辦理?|規劃|安排|籌備|約)(?:一場|一個|大家)?/, '').replace(names.length ? new RegExp(names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g') : /$^/, '').replace(/^[和跟與、，\s]+/, '').replace(/[，,].*$/, '').replace(/的?(?:時間)?投票$/, '')).trim(); if ([...name].length < 2) name = '';
  const day = date || (!poll && i.date) || null, at = time || i.start || t.at, slots = (options || []).map((o) => slotFrom(o, t)).filter(Boolean);
  const g = store.tx(`新增活動「${name || t.name}」`, () => {
    const g = createGathering({ title: name, type: kind, place: place || i.location || '', desc: desc || '', guests: names, bring: (bring || []).map((b) => row({ title: String(b.title || b), by: null })), agenda: (agenda || []).map((a) => row({ time: a.time || null, title: String(a.title || a) })) }); if (day && !slots.length) setTime(g, { startAt: atISO(day, at), endAt: addMinutes(atISO(day, at), minutes || (i.end && i.durationMin !== 60 ? i.durationMin : t.min)) });
    else { const from = today(), l = slots.length ? slots : candidates({ from, days: 21, which: 'rest', spans: [t.min > 400 ? 'day' : t.at < '13:00' ? 'noon' : 'night'], busy: busyIn(from, addDays(from, 21)) }).filter((s) => !s.clash).slice(0, 4); store.update(g.id, { slots: l }); vote(store.peek(g.id), { name: myName(), me: true }, Object.fromEntries(l.map((s) => [s.id, 'y']))); } return g; });
  const now = store.peek(g.id), w = whenOf(now); return { message: w ? `《${titleFor(now)}》定在 ${whenText(w)}，也放進日曆了` : `《${titleFor(now)}》建好了，挑了 ${now.slots.length} 個你有空的時間可以問大家`, data: describe(now), ids: [g.id], open: `#/events/${g.id}${w ? '' : '/time'}`, undo: true };
}
export const matchPoll = (t) => { const m = /^(?:看|統計|告訴我)?(?:一下)?[《「]?(.{0,20}?)[》」]?(?:的)?(?:時間)?投票(?:結果|狀況|統計)[？?]?$/.exec(t.trim()) || /^[《「]?(.{0,20}?)[》」]?哪(?:天|個時間)最多人(?:可以|有空)[？?]?$/.exec(t.trim()); return m ? { args: { event: m[1] || undefined }, score: 0.9 } : null; };
export async function poll({ event, options, replies }) {
  const g = findEvent(event), t = typeOf(g.type), more = (options || []).map((o) => slotFrom(o, t)).filter(Boolean); if (more.length) store.update(g.id, { slots: [...(g.slots || []), ...more].filter((s, i, l) => l.findIndex((x) => x.startAt === s.startAt) === i) }, { label: '加上可以選的時間' });
  const got = replies ? await takeReplies(g.id, replies) : '', now = store.peek(g.id), w = whenOf(now); if (!now.slots?.length) throw new Error(w ? `《${titleFor(g)}》的時間已經定在 ${whenText(w)}，沒有投票。` : '還沒有可以選的時間，請給幾個日期。');
  const people = votesOf(now), r = rank(now.slots, people); let link = null; if (!w) { const f = await linkOf(formFor(now, 'poll')); link = f.url || null; }
  return { message: `${got ? got + '。' : ''}${people.length > 1 ? `${slotLabel(r[0].slot)} 最多人可以（${r[0].y.length} 人）` : `有 ${now.slots.length} 個時間可以問大家`}`, data: { 結果: r.map((x) => `${slotLabel(x.slot)}：可以 ${x.y.map((p) => p.name).join('、') || '沒有'}；勉強 ${x.m.map((p) => p.name).join('、') || '沒有'}；不行 ${x.n.map((p) => p.name).join('、') || '沒有'}`), 名單: countText(now), 投票連結: link, 群組文字: pollText(now) }, ids: [g.id], open: `#/events/${g.id}/time`, undo: !!(got || more.length) };
}
