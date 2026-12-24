// 年度報告要算的東西：從筆記、手帳、照片、作品裡把日期和字數挑出來。頁面和芝芝用同一份，所以不和畫面放在一起。
import { store } from '../../core/store.mjs';
import { kindInfo, titleOf } from '../../core/registry.mjs';
import { dateOf } from '../../core/time.mjs';
import { everything } from '../collection/data.mjs';
import { lifeTrips, pics, written } from './gather.mjs';

const MAKES = ['canvas', 'chapter', 'story', 'slides', 'site', 'sketch', 'article', 'exhibition'], letters = (s) => (String(s || '').match(/[\u3400-\u9fff]|[A-Za-z0-9]+/g) || []).length, wordsIn = (bs) => (Array.isArray(bs) ? bs : []).reduce((n, b) => n + letters(typeof b?.content === 'string' ? b.content : '') + wordsIn(b?.children), 0);
export function rawYear() {
  const day = (o) => dateOf(o.createdAt), list = (k) => store.all(k);
  return { notes: list('note').filter((n) => !n.journal).map((n) => ({ date: day(n), words: wordsIn(n.blocks) })), journal: written().map((p) => ({ date: p.date, words: letters(p.text) })), photos: pics(), sessions: list('session').filter((s) => s.startAt && (s.type || 'focus') === 'focus').map((s) => ({ date: dateOf(s.startAt), minutes: s.minutes || 0 })), tasks: list('task').filter((t) => t.doneAt).map((t) => ({ date: dateOf(t.doneAt) })), items: everything(), trips: lifeTrips(), cards: list('card').map((c) => ({ date: day(c) })), makes: MAKES.flatMap((k) => list(k).map((o) => ({ date: day(o), name: kindInfo(k).name, title: titleOf(o) }))) };
}
