// 出一份考卷：從語言題庫抽題，或用自己的筆記、教材、貼上的文字出題。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { aiReady, complete } from '../../ai/agent.mjs';
import { wrapData } from '../../ai/context.mjs';
import { Area, Btn, Chip, Field, Note, Options, Seg, Spinner, pickObject, sheet, toast } from './kit.mjs';
import { LANGS, SKILLS, TESTABLE, levelName, questions, testName } from './bank/index.mjs';
import { checkQuiz, language, offlineQuiz, pickQuestions, quizPrompt, say } from './quiz.mjs';
import { goals, seenTimes, setGoal, startPaper, uid } from './data.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const open = (p) => { go('#/academy/paper/' + p.id); return p; };
/** 語言題庫 → 考卷。沒有計時的是練習，每答一題就講解；計時的是模擬考，交卷才看答案 */
export async function fromBank({ lang, level, skills = TESTABLE, count = 10, minutes = null, title, stay }) {
  const list = pickQuestions(await questions({ lang, level, skills }), count, { seen: seenTimes() }); if (!list.length) throw new Error(`${testName(lang, level)}還沒有這種題目，換一個級數試試`);
  setGoal(lang, level); const name = title || `${testName(lang, level)} ${minutes ? '模擬考' : skills.length === 1 ? SKILLS[skills[0]].name : '綜合練習'}`, p = startPaper({ title: name, questions: list, minutes, lang, level, instant: !minutes, recipe: { lang, level, skills, count, minutes } }); return stay ? p : open(p);
}
/** 一段文字 → 考卷。有模型就請它出並核對出處；沒有模型或出得不好，就用原文挖空和選擇 */
export async function fromText({ text, title, count = 8, courseId = null, lang, level, kinds = ['choice', 'cloze'], signal, stay }) {
  const l = lang || language(text), prefix = 'm' + uid(); let list = [], why = '';
  if (aiReady('extract')) { try { const got = checkQuiz(await complete({ use: 'extract', prompt: quizPrompt({ text, count, kinds, lang: l, level }) + '\n\n' + wrapData('要出題的內容', text.slice(0, 14000)), json: true, signal }), { text, prefix, lang: l, level }); list = got.good.slice(0, count); if (!list.length) why = '模型出的題找不到原文依據，改用挖空的方式出題'; } catch (e) { if (e.name === 'AbortError') throw e; why = `${say(e)}先用挖空的方式出題`; } }
  if (!list.length) list = offlineQuiz(text, { count, prefix, lang: l }); if (!list.length) throw new Error('這段文字太短，出不了題。至少要有三、四句完整的句子');
  if (why) toast(why, { tone: 'warn' }); const p = startPaper({ title: title || '自己的題目', questions: list, lang: LANGS[l] ? l : null, level: level || null, courseId, instant: true }); return stay ? p : open(p);
}
/** 筆記或教材的全文 */
export async function textOf(o) { if (o.kind === 'textbook') return (o.parts || []).map((x) => x.text).join('\n\n'); if (o.kind !== 'note') return o.note || o.content || o.title || ''; const { blocksToText } = await import('../../fmt/blocks.mjs'); return blocksToText(o.blocks || [], { sep: '\n' }); }

export function paperForm({ source = 'bank', o = null } = {}) { return sheet(({ close }) => html`<${Form} close=${close} source=${source} first=${o} />`, { title: '出一份題目' }).done; }
function Form({ close, source, first }) {
  const g = goals()[0], [s, setS] = useState({ source, lang: g?.lang || 'ja', level: g?.level || 'N5', skills: [], count: 10, timed: false, text: '', ids: first ? [first.id] : [] }), set = (p) => setS((x) => ({ ...x, ...p })), [busy, setBusy] = useState(false), [err, setErr] = useState(''), ctl = useState(() => new AbortController())[0];
  const minutes = s.count, picked = s.ids.map((id) => store.get(id)).filter(Boolean), ok = s.source === 'bank' || (s.source === 'mine' ? picked.length : s.text.trim().length > 20), ai = aiReady('extract');
  const start = async () => {
    setBusy(true); setErr(''); try {
      if (s.source === 'bank') await fromBank({ lang: s.lang, level: s.level, skills: s.skills.length ? s.skills : TESTABLE, count: s.count, minutes: s.timed ? minutes : null });
      else { const text = s.source === 'mine' ? (await Promise.all(picked.map(textOf))).join('\n\n') : s.text; await fromText({ text, count: s.count, title: picked[0]?.title || '貼上的文字', courseId: picked[0]?.courseId, signal: ctl.signal }); } close(true);
    } catch (e) { if (e.name !== 'AbortError') setErr(e.message); setBusy(false); }
  };
  if (busy && ai && s.source !== 'bank') return html`<div class="ac-wait"><${Spinner} /><p>正在讀內容、出題目…</p><${Btn} onClick=${() => { ctl.abort(); setBusy(false); close(); }}>停止</${Btn}></div>`;
  return html`<div class="cz-form">
    <${Options} label="從哪裡出題" cols=${3} value=${s.source} onChange=${(v) => set({ source: v })} options=${[{ v: 'bank', label: '語言題庫', icon: 'languages' }, { v: 'mine', label: '筆記、教材', icon: 'notebook-text' }, { v: 'text', label: '貼上文字', icon: 'clipboard' }]} />
    ${s.source === 'bank' && html`<${Field} label="語言"><${Seg} block label="語言" value=${s.lang} options=${Object.values(LANGS).map((l) => ({ v: l.id, label: l.name }))} onChange=${(lang) => set({ lang, level: goals().find((x) => x.lang === lang)?.level || LANGS[lang].levels[0] })} /></${Field}>
      <${Field} label="級數"><div class="cz-chips">${LANGS[s.lang].levels.map((lv) => html`<${Chip} key=${lv} on=${s.level === lv} onClick=${() => set({ level: lv })}>${levelName(s.lang, lv)}</${Chip}>`)}</div></${Field}>
      <${Field} label="題型"><div class="cz-chips"><${Chip} on=${!s.skills.length} onClick=${() => set({ skills: [] })}>全部</${Chip}>${TESTABLE.map((k) => html`<${Chip} key=${k} icon=${SKILLS[k].icon} on=${s.skills.includes(k)} onClick=${() => set({ skills: s.skills.includes(k) ? s.skills.filter((x) => x !== k) : [...s.skills, k] })}>${SKILLS[k].name}</${Chip}>`)}</div></${Field}>`}
    ${s.source === 'mine' && html`<${Field} label="哪一份"><div class="cz-chips">${picked.map((o) => html`<${Chip} key=${o.id} icon=${o.kind === 'note' ? 'notebook-text' : 'book-open'} onRemove=${() => set({ ids: s.ids.filter((x) => x !== o.id) })}>${o.title || '未命名'}</${Chip}>`)}<${Btn} icon="plus" onClick=${async (e) => { const o = await pickObject(e.currentTarget, { kinds: ['note', 'textbook'], title: '選筆記或教材' }); if (o) set({ ids: [...new Set([...s.ids, o.id])] }); }}>${picked.length ? '再選一份' : '選筆記或教材'}</${Btn}></div></${Field}>`}
    ${s.source === 'text' && html`<${Field} label="內容"><${Area} rows=${6} max=${260} value=${s.text} onInput=${(text) => set({ text })} placeholder="貼上課文、講義或你的整理" /></${Field}>`}
    <${Field} label="幾題"><${Seg} block label="題數" value=${s.count} options=${[5, 10, 20, 30].map((v) => ({ v, label: v + ' 題' }))} onChange=${(count) => set({ count })} /></${Field}>
    ${s.source === 'bank' ? html`<${Field} label="方式"><${Seg} block label="方式" value=${s.timed} options=${[{ v: false, label: '練習，邊做邊講解' }, { v: true, label: `模擬考，${minutes} 分鐘` }]} onChange=${(timed) => set({ timed })} /></${Field}>` : html`<p class="cz-dim">${ai ? '由模型出題，每一題都會附上原文的出處。' : '還沒接上模型，會用原文挖空出題，答案都在原文裡。'}</p>`}
    ${err && html`<${Note} tone="warn">${err}</${Note}>`}
    <${Btn} kind="primary" size="l" block busy=${busy} disabled=${!ok} onClick=${start}>開始</${Btn}></div>`;
}
