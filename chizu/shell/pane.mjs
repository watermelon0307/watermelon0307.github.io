// 一格畫面：載入模組、轉場、記住捲動位置。單獨一格和分割的每一格都是它。
import { html, useState, useEffect, useLayoutEffect, useRef, useMemo } from '../core/lib.mjs';
import { modules, isOn, setOn, regSig } from '../core/registry.mjs';
import { PaneCtx, parseHash, dirOf, go, goBack, HOME } from '../core/router.mjs';
import { Guard, Empty, Btn, Skeleton } from '../core/ui.mjs';
import { loadCSS, stylesReady, cx } from '../core/ui/hooks.mjs';
import { store } from '../core/store.mjs';
import { booting } from './state.mjs';

const views = new Map(), scrolls = new Map();
export async function loadView(id) {
  if (views.has(id)) return views.get(id);
  const m = modules.get(id); if (!m) return null;
  const css = m.base && !m.noStyle ? loadCSS(new URL('./style.css', m.base).href) : null;
  const mod = m.load ? await m.load() : await import(new URL('./view.mjs', m.base).href); await css; await stylesReady(1500);   // 這一頁用到別的模組的畫面時，也等它們的樣式
  const v = mod.default || mod; views.set(id, v); return v;
}
const sizeOf = (w) => (w < 600 ? 'narrow' : w < 960 ? 'mid' : 'wide');

// k 是這一格的代號，id 是模組看到的名字（主畫面是 'main'），split 是現在有沒有分割
export function Pane({ hash, k = 'a', id = 'main', split = false }) {
  regSig.value; const r = parseHash(hash || HOME), m = modules.get(r.id), box = useRef(), [{ w, h }, setSize] = useState(() => ({ w: typeof innerWidth === 'undefined' ? 1200 : innerWidth, h: 0 })), [bad, setBad] = useState(null);
  // 高度只有分割時才量：手機的網址列一伸一縮高度就變，不能每次都重畫整頁
  useLayoutEffect(() => { const el = box.current; if (!el) return; const read = () => setSize((o) => { const n = { w: el.clientWidth, h: split ? el.clientHeight : 0 }; return o.w === n.w && o.h === n.h ? o : n; }); read(); const ro = new ResizeObserver(read); ro.observe(el); return () => ro.disconnect(); }, [split]);
  const [tries, again] = useState(0), [, arrived] = useState(0);
  // 畫面照網址直接查 views，不另外存一份：兩個模組共用同一個元件時，存在 state 裡會以為沒有變而不重畫
  const View = views.get(r.id) || null, err = !View && bad?.id === r.id ? bad.e : null;
  useEffect(() => { if (views.has(r.id) || !m) return; let live = true; setBad(null); loadView(r.id).then(() => { if (live) arrived((n) => n + 1); }, (e) => { console.error(e); if (live) setBad({ id: r.id, e }); }); return () => { live = false; }; }, [r.id, !!m, tries]);
  // 在哪一格按的，就換哪一格、退哪一格
  const pane = useMemo(() => ({ id, k, split, width: w, height: h, size: sizeOf(w), go: (to, o = {}) => go(to, { ...o, pane: k }), back: () => goBack(k) }), [id, k, split, sizeOf(w), Math.round(w / 40), Math.round(h / 40)]);
  // 返回時回到剛剛看的位置
  const key = k + r.hash, dir = dirOf(k);
  useLayoutEffect(() => { const y = dir === 'back' ? scrolls.get(key) : 0; if (!y || !View) return; let n = 0; const set = () => { const el = box.current?.querySelector('.cz-pb'); if (el) { el.scrollTop = y; if (Math.abs(el.scrollTop - y) > 2 && n++ < 12) requestAnimationFrame(set); } }; set(); }, [key, !!View]);
  const off = m && !isOn(r.id), shut = r.id !== 'spaces' && r.path.some((x) => store.veiled(store.peek(x)));
  let body;
  if (off) body = html`<div class="cz-page"><${Empty} icon=${m.icon} title=${`「${m.name}」目前收起來了`} text="資料都還在，打開就能接著用。" action=${html`<${Btn} kind="primary" onClick=${() => setOn(m.id, true)}>打開「${m.name}」</${Btn}>`} /></div>`;
  else if (shut) body = html`<div class="cz-page"><${Empty} icon="lock-keyhole" title="這裡鎖著" text="這是上鎖的空間裡的內容。" action=${html`<${Btn} onClick=${() => pane.go('#/spaces?open=' + encodeURIComponent(r.hash))}>打開</${Btn}>`} /></div>`;
  else if (err) body = html`<div class="cz-page"><${Empty} icon="cloud-slash" title="這一頁沒有載入成功" text=${navigator.onLine ? '可能是網路中斷了一下，再試一次看看。' : '現在離線，而這一頁還沒有下載過。連上網路後打開一次，之後離線也能用。'} action=${html`<${Btn} icon="arrow-clockwise" onClick=${() => again((n) => n + 1)}>再試一次</${Btn}>`} /></div>`;
  else if (!m && !booting.value) body = html`<div class="cz-page"><${Empty} icon="compass" title="沒有這一頁" text="網址可能打錯，或這個功能已經移走了。" action=${html`<${Btn} onClick=${() => pane.go(HOME)}>回今日</${Btn}>`} /></div>`;
  else if (View) body = html`<${Guard} key=${r.id} name=${m.name}><${View} path=${r.path} query=${r.query} hash=${r.hash} pane=${pane} /></${Guard}>`;
  else body = html`<div class="cz-page sh-wait"><${Skeleton} lines=${6} /></div>`;
  return html`<${PaneCtx.Provider} value=${pane}><section class=${cx('sh-pane', 'p-' + r.id)} data-size=${pane.size} data-dir=${dir} style=${split && h ? { '--pane-h': h + 'px' } : undefined} aria-label=${m?.name} ref=${box} onScrollCapture=${(e) => { if (e.target.classList?.contains('cz-pb')) scrolls.set(key, e.target.scrollTop); }}><div class="sh-view" key=${off || err || !View ? 'x' + r.id : r.id}>${body}</div></section></${PaneCtx.Provider}>`;
}
