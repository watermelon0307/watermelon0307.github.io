// 表單元件。值都是受控的：給 value／on，變動時呼叫 onChange(新值)。
import { html, useState, useRef, useLayoutEffect, useId, createContext, useContext } from '../lib.mjs';
import { cx, isPhone } from './hooks.mjs';
import { Icon, IconBtn } from './base.mjs';
import { menu } from './overlay.mjs';

export const Toggle = ({ on, onChange, label, disabled, size }) => html`<button type="button" role="switch" class=${cx('cz-tg', on && 'is-on', size && 'sz-' + size)} aria-checked=${!!on} aria-label=${label} disabled=${disabled} onClick=${(e) => { e.stopPropagation(); onChange?.(!on); }}><i /></button>`;
// <Field label> 裡面的輸入框沒有自己的名稱時，報讀就念欄位名稱
const Named = createContext(null), named = (p, by) => (p['aria-label'] || p['aria-labelledby'] || !by ? p : { ...p, 'aria-labelledby': by });
// 勾選。half：部分完成
export const Check = ({ on, half, onChange, label, tone, size, disabled, class: c }) => html`<button type="button" role="checkbox" class=${cx('cz-ck', on && 'is-on', half && 'is-half', tone && 't-' + tone, size && 'sz-' + size, c)} aria-checked=${half ? 'mixed' : !!on} aria-label=${label || (on ? '取消完成' : '完成')} disabled=${disabled} onClick=${(e) => { e.stopPropagation(); onChange?.(!on); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 12.6l3.6 3.5 7.4-8" /></svg></button>`;
// 選項格：options [{ v, label, icon, sub, disabled }]；圖示在上、名稱在下；row＝橫排一列一個；multi＝可多選（value 是陣列）
export const Options = ({ value, options, onChange, label, cols = 3, row, multi }) => { const has = (v) => (multi ? (value || []).includes(v) : value === v); return html`<div class=${cx('cz-opts', row && 'is-row')} style=${{ '--cols': cols }} role=${multi ? 'group' : 'radiogroup'} aria-label=${label}>${options.map((o) => html`<button type="button" key=${o.v} role=${multi ? 'checkbox' : 'radio'} aria-checked=${has(o.v)} disabled=${o.disabled} class=${has(o.v) ? 'is-on' : ''} onClick=${() => onChange(multi ? (has(o.v) ? value.filter((x) => x !== o.v) : [...(value || []), o.v]) : o.v)}>${o.node || (o.icon && html`<${Icon} n=${o.icon} />`)}<span>${o.label}${o.sub && html`<small>${o.sub}</small>`}</span></button>`)}</div>`; };
export const Radio = ({ value, options, onChange, label }) => html`<div class="cz-radio" role="radiogroup" aria-label=${label}>${options.map((o) => html`<button type="button" key=${o.v} role="radio" aria-checked=${value === o.v} class=${value === o.v ? 'is-on' : ''} onClick=${() => onChange(o.v)}><i /><span><b>${o.label}</b>${o.sub && html`<small>${o.sub}</small>`}</span></button>`)}</div>`;
// 分段選擇：options [{ v, label, icon }]；項目多時可以左右滑
export function Seg({ value, options, onChange, size, label, block, class: c }) {
  const r = useRef(); useLayoutEffect(() => { const el = r.current?.querySelector('.is-on'), w = r.current; if (el && w) { w.style.setProperty('--x', el.offsetLeft + 'px'); w.style.setProperty('--w', el.offsetWidth + 'px'); if (w.scrollWidth > w.clientWidth + 2) w.scrollTo({ left: el.offsetLeft - w.clientWidth / 2 + el.offsetWidth / 2, behavior: w.dataset.r ? 'smooth' : 'auto' }); w.dataset.r = 1; } }, [value, options.length]);
  return html`<div class=${cx('cz-seg', size && 'sz-' + size, block && 'is-block', c)} role="tablist" aria-label=${label} ref=${r}>${options.map((o) => html`<button type="button" role="tab" key=${o.v} aria-selected=${value === o.v} class=${value === o.v ? 'is-on' : ''} title=${o.icon && !o.label ? o.title : undefined} aria-label=${o.label ? undefined : o.title} onClick=${() => onChange(o.v)}>${o.icon && html`<${Icon} n=${o.icon} />`}${o.label && html`<span>${o.label}</span>`}${o.count != null && html`<small>${o.count}</small>`}</button>`)}</div>`;
}
export function Slider({ value, min = 0, max = 100, step = 1, onChange, onDone, label, format }) { const p = ((value - min) / (max - min)) * 100; return html`<label class="cz-sl"><input type="range" min=${min} max=${max} step=${step} value=${value} aria-label=${label} style=${{ '--p': p + '%' }} onInput=${(e) => onChange(+e.target.value)} onChange=${(e) => onDone?.(+e.target.value)} />${format && html`<output>${format(value)}</output>`}</label>`; }
export const Stepper = ({ value = 0, min = -Infinity, max = Infinity, step = 1, onChange, label, unit }) => html`<span class="cz-step" role="group" aria-label=${label}><${IconBtn} n="minus" label="減少" size="s" disabled=${value <= min} onClick=${() => onChange(Math.max(min, +(value - step).toFixed(6)))} /><b>${value}${unit && html`<small>${unit}</small>`}</b><${IconBtn} n="plus" label="增加" size="s" disabled=${value >= max} onClick=${() => onChange(Math.min(max, +(value + step).toFixed(6)))} /></span>`;

// 手機稍後才叫出鍵盤。期間若已點選其他欄位、開始打字或切換面板，就保留使用者的焦點。
function useInitialFocus(ref,auto){
  useLayoutEffect(()=>{
    const el=ref.current;
    if(!auto||!el)return;
    const initial=document.activeElement;
    const key=e=>{
      // 表格在浮層取得焦點前代收打字與 Enter，這些按鍵仍屬於同一個編輯器。
      if(e.target===initial&&initial?.hasAttribute('data-input-bridge')&&el.closest('[data-input-editor]')&&
         !e.ctrlKey&&!e.metaKey&&(e.key==='Enter'||e.key.length===1||e.isComposing))return;
      cancel();
    };
    const cancel=()=>{
      clearTimeout(timer);
      document.removeEventListener('focusin',cancel,true);
      document.removeEventListener('pointerdown',cancel,true);
      document.removeEventListener('keydown',key,true);
    };
    const timer=setTimeout(()=>{
      cancel();
      if(!el.isConnected||el.closest('.cz-sheet-w.is-out,.cz-pop.is-out,[inert]')||document.activeElement!==initial)return;
      el.focus();
    },isPhone.peek()?60:0);
    document.addEventListener('focusin',cancel,true);
    document.addEventListener('pointerdown',cancel,true);
    document.addEventListener('keydown',key,true);
    return cancel;
  },[]);
}

export function Input({ value = '', onInput, onChange, onEnter, icon, clear, end, class: c, inputRef, auto, ...rest }) {
  const p = named(rest, useContext(Named)), r = useRef(), ref = inputRef || r; useInitialFocus(ref,auto);
  return html`<span class=${cx('cz-in', p.disabled && 'is-off', c)}>${icon && html`<${Icon} n=${icon} />`}<input ref=${ref} value=${value} onInput=${(e) => onInput?.(e.target.value)} onChange=${(e) => onChange?.(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.isComposing && onEnter) { e.preventDefault(); onEnter(e.target.value); } }} ...${p} />${clear && value ? html`<${IconBtn} n="x" label="清除" size="s" onClick=${() => { onInput?.(''); ref.current?.focus(); }} />` : null}${end}</span>`;
}
export const Search = ({ placeholder = '搜尋', ...p }) => html`<${Input} type="search" enterkeyhint="search" icon="magnifying-glass" clear placeholder=${placeholder} aria-label=${placeholder} autocomplete="off" ...${p} />`;
export const normalizeInput = v => v.replace(/\r\n?|[\u2028\u2029]/g, '\n');
// 單行輸入框會吃掉換行。先用原本選取範圍把前後文字接回去，再開啟分行預覽。
export function pasteLines(e, expand) {
  const raw = e.clipboardData?.getData('text/plain');
  if (!raw) return;
  const text = normalizeInput(raw);
  if (!text.includes('\n')) return;
  e.preventDefault();
  const { value, selectionStart: start, selectionEnd: end } = e.currentTarget;
  expand(value.slice(0, start) + text + value.slice(end), start + text.length);
}

// 多行貼上才展開文字框。保留游標後的文字和插入位置，改到只剩一行仍可繼續編輯。
export function LineInput({ value, inputRef, onInput, onEnter, onEscape, auto, plain, masked, onOverflow, ...p }) {
  const [expanded, expand] = useState(false), caret = useRef(null);
  const many = !!value && (expanded || value.includes('\n'));
  useLayoutEffect(() => {
    if (!value) expand(false);
    if (caret.current == null || !inputRef.current) return;
    const el = inputRef.current, pos = caret.current;
    caret.current = null;
    el.focus({ preventScroll:true });
    el.setSelectionRange(pos,pos);
  }, [many]);
  const paste = e => {
    // 在原生欄位按 maxlength 截斷之前攔下整次貼上，避免只留下清單前幾行。
    if (onOverflow && p.maxlength) {
      const el = e.currentTarget, raw = e.clipboardData?.getData('text/plain');
      if (raw && el.value.length + normalizeInput(raw).length - (el.selectionEnd-el.selectionStart) > p.maxlength) {
        e.preventDefault();
        onOverflow();
        return;
      }
    }
    if (!many) pasteLines(e, (text,pos) => {
      caret.current = pos;
      expand(true);
      onInput(text);
    });
  };
  const key = e => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape' && onEscape) return onEscape(e);
    if (e.key !== 'Enter' || !onEnter || (many && (e.shiftKey || (isPhone.peek() && !e.ctrlKey && !e.metaKey)))) return;
    e.preventDefault();
    onEnter();
  };
  // 清空多行文字會換回單行框。只有使用者正在編輯時才還原焦點，儲存或離開時不要搶走。
  const edit = text => {
    if (!text && document.activeElement === inputRef.current) caret.current = 0;
    onInput(text);
  };
  // 隱私模式只收起內容，原欄位維持不變，點回文字框時不會因更換元素而失焦。
  const display = masked ? '' : value;
  if (many) return html`<${Area} areaRef=${inputRef} value=${display} onInput=${edit} max=${144} onPaste=${paste}
    ...${p} enterkeyhint="enter" onKeyDown=${key} />`;
  if (plain) return html`<input ref=${inputRef} value=${display} onInput=${e => onInput(e.currentTarget.value)}
    onPaste=${paste} onKeyDown=${key} ...${p} />`;
  return html`<${Input} auto=${auto} inputRef=${inputRef} value=${display} onInput=${onInput}
    onPaste=${paste} onKeyDown=${key} ...${p} />`;
}

// 自動長高的多行輸入
export function Area({ value = '', onInput, onEnter, rows = 2, max = 320, class: c, areaRef, auto, ...rest }) {
  const p = named(rest, useContext(Named)), r = useRef(), ref = areaRef || r;
  useLayoutEffect(() => { const el = ref.current; if (!el) return; el.style.height = 'auto'; el.style.height = Math.min(max, el.scrollHeight) + 'px'; el.style.overflowY = el.scrollHeight > max ? 'auto' : 'hidden'; }, [value]);
  useInitialFocus(ref,auto);
  return html`<textarea ref=${ref} class=${cx('cz-area', c)} rows=${rows} value=${value} onInput=${(e) => onInput?.(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && onEnter && !isPhone.value) { e.preventDefault(); onEnter(e.target.value); } }} ...${p} />`;
}
// 下拉：options [{ v, label, icon, color, sub }] 或字串陣列。手機會變成底部選單
export function Select({ value, options, onChange, placeholder = '選擇', label, size, disabled, class: c }) {
  const list = options.map((o) => (typeof o === 'object' && o !== null ? o : { v: o, label: String(o) })), cur = list.find((o) => o.v === value);
  return html`<button type="button" class=${cx('cz-sel', size && 'sz-' + size, !cur && 'is-empty', c)} aria-label=${label} aria-haspopup="listbox" disabled=${disabled} onClick=${(e) => menu(e.currentTarget, list.map((o) => ({ label: o.label, icon: o.icon, color: o.color, hint: o.sub, checked: o.v === value, run: () => onChange(o.v) })), { title: label })}>${cur?.color && html`<i class="cz-dot" style=${{ background: cur.color }} />`}${cur?.icon && html`<${Icon} n=${cur.icon} />`}<span>${cur ? cur.label : placeholder}</span><${Icon} n="caret-down" class="cz-sel-c" /></button>`;
}
export function Field({ label, hint, error, row, children, end }) { const id = useId(); return html`<div class=${cx('cz-field', row && 'is-row', error && 'is-bad')} role="group" aria-labelledby=${label ? id : undefined}>${label && html`<span class="cz-field-l" id=${id}>${label}${end}</span>`}<div class="cz-field-c"><${Named.Provider} value=${label ? id : null}>${children}</${Named.Provider}></div>${(error || hint) && html`<small>${error || hint}</small>`}</div>`; }
// 就地改名：點一下變輸入框
export function EditText({ value, onSave, placeholder = '未命名', class: c, tag = 'span', multiline }) {
  const [ed, set] = useState(false), [v, setV] = useState(value), done = () => { set(false); const t = v.trim(); if (t !== (value || '').trim()) onSave(t); };
  if (!ed) return html`<${tag} class=${cx('cz-edit', !value && 'is-empty', c)} role="button" tabindex="0" onClick=${() => { setV(value || ''); set(true); }} onKeyDown=${(e) => { if (e.key === 'Enter') { e.preventDefault(); setV(value || ''); set(true); } }}>${value || placeholder}</${tag}>`;
  return multiline ? html`<${Area} class=${c} value=${v} onInput=${setV} auto onBlur=${done} />` : html`<input class=${cx('cz-edit-in', c)} value=${v} autofocus ref=${(el) => el && !el.dataset.f && (el.dataset.f = 1, el.focus(), el.select())} onInput=${(e) => setV(e.target.value)} onBlur=${done} onKeyDown=${(e) => { if (e.isComposing) return; if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') { setV(value); set(false); } }} />`;
}
// 屬性列：填了的一行一個列出來，沒填的收成下面一排「＋名稱」，一打開才不會是一張很長的空表。
// rows：{ k, icon, name, on:有沒有值, node:值的元件, add(按鈕):沒值時按了直接開選單（沒給就先把那一行列出來）, keep:一直列出來, tone:'late' }
export function Props({ rows, class: c }) {
  const [more, set] = useState(() => new Set()), list = rows.filter(Boolean), shown = list.filter((p) => p.on || p.keep || more.has(p.k)), rest = list.filter((p) => !shown.includes(p));
  return html`${shown.length > 0 && html`<div class=${cx('cz-props', c)}>${shown.map((p) => html`<div key=${p.k} class=${cx('cz-prop', p.tone && 'is-' + p.tone)}><${Icon} n=${p.icon} /><span>${p.name}</span><div>${p.node}</div></div>`)}</div>`}${rest.length > 0 && html`<div class="cz-prop-more">${rest.map((p) => html`<button type="button" key=${p.k} onClick=${(e) => (p.add ? p.add(e.currentTarget) : set((s) => new Set(s).add(p.k)))}><${Icon} n=${p.icon} />${p.name}</button>`)}</div>`}`;
}
