// 即時字幕：上面是對方說的，下面是翻譯。可以放大到全畫面給對面的人看。
import { html, signal, useEffect, useLayoutEffect, useRef, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { stopSpeak } from '../../core/speech.mjs';
import { Btn, Empty, Icon, IconBtn, copyText, cx, loadCSS, toast } from '../../core/ui.mjs';
import { translate } from '../translate/engine.mjs';
import { langOf, nameOfLang } from '../translate/langs.mjs';
import { Closed, LangPick } from '../translate/parts.mjs';
import { micKey } from './dictate.mjs';
import { openEar } from './ear.mjs';
import { takeMic } from './mic.mjs';
import { Shell } from './shell.mjs';
import { clean, finish } from './tidy.mjs';
import { useWhere } from './where.mjs';
loadCSS(new URL('../translate/style.css', import.meta.url).href);

/** 字幕：lines 一句一句 { id, text, tr, bad }，tail 還在說的、tailTr 它的翻譯，none 沒有可以翻的方式 */
export const caps = signal({ lines: [], tail: '', tailTr: '', on: false, none: false }), stage = signal(null);     // stage：null 或 { flip }
const set = (p) => { caps.value = { ...caps.peek(), ...p }; }, one = (id, p) => set({ lines: caps.peek().lines.map((l) => (l.id === id ? { ...l, ...p } : l)) });
let ear = null, quick = false, timer = 0, turn = 0, asked = '';
async function put(id, text, from, to) { try { const r = await translate({ text, from, to, tone: 'casual', onText: (tr) => one(id, { tr }) }); quick = r.by.way !== 'model'; one(id, { tr: r.text }); } catch (e) { if (e.code === 'none') set({ none: true }); one(id, { bad: e.code === 'none' ? '' : e.message, tr: '' }); } }
/** 還沒說完的先翻一次，只在這台裝置上翻得動時才做；模型要花錢，等一句說完再翻 */
function peek(text, from, to) { clearTimeout(timer); if (!quick || text === asked || text.length < 3) return; timer = setTimeout(async () => { asked = text; const me = ++turn; try { const r = await translate({ text, from, to }); if (me === turn && caps.peek().tail) set({ tailTr: r.text }); } catch { /* 說完那句會再翻 */ } }, 350); }
async function begin(from, to) {
  stopSpeak(); const free = takeMic('captions'); let used = 0, wakeLock = null; set({ on: true, none: false, tail: '', tailTr: '' }); quick = false; try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { /* 沒有就算了 */ }
  try { ear = await openEar({ who: 'captions', lang: langOf(from)?.speech, onChange: ({ segs, draft }) => { for (; used < segs.length; used++) { const text = finish(clean(segs[used])); if (!text) continue; const id = `${Date.now()}-${used}`; turn++; set({ lines: [...caps.peek().lines, { id, text, tr: '' }].slice(-300), tailTr: '' }); if (!caps.peek().none) put(id, text, from, to); } const tail = draft ? clean(draft) : ''; set({ tail }); if (tail) peek(tail, from, to); } }); await ear.done; } finally { ear = null; free(); clearTimeout(timer); set({ on: false, tail: '', tailTr: '' }); wakeLock?.release?.().catch(() => {}); }
}
const Pair = ({ l }) => html`<li><p class="vc-src" dir="auto">${l.text}</p>${l.bad ? html`<p class="vc-tr is-bad">沒翻成：${l.bad}</p>` : l.tr ? html`<p class="vc-tr" dir="auto">${l.tr}</p>` : null}</li>`;
export default function Captions() {
  const pane = usePane(), c = caps.value, [pair, setPair] = settings.use('voice.captions', { from: 'en', to: 'zh-Hant' }), end = useRef(), where = useWhere(langOf(pair.from)?.speech), can = where.kind !== 'none' && where.kind !== 'shut';
  useEffect(() => () => ear?.stop(), []); useLayoutEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [c.lines, c.tail, c.tailTr]);
  const talk = async () => { if (c.on) return ear?.stop(); try { await begin(pair.from, pair.to); } catch (e) { toast(e.message, { tone: 'warn' }); } }, swap = () => setPair({ from: pair.to, to: pair.from }), pick = (k) => (id) => setPair(id === pair[k === 'from' ? 'to' : 'from'] ? { from: pair.to, to: pair.from } : { ...pair, [k]: id }), whole = () => c.lines.map((l) => [l.text, l.tr].filter(Boolean).join('\n')).join('\n\n');
  const note = async () => { const { createNote } = await import('../notes/data.mjs'), n = await createNote({ title: `${nameOfLang(pair.from)}字幕`, text: whole(), source: 'voice' }, { label: '字幕存成筆記' }); toast('存成筆記了', { undo: true, action: { label: '打開', run: () => pane.go('#/notes/' + n.id) } }); };
  const more = [{ label: '存成筆記', icon: 'notebook-pen', disabled: !c.lines.length, run: note }, { label: '複製全部', icon: 'copy', disabled: !c.lines.length, run: async () => { if (await copyText(whole())) toast('複製好了'); } }, { label: '清掉重來', icon: 'eraser', disabled: !c.lines.length, run: () => set({ lines: [], none: false }) }];
  const show = () => { dispatchEvent(new Event('chizu-voice')); stage.value = { flip: false }; };
  return html`<${Shell} tab="captions" class="vc-cap" more=${more} actions=${html`<${IconBtn} n="maximize" label="放大給對面看" disabled=${!c.on && !c.lines.length} onClick=${show} />`} foot=${html`<div class=${cx('vc-foot', c.on && 'is-hear')}>${!c.on && html`<div class="vc-langs"><${LangPick} label="對方說的語言" value=${pair.from} onChange=${pick('from')} /><${IconBtn} n="arrow-left-right" size="s" label="對調" onClick=${swap} /><${LangPick} label="翻成什麼語言" value=${pair.to} onChange=${pick('to')} /></div>`}${can && micKey(c.on, false, talk, { label: '開始聽' })}<small>${c.on ? where.short || '正在聽' : where.text}</small></div>`}>
    ${c.none && html`<${Closed} from=${pair.from} to=${pair.to} />`}${c.lines.length || c.on ? html`<ol class="vc-caps">${c.lines.map((l) => html`<${Pair} key=${l.id} l=${l} />`)}${c.on && html`<li class="is-now"><p class="vc-src" dir="auto">${c.tail || '正在聽'}</p>${c.tailTr && html`<p class="vc-tr" dir="auto">${c.tailTr}</p>`}</li>`}</ol><i ref=${end} />` : html`<${Empty} icon="captions" title=${`聽${nameOfLang(pair.from)}，看${nameOfLang(pair.to)}`} text="把手機放在說話的人旁邊，一句一句翻給你看。" />`}</${Shell}>`;
}
/** 全畫面：只留最新的一句，字很大。轉過去給坐對面的人看 */
export function Stage() {
  const c = caps.value, s = stage.value, box = useRef(), [idle, setIdle] = useState(false), l = c.lines.at(-1), text = c.tail || l?.text || '正在聽', tr = c.tail ? c.tailTr || (l && !c.none ? l.tr : '') : l?.tr, main = tr || text; useEffect(() => { box.current?.focus(); const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); stage.value = null; } }; addEventListener('keydown', esc, true); return () => removeEventListener('keydown', esc, true); }, []);
  useEffect(() => { setIdle(false); const t = setTimeout(() => setIdle(true), 3500); return () => clearTimeout(t); }, [s]); if (!s) return null;
  return html`<div class=${cx('vc-stage', s.flip && 'is-flip', idle && 'is-idle')} role="dialog" aria-label="放大的字幕" tabindex="-1" ref=${box} onPointerDown=${() => setIdle(false)}><div class="vc-stage-t" style=${{ '--fit': main.length > 90 ? 0.55 : main.length > 45 ? 0.72 : 1 }}><p dir="auto">${main}</p>${tr && html`<small dir="auto">${text}</small>`}</div><nav><${IconBtn} n="rotate-cw" label="轉過去給對面看" onClick=${() => { stage.value = { flip: !s.flip }; }} /><${IconBtn} n="x" label="關掉" onClick=${() => { stage.value = null; }} /></nav></div>`;
}
