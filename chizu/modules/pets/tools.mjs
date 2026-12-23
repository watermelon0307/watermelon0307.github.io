// 寵物的工具：加一隻、記紀錄、問資料、勾今天的事。
import { go } from '../../core/router.mjs';
import { addDays, isDate, today } from '../../core/time.mjs';
import { settings } from '../../core/settings.mjs';
import { daysTo, leftText, shortDate } from '../home/life/kit.mjs';
import { KINDS, RECORDS, ageText, birthdayIn, kindOf, nextDays, weightNote, weightsOf } from './facts.mjs';
import { addRecord, dueFor, family, onePet, pets, recordsOf, tick, todayFor } from './data.mjs';

const need = (name) => { const p = onePet(name); if (!p) throw new Error(!family().length ? '還沒有寵物的護照，先加一隻。' : name ? `沒有叫「${name}」的寵物。` : `是哪一隻？${family().map((x) => x.title).join('、')}`); return p; };
export function addPet({ name, kind, breed, born }) { const k = KINDS.find((x) => x.v === kind || x.label === kind)?.v || 'cat', p = pets.add({ title: name, kind: k, breed: breed || '', born: isDate(born) ? born : null, sex: '', daily: [], order: family().length }); return { message: `${p.title}的護照做好了，照片和生日可以之後再補。`, ids: [p.id], open: '#/pets/' + p.id, undo: true }; }
export function addPetRecord({ pet, kind, title, date, next, weight, note, clinic, cost }) {
  const p = need(pet), k = RECORDS[kind] ? kind : weight ? 'weight' : 'note', at = isDate(date) ? date : today(), gap = nextDays(k, title || ''), due = isDate(next) ? next : ['vaccine', 'deworm'].includes(k) && gap ? addDays(at, gap) : null;
  if (k === 'weight' && !(weight > 0)) throw new Error('幾公斤？'); const r = addRecord(p.id, { kind: k, title: title || '', date: at, next: due, note: note || '', clinic: clinic || '', ...(weight > 0 && { weight }), ...(cost > 0 && { cost }) }), w = k === 'weight' && weightNote(weightsOf(recordsOf(p.id)));
  return { message: `${p.title}的${k === 'weight' ? `體重 ${weight} 公斤` : `「${r.title}」`}記好了${w ? `，${w.text}` : ''}${due ? `，下次大約 ${shortDate(due)}` : ''}。`, ids: [r.id], open: '#/pets/' + p.id, undo: true };
}
export function petInfo({ pet } = {}) {
  const list = pet ? [need(pet)] : family(); if (!list.length) return { message: '還沒有寵物的護照。', open: '#/pets' };
  const line = (p) => { const w = weightsOf(recordsOf(p.id)).at(-1), due = dueFor(p.id)[0]; return `${p.title}（${kindOf(p.kind).label}${p.born ? `，${ageText(p.born, today())}` : ''}${w ? `，${w.value} 公斤` : ''}）${due ? `：${due.title} ${daysTo(due.next) < 0 ? `晚了 ${-daysTo(due.next)} 天` : leftText(daysTo(due.next), { today: '今天', left: '還有' }).replace('到期', '')}（${shortDate(due.next)}）` : ''}`; };
  return { message: list.map(line).join('；') + '。', data: list.map((p) => ({ name: p.title, kind: kindOf(p.kind).label, breed: p.breed || '', age: ageText(p.born, today()), weight: weightsOf(recordsOf(p.id)).at(-1)?.value || null, food: p.food || '', allergy: p.allergy || '', fears: p.fears || '', vet: p.vet || '', vet_phone: p.vetPhone || '', upcoming: dueFor(p.id).slice(0, 5).map((r) => ({ what: r.title, date: r.next })), last_records: recordsOf(p.id).slice(0, 8).map((r) => ({ what: r.title, kind: r.kind, date: r.date, note: r.note || '' })) })), ids: list.map((p) => p.id), open: '#/pets' + (list.length === 1 ? '/' + list[0].id : '') };
}
export function petDone({ pet, what }) { const p = need(pet), list = todayFor(p), x = (what && list.find((y) => y.name.includes(what) || what.includes(y.name))) || (!what && list.find((y) => !y.done)); if (!x) throw new Error(list.length ? `${p.title}今天沒有「${what || '要做的'}」這件事。` : `還沒設定${p.title}每天要做什麼。`); if (!x.done) tick(p.id, x.key); return { message: `${p.title}的${x.name}好了。`, ids: [p.id], open: '#/pets/' + p.id, undo: true }; }

/** 疫苗驅蟲：前一週和當天。吃藥：照寫的時間。生日：早上說一次 */
export function reminders({ from, to }) {
  const out = [], on = (k, def) => settings.peek(k, def), at = settings.peek('pets.remindAt', '10:25'), put = (key, day, time, x) => { const t = new Date(`${day}T${time}`).getTime(); if (t >= from && t <= to) out.push({ key, at: t, actions: [], ...x }); }, day = (ms) => new Date(ms).toLocaleDateString('sv');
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
