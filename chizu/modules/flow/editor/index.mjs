// 節點編輯器：工具列、元件庫、畫布（或步驟清單）、屬性面板、控制台排在一起。手機預設是步驟清單，設定從底部升起。
import { html, signal, useState, useEffect, useRef, useMemo } from '../../../core/lib.mjs';
import { store, flush } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { usePane, useBare, PaneCtx } from '../../../core/router.mjs';
import { Btn, IconBtn, Icon, Empty, Seg, Skeleton, sheet, toast, hasLayer, inField, matchKey, loadCSS, cx } from '../../../core/ui.mjs';
import { TRIGGER, fromJSON, editFlow, explainFlow, order } from '../../../flow/index.mjs';
import { usePlace } from '../../../ai/context.mjs';
import { launch } from '../parts.mjs';
import { nodeInfo } from '../node-card.mjs';
import { shut } from '../float.mjs';
import { working } from '../live.mjs';
import { createSession } from './session.mjs';
import { Canvas, CanvasTools, stepMenu } from './canvas.mjs';
import { Library, pickStep } from './library.mjs';
import { Props, FlowProps } from './props.mjs';
import { Variables } from './variables.mjs';
import { Console } from './console.mjs';
import { Steps } from './steps.mjs';
import { Stamp } from './stamp.mjs';
import { Top } from './bar.mjs';
import { plain } from './words.mjs';

// 樣式到齊才掛畫布：畫布一掛上就要量自己多大
const dressed = Promise.all([loadCSS(new URL('./style.css', import.meta.url).href), loadCSS(new URL('../../../canvas/canvas.css', import.meta.url).href)]);
const LOW = 320, HIGH = 400;

// ---------- 右側面板 ----------
const Tabs = ({ s, end }) => html`<div class="fe-side-t"><${Seg} size="s" value=${s.tab.value} options=${[{ v: 'props', label: '設定' }, { v: 'vars', label: '變數' }]} onChange=${(v) => { s.tab.value = v; }} label="面板" />${end}</div>`;
function Side({ s }) {
  const [w, set] = useState(() => settings.peek('flow.edit.sideW', 344)), grab = useRef(null), size = (v) => { const x = Math.round(Math.max(LOW, Math.min(HIGH, v))); set(x); return x; }, keep = (v) => settings.set('flow.edit.sideW', size(v));
  return html`<aside class="fe-side" style=${{ width: w + 'px' }} aria-label="屬性面板"><div class="fe-side-s" role="separator" aria-orientation="vertical" aria-label="調整面板寬度" aria-valuenow=${w} aria-valuemin=${LOW} aria-valuemax=${HIGH} tabindex="0" onKeyDown=${(e) => { const d = { ArrowLeft: 16, ArrowRight: -16 }[e.key]; if (d) { e.preventDefault(); keep(w + d); } }} onPointerDown=${(e) => { grab.current = { x: e.clientX, w }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove=${(e) => { if (grab.current) size(grab.current.w + grab.current.x - e.clientX); }} onPointerUp=${() => { grab.current = null; keep(w); }} onPointerCancel=${() => { grab.current = null; }} onDblClick=${() => keep(344)} />
    <${Tabs} s=${s} end=${html`<${IconBtn} n="panel-right" label="收起面板" onClick=${() => { s.pin.value = false; s.setSide(false); }} />`} />${s.tab.value === 'vars' ? html`<${Variables} s=${s} />` : html`<${Props} s=${s} />`}</aside>`;
}
/** 手機：從底部升起，後面的流程還看得到 */
function Bottom({ s, what, close }) {
  if (what === 'props') return html`<${Props} s=${s} onClose=${close} />`;
  return html`<div class="fe-sheet-h"><b>${what === 'vars' ? '變數' : '流程設定'}</b><${IconBtn} n="x" label="關閉" onClick=${close} /></div>${what === 'vars' ? html`<${Variables} s=${s} />` : html`<${FlowProps} s=${s} />`}`;
}
function useBottom(s, small) {
  const want = s.sheet.value, none = !s.sel.value.length;
  useEffect(() => { s.ui.small = small; }, [small]);
  useEffect(() => { if (want === 'props' && none) s.sheet.value = null; }, [none]);
  useEffect(() => {
    if (!small || !want) return; const l = sheet(({ close }) => html`<${Bottom} s=${s} what=${want} close=${() => close()} />`, { bare: true, clear: true, size: 'l', cls: 'fe-sheet' });
    l.done.then(() => { if (s.sheet.peek() === want) s.sheet.value = null; }); return () => l.close();
  }, [small, want]);
}

// ---------- 芝芝看得到什麼、能改什麼 ----------
function describe(s) {
  const f = s.flow.peek(), one = s.one.peek(), bad = s.issues.peek().filter((x) => x.level === 'error'), run = s.run.peek(), line = (n) => { const i = nodeInfo(f, n); return `${n.id}（${i.def?.name || n.type}）${n.name}${n.dependsOn.length ? `，接在 ${n.dependsOn.join('、')} 後面` : ''}${n.parent ? `，在 ${n.parent} 裡` : ''}${i.sum ? `：${plain(f, i.sum)}` : ''}`; };
  return [`正在編輯自動化流程「${f.title}」。`, explainFlow(f) || '', '步驟：', ...order(f).map((id) => line(f.nodes.find((n) => n.id === id))), one && `目前選到：${one === TRIGGER ? '觸發器' : one}`, bad.length && `檢查出的問題：${bad.map((x) => x.text).join('；')}`, run?.error && `上次執行失敗：${run.error.message}`].filter(Boolean).join('\n').slice(0, 6000);
}
/** 芝芝的回答套用進來：是流程檔就整條換掉，不然當作一句「怎麼改」 */
export async function applyText(s, text) {
  const code = /```(?:json)?\s*([\s\S]*?)```/.exec(text)?.[1] || (/^\s*\{/.test(text) ? text : ''), done = (list) => toast(list.length ? `已套用：${list.slice(0, 2).join('、')}${list.length > 2 ? `等 ${list.length} 項` : ''}` : '已套用', { tone: 'ok', action: { label: '復原', run: s.undo } });
  try {
    if (/"nodes"\s*:/.test(code)) { const { flow: got } = fromJSON(code); s.edit('套用芝芝的修改', (f) => ({ ...f, trigger: { ...got.trigger, x: f.trigger.x, y: f.trigger.y }, nodes: got.nodes.map((n) => { const old = f.nodes.find((x) => x.id === n.id); return old ? { ...n, x: old.x, y: old.y } : n; }), variables: got.variables })); done([]); return true; }
    const r = await editFlow(s.flow.peek(), text); if (!r.changes.length) { toast(r.notes?.[0] || '看不出要改哪裡，換個說法再試一次', { tone: 'warn' }); return false; }
    s.edit('套用芝芝的修改', (f) => { const old = new Map(f.nodes.map((n) => [n.id, n])); return { ...r.flow, nodes: r.flow.nodes.map((n) => (old.has(n.id) ? { ...n, x: old.get(n.id).x, y: old.get(n.id).y } : n)) }; }); done(r.changes.map((c) => (typeof c === 'string' ? c : c.text))); return true;
  } catch (e) { toast(e.message, { tone: 'bad' }); return false; }
}

// ---------- 整頁 ----------
function Shell({ s, route }) {
  const pane = usePane(), small = pane.size === 'narrow', mid = pane.size === 'mid', flow = s.flow.value, root = useRef(), stamp = useRef(signal(null)).current, seen = small ? 'flow.edit.view.small' : 'flow.edit.view', view = settings.get(seen, small ? 'steps' : 'canvas'), lib = s.lib.value, one = s.one.value;
  const setView = (v) => settings.set(seen, v), side = !small && s.side.value && !(mid && (lib || !(s.sel.value.length || s.pin.value)));
  s.apply = (text) => applyText(s, text); useBare(small && pane.id === 'main');
  // 控制台開著就看得到進度，不用再跳浮窗；離開編輯器再還給它
  const here = s.dock.value && !!s.run.value && working.value <= (s.active.value ? 1 : 0); useEffect(() => { if (here && !shut.value) shut.value = true; }, [here, shut.value]); useEffect(() => () => { shut.value = false; }, []);
  useBottom(s, small); usePlace({ title: `流程「${flow.title}」`, ids: [flow.id], text: () => describe(s), apply: s.apply });

  async function play(mode) {
    if (s.active.peek()) { toast('正在執行，等它做完或先停止'); s.dock.value = true; return; }
    s.check(); const bad = s.issues.peek().find((x) => x.level === 'error'); if (bad) { toast(`還不能執行：${bad.text}`, { tone: 'warn' }); s.show(bad.node || TRIGGER, { at: bad.field }); return; }
    await flush(); const r = await launch(store.peek(s.id), pane, { mode, open: false }); if (r) { s.watch(r.id); s.dock.value = true; }
  }
  async function save() {
    const had = s.touched.peek(); await flush(); try { await s.keepVersion(); } catch (e) { toast(e.message || '沒有存成功，再試一次', { tone: 'bad' }); return; }
    stamp.value = { text: had ? `已存成 V${store.peek(s.id).version}` : '已儲存', t: Date.now() };
  }
  const openLib = () => { if (small || view === 'steps') { pickStep(root.current.querySelector('.fe-tools .fe-add,.fe-sp-p:last-child button') || { x: innerWidth / 2, y: innerHeight / 3 }, s, one ? { after: one } : {}); s.lib.value = null; } else s.lib.value = s.lib.peek() ? null : {}; };
  useEffect(() => { if (lib && small) openLib(); }, [lib, small]);

  // 快捷鍵：畫布自己的（方向鍵、Tab、Delete、複製貼上）由畫布處理，這裡只管整頁的
  const now = useRef(); now.current = { play, save, openLib };
  useEffect(() => {
    const key = (e) => {
      if (e.isComposing || hasLayer() || !(document.activeElement === document.body || root.current?.contains(document.activeElement))) return; const typing = inField(e.target), hit = (combo, run) => { if (!matchKey(e, combo)) return false; e.preventDefault(); e.stopPropagation(); run(); return true; }, x = now.current;
      if (hit('mod+s', x.save) || hit('mod+enter', () => x.play('live'))) return;
      if (e.key === 'Escape' && s.lib.peek() && (!typing || e.target.closest('.fe-lib'))) { e.preventDefault(); e.stopPropagation(); s.lib.value = null; s.canvas?.surface.focus(); return; } if (typing) return;
      if (hit('mod+shift+z', s.redo) || hit('mod+z', s.undo) || hit('mod+y', s.redo)) return; if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === '/' || e.key === '+') { e.preventDefault(); e.stopPropagation(); x.openLib(); } else if (e.key.toLowerCase() === 'f' && s.canvas) { e.preventDefault(); s.canvas.fit(); }
    };
    addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true);
  }, [s]);

  // 網址指定要看哪一步、哪一次執行
  const { node, field, run } = route?.query || {};
  useEffect(() => { if (node && s.node(node)) setTimeout(() => s.show(node, { at: field || null }), 120); if (run) { s.watch(run); s.dock.value = true; } }, [node, field, run]);
  // 面板打開後畫布變窄，選到的那一步要留在看得到的地方
  useEffect(() => { const t = setTimeout(() => { const x = s.one.peek(); if (x) s.canvas?.reveal(x); }, 60); return () => clearTimeout(t); }, [side, !!lib, s.dock.value]);

  const chosen = small && view === 'canvas' && one, info = chosen && nodeInfo(flow, chosen === TRIGGER ? TRIGGER : flow.nodes.find((n) => n.id === chosen));
  return html`<div class=${cx('fe is-' + pane.size, side && 'has-side', lib && !small && 'has-lib')} ref=${root}>
    <${Top} s=${s} play=${play} save=${save} view=${view} setView=${setView} />
    ${lib && !small && html`<${Library} s=${s} onClose=${() => { s.lib.value = null; }} />`}
    <main class="fe-stage">${view === 'canvas' ? html`<${Canvas} s=${s} map=${!small}><${CanvasTools} s=${s} />${!small && !side && !lib && html`<${IconBtn} n="panel-right" class="fe-open" label="打開面板" onClick=${() => { s.pin.value = true; s.setSide(true); }} />`}
        ${chosen && !s.sheet.value && html`<div class="fe-now"><span class=${'fe-ic t-' + info.tone}><${Icon} n=${info.icon} /></span><b>${info.name}</b><${Btn} size="s" onClick=${() => { s.sheet.value = 'props'; }}>設定</${Btn}><${IconBtn} n="ellipsis" label="更多動作" onClick=${(e) => stepMenu(e, s, chosen)} /></div>`}</${Canvas}>` : html`<div class="fe-scroll cz-scroll"><${Steps} s=${s} /></div>`}<${Stamp} at=${stamp} /></main>
    ${side && html`<${Side} s=${s} />`}<${Console} s=${s} play=${play} lift=${view === 'canvas' ? 60 : 8} /></div>`;
}
export default function Editor({ route, id: given }) {
  const id = given || route?.path?.[1] || '', raw = store.get(id), pane = usePane(), [s, set] = useState(null), ok = raw?.kind === 'flow' && !raw.deletedAt;
  // 並排的一格只有六百出頭，桌面的工具列和右側面板放不下，照手機的排法
  const tight = pane.size === 'mid' && pane.width < 720, seat = useMemo(() => (tight ? { ...pane, size: 'narrow' } : pane), [pane, tight]);
  useEffect(() => { if (!ok) return; let live = true; const x = createSession(id); dressed.then(() => { if (live) set(x); }); return () => { live = false; set(null); x.dispose(); }; }, [id, ok]);
  if (!raw || raw.kind !== 'flow') return html`<div class="cz-page"><${Empty} icon="workflow" title=${id ? '找不到這條流程' : '還沒選要編輯哪一條'} text=${id ? '可能已經刪除，或是在另一台裝置上還沒同步過來。' : '從「我的工作流」挑一條，或建立新的。'} action=${html`<${Btn} kind="primary" onClick=${() => pane.go('#/flow/list')}>看我的工作流</${Btn}>`} /></div>`;
  if (raw.deletedAt) return html`<div class="cz-page"><${Empty} icon="trash-2" title=${`「${raw.title}」在垃圾桶裡`} text="放回來就能繼續編輯。" action=${html`<${Btn} kind="primary" icon="undo-2" onClick=${() => store.restore(id)}>放回來</${Btn}>`} /></div>`;
  return s?.id === id && s.flow.value ? html`<${PaneCtx.Provider} value=${seat}><${Shell} key=${id} s=${s} route=${route} /></${PaneCtx.Provider}>` : html`<div class="cz-page"><${Skeleton} lines=${4} /></div>`;
}
