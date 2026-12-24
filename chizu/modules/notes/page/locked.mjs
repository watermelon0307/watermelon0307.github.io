// 上了鎖的筆記：輸入密碼才看得到。
import { html, useEffect, useState } from '../../../core/lib.mjs';
import { usePane } from '../../../core/router.mjs';
import { Page, Btn, Input, Icon, cx, loadCSS } from '../../../core/ui.mjs';
import { nameOf } from '../data.mjs';

loadCSS(new URL('../style.css', import.meta.url).href);

let lock = null;
/** 上鎖的筆記打開後的內容；還鎖著或沒有鎖是 null */
export function useOpen(note) {
  const [ready, set] = useState(!!lock);
  useEffect(() => { if (note.sealed && !lock) import('../lock.mjs').then((m) => { lock = m; set(true); }); }, [!!note.sealed]);
  return ready && note.sealed ? lock.openBody(note.id) : null;
}
/** 不是畫面的地方要讀：同一份，沒打開就是 null */
export const openNow = (note) => (note?.sealed && lock ? lock.openBody(note.id) : null);
export function Locked({ note }) {
  const pane = usePane(), [pw, set] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), vault = Array.isArray(note.sealed);
  const run = async (e) => {
    e?.preventDefault?.(); if (!vault && !pw) return; setBusy(true);
    try { await (await import('../lock.mjs')).unlock(note.id, pw); } catch (x) { setErr(x?.message || '打不開，再試一次。'); set(''); }
    setBusy(false);
  };
  return html`<${Page} title="" class="nt-page" back=${pane.size === 'narrow' && pane.back}><form class=${cx('nt-locked', err && 'is-bad')} onSubmit=${run}><${Icon} n="lock" /><h1>${nameOf(note)}</h1><p>${vault ? '這則筆記用密碼箱鎖著' : '內容上了鎖，輸入密碼打開'}</p>
    ${!vault && html`<${Input} type="password" auto autocomplete="current-password" aria-label="密碼" value=${pw} onInput=${(v) => { set(v); setErr(''); }} />`}${err && html`<small class="cz-err" role="alert">${err}</small>`}<${Btn} kind="primary" type="submit" block busy=${busy}>打開</${Btn}></form></${Page}>`;
}
