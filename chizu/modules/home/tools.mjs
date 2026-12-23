// 家的工具：加家事、做好了、今天輪到誰、家裡的電話與 Wi-Fi、維修、換濾網。
import { go } from '../../core/router.mjs';
import { settings } from '../../core/settings.mjs';
import { addDays, addMinutes, isDate, today, weekday } from '../../core/time.mjs';
import { shortDate } from './life/kit.mjs';
import { addChore as makeChore, addGear, addRepair, awayNow, changePart, chores, doChore, dueNow, everyText, gear, info, oneChore, oneGear, partsDue } from './data.mjs';
import { finished, nextOf, readChore, turnOf } from './facts.mjs';

const line = (c) => `${c.title}${turnOf(c) ? `（${turnOf(c)}）` : ''}`;
export function addChore({ title, every_days, who }) {
  const r = readChore(title), old = oneChore(r.title); if (old && old.title === r.title) throw new Error(`「${r.title}」已經有了，${everyText(old)}。`); if (!r.title) throw new Error('要做什麼家事？');
  const c = makeChore({ title: r.title, every: every_days || r.every || (r.days ? null : 7), days: every_days ? null : r.days, who: Array.isArray(who) ? who.filter(Boolean) : who ? String(who).split(/[、,，\s]+/).filter(Boolean) : [] });
  return { message: `加了「${c.title}」，${everyText(c)}${c.who.length > 1 ? `，${c.who.join('、')}輪流` : c.who[0] ? `，${c.who[0]}做` : ''}。`, ids: [c.id], open: '#/home', undo: true };
}
export function choreDone({ name, who }) { const c = oneChore(name); if (!c) throw new Error(`家事裡沒有「${name}」。`); const r = doChore(c.id, { who }), next = turnOf(r); return { message: `「${c.title}」做好了，下次 ${shortDate(nextOf(r, today(), awayNow()))}${next && c.who.length > 1 ? `，輪到${next}` : ''}。`, ids: [c.id], open: '#/home', undo: true }; }
export function choresToday({ name } = {}) {
  if (name) { const c = oneChore(name); if (!c) throw new Error(`家事裡沒有「${name}」。`); const n = nextOf(c, today(), awayNow()); return { message: `「${c.title}」${n <= today() ? '今天可以做了' : `下次是 ${shortDate(n)}`}${turnOf(c) ? `，輪到${turnOf(c)}` : ''}。`, ids: [c.id], open: '#/home' }; }
  const due = dueNow(), parts = partsDue(0); return { message: `${due.length ? `今天可以做 ${due.length} 件：${due.map((x) => line(x.c)).join('、')}。` : chores.all().length ? '今天的家事都做好了。' : '還沒有記家事。'}${parts.length ? `另外${parts.slice(0, 3).map((x) => `${x.g.title}可以${x.p.name}了`).join('、')}。` : ''}`, data: due.map(({ c, next }) => ({ name: c.title, turn: turnOf(c), due: next, last: c.last || null })), ids: due.map((x) => x.c.id), open: '#/home' };
}
/** 密碼不會從這裡出去：問 Wi-Fi 只給名稱，並打開那張卡 */
export function homeInfo({ what } = {}) {
  const all = info.all(), q = String(what || '').trim(), list = !q ? all : /wi-?fi|無線|網路|密碼/i.test(q) ? all.filter((x) => x.kind === 'wifi') : all.filter((x) => x.title.includes(q) || q.includes(x.title) || (x.note || '').includes(q)), g = q && oneGear(q);
  if (!list.length && g) return { message: `${g.title}${g.model ? `，型號 ${g.model}` : ''}${g.phone ? `，壞了打給${g.service || '維修'} ${g.phone}` : ''}。`, ids: [g.id], open: '#/home/gear/' + g.id };
  if (!list.length) return { message: q ? `家裡的事沒有記「${q}」。` : '還沒有記家裡的事。', open: '#/home/info' };
  return { message: list.slice(0, 6).map((x) => (x.kind === 'wifi' ? `Wi-Fi 是「${x.ssid}」，密碼在卡片上，打開掃一下就能連` : `${x.title}：${[x.phone, x.note].filter(Boolean).join('，')}`)).join('；') + '。', data: list.map((x) => ({ title: x.title, phone: x.phone || '', note: x.note || '' })), ids: list.map((x) => x.id), open: '#/home/info' };
}
export async function logRepair({ gear: name, what, cost, date, service }) { const g = oneGear(name) || addGear({ title: name }), at = isDate(date) ? date : today(); addRepair(g.id, { what, at, cost: cost > 0 ? cost : null, service: service || g.service || '' }); return { message: `「${g.title}」的維修記好了${cost > 0 ? `，花了 ${cost} 元` : ''}。`, ids: [g.id], open: '#/home/gear/' + g.id, undo: true }; }
export function partDone({ gear: name, item }) { const g = oneGear(name); if (!g) throw new Error(`設備裡沒有「${name}」。`); const p = (g.parts || []).find((x) => item && (x.name.includes(item) || item.includes(x.name))) || (g.parts || [])[0]; if (!p) throw new Error(`「${g.title}」還沒有記耗材。`); changePart(g.id, p.id); return { message: `「${g.title}」${p.name}好了，下次 ${shortDate(addDays(today(), p.every))}。`, ids: [g.id], open: '#/home/gear/' + g.id, undo: true }; }

/** 家事一天說一次；寫了時間的（垃圾車）提前 10 分鐘。耗材到期那天說 */
export function reminders({ from, to }) {
  const out = [], at = settings.peek('home.remindAt', '19:10'), day = (ms) => new Date(ms).toLocaleDateString('sv'), away = awayNow(), put = (key, d, time, x) => { const t = new Date(`${d}T${time}`).getTime(); if (t >= from && t <= to) out.push({ key, at: t, open: '#/home', actions: [], ...x }); };
  for (let d = day(from); d <= day(to); d = addDays(d, 1)) {
    if (away && d >= away.from && d <= away.to) continue; const now = d === today(), hit = chores.all().filter((c) => { const n = nextOf(c, now ? d : today(), away); return now ? n <= d : n === d || (c.days?.includes(weekday(d)) && d > n); });
    if (settings.peek('home.remind', true)) {
      const plain = hit.filter((c) => !c.at); if (plain.length) put(`home.chore.${d}`, d, at, { icon: 'house', title: plain.length === 1 ? `可以${plain[0].title}了` : `有 ${plain.length} 件家事可以做`, body: plain.slice(0, 5).map(line).join('、'), actions: [{ id: 'open', label: '看家事', run: () => go('#/home') }] });
      for (const c of hit.filter((x) => x.at)) { const t = addMinutes(`${d}T${c.at}:00`, -10); put(`home.chore.${c.id}.${d}`, d, String(t).slice(11, 16), { icon: 'house', title: `${c.at} ${line(c)}`, body: c.note || '快到時間了', actions: [{ id: 'done', label: '做好了', run: () => doChore(c.id, {}) }] }); }
    }
    if (settings.peek('home.remindParts', true)) for (const { g, p, s } of partsDue(400)) if (s.next === d) put(`home.part.${g.id}.${p.id}.${d}`, d, '10:35', { icon: 'fan', title: `${g.title}可以${p.name}了`, body: p.stock > 0 ? `家裡還有 ${p.stock} 個備品` : '', open: '#/home/gear/' + g.id, actions: [{ id: 'done', label: '好了', run: () => changePart(g.id, p.id) }] });
  }
  return out;
}

/** 改之前先讓人看到會變成什麼樣子 */
export function seeChore({ name, who }) { const c = oneChore(name); if (!c) return `家事裡沒有「${name}」`; const after = { ...c, ...finished(c, who, today()) }; return [{ title: c.title, before: `下次 ${shortDate(nextOf(c, today(), awayNow()))}${turnOf(c) ? `，${turnOf(c)}` : ''}`, after: `今天做好，下次 ${shortDate(nextOf(after, today(), awayNow()))}${turnOf(after) ? `，${turnOf(after)}` : ''}` }]; }
export function seePart({ gear: name, item }) { const g = oneGear(name), p = g && ((g.parts || []).find((x) => item && (x.name.includes(item) || item.includes(x.name))) || (g.parts || [])[0]); return p ? [{ title: `${g.title}：${p.name}`, before: `上次 ${p.last ? shortDate(p.last) : '沒有記'}`, after: `今天，下次 ${shortDate(addDays(today(), p.every))}` }] : `沒有記「${name}」的耗材。`; }
