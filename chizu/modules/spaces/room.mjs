// 一個空間：記住了什麼、新的東西放哪裡、專用快捷鍵、上鎖、裡面有什麼。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf, iconOf, routeOf, kindInfo, modules, commandList } from '../../core/registry.mjs';
import { usePane, parseHash } from '../../core/router.mjs';
import { themeOf, isDark } from '../../core/theme.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { has } from '../../core/find.mjs';
import { Mini } from '../../core/ui/look.mjs';
import { personaOf } from '../../ai/personas.mjs';
import { Page, Btn, IconBtn, Icon, EditText, Field, Select, Toggle, IconField, ColorDots, Kbd, Empty, Input, confirm, pickObject, sheet, toast, showKey, isPhone } from '../../core/ui.mjs';
import { comboOf, judge } from '../settings/keymap.mjs';
import { layouts } from '../today/board.mjs';
import { folders, folderPath } from '../notes/data.mjs';
import { spaceOf, setSpace, dropSpace, nowId, savedAt, things, bring, switchTo } from './space.mjs';
import { isShut } from './guard.mjs';
import { askCode, lockSpace, unlockForGood } from './unlock.mjs';
import { enter, keep, goBackTo } from './switcher.mjs';

export default function Room({ id }) {
  const pane = usePane(), s = spaceOf(id), on = nowId() === id, narrow = pane.size === 'narrow';
  if (!s) return html`<${Page} title="空間" back=${pane.back}><${Empty} icon="door-open" title="找不到這個空間" text="它可能已經刪掉了。" action=${html`<${Btn} onClick=${() => pane.go('#/spaces')}>看全部空間</${Btn}>`} /></${Page}>`;
  if (isShut(s)) return html`<${Page} title=${s.title} back=${pane.back}><${Empty} icon="lock-keyhole" title="這個空間鎖著" action=${html`<${Btn} kind="primary" onClick=${() => askCode(s)}>打開</${Btn}>`} /></${Page}>`;
  const set = (p, label) => setSpace(id, p, label), home = s.home || {}, drop = async () => { if (!(await confirm({ title: `刪除「${s.title}」？`, text: '裡面的筆記、待辦和檔案都會留著，只是不再分到這裡。', ok: '刪除', danger: true }))) return; await dropSpace(id); toast(`刪除「${s.title}」了`, { undo: true, icon: 'trash-2' }); pane.go('#/spaces', { replace: true }); };
  const more = [on && (savedAt(id) || s.first) && { label: '還原上次存的樣子', icon: 'history', run: () => goBackTo(id) }, s.first ? { label: s.off ? '放回空間清單' : '從空間清單收起來', icon: s.off ? 'eye' : 'eye-off', run: async () => { if (on && !s.off) await switchTo(null, { say: false }); set({ off: !s.off }, '收起空間'); toast(s.off ? '放回來了' : '收起來了', { undo: true }); } } : { label: '刪除這個空間', icon: 'trash-2', danger: true, run: drop }].filter(Boolean);
  const size = narrow && { size: 'l', block: true }, main = on ? html`<${Btn} icon="bookmark-plus" ...${size} onClick=${() => keep(id)}>存下現在的樣子</${Btn}>` : html`<${Btn} kind="primary" icon="door-open" ...${size} onClick=${() => enter(id)}>進去</${Btn}>`;
  return html`<${Page} class="sp is-room" back=${pane.back} more=${more} title=${html`<h1><${EditText} value=${s.title} onSave=${(title) => title && set({ title }, '改空間名稱')} /></h1>`} actions=${!narrow && main} foot=${narrow && main}>
    <${Kept} s=${s} on=${on} /><section><h2>新的東西放哪裡</h2><${Field} row label="新筆記"><${Select} label="新筆記放在" value=${home.folderId || ''} options=${[{ v: '', label: '不特別放' }, ...folders().map((f) => ({ v: f.id, label: folderPath(f.id) || titleOf(f) }))]} onChange=${(v) => set({ home: { ...home, folderId: v || null } }, '改預設位置')} /></${Field}><${Field} row label="新待辦"><${Select} label="新待辦放在" value=${home.projectId || ''} options=${[{ v: '', label: '不特別放' }, ...store.all('project', { archived: false }).map((p) => ({ v: p.id, label: titleOf(p) }))]} onChange=${(v) => set({ home: { ...home, projectId: v || null } }, '改預設位置')} /></${Field}>
      </section>
    <section><h2>圖示和顏色</h2><span class="sp-face"><${IconField} value=${s.icon} color=${s.color} onChange=${(icon) => set({ icon: icon || 'door-open' }, '改圖示')} /><${ColorDots} value=${s.color} onChange=${(color) => set({ color }, '改顏色')} /></span></section>
    ${!isPhone.value && html`<${Keys} s=${s} set=${set} />`}
    <section><h2>上鎖</h2><${Field} row label="離開就鎖上" hint="鎖著時，裡面的東西不出現在清單、搜尋和今日"><${Toggle} on=${!!s.lock} label="離開就鎖上" onChange=${(v) => (v ? lockSpace(s) : unlockForGood(s))} /></${Field}>${s.lock && html`<${Field} row label="離開畫面多久也鎖上"><${Select} label="離開畫面多久也鎖上" value=${settings.get('space.lockAfter', 5)} options=${[{ v: 0, label: '馬上' }, { v: 1, label: '1 分鐘' }, { v: 5, label: '5 分鐘' }, { v: 15, label: '15 分鐘' }, { v: -1, label: '不用' }]} onChange=${(v) => settings.set('space.lockAfter', v)} /></${Field}>`}</section>
    <${Inside} s=${s} /></${Page}>`;
}
const nameOfHash = (h) => { const r = parseHash(h), o = r.path.map((x) => store.peek(x)).find(Boolean); return o ? titleOf(o) : modules.get(r.id)?.name || ''; };
/** 記住的樣子：不在這裡改，進去怎麼排就怎麼記 */
function Kept({ s, on }) {
  const l = on ? null : settings.get('space.last', {})[s.id] || s.saved, theme = themeOf((on ? settings.get('theme.id') : l?.look?.['theme.id']) || s.theme || 'origin'), today = layouts().find((x) => x.id === ((on ? settings.get('today.layout') : l?.today?.['today.layout']) || s.today)), names = [...new Set((l?.tabs || (s.first && !on ? [{ hash: s.first }] : [])).map((t) => nameOfHash(t.hash)).filter(Boolean))];
  const helper = personaOf((on ? settings.get('ai.persona') : l?.persona) || s.persona || 'chizu').title, facts = [['配色', theme?.name], today && ['今日頁', today.name], ['助手', helper], names.length > 0 && ['打開著', names.slice(0, 3).join('、') + (names.length > 3 ? `等 ${names.length} 頁` : '')], savedAt(s.id) && ['上次存下', fmtAgo(savedAt(s.id))]].filter(Boolean);
  return html`<section class="sp-kept"><${Mini} id=${theme?.id || 'origin'} t=${theme} mode=${isDark.value ? 'dark' : 'light'} /><div><dl>${facts.map(([k, v]) => html`<div key=${k}><dt>${k}</dt><dd>${v}</dd></div>`)}</dl><p class="cz-dim">${on ? '側欄、配色、分頁怎麼排，離開時都會記住。' : '進去以後怎麼排，離開時都會記住。'}</p></div></section>`;
}
// ---------- 專用快捷鍵 ----------
function Keys({ s, set }) {
  const keys = s.keys || {}, by = new Map(commandList().map((c) => [c.id, c])), rows = Object.entries(keys).filter(([id]) => by.has(id)), save = (n) => { set({ keys: n }, '改專用快捷鍵'); if (nowId() === s.id) settings.set('space.keys', Object.keys(n).length ? n : undefined); };
  const add = async () => { const r = await sheet(({ close }) => html`<${AddKey} close=${close} />`, { title: '這個空間專用的快捷鍵', size: 's', center: true }).done; if (r) save({ ...keys, [r.id]: r.combo }); };
  return html`<section><h2>專用快捷鍵</h2>${rows.map(([id, combo]) => html`<div key=${id} class="sp-key"><${Icon} n=${by.get(id).icon || 'terminal'} /><span>${by.get(id).title}</span><${Kbd}>${showKey(combo)}</${Kbd}><${IconBtn} n="x" size="s" label=${`拿掉「${by.get(id).title}」的快捷鍵`} onClick=${() => save(Object.fromEntries(Object.entries(keys).filter(([k]) => k !== id)))} /></div>`)}<button type="button" class="sp-add" onClick=${add}><${Icon} n="plus" />加一個，只在這個空間有用</button></section>`;
}
function AddKey({ close }) {
  const [q, setQ] = useState(''), [c, setC] = useState(null), [combo, setCombo] = useState(''), verdict = combo && judge(combo, c?.id), ok = combo && (verdict.level !== 'bad' || verdict.other);
  useEffect(() => { if (!c) return; const on = (e) => { const k = comboOf(e); if (!k || k === 'enter' || k === 'esc' || k === 'tab') return; e.preventDefault(); e.stopPropagation(); setCombo(k); }; addEventListener('keydown', on, true); return () => removeEventListener('keydown', on, true); }, [c]);
  if (c) return html`<div class="sp-form"><p>按下想用的按鍵</p><div class="sp-press"><${Kbd}>${combo ? showKey(combo) : '…'}</${Kbd}><span>${c.title}</span></div>${verdict && html`<p class="cz-dim">${verdict.other ? `平常是「${verdict.other.title}」，在這個空間會改成這一個。` : verdict.text}</p>`}<${Btn} kind="primary" size="l" block disabled=${!ok} onClick=${() => close({ id: c.id, combo })}>就用這個</${Btn}></div>`;
  return html`<div class="sp-form"><${Input} auto value=${q} icon="search" placeholder="要做什麼？例如：新增待辦" aria-label="找指令" onInput=${setQ} /><div class="sp-list">${commandList().filter((x) => has([x.title, x.keywords], q)).slice(0, 30).map((x) => html`<button type="button" key=${x.id} onClick=${() => setC(x)}><${Icon} n=${x.icon || 'terminal'} /><span>${x.title}</span></button>`)}</div></div>`;
}
function Inside({ s }) {
  const [max, setMax] = useState(20), all = things(s), list = all.slice(0, max), pane = usePane(), add = async (e) => { const o = await pickObject(e.currentTarget, { not: all.map((x) => x.id), title: `放進「${s.title}」` }); if (o) { bring(o.id, s.id); toast(`「${titleOf(o)}」放進來了`, { undo: true }); } };
  const out = (o) => { const t = titleOf(o); bring(o.id, null); toast(`「${t}」拿出來了`, { undo: true }); };
  return html`<section><header><h2>裡面的東西</h2><${Btn} size="s" icon="plus" onClick=${add}>放東西進來</${Btn}></header>${list.length ? list.map((o) => html`<div key=${o.id} class="sp-in"><a class="sp-o" href=${routeOf(o)} onClick=${(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); const to = routeOf(o); if (to) pane.go(to); }}><${Icon} n=${iconOf(o)} /><span>${titleOf(o)}</span><small>${kindInfo(o.kind).name}</small></a>${o.spaceId === s.id && html`<${IconBtn} n="x" label=${`把「${titleOf(o)}」拿出這個空間`} onClick=${() => out(o)} />`}</div>`) : html`<p class="cz-dim">在這個空間裡新增的東西會出現在這裡。</p>`}${all.length > max && html`<${Btn} size="s" kind="plain" onClick=${() => setMax(max + 60)}>還有 ${all.length - max} 件</${Btn}>`}</section>`;
}
