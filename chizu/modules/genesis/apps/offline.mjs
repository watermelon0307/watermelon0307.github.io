// 沒有模型時的專屬助手：聽得懂加、找，還有各種問法（幾筆、平均、加起來、最高的三部）。做的事和有模型時走同一套工具，權限也一樣。
import { warmFind } from '../../../core/find.mjs';
import { understood } from '../../../ai/hant.mjs';
import { appTables } from '../../../genesis/install.mjs';
import { addRecords, queryApp } from './act.mjs';
import { pickTable, readAsk } from './ask.mjs';

const POLITE = '(?:請|幫我|幫忙|再)*', ADD = new RegExp(`^${POLITE}(?:新增|加入|加上|加|記下來?|記錄|記|登記)(?:了|一下)?\\s*(?:(?:一|兩|幾)?(?:筆|部|本|個|則|項|條|張|篇))?(?:新的)?[:：\\s]*`), CHANGE = new RegExp(`^${POLITE}(?:刪掉?|刪除|移除|改成|把)`);
const FIND = new RegExp(`^${POLITE}(?:找找看?|找一下|找|搜尋|查一下|查|列出|看看?)\\s*`), ASKING = /幾|多少|哪|誰|平均|總共|一共|加起來|總和|合計|最[高低多少大小貴新舊近早晚長短久好差]|前\s*[\d一二兩三四五六七八九十]+\s*[名筆部本個]|有什麼|列出|有嗎|有沒有|給我看|叫什麼|[?？]$/;

export async function answer(app, said) {
  await warmFind(); const u = await understood(said), ctx = { session: { appId: app.id }, source: 'user' }, tables = appTables(app).filter((t) => !t.missing), s = u.text.trim().replace(/[。!！]$/, ''), t = pickTable(tables, s); if (!t) return { text: '這個應用沒有存資料，沒有東西可以查。' }; const base = { app: app.id, table: t.id }, run = (a) => { const r = queryApp({ ...base, ...a }, ctx); return { text: r.message, ids: r.ids, total: r.data.total }; };
  if (CHANGE.test(s)) return { text: '沒有接上模型時，我不會改或刪已經有的資料。點那一筆進去就能改。' };
  if (ADD.test(s) && !/[?？]$|幾|多少/.test(s)) { const text = said.trim().replace(/[。!！]$/, '').slice(ADD.exec(s)[0].length); if (!text.trim()) return { text: `要加什麼？可以說「加 名稱${t.source.fields.filter((x) => !x.main).slice(0, 1).map((x) => `，${x.name} …`).join('')}」。` }; const done = await addRecords({ ...base, text }, ctx); return { text: done.message, ids: done.ids }; }
  const word = s.replace(FIND, '').replace(/(?:在哪裡?|是什麼|呢|的)?[?？]?$/, '').trim(), look = FIND.test(s) || /在哪/.test(s);
  if (!look && ASKING.test(s)) return run({ ask: s });
  if (word && word.length < 30) { const r = run({ search: word, limit: 10 }); if (r.total) return r; }
  const q = readAsk(t, s); if (q.said.length && !q.lost.length) return run({ ask: s }); if (look && word) return { text: `沒有找到「${word}」。` };
  return { text: '還沒接上模型，我只聽得懂簡單的說法：「加 名稱，評分 5」「找 名稱」「還沒看完的有幾筆」「評分最高的三筆」。', help: true };
}
