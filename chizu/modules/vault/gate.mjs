// 鎖著時的畫面：打開、第一次建立、忘記主密碼。很安靜，一個輸入框、一顆按鈕。
import { html, signal, useState, useEffect, useRef } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { go } from '../../core/router.mjs';
import { today } from '../../core/time.mjs';
import { Page, Btn, IconBtn, Field, Input, Note, Skeleton, sheet, prompt, toast, useNow, useAsync, download, cx, loadCSS } from '../../core/ui.mjs';
import * as safe from './safe.mjs';
import { makePhrase, strength } from './gen.mjs';
import { cleanCode } from './crypt.mjs';
import { canUse, ask } from './device.mjs';
import { copyOut } from './clip.mjs';
import { Strength } from './parts.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const paper = signal('');                                                    // 剛產生、還沒抄下來的復原碼；上鎖就清掉
safe.onLock(() => { paper.value = ''; });

// 保險箱的轉盤：算鑰匙時慢慢轉，打錯會左右晃一下
const TICKS = Array.from({ length: 24 }, (_, i) => i);
export const Dial = ({ state }) => html`<svg class=${cx('vt-dial', state && 'is-' + state)} viewBox="0 0 96 96" aria-hidden="true"><path class="vt-dial-m" d="M48 3l4 6h-8z" /><g><circle cx="48" cy="50" r="38" />${TICKS.map((i) => html`<path key=${i} d=${i % 6 ? 'M48 16v3.5' : 'M48 16v6.5'} transform=${`rotate(${i * 15} 48 50)`} />`)}<circle cx="48" cy="50" r="19" /><path class="vt-dial-h" d="M48 35v9" /></g></svg>`;

// 主密碼的輸入框。桌面瀏覽器會自作主張填進別的帳號的密碼，所以點到之前先設成唯讀
const fine = () => matchMedia('(hover: hover)').matches;
export function PassInput({ value, onInput, onEnter, label, fresh, auto, inputRef, placeholder }) {
  const [see, setSee] = useState(false), [caps, setCaps] = useState(false), [shy, setShy] = useState(fine);
  return html`<div class="vt-pi"><${Input} type=${see ? 'text' : 'password'} value=${value} auto=${auto} inputRef=${inputRef} readOnly=${shy} aria-label=${label} placeholder=${placeholder} autocomplete=${fresh ? 'new-password' : 'off'} autocapitalize="off" autocorrect="off" spellcheck="false" data-1p-ignore="" data-lpignore="true" data-bwignore="" enterkeyhint="go"
    onInput=${onInput} onEnter=${onEnter} onFocus=${() => setShy(false)} onKeyUp=${(e) => setCaps(!!e.getModifierState?.('CapsLock'))} end=${html`<${IconBtn} n=${see ? 'eye' : 'eye-closed'} size="s" label=${see ? '遮住' : '看打了什麼'} onClick=${() => setSee(!see)} />`} />${caps && html`<small class="vt-hint">大寫鎖定開著</small>`}</div>`;
}

// ---------- 打開 ----------
function UnlockForm({ onDone, reason, small }) {
  const [v, set] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(''), r = useRef(), now = +useNow(1000), left = safe.wait.value - now, devices = safe.facts.value.devices, [able] = useAsync(canUse, []);
  const run = async (how, open) => {
    setBusy(how); setErr('');
    try { await open(); onDone?.(); } catch (e) { setBusy(''); if (e.code === 'cancel') return; set(''); const n = 5 - safe.missed(); setErr(e.code === 'wrong' ? (n > 0 && n < 3 ? `主密碼不對。再錯 ${n} 次要等 30 秒` : '主密碼不對') : e.message); setTimeout(() => r.current?.focus(), 30); }
  };
  const byPass = () => { if (v && !busy) run('pass', () => safe.unlock({ password: v })); }, byDevice = () => run('device', async () => safe.unlock({ device: await ask(devices) }));
  return html`<div class=${cx('vt-lock', small && 'is-small')}>${!small && html`<${Dial} state=${busy === 'pass' ? 'busy' : err ? 'bad' : ''} />`}
    ${reason && html`<p>${reason}</p>`}
    <${PassInput} value=${v} onInput=${(x) => { set(x); setErr(''); }} onEnter=${byPass} label="主密碼" placeholder="主密碼" auto=${fine() || small} inputRef=${r} />
    ${left > 0 ? html`<small class="cz-err" role="status">錯太多次了，過 ${safe.waitText(left)}再試</small>` : err && html`<small class="cz-err" role="alert">${err}</small>`}
    <${Btn} kind="primary" size="l" block busy=${busy === 'pass'} disabled=${!v || left > 0 || busy === 'device'} onClick=${byPass}>打開</${Btn}>
    ${devices.length > 0 && able && html`<${Btn} block icon="fingerprint" busy=${busy === 'device'} disabled=${left > 0 || busy === 'pass'} onClick=${byDevice}>用指紋或臉部打開</${Btn}>`}</div>`;
}
// 別的地方（例如私密筆記）要用到鎖時跳出來的小視窗 → 有沒有打開
export async function askOpen(reason = '') {
  await safe.boot(); if (safe.state.peek() === 'open') return true;
  if (safe.state.peek() === 'none') { toast('先建立密碼箱，設好主密碼', { icon: 'lock' }); go('#/vault'); return false; }
  return !!(await sheet(({ close }) => html`<${UnlockForm} small reason=${reason} onDone=${() => close(true)} />`, { title: '輸入主密碼', size: 's', center: true }).done);
}

// ---------- 第一次建立 ----------
const LEAST = 8, okPass = (p) => p.length >= LEAST && strength(p).level >= 1;
const passHint = (p) => (!p ? '' : p.length < LEAST ? `至少 ${LEAST} 個字` : strength(p).level < 1 ? '這組太好猜了，換長一點的' : '');
export function NewPass({ onDone, label = '主密碼', ok = '下一步', busy }) {
  const [a, setA] = useState(''), [b, setB] = useState(''), [idea, setIdea] = useState(''), [late, setLate] = useState(false), ready = okPass(a) && a === b;
  const think = () => { const p = makePhrase({ words: 5, number: true }); setIdea(p); setA(p); setB(''); };
  const done = () => { if (ready) onDone(a); else setLate(true); };
  return html`<div class="cz-form"><${Field} label=${label} error=${late && passHint(a)} end=${html`<span class="sp" /><button type="button" class="cz-link" onClick=${think}>幫我想一組</button>`}><${PassInput} value=${a} onInput=${(v) => { setA(v); setIdea(''); }} label=${label} fresh /></${Field}>
    ${idea ? html`<p class="vt-idea"><b class="is-mono">${idea}</b><span>先抄在紙上，再自己打一次。</span></p>` : html`<${Strength} password=${a} tip />`}
    <${Field} label="再輸入一次" error=${b && a !== b && (late || b.length >= a.length) ? '兩次打的不一樣' : ''}><${PassInput} value=${b} onInput=${setB} onEnter=${done} label="再輸入一次" fresh /></${Field}>
    <${Btn} kind="primary" size="l" block busy=${busy} disabled=${!a || !b} onClick=${done}>${ok}</${Btn}></div>`;
}
function Setup() {
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const make = async (password) => { setBusy(true); setErr(''); try { paper.value = await safe.create(password); } catch (e) { setErr(e.message); setBusy(false); } };
  return html`<${Page} title="密碼箱" class="vt-gate"><div class="vt-set"><${Dial} state=${busy ? 'busy' : ''} /><h2>先設一組主密碼</h2><p>裡面的東西會用它加密，只放在這台裝置。主密碼沒有備份，忘了又沒有復原碼，就真的打不開。</p>
    ${err && html`<${Note} tone="bad">${err}</${Note}>`}<${NewPass} busy=${busy} onDone=${make} /><button type="button" class="cz-link vt-later" onClick=${() => import('./io-sheet.mjs').then((m) => m.openImport({ own: true }))}>從之前匯出的加密檔還原</button></div></${Page}>`;
}

// ---------- 復原碼 ----------
export function CodeCard({ code }) {
  const text = `芝芝密碼箱的復原碼\n\n${code}\n\n${today()} 建立。忘記主密碼時用它打開，請收在安全的地方，不要跟裝置放在一起。\n`;
  return html`<div class="vt-code"><ol aria-label="復原碼">${code.split('-').map((g, i) => html`<li key=${i}>${g}</li>`)}</ol><div><${Btn} size="s" icon="copy" onClick=${() => copyOut(code, '復原碼', { secret: true })}>複製</${Btn}><${Btn} size="s" icon="download" onClick=${() => download(text, '芝芝密碼箱復原碼.txt', 'text/plain;charset=utf-8')}>存成檔案</${Btn}></div></div>`;
}
export function PaperStep({ onDone }) {
  const code = paper.value, [v, set] = useState(''), hit = cleanCode(v) === cleanCode(code).slice(-4), full = cleanCode(v).length >= 4;
  const done = async (noted) => { if (noted) await safe.codeNoted(); paper.value = ''; onDone?.(); };
  return html`<${Page} title="抄下復原碼" class="vt-gate"><div class="vt-set"><p>忘記主密碼的時候，只有它能打開。寫在紙上收好，不要只存在這台裝置裡。它只會出現這一次。</p><${CodeCard} code=${code} />
    <${Field} label="抄好了嗎？輸入最後四個字" error=${full && !hit ? '跟上面的不一樣，再看一次' : ''}><${Input} value=${v} onInput=${set} onEnter=${() => hit && done(true)} maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="復原碼最後四個字" class="is-mono" /></${Field}>
    <${Btn} kind="primary" size="l" block disabled=${!hit} onClick=${() => done(true)}>抄好了</${Btn}><button type="button" class="cz-link vt-later" onClick=${() => done(false)}>先跳過，之後再產生一組</button></div></${Page}>`;
}

// ---------- 忘記主密碼 ----------
function Forgot({ onBack }) {
  const [code, setCode] = useState(''), [step, setStep] = useState(1), [busy, setBusy] = useState(false), [err, setErr] = useState(''), full = cleanCode(code).length === 24;
  const swap = async (password) => { setBusy(true); setErr(''); try { paper.value = await safe.recover(code, password); } catch (e) { setBusy(false); setStep(1); setErr(e.code === 'wrong' ? '復原碼不對，檢查有沒有抄錯' : e.message); } };
  const wipe = async () => { const v = await prompt({ title: '清空密碼箱？', text: '裡面的東西會永久刪除，沒有辦法救回來。確定的話，在下面打「清空」。', ok: '清空', validate: (x) => (x.trim() === '清空' ? '' : '要打「清空」兩個字') }); if (v) { await safe.destroy(); toast('密碼箱清空了'); } };
  return html`<${Page} title="忘記主密碼" back=${onBack} class="vt-gate"><div class="vt-set">
    ${err && html`<${Note} tone="bad">${err}</${Note}>`}
    ${step === 1 ? html`<p>輸入建立時抄下的復原碼，就能換一組新的主密碼。裡面的東西不會不見。</p><${Field} label="復原碼" hint="大小寫、有沒有橫線都沒關係"><${Input} value=${code} onInput=${setCode} onEnter=${() => full && setStep(2)} autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" aria-label="復原碼" class="is-mono" /></${Field}><${Btn} kind="primary" size="l" block disabled=${!full} onClick=${() => { setErr(''); setStep(2); }}>下一步</${Btn}>
      <details class="vt-none"><summary>復原碼也找不到了</summary><p>那就沒有辦法打開了，這裡也沒有另外的備份。如果之前匯出過加密檔，記得那時候的主密碼的話，可以清空之後再匯入。</p><${Btn} kind="danger" size="s" onClick=${wipe}>清空，重新開始</${Btn}></details>`
      : html`<p>設一組新的主密碼。舊的主密碼和這組復原碼之後都不能用了。</p><${NewPass} label="新的主密碼" ok="換好並打開" busy=${busy} onDone=${swap} />`}</div></${Page}>`;
}

export function Gate({ title = '密碼箱' }) {
  const [lost, setLost] = useState(false), st = safe.state.value; useEffect(() => { if (st !== 'locked') setLost(false); }, [st]);
  if (paper.value) return html`<${PaperStep} />`;
  if (st === 'loading') return html`<${Page} title=${title}><${Skeleton} lines=${5} /></${Page}>`;
  if (st === 'none') return html`<${Setup} />`;
  if (lost) return html`<${Forgot} onBack=${() => setLost(false)} />`;
  return html`<${Page} title=${title} class="vt-gate"><${UnlockForm} reason=${safe.why.value} /><button type="button" class="cz-link vt-lost" onClick=${() => setLost(true)}>忘記主密碼</button></${Page}>`;
}
