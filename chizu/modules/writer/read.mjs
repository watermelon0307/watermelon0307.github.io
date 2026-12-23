// 念給我聽、讀劇：一句一句念，誰的台詞用誰的聲音；選了「我來念」的角色會留白讓你自己說。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { speak, stopSpeak, canSpeak, voices } from '../../core/speech.mjs';
import { sheet, menu, Btn, IconBtn, Slider, Note, Chip, useAsync, cx } from '../../core/ui.mjs';
import { countText, plainOf } from './count.mjs';
import { partsOf, partName } from './data.mjs';
import { childrenOf } from './tree.mjs';
import { speechOf } from './script/format.mjs';

const PITCH = [1, 0.78, 1.25, 0.9, 1.12, 0.68, 1.4, 1.05], TALK = '對話';
/** 小說：引號裡的用另一個聲音 */
export function novelLines(blocks) {
  const out = []; for (const b of blocks || []) for (const m of plainOf(b).matchAll(/「[^」]*」|[^「]+/g)) { const text = m[0].trim(); if (/[\p{L}\p{N}]/u.test(text)) out.push({ id: b.id, who: text[0] === '「' ? TALK : '', text: text.replace(/^「|」$/g, ''), note: '' }); }
  return out;
}
export const linesFor = (book, parts, part) => (book.style === 'short' ? (part.shots || []).filter((s) => s.say?.trim()).map((s) => ({ id: s.id, who: '', text: s.say, note: '' })) : book.form === 'script' ? speechOf(part.blocks) : novelLines([part, ...childrenOf(parts, part.id)].flatMap((p) => p.blocks)));
function Reader({ id, partId }) {
  const book = store.get(id), parts = partsOf(id), part = parts.find((p) => p.id === partId), lines = linesFor(book, parts, part), script = book.form === 'script', roles = [...new Set(lines.map((l) => l.who))], [i, setI] = useState(0), [on, setOn] = useState(false), [mute, setMute] = useState(new Set()), [bad, setBad] = useState(''), run = useRef(0), box = useRef(), [pool] = useAsync(voices, []), rate = settings.get('voice.rate', 1);
  const zh = (pool || []).filter((v) => /^(?:zh|cmn|yue)/i.test(v.lang)), pick = (who) => { const set = book.voices?.[who], k = Math.max(0, roles.indexOf(who)); return { voice: set?.voice || zh[k % Math.max(1, zh.length)]?.voiceURI, pitch: set?.pitch ?? PITCH[k % PITCH.length] }; }, live = useRef(); live.current = { pick, mute, lines };
  const stop = () => { run.current++; stopSpeak(); setOn(false); };
  const play = async (from = i) => {
    const me = ++run.current; stopSpeak(); setOn(true); setBad('');
    try { for (let k = from; k < live.current.lines.length; k++) { if (run.current !== me) return; setI(k); const l = live.current.lines[k]; if (live.current.mute.has(l.who)) await new Promise((ok) => setTimeout(ok, 700 + countText(l.text).bare / 4 * 1000)); else await speak(l.text, { id: 'writer', rate: settings.peek('voice.rate', 1), ...live.current.pick(l.who) }); } if (run.current === me) { setOn(false); setI(0); } } catch (e) { if (run.current === me) { setOn(false); setBad(e.message); } }
  };
  useEffect(() => () => { run.current++; stopSpeak(); }, []); useEffect(() => { box.current?.children[i]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [i]);
  // 有些裝置有朗讀功能、卻一個聲音都沒裝：不會出錯也不會有聲音，要自己發現
  useEffect(() => { if (!on) return undefined; const t = setTimeout(async () => { if (!speechSynthesis.speaking && !(await voices()).length) { stop(); setBad('這台裝置還沒有可以用的聲音。到系統設定找「朗讀」或「語音」，下載一個中文的再試。'); } }, 1500); return () => clearTimeout(t); }, [on]);
  const setVoice = (who, patch) => store.update(id, { voices: { ...store.peek(id).voices, [who]: { ...pick(who), ...patch } } }, { label: '換聲音', undo: false }), nameOf = (w) => w || '旁白';
  const tune = (e, who) => menu(e, [script && who && { label: '這個角色我來念', icon: 'mic', checked: mute.has(who), run: () => { const s = new Set(mute); if (!s.delete(who)) s.add(who); setMute(s); } }, { label: '聽聽看', icon: 'play', run: () => { stop(); speak(who ? `我是${who}。` : '從前從前。', { id: 'try', ...pick(who) }).catch((x) => setBad(x.message)); } }, zh.length > 1 && { label: '換聲音', icon: 'audio-lines', sub: zh.slice(0, 16).map((v) => ({ label: v.name.replace(/^(?:Microsoft|Google)\s+/i, ''), checked: pick(who).voice === v.voiceURI, run: () => setVoice(who, { voice: v.voiceURI }) })) }, { label: '聲音高一點', icon: 'arrow-up', run: () => setVoice(who, { pitch: Math.min(2, pick(who).pitch + 0.12) }) }, { label: '聲音低一點', icon: 'arrow-down', run: () => setVoice(who, { pitch: Math.max(0.3, pick(who).pitch - 0.12) }) }].filter(Boolean), { title: nameOf(who) });
  if (!canSpeak()) return html`<${Note} tone="warn">這個瀏覽器沒有朗讀功能，換 Safari 或 Chrome 試試看。</${Note}>`; if (!lines.length) return html`<p class="wr-quiet">這裡還沒有可以念的內容。</p>`;
  return html`<div class="wr-read">${roles.length > 1 && html`<div class="wr-read-r">${roles.map((w) => html`<${Chip} key=${w} icon=${mute.has(w) ? 'mic' : undefined} on=${mute.has(w)} onClick=${(e) => tune(e.currentTarget, w)}>${nameOf(w)}</${Chip}>`)}</div>`}${bad && html`<${Note} tone="bad">${bad}</${Note}>`}
    <ol ref=${box}>${lines.map((l, k) => html`<li key=${k} class=${cx(k === i && 'is-on', !l.who && 'is-say')}><button type="button" onClick=${() => play(k)}>${script && l.who && html`<b>${l.who}</b>`}<span>${l.note && html`<i>（${l.note}）</i>`}${l.text}</span></button></li>`)}</ol>
    <footer><${IconBtn} n="skip-back" label="上一句" onClick=${() => (on ? play(Math.max(0, i - 1)) : setI(Math.max(0, i - 1)))} /><${Btn} kind="primary" size="l" icon=${on ? 'pause' : 'play'} onClick=${() => (on ? stop() : play(i))}>${on ? '停一下' : i ? '繼續' : '開始念'}</${Btn}><${IconBtn} n="skip-forward" label="下一句" onClick=${() => { const k = Math.min(lines.length - 1, i + 1); if (on) play(k); else setI(k); }} /><${Slider} label="速度" min=${0.6} max=${1.8} step=${0.1} value=${rate} onChange=${(v) => settings.set('voice.rate', Math.round(v * 10) / 10)} format=${(v) => (+v).toFixed(1) + ' 倍'} /></footer></div>`;
}
export const openRead = (book, part) => sheet(() => html`<${Reader} id=${book.id} partId=${part.id} />`, { title: book.form === 'script' ? '讀劇' : '念給我聽', sub: book.form === 'article' ? undefined : partName(book, part), size: 'm', cls: 'is-wr-read' }).done;
