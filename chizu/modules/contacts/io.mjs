// 通訊錄搬進來、帶出去，還有一次處理好幾個人。
import { html, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today } from '../../core/time.mjs';
import { Avatar, Btn, Check, Chip, Field, Icon, Input, Note, Options, Seg, Spinner, TagField, cx, download, pickFiles, sheet, toast, useFileDrop } from '../../core/ui.mjs';
import { compare, groupsOf, importPeople, lineOf, people, showPhone, val, vcfOf } from './data.mjs';
import { parseVCards } from './vcard.mjs';
import { peopleFromCSV, toCSV } from './csv.mjs';

const ACCEPT = '.vcf,.vcard,.csv,.tsv,text/vcard,text/x-vcard,text/csv';
/** 一個或好幾個檔 → { people, skipped }。看內容決定是哪一種，不只看副檔名 */
export async function readFiles(files) {
  const out = { people: [], skipped: 0, bad: [] };
  for (const f of files) { const bytes = new Uint8Array(await f.arrayBuffer()), head = new TextDecoder().decode(bytes.slice(0, 400)); let r = null; try { r = /BEGIN:VCARD/i.test(head) || /\.(vcf|vcard)$/i.test(f.name) ? parseVCards(bytes) : peopleFromCSV(await decode(bytes)); } catch (e) { console.warn('讀不懂這個檔', f.name, e); } if (!r?.people.length) out.bad.push(f.name); else { out.people.push(...r.people); out.skipped += r.skipped || 0; } }
  return out;
}
// 台灣的舊試算表常存成 Big5，用 UTF-8 讀會變亂碼
async function decode(bytes) { const t = new TextDecoder().decode(bytes); if (!t.includes('\ufffd')) return t; try { return new TextDecoder('big5').decode(bytes); } catch { return t; } }
const fromPhone = async () => { const l = await navigator.contacts.select(['name', 'tel', 'email', 'address'], { multiple: true }); return { people: l.map((c) => ({ title: c.name?.[0] || c.tel?.[0] || c.email?.[0] || '', phones: [...new Set(c.tel || [])].map((value) => ({ label: '手機', value })), emails: (c.email || []).map((value) => ({ label: '個人', value })), addresses: (c.address || []).map((a) => ({ label: '住家', value: [a.region, a.city, ...(a.addressLine || [])].filter(Boolean).join('') })).filter((a) => a.value), socials: [], tags: [] })).filter((p) => p.title), skipped: 0, bad: [] }; };

export function openImport(files) { return sheet(({ close }) => html`<${ImportForm} files=${files} close=${close} />`, { title: '匯入通訊錄', size: 'm', sticky: true }).done; }
const STATE = { new: '新的', more: '補資料', same: '一樣的' };
function ImportForm({ files, close }) {
  const box = useRef(), [rows, setRows] = useState(null), [off, setOff] = useState(new Set()), [busy, setBusy] = useState(''), [err, setErr] = useState(''), [group, setGroup] = useState(''), [skipped, setSkipped] = useState(0);
  const take = async (job) => { setErr(''); setBusy('正在讀'); try { const r = await job(); if (!r.people.length) { if (r.bad.length) setErr(`「${r.bad[0]}」裡沒有找到聯絡人。要的是通訊錄匯出的 .vcf 或 .csv。`); return; } setRows(compare(r.people)); setSkipped(r.skipped); setOff(new Set()); if (r.bad.length) setErr(`有 ${r.bad.length} 個檔讀不懂，先略過了。`); } catch (e) { if (e.name !== 'AbortError') setErr('這個檔讀不了：' + e.message); } finally { setBusy(''); } };
  useFileDrop(box, ({ files: l }) => { if (l.length) take(() => readFiles(l)); }); if (files && !rows && !busy && !err) queueMicrotask(() => take(() => readFiles(files)));
  if (!rows) return html`<div class="cz-form ct-in" ref=${box}><button type="button" class="ct-drop" disabled=${!!busy} onClick=${async () => { const l = await pickFiles({ accept: ACCEPT, multiple: true }); if (l.length) take(() => readFiles(l)); }}>${busy ? html`<${Spinner} /><b>${busy}</b>` : html`<${Icon} n="upload" size=${26} /><b>選通訊錄的檔案</b><small>.vcf 或 .csv</small>`}</button>${err && html`<${Note} tone="bad">${err}</${Note}>`}
    ${navigator.contacts?.select && html`<${Btn} icon="phone" block onClick=${() => take(fromPhone)}>從這支手機的通訊錄挑</${Btn}>`}
    <dl class="ct-how"><div><dt>iPhone</dt><dd>聯絡人 App 的「列表」，長按「所有聯絡人」，選「輸出」。</dd></div><div><dt>iCloud</dt><dd>icloud.com 的通訊錄，全選後選「輸出 vCard」。</dd></div><div><dt>Google</dt><dd>contacts.google.com 左邊的「匯出」，兩種格式都可以。</dd></div></dl></div>`;
  const key = (r) => rows.indexOf(r), use = rows.filter((r) => r.state !== 'same' && !off.has(key(r))), kinds = ['new', 'more', 'same'].map((s) => [s, rows.filter((r) => r.state === s)]).filter(([, l]) => l.length), flip = (l, on) => setOff((s) => { const n = new Set(s); for (const r of l) if (on) n.delete(key(r)); else n.add(key(r)); return n; });
  const run = async () => { setBusy('正在存'); try { const r = await importPeople(use, { group: group.trim() }); close(r); toast([r.made && `新增 ${r.made} 位`, r.filled && `補上 ${r.filled} 位的資料`].filter(Boolean).join('，'), { undo: true }); } catch (e) { setBusy(''); setErr('沒有存成功：' + e.message); } };
  return html`<div class="cz-form ct-in">${err && html`<${Note} tone="warn">${err}</${Note}>`}${kinds.map(([s, l]) => html`<section key=${s} class="ct-got"><header>${s !== 'same' && html`<${Check} on=${l.every((r) => !off.has(key(r)))} half=${l.some((r) => !off.has(key(r))) && l.some((r) => off.has(key(r)))} onChange=${(on) => flip(l, on)} label=${`全選${STATE[s]}`} />`}<b>${STATE[s]}</b><span>${l.length}</span></header><${Got} list=${l} state=${s} isOff=${(r) => off.has(key(r))} flip=${flip} /></section>`)}${skipped > 0 && html`<p class="cz-dim">有 ${skipped} 筆沒有名字，略過了。</p>`}
    ${use.length > 0 && html`<${Field} label="放進群組" hint="之後可以一次找到這批人"><${Input} value=${group} onInput=${setGroup} placeholder="可以不填" /></${Field}>`}<${Btn} kind="primary" size="l" block busy=${!!busy} disabled=${!use.length} onClick=${run}>${use.length ? `匯入 ${use.length} 位` : '沒有新的資料'}</${Btn}></div>`;
}
function Got({ list, state, isOff, flip }) {
  const [n, more] = useState(state === 'same' ? 0 : 30), sub = (d) => lineOf(d) || (d.phones?.[0] ? showPhone(val(d.phones[0])) : '');
  return html`<div class="ct-got-l">${list.slice(0, n).map((r, i) => html`<label key=${i} class=${cx(isOff(r) && 'is-off')}>${state !== 'same' && html`<${Check} size="s" on=${!isOff(r)} onChange=${(on) => flip([r], on)} label=${r.draft.title} />`}<${Avatar} name=${r.draft.title} size=${30} /><span><b>${r.draft.title}</b>${sub(r.draft) && html`<small>${sub(r.draft)}</small>`}</span>${state === 'more' && titleOf(r.had) !== r.draft.title && html`<em>補進「${titleOf(r.had)}」</em>`}</label>`)}</div>${list.length > n && html`<button type="button" class="ct-more" onClick=${() => more(n + 200)}>${n ? `還有 ${list.length - n} 位` : '看是哪些人'}</button>`}`;
}

export function openExport(group = '', chosen) { return sheet(({ close }) => html`<${ExportForm} first=${group} chosen=${chosen} close=${close} />`, { title: '匯出', size: 's' }).done; }
function ExportForm({ first, chosen, close }) {
  const all = people(), groups = groupsOf(all), [way, setWay] = useState('vcf'), [group, setGroup] = useState(first), [busy, setBusy] = useState(false), list = chosen || (group ? all.filter((p) => p.tags?.includes(group)) : all);
  const run = async () => { setBusy(true); const name = `${group || '名片夾'} ${today()}`; if (way === 'vcf') download(await vcfOf(list), name + '.vcf', 'text/vcard'); else download(toCSV(list), name + '.csv', 'text/csv'); close(true); toast(`${list.length} 位都放進檔案了`); };
  return html`<div class="cz-form"><${Options} cols=${2} value=${way} onChange=${setWay} label="格式" options=${[{ v: 'vcf', label: 'vCard', sub: 'iPhone、Google 都能匯入', icon: 'address-book' }, { v: 'csv', label: 'CSV', sub: '用試算表打開', icon: 'table' }]} />${!chosen && groups.length > 0 && html`<${Field} label="哪些人"><div class="cz-chips"><${Chip} on=${!group} onClick=${() => setGroup('')}>全部</${Chip}>${groups.map(([g]) => html`<${Chip} key=${g} on=${group === g} onClick=${() => setGroup(g)}>${g}</${Chip}>`)}</div></${Field}>`}<${Btn} kind="primary" size="l" block busy=${busy} disabled=${!list.length} onClick=${run}>匯出 ${list.length} 位</${Btn}></div>`;
}

export function openGroup(list) { return sheet(({ close }) => html`<${GroupForm} list=${list} close=${close} />`, { title: `${list.length} 位的群組`, size: 's' }).done; }
function GroupForm({ list, close }) {
  const [way, setWay] = useState('add'), [tags, setTags] = useState([]), known = groupsOf(way === 'add' ? people() : list).map(([g]) => g);
  const run = () => { store.tx(way === 'add' ? '加進群組' : '移出群組', () => { for (const p of list) store.update(p.id, { tags: way === 'add' ? [...new Set([...(p.tags || []), ...tags])] : (p.tags || []).filter((t) => !tags.includes(t)) }); }); close(true); toast(way === 'add' ? `${list.length} 位都放進「${tags.join('、')}」了` : '移出來了', { undo: true }); };
  return html`<div class="cz-form"><${Seg} block value=${way} label="做什麼" options=${[{ v: 'add', label: '加進' }, { v: 'del', label: '移出' }]} onChange=${(v) => { setWay(v); setTags([]); }} />${known.length > 0 && html`<div class="cz-chips">${known.map((g) => html`<${Chip} key=${g} on=${tags.includes(g)} onClick=${() => setTags(tags.includes(g) ? tags.filter((t) => t !== g) : [...tags, g])}>${g}</${Chip}>`)}</div>`}${way === 'add' && html`<${Field} label=${known.length ? '或新的群組' : '群組名稱'}><${TagField} value=${tags} onChange=${setTags} placeholder="例如 同學" /></${Field}>`}<${Btn} kind="primary" size="l" block disabled=${!tags.length} onClick=${run}>${way === 'add' ? '加進去' : '移出來'}</${Btn}></div>`;
}
export function removeMany(list) { store.tx(`刪除 ${list.length} 位聯絡人`, () => { for (const p of list) store.remove(p.id); }); toast(`${list.length} 位移到垃圾桶了`, { undo: true, icon: 'trash' }); return true; }
