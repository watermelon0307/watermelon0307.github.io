// 浮動控制器本體：正在跑的、等你確認的、剛做完的、常用的按鈕。可以拖、可以收成一小顆，支援的瀏覽器還能變成置頂的小窗。
import { html, render, useState, useEffect, useRef } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { go, route, split } from '../../core/router.mjs';
import { Icon, IconBtn, Ring, menu, toast, loadCSS, cx } from '../../core/ui.mjs';
import { Face } from '../../core/ui/face.mjs';
import { aiHere, wide } from '../../shell/state.mjs';
import { live, getRun, cancelRun, runsSig } from '../../flow/index.mjs';
import { ended } from './live.mjs';
import { State, quickFlows, launch, FlowIcon, useOnScreen } from './parts.mjs';
import { MOOD, headline, doneCount } from './progress.mjs';
import { asksOf, Approve } from './asks.mjs';
import { pinned, shut } from './float.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const PANE = { go }, KEEP = 12000, EDGE = 12, canPin = typeof window !== 'undefined' && 'documentPictureInPicture' in window;

// ---------- 有哪些執行 ----------
// 正在跑的看即時的；跑完會從 live 拿掉，所以這裡另外記住，留十幾秒讓人看到結果
function useWatch() {
  const [, tick] = useState(0), seen = useRef(new Map()), now = [...live.value.values()].map((s) => s.value); runsSig.value;
  for (const r of now) { const old = seen.current.get(r.id); if (!ended(r)) seen.current.set(r.id, { run: r, at: 0 }); else if (old && !old.at) seen.current.set(r.id, { run: r, at: Date.now() }); }
  useEffect(() => {
    for (const [id, x] of seen.current) if (!x.at && !live.peek().has(id)) { x.at = Date.now(); getRun(id).then((r) => { if (r) x.run = r; tick((n) => n + 1); }, () => {}); }
    const t = setTimeout(() => { for (const [id, x] of seen.current) if (x.at && Date.now() - x.at > KEEP) seen.current.delete(id); tick((n) => n + 1); }, KEEP + 100); return () => clearTimeout(t);
  });
  const all = [...seen.current.values()].filter((x) => !x.at || Date.now() - x.at < KEEP).map((x) => x.run);
  return { going: all.filter((r) => !ended(r)), done: all.filter(ended).slice(-3) };
}
const moodOf = ({ going, done }) => (going.some((r) => r.status === 'approval') ? 'wait' : going.length ? (going.every((r) => r.status === 'paused') ? 'sleep' : 'busy') : done.length ? MOOD[done.at(-1).status] || 'happy' : 'idle');
function wordsOf({ going, done }) { const ask = going.filter((r) => r.status === 'approval').length; return ask ? `${ask} 件等你確認` : going.length ? `正在跑 ${going.length} 個` : done.length ? headline(done.at(-1)) : '現在沒有在跑的'; }

// ---------- 內容（浮窗與獨立小窗共用） ----------
function Rows({ w, pip }) {
  const open = (h) => { go(h); if (pip) window.focus(); }, busy = new Set(w.going.map((r) => r.flowId)), waits = w.going.some((r) => r.status === 'approval'), quick = waits ? [] : quickFlows().filter((f) => !busy.has(f.id)).slice(0, 3);   // 有事要你決定時，只留那件事
  return html`<div class="fs-fl-in">${w.going.map((r) => { const asks = asksOf(r), [a, b] = doneCount(r); return html`<section key=${r.id} class="fs-fl-run"><header><button type="button" onClick=${() => open('#/flow/run/' + r.id)}><b>${r.name}</b>${!asks.length && html`<small>${headline(r)}</small>`}</button>${!asks.length && html`<${IconBtn} n="square" size="s" label=${`停止「${r.name}」`} onClick=${() => cancelRun(r.id)} />`}</header>
      ${asks.length ? asks.map((item) => html`<${Approve} key=${item.key} run=${r} item=${item} compact />`) : html`<div class="fs-fl-bar" role="progressbar" aria-valuemin="0" aria-valuemax=${b} aria-valuenow=${a} aria-label="做到第幾步"><i style=${{ width: Math.max(4, (a / (b || 1)) * 100) + '%' }} /></div>`}</section>`; })}
    ${w.done.map((r) => { const bad = r.status === 'failed' || r.status === 'timed_out'; return html`<button type="button" key=${r.id} class="fs-fl-done" onClick=${() => open(`#/flow/${bad ? 'doctor' : 'run'}/${r.id}`)}><${State} s=${r.status} label="" /><span><b>${r.name}</b><small>${bad ? r.error?.message || '沒有做完' : headline(r)}</small></span><${Icon} n="caret-right" /></button>`; })}
    ${quick.length > 0 && html`<div class="fs-fl-q">${quick.map((f) => html`<button type="button" key=${f.id} title=${`執行「${f.title}」`} onClick=${() => launch(f, PANE, { open: false })}><${FlowIcon} flow=${f} size=${28} /><span>${f.title}</span><${Icon} n="play" /></button>`)}</div>`}</div>`;
}

// ---------- 變成置頂的獨立小窗 ----------
let pipWin = null;
const dress = (doc) => { const a = document.documentElement, b = doc.documentElement; for (const { name, value } of [...a.attributes]) b.setAttribute(name, value); doc.body.className = document.body.className; };
function PipBody() { const w = useWatch(); return html`<div class="fs-pip"><header><${Face} mood=${moodOf(w)} size=${32} /><b aria-live="polite">${wordsOf(w)}</b></header><${Rows} w=${w} pip /></div>`; }
async function pin() {
  try {
    pipWin = await window.documentPictureInPicture.requestWindow({ width: 340, height: 380 }); const doc = pipWin.document, base = doc.createElement('base'); base.href = document.baseURI; doc.head.append(base); doc.title = '芝芝 Flow';
    for (const el of document.querySelectorAll('link[rel="stylesheet"], style')) { const c = el.cloneNode(true); if (el.href) c.href = el.href; doc.head.append(c); }
    dress(doc); const mo = new MutationObserver(() => dress(doc)); mo.observe(document.documentElement, { attributes: true }); pinned.value = true;
    render(html`<${PipBody} />`, doc.body);
    pipWin.addEventListener('pagehide', () => { mo.disconnect(); render(null, doc.body); pipWin = null; pinned.value = false; }, { once: true });
  } catch (e) { console.warn('獨立小窗沒有打開', e); toast('這個瀏覽器現在不能打開獨立小窗，可以繼續用浮窗。', { tone: 'warn' }); }
}

// ---------- 拖曳：記的是離右下角多遠，視窗變大變小都還在角落 ----------
const start0 = () => ({ r: 24 + (aiHere.value && wide.value ? settings.get('ai.w', 360) : 0), b: settings.get('ai.fab', false) && !aiHere.value ? 96 : 24 });
function useMove(box) {
  const saved = settings.get('flow.float.at', null), [now, setNow] = useState(null), g = useRef(null), at = now || saved || start0();
  const fit = ({ r, b }) => { const w = box.current?.offsetWidth || 56, h = box.current?.offsetHeight || 56; return { r: Math.max(EDGE, Math.min(innerWidth - w - EDGE, r)), b: Math.max(EDGE, Math.min(innerHeight - h - EDGE, b)) }; };
  const [, again] = useState(0); useEffect(() => { const f = () => again((n) => n + 1); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  const drag = {
    onPointerDown: (e) => { if (e.button || e.target.closest('[data-still]')) return; g.current = { x: e.clientX, y: e.clientY, at: fit(at), moved: false }; e.currentTarget.setPointerCapture(e.pointerId); },
    onPointerMove: (e) => { const s = g.current; if (!s) return; const dx = e.clientX - s.x, dy = e.clientY - s.y; if (!s.moved && Math.hypot(dx, dy) < 5) return; s.moved = true; setNow(fit({ r: s.at.r - dx, b: s.at.b - dy })); },
    onPointerUp: () => { const s = g.current; g.current = null; if (s?.moved) { settings.set('flow.float.at', now); setNow(null); setTimeout(() => { moved.current = false; }, 60); moved.current = true; } },
    onPointerCancel: () => { g.current = null; setNow(null); },
    onKeyDown: (e) => { const d = { ArrowLeft: [24, 0], ArrowRight: [-24, 0], ArrowUp: [0, 24], ArrowDown: [0, -24] }[e.key]; if (!d || e.target !== e.currentTarget) return; e.preventDefault(); const p = fit(at); settings.set('flow.float.at', fit({ r: p.r + d[0], b: p.b + d[1] })); }
  }, moved = useRef(false);
  return { style: () => { const p = fit(at); return { right: p.r + 'px', bottom: p.b + 'px' }; }, drag, wasDrag: () => moved.current };
}

export default function FloatBody() {
  // 在編輯器裡先收成一小顆，才不會蓋住右邊的設定；按一下照樣能展開
  const w = useWatch(), editing = (route.value.id === 'flow' && route.value.path[0] === 'edit') || !!split.value?.startsWith('#/flow/edit/'), [big, setBig] = useState(false), small = settings.get('flow.float.small', false) || (editing && !big), box = useRef(), m = useMove(box), setSmall = (v) => { setBig(!v); if (!editing || !v) settings.set('flow.float.small', v); }, [, paint] = useState(0);
  useEffect(() => { paint((n) => n + 1); }, [small]);                               // 大小變了，重新算一次會不會超出畫面
  const here = route.value.id === 'flow' && ['', 'run', 'runs', 'quick', 'doctor'].includes(route.value.path[0] || '');
  useOnScreen(pinned.value || here || small ? [] : [...w.going, ...w.done].map((r) => r.id));
  if (pinned.value || here) return null;                                            // 已經在獨立小窗，或這一頁本來就看得到正在跑的
  const asks = w.going.filter((r) => r.status === 'approval').length, words = wordsOf(w), [a, b] = w.going.length ? w.going.map(doneCount).reduce((s, x) => [s[0] + x[0], s[1] + x[1]], [0, 0]) : [0, 1];
  const options = (e) => menu(e.currentTarget, [{ label: '打開自動化', icon: 'workflow', run: () => go('#/flow') }, { label: '快捷執行', icon: 'layout-grid', run: () => go('#/flow/quick') }, canPin && { label: '變成置頂的小窗', icon: 'app-window', hint: '切到別的程式也看得到', run: pin }, { label: '回到角落', icon: 'pin', run: () => settings.set('flow.float.at', null) }, '-', { label: '以後不要出現', icon: 'eye-closed', run: () => { settings.set('flow.float', 'off'); toast('浮窗不會再出現', { action: { label: '去設定', run: () => go('#/flow/settings') } }); } }]);
  if (small) return html`<div ref=${box} class="fs-puck" style=${m.style()}><button type="button" aria-label=${`${words}，打開浮窗`} ...${m.drag} onClick=${() => { if (!m.wasDrag()) setSmall(false); }}><${Ring} value=${w.going.length ? Math.max(0.05, a / (b || 1)) : 0} size=${56} width=${3}><${Face} mood=${moodOf(w)} size=${36} /></${Ring}>${asks > 0 && html`<em>${asks}</em>`}</button></div>`;
  return html`<aside ref=${box} class=${cx('fs-float', asks && 'is-ask')} style=${m.style()} aria-label="自動化浮窗"><header ...${m.drag} tabindex="0" role="group" aria-label="拖曳可以移動，也可以按方向鍵"><${Face} mood=${moodOf(w)} size=${30} /><b aria-live="polite">${words}</b><span data-still><${IconBtn} n="dots-three" size="s" label="更多" onClick=${options} /><${IconBtn} n="minus" size="s" label="收成一小顆" onClick=${() => setSmall(true)} /><${IconBtn} n="x" size="s" label="先關掉" onClick=${() => { if (settings.peek('flow.float', 'auto') === 'always') { settings.set('flow.float', 'auto'); toast('改成有事才出現'); } shut.value = true; }} /></span></header><${Rows} w=${w} /></aside>`;
}
