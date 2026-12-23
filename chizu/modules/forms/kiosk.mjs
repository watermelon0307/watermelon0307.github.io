// 資訊站：把這台裝置交給對方填。一個人填完自動回到開頭，看不到別人的答案，也進不去 App 的其他地方。
// 狀態存在設定裡，所以重新整理、按返回都還在資訊站。這擋得住順手亂點，擋不住懂電腦又有心的人，畫面上照實說。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { Btn, IconBtn, Input, Icon, loadCSS, cx } from '../../core/ui.mjs';
import { nowISO } from '../../core/time.mjs';
import { Player } from './fill/player.mjs';
import { take, formTitle } from './model.mjs';
import { Pic, wantFont } from './mini.mjs';
import { copyOut } from './receive.mjs';

loadCSS(new URL('./fill/player.css', import.meta.url).href); loadCSS(new URL('./style.css', import.meta.url).href);
const KEY = 'forms.kiosk', IDLE = 90, FORGOT = 5 * 60000;
const digest = async (salt, pin) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + pin)))].map((b) => b.toString(16).padStart(2, '0')).join('');
export async function startKiosk(form, pin) {
  const salt = crypto.randomUUID?.() || String(Math.random()); settings.set(KEY, { id: form.id, at: nowISO(), pin: pin ? { salt, hash: await digest(salt, pin) } : null }); document.documentElement.requestFullscreen?.().catch(() => {});
}
const stop = () => { settings.set(KEY, null); if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); };

function Leave({ k, close }) {
  const [pin, set] = useState(''), [bad, setBad] = useState(''), [, tick] = useState(0), wait = k.forgot ? Math.max(0, k.forgot + FORGOT - Date.now()) : null; useEffect(() => { if (wait === null) return; const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, [wait === null]);
  const go = async (e) => { e?.preventDefault(); if (!k.pin || wait === 0 || (await digest(k.pin.salt, pin)) === k.pin.hash) return stop(); set(''); setBad('密碼不對，再試一次。'); };
  return html`<div class="fz-leave" role="dialog" aria-label="離開資訊站" onClick=${(e) => { if (e.target === e.currentTarget) close(); }}><form onSubmit=${go}><h3>離開資訊站</h3>
    ${k.pin && wait !== 0 ? html`<${Input} type="password" inputmode="numeric" autocomplete="off" value=${pin} onInput=${set} auto placeholder="離開密碼" />${bad && html`<p class="is-bad">${bad}</p>`}${wait === null ? html`<button type="button" class="cz-link" onClick=${() => settings.set(KEY, { ...k, forgot: Date.now() })}>忘記密碼</button>` : html`<p>再等 ${Math.floor(wait / 60000)} 分 ${String(Math.floor(wait / 1000) % 60).padStart(2, '0')} 秒，就可以不用密碼離開。</p>`}` : html`<p>離開後會回到芝芝，看得到所有回覆。</p>`}
    <footer><${Btn} onClick=${close}>繼續填</${Btn}><${Btn} kind="soft" type="submit">離開</${Btn}></footer></form></div>`;
}
const Next = ({ restart, secs = 6 }) => { const [n, set] = useState(secs); useEffect(() => { if (n <= 0) { restart(); return; } const t = setTimeout(() => set(n - 1), 1000); return () => clearTimeout(t); }, [n]); return html`<button type="button" class="ff-link ff-again" onClick=${restart}>下一位（${n}）</button>`; };

export function Kiosk({ k }) {
  const form = store.get(k.id), [turn, setTurn] = useState(0), [leaving, setLeaving] = useState(false), [idle, setIdle] = useState(null), [calculate, setCalc] = useState(null), box = useRef(), typed = useRef(false), last = useRef(Date.now()), again = () => { typed.current = false; setIdle(null); setTurn((n) => n + 1); }, calc = !!form?.questions?.some((q) => q.type === 'calc');
  useEffect(() => { if (calc) import('../../calc/formula.mjs').then((m) => setCalc(() => m.calculate)); }, [calc]);
  useEffect(() => {
    // 背後的 App 點不到、鍵盤也走不進去；快捷鍵只留打字用得到的
    const slot = box.current.closest('.sh > *') || box.current, rest = [...(slot.parentElement?.children || [])].filter((el) => el !== slot && !el.inert); rest.forEach((el) => { el.inert = true; });
    const keys = (e) => { last.current = Date.now(); const typing = (e.ctrlKey || e.metaKey) && ['a', 'c', 'v', 'x', 'z', 'enter'].includes(e.key.toLowerCase()); if (!box.current?.contains(e.target) || /^F\d+$/.test(e.key) || e.key === 'Escape' || ((e.ctrlKey || e.metaKey || e.altKey) && !typing)) { e.stopImmediatePropagation(); if (e.key !== 'Tab') e.preventDefault(); else if (!box.current?.contains(e.target)) { e.preventDefault(); box.current?.querySelector('input,button,textarea,select')?.focus(); } } };
    const touch = () => { last.current = Date.now(); setIdle(null); }; addEventListener('keydown', keys, true); addEventListener('pointerdown', touch, true);
    let lock; const wake = () => navigator.wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {}); wake(); const seen = () => { if (!document.hidden) wake(); }; document.addEventListener('visibilitychange', seen);
    return () => { rest.forEach((el) => { el.inert = false; }); removeEventListener('keydown', keys, true); removeEventListener('pointerdown', touch, true); document.removeEventListener('visibilitychange', seen); lock?.release?.().catch(() => {}); };
  }, []);
  // 填到一半走掉的人，答案不能留給下一位看到
  useEffect(() => { const t = setInterval(() => { if (!typed.current) return; const quiet = (Date.now() - last.current) / 1000; if (quiet > IDLE + 15) again(); else if (quiet > IDLE) setIdle(Math.ceil(IDLE + 15 - quiet)); }, 1000); return () => clearInterval(t); }, []);
  if (!form || form.deletedAt) return html`<div class="fz-kiosk"><p class="fz-gone">這份表單已經刪掉了。</p><${Btn} onClick=${stop}>離開</${Btn}></div>`; wantFont(form.look);
  return html`<div class="fz-kiosk" ref=${box} aria-label=${formTitle(form)}><${Player} key=${turn + '|' + !!calculate} form=${form} ctx=${{ kiosk: true, seed: 'k' + turn, Img: Pic, calculate }} onAnswer=${(a) => { typed.current = Object.keys(a).length > 0; last.current = Date.now(); }} onSend=${async (a, info) => { await take(form.id, { a, at: nowISO(), ms: info.ms }, { via: 'kiosk' }); copyOut(form.id); typed.current = false; }} after=${() => html`<${Next} restart=${again} />`} />
    <${IconBtn} n="lock" label="離開資訊站" size="s" class="fz-kiosk-x" onClick=${() => setLeaving(true)} />
    ${idle !== null && !leaving && html`<div class="fz-leave" role="alertdialog" aria-label="還在嗎"><div class="fz-still"><h3>還在嗎？</h3><p>${idle} 秒後會清掉，回到開頭。</p><${Btn} kind="primary" onClick=${() => { last.current = Date.now(); setIdle(null); }}>我還在填</${Btn}></div></div>`}${leaving && html`<${Leave} k=${k} close=${() => setLeaving(false)} />`}</div>`;
}
export { Icon, cx };
