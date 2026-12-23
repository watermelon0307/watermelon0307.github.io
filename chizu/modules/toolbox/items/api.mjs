// API 測試：填網址、按送出、看對方回什麼。金鑰只從「金鑰」裡選，畫面、紀錄、匯出的 curl 都只有名字，沒有內容。
import { html, useState, useRef, useEffect } from '../../../core/lib.mjs';
import { Btn, IconBtn, Icon, Seg, Input, Select, menu, toast, prompt, cx } from '../../../core/ui.mjs';
import { secrets } from '../../../core/secrets.mjs';
import { settings } from '../../../core/settings.mjs';
import { store } from '../../../core/store.mjs';
import { usePane, go } from '../../../core/router.mjs';
import { fmtAgo, nowISO } from '../../../core/time.mjs';
import { request } from '../../../connect/index.mjs';
import { Two, Pane, Code, CopyBtn, useKept, copy, openTool, sizeText } from '../parts.mjs';
import { fromCurl, toCurl } from '../logic/small.mjs';
import { flowNodeOf, hostOf, looksSecret, withoutSecrets } from '../logic/api.mjs';

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'], BLANK = { method: 'GET', url: '', headers: [], body: '' };
const COMMON = [['Authorization', 'Bearer '], ['Content-Type', 'application/json'], ['Accept', 'application/json'], ['X-API-Key', '']];

export async function sendRequest(req, signal) {
  const host = hostOf(req.url); if (!host) throw new Error('網址要從 https:// 開始寫。'); const headers = {}; for (const h of req.headers) if (h.name.trim()) headers[h.name.trim()] = await secrets.fill(h.value, host);
  const url = await secrets.fill(req.url, host), body = /^(GET|HEAD)$/.test(req.method) ? undefined : req.body || undefined, t0 = performance.now();
  const r = await request(url, { method: req.method, headers, body, as: 'text', timeout: 60, signal, accept: { includes: () => true } }), ms = Math.round(performance.now() - t0), list = r.headers?.entries ? [...r.headers.entries()] : Object.entries(r.headers || {});
  return { status: r.status, ms, headers: list, text: secrets.redact(r.data || ''), size: new TextEncoder().encode(r.data || '').length, type: r.type || '' };
}
function Heads({ list, put, host }) {
  const set = (i, p) => put(list.map((h, k) => (k === i ? { ...h, ...p } : h))), use = async (e, i) => {
    const all = await secrets.list(), word = /^(bearer|token|basic)\s/i.exec(list[i].value)?.[0] || (/^authorization$/i.test(list[i].name) ? 'Bearer ' : '');
    menu(e, [...all.map((s) => ({ label: s.name, icon: 'key-round', hint: s.tail && '…' + s.tail, disabled: host && s.hosts?.length > 0 && !s.hosts.some((h) => host === h || host.endsWith('.' + h)), run: () => set(i, { value: `${word}{{secret:${s.name}}}` }) })), all.length ? '-' : { label: '還沒有存過金鑰', disabled: true }, ...(looksSecret(list[i]) ? [{ label: '把這串存成金鑰', icon: 'lock', run: () => keep(i) }] : []), { label: '管理金鑰', icon: 'settings', run: () => go('#/agents/keys') }], { title: '用哪個金鑰' });
  };
  // 貼進來的金鑰換成名字：之後存紀錄、匯出都不會帶到內容
  const keep = async (i) => { const [, word, value] = /^((?:bearer|token|basic)\s+)?(.*)$/is.exec(list[i].value.trim()), name = await prompt({ title: '幫這個金鑰取名字', value: host || '我的金鑰', ok: '存起來' }); if (!name) return; await secrets.set(name, value, { hosts: host ? [host] : [] }); set(i, { value: `${word || ''}{{secret:${name}}}` }); toast('存好了，只會送到 ' + (host || '你選的網站')); };
  return html`<ul class="tb-heads">${list.map((h, i) => html`<li key=${i}><${Input} class="tb-mono" value=${h.name} onInput=${(name) => set(i, { name })} placeholder="名稱" aria-label="標頭名稱" autocapitalize="off" /><${Input} class="tb-mono" value=${h.value} onInput=${(value) => set(i, { value })} placeholder="內容" aria-label="標頭內容" autocapitalize="off" /><${IconBtn} n="key-round" label="用存好的金鑰" on=${h.value.includes('{{secret:')} onClick=${(e) => use(e, i)} /><${IconBtn} n="x" label="拿掉" onClick=${() => put(list.filter((_, k) => k !== i))} />${looksSecret(h) && html`<p><${Icon} n="lock" />這串看起來是金鑰。<button type="button" onClick=${() => keep(i)}>存成金鑰</button>，紀錄和匯出就只會有名字。</p>`}</li>`)}</ul>
    <${Btn} size="s" kind="plain" icon="plus" onClick=${(e) => menu(e, [...COMMON.filter(([n]) => !list.some((h) => h.name === n)).map(([name, value]) => ({ label: name, run: () => put([...list, { name, value }]) })), { label: '其他', run: () => put([...list, { name: '', value: '' }]) }])}>加標頭</${Btn}>`;
}
const pretty = (t) => { try { return JSON.stringify(JSON.parse(t), null, 2); } catch { return t; } };
const TONE = (s) => (s < 300 ? 'ok' : s < 400 ? 'info' : 'bad'), WORD = { 200: '成功', 201: '建立好了', 204: '成功，沒有內容', 301: '搬家了', 304: '沒有改變', 400: '內容不對', 401: '沒有權限，金鑰不對或過期', 403: '不讓你做這件事', 404: '找不到', 405: '方法不對', 409: '跟現有的衝突', 422: '內容格式不對', 429: '太頻繁了，等一下', 500: '對方的程式出錯', 502: '對方的伺服器暫時不通', 503: '對方在維修或太忙' };
export function Api() {
  const pane = usePane(), [req, setReq] = useKept('api.req', BLANK), [tab, setTab] = useKept('api.tab', 'headers'), [out, setOut] = useKept('api.out', null), [view, setView] = useState('body'), [busy, setBusy] = useState(false), ctl = useRef(null), past = settings.get('toolbox.api.past', []), host = hostOf(req.url), put = (p) => setReq((r) => ({ ...r, ...p })), hasBody = !/^(GET|HEAD)$/.test(req.method);
  useEffect(() => () => ctl.current?.abort(), []);
  const typeUrl = (v) => { if (/^\s*curl\s/i.test(v)) { try { const r = fromCurl(v); setReq({ ...BLANK, ...r }); setTab(r.body ? 'body' : 'headers'); return toast('從 curl 帶進來了'); } catch { /* 還沒貼完整 */ } } put({ url: v.trim() }); };
  const send = async () => {
    if (busy) return ctl.current?.abort(); ctl.current = new AbortController(); setBusy(true); setOut(null);
    try { const r = await sendRequest(req, ctl.current.signal); setOut(r); setView('body'); settings.set('toolbox.api.past', (l = []) => { const one = { ...withoutSecrets(req), status: r.status, at: nowISO() }; return [one, ...l.filter((x) => x.method !== one.method || x.url !== one.url)].slice(0, 20); }); }
    catch (e) { setOut({ error: e }); } setBusy(false);
  };
  const saveNode = () => { const node = store.create('flownode', flowNodeOf(withoutSecrets(req), out?.text), { label: '存成 Flow 節點' }); toast('存成 Flow 節點了', { action: { label: '打開', run: () => pane.go('#/agents/node/' + node.id) } }); };
  const more = (e) => menu(e, [{ label: '貼上 curl', icon: 'clipboard-paste', run: async () => { const t = await prompt({ title: '貼上 curl', multiline: true, ok: '帶進來' }); if (t) typeUrl(/^\s*curl/i.test(t) ? t : 'curl ' + t); } }, { label: '複製成 curl', icon: 'copy', disabled: !host, run: () => copy(toCurl(withoutSecrets(req))) }, { label: '存成 Flow 節點', icon: 'workflow', disabled: !host, run: saveNode }, ...(past.length ? ['-', ...past.slice(0, 8).map((p) => ({ label: `${p.method} ${p.url.replace(/^https?:\/\//, '').slice(0, 44)}`, icon: 'history', hint: fmtAgo(p.at), run: () => { setReq({ method: p.method, url: p.url, headers: p.headers || [], body: p.body || '' }); setOut(null); } })), { label: '清掉紀錄', icon: 'trash-2', run: () => settings.set('toolbox.api.past', undefined) }] : [])]);
  const text = out?.text ? pretty(out.text) : '', json = !!out?.text && text !== out.text || /^\s*[[{]/.test(out?.text || '');
  return html`<div class="tb-api"><form class="tb-url" onSubmit=${(e) => { e.preventDefault(); send(); }}><${Select} label="方法" value=${req.method} options=${METHODS} onChange=${(method) => { put({ method }); if (!/^(GET|HEAD)$/.test(method)) setTab('body'); }} /><${Input} class="tb-mono" value=${req.url} onInput=${typeUrl} placeholder="https://… 或直接貼 curl" aria-label="網址" inputmode="url" autocapitalize="off" spellcheck="false" /><${Btn} kind="primary" type="submit" icon=${busy ? 'square' : 'send'} disabled=${!req.url}>${busy ? '停' : '送出'}</${Btn}><${IconBtn} n="ellipsis" label="更多" onClick=${more} /></form>
    <${Two}><${Pane} title=${html`<${Seg} size="s" label="要送什麼" value=${hasBody ? tab : 'headers'} onChange=${setTab} options=${[{ v: 'headers', label: '標頭', count: req.headers.length || undefined }, ...(hasBody ? [{ v: 'body', label: '內容' }] : [])]} />`} actions=${hasBody && tab === 'body' && html`<${Btn} size="s" kind="plain" disabled=${!req.body} onClick=${() => put({ body: pretty(req.body) })}>排整齊</${Btn}>`}>${hasBody && tab === 'body' ? html`<${Code} rows=${14} value=${req.body} onInput=${(body) => put({ body, ...(!req.headers.some((h) => /^content-type$/i.test(h.name)) && /^\s*[[{]/.test(body) ? { headers: [...req.headers, { name: 'Content-Type', value: 'application/json' }] } : {}) })} label="內容" placeholder=${'{ "name": "芝芝" }'} />` : html`<${Heads} list=${req.headers} put=${(headers) => put({ headers })} host=${host} />`}</${Pane}>
      <${Pane} title=${out?.status ? html`<${Seg} size="s" label="看什麼" value=${view} onChange=${setView} options=${[{ v: 'body', label: '內容' }, { v: 'headers', label: '標頭', count: out.headers.length }]} />` : '回應'} actions=${out?.text && html`${json && html`<${Btn} size="s" kind="plain" onClick=${() => openTool('json', { text })}>用 JSON 看</${Btn}>`}<${CopyBtn} text=${text} />`}>
        ${busy ? html`<p class="tb-hint">等對方回應…</p>` : out?.error ? html`<div class="tb-fail" role="alert"><b>${out.error.message}</b>${out.error.steps?.length > 0 && html`<ol>${out.error.steps.map((s) => html`<li key=${s}>${s}</li>`)}</ol>`}${out.error.code === 'cors' && html`<p>這是瀏覽器的限制，不是你寫錯。改在 Flow 裡用自己的轉接，或對方開放才行。</p>`}</div>` : out?.status ? html`<p class=${'tb-status is-' + TONE(out.status)}><b>${out.status}</b><span>${WORD[out.status] || (out.status < 300 ? '成功' : out.status < 500 ? '這次沒有成功' : '對方出錯了')}</span><small>${out.ms} 毫秒・${sizeText(out.size)}</small></p>${view === 'headers' ? html`<dl class="tb-vals is-heads">${out.headers.map(([k, v]) => html`<div key=${k}><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>` : out.text ? html`<${Code} readonly rows=${14} value=${text.slice(0, 400000)} label="回應內容" />` : html`<p class="tb-hint">沒有內容。</p>`}` : html`<p class="tb-hint">填好網址按送出。有些網站不讓網頁直接連，遇到時會告訴你。</p>`}</${Pane}></${Two}></div>`;
}
