// 應用中心：四個分類、三種排列（圖示、清單、卡片）。長按或右鍵有全部動作，拖曳可以換位置、疊在一起變成資料夾。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { modules, setOn, isOn, regSig } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Search, Icon, IconBtn, Btn, Seg, Input, Empty, menu, dialog, prompt, confirm, toast, cx, usePress } from '../../core/ui.mjs';
import { entry, entries, hitEntry } from '../../core/entries.mjs';
import { itemMenu } from '../../shell/nav-edit.mjs';
import { booting } from '../../shell/state.mjs';
import { LIST } from '../index.mjs';
import { openPalette } from '../../shell/palette.mjs';
import { recents, isSimple, simple } from './module.mjs';
import * as T from './tree.mjs';
import { useTiles } from './drag.mjs';
import { Manage } from './manage.mjs';

const tint = (e) => (e.tint ? { '--mts': `var(--${e.tint}-soft)`, '--mti': `var(--${e.tint}-ink)` } : undefined);
const undone = (text, undo) => toast(text, { action: { label: '復原', run: undo } });
const askName = async (title, value = '', placeholder = '例如：學校') => { const v = await prompt({ title, value, placeholder, ok: '好' }); return v?.trim() || null; };

// 資料夾、分類、收起來：接在共用選單後面
function moreFor(e, top) {
  const m = modules.get(e.module), fold = T.inFolder(e.id), l = T.folders(), secs = T.appTree(), at = T.secOf(e.id);
  return ['-', { label: '放進資料夾', icon: 'folder-plus', sub: [...l.map((f) => ({ label: f.name, icon: 'folder', checked: f.apps.some((a) => a.id === e.id), run: () => T.stackApp(e.id, f.id) })), { label: '新資料夾', icon: 'plus', run: async () => { const n = await askName('新資料夾'); if (n) T.newFolder(n, [e.id], at); } }] },
    fold && { label: '移出資料夾', icon: 'folder-output', run: () => T.takeOut(e.id) }, { label: '移到分類', icon: 'folder-input', sub: secs.map((s) => ({ label: s.name, checked: s.id === at, run: () => T.moveApp(e.id, s.id) })) },
    top && !fold && { label: '往前移', icon: 'arrow-left', run: () => T.nudgeApp(e.id, -1) }, top && !fold && { label: '往後移', icon: 'arrow-right', run: () => T.nudgeApp(e.id, 1) },
    m && !m.required && { label: '收起這個功能', icon: 'eye-slash', run: () => { setOn(m.id, false); undone(`已收起「${m.name}」，資料還在`, () => setOn(m.id, true)); } }].filter(Boolean);
}
const folderMenu = (at, f) => menu(at, [{ label: '重新命名', icon: 'pencil', run: async () => { const n = await askName('資料夾名稱', f.name); if (n) T.nameFolder(f.id, n); } }, { label: '往前移', icon: 'arrow-left', run: () => T.nudgeApp(f.id, -1) }, { label: '往後移', icon: 'arrow-right', run: () => T.nudgeApp(f.id, 1) }, { label: '移到分類', icon: 'folder-input', sub: T.appTree().map((s) => ({ label: s.name, checked: s.id === T.secOf(f.id), run: () => T.moveApp(f.id, s.id) })) }, '-', { label: '拆開資料夾', icon: 'folder-open', run: () => undone('資料夾已拆開', T.openUp(f.id)) }], { title: f.name });
const secMenu = (at, s, i, n) => menu(at, [{ label: '重新命名', icon: 'pencil', run: async () => { const v = await askName('分類名稱', s.name); if (v) T.nameSec(s.id, v); } }, { label: '往上移', icon: 'arrow-up', disabled: !i, run: () => T.moveSec(s.id, -1) }, { label: '往下移', icon: 'arrow-down', disabled: i === n - 1, run: () => T.moveSec(s.id, 1) }, '-', { label: '移除分類', icon: 'trash', danger: true, disabled: n < 2, run: () => undone(`「${s.name}」已移除，功能併到上一類`, T.dropSec(s.id)) }], { title: s.name });

function Tile({ e, view, top, tip, close }) {
  const pane = usePane(), press = usePress((at) => { tip?.(null); itemMenu(at, e, { extra: moreFor(e, top) }); });
  return html`<a class="ap-t" href=${e.href} data-app=${top ? e.id : undefined} style=${tint(e)} ...${press} onPointerEnter=${(ev) => { if (ev.pointerType === 'mouse' && view === 'icon') tip?.(ev.currentTarget, e); }} onPointerLeave=${() => tip?.(null)} onClick=${(ev) => { if (ev.metaKey || ev.ctrlKey) return; press.onClick(ev); if (ev.defaultPrevented) return; ev.preventDefault(); tip?.(null); close?.(); pane.go(e.href); }}><i class="ap-i"><${Icon} n=${e.icon} /></i><b>${view === 'icon' ? e.short : e.name}</b>${view !== 'icon' && e.desc && html`<span>${e.desc}</span>`}</a>`;
}
function Folder({ f, view }) {
  const press = usePress((at) => folderMenu(at, f)), open = () => dialog(({ close }) => html`<${Inside} id=${f.id} close=${close} />`, { bare: true, size: 'm', title: f.name, cls: 'ap-fold' });
  return html`<button type="button" class="ap-t is-f" data-app=${f.id} data-folder ...${press} onClick=${(ev) => { press.onClick(ev); if (!ev.defaultPrevented) open(); }}><i class="ap-i">${f.apps.slice(0, 4).map((e) => html`<span key=${e.id} style=${tint(e)}><${Icon} n=${e.icon} /></span>`)}</i><b>${f.name}</b>${view !== 'icon' && html`<span>${f.apps.map((e) => e.short).join('、')}</span>`}</button>`;
}
function Inside({ id, close }) {
  const f = T.folders().find((x) => x.id === id); useEffect(() => { if (!f) close(); }, [!f]); if (!f) return null;
  return html`<div class="ap-in"><${Input} class="ap-in-n" value=${f.name} label="資料夾名稱" aria-label="資料夾名稱" maxlength="12" onInput=${(v) => { const n = typeof v === 'string' ? v : v.target.value; if (n.trim()) T.nameFolder(id, n); }} /><div class="ap-g is-icon">${f.apps.map((e) => html`<${Tile} key=${e.id} e=${e} view="icon" close=${close} />`)}</div></div>`;
}
// 滑鼠停一下才出現說明；觸控在長按選單裡看
function useTip() {
  const [t, set] = useState(null), k = useRef(0);
  useEffect(() => () => clearTimeout(k.current), []);
  return [t && html`<span class="ap-tip" role="tooltip" style=${{ left: t.x + 'px', top: t.y + 'px' }}>${t.text}</span>`, (el, e) => { clearTimeout(k.current); if (!el || !e.desc) { set(null); return; } k.current = setTimeout(() => { if (!el.isConnected) return; const r = el.getBoundingClientRect(); set({ x: Math.max(90, Math.min(innerWidth - 90, r.left + r.width / 2)), y: r.bottom + 4, text: e.desc }); }, 420); }];
}
const ViewSeg = () => html`<${Seg} class="ap-v" size="s" label="排列方式" value=${T.viewNow()} onChange=${T.setView} options=${T.VIEWS.map((v) => ({ v: v.v, icon: v.icon, title: v.label }))} />`;
const more = (pane) => [{ label: '新增分類', icon: 'plus', run: async () => { const n = await askName('新增分類'); if (n) T.addSec(n); } }, { label: '開關功能', icon: 'toggle-right', run: () => pane.go('#/apps/manage') },
  { label: isSimple() ? '離開精簡模式' : '精簡模式', icon: 'minus-circle', run: () => { const was = isSimple(); simple(!was); undone(was ? '已回到原本的樣子' : '只留下每天會用的功能', () => simple(was)); } },
  T.isMoved() && '-', T.isMoved() && { label: '恢復預設排列', icon: 'arrow-counter-clockwise', run: async () => { if (await confirm({ title: '恢復預設排列？', text: '分類、資料夾和自訂圖示會清掉，資料不受影響。', ok: '恢復' })) undone('已恢復預設', T.resetApps()); } }].filter(Boolean);

export default function Apps({ path }) { return path[0] === 'manage' ? html`<${Manage} />` : html`<${Center} />`; }
function Center() {
  regSig.value; const pane = usePane(), [q, setQ] = useState(''), k = q.trim().toLowerCase(), view = T.viewNow(), box = useRef(), [tipBox, tip] = useTip();
  // 尚在下載的入口沿用原位置，避免指尖下的備忘錄突然換成錢包。
  const waiting = booting.value;
  const pending = id => !modules.has(id) && LIST.includes(id);
  const tree = T.appTree(waiting ? pending : null), rec = recents().map(entry).filter(Boolean).slice(0, pane.size === 'narrow' ? 4 : 8), found = k ? entries().filter((e) => hitEntry(e, k)) : [], off = k ? [...modules.values()].filter((m) => !m.hidden && !isOn(m.id) && (m.name + m.desc + (m.keywords || '')).toLowerCase().includes(k)) : [];
  useTiles(box, { off: !!k, onMove: (id, sec, before) => T.moveApp(id, sec, before), onInto: (id, on) => { const { id: f, undo } = T.stackApp(id, on); if (f) undone(`放進「${T.folders().find((x) => x.id === f)?.name || '資料夾'}」`, undo); } });
  const tiles = (l, top) => l.map((e) => (e.pending
    ? html`<span class="ap-t ap-wait" key=${e.id} aria-hidden="true"><i class="ap-i"/><span/></span>`
    : e.folder ? html`<${Folder} key=${e.id} f=${e} view=${view} />` : html`<${Tile} key=${e.id} e=${e} view=${view} top=${top} tip=${tip} />`));
  return html`<${Page} title="應用中心" wide actions=${html`<${ViewSeg} />`} more=${() => more(pane)}><div class=${cx('ap', 'v-' + view)} ref=${box}>
    <${Search} value=${q} onInput=${v => { tip(null); setQ(v); }} placeholder="搜尋應用與功能" onEnter=${() => { if (found[0]) pane.go(found[0].href); else if (k) openPalette(q); }} />
    ${k ? html`${found.length > 0 && html`<section class="ap-s"><div class=${'ap-g is-' + view}>${tiles(found)}</div></section>`}
      ${off.length > 0 && html`<${Empty} small icon="eye-slash" title=${`${off.map((m) => m.name).join('、')}收起來了`} action=${html`<${Btn} onClick=${() => off.forEach((m) => setOn(m.id, true))}>打開</${Btn}>`} />`}
      ${!found.length && !off.length && html`<${Empty} small icon="search" title=${`沒有「${q}」這個功能`} />`}<button type="button" class="ap-all" onClick=${() => openPalette(q)}><${Icon} n="search" />在全部內容裡找「${q}」<${Icon} n="caret-right" /></button>`
    : html`${rec.length > 2 && html`<section class="ap-s is-rec"><h2>最近使用</h2><div class="ap-g is-icon">${rec.map((e) => html`<${Tile} key=${e.id} e=${e} view="icon" tip=${tip} />`)}</div></section>`}
      <div class="ap-ss" aria-busy=${String(waiting)}>${tree.map((s, i) => html`<section class="ap-s" key=${s.id}><h2>${s.name}<${IconBtn} n="dots-three" size="s" label=${`「${s.name}」的選項`} onClick=${(e) => secMenu(e.currentTarget, s, i, tree.length)} /></h2><div class=${'ap-g is-' + view} data-sec=${s.id} data-axis=${view === 'icon' || view === 'card' ? 'grid' : 'y'}>${tiles(s.items, true)}${!s.items.length && html`<p class="ap-none">把功能拖進來</p>`}</div></section>`)}</div>`}
    ${tipBox}</div></${Page}>`;
}
