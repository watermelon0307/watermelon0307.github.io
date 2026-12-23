// Ctrl+Shift+V 叫出來的小面板：上下選、按 Enter 就貼進剛剛打字的地方。
// 瀏覽器不讓網頁貼到別的 App；沒有正在打字的地方時，改成幫你複製。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { go } from '../../core/router.mjs';
import { Btn, IconBtn, Icon, Search, Seg, Kbd, popover, copyText, toast, isPhone, loadCSS, showKey, cx } from '../../core/ui.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { has, warmFind } from '../../core/find.mjs';
import { clips, phrases, filter, copyClip, touch, takeNow } from './data.mjs';
import { Mark, lineOf } from './slip.mjs';
import { fillPhrase, openPhrase } from './phrase-edit.mjs';
import { whereTyping, caretRect, putInto } from './paste.mjs';

const MOST = 60, isPhrase = (x) => x.kind === 'phrase';
/** 剛複製的永遠在第一個（叫出來直接按 Enter 就是它），再來是釘住的 */
function inOrder(all) { const [first, ...rest] = all; return first ? [first, ...rest.filter((c) => c.pinned), ...rest.filter((c) => !c.pinned)] : []; }
/** 貼到 at；貼不進去（沒有在打字、那一格不收圖片）就改成複製 */
async function paste(x, at, plain) {
  const made = isPhrase(x) ? await fillPhrase(x) : { text: x.text, html: plain || settings.peek('clip.plain', false) ? '' : x.html, blobId: x.blobId }; if (!made) return;
  if (at && await putInto(at, made)) { if (!isPhrase(x)) touch(x.id); return; }
  const ok = isPhrase(x) ? await copyText(made.text) : await copyClip(x, { quiet: true, plain }); if (ok) toast(at && x.blobId ? '這裡不能貼圖片，先幫你複製好了' : '複製好了，到要用的地方貼上', { icon: 'check' });
}
function Line({ x, on, onUse, onOver }) {
  return html`<button type="button" id=${'cbp-' + x.id} role="option" aria-selected=${on} tabindex="-1" class=${cx('cb-l', on && 'is-on')} onPointerMove=${onOver} onClick=${(e) => onUse(x, e.shiftKey)}>${isPhrase(x) ? html`<span class="cb-t t-cocoa"><${Icon} n="message-square-text" /></span>` : html`<${Mark} c=${x} />`}<b>${isPhrase(x) ? x.title : lineOf(x)}</b><small>${isPhrase(x) ? '' : x.pinned ? html`<${Icon} n="pin" />` : fmtAgo(x.usedAt)}</small></button>`;
}
function Panel({ at, close }) {
  const [q, setQ] = useState(''), [tab, setTab] = useState('clip'), [i, setI] = useState(0), input = useRef(), box = useRef(), phone = isPhone.value;
  const pool = tab === 'phrase' ? phrases().filter((p) => has([p.title, p.text], q)) : filter(inOrder(clips()), { q }), list = pool.slice(0, MOST), now = Math.min(i, list.length - 1);
  // 手機一打開就跳鍵盤會蓋住清單，要找東西再自己點
  useEffect(() => { warmFind(); if (!phone) input.current?.focus({ preventScroll: true }); const next = () => setI((n) => n + 1); addEventListener('chizu:clip-next', next); return () => removeEventListener('chizu:clip-next', next); }, []);
  useEffect(() => { box.current?.querySelector('.is-on')?.scrollIntoView({ block: 'nearest' }); }, [now, tab]);
  const use = (x, plain) => { close(); setTimeout(() => paste(x, at, plain), 0); };
  const keys = (e) => {
    if (e.isComposing) return; const d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (d) { e.preventDefault(); setI((now + d + list.length) % Math.max(1, list.length)); } else if (e.key === 'Enter' && list[now]) { e.preventDefault(); use(list[now], e.shiftKey); }
  };
  const blank = tab === 'phrase' ? html`<div class="cb-0"><p>${q ? '沒有找到' : '常打的句子可以存成片語'}</p>${!q && html`<${Btn} size="s" icon="plus" onClick=${() => { close(); openPhrase(); }}>新的片語</${Btn}>`}</div>` : html`<div class="cb-0"><p>${q ? '沒有找到' : '還沒有複製過東西'}</p>${!q && html`<${Btn} size="s" icon="clipboard-paste" onClick=${() => takeNow('貼進來')}>貼進來</${Btn}>`}</div>`;
  return html`<div class="cb-pan" onKeyDown=${keys}><header><${Seg} size="s" label="看哪一種" value=${tab} options=${[{ v: 'clip', label: '複製過的' }, { v: 'phrase', label: '片語' }]} onChange=${(v) => { setTab(v); setI(0); input.current?.focus(); }} /><${Search} inputRef=${input} value=${q} onInput=${(v) => { setQ(v); setI(0); }} placeholder=${tab === 'phrase' ? '找片語' : '找複製過的'} role="combobox" aria-expanded="true" aria-controls="cbp-list" aria-activedescendant=${list[now] ? 'cbp-' + list[now].id : undefined} /></header>
    <div class="cb-pl" id="cbp-list" role="listbox" aria-label=${tab === 'phrase' ? '片語' : '複製過的'} ref=${box}>${list.length ? list.map((x, k) => html`<${Line} key=${x.id} x=${x} on=${!phone && k === now} onUse=${use} onOver=${() => !phone && k !== now && setI(k)} />`) : blank}</div>
    <footer>${!at ? html`<span>沒有在打字，會改成幫你複製</span>` : phone ? html`<span>點一下就貼上</span>` : html`<span><${Kbd}>${showKey('enter')}</${Kbd}>貼上<${Kbd}>${showKey('shift+enter')}</${Kbd}>只貼文字</span>`}<${IconBtn} n="arrow-square-out" size="s" label="打開剪貼簿" onClick=${() => { close(); go(tab === 'phrase' ? '#/clipboard/phrases' : '#/clipboard'); }} /></footer></div>`;
}
export async function openPanel() {
  const at = whereTyping(), r = caretRect(at); await loadCSS(new URL('./style.css', import.meta.url).href);
  const spot = r ? { getBoundingClientRect: () => r } : { x: innerWidth / 2 - 190, y: Math.round(innerHeight * 0.18) };
  return popover(spot, ({ close }) => html`<${Panel} at=${at} close=${close} />`, { width: 380, cls: 'cb-pop' });
}
