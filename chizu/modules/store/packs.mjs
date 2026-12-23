// 還沒安裝的外掛要看長什麼樣子：下載、讀說明書、在沙盒裡跑一次拿到畫面。看過的留在記憶體，來回逛不用重抓。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { cx, Skeleton } from '../../core/ui.mjs';
import { packOf, packBytes } from '../../ext/packs/index.mjs';
import { inspect } from '../../ext/installed.mjs';
import { draft, loadPack } from '../../ext/run.mjs';
import { feeds, download } from '../../ext/feeds.mjs';
import { cleanTree } from '../../ext/ui-check.mjs';
import { Tree } from '../../ext/ui.mjs';

const got = new Map();
export const feedItem = (id) => { for (const f of feeds()) { const i = f.items.find((x) => x.id === id); if (i) return { ...i, feed: f }; } return null; };
/** 拿到外掛的內容：第一方直接抓，訂閱的從它的網址下載並核對雜湊 */
export function fetchPack(id) {
  if (got.has(id)) return got.get(id); const p = packOf(id), f = p ? null : feedItem(id); if (!p && !f) return Promise.reject(new Error('找不到這個外掛，它可能已經從目錄拿掉了'));
  const job = (p ? packBytes(id) : download(f.url, { sha256: f.sha256 })).then(async (b) => ({ ...(await inspect(b)), from: p ? { type: 'chizu' } : { type: 'feed', url: f.url, feed: f.feed.url } })); got.set(id, job); job.catch(() => got.delete(id)); return job;
}
/** 裝好的讀自己那一份；還沒裝的去拿 */
export function usePack(id, rec, ready = true) {
  const [s, set] = useState({ pack: null, from: null, error: null }), [turn, again] = useState(0), hash = rec?.hash || '';
  useEffect(() => { if (!ready) return; let live = true; set({ pack: null, from: null, error: null }); (rec ? loadPack(rec).then((pack) => ({ pack, from: rec.from })) : fetchPack(id)).then((r) => live && set({ pack: r.pack, from: r.from, error: null }), (e) => live && set({ pack: null, from: null, error: e })); return () => { live = false; }; }, [id, hash, turn, ready]);
  return { ...s, retry: () => again((n) => n + 1) };
}

// ---------- 貨架上的小圖：真的跑一次，拿到畫面就把沙盒關掉 ----------
const shots = new Map(), line = []; let busy = 0;
function next() { while (busy < 2 && line.length) { busy++; const job = line.shift(); job().finally(() => { busy--; next(); }); } }
function shoot(id) {
  if (!shots.has(id)) shots.set(id, new Promise((ok, no) => { line.push(async () => {
    let d; try { const { pack } = await fetchPack(id), w = pack.manifest.widgets[0], sizes = w.sizes || ['m']; d = draft({ manifest: pack.manifest, code: pack.code }); const s = await d.run(); await new Promise((done) => { const t = setTimeout(() => { no(new Error('太久')); done(); }, 8000), end = (f) => (v) => { clearTimeout(t); f(v); done(); }; s.open('widget', w.id, { size: sizes.includes('s') ? 's' : 'm', cfg: {} }, { paint: end((tree) => ok(cleanTree(tree))), error: end(no), cfg() {}, update() {} }).catch(end(no)); }); } catch (e) { no(e); } finally { d?.close(); }
  }); next(); }));
  const p = shots.get(id); p.catch(() => shots.delete(id)); return p;
}
export function Shot({ id, seen = true, fallback }) {
  const [tree, set] = useState(null), [bad, fail] = useState(false); useEffect(() => { if (!seen) return; let live = true; shoot(id).then((t) => live && set(t), () => live && fail(true)); return () => { live = false; }; }, [id, seen]);
  return html`<div class=${cx('xs-shot', 'xv')} inert aria-hidden="true">${tree ? html`<${Tree} node=${tree} send=${() => {}} />` : bad ? fallback : html`<${Skeleton} lines=${3} />`}</div>`;
}
/** 捲到附近才開始 */
export function useSeen(ref) { const [on, set] = useState(false); useEffect(() => { const el = ref.current; if (!el || on) return; const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) set(true); }, { rootMargin: '200px' }); io.observe(el); return () => io.disconnect(); }, [on]); return on; }
