// 卡片編輯器：新增與修改是同一張表單。修改是邊打邊存；新增沒存就關掉，下次打開還在。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { blobs } from '../../core/blobs.mjs';
import { usePane } from '../../core/router.mjs';
import { LANGS } from '../../core/speech.mjs';
import { fmtRelDay, dateOf, nowISO } from '../../core/time.mjs';
import { Page, Btn, IconBtn, Icon, Field, Input, Area, Select, Options, Check, TagField, Note, sheet, toast, pickFiles, loadCSS, useDebounced, menu, prompt, cx } from '../../core/ui.mjs';
import { TYPES, typeOf, specOf, checkSpec, addCloze, clozeNumbers, hasCloze } from './model.mjs';
import { saveSpec, family, tree, tagsUsed, newDeck, pauseCards, resetCards, decks, colorOf } from './data.mjs';
import { recallNow, stateOf } from './plan.mjs';
import { Rich, Say } from './face.mjs';
import { MaskEditor } from './mask.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);

const LANG = [{ v: '', label: '自動判斷' }, ...LANGS.map(([v, label]) => ({ v, label })), { v: 'fr-FR', label: '法文' }, { v: 'de-DE', label: '德文' }, { v: 'es-ES', label: '西班牙文' }, { v: 'it-IT', label: '義大利文' }, { v: 'th-TH', label: '泰文' }, { v: 'vi-VN', label: '越南文' }];
export const langOptions = LANG;
export const deckOptions = (t = tree()) => { const out = [], walk = (id, deep) => t.kids(id).forEach((d) => { out.push({ v: d.id, label: t.path(d.id), color: colorOf(d) }); if (deep < 8) walk(d.id, deep + 1); }); walk(null, 0); return out; };
export function DeckSelect({ value, onChange, label = '牌組', none }) {
  return html`<${Select} label=${label} value=${value || ''} placeholder="選一副牌組" options=${[...(none ? [{ v: '', label: none }] : []), ...deckOptions(), { v: '+', label: '新的牌組', icon: 'plus' }]} onChange=${async (v) => { if (v !== '+') return onChange(v || null); const title = await prompt({ title: '新的牌組', placeholder: '例如：日文 N3', ok: '建立' }); if (title?.trim()) onChange(newDeck({ title }).id); }} />`;
}
const FIELDS = { basic: ['正面', '背面'], both: ['一面', '另一面'], type: ['題目', '答案'], spell: ['題目', '要拼的字'], listen: ['要念的字', '意思'] }, HINTS = { type: '有好幾種寫法就用斜線隔開，例如 colour / color' };
const emptySpec = (type = 'basic') => ({ type, front: '', back: '', text: '', extra: '', hint: '', lang: null, options: ['', '', '', ''], answer: [], image: null, masks: [], hideAll: false });
const hasMarks = (s) => /!\[[^\]]*\]\(|\[sound:|\$[^$]+\$|\\\(|\*\*|[\u3400-\u9fff]\[[^\]]+\](?!\()|\{\{c\d|`|^\s*[-*]\s/m.test(s || '');

// 一個文字欄：可以放圖片、聲音；有特別寫法的時候，下面會看到實際的樣子
function Words({ label, hint, value, onChange, rows = 2, auto, cloze, placeholder }) {
  const ref = useRef(), put = (s, from, to) => { const el = ref.current, a = from ?? el?.selectionStart ?? value.length, b = to ?? el?.selectionEnd ?? a; onChange(value.slice(0, a) + s + value.slice(b)); requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(a + s.length, a + s.length); }); };
  const addFile = async (file) => { try { const id = await blobs.put(file, { name: file.name || '圖片.png' }); put(file.type.startsWith('image/') ? `![](${id})` : `[sound:${id}]`); } catch (e) { toast(e.message || '這個檔案放不進來，換小一點的試試'); } };
  const file = async (accept) => { const [f] = await pickFiles({ accept }); if (f) addFile(f); };
  const cut = (same) => { const el = ref.current, r = addCloze(value, el?.selectionStart ?? value.length, el?.selectionEnd ?? value.length, { same }); onChange(r.text); requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(r.from, r.to); }); };
  const paste = (e) => { const f = [...(e.clipboardData?.files || [])].find((x) => /^(image|audio)\//.test(x.type)); if (f) { e.preventDefault(); addFile(f); } };
  return html`<${Field} label=${label} hint=${hint} end=${html`<span class="ke-tools">${cloze && html`<${Btn} size="s" icon="square-dashed" onMouseDown=${(e) => e.preventDefault()} onClick=${() => cut(false)}>挖空</${Btn}>`}<${IconBtn} n="image" size="s" label="放圖片" onClick=${() => file('image/*')} /><${IconBtn} n="audio-lines" size="s" label="放聲音檔" onClick=${() => file('audio/*')} /></span>`}>
    <${Area} areaRef=${ref} value=${value} onInput=${onChange} rows=${rows} max=${260} auto=${auto} placeholder=${placeholder} aria-label=${label} onPaste=${paste} onKeyDown=${(e) => { if (cloze && (e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'c') { e.preventDefault(); cut(e.altKey); } }} />${hasMarks(value) && html`<div class="ke-see"><${Rich} text=${cloze ? value.replace(/\{\{c\d+::([\s\S]*?)(?:::[^}]*)?\}\}/g, '\uE000$1\uE001') : value} /></div>`}</${Field}>`;
}
function ChoiceFields({ s, set }) {
  const opts = s.options?.length ? s.options : ['', '', '', ''], put = (i, v) => set({ options: opts.map((o, k) => (k === i ? v : o)) }), mark = (i) => set({ options: opts, answer: s.answer.includes(i) ? s.answer.filter((x) => x !== i) : [...s.answer, i].sort() }), drop = (i) => set({ options: opts.filter((_, k) => k !== i), answer: s.answer.filter((x) => x !== i).map((x) => (x > i ? x - 1 : x)) });
  return html`<${Field} label="選項" hint="勾起來的是對的，可以不只一個"><div class="ke-opts">${opts.map((o, i) => html`<div key=${i}><${Check} on=${s.answer.includes(i)} label=${`第 ${i + 1} 個是對的`} onChange=${() => mark(i)} /><${Input} value=${o} onInput=${(v) => put(i, v)} placeholder=${`選項 ${i + 1}`} aria-label=${`選項 ${i + 1}`} />${opts.length > 2 && html`<${IconBtn} n="x" size="s" label="拿掉這個選項" onClick=${() => drop(i)} />`}</div>`)}${opts.length < 8 && html`<${Btn} kind="plain" size="s" icon="plus" onClick=${() => set({ options: [...opts, ''] })}>加一個選項</${Btn}>`}</div></${Field}>`;
}
export function SpecFields({ s, set, auto }) {
  const [front, back] = FIELDS[s.type] || [], [open, setOpen] = useState(!!(s.extra || s.hint || s.lang));
  return html`${s.type === 'cloze' ? html`<${Words} label="整句話" cloze rows=${3} auto=${auto} value=${s.text} onChange=${(text) => set({ text })} placeholder="台灣最高的山是玉山" hint=${hasCloze(s.text) ? `挖了 ${clozeNumbers(s.text).length} 個空，會變成 ${clozeNumbers(s.text).length} 張` : '選取重點，按「挖空」'} />`
    : s.type === 'mask' ? html`<${MaskEditor} image=${s.image} masks=${s.masks} hideAll=${s.hideAll} onChange=${set} /><${Field} label="題目" hint="可以不填"><${Input} value=${s.front} onInput=${(v) => set({ front: v })} placeholder="例如：細胞的構造" /></${Field}>`
      : s.type === 'choice' ? html`<${Words} label="題目" auto=${auto} value=${s.front} onChange=${(v) => set({ front: v })} /><${ChoiceFields} s=${s} set=${set} />`
        : html`<${Words} label=${front} auto=${auto} value=${s.front} onChange=${(v) => set({ front: v })} /><${Words} label=${back} hint=${HINTS[s.type]} value=${s.back} onChange=${(v) => set({ back: v })} />`}
    ${open ? html`<${Words} label="補充" value=${s.extra} onChange=${(extra) => set({ extra })} placeholder="例句、說明，翻面後才看得到" /><${Field} label="提示"><${Input} value=${s.hint} onInput=${(hint) => set({ hint })} placeholder="想不起來的時候可以點開" /></${Field}><${Field} label="用什麼語言念"><${Select} value=${s.lang || ''} options=${LANG} label="用什麼語言念" onChange=${(v) => set({ lang: v || null })} /></${Field}>` : html`<${Btn} kind="plain" size="s" icon="plus" class="ke-more" onClick=${() => setOpen(true)}>補充、提示、發音</${Btn}>`}`;
}
function TypePick({ value, onChange }) { const [all, set] = useState(TYPES.findIndex((t) => t.v === value) > 2); return html`<${Field} label="種類"><${Options} label="種類" cols=${4} value=${value} options=${all ? TYPES.map(({ v, label, icon }) => ({ v, label, icon })) : [...TYPES.slice(0, 3).map(({ v, label, icon }) => ({ v, label, icon })), { v: '…', label: '更多', icon: 'ellipsis' }]} onChange=${(v) => (v === '…' ? set(true) : onChange(v))} /></${Field}>`; }

// 新增。draft：上次打到一半的
export function NewForm({ deckId, init, onClose, noteId = null, onSaved }) {
  const start = () => ({ ...emptySpec(settings.peek('cards.type', 'basic')), ...settings.peek('cards.draft', {}), ...init }), [s, setS] = useState(start), [deck, setDeck] = useState(deckId || (store.peek(settings.peek('cards.lastDeck'))?.deletedAt === null ? settings.peek('cards.lastDeck') : null) || decks()[0]?.id || null), [tags, setTags] = useState([]), [err, setErr] = useState(null), [n, setN] = useState(0), keep = useDebounced((v) => settings.set('cards.draft', v), 500);
  const set = (p) => setS((o) => { const v = { ...o, ...p }; setErr(null); if (!init) keep(v); return v; });
  const save = (again) => { const bad = checkSpec(s); if (bad) return setErr(bad); try { const at = deck || newDeck({ title: '我的卡片' }).id, ids = saveSpec(s, { deckId: at, tags, noteId }); setDeck(at); settings.set('cards.lastDeck', at); settings.set('cards.type', s.type); keep({}); settings.set('cards.draft', {}); onSaved?.(ids); if (!again) { toast(ids.length > 1 ? `加了 ${ids.length} 張` : '加好了', { undo: true }); return onClose?.(); } setS({ ...emptySpec(s.type), lang: s.lang }); setN((k) => k + 1); } catch (e) { setErr(e.message); } };
  return html`<div class="ke" onKeyDown=${(e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); save(true); } }}><${TypePick} value=${s.type} onChange=${(type) => set({ type, ...(type === 'cloze' && !s.text && s.front && { text: s.front }) })} /><${SpecFields} key=${s.type + n} s=${s} set=${set} auto />
    <div class="ke-two"><${Field} label="牌組"><${DeckSelect} value=${deck} onChange=${setDeck} /></${Field}><${Field} label="標籤"><${TagField} value=${tags} onChange=${setTags} suggest=${tagsUsed()} /></${Field}></div>
    ${err && html`<${Note} tone="warn">${err}</${Note}>`}<footer class="ke-foot"><${Btn} kind="primary" size="l" block onClick=${() => save(true)}>存起來，再加一張</${Btn}><${Btn} kind="plain" onClick=${() => save(false)}>存好就好</${Btn}></footer>${n > 0 && html`<p class="ke-n" role="status">這次加了 ${n} 張</p>`}</div>`;
}
// 修改：停下來就存，同一份內容的其他張一起改
export function EditForm({ card, onClose }) {
  const ids = useRef(family(card).map((c) => c.id)), [s, setS] = useState(() => specOf(card, family(card))), [err, setErr] = useState(null), dirty = useRef(null);
  const write = () => { const v = dirty.current; if (!v) return; const bad = checkSpec(v); if (bad) return setErr(bad); setErr(null); dirty.current = null; ids.current = saveSpec(v, { ids: ids.current, merge: 'card-' + card.id }); }, soon = useDebounced(write, 500); useEffect(() => () => { if (dirty.current && !checkSpec(dirty.current)) write(); }, []);
  const set = (p) => setS((o) => { const v = { ...o, ...p }; dirty.current = v; soon(); return v; }), c = store.get(card.id) || card, all = ids.current;
  return html`<div class="ke"><${SpecFields} s=${s} set=${set} /><div class="ke-two"><${Field} label="牌組"><${DeckSelect} value=${c.deckId} onChange=${(deckId) => deckId && store.updateMany(all, { deckId }, { label: '移動卡片' })} /></${Field}><${Field} label="標籤"><${TagField} value=${c.tags || []} onChange=${(tags) => store.updateMany(all, { tags }, { label: '修改標籤' })} suggest=${tagsUsed()} /></${Field}></div>${err && html`<${Note} tone="warn">${err}，先不存</${Note}>`}<${Memory} card=${c} /></div>`;
}
// 這張卡記得怎樣：一句話加一條忘記的曲線
export function Memory({ card: c }) {
  const st = stateOf(c), log = c.log || []; if (st === 'suspended') return html`<p class="ke-mem">這張暫停中，不會出現在複習裡。</p>`; if (st === 'new') return html`<p class="ke-mem">還沒看過。</p>`;
  const now = nowISO(), chance = Math.round(recallNow(c, now) * 100), S = c.srs.stability, span = Math.max(7, Math.min(365, S * 3)), y = (d) => (1 + (0.9 ** (-1 / 0.1542) - 1) * (d / S)) ** -0.1542, W = 220, H = 48, pts = Array.from({ length: 45 }, (_, i) => `${((i / 44) * W).toFixed(1)},${(H - y((i / 44) * span) * (H - 4)).toFixed(1)}`).join(' '), at = Math.max(0, (Date.parse(now) - Date.parse(c.srs.lastReview)) / 86400000), x = Math.min(W, (at / span) * W);
  return html`<div class="ke-mem"><div><p>下次 <b>${fmtRelDay(dateOf(c.due))}</b>，現在大約記得 <b>${chance}%</b></p><small>看過 ${log.length || c.srs.reps} 次${c.srs.lapses ? `，忘了 ${c.srs.lapses} 次` : ''}</small></div><svg viewBox=${`0 -2 ${W} ${H + 4}`} role="img" aria-label=${`忘記的速度：${Math.round(span)} 天後大約記得 ${Math.round(y(span) * 100)}%`}><polyline points=${pts} /><circle cx=${x} cy=${H - y(at) * (H - 4)} r="3.5" /></svg></div>`;
}

export function openEditor(card, opt = {}) {
  if (!card) return sheet(({ close }) => html`<${NewForm} ...${opt} onClose=${close} />`, { title: '新卡片', size: 'm' });
  const kin = family(card), ids = kin.map((c) => c.id), paused = stateOf(card) === 'suspended';
  return sheet(({ close }) => html`<${EditForm} card=${card} onClose=${close} />`, { title: `${typeOf(card).label}卡片`, size: 'm', side: true, actions: ({ close }) => html`<${Btn} kind="plain" size="s" onClick=${(e) => menu(e.currentTarget, [{ label: paused ? '恢復' : '暫停', icon: paused ? 'play' : 'circle-pause', run: () => pauseCards(ids, !paused) }, { label: '重新開始記', icon: 'rotate-ccw', hint: '當成沒看過', run: () => { resetCards(ids); toast('重新開始了', { undo: true }); } }, (card.srs?.lapses || 0) > 2 && { label: '改寫這張', icon: 'wand-sparkles', run: () => import('./rewrite.mjs').then((m) => m.openRewrite(card.id)) }, '-', { label: ids.length > 1 ? `刪除這份內容（${ids.length} 張）` : '刪除', icon: 'trash-2', danger: true, run: () => { close(); store.remove(ids, { label: '刪除卡片' }); toast('移到垃圾桶了', { undo: true }); } }].filter(Boolean))}>更多</${Btn}>` });
}
export function NewPage({ query = {} }) { const pane = usePane(); return html`<${Page} title="新卡片" back class="kc ke-page"><${NewForm} deckId=${query.deck} noteId=${query.note || null} init=${query.type || query.front ? { ...(query.type && { type: query.type }), ...(query.front && { front: query.front }), ...(query.back && { back: query.back }) } : undefined} onClose=${() => pane.back()} /></${Page}>`; }
export { Icon, cx, Say };
