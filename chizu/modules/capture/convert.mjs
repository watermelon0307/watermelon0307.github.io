// 壓縮與轉檔：左右拉那條線比一比壓完的樣子，滿意再存。全部在這台裝置上做。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import {
  Page,
  Btn,
  Field,
  Seg,
  Select,
  Slider,
  Empty,
  toast,
  download,
  pickFiles,
  useFileDrop,
  cx, loadCSS,
} from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { blobs } from '../../core/blobs.mjs';
import { usePane } from '../../core/router.mjs';
import { TYPES, readImage, freeImage, shrink } from '../toolbox/logic/canvas.mjs';
import { zip } from '../../fmt/zip.mjs';
import { addShot, isImage } from './data.mjs';
import { sizeOf } from './send.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const EXT = { webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png' };
/** 壓一張。kb 有給就自己找剛好小於這個大小的畫質；真的壓不到就連尺寸一起縮 */
export async function squeeze(p, { type, quality = 0.8, max = 0, kb = 0 }) {
  if (!kb) return shrink(p, { type, quality, max });
  const goal = kb * 1024,
    full = max || Math.max(p.w, p.h);
  let side = full,
    best = null;
  for (let round = 0; round < 6; round++) {
    if (type === 'image/png') {
      const r = await shrink(p, { type, max: side });
      if (r.blob.size <= goal) return r;
      best = r;
    } else {
      let lo = 0.3,
        hi = 0.95,
        ok = null;
      for (let i = 0; i < 6; i++) {
        const q = (lo + hi) / 2,
          r = await shrink(p, { type, quality: q, max: side });
        if (r.blob.size <= goal) {
          ok = r;
          lo = q;
        } else {
          hi = q;
          best = r;
        }
      }
      if (ok) return ok;
    }
    side = Math.round(side * Math.min(0.85, Math.sqrt(goal / best.blob.size)));
  }
  return best;
}
const LOOK = { type: 'image/webp', by: 'quality', quality: 0.8, kb: 500, max: 0 },
  nameWith = (name, type) =>
    `${String(name || '圖片').replace(/\.[^.]+$/, '')}.${TYPES.find((t) => t.v === type)?.ext || 'png'}`;

export default function Convert({ query }) {
  const pane = usePane(),
    box = useRef(),
    [list, setList] = useState([]),
    [at, setAt] = useState(0),
    // 「把照片壓到 500 KB」帶著大小進來：先照那個大小做，不改他平常的設定
    [o, setO] = useState({ ...LOOK, ...settings.peek('capture.convert', {}), ...(+query.kb > 0 && { by: 'size', kb: +query.kb }) }),
    [out, setOut] = useState({}),
    [busy, setBusy] = useState(false),
    turn = useRef(0),
    put = (p) => {
      const n = { ...o, ...p };
      setO(n);
      settings.set('capture.convert', n);
    };
  const add = async (files) => {
    const made = [];
    for (const f of [...(files || [])].filter(isImage)) {
      try {
        made.push(await readImage(f));
      } catch (e) {
        toast(`「${f.name || '圖片'}」${e.message}`, { tone: 'bad' });
      }
    }
    setList((l) => [...l, ...made]);
  };
  useEffect(() => {
    (async () => {
      const s = query.id && store.peek(query.id),
        b = s && (await blobs.blob(s.blobId));
      if (b) add([new File([b], s.fileName || s.title, { type: b.type })]);
    })();
    return () =>
      setList((l) => {
        l.forEach(freeImage);
        return l;
      });
  }, []);
  useFileDrop(box, ({ files }) => add(files));
  useEffect(() => {
    const mine = ++turn.current,
      t = setTimeout(async () => {
        for (const p of list) {
          let r;
          try {
            r = await squeeze(p, { ...o, kb: o.by === 'size' ? o.kb : 0 });
          } catch (e) {
            r = { error: e.message };
          }
          if (mine !== turn.current) return;
          setOut((x) => {
            x[p.id]?.url && URL.revokeObjectURL(x[p.id].url);
            return { ...x, [p.id]: r.blob ? { ...r, url: URL.createObjectURL(r.blob) } : r };
          });
        }
      }, 180);
    return () => clearTimeout(t);
  }, [list, o]);
  const ask = async () => add(await pickFiles({ accept: 'image/*', multiple: true }));
  if (!list.length)
    return html`<${Page} title="壓縮轉檔" back=${() => pane.go('#/capture')}><div ref=${box} class="cp-fill"><${Empty} icon="shrink" title="選要壓小的圖片" text="可以一次很多張，圖不會離開這台裝置。" action=${html`<${Btn} kind="primary" icon="images" onClick=${ask}>選圖片</${Btn}>`} /></div></${Page}>`;
  const p = list[Math.min(at, list.length - 1)],
    r = out[p.id],
    ready = list.filter((x) => out[x.id]?.blob),
    sum = (f) => ready.reduce((n, x) => n + f(x), 0),
    before = sum((x) => x.size),
    after = sum((x) => out[x.id].blob.size),
    save = async () => {
      setBusy(true);
      try {
        if (ready.length === 1) download(r.blob, nameWith(p.name, r.blob.type), r.blob.type);
        else {
          const files = {};
          for (const x of ready) {
            let n = nameWith(x.name, out[x.id].blob.type),
              i = 2;
            while (files[n]) n = n.replace(/(-\d+)?(\.\w+)$/, `-${i++}$2`);
            files[n] = new Uint8Array(await out[x.id].blob.arrayBuffer());
          }
          download(zip(files), '壓好的圖片.zip', 'application/zip');
        }
      } catch (e) {
        toast(e.message, { tone: 'bad' });
      }
      setBusy(false);
    };
  const keep = async () => {
    for (const x of ready) await addShot(out[x.id].blob, { by: 'file', name: nameWith(x.name, out[x.id].blob.type) });
    toast(`放進檔案了（${ready.length} 張）`, { action: { label: '去看', run: () => pane.go('#/files') } });
  };
  return html`<${Page} title="壓縮轉檔" back=${() => pane.go('#/capture')} wide actions=${html`<${Btn} icon="plus" onClick=${ask}>再加</${Btn}>`}><div class="cp-conv" ref=${box}><div>
      <${Compare} p=${p} r=${r} />${list.length > 1 && html`<div class="cp-strip2">${list.map((x, i) => html`<button type="button" key=${x.id} class=${x === p ? 'is-on' : ''} aria-label=${x.name} onClick=${() => setAt(i)}><img src=${x.url} alt="" /></button>`)}</div>`}</div>
    <div class="cz-form cp-side"><div class="cp-saved"><b>${ready.length ? (after < before ? `省下 ${Math.round((1 - after / before) * 100)}%` : '沒有變小') : '正在壓…'}</b><span>${ready.length ? `${sizeOf(before)} → ${sizeOf(after)}` : sizeOf(before)}</span></div>
      <${Field} label="格式"><${Seg} block label="格式" value=${o.type} options=${TYPES.map(({ v, label }) => ({ v, label }))} onChange=${(type) => put({ type })} /></${Field}>
      <${Field} label="怎麼壓"><${Seg} block label="怎麼壓" value=${o.by} options=${[
        { v: 'quality', label: '看畫質' },
        { v: 'size', label: '看大小' },
      ]} onChange=${(by) => put({ by })} /></${Field}>
      ${o.by === 'size' ? html`<${Field} label="每張不超過"><${Seg} block label="每張不超過" value=${o.kb} options=${[...new Set([200, 500, 1024, 2048, o.kb])].sort((a, b) => a - b).map((v) => ({ v, label: v < 1024 ? `${v} KB` : `${+(v / 1024).toFixed(1)} MB` }))} onChange=${(kb) => put({ kb })} /></${Field}>` : o.type !== 'image/png' && html`<${Field} label="畫質"><${Slider} label="畫質" min=${30} max=${100} value=${Math.round(o.quality * 100)} format=${(v) => v + '%'} onChange=${(v) => put({ quality: v / 100 })} /></${Field}>`}
      <${Field} label="最長邊"><${Select} label="最長邊" value=${o.max} onChange=${(max) => put({ max })} options=${[
        { v: 0, label: '不縮小' },
        { v: 2560, label: '2560 點' },
        { v: 1920, label: '1920 點' },
        { v: 1280, label: '1280 點' },
        { v: 800, label: '800 點' },
      ]} /></${Field}>
      ${r?.error && html`<p class="cz-err">${r.error}</p>`}<${Btn} kind="primary" size="l" block icon="download" busy=${busy} disabled=${!ready.length} onClick=${save}>${ready.length > 1 ? `下載 ${ready.length} 張` : '下載'}</${Btn}><${Btn} kind="plain" block disabled=${!ready.length} onClick=${() => keep().catch((e) => toast(e.message, { tone: 'bad' }))}>放進檔案</${Btn}></div></div></${Page}>`;
}
/** 拉中間的線比較：左邊原圖、右邊壓過的 */
function Compare({ p, r }) {
  const [x, setX] = useState(50),
    area = useRef(),
    move = (e) => {
      if (e.type === 'pointermove' && !e.buttons) return;
      const b = area.current.getBoundingClientRect();
      setX(Math.max(2, Math.min(98, ((e.clientX - b.left) / b.width) * 100)));
    };
  return html`<div class=${cx('cp-cmp', !r?.url && 'is-wait')} ref=${area} style=${{ aspectRatio: `${p.w} / ${p.h}`, '--x': x + '%', '--r': p.w / p.h }} onPointerDown=${(
    e,
  ) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    move(e);
  }} onPointerMove=${move}><img src=${p.url} alt="原圖" draggable=${false} />${r?.url && html`<img class="is-new" src=${r.url} alt="壓過的" draggable=${false} />`}<i role="slider" tabindex="0" aria-label="比較的位置" aria-valuenow=${Math.round(x)} aria-valuemin="0" aria-valuemax="100" onKeyDown=${(
    e,
  ) => {
    const d = { ArrowLeft: -4, ArrowRight: 4 }[e.key];
    if (d) {
      e.preventDefault();
      setX((v) => Math.max(2, Math.min(98, v + d)));
    }
  }} /><span>原圖 ${sizeOf(p.size)}</span><span>${r?.blob ? `${r.w} × ${r.h}・${sizeOf(r.blob.size)}` : '…'}</span></div>`;
}
