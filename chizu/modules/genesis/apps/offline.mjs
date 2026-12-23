// 沒有模型時的專屬助手：聽得懂「加、找、幾筆、平均、加起來」。做的事和有模型時走同一套工具，權限也一樣。
import { foldText } from '../../../core/find.mjs';
import { appTables } from '../../../genesis/install.mjs';
import { addRecord, queryApp } from './act.mjs';

const ADD = /^(?:請|幫我|幫忙|再)*(?:新增|加入|加上|加|記下來?|記錄|記|登記)(?:了|一下)?\s*(?:(?:一|兩|幾)?(?:筆|部|本|個|則|項|條|張|篇))?(?:新的)?[:：\s]*/, ASK = /(?:有哪些|是哪些|有什麼|列出來?|給我看|有嗎|有沒有)[?？]?$/;
const inText = (t, word) => word && t.includes(foldText(word));
const pickTable = (app, said) => { const l = appTables(app).filter((t) => !t.missing), t = foldText(said); return l.find((x) => inText(t, x.name)) || l.find((x) => !x.kind) || l[0]; };
/** 話裡提到的選項：「觀看中」→ { 狀態: '觀看中' } */
function whereIn(t, said) { const w = {}, s = foldText(said); for (const f of t.source.fields) for (const o of f.options || []) if (!w[f.name] && inText(s, o.name)) w[f.name] = o.name; return w; }
/** 「星空故事，評分 5，觀看中」→ 一筆資料。第一段是名稱，後面照欄位名稱或選項放 */
export function readRecord(t, text) {
  const out = {}, main = t.source.fields.find((f) => f.main), fields = t.source.fields.filter((f) => !f.main); let title = '';
  for (const part of text.split(/[，,、；;\n]+/).map((x) => x.trim()).filter(Boolean)) {
    const f = [...fields].sort((a, b) => b.name.length - a.name.length).find((x) => foldText(part).startsWith(foldText(x.name))), v = f && part.slice(f.name.length).replace(/^\s*(?:是|為|[:：=])?\s*/, '').trim();
    if (f && v) { out[f.name] = v; continue; } const o = fields.flatMap((x) => (x.options || []).map((y) => [x, y])).find(([, y]) => foldText(y.name) === foldText(part)); if (o) out[o[0].name] = o[1].name; else if (!title) title = part;
  }
  return title ? { [main?.name || '名稱']: title, ...out } : null;
}
export async function answer(app, said) {
  const ctx = { session: { appId: app.id }, source: 'user' }, t = pickTable(app, said), s = said.trim().replace(/[。!！]$/, ''); if (!t) return { text: '這個應用沒有存資料，沒有東西可以查。' }; const base = { app: app.id, table: t.id }, where = whereIn(t, s), some = Object.keys(where).length ? where : undefined, f = t.source.fields.find((x) => ['number', 'currency', 'percent', 'progress', 'rating', 'vote', 'duration'].includes(x.type) && inText(foldText(s), x.name));
  if (/^(?:請|幫我)?(?:刪掉?|刪除|移除|改成|把)/.test(s)) return { text: '沒有接上模型時，我不會改或刪已經有的資料。點那一筆進去就能改。' };
  if (/平均/.test(s)) { const x = f || t.source.fields.find((y) => ['rating', 'number'].includes(y.type)); return x ? { text: queryApp({ ...base, where: some, calc: 'avg', field: x.name }, ctx).message } : { text: `「${t.name}」沒有可以算平均的數字。` }; }
  if (/加起來|總和|合計|總額|花了多少|多少錢/.test(s)) { const x = f || t.source.fields.find((y) => ['currency', 'number', 'duration'].includes(y.type)); return x ? { text: queryApp({ ...base, where: some, calc: 'sum', field: x.name }, ctx).message } : { text: `「${t.name}」沒有可以加起來的數字。` }; }
  if (/(?:幾|多少)(?:筆|部|本|個|則|項|條|張|次|篇)|總共|一共/.test(s)) return { text: queryApp({ ...base, where: some, calc: 'count' }, ctx).message };
  if (ADD.test(s)) { const r = readRecord(t, s.replace(ADD, '')); if (!r) return { text: `要加什麼？可以說「加 名稱${t.source.fields.filter((x) => !x.main).slice(0, 1).map((x) => `，${x.name} …`).join('')}」。` }; const done = addRecord({ ...base, records: [r] }, ctx); return { text: done.message, ids: done.ids }; }
  const word = s.replace(/^(?:請|幫我|幫忙)*(?:找找看?|找一下|找|搜尋|查一下|查|列出|看看?)\s*/, '').replace(ASK, '').replace(/(?:在哪裡?|是什麼|呢|的)[?？]?$/, '').trim();
  if (some && (ASK.test(s) || !word)) { const r = queryApp({ ...base, where: some, limit: 10 }, ctx); return { text: r.message, ids: r.ids }; }
  if (word && word.length < 30) { const r = queryApp({ ...base, search: word, limit: 10 }, ctx); if (r.data.total) return { text: r.message, ids: r.ids }; if (/^(?:請|幫我)?(?:找|搜尋|查)|在哪|有沒有/.test(s)) return { text: `沒有找到「${word}」。` }; }
  return { text: '還沒接上模型，我只聽得懂簡單的說法：「加 名稱，評分 5」「找 名稱」「一共有幾筆」「平均評分」。', help: true };
}
