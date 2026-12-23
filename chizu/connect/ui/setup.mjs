// 連接一個服務：一頁做完。去哪裡拿金鑰 → 貼在哪 → 給哪些權限 → 測試。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, Options, Seg, Toggle, Input, Field, Icon, Spinner, toast, isPhone } from '../../core/ui.mjs';
import { fieldsOf, splitValues, defaultAllow, levelsOf, reachOf } from '../registry.mjs';
import { addConnection, draftConnection, hostsFor, asConnectError } from '../connections.mjs';
import { PROVIDERS, signIn } from '../oauth.mjs';
import { rememberClientId } from '../google.mjs';
import { pickFolder } from '../folder.mjs';
import { relayUrl } from '../relay.mjs';
import { Mark, Reach, Copy, Recipes, recipesOf, Trouble, Ways, One, textOf, val, openTo } from './parts.mjs';
import { importFrom } from './import.mjs';

// 決定後面步驟長什麼樣子的那一題（用 Nextcloud 還是堅果雲、選資料夾還是用外掛），要放在最前面
export const choiceOf = (s) => s.auth.fields.find((f) => f.type === 'select' && ['kind', 'mode'].includes(f.id));
const startValues = (s) => Object.fromEntries(s.auth.fields.map((f) => [f.id, f.shared?.() || val(f.default) || (f.make && f.required ? f.make.run() : undefined)]).filter(([, v]) => v !== undefined && v !== ''));
export const missing = (s, values, stored = {}) => fieldsOf(s, values).filter((f) => f.required && !String(values[f.id] ?? '').trim() && !stored[f.id]).map((f) => f.id);
export const canRelay = (s, values) => !!relayUrl() && s.other?.some((o) => o.open === 'relay') && !['notion', 'rss'].includes(s.id) && !['jianguoyun', 'icloud'].includes(values.kind);

export function Help({ h, base }) {
  const pane = usePane(), links = [].concat(h.link || []);
  return html`<p>${h.text}</p>
    ${(h.copies || (h.copy ? [{ value: h.copy }] : [])).map((c) => html`<${Copy} key=${c.label || 'c'} label=${c.label} text=${textOf(c.value)} />`)}
    ${h.code && html`<${Copy} text=${val(h.code)} />`}${h.codes && html`<${Recipes} list=${val(h.codes)} />`}${h.recipe && html`<${Recipes} list=${recipesOf(h.recipe)} />`}
    ${(links.length > 0 || h.open) && html`<div class="cn-links">${links.map((l) => html`<a key=${l.url} class="cz-btn is-soft sz-s" href=${l.url} target="_blank" rel="noopener noreferrer"><span>${l.label}</span><${Icon} n="arrow-square-out" /></a>`)}${h.open && html`<${Btn} size="s" iconEnd="caret-right" onClick=${() => openTo(pane, base, h.open.to)}>${h.open.label}</${Btn}>`}</div>`}`;
}
export function Levels({ s, allow, onChange, busy }) {
  return html`<div class="cn-levels">${levelsOf(s).map((l) => { const on = allow.includes(l.id); return html`<div key=${l.id}><span><b>${l.name}</b><small>${l.does.join('、')}</small></span>${busy === l.id ? html`<${Spinner} />` : html`<${Toggle} on=${on} label=${l.name} onChange=${(v) => onChange(v ? [...allow, l.id] : allow.filter((x) => x !== l.id), l.id, v)} />`}</div>`; })}</div>`;
}
export function Choice({ f, value, onChange }) {
  const pane = usePane(), options = val(f.options);
  return options.length > 3 ? html`<${Options} label=${f.label} cols=${pane.size === 'narrow' || isPhone.value ? 2 : 4} value=${value} options=${options} onChange=${onChange} />` : html`<${Seg} label=${f.label} value=${value} options=${options} onChange=${onChange} block=${pane.size === 'narrow'} />`;
}
// 除了選項那一題以外的欄位。進階的收起來；轉接只有設定好了才出現
export function Fields({ s, values, set, stored = {}, miss = [], base, more, setMore, name, setName }) {
  const shown = fieldsOf(s, values).filter((f) => f !== choiceOf(s)), conn = () => { const { config, secret } = splitValues(s, values); return draftConnection(s.id, { config, secrets: secret }); };
  const line = (f) => html`<${One} key=${f.id} f=${f} values=${values} set=${set} conn=${conn} stored=${stored[f.id]} miss=${miss.includes(f.id)} base=${base} />`, extra = shown.filter((f) => f.advanced), relay = canRelay(s, values);
  return html`${shown.filter((f) => !f.advanced).map(line)}
    ${(extra.length > 0 || relay || setName) && html`<button type="button" class="cn-more" aria-expanded=${more} onClick=${() => setMore(!more)}><${Icon} n=${more ? 'caret-down' : 'caret-right'} />更多設定</button>`}
    ${more && html`${extra.map(line)}${relay && html`<${Field} label="經過自己的轉接" hint="對方不讓網頁直接連時打開" row><${Toggle} on=${!!values.relay} label="經過自己的轉接" onChange=${(v) => set('relay', v)} /></${Field}>`}${setName && html`<${Field} label="名稱" hint="連兩個帳號時，用來分辨"><${Input} value=${name} placeholder=${s.name} onInput=${setName} /></${Field}>`}`}`;
}
const safeHosts = (s, config) => { try { return hostsFor(s, s.tidy ? s.tidy({ ...config }) : config); } catch { return []; } };
export const configOf = (s, values) => { const { config, secret } = splitValues(s, values); if (values.relay !== undefined) config.relay = !!values.relay; return { config, secret }; };

export function Setup({ s, base, back, from, need = [], done }) {
  const pane = usePane(), oauth = s.auth.oauth, who = oauth && PROVIDERS[oauth.provider].name, choice = choiceOf(s), blocked = s.usable?.(), panel = useRef();
  // 從流程的某一步過來連的：那一步要用到的權限先打開，並且說清楚，按下連接之前都能關掉
  const asked = levelsOf(s).filter((l) => need.includes(l.id) && !defaultAllow(s).includes(l.id));
  const [values, setValues] = useState(() => startValues(s)), [allow, setAllow] = useState(() => [...new Set([...defaultAllow(s), ...asked.map((l) => l.id)])]), [name, setName] = useState(''), [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState(null), [miss, setMiss] = useState([]), stop = useRef(null);
  const set = (id, v) => { setValues((o) => ({ ...o, [id]: v })); setMiss((m) => m.filter((x) => x !== id)); };
  const { config, secret } = configOf(s, values), needFolder = val(s.auth.folder, config), hosts = safeHosts(s, config);

  async function save({ config: extra = {}, secrets = {}, use = { config, secret, allow, name }, ...o } = {}) {
    setBusy(true); setError(null);
    try {
      const c = await addConnection(s.id, { name: use.name, config: { ...use.config, ...extra }, secrets: { ...use.secret, ...secrets }, allow: use.allow, ...o });
      if (oauth?.provider === 'google') rememberClientId(c.config.clientId);
      toast(`「${c.name}」連好了`, { tone: 'ok' }); done(c);
    } catch (e) { const x = asConnectError(e); if (x.code !== 'stopped') setError(x); } finally { setBusy(false); }
  }
  const withTokens = (t, use) => save({ use, config: { expiresAt: t.expiresAt }, secrets: { access: t.access, refresh: t.refresh } });
  // 整頁過去授權再回來的：把離開前填的東西放回去，接著測試
  useEffect(() => {
    if (back?.resume?.service !== s.id) return;
    const { values: old, allow: a, name: n } = back.resume; setValues(old); setAllow(a); setName(n);
    if (back.error) setError(asConnectError(back.error)); else withTokens(back.tokens, { ...configOf(s, old), allow: a, name: n });
  }, [back]);
  useEffect(() => { if (error) panel.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [error]);

  function connect() {
    const lack = missing(s, values); setMiss(lack); if (lack.length) { if (fieldsOf(s, values).some((f) => lack.includes(f.id) && f.advanced)) setMore(true); return; }
    if (needFolder) { pickFolder().then((folder) => folder && save({ folder }), (e) => setError(asConnectError(e))); return; }
    if (!oauth) { save(); return; }
    // 視窗要在按下的當下打開，前面不能有任何等待，不然會被瀏覽器擋掉
    stop.current = new AbortController(); setBusy('sign'); setError(null);
    signIn(oauth.provider, { clientId: config.clientId, scopes: oauth.scopes({ ...config, allow }), signal: stop.current.signal, resume: { service: s.id, values: Object.fromEntries(Object.entries(values).filter(([id]) => !s.auth.fields.find((f) => f.id === id)?.secret)), allow, name } })
      .then((t) => withTokens(t), (e) => { setBusy(false); const x = asConnectError(e); if (x.code !== 'stopped' || x.steps.length) setError(x); });
  }
  const goodToKnow = needFolder ? '芝芝只讀寫你選的這個資料夾。' : oauth ? `登入在 ${who} 的網頁進行，芝芝看不到你的密碼。` : hosts.length && Object.keys(secret).length ? `金鑰加密後只放在這台裝置，而且只會送到 ${hosts.join('、')}。` : '';
  const helps = s.auth.help.map((h) => (typeof h === 'string' ? { text: h } : h)).filter((h) => !h.when || h.when(config)), form = fieldsOf(s, values).some((f) => f !== choice);
  return html`<${Page} class="cn" back=${() => pane.go(from || base + '/connect')} title=${html`<div class="cn-title"><${Mark} s=${s} /><h1>${s.name}</h1></div>`} sub=${s.desc}>
    <p class="cn-why"><${Reach} s=${s} />${s.why}</p>
    ${blocked ? html`<${Trouble} error=${blocked} s=${s} base=${base} />` : html`<ol class="cn-steps">
      ${choice && html`<li><h3>${choice.label}</h3><${Choice} f=${choice} value=${values[choice.id]} onChange=${(v) => { set(choice.id, v); setError(null); }} /></li>`}
      ${helps.map((h) => html`<li key=${h.text}><${Help} h=${h} base=${base} /></li>`)}
      ${form && html`<li><h3>填好這幾欄</h3><div class="cn-form"><${Fields} ...${{ s, values, set, miss, base, more, setMore, name, setName }} /></div></li>`}
      <li><h3>芝芝可以做什麼</h3>${asked.length > 0 && html`<p class="cn-dim">剛才那一步要能「${asked.map((l) => l.name).join('、')}」，已經先打開。不想給就關掉。</p>`}<${Levels} s=${s} allow=${allow} onChange=${setAllow} /><p class="cn-dim">之後隨時可以改。沒打開的，流程也不能做。</p></li>
    </ol>
    <div class="cn-go" ref=${panel}>
      ${error && html`<${Trouble} error=${error} s=${s} base=${base}>${error.code === 'cors' && s.corsHelp?.blind && html`<${Btn} onClick=${() => save({ config: { blind: true } })}>改用只送出</${Btn}>`}${['unreachable', 'timeout', 'offline'].includes(error.code) && !oauth && !needFolder && html`<${Btn} onClick=${() => save({ test: false })}>先存起來，之後再測</${Btn}>`}</${Trouble}>`}
      <div class="cn-acts"><${Btn} kind="primary" size="l" busy=${!!busy} onClick=${connect}>${needFolder ? '選資料夾並連接' : oauth ? `用 ${who} 登入` : error ? '再測一次' : '測試並連接'}</${Btn}>${busy === 'sign' && html`<${Btn} size="l" onClick=${() => stop.current?.abort()}>取消</${Btn}>`}</div>
      <p class="cn-dim">${busy === 'sign' ? '在跳出的視窗登入並允許。沒看到視窗的話，檢查瀏覽器有沒有把它擋下來。' : goodToKnow}</p>
    </div>`}
    ${s.importer === 'flomo' && html`<div class="cn-aside"><span><b>把以前的記錄搬進來</b><small>在 flomo 的「設定 → 帳號詳情 → 匯出所有內容」下載，選那個 zip。</small></span><${Btn} icon="upload" onClick=${() => importFrom('flomo')}>選匯出檔</${Btn}></div>`}
    ${!blocked && !error && s.other?.length > 0 && reachOf(s).id !== 'direct' && html`<${Ways} s=${s} base=${base} />`}
  </${Page}>`;
}
