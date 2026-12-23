// 這個模組的頁面共用的小零件。
import { html, useState } from '../../core/lib.mjs';
import { Brand, Icon, Btn, Note, Field, Input, IconBtn, Toggle, Progress, sheet, toast, copyText, download, confirm, cx, loadCSS } from '../../core/ui.mjs';
import { serviceOfPlace, unlockPlace, restartPlace, syncPlace, stopPlace, passProblem, nameOf } from '../../sync/index.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const back = (hash) => encodeURIComponent(hash), NEED = 'read,update,delete';
export const connectTo = (service, hash) => `#/flow/connect${service ? '/' + service : ''}?back=${back(hash)}${service && !service.startsWith('conn_') ? '&need=' + NEED : ''}`;
export const Mark = ({ s, size = 22 }) => html`<span class="sy-mark" aria-hidden="true">${s?.logo ? html`<${Brand} id=${s.logo} name=${s.name} size=${size} />` : html`<${Icon} n=${s?.icon || 'unplug'} size=${size} />`}</span>`;
export const PlaceMark = ({ p }) => html`<${Mark} s=${serviceOfPlace(p)} />`;
export const Steps = ({ list }) => (list?.length ? html`<ul class="sy-steps">${list.map((t) => html`<li key=${t}>${t}</li>`)}</ul>` : null);
/** 一句話加圖示：現在安不安全 */
export const Now = ({ o, as: T = 'h2', children }) => html`<div class=${cx('sy-now', 't-' + o.tone)} role="status"><span class=${cx('sy-now-i', o.busy && 'is-busy')}><${Icon} n=${o.icon} size=${26} /></span><div><${T}>${o.title}</${T}>${o.sub && html`<p>${o.sub}</p>`}</div>${children && html`<div class="sy-now-a">${children}</div>`}</div>`;
export const Going = ({ id, run }) => html`<div class="sy-going"><${Progress} value=${run.at || 0} label="進度" /><${Btn} kind="plain" size="s" onClick=${() => stopPlace(id)}>停止</${Btn}></div>`;

// ── 通關密語 ──
export function PassFields({ pass, again, setPass, setAgain, tried, label = '通關密語' }) {
  const [show, setShow] = useState(false), type = show ? 'text' : 'password', bad = tried ? passProblem(pass) : '', miss = tried && !bad && pass !== again ? '兩次打的不一樣' : '';
  return html`<${Field} label=${label} error=${bad} hint="至少 8 個字。用一句自己記得住的話最好"><${Input} type=${type} value=${pass} onInput=${setPass} autocomplete="new-password" aria-label=${label} end=${html`<${IconBtn} n=${show ? 'eye-off' : 'eye'} size="s" label=${show ? '藏起來' : '看我打了什麼'} onClick=${() => setShow(!show)} />`} /></${Field}><${Field} label="再打一次" error=${miss}><${Input} type=${type} value=${again} onInput=${setAgain} autocomplete="new-password" aria-label="再打一次" /></${Field}>`;
}
export const passReady = (pass, again) => !passProblem(pass) && pass === again;
function Code({ code, name, close }) {
  const [kept, setKept] = useState(false), text = `芝芝 CHIZU 復原碼\n${name}\n\n${code}\n\n忘記通關密語時，用這一組打開。兩個都沒有就打不開。\n`;
  return html`<div class="cz-form sy-code"><p>忘記通關密語時，只有這一組打得開。抄在紙上，或存到別的地方。<b>只會出現這一次。</b></p><output>${[0, 4].map((i) => html`<span key=${i}>${code.split('-').slice(i, i + 4).join('-')}</span>`)}</output><div class="sy-two"><${Btn} icon="copy" onClick=${async () => { if (await copyText(code)) { toast('複製好了'); setKept(true); } }}>複製</${Btn}><${Btn} icon="download" onClick=${() => { download(text, `芝芝復原碼 ${name}.txt`.replace(/[\\/:*?"<>|]/g, '_'), 'text/plain;charset=utf-8'); setKept(true); }}>存成檔案</${Btn}></div><${Btn} kind="primary" block onClick=${async () => { if (kept || (await confirm({ title: '真的抄好了嗎？', text: '關掉之後就看不到這一組了。', ok: '抄好了', cancel: '再看一下' }))) close(true); }}>我存好了</${Btn}></div>`;
}
export const showCode = (code, name) => sheet(({ close }) => html`<${Code} code=${code} name=${name} close=${close} />`, { title: '復原碼', size: 's', sticky: true }).done;
function Unlock({ p, close }) {
  const [words, set] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const run = async () => { if (!words.trim() || busy) return; setBusy(true); setError(''); try { await unlockPlace(p.id, words); toast('打開了', { tone: 'ok' }); close(true); } catch (e) { setError(e.message); setBusy(false); } };
  return html`<div class="cz-form"><p class="sy-say">這台裝置輸入一次就會記住。</p><${Field} label="通關密語或復原碼" error=${error}><${Input} type="password" value=${words} onInput=${set} onEnter=${run} autocomplete="current-password" aria-label="通關密語或復原碼" auto /></${Field}><${Btn} kind="primary" block busy=${busy} disabled=${!words.trim()} onClick=${run}>打開</${Btn}></div>`;
}
export const askUnlock = (p) => sheet(({ close }) => html`<${Unlock} p=${p} close=${close} />`, { title: `打開「${nameOf(p)}」`, size: 's' }).done.then((ok) => ok && syncPlace(p.id));

// ── 出錯時的下一步 ──  每一種錯誤都要有一顆按得到的按鈕
async function putAgain(p) { if (await confirm({ title: '從這台重新放一份？', text: '那裡的備份不見了。會把這台現在的內容整份放上去，別台裝置下次打開會和這一份合在一起。', ok: '重新放一份' })) { const r = await restartPlace(p.id).catch((e) => ({ ok: false, error: e })); toast(r.ok ? '重新放好了' : r.error.message, { tone: r.ok ? 'ok' : 'bad' }); } }
async function brake(p, how) { const { releaseBrake } = await import('../../sync/vault.mjs'); await releaseBrake(p.id, how); await syncPlace(p.id); }
export function fixesOf(p, go) {
  const code = p.status?.error?.code, here = '#/sync/place/' + p.id, again = { label: '再試一次', run: () => syncPlace(p.id) }, link = { label: '重新連接', run: () => go(connectTo(p.connId, here)) };
  if (['auth', 'expired', 'forbidden', 'setup', 'denied', 'cors'].includes(code)) return [link, again]; if (code === 'missing') return [{ label: '重新連接', run: () => go('#/sync/add') }]; if (code === 'locked') return [{ label: '輸入通關密語', run: () => askUnlock(p) }]; if (['gone', 'empty'].includes(code)) return [{ label: '重新放一份', run: () => putAgain(p) }, again]; if (code === 'brake') return [{ label: '放回去', run: () => brake(p, 'back') }, { label: '這邊也刪掉', run: () => brake(p, 'delete') }]; if (code === 'broken') return [{ label: '檢查看看', run: () => go('#/sync/check') }, again]; return [again];
}
export const Trouble = ({ p, go }) => { const e = p.status?.error; return e ? html`<${Note} tone=${e.code === 'offline' ? 'warn' : 'bad'} icon=${e.code === 'offline' ? 'wifi-off' : 'circle-alert'}><b>${e.message}</b><${Steps} list=${e.steps} /><div class="sy-fix">${fixesOf(p, go).map((f) => html`<${Btn} key=${f.label} size="s" onClick=${f.run}>${f.label}</${Btn}>`)}</div></${Note}>` : null; };
export const Oops = ({ e, children }) => html`<${Note} tone="bad" icon="circle-alert"><b>${e.message || '出了一點問題'}</b><${Steps} list=${e.steps} />${children && html`<div class="sy-fix">${children}</div>`}</${Note}>`;
export const Switch = ({ label, hint, on, onChange, disabled }) => html`<${Field} row label=${label} hint=${hint}><${Toggle} label=${label} on=${on} onChange=${onChange} disabled=${disabled} /></${Field}>`;
export const Fact = ({ name, children }) => html`<div><dt>${name}</dt><dd>${children}</dd></div>`;
