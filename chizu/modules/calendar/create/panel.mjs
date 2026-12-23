// 新增日程的面板。「一句話」和「完整」是同一張，切換時填過的都帶著；沒建立就關掉的先留著，可以回來繼續填。
import { html, signal, useState, useRef, useMemo, useLayoutEffect } from '../../../core/lib.mjs';
import { settings } from '../../../core/settings.mjs';
import { Icon, IconBtn, Btn, Seg, sheet, toast, menu, prompt, useDebounced, useFileDrop, useTalk } from '../../../core/ui.mjs';
import { aiReady } from '../../../ai/providers.mjs';
import { blankForm, readText, put, problems, createForms, saveEdit, fromEvent, changesOf } from './draft.mjs';
import { Sentence, Result, Chips } from './quick.mjs';
import { FullForm } from './form.mjs';
import { Many } from './many.mjs';
import { Ways } from './ways.mjs';
import { applyTemplate, saveTemplate, finish } from './templates.mjs';
import { ClashLine } from '../plan/clash.mjs';
import { clashOf } from '../plan/check.mjs';
import { sayRepeat } from './words.mjs';

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
// 使用者自己改過的欄位，繼續打字時不會被蓋掉。一個一個套，牽動的欄位才會跟著算
const redo = (f, over) => (over ? Object.entries(over).reduce((x, [k, v]) => put(x, { [k]: v }), f) : f);
const diff = (from, to) => Object.fromEntries(Object.keys(to).filter((k) => !['was', 'length', 'sure', 'choices', 'fuzzy'].includes(k) && !same(from[k], to[k])).map((k) => [k, to[k]]));

let kept = null;   // 「先幫你留著」的提示只留最新的一個
export async function openPanel(init = {}) {
  const mode = signal(init.mode || init.resume?.mode || (init.template ? 'full' : settings.peek('cal.mode', 'quick'))), held = {};
  kept?.(); kept = null;
  const ids = await sheet(({ close }) => html`<${Panel} init=${init} mode=${mode} held=${held} close=${close} />`, { title: '新增日程', cls: 'cm-sheet', actions: () => html`<${ModeSeg} mode=${mode} />` }).done;
  if (ids?.length) { if (!init.mode && !init.template) settings.set('cal.mode', mode.peek()); return ids; }
  if (held.state?.dirty) kept = toast('還沒建立，先幫你留著', { icon: 'file-clock', action: { label: '繼續填', run: () => openPanel({ ...init, text: undefined, files: undefined, resume: { ...held.state, mode: mode.peek() } }) } }); return [];
}
const ModeSeg = ({ mode }) => html`<${Seg} size="s" label="怎麼填" value=${mode.value} options=${[{ v: 'quick', label: '一句話' }, { v: 'full', label: '完整' }]} onChange=${(v) => { mode.value = v; }} />`;

function Panel({ init, mode, held, close }) {
  const base = useMemo(() => ({ date: init.date, start: init.start, end: init.end, allDay: init.allDay, calendarId: init.calendarId, links: (init.links || []).map((l) => (typeof l === 'string' ? { to: l, rel: '相關' } : l)) }), []);
  const given = !!(init.date || init.start || init.links?.length), blank = () => { const f = blankForm({ ...init, ...base }); return init.template ? applyTemplate(f, init.template) : f; };
  const [s, setS] = useState(() => init.resume || { text: init.text || '', src: init.forms ? { name: init.from || '找到的日程', forms: init.forms } : null, forms: init.forms || (init.text ? readText(init.text, base).forms : init.title || given || init.template ? [blank()] : []), at: null, off: [], errors: [] });
  const [busy, setBusy] = useState(false), [files, setFiles] = useState(init.files), box = useRef(), over = useRef([]), read = useRef(s.text), full = mode.value === 'full', up = (p) => setS((x) => ({ ...x, ...p }));
  held.state = { ...s, dirty: !!(s.text.trim() || s.forms.some((f) => f.title?.trim())) };
  useLayoutEffect(() => { box.current?.closest('.cz-sheet')?.classList.toggle('is-wide', full); }, [full]);
  const parse = (t) => { read.current = t; if (!t.trim()) over.current = []; return t.trim() ? readText(t, base).forms.map((f, i) => redo(f, over.current[i])) : given ? [blank()] : []; };
  const think = useDebounced((t) => up({ forms: parse(t), errors: [] }), 90), type = (t) => { up({ text: t }); think(t); }, talk = useTalk({ value: s.text, set: type, who: 'calendar', sep: ' ' });
  const at = s.forms.length > 1 ? s.at : 0, one = at === null ? null : s.forms[at];
  const edit = (i, f) => setS((x) => ({ ...x, forms: x.forms.length ? x.forms.map((o, k) => (k === i ? f : o)) : [f], errors: [] }));
  const set = (patch) => { const i = at || 0, now = s.forms[i] || blank(); over.current[i] = { ...over.current[i], ...patch }; edit(i, put(now, patch)); };
  // 模板等會一次換掉整張表：記下和原本不一樣的欄位
  const swap = (f) => { const i = at || 0; over.current[i] = { ...over.current[i], ...diff(s.forms[i] || blank(), f) }; edit(i, f); };
  const setAny = (p) => (p.recurrence !== undefined && 'title' in p && 'date' in p && 'props' in p ? swap(p) : set(p));
  const list = s.forms.map((f, i) => [f, i]).filter(([, i]) => s.forms.length === 1 || !s.off.includes(i)), clash = useMemo(() => !!one && s.forms.length === 1 && one.conflict === 'ask' && !!one.start && clashOf(one).hits.length > 0, [one]);
  const save = async () => {
    const text = await talk.done(), fresh = !s.src && read.current !== text; let forms = fresh ? parse(text) : list.map(([f]) => f); if (!forms.length && full) forms = [blank()];
    if (!forms.length) { box.current?.querySelector('textarea')?.focus(); return; }
    const bad = forms.findIndex((f) => problems(f).length); if (bad >= 0) { const errors = problems(forms[bad]); up(fresh || !s.forms.length ? { errors, forms, at: forms.length > 1 ? bad : null } : { errors, at: s.forms.length > 1 ? list[bad][1] : s.at }); if (!full) toast(errors[0].text, { tone: 'warn' }); setTimeout(() => box.current?.querySelector('.cz-field.is-bad input, .cz-field.is-bad .cz-sel, .cm-title:placeholder-shown, .cm-q button')?.focus(), 30); return; }
    setBusy(true); try { const ids = await createForms(forms.map((f) => finish(f)), { source: s.src?.name }); if (ids.length) close(ids); } catch (e) { toast(e.message, { tone: 'bad' }); } finally { setBusy(false); }
  };
  const found = (r) => { over.current = []; up({ src: { name: r.name, text: r.text, forms: r.forms }, forms: r.forms, off: r.forms.map((_, i) => i).filter((i) => twin(r.forms, i)), at: null }); };
  const take = (l) => { mode.value = 'quick'; setFiles(l); up({ forms: given ? [blank()] : [], src: null, text: '' }); }; useFileDrop(box, (d) => (d.files.length ? take(d.files) : d.text && type(d.text)));
  const paste = (e) => { const l = [...(e.clipboardData?.files || [])]; if (l.length) { e.preventDefault(); take(l); } };
  const again = async () => { setBusy(true); try { const { askAI } = await import('./read-file.mjs'); found(await askAI(s.src, base)); } catch (e) { toast(e.message, { tone: 'bad' }); } setBusy(false); };
  const n = list.length, waiting = !full && one && !problems(one).every((p) => p.field === 'title') && problems(one)[0], many = s.forms.length > 1;
  const label = many && at === null ? (n ? `建立 ${n} 個日程` : '先勾要加入的') : waiting ? { date: '先選日期', start: '先選時間' }[waiting.field] || '建立日程' : clash ? '還是排這個時間' : '建立日程';
  return html`<div class="cm-panel" ref=${box} onPaste=${paste} onKeyDown=${(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save(); } }}>
    ${s.src ? html`<header class="cm-src"><${Icon} n="file-search" /><span>${s.src.name}</span><${Btn} kind="plain" size="s" onClick=${() => { up({ src: null, forms: given ? [blank()] : [], at: null, off: [] }); setFiles(null); }}>換一個</${Btn}>${s.src.text && aiReady('extract') && html`<${Btn} kind="plain" size="s" icon="sparkles" busy=${busy} onClick=${again}>用 AI 再找一次</${Btn}>`}</header>` : !full && html`<${Sentence} text=${s.text} type=${type} talk=${talk} onEnter=${save} />`}
    ${many && at !== null && html`<button type="button" class="cm-back" onClick=${() => up({ at: null, errors: [] })}><${Icon} n="chevron-left" />回清單（${s.forms.length} 件）</button>`}
    ${many && at === null ? html`<${Many} forms=${s.forms} off=${new Set(s.off)} onToggle=${(i) => up({ off: s.off.includes(i) ? s.off.filter((x) => x !== i) : [...s.off, i] })} onAll=${(on) => up({ off: on ? [] : s.forms.map((_, i) => i) })} onEdit=${(i) => up({ at: i, errors: [] })} />`
    : full ? html`<${FullForm} form=${one || blank()} set=${setAny} errors=${s.errors} />`
    : one && (s.text.trim() || s.src || one.title || one.template) ? html`<${Result} form=${one} set=${set} />` : one ? html`<div class="cm-res"><${Chips} form=${one} set=${set} /><${ClashLine} form=${one} set=${set} /></div>` : null}
    ${!full && !init.start && !s.text.trim() && !s.src && !(one?.title) && html`<${Ways} base=${base} files=${files} close=${() => close()} onFound=${found} onForm=${(f) => { up({ forms: [f], at: null }); over.current = [diff(blank(), f)]; mode.value = 'full'; }} />`}
    ${(s.forms.length > 0 || full) && html`<footer class="cm-foot">${full && html`<${IconBtn} n="ellipsis" label="更多" onClick=${(e) => menu(e.currentTarget, [{ label: '存成我的模板', icon: 'layout-template', run: async () => { const name = await prompt({ title: '模板名稱', value: one?.title || '' }); if (name?.trim()) { saveTemplate(one || blank(), name.trim()); toast('已存成模板，下次在「用模板」裡選'); } } }, { label: '清空重填', icon: 'eraser', run: () => { over.current = []; up({ text: '', src: null, forms: [blankForm(base)], at: null, errors: [] }); } }])} />`}<${Btn} kind="primary" size="l" block busy=${busy} disabled=${many && at === null && !n} onClick=${many && at !== null ? () => up({ at: null }) : save}>${many && at !== null ? '改好了' : label}</${Btn}></footer>`}
  </div>`;
}
// 同一批裡重複的、日曆上已經有的，預設不勾
const twin = (forms, i) => { const f = forms[i], k = (x) => `${x.title}|${x.date}|${x.start}`; return forms.findIndex((x) => k(x) === k(f)) < i; };

// ---------- 編輯 ----------
export function openEditor(o, { focus } = {}) {
  if (!o) { toast('這個日程已經不在了。', { tone: 'warn' }); return Promise.resolve(null); } if (o.task) return import('../../../core/ui.mjs').then((m) => m.openObject(o.event));
  return sheet(({ close }) => html`<${Editor} o=${o} close=${close} focus=${focus} />`, { title: '編輯日程', sub: o.event.recurrence ? `${sayRepeat(o.event.recurrence)}・存的時候會問要改哪幾次` : undefined, size: 'l', cls: 'cm-sheet is-wide' }).done.then((v) => v || null);
}
function Editor({ o, close }) {
  const [f, setF] = useState(() => fromEvent(o)), [errors, setE] = useState([]), [busy, setBusy] = useState(false), box = useRef(), dirty = Object.keys(changesOf(o, f)).length > 0;
  const set = (p) => { setE([]); setF((x) => ('title' in p && 'date' in p && 'props' in p ? p : put(x, p))); };
  const save = async () => { const bad = problems(f); if (bad.length) { setE(bad); setTimeout(() => box.current?.querySelector('.cz-field.is-bad input, .cz-field.is-bad .cz-sel')?.focus(), 30); return; } setBusy(true); try { const r = await saveEdit(o, finish(f)); if (r) close(r); } catch (e) { toast(e.message, { tone: 'bad' }); } finally { setBusy(false); } };
  return html`<div class="cm-panel" ref=${box} onKeyDown=${(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save(); } }}><${FullForm} form=${f} set=${set} errors=${errors} exclude=${o.event.recurrence ? o.event.id : o.key} edit /><footer class="cm-foot"><${Btn} kind="primary" size="l" block busy=${busy} disabled=${!dirty} onClick=${save}>${dirty ? '存好' : '還沒有改動'}</${Btn}></footer></div>`;
}
