// 播放器的畫面：影片（或波形）、進度條、一排按鈕。用在播放頁與字幕組。
import { html, useEffect, useMemo, useRef, useState, useCallback } from '../../core/lib.mjs';
import { Btn, Icon, IconBtn, Img, Note, Seg, Slider, menu, popover, toast, useSize, cx, isPhone, isTouch, loadCSS } from '../../core/ui.mjs';
import { useBlobUrl, blobs } from '../../core/blobs.mjs';
import { settings } from '../../core/settings.mjs';
import { WebFrame } from '../../editor/blocks/embed.mjs';
import { setDoing } from '../../mascot/doing.mjs';
import { Captions } from '../subtitles/overlay.mjs';
import { ICON, keepPlace, seen, typeOf } from './data.mjs';
import { clock, lineAt } from './logic.mjs';
import { RATES, makeDeck, openVoice, nowId, remoteDeck, tellSystem, voice } from './deck.mjs';
import { cardOf } from './albums.mjs';
import { madeOf } from './links.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
/** 開一段影音 → { deck, src, gone, made, videoRef }。聲音用共用播放器，離開頁面也繼續播 */
export function useMedia(o, { start } = {}) {
  const made = useMemo(() => madeOf(o), [o.url, o.site]),
    sound = o.mediaType === 'audio' && !made,
    [gone, setGone] = useState(false),
    url = useBlobUrl(o.blobId || (made ? null : o.url)),
    src = made ? null : url;
  const deck = useMemo(() => (made ? remoteDeck(made) : sound ? voice() : makeDeck({ fps: o.fps || 30 })), [o.id, !!made, sound]),
    began = useRef(false);
  useEffect(() => {
    if (!o.blobId) return;
    let on = true;
    blobs.blob(o.blobId).then((b) => on && setGone(!b));
    return () => {
      on = false;
    };
  }, [o.blobId]);
  const from = () => (start !== undefined && start !== null ? start : seen(o) >= 1 ? 0 : o.position || 0);
  useEffect(() => {
    if (!sound || !src) return;
    openVoice(o, src).then((d) => {
      if (start !== undefined && start !== null && !began.current) d.seek(start);
      began.current = true;
    });
  }, [sound, src]);
  // 看到哪裡：停下來、離開、每十五秒記一次
  useEffect(() => {
    if (made && !deck.knows) return;
    const keep = () => {
        if (sound && nowId.peek() !== o.id) return;
        if (deck.t.peek() > 0) keepPlace(o.id, deck.t.peek());
      },
      off = deck.playing.subscribe((p) => {
        if (!p) keep();
        else if (!sound && nowId.peek()) voice().pause();
        setDoing('music', p);
        if (p) cardOf(o).then((card) => tellSystem(deck, card));
      }),
      t = setInterval(() => deck.playing.peek() && keep(), 15000),
      hide = () => keep();
    addEventListener('pagehide', hide);
    return () => {
      clearInterval(t);
      off();
      removeEventListener('pagehide', hide);
      keep();
      if (!sound) setDoing('music', false);
    };
  }, [deck, o.id]);
  const videoRef = useRef(null);
  return {
    deck,
    src,
    gone,
    made,
    sound,
    videoRef,
    begin: (el) => {
      if (!el || began.current) return;
      began.current = true;
      const t = from();
      if (t > 0) el.currentTime = t;
    }
  };
}

/** 畫面本身。caps：{ items, style, show } 疊字幕 */
export function Stage({ o, m, caps, onRelink, children, plain }) {
  const { deck, src, gone, made } = m,
    [live, setLive] = useState(false),
    frame = useRef(),
    bad = deck.bad.value;
  // 同一個函式：每次重畫都換的話，影片會一直被拔掉再接上，播放狀態跟著來回跳
  const take = useCallback(
    (el) => {
      m.videoRef.current = el;
      deck.attach(el);
    },
    [deck]
  );
  useEffect(() => {
    if (made && live) {
      deck.attach(frame.current);
      return () => deck.attach(null);
    }
  }, [made, live]);
  useEffect(
    () => () => {
      if (deck.kind === 'file' && !m.sound) deck.attach(null);
    },
    [deck]
  );
  if (made)
    return html`<div class=${cx('mda-stage is-site', made.h && 'is-low')} style=${{ '--ratio': made.ratio || 16 / 9, ...(made.h && { '--h': made.h + 'px' }) }}>${
      live
        ? html`<${WebFrame} frameRef=${frame} src=${autoplay(made)} title=${o.title} />`
        : html`<button type="button" class="mda-poster" onClick=${() => setLive(true)} aria-label=${`播放（使用 ${o.site} 的播放器）`}>${
            o.coverUrl &&
            html`<img src=${o.coverUrl} alt="" referrerpolicy="no-referrer" onError=${(e) => {
              e.currentTarget.hidden = true;
            }} />`
          }<span class="mda-big"><${Icon} n="play" fill /></span></button>`
    }</div>`;
  if (gone)
    return html`<div class="mda-stage is-none"><${Icon} n="file-x" /><p>檔案不在這台裝置上，筆記和逐字稿都還在。<br />選同一個檔案，就能接著看。</p><${Btn} onClick=${onRelink}>選檔案</${Btn}></div>`;
  // 聲音共用一個播放器，錯誤要是這一段的才算
  if (bad && (!m.sound || nowId.value === o.id)) return html`<div class="mda-stage is-none"><${Icon} n="circle-alert" /><p>${cannot(o, m)}</p></div>`;
  if (m.sound)
    return o.cover || o.coverUrl
      ? html`<div class="mda-voice"><${Cover} o=${o} ratio=${1} /><${Wave} o=${o} deck=${deck} /></div>`
      : html`<${Wave} o=${o} deck=${deck} />`;
  return html`<div class="mda-stage" style=${{ '--ratio': o.w && o.h ? o.w / o.h : 16 / 9 }} onClick=${(e) => {
    if (!plain && e.target.closest('video')) deck.toggle();
  }} onDblClick=${(e) => !plain && !isTouch.peek() && fullscreen(e.currentTarget.closest('.mda-screen') || e.currentTarget)}>
    <video ref=${take} src=${src || undefined} playsinline preload="metadata" aria-label=${o.title} onLoadedMetadata=${(e) => m.begin(e.currentTarget)} />
    ${caps?.items?.length > 0 && html`<${Captions} deck=${deck} items=${caps.items} style=${caps.style} show=${caps.show} w=${o.w || 16} h=${o.h || 9} version=${caps.version} />`}${children}</div>`;
}
const cannot = (o, m) =>
  !o.blobId && o.url
    ? '這個網址的檔案打不開。可能是沒有網路，或檔案已經搬走了。'
    : o.why ||
      (m.sound ? '這個瀏覽器放不出這段聲音。轉成 MP3 或 M4A 再加進來就可以。' : '這個瀏覽器放不出這支影片。轉成 MP4（H.264）再加進來就可以。');
// 使用者已經按了播放，嵌入播放器打開就直接播
const autoplay = (made) => made.src + (made.src.includes('?') ? '&' : '?') + (['youtube', 'vimeo'].includes(made.api || '') ? 'autoplay=1' : '');
export function fullscreen(box) {
  const v = box.querySelector('video');
  if (document.fullscreenElement) return document.exitFullscreen();
  if (box.requestFullscreen) return box.requestFullscreen().catch(() => {});
  if (v?.webkitEnterFullscreen) v.webkitEnterFullscreen();
}

/** 聲音沒有畫面，波形就是畫面，也是進度條 */
function Wave({ o, deck }) {
  const box = useRef(),
    size = useSize(box),
    n = Math.max(24, Math.min(120, Math.floor((size?.width || size?.w || 360) / 6))),
    src = o.wave?.length ? o.wave : Array.from({ length: 48 }, () => 0.12),
    bars = Array.from({ length: n }, (_, i) => src[Math.floor((i * src.length) / n)]),
    dur = deck.dur.value || o.duration || 1;
  useEffect(() => {
    const el = box.current;
    return deck.t.subscribe((t) => el?.style.setProperty('--at', `${(t / (deck.dur.peek() || o.duration || 1)) * 100}%`));
  }, [deck, o.duration]);
  const go = (e) => {
    const r = box.current.getBoundingClientRect();
    deck.seek(((e.clientX - r.left) / r.width) * dur);
  };
  const row = html`<i>${bars.map((h, i) => html`<b key=${i} style=${{ height: `${Math.max(5, h * 100)}%` }} />`)}</i>`;
  return html`<div class="mda-wave" ref=${box} onPointerDown=${(e) => {
    if (e.button) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    go(e);
  }} onPointerMove=${(e) => e.buttons && go(e)}>${row}<div class="mda-wave-on" aria-hidden="true">${row}</div></div>`;
}

/** 進度條：分成一章一章，看得到 A-B 和筆記的位置 */
export function Bar({ o, deck, chapters = [], marks = [] }) {
  const box = useRef(),
    [tip, setTip] = useState(null),
    dur = deck.dur.value || o.duration || 0,
    loop = deck.loop.value,
    list = chapters.length > 1 ? chapters : [{ t: 0, title: '' }],
    pct = (t) => `${Math.min(100, Math.max(0, (t / (dur || 1)) * 100))}%`;
  useEffect(() => {
    const el = box.current;
    return deck.t.subscribe((t) => {
      if (!el) return;
      const d = deck.dur.peek() || o.duration || 1;
      el.style.setProperty('--at', Math.min(1, t / d));
      el.setAttribute('aria-valuenow', Math.round(t));
      el.setAttribute('aria-valuetext', clock(t));
    });
  }, [deck, o.duration]);
  const at = (e) => {
      const r = box.current.getBoundingClientRect();
      return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * dur;
    },
    hover = (e) => {
      const t = at(e),
        i = lineAt(chapters, t);
      setTip({ t, title: chapters.length > 1 && i >= 0 ? chapters[i].title : '' });
    },
    key = (e) => {
      const d = { ArrowLeft: -5, ArrowRight: 5, PageDown: -30, PageUp: 30 }[e.key];
      if (d) {
        e.preventDefault();
        e.stopPropagation();
        deck.nudge(d);
      }
      if (e.key === 'Home') deck.seek(0);
    };
  if (!dur) return html`<div class="mda-bar is-off" />`;
  return html`<div class="mda-bar" ref=${box} role="slider" tabindex="0" aria-label="播放進度" aria-valuemin="0" aria-valuemax=${Math.round(dur)} onKeyDown=${key} onPointerDown=${(
    e
  ) => {
    if (e.button) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    deck.seek(at(e));
    hover(e);
  }} onPointerMove=${(e) => {
    hover(e);
    if (e.buttons) deck.seek(at(e));
  }} onPointerLeave=${() => setTip(null)} onPointerUp=${(e) => e.pointerType !== 'mouse' && setTip(null)}>
    <div class="mda-segs">${list.map((c, i) => {
      const end = list[i + 1]?.t ?? dur;
      return html`<span key=${i} style=${{ '--from': (c.t || 0) / dur, '--to': end / dur }}><i /></span>`;
    })}</div>
    ${loop && html`<u class=${cx('mda-ab', loop[1] === null && 'is-open')} style=${{ left: pct(loop[0]), width: loop[1] === null ? 0 : pct(loop[1] - loop[0]) }} />`}
    ${marks.slice(0, 200).map((m) => html`<em key=${m.id || m.t} style=${{ left: pct(m.t) }} />`)}<s />${tip && html`<div class="mda-tip" style=${{ left: `clamp(60px, ${pct(tip.t)}, calc(100% - 60px))` }}>${tip.title && html`<span>${tip.title}</span>`}${clock(tip.t)}</div>`}</div>`;
}

/** 手機：時間放在進度條兩端，按鈕那一排才不會擠 */
export const Ends = ({ deck, total, children }) =>
  html`<div class="mda-ends"><time>${clock(deck.t.value)}</time>${children}<time>${clock(deck.dur.value || total || 0)}</time></div>`;
/** 目前時間。自己訂閱，外面不用跟著重畫 */
export const Time = ({ deck, total }) =>
  html`<time class="mda-time">${clock(deck.t.value)}<span>／${clock(deck.dur.value || total || 0)}</span></time>`;

export function speedMenu(anchor, deck) {
  popover(
    anchor,
    () =>
      html`<div class="mda-speed"><b>${+deck.rate.value.toFixed(2)} 倍</b><${Slider} value=${deck.rate.value} min=${0.5} max=${3} step=${0.05} onChange=${(v) => deck.setRate(v)} label="播放速度" /><${Seg} block size="s" value=${String(deck.rate.value)} onChange=${(v) => deck.setRate(+v)} label="常用速度" options=${['0.75', '1', '1.25', '1.5', '2'].map((v) => ({ v, label: v }))} /></div>`,
    { width: 300 }
  );
}
export const canPip = (deck) =>
  deck.kind === 'file' &&
  deck.el?.tagName === 'VIDEO' &&
  (document.pictureInPictureEnabled || deck.el.webkitSupportsPresentationMode?.('picture-in-picture'));
export async function pip(deck) {
  const v = deck.el;
  try {
    if (document.pictureInPictureElement) await document.exitPictureInPicture();
    else if (v.requestPictureInPicture) await v.requestPictureInPicture();
    else v.webkitSetPresentationMode?.(v.webkitPresentationMode === 'picture-in-picture' ? 'inline' : 'picture-in-picture');
  } catch {
    toast('先播放一下，再開子母畫面');
  }
}
const LOOP = (l) => (!l ? 'A-B 重複：從這裡開始' : l[1] === null ? '重複到這裡' : '取消重複');

export function Controls({ o, deck, capsOn, hasCaps, onCaps, onShot, tight, extra = [] }) {
  const on = deck.playing.value,
    loop = deck.loop.value,
    rate = deck.rate.value,
    video = deck.kind === 'file' && o.mediaType !== 'audio',
    small = tight || isPhone.value,
    free = deck.kind !== 'site' || deck.knows;
  if (!free) return null;
  const more = (e) =>
    menu(e.currentTarget, [
      small && { label: LOOP(loop), icon: 'repeat', run: deck.markLoop, checked: !!loop },
      small && video && canPip(deck) && { label: '子母畫面', icon: 'picture-in-picture-2', run: () => pip(deck) },
      video && { label: '上一格', icon: 'step-back', hint: ',', run: () => deck.step(-1) },
      video && { label: '下一格', icon: 'step-forward', hint: '.', run: () => deck.step(1) },
      ...extra,
      { label: '快捷鍵', icon: 'keyboard', run: showKeys }
    ]);
  return html`<div class="mda-ctl"><${IconBtn} n="rotate-ccw" label="退 10 秒" onClick=${() => deck.nudge(-10)} /><button type="button" class="mda-play" aria-label=${on ? '暫停' : '播放'} onClick=${deck.toggle}><${Icon} n=${on ? 'pause' : 'play'} fill /></button><${IconBtn} n="rotate-cw" label="進 10 秒" onClick=${() => deck.nudge(10)} /><${Time} deck=${deck} total=${o.duration} /><span class="mda-gap" />
    <button type="button" class=${cx('mda-rate', rate !== 1 && 'is-on')} aria-label=${`播放速度 ${rate} 倍`} onClick=${(e) => speedMenu(e.currentTarget, deck)}>${+rate.toFixed(2)}×</button>
    ${!small && html`<${IconBtn} n="repeat" label=${LOOP(loop)} on=${!!loop} onClick=${deck.markLoop} />`}${hasCaps && html`<${IconBtn} n="captions" label=${capsOn ? '關掉字幕' : '打開字幕'} on=${capsOn} onClick=${onCaps} />`}${video && onShot && html`<${IconBtn} n="camera" label="截下這一格" onClick=${onShot} />`}${!small && video && canPip(deck) && html`<${IconBtn} n="picture-in-picture-2" label="子母畫面" onClick=${() => pip(deck)} />`}${video && html`<${IconBtn} n="maximize" label="全螢幕" onClick=${(e) => fullscreen(e.currentTarget.closest('.mda-screen'))} />`}<${IconBtn} n="ellipsis" label="更多播放功能" onClick=${more} /></div>`;
}
/** A-B 正在重複時，明白寫出範圍，也好取消 */
export function LoopChip({ deck }) {
  const l = deck.loop.value;
  return l
    ? html`<div class="mda-loop"><${Icon} n="repeat" /><span>${l[1] === null ? `從 ${clock(l[0])} 開始，播到想停的地方再按一次` : `重複 ${clock(l[0])} 到 ${clock(l[1])}`}</span><button type="button" onClick=${() => deck.setLoop(null)}>取消</button></div>`
    : null;
}

const KEYS = [
  ['空白', '播放、暫停'],
  ['← →', '退、進 5 秒'],
  ['J L', '退、進 10 秒'],
  [', .', '上一格、下一格'],
  ['[ ]', '重複的開始、結束'],
  ['\\', '取消重複'],
  ['< >', '慢一點、快一點'],
  ['0–9', '跳到幾成的地方'],
  ['N', '記筆記'],
  ['S', '截下這一格'],
  ['C', '字幕'],
  ['M', '靜音'],
  ['F', '全螢幕'],
  ['P', '子母畫面']
];
export async function showKeys() {
  const { sheet } = await import('../../core/ui.mjs');
  sheet(
    () =>
      html`<dl class="mda-keys">${KEYS.map(([k, v]) => html`<div key=${k}><dt>${k.split(' ').map((x) => html`<kbd key=${x}>${x}</kbd>`)}</dt><dd>${v}</dd></div>`)}</dl>`,
    { title: '快捷鍵', size: 's' }
  );
}

/** 播放頁的快捷鍵。正在打字、開著視窗時不搶 */
export function useKeys(deck, { onNote, onShot, onCaps, box, off } = {}) {
  const now = useRef();
  now.current = { onNote, onShot, onCaps, off };
  useEffect(() => {
    const press = (e) => {
      if (
        now.current.off ||
        e.defaultPrevented ||
        e.isComposing ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.target.closest?.('input,textarea,select,[contenteditable=true],[contenteditable=""],[role=slider],[role=menu]') ||
        document.querySelector('[aria-modal=true]')
      )
        return;
      const t = deck.t.peek(),
        l = deck.loop.peek(),
        space = e.key === ' ';
      if (space && e.target.closest?.('button,a')) return;
      const run =
        {
          ' ': deck.toggle,
          k: deck.toggle,
          j: () => deck.nudge(-10),
          l: () => deck.nudge(10),
          ArrowLeft: () => deck.nudge(-5),
          ArrowRight: () => deck.nudge(5),
          ',': () => deck.step(-1),
          '.': () => deck.step(1),
          '[': () => deck.setLoop([t, l && l[1] > t ? l[1] : null]),
          ']': () => l && t > l[0] && deck.setLoop([l[0], t]),
          '\\': () => deck.setLoop(null),
          '<': () => deck.setRate(RATES.filter((r) => r < deck.rate.peek()).pop() || 0.5),
          '>': () => deck.setRate(RATES.find((r) => r > deck.rate.peek()) || 3),
          n: now.current.onNote,
          s: now.current.onShot,
          c: now.current.onCaps,
          m: deck.mute,
          f: () => box.current?.querySelector('.mda-screen') && fullscreen(box.current.querySelector('.mda-screen')),
          p: () => canPip(deck) && pip(deck)
        }[e.key.length === 1 && !'<>'.includes(e.key) ? e.key.toLowerCase() : e.key] ||
        (/^[0-9]$/.test(e.key) && (() => deck.seek((deck.dur.peek() * +e.key) / 10)));
      if (run) {
        e.preventDefault();
        run();
      }
    };
    addEventListener('keydown', press);
    return () => removeEventListener('keydown', press);
  }, [deck]);
}
export const captionsOn = () => settings.get('media.captions', true);
export { ICON, typeOf };
export const Cover = ({ o, ratio }) => {
  const sound = o.mediaType === 'audio',
    art = o.cover || o.coverUrl,
    wave = sound && !art;
  return html`<div class=${cx('mda-cover', wave && 'is-wave', sound && art && 'is-art')} style=${ratio && { '--ratio': ratio }}>${
    o.cover
      ? html`<${Img} id=${o.cover} alt="" />`
      : o.coverUrl
        ? html`<img src=${o.coverUrl} alt="" loading="lazy" referrerpolicy="no-referrer" onError=${(e) => {
            e.currentTarget.remove();
          }} />`
        : wave && o.wave?.length
          ? html`<i>${o.wave.map((h, i) => html`<b key=${i} style=${{ height: `${Math.max(6, h * 100)}%` }} />`)}</i>`
          : html`<${Icon} n=${ICON[typeOf(o)]} />`
  }</div>`;
};
