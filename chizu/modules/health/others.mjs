// 「幫爸爸記血壓 140/90」：健康這一頁只有自己的紀錄，家人的不混進來。照實說，再問要記在他的名片，還是一則他的筆記。
import { store } from '../../core/store.mjs';
import { foldText } from '../../core/find.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today } from '../../core/time.mjs';
import { MEASURES, read, withUnit } from './measures.mjs';
import { KIN, forOthers, measure } from './say.mjs';

// 寵物有自己的頁面和工具；「他」不知道是誰，不猜
const PET = /[狗貓兔鳥魚]|毛孩|寵物|寶貝|[他她牠]/, esc = (n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const personOf = (who) => { const w = foldText(who); return store.all('person').find((p) => [titleOf(p), p.nick, p.relation, p.role].some((x) => x && foldText(x) === w)) || store.all('person').find((p) => foldText(titleOf(p)).includes(w)); };
export async function hearFamily(text, ctx) {
  if (!forOthers(text, ctx)) return null; const { family } = await import('../pets/data.mjs'); if (family().some((p) => p.title && text.includes(p.title))) return null;
  // 「幫王太太記血壓」：名片夾和稱謂表裡都沒有的人，「幫…記／量」中間那幾個字就是他
  // 「幫我媽記血壓」的「我」不是名字的一部分：拿掉，才和「我媽血壓 150/95」是同一個人（同一張名片、同一則筆記）
  const names = store.all('person').map((p) => titleOf(p)).filter((n) => n.length > 1 && text.includes(n)).map(esc), helped = /^(?:請|麻煩)?(?:幫|替)([^\s，,的]{2,6}?)(?:的|記錄?|紀錄|登記|量|測)/.exec(text.trim())?.[1].replace(/^我(?:家|們家)?的?/, ''), who = (names.length && new RegExp(names.join('|')).exec(text)?.[0]) || helped || new RegExp(KIN).exec(text)?.[0]; if (!who || PET.test(who)) return null;
  const got = measure(text.replace(who, '').replace(/^(?:請|麻煩)?(?:幫|替|給)?(?:我(?:家|們家)?的?)?(?:的)?/, ''), { ...ctx, others: [] }); return got ? { args: { who, ...got.args }, score: 0.96 } : null;
}
const lineOf = (a) => { const v = read(a.type, a.value, a.value2); return `${MEASURES[a.type].name} ${withUnit(a.type, v)}${a.pulse ? `，心率 ${a.pulse}` : ''}${a.note ? `，${a.note}` : ''}`; };
export async function logFamily(a, ctx) {
  const who = String(a.who || '').trim(); if (!who) throw new Error('是誰的？'); const line = lineOf(a), day = a.date || today(), p = personOf(who), card = p && `記在「${titleOf(p)}」的名片`, note = `記成「${who}的健康紀錄」筆記`, why = `健康只記你自己的，${who}的不會混進來。`;
  const v = await ctx?.ask?.(`${why}「${line}」要記在哪裡？`, [card, note, '不用'].filter(Boolean)), pick = v?.label ?? v; if (pick !== note && (!card || pick !== card)) return { message: v == null ? `${why}可以記成一則筆記，或記在他的名片上。` : '好，沒有記。' };
  const row = `${day.replaceAll('-', '/')} ${line}`;
  if (pick === card) { store.update(p.id, { log: [{ id: crypto.randomUUID().slice(0, 8), at: `${day}T12:00:00`, how: '健康', note: line }, ...(p.log || [])].sort((x, y) => (x.at < y.at ? 1 : -1)) }, { label: `記下${who}的${MEASURES[a.type].name}` }); return { message: `記在「${titleOf(p)}」的名片了：${line}`, ids: [p.id], open: '#/contacts/' + p.id }; }
  const [{ createNote }, { newBlock }] = await Promise.all([import('../notes/data.mjs'), import('../../fmt/blocks.mjs')]), title = `${who}的健康紀錄`, old = store.all('note').find((n) => !n.deletedAt && n.title === title), add = newBlock('bullet', { content: row });
  if (old) store.update(old.id, { blocks: [...(old.blocks || []), add] }, { label: `記下${who}的${MEASURES[a.type].name}` }); const made = old || (await createNote({ title, blocks: [add], tags: ['健康'] }, { label: `新增「${title}」` }));
  return { message: `記進筆記「${title}」了：${line}。之後說同樣的話，會接著記在這一則。`, ids: [made.id], open: '#/notes/' + made.id };
}
