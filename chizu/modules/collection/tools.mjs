// 芝芝用的工具：收一件、更新進度、評分、列清單、借出歸還；還有追番的提醒
import { foldText, has } from '../../core/find.mjs';
import { today } from '../../core/time.mjs';
import { airOf, behind, weekOf } from './air.mjs';
import { add, everything, findSame, giveBack, itemsOf, lend as lendTo, progressText, rate as setScore, save, setAt, setState, shelfOf, sorted } from './data.mjs';

const link = (x) => `#/collection/${x.part}/${x.id}`, KIND = { movie: '電影', anime: '動畫', comic: '漫畫', book: '書', music: '音樂', game: '遊戲', trpg: 'TRPG', web: '網頁' };
/** 名稱可以只說一部分；有好幾件像的就請使用者說清楚，不亂改 */
export function find(title) {
  const exact = findSame(title); if (exact) return exact; const q = foldText(title).replace(/\s/g, ''), all = everything(), hit = all.filter((x) => foldText(x.title).replace(/\s/g, '').includes(q) || (q.length > 2 && q.includes(foldText(x.title).replace(/\s/g, '')) && x.title.length > 1));
  if (hit.length === 1) return hit[0]; const live = hit.filter((x) => x.state === 'doing'); if (live.length === 1) return live[0]; if (hit.length) throw new Error(`「${title}」有好幾件：${hit.slice(0, 5).map((x) => x.title).join('、')}，說完整一點。`); throw new Error(`收藏館裡沒有「${title}」。要先收進來嗎？`);
}
const guessKind = (a) => a.kind || (a.url ? 'web' : null);

export function addItem({ title, kind, state = 'want', score, note, url, ...more }) {
  const name = String(title || '').trim(); if (!name) throw new Error('要收哪一件？'); const old = findSame(name, guessKind({ kind, url }) || undefined), patch = { ...(score !== undefined && { score: Math.round(score * 10) }), ...(note && { review: note }), ...(url && { url }), ...Object.fromEntries(Object.entries(more).filter(([k, v]) => ['creator', 'year', 'total'].includes(k) && v)) };
  if (old) { let x = old; if (state !== old.state) x = setState(old, state); if (Object.keys(patch).length) save({ ...x, part: old.part }, patch); return { message: `「${old.title}」本來就在收藏館，現在是「${shelfOf(old.part).words[state]}」。`, ids: [old.id], open: link(old) }; }
  const part = guessKind({ kind, url }) || 'book', x = add(part, { title: name, state, ...patch }); return { message: `收好了：${KIND[part] || shelfOf(part).name}「${name}」，${shelfOf(part).words[state]}。`, ids: [x.id], open: link(x) };
}
function plan({ title, at, step, state }) { const x = find(title), s = shelfOf(x.part), n = at ?? (step ? (x.at || 0) + step : null); if (n === null && !state) throw new Error('看到第幾集？'); return { x, s, n: n !== null && s.unit ? n : null, state }; }
export function seeProgress(a) { const { x, s, n, state } = plan(a); return { title: x.title, before: progressText(x, s) || s.words[x.state], after: n !== null ? `第 ${n} ${s.unit}` : s.words[state], items: [`${x.title}：${progressText(x, s) || s.words[x.state]} → ${n !== null ? `${n} ${s.unit}` : s.words[state]}`] }; }
export function progress(a) { const { x, s, n, state } = plan(a), y = n !== null ? setAt(x, n) : setState(x, state || x.state), left = y.total && s.unit !== '小時' ? y.total - (y.at || 0) : 0; return { message: y.state === 'done' ? `「${x.title}」${s.words.done}了。` : `「${x.title}」到第 ${y.at} ${s.unit}${left > 0 ? `，還有 ${left} ${s.unit}` : ''}。`, ids: [x.id], open: link(x) }; }
export function seeRate({ title, score }) { const x = find(title); return { title: x.title, items: [`${x.title}：${x.score === null || x.score === undefined ? '還沒評分' : x.score / 10 + ' 分'} → ${score} 分`] }; }
export function rate({ title, score, note }) { if (!(score >= 0 && score <= 10)) throw new Error('分數是 0 到 10'); const x = find(title); setScore(x, Math.round(score * 10)); if (note) save(x, { review: [x.review, note].filter(Boolean).join('\n') }, '寫心得'); return { message: `「${x.title}」記成 ${score} 分。`, ids: [x.id], open: link(x) }; }
export function seeLend({ title, who, back }) { const x = find(title); return { title: x.title, items: [back ? `${x.title}：從${x.lentTo || '外面'}還回來` : `${x.title}：借給${who}`] }; }
export function lend({ title, who, back }) { const x = find(title); if (back) { giveBack(x); return { message: `「${x.title}」還回來了。`, ids: [x.id], open: link(x) }; } if (!who) throw new Error('借給誰？'); lendTo(x, who); return { message: `記好了，「${x.title}」借給${who}。`, ids: [x.id], open: link(x) }; }

export function list({ kind, state, text, year, week, sort }) {
  if (week) { const w = weekOf(itemsOf('anime').filter((x) => ['doing', 'want'].includes(x.state)), today()).filter((d) => d.list.length); return { message: w.length ? w.map((d) => `週${'一二三四五六日'[(new Date(d.date + 'T12:00').getDay() + 6) % 7]}：${d.list.map((l) => `${l.item.title}${l.no ? ` 第 ${l.no} 集` : ''}${l.time ? ` ${l.time}` : ''}`).join('、')}`).join('\n') : '這週沒有要更新的動畫。', data: w.map((d) => ({ date: d.date, titles: d.list.map((l) => l.item.title) })), open: '#/collection/anime' }; }
  let l = kind ? itemsOf(kind) : everything(); if (state) l = l.filter((x) => x.state === state); if (text) l = l.filter((x) => has([x.title, x.creator, x.review, ...(x.tags || [])], text)); if (year) l = l.filter((x) => (x.doneAt || '').startsWith(String(year))); l = sorted(l, sort === 'score' ? 'score' : 'recent');
  const line = (x) => { const s = shelfOf(x.part); return `${x.title}${[progressText(x, s), x.score !== null && x.score !== undefined ? `${x.score / 10} 分` : ''].filter(Boolean).length ? `（${[progressText(x, s), x.score !== null && x.score !== undefined ? `${x.score / 10} 分` : ''].filter(Boolean).join('，')}）` : ''}`; };
  return { message: l.length ? `${l.length} 件：${l.slice(0, 12).map(line).join('、')}${l.length > 12 ? '…' : ''}` : '沒有找到。', data: l.slice(0, 50).map((x) => ({ id: x.id, title: x.title, kind: KIND[x.part] || x.part, state: x.state, at: x.at ?? null, total: x.total ?? null, score: x.score ?? null, creator: x.creator || '' })), open: kind ? '#/collection/' + kind : '#/collection' };
}
/** 追番提醒：播出的那一刻 */
export function reminders({ from, to }) {
  const out = []; for (const x of itemsOf('anime')) { if (!x.remind || !['doing', 'want'].includes(x.state)) continue; const a = airOf(x, from); if (!a?.next || a.next > to) continue; out.push({ key: `anime-${x.id}-${a.nextNo || a.next}`, at: a.next, title: `「${x.title}」${a.nextNo ? `第 ${a.nextNo} 集` : ''}更新了`, body: behind(x, from) ? `還有 ${behind(x, from)} 集沒看` : '', icon: 'tv', open: link(x) }); } return out;
}

