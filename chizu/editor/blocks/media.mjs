// 音訊與影片：自己的檔案或網址都能播，播到一半可以在當下的時間加標記，點標記就跳過去。
import { html, useRef, useState, useEffect } from '../../core/lib.mjs';
import { Icon } from '../../core/ui/base.mjs';
import { menu, prompt } from '../../core/ui/overlay.mjs';
import { fmtClock } from '../../core/time.mjs';
import { fileName } from '../../fmt/media.mjs';
import { blobs } from '../../core/blobs.mjs';
import { defineBlock, createBlock } from '../registry.mjs';
import { embedOf } from './sites.mjs';
import { WebCard, WebFrame } from './embed.mjs';
import { Box, Tool, More, Fill, Trouble, useFile, putFile, saveFile, webUrl, clamp } from './kit.mjs';

const RATES = [0.75, 1, 1.25, 1.5, 2];
let playing = null;                                                            // 同時只有一個在播
const solo = (el) => { if (playing && playing !== el) playing.pause(); playing = el; };
/** 「1:02:03」「2分5秒」「90」→ 秒；看不懂回 null */
export function readClock(text) {
  const t = String(text ?? '').trim().replace(/[：]/g, ':'), zh = /^(?:(\d+)\s*(?:小時|時|h))?\s*(?:(\d+)\s*(?:分鐘|分|m))?\s*(?:(\d+)\s*(?:秒|s)?)?$/i.exec(t);
  if (/^\d+(?::\d{1,2}){1,2}(?:\.\d+)?$/.test(t)) return t.split(':').reduce((s, x) => s * 60 + +x, 0);
  return t && zh ? (+zh[1] || 0) * 3600 + (+zh[2] || 0) * 60 + (+zh[3] || 0) : null;
}
/** 播放器的狀態。錄音檔常常沒寫長度，要先跳到最後面才問得到 */
export function usePlayer() {
  const ref = useRef(), [s, set] = useState({ t: 0, dur: 0, on: false, rate: 1, bad: false });
  const put = (p) => set((o) => ({ ...o, ...p })), probing = useRef(false);
  const dur = (el) => {
    if (el.duration === Infinity) { probing.current = true; el.currentTime = 1e7; return; }
    if (probing.current && Number.isFinite(el.duration)) { probing.current = false; el.currentTime = 0; }
    put({ dur: Number.isFinite(el.duration) ? el.duration : 0 });
  };
  const on = {
    onLoadedMetadata: (e) => dur(e.target), onDurationChange: (e) => dur(e.target), onTimeUpdate: (e) => { if (!probing.current) put({ t: e.target.currentTime }); },
    onPlay: (e) => { solo(e.target); put({ on: true }); }, onPause: () => put({ on: false }), onEnded: () => put({ on: false }), onRateChange: (e) => put({ rate: e.target.playbackRate }), onError: (e) => { if (e.target.getAttribute('src')) put({ bad: true, on: false }); }
  };
  const seek = (t, play) => { const el = ref.current; if (!el) return; el.currentTime = clamp(t, 0, el.duration || t); put({ t: el.currentTime }); if (play) el.play().catch(() => {}); };
  return { ref, s, on, seek, toggle: () => { const el = ref.current; if (el.paused) el.play().catch(() => put({ bad: true })); else el.pause(); } };
}

/** 標記清單：時間點了就跳過去，文字直接改 */
function Marks({ marks = [], onChange, seek, now, readOnly, fresh }) {
  const box = useRef();
  useEffect(() => { if (fresh != null) box.current?.querySelector(`[data-t="${fresh}"] input`)?.focus(); }, [fresh]);
  if (!marks.length) return null;
  const cur = now == null ? -1 : marks.reduce((k, m, i) => (m.t <= now + 0.25 ? i : k), -1);
  const time = async (m, i) => { const v = await prompt({ title: '標記的時間', value: fmtClock(m.t), validate: (x) => (readClock(x) === null ? '寫成 1:30 這樣' : '') }); if (v) onChange(marks.map((o, j) => (j === i ? { ...o, t: readClock(v) } : o)).sort((a, b) => a.t - b.t)); };
  return html`<ol class="eb-marks" ref=${box}>${marks.map((m, i) => html`<li key=${m.t + ':' + i} class=${i === cur ? 'is-now' : ''} data-t=${m.t}>
    <button type="button" class="eb-mark-t" onClick=${() => seek(m.t)} aria-label=${`跳到 ${fmtClock(m.t)}`}>${fmtClock(m.t)}</button>
    ${readOnly ? html`<span>${m.text}</span>` : html`<input value=${m.text} placeholder="這裡在講什麼" aria-label="標記的文字" onInput=${(e) => onChange(marks.map((o, j) => (j === i ? { ...o, text: e.target.value } : o)), 'text' + i)} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.isComposing) e.target.blur(); }} />
      <button type="button" class="eb-t" aria-label="這個標記的選單" onClick=${(e) => menu(e.currentTarget, [{ label: '改時間', icon: 'clock', run: () => time(m, i) }, { label: '拿掉', icon: 'trash', danger: true, run: () => onChange(marks.filter((_, j) => j !== i)) }])}><${Icon} n="ellipsis" /></button>`}</li>`)}</ol>`;
}

function Bar({ s, marks, seek }) {
  const box = useRef(), at = (e) => { const r = box.current.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1) * s.dur; }, held = useRef(false);
  const key = (e) => { const d = { ArrowLeft: -5, ArrowRight: 5, PageDown: -30, PageUp: 30 }[e.key]; if (d) { e.preventDefault(); seek(s.t + d); } };
  return html`<div class="eb-bar" ref=${box} data-live="" role="slider" tabindex="0" aria-label="播放位置" aria-valuemin="0" aria-valuemax=${Math.round(s.dur)} aria-valuenow=${Math.round(s.t)} aria-valuetext=${`${fmtClock(s.t)}，全長 ${fmtClock(s.dur)}`} onKeyDown=${key}
    onPointerDown=${(e) => { if (!s.dur) return; e.preventDefault(); held.current = true; e.currentTarget.setPointerCapture(e.pointerId); seek(at(e)); }} onPointerMove=${(e) => held.current && seek(at(e))} onPointerUp=${() => { held.current = false; }} onPointerCancel=${() => { held.current = false; }}>
    <i style=${{ width: (s.dur ? (s.t / s.dur) * 100 : 0) + '%' }} />${s.dur > 0 && marks.map((m, i) => html`<b key=${i} style=${{ left: (m.t / s.dur) * 100 + '%' }} title=${m.text} />`)}</div>`;
}
const speeds = (p) => (e) => menu(e.currentTarget, RATES.map((r) => ({ label: r + ' 倍', checked: p.s.rate === r, run: () => { p.ref.current.playbackRate = r; p.ref.current.preservesPitch = true; } })));

// YouTube、Vimeo 的播放器用公開的 postMessage 介面回報時間；其他網站沒有，就從那個時間重新載入
export function useRemote(made, on) {
  const frame = useRef(), [t, setT] = useState(null), [from, setFrom] = useState(null), origin = made ? new URL(made.src).origin : '', yt = made?.api === 'youtube';
  const say = (m) => frame.current?.contentWindow?.postMessage(JSON.stringify(m), origin);
  useEffect(() => {
    if (!on || !made?.api) return undefined;
    let heard = false;
    const hear = (e) => {
      if (e.source !== frame.current?.contentWindow || e.origin !== origin) return;
      let d = e.data; try { d = typeof d === 'string' ? JSON.parse(d) : d; } catch { return; }
      const v = yt ? d?.info?.currentTime : d?.data?.seconds;
      heard = true;
      if (Number.isFinite(v)) setT(v);
    };
    const hello = setInterval(() => (heard ? clearInterval(hello) : say(yt ? { event: 'listening', id: 1, channel: 'widget' } : { method: 'addEventListener', value: 'timeupdate' })), 700);
    addEventListener('message', hear);
    return () => { clearInterval(hello); removeEventListener('message', hear); };
  }, [on, made?.src]);
  const seek = (v) => {
    if (t === null) return setFrom(v);
    setT(v);
    return yt ? [{ event: 'command', func: 'seekTo', args: [v, true] }, { event: 'command', func: 'playVideo', args: [] }].forEach(say) : [{ method: 'setCurrentTime', value: v }, { method: 'play' }].forEach(say);
  };
  return { frame, t, seek, src: from === null ? made?.src : made?.at(from) };
}

function MediaBlock({ block, update, api, readOnly, selected }) {
  const sound = block.type === 'audio', has = block.blobId || block.url, made = block.url && !block.blobId ? embedOf(block.url) : null, web = made?.video ? made : null;
  const { src, gone } = useFile(web ? {} : block), p = usePlayer(), [open, setOpen] = useState(false), [fresh, setFresh] = useState(null), [swap, setSwap] = useState(false), [name, setName] = useState('');
  const far = useRemote(web, open), marks = block.marks || [];
  useEffect(() => { if (block.blobId && !block.title) blobs.get(block.blobId).then((r) => setName(r?.name || '')); }, [block.blobId, block.title]);
  const put = async (files) => {
    const [first, ...rest] = await Promise.all(files.map(async (f) => ({ ...(await putFile(f)), title: f.name.replace(/\.[^.]+$/, '') })));
    update({ ...first, title: block.title || first.title }, { label: sound ? '放音訊' : '放影片' }); setSwap(false);
    if (rest.length) api.insert(rest.map((x) => createBlock(block.type, x)), block.id, { focus: false, label: '放檔案' });
  };
  if (!has || swap) return readOnly ? null : html`<${Box} kind=${block.type} ...${{ selected, readOnly }}><${Fill} icon=${sound ? 'music' : 'video'} title=${sound ? '放一段聲音' : '放一段影片'} accept=${sound ? 'audio/*' : 'video/*'} multiple camera=${sound ? null : '錄影'} onFiles=${put}
      url=${{ placeholder: sound ? '音訊檔的網址' : 'YouTube、Vimeo 或影片檔的網址', onUrl: (t) => { update({ url: webUrl(t), blobId: undefined }, { label: sound ? '放音訊' : '放影片' }); setSwap(false); } }}>${swap && html`<${Tool} n="x" label="不換了" onClick=${() => setSwap(false)} />`}</${Fill}></${Box}>`;
  const title = block.title || name || (web ? '' : fileName(block.url || '')) || (sound ? '音訊' : '影片');
  const setMarks = (next, part) => update({ marks: next }, { label: '標記', merge: part ? part + block.id : undefined });
  const addMark = async () => {
    let t = web ? far.t : p.s.t;
    if (web && (t === null || !open)) { const v = await prompt({ title: '標記在哪個時間', value: '0:00', ok: '加標記', validate: (x) => (readClock(x) === null ? '寫成 1:30 這樣' : '') }); if (!v) return; t = readClock(v); }
    t = Math.round(t * 10) / 10;
    setMarks([...marks, { t, text: '' }].sort((a, b) => a.t - b.t)); setFresh(t);
  };
  const seek = (t) => { if (!web) p.seek(t, true); else { setOpen(true); far.seek(t); } };
  const more = () => [
    { label: '改標題', icon: 'pencil', run: async () => { const v = await prompt({ title: '標題', value: title }); if (v !== null) update({ title: v.trim() }, { label: '改標題' }); } },
    { label: sound ? '換一段聲音' : '換一段影片', icon: 'replace', run: () => { setOpen(false); setSwap(true); } },
    web ? { label: '在新分頁打開', icon: 'external-link', run: () => window.open(block.url, '_blank', 'noopener') } : { label: '下載', icon: 'download', run: () => saveFile(block, block.title && name ? block.title + name.replace(/^.*(?=\.)/, '') : undefined) }
  ];
  const tools = html`<${Tool} n="bookmark-plus" label="在這個時間加標記" text="標記" onClick=${addMark} /><${More} items=${more} />`;
  const list = html`<${Marks} marks=${marks} onChange=${setMarks} seek=${seek} now=${web ? far.t : p.s.t || (p.s.on ? 0 : null)} readOnly=${readOnly} fresh=${fresh} />`;
  const lost = gone ? '這個檔案不在這台裝置上' : p.s.bad ? (sound ? '這段聲音播不出來，格式可能不支援' : '這段影片播不出來，格式可能不支援') : '';
  if (lost) return html`<${Box} kind=${block.type} ...${{ selected, readOnly, tools }}><${Trouble} icon=${sound ? 'music' : 'video'} text=${`${title}：${lost}`} />${list}</${Box}>`;
  if (web) return html`<${Box} kind="video" ...${{ selected, readOnly, tools }}>${open ? html`<div class="eb-frame" style=${{ aspectRatio: String(web.ratio), maxHeight: '78vh' }}><${WebFrame} frameRef=${far.frame} src=${far.src} title=${title} /></div>` : html`<${WebCard} url=${block.url} title=${block.title} load="播放" onLoad=${() => setOpen(true)} />`}${list}</${Box}>`;
  if (sound) return html`<${Box} kind="audio" ...${{ selected, readOnly }}>
    <audio ref=${p.ref} src=${src || undefined} preload="metadata" ...${p.on} />
    <div class="eb-au"><button type="button" class="eb-play" aria-label=${p.s.on ? '暫停' : '播放'} disabled=${!src} onClick=${p.toggle}><${Icon} n=${p.s.on ? 'pause' : 'play'} fill /></button>
      <div class="eb-au-m"><b>${title}</b><${Bar} s=${p.s} marks=${marks} seek=${p.seek} /></div>
      <span class="eb-au-t">${fmtClock(p.s.on || p.s.t ? p.s.t : p.s.dur)}</span>
      <button type="button" class="eb-au-r" aria-label="播放速度" onClick=${speeds(p)}>${p.s.rate}×</button>
      ${!readOnly && html`<${Tool} n="bookmark-plus" label="在這個時間加標記" onClick=${addMark} /><${More} items=${more} />`}</div>${list}</${Box}>`;
  return html`<${Box} kind="video" ...${{ selected, readOnly, tools }}><video ref=${p.ref} src=${src ? src + (src.includes('#') ? '' : '#t=0.1') : undefined} controls playsinline preload="metadata" aria-label=${title} ...${p.on} />${list}</${Box}>`;
}
const say = (b) => [b.title, ...(b.marks || []).map((m) => `${fmtClock(m.t)} ${m.text}`), b.url].filter(Boolean).join('\n');
defineBlock({ type: 'audio', name: '音訊', group: 'media', icon: 'music', keywords: 'audio sound mp3 podcast 錄音 聲音 音樂', View: MediaBlock, toText: say });
defineBlock({ type: 'video', name: '影片', group: 'media', icon: 'video', keywords: 'video youtube vimeo mp4 錄影 影音', View: MediaBlock, toText: say });
