// 芝芝可以用的四個工具，和晚上的提醒。畫面自己按的不走這裡。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { today, fmtShort, addDays, at, dateOf } from '../../core/time.mjs';
import { canShareWithAI } from '../../core/registry.mjs';
import { load, allRows, rowOf } from '../files/data.mjs';
import { pagesOn, draftOf, savePage, addPage, appendText, mainBook, mainText, isFull, spill, setMood, validDate, onThisDay, titleOfPage, isBlank } from './data.mjs';
import { factsOf, pasteFacts, isPasted, factLine } from './day.mjs';
import { borrowPhoto, placePhotos } from './photos.mjs';
import { promptList, promptFor } from './prompts.mjs';
import { findPages, around } from './find.mjs';
import { isShut } from './shut.mjs';

const fail = (m) => { throw new Error(m); }, step = () => { const id = store.history()[0]?.id; return () => store.undoStep(id); };
const newDay = (d) => pagesOn(d)[0] || draftOf(d), open = () => { const b = mainBook(); if (b && isShut(b)) fail(`「${b.title}」鎖著，先打開鎖再寫。`); };
const fresh = (a, d) => (a.with_day ? factsOf(d).filter((f) => !isPasted(newDay(d), f)) : []);
/** 會寫進去的每一行。確認卡和真的寫都用這一份 */
export function writeLines(a) { const d = validDate(a.date) || today(); return [a.title, a.text, ...fresh(a, d).map(factLine)].filter(Boolean); }
export function write(a) {
  open(); const d = validDate(a.date) || today(), text = String(a.text || '').trim(), facts = fresh(a, d); if (!text && !facts.length && !a.mood && !a.photo) fail(a.with_day ? '那天沒有行程或做完的事可以帶進來。' : '還沒有說要寫什麼。');
  const saved = store.tx('寫進手帳', () => {
    let page = newDay(d), els = page.elements; const box = text && mainText(page), more = box && isFull(appendText(page, text).find((e) => e.id === box.id) || {});
    if (more) { page = addPage(d); els = page.elements; }                                // 這一頁寫滿了就接到下一頁，不把字縮到看不見
    if (a.title) { const t = els.find((e) => e.role === 'title' && !e.text); els = t ? els.map((e) => (e === t ? { ...e, text: a.title } : e)) : appendText({ ...page, elements: els }, a.title); }
    if (text) els = appendText({ ...page, elements: els }, text); if (facts.length) els = pasteFacts({ ...page, elements: els }, facts);
    const p = savePage(page, { elements: els, ...(a.place && { place: String(a.place).slice(0, 60) }), ...(a.sky && { weather: { ...page.weather, sky: a.sky } }), ...(a.tags?.length && { tags: [...new Set([...(page.tags || []), ...a.tags.map(String)])] }) }, { label: '寫進手帳' });
    const now = a.mood && a.mood !== p.mood && d <= today() ? setMood(p, a.mood) : p, long = text && mainText(now); if (long) spill(now, long.id); return now;                // 一次說了很長：接到下一頁
  });
  return { message: `寫進 ${fmtShort(d)} 的手帳了`, data: { id: saved.id, date: d }, ids: [saved.id], open: '#/journal/' + saved.id, undo: step() };
}
/** 照片可以用照片的編號，或它所在的那個物件的編號；沒說哪一張就用那天拍的 */
async function rowsFor(a, d) {
  await load().catch(() => {}); const all = allRows().filter((r) => r.type === 'image' && !r.owners.some((o) => o.kind === 'health' || store.peek(o.id)?.secret)), ids = [].concat(a.photos || a.photo || []).map(String);
  if (ids.length) return [...new Set(ids.flatMap((id) => { const r = rowOf(id); return r ? [r] : all.filter((x) => x.owners.some((o) => o.id === id)); }))];
  return all.filter((r) => dateOf(r.taken || r.at) === d && !r.owners.some((o) => o.kind === 'journal')).slice(0, 9);
}
export async function addPhoto(a) {
  open(); const d = validDate(a.date) || today(), rows = await rowsFor(a, d); if (!rows.length) fail(a.photo || a.photos ? '找不到這張照片。' : `${fmtShort(d)} 沒有找到照片，先把照片加進檔案或直接在手帳裡選。`);
  const pics = []; for (const r of rows) pics.push(await borrowPhoto(r.id)); const page = newDay(d); let els = placePhotos(page, pics); if (a.caption && pics.length === 1) els = els.map((e) => (e.blob === pics[0].blob ? { ...e, cap: String(a.caption).slice(0, 60) } : e));
  const saved = savePage(page, { elements: els }, { label: '把照片放進手帳' }); return { message: `放了 ${pics.length} 張照片到 ${fmtShort(d)}`, ids: [saved.id], open: '#/journal/' + saved.id, undo: step() };
}
export function ask(a) { const d = validDate(a.date) || today(), list = promptList(d).slice(0, 5); return { message: list[0], data: { date: d, prompts: list }, open: '#/journal/' + d }; }
export function find(a) {
  const d = validDate(a.date) || today(), list = (a.on_this_day ? onThisDay(d).filter((p) => !isBlank(p)) : findPages({ q: a.query || '', mood: a.mood || null, tag: a.tag || '', from: validDate(a.from) || '', to: validDate(a.to) || '' })).filter(canShareWithAI), n = Math.min(30, a.limit || 12);
  const data = list.slice(0, n).map((p) => ({ id: p.id, date: p.date, title: titleOfPage(p), text: around(p, a.query || '', 160), mood: p.mood || undefined, place: p.place || undefined, tags: p.tags?.length ? p.tags : undefined }));
  return { message: data.length ? `找到 ${list.length} 頁` : a.on_this_day ? '往年的今天還沒有寫過' : '沒有找到', data, ids: data.map((x) => x.id), open: data.length === 1 ? '#/journal/' + data[0].id : '#/journal/look' };
}

// ---------- 直接打一句話 ----------
export function matchWrite(text) {
  const t = text.trim(), m = /^(?:請|幫我)*(?:寫|記)(?:進|到|在|一下)?(?:今天的?)?(?:日記|手帳)(?:裡|本)?(?:[：:，,\s]+|寫)?(.+)$/s.exec(t) || /^(?:今天的?)?(?:日記|手帳)[：:]\s*(.+)$/s.exec(t); if (m && m[1].trim().length > 1) return { args: { text: m[1].trim() }, score: 0.93 };
  if (/(今天|完成的?|做完的).{0,8}(事|行程|事件|待辦).{0,6}(加|放|寫|帶)(進|入|到).{0,3}(日記|手帳)/.test(t)) return { args: { with_day: true }, score: 0.94 }; return null;
}
export const matchPhoto = (text) => (/^(?:請|幫我)*把?(?:今天的?)?(?:照片|相片)(?:放|加|貼)(?:進|到|在)(?:今天的?)?(?:日記|手帳)/.test(text.trim()) ? { args: {}, score: 0.94 } : null);
export const matchAsk = (text) => (/(?:日記|手帳).{0,6}(?:要|可以|該|能)?寫(?:什麼|些什麼)|^(?:給我|來)一?個?(?:日記|手帳)(?:的)?(?:題目|問題)/.test(text.trim()) ? { args: {}, score: 0.9 } : null);
export function matchFind(text) { const t = text.trim(); if (/(?:去年|前年|往年|以前|.{1,2}年前)的?今天/.test(t) && !/(?:行程|待辦|日程)/.test(t)) return { args: { on_this_day: true }, score: 0.92 }; const m = /^(?:請|幫我)*(?:找|查|翻)(?:一下)?(?:以前的?|我的?)?(?:日記|手帳|回憶)(?:裡|中|本)?(?:有沒有|關於|提到|寫到|寫過)?(?:的)?\s*(.+?)(?:的)?$/.exec(t); return m && m[1].length < 30 ? { args: { query: m[1] }, score: 0.9 } : null; }

/** 晚上問一句。預設關著，當天寫過就不出聲 */
export function reminders({ from, to }) {
  const r = settings.peek('journal.remind', { on: false, at: '21:30' }); if (!r.on) return []; const out = [];
  for (let d = today(); +at(d, r.at) <= to; d = addDays(d, 1)) if (+at(d, r.at) >= from && !pagesOn(d).some((p) => !isBlank(p))) out.push({ key: 'journal-' + d, at: +at(d, r.at), title: '今天的手帳', body: promptFor(d), icon: 'notebook', open: '#/journal' }); return out;
}
