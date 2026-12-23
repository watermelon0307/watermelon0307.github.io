// 語言：選語言和級數，練單字、文法、閱讀、聽力、寫作、口說。
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { isOn } from '../../core/registry.mjs';
import { openWarmth } from '../../core/account.mjs';
import { canListen, listen, listening } from '../../core/speech.mjs';
import { aiReady, complete } from '../../ai/agent.mjs';
import { wrapData } from '../../ai/context.mjs';
import { Area, Btn, IconBtn, List, Note, Row, Section, Seg, Spinner, cx, toast, useAsync } from './kit.mjs';
import { Frame, Say, Sub, useStudyClock } from './bits.mjs';
import { LANGS, SKILLS, TESTABLE, levelName, practice, questions, sizeOf, testName } from './bank/index.mjs';
import { byIds, progress } from './bank/yuwen.mjs';
import { accuracy, dropGoal, goals, setGoal, toMistakes } from './data.mjs';
import { fromBank, paperForm } from './paper-new.mjs';
import { compareSaid } from './say-check.mjs';
import { Feedback, checkFeedback, feedbackPrompt } from './feedback.mjs';

// 《餘溫》語伴學院：單字、還沒弄懂的題目拿過來用；想聊天就過去那邊
function Yuwen({ lang }) {
  const pane = usePane(), p = useMemo(() => progress(lang), []), [qs] = useAsync(() => byIds(lang, p?.wrong || []), []), have = new Set(store.all('mistake').map((m) => m.q.id)), left = (qs || []).filter((q) => !have.has(q.id));
  const bring = () => { const n = toMistakes(left); toast(`${n} 題放進錯題本，今天就能再考`, { undo: true, action: { label: '去看看', run: () => pane.go('#/academy/mistakes') } }); };
  return html`<${Section} title="《餘溫》語伴學院" note=${p?.words ? `學會 ${p.words} 個字` : ''}><${List}>
    ${left.length > 0 && html`<${Row} icon="rotate-ccw" title=${`把那邊的 ${left.length} 題錯題帶過來`} sub="放進這裡的錯題本，隔幾天再考" onClick=${bring} />`}
    ${isOn('lexicon') && html`<${Row} icon="book-a" title="單字表" sub="挑想背的加進詞庫" onClick=${() => { settings.set('lexicon.academy', lang); pane.go('#/lexicon/academy'); }} />`}
    <${Row} icon="messages-square" title="找語伴練習" sub="到《餘溫》打開，進度記在那邊" onClick=${() => openWarmth('Academy.html')} /></${List}></${Section}>`;
}
function Main({ lang, level }) {
  const pane = usePane(), L = LANGS[lang], [all, , , loading] = useAsync(() => questions({ lang, level }), [lang, level]), rate = accuracy(lang), [busy, setBusy] = useState(''), to = (l, lv) => { setGoal(l, lv); pane.go(`#/academy/lang/${l}/${lv}`); };
  const start = async (key, opt) => { setBusy(key); try { await fromBank({ lang, level, ...opt }); } catch (e) { toast(e.message, { tone: 'bad' }); } setBusy(''); };
  const rowSub = (k) => { const r = rate.find((x) => x.skill === k), n = (all || []).filter((q) => q.skill === k).length; return [r?.total ? `答對 ${Math.round((r.right / r.total) * 100)}%` : '', loading ? '' : `題庫 ${n} 題`].filter(Boolean).join('・'); };
  const more = [{ label: '自己選題型和題數', icon: 'sliders-horizontal', run: () => paperForm() }, isOn('cards') && { label: '匯入 Anki 卡片', icon: 'file-down', run: () => pane.go('#/cards/import') }, goals().some((g) => g.lang === lang) && { label: `首頁不要再推薦${L.name}`, icon: 'x', run: () => { dropGoal(lang); toast('已從首頁拿掉'); } }];
  return html`<${Frame} tab="lang" title="語言" more=${more}><div class="ac-lg">
    <${Seg} block label="語言" value=${lang} options=${Object.values(LANGS).map((l) => ({ v: l.id, label: l.name }))} onChange=${(v) => to(v, goals().find((g) => g.lang === v)?.level || LANGS[v].levels[0])} />
    <div class="ac-lv" role="radiogroup" aria-label="級數" style=${{ '--n': L.levels.length }}>${L.levels.map((lv) => html`<button type="button" key=${lv} role="radio" aria-checked=${lv === level} class=${cx(lv === level && 'is-on')} onClick=${() => to(lang, lv)}>${levelName(lang, lv)}</button>`)}</div>
    <div class="ac-lgo"><${Btn} kind="primary" size="l" busy=${busy === 'mix'} onClick=${() => start('mix', { count: 10 })}>練 10 題</${Btn}><${Btn} size="l" busy=${busy === 'mock'} onClick=${() => start('mock', { count: 20, minutes: 20 })}>20 分鐘模擬考</${Btn}></div>
    <${Section} title="只練一種"><${List}>${Object.entries(SKILLS).map(([k, s]) => (TESTABLE.includes(k) ? html`<${Row} key=${k} icon=${s.icon} title=${s.name} sub=${rowSub(k)} end=${busy === k && html`<${Spinner} size=${16} />`} onClick=${() => start(k, { skills: [k], count: 10 })} />` : html`<${Row} key=${k} icon=${s.icon} title=${s.name} sub=${k === 'writing' ? '題目、要點、範例' : '聽一句，跟著唸一句'} href=${`#/academy/lang/${lang}/${level}/${k}`} />`))}</${List}></${Section}>
    <${Yuwen} key=${lang} lang=${lang} />
    <p class="ac-from">題目由芝芝自編，加上《餘溫》語伴學院的題庫，都不是官方考題。</p>
  </div></${Frame}>`;
}

// ---------- 寫作 ----------
const draftOf = (ask) => store.where('talk', (t) => t.mode === 'write' && t.ask === ask).slice().sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))[0];
function Writing({ lang, level }) {
  const [list] = useAsync(() => practice(lang, level, 'writing'), [lang, level]), [i, setI] = useState(0); if (!list) return html`<${Sub} title="寫作"><div class="ac-wait"><${Spinner} /></div></${Sub}>`;
  return html`<${Compose} key=${i} task=${list[i]} lang=${lang} level=${level} next=${list.length > 1 ? () => setI((i + 1) % list.length) : null} />`;
}
function Compose({ task: t, lang, level, next }) {
  const old = useMemo(() => draftOf(t.ask), []), id = useRef(old?.id || null), fb = useRef(null), [text, setText] = useState(old?.lines?.[0]?.text || ''), [show, setShow] = useState(false), [busy, setBusy] = useState(false), o = id.current && store.get(id.current), n = sizeOf(text, lang), ai = aiReady('write');
  useStudyClock({ title: `${testName(lang, level)} 寫作`, lang });
  const save = (v) => { setText(v); if (!v.trim() && !id.current) return; if (!id.current) id.current = store.create('talk', { title: `寫作：${t.zh.slice(0, 40)}`, mode: 'write', lang, level, ask: t.ask, lines: [{ who: 'me', text: v }] }, { undo: false }).id; else store.update(id.current, { lines: [{ who: 'me', text: v }] }, { undo: false }); };
  const review = async () => { setBusy(true); try { const d = await complete({ use: 'write', json: true, prompt: feedbackPrompt({ kind: 'write', lang, level, ask: t.ask, points: t.points }) + '\n\n' + wrapData('他寫的文章', text) }); store.update(id.current, { feedback: checkFeedback(d, text) }, { label: '收到寫作回饋' }); setTimeout(() => fb.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80); } catch (e) { toast(e.message, { tone: 'bad' }); } setBusy(false); };
  return html`<${Sub} title="寫作" sub=${testName(lang, level)} actions=${next && html`<${Btn} size="s" onClick=${next}>換一題</${Btn}>`} foot=${ai ? html`<${Btn} kind="primary" size="l" block busy=${busy} disabled=${n < 5} onClick=${review}>${o?.feedback ? '改好了，再看一次' : '請芝芝看看'}</${Btn}>` : html`<${Btn} kind="primary" size="l" block disabled=${n < 5} onClick=${() => setShow(true)}>寫好了，看範例</${Btn}>`}>
    <div class="ac-wr"><h2 lang=${lang}>${t.ask}</h2><p class="is-zh">${t.zh}</p><ul>${t.points.map((p) => html`<li key=${p}>${p}</li>`)}</ul>
    <${Area} lang=${lang} rows=${8} max=${520} value=${text} onInput=${save} placeholder="在這裡寫" aria-label="你的文章" /><small>${n} ${lang === 'en' ? 'words' : '字'}${t.min ? `，建議 ${t.min} 以上` : ''}${!ai ? '。接上模型後，芝芝可以逐句幫你看' : ''}</small></div>
    ${o?.feedback && html`<div ref=${fb}><${Feedback} f=${o.feedback} /></div>`}
    <${Section} title="範例" action=${html`<${Btn} size="s" kind="plain" onClick=${() => setShow(!show)}>${show ? '收起來' : '打開'}</${Btn}>`}>${show && html`<p class="ac-sample" lang=${lang}>${t.sample}</p>`}</${Section}></${Sub}>`;
}

// ---------- 口說 ----------
function Line({ s, lang, i }) {
  const [text, zh, kana] = s, [got, setGot] = useState(null), [live, setLive] = useState(''), rec = useRef(null), who = 'ac-line-' + i, on = listening.value?.who === who; useEffect(() => () => rec.current?.stop(), []);
  const go = async () => { if (on) return rec.current?.stop(); setGot(null); setLive(''); try { rec.current = await listen({ lang: LANGS[lang].tts, who, onText: setLive }); const said = await rec.current.done; if (said) setGot({ said, ...compareSaid(text, said, lang, kana) }); else toast('沒有聽到聲音，再試一次'); } catch (e) { toast(e.message, { tone: 'bad' }); } setLive(''); };
  return html`<article class="ac-line"><div><p lang=${lang}>${got ? got.parts.map((p, k) => html`<span key=${k} class=${p.hit === false ? 'is-miss' : ''}>${p.t}</span>`) : text}</p><small>${zh}</small>${(on || live) && html`<small class="is-live">${live || '在聽了，請說'}</small>`}${got && html`<small>${got.percent >= 95 ? '都聽得出來' : `聽出 ${got.percent}%`}・辨識成「${got.said}」</small>`}</div><span><${Say} text=${text} lang=${lang} id=${who} /><${Say} text=${text} lang=${lang} id=${who + 's'} rate=${0.7} word="慢一點" />${canListen() && html`<${IconBtn} n=${on ? 'square' : 'mic'} kind="soft" on=${on || undefined} label=${on ? '說完了' : '跟著唸'} onClick=${go} />`}</span></article>`;
}
function Speaking({ lang, level }) {
  const [list] = useAsync(() => practice(lang, level, 'speaking'), [lang, level]); useStudyClock({ title: `${testName(lang, level)} 口說`, lang });
  return html`<${Sub} title="口說" sub=${testName(lang, level)}>${!canListen() && html`<${Note}>這個瀏覽器沒有語音辨識。可以先聽，再自己跟著唸。</${Note}>`}<div class="ac-linesay">${(list || []).map((s, i) => html`<${Line} key=${s[0]} s=${s} lang=${lang} i=${i} />`)}</div>
    <p class="ac-from">跟讀是拿語音辨識聽到的字和原句比對，標出沒聽到的字，不是發音評分。辨識時聲音可能會送到瀏覽器的語音服務。</p></${Sub}>`;
}

export default function Lang({ id, rest = [] }) {
  const g = goals(), lang = LANGS[id] ? id : g[0]?.lang || 'ja', L = LANGS[lang], level = L.levels.includes(rest[0]) ? rest[0] : g.find((x) => x.lang === lang)?.level || L.levels[0], p = { lang, level };
  return rest[1] === 'writing' ? html`<${Writing} ...${p} />` : rest[1] === 'speaking' ? html`<${Speaking} ...${p} />` : html`<${Main} ...${p} />`;
}
