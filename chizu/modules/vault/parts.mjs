// 密碼箱共用的小零件：頭像、按住才看得到、碰一下就複製的一列、驗證碼倒數、強度、QR。
import { html, useState, useEffect, useMemo, useRef } from '../../core/lib.mjs';
import { Icon, Ring, sheet, toast, useNow, useAsync, cx, loadCSS } from '../../core/ui.mjs';
import { onLock, used } from './safe.mjs';
import { titleOf, iconOf, toneOf, cover, show, toCopy, siteURL } from './kinds.mjs';
import { strength } from './gen.mjs';
import { readOtp, codeAt, leftOf } from './totp.mjs';
import { copyOut } from './clip.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const TONES = { cheese: '起司黃', caramel: '焦糖', strawberry: '草莓粉', taro: '芋頭紫', sea: '海藍', matcha: '抹茶綠', cocoa: '可可' };
const sum = (s) => [...s].reduce((a, c) => (a * 31 + c.codePointAt(0)) >>> 0, 7);
export const toneFor = (it) => it.color || (it.type === 'login' ? Object.keys(TONES)[sum(titleOf(it)) % 7] : toneOf(it));
export function Avatar({ it, size = 40 }) {
  const letter = it.type === 'login' ? [...titleOf(it)].find((c) => /[\p{L}\p{N}]/u.test(c))?.toUpperCase() : '';
  return html`<span class=${cx('vt-av', 't-' + toneFor(it))} style=${{ '--sz': size + 'px' }} aria-hidden="true">${letter || html`<${Icon} n=${iconOf(it)} />`}</span>`;
}

// 按下去才發現剛好上鎖、空間滿了：說出原因，不要默默沒反應
export const tried = (work) => Promise.resolve().then(work).catch((e) => { toast(e.message, { tone: 'bad' }); });
// 內容會出現在裡面的小視窗都用這個開：上鎖時自己關掉，切到背景時跟著遮住
export function openSheet(render, opts = {}) { const s = sheet(render, { ...opts, cls: cx('vt-sheet', opts.cls) }), off = onLock(() => s.close()); s.done.then(off); return s; }

// 按住才看得到：放開、切走畫面就遮回去。鍵盤也一樣，按住空白鍵。用法：const [看得到, 按鈕屬性] = usePeek()
export function usePeek() {
  const [on, set] = useState(false), at = useRef(0);
  useEffect(() => { if (!on) return; const off = () => set(false), list = [[window, 'pointerup'], [window, 'pointercancel'], [window, 'blur'], [document, 'visibilitychange']]; list.forEach(([t, e]) => t.addEventListener(e, off)); return () => list.forEach(([t, e]) => t.removeEventListener(e, off)); }, [on]);
  return [on, {
    onPointerDown: (e) => { if (e.button) return; at.current = Date.now(); set(true); }, onContextMenu: (e) => e.preventDefault(), onKeyUp: () => set(false), onBlur: () => set(false),
    onKeyDown: (e) => { if (e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); at.current = Date.now(); set(true); }, onClick: () => { if (Date.now() - at.current < 260) toast('按住才看得到'); }
  }];
}
// 數字、符號換顏色，唸給別人聽或照著打時不會看錯
export const Letters = ({ text }) => html`<span class="vt-pw">${(String(text).match(/\d+|[a-z]+|[^\da-z]+/gi) || []).map((s, i) => (/^\d/.test(s) ? html`<i key=${i}>${s}</i>` : /^[a-z\s\u4e00-\u9fff]/i.test(s) ? s : html`<b key=${i}>${s}</b>`))}</span>`;

// 一列：標籤在上、值在下，整列碰一下就複製；祕密的右邊有「按住看」
export function ValueRow({ field, value, it }) {
  const [on, peek] = usePeek(), hidden = field.secret && !on, copy = () => { copyOut(toCopy(field, value), field.label, { secret: field.secret }); if (it?.id) used(it.id); };
  const url = field.type === 'url' && siteURL(value);
  if (url) return html`<div class="vt-v"><a class="vt-v-m" href=${url.href} target="_blank" rel="noopener noreferrer"><span><small>${field.label}</small><b>${url.hostname.replace(/^www\./, '') + (url.pathname === '/' ? '' : url.pathname)}</b></span><${Icon} n="external-link" /></a></div>`;
  return html`<div class="vt-v"><button type="button" class="vt-v-m" aria-label=${`複製${field.label}`} onClick=${copy}><span><small>${field.label}</small><b class=${cx(field.mono && 'is-mono', hidden && 'is-dots', field.type === 'area' && 'is-area')}>${hidden ? cover(field, value) : field.type === 'pass' ? html`<${Letters} text=${value} />` : show(field, value)}</b></span><${Icon} n="copy" /></button>${field.secret && html`<button type="button" class="cz-ib vt-peek" aria-label=${`按住看${field.label}`} aria-pressed=${on} ...${peek}><${Icon} n=${on ? 'eye' : 'eye-closed'} /></button>`}</div>`;
}

// 兩步驟驗證碼：右邊的環是這一組還剩幾秒
export function useCode(text) {
  const otp = useMemo(() => { try { return readOtp(text); } catch { return null; } }, [text]), now = +useNow(1000), step = otp && Math.floor(now / 1000 / otp.period), [code, set] = useState('');
  useEffect(() => { if (!otp) return; let on = true; codeAt(otp, step * otp.period * 1000).then((c) => { if (on) set(c); }); return () => { on = false; }; }, [otp, step]);
  return otp ? { code, left: leftOf(otp, now), period: otp.period } : null;
}
export const splitCode = (c) => (c.length === 6 ? `${c.slice(0, 3)} ${c.slice(3)}` : c.replace(/(....)(?=.)/g, '$1 '));
export function OtpRow({ value, it }) {
  const c = useCode(value); if (!c) return null;
  return html`<div class="vt-v"><button type="button" class="vt-v-m" aria-label="複製驗證碼" onClick=${() => { copyOut(c.code, '驗證碼', { secret: true }); if (it?.id) used(it.id); }}><span><small>驗證碼</small><b class=${cx('vt-otp num', c.left <= 5 && 'is-last')}>${splitCode(c.code)}</b></span><${Icon} n="copy" /></button><span class="vt-ring" aria-label=${`還有 ${c.left} 秒`}><${Ring} value=${c.left} max=${c.period} size=${34} width=${3} tone=${c.left <= 5 ? 'red' : 'matcha'}>${c.left}</${Ring}></span></div>`;
}

export function Strength({ password, tip }) {
  const s = strength(password); if (s.level < 0) return null;
  return html`<div class=${cx('vt-st', 'is-' + s.level)}><span aria-hidden="true">${[0, 1, 2, 3].map((i) => html`<i key=${i} class=${i <= Math.min(3, s.level) ? 'is-on' : ''} />`)}</span><small><b>${s.label}</b>${tip && s.tip ? `　${s.tip}` : ''}</small></div>`;
}

// 白底深色，日夜都一樣，相機才掃得到。qrcode 只認位元組，所以先把中文換成 UTF-8
const bytes = (text) => String.fromCharCode(...new TextEncoder().encode(text));
export function Code({ text, label }) {
  const [mod, bad] = useAsync(() => import('../flow/qr.mjs'), []);
  if (bad) return html`<p class="vt-hint">QR 現在做不出來，連上網路再打開一次。</p>`;
  return html`<div class="vt-qr">${mod && html`<${mod.Qr} text=${bytes(text)} label=${label} />`}</div>`;
}
// 放大看：照著打到別的裝置時用，每個字分開、下面有第幾個
export const bigText = (text, title) => openSheet(() => html`<ol class="vt-big">${[...text].map((c, i) => html`<li key=${i} class=${/\d/.test(c) ? 'is-n' : /[a-z]/i.test(c) ? '' : 'is-s'}><b>${c === ' ' ? '␣' : c}</b><small>${i + 1}</small></li>`)}</ol>`, { title, sub: '藍色是數字，橘色是符號', size: 'm' });

// 切到別的 App 時，系統會拍一張縮圖放在切換畫面，先把內容遮住
document.addEventListener('visibilitychange', () => document.documentElement.toggleAttribute('data-vault-away', document.hidden));
