// 圖片字幕：框出圖上的字 → 讀出來 → 翻譯 → 蓋上去，存成新的圖片。
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import {
  Btn,
  EditText,
  Empty,
  IconBtn,
  Note,
  Page,
  Progress,
  Seg,
  Select,
  cx,
  download,
  menu,
  removeObject,
  sheet,
  toast,
  useAsync
} from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { settings } from '../../core/settings.mjs';
import { shortId } from '../../core/id.mjs';
import { usePane } from '../../core/router.mjs';
import { usePlace } from '../../ai/context.mjs';
import { patch } from '../media/data.mjs';
import { safe } from '../media/outputs.mjs';
import { readImageText } from '../media/see.mjs';
import { blocksOf, paintPicture } from './picture.mjs';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)),
  canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) }),
  png = (c) => new Promise((r) => c.toBlob(r, 'image/png'));
export default function Picture({ mediaId }) {
  const o = store.get(mediaId),
    pane = usePane();
  return o && o.mediaType === 'image' && !o.deletedAt
    ? html`<${Inside} key=${mediaId} o=${o} pane=${pane} />`
    : html`<${Page} title="圖片字幕" back><${Empty} icon="image-off" title="找不到這張圖片" action=${html`<${Btn} onClick=${() => pane.go('#/subtitles')}>回字幕組</${Btn}>`} /></${Page}>`;
}
function Inside({ o, pane }) {
  const boxes = o.boxes || [],
    [img, setImg] = useState(null),
    [lost, setLost] = useState(false),
    [sel, setSel] = useState(null),
    [view, setView] = useState('tr'),
    [busy, setBusy] = useState(null),
    [bad, setBad] = useState(''),
    stop = useRef(),
    done = boxes.filter((b) => b.tr?.trim()).length,
    left = boxes.filter((b) => b.text?.trim() && !b.tr?.trim()).length,
    put = (next, label = '改圖片字幕', more) => patch(o.id, { boxes: next }, label, more);
  usePlace({ title: `圖片字幕：${o.title}`, ids: [o.id] });
  useEffect(() => {
    let on = true,
      bmp;
    blobs
      .blob(o.blobId)
      .then(async (b) => {
        if (!b) return setLost(true);
        bmp = await createImageBitmap(b);
        if (on) setImg(bmp);
      })
      .catch(() => on && setLost(true));
    return () => {
      on = false;
      stop.current?.abort();
      bmp?.close();
    };
  }, [o.blobId]);
  const work = async (name, fn) => {
      setBad('');
      setBusy({ name });
      stop.current = new AbortController();
      try {
        await fn(stop.current.signal);
      } catch (e) {
        if (e.name !== 'AbortError') setBad(e.message || '沒有做成功，再試一次。');
      }
      setBusy(null);
    },
    crop = async (b) => {
      const c = canvas(b.w * img.width, b.h * img.height);
      c.getContext('2d').drawImage(img, -b.x * img.width, -b.y * img.height);
      return png(c);
    };
  const read = (mode = 'auto') =>
    work('讀圖上的字', async (signal) => {
      const empty = boxes.filter((b) => !b.text?.trim()),
        onProgress = (k, name) => setBusy({ name: name || '讀圖上的字', k: Math.round(k * 100), of: 100, percent: true });
      if (empty.length) {
        let next = boxes;
        for (const b of empty) {
          const r = await readImageText(await crop(b), { signal, onProgress, mode });
          next = next.map((x) => (x.id === b.id ? { ...x, text: r.text } : x));
        }
        put(next, '讀圖上的字');
        return;
      }
      const r = await readImageText(await blobs.blob(o.blobId), { signal, onProgress, mode }),
        made = r.lines.some((l) => l.w > 0)
          ? blocksOf(r.lines.filter((l) => l.w > 0 && l.h > 0))
          : r.text
            ? [{ id: shortId(), x: 0.05, y: 0.8, w: 0.9, h: 0.16, text: r.text, tr: '' }]
            : [];
      if (!made.length) throw new Error('沒有讀到字。在圖上拖一個框，把字圈起來再讀一次；不是中文或英文的圖，先到「更多」換讀圖的語言。');
      put(made, '讀圖上的字');
      toast(`讀到 ${made.length} 塊字`, { undo: true });
    });
  const translate = (to) =>
    work('翻譯', async (signal) => {
      const { translateLines } = await import('../media/think.mjs'),
        list = boxes.filter((b) => b.text?.trim() && (!b.tr?.trim() || to !== o.trLang));
      let next = boxes,
        n = 0;
      await translateLines(
        list.map((b) => ({ text: b.text.replace(/\n/g, ' ') })),
        {
          to,
          signal,
          title: o.title,
          onPart: (m) => {
            for (const [i, tr] of m) next = next.map((b) => (b.id === list[i].id ? { ...b, tr } : b));
            n = m.size + n;
            setBusy({ name: '翻譯', k: n, of: list.length });
          }
        }
      );
      patch(o.id, { boxes: next, trLang: to }, '翻譯圖片');
      setView('tr');
    });
  const pickLang = async () => {
    const { LANGS } = await import('../translate/langs.mjs');
    sheet(
      ({ close }) =>
        html`<${Lang} langs=${LANGS} first=${o.trLang || settings.peek('translate.to', 'zh-Hant')} onGo=${(to) => {
          close();
          translate(to);
        }} n=${left || boxes.length} />`,
      { title: '翻成什麼語言', size: 's' }
    );
  };
  const save = async () => {
    const c = canvas(img.width, img.height),
      g = c.getContext('2d', { willReadFrequently: true }),
      s = canvas(img.width, img.height),
      sg = s.getContext('2d', { willReadFrequently: true });
    sg.drawImage(img, 0, 0);
    paintPicture(g, img, c.width, c.height, boxes, { source: sg });
    download(await png(c), `${safe(o.title)}（譯）.png`, 'image/png');
    toast('存好了');
  };
  // 先把框清掉，下一次畫面更新之後再讀整張
  const [redo, setRedo] = useState(null),
    [smart] = useAsync(() => import('../../ocr/index.mjs').then((m) => m.canAsk()), []),
    again = (mode) => {
      put([], '清掉文字框');
      setRedo(mode);
    };
  useEffect(() => {
    if (!redo) return;
    setRedo(null);
    read(redo);
  }, [redo]);
  const main =
      !boxes.length || boxes.every((b) => !b.text?.trim())
        ? { label: '讀出圖上的字', run: () => read() }
        : left || !done
          ? { label: `翻譯 ${left || boxes.length} 塊`, run: pickLang }
          : { label: '存成圖片', run: save },
    more = () => [
      { label: '重新讀一次', icon: 'scan-text', run: () => again('auto') },
      smart && { label: '請模型重新讀', icon: 'sparkles', run: () => again('ai') },
      { label: '讀圖的語言', icon: 'languages', run: () => import('../../ocr/setup.mjs').then((m) => m.openReadSetup()) },
      '-',
      done > 0 && { label: '換一種語言', icon: 'languages', run: pickLang },
      done > 0 && { label: '存成圖片', icon: 'download', run: save },
      '-',
      {
        label: '刪掉這張圖片',
        icon: 'trash-2',
        danger: true,
        run: () => {
          removeObject(o);
          pane.go('#/subtitles');
        }
      }
    ],
    one = pane.size === 'narrow' || pane.width < 860;
  return html`<${Page} class=${cx('sbt-room', one && 'is-one')} wide flush back title=${html`<${EditText} tag="h1" value=${o.title} placeholder="圖片" onSave=${(title) => patch(o.id, { title: title || '圖片' }, '改名字')} />`} actions=${html`<${Btn} kind="primary" busy=${!!busy} disabled=${!img} onClick=${main.run}>${busy ? (busy.name === '翻譯' ? '翻譯中' : '讀圖中') : main.label}</${Btn}>`} more=${more}><div class=${cx('sbt-img', one && 'is-one')}><section>${lost ? html`<${Empty} icon="image-off" title="圖片不在這台裝置上" text="框和文字都還在，把同一張圖片再加進來就能看。" />` : html`<${Board} img=${img} o=${o} boxes=${boxes} sel=${sel} onSel=${setSel} put=${put} cover=${view === 'tr'} />`}<div class="sbt-img-bar">${
    done > 0
      ? html`<${Seg} size="s" value=${view} onChange=${setView} label="看哪一種" options=${[
          { v: 'raw', label: '原圖' },
          { v: 'tr', label: '譯文' }
        ]} />`
      : html`<p class="mda-hint">在圖上拖一個框，可以自己圈出要翻的地方。</p>`
  }</div></section>
    <section class="sbt-side">${busy && html`<div class="mda-job"><${Progress} value=${busy.k} max=${busy.of} label=${busy.name} /><span>${busy.name}${busy.of ? (busy.percent ? ` ${busy.k}%` : ` ${busy.k}／${busy.of}`) : ''}</span><${Btn} size="s" kind="plain" onClick=${() => stop.current.abort()}>停止</${Btn}></div>`}${bad && html`<${Note} tone="bad">${bad}</${Note}>`}<ol class="sbt-boxes">${boxes.map(
      (b, i) =>
        html`<${Item} key=${b.id} b=${b} i=${i} on=${sel === b.id} onSel=${() => setSel(b.id)} onEdit=${(p, k) =>
          put(
            boxes.map((x) => (x.id === b.id ? { ...x, ...p } : x)),
            '改圖片字幕',
            k && { merge: k + b.id }
          )} onDrop=${() => {
          put(
            boxes.filter((x) => x.id !== b.id),
            '刪掉一塊'
          );
          toast('刪掉一塊', { undo: true });
        }} />`
    )}</ol>${!boxes.length && !busy && html`<p class="mda-empty">讀出來的字會列在這裡，可以改。</p>`}</section></div></${Page}>`;
}
function Lang({ langs, first, onGo, n }) {
  const [to, setTo] = useState(first);
  return html`<div class="mda-form"><${Select} value=${to} options=${langs.map((l) => ({ v: l.id, label: l.name }))} onChange=${setTo} label="翻成什麼語言" /><${Btn} kind="primary" size="l" block onClick=${() => onGo(to)}>翻譯 ${n} 塊</${Btn}></div>`;
}
function Item({ b, i, on, onSel, onEdit, onDrop }) {
  const area = (k, label) =>
    html`<textarea rows="2" value=${b[k] || ''} aria-label=${label} placeholder=${label} onFocus=${onSel} onInput=${(e) => onEdit({ [k]: e.currentTarget.value }, k)} />`;
  return html`<li class=${cx(on && 'is-on')} onClick=${onSel}><b>${i + 1}</b><div>${area('text', '原文')}${area('tr', '譯文')}</div><${IconBtn} n="ellipsis" label="這一塊的選項" size="s" onClick=${(
    e
  ) => {
    e.stopPropagation();
    menu(e.currentTarget, [
      { label: '靠左', icon: 'text-align-start', checked: b.align === 'left', run: () => onEdit({ align: 'left' }) },
      { label: '置中', icon: 'text-align-center', checked: b.align === 'center', run: () => onEdit({ align: 'center' }) },
      '-',
      { label: '刪掉', icon: 'trash-2', danger: true, run: onDrop }
    ]);
  }} /></li>`;
}

/** 圖片和框。空白處拖一下是新的框；框可以搬、右下角改大小 */
function Board({ img, o, boxes, sel, onSel, put, cover }) {
  const box = useRef(),
    cv = useRef(),
    [size, setSize] = useState(null),
    [draft, setDraft] = useState(null),
    hold = useRef(null),
    src = useMemo(() => {
      if (!img) return null;
      const k = Math.min(1, 1600 / Math.max(img.width, img.height)),
        c = canvas(img.width * k, img.height * k),
        g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, c.width, c.height);
      return g;
    }, [img]),
    list = draft?.id ? boxes.map((b) => (b.id === draft.id ? { ...b, ...draft } : b)) : boxes;
  useEffect(() => {
    const el = box.current?.parentElement;
    if (!el || !img) return;
    const ob = new ResizeObserver(() => {
      const w = el.clientWidth,
        h = Math.max(240, Math.min(el.clientHeight || 9999, innerHeight * 0.74)),
        k = Math.min(w / img.width, h / img.height, 2);
      setSize([img.width * k, img.height * k]);
    });
    ob.observe(el);
    return () => ob.disconnect();
  }, [img]);
  useEffect(() => {
    if (!size || !src) return;
    const dpr = Math.min(2, devicePixelRatio || 1),
      c = cv.current;
    c.width = size[0] * dpr;
    c.height = size[1] * dpr;
    paintPicture(c.getContext('2d'), img, c.width, c.height, list, { cover, source: src });
  }, [size, img, src, cover, list]);
  const at = (e) => {
      const r = box.current.getBoundingClientRect();
      return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)];
    },
    down = (e) => {
      if (e.button) return;
      const [x, y] = at(e),
        id = e.target.closest('[data-id]')?.dataset.id,
        b = boxes.find((z) => z.id === id),
        kind = e.target.dataset.grip ? 'size' : b ? 'move' : 'new';
      if (b) onSel(b.id);
      hold.current = { x, y, b, kind, moved: false };
      e.currentTarget.setPointerCapture(e.pointerId);
    };
  const move = (e) => {
      const h = hold.current;
      if (!h) return;
      const [x, y] = at(e);
      if (!h.moved && Math.hypot(x - h.x, y - h.y) < 0.008) return;
      h.moved = true;
      const { b } = h;
      setDraft(
        h.kind === 'new'
          ? { x: Math.min(x, h.x), y: Math.min(y, h.y), w: Math.abs(x - h.x), h: Math.abs(y - h.y) }
          : h.kind === 'size'
            ? { id: b.id, w: clamp(x - b.x, 0.02, 1 - b.x), h: clamp(y - b.y, 0.02, 1 - b.y) }
            : { id: b.id, x: clamp(b.x + x - h.x, 0, 1 - b.w), y: clamp(b.y + y - h.y, 0, 1 - b.h) }
      );
    },
    up = () => {
      const h = hold.current,
        d = draft;
      hold.current = null;
      setDraft(null);
      if (!h?.moved || !d) {
        if (!h?.b) onSel(null);
        return;
      }
      if (h.kind === 'new') {
        if (d.w < 0.015 || d.h < 0.015) return;
        const n = { id: shortId(), ...d, text: '', tr: '' };
        put([...boxes, n], '加一個框');
        onSel(n.id);
      } else
        put(
          boxes.map((b) => (b.id === d.id ? { ...b, ...d } : b)),
          '改框'
        );
    };
  const key = (b) => (e) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (d) {
      e.preventDefault();
      const k = 0.004;
      put(
        boxes.map((x) =>
          x.id !== b.id
            ? x
            : e.shiftKey
              ? { ...x, w: clamp(x.w + d[0] * k, 0.02, 1 - x.x), h: clamp(x.h + d[1] * k, 0.02, 1 - x.y) }
              : { ...x, x: clamp(x.x + d[0] * k, 0, 1 - x.w), y: clamp(x.y + d[1] * k, 0, 1 - x.h) }
        ),
        '改框',
        { merge: 'box' + b.id }
      );
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      put(
        boxes.filter((x) => x.id !== b.id),
        '刪掉一塊'
      );
    }
  };
  const style = (b) => ({ left: b.x * 100 + '%', top: b.y * 100 + '%', width: b.w * 100 + '%', height: b.h * 100 + '%' });
  return html`<div class="sbt-board"><div class="sbt-paper" ref=${box} style=${size ? { width: size[0] + 'px', height: size[1] + 'px' } : { aspectRatio: `${o.w || 4} / ${o.h || 3}`, width: '100%' }} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up}><canvas ref=${cv} role="img" aria-label=${o.title} />${list.map((b, i) => html`<div key=${b.id} data-id=${b.id} class=${cx('sbt-box', sel === b.id && 'is-on')} style=${style(b)} tabindex="0" role="button" aria-label=${`第 ${i + 1} 塊：${b.text || '還沒有字'}`} onFocus=${() => onSel(b.id)} onKeyDown=${key(b)}><b>${i + 1}</b>${sel === b.id && html`<i data-grip="1" />`}</div>`)}${draft && !draft.id && html`<div class="sbt-box is-on" style=${style(draft)} />`}</div></div>`;
}
