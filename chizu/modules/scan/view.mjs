// 掃描儀。首頁是一疊一疊掃好的紙；點進去把每一頁攤開，可以拖著排順序；再點一頁就能換樣子、轉方向、調四個角。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import {
  Page,
  Btn,
  IconBtn,
  Icon,
  Img,
  Empty,
  EditText,
  Spinner,
  menu,
  toast,
  pickFiles,
  usePress,
  useFileDrop,
  useSort,
  useMore,
  moveIn,
  useHotkey,
  loadCSS,
  cx,
} from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { usePane, useBare, go } from '../../core/router.mjs';
import { titleOf } from '../../core/registry.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { toCanvas } from '../../ocr/image.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { Lazy } from '../calc/parts.mjs';
import { LOOKS } from './enhance.mjs';
import { scans, newScan, addPage, setPages, dropPage, redo, resume, kindOf, isImage, readAll } from './data.mjs';
import { lookSamples } from './work.mjs';
import { Corners } from './adjust.mjs';

void loadCSS(new URL('../capture/style.css', import.meta.url).href);
const say = (e) => toast(e.message, { tone: 'bad' });
/** 收下照片：沒說哪一份就開一份新的 */
export async function takePhotos(files, id) {
  const l = [...(files || [])].filter(isImage);
  if (!l.length) return null;
  const to = id || newScan().id;
  go('#/scan/' + to);
  for (const f of l)
    try {
      (await addPage(to, f))?.done.catch(say);
    } catch (e) {
      say(e);
    }
  return to;
}
const choose = async (id) => takePhotos(await pickFiles({ accept: 'image/*,.heic', multiple: true }), id);
const out = (id) => import('./out.mjs').then((m) => m.openOut(id)),
  camera = (id) => go('#/scan/camera' + (id ? '?to=' + id : ''));

// ---------- 首頁 ----------
function Stack({ o }) {
  const n = o.pages.length,
    press = usePress((at) =>
      menu(
        at,
        [
          { label: '拿去用', icon: 'share-2', run: () => out(o.id) },
          { label: '再拍一頁', icon: 'camera', run: () => camera(o.id) },
          '-',
          {
            label: '刪掉',
            icon: 'trash-2',
            danger: true,
            run: () => {
              store.remove(o.id);
              toast('移到垃圾桶了', { undo: true });
            },
          },
        ],
        { title: titleOf(o) },
      ),
    );
  return html`<a class="sc-stack" href=${'#/scan/' + o.id} ...${press}><span class=${n > 1 ? 'is-many' : ''}><i>${o.pages[0]?.out ? html`<${Img} id=${o.pages[0].out} alt="" />` : html`<${Icon} n="file" />`}</i></span><b>${titleOf(o)}</b><small>${n} 頁・${fmtAgo(o.updatedAt)}</small></a>`;
}
function Home() {
  const box = useRef(),
    list = scans(),
    [n, mark] = useMore(list.length, 40),
    narrow = usePane().size === 'narrow';
  useFileDrop(box, ({ files }) => takePhotos(files));
  const start = html`<${Btn} kind="primary" size=${narrow ? 'l' : undefined} block=${narrow} icon="camera" onClick=${() => camera()}>開始掃描</${Btn}>`,
    pick = html`<${Btn} size=${narrow ? 'l' : undefined} icon="image" onClick=${() => choose()}>選照片</${Btn}>`;
  return html`<${Page} title="掃描儀" actions=${html`<${IconBtn} n="qr-code" label="掃 QR、條碼" onClick=${() => go('#/scan/camera?mode=qr')} />${!narrow && html`${pick}${start}`}`} foot=${narrow && html`<div class="sc-foot">${pick}${start}</div>`}><div class="sc-home" ref=${box}>
    ${list.length ? html`<div class="sc-stacks">${list.slice(0, n).map((o) => html`<${Stack} key=${o.id} o=${o} />`)}</div>${mark}` : html`<${Empty} art=${html`<${Chizu} state="read" size=${104} />`} title="把紙變成檔案" text="拍下來，會自己找邊緣、拉正、去掉陰影。" />`}</div></${Page}>`;
}

// ---------- 一份文件 ----------
function Sheet({ p, i, base }) {
  return html`<a class=${cx('sc-sheet', p.bad && 'is-bad')} href=${`${base}/${p.id}`} data-id=${p.id} draggable=${false}><span style=${{ aspectRatio: p.ow ? `${p.ow} / ${p.oh}` : `${p.w} / ${p.h}` }}><${Img} id=${p.out || p.raw} alt=${`第 ${i + 1} 頁`} draggable=${false} />${p.busy && html`<i><${Spinner} /></i>`}</span><small>${p.bad ? '沒有做好，點進來重試' : i + 1}${p.codes?.length > 0 && html`<${Icon} n="qr-code" />`}</small></a>`;
}
function Doc({ id }) {
  const pane = usePane(),
    box = useRef(),
    pile = useRef(),
    o = store.get(id),
    [reading, setReading] = useState(null),
    stop = useRef(null),
    narrow = pane.size === 'narrow';
  useEffect(() => {
    resume(id);
    return () => stop.current?.abort();
  }, [id]);
  useFileDrop(box, ({ files }) => takePhotos(files, id));
  useSort(pile, {
    skip: 'button',
    onSort: ({ id: p, index }) => setPages(id, moveIn(store.peek(id).pages, p, index), '換頁的順序'),
  });
  if (!o || o.deletedAt)
    return html`<${Page} title="找不到" back=${() => pane.go('#/scan')}><${Empty} icon="file-x" title="這份掃描不在了" text="可能已經刪掉，到垃圾桶看看。" action=${html`<${Btn} onClick=${() => pane.go('#/scan')}>回掃描儀</${Btn}>`} /></${Page}>`;
  const text = (o.pages || [])
      .map((p) => p.text)
      .filter(Boolean)
      .join('\n\n'),
    kind = kindOf(o),
    hint =
      kind === 'receipt' && !o.sent?.receipt
        ? ['看起來是收據', '放進收據箱', () => import('./out.mjs').then((m) => m.toReceipt(id)).catch(say)]
        : kind === 'card' && !o.sent?.card
          ? ['看起來是名片', '放進名片夾', () => import('./out.mjs').then((m) => m.toCard(id)).catch(say)]
          : null,
    codes = o.pages.flatMap((p) => p.codes || []);
  const read = async () => {
      stop.current = new AbortController();
      setReading([0, '準備中']);
      try {
        const t = await readAll(id, { signal: stop.current.signal, onStep: (v, s) => setReading([v, s]) });
        if (!t) toast('這幾頁沒有讀到字。');
        else import('./text.mjs').then((m) => m.openText(id));
      } catch (e) {
        if (e.name !== 'AbortError') say(e);
      }
      setReading(null);
    },
    words = () =>
      text && o.pages.every((p) => p.text != null || !p.out)
        ? import('./text.mjs').then((m) => m.openText(id))
        : read();
  const more = (e) =>
    menu(e, [
      { label: '選照片加進來', icon: 'image-plus', run: () => choose(id) },
      {
        label: '全部用一樣的樣子',
        icon: 'wand-2',
        run: () =>
          menu(
            e,
            LOOKS.map((l) => ({
              label: l.label,
              icon: l.icon,
              run: () => o.pages.forEach((p) => p.look !== l.v && redo(id, p.id, { look: l.v }).catch(() => {})),
            })),
            { title: '全部變成' },
          ),
      },
      { label: '倒過來排', icon: 'arrow-down-up', run: () => setPages(id, [...o.pages].reverse(), '換頁的順序') },
      '-',
      {
        label: '刪掉這份',
        icon: 'trash-2',
        danger: true,
        run: () => {
          store.remove(id);
          pane.go('#/scan');
          toast('移到垃圾桶了', { undo: true });
        },
      },
    ]);
  const main = html`<${Btn} kind="primary" size=${narrow ? 'l' : undefined} block=${narrow} icon="share-2" disabled=${!o.pages.length} onClick=${() => out(id)}>拿去用</${Btn}>`,
    shoot = html`<${Btn} size=${narrow ? 'l' : undefined} icon="camera" onClick=${() => camera(id)}>再拍</${Btn}>`;
  return html`<${Page} class="sc-doc" title=${html`<${EditText} tag="h1" class="sc-name" value=${o.title} onSave=${(title) => store.update(id, { title }, { label: '改名字' })} />`} back=${() => pane.go('#/scan')} actions=${html`${o.pages.length > 0 && html`<${IconBtn} n="scan-text" label="讀出裡面的字" busy=${!!reading} onClick=${words} />`}<${IconBtn} n="dots-three" label="更多" onClick=${more} />${!narrow && html`${shoot}${main}`}`} foot=${narrow && o.pages.length > 0 && html`<div class="sc-foot">${shoot}${main}</div>`}><div class="sc-desk" ref=${box}>
    ${reading && html`<p class="sc-tip"><${Spinner} size=${16} /><span>${reading[1]}</span><${Btn} size="s" kind="plain" onClick=${() => stop.current?.abort()}>停止</${Btn}></p>`}${hint && !reading && html`<p class="sc-tip"><span>${hint[0]}</span><${Btn} size="s" onClick=${hint[2]}>${hint[1]}</${Btn}></p>`}${codes.slice(0, 2).map((c) => html`<${CodeRow} key=${c.text} c=${c} />`)}
    ${o.pages.length ? html`<div class="sc-pile" ref=${pile} data-list="pages" data-axis="grid" onDragStart=${(e) => e.preventDefault()}>${o.pages.map((p, i) => html`<${Sheet} key=${p.id} p=${p} i=${i} base=${'#/scan/' + id} />`)}</div>` : html`<${Empty} icon="files" title="還沒有任何一頁" action=${html`<${Btn} onClick=${() => choose(id)}>選照片</${Btn}><${Btn} kind="primary" icon="camera" onClick=${() => camera(id)}>開始拍</${Btn}>`} /><div ref=${pile} hidden />`}</div></${Page}>`;
}
function CodeRow({ c }) {
  const [C, set] = useState(null);
  useEffect(() => {
    import('../capture/read.mjs').then((m) => set(() => m.Code));
  }, []);
  return C && html`<${C} c=${c} />`;
}

// ---------- 一頁 ----------
const drawIn = (canvas) => (el) => {
  if (!el || el.firstChild === canvas) return;
  el.replaceChildren(canvas);
};
function PageView({ id, page }) {
  const pane = usePane(),
    o = store.get(id),
    i = (o?.pages || []).findIndex((p) => p.id === page),
    p = o?.pages?.[i],
    [edge, setEdge] = useState(false),
    [looks, setLooks] = useState(null),
    move = (d) => {
      const n = o.pages[i + d];
      if (n) pane.go(`#/scan/${id}/${n.id}`, { replace: true });
    };
  useBare();
  useHotkey('arrowleft', () => !edge && move(-1));
  useHotkey('arrowright', () => !edge && move(1));
  useEffect(() => {
    if (!p?.quad || p.busy) return;
    let on = true;
    toCanvas(p.raw, { max: 700, ground: '#fff' })
      .then(({ canvas }) => lookSamples(canvas, { quad: p.quad, deg: p.turn }))
      .then(
        (l) => on && setLooks(l),
        () => {},
      );
    return () => {
      on = false;
    };
  }, [page, p?.busy, p?.turn, JSON.stringify(p?.quad)]);
  useEffect(() => {
    resume(id);
  }, [id]);
  if (!p)
    return html`<${Page} title="找不到" back=${() => pane.go('#/scan/' + id)}><${Empty} icon="file-x" title="這一頁不在了" action=${html`<${Btn} onClick=${() => pane.go('#/scan/' + id)}>回到文件</${Btn}>`} /></${Page}>`;
  if (edge)
    return html`<div class="sc-full"><${Corners} page=${p} onCancel=${() => setEdge(false)} onDone=${(quad) => {
      setEdge(false);
      redo(id, page, { quad, sure: true }).catch(say);
    }} /></div>`;
  const change = (x) => redo(id, page, x).catch(say),
    drop = () => {
      dropPage(id, page);
      toast('刪掉一頁', { undo: true });
      const n = o.pages[i + 1] || o.pages[i - 1];
      pane.go(n ? `#/scan/${id}/${n.id}` : '#/scan/' + id, { replace: true });
    },
    copy = async () => {
      try {
        const { copyImage } = await import('../capture/send.mjs'),
          { blobs } = await import('../../core/blobs.mjs');
        await copyImage(blobs.blob(p.out));
        toast('圖片複製好了');
      } catch (e) {
        say(e);
      }
    };
  return html`<${Page} class="cp-page" flush wide back=${() => pane.go('#/scan/' + id)} title=${html`<h1 class="cp-name">${i + 1} / ${o.pages.length}</h1>`} actions=${html`<${IconBtn} n="copy" label="複製圖片" disabled=${!p.out} onClick=${copy} /><${IconBtn} n="trash-2" label="刪掉這一頁" onClick=${drop} />`}><div class="sc-one">
      ${pane.size !== 'narrow' && o.pages.length > 1 && html`<nav class="sc-side" aria-label="每一頁">${o.pages.map((x, n) => html`<a key=${x.id} class=${x.id === page ? 'is-on' : ''} href=${`#/scan/${id}/${x.id}`} aria-label=${`第 ${n + 1} 頁`}><${Img} id=${x.out || x.raw} alt="" /></a>`)}</nav>`}
      <div class="sc-big"><${Swipe} onMove=${move}><${Img} key=${p.out || p.raw} id=${p.out || p.raw} alt=${`第 ${i + 1} 頁`} draggable=${false} />${p.busy && html`<i><${Spinner} /></i>`}</${Swipe}>${p.bad && html`<p class="sc-tip"><span>${p.bad}</span><${Btn} size="s" onClick=${() => change({})}>再試一次</${Btn}></p>`}</div>
      <div class="sc-kit"><div class="sc-looks" role="radiogroup" aria-label="看起來的樣子">${LOOKS.map((l) => {
        const c = looks?.find((x) => x.look === l.v)?.canvas;
        return html`<button type="button" key=${l.v} role="radio" aria-checked=${p.look === l.v} class=${p.look === l.v ? 'is-on' : ''} disabled=${p.busy} onClick=${() => p.look !== l.v && change({ look: l.v })}><span ref=${c ? drawIn(c) : undefined} />${l.label}</button>`;
      })}</div>
        <div class="sc-acts"><${Btn} icon="crop" disabled=${p.busy} onClick=${() => setEdge(true)}>調四個角</${Btn}><${Btn} icon="rotate-cw" disabled=${p.busy} onClick=${() => change({ turn: ((p.turn || 0) + 90) % 360 })}>轉 90 度</${Btn}></div></div></div></${Page}>`;
}
/** 左右滑換頁 */
function Swipe({ onMove, children }) {
  const s = useRef(null);
  return html`<div class="sc-paper" onPointerDown=${(e) => {
    s.current = [e.clientX, e.clientY];
  }} onPointerUp=${(e) => {
    const a = s.current;
    s.current = null;
    if (!a || e.pointerType === 'mouse') return;
    const dx = e.clientX - a[0];
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(e.clientY - a[1]) * 1.8) onMove(dx < 0 ? 1 : -1);
  }}>${children}</div>`;
}

export default function Scan({ path, query }) {
  const [id, page] = path;
  return id === 'camera'
    ? html`<${Lazy} id="sc-camera" load=${() => import('./camera.mjs')} query=${query} />`
    : id && page
      ? html`<${PageView} key=${id} id=${id} page=${page} />`
      : id
        ? html`<${Doc} key=${id} id=${id} />`
        : html`<${Home} />`;
}
