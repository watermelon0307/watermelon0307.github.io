// 取色與色卡：一片一片的色卡，像油漆行給的那種。吸到的顏色先放在桌上，喜歡的收進色卡。
import { html, useState, useRef, useMemo } from '../../core/lib.mjs';
import {
  Page,
  Btn,
  IconBtn,
  Icon,
  Section,
  Empty,
  menu,
  toast,
  copyText,
  pickFiles,
  prompt,
  download,
  useFileDrop,
  cx, loadCSS,
} from '../../core/ui.mjs';
import { settings } from '../../core/settings.mjs';
import { shortId } from '../../core/id.mjs';
import { today } from '../../core/time.mjs';
import { toHex, nameOf, inkOn, contrast, colorsOf } from '../../core/color.mjs';
import { usePane, go } from '../../core/router.mjs';
import { colorForms, scaleOf } from '../toolbox/items/color.mjs';
import { toCanvas } from '../../ocr/image.mjs';
import { Loupe, hexAt } from './loupe.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const KEY = 'color.palettes'; // 跟參考板共用同一份色票
export const palettes = () => settings.get(KEY, []);
const save = (fn) => settings.set(KEY, fn(settings.peek(KEY, []))),
  BASKET = '收集的顏色';
export const canDrop = () => typeof globalThis.EyeDropper === 'function';
export const recent = () => settings.get('capture.colors', []);
export const remember = (hex) =>
  settings.set('capture.colors', (v = []) => [hex, ...v.filter((x) => x !== hex)].slice(0, 24));
/** 收進色卡。沒說哪一張就放進最近用的那張 */
export function keepColor(hex, id) {
  const list = settings.peek(KEY, []),
    at = list.find((p) => p.id === (id || settings.peek('capture.palette'))) || list.find((p) => p.name === BASKET);
  remember(hex);
  if (at?.colors.includes(hex)) return toast(`「${at.name}」裡已經有這個顏色了`);
  const p = at || { id: shortId(8), name: BASKET, colors: [], at: today() },
    next = { ...p, colors: [...p.colors, hex] };
  save((l) => (at ? l.map((x) => (x.id === p.id ? next : x)) : [next, ...l]));
  settings.set('capture.palette', p.id);
  toast(`收進「${p.name}」了`, { action: { label: '看色卡', run: () => go('#/capture/color') } });
}
export const eyedrop = async () => {
  try {
    return toHex((await new globalThis.EyeDropper().open()).sRGBHex);
  } catch {
    return null;
  }
};
const copy = async (t) => {
  await copyText(t);
  toast('複製了 ' + t);
};

function Chip({ hex, name, on, onPick, onMenu }) {
  return html`<button type="button" class=${cx('cp-swatch', on && 'is-on')} title=${`${hex.toUpperCase()}`} onClick=${() => onPick(hex)} onContextMenu=${
    onMenu &&
    ((e) => {
      e.preventDefault();
      onMenu(e);
    })
  }><i style=${{ background: hex }} /><b>${name || nameOf(hex)}</b><small>${hex.slice(1).toUpperCase()}</small></button>`;
}
/** 從圖片取色：手指按著移動，放大鏡會跟著 */
function Picture({ pic, onPick, onClose }) {
  const c = useRef(),
    box = useRef(),
    [spot, setSpot] = useState(null),
    room = box.current ? { w: box.current.clientWidth, h: box.current.clientHeight } : { w: 0, h: 0 };
  const at = (e, done) => {
    const r = c.current.getBoundingClientRect(),
      b = box.current.getBoundingClientRect(),
      x = ((e.clientX - r.left) / r.width) * pic.width,
      y = ((e.clientY - r.top) / r.height) * pic.height;
    if (x < 0 || y < 0 || x >= pic.width || y >= pic.height) return setSpot(null);
    const hex = hexAt(pic, x, y);
    if (done) {
      onPick(hex);
      return setSpot(null);
    }
    setSpot({ x, y, hex, at: { x: e.clientX - b.left, y: e.clientY - b.top } });
  };
  return html`<div class="cp-pic" ref=${box}><canvas ref=${(el) => {
    c.current = el;
    if (el && el.dataset.k !== pic.id) {
      el.dataset.k = pic.id;
      el.width = pic.width;
      el.height = pic.height;
      el.getContext('2d').drawImage(pic, 0, 0);
    }
  }} onPointerDown=${(e) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    at(e);
  }} onPointerMove=${(e) => (e.pointerType === 'mouse' || e.buttons) && at(e)} onPointerUp=${(e) => at(e, true)} onPointerLeave=${() => setSpot(null)} /><${IconBtn} n="x" label="收起圖片" kind="soft" onClick=${onClose} />${spot && html`<${Loupe} src=${pic} px=${spot.x} py=${spot.y} at=${spot.at} room=${room} label=${spot.hex.toUpperCase()} />`}</div>`;
}
export default function Colors({ query }) {
  const pane = usePane(),
    box = useRef(),
    [hex, setHex] = useState(() => toHex(query.c || '') || recent()[0] || '#ffd66b'),
    [pic, setPic] = useState(null),
    [found, setFound] = useState([]),
    scale = useMemo(() => scaleOf(hex), [hex]),
    pick = (h) => {
      if (!h) return;
      setHex(h);
      remember(h);
    },
    list = palettes(),
    white = contrast(hex, '#ffffff'),
    dark = contrast(hex, '#2f2822');
  const open = async (files) => {
      const f = [...(files || [])][0];
      if (!f) return;
      try {
        const { canvas } = await toCanvas(f, { max: 1800 });
        canvas.id = shortId(6);
        setPic(canvas);
        const l = await colorsOf(f, 6).catch(() => []);
        setFound(l.map((x) => x.hex));
        if (l[0]) pick(l[0].hex);
      } catch (e) {
        toast(e.message, { tone: 'bad' });
      }
    },
    ask = async () => open(await pickFiles({ accept: 'image/*' }));
  useFileDrop(box, ({ files }) => open(files));
  const verdict = (n) => (n >= 7 ? '很清楚' : n >= 4.5 ? '看得清楚' : n >= 3 ? '只適合大字' : '看不清楚');
  const more = (p) => (e) =>
    menu(e, [
      {
        label: '改名字',
        icon: 'pencil',
        run: async () => {
          const name = await prompt({ title: '色卡的名字', value: p.name });
          if (name?.trim()) save((l) => l.map((x) => (x.id === p.id ? { ...x, name: name.trim() } : x)));
        },
      },
      { label: '複製全部色碼', icon: 'copy', run: () => copy(p.colors.map((c) => c.toUpperCase()).join(' ')) },
      { label: '存成圖片', icon: 'download', run: () => sheetOf(p) },
      '-',
      {
        label: '刪掉這張色卡',
        icon: 'trash-2',
        danger: true,
        run: () => {
          save((l) => l.filter((x) => x.id !== p.id));
          toast('刪掉了', { action: { label: '復原', run: () => save((l) => [p, ...l]) } });
        },
      },
    ]);
  const drop = (p, c) => (e) =>
    menu(e, [
      { label: '複製', icon: 'copy', run: () => copy(c.toUpperCase()) },
      {
        label: '從這張拿掉',
        icon: 'x',
        run: () =>
          save((l) =>
            l
              .map((x) => (x.id === p.id ? { ...x, colors: x.colors.filter((y) => y !== c) } : x))
              .filter((x) => x.colors.length),
          ),
      },
    ]);
  return html`<${Page} title="取色" back=${() => pane.go('#/capture')} actions=${canDrop() ? html`${pane.size === 'narrow' ? html`<${IconBtn} n="image" label="從圖片取色" onClick=${ask} />` : html`<${Btn} icon="image" onClick=${ask}>從圖片</${Btn}>`}<${Btn} kind="primary" icon="pipette" onClick=${async () => pick(await eyedrop())}>從螢幕</${Btn}>` : html`<${Btn} kind="primary" icon="image" onClick=${ask}>從圖片</${Btn}>`}><div class="cp-colors" ref=${box}>
    <div class="cp-now"><button type="button" class="cp-card" style=${{ background: hex, color: inkOn(hex) }} onClick=${() => copy(hex.toUpperCase())}><b>${nameOf(hex)}</b><span>${hex.toUpperCase()}</span><${Icon} n="copy" /></button>
      <div class="cp-forms">${colorForms(hex)
        .slice(0, 5)
        .map(
          (f) =>
            html`<button type="button" key=${f.name} onClick=${() => copy(f.value)}><small>${f.name}</small><code>${f.value}</code><${Icon} n="copy" /></button>`,
        )}<p>${[
        ['白底', '#ffffff', white],
        ['深底', '#2f2822', dark],
      ].map(
        ([n, bg, v]) => html`<span key=${n}><i style=${{ background: bg, color: hex }}>Aa</i>${n}${verdict(v)}</span>`,
      )}</p></div></div>
    ${
      pic &&
      html`<${Picture} pic=${pic} onPick=${pick} onClose=${() => {
        setPic(null);
        setFound([]);
      }} />`
    }${found.length > 0 && html`<div class="cp-strip">${found.map((c) => html`<${Chip} key=${c} hex=${c} on=${c === hex} onPick=${pick} />`)}</div>`}
    <div class="cp-scale" role="group" aria-label="深淺">${scale.map(
      (s) =>
        html`<button type="button" key=${s.step} title=${s.hex.toUpperCase()} style=${{ background: s.hex, color: inkOn(s.hex) }} onClick=${() => {
          copy(s.hex.toUpperCase());
        }}><small>${s.step}</small></button>`,
    )}</div>
    <div class="cp-row"><${Btn} icon="bookmark-plus" onClick=${() => keepColor(hex)}>收進色卡</${Btn}>${
      list.length > 0 &&
      html`<${Btn} kind="plain" onClick=${(e) =>
        menu(
          e,
          [
            ...list.map((p) => ({
              label: p.name,
              checked: p.id === settings.peek('capture.palette'),
              run: () => {
                settings.set('capture.palette', p.id);
                keepColor(hex, p.id);
              },
            })),
            '-',
            {
              label: '新的色卡',
              icon: 'plus',
              run: async () => {
                const name = await prompt({ title: '色卡的名字', placeholder: '例如：網站配色' });
                if (!name?.trim()) return;
                const id = shortId(8);
                save((l) => [{ id, name: name.trim(), colors: [], at: today() }, ...l]);
                keepColor(hex, id);
              },
            },
          ],
          { title: '收進哪一張' },
        )}>選一張</${Btn}>`
    }</div>
    ${recent().length > 1 && html`<${Section} title="最近的顏色"><div class="cp-dotrow">${recent().map((c) => html`<button type="button" key=${c} style=${{ '--c': c }} class=${c === hex ? 'is-on' : ''} aria-label=${c} title=${c.toUpperCase()} onClick=${() => setHex(c)} />`)}</div></${Section}>`}
    ${list.map((p) => html`<${Section} key=${p.id} title=${p.name} note=${p.colors.length || ''} action=${html`<${IconBtn} n="dots-three" label=${`「${p.name}」更多`} onClick=${more(p)} />`}><div class="cp-strip">${p.colors.map((c) => html`<${Chip} key=${c} hex=${c} on=${c === hex} onPick=${setHex} onMenu=${drop(p, c)} />`)}</div></${Section}>`)}
    ${!list.length && html`<${Empty} small icon="swatch-book" title="還沒有色卡" text="把喜歡的顏色收在一起，下次直接拿來用。" />`}</div></${Page}>`;
}
/** 整張色卡存成圖片 */
function sheetOf(p) {
  const n = p.colors.length,
    W = 220,
    c = document.createElement('canvas');
  c.width = Math.max(1, n) * W;
  c.height = 320;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, 320);
  p.colors.forEach((h, i) => {
    g.fillStyle = h;
    g.fillRect(i * W, 0, W, 230);
    g.fillStyle = '#2f2822';
    g.font = '600 24px "Noto Sans TC", sans-serif';
    g.fillText(nameOf(h), i * W + 16, 268);
    g.font = '20px monospace';
    g.fillText(h.toUpperCase(), i * W + 16, 298);
  });
  c.toBlob((b) => download(b, `${p.name}.png`, 'image/png'));
}
