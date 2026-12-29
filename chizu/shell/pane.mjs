// 一格畫面：載入模組、轉場、記住捲動位置。主畫面、右邊分割、浮動視窗都用它。
import { html, useState, useEffect, useLayoutEffect, useRef, useMemo } from '../core/lib.mjs';
import { modules, isOn, setOn, regSig } from '../core/registry.mjs';
import { hubAt } from '../core/entries.mjs';
import { PaneCtx, parseHash, direction, go, goBack, closeSplit, HOME } from '../core/router.mjs';
import { Guard, Empty, Btn, Skeleton, ReloadBtn } from '../core/ui.mjs';
import { loadCSS, cx } from '../core/ui/hooks.mjs';
import { canRetryModule, retryModule, failedDownload } from '../modules/index.mjs';
import { booting } from './state.mjs';

const views = new Map(), scrolls = new Map(), failedViews = new Map();
export const viewReady = id => views.has(id);
async function importView(m) {
  if (m.load) return m.load();
  const url = new URL('./view.mjs', m.base);
  // 和模組入口一樣，重試時避開瀏覽器記住的失敗網址。路徑只由已註冊的模組提供。
  const attempt = failedViews.get(m.id) || 0;
  if (attempt) url.searchParams.set('retry', attempt);
  try { return await import(url.href); }
  catch (e) {
    if (failedDownload(e)) failedViews.set(m.id, attempt + 1);
    throw e;
  }
}
export async function loadView(id) {
  if (views.has(id)) return views.get(id);
  const m = modules.get(id); if (!m) return null;
  const css = m.base && !m.noStyle ? loadCSS(new URL('./style.css', m.base).href) : null;
  const mod = await importView(m); await css;
  failedViews.delete(id);
  const v = mod.default || mod; views.set(id, v); return v;
}
// 舊網址與別名（例 #/ai → #/agents）照樣打得開
const known = (r) => { if (modules.has(r.id)) return r; for (const m of modules.values()) if (m.alias?.includes(r.id)) return { ...r, id: m.id, hash: '#/' + m.id + r.hash.slice(2 + r.id.length) }; return r; };
const sizeOf = (w) => (w < 600 ? 'narrow' : w < 960 ? 'mid' : 'wide');

function Unavailable({ id, retry }) {
  const [busy, setBusy] = useState(false);
  const [stuck, setStuck] = useState(false);
  // 換入口網址只能修復入口本身。若其靜態相依檔仍失敗，保留原頁重試並提供整頁載入。
  const refresh = stuck || failedViews.get(id) > 1;
  async function reconnect() {
    if (retry) return retry();
    setBusy(true);
    try { await retryModule(id); }
    catch (e) { setStuck(true); console.error(`模組「${id}」仍無法載入`, e); }
    finally { setBusy(false); }
  }
  return html`<div class="cz-page"><${Empty} icon="cloud-slash" title="這一頁沒有載入成功"
    text=${refresh ? '確認連線後再試一次。若仍無法開啟，可以重新載入整頁。' : navigator.onLine ? '可能是網路中斷了一下，再試一次看看。' : '這一頁還沒有下載完成，請連上網路後再試一次。'}
    action=${html`<${Btn} icon="arrow-clockwise" busy=${busy} onClick=${reconnect}>再試一次</${Btn}>
      ${refresh && html`<${ReloadBtn} kind="plain" disabled=${busy}>重新載入整頁</${ReloadBtn}>`}`} /></div>`;
}

// The shell can hide an entire iframe with display:none. CSS restarts a
// finished animation when that same document is shown again. Remember only
// the completed entrance on this DOM node, not a route or a user's content.
function arrived(event) {
  if (event.target === event.currentTarget && /^sh-(in|back|fade|rise)$/.test(event.animationName))
    event.currentTarget.setAttribute('data-arrived', '');
}

export function Pane({ hash, id = 'main', onHash }) {
  const r = known(parseHash(hash || HOME)), m = modules.get(r.id);
  // 輸入列先開好時，只在其餘模組全部到齊後重畫一次。小工具和快捷鍵各自追蹤註冊進度。
  if (m && (r.id === 'today' || r.id === 'chat' || r.id === 'ledger' || (r.id === 'notes' && !r.path.length && r.query.view === 'memo'))) booting.value;
  else regSig.value;
  const box = useRef(), back = useRef([]), [w, setW] = useState(typeof innerWidth === 'undefined' ? 1200 : innerWidth), [View, setView] = useState(() => views.get(r.id) || null), [err, setErr] = useState(null), [shown, setShown] = useState(r.id);   // 兩頁可能共用同一個元件，只換 View 不會重畫
  useLayoutEffect(() => { const el = box.current; if (!el) return; setW(el.clientWidth); const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); return () => ro.disconnect(); }, []);
  const [tries, again] = useState(0);
  useEffect(() => { let live = true; setErr(null); const hit = views.get(r.id); if (hit) { setShown(r.id); setView(() => hit); return; } if (!m) return; const t = setTimeout(() => live && setView(null), 160); loadView(r.id).then((v) => { clearTimeout(t); if (live) { setShown(r.id); setView(() => v); } }, (e) => { clearTimeout(t); console.error(e); if (live) setErr(e); }); return () => { live = false; clearTimeout(t); }; }, [r.id, !!m, tries]);
  // 分割畫面自己記得走過哪裡，返回時不影響左邊
  const pane = useMemo(() => {
    const hub = hubAt(r);                                                          // 合併的功能在標題旁邊切換
    if (id === 'main') return { id, go, back: goBack, width: w, size: sizeOf(w), hub };
    return { id, hub, width: w, size: sizeOf(w), go: (h, o = {}) => { if (o.tab) return go(h, o); back.current.push(hash); onHash?.(h); }, back: () => { const h = back.current.pop(); if (h) onHash?.(h); else closeSplit(); } };
  }, [id, hash, sizeOf(w), Math.round(w / 40)]);
  // 返回時回到剛剛看的位置
  const key = id + r.hash;
  useLayoutEffect(() => {
    box.current?.firstElementChild?.removeAttribute('data-arrived');
  }, [key]);
  useLayoutEffect(() => { const y = direction.peek() === 'back' ? scrolls.get(key) : 0; if (!y || !View) return; let n = 0; const set = () => { const el = box.current?.querySelector('.cz-pb'); if (el) { el.scrollTop = y; if (Math.abs(el.scrollTop - y) > 2 && n++ < 12) requestAnimationFrame(set); } }; set(); }, [key, !!View]);
  const ready = View && shown === r.id, off = m && !m.hidden && !isOn(r.id);
  let body;
  if (off) body = html`<div class="cz-page"><${Empty} icon=${m.icon} title=${`「${m.name}」目前收起來了`} text="資料都還在，打開就能接著用。" action=${html`<${Btn} kind="primary" onClick=${() => setOn(m.id, true)}>打開「${m.name}」</${Btn}>`} /></div>`;
  else if (err) body = html`<${Unavailable} key=${r.id} id=${r.id} retry=${() => again(n => n + 1)} />`;
  else if (!m && canRetryModule(r.id)) body = html`<${Unavailable} key=${r.id} id=${r.id} />`;
  else if (!m && !booting.value) body = html`<div class="cz-page"><${Empty} icon="compass" title="沒有這一頁" text="網址可能打錯，或這個功能已經移走了。" action=${html`<${Btn} onClick=${() => pane.go(HOME)}>回今日</${Btn}>`} /></div>`;
  else if (ready) body = html`<${Guard} key=${r.id} name=${m.name}><${View} path=${r.path} query=${r.query} hash=${r.hash} pane=${pane} /></${Guard}>`;
  else if (r.id === 'ledger') body = html`<div class="le-start" role="status">正在開啟小金庫</div>`;
  else body = html`<div class="cz-page sh-wait"><${Skeleton} lines=${6} /></div>`;
  return html`<${PaneCtx.Provider} value=${pane}><section class=${cx('sh-pane', 'p-' + r.id)} data-size=${pane.size} data-dir=${direction.value} aria-label=${m?.name} ref=${box} onScrollCapture=${(e) => { if (e.target.classList?.contains('cz-pb')) scrolls.set(key, e.target.scrollTop); }}><div class="sh-view" onAnimationEnd=${arrived} key=${off || err || !ready ? 'x' + r.id : r.id}>${body}</div></section></${PaneCtx.Provider}>`;
}
