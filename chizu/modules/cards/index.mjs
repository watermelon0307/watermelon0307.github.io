// 給其他模組用的入口（學院、詞庫、筆記、自動化）。只從這裡拿，裡面的檔案會改。
//   createCards([{ front:'犬', back:'狗' }, { type:'cloze', text:'{{c1::玉山}}最高' }], { deck:'日文 › N5', skipSame:true }) → { deckId, ids, added, skipped }
//   dueCount({ deckId }) → 今天還有幾張　　dueToday({ deckId }) → 那幾張卡片　　openReview({ deckId | ids, pane })　　openCardEditor({ front, back, deckId })
//   wrongAgain(cardIds) → 排回今天再看一次　　studyDays() → Map 日期 → { n, asked, kept, fresh, ms }
import { store } from '../../core/store.mjs';
import { nowISO } from '../../core/time.mjs';
import { todayQueue, gradeCard, cards } from './data.mjs';
import { countOf, reviewDays, keepRate, stateOf } from './plan.mjs';
export { createCards, deckAt, saveSpec, cardsIn, pauseCards, gradeCard } from './data.mjs';
export { openReview } from './session.mjs';
export { TYPES, checkSpec, checkAnswer, plainText } from './model.mjs';
export { makeSpecs, sourceText } from './make-logic.mjs';
export { buildQuiz, QUIZ_TYPES } from './quiz-logic.mjs';
export { keepRate, stateOf };
export const dueCount = (o) => countOf(todayQueue(o));
// 今天要看的那幾張（照順序，已經算進每日上限、暫停、考試日期）
export const dueToday = (o) => todayQueue(o).list;
export const studyDays = (now = nowISO()) => reviewDays(cards(), now);
export const openCardEditor = (init = {}) => import('./edit.mjs').then((m) => m.openEditor(null, { deckId: init.deckId, noteId: init.noteId, init: { type: init.type || 'basic', front: init.front || '', back: init.back || '', text: init.text || '', extra: init.extra || '' } }));
export function wrongAgain(ids) { for (const id of [].concat(ids)) { const c = store.peek(id); if (c && !c.deletedAt) gradeCard(c, 1); } }
