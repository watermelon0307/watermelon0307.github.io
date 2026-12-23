// 口語練習與模擬面試：和芝芝老師一來一往，結束給一份回饋。要有模型才能對話。
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { fmtShort, nowISO } from '../../core/time.mjs';
import { canListen, listen, listening, speak, stopSpeak } from '../../core/speech.mjs';
import { Session, aiReady, complete } from '../../ai/agent.mjs';
import { wrapData } from '../../ai/context.mjs';
import { Area, Btn, Chip, Empty, Field, IconBtn, Input, List, Note, Options, Row, Section, Seg, Spinner, confirm, cx, toast } from './kit.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { Say, Sub, useStudyClock } from './bits.mjs';
import { LANGS, levelName } from './bank/index.mjs';
import { Feedback, checkFeedback, feedbackPrompt } from './feedback.mjs';
import { goals } from './data.mjs';

const TOPICS = ['自我介紹', '在餐廳點餐', '問路', '看醫生', '聊週末做了什麼', '打工第一天', '跟房東說東西壞了'], BEGIN = '（開始）';
const TTS = (l) => LANGS[l]?.tts || 'zh-TW', NAME = (l) => LANGS[l]?.name || '中文';
/** 角色只聊這一件事，不改使用者的資料，所以這段對話不給工具 */
export function rolePrompt(t) {
  if (t.mode === 'interview') return `你是「${t.topic}」的面試官，用${NAME(t.lang)}面試。一次只問一題，一共問 ${t.count} 題：先從自我介紹開始，接著依他的回答追問，或換一個這個職位（或學校）真的會問的問題。每次先用一句話回應他剛才說的內容，再問下一題。過程中不要評分、不要給建議、不要替他回答。問完 ${t.count} 題後，用一句話謝謝他，並說「面試到這裡」。收到「${BEGIN}」就開始問第一題。`;
  return `你在陪一位學${NAME(t.lang)}的人練口說${t.level ? `，程度大約 ${levelName(t.lang, t.level)}` : ''}。情境：${t.topic}。你演情境裡的另一個人，全程用${NAME(t.lang)}，每次只說一到兩句，用字配合他的程度，最後問一個問題讓他接下去。他說錯時，用正確的說法自然地重說一遍就好，不要停下來上課。他用中文說不知道怎麼講時，給他一句可以照著說的${NAME(t.lang)}。收到「${BEGIN}」就先開口。`;
}
export const textOf = (m) => (m.role === 'user' ? m.text : m.parts.filter((p) => p.t === 'text').map((p) => p.text).join('\n')).trim();

function Setup() {
  const pane = usePane(), g = goals()[0], [s, setS] = useState({ mode: 'talk', lang: g?.lang || 'ja', topic: TOPICS[0], own: '', job: '', count: 5, ilang: 'zh' }), set = (p) => setS({ ...s, ...p }), ready = aiReady('chat'), old = store.all('talk').filter((t) => t.mode !== 'write').slice().sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)), iv = s.mode === 'interview', topic = iv ? s.job.trim() : s.own.trim() || s.topic;
  const start = () => { const lang = iv ? s.ilang : s.lang, t = store.create('talk', { title: iv ? `面試：${topic}` : `${NAME(lang)}：${topic}`, mode: s.mode, lang, level: iv ? null : goals().find((x) => x.lang === lang)?.level || null, topic, count: s.count, lines: [], used: 0 }, { label: '開始一段練習' }); pane.go('#/academy/talk/' + t.id); };
  return html`<${Sub} title="口語與面試" foot=${ready && html`<${Btn} kind="primary" size="l" block disabled=${!topic} onClick=${start}>開始${iv ? '面試' : '練習'}</${Btn}>`}>
    ${!ready ? html`<${Empty} art=${html`<${Chizu} state="think" size=${120} label="" />`} title="要先接上模型" text="對話練習需要模型來扮演對方。沒有模型時，可以先到語言頁練跟讀，那個不用模型。" action=${html`<div class="ac-two"><${Btn} kind="primary" size="l" onClick=${() => pane.go('#/agents/models')}>接上模型</${Btn}><${Btn} size="l" onClick=${() => pane.go(`#/academy/lang/${s.lang}/${g?.level || LANGS[s.lang].levels[0]}/speaking`)}>練跟讀</${Btn}></div>`} />`
      : html`<div class="cz-form"><${Options} label="練哪一種" cols=${2} value=${s.mode} onChange=${(mode) => set({ mode })} options=${[{ v: 'talk', label: '口語練習', icon: 'messages-square' }, { v: 'interview', label: '模擬面試', icon: 'briefcase' }]} />
      ${iv ? html`<${Field} label="面試什麼"><${Input} auto value=${s.job} onInput=${(job) => set({ job })} placeholder="例如：日商行政助理、某大學外文系" /></${Field}><${Field} label="用什麼語言"><${Seg} block label="語言" value=${s.ilang} options=${[{ v: 'zh', label: '中文' }, ...Object.values(LANGS).map((l) => ({ v: l.id, label: l.name }))]} onChange=${(ilang) => set({ ilang })} /></${Field}><${Field} label="問幾題"><${Seg} block label="題數" value=${s.count} options=${[3, 5, 8].map((v) => ({ v, label: v + ' 題' }))} onChange=${(count) => set({ count })} /></${Field}>`
        : html`<${Field} label="語言"><${Seg} block label="語言" value=${s.lang} options=${Object.values(LANGS).map((l) => ({ v: l.id, label: l.name }))} onChange=${(lang) => set({ lang })} /></${Field}><${Field} label="情境"><div class="cz-chips">${TOPICS.map((t) => html`<${Chip} key=${t} on=${!s.own.trim() && s.topic === t} onClick=${() => set({ topic: t, own: '' })}>${t}</${Chip}>`)}</div></${Field}><${Field} label="或自己寫一個"><${Input} value=${s.own} onInput=${(own) => set({ own })} placeholder="例如：打電話改預約時間" /></${Field}>`}</div>`}
    ${old.length > 0 && html`<${Section} title="之前的練習"><${List}>${old.slice(0, 20).map((t) => html`<${Row} key=${t.id} icon=${t.mode === 'interview' ? 'briefcase' : 'messages-square'} title=${t.title} sub=${`${fmtShort(t.createdAt)}・${t.feedback ? '有回饋' : '還沒結束'}`} href=${'#/academy/talk/' + t.id} />`)}</${List}></${Section}>`}</${Sub}>`;
}
const toMessage = (l, i) => (l.who === 'me' ? { id: 'u' + i, role: 'user', text: l.text, images: [], refs: [], at: l.at } : { id: 'a' + i, role: 'ai', parts: [{ t: 'text', id: 't' + i, text: l.text }], at: l.at, state: 'done' });
function Live({ t }) {
  const pane = usePane(), [text, setText] = useState(''), [aloud, setAloud] = useState(t.lang !== 'zh'), [busy, setBusy] = useState(false), end = useRef(), rec = useRef(null), who = 'ac-talk', on = listening.value?.who === who, ready = aiReady('chat');
  const s = useMemo(() => { const x = new Session({ persona: 'teacher', save: false, use: 'chat', over: { prompt: rolePrompt(t), tools: { mode: 'none' } } }); x.messages.value = t.lines.length ? [toMessage({ who: 'me', text: BEGIN }, 'x'), ...t.lines.map(toMessage)] : []; return x; }, [t.id]);
  const list = s.messages.value.filter((m) => m.text !== BEGIN), last = list.at(-1), wait = s.busy.value; useStudyClock({ title: t.title, lang: LANGS[t.lang] ? t.lang : null, ref: t.id });
  const keep = () => store.update(t.id, { lines: s.messages.peek().filter((m) => m.text !== BEGIN).map((m) => ({ who: m.role === 'user' ? 'me' : 'ai', text: textOf(m), at: m.at })).filter((l) => l.text) }, { undo: false });
  const send = async (v) => { stopSpeak(); const m = await s.send(v); keep(); const say = m?.state === 'done' && textOf(m); if (say && aloud) speak(say, { id: 'ac-ai', lang: TTS(t.lang) }).catch(() => {}); };
  useEffect(() => { if (!t.lines.length && ready) send(BEGIN); return () => { s.stop(); rec.current?.stop(); stopSpeak(); }; }, [t.id]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [list.length, last && textOf(last)]);
  const mic = async () => { if (on) return rec.current?.stop(); stopSpeak(); try { const base = text ? text + ' ' : ''; rec.current = await listen({ lang: TTS(t.lang), who, continuous: true, onText: (v) => setText(base + v) }); await rec.current.done; } catch (e) { toast(e.message, { tone: 'bad' }); } };
  const go = () => { const v = text.trim(); if (!v || wait) return; rec.current?.stop(); setText(''); send(v); };
  const finish = async () => { const mine = list.filter((m) => m.role === 'user').map(textOf); if (!mine.length) { store.remove(t.id, { label: '不留這段練習' }); return pane.go('#/academy/talk'); } stopSpeak(); setBusy(true); try { const d = await complete({ use: 'write', json: true, prompt: feedbackPrompt({ kind: t.mode, lang: t.lang, level: t.level, topic: t.topic }) + '\n\n' + wrapData('逐字稿', list.map((m) => `${m.role === 'user' ? '我' : '對方'}：${textOf(m)}`).join('\n')) }); store.update(t.id, { feedback: checkFeedback(d, mine.join('\n')), endedAt: nowISO() }, { undo: false }); } catch (e) { toast(e.message, { tone: 'bad' }); } setBusy(false); };
  if (busy) return html`<${Sub} title=${t.title}><div class="ac-wait"><${Spinner} /><p>正在整理回饋…</p></div></${Sub}>`;
  return html`<${Sub} title=${t.title} sub=${t.mode === 'interview' ? `一共 ${t.count} 題` : t.level ? levelName(t.lang, t.level) : ''} actions=${html`<${Btn} size="s" disabled=${wait || !list.length} onClick=${finish}>${pane.size === 'narrow' ? '結束' : '結束，看回饋'}</${Btn}>`} more=${[{ label: '把對方的話唸出來', checked: aloud, run: () => { if (aloud) stopSpeak(); setAloud(!aloud); } }]}
    foot=${html`<form class="ac-tf" onSubmit=${(e) => { e.preventDefault(); go(); }}>${canListen() && html`<${IconBtn} n=${on ? 'square' : 'mic'} on=${on || undefined} label=${on ? '說完了' : '用說的'} onClick=${mic} />`}<${Area} rows=${1} max=${140} value=${text} onInput=${setText} onEnter=${go} placeholder=${on ? '在聽了，請說' : `用${NAME(t.lang)}回答`} aria-label="你的回答" /><${IconBtn} n=${wait ? 'square' : 'arrow-up'} kind="primary" label=${wait ? '停止' : '送出'} onClick=${() => (wait ? s.stop() : go())} /></form>`}>
    ${!ready && html`<${Note} tone="warn">現在連不到模型，接上後就能繼續。</${Note}>`}
    <div class="ac-talk" aria-live="polite">${list.map((m) => { const v = textOf(m); return html`<div key=${m.id} class=${cx(m.role === 'user' ? 'is-me' : 'is-ai')}>${v ? html`<p lang=${t.lang}>${v}</p>` : m.state === 'run' && html`<p class="is-wait"><${Spinner} size=${16} /></p>`}${m.role === 'ai' && v && m.state !== 'run' && html`<${Say} text=${v} lang=${t.lang} id=${m.id} size="s" />`}${m.state === 'error' && html`<${Note} tone="bad" action=${html`<${Btn} size="s" onClick=${async () => { await s.retry(); keep(); }}>再試一次</${Btn}>`}>${m.error?.message || '沒有回應'}</${Note}>`}</div>`; })}<i ref=${end}></i></div></${Sub}>`;
}
function Done({ t }) {
  const pane = usePane(), more = [{ label: '刪除', icon: 'trash', danger: true, run: async () => { if (await confirm({ title: '刪除這段練習？', text: '逐字稿和回饋會一起刪除，30 天內可以放回來。', ok: '刪除', danger: true })) { store.remove(t.id, { label: '刪除一段練習' }); pane.go('#/academy/talk'); toast('已刪除', { undo: true }); } } }];
  return html`<${Sub} title=${t.title} sub=${fmtShort(t.createdAt)} more=${more} foot=${html`<${Btn} kind="primary" size="l" block onClick=${() => pane.go('#/academy/talk')}>再練一次</${Btn}>`}><${Feedback} f=${t.feedback} /><${Section} title="逐字稿"><div class="ac-talk is-old">${t.lines.map((l, i) => html`<div key=${i} class=${l.who === 'me' ? 'is-me' : 'is-ai'}><p lang=${t.lang}>${l.text}</p></div>`)}</div></${Section}></${Sub}>`;
}
export default function Talk({ id }) {
  const pane = usePane(), t = id && store.get(id); if (!id) return html`<${Setup} />`;
  if (!t || t.deletedAt || t.kind !== 'talk') return html`<${Sub} title="練習"><${Empty} icon="messages-square" title="找不到這段練習" action=${html`<${Btn} onClick=${() => pane.go('#/academy/talk')}>回口語與面試</${Btn}>`} /></${Sub}>`;
  if (t.mode === 'write') return html`<${Sub} title=${t.title} sub=${fmtShort(t.createdAt)}><p class="ac-sample" lang=${t.lang}>${t.lines[0]?.text}</p>${t.feedback ? html`<${Feedback} f=${t.feedback} />` : html`<p class="ac-none">還沒有回饋。</p>`}</${Sub}>`;
  return t.feedback ? html`<${Done} t=${t} />` : html`<${Live} key=${t.id} t=${t} />`;
}
