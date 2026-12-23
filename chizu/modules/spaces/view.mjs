// 空間與情境。#/spaces　空間（換房間）與情境（換開關）；#/spaces/<id> 一個空間；#/spaces/context/<id> 一個情境
import { html, useEffect, useState } from '../../core/lib.mjs';
import { store, loaded } from '../../core/store.mjs';
import { titleOf, modules, isOn } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { settings } from '../../core/settings.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { allThemes, themeOf, isDark } from '../../core/theme.mjs';
import { Mini } from '../../core/ui/look.mjs';
import { Page, Seg, Icon, IconBtn, Btn, Skeleton, Field, Input, IconField, ColorDots, sheet, prompt, menu, toast, cx } from '../../core/ui.mjs';
import { spaces, nowId, newSpace, savedAt } from './space.mjs';
import { USUAL, NOTIFY } from './presets.mjs';
import { isShut } from './guard.mjs';
import { contexts, now, start, end, untilText, newContext, isAuto } from './context.mjs';
import { enter, keep, goBackTo } from './switcher.mjs';
import Room from './room.mjs';
import ContextPage from './context-page.mjs';

export default function Spaces({ path, query }) {
  const pane = usePane(), [a, b] = path;
  useEffect(() => { if (!query.open) return; (async () => { const { spaceFor } = await import('./find.mjs'), s = spaceFor(query.open); if (s) await enter(s.id, { to: query.open }); else pane.go(query.open, { replace: true }); })(); }, [query.open]);
  if (!loaded.value) return html`<${Page} title="空間與情境"><${Skeleton} lines=${5} /></${Page}>`;
  if (a === 'context' && b) return html`<${ContextPage} key=${b} id=${b} />`; if (a && a !== 'context') return html`<${Room} key=${a} id=${a} />`;
  const tab = a === 'context' ? 'context' : 'space', add = async () => { if (tab === 'context') { const t = await prompt({ title: '新的情境', placeholder: '例如：練團', ok: '新增' }); if (t) pane.go('#/spaces/context/' + newContext(t)); } else { const o = await openNew(); if (o) pane.go('#/spaces/' + o.id); } };
  return html`<${Page} class="sp" wide title="空間與情境" actions=${html`<${Btn} icon="plus" onClick=${add}>${tab === 'context' ? '新的情境' : '新的空間'}</${Btn}>`} tabs=${html`<${Seg} label="看哪一種" value=${tab} onChange=${(v) => pane.go(v === 'context' ? '#/spaces/context' : '#/spaces', { replace: true })} options=${[{ v: 'space', label: '空間' }, { v: 'context', label: '情境' }]} />`}>${tab === 'space' ? html`<${Rooms} pane=${pane} />` : html`<${Contexts} pane=${pane} />`}</${Page}>`;
}

// ---------- 空間：一排房間 ----------
const themeFor = (s, cur) => { const l = settings.get('space.last', {})[s.id || 'usual']?.look || s.saved?.look, id = s.id === cur ? settings.get('theme.id', 'origin') : l?.['theme.id'] || s.theme || 'origin'; return allThemes().find((t) => t.id === id) || themeOf(id); };
const sayLeft = (s) => { const l = settings.get('space.last', {})[s.id || 'usual']; return l ? `${l.tabs?.length > 1 ? `${l.tabs.length} 個分頁・` : ''}${fmtAgo(l.at)}離開` : s.desc || '還沒進去過'; };
function Rooms({ pane }) {
  store.all('space'); const cur = nowId(), list = [USUAL, ...spaces()];
  const more = (s) => (e) => menu(e.currentTarget, [(s.id || null) === cur && { label: '把現在的樣子存起來', icon: 'bookmark-plus', run: () => keep(s.id) }, (s.id || null) === cur && (savedAt(s.id) || s.first) && { label: '還原上次存的樣子', icon: 'history', run: () => goBackTo(s.id) }, s.id && { label: '設定這個空間', icon: 'sliders-horizontal', run: () => pane.go('#/spaces/' + s.id) }].filter(Boolean), { title: s.title });
  return html`<div class="sp-rooms">${list.map((s) => { const on = (s.id || null) === cur, t = themeFor(s, cur); return html`<div key=${s.id || 'usual'} class=${cx('sp-room', on && 'is-on')}><button type="button" aria-pressed=${on} onClick=${() => (on ? pane.go('#/today') : enter(s.id))}><${Mini} id=${t?.id || 'origin'} t=${t} mode=${isDark.value ? 'dark' : 'light'} /><span class="sp-room-t"><${Icon} n=${s.icon} /><b>${s.title}</b>${isShut(s) && html`<${Icon} n="lock-keyhole" title="上鎖" />`}</span><small>${on ? '現在在這裡' : sayLeft(s)}</small></button>${(s.id || on) && html`<${IconBtn} n="ellipsis" size="s" label=${`「${s.title}」的更多選項`} onClick=${more(s)} />`}</div>`; })}</div>`;
}
const openNew = () => sheet(({ close }) => html`<${NewRoom} close=${close} />`, { title: '新的空間', size: 's', center: true }).done;
function NewRoom({ close }) {
  const [title, setTitle] = useState(''), [icon, setIcon] = useState('door-open'), [color, setColor] = useState('#FFD66B'), save = () => { if (title.trim()) close(newSpace({ title, icon, color })); };
  return html`<div class="sp-form"><${Field} label="名稱"><${Input} auto value=${title} maxlength=${20} placeholder="例如：攝影" aria-label="名稱" onInput=${setTitle} onEnter=${save} /></${Field}><${Field} label="圖示和顏色"><span class="sp-face"><${IconField} value=${icon} color=${color} onChange=${(v) => setIcon(v || 'door-open')} /><${ColorDots} value=${color} onChange=${setColor} /></span></${Field}><p class="cz-dim">會從現在的樣子開始，進去以後再慢慢改。</p><${Btn} kind="primary" size="l" block disabled=${!title.trim()} onClick=${save}>新增</${Btn}></div>`;
}

// ---------- 情境：一組開關 ----------
const toolNames = (c) => (c.tools || []).filter((id) => modules.has(id) && isOn(id)).map((id) => modules.get(id).name).join('、');
export const saySettings = (c) => [`通知${NOTIFY.find((x) => x.v === c.notify)?.label || '不變'}`, c.mode === 'dark' ? '夜晚' : c.mode === 'light' ? '白天' : '', c.noise ? '放聲音' : '', c.offline ? '準備離線' : '', toolNames(c)].filter(Boolean).join('・');
function Contexts({ pane }) {
  const n = now(), begin = async (c) => { try { await start(c.id, { checked: true }); toast(`「${c.title}」開始`, { icon: c.icon, action: { label: '結束', run: () => end() } }); if (c.offline) import('./context-page.mjs').then((m) => m.checkOffline()); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  return html`<div class="sp-ctx">${contexts().map((c) => { const on = n?.id === c.id, auto = isAuto(c); return html`<div key=${c.id} class=${cx(on && 'is-on')}><button type="button" onClick=${() => pane.go('#/spaces/context/' + c.id)} aria-label=${`調整「${c.title}」`}><${Icon} n=${c.icon} /><span><b>${titleOf(c)}</b><small>${on ? ['進行中', untilText(n)].filter(Boolean).join('・') : `${auto ? '自動・' : ''}${saySettings(c)}`}</small></span></button><${Btn} size="s" onClick=${() => (on ? end() : begin(c))}>${on ? '結束' : '開始'}</${Btn}></div>`; })}</div>`;
}

