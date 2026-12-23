// 教材：匯入課文，一段一段讀。點單字看意思、加入詞庫；點段落看講解。
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { nowISO, today } from '../../core/time.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Area, Btn, EditText, Empty, Field, Icon, Input, List, Note, Row, Seg, Spinner, blobs, confirm, cx, download, pickFiles, popover, sheet, toast, useMore } from './kit.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { Frame, Say, Sub, useStudyClock } from './bits.mjs';
import { words } from './bank/yuwen.mjs';
import { LANGS } from './bank/index.mjs';
import { language, makeLookup, paragraphsOf, tokensOf } from './explain.mjs';
import { ACCEPT, readAny } from './files-in.mjs';
import { courseOf, readParts, textbooks } from './data.mjs';
import { CoursePick } from './forms.mjs';
import { fromText, paperForm } from './paper-new.mjs';
import { Side, WordCard, WordsSheet } from './read-side.mjs';

const NAMES = { ja: '日文', ko: '韓文', en: '英文', zh: '中文' }, MAX = 200000;
function List_() {
  const pane = usePane(), list = textbooks(), add = () => importBook().then((b) => b && pane.go('#/academy/read/' + b.id)), more = [{ label: '從教材或筆記出題', icon: 'list-checks', run: () => paperForm({ source: 'mine' }) }, { label: '檢討一份考卷', icon: 'scan-text', run: () => pane.go('#/academy/check') }];
  if (!list.length) return html`<${Frame} tab="read" title="教材" more=${more}><${Empty} art=${html`<${Chizu} state="read" size=${132} label="" />`} title="放一篇想讀懂的文章" text="PDF、Word、照片或貼上的文字都可以。會切成一段一段，點單字就看得到意思。" action=${html`<${Btn} kind="primary" size="l" onClick=${add}>匯入教材</${Btn}>`} /></${Frame}>`;
  return html`<${Frame} tab="read" title="教材" more=${more} actions=${html`<${Btn} icon="plus" onClick=${add}>匯入</${Btn}>`}><${List} class="ac-books">${list.map((b) => { const r = readParts(b), c = courseOf(b); return html`<${Row} key=${b.id} icon="book-open" title=${b.title} sub=${[NAMES[b.lang], c?.title, r.done === r.total ? '讀完了' : r.done ? `讀到第 ${r.done + 1} 段` : '還沒開始'].filter(Boolean).join('・')} meta=${html`<i class="ac-bar"><u style=${{ width: (r.done / Math.max(1, r.total)) * 100 + '%' }}></u></i>`} href=${'#/academy/read/' + b.id} />`; })}</${List}></${Frame}>`;
}
// ---------- 匯入 ----------
export function importBook({ courseId = null, file = null } = {}) { return sheet(({ close }) => html`<${Import} close=${close} courseId=${courseId} file=${file} />`, { title: '匯入教材', size: 'l' }).done; }
function Import({ close, courseId, file }) {
  const pane = usePane(), [s, setS] = useState({ title: '', text: '', lang: '', courseId, blobId: null, note: '', file: null }), set = (p) => setS((x) => ({ ...x, ...p })), [busy, setBusy] = useState(null), [err, setErr] = useState(null), ctl = useRef(null), lang = s.lang || (s.text.trim() ? language(s.text) : 'ja'), parts = useMemo(() => paragraphsOf(s.text), [s.text]);
  const read = async (fs) => { if (!fs?.length) return; ctl.current = new AbortController(); setErr(null); setBusy({ p: 0 }); try { const got = []; for (const [i, f] of fs.entries()) got.push(await readAny(f, { signal: ctl.current.signal, onProgress: (p) => setBusy({ p: (i + (p || 0)) / fs.length }) })); const text = got.map((g) => g.text).join('\n\n'); if (text.length > MAX) throw new Error(`這份有 ${Math.round(text.length / 10000)} 萬字，太長了。整本書可以到「閱讀」打開，這裡放一課或一章就好。`); set({ text, title: s.title || got[0].title, note: got.map((g) => g.note).find(Boolean) || '', blobId: got[0].blobId, file: { name: fs[0].name, type: fs[0].type } }); } catch (e) { if (e.name !== 'AbortError') setErr(e); } setBusy(null); };
  useEffect(() => { if (file) read([file]); }, []);
  const save = () => { const b = store.create('textbook', { title: s.title.trim() || parts[0].slice(0, 24), lang, courseId: s.courseId, blobId: s.blobId, file: s.file, parts: parts.map((text, i) => ({ id: 'p' + i, text, note: '', read: null })), readAt: nowISO() }); close(b); };
  if (busy) return html`<div class="ac-wait"><${Spinner} /><p>正在讀檔案${busy.p > 0.02 ? ` ${Math.round(busy.p * 100)}%` : '…'}</p><${Btn} onClick=${() => { ctl.current?.abort(); setBusy(null); }}>停止</${Btn}></div>`;
  return html`<div class="cz-form"><div class="cz-form-2"><${Btn} size="l" block icon="file-up" onClick=${async () => read(await pickFiles({ accept: ACCEPT }))}>選檔案</${Btn}><${Btn} size="l" block icon="camera" onClick=${async () => read(await pickFiles({ accept: 'image/*', multiple: true }))}>拍照或圖片</${Btn}></div>
    ${err && html`<${Note} tone="warn" action=${err.setup && html`<${Btn} size="s" onClick=${() => { close(); pane.go('#/agents/models'); }}>接上模型</${Btn}>`}>${err.message}</${Note}>`}${s.note && html`<${Note}>${s.note}</${Note}>`}
    <${Field} label=${s.file ? '讀到的內容，有錯字可以直接改' : '或貼上文字'}><${Area} rows=${7} max=${300} value=${s.text} onInput=${(text) => set({ text })} placeholder="空一行就是新的一段" /></${Field}>
    <${Field} label="標題"><${Input} value=${s.title} onInput=${(title) => set({ title })} placeholder=${parts[0]?.slice(0, 24) || '例如：第三課 課文'} /></${Field}>
    <${Field} label="語言"><${Seg} block label="語言" value=${lang} options=${Object.entries(NAMES).map(([v, label]) => ({ v, label }))} onChange=${(v) => set({ lang: v })} /></${Field}>
    <${Field} label="科目"><${CoursePick} value=${s.courseId} onChange=${(id) => set({ courseId: id })} /></${Field}>
    <${Btn} kind="primary" size="l" block disabled=${!parts.length} onClick=${save}>${parts.length ? `開始讀，共 ${parts.length} 段` : '開始讀'}</${Btn}></div>`;
}

// ---------- 閱讀 ----------
const dicts = new Map();
/** 單字表第一次要連網抓，抓過就離線也有 */
function useDict(lang) { const [d, set] = useState(dicts.get(lang) || null), [err, setErr] = useState(false); useEffect(() => { if (d || !LANGS[lang]) return; words(lang).then((l) => { dicts.set(lang, l); set(l); }, () => setErr(true)); }, [lang]); return [useMemo(() => (d ? makeLookup(d, lang) : () => null), [d, lang]), err]; }
function Par({ p, i, on, lang, lookup, onPick, onWord }) {
  const tokens = useMemo(() => (lang === 'zh' ? [{ t: p.text }] : tokensOf(p.text, lang, lookup)), [p.text, lang, lookup]);
  return html`<div class=${cx('ac-par', on && 'is-at', p.read && 'is-read')} data-i=${i}><button type="button" class="ac-par-n num" aria-label=${`第 ${i + 1} 段的講解`} onClick=${() => onPick(i, true)}>${p.read ? html`<${Icon} n="check" size=${15} />` : i + 1}</button><p lang=${lang} onClick=${() => onPick(i)}>${tokens.map((t, k) => (t.word ? html`<span key=${k} class=${t.e ? 'w is-in' : 'w'} onClick=${(e) => { e.stopPropagation(); onPick(i); onWord(e.currentTarget, t, p); }}>${t.t}</span>` : t.t))}</p></div>`;
}
function Reader({ b }) {
  const pane = usePane(), wide = pane.size === 'wide', parts = b.parts || [], r = readParts(b), [at, setAt] = useState(Math.max(0, parts.findIndex((p) => !p.read))), [lookup, noDict] = useDict(b.lang), box = useRef(), [n, mark] = useMore(parts.length, 30), p = parts[at] || parts[0], from = Math.max(n, Math.min(parts.length, at + 10));
  useStudyClock({ title: b.title, courseId: b.courseId, lang: LANGS[b.lang] ? b.lang : null, ref: b.id }); usePlace({ title: b.title, ids: [b.id], text: () => `正在讀「${b.title}」第 ${at + 1} 段：\n${p?.text || ''}` });
  useEffect(() => { if (at > 1) box.current?.querySelector(`[data-i="${at}"]`)?.scrollIntoView({ block: 'center' }); }, []);
  const save = (i, patch, label) => store.update(b.id, (d) => { d.parts[i] = { ...d.parts[i], ...patch }; d.readAt = nowISO(); }, { undo: !!label, label: label || '讀教材' });
  const step = (i) => { if (i < 0 || i >= parts.length) return; setAt(i); requestAnimationFrame(() => box.current?.querySelector(`[data-i="${i}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })); };
  const read = (i, on = true) => { save(i, { read: on ? today() : null }); if (on && i === at && i + 1 < parts.length) step(i + 1); if (on && r.done + 1 === r.total) toast('整篇讀完了'); };
  const side = (i, close) => html`<${Side} key=${i} b=${b} i=${i} lookup=${lookup} noDict=${noDict} save=${save} onRead=${(on) => { read(i, on); close?.(); }} />`;
  const pick = (i, open) => { setAt(i); if (!wide && open) sheet(({ close }) => { const now = store.get(b.id); return html`<${Side} inSheet b=${now} i=${i} lookup=${lookup} noDict=${noDict} save=${save} onRead=${(on) => { close(); read(i, on); }} />`; }, { title: `第 ${i + 1} 段` }); };
  const quiz = async () => { try { await fromText({ text: parts.map((x) => x.text).join('\n\n'), title: b.title, courseId: b.courseId, lang: b.lang }); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  const more = [b.lang !== 'zh' && { label: '生字表', icon: 'book-a', run: () => WordsSheet(b, lookup) }, { label: '用這篇出題', icon: 'list-checks', run: quiz }, { label: '改這一段的文字', icon: 'pencil', run: () => sheet(({ close }) => { const [v, set] = useState(p.text); return html`<div class="cz-form"><${Area} rows=${6} max=${420} value=${v} onInput=${set} aria-label="這一段的文字" /><${Btn} kind="primary" size="l" block disabled=${!v.trim()} onClick=${() => { save(at, { text: v.trim(), ex: null }, '改課文'); close(); }}>儲存</${Btn}></div>`; }, { title: `改第 ${at + 1} 段` }) }, b.blobId && { label: '下載原始檔', icon: 'download', run: async () => { const f = await blobs.blob(b.blobId); f ? download(f, b.file?.name || b.title, f.type) : toast('原始檔不在這台裝置上', { tone: 'bad' }); } }, '-', { label: '刪除教材', icon: 'trash', danger: true, run: async () => { if (await confirm({ title: `刪除「${b.title}」？`, text: '你寫的註解也會一起刪除。30 天內可以從垃圾桶放回來。', ok: '刪除', danger: true })) { store.remove(b.id, { label: '刪除教材' }); toast('已刪除', { undo: true }); pane.go('#/academy/read'); } } }].filter(Boolean);
  return html`<${Sub} wide=${wide} title=${html`<${EditText} tag="h1" value=${b.title} onSave=${(title) => title && store.update(b.id, { title })} />`} sub=${`讀了 ${r.done}/${r.total} 段`} more=${more} foot=${!wide && html`<div class="ac-pf"><${Btn} size="l" icon="book-open-text" onClick=${() => pick(at, true)}>講解</${Btn}><${Say} text=${p?.text || ''} lang=${b.lang} id=${'p' + at} label="唸這一段" /><span class="sp" /><${Btn} kind="primary" size="l" class="ac-pn" onClick=${() => read(at, !p.read)}>${p?.read ? '還沒讀完' : '讀好了'}</${Btn}></div>`}>
    <div class=${cx('ac-read', wide && 'has-side')}><div ref=${box}>${parts.slice(0, from).map((x, i) => html`<${Par} key=${x.id} p=${x} i=${i} on=${i === at} lang=${b.lang} lookup=${lookup} onPick=${pick} onWord=${(el, t, part) => popover(el, ({ close }) => html`<${WordCard} t=${t} lang=${b.lang} text=${part.text} close=${close} />`, { width: 280 })} />`)}${from < parts.length && html`<div ref=${mark}></div>`}</div>${wide && html`<aside>${side(at)}</aside>`}</div></${Sub}>`;
}
export default function Read({ id, query }) {
  const pane = usePane(), b = id && store.get(id);
  useEffect(() => { if (!id && query.add) importBook({ courseId: query.course || null }).then((x) => pane.go('#/academy/read' + (x ? '/' + x.id : ''))); }, []);
  if (!id) return html`<${List_} />`; if (!b || b.deletedAt || b.kind !== 'textbook') return html`<${Sub} title="教材"><${Empty} icon="book-open" title="找不到這份教材" text="可能已經刪掉了，垃圾桶裡 30 天內還找得到。" action=${html`<${Btn} onClick=${() => pane.go('#/academy/read')}>看全部教材</${Btn}>`} /></${Sub}>`;
  return html`<${Reader} b=${b} />`;
}
