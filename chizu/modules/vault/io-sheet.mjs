// 匯入與匯出的面板。匯完一定提醒刪掉那個沒有加密的檔案；匯出明文要再輸入一次主密碼。
import { html, useState } from '../../core/lib.mjs';
import { today } from '../../core/time.mjs';
import { Btn, Icon, Field, Options, Select, Input, Note, download, pickFiles, toast, loadCSS } from '../../core/ui.mjs';
import * as safe from './safe.mjs';
import { readTable, toItems, splitNew, PICKABLE } from './import-csv.mjs';
import { readCopy, restoreVault, vaultCopy, plainCsv, plainJson, fileName } from './io.mjs';
import { titleOf, subOf } from './kinds.mjs';
import { openSheet, Avatar } from './parts.mjs';
import { PassInput } from './gate.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const FROM = [
  { v: 'chrome', label: 'Chrome', how: '設定 → 自動填入和密碼 → Google 密碼管理工具 → 設定 → 匯出密碼' }, { v: 'apple', label: 'Apple 密碼', how: 'Mac 打開「密碼」App → 檔案 → 匯出所有密碼' }, { v: 'one', label: '1Password', how: '電腦版 → 檔案 → 匯出 → 選帳號 → 格式選 CSV' },
  { v: 'bit', label: 'Bitwarden', how: '工具 → 匯出密碼庫 → 格式選 .csv' }, { v: 'own', label: '密碼箱', how: '之前從這裡匯出的「芝芝密碼箱-日期.json」' }, { v: 'other', label: '其他', how: '任何有名稱、帳號、密碼欄位的 CSV' }
];
// Chromium 可以直接拿到檔案本身，匯完就能幫忙刪掉；別的瀏覽器只拿得到內容
async function pick() {
  return safe.during(async () => {
    if (window.showOpenFilePicker) { try { const [handle] = await showOpenFilePicker({ types: [{ description: '密碼檔', accept: { 'text/csv': ['.csv', '.txt'], 'application/json': ['.json'] } }] }); return { file: await handle.getFile(), handle }; } catch (e) { if (e.name === 'AbortError') return null; } }
    const [file] = await pickFiles({ accept: '.csv,.txt,.json,text/csv,application/json' }); return file ? { file } : null;
  });
}
const preview = (items) => html`<ul class="vt-pre">${items.slice(0, 4).map((it, i) => html`<li key=${i}><${Avatar} it=${it} size=${28} /><b>${titleOf(it)}</b><small>${subOf(it)}</small></li>`)}${items.length > 4 && html`<li><small>還有 ${items.length - 4} 筆</small></li>`}</ul>`;

function Mapping({ table, map, onChange }) {
  const options = [{ v: -1, label: '沒有' }, ...table.header.map((h, i) => ({ v: i, label: h || `第 ${i + 1} 欄` }))];
  return html`<p class="vt-hint">認不出這個檔案的欄位，幫忙指一下。</p>${PICKABLE.map(([k, label]) => html`<${Field} row key=${k} label=${label}><${Select} size="s" label=${label} value=${map[k] ?? -1} options=${options} onChange=${(v) => { const next = { ...map }; if (v < 0) delete next[k]; else next[k] = v; onChange(next); }} /></${Field}>`)}`;
}
// own：還沒有密碼箱的時候，只能從之前匯出的加密檔整份搬回來
function Import({ close, own }) {
  const [from, setFrom] = useState(own ? 'own' : 'chrome'), [got, setGot] = useState(null), [err, setErr] = useState(''), [pass, setPass] = useState(''), [code, setCode] = useState(false), [busy, setBusy] = useState(false), [done, setDone] = useState(null);
  const open = async () => {
    setErr(''); const f = await pick(); if (!f) return;
    try { const bytes = new Uint8Array(await f.file.arrayBuffer()), head = new TextDecoder().decode(bytes.subarray(0, 200)); if (/^\s*\{/.test(head)) return setGot({ ...f, copy: readCopy(new TextDecoder().decode(bytes)) }); if (own) throw new Error('這不是密碼箱匯出的加密檔。別的密碼工具的檔案，設好主密碼之後再匯入。'); const table = readTable(bytes); if (!table.rows.length) throw new Error('這個檔案是空的，或不是 CSV。'); setGot({ ...f, table, map: table.map, sure: table.sure }); } catch (e) { setErr(e.message); }
  };
  const read = got?.table && got.map.pass != null ? toItems(got.table, got.map) : null, split = read && splitNew(read.items, safe.live.value);
  const put = async () => { setBusy(true); try { await safe.saveMany(split.fresh.map((item) => ({ item }))); setDone({ n: split.fresh.length, plain: true }); } catch (e) { setErr(e.message); } setBusy(false); };
  const back = async () => { setBusy(true); setErr(''); try { const r = await restoreVault(got.copy, code ? { code: pass } : { password: pass }); setDone({ n: r.added, updated: r.updated, same: r.same }); } catch (e) { setErr(e.message); } setBusy(false); };
  const wipe = async () => { try { if ((await got.handle.requestPermission?.({ mode: 'readwrite' })) === 'denied') throw 0; await got.handle.remove(); toast('檔案刪掉了', { tone: 'ok', icon: 'check' }); close(); } catch { setErr('瀏覽器沒有讓我刪，要自己到那個資料夾刪掉。'); } };
  const alert = err && html`<${Note} tone="bad">${err}</${Note}>`;
  if (done) return html`<div class="cz-form"><div class="vt-done"><${Icon} n="circle-check" /><h3>${done.n ? `放進 ${done.n} 筆` : '沒有新的東西'}</h3>${(done.updated > 0 || done.same > 0) && html`<p>${[done.updated && `更新 ${done.updated} 筆`, done.same && `${done.same} 筆本來就有`].filter(Boolean).join('，')}</p>`}</div>
    ${done.plain && html`<${Note} tone="warn" icon="file-warning">「${got.file.name}」沒有加密，誰拿到都看得到所有密碼。現在就刪掉，垃圾桶也要清。</${Note}>`}${alert}
    ${done.plain && got.handle?.remove ? html`<${Btn} kind="primary" size="l" block icon="trash-2" onClick=${wipe}>幫我刪掉那個檔案</${Btn}><${Btn} kind="plain" block onClick=${() => close()}>我自己刪</${Btn}>` : html`<${Btn} kind="primary" size="l" block onClick=${() => close()}>${done.plain ? '知道了，我去刪掉' : '好'}</${Btn}>`}</div>`;
  if (got?.copy) return html`<div class="cz-form"><p class="vt-hint">這是 ${got.copy.at ? got.copy.at.slice(0, 10).replace(/-/g, '/') : ''} 匯出的加密檔。輸入當時的${code ? '復原碼' : '主密碼'}。</p><${PassInput} value=${pass} onInput=${setPass} onEnter=${back} label=${code ? '復原碼' : '當時的主密碼'} auto />${alert}<${Btn} kind="primary" size="l" block busy=${busy} disabled=${!pass} onClick=${back}>打開並放進來</${Btn}><button type="button" class="cz-link vt-later" onClick=${() => { setCode(!code); setPass(''); }}>${code ? '改用主密碼' : '改用復原碼'}</button></div>`;
  if (got) return html`<div class="cz-form"><p class="vt-file"><${Icon} n="file-spreadsheet" /><b>${got.file.name}</b><small>${got.table.source || 'CSV'}</small></p>${!got.sure && html`<${Mapping} table=${got.table} map=${got.map} onChange=${(map) => setGot({ ...got, map })} />`}
    ${split && html`${preview(split.fresh)}${split.same > 0 && html`<p class="vt-hint">${split.same} 筆已經有一模一樣的，會略過</p>`}`}${alert}<${Btn} kind="primary" size="l" block busy=${busy} disabled=${!split?.fresh.length} onClick=${put}>${split?.fresh.length ? `放進 ${split.fresh.length} 筆` : split ? '都已經有了' : '先指出哪一欄是密碼'}</${Btn}><${Btn} kind="plain" block onClick=${() => setGot(null)}>換一個檔案</${Btn}></div>`;
  return html`<div class="cz-form">${!own && html`<${Field} label="從哪裡搬過來"><${Options} cols=${3} label="來源" value=${from} options=${FROM} onChange=${setFrom} /></${Field}>`}<p class="vt-how"><${Icon} n="route" />${FROM.find((f) => f.v === from).how}</p>${alert}<${Btn} kind="primary" size="l" block icon="folder-open" onClick=${open}>選擇檔案</${Btn}></div>`;
}
export const openImport = ({ own } = {}) => openSheet(({ close }) => html`<${Import} close=${close} own=${own} />`, { title: own ? '從加密檔還原' : '匯入', size: 'm' });

const KINDS = [{ v: 'safe', label: '加密檔', icon: 'file-lock', sub: '換裝置、備份' }, { v: 'csv', label: 'CSV', icon: 'file-spreadsheet', sub: '沒有加密' }, { v: 'json', label: 'JSON', icon: 'file-code', sub: '沒有加密' }];
function Export({ close }) {
  const [kind, setKind] = useState('safe'), [pass, setPass] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), plain = kind !== 'safe', n = safe.live.value.length, logins = safe.live.value.filter((it) => it.type === 'login').length;
  const go = async () => {
    setBusy(true); setErr('');
    try { if (plain) await safe.check(pass); const data = kind === 'safe' ? await vaultCopy() : kind === 'csv' ? plainCsv() : plainJson(); download(data, fileName(kind === 'csv' ? 'csv' : 'json').replace('密碼箱', plain ? '密碼箱-沒加密' : '密碼箱'), kind === 'csv' ? 'text/csv;charset=utf-8' : 'application/json'); toast(plain ? '匯出了，用完記得刪掉' : '匯出了', { icon: 'check' }); close(); } catch (e) { setErr(e.code === 'wrong' ? '主密碼不對' : e.message); }
    setBusy(false);
  };
  return html`<div class="cz-form"><${Options} cols=${3} label="格式" value=${kind} options=${KINDS} onChange=${(k) => { setKind(k); setErr(''); }} />
    ${!plain ? html`<p class="vt-hint">${n} 筆和照片、附檔都在裡面，用現在的主密碼或復原碼打開。之後改了主密碼，這個檔案還是認現在這一組。</p>` : html`<${Note} tone="warn">${kind === 'csv' ? `只有 ${logins} 個登入帳號，給別的密碼工具匯入用。` : `全部 ${n} 筆，不含照片和附檔。`}檔案沒有加密，誰拿到都看得到，用完就刪掉。</${Note}><${Field} label="再輸入一次主密碼" error=${err}><${PassInput} value=${pass} onInput=${(v) => { setPass(v); setErr(''); }} onEnter=${go} label="主密碼" auto /></${Field}>`}
    ${!plain && err && html`<${Note} tone="bad">${err}</${Note}>`}<${Btn} kind="primary" size="l" block icon="upload" busy=${busy} disabled=${plain && !pass} onClick=${go}>${plain ? '匯出沒有加密的檔案' : '匯出加密檔'}</${Btn}></div>`;
}
export const openExport = () => openSheet(({ close }) => html`<${Export} close=${close} />`, { title: '匯出', size: 'm' });
