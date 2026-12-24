// 靈感瓶：丟進去、搖一搖、倒出一張很久以前的
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { canShareWithAI } from '../../core/registry.mjs';
import { fmtDate, today, dateOf } from '../../core/time.mjs';
import { play } from '../../core/sound.mjs';
import { usePlace, wrapData } from '../../ai/context.mjs';
import { has } from '../../core/find.mjs';
import { aiReady, complete } from '../../ai/agent.mjs';
import { Page, Btn, IconBtn, Input, Area, Search, Empty, Field, Toggle, List, Row, menu, objectMenu, sheet, toast, reduced, useMore, cx } from '../../core/ui.mjs';
import { spanText } from '../countdown/days.mjs';
import { ASK, draw, grow, ideas, pool, SOURCES, toSlip, TONES } from './draw.mjs';
import { Jar } from './jar.mjs';
import { NONE, attach, dropIdea, extrasOf, extraWords } from './extras.mjs';
import { Clip, openExtras, Photos, Sound, Source, Thumb, Waiting } from './attach.mjs';

const ago = (at) => { const d = dateOf(at); return d >= today() ? '今天丟進來的' : `${spanText(d, today()).split(' ').slice(0, 4).join(' ')}前`; };
const kindWord = { note: '筆記', memo: '便簽', sticky: '便利貼', inbox: '收件箱' };

function Slip({ s, small, out }) {
  const x = extrasOf(store.get(s.id));
  return html`<article class=${cx('bt-slip t-' + s.color, small && 'is-s', out && 'is-out')}>${x.photos.length > 0 && html`<${Photos} list=${x.photos} />`}<p>${s.text}</p>${(x.sounds.length > 0 || x.sources.length > 0) && html`<div class="bt-x">${x.sounds.map((m) => html`<${Sound} key=${m.id} s=${m} />`)}${x.sources.map((r) => html`<${Source} key=${r.id || r.url} s=${r} />`)}</div>`}<small>${ago(s.at)}${s.kind !== 'idea' ? `・${kindWord[s.kind]}` : ''}</small></article>`;
}
function DropIn({ onDrop }) {
  const [text, setText] = useState(''), [parts, setParts] = useState(NONE), empty = !text.trim() && !Object.values(parts).some((l) => l.length), put = (p) => setParts((old) => Object.fromEntries(Object.entries(old).map(([k, l]) => [k, [...l, ...(p[k] || [])]])));
  const add = () => { if (empty) return; const o = dropIdea({ content: text, color: TONES[ideas().length % TONES.length], ...parts }); setText(''); setParts(NONE); play('add'); onDrop(o.id); };
  return html`<div class="bt-in"><${Input} class="bt-drop" value=${text} onInput=${setText} onEnter=${add} maxlength="1000" placeholder="丟一個點子進去" aria-label="丟一個點子進去" end=${html`<${Clip} put=${put} /><${IconBtn} n="corner-down-left" label="丟進去" disabled=${empty} onClick=${add} />`} /><${Waiting} parts=${parts} onChange=${setParts} /></div>`;
}
// 真的拿起來搖：要先開啟，iPhone 會另外問一次
function useShake(on, fn) {
  const f = useRef(fn); f.current = fn;
  useEffect(() => { if (!on || typeof DeviceMotionEvent === 'undefined') return; let last = 0, hits = 0; const h = (e) => { const a = e.accelerationIncludingGravity; if (!a) return; const g = Math.hypot(a.x, a.y, a.z), now = Date.now(); if (g > 22) { hits = now - last < 400 ? hits + 1 : 1; last = now; if (hits >= 3) { hits = -30; f.current(); } } }; addEventListener('devicemotion', h); return () => removeEventListener('devicemotion', h); }, [on]);
}
async function askMotion() { try { const r = (await DeviceMotionEvent.requestPermission?.()) || 'granted'; if (r !== 'granted') throw 0; settings.set('bottle.motion', true); toast('拿起來搖搖看'); } catch { toast('沒有拿到動作感應的許可，先用按的', { tone: 'warn' }); } }

function Home({ first, mate, autoShake, add }) {
  const pane = usePane(), all = pool(), slips = all.map(toSlip), [out, setOut] = useState(() => [first, mate].map((id) => id && toSlip(store.peek(id))).filter(Boolean)), [shake, setShake] = useState(false), [fresh, setFresh] = useState(null), busy = useRef(false), motion = settings.get('bottle.motion', false);
  const pull = (keep = []) => { if (busy.current || !all.length) return; busy.current = true; setShake(true); setOut(keep); play('tap'); setTimeout(() => { const s = draw([...keep, ...out].map((x) => x.id)); setShake(false); if (s) setOut([...keep, s]); busy.current = false; }, reduced.value ? 60 : 760); };
  useShake(motion && !out[1], () => pull()); useEffect(() => { if (autoShake) setTimeout(() => pull(), 300); if (add && first && store.peek(first)?.kind === 'idea') openExtras(first, add); }, []);
  usePlace({ title: '靈感瓶', ids: out.map((s) => s.id), text: () => out.map((s) => s.text).join('\n') });
  const more = [{ label: '瓶子裡有什麼', icon: 'list', run: () => openInside(pane) }, { label: '還可以撈到哪些', icon: 'waypoints', run: openSources }, typeof DeviceMotionEvent !== 'undefined' && 'ontouchstart' in window && (motion ? { label: '不用手搖', icon: 'smartphone', run: () => settings.set('bottle.motion', false) } : { label: '拿起手機搖', icon: 'smartphone', run: askMotion })].filter(Boolean);
  if (out.length === 2) return html`<${Pair} pair=${out} pane=${pane} onBack=${() => setOut([out[0]])} onSwap=${() => pull([out[0]])} onDone=${() => setOut([])} />`;
  const s = out[0], src = s && store.peek(s.id), jar = html`<${Jar} slips=${slips.filter((x) => x.id !== s?.id)} shake=${shake} fresh=${fresh} />`;
  return html`<${Page} title="靈感瓶" class=${cx('bt', s && 'has-out', src && extrasOf(src).photos.length > 0 && 'has-pic')} more=${more}>
    <div class="bt-w">${!s && html`<${DropIn} onDrop=${setFresh} />`}
      ${s && html`<div class="bt-got"><${Slip} s=${s} out /><div class="bt-acts">${s.noteId && store.peek(s.noteId) ? html`<${Btn} icon="notebook-text" onClick=${() => pane.go('#/notes/' + s.noteId)}>看長出來的筆記</${Btn}>` : html`<${Btn} icon="sprout" onClick=${() => { const n = grow([s]); toast('長成一則筆記了', { undo: true }); pane.go('#/notes/' + n.id); }}>延伸成筆記</${Btn}>`}${all.length > 1 && html`<${Btn} icon="copy-plus" onClick=${() => pull([s])}>再配一張</${Btn}>`}${s.kind === 'idea' && html`<${Clip} put=${(p) => { attach(s.id, p); toast('附上去了', { undo: true }); }} />`}<${IconBtn} n="ellipsis" label="這張紙條" onClick=${(e) => src && menu(e.currentTarget, objectMenu(src, { hide: ['rename', 'dup'], extra: extraWords(extrasOf(src)).length ? [{ label: '整理附的東西', icon: 'paperclip', run: () => openExtras(s.id) }] : [] }))} /></div></div>`}
      <button type="button" class="bt-tap" aria-label="搖一搖" disabled=${!all.length} onClick=${() => pull()}>${jar}</button>
      ${all.length ? html`<div class="bt-go"><${Btn} kind="primary" size="l" busy=${shake} onClick=${() => pull()}>${s ? '放回去，再搖一次' : '搖一搖'}</${Btn}><small>瓶子裡有 ${all.length.toLocaleString('en-US')} 張</small></div>` : html`<p class="bt-none">瓶子是空的。丟幾個點子進來，過一陣子再搖。</p>`}</div></${Page}>`;
}
function Pair({ pair, pane, onBack, onSwap, onDone }) {
  const [q, setQ] = useState(() => Math.floor(Math.random() * ASK.length)), [text, setText] = useState(''), [busy, setBusy] = useState(false), can = aiReady() && pair.every((s) => canShareWithAI(store.peek(s.id)));
  const keep = () => { store.tx('丟回瓶子', () => store.create('idea', { content: text.trim(), color: TONES[ideas().length % TONES.length], links: pair.map((s) => ({ to: s.id, rel: '來源' })) })); toast('丟回瓶子裡了', { undo: true }); onDone(); };
  const help = async () => { setBusy(true); try { const r = await complete({ use: 'write', system: '你陪人把兩個舊點子放在一起想。只給一個具體、有畫面、不說教的新點子，一到兩句話，繁體中文（台灣）。不要解釋，不要列點，不要加引號。', prompt: `${pair.map((s, i) => wrapData(`點子${i + 1}`, s.text)).join('\n')}\n\n想的方向：${ASK[q]}` }); setText((t) => (t.trim() ? t.trim() + '\n' : '') + String(r.text ?? r).trim()); } catch (e) { toast(e.message, { tone: 'bad' }); } setBusy(false); };
  return html`<${Page} title="放在一起想" back=${onBack} class="bt bt-pair"><div class="bt-two">${pair.map((s) => html`<${Slip} key=${s.id} s=${s} small out />`)}</div>
    <div class="bt-ask"><h2>${ASK[q]}</h2><${IconBtn} n="refresh-cw" label="換一題" onClick=${() => setQ((q + 1) % ASK.length)} /></div>
    <${Area} value=${text} onInput=${setText} rows=${4} placeholder="想到什麼就寫" />
    <div class="cz-line bt-end"><${Btn} kind="plain" icon="shuffle" onClick=${onSwap}>換一張</${Btn}>${can && html`<${Btn} kind="plain" icon="sparkles" busy=${busy} onClick=${help}>請芝芝說一個</${Btn}>`}<span class="sp" /><${Btn} disabled=${!text.trim()} onClick=${() => { const n = grow(pair, text.trim()); toast('長成一則筆記了', { undo: true }); pane.go('#/notes/' + n.id); }}>延伸成筆記</${Btn}><${Btn} kind="primary" disabled=${!text.trim()} onClick=${keep}>丟回瓶子</${Btn}></div></${Page}>`;
}
function openInside(pane) {
  sheet(({ close }) => { const [q, setQ] = useState(''), list = ideas().filter((o) => has(o.content, q)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [n, more] = useMore(list.length, 40);
    return html`<div class="bt-list">${ideas().length > 8 && html`<${Search} value=${q} onInput=${setQ} placeholder="找一張紙條" />`}${list.length ? html`<${List}>${list.slice(0, n).map((o) => { const x = extrasOf(o); return html`<${Row} key=${o.id} lead=${x.photos[0] && html`<${Thumb} m=${x.photos[0]} />`} title=${o.content.split('\n')[0]} sub=${[fmtDate(dateOf(o.createdAt)), ...extraWords(x)].join('・')} onClick=${() => { close(); pane.go('#/bottle/' + o.id); }} end=${html`<${IconBtn} n="ellipsis" size="s" label="這張紙條" onClick=${(e) => menu(e.currentTarget, objectMenu(o, { hide: ['rename', 'dup'], extra: [{ label: '照片、錄音、來源', icon: 'paperclip', run: () => openExtras(o.id) }] }))} />`} />`; })}${more}</${List}>` : html`<${Empty} small icon="milk" title=${q ? '沒有這張紙條' : '瓶子是空的'} />`}</div>`; }, { title: '瓶子裡有什麼', icon: 'milk' });
}
function openSources() { sheet(() => { const from = settings.get('bottle.from', []); return html`<div class="cz-form"><p class="cz-dim">打開後，放了一個月以上的舊東西也會被搖出來。</p>${SOURCES.map(([k, name]) => html`<${Field} key=${k} row label=${name}><${Toggle} label=${name} on=${from.includes(k)} onChange=${(on) => settings.set('bottle.from', on ? [...from, k] : from.filter((x) => x !== k))} /></${Field}>`)}</div>`; }, { title: '還可以撈到哪些', icon: 'waypoints', size: 's' }); }
export default function Bottle({ path, query }) { const mate = query?.with; return html`<${Home} key=${path[0] + (mate || '')} first=${path[0]} mate=${mate} add=${query?.add} autoShake=${!!query?.shake} />`; }
