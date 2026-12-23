// 接長截圖：選好幾張有重疊的圖，自動接成一張；接不準的地方可以自己挪幾點。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { Page, Btn, IconBtn, Empty, Spinner, toast, pickFiles, useFileDrop } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { shortId } from '../../core/id.mjs';
import { toCanvas, newCanvas } from '../../ocr/image.mjs';
import { toGray } from '../../ocr/pixels.mjs';
import { linesOf, join, plan } from './stitch.mjs';
import { addShot, isImage } from './data.mjs';

const AREA = 16e6; // iPhone 的畫布再大就畫不出來
/** 一批檔案 → 一樣寬的畫布與每一列的樣子 */
export async function loadParts(files) {
  const raw = [];
  for (const f of files) raw.push(await toCanvas(f, { max: 6000 }));
  const widths = raw.map((r) => r.canvas.width).sort((a, b) => a - b),
    W = Math.min(widths[Math.floor(widths.length / 2)], 1440);
  return raw.map(({ canvas }) => {
    const h = Math.round((canvas.height * W) / canvas.width),
      c = newCanvas(W, h),
      g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(canvas, 0, 0, W, h);
    return { id: shortId(6), c, lines: linesOf(toGray(g.getImageData(0, 0, W, h))) };
  });
}
export const joinsOf = (list) => list.slice(1).map((p, i) => join(list[i].lines, p.lines));
export function draw(list, joins, nudge = [], limit = AREA) {
  const p = plan(
      list.map((x) => x.c.height),
      joins,
      nudge,
    ),
    W = list[0].c.width,
    k = Math.min(1, Math.sqrt(limit / (W * p.height)), 32000 / p.height),
    out = newCanvas(W * k, p.height * k),
    g = out.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, out.width, out.height);
  for (const x of p.parts) g.drawImage(list[x.i].c, 0, x.from, W, x.h, 0, x.y * k, W * k, x.h * k);
  return { canvas: out, plan: p, k };
}
export default function Long() {
  const pane = usePane(),
    box = useRef(),
    view = useRef(),
    [list, setList] = useState([]),
    [nudge, setNudge] = useState([]),
    [busy, setBusy] = useState(''),
    joins = joinsOf(list),
    made = useRef(null);
  const add = async (files) => {
    const l = [...(files || [])].filter(isImage);
    if (!l.length) return;
    setBusy('load');
    try {
      const p = await loadParts(
        l.sort((a, b) => a.lastModified - b.lastModified || a.name.localeCompare(b.name, undefined, { numeric: true })),
      );
      setList((x) => [...x, ...p]);
      setNudge([]);
    } catch (e) {
      toast(e.message, { tone: 'bad' });
    }
    setBusy('');
  };
  useFileDrop(box, ({ files }) => add(files));
  useEffect(() => {
    if (list.length < 2 || !view.current) return;
    const d = draw(list, joins, nudge);
    made.current = d;
    d.canvas.setAttribute('role', 'img');
    d.canvas.setAttribute('aria-label', '接好的長圖');
    view.current.replaceChildren(d.canvas);
  }, [list, nudge]);
  const ask = async () => add(await pickFiles({ accept: 'image/*', multiple: true })),
    swap = (i, d) => {
      const l = [...list];
      [l[i], l[i + d]] = [l[i + d], l[i]];
      setList(l);
      setNudge([]);
    },
    save = async () => {
      setBusy('save');
      try {
        const o = await addShot(made.current.canvas, { by: 'long' });
        pane.go('#/capture/edit/' + o.id);
      } catch (e) {
        toast(e.message, { tone: 'bad' });
        setBusy('');
      }
    };
  if (list.length < 2)
    return html`<${Page} title="接長截圖" back=${() => pane.go('#/capture')}><div ref=${box} class="cp-fill">${busy ? html`<${Spinner} />` : html`<${Empty} icon="gallery-vertical" title=${list.length ? '再選一張接在下面' : '選好幾張連在一起的截圖'} text="一邊往下捲一邊截，前後留一點重疊，就能自動接好。" action=${html`<${Btn} kind="primary" icon="images" onClick=${ask}>選圖片</${Btn}>`} />`}</div></${Page}>`;
  const miss = joins.filter((j) => !j).length;
  return html`<${Page} title="接長截圖" back=${() => pane.go('#/capture')} wide actions=${html`<${IconBtn} n="plus" label="再加幾張" onClick=${ask} /><${Btn} kind="primary" busy=${busy === 'save'} onClick=${save}>接好了</${Btn}>`}><div class="cp-long" ref=${box}>
    <div class="cp-longview" ref=${view} /><ol class="cp-parts">${list.map(
      (
        p,
        i,
      ) => html`<li key=${p.id}><${Thumb} c=${p.c} /><div><b>第 ${i + 1} 張</b><span><${IconBtn} n="arrow-up" size="s" label="往上移" disabled=${!i} onClick=${() => swap(i, -1)} /><${IconBtn} n="arrow-down" size="s" label="往下移" disabled=${i === list.length - 1} onClick=${() => swap(i, 1)} /><${IconBtn} n="x" size="s" label="拿掉這張" onClick=${() => {
        setList(list.filter((x) => x !== p));
        setNudge([]);
      }} /></span></div>
      ${
        i < list.length - 1 &&
        html`<p class=${joins[i] ? '' : 'is-off'}><span>${joins[i] ? '接好了' : '找不到重疊，直接接著'}</span><${IconBtn} n="chevron-up" size="s" label="下面那張往上挪" onClick=${() =>
          setNudge((n) => {
            const l = [...n];
            l[i] = (l[i] || 0) - (joins[i] ? 1 : 8);
            return l;
          })} /><${IconBtn} n="chevron-down" size="s" label="下面那張往下挪" onClick=${() =>
          setNudge((n) => {
            const l = [...n];
            l[i] = (l[i] || 0) + (joins[i] ? 1 : 8);
            return l;
          })} /></p>`
      }</li>`,
    )}</ol>${miss > 0 && html`<p class="cp-hint cp-miss">有 ${miss} 個地方找不到重疊。順序不對的話，用箭頭換一下。</p>`}</div></${Page}>`;
}
function Thumb({ c }) {
  const r = useRef();
  useEffect(() => {
    const t = r.current,
      k = 112 / c.width;
    t.width = 112;
    t.height = Math.min(168, Math.round(c.height * k));
    t.getContext('2d').drawImage(c, 0, 0, 112, Math.round(c.height * k));
  }, [c]);
  return html`<canvas ref=${r} aria-hidden="true" />`;
}
