// 考考我：從一副牌組出題。錯的排回今天的複習，對的不影響排程。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { canSpeak } from '../../core/speech.mjs';
import { Page, Btn, Field, Options, Stepper, Empty } from '../../core/ui.mjs';
import { cards, cardsIn, gradeCard, tree } from './data.mjs';
import { stateOf } from './plan.mjs';
import { langOfCard, sideText } from './face.mjs';
import { DeckSelect } from './edit.mjs';
import { buildQuiz, QUIZ_TYPES } from './quiz-logic.mjs';
import { Quiz } from './quiz.mjs';
export const itemOf = (c) => ({ id: c.id, cardId: c.id, term: c.type === 'cloze' ? '' : c.front, meaning: c.back, extra: c.extra, lang: langOfCard(c), ...(c.type === 'cloze' && { ask: sideText(c, 'q') }), ...(c.type === 'choice' && { options: c.options, answer: c.answer }) });
export default function Test({ query = {} }) {
  const pane = usePane(), t = tree(), [deck, setDeck] = useState(query.deck || null), [types, setTypes] = useState(['choice']), [count, setCount] = useState(Math.min(50, +query.n || 10)), [quiz, setQuiz] = useState(null), all = (deck ? cardsIn(deck, t) : cards()).filter((c) => c.type !== 'mask' && stateOf(c) !== 'suspended' && !(c.type === 'both' && c.ord === 1)), sound = canSpeak();
  const start = (from) => setQuiz({ n: Date.now(), list: buildQuiz(from || all.map(itemOf), { types, count, pool: all.map(itemOf) }) }), wrong = (it) => { const c = store.peek(it.cardId); if (c) gradeCard(c, 1); };
  if (quiz) return html`<${Quiz} key=${quiz.n} questions=${quiz.list} onWrong=${wrong} onAgain=${start} onClose=${() => setQuiz(null)} />`;
  return html`<${Page} title="考考我" back class="kc ke-page">${!all.length ? html`<${Empty} icon="graduation-cap" title="這裡沒有可以考的卡片" action=${html`<${Btn} onClick=${() => pane.go('#/cards')}>回知識卡</${Btn}>`} />` : html`<div class="ke"><${Field} label="考哪一副"><${DeckSelect} value=${deck} onChange=${setDeck} none="全部" /></${Field}><${Field} label="題型" hint="可以選好幾種"><${Options} multi label="題型" cols=${4} value=${types} onChange=${(v) => setTypes(v.length ? v : ['choice'])} options=${QUIZ_TYPES.filter((x) => sound || x.v !== 'dictation')} /></${Field}><${Field} row label="幾題"><${Stepper} value=${count} min=${5} max=${50} step=${5} label="幾題" onChange=${setCount} /></${Field}><${Btn} kind="primary" size="l" block onClick=${() => start()}>開始</${Btn}></div>`}</${Page}>`;
}
