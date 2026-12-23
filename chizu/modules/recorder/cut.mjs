// 剪輯：剪頭尾、切成兩段、變清楚。還有兩張小面板：存成檔案、合併幾段。
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, Icon, IconBtn, Input, Field, Note, Options, Page, Progress, Seg, Toggle, download, isTouch, toast, useAsync } from '../../core/ui.mjs';
import { quietSpots, sizeOf } from '../media/engine/audio.mjs';
import { clock, spanText } from '../media/logic.mjs';
import { extFor } from './data.mjs';
import { FORMATS, formats, sizeFor } from './encode.mjs';
import { clean, exportAs, join, restore, sample, split, trim } from './edit.mjs';
import { Times, Transport, useSound } from './play.mjs';
import { PeakWave } from './wave.mjs';

const fine = (t) => `${clock(t)}.${Math.floor((t * 10 + 0.001) % 10)}`, r1 = (n) => Math.round(n * 10) / 10;
/** 做比較久的事：進度、可以停。做完、出錯都用白話講 */
function useWork() {
  const [k, setK] = useState(null), stop = useRef(null); useEffect(() => () => stop.current?.abort(), []);
  const run = async (fn) => { const c = (stop.current = new AbortController()); setK(0); try { return await fn({ onProgress: setK, signal: c.signal }); } catch (e) { if (e.name !== 'AbortError') toast(e.message, { tone: 'bad' }); return null; } finally { setK(null); stop.current = null; } };
  return { k, run, stop: () => stop.current?.abort(), node: k !== null && html`<div class="rec-work"><${Progress} value=${k} label="處理進度" /><span class="num">${Math.round(k * 100)}%</span><${Btn} size="s" onClick=${() => stop.current?.abort()}>停</${Btn}></div>` };
}
const Edge = ({ label, t, onStep }) => html`<div class="rec-edge"><small>${label}</small><span><${IconBtn} n="minus" size="s" label=${`${label}早一點`} onClick=${() => onStep(-0.1)} /><b class="num">${fine(t)}</b><${IconBtn} n="plus" size="s" label=${`${label}晚一點`} onClick=${() => onStep(0.1)} /></span></div>`;

export function Cut({ o, tab: first = 'trim' }) {
  const pane = usePane(), [tab, setTab] = useState(['trim', 'split', 'clean'].includes(first) ? first : 'trim'), { deck: d, peaks, gone } = useSound(o), dur = o.duration || d.dur.value || 1, [sel, setSel] = useState([0, dur]), work = useWork(), [noise, setNoise] = useState(0.75), [level, setLevel] = useState(true), back = () => pane.go('#/recorder/' + o.id, { replace: true });
  useEffect(() => { setSel([0, dur]); }, [o.blobId, dur]);
  // 剪頭尾時只放留下來的那段，到尾巴就停，聽得出來剪得對不對
  useEffect(() => (tab === 'trim' ? d.t.subscribe((t) => { if (!d.playing.peek()) return; if (t >= sel[1] - 0.02) { d.pause(); d.seek(sel[0]); } else if (t < sel[0] - 0.1) d.seek(sel[0]); }) : undefined), [tab, sel[0], sel[1], d]);
  const spots = useMemo(() => (peaks?.length ? quietSpots(peaks, { min: 0.4 }).map(([a, b]) => r1((a + b) / 2)).filter((t) => t > 1 && t < dur - 1) : []), [peaks, dur]), t = d.t.value, near = tab === 'split' && [...spots].sort((a, b) => Math.abs(a - t) - Math.abs(b - t))[0];
  const step = (i) => (n) => setSel(([a, b]) => (i ? [a, r1(Math.min(dur, Math.max(a + 0.5, b + n)))] : [r1(Math.max(0, Math.min(b - 0.5, a + n))), b])), whole = sel[0] < 0.05 && sel[1] > dur - 0.05;
  const keep = async (copy) => { d.pause(); const n = await work.run(() => trim(o, sel[0], sel[1], { copy })); if (!n) return; toast(copy ? '另外存了一段' : '剪好了，原本的還在', { undo: true }); pane.go('#/recorder/' + n.id, { replace: true }); };
  const halve = async () => { const at = d.t.peek(); d.pause(); const l = await work.run(() => split(o, at)); if (l) { toast('切成兩段了，原本那段在垃圾桶', { undo: true }); pane.go('#/recorder/' + l[0].id, { replace: true }); } };
  const apply = async () => { d.pause(); const n = await work.run((w) => clean(o, { noise, level, ...w })); if (n) { toast('處理好了，原本的還在', { undo: true }); back(); } };
  const foot = work.node || (tab === 'trim' ? html`<${Btn} kind="primary" size="l" disabled=${whole} onClick=${() => keep(false)}>只留這 ${spanText(sel[1] - sel[0])}</${Btn}><${Btn} size="l" disabled=${whole} onClick=${() => keep(true)}>另存一段</${Btn}>` : tab === 'split' ? html`<${Btn} kind="primary" size="l" icon="split" disabled=${t < 0.5 || t > dur - 0.5} onClick=${halve}>在 ${fine(t)} 切開</${Btn}>` : html`<${Btn} kind="primary" size="l" disabled=${!noise && !level} onClick=${apply}>套用到整段</${Btn}>`);
  if (gone) return html`<${Page} title="剪輯" back=${back}><${Note} tone="warn" icon="file-x">聲音不在這台裝置上，沒辦法剪。</${Note}></${Page}>`;
  return html`<${Page} class="rec-cut" title="剪輯" sub=${o.title} back=${back} tabs=${html`<${Seg} block label="要做什麼" value=${tab} onChange=${(v) => { d.pause(); setTab(v); }} options=${[{ v: 'trim', label: '剪頭尾' }, { v: 'split', label: '切成兩段' }, { v: 'clean', label: '變清楚' }]} />`} foot=${html`<div class="rec-foot">${foot}</div>`}>
    <${PeakWave} peaks=${peaks} deck=${d} dur=${dur} marks=${o.marks} cut=${tab === 'split'} sel=${tab === 'trim' ? sel : undefined} onSel=${(s) => setSel(s.map(r1))} onDrop=${(w) => d.seek(w === 'a' ? sel[0] : Math.max(sel[0], sel[1] - 2), { play: true })} />
    <${Times} deck=${d} dur=${dur} /><${Transport} deck=${d} dur=${dur} />
    ${tab === 'trim' && html`<div class="rec-edges"><${Edge} label="開始" t=${sel[0]} onStep=${step(0)} /><${Edge} label="結束" t=${sel[1]} onStep=${step(1)} /></div>`}
    ${tab === 'split' && html`<p class="rec-tip">${near && Math.abs(near - t) > 0.15 ? html`<${Btn} size="s" onClick=${() => d.seek(near)}>移到最近的停頓 ${fine(near)}</${Btn}>` : '點波形，把線移到要切開的地方。'}</p>`}
    ${tab === 'clean' && html`<${Tidy} o=${o} d=${d} noise=${noise} setNoise=${setNoise} level=${level} setLevel=${setLevel} />`}
    ${o.original && !work.node && html`<p class="rec-tip"><span>這段動過了，最初錄的還留著。</span><${Btn} size="s" icon="undo-2" onClick=${() => { d.pause(); restore(o); toast('還原了', { undo: true }); back(); }}>還原</${Btn}></p>`}</${Page}>`;
}
/** 變清楚：先聽 12 秒，原本和處理後切換著比 */
function Tidy({ o, d, noise, setNoise, level, setLevel }) {
  const [got, setGot] = useState(null), [busy, setBusy] = useState(false), [side, setSide] = useState('after'), [on, setOn] = useState(false), els = useRef([]);
  const drop = () => { els.current.forEach((a) => { a.pause(); URL.revokeObjectURL(a.src); }); els.current = []; setGot(null); setOn(false); }; useEffect(() => drop, []); useEffect(drop, [noise, level]);
  const hear = async () => { d.pause(); if (got) { const a = els.current[side === 'after' ? 1 : 0]; if (on) { a.pause(); return setOn(false); } a.play(); return setOn(true); } setBusy(true); try { const s = await sample(o, { noise, level, at: d.t.peek() }); els.current = [s.before, s.after].map((b) => { const a = new Audio(URL.createObjectURL(b)); a.onended = () => setOn(false); return a; }); setGot(s); setSide('after'); await els.current[1].play().then(() => setOn(true), () => {}); } catch (e) { toast(e.message, { tone: 'bad' }); } setBusy(false); };
  const flip = (v) => { const [a, b] = els.current, now = side === 'after' ? b : a, next = v === 'after' ? b : a; next.currentTime = now.currentTime; now.pause(); if (on) next.play().catch(() => {}); setSide(v); };
  return html`<div class="rec-tidy"><${Field} label="減少雜音" hint="冷氣、電流聲這種一直都在的聲音有效，旁邊的人聲減不掉。"><${Options} cols=${4} value=${noise} onChange=${setNoise} options=${[[0, '不用'], [0.45, '輕一點'], [0.75, '剛好'], [0.95, '多一點']].map(([v, label]) => ({ v, label }))} /></${Field}><${Field} label="音量拉平" hint="小聲的變大，太大聲的壓下來。" row><${Toggle} on=${level} onChange=${setLevel} label="音量拉平" /></${Field}><div class="rec-ab"><${Btn} icon=${on ? 'pause' : 'headphones'} busy=${busy} disabled=${!noise && !level} onClick=${hear}>${got ? (on ? '暫停' : '再聽一次') : '先試聽 12 秒'}</${Btn}>${got && html`<${Seg} label="比較" value=${side} onChange=${flip} options=${[{ v: 'before', label: '原本' }, { v: 'after', label: '處理後' }]} />`}</div></div>`;
}

const canShare = (file) => { try { return !!navigator.canShare?.({ files: [file] }); } catch { return false; } };
/** 存成檔案：原本的格式直接拿，其他的要轉一下 */
export function Export({ o, close }) {
  const [as, setAs] = useState('same'), [list] = useAsync(formats, []), work = useWork(), made = useRef({}), mine = extFor(o.mime), dur = o.duration || 0;
  const file = async () => (made.current[as] ||= await work.run((w) => exportAs(o, as, w)));
  const save = async () => { const f = await file(); if (f) { download(f, f.name, f.type); toast(`存好了：${f.name}`); close(); } };
  const send = async () => { const f = await file(); if (!f) return; if (!canShare(f)) return save(); try { await navigator.share({ files: [f], title: o.title }); close(); } catch (e) { if (e.name === 'NotAllowedError') toast('轉好了，再按一次分享'); else if (e.name !== 'AbortError') toast('這個 App 不收這種檔案，改用下載試試。', { tone: 'warn' }); } };
  const rows = [{ v: 'same', label: mine === 'm4a' ? 'M4A' : mine.toUpperCase(), sub: `錄的時候就是這種，${sizeOf(o.size)}` }, ...(list || []).filter((f) => f.ext !== mine).map((f) => ({ v: f.id, label: f.name, sub: `${f.note}，約 ${sizeOf(sizeFor(f, dur))}` }))], share = isTouch && !!navigator.share;
  return html`<div class="rec-export"><${Options} cols=${1} row value=${as} onChange=${setAs} options=${rows} /><p class="rec-dim">${list && !list.some((f) => f.id === 'aac') ? '這個瀏覽器做不出 MP3 或 AAC。要給別人用，WAV 每台裝置都能放。' : '瀏覽器做不出 MP3。'}</p>${work.node || html`<div class="rec-acts">${share && html`<${Btn} kind="primary" size="l" icon="share-2" onClick=${send}>分享</${Btn}>`}<${Btn} kind=${share ? 'soft' : 'primary'} size="l" icon="download" onClick=${save}>下載</${Btn}></div>`}</div>`;
}
/** 合併：照順序接成一段，原本的都留著 */
export function Join({ ids, close, done }) {
  const [order, setOrder] = useState(ids), list = order.map((id) => store.get(id)).filter(Boolean), [title, setTitle] = useState(`${list[0]?.title || '錄音'}（合併）`), work = useWork(), swap = (i, k) => setOrder((l) => { const n = [...l]; [n[i], n[k]] = [n[k], n[i]]; return n; });
  const go = async () => { const o = await work.run((w) => join(list, { title: title.trim() || '合併的錄音', ...w })); if (o) { toast('合併好了', { undo: true }); close(); done(o); } };
  return html`<div class="rec-join"><ol>${list.map((o, i) => html`<li key=${o.id}><span class="num">${i + 1}</span><b>${o.title}</b><small class="num">${clock(o.duration)}</small><${IconBtn} n="arrow-up" size="s" label="往前移" disabled=${!i} onClick=${() => swap(i, i - 1)} /><${IconBtn} n="arrow-down" size="s" label="往後移" disabled=${i === list.length - 1} onClick=${() => swap(i, i + 1)} /></li>`)}</ol><${Field} label="名稱"><${Input} value=${title} onInput=${setTitle} /></${Field}>${work.node || html`<${Btn} kind="primary" size="l" block onClick=${go}>合成一段，共 ${spanText(list.reduce((s, o) => s + (o.duration || 0), 0))}</${Btn}>`}</div>`;
}
