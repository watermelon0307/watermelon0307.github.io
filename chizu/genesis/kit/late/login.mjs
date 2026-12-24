// 登入：這個應用自己的密碼。沒有伺服器，只擋得住同一台裝置上的人，畫面上照實說。
// 密碼本身不存，只存加鹽、算過很多次的結果；放在這台裝置的資料庫，不進設定、不同步、不跟著匯出。
import { html, useEffect, useRef, useState } from '../../../core/lib.mjs';
import { Icon, Btn, IconBtn, Input, cx, loadCSS } from '../../../core/ui.mjs';
import { db } from '../../../core/db.mjs';
import { settings } from '../../../core/settings.mjs';
import { toneFor, words } from '../parts.mjs';
import { initial } from './chance.mjs';

export const css = loadCSS(new URL('./login.css', import.meta.url).href);
const ROUNDS = 120000, TRIES = 5, REST = 30000, STAY = { day: 864e5, month: 30 * 864e5 };
const inside = new WeakMap(), tryout = new Map();                                  // 這次打開期間誰登入了；試用、預覽時不寫進裝置
const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** 密碼 → 比對用的字串 */
export async function seal(word, salt) {
  const text = new TextEncoder(), key = await crypto.subtle.importKey('raw', text.encode(word), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: text.encode(salt), iterations: ROUNDS }, key, 256));
}
const blank = () => ({ people: [], last: '', wrong: 0, wait: 0, stay: null });
const boxKey = ({ rt, n, p }) => `genesis.login.${rt.app?.id || 'try'}.${n.id}.${words(p.ver) || '1'}`;
const readBox = async (v) => ({ ...blank(), ...(v.rt.memory ? tryout.get(boxKey(v)) : await db.kvGet(boxKey(v))) });
const saveBox = async (v, box) => { if (v.rt.memory) tryout.set(boxKey(v), box); else await db.kvSet(boxKey(v), box); };
/** 芝芝帳號的名字；沒登入芝芝就用設定裡的稱呼 */
const accountName = async () => { const { me } = await import('../../../core/account.mjs').catch(() => ({})); return me?.peek().name || settings.peek('me.name', '') || ''; };

const NOTE = '只擋得住同一台裝置上的人，資料本身沒有加密。';
function Secret({ pin, length, value, onInput, onEnter, label, inputRef }) {
  const [show, setShow] = useState(false), more = pin ? { inputmode: 'numeric', pattern: '[0-9]*', maxlength: length, class: 'is-pin num' } : {};
  return html`<${Input} ...${more} inputRef=${inputRef} type=${show ? 'text' : 'password'} value=${value} placeholder=${label} aria-label=${label} autocomplete="off" autocapitalize="off" spellcheck=${false} onInput=${(t) => onInput(pin ? t.replace(/\D/g, '').slice(0, length) : t)} onEnter=${onEnter} end=${html`<${IconBtn} n=${show ? 'eye-off' : 'eye'} size="s" label=${show ? '遮起來' : '看一下打了什麼'} onClick=${() => setShow(!show)} />`} />`;
}

/** 第一次用，或再加一個人 */
function Setup({ v, box, pin, length, suggest, onDone, onBack }) {
  const { p } = v, named = p.who === 'many' || (p.who === 'chizu' && !suggest), [name, setName] = useState(''), [a, setA] = useState(''), [b, setB] = useState(''), [tip, setTip] = useState(''), [bad, setBad] = useState(''), again = useRef();
  const save = async () => {
    const who = named ? name.trim() : suggest || '我';
    if (named && !who) return setBad('先寫名字'); if (box.people.some((x) => x.name === who)) return setBad(`已經有「${who}」了`);
    if (pin ? a.length !== length : a.length < 4) return setBad(pin ? `要 ${length} 個數字` : '至少四個字'); if (a !== b) { setBad('兩次不一樣，再打一次'); setB(''); return again.current?.focus(); }
    const salt = hex(crypto.getRandomValues(new Uint8Array(16))); await onDone({ name: who, salt, hash: await seal(a, salt), tip: tip.trim() });
  };
  return html`<div class="gk-login-f">${named && html`<${Input} value=${name} placeholder="名字" aria-label="名字" autocomplete="off" onInput=${setName} />`}
    <${Secret} pin=${pin} length=${length} value=${a} label=${pin ? `設定 ${length} 位數字密碼` : '設定密碼'} onInput=${(t) => { setA(t); setBad(''); }} /><${Secret} pin=${pin} length=${length} inputRef=${again} value=${b} label="再打一次" onInput=${(t) => { setB(t); setBad(''); }} onEnter=${save} />
    <${Input} value=${tip} placeholder="忘記時給自己的提示（可以不寫）" aria-label="忘記時給自己的提示" onInput=${setTip} />
    <p class="gk-login-e" role="alert">${bad}</p><${Btn} kind="primary" size="l" block onClick=${save}>設定好</${Btn}>${onBack && html`<button type="button" class="gk-quiet" onClick=${onBack}>回到登入</button>`}</div>`;
}
/** 已經設定過：選名字、打密碼 */
function Enter({ v, box, pin, length, onRight, onWrong, onAdd }) {
  const { p } = v, many = p.who === 'many', [who, setWho] = useState(box.people.some((x) => x.name === box.last) ? box.last : box.people[0].name), [word, setWord] = useState(''), [bad, setBad] = useState(''), [tip, setTip] = useState(false), [left, setLeft] = useState(0), person = box.people.find((x) => x.name === who) || box.people[0];
  useEffect(() => { const look = () => setLeft(Math.max(0, Math.ceil((box.wait - Date.now()) / 1000))); look(); if (box.wait <= Date.now()) return; const t = setInterval(look, 500); return () => clearInterval(t); }, [box.wait]);
  const check = async (text) => {
    if (left || !text) return; if ((await seal(text, person.salt)) === person.hash) return onRight(person.name);
    setWord(''); setBad('密碼不對'); onWrong();
  };
  const type = (t) => { setWord(t); setBad(''); if (pin && t.length === length) check(t); };
  return html`<div class="gk-login-f">${many && box.people.length > 1 && html`<div class="gk-login-w" role="radiogroup" aria-label="你是誰">${box.people.map((x) => html`<button type="button" key=${x.name} role="radio" aria-checked=${x.name === who} class=${cx('t-' + toneFor(x.name), x.name === who && 'is-on')} onClick=${() => { setWho(x.name); setWord(''); setBad(''); }}><i aria-hidden="true">${initial(x.name)}</i><span>${x.name}</span></button>`)}</div>`}
    <${Secret} pin=${pin} length=${length} value=${word} label=${pin ? `${length} 位數字密碼` : '密碼'} onInput=${type} onEnter=${() => check(word)} />
    <p class="gk-login-e" role="alert">${left ? `輸錯太多次，${left} 秒後再試` : bad}</p>${!pin && html`<${Btn} kind="primary" size="l" block disabled=${left > 0} onClick=${() => check(word)}>登入</${Btn}>`}
    <footer><button type="button" class="gk-quiet" aria-expanded=${tip} onClick=${() => setTip(!tip)}>忘記了</button>${many && html`<button type="button" class="gk-quiet" onClick=${onAdd}>加一個人</button>`}</footer>
    ${tip && html`<p class="gk-login-t">${person.tip ? `提示：${person.tip}` : '沒有留提示。'}想不起來的話，到造物的編輯畫面選這個登入元件，改掉「密碼版本」，就能重新設定。</p>`}</div>`;
}

function Login(v) {
  const { n, p, rt, design, kids, fire, set, label } = v, pin = p.way !== 'text', length = Math.max(4, Math.min(8, +p.length || 4)), key = boxKey(v), [box, setBox] = useState(null), [who, setWho] = useState(() => inside.get(rt)?.get(key) || ''), [adding, setAdding] = useState(false), [suggest, setSuggest] = useState('');
  useEffect(() => {
    let here = true; (async () => {
      const b = await readBox(v), stay = b.stay && b.stay.until > Date.now() && b.people.some((x) => x.name === b.stay.name) ? b.stay.name : ''; if (p.who === 'chizu') { const name = await accountName(); if (here) setSuggest(name); }
      if (!here) return; setBox(b); if (stay && !design && !who) enter(stay, b, true);
    })(); return () => { here = false; };
  }, [key, p.who]);
  const keep = (b) => { setBox(b); return saveBox(v, b); };
  const enter = (name, b, quiet) => {
    if (!inside.has(rt)) inside.set(rt, new Map()); inside.get(rt).set(key, name); setWho(name); setAdding(false);
    if (!quiet) keep({ ...b, last: name, wrong: 0, wait: 0, stay: STAY[p.keep] ? { name, until: Date.now() + STAY[p.keep] } : null }); set(name); fire('done', { value: name });
  };
  const leave = () => { inside.get(rt)?.delete(key); setWho(''); keep({ ...box, stay: null }); set(''); fire('out', { value: who }); };
  const wrong = () => { const count = box.wrong + 1; keep({ ...box, wrong: count % TRIES, wait: count >= TRIES ? Date.now() + REST : 0 }); };
  if (who && !design) return html`<div class="gk-in">${p.bar !== false && html`<header class="gk-login-b"><i class=${'t-' + toneFor(who)} aria-hidden="true">${initial(who)}</i><b>${who}</b><${Btn} size="s" kind="plain" icon="log-out" onClick=${leave}>登出</${Btn}></header>`}${kids()}</div>`;
  if (!globalThis.crypto?.subtle) return html`<p class="gk-none"><${Icon} n="lock" /><span>這個網址不是安全連線，沒辦法存密碼。改用 https 打開就可以登入。</span></p>`;
  const first = !box?.people.length, card = box && html`<section class="gk-login" aria-label=${label || '登入'}><header><span class=${p.tone ? 't-' + p.tone : ''}><${Icon} n=${first || adding ? 'key-round' : 'lock-keyhole'} size=${22} /></span><h3>${first && !design ? '先設定一組密碼' : adding ? '加一個人' : words(p.title) || '登入'}</h3>${words(p.sub) && !adding && html`<p>${words(p.sub)}</p>`}</header>
    ${design ? html`<div class="gk-login-f" inert><${Secret} pin=${pin} length=${length} value="" label=${pin ? `${length} 位數字密碼` : '密碼'} onInput=${() => {}} />${!pin && html`<${Btn} kind="primary" size="l" block>登入</${Btn}>`}</div>` : first || adding ? html`<${Setup} v=${v} box=${box} pin=${pin} length=${length} suggest=${suggest} onDone=${(x) => { const b = { ...box, people: [...box.people, x] }; enter(x.name, b); }} onBack=${adding ? () => setAdding(false) : null} />` : html`<${Enter} key=${box.people.length} v=${v} box=${box} pin=${pin} length=${length} onRight=${(name) => enter(name, box)} onWrong=${wrong} onAdd=${() => setAdding(true)} />`}
    <small>${NOTE}</small></section>`;
  return design ? html`<div class="gk-in">${card}${kids()}</div>` : card || html`<div class="gk-chart-wait" style=${{ height: '320px' }} aria-hidden="true" />`;
}
export default { login: Login };
