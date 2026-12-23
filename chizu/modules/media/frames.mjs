// 關鍵畫面：找出換畫面的地方，可以讀上面的字（投影片、程式碼、菜單）、排成參考頁、放進筆記。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { Btn, Empty, Icon, IconBtn, Img, Note, Page, Progress, cx, download, lightbox, menu, sheet, toast } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { usePane } from '../../core/router.mjs';
import { addMark, fileOf, patch } from './data.mjs';
import { clock } from './logic.mjs';
import { contactSheet, safe } from './outputs.mjs';
import { describeImage, readImageText } from './see.mjs';

export default function Frames({ mediaId }) {
  const o = store.get(mediaId),
    pane = usePane();
  return o
    ? html`<${Inner} key=${mediaId} o=${o} pane=${pane} />`
    : html`<${Page} title="關鍵畫面" back><${Empty} icon="video-off" title="找不到這段影音" action=${html`<${Btn} onClick=${() => pane.go('#/media')}>回影音庫</${Btn}>`} /></${Page}>`;
}
function Inner({ o, pane }) {
  const list = o.frames || [],
    [on, setOn] = useState(() => new Set()),
    [run, setRun] = useState(null),
    [bad, setBad] = useState(''),
    stop = useRef(),
    flip = (t) =>
      setOn((s) => {
        const n = new Set(s);
        if (!n.delete(t)) n.add(t);
        return n;
      }),
    textAt = (t) => (o.screen || []).find((s) => Math.abs(s.t - t) < 0.2),
    picked = list.filter((x) => on.has(x.t)),
    target = picked.length ? picked : list;
  useEffect(() => () => stop.current?.abort(), []);
  const work = async (name, fn) => {
    setBad('');
    stop.current = new AbortController();
    setRun({ name, k: 0 });
    try {
      await fn(stop.current.signal, (k) => setRun({ name, k }));
    } catch (e) {
      if (e.name !== 'AbortError') setBad(e.message || '沒有做成功，再試一次。');
    }
    setRun(null);
  };
  const find = () =>
    work('正在看整支影片', async (signal, step) => {
      const V = await import('./engine/video.mjs'),
        f = await fileOf(o),
        s = await V.scenes(f, { max: 24, signal, onProgress: (k) => step(k * 0.7) }),
        made = [];
      await V.snaps(
        f,
        s.map((x) => x.t),
        async (c, t) => {
          made.push({ t, image: await blobs.put(await V.toBlob(c, 'image/jpeg', 0.86), { name: `${o.title} ${clock(t)}.jpg` }) });
        },
        { width: 1280, signal, onProgress: (k) => step(0.7 + k * 0.3) }
      );
      setOn(new Set());
      patch(o.id, { frames: made }, '找關鍵畫面');
    });
  const each = (name, fn) =>
    work(name, async (signal, step) => {
      const got = [...(o.screen || [])];
      let n = 0,
        by = '';
      for (const x of target) {
        signal.throwIfAborted();
        const r = await fn(await blobs.blob(x.image), signal, (k) => step((n + k) / target.length));
        by = r.by || by;
        if (r.text || r.look) {
          const i = got.findIndex((s) => Math.abs(s.t - x.t) < 0.2);
          if (i >= 0) got[i] = { ...got[i], ...r };
          else got.push({ t: x.t, ...r });
        }
        step(++n / target.length);
      }
      patch(o.id, { screen: got.sort((a, b) => a.t - b.t) }, name);
      if (!got.length) toast('這些畫面上沒有看到字');
    });
  const read = () =>
      each('讀畫面上的字', async (b, signal, onProgress) => {
        const r = await readImageText(b, { signal, onProgress });
        return { text: r.text, by: r.by };
      }),
    look = () => each('描述畫面', async (b, signal) => ({ look: await describeImage(b, { signal }), by: 'ai' }));
  const page = () =>
    work('排成一頁', async (signal, step) => {
      const blob = await contactSheet(
        await fileOf(o),
        target.map((x) => x.t),
        { cols: target.length > 9 ? 4 : 3, title: o.title, signal, onProgress: step }
      );
      download(blob, `${safe(o.title)}（參考頁）.png`, 'image/png');
    });
  const more = (e) =>
    menu(e.currentTarget, [
      { label: '描述畫面', icon: 'scan-eye', run: look },
      { label: '排成參考頁', icon: 'grid-3x3', run: page },
      {
        label: '放進筆記',
        icon: 'bookmark-plus',
        run: () => {
          store.tx('放進筆記', () => target.forEach((x) => addMark(o.id, { t: x.t, text: textAt(x.t)?.text?.split('\n')[0] || '', image: x.image })));
          toast(`放進 ${target.length} 張`, { undo: true });
        }
      },
      '-',
      { label: '讀圖的語言', icon: 'languages', run: () => import('../../ocr/setup.mjs').then((m) => m.openReadSetup()) },
      { label: '重新找一次', icon: 'refresh-cw', run: find }
    ]);
  return html`<${Page} title="關鍵畫面" sub=${o.title} back wide class="mda-frames">${bad && html`<${Note} tone="bad">${bad}</${Note}>`}${run && html`<div class="mda-job" aria-live="polite"><${Progress} value=${run.k} max=${1} label=${run.name} /><span>${run.name}　${Math.round(run.k * 100)}%</span><${Btn} size="s" kind="plain" onClick=${() => stop.current.abort()}>停止</${Btn}></div>`}
    ${
      !list.length
        ? !run &&
          html`<${Empty} icon="images" title="找出換畫面的地方" text="一張投影片、一個鏡頭留一張，可以讀上面的字、排成參考頁。" action=${html`<${Btn} kind="primary" size="l" onClick=${find}>開始找</${Btn}>`} />`
        : html`<div class="mda-pick"><span>${on.size ? `選了 ${on.size} 張` : `${list.length} 張`}</span>${on.size > 0 && html`<${Btn} size="s" kind="plain" onClick=${() => setOn(new Set())}>取消</${Btn}>`}<span class="mda-gap" /><${Btn} kind="primary" icon="scan-text" disabled=${!!run} onClick=${read}>讀畫面上的字</${Btn}><${IconBtn} n="ellipsis" label="更多" onClick=${more} /></div>
      <div class="mda-fgrid">${list.map((x, i) => {
        const s = textAt(x.t);
        return html`<figure key=${x.t} class=${cx(on.has(x.t) && 'is-on')}><button type="button" aria-label=${`放大 ${clock(x.t)} 的畫面`} onClick=${() =>
          lightbox(
            list.map((y) => ({ blobId: y.image, caption: clock(y.t) })),
            i
          )}><${Img} id=${x.image} alt=${s?.look || `${clock(x.t)} 的畫面`} /></button><button type="button" class="mda-ck" role="checkbox" aria-checked=${on.has(x.t)} aria-label=${`選 ${clock(x.t)} 這一張`} onClick=${() => flip(x.t)}>${on.has(x.t) && html`<${Icon} n="check" />`}</button><figcaption><button type="button" class="mda-t" onClick=${() => pane.go(`#/media/${o.id}?t=${Math.floor(x.t)}`)}>${clock(x.t)}</button>${(s?.text || s?.look) && html`<button type="button" class="mda-ftext" onClick=${() => sheet(() => html`<div class="mda-form">${s.text && html`<pre class="mda-pre">${s.text}</pre>`}${s.look && html`<p>${s.look}</p>`}</div>`, { title: `${clock(x.t)} 的畫面`, size: 'm' })}>${s.text || s.look}</button>`}</figcaption></figure>`;
      })}</div>`
    }</${Page}>`;
}
