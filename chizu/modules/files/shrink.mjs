// 壓縮與轉檔：先拿第一張給人比前後，看得下去才整批做。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { Btn, Icon, Seg, Slider, Select, Spinner, sheet, toast, useDebounced, cx, loadCSS } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { fileOf, replaceFile, addFiles, withJob } from './data.mjs';
import { splitName, sizeText } from './types.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const EXT = { 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/png': 'png', 'image/avif': 'avif' }, KIND = [{ v: 'same', label: '原本的格式' }, { v: 'image/jpeg', label: 'JPEG' }, { v: 'image/webp', label: 'WebP' }, { v: 'image/png', label: 'PNG' }, { v: 'image/avif', label: 'AVIF' }];
const EDGE = [{ v: 0, label: '不縮小' }, { v: 3840, label: '最長邊 3840' }, { v: 2560, label: '最長邊 2560' }, { v: 1920, label: '最長邊 1920' }, { v: 1280, label: '最長邊 1280' }];
let able = null;
// 瀏覽器能不能存成這種格式只有試了才知道，不行的就不列出來
const formats = () => (able ||= (async () => { const { canvasOf, toFile } = await import('../toolbox/logic/canvas.mjs'), { c } = canvasOf(2, 2, '#fff'), ok = new Set(['same', 'image/png']); for (const t of ['image/jpeg', 'image/webp', 'image/avif']) await toFile(c, t, 0.8).then(() => ok.add(t), () => {}); return KIND.filter((k) => ok.has(k.v)); })());
const lossy = (type, src) => (type === 'same' ? src !== 'image/png' : type !== 'image/png'), percent = (a, b) => Math.round((1 - b / a) * 100);

function Shrink({ rows, close }) {
  const [kinds, setKinds] = useState([KIND[0]]), [o, setO] = useState({ type: 'same', quality: 0.8, max: 0 }), [src, setSrc] = useState(null), [out, setOut] = useState(null), [err, setErr] = useState(''), [cut, setCut] = useState(50), [near, setNear] = useState(false), [keep, setKeep] = useState(false), [busy, setBusy] = useState(false), turn = useRef(0), first = rows[0], total = rows.reduce((n, r) => n + r.size, 0);
  useEffect(() => { formats().then(setKinds); let p, live = true; (async () => { const { readImage } = await import('../toolbox/logic/canvas.mjs'); p = await readImage(await fileOf(first)); if (live) setSrc(p); else URL.revokeObjectURL(p.url); })().catch((e) => live && setErr(e.message)); return () => { live = false; if (p) URL.revokeObjectURL(p.url); }; }, []);
  const make = useDebounced(async () => { if (!src) return; const me = ++turn.current; try { const { shrink } = await import('../toolbox/logic/canvas.mjs'), r = await shrink(src, o); if (me !== turn.current) return; setErr(''); setOut((old) => { if (old) URL.revokeObjectURL(old.url); return { ...r, url: URL.createObjectURL(r.blob) }; }); } catch (e) { if (me === turn.current) setErr(e.message); } }, 160);
  useEffect(() => { make(); }, [src, o.type, o.quality, o.max]); useEffect(() => () => setOut((x) => { if (x) URL.revokeObjectURL(x.url); return null; }), []);
  const put = (p) => setO({ ...o, ...p }), less = out && percent(first.size, out.blob.size), guess = out && Math.round(total * Math.min(1, out.blob.size / first.size));
  const run = async () => {
    setBusy(true); const { readImage, shrink, freeImage } = await import('../toolbox/logic/canvas.mjs'), undo = []; let saved = 0, done = 0, big = 0, bad = 0;
    try {
      await withJob('壓縮圖片', rows.length, async ({ signal, step }) => { for (const [i, r] of rows.entries()) {
        if (signal.aborted) break; step(i, r.name); let p; try { p = await readImage(await fileOf(r)); const x = await shrink(p, o); if (o.type === 'same' && x.blob.size >= r.size * 0.97) { big++; continue; } const name = `${splitName(r.name)[0]}.${EXT[x.blob.type] === 'jpg' && r.ext === 'jpeg' ? 'jpeg' : EXT[x.blob.type]}`;
          if (keep) { const a = await addFiles([new File([x.blob], name.replace(/(\.\w+)$/, ' 壓縮$1'), { type: x.blob.type })]); if (a.undo) undo.push(() => store.undoStep(a.undo)); } else { const a = await replaceFile(r.id, x.blob, name); undo.push(a.undo); saved += a.saved; } done++; } catch { bad++; } finally { if (p) freeImage(p); }
      } });
      close(true); const said = [done && (keep ? `另外存了 ${done} 張` : saved > 0 ? `${done} 張處理好，小了 ${sizeText(saved)}` : `${done} 張轉好了`), big && `${big} 張已經夠小，沒有動`, bad && `${bad} 張讀不出來`].filter(Boolean).join('，') || '沒有動到任何圖片';
      const step = undo.length && store.addUndo('壓縮圖片', () => { for (const f of undo.reverse()) f(); }); toast(said, { icon: 'check', undo: step || undefined });
      if (!keep && saved > 0) setTimeout(() => toast('原本的圖在垃圾桶，清掉才會真的空出來', { icon: 'trash' }), 4200);
    } catch (e) { toast(e.message, { tone: 'bad' }); } finally { setBusy(false); }
  };
  return html`<div class="fx-sk"><div class="fx-sk-v"><div class=${cx('fx-sk-c', near && 'is-near')} style=${{ '--cut': cut + '%', '--r': src ? src.w / src.h : 1.5 }}>${src && html`<img src=${src.url} alt="原本的圖" draggable=${false} />`}${out && html`<img class="is-out" src=${out.url} alt="處理後的圖" draggable=${false} />`}${src && out && html`<i /><input type="range" min="0" max="100" value=${cut} aria-label="左右移動，比較前後" onInput=${(e) => setCut(+e.target.value)} />`}${!out && !err && html`<${Spinner} />`}${err && html`<p>${err}</p>`}</div>
      <div class="fx-sk-n"><span>原本<b>${sizeText(first.size)}</b><small>${src ? `${src.w} × ${src.h}` : ''}</small></span><${Icon} n="arrow-right" /><span>處理後<b>${out ? sizeText(out.blob.size) : '…'}</b><small>${out ? `${out.w} × ${out.h}` : ''}</small></span>${out && html`<em class=${less > 0 ? 'is-ok' : 'is-more'}>${less > 0 ? `小了 ${less}%` : less < 0 ? `大了 ${-less}%` : '差不多'}</em>`}<${Btn} size="s" icon=${near ? 'zoom-out' : 'zoom-in'} onClick=${() => setNear(!near)}>${near ? '看整張' : '看細節'}</${Btn}></div></div>
    <div class="cz-form fx-sk-o"><div class="fx-two"><label class="fx-rn-f"><span>格式</span><${Select} label="格式" value=${o.type} options=${kinds} onChange=${(type) => put({ type })} /></label><label class="fx-rn-f"><span>尺寸</span><${Select} label="尺寸" value=${o.max} options=${EDGE} onChange=${(max) => put({ max })} /></label></div>
      ${lossy(o.type, first.mime) ? html`<div class="fx-rn-f"><span>畫質</span><${Slider} label="畫質" min=${30} max=${95} step=${5} value=${Math.round(o.quality * 100)} onChange=${(v) => put({ quality: v / 100 })} format=${(v) => v} /></div>` : html`<p class="fx-quiet">PNG 不會失真，檔案通常比較大。照片存成 JPEG 或 WebP 會小很多。</p>`}
      <div class="fx-rn-f"><span>做完之後</span><${Seg} block label="做完之後" value=${keep ? 1 : 0} options=${[{ v: 0, label: '換掉原本的' }, { v: 1, label: '另外存一份' }]} onChange=${(v) => setKeep(!!v)} /></div>${!keep && html`<p class="fx-quiet">用到這張圖的地方會一起換成新的，原本的放進垃圾桶。</p>`}
      <footer><${Btn} kind="primary" size="l" block busy=${busy} disabled=${!out || !!err} onClick=${run}>${rows.length > 1 ? `處理 ${rows.length} 張${guess && !keep && guess < total ? `，大約小 ${sizeText(total - guess)}` : ''}` : keep ? '另外存一份' : '換成這一張'}</${Btn}></footer></div></div>`;
}
export const openShrink = (rows) => { const list = rows.filter((r) => r.type === 'image' && !/^(svg|gif|ico)$/.test(r.ext)); if (!list.length) { toast('這些圖不用壓縮：向量圖和動圖要保留原樣'); return null; } return sheet(({ close }) => html`<${Shrink} rows=${list} close=${close} />`, { title: list.length > 1 ? `壓縮或轉檔 ${list.length} 張圖` : '壓縮或轉檔', sub: list.length > 1 ? `先用「${list[0].name}」試給你看` : list[0].name, size: 'l', center: true }).done; };
