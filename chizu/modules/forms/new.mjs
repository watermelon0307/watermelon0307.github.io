// 開始一份表單：說一句話、貼上現成的題目，或拿範本改。
import { html, useState, useRef } from '../../core/lib.mjs';
import { usePane, go } from '../../core/router.mjs';
import { Area, Btn, sheet, toast, isPhone, cx, loadCSS } from '../../core/ui.mjs';
import { TEMPLATES, designFrom, makeForm, isPaper } from './make.mjs';
import { createForm, newQuestion } from './model.mjs';
import { FormMini } from './mini.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export function Start({ onMade, first }) {
  const [text, set] = useState(''), [busy, setBusy] = useState(false), stop = useRef(null), done = (f) => { onMade?.(f); go('#/forms/' + f.id); };
  const make = async () => { if (!text.trim() || busy) return; setBusy(true); stop.current = new AbortController(); try { const d = await designFrom(text, { signal: stop.current.signal }); if (d.note) toast(d.note); done(makeForm(d)); } catch (e) { if (e.name !== 'AbortError') toast(e.message, { tone: 'bad' }); } setBusy(false); };
  return html`<div class=${cx('fz-start', first && 'is-first')}><form onSubmit=${(e) => { e.preventDefault(); make(); }}><label for="fz-want">想問大家什麼？</label>
      <${Area} id="fz-want" rows=${3} max=${280} value=${text} onInput=${set} onEnter=${make} auto=${!isPhone.peek()} placeholder="例如：聚餐調查，問想吃什麼、哪天有空、有沒有忌口。也可以把現成的題目整份貼上。" />
      <div class="fz-start-b"><${Btn} kind="plain" onClick=${() => done(createForm({ questions: [newQuestion('short'), newQuestion('single')] }))}>空白表單</${Btn}><span class="sp" />${busy && html`<${Btn} onClick=${() => stop.current?.abort()}>停下來</${Btn}>`}<${Btn} kind="primary" type="submit" busy=${busy} disabled=${!text.trim()}>${isPaper(text) ? '把題目做成表單' : '做成表單'}</${Btn}></div></form>
    <h2>或從範本改</h2><div class="fz-temps">${TEMPLATES.map((t) => html`<button type="button" key=${t.id} onClick=${() => done(makeForm(t))}><${FormMini} form=${t} /><strong>${t.name}</strong><small>${t.about}</small></button>`)}</div></div>`;
}
export const openNew = () => sheet(({ close }) => html`<${Start} onMade=${close} />`, { title: '新的表單', size: 'l', center: true });
