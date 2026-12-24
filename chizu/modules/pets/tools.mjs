// 寵物的工具：加一隻、記紀錄、問資料、勾今天的事、用品還剩多少。
import { go } from '../../core/router.mjs';
import { addDays, isDate, today } from '../../core/time.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { daysTo, leftText, shortDate } from '../home/life/kit.mjs';
import { stockLeft, stockText, runsOut } from '../home/life/stock.mjs';
import { KINDS, RECORDS, SUPPLIES, ageText, birthdayIn, kindOf, nextDays, weightNote, weightsOf } from './facts.mjs';
import { addRecord, addSupply, boughtSupply, countSupply, dueFor, family, onePet, onList, openSupply, pets, putOnList, recordsOf, supplies, suppliesFor, supplyNamed, tick, todayFor, whose } from './data.mjs';

const need = (name) => { const p = onePet(name); if (!p) throw new Error(!family().length ? '還沒有寵物的護照，先加一隻。' : name ? `沒有叫「${name}」的寵物。` : `是哪一隻？${family().map((x) => x.title).join('、')}`); return p; };
export function addPet({ name, kind, breed, born }) { const k = KINDS.find((x) => x.v === kind || x.label === kind)?.v || 'cat', p = pets.add({ title: name, kind: k, breed: breed || '', born: isDate(born) ? born : null, sex: '', daily: [], order: family().length }); return { message: `${p.title}的護照做好了，照片和生日可以之後再補。`, ids: [p.id], open: '#/pets/' + p.id, undo: true }; }
export async function addPetRecord({ pet, kind, title, date, next, weight, note, clinic, cost, book }) {
  const p = need(pet), k = RECORDS[kind] ? kind : weight ? 'weight' : 'note', at = isDate(date) ? date : today(), gap = nextDays(k, title || ''), due = isDate(next) ? next : ['vaccine', 'deworm'].includes(k) && gap ? addDays(at, gap) : null, pay = book && cost > 0 ? await import('../ledger/data.mjs') : null;
  if (k === 'weight' && !(weight > 0)) throw new Error('幾公斤？');
  const r = store.tx(`記${p.title}的紀錄`, () => { const x = addRecord(p.id, { kind: k, title: title || '', date: at, next: due, note: note || '', clinic: clinic || '', ...(weight > 0 && { weight }), ...(cost > 0 && { cost }) }); pay?.record({ title: `${p.title} ${x.title}`, amount: cost, category: '寵物', date: at, shop: clinic || '' }); return x; }), w = k === 'weight' && weightNote(weightsOf(recordsOf(p.id)));
  return { message: `${p.title}的${k === 'weight' ? `體重：${weight} 公斤` : `「${r.title}」記好了`}${at === today() ? '' : `（${shortDate(at)}）`}${w ? `，${w.text}` : ''}${pay ? `，${cost.toLocaleString('en-US')} 元也記進帳本了` : ''}${due ? `，下次大約 ${shortDate(due)}` : ''}。`, ids: [r.id], open: '#/pets/' + p.id, undo: true };
}
export function petInfo({ pet } = {}) {
  const list = pet ? [need(pet)] : family(); if (!list.length) return { message: '還沒有寵物的護照。', open: '#/pets' };
  const line = (p) => { const w = weightsOf(recordsOf(p.id)).at(-1), due = dueFor(p.id)[0]; return `${p.title}（${kindOf(p.kind).label}${p.born ? `，${ageText(p.born, today())}` : ''}${w ? `，${w.value} 公斤` : ''}）${due ? `：${due.title} ${daysTo(due.next) < 0 ? `晚了 ${-daysTo(due.next)} 天` : leftText(daysTo(due.next), { today: '今天', left: '還有' }).replace('到期', '')}（${shortDate(due.next)}）` : ''}`; };
  return { message: list.map(line).join('；') + '。', data: list.map((p) => ({ name: p.title, kind: kindOf(p.kind).label, breed: p.breed || '', age: ageText(p.born, today()), weight: weightsOf(recordsOf(p.id)).at(-1)?.value || null, food: p.food || '', allergy: p.allergy || '', fears: p.fears || '', vet: p.vet || '', vet_phone: p.vetPhone || '', upcoming: dueFor(p.id).slice(0, 5).map((r) => ({ what: r.title, date: r.next })), supplies: suppliesFor(p.id).map(plain), last_records: recordsOf(p.id).slice(0, 8).map((r) => ({ what: r.title, kind: r.kind, date: r.date, note: r.note || '' })) })), ids: list.map((p) => p.id), open: '#/pets' + (list.length === 1 ? '/' + list[0].id : '') };
}
export function petDone({ pet, what }) { const p = need(pet), list = todayFor(p), x = (what && list.find((y) => y.name.includes(what) || what.includes(y.name))) || (!what && list.find((y) => !y.done)); if (!x) throw new Error(list.length ? `${p.title}今天沒有「${what || '要做的'}」這件事。` : `還沒設定${p.title}每天要做什麼。`); if (!x.done) tick(p.id, x.key); return { message: `${p.title}的${x.name}好了。`, ids: [p.id], open: '#/pets/' + p.id, undo: true }; }

// ---------- 用品 ----------
const plain = (s) => { const l = stockLeft(s, today()); return { name: s.title, days_left: l.days, have: l.have, unit: s.unit || '包', for: whose(s), runs_out: runsOut(s) }; };
const needSupply = (name) => { const s = supplyNamed(name); if (!s) { const all = supplies.all(); throw new Error(all.length ? `用品裡沒有「${name}」。現在記著 ${all.map((x) => x.title).join('、')}。` : '還沒有記用品。說「咪咪的飼料一包可以吃 30 天」就會幫你算。'); } return s; };
export function petSupplies({ name } = {}) {
  const one = name && needSupply(name), list = one ? [one] : suppliesFor(); if (!list.length) return { message: '還沒有記用品。說「咪咪的飼料一包可以吃 30 天」就會幫你算。', open: '#/pets' };
  return { message: list.map((s) => `${s.title}${stockText(s, today())}`).join('；') + '。', data: list.map(plain), ids: list.map((s) => s.id), open: '#/pets' };
}
const LINE = ({ name, opened, bought, left }) => { const s = needSupply(name); if (!opened && !(bought > 0) && !(left >= 0)) throw new Error(`「${s.title}」要更新什麼？開了新的、買了幾個，或還剩幾個。`); return s; };
export function updateSupply(a) { const s = LINE(a); if (a.bought > 0) boughtSupply(s.id, a.bought); if (a.opened) openSupply(s.id); if (a.left >= 0 && typeof a.left === 'number') countSupply(s.id, a.left); const now = supplies.peek(s.id); return { message: `${now.title}${stockText(now, today())}。`, ids: [s.id], open: '#/pets', undo: true }; }
export function seeSupply(a) { const s = LINE(a), l = stockLeft(s, today()), unit = s.unit || '包', n = (l.have || 0) + (a.bought > 0 ? a.bought : 0); return [a.opened && { title: s.title, field: '開封日', before: s.opened || '沒寫', after: today() }, (a.bought > 0 || a.opened || a.left >= 0) && { title: s.title, field: s.by === 'count' ? '手邊' : '還沒開的', before: `${l.have} ${unit}`, after: `${a.left >= 0 ? a.left : Math.max(0, n - (a.opened ? 1 : 0))} ${unit}` }].filter(Boolean); }
export function newSupply({ name, kind, pet, lasts, per_day, stock, opened }) {
  const p = pet ? need(pet) : null, k = SUPPLIES.find((x) => x.v === kind)?.v || SUPPLIES.find((x) => x.word.test(name))?.v || 'other', old = supplyNamed(p ? p.title + name : name); if (old && (lasts > 0 || per_day > 0)) { const r = supplies.save(old.id, lasts > 0 ? { by: 'pack', lasts } : { by: 'count', perDay: per_day }); return { message: `${r.title}改好了，${stockText(r, today())}。`, ids: [r.id], open: '#/pets', undo: true }; }
  const s = addSupply({ kind: k, title: name, petIds: p ? [p.id] : [], ...(stock >= 0 && { stock }), ...(isDate(opened) ? { opened } : stock > 0 && { opened: null }), ...(lasts > 0 ? { by: 'pack', lasts, unit: '包' } : per_day > 0 && { by: 'count', perDay: per_day, countedAt: today() }) }); return { message: `${s.title}記好了，${stockText(s, today())}。${runsOut(s) ? '快用完的時候會提醒你。' : `開封的時候說一聲「開了一包新的${s.title}」，就會開始算天數。`}`, ids: [s.id], open: '#/pets' + (p ? '/' + p.id : ''), undo: true };
}

/** 疫苗驅蟲：前一週和當天。吃藥：照寫的時間。生日：早上說一次 */
export function reminders({ from, to }) {
  const out = [], on = (k, def) => settings.peek(k, def), at = settings.peek('pets.remindAt', '10:25'), put = (key, day, time, x) => { const t = new Date(`${day}T${time}`).getTime(); if (t >= from && t <= to) out.push({ key, at: t, actions: [], ...x }); }, day = (ms) => new Date(ms).toLocaleDateString('sv');
  if (on('pets.remindStock', true)) for (const s of supplies.all()) {
    const out = runsOut(s), lead = s.lead ?? 7; if (!out) continue; const who = whose(s);
    put(`pets.stock.${s.id}.${out}`, addDays(out, -lead), at, { icon: 'package', title: `${who ? `${who}的` : ''}${s.title}大約再 ${lead} 天用完`, body: s.by === 'count' ? '數字不對的話，打開重新數一下' : '順手補一包，免得臨時買不到', open: '#/pets', actions: [!onList().has(s.id) && { id: 'list', label: '加到購物清單', run: () => putOnList(s.id) }, { id: 'open', label: '打開', run: () => go('#/pets') }].filter(Boolean) });
  }
  for (const p of family()) {
    const open = '#/pets/' + p.id;
    if (on('pets.remind', true)) for (const r of dueFor(p.id)) { put(`pets.due.${r.id}.7`, addDays(r.next, -7), at, { icon: RECORDS[r.kind].icon, title: `${p.title}的${r.title}，下週可以安排了`, body: `${shortDate(r.next)}${r.clinic ? `，${r.clinic}` : ''}`, open }); put(`pets.due.${r.id}.0`, r.next, at, { icon: RECORDS[r.kind].icon, title: `今天是${p.title}的${r.title}`, body: '做好了記一筆，下次的日子會自己算', open }); }
    for (let d = day(from); d <= day(to); d = addDays(d, 1)) {
      if (birthdayIn(p.born, d) === 0) put(`pets.born.${p.id}.${d}`, d, '09:00', { icon: 'cake', title: `今天是${p.title}的生日`, body: `滿 ${ageText(p.born, d)}了`, open });
      for (const x of todayFor(p, d)) if (x.at && !x.done && (x.med ? on('pets.remindMed', true) : on('pets.remindDaily', false))) put(`pets.day.${p.id}.${x.key}.${d}`, d, x.at, { icon: x.icon, title: `${p.title}：${x.name}`, body: x.note || '好了點一下', open, actions: [{ id: 'done', label: '好了', run: () => { if (!todayFor(pets.peek(p.id), d).find((y) => y.key === x.key)?.done) tick(p.id, x.key, d); } }, { id: 'open', label: '打開', run: () => go(open) }] });
    }
  }
  return out;
}

/** 改之前先讓人看到會變成什麼樣子 */
export function seeDone({ pet, what }) { const p = need(pet), l = todayFor(p), x = l.find((y) => (what ? y.name.includes(what) || what.includes(y.name) : !y.done)); return x ? [{ title: `${p.title}：${x.name}`, before: x.done ? '已經勾了' : '還沒', after: '做好了' }] : `${p.title}今天沒有要勾的。`; }
