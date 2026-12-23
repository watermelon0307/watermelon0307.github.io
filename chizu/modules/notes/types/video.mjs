// 影片筆記：左邊看、右邊寫（手機是上面看、下面寫）。「記下這一刻」把時間放進筆記，點了跳回去。
import { html, useEffect, useMemo, useRef, useState } from '../../../core/lib.mjs';
import { Btn, IconBtn, Input, Seg, Search, menu, pickFiles, toast, download, useSize, cx, Note } from '../../../core/ui.mjs';
import { blobs } from '../../../core/blobs.mjs';
import { fmtClock } from '../../../core/time.mjs';
import { newBlock } from '../../../fmt/blocks.mjs';
import { embedOf } from '../../../editor/blocks/sites.mjs';
import { WebFrame } from '../../../editor/blocks/embed.mjs';
import { usePlayer, useRemote } from '../../../editor/blocks/media.mjs';
import { useFile, webUrl } from '../../../editor/blocks/kit.mjs';
import { useGroups, useWide, Text, orEmpty, addTime } from './kit.mjs';
import { readSubs, writeSrt, lineAt } from './subs.mjs';
import { has } from '../../../core/find.mjs';

export default function Video({ note, save, apiRef, readOnly }) {
  const box = useRef(), dim = useSize(box), [of, put] = useGroups(note, save, ['vid', 'text'], (b) => (b.type === 'video' ? 'vid' : 'text')), v = of('vid')[0], play = useRef({}), [tab, setTab] = useState('note'), [busy, setBusy] = useState('');
  useWide(box, 1180); const side = (dim?.width || dim?.w || 0) > 860;
  const patch = (p, label = '改影片') => put('vid', of('vid').map((b, i) => (i ? b : { ...b, ...p })), { label }), start = (p) => put('vid', [newBlock('video', p), ...of('vid')], { label: '放影片' });
  if (!v) return html`<div ref=${box}>${readOnly ? null : html`<${Pick} onPick=${start} />`}<${Text} note=${note} blocks=${orEmpty(of('text'))} apiRef=${apiRef} readOnly=${readOnly} placeholder="邊看邊寫" onChange=${(l, i) => put('text', l, i)} /></div>`;
  const seek = (t) => play.current.seek?.(t), lines = v.lines || [];
  const moment = async () => { const t = play.current.now?.(); if (t === null || t === undefined) return toast('先按播放，再記下時間'); setTab('note'); setTimeout(() => addTime(apiRef.current, t), tab === 'note' ? 0 : 120); };
  const shot = async () => { const el = play.current.el; if (!el?.videoWidth) return toast('先播一下，讓畫面出來'); const c = document.createElement('canvas'), k = Math.min(1, 1600 / el.videoWidth); c.width = el.videoWidth * k; c.height = el.videoHeight * k; c.getContext('2d').drawImage(el, 0, 0, c.width, c.height); const t = el.currentTime, blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', .88)); if (!blob) return toast('這個畫面抓不下來', { tone: 'bad' }); setTab('note'); const blobId = await blobs.put(blob, { name: `畫面 ${fmtClock(t)}.jpg` }); setTimeout(() => addTime(apiRef.current, t, { extra: newBlock('image', { blobId, nw: c.width, nh: c.height }) }), 120); };
  const bring = async () => { const [f] = await pickFiles({ accept: '.srt,.vtt,.txt,.sbv' }); if (!f) return; const l = readSubs(await f.text()); if (!l.length) return toast('這個檔案裡沒有看到時間和文字，換 SRT 或 VTT 試試。', { tone: 'warn', ms: 5000 }); patch({ lines: l }, '放字幕'); setTab('subs'); toast(`放進 ${l.length} 句字幕`, { undo: true }); };
  const ask = async (kind) => { const { whyNot } = await import('../ai/engine.mjs'), why = whyNot(note); if (why) return toast(why.text + (kind === 'tr' ? '接上之後就能翻譯字幕。' : '接上之後就能整理重點。'), { ms: 5000 }); setBusy(kind); try { const m = await import('./subs-ai.mjs'); if (kind === 'tr') patch({ lines: await m.translateLines(note, lines) }, '翻譯字幕'); else { const got = await m.chaptersOf(note, lines); setTab('note'); setTimeout(() => { apiRef.current?.insert(m.chapterBlocks(got), null, { label: '整理影片重點' }); toast('放進筆記了', { undo: true }); }, 120); } } catch (e) { toast(e.message, { tone: 'bad', ms: 5000 }); } setBusy(''); };
  const more = (e) => menu(e.currentTarget, [{ label: '換一段影片', icon: 'replace', run: () => put('vid', of('vid').slice(1), { label: '換影片' }) }, { label: lines.length ? '換字幕檔' : '放字幕檔', icon: 'captions', run: bring }, lines.length > 0 && { label: '匯出字幕', icon: 'download', run: () => download(writeSrt(lines, v.dur), (note.title || '字幕') + '.srt', 'text/plain;charset=utf-8') }].filter(Boolean));
  const words = html`<${Text} note=${note} seek=${seek} blocks=${orEmpty(of('text'))} apiRef=${apiRef} readOnly=${readOnly} placeholder="邊看邊寫" onChange=${(l, i) => put('text', l, i)} />`;
  return html`<div ref=${box} class=${cx('ntty-video', side && 'is-side')}><div class="ntty-screen"><${Player} key=${v.blobId || v.url} block=${v} handle=${play} />
      ${!readOnly && html`<div class="ntty-acts"><${Btn} kind="primary" icon="bookmark-plus" onClick=${moment}>記下這一刻</${Btn}>${v.blobId && html`<${Btn} icon="camera" onClick=${shot}>擷取畫面</${Btn}>`}<span /><${IconBtn} n="ellipsis" label="更多" onClick=${more} /></div>`}</div>
    <div class="ntty-beside">${lines.length > 0 && html`<${Seg} block value=${tab} onChange=${setTab} label="看哪一份" options=${[{ v: 'note', label: '筆記' }, { v: 'subs', label: '字幕' }]} />`}
      ${tab === 'subs' && lines.length > 0 ? html`<${Subs} lines=${lines} play=${play} busy=${busy} onAsk=${readOnly ? null : ask} />` : words}</div></div>`;
}
function Pick({ onPick }) {
  const [url, set] = useState(''), [bad, setBad] = useState(''), file = async () => { const [f] = await pickFiles({ accept: 'video/*,audio/*' }); if (f) onPick({ blobId: await blobs.put(f, { name: f.name }), title: f.name.replace(/\.[^.]+$/, '') }); };
  const use = () => { try { onPick({ url: webUrl(url) }); } catch (e) { setBad(e.message || '這個網址看不懂，貼完整的網址。'); } };
  return html`<div class="ntty-pick"><${Input} icon="link" value=${url} onInput=${(x) => { set(x); setBad(''); }} onEnter=${use} placeholder="貼上 YouTube、Vimeo 或影片檔的網址" inputmode="url" aria-label="影片網址" />${url.trim() ? html`<${Btn} kind="primary" onClick=${use}>放進來</${Btn}>` : html`<${Btn} icon="file-video" onClick=${file}>選影片檔</${Btn}>`}${bad && html`<small class="is-bad">${bad}</small>`}</div>`;
}
/** 自己的檔案直接播；網站的用官方播放器，YouTube 與 Vimeo 會回報時間，其他的要自己填 */
function Player({ block, handle }) {
  const made = useMemo(() => (block.url && !block.blobId ? embedOf(block.url) : null), [block.url]), web = made?.video ? made : null, { src, gone } = useFile(web ? {} : block), p = usePlayer(), far = useRemote(web, !!web);
  handle.current = web ? { now: () => far.t, seek: far.seek } : { el: p.ref.current, now: () => p.ref.current?.currentTime, seek: (t) => p.seek(t, true) };
  useEffect(() => () => { handle.current = {}; }, []);
  if (web) return html`<div class="ntty-frame" style=${{ aspectRatio: String(web.ratio || 16 / 9) }}><${WebFrame} frameRef=${far.frame} src=${far.src} title=${block.title || '影片'} /></div>`;
  if (gone || p.s.bad) return html`<${Note} tone="warn">${gone ? '影片檔不在這台裝置上，選同一個檔案放進來就能接著看。' : '這段影片播不出來，格式可能不支援，換成 MP4 試試。'}</${Note}>`;
  return html`<video ref=${(el) => { p.ref.current = el; if (!web) handle.current.el = el; }} src=${src ? src + '#t=0.1' : undefined} controls playsinline preload="metadata" aria-label=${block.title || '影片'} ...${p.on} />`;
}
function Subs({ lines, play, busy, onAsk }) {
  const [q, set] = useState(''), [now, setNow] = useState(-1), list = useRef(), hit = q.trim().toLowerCase(), shown = lines.map((l, i) => [l, i]).filter(([l]) => !hit || has([l.text, l.tr], hit));
  useEffect(() => { const t = setInterval(() => { const at = play.current.now?.(); if (at != null) setNow(lineAt(lines, at)); }, 500); return () => clearInterval(t); }, [lines]);
  useEffect(() => { if (!hit) list.current?.querySelector('.is-now')?.scrollIntoView({ block: 'nearest' }); }, [now]);
  return html`<div class="ntty-subs"><div class="ntty-acts"><${Search} value=${q} onInput=${set} placeholder="找字幕" />${onAsk && html`<${Btn} size="s" class="t-ai" icon="sparkles" busy=${busy === 'sum'} onClick=${() => onAsk('sum')}>整理重點</${Btn}><${Btn} size="s" class="t-ai" icon="languages" busy=${busy === 'tr'} onClick=${() => onAsk('tr')}>翻譯</${Btn}>`}</div>
    <ol ref=${list} class="ntty-lines">${shown.slice(0, 1500).map(([l, i]) => html`<li key=${i} class=${i === now ? 'is-now' : ''}><button type="button" onClick=${() => play.current.seek?.(l.t)}><time>${fmtClock(l.t)}</time><span>${l.text}${l.tr && html`<small>${l.tr}</small>`}</span></button></li>`)}${!shown.length && html`<li class="is-none">沒有這幾個字</li>`}</ol></div>`;
}
