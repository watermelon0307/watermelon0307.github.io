// 芝芝造物的編輯器：#/genesis/build/<應用>/<模式>。左邊元件與頁面、中間畫布、右邊屬性、下面問題與除錯、上面換模式。
import { html, useEffect, useMemo, useRef, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { usePane, useBare } from '../../../core/router.mjs';
import { Icon, IconBtn, Btn, Seg, Empty, cx, menu, prompt, loadCSS } from '../../../core/ui.mjs';
import { findNode, checkSpec, screenOf } from '../../../genesis/index.mjs';
import { editorOf, labelOf, screenList, screenName } from './state.mjs';
import { Canvas, DevicePick, NodeTools } from './canvas.mjs';
import { Library, Layers } from './panels.mjs';
import { Inspector } from './props.mjs';
import { Logic, Flows } from './logic.mjs';
import { DataMode } from './data.mjs';
import { CodeMode, Problems } from './code.mjs';
import { Preview, TestMode } from './preview.mjs';
import { Deploy, saveVersion } from './deploy.mjs';

loadCSS(new URL('./builder.css', import.meta.url).href);
export const MODES = [['design', '設計'], ['data', '資料'], ['logic', '邏輯'], ['flow', '流程'], ['code', '程式'], ['preview', '預覽'], ['test', '測試'], ['deploy', '發布']];
const modeIn = (path) => [].concat(path || []).flatMap((p) => String(p).split('/')).find((x) => MODES.some(([m]) => m === x)) || 'design';

export default function Builder({ id, path, query }) {
  const pane = usePane(), app = store.get(id); useBare(true);
  if (!app || app.deletedAt || !app.spec) return html`<div class="gb-lost"><${Empty} icon="app-window" title=${app?.deletedAt ? '這個應用在垃圾桶裡' : '找不到這個應用'} text=${app?.deletedAt ? '救回來就能繼續編輯。' : '它可能已經刪掉了。'} action=${html`<${Btn} onClick=${() => (app?.deletedAt ? store.restore(id) : pane.go('#/genesis'))}>${app?.deletedAt ? '救回來' : '回到造物'}</${Btn}>`} /></div>`;
  return html`<${Shell} key=${id} id=${id} mode=${modeIn(path)} node=${query?.node} />`;
}

function Shell({ id, mode, node }) {
  const pane = usePane(), ed = editorOf(id), app = ed.app, w = pane.width || 1200, phone = w < 700, wide = w >= 1080, root = useRef(), [tab, setTab] = useState('content');
  const go = (m) => pane.go(`#/genesis/build/${id}${m === 'design' ? '' : '/' + m}`, { replace: true }), design = (t) => { if (typeof t === 'string') setTab(t); ed.panel.value = 'props'; go('design'); };
  useEffect(() => { if (node && ed.reveal(node)) ed.panel.value = 'props'; }, [node]); useKeys(ed, root, mode, setTab); useEffect(() => { if (!phone && ed.panel.peek() === 'props') ed.panel.value = null; }, [phone]);
  const names = (e) => menu(e.currentTarget, [{ label: '改名稱', icon: 'pencil', run: async () => { const t = await prompt({ title: '應用名稱', value: app.title, ok: '好' }); if (t?.trim()) ed.change((s) => ({ ...s, name: t.trim() }), '改應用名稱', { head: { title: t.trim() } }); } }, { label: '存一個版本', icon: 'bookmark', run: () => saveVersion(ed) }, { label: '應用設定', icon: 'settings', run: () => go('deploy') }, '-', { label: '打開來用', icon: 'external-link', run: () => pane.go('#/genesis/app/' + id) }, { label: '回到造物', icon: 'wand-sparkles', run: () => pane.go('#/genesis') }], { title: app.title });
  const history = html`<${IconBtn} n="undo-2" label=${ed.past.value.length ? `復原：${ed.past.value.at(-1).label}` : '沒有可以復原的'} disabled=${!ed.past.value.length} onClick=${() => ed.undo()} /><${IconBtn} n="redo-2" label=${ed.next.value.length ? `重做：${ed.next.value.at(-1).label}` : '沒有可以重做的'} disabled=${!ed.next.value.length} onClick=${() => ed.redo()} />`;
  const bar = useRef(); useEffect(() => { bar.current?.querySelector('.is-on')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [mode, phone]);
  return html`<div class=${cx('gb', phone ? 'is-phone' : wide ? 'is-wide' : 'is-mid')} ref=${root}><header class="gb-top"><${IconBtn} n="arrow-left" label="離開編輯" onClick=${() => pane.go('#/genesis')} /><button type="button" class="gb-name" onClick=${names} aria-haspopup="menu"><i class=${'t-' + (app.color || 'cheese')}><${Icon} n=${app.icon || 'app-window'} /></i><b>${app.title}</b><${Icon} n="chevron-down" /></button><nav class="gb-modes" aria-label="模式" ref=${bar}>${MODES.map(([m, name]) => html`<button type="button" key=${m} class=${cx(m === mode && 'is-on')} aria-current=${m === mode ? 'page' : undefined} onClick=${() => go(m)}>${name}</button>`)}</nav><span class="gb-top-r">${history}<${IconBtn} n="play" label="打開來用" onClick=${() => pane.go('#/genesis/app/' + id)} /></span></header>
    <div class="gb-main" key=${mode}>${mode === 'design' ? html`<${Design} ed=${ed} phone=${phone} wide=${wide} tab=${tab} setTab=${setTab} />` : mode === 'data' ? html`<${DataMode} ed=${ed} phone=${phone} />` : mode === 'logic' ? html`<${Logic} ed=${ed} onDesign=${design} />` : mode === 'flow' ? html`<${Flows} ed=${ed} />` : mode === 'code' ? html`<${CodeMode} ed=${ed} onDesign=${design} />` : mode === 'preview' ? html`<${Preview} ed=${ed} phone=${phone} onDesign=${design} />` : mode === 'test' ? html`<${TestMode} ed=${ed} phone=${phone} onDesign=${design} />` : html`<${Deploy} ed=${ed} />`}</div></div>`;
}

// ---------- 設計 ----------
function Design({ ed, phone, wide, tab, setTab }) {
  const [left, setLeft] = useState('lib'), [pop, setPop] = useState(null), spec = ed.spec, screen = screenOf(spec, ed.screen.value), night = ed.night.value;
  if (phone) return html`<${PhoneDesign} ed=${ed} tab=${tab} setTab=${setTab} />`; const side = wide ? left : pop, lists = side === 'layers' ? html`<${Layers} ed=${ed} />` : html`<${Library} ed=${ed} onDone=${() => setPop(null)} />`;
  const pages = (e) => menu(e.currentTarget, screenList(spec).map((s) => ({ label: s.label, icon: s.kind === 'page' ? s.icon || 'square' : 'app-window', checked: s.id === ed.screen.peek(), run: () => { ed.open(s.id); } })), { title: '換一頁' });
  return html`<div class="gb-design">${wide && html`<aside class="gb-side is-left"><${Seg} block value=${left} label="左邊" options=${[{ v: 'lib', label: '元件' }, { v: 'layers', label: '頁面與圖層' }]} onChange=${setLeft} />${lists}</aside>`}
    <section class="gb-mid"><header class="gb-strip">${!wide && html`<${Btn} size="s" icon="plus" aria-expanded=${pop === 'lib'} onClick=${() => setPop(pop === 'lib' ? null : 'lib')}>元件</${Btn}><${IconBtn} n="layers" size="s" label="頁面與圖層" on=${pop === 'layers'} onClick=${() => setPop(pop === 'layers' ? null : 'layers')} />`}<button type="button" class="gb-pagepick" onClick=${pages}><${Icon} n=${screen?.kind === 'page' ? screen.o.icon || 'square' : 'app-window'} /><span>${screen ? screenName(spec, screen.o) : '頁面'}</span><${Icon} n="chevron-down" /></button><span class="sp" /><${DevicePick} ed=${ed} small=${!wide} /><${IconBtn} n=${night === 'dark' ? 'moon' : 'sun'} size="s" label=${night === 'dark' ? '現在看夜晚，換成白天' : '看夜晚的樣子'} on=${night === 'dark'} onClick=${() => { ed.night.value = night === 'dark' ? null : 'dark'; }} /></header>
      ${!wide && pop && html`<div class="gb-pop"><header><b>${pop === 'lib' ? '加元件' : '頁面與圖層'}</b><${IconBtn} n="x" size="s" label="關閉" onClick=${() => setPop(null)} /></header>${lists}</div>`}<${Canvas} ed=${ed} /><${Console} ed=${ed} onPick=${() => setTab('content')} /></section>
    <aside class="gb-side is-right"><${Inspector} ed=${ed} tab=${tab} onTab=${setTab} /></aside></div>`;
}
/** 手機：畫布佔滿，點到什麼就改什麼；工具在大拇指碰得到的下面 */
function PhoneDesign({ ed, tab, setTab }) {
  const sel = ed.sel.value, hit = sel.length === 1 ? findNode(ed.spec, sel[0]) : null, panel = ed.panel.value, close = () => { ed.panel.value = null; }, open = (p) => { ed.panel.value = ed.panel.peek() === p ? null : p; }, want = ed.focus.value; useEffect(() => { if (want) ed.panel.value = 'props'; }, [want?.at]); useEffect(() => () => { ed.panel.value = null; }, []);
  const title = panel === 'lib' ? '加元件' : panel === 'layers' ? '頁面與圖層' : null;
  return html`<div class="gb-design"><section class="gb-mid"><${Canvas} ed=${ed} phone /></section>
    ${panel && html`<section class=${cx('gb-sheet', 'p-' + panel)} aria-label=${title || '屬性'}><header>${title ? html`<b>${title}</b>` : html`<b>${hit ? labelOf(hit.node) : '這一頁'}</b>`}<${IconBtn} n="x" label="收起來" onClick=${close} /></header>${panel === 'lib' ? html`<${Library} ed=${ed} onDone=${close} />` : panel === 'layers' ? html`<${Layers} ed=${ed} onPick=${() => open('props')} />` : html`<${Inspector} ed=${ed} tab=${tab} onTab=${setTab} />`}</section>`}
    <nav class="gb-dock" aria-label="編輯工具">${hit ? html`<${Btn} kind="primary" icon="pencil" onClick=${() => open('props')}>${panel === 'props' ? '收起' : '修改'}</${Btn}><span class="gb-dock-t"><${NodeTools} ed=${ed} hit=${hit} size="m" /></span>` : html`${[['lib', 'plus', '加元件'], ['layers', 'layers', '頁面與圖層'], ['props', 'sliders-horizontal', '這一頁']].map(([p, icon, label]) => html`<button type="button" key=${p} class=${cx('gb-dock-b', panel === p && 'is-on')} aria-expanded=${panel === p} onClick=${() => open(p)}><${Icon} n=${icon} /><span>${label}</span></button>`)}`}</nav></div>`;
}
/** 下面那一條：這個應用現在有沒有問題，點了跳到那個元件 */
function Console({ ed, onPick }) {
  const spec = ed.spec, [open, setOpen] = useState(false), rules = useMemo(() => checkSpec(spec), [spec]), live = (ed.rt.current?.log.value || []).filter((x) => x.kind === 'error').slice(-20).map((x) => ({ level: 'error', text: x.text, node: x.node })), seen = new Set(rules.map((r) => r.node + r.text)), l = [...rules, ...live.filter((x) => !seen.has(x.node + x.text) && (!x.node || findNode(spec, x.node)) && seen.add(x.node + x.text))], bad = l.filter((x) => x.level === 'error').length, last = ed.past.value.at(-1);
  return html`<section class=${cx('gb-con', open && 'is-open')}><button type="button" class="gb-con-h" aria-expanded=${open} onClick=${() => setOpen(!open)}><${Icon} n=${bad ? 'circle-alert' : l.length ? 'triangle-alert' : 'circle-check'} class=${bad ? 'is-bad' : ''} /><span>${bad ? `${bad} 個錯誤` : l.length ? `${l.length} 個提醒` : '沒有問題'}</span><small>${last ? `剛剛：${last.label}` : '改了就會自動存'}</small><${Icon} n=${open ? 'chevron-down' : 'chevron-up'} /></button>${open && (l.length ? html`<${Problems} ed=${ed} list=${l} onPick=${onPick} />` : html`<p class="gb-dim">寫錯的算式、找不到的頁面、少填的欄位會列在這裡。</p>`)}</section>`;
}

// ---------- 鍵盤 ----------
function useKeys(ed, root, mode, setTab) {
  useEffect(() => {
    // 用捕捉階段：芝芝全站的復原是另一份歷史，編輯器開著時要先接到
    const press = (e) => {
      const t = e.target; if (mode === 'data' || e.isComposing || (t !== document.body && !root.current?.contains(t))) return; const typing = t.closest?.('input,textarea,select,[contenteditable=true]'), mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), did = () => { e.preventDefault(); e.stopPropagation(); }; if (typing) { if (k === 'escape') t.blur(); return; }
      if (mod && k === 'z') { did(); return e.shiftKey ? ed.redo() : ed.undo(); } if (mod && k === 'y') { did(); return ed.redo(); } if (mode !== 'design') return; const has = ed.sel.peek().length;
      if (mod && k === 'v') { did(); return ed.paste(); } if (!has) return; if (mod && ['c', 'x', 'd'].includes(k)) { if (k === 'c' && String(getSelection())) return; did(); return k === 'd' ? ed.duplicate() : ed.copy(k === 'x'); } if (mod) return;
      if (['delete', 'backspace'].includes(k)) { did(); return ed.remove(); } if (['arrowup', 'arrowleft', 'arrowdown', 'arrowright'].includes(k) && !t.closest?.('[role=radiogroup],[role=tablist],.gb-side,.gb-modes')) { did(); return ed.nudge(['arrowup', 'arrowleft'].includes(k) ? -1 : 1); } if (k === 'escape') { did(); const p = ed.one()?.parent; return ed.select(p ? [p.id] : []); } if (k === 'enter' && !t.closest?.('button,a')) { did(); setTab('content'); ed.focus.value = { id: ed.sel.peek()[0], at: Date.now() }; }
    };
    addEventListener('keydown', press, true); return () => removeEventListener('keydown', press, true);
  }, [ed, mode]);
}
