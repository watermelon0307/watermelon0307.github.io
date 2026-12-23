// 匯入：Anki 牌組檔、CSV／TSV、Quizlet 或試算表貼上。都是先看過、選好欄位，再放進來。
import { html, useState, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { usePane } from '../../core/router.mjs';
import { nowISO } from '../../core/time.mjs';
import { Page, Btn, Field, Area, Select, Check, Toggle, Note, Icon, Progress, pickFiles, useFileDrop, toast } from '../../core/ui.mjs';
import { mimeOf } from '../../fmt/media.mjs';
import { shortId } from '../../core/id.mjs';
import { readTable, guessRoles, toSpecs, ROLES, SEPS } from './table.mjs';
import { createCards, deckAt, tree } from './data.mjs';
import { DeckSelect } from './edit.mjs';
import { RichLine } from './face.mjs';

const rest = () => new Promise((ok) => setTimeout(ok));                              // 讓畫面有機會更新進度
export default function Import({ query = {} }) {
  const [src, setSrc] = useState(null), [err, setErr] = useState(null), [busy, setBusy] = useState(''), [text, setText] = useState(''), box = useRef();
  const open = async (f) => {
    if (!f) return; setErr(null); setBusy('讀取中'); await rest(); const name = f.name.replace(/\.[^.]+$/, '');
    try {
      if (/\.(xlsx?|numbers|pdf|docx?)$/i.test(f.name)) throw new Error('這種檔案不能直接讀。請在試算表裡另存成 CSV，或把內容複製過來貼上。');
      // 牌組檔常常有好幾百 MB 的圖片和聲音，不能整個讀進來。有些瀏覽器下載時會把 .apkg 改名成 .zip，所以也看開頭
      const { isSqlite } = await import('./sqlite.mjs'), head = new Uint8Array(await f.slice(0, 101).arrayBuffer());
      if (/\.(apkg|colpkg|anki2|anki21b?)$/i.test(f.name) || isSqlite(head) || (head[0] === 0x50 && head[1] === 0x4b)) { const { readAnki } = await import('./anki.mjs'); setSrc({ anki: await readAnki(f, { now: nowISO(), off: -new Date().getTimezoneOffset(), onStep: (i, n) => setBusy(`讀取中 ${Math.round((i / n) * 100)}%`) }), name }); }
      else { const s = decode(new Uint8Array(await f.arrayBuffer())), t = readTable(s); if (!t) throw new Error('看不出來怎麼分成兩欄。一行一張，正面和背面中間用 Tab 或逗號隔開。'); setSrc({ table: s, name }); }
    } catch (e) { setErr(e.message || '這個檔案讀不出來'); }
    setBusy('');
  };
  useFileDrop(box, ({ files }) => open(files[0]));
  if (src?.anki) return html`<${Anki} src=${src} onBack=${() => setSrc(null)} />`; if (src?.table) return html`<${Table} src=${src} deckId=${query.deck} onBack=${() => setSrc(null)} />`;
  return html`<${Page} title="匯入牌組" back class="kc ke-page"><div class="ke" ref=${box}><button type="button" class="ke-drop" disabled=${!!busy} onClick=${async () => open((await pickFiles({ accept: '.apkg,.colpkg,.anki2,.anki21,.anki21b,.csv,.tsv,.txt' }))[0])}><${Icon} n="file-down" size=${26} /><b>${busy || '選一個檔案'}</b><small>Anki 的 .apkg、CSV 或文字檔</small></button>
    ${err && html`<${Note} tone="warn">${err}</${Note}>`}<${Field} label="或貼上文字" hint="Quizlet、試算表複製過來就可以，一行一張"><${Area} value=${text} onInput=${setText} rows=${6} max=${360} placeholder=${'apple\t蘋果\nbanana\t香蕉'} aria-label="或貼上文字" /></${Field}>
    ${text.trim() && html`<${Btn} kind="primary" size="l" block onClick=${() => { if (readTable(text)) { setErr(null); setSrc({ table: text, name: '匯入的卡片' }); } else setErr('看不出來怎麼分成兩欄。每一行的正面和背面中間，用 Tab、逗號或冒號隔開。'); }}>下一步</${Btn}>`}</div></${Page}>`;
}
// 舊的試算表會存成 Big5；UTF-8 讀不通就換一種
function decode(b) { if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b); try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { try { return new TextDecoder('big5', { fatal: true }).decode(b); } catch { return new TextDecoder().decode(b); } } }

function Table({ src, deckId, onBack }) {
  const pane = usePane(), [sep, setSep] = useState('auto'), t = readTable(src.table, sep), [roles, setRoles] = useState(() => (t ? guessRoles(t) : [])), [deck, setDeck] = useState(deckId || null), [skip, setSkip] = useState(true), r = t ? toSpecs(t, roles) : { specs: [], bad: 0 };
  const save = () => { try { const out = createCards(r.specs, { ...(deck ? { deckId: deck } : { deck: [src.name || '匯入的卡片'] }), skipSame: skip, source: 'import', label: '匯入卡片' }); toast(`放進 ${out.added} 張${out.skipped ? `，跳過 ${out.skipped} 張重複的` : ''}`, { undo: true }); if (out.added) pane.go('#/cards/' + out.deckId, { replace: true }); } catch (e) { toast(e.message); } };
  return html`<${Page} title="對好欄位" back=${onBack} class="kc" foot=${html`<div class="km-foot"><div><${DeckSelect} value=${deck} onChange=${setDeck} none=${`新的一副「${(src.name || '匯入的卡片').slice(0, 12)}」`} /></div><${Btn} kind="primary" size="l" disabled=${!r.specs.length} onClick=${save}>放進 ${r.specs.length} 張</${Btn}></div>`}>
    <div class="ki-top"><${Field} label="用什麼分開"><${Select} label="用什麼分開" value=${sep} options=${SEPS} onChange=${(v) => { setSep(v); const n = readTable(src.table, v); setRoles(n ? guessRoles(n) : []); }} /></${Field}><${Field} row label="跳過重複的"><${Toggle} on=${skip} label="跳過重複的" onChange=${setSkip} /></${Field}></div>
    ${!t ? html`<${Note} tone="warn">用這個符號分不開，換一個試試。</${Note}>` : html`${!roles.includes('back') && html`<${Note} tone="warn">還沒選哪一欄是背面。</${Note}>`}${r.bad > 0 && html`<${Note}>有 ${r.bad} 行少了正面或背面，不會放進來。</${Note}>`}
      <div class="ki-table"><table><thead><tr>${t.columns.map((c, i) => html`<th key=${i}><${Select} size="s" label=${`${c} 是什麼`} value=${roles[i] || ''} options=${ROLES} onChange=${(v) => setRoles(roles.map((x, k) => (k === i ? v : v && v === x && !['extra', 'front', 'back'].includes(v) ? '' : v && v === x && v !== 'extra' ? '' : x)))} /></th>`)}</tr></thead><tbody>${t.rows.slice(0, 8).map((row, i) => html`<tr key=${i}>${row.map((c, k) => html`<td key=${k} class=${roles[k] ? '' : 'is-off'}>${c}</td>`)}</tr>`)}</tbody></table></div>${t.rows.length > 8 && html`<p class="kc-quiet">還有 ${t.rows.length - 8} 行</p>`}`}</${Page}>`;
}
function Anki({ src, onBack }) {
  const pane = usePane(), a = src.anki, [off, setOff] = useState(new Set()), [keep, setKeep] = useState(true), [step, setStep] = useState(null), use = a.cards.filter((c) => !off.has(c.deck)), files = a.media.need.length, seen = use.filter((c) => c.srs && c.srs.state).length;
  const save = async () => {
    setStep([0, 1]); try { const { ids, lost } = await putMedia(a.media, use, (i, n) => setStep([i, n])), swap = (s) => swapMedia(s, ids); setStep([1, 1]); await rest();
      const to = store.tx('匯入 Anki 牌組', () => { const home = new Map(), groups = new Map(), now = nowISO(); let base = store.all('card').length; for (const c of use) { if (!home.has(c.deck)) home.set(c.deck, deckAt(a.decks.find((d) => d.key === c.deck).path).id); if (c.group && !groups.has(c.group)) groups.set(c.group, 'g_' + shortId(8)); store.create('card', { type: c.type, ord: c.ord, front: swap(c.front), back: swap(c.back), text: swap(c.text) || null, extra: swap(c.extra) || '', hint: c.hint || '', ...(c.type === 'mask' && { image: ids.get(c.image) || c.image, masks: c.masks, hideAll: c.hideAll }), group: c.group ? groups.get(c.group) : null, deckId: home.get(c.deck), tags: c.tags, srs: keep ? c.srs : null, due: (keep && c.due) || now, log: keep ? c.log : [], order: base + (c.order || 0), source: 'anki' }); base += 1e-4; } return home; });
      toast(`放進 ${use.length} 張${lost ? `，有 ${lost} 個圖片或聲音讀不出來` : ''}`, { undo: true }); const tops = [...new Set([...to.values()].map((id) => tree().up(id)[0].id))]; pane.go(tops.length === 1 ? '#/cards/' + tops[0] : '#/cards', { replace: true }); } catch (e) { setStep(null); toast(e.message || '沒有放成功，再試一次'); }
  };
  return html`<${Page} title="要放進來的" sub=${src.name} back=${onBack} class="kc ke-page" foot=${html`<${Btn} kind="primary" size="l" block disabled=${!use.length || !!step} onClick=${save}>${step ? '放進來中' : `放進 ${use.length} 張`}</${Btn}>`}><div class="ke">${step && html`<${Progress} value=${step[0]} max=${step[1]} label="放進來的進度" />`}
    <div class="ki-decks">${a.decks.map((d) => html`<label key=${d.key}><${Check} on=${!off.has(d.key)} label=${d.path.join(' › ')} onChange=${() => setOff((o) => { const k = new Set(o); k.has(d.key) ? k.delete(d.key) : k.add(d.key); return k; })} /><span>${d.path.join(' › ')}</span><small>${d.n} 張</small></label>`)}</div>
    ${seen > 0 && html`<${Field} row label="保留複習進度" hint=${`${seen} 張看過的，會接著原本的日子`}><${Toggle} on=${keep} label="保留複習進度" onChange=${setKeep} /></${Field}>`}${files > 0 && html`<p class="kc-quiet">會一起放進 ${files} 個圖片和聲音。</p>`}${a.warnings.map((w) => html`<${Note} key=${w} tone="warn">${w}</${Note}>`)}
    <div class="ki-peek">${use.slice(0, 4).map((c, i) => html`<div key=${i}><b><${RichLine} text=${c.front} /></b><small><${RichLine} text=${c.back} /></small></div>`)}</div></div></${Page}>`;
}
// 圖片與聲音一個一個搬，幾千個檔案也不會塞滿記憶體
async function putMedia(media, cards, onStep) {
  const used = new Set(); for (const c of cards) { for (const v of [c.front, c.back, c.extra, c.text]) for (const m of String(v || '').matchAll(/!\[[^\]]*\]\(<?([^)>]+)>?\)|\[sound:([^\]]+)\]/g)) used.add(m[1] || m[2]); if (c.image) used.add(c.image); }
  const list = media.need.filter((n) => used.has(n)), ids = new Map();
  for (let i = 0; i < list.length; i++) {
    const name = list[i], bytes = (await media.get([name]))[name]; if (i % 10 === 0) { onStep(i, list.length); await rest(); }
    try { if (bytes) ids.set(name, await blobs.put(new Blob([bytes], { type: mimeOf(name) }), { name })); } catch (e) { if (/空間|quota/i.test(e.message + e.name)) throw new Error('這台裝置的空間不夠放圖片和聲音，先清出一些空間再試。'); }
  }
  return { ids, lost: list.length - ids.size };
}
export const swapMedia = (s, ids) => (s ? s.replace(/!\[([^\]]*)\]\(<?([^)>]+)>?\)/g, (all, alt, n) => (ids.has(n) ? `![${alt}](${ids.get(n)})` : all)).replace(/\[sound:([^\]]+)\]/g, (all, n) => (ids.has(n) ? `[sound:${ids.get(n)}]` : all)) : s);
