// 收納盒的工具：東西在哪、收好、借出、還了、保固。
import { go } from '../../core/router.mjs';
import { addDays, addMonths, isDate, today } from '../../core/time.mjs';
import { store } from '../../core/store.mjs';
import { daysTo, leftText, shortDate } from '../home/life/kit.mjs';
import { covered, ensurePlace, findPlace, findThings, giveBack, lend, lent, moveThings, oneThing, pathText, placeIcon, places, putText, qtyText, things, thingsIn } from './data.mjs';
import { readThings } from './words.mjs';

const names = (l, n = 6) => l.slice(0, n).join('、') + (l.length > n ? ` 等 ${l.length} 樣` : ''), whereOf = (t) => (t.lentTo ? `${t.lentWay === 'in' ? `是跟${t.lentTo}借的` : `借給${t.lentTo}了`}${t.lentDue ? `，說好 ${shortDate(t.lentDue)} 還` : ''}` : t.where ? `在${t.where}` : '還沒寫放在哪');
const plain = (t) => ({ name: t.title, where: t.where || '', qty: t.qty || 1, lent_to: t.lentTo || null, warranty_until: t.until || null, note: t.note || '' });
const need = (name) => { const t = oneThing(name); if (!t) throw new Error(`沒有記過「${name}」。`); return t; };

export function whereIs({ name }) {
  const list = findThings(name).slice(0, 8);
  if (list.length) return { message: list.slice(0, 5).map((t) => `「${t.title}」${whereOf(t)}${qtyText(t) ? `，有 ${qtyText(t)}` : ''}`).join('；') + '。', data: list.map(plain), ids: list.map((t) => t.id), open: '#/things/' + list[0].id };
  const p = findPlace(name); if (p) { const l = thingsIn(p.id, true); return { message: `${pathText(p.id)}裡有${l.length ? names(l.map((t) => t.title), 10) : '…是空的'}。`, data: l.map(plain), ids: [p.id], open: '#/things/at/' + p.id }; }
  return { message: `沒有記過「${name}」放在哪。找到之後跟我說「${name}放在哪裡哪裡」，下次就找得到。`, data: [] };
}
export function put({ what, where }) {
  const p = ensurePlace(where), list = readThings(what), old = list.length === 1 && oneThing(list[0].name);
  if (old && old.title === list[0].name) { moveThings([old.id], p.id); return { message: `「${old.title}」放在${pathText(p.id)}了。`, ids: [old.id], open: '#/things/' + old.id, undo: true }; }
  const rows = putText(what, p.id); return { message: `${names(rows.map((r) => r.title))}放在${pathText(p.id)}了。`, ids: rows.map((r) => r.id), open: '#/things/at/' + p.id, undo: true };
}
export function lendOut({ name, who, due, borrowed }) {
  const t = oneThing(name) || things.add({ title: name, qty: 1, unit: '' }), x = lend(t.id, { who, due: isDate(due) ? due : null, way: borrowed ? 'in' : 'out' });
  return { message: `${borrowed ? `跟${who}借了「${x.title}」` : `「${x.title}」借給${who}了`}${x.lentDue ? `，說好 ${shortDate(x.lentDue)} 還，到時候提醒你` : ''}。`, ids: [x.id], open: '#/things/lent', undo: true };
}
export function returned({ name }) { const t = lent().find((x) => x.title === name) || lent().find((x) => x.title.includes(name) || name.includes(x.title)); if (!t) throw new Error(`「${name}」現在沒有借出去。`); giveBack(t.id); return { message: `「${t.title}」還了，借還紀錄也記好了。`, ids: [t.id], open: '#/things/' + t.id, undo: true }; }
export function lentList() { const l = lent(); return { message: l.length ? l.map((t) => `「${t.title}」${whereOf(t)}`).join('；') + '。' : '現在沒有借出去或借來的東西。', data: l.map((t) => ({ ...plain(t), borrowed: t.lentWay === 'in', due: t.lentDue || null })), ids: l.map((t) => t.id), open: '#/things/lent' }; }
/** 名稱一樣的，或只有一樣東西以這個名稱結尾（「冷氣」＝「客廳冷氣」），就是更新它；不然記新的一樣 */
const sameThing = (name) => { const old = oneThing(name); if (old?.title === name) return old; const l = things.all().filter((t) => name.length > 1 && t.title.endsWith(name)); return l.length === 1 ? l[0] : null; };
export function addWarranty({ name, until, bought, months, price, shop }) {
  const from = isDate(bought) ? bought : null, end = isDate(until) ? until : months > 0 && months <= 360 ? addMonths(from || today(), months) : null; if (!end) throw new Error('保固到什麼時候？給日期，或說保固幾年。');
  const old = sameThing(name), d = { until: end, ...(from && { bought: from }), ...(price && { price }), ...(shop && { shop }) }, x = old ? things.save(old.id, d, { label: `「${old.title}」的保固` }) : things.add({ title: name, qty: 1, ...d });
  return { message: `「${x.title}」保固到 ${shortDate(end)}，${end < today() ? '已經過了' : '到期前 30 天和 7 天會提醒你'}。`, ids: [x.id], open: '#/things/' + x.id, undo: true };
}
/** 「電腦壞了」：記過保固、設備、收據的就帶過去；都沒有才問要怎麼做，不自己決定 */
export async function broke({ name, said }, ctx) {
  const [{ oneGear }, { runTool }, { go }] = await Promise.all([import('../home/data.mjs'), import('../../core/registry.mjs'), import('../../core/router.mjs')]), t = oneThing(name), g = oneGear(name), low = name.toLowerCase(), r = store.all('receipt').find((x) => x.warrantyUntil && (x.items || []).some((i) => String(i.name || i.title || '').toLowerCase().includes(low)));
  const until = (d) => (d ? `保固${d >= today() ? `到 ${shortDate(d)}，${leftText(daysTo(d), { left: '還有' })}` : `${shortDate(d)} 就過了`}` : '沒有記保固'), show = (open, message, id) => { if (ctx?.said) go(open); return { message, ids: [id], open }; };
  if (t?.until) return show('#/things/' + t.id, `「${t.title}」${until(t.until)}。`, t.id);
  if (g) return show('#/home/gear/' + g.id, `「${g.title}」${g.bought ? `${shortDate(g.bought)} 買的` : '有記在家裡的設備'}${g.phone || g.service ? `，維修找${[g.service, g.phone].filter(Boolean).join(' ')}` : ''}。修好之後說「${g.title}修好了」就會記下來。`, g.id);
  if (r) return show('#/receipts/' + r.id, `這張收據上有「${name}」，${until(r.warrantyUntil)}。`, r.id);
  const fix = `加一件「修${name}」`, none = `沒有記過「${name}」的保固或維修電話。`, v = await ctx?.ask?.(`${none}要怎麼做？`, [fix, '先記下來', '不用']), pick = v?.label ?? v;
  if (pick === fix) return runTool('create_task', { title: `修${name}`, parsed: true }, ctx); if (pick === '先記下來') return runTool('add_inbox', { text: said || `${name}壞了` }, ctx); return { message: v == null ? `${none}說「${name}保固到 2028/3/5」就會記下來。` : '好。' };
}
export function warranty({ name } = {}) {
  if (name && !oneThing(name)) return { message: `收納盒裡沒有記「${name}」的保固。說「${name}保固到 2028/3/5」就會記下來，到期前也會提醒。`, open: '#/things/warranty' };
  if (name) { const t = need(name); return { message: t.until ? `「${t.title}」的保固${leftText(daysTo(t.until), { done: '已經過了', left: '還有' })}（${shortDate(t.until)}）。` : `「${t.title}」沒有記保固。`, data: [plain(t)], ids: [t.id], open: '#/things/' + t.id }; }
  const l = covered().filter((t) => t.until >= today()); return { message: l.length ? `還在保固的有 ${l.length} 樣。最快到期：${l.slice(0, 4).map((t) => `${t.title}（${leftText(daysTo(t.until))}）`).join('、')}。` : '沒有還在保固的東西。', data: l.map(plain), ids: l.map((t) => t.id), open: '#/things/warranty' };
}

/** 保固到期前 30 天與 7 天；借的東西在說好的那天 */
export function reminders({ from, to }, { on, at }) {
  if (!on) return []; const out = [], put1 = (key, day, x) => { const t = new Date(`${day}T${at}`).getTime(); if (t >= from && t <= to) out.push({ key, at: t, ...x }); };
  for (const t of covered()) for (const n of [30, 7]) put1(`things.cover.${t.id}.${n}`, addDays(t.until, -n), { icon: 'shield-check', title: `「${t.title}」的保固剩 ${n} 天`, body: `到 ${shortDate(t.until)}。有小毛病的話，趁現在送修。`, open: '#/things/' + t.id, actions: [] });
  for (const t of lent()) if (t.lentDue) put1(`things.lent.${t.id}.${t.lentDue}`, t.lentDue, { icon: 'hand-heart', title: t.lentWay === 'in' ? `「${t.title}」今天要還${t.lentTo}` : `${t.lentTo}今天要還你「${t.title}」`, body: '說好的日子到了', open: '#/things/lent', actions: [{ id: 'back', label: '還了', run: () => giveBack(t.id) }, { id: 'open', label: '看借出', run: () => go('#/things/lent') }] });
  return out;
}

/** 改之前先讓人看到會變成什麼樣子 */
export function seeReturn({ name }) { const t = need(name); return t.lentTo ? [{ title: t.title, before: t.lentWay === 'in' ? `跟${t.lentTo}借的` : `在${t.lentTo}那裡`, after: '還了' }] : `「${t.title}」現在沒有借出去。`; }
