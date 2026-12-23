// 單字考試：選擇、聽寫、拼字、配對。錯的自動排回今天的複習。
import { html, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { canSpeak } from '../../core/speech.mjs';
import { Page, Btn, Field, Options, Seg, Select, Stepper, Empty } from '../../core/ui.mjs';
import { Quiz } from '../cards/quiz.mjs';
import { buildQuiz, QUIZ_TYPES } from '../cards/quiz-logic.mjs';
import { store } from '../../core/store.mjs';
import { words, itemOf, wrongAgain, cardsByWord, familiarity, langName } from './words.mjs';
export default function Test({ query = {} }) {
  const pane = usePane(), all = words().filter((w) => w.meaning), langs = [...new Set(all.map((w) => w.lang))], [lang, setLang] = useState(query.lang || (langs.length === 1 ? langs[0] : 'all')), [who, setWho] = useState('all'), [types, setTypes] = useState(settings.peek('lexicon.test', ['choice', 'spell'])), [count, setCount] = useState(10), [quiz, setQuiz] = useState(null), by = cardsByWord(), sound = canSpeak(), inLang = all.filter((w) => lang === 'all' || w.lang === lang), week = new Date(Date.now() - 7 * 864e5).toISOString(), list = inLang.filter((w) => who === 'all' || (who === 'weak' ? familiarity(w, by.get(w.id)) < 3 : Date.parse(w.createdAt) > Date.parse(week)));
  const start = (from) => { settings.set('lexicon.test', types); setQuiz({ n: Date.now(), list: buildQuiz(from || list.map(itemOf), { types: types.filter((t) => sound || t !== 'dictation'), count, pool: inLang.map(itemOf) }) }); };
  if (quiz) return html`<${Quiz} key=${quiz.n} questions=${quiz.list} onWrong=${(it) => { const w = store.peek(it.id); if (w) wrongAgain(w); }} onAgain=${start} onClose=${() => setQuiz(null)} />`;
  return html`<${Page} title="單字考試" back class="lx ke-page">${!all.length ? html`<${Empty} icon="graduation-cap" title="還沒有寫好意思的單字" action=${html`<${Btn} onClick=${() => pane.go('#/lexicon')}>回單字本</${Btn}>`} />` : html`<div class="ke">${langs.length > 1 && html`<${Field} label="語言"><${Select} label="語言" value=${lang} options=${[{ v: 'all', label: '全部' }, ...langs.map((v) => ({ v, label: langName(v) }))]} onChange=${setLang} /></${Field}>`}<${Field} label="考哪些"><${Seg} block label="考哪些" value=${who} onChange=${setWho} options=${[{ v: 'all', label: '全部' }, { v: 'weak', label: '不熟的' }, { v: 'week', label: '這週加的' }]} /></${Field}><${Field} label="題型" hint="可以選好幾種"><${Options} multi label="題型" cols=${4} value=${types} onChange=${(v) => setTypes(v.length ? v : ['choice'])} options=${QUIZ_TYPES.filter((x) => sound || x.v !== 'dictation')} /></${Field}><${Field} row label="幾題"><${Stepper} value=${count} min=${5} max=${50} step=${5} label="幾題" onChange=${setCount} /></${Field}><${Btn} kind="primary" size="l" block disabled=${!list.length} onClick=${() => start()}>${list.length ? '開始' : '這裡沒有單字'}</${Btn}></div>`}</${Page}>`;
}
