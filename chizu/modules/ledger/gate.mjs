import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { Btn, Icon, Input } from '../../core/ui.mjs';
import * as K from './lock.mjs';

/** 鎖著的時候整頁換成這個 */
export function Gate({ say = '收支上鎖了', onOpen, bookId }) {
  const state=K.lock.value, bio=state.bio&&!K.separate(bookId), [pin, set] = useState(''), [err, setE] = useState(''), [busy, setB] = useState(false), r = useRef(), ok = () => { set(''); onOpen?.(); };
  const face = async () => { setE(''); try { if (await (bookId?K.openBookBio(bookId):K.tryBio())) ok(); } catch (e) { if (e?.name !== 'NotAllowedError') setE('這次沒有認出來，用密碼也可以'); } };
  useEffect(() => { if(state.busy||state.failed)return;if (bio) face(); else {const timer=setTimeout(() => r.current?.focus({ preventScroll: true }), 60);return ()=>clearTimeout(timer);} }, [state.busy,bio,bookId]);
  const go = async (e) => { e.preventDefault(); if (busy || !pin) return; setB(true); setE(''); try { if (await (bookId?K.tryBookPin(bookId,pin):K.tryPin(pin))) ok(); else { setE('密碼不對'); set(''); r.current?.focus(); } } catch (x) { setE(x.message); } setB(false); };
  if(state.busy)return html`<p role="status">正在讀取本機鎖定設定…</p>`;
  if(state.failed)return html`<div class="le-gate">無法讀取本機設定，請重新載入。<${Btn} onClick=${K.refresh}>再試一次</${Btn}></div>`;
  return html`<div class="le-gate"><span class="le-gate-i"><${Icon} n="lock" /></span><h2>${say}</h2>${K.separate(bookId)&&html`<p class="cz-dim">請輸入這本帳的獨立密碼。</p>`}<form onSubmit=${go}><${Input} inputRef=${r} type="password" inputmode="numeric" autocomplete="off" value=${pin} maxlength="8" placeholder="密碼" aria-label="密碼" onInput=${(v) => set(v.replace(/\D/g, ''))} /><${Btn} type="submit" kind="primary" busy=${busy} disabled=${pin.length < 4}>打開</${Btn}></form>${err && html`<p class="le-warn" role="alert"><${Icon} n="info" />${err}</p>`}${bio && html`<${Btn} kind="plain" icon="scan-face" onClick=${face}>用 Face ID 或指紋</${Btn}>`}</div>`;
}
