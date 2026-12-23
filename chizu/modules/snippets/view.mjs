// 程式碼筆記：左邊找，右邊就是那一段。清單上直接按複製，不用先打開。
import { html, useState, useRef } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { Page, Duo, Btn, IconBtn, Chip, Search, Empty, menu, objectMenu, usePress, useFileDrop, useMore, Icon, cx } from '../../core/ui.mjs';
import { langOf, langName } from '../../editor/blocks/tokens.mjs';
import { all, search, isSet, lineOf, markOf } from './data.mjs';
import { quickCopy } from './parts.mjs';
import { openNew, importFiles, exportAll } from './make.mjs';
import { One } from './one.mjs';
import { CmdSet } from './set.mjs';
import { loadStyle } from './style.mjs';

loadStyle();
const gist = () => import('./gist-sheet.mjs').then((m) => m.openImport());
const adds = () => [{ label: '一段程式', icon: 'code', run: () => openNew() }, { label: '一組指令', icon: 'square-terminal', run: () => openNew({ type: 'set' }) }, '-', { label: '從檔案', icon: 'upload', run: () => importFiles() }, { label: '從 Gist', icon: 'cloud-download', run: gist }];
function Item({ s, on, q }) {
  const pane = usePane(), press = usePress((at) => menu(at, objectMenu(s), { title: s.title }), () => pane.go('#/snippets/' + s.id)), kit = isSet(s);
  return html`<li class=${cx('sn-it', on && 'is-on')}><a href=${'#/snippets/' + s.id} aria-current=${on ? 'true' : undefined} ...${press} onClick=${(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); pane.go('#/snippets/' + s.id); }}><em class=${kit ? 'is-set' : ''}>${markOf(s)}</em><span><b>${s.pinned && html`<${Icon} n="push-pin" />`}${s.title || '沒有名稱的片段'}</b><small>${lineOf(s, q)}</small></span></a>${!kit && s.code && html`<${IconBtn} n="copy" size="s" label=${`複製「${s.title}」`} onClick=${(e) => quickCopy(e.currentTarget, s)} />`}</li>`;
}
function Listing({ list, cur }) {
  const [q, setQ] = useState(''), [f, setF] = useState(''), box = useRef(); useFileDrop(box, ({ files }) => { if (files?.length) importFiles(files); });
  const langs = [...new Set(list.filter((s) => !isSet(s)).map((s) => langOf(s.lang)))], tags = [...new Set(list.flatMap((s) => s.tags || []))].slice(0, 20), sets = list.some(isSet), hit = (s) => !f || (f === 'set' ? isSet(s) : f[0] === '#' ? (s.tags || []).includes(f.slice(1)) : !isSet(s) && 'l:' + langOf(s.lang) === f), got = search(list.filter(hit), q), [n, mark] = useMore(got.length, 60);
  const chip = (v, label) => html`<${Chip} key=${v} on=${f === v} onClick=${() => setF(f === v ? '' : v)}>${label}</${Chip}>`, picks = langs.length + tags.length + sets > 1;
  return html`<${Page} title="程式碼筆記" class="sn" more=${() => [{ label: '從檔案匯入', icon: 'upload', run: () => importFiles() }, { label: '從 Gist 匯入', icon: 'cloud-download', run: gist }, '-', { label: '全部存成 Markdown', icon: 'download', disabled: !list.length, run: () => exportAll(list) }]} actions=${list.length > 0 && html`<${IconBtn} n="plus" label="新增" onClick=${(e) => menu(e.currentTarget, adds())} />`}><div class="sn-l" ref=${box}>
    ${list.length > 0 && html`<${Search} value=${q} onInput=${setQ} placeholder="找名稱、標籤、程式裡的字" />`}${picks && html`<div class="sn-pick" role="group" aria-label="篩選">${chip('', '全部')}${sets && chip('set', '指令集')}${langs.map((l) => chip('l:' + l, langName(l)))}${tags.map((t) => chip('#' + t, '#' + t))}</div>`}
    ${got.length ? html`<ul class="sn-its">${got.slice(0, n).map((s) => html`<${Item} key=${s.id} s=${s} on=${s.id === cur} q=${q} />`)}</ul>${mark}` : list.length ? html`<${Empty} small icon="search" title="沒有找到" text=${q ? '換個字，或看看全部。' : '這一類還沒有。'} action=${html`<${Btn} onClick=${() => { setQ(''); setF(''); }}>看全部</${Btn}>`} />` : html`<${First} />`}</div></${Page}>`;
}
const First = () => html`<${Empty} icon="code" title="把常查的那幾段留在這裡" text="程式碼、終端機指令都可以。要換的地方留成空格，複製的時候再填。" action=${html`<div class="sn-first"><${Btn} kind="primary" icon="plus" onClick=${() => openNew()}>新增片段</${Btn}><${Btn} icon="upload" onClick=${() => importFiles()}>從檔案</${Btn}><${Btn} icon="cloud-download" onClick=${gist}>從 Gist</${Btn}></div>`} />`;
export default function Snippets({ path = [] }) {
  const pane = usePane(), narrow = pane.size === 'narrow', list = all(), asked = path[0] && store.get(path[0]), lost = path[0] && (!asked || asked.kind !== 'snippet'), first = useRef(null); if (!first.current || !list.some((s) => s.id === first.current)) first.current = list[0]?.id;
  const s = lost ? null : asked || (narrow ? null : list.find((x) => x.id === first.current)), back = () => pane.go('#/snippets');
  if (!list.length && !path[0]) return html`<${Listing} list=${list} />`;
  const detail = lost ? html`<${Page} back=${narrow ? back : undefined} title="程式碼筆記"><${Empty} icon="code" title="這一份不在了" text="可能已經刪掉，垃圾桶裡也許還有。" action=${html`<${Btn} onClick=${back}>回到清單</${Btn}>`} /></${Page}>` : s && (isSet(s) ? html`<${CmdSet} key=${s.id} s=${s} back=${back} />` : html`<${One} key=${s.id} s=${s} back=${back} />`);
  return html`<${Duo} id="snippets" width=${340} open=${!!path[0]} list=${html`<${Listing} list=${list} cur=${s?.id} />`} detail=${detail} />`;
}
