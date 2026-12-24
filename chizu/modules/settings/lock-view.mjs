// 鎖的畫面：放在外殼最上層（slots.overlay）。數字鍵盤或九個點，忘記密碼時用救援碼。
import { html, useState, useEffect, useLayoutEffect, useRef } from '../../core/lib.mjs';
import { inShell, leave } from '../../core/account.mjs';
import { Icon, IconBtn, Btn, Input, Field, toast, loadCSS, cx } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { lockCfg, locked, lockKeys, check, open, byBio, waitLeft } from './lock.mjs';

loadCSS(new URL('./style.css', import.meta.url).href); loadCSS(new URL('./lock.css', import.meta.url).href);

// ---------- 九個點 ----------
const at = (n) => [(n - 1) % 3, Math.floor((n - 1) / 3)], px = (n) => at(n).map((v) => 50 + v * 100);
// 從一個點直直滑過另一個點，中間那個也算（跟手機的圖形鎖一樣）
const between = (a, b) => { const [ax, ay] = at(a), [bx, by] = at(b), x = (ax + bx) / 2, y = (ay + by) / 2; return Number.isInteger(x) && Number.isInteger(y) ? y * 3 + x + 1 : 0; };
export const addDot = (code, n) => { if (!n || code.includes(n)) return code; const last = +code.at(-1), m = last ? between(last, n) : 0; return code + (m && !code.includes(m) ? m : '') + n; };
export function Dots({ onDone, bad, busy }) {
  const [code, set] = useState(''), [tip, setTip] = useState(null), box = useRef(), live = useRef(''), wipe = useRef(0);
  const put = (c) => { live.current = c; set(c); };
  const pos = (e) => { const r = box.current.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 300, ((e.clientY - r.top) / r.height) * 300]; };
  const over = (e) => { const [x, y] = pos(e); setTip([x, y]); for (let n = 1; n <= 9; n++) { const [cx, cy] = px(n); if (Math.hypot(cx - x, cy - y) < 36) { const next = addDot(live.current, n); if (next !== live.current) { put(next); navigator.vibrate?.(8); } return; } } };
  // 畫完留半秒給人看連了哪幾點再清掉；這半秒裡又開始畫的話，計時要取消，不然新畫到一半的會被清掉。
  // 記著「現在這一筆」的 live 放開當下就清空，留在畫面上的只是 code：不然鍵盤在這半秒內接著打，新的點會接在上一筆後面；連按兩下 Enter 也會把同一筆送兩次、多算一次錯
  const end = () => { setTip(null); const c = live.current; live.current = ''; if (c.length >= 2) onDone(c); clearTimeout(wipe.current); wipe.current = setTimeout(() => { if (!live.current) set(''); }, c.length >= 2 ? 500 : 0); };
  const key = (e) => { if (/^[1-9]$/.test(e.key)) { e.preventDefault(); clearTimeout(wipe.current); put(addDot(live.current, +e.key)); } else if (e.key === 'Backspace') put(''); else if (e.key === 'Enter' && live.current) { e.preventDefault(); end(); } };
  useLayoutEffect(() => { Dots.key = key; return () => { Dots.key = null; }; });              // 鎖著時按鍵先被 lock.mjs 攔下來，再從這裡交過來；設定圖形時走 onKeyDown。畫面一出現就要接得到，所以不等下一格畫面
  useEffect(() => () => clearTimeout(wipe.current), []);
  const line = [...code].map((n) => px(+n)), pts = (tip && line.length ? [...line, tip] : line).map((p) => p.join(',')).join(' ');
  return html`<svg ref=${box} viewBox="0 0 300 300" class=${cx('lk-dots', bad && 'is-bad')} role="application" tabindex="0" onKeyDown=${key} aria-label=${`圖形密碼，已經連了 ${code.length} 個點。用鍵盤的話，按 1 到 9 選點，再按 Enter`} onPointerDown=${(e) => { if (busy) return; e.preventDefault(); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* 有些筆不能抓 */ } clearTimeout(wipe.current); put(''); over(e); }} onPointerMove=${(e) => { if (live.current && tip) over(e); }} onPointerUp=${end} onPointerCancel=${() => { setTip(null); put(''); }}>
    <polyline points=${pts} />${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => { const [x, y] = px(n), on = code.includes(n); return html`<g key=${n} class=${on ? 'is-on' : ''}><circle cx=${x} cy=${y} r="34" /><circle cx=${x} cy=${y} r=${on ? 11 : 7} /></g>`; })}</svg>`;
}
// ---------- 數字鍵盤 ----------
export const Marks = ({ n, len }) => html`<div class="lk-marks" role="img" aria-label=${`已經輸入 ${n} 位`}>${Array.from({ length: len }, (_, i) => html`<i key=${i} class=${i < n ? 'is-on' : ''} />`)}</div>`;
const Pad = ({ press, bio, busy }) => html`<div class="lk-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => html`<button type="button" key=${n} disabled=${busy} onClick=${() => press(String(n))}>${n}</button>`)}${bio ? html`<button type="button" class="is-plain" aria-label="用指紋或臉部" onClick=${bio}><${Icon} n="fingerprint" size=${28} /></button>` : html`<span />`}<button type="button" disabled=${busy} onClick=${() => press('0')}>0</button><button type="button" class="is-plain" aria-label="刪一位" onClick=${() => press('back')}><${Icon} n="delete" size=${25} /></button></div>`;

const secs = (ms) => (ms >= 60000 ? `${Math.ceil(ms / 60000)} 分鐘` : `${Math.ceil(ms / 1000)} 秒`);
function Forgot({ onBack }) {
  const [code, set] = useState(''), [say, setSay] = useState(''), [wipe, setWipe] = useState(false), [word, setWord] = useState('');
  const go = async () => { const r = await check(code, 'rescue'); if (r.ok) { const { dropLock } = await import('./lock.mjs'); await dropLock(); toast('打開了，鎖也先關掉。要的話再設一組新的密碼。', { action: { label: '設新的', run: () => import('./lock-set.mjs').then((m) => m.openLockSetup()) }, ms: 9000 }); } else setSay(r.wait ? `錯太多次了，${secs(r.wait)}後再試。` : '這組救援碼不對，看看有沒有抄錯。'); };
  const erase = async () => { const { wipeAll } = await import('./wipe.mjs'); await wipeAll(); };
  if (wipe) return html`<div class="lk-form"><h1>清掉這台裝置上的芝芝？</h1><p>筆記、待辦、附件和設定都會刪除，沒辦法復原。之前下載過備份、或有同步到別的地方，清掉以後可以再放回來。</p><${Field} label="輸入「全部刪除」"><${Input} value=${word} onInput=${setWord} autocomplete="off" /></${Field}><${Btn} kind="danger" block disabled=${word.trim() !== '全部刪除'} onClick=${erase}>清掉，重新開始</${Btn}><${Btn} kind="plain" block onClick=${() => setWipe(false)}>先不要</${Btn}></div>`;
  return html`<div class="lk-form"><h1>用救援碼打開</h1><p>上鎖那時候給過你一組 12 個字的救援碼。</p><${Field} label="救援碼" error=${say}><${Input} value=${code} onInput=${(v) => { set(v); setSay(''); }} onEnter=${go} placeholder="XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false" auto /></${Field}><${Btn} kind="primary" block disabled=${code.replace(/[^0-9a-z]/gi, '').length < 12} onClick=${go}>打開</${Btn}><${Btn} kind="plain" block onClick=${onBack}>回去輸入密碼</${Btn}><button type="button" class="lk-lost" onClick=${() => setWipe(true)}>救援碼也找不到了</button></div>`;
}

function Screen() {
  const cfg = lockCfg.value, [code, setCode] = useState(''), [say, setSay] = useState(''), [bad, setBad] = useState(false), [busy, setBusy] = useState(false), [forgot, setForgot] = useState(false), [, tick] = useState(0), left = waitLeft(), box = useRef(), now = useRef('');
  useEffect(() => { if (!left) return; const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, [!!left]);
  const attempt = async (c) => {
    setBusy(true); const r = await check(c).catch(() => ({ ok: false })); if (r.ok) return open();
    setBusy(false); setBad(true); navigator.vibrate?.([30, 40, 30]); setSay(r.fails && r.fails < 5 ? (r.fails >= 3 ? `不對，再錯 ${5 - r.fails} 次要等 30 秒` : '不對，再試一次') : ''); setTimeout(() => { setBad(false); now.current = ''; setCode(''); }, 420);
  };
  const press = (k) => { if (busy || bad || waitLeft()) return; setSay(''); const c = k === 'back' ? now.current.slice(0, -1) : (now.current + k).slice(0, cfg.len); now.current = c; setCode(c); if (c.length === cfg.len && k !== 'back') attempt(c); };
  const finger = cfg.bio ? async () => { try { await byBio(); open(); } catch (e) { if (e.name !== 'NotAllowedError') setSay('這次沒有認出來，改用密碼。'); } } : null;
  // 鎖的畫面一出現，按鍵就會被 lock.mjs 攔下來交到這裡：要跟畫面同一刻接上（useLayoutEffect），等到下一格才接，中間按的那幾下會不見
  useLayoutEffect(() => { lockKeys.fn = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const btn = e.target.closest?.('.lk button');
    if (forgot || (btn && (e.key === 'Enter' || e.key === ' '))) return;
    if (cfg.kind === 'draw') Dots.key?.(e); else if (/^\d$/.test(e.key)) { e.preventDefault(); press(e.key); } else if (e.key === 'Backspace') { e.preventDefault(); press('back'); }
  }; return () => { lockKeys.fn = null; }; });
  useEffect(() => { box.current?.focus({ preventScroll: true }); if (finger && document.hasFocus()) finger(); }, []);
  const draw = cfg.kind === 'draw';
  return html`<div class="lk" role="dialog" aria-modal="true" aria-label="芝芝上鎖了" tabindex="-1" ref=${box}>
    ${inShell() && html`<header><${IconBtn} n="caret-left" label="回餘溫" onClick=${leave} /></header>`}
    ${forgot ? html`<${Forgot} onBack=${() => setForgot(false)} />` : html`<div class="lk-in"><${Chizu} state="rest" size=${104} label="" /><h1>${draw ? '畫出圖形' : '輸入密碼'}</h1>
      <p class=${cx(say && !left && 'is-bad')} role="status">${left ? `錯太多次了，${secs(left)}後再試` : say || (draw ? '一筆連起你設的點' : ' ')}</p>
      <div class=${cx('lk-way', bad && 'is-shake', left && 'is-off')}>${draw ? html`<${Dots} onDone=${attempt} bad=${bad} busy=${busy || !!left} />${finger && html`<${Btn} kind="plain" icon="fingerprint" onClick=${finger}>用指紋或臉部</${Btn}>`}` : html`<${Marks} n=${code.length} len=${cfg.len || 4} /><${Pad} press=${press} bio=${finger} busy=${busy || !!left} />`}</div>
      <button type="button" class="lk-lost" onClick=${() => setForgot(true)}>忘記${draw ? '圖形' : '密碼'}</button></div>`}
  </div>`;
}
export default function Lock() { return locked.value ? html`<${Screen} />` : null; }
