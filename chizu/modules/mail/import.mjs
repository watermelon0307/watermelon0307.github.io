// 沒辦法直接連的信箱：把 .eml、.mbox 丟進來，或貼上一封信的文字。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { go } from '../../core/router.mjs';
import { Area, Btn, Icon, Note, Spinner, loadCSS, pickFiles, sheet, toast, useFileDrop } from '../../core/ui.mjs';
import { eachInMbox, parseAddresses, parseEml } from './parse.mjs';
import { ingest } from './data.mjs';

const MAX = 3000, BATCH = 40, BIG = 25e6, css = () => loadCSS(new URL('./style.css', import.meta.url).href);
const isBox = (f, head) => /\.(mbox|mbx)$/i.test(f.name) || /^From \S+/.test(head);
/** 信件檔 → 存進來。→ { added, skipped, bad, over, threads }。大檔一段一段讀，隨時可以停 */
export async function importFiles(files, { signal, onStep = () => {} } = {}) {
  const out = { added: 0, skipped: 0, bad: 0, over: false, threads: [] }; let hold = []; const flush = async () => { if (!hold.length) return; const r = await ingest(hold); out.added += r.added; out.skipped += r.skipped; out.threads.push(...r.threads); hold = []; onStep(out.added + out.skipped); }, take = async (bytes) => { const m = parseEml(bytes); if (!m) { out.bad++; return; } m.files = m.files.map((f) => (f.bytes?.length > BIG ? { ...f, bytes: undefined } : f)); hold.push(m); if (hold.length >= BATCH) await flush(); };
  for (const f of files) {
    if (signal?.aborted) break; const head = await f.slice(0, 80).text(); if (!isBox(f, head)) { await take(new Uint8Array(await f.arrayBuffer())); continue; }
    await eachInMbox(f, async (bytes) => { if (signal?.aborted) return false; if (out.added + out.skipped + hold.length >= MAX) { out.over = true; return false; } await take(bytes); }, { signal });
  } await flush(); out.threads = [...new Set(out.threads)]; return out;
}
export function openImport(files) { void css(); return sheet(({ close }) => html`<${ImportForm} files=${files} close=${close} />`, { title: '匯入信件檔', size: 's', sticky: true }).done; }
function ImportForm({ files, close }) {
  const box = useRef(), stop = useRef(null), [n, setN] = useState(null), [err, setErr] = useState('');
  const run = async (list) => { if (!list.length) return; setErr(''); setN(0); stop.current = new AbortController(); try { const r = await importFiles(list, { signal: stop.current.signal, onStep: setN }); if (!r.added && !r.skipped) { setErr('這個檔裡沒有找到信。要的是 .eml 或 .mbox。'); return; } close(r); toast(r.added ? `收進 ${r.added} 封${r.skipped ? `，${r.skipped} 封本來就有` : ''}${r.over ? `。一次最多 ${MAX} 封，剩下的分批匯入` : ''}` : '這些信本來就有了', { ms: r.over ? 8000 : 4000 }); if (r.threads.length === 1) go('#/mail/' + r.threads[0]); } catch (e) { setErr('讀到一半出錯：' + e.message); } finally { setN(null); } };
  useFileDrop(box, ({ files: l }) => run(l)); useEffect(() => { if (files?.length) run([...files]); return () => stop.current?.abort(); }, []);
  return html`<div class="cz-form ml-in" ref=${box}><button type="button" class="ml-drop" disabled=${n !== null} onClick=${async () => run(await pickFiles({ accept: '.eml,.mbox,.mbx,message/rfc822', multiple: true }))}>${n !== null ? html`<${Spinner} /><b>讀了 ${n} 封</b>` : html`<${Icon} n="upload" size=${26} /><b>選信件檔</b><small>.eml 或 .mbox，可以一次很多個</small>`}</button>${n !== null && html`<${Btn} block onClick=${() => stop.current?.abort()}>停在這裡</${Btn}>`}${err && html`<${Note} tone="bad">${err}</${Note}>`}
    <dl class="ml-how"><div><dt>Outlook</dt><dd>打開信，另存新檔選 .eml。</dd></div><div><dt>Apple 郵件</dt><dd>選信件匣，「信箱」選單的「輸出信箱」。</dd></div><div><dt>Gmail</dt><dd>信件右上的選單「下載郵件」，整個信箱用 takeout.google.com。</dd></div></dl></div>`;
}

// 「2026年5月8日 下午 2:00」「Fri, 8 May 2026 14:00」都讀得懂，讀不懂就當現在
function whenIn(s) {
  const d = /(\d{4})\s*[年/.-]\s*(\d{1,2})\s*[月/.-]\s*(\d{1,2})/.exec(s), t = /(\d{1,2})[:：](\d{2})/.exec(s); if (!d) { const n = Date.parse(s.replace(/[（(].*?[)）]/g, ' ')); return new Date(Number.isNaN(n) ? Date.now() : n); }
  let h = t ? +t[1] : 0; if (/下午|晚上|pm/i.test(s) && h < 12) h += 12; if (/上午|凌晨|am/i.test(s) && h === 12) h = 0; return new Date(+d[1], d[2] - 1, +d[3], h, t ? +t[2] : 0);
}
const LINE = (re) => new RegExp(`^[ \\t>]*(?:${re})\\s*[:：]\\s*(.+)$`, 'im');
/** 貼上來的文字 → 一封信。有「寄件者：」這種開頭就拆出來，沒有就第一行當主旨 */
export function fromPaste(text) {
  const t = String(text || '').replace(/\r\n/g, '\n').trim(); if (!t) return null; if (/^(?:received|return-path|mime-version|message-id|delivered-to):/im.test(t.slice(0, 3000))) { const m = parseEml(t); if (m) return m; }
  const at = (re) => LINE(re).exec(t.slice(0, 3000)), from = at('寄件者|寄件人|發件人|发件人|from'), subject = at('主旨|主題|主题|subject'), date = at('日期|寄件日期|傳送時間|发送时间|date|sent'), to = at('收件者|收件人|to'), heads = [from, subject, date, to].filter(Boolean), end = heads.length >= 2 ? Math.max(...heads.map((m) => m.index + m[0].length)) : 0, body = t.slice(end).trim();
  return { mid: '', refs: [], subject: subject?.[1].trim() || t.split('\n')[0].slice(0, 40), from: from ? parseAddresses(from[1])[0] : null, to: to ? parseAddresses(to[1]) : [], cc: [], replyTo: null, at: (date ? whenIn(date[1]) : new Date()).toISOString(), text: body || t, html: '', files: [], ics: '', unsub: '', bulk: false, auto: false };
}
export function openPaste() { void css(); return sheet(({ close }) => html`<${PasteForm} close=${close} />`, { title: '貼一封信', size: 'm', sticky: true }).done; }
function PasteForm({ close }) { const [v, set] = useState(''), run = async () => { const m = fromPaste(v), r = await ingest([m]); close(true); if (r.threads[0]) go('#/mail/' + r.threads[0]); else toast('這封本來就有了'); }; return html`<div class="cz-form"><${Area} auto value=${v} onInput=${set} rows=${9} max=${420} placeholder=${'連「寄件者、主旨、日期」一起貼，芝芝會自己拆開。\n只貼內文也可以。'} /><${Btn} kind="primary" size="l" block disabled=${v.trim().length < 4} onClick=${run}>讀這封信</${Btn}></div>`; }
