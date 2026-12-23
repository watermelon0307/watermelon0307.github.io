// 接上或修改一個模型連線：選服務、填網址與金鑰、讀出可以用的模型、測試它會不會用工具和看圖。
// 金鑰只進 Secret Manager，而且鎖定只能送到這個服務的主機；連線資料裡只有金鑰的名字。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { nowISO } from '../../core/time.mjs';
import { secrets } from '../../core/secrets.mjs';
import { openWarmth } from '../../core/account.mjs';
import { shortId } from '../../core/id.mjs';
import { sheet, menu, Icon, Btn, Field, Input, Row, List, Seg, Note, Spinner, Toggle, Search, toast } from '../../core/ui.mjs';
import { PRESETS, saveProvider, listModels, testProvider, chat, isLocal, AIError } from '../../ai/providers.mjs';
import { short } from './kit.mjs';
import { has } from '../../core/find.mjs';

export const presetOf = (p) => PRESETS.find((x) => x.id === p?.preset) || PRESETS[1];
export const hostName = (url) => { try { return new URL(url).host; } catch { return ''; } };
export const EFFORTS = [{ v: '', label: '跟服務預設' }, { v: 'low', label: '快一點' }, { v: 'medium', label: '適中' }, { v: 'high', label: '想久一點' }];

// ---------- 測試 ----------
// 一張純紅色的小圖：問它是什麼顏色，就知道真的看得到圖，不是照著字面回答
function redSquare() { const c = document.createElement('canvas'); c.width = c.height = 48; const x = c.getContext('2d'); x.fillStyle = '#d92020'; x.fillRect(0, 0, 48, 48); return c.toDataURL('image/png'); }
const HARD = ['none', 'auth', 'quota', 'rate', 'server', 'net', 'limit', 'model'];
const probe = async (run) => { try { return await run(); } catch (e) { if (e instanceof AIError && HARD.includes(e.code)) throw e; return false; } };   // 服務說「不支援這種內容」就是不會；其他錯誤要讓人看到
/** 送三則很短的訊息：回應時間、會不會用工具、看不看得懂圖。→ { at, ms, tools, vision } */
export async function testAll(p, { signal, onStep = () => {} } = {}) {
  onStep('正在等它回話'); const first = await testProvider(p); if (!first.text) throw new AIError(`「${p.name}」有回應，但沒有內容。換一個模型試試`, 'empty');
  onStep('看它會不會用工具'); const tools = await probe(async () => (await chat({ provider: p, signal, maxTokens: 1024, messages: [{ role: 'user', content: '請用 now 工具查現在幾點，不要自己回答。' }], tools: [{ name: 'now', desc: '查現在的時間', params: { type: 'object', properties: {} } }] })).calls.length > 0);
  onStep('看它看不看得懂圖'); const vision = await probe(async () => /紅|红|red/i.test((await chat({ provider: p, signal, maxTokens: 1024, messages: [{ role: 'user', content: '這張圖是什麼顏色？只回答顏色。', images: [redSquare()] }] })).text));
  return { at: nowISO(), ms: first.ms, tools, vision };
}
export const saveTest = (p, r) => saveProvider({ id: p.id, tools: r.tools, vision: r.vision, tested: { at: r.at, ms: r.ms } });

// ---------- 挑模型 ----------
// 清單是現在向服務要來的，不寫死。模型很多時（有的服務有好幾百個）要能搜尋
export function pickModel(p, onPick) {
  sheet(({ close }) => {
    const [list, set] = useState(null), [err, setErr] = useState(''), [q, setQ] = useState('');
    useEffect(() => { listModels(p).then((l) => set(l), (e) => setErr(e.message)); }, []);
    const t = q.trim().toLowerCase(), hit = (list || []).filter((m) => !t || has([m.id, m.name], t)), take = (m) => { close(); onPick(m); };
    return html`<div class="ag-gap"><${Search} value=${q} onInput=${setQ} placeholder="搜尋，或直接輸入模型名稱" onEnter=${() => q.trim() && take(hit[0]?.id === q.trim() ? hit[0] : { id: q.trim() })} />
      ${err ? html`<${Note} tone="warn">讀不到清單：${err}。也可以直接輸入模型名稱。</${Note}>` : !list ? html`<p class="ag-wait"><${Spinner} />正在讀取「${p.name}」的模型</p>` : null}
      <${List}>${hit.slice(0, 120).map((m) => html`<${Row} key=${m.id} title=${m.name} sub=${[m.name !== m.id && m.id, m.context && `一次能讀約 ${short(m.context)} token`, m.vision && '看得懂圖', m.tools && '會用工具'].filter(Boolean).join('・')} on=${m.id === p.model} end=${m.id === p.model && html`<${Icon} n="check" />`} onClick=${() => take(m)} />`)}
        ${q.trim() && !hit.some((m) => m.id === q.trim()) && html`<${Row} icon="plus" title=${`用「${q.trim()}」`} sub="清單裡沒有，照你輸入的名稱試" onClick=${() => take({ id: q.trim() })} />`}</${List}>
      ${list && !list.length && !q && html`<p class="ag-quiet">這個服務沒有列出模型，直接在上面輸入名稱。${isLocal(p) ? '本機模型要先下載好才會出現。' : ''}</p>`}${hit.length > 120 && html`<p class="cz-dim">還有 ${hit.length - 120} 個，用搜尋縮小範圍。</p>`}</div>`;
  }, { title: '選模型', sub: p.name, size: 'm' });
}
const specs = (m) => ({ model: m.id, ...(m.vision !== undefined ? { vision: m.vision } : null), ...(m.tools !== undefined ? { tools: m.tools } : null), ...(m.context ? { reads: m.context } : { reads: undefined }), tested: undefined });
export const setModel = (p, m) => saveProvider({ id: p.id, ...specs(m) });

// ---------- 表單 ----------
const badBase = (url) => { let u; try { u = new URL(url); } catch { return '網址不完整，例如 https://api.example.com/v1'; } if (u.protocol === 'https:') return ''; return u.protocol === 'http:' && isLocal({ base: url }) ? '' : '要用 https。只有這台電腦或家裡網路的服務可以用 http'; };
const keyName = async (name, mine) => { const used = new Set((await secrets.list()).map((k) => k.name)); if (mine) return mine; let n = `${name} 金鑰`; for (let i = 2; used.has(n); i++) n = `${name} 金鑰 ${i}`; return n; };

function Form({ start, close, onDone }) {
  const preset = presetOf(start), isNew = !start.id, [v, set] = useState({ name: preset.name.replace(/（.*）/, ''), base: preset.base || '', type: preset.type, model: '', effort: '', ...start }), [key, setKey] = useState(''), [tail, setTail] = useState(null), [more, setMore] = useState(!isNew), [busy, setBusy] = useState(''), [err, setErr] = useState(null), draft = useRef('p' + shortId());
  const put = (patch) => { set((x) => ({ ...x, ...patch })); setErr(null); }, local = isLocal(v), base = v.base.trim().replace(/\/+$/, '');
  useEffect(() => { if (v.secret) secrets.list().then((l) => setTail(l.find((k) => k.name === v.secret)?.tail ?? null)); }, [v.secret]);
  // 先把金鑰放進 Secret Manager，才能讀清單或測試；取消時這一筆會一起拿掉
  const ready = async () => {
    const bad = badBase(base); if (bad) throw new AIError(bad, 'form'); const host = new URL(base).hostname; let secret = v.secret;
    if (key.trim()) { secret = await keyName(v.name || preset.name, v.secret); await secrets.set(secret, key.trim(), { hosts: [host], note: `給「${v.name || preset.name}」用` }); setKey(''); }
    else if (secret && start.base && hostName(start.base) !== hostName(base)) await secrets.edit(secret, { hosts: [host] });
    if (!secret && !preset.keyless && !local) throw new AIError('這個服務需要金鑰。到它的網站申請一把，再貼進來', 'form');
    const p = { ...v, base, name: (v.name || preset.name).trim(), secret, id: v.id || draft.current, preset: preset.id }; set(p); return p;
  };
  const act = (label, fn) => async () => { setBusy(label); setErr(null); try { await fn(await ready()); } catch (e) { setErr(e); } finally { setBusy(''); } };
  const choose = act('models', async (p) => pickModel(p, (m) => put(specs(m))));
  const save = act('save', async (p) => { if (!p.model) throw new AIError('還沒選模型。按「選模型」看這個服務有哪些', 'form'); saveProvider(p); close(); onDone?.(p, isNew); });
  const cancel = async () => { if (isNew && v.secret) await secrets.remove(v.secret); close(); };
  return html`<div class="ag-form">
    ${isNew && html`<${Note} tone=${local ? 'ok' : 'info'} icon=${local ? 'hard-drive' : 'info'}>${local ? '本機模型的內容不會離開你的裝置。先把它的服務打開，並允許這個網站連線。' : `對話內容會送到 ${hostName(base) || '你填的網址'}，費用由那個服務向你收。`}</${Note}>`}
    <${Field} label="名稱"><${Input} value=${v.name} onInput=${(name) => put({ name })} placeholder="例如：工作用的模型" /></${Field}>
    <${Field} label="服務網址" hint=${preset.id === 'openai' ? '填到 /v1 為止，後面的路徑會自己接' : undefined}><${Input} value=${v.base} onInput=${(b) => put({ base: b })} inputmode="url" autocapitalize="off" spellcheck="false" placeholder="https://" /></${Field}>
    ${!preset.keyless || v.secret ? html`<${Field} label="金鑰" hint=${`只存在這台裝置，而且只會送到 ${hostName(base) || '上面的網址'}`}><${Input} type="password" value=${key} onInput=${(k) => { setKey(k); setErr(null); }} autocomplete="new-password" placeholder=${v.secret ? `已經存好${tail ? `（••••${tail}）` : ''}，要換才填` : '貼上 API Key'} /></${Field}>` : null}
    <${Field} label="模型"><button type="button" class="cz-sel ag-model-b" onClick=${choose} disabled=${!!busy}><span>${v.model || '選模型'}</span>${busy === 'models' ? html`<${Spinner} />` : html`<${Icon} n="caret-down" class="cz-sel-c" />`}</button></${Field}>
    <button type="button" class="ag-more" aria-expanded=${more} onClick=${() => setMore(!more)}><${Icon} n=${more ? 'caret-down' : 'caret-right'} />上下文、思考深度與向量</button>
    ${more && html`<div class="ag-form-m">
      <${Field} label="思考深度" hint="想久一點比較準，也比較慢、比較貴。有的模型不支援，測試時會說"><${Seg} value=${v.effort || ''} options=${EFFORTS} onChange=${(effort) => put({ effort })} label="思考深度" /></${Field}>
      <div class="ag-two"><${Field} label="最多帶多少字的對話" hint="空著用預設（約 6 萬字）。舊的會先濃縮"><${Input} type="number" min="2000" step="1000" value=${v.context || ''} onInput=${(n) => put({ context: +n || undefined })} placeholder="60000" /></${Field}>
        <${Field} label="一次最多回多少 token" hint="空著由服務決定"><${Input} type="number" min="256" step="256" value=${v.maxOut || ''} onInput=${(n) => put({ maxOut: +n || undefined })} placeholder="不限" /></${Field}></div>
      <${Field} label="向量模型" hint="填了就能在分工裡選它做語意搜尋，用意思找，不只比對字"><${Input} value=${v.embedModel || ''} onInput=${(t) => put({ embedModel: t.trim() || undefined })} placeholder="例如 bge-m3" autocapitalize="off" spellcheck="false" /></${Field}>
      <${Field} row label="看得懂圖"><${Toggle} on=${!!v.vision} onChange=${(vision) => put({ vision })} label="看得懂圖" /></${Field}><${Field} row label="會用工具" hint="關掉的話，芝芝不會請它新增或修改資料"><${Toggle} on=${v.tools !== false} onChange=${(tools) => put({ tools })} label="會用工具" /></${Field}></div>`}
    ${err && html`<${Trouble} e=${err} p=${{ ...v, base }} />`}
    <footer class="ag-foot"><${Btn} onClick=${cancel}>取消</${Btn}><${Btn} kind="primary" busy=${busy === 'save'} onClick=${save}>${isNew ? '接上' : '儲存'}</${Btn}></footer></div>`;
}
// 每一種連不上的原因都配一個能照做的下一步
const HOW = {
  auth: ['金鑰不對、過期，或沒有開通這個模型。', '到那個服務的網站重新產生一把，再貼一次。'], quota: ['額度用完了。', '到那個服務儲值，或先改用別的連線。'], model: ['這個模型名稱在這裡不能用。', '重新選一次模型，或看網址是不是少了 /v1。'], rate: ['短時間內問太多次。', '等一分鐘再試。'], server: ['是對方的服務出問題，不是你的設定。', '晚一點再試，或先用別的連線。'],
  empty: ['', '換一個模型，或把「一次最多回多少」調大。'], limit: ['', '到下面的「用量與上限」調整。']
};
export function Trouble({ e, p }) {
  const local = isLocal(p), here = location.origin, net = e.code === 'net';
  const steps = net && local ? [`確認它正在執行：在瀏覽器打開 ${p.base} 應該看得到回應。`, p.preset === 'ollama' ? `允許這個網站：設定環境變數 OLLAMA_ORIGINS=${here}，再重新啟動 Ollama。` : p.preset === 'lmstudio' ? '在 LM Studio 的伺服器設定打開 CORS。' : `在它的設定裡允許 ${here} 連線（CORS）。`, '手機連不到電腦上的 localhost，要改填電腦在家裡網路的位址。']
    : net ? ['先確認網路，再看網址有沒有打錯。', '有些服務不允許網頁直接連線，這種要改用有開放的中轉服務（例如 OpenRouter），或本機模型。'] : (HOW[e.code] || []).filter(Boolean);
  return html`<div class="ag-trouble" role="alert"><p><${Icon} n="circle-alert" />${e.message}</p>${steps.length > 0 && html`<ul>${steps.map((s) => html`<li key=${s}>${s}</li>`)}</ul>`}</div>`;
}
export const editProvider = (p, onDone) => sheet(({ close }) => html`<${Form} start=${p} close=${close} onDone=${onDone} />`, { title: p.id ? `「${p.name}」的設定` : `接上${/^\w/.test(presetOf(p).name) ? ' ' : ''}${presetOf(p).name}`, size: 'm' });
export function addProvider(anchor, onDone) {
  menu(anchor, PRESETS.filter((x) => x.id !== 'warmth').map((x) => ({ label: x.name, hint: x.note, icon: x.keyless ? 'hard-drive' : 'plug', run: () => editProvider({ preset: x.id }, onDone) })), { title: '接上自己的模型', width: 340 });
}
export const signIn = () => { openWarmth(); toast('在餘溫登入後，回到這裡就能用官方芝芝 AI'); };
