// 公式筆記：左邊照平常寫字的方式打，右邊每一行馬上有結果。一張一張存著，可以變成筆記。
import { html, useState, useRef, useMemo, useLayoutEffect, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { runTool, tools } from '../../core/registry.mjs';
import { fmtShort, fmtAgo, nowISO } from '../../core/time.mjs';
import { Btn, IconBtn, Icon, Note, menu, prompt, toast, copyText, sheet, useNow, isTouch, cx } from '../../core/ui.mjs';
import { evaluateNote, NOTE_HELP } from '../../calc/calcnote.mjs';
import { newBlock } from '../../fmt/blocks.mjs';
import { rateBook, rateNote } from './rates.mjs';
import { editRates } from './rate-sheet.mjs';
import { Shell } from './parts.mjs';

const QUICK = [['總和', 'sum'], ['平均', 'avg'], ['上一行', 'prev'], ['=', ' = '], ['+', ' + '], ['−', ' - '], ['×', ' * '], ['÷', ' / '], ['%', '%'], ['(', '('], [')', ')']];
const sheetName = (o) => o?.title || firstLine(o?.text) || (o ? `${fmtShort(o.createdAt)} 的算式` : '新的一張');
const firstLine = (text = '') => text.split('\n').map((l) => l.replace(/^#+\s*|^\/\/\s*/, '').trim()).find(Boolean)?.slice(0, 24);

/** 變成一般的筆記：整張放成一個「公式」區塊，在筆記裡也會繼續算。 */
async function saveAsNote(o, go) {
  const title = sheetName(o), blocks = [newBlock('calc', { content: o.text })];
  try {
    const open = tools.has('create_note') ? (await runTool('create_note', { title, blocks }, { source: 'user' })).open : '#/notes/' + store.create('note', { title, blocks, excerpt: o.text.slice(0, 80) }, { label: '存成筆記' }).id;
    toast('存成筆記了', { action: { label: '打開', run: () => go(open) } });
  } catch (e) { toast(e.message, { tone: 'bad' }); }
}

function Help({ onPick, close }) {
  return html`<ul class="calc-help">${NOTE_HELP.map((h) => html`<li key=${h.title}><button type="button" onClick=${() => { onPick(h.example); close?.(); }}><small>${h.title}</small><span><code>${h.example}</code><b>${h.result}</b></span></button></li>`)}</ul>`;
}

function Paper({ text, onText, area }) {
  const now = useNow(60000), rates = rateBook(), rows = useMemo(() => evaluateNote(text, { now: nowISO(), rates: rates.values }), [text, rates, Math.floor(+now / 60000)]), lines = text.split('\n'), mirror = useRef();
  useLayoutEffect(() => { if (area.current) area.current.style.height = Math.max(mirror.current.offsetHeight, 320) + 'px'; }, [text]);
  const copy = async (r) => { if (await copyText(r.display.replace(/^([\d,.−-]+)( .*)?$/, (_, n, unit = '') => n.replace(/,/g, '').replace('−', '-') + unit))) toast('複製好了', { ms: 1400 }); };
  const needRates = rows.some((r) => r.kind === 'error' && /匯率/.test(r.error));
  return html`<div class="calc-paper"><div class="calc-mirror" ref=${mirror}>${lines.map((line, i) => { const r = rows[i] || {}; return html`<div key=${i} class=${cx('calc-line', r.kind === 'heading' && 'is-head')}><span aria-hidden="true">${line || '\u200b'}</span>${r.kind === 'value' ? html`<button type="button" class=${cx(r.name && 'has-name')} title="複製" onClick=${() => copy(r)}>${r.display}</button>` : r.kind === 'error' && line.trim() ? html`<${Why} text=${r.error} />` : html`<i />`}</div>`; })}</div>
      <textarea ref=${area} value=${text} spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="公式筆記" placeholder=${'機票 = 12000\n飯店 3200 * 3\n總和'} onInput=${(e) => onText(e.target.value)} /></div>
    ${needRates && html`<${Note} tone="info" icon="coins" action=${html`<${Btn} size="s" onClick=${editRates}>填匯率</${Btn}>`}>這張有外幣，先填匯率才算得出來。</${Note}>`}${!needRates && rates.at && /美金|日圓|歐元|USD|JPY|EUR|港幣|人民幣|韓元|英鎊/i.test(text) && html`<p class="calc-by">${rateNote(rates)}<button type="button" onClick=${editRates}>改</button></p>`}`;
}
/** 算不出來的那一行：先不打擾，點驚嘆號才說原因。 */
function Why({ text }) { const [open, set] = useState(false); return html`<button type="button" class="calc-why" aria-label=${text} title=${text} onClick=${() => set(!open)} onBlur=${() => set(false)}><${Icon} n="circle-alert" />${open && html`<span>${text}</span>`}</button>`; }

export default function NoteTab({ rest }) {
  const pane = usePane(), all = store.all('calcsheet').slice().sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)), cur = rest[0] === 'new' ? null : store.get(rest[0] || settings.get('calc.sheet')) || (rest[0] ? null : all[0]) || null;
  const [draft, setDraft] = useState(cur?.text ?? ''), at = useRef(cur?.id || null), area = useRef();
  if ((cur?.id || null) !== at.current) { at.current = cur?.id || null; setDraft(cur?.text ?? ''); }
  // 別的地方改了同一張（復原、別的視窗）：沒有正在打字就跟著換
  useEffect(() => { if (cur && cur.text !== draft && document.activeElement !== area.current) setDraft(cur.text); }, [cur?.text]);
  const change = (text) => {
    setDraft(text);
    if (at.current) return store.update(at.current, { text }, { label: '改算式', merge: 'calcsheet' });
    if (!text.trim()) return;
    const o = store.create('calcsheet', { title: '', text }, { label: '新的算式' }); at.current = o.id; settings.set('calc.sheet', o.id); if (rest[0]) pane.go('#/calc/note', { replace: true });
  };
  const insert = (text, line) => {
    const el = area.current, a = el?.selectionStart ?? draft.length, b = el?.selectionEnd ?? a, head = line && a && draft[a - 1] !== '\n' ? '\n' : '', next = draft.slice(0, a) + head + text + draft.slice(b), pos = a + head.length + text.length;
    change(next); setTimeout(() => { el?.focus(); el?.setSelectionRange(pos, pos); }, 0);
  };
  const open = (id) => { settings.set('calc.sheet', id || undefined); pane.go(id ? '#/calc/note' : '#/calc/note/new', { replace: true }); if (!id) setTimeout(() => area.current?.focus(), 60); };
  const choose = (e) => menu(e, [{ label: '新的一張', icon: 'plus', run: () => open(null) }, ...(all.length ? ['-'] : []), ...all.slice(0, 30).map((o) => ({ label: sheetName(o), hint: fmtAgo(o.updatedAt), checked: o.id === cur?.id, run: () => open(o.id) }))], { title: '算式' });
  const rename = async () => { const t = await prompt({ title: '這張叫什麼', value: cur.title || sheetName(cur), ok: '改名' }); if (t !== null) store.update(cur.id, { title: t.trim() }, { label: '改名' }); };
  const wide = pane.size === 'wide', help = () => sheet(({ close }) => html`<${Help} close=${close} onPick=${(t) => insert(t, true)} />`, { title: '可以這樣寫', size: 'm' });
  const more = [{ label: '新的一張', icon: 'plus', run: () => open(null) }, { label: '改名', icon: 'pencil', disabled: !cur, run: rename }, { label: '存成筆記', icon: 'notebook-pen', disabled: !cur, run: () => saveAsNote(cur, pane.go) }, { label: '匯率', icon: 'coins', run: editRates }, '-', { label: '刪掉這張', icon: 'trash-2', danger: true, disabled: !cur, run: () => { store.remove(cur.id, { label: '刪掉算式' }); settings.set('calc.sheet', undefined); toast('刪掉了', { undo: true }); } }];
  return html`<${Shell} tab="note" more=${more} class="calc"><div class=${cx('calc-note', wide && 'is-wide')}><section><header class="calc-name"><button type="button" onClick=${choose} aria-haspopup="menu"><span>${sheetName(cur)}</span><${Icon} n="chevron-down" /></button>${!wide && html`<${IconBtn} n="circle-help" label="可以這樣寫" onClick=${help} />`}</header>
      <${Paper} text=${draft} onText=${change} area=${area} />
      ${isTouch.value && html`<div class="calc-quick" role="toolbar" aria-label="常用的字">${QUICK.map(([f, t]) => html`<button type="button" key=${f} onMouseDown=${(e) => e.preventDefault()} onClick=${() => insert(t)}>${f}</button>`)}</div>`}</section>
    ${wide && html`<aside><h2>可以這樣寫</h2><${Help} onPick=${(t) => insert(t, true)} /></aside>`}</div></${Shell}>`;
}
