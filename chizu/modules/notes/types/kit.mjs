// 各種類型共用的東西：錄音、筆記的欄位（info）、時間連結、把區塊分成幾份各自編輯。
import { html, useState, useRef, useEffect, useLayoutEffect } from '../../../core/lib.mjs';
import { loadCSS, Icon } from '../../../core/ui.mjs';
import { blobs } from '../../../core/blobs.mjs';
import { fmtClock } from '../../../core/time.mjs';
import { newBlock } from '../../../fmt/blocks.mjs';
import { canListen, listen } from '../../../core/speech.mjs';
import { go } from '../../../core/router.mjs';
import { BlockEditor } from '../../../editor/index.mjs';
import { blockType, blocksSig } from '../../../editor/registry.mjs';
import { nameOf } from '../data.mjs';
import { useRemarkBox } from '../page/remarks.mjs';
import '../../../editor/blocks/index.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);

export const blank = (b) => b.type === 'paragraph' && !(b.content || '').trim();
export const orEmpty = (blocks) => (blocks.length ? blocks : [newBlock('paragraph')]);
/** 筆記的欄位（會議時間、書名、課程…）：[值, 改]。連續打字併成同一步復原 */
export function infoOf(note, save, label = '修改欄位') { const v = note.info || {}; return [v, (patch) => save({ info: { ...v, ...patch } }, { label, merge: 'info:' + Object.keys(patch)[0] })]; }

// ---------- 一則筆記分成幾份，各自編輯 ----------
/** keyOf(區塊) 說它屬於哪一份；存回去時照 order 接起來。回傳 [of(哪一份), put(哪一份, 新的區塊, info)] */
export function useGroups(note, save, order, keyOf, stamp) {
  const kept = useRef({}).current, latest = useRef(); latest.current = note.blocks || [];
  // 編輯器認的是同一個陣列：內容沒被別人改過，就把它上次給的那一份原樣還它，游標才不會跳
  const of = (k) => { const list = latest.current.filter((b) => keyOf(b) === k), had = kept[k]; return had && had.out.length === list.length && had.out.every((b, i) => b === list[i]) ? had.raw : list; };
  const put = (k, raw, info) => { const out = stamp ? raw.map((b) => stamp(b, k)) : raw; kept[k] = { raw, out }; latest.current = order.flatMap((x) => (x === k ? out : latest.current.filter((b) => keyOf(b) === x))); save({ blocks: latest.current }, info); };
  return [of, put];
}
const stamped = new WeakMap();
/** 課堂的「重點」「總結」記在區塊的 zone；同一塊只做一次，參照才會一樣 */
export function withZone(b, zone) { if ((b.zone || null) === zone) return b; let s = stamped.get(b); if (!s || (s.zone || null) !== zone) { s = { ...b, zone }; if (!zone) delete s.zone; stamped.set(b, s); } return s; }

/** 標題下面的文字：就是平常的編輯器，多認得時間連結 */
export function Text({ note, seek, ...p }) {
  const link = (x) => { if (seek && onTime(seek)(x)) return true; if (x.type === 'tag') { go('#/notes/tag/' + encodeURIComponent(x.tag)); return true; } return false; };
  return html`<${BlockEditor} noteId=${note.id} label=${nameOf(note)} checkable onLink=${link} ...${useRemarkBox()} ...${p} />`;
}
/** 直接用編輯器裡那種區塊的樣子（播放器…），不另外做一份 */
export function Piece({ block, onChange, readOnly }) {
  blocksSig.value; const View = blockType(block.type)?.View, api = { block: () => block, update: (id, p, i) => onChange(p, i), insert() {}, replace() {}, leave() {}, selectBlocks() {}, focus() {} };
  return View ? html`<${View} block=${block} update=${onChange} api=${api} readOnly=${readOnly} selected=${false} />` : null;
}

// ---------- 版面 ----------
/** 需要寬一點的類型（畫布、資料表、課堂）：放寬筆記頁中間那一欄 */
export function useWide(ref, px = 1240) { useLayoutEffect(() => { const col = ref.current?.closest('.nt-in'); if (!col || col.closest('.is-read')) return undefined; col.style.setProperty('--nw', px + 'px'); return () => col.style.removeProperty('--nw'); }, []); }
/** 填滿剩下的高度：畫布、心智圖這種自己會捲的 */
export function useFill(ref, { min = 380, gap = 20 } = {}) {
  const [h, set] = useState(min);
  useLayoutEffect(() => {
    const el = ref.current, box = el?.closest('.cz-pb'); if (!box) return undefined;
    const fit = () => { const css = getComputedStyle(box), dock = Math.max(parseFloat(css.paddingBottom) || 0, parseFloat(css.getPropertyValue('--dock-h')) || 0), top = el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop; set(Math.max(min, Math.round(box.clientHeight - top - dock - gap))); };
    fit(); const ro = new ResizeObserver(fit); ro.observe(box); return () => ro.disconnect();
  }, []);
  return h;
}

// ---------- 影音的時間點：[03:12](#t=192&b=哪一段) ----------
export const timeLink = (t, id) => `[${fmtClock(t)}](#t=${Math.floor(t)}${id ? '&b=' + id : ''}) `;
export const onTime = (seek) => (l) => { const m = /#t=(\d+(?:\.\d+)?)(?:&b=([\w-]+))?$/.exec(l.href || ''); if (!m) return false; seek(+m[1], m[2]); return true; };
/** 在筆記最後加一條時間點，游標停在後面 */
export function addTime(api, t, { id, extra } = {}) { if (!api) return; const list = api.blocks?.() || [], last = list.at(-1), b = newBlock('bullet', { content: timeLink(t, id) }); if (last && blank(last)) api.replace([last.id], [...(extra ? [extra] : []), b]); else api.insert([...(extra ? [extra] : []), b], last?.id ?? null); setTimeout(() => api.focus(b.id, 'end'), 60); }

// ---------- 錄音 ----------
const WHY = { NotAllowedError: '沒有麥克風的權限。到瀏覽器的網站設定打開麥克風，再按一次。', NotFoundError: '找不到麥克風，接上之後再試。', NotReadableError: '麥克風正被別的程式用著，關掉之後再試。' };
const FORMATS = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];
/** 錄音。離開頁面時會自己停下來存好，不會白錄。onDone({ blobId, dur, marks, transcript }) */
export function useRecorder(onDone, { words = true } = {}) {
  const [s, set] = useState({ state: 'idle', secs: 0, level: 0, text: '', marks: [], error: '' }), r = useRef({}).current, cb = useRef(onDone); cb.current = onDone;
  const now = () => (r.t0 ? (r.held + (r.paused ? 0 : performance.now() - r.t0)) / 1000 : 0);
  const quit = () => { clearInterval(r.tick); r.ear?.stop?.(); r.ctx?.close?.().catch(() => {}); r.stream?.getTracks().forEach((t) => t.stop()); };
  const start = async () => {
    if (r.rec) return; if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { set((o) => ({ ...o, error: '這個瀏覽器不能錄音，可以改成匯入錄音檔。' })); return; }
    set({ state: 'wait', secs: 0, level: 0, text: '', marks: [], error: '' });
    try { r.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch (e) { set((o) => ({ ...o, state: 'idle', error: WHY[e.name] || '麥克風打不開，再試一次。' })); return; }
    const type = FORMATS.find((t) => MediaRecorder.isTypeSupported?.(t)), rec = r.rec = new MediaRecorder(r.stream, type ? { mimeType: type } : undefined), parts = []; Object.assign(r, { t0: performance.now(), held: 0, paused: false, marks: [], lines: [], full: '' });
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    rec.onstop = async () => { const dur = Math.round(r.end * 10) / 10; quit(); r.rec = null; const blob = new Blob(parts, { type: rec.mimeType || type || 'audio/webm' }), blobId = blob.size ? await blobs.put(blob, { name: '錄音' }) : null, out = { blobId, dur, marks: r.marks, transcript: r.lines }; set((o) => ({ ...o, state: 'idle', secs: 0, level: 0, text: '' })); if (blobId) cb.current(out); r.ok?.(out); };
    rec.start(1000); set((o) => ({ ...o, state: 'on' }));
    try { r.ctx = new (window.AudioContext || window.webkitAudioContext)(); const an = r.ctx.createAnalyser(); an.fftSize = 512; r.ctx.createMediaStreamSource(r.stream).connect(an); r.buf = new Uint8Array(an.fftSize); r.an = an; } catch { r.an = null; }
    r.tick = setInterval(() => { let level = 0; if (r.an && !r.paused) { r.an.getByteTimeDomainData(r.buf); let n = 0; for (const v of r.buf) n += ((v - 128) / 128) ** 2; level = Math.min(1, Math.sqrt(n / r.buf.length) * 4); } set((o) => ({ ...o, secs: now(), level })); }, 120);
    // 邊錄邊打字：有的瀏覽器不讓兩個同時用麥克風，不行就只錄音
    if (words && canListen()) listen({ continuous: true, who: 'notes-rec', onText: (t, sure) => { r.full = t; set((o) => ({ ...o, text: t.slice(-160) })); if (sure) { const had = r.lines.reduce((n, l) => n + l.text.length, 0), add = t.slice(had); if (add.trim()) r.lines.push({ t: Math.max(0, Math.round(now() - add.length / 4)), text: add }); } } }).then((ear) => { r.ear = ear; ear.done.catch(() => {}); if (!r.rec) ear.stop(); }, () => {});
  };
  const stop = () => new Promise((ok) => { if (!r.rec) return ok(null); r.end = now(); r.ok = ok; r.rec.stop(); });
  const hold = () => { if (!r.rec) return; if (r.paused) { r.rec.resume(); r.t0 = performance.now(); r.paused = false; } else { r.held += performance.now() - r.t0; r.paused = true; r.rec.pause(); } set((o) => ({ ...o, state: r.paused ? 'held' : 'on' })); };
  const mark = (text = '') => { const m = { t: Math.round(now()), text }; r.marks.push(m); set((o) => ({ ...o, marks: [...r.marks] })); return m; };
  useEffect(() => () => { if (r.rec) { r.end = now(); r.rec.stop(); } else quit(); }, []);
  return { ...s, live: s.state === 'on' || s.state === 'held', start, stop, hold, mark };
}
export const Level = ({ v }) => html`<span class="ntty-level" aria-hidden="true">${[.5, .8, 1, .7, .45].map((k, i) => html`<i key=${i} style=${{ '--v': Math.max(.12, v * k) }} />`)}</span>`;
/** 會議、課堂用的小錄音鈕 */
export function RecChip({ onDone }) {
  const rec = useRecorder(onDone); if (rec.error) return html`<button type="button" class="ntty-rec is-bad" onClick=${rec.start}><${Icon} n="mic-off" />${rec.error}</button>`;
  return rec.live ? html`<span class="ntty-rec is-live"><${Level} v=${rec.level} /><time>${fmtClock(rec.secs)}</time><button type="button" onClick=${rec.hold}>${rec.state === 'held' ? '繼續' : '暫停'}</button><button type="button" onClick=${rec.stop}>停下來存好</button></span>` : html`<button type="button" class="ntty-rec" disabled=${rec.state === 'wait'} onClick=${rec.start}><${Icon} n="mic" />錄音</button>`;
}
export const audioBlock = ({ blobId, dur, marks, transcript }, title) => newBlock('audio', { blobId, title, dur, marks: marks || [], transcript: transcript || [] });
