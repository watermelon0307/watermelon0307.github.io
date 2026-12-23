// 錯題本：答錯的題目過幾天再考，連續答對就越隔越久，四次都對就不再出現。
import { html, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { today } from '../../core/time.mjs';
import { Btn, Empty, IconBtn, Seg, menu, toast, useMore, cx } from './kit.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { Sub, leftText } from './bits.mjs';
import { Explain, skillName } from './paper.mjs';
import { LANGS } from './bank/index.mjs';
import { answerText, givenText } from './quiz.mjs';
import { courseOf, mistakes, startPaper, toCards } from './data.mjs';

function One({ m }) {
  const [open, set] = useState(false), q = m.q, c = courseOf(m), when = m.due <= today() ? '今天要考' : leftText(m.due) + '再考';
  const more = (e) => menu(e.currentTarget, [{ label: '記住了，不用再考', icon: 'check', run: () => { store.update(m.id, { state: 'cleared', lastAt: new Date().toISOString() }, { label: '錯題記住了' }); toast('不會再出現了', { undo: true }); } }, { label: '做成卡片', icon: 'cards-three', run: () => toCards([m]).then((n) => toast(n ? '做成卡片了' : '知識卡沒有打開'), (err) => toast(err.message, { tone: 'bad' })) }, '-', { label: '刪掉', icon: 'trash', danger: true, run: () => { store.remove(m.id, { label: '刪掉一題錯題' }); toast('已刪掉', { undo: true }); } }]);
  return html`<article class=${cx('ac-mi', open && 'is-open')}><button type="button" aria-expanded=${open} onClick=${() => set(!open)}><b lang=${q.lang}>${q.q}</b><small>${[q.lang && LANGS[q.lang] ? LANGS[q.lang].name + skillName(q.skill) : c?.title || skillName(q.skill), when, m.wrong > 1 && `錯了 ${m.wrong} 次`].filter(Boolean).join('・')}</small></button><${IconBtn} n="dots-three" label="這一題" onClick=${more} />
    ${open && html`<div>${q.passage && html`<article class="ac-pas" lang=${q.lang}>${q.passage.text.split('\n').filter(Boolean).map((t, i) => html`<p key=${i}>${t}</p>`)}</article>`}${q.say && html`<dl class="ac-lines2">${q.say.map(([w, l], i) => html`<div key=${i}><dt>${w}</dt><dd lang=${q.lang}>${l}</dd></div>`)}</dl>`}<dl class="ac-pair"><div><dt>你的答案</dt><dd lang=${q.lang}>${givenText(q, m.given)}</dd></div><div class="is-ok"><dt>正確答案</dt><dd lang=${q.lang}>${answerText(q)}</dd></div></dl><${Explain} q=${q} /></div>`}</article>`;
}
export default function Mistakes({ query }) {
  const pane = usePane(), all = mistakes({ courseId: query.course || undefined }), kinds = [...new Set(all.map((m) => m.q.lang || 'other'))], [k, setK] = useState('all'), list = k === 'all' ? all : all.filter((m) => (m.q.lang || 'other') === k), due = list.filter((m) => m.due <= today()), [n, mark] = useMore(list.length, 40), auto = settings.get('academy.cards', true), test = due.length ? due : list;
  const start = () => { const p = startPaper({ title: due.length ? '再考一次錯題' : '提早複習錯題', questions: test.slice(0, 20).map((m) => m.q), instant: true, courseId: query.course || null, lang: k !== 'all' && k !== 'other' ? k : null }); pane.go('#/academy/paper/' + p.id); };
  const more = [{ label: '全部做成卡片', icon: 'cards-three', run: () => toCards(list).then((x) => toast(x ? `做成 ${x} 張卡片` : '知識卡沒有打開'), (e) => toast(e.message, { tone: 'bad' })) }, { label: '之後的錯題也自動做成卡片', checked: auto, run: () => settings.set('academy.cards', !auto) }];
  if (!all.length) return html`<${Sub} title="錯題本"><${Empty} art=${html`<${Chizu} state="happy" size=${120} label="" />`} title="沒有要再考的錯題" text="練習或考卷答錯的題目會自動放到這裡，隔天再考你一次。" action=${html`<${Btn} kind="primary" size="l" onClick=${() => pane.go('#/academy/exams')}>去做一份題目</${Btn}>`} /></${Sub}>`;
  return html`<${Sub} title="錯題本" sub=${due.length ? `今天要再考 ${due.length} 題，全部 ${list.length} 題` : `今天沒有要考的，全部 ${list.length} 題`} more=${more} foot=${html`<${Btn} kind=${due.length ? 'primary' : 'soft'} size="l" block onClick=${start}>${due.length ? `再考這 ${Math.min(20, due.length)} 題` : `提早複習 ${Math.min(20, list.length)} 題`}</${Btn}>`}>
    ${kinds.length > 1 && html`<div class="ac-filter"><${Seg} label="看哪一種" value=${k} options=${[{ v: 'all', label: '全部' }, ...kinds.map((v) => ({ v, label: LANGS[v]?.name || '其他' }))]} onChange=${setK} /></div>`}
    <div class="ac-mis">${list.slice(0, n).map((m) => html`<${One} key=${m.id} m=${m} />`)}${n < list.length && html`<div ref=${mark}></div>`}</div></${Sub}>`;
}
