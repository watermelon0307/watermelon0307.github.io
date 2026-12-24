// 把應用跑起來的外殼：主題、導覽、頁、對話框。尺寸看自己有多寬，不看螢幕，所以放在預覽框裡也對。
//   only：只放一部分，給筆記用。'page' 是 page 那一頁（沒有導覽和標題），元件的編號就只有那個元件、跟著內容高
//   <AppRunner app={物件、id 或規格} page params onNavigate />　memory 用假資料　design 編輯中（不觸發事件）　size、mode 指定尺寸與日夜　bar { left, right } 放在標題列兩邊
import { html, useEffect, useLayoutEffect, useMemo, useRef, useState } from '../core/lib.mjs';
import { store } from '../core/store.mjs';
import { themeNow, isDark } from '../core/theme.mjs';
import { Icon, IconBtn, Btn, Empty, Guard, menu, cx, useSize, loadCSS } from '../core/ui.mjs';
import { normalizeApp } from './normalize.mjs';
import { findNode } from './spec.mjs';
import { specOf } from './install.mjs';
import { Runtime } from './runtime.mjs';
import { browserUI } from './ui.mjs';
import { themeAttrs } from './theme.mjs';
import { Nodes } from './node.mjs';
import './kit/index.mjs';
import { AppChat } from './kit/ai.mjs';

loadCSS(new URL('./runner.css', import.meta.url).href); loadCSS(new URL('./kit.css', import.meta.url).href); loadCSS(new URL('./kit-data.css', import.meta.url).href); loadCSS(new URL('./kit-more.css', import.meta.url).href);
const sizeOf = (w) => (w < 600 ? 'narrow' : w < 960 ? 'mid' : 'wide');
const plainSpec = (app) => { try { return normalizeApp(app).spec; } catch { return null; } };

export function AppRunner({ app, page, params, onNavigate, memory, design, rows, size: given, mode, lang, offline, slow, bar, apiRef, screen, class: c, still, hint, only }) {
  const obj = typeof app === 'string' ? store.get(app) : app?.kind === 'app' ? store.get(app.id) || app : null, loose = useMemo(() => (obj || typeof app === 'string' ? null : plainSpec(app)), [obj ? null : app]), spec = obj ? specOf(obj) : loose, root = useRef(), dim = useSize(root), size = given || sizeOf(dim?.w || 390);
  const rt = useMemo(() => (spec ? new Runtime({ spec, app: obj, memory: memory || !obj, rows, ui: browserUI({ root }) }) : null), [obj?.id, !!spec, !!memory, rows]);
  if (rt) { rt.app = obj || rt.app; rt.onNavigate = onNavigate || null; } if (apiRef) apiRef.current = rt;
  useLayoutEffect(() => { rt?.update(spec); }, [rt, spec]); useLayoutEffect(() => { if (rt) rt.size.value = size; }, [rt, size]); useLayoutEffect(() => { if (rt) rt.said.clear(); }, [rt, spec]);
  useEffect(() => { if (!rt || design) return; rt.start(); return () => rt.stop(); }, [rt, design]); useLayoutEffect(() => { if (rt && page) rt.show(page, params || {}, { replace: true }); }, [rt, page, JSON.stringify(params || {})]);
  useEffect(() => { if (!rt) return; const set = () => { rt.offline.value = !!offline || navigator.onLine === false; }; set(); addEventListener('online', set); addEventListener('offline', set); return () => { removeEventListener('online', set); removeEventListener('offline', set); }; }, [rt, offline]);
  useEffect(() => { if (!rt) return; const http = rt.ui.http, ai = rt.ui.ai, wait = () => new Promise((r) => setTimeout(r, 2500)); if (!slow) return; rt.ui.http = async (o) => { await wait(); return http(o); }; rt.ui.ai = async (o) => { await wait(); return ai(o); }; rt.slow = true; return () => { rt.ui.http = http; rt.ui.ai = ai; rt.slow = false; }; }, [rt, slow]);
  // 編輯對話框時，把它打開來看
  useLayoutEffect(() => { if (!rt || !design || !screen) return; const isDialog = rt.sig.peek().dialogs.some((d) => d.id === screen); rt.dialogs.value = isDialog ? [{ key: 'edit-' + screen, id: screen, params: {} }] : []; if (!isDialog) rt.show(screen, {}, { replace: true }); }, [rt, design, screen, spec]);
  const theme = themeAttrs(spec?.theme, { outer: themeNow.value, dark: isDark.value, force: mode });
  const [asking, setAsking] = useState(false), [hello, setHello] = useState(false);
  useEffect(() => { if (!spec?.splash?.on || design || still || only) return; setHello(true); const t = setTimeout(() => setHello(false), 900); return () => clearTimeout(t); }, [rt, design, !!spec?.splash?.on]);
  useKeys(rt, spec, root, design);
  if (!rt) return html`<div class=${cx('gn', c)} ref=${root}><${Empty} icon="app-window" title="打不開這個應用" text="它可能被刪掉了，或是內容不完整。" /></div>`;
  const now = rt.page.value, def = spec.pages.find((x) => x.id === now.id) || spec.pages[0], items = navItems(spec), nav = items.length > 1 && !only ? spec.nav?.type || 'bottom' : 'none', side = (nav === 'side' && size !== 'narrow') || (nav === 'bottom' && size !== 'narrow'), low = nav === 'bottom' && size === 'narrow', isRoot = only ? def.id === (page || rt.first) : items.some((x) => x.page === def.id) || def.id === rt.first, one = only && only !== 'page' && isRoot ? findNode(spec, only)?.node : null;
  const go = (id) => rt.go(id, {}, { replace: true }); rt.assist = () => setAsking(true);
  return html`<div class=${cx('gn', 's-' + size, 'nav-' + nav, side && 'has-side', low && 'has-low', design && 'is-design', still && 'is-still', only && only !== 'page' && 'is-part', only && rt.dialogs.value.length > 0 && 'has-dlg', spec.theme?.dense && 'is-dense', c)} ref=${root} ...${theme.attrs} style=${theme.style} lang=${lang}>
    ${side && html`<nav class=${cx('gn-side', size === 'mid' && 'is-slim')} aria-label="頁面"><div class="gn-brand"><span class=${'t-' + (spec.color || 'cheese')}><${Icon} n=${spec.icon || 'app-window'} /></span><b>${spec.name}</b></div>${items.map((x) => html`<${NavItem} key=${x.page} x=${x} on=${x.page === def.id} go=${go} />`)}</nav>`}
    <div class="gn-main">${only && isRoot ? null : html`<${Head} rt=${rt} def=${def} now=${now} isRoot=${isRoot} nav=${nav} size=${size} items=${items} bar=${bar} spec=${spec} go=${go} design=${design} />`}
      ${rt.offline.value && html`<p class="gn-net" role="status"><${Icon} n="wifi-off" />沒有網路。資料照樣可以看和改，要連網的先等等。</p>`}
      <div class="gn-body" key=${'b' + now.key + def.id}><${Guard} name=${def.title}><${PageView} rt=${rt} def=${one ? { ...def, children: [one] } : def} now=${now} design=${design} isRoot=${isRoot} bar=${bar} low=${low} hint=${hint} /></${Guard}></div>
      ${low && html`<nav class="gn-low" aria-label="頁面">${items.slice(0, items.length > 5 ? 4 : 5).map((x) => html`<${NavItem} key=${x.page} x=${x} on=${x.page === def.id} go=${go} />`)}${items.length > 5 && html`<button type="button" class="gn-ni" onClick=${(e) => menu(e.currentTarget, items.slice(4).map((x) => ({ label: x.label, icon: x.icon, run: () => go(x.page), checked: x.page === def.id })), { title: '更多' })}><${Icon} n="ellipsis" /><span>更多</span></button>`}</nav>`}
    </div>
    ${rt.dialogs.value.map((d) => html`<${Dialog} key=${d.key} rt=${rt} d=${d} spec=${spec} design=${design} hint=${hint} top=${d === rt.dialogs.value.at(-1)} />`)}${asking && spec.assistant && html`<${Helper} rt=${rt} a=${spec.assistant} onClose=${() => setAsking(false)} />`}${hello && html`<div class="gn-hello" aria-hidden="true"><span class=${'t-' + (spec.color || 'cheese')}><${Icon} n=${spec.icon || 'app-window'} size=${34} /></span><b>${spec.name}</b>${spec.splash.text && html`<p>${spec.splash.text}</p>`}</div>`}</div>`;
}
// 共用動作的快捷鍵：正在打字、或焦點在別的地方時不搶
function useKeys(rt, spec, root, design) {
  useEffect(() => {
    const keys = (spec?.actions || []).filter((a) => a.key); if (!rt || design || !keys.length) return; const press = (e) => { const t = e.target, mod = e.ctrlKey || e.metaKey, typing = t.closest?.('input,textarea,select,[contenteditable=true]'); if (e.isComposing || e.repeat || e.altKey || (t !== document.body && !root.current?.contains(t)) || (typing && !mod)) return; const now = (mod ? 'ctrl+' : '') + e.key.toLowerCase(), hit = keys.find((a) => a.key.replace(/\s/g, '').replace(/^(cmd|mod|meta|⌘)\+/, 'ctrl+') === now); if (!hit) return; e.preventDefault(); e.stopPropagation(); rt.play([{ do: 'run', action: hit.id }], { rt, screen: rt.page.value.id, params: rt.page.value.params || {} }, `快捷鍵 ${hit.key}`); };
    addEventListener('keydown', press, true); return () => removeEventListener('keydown', press, true);
  }, [rt, spec, design]);
}
function navItems(spec) { const l = spec.nav?.items?.length ? spec.nav.items : spec.pages.filter((p) => p.nav !== false && !p.of).map((p) => ({ page: p.id })); return l.map((x) => { const p = spec.pages.find((y) => y.id === x.page); return p && { page: p.id, label: x.label || p.title || p.id, icon: x.icon || p.icon || 'square' }; }).filter(Boolean); }
const NavItem = ({ x, on, go }) => html`<button type="button" class=${cx('gn-ni', on && 'is-on')} aria-current=${on ? 'page' : undefined} onClick=${() => go(x.page)}><${Icon} n=${x.icon} /><span>${x.label}</span></button>`;
const titleOf = (rt, def, now, ctx) => rt.soft(def.title, ctx || { screen: def.id, params: now.params }, '') || '';

function Head({ rt, def, now, isRoot, nav, size, items, bar, spec, go, design }) {
  const title = titleOf(rt, def, now), show = def.header !== 'none', tabs = nav === 'top', drawer = nav === 'side' && size === 'narrow', ask = spec.assistant && !design; if (!show && !bar && isRoot && !tabs && !drawer && !ask) return null;
  const openMenu = (e) => menu(e.currentTarget, items.map((x) => ({ label: x.label, icon: x.icon, checked: x.page === def.id, run: () => go(x.page) })), { title: spec.name });
  return html`<header class=${cx('gn-head', isRoot && show && 'is-root', !show && 'is-bare', tabs && 'has-tabs')}><div class="gn-bar">${isRoot ? bar?.left : html`<${IconBtn} n="chevron-left" label="回上一頁" onClick=${() => rt.back()} />`}${drawer && html`<${IconBtn} n="menu" label="選單" onClick=${openMenu} />`}${show ? html`<h1>${title}</h1>` : html`<span class="sp" />`}<span class="gn-acts">${ask && html`<${IconBtn} n="sparkle" label=${'問' + (spec.assistant.name || '小幫手')} class="gn-ask" onClick=${() => rt.assist?.()} />`}${bar?.right}</span></div>
    ${tabs && html`<nav class="gn-tabs" aria-label="頁面">${items.map((x) => html`<button type="button" key=${x.page} class=${x.page === def.id ? 'is-on' : ''} aria-current=${x.page === def.id ? 'page' : undefined} onClick=${() => go(x.page)}>${x.label}</button>`)}</nav>`}</header>`;
}
/** 應用自己的助手：只拿得到這個應用的資料，做得到什麼看規格的 can */
function Helper({ rt, a, onClose }) {
  const box = useRef(); useEffect(() => { const from = document.activeElement; box.current?.focus({ preventScroll: true }); return () => from?.isConnected && from.focus?.({ preventScroll: true }); }, []);
  return html`<div class="gn-ov is-help" onClick=${(e) => { if (e.target === e.currentTarget) onClose(); }} onKeyDown=${(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}><div class="gn-dlg" role="dialog" aria-modal="true" aria-label=${a.name || '小幫手'} tabindex="-1" ref=${box}><header><h2>${a.name || '小幫手'}</h2><span class="sp" /><${IconBtn} n="x" label="關閉" onClick=${onClose} /></header><${AppChat} rt=${rt} name=${a.name || '小幫手'} greeting=${a.greeting} prompt=${a.prompt || ''} suggest=${a.suggest || []} can=${a.can} /></div></div>`;
}
const hasFloat = (nodes) => (nodes || []).some((n) => n.type === 'float');

function PageView({ rt, def, now, design, low, hint }) {
  const ctx = useMemo(() => ({ rt, design, screen: def.id, params: now.params || {}, form: rt.form('p' + now.key + def.id) }), [rt, now.key, def.id, design]), defRef = useRef(def); defRef.current = def;
  useEffect(() => { if (design) return; const d = defRef.current; rt.play(d.on?.open, ctx, `打開「${titleOf(rt, d, now, ctx)}」`); let t; if (d.every?.do?.length) t = setInterval(() => { if (!document.hidden) rt.play(defRef.current.every.do, ctx, '定時'); }, Math.max(5, +d.every.seconds || 30) * 1000); return () => { clearInterval(t); const e = defRef.current; if (e.on?.close?.length && !rt.dead) rt.play(e.on.close, ctx, '離開頁面'); }; }, [ctx]);
  const lost = def.of && !design && !rt.recordRow(ctx);
  return html`<main class=${cx('gn-page', 'w-' + (def.width || 'normal'), hasFloat(def.children) && 'has-float', low && 'is-low', !rt.stack.length && 'is-first')} data-gscreen=${def.id}>${lost ? html`<${Empty} icon="search-x" title="找不到這一筆" text="它可能已經刪掉了。" action=${html`<${Btn} onClick=${() => rt.back()}>回上一頁</${Btn}>`} />` : def.children?.length ? html`<${Nodes} nodes=${def.children} ctx=${ctx} />` : html`<div class="gn-blank" data-drop=${def.id}><${Icon} n=${def.icon || 'square-dashed'} size=${28} /><b>這一頁還是空的</b>${design && hint && html`<span>${hint}</span>`}</div>`}</main>`;
}

const FOCUS = 'a[href],button:not([disabled]),input:not([disabled]),textarea,select,[tabindex]:not([tabindex="-1"])';
function Dialog({ rt, d, spec, design, top, hint }) {
  const def = spec.dialogs.find((x) => x.id === d.id), box = useRef(), [out, setOut] = useState(false), ctx = useMemo(() => ({ rt, design, screen: d.id, params: d.params || {}, item: d.item, source: d.source, index: d.index, dialog: d.key, form: rt.form(d.key) }), [d.key, design]);
  const close = () => { if (design) return; setOut(true); setTimeout(() => rt.close(d.key), 160); };
  useEffect(() => { if (design) return; const from = document.activeElement, first = box.current?.querySelector('input,textarea,.gn-dlg-body button') || box.current; if (matchMedia('(pointer: fine)').matches) first?.focus?.({ preventScroll: true }); else box.current?.focus?.({ preventScroll: true }); rt.play(def?.on?.open, ctx, `打開「${def?.title || d.id}」`); return () => { from?.isConnected && from.focus?.({ preventScroll: true }); }; }, []);
  if (!def) return null; const key = (e) => { if (!top || design) return; if (e.key === 'Escape') { e.stopPropagation(); close(); } if (e.key !== 'Tab') return; const l = [...box.current.querySelectorAll(FOCUS)].filter((x) => x.offsetParent); if (!l.length) return; const a = l[0], b = l.at(-1); if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); } else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); } }, title = titleOf(rt, def, {}, ctx);
  return html`<div class=${cx('gn-ov', 'is-' + (def.type || 'dialog'), out && 'is-out')} onClick=${(e) => { if (e.target === e.currentTarget) close(); }} onKeyDown=${key}><div class=${'gn-dlg sz-' + (def.size || 'm')} role="dialog" aria-modal="true" aria-label=${title || '對話框'} tabindex="-1" ref=${box} data-gscreen=${def.id}><header>${title && html`<h2>${title}</h2>`}<span class="sp" /><${IconBtn} n="x" label="關閉" onClick=${close} /></header><div class="gn-dlg-body">${def.children?.length ? html`<${Nodes} nodes=${def.children} ctx=${ctx} />` : html`<div class="gn-blank" data-drop=${def.id}><${Icon} n="square-dashed" size=${28} /><b>對話框還是空的</b>${design && hint && html`<span>${hint}</span>`}</div>`}</div></div></div>`;
}
