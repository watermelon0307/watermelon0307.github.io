// 密碼箱：左邊清單、右邊內容；手機一次看一邊。鎖著的時候只有鎖頭畫面。
//   #/vault 清單　#/vault/<編號> 看一筆　#/vault/<編號>/edit 修改　#/vault/new?type=card 新增　#/vault/check 檢查　#/vault/trash 最近刪除　#/vault/settings 設定
import { html, useState, useEffect, useMemo, useRef } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { today } from '../../core/time.mjs';
import { Page, Duo, Btn, IconBtn, Icon, Chip, Search, Note, Empty, useMore, useHotkey, toast, cx } from '../../core/ui.mjs';
import * as safe from './safe.mjs';
import { KINDS, titleOf, subOf, haystack, mainField, toCopy, expiry } from './kinds.mjs';
import { copyOut } from './clip.mjs';
import { Avatar, tried } from './parts.mjs';
import { Gate, paper } from './gate.mjs';
import { Detail } from './detail.mjs';
import { Editor } from './edit.mjs';
import { Overview, Welcome, Check, Trash, useCheck } from './pages.mjs';
import { Prefs } from './prefs.mjs';
import { openGenerator } from './gen-sheet.mjs';
import { openImport, openExport } from './io-sheet.mjs';

const names = new Intl.Collator('zh-Hant-TW', { numeric: true, sensitivity: 'base' });
const ORDER = { name: (a, b) => names.compare(titleOf(a), titleOf(b)), used: (a, b) => ((a.usedAt || a.createdAt) < (b.usedAt || b.createdAt) ? 1 : -1), new: (a, b) => (a.createdAt < b.createdAt ? 1 : -1) };
const hay = new WeakMap(), textOf = (it) => { if (!hay.has(it)) hay.set(it, haystack(it)); return hay.get(it); };

export function ItemRow({ it, on, href }) {
  const field = mainField(it), sub = subOf(it), due = expiry(it, today()), warn = due && due.state !== 'fine';
  const copy = () => { copyOut(toCopy(field, it.f[field.k]), field.label, { secret: field.secret }); safe.used(it.id); };
  return html`<li class=${cx('vt-i', on && 'is-on')}><a href=${href || `#/vault/${it.id}`} aria-current=${on ? 'true' : undefined}><${Avatar} it=${it} /><span><b>${titleOf(it)}</b>${(warn || sub) && html`<small class=${warn ? 'is-due' : ''}>${warn ? due.text : sub}</small>`}</span></a>${field && html`<${IconBtn} n="copy" label=${`複製${titleOf(it)}的${field.label}`} onClick=${copy} />`}</li>`;
}
// 上下鍵在搜尋框和清單之間移動
const walk = (e) => { const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!step) return; const all = [...e.target.closest('.vt-side').querySelectorAll('input[type=search], .vt-i > a')], i = all.indexOf(document.activeElement); if (i < 0 || !all[i + step]) return; e.preventDefault(); all[i + step].focus(); };

function Banner() {
  const d = safe.draft.value, pane = usePane(), title = d && (d.form.title || titleOf(d.form));
  if (d && location.hash !== d.route) return html`<${Note} icon="pencil-line" action=${html`<${Btn} size="s" onClick=${() => pane.go(d.route)}>接著寫</${Btn}>`}>「${title}」還沒存。<button type="button" class="cz-link" onClick=${() => tried(() => safe.purge([d.id]))}>不要了</button></${Note}>`;
  if (safe.damaged.value) return html`<${Note} tone="bad" action=${html`<${Btn} size="s" onClick=${() => pane.go('#/vault/check')}>看看</${Btn}>`}>有 ${safe.damaged.value} 筆讀不出來</${Note}>`;
  if (!safe.facts.value.codeSeen) return html`<${Note} tone="warn" icon="key" action=${html`<${Btn} size="s" onClick=${() => pane.go('#/vault/settings')}>現在產生</${Btn}>`}>還沒有抄下復原碼</${Note}>`;
  return null;
}
function Side({ at, quiet }) {
  const pane = usePane(), narrow = pane.size === 'narrow', items = safe.live.value, sort = settings.get('vault.sort', 'name'), [q, setQ] = useState(''), [kind, setKind] = useState(''), box = useRef(), check = useCheck();
  const kinds = Object.keys(KINDS).filter((k) => items.some((it) => it.type === k)), words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const list = useMemo(() => items.filter((it) => (!kind || it.type === kind) && words.every((w) => textOf(it).includes(w))).sort(ORDER[sort] || ORDER.name), [items, q, kind, sort]);
  const favs = words.length ? [] : list.filter((it) => it.fav), rest = favs.length ? list.filter((it) => !it.fav) : list, [n, mark] = useMore(rest.length, 60);
  useEffect(() => { if (kind && !kinds.includes(kind)) setKind(''); }, [kinds.join()]); useHotkey('/', () => box.current?.focus());
  const rows = (l) => html`<ul class="vt-l">${l.map((it) => html`<${ItemRow} key=${it.id} it=${it} on=${at === it.id} />`)}</ul>`;
  const more = () => [{ label: '產生密碼', icon: 'dices', run: () => openGenerator() }, { label: '檢查密碼', icon: 'shield-check', hint: check.bad ? `${check.bad} 組要注意` : undefined, run: () => pane.go('#/vault/check') }, { label: '證件夾', icon: 'id-card', run: () => pane.go('#/idcards') }, '-',
    { label: '排列方式', icon: 'arrow-up-narrow-wide', sub: [['name', '照名稱'], ['used', '最近用過的在前'], ['new', '最近加入的在前']].map(([v, label]) => ({ label, checked: sort === v, run: () => settings.set('vault.sort', v) })) }, { label: '匯入', icon: 'download', run: () => openImport() }, { label: '匯出', icon: 'upload', run: openExport }, '-',
    { label: '最近刪除', icon: 'trash-2', hint: safe.bin.value.length || undefined, run: () => pane.go('#/vault/trash') }, { label: '密碼箱設定', icon: 'settings', run: () => pane.go('#/vault/settings') }];
  return html`<${Page} title="密碼箱" class=${cx('vt-side', !narrow && 'is-side')} more=${more} actions=${html`<${IconBtn} n="lock" label="上鎖" onClick=${() => safe.lock('', { tell: true })} /><${IconBtn} n="plus" label="新增" kind=${quiet ? 'plain' : 'primary'} onClick=${() => pane.go(`#/vault/new${kind ? '?type=' + kind : ''}`)} />`} tabs=${items.length > 0 && html`<${Search} value=${q} onInput=${setQ} inputRef=${box} onKeyDown=${walk} placeholder="找名稱、帳號、標籤" onEnter=${() => list[0] && pane.go('#/vault/' + list[0].id)} />`}>
    <div class="vt-sb" onKeyDown=${walk}><${Banner} />
      ${kinds.length > 1 && html`<div class="vt-kinds" role="group" aria-label="種類">${[['', '全部'], ...kinds.map((k) => [k, KINDS[k].short])].map(([k, label]) => html`<${Chip} key=${k} on=${kind === k} onClick=${() => setKind(k)}>${label}</${Chip}>`)}</div>`}
      ${narrow && !words.length && !kind && check.bad > 0 && html`<a class="vt-alert" href="#/vault/check"><${Icon} n="shield-alert" /><span>${check.bad} 組密碼要注意</span><${Icon} n="chevron-right" /></a>`}
      ${!items.length && (narrow ? html`<${Welcome} />` : html`<p class="vt-hint">還沒有東西</p>`)}
      ${items.length > 0 && !list.length && html`<${Empty} small icon="search" title=${`找不到「${q.trim()}」`} text="密碼本身不會被搜尋。" />`}
      ${favs.length > 0 && html`<h2 class="vt-lh">常用</h2>${rows(favs)}${rest.length > 0 && html`<h2 class="vt-lh">其他</h2>`}`}${rows(rest.slice(0, n))}${mark}</div></${Page}>`;
}

export default function Vault({ path, query }) {
  useEffect(() => { safe.boot().catch((e) => toast(e.message, { tone: 'bad' })); return safe.hold(); }, []);
  if (safe.state.value !== 'open' || paper.value) return html`<div class="vt"><${Gate} /></div>`;
  const [a = '', b = ''] = path, editing = a === 'new' || b === 'edit';
  const right = { new: () => html`<${Editor} key="new" type=${query.type} kind=${query.kind} />`, check: () => html`<${Check} />`, trash: () => html`<${Trash} />`, settings: () => html`<${Prefs} />`, '': () => html`<${Overview} />` }[a] || (() => (editing ? html`<${Editor} key=${a} id=${a} />` : html`<${Detail} key=${a} id=${a} />`));
  return html`<div class="vt vt-cover"><${Duo} id="vault" open=${!!a} width=${340} list=${html`<${Side} at=${a} quiet=${editing} />`} detail=${right()} /></div>`;
}
