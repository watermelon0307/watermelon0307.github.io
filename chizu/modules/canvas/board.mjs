// 編輯畫面：整格都是畫布，工具浮在上面。流程室、會議也用這一個元件，只是工具不一樣。
import { html, useRef, useState, useEffect, useLayoutEffect } from '../../core/lib.mjs';
import { Icon, Btn, Guard, Spinner, menu, useDrop, useHotkey, cx, openObject } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { titleOf, iconOf } from '../../core/registry.mjs';
import { usePane, useBare } from '../../core/router.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Session } from './session.mjs';
import { TopBar, ToolBar } from './bars.mjs';
import { PropsBar, menuItems } from './props.mjs';
import { Side } from './side.mjs';
import { docText } from './doc.mjs';

/** 開一張畫布並裝到 host 上。元件拿掉時會存檔、關掉引擎 */
export function useSession(id, { readOnly, ...mount } = {}) {
  const host = useRef(), [s, set] = useState(null), opts = useRef(mount); opts.current = mount;
  useLayoutEffect(() => {
    if (!store.peek(id)) return undefined;
    const now = new Session(id, { readOnly }), pick = (e) => { const at = { x: e.x, y: e.y }; menu({ x: e.clientX, y: e.clientY }, menuItems(now, { x: e.clientX, y: e.clientY }, at)); };
    now.mount(host.current, { onContext: pick, ...opts.current }); set(now);
    if (typeof window !== 'undefined') window.__canvas = now;                      // 測試用
    return () => { set(null); now.destroy(); };
  }, [id, readOnly]);
  return [host, s];
}

/** 有連到別的東西的物件，角落有一個小標：看得到、點得開 */
function Badges({ s }) {
  const box = useRef(); s.rev.value; const busy = s.rect.value?.busy, list = s.surface.getDoc().nodes.filter((n) => n.data.links?.length && !n.hidden);
  useLayoutEffect(() => { const put = () => { const f = s.surface, o = f?.toScreen(0, 0); if (box.current && o) { box.current.style.transform = `translate(${o.x}px,${o.y}px) scale(${f.view.zoom})`; box.current.style.setProperty('--k', String(1 / f.view.zoom)); } }; put(); return s.surface.on('view', put); }, [list.length > 0]);
  if (!list.length) return null;
  return html`<div class=${cx('cn-badges cv-ui', busy && 'is-busy')} ref=${box}>${list.slice(0, 300).map((n) => { const objs = n.data.links.map((id) => store.get(id)).filter((o) => o && !o.deletedAt); return objs.length ? html`<button type="button" key=${n.id} style=${{ left: n.x + n.w + 'px', top: n.y + 'px' }} title=${objs.map(titleOf).join('、')} aria-label=${'打開連到的' + objs.map(titleOf).join('、')} onClick=${(e) => { if (objs.length === 1) openObject(objs[0]); else menu(e.currentTarget, objs.map((o) => ({ label: titleOf(o), icon: iconOf(o), run: () => openObject(o) }))); }}><${Icon} n=${objs.length === 1 ? iconOf(objs[0]) : 'link'} size=${14} />${objs.length > 1 && objs.length}</button>` : null; })}</div>`;
}
function Hint({ s }) { s.rev.value; const doc = s.surface.getDoc(); return doc.nodes.length || doc.edges.length || s.readOnly || s.tool.value.name !== 'select' ? null : html`<div class="cn-hello"><p>點兩下就能寫字</p><span>或從下面挑一樣工具</span></div>`; }

export function Board({ id, back, tools, extra, children, embed, readOnly }) {
  const pane = usePane(), small = pane.size === 'narrow', o = store.get(id), [host, s] = useSession(id, { readOnly, insets: { top: embed ? 12 : 66, bottom: 96, left: 10, right: 10 } }), wrap = useRef();
  useBare(small && pane.id === 'main' && !embed);
  usePlace(embed || !o ? null : { title: titleOf(o), ids: [id], text: () => docText(store.peek(id)?.doc).slice(0, 6000) });
  useDrop(wrap, { accept: (d) => !!s && !s.readOnly && d?.type === 'object' && !d.ids?.includes(id), onDrop: (d, p) => { const at = s.surface.clientToWorld(p.clientX, p.clientY); (d.ids || []).map((v) => store.peek(v)).filter(Boolean).slice(0, 40).forEach((t, i) => s.putRef(t, { x: at.x + (i % 4) * 300, y: at.y + Math.floor(i / 4) * 150 })); } });
  useHotkey('mod+f', (e) => { if (!s || embed) return; e.preventDefault(); s.panel.value = 'find'; }, { allowInput: false });
  // 小地圖只在夠寬的時候放，手機上會擋到手指
  useEffect(() => { if (!s || pane.size !== 'wide' || embed) return undefined; const m = s.surface.minimap({ corner: 'bottom-right', width: 168, height: 112 }); return () => m.destroy(); }, [s, pane.size]);
  useEffect(() => { s?.surface?.setOptions({ insets: { top: embed ? 12 : 66, bottom: small ? 150 : 96, left: 10, right: s.panel.value && !small ? 330 : 10 } }); }, [s, small, s?.panel.value]);
  return html`<div class=${cx('cn-board', small && 'is-small', embed && 'is-embed')} ref=${wrap}><div class="cn-host" ref=${host} />${s && html`<${Guard}><${Badges} s=${s} /><${Hint} s=${s} />${!embed && o && html`<${TopBar} s=${s} o=${o} pane=${pane} back=${back} small=${small} extra=${extra} />`}${!s.readOnly && html`<${PropsBar} s=${s} docked=${small} /><${ToolBar} s=${s} small=${small} tools=${tools} />`}<${Side} s=${s} small=${small} />${s.trouble.value && html`<div class="cn-trouble cn-ui" role="alert"><${Icon} n="triangle-alert" />剛剛的改動沒有存進去，可能是空間滿了<${Btn} size="s" onClick=${() => { s.since = 1; s.flush(); }}>再存一次</${Btn}></div>`}${s.busy.value && html`<div class="cn-wait cn-ui" role="status"><${Spinner} />${s.busy.value}</div>`}${typeof children === 'function' ? children(s) : children}${s.cover.value && html`<${s.cover.value} />`}</${Guard}>`}</div>`;
}
