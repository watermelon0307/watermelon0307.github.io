// 動圖和影片一格一格看。GIF 自己拆；影片照格數一格一格跳。
import { html, useRef, useState, useEffect } from '../../core/lib.mjs';
import { Btn, IconBtn, Seg, Slider, Spinner, sheet, toast, useLatest, useSize } from '../../core/ui.mjs';
import { blobs } from '../../core/blobs.mjs';
import { readGif, gifPlayer } from './gif.mjs';
import { storePicture } from './data.mjs';
import { lengthOf } from './io.mjs';
import { fitBox } from './shot.mjs';

const SPEEDS = [{ v: 0.25, label: '¼' }, { v: 0.5, label: '½' }, { v: 1, label: '1×' }], USUAL = [12, 15, 24, 25, 30, 48, 50, 60, 120];
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const once = (el, name, ms) => Promise.race([new Promise((ok) => el.addEventListener(name, ok, { once: true })), wait(ms)]);

async function gifSource(blob) {
  const gif = readGif(new Uint8Array(await blob.arrayBuffer())), p = gifPlayer(gif), data = new ImageData(gif.w, gif.h);
  return { w: gif.w, h: gif.h, count: p.count, ms: (i) => p.ms(i), async draw(g, i) { data.data.set(p.frame(i)); g.putImageData(data, 0, 0); }, end() {} };
}
/** 放一小段，看兩格之間差多久。瀏覽器不支援就當 30 格 */
async function countRate(v) {
  if (!v.requestVideoFrameCallback) return 30;
  const at = [];
  const next = () => v.requestVideoFrameCallback((_, info) => { at.push(info.mediaTime); if (at.length < 14) next(); });
  next();
  try { await v.play(); for (let i = 0; i < 20 && at.length < 14; i++) await wait(60); } catch { /* 不能自動播就用估的 */ }
  v.pause();
  const gaps = at.slice(1).map((t, i) => t - at[i]).filter((d) => d > 0.004).sort((a, b) => a - b), mid = gaps[gaps.length >> 1];
  if (!mid) return 30;
  const near = USUAL.reduce((a, b) => (Math.abs(b - 1 / mid) < Math.abs(a - 1 / mid) ? b : a));
  return Math.abs(near * mid - 1) < 0.06 ? near : 1 / mid;
}
async function videoSource(blob) {
  const v = document.createElement('video'), url = URL.createObjectURL(blob);
  Object.assign(v, { muted: true, playsInline: true, preload: 'auto', src: url });
  const end = () => { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); };
  const ready = await Promise.race([new Promise((ok, no) => { v.onloadeddata = () => ok(true); v.onerror = () => no(new Error('這個影片格式瀏覽器打不開')); }), wait(20000)]).catch((e) => { end(); throw e; });
  if (!ready) { end(); throw new Error('影片讀太久了，換短一點的試試'); }
  const all = await lengthOf(v), rate = await countRate(v), count = Math.max(1, Math.floor(all * rate + 0.01));
  return { w: v.videoWidth, h: v.videoHeight, count, rate, ms: () => 1000 / rate, end, async draw(g, i) { const t = Math.min(all - 0.001, (i + 0.5) / rate); if (Math.abs(v.currentTime - t) > 0.0005) { const done = once(v, 'seeked', 2500); v.currentTime = t; await done; } g.drawImage(v, 0, 0); } };
}

export function openFrames(s, id) { return sheet(({ close }) => html`<${Frames} s=${s} id=${id} close=${close} />`, { bare: true, size: 'full', title: '逐格', cls: 'rb-full' }).done; }
function Frames({ s, id, close }) {
  const n = s.surface.node(id), box = useRef(), canvas = useRef(), src = useRef(null), size = useSize(box), at = useRef(0), busy = useRef(false), want = useRef(null);
  const [info, setInfo] = useState(null), [bad, setBad] = useState(''), [i, setI] = useState(0), [on, setOn] = useState(false), [speed, setSpeed] = useState(1), [mirror, setMirror] = useState(false), [gray, setGray] = useState(false);
  // 拉滑桿時會一直要求新的格子，只畫最後要的那一格
  const show = async (k) => {
    const from = src.current; if (!from) return;
    want.current = ((k % from.count) + from.count) % from.count;
    if (busy.current) return;
    busy.current = true;
    while (want.current !== null && src.current) { const now = want.current; want.current = null; await from.draw(canvas.current.getContext('2d'), now); at.current = now; setI(now); }
    busy.current = false;
  };
  useEffect(() => {
    let live = true;
    (async () => {
      const blob = await blobs.blob(n.data.media.blobId || n.data.blobId);
      if (!blob) throw new Error('原檔不在這台裝置上');
      const got = n.data.media.type === 'gif' ? await gifSource(blob) : await videoSource(blob);
      if (!live) { got.end(); return; }
      src.current = got; Object.assign(canvas.current, { width: got.w, height: got.h }); setInfo({ w: got.w, h: got.h, count: got.count, rate: got.rate }); show(0);
    })().catch((e) => { console.warn(e); if (live) setBad(e.message || '打不開這個檔案'); });
    return () => { live = false; src.current?.end(); src.current = null; };
  }, []);
  useEffect(() => {
    if (!on || !info) return undefined;
    let live = true;
    (async () => { while (live && src.current) { const t = performance.now(), ms = src.current.ms(at.current) / speed; await show(at.current + 1); await wait(Math.max(0, ms - (performance.now() - t))); } })();
    return () => { live = false; };
  }, [on, speed, info]);
  const step = (d) => { setOn(false); show(at.current + d); };
  const keys = useLatest({ ArrowRight: () => step(1), ArrowLeft: () => step(-1), ' ': () => setOn((v) => !v), Escape: close });
  useEffect(() => { const down = (e) => { const run = keys.current[e.key]; if (!run || e.target.matches?.('input')) return; e.preventDefault(); e.stopPropagation(); run(); }; addEventListener('keydown', down, true); return () => removeEventListener('keydown', down, true); }, []);
  const put = async () => {
    setOn(false);
    const blob = await new Promise((ok) => canvas.current.toBlob(ok, 'image/png')), name = `${n.data.alt || '畫面'} 第 ${at.current + 1} 格`;
    const node = await storePicture(new File([blob], name + '.png', { type: 'image/png' }), { title: name, from: n.data.from, author: n.data.author });
    s.putPictures([{ ...node, w: n.w, h: (n.w * node.h) / node.w }], { x: n.x + n.w * 1.5 + 16, y: n.y + n.h / 2 });
    toast('這一格放到板上了', { icon: 'check' });
  };
  const fit = info && size.w ? fitBox({ w: info.w, h: info.h }, size.w, size.h) : { w: 0, h: 0 };
  return html`<div class="rb-play is-frames">
    <div class="rb-stage" ref=${box}><canvas ref=${canvas} class="rb-frame" hidden=${!info} style=${{ width: fit.w + 'px', height: fit.h + 'px', transform: mirror ? 'scaleX(-1)' : '', filter: gray ? 'grayscale(1)' : '' }} />${!info && (bad ? html`<p class="rb-dim">${bad}</p>` : html`<${Spinner} size=${28} />`)}</div>
    <${IconBtn} class="rb-close" n="x" label="關閉" onClick=${close} />
    ${info && html`<div class="rb-reel">
      <${Slider} value=${i} min=${0} max=${Math.max(1, info.count - 1)} label="第幾格" onChange=${(v) => { setOn(false); show(v); }} />
      <div><span class="rb-num">${i + 1}／${info.count}</span><${IconBtn} n="step-back" label="上一格" onClick=${() => step(-1)} /><${IconBtn} n=${on ? 'pause' : 'play'} label=${on ? '暫停' : '播放'} onClick=${() => setOn(!on)} /><${IconBtn} n="step-forward" label="下一格" onClick=${() => step(1)} /><${Seg} size="s" label="速度" value=${speed} options=${SPEEDS} onChange=${setSpeed} /><${IconBtn} n="flip-horizontal-2" label="左右翻轉" on=${mirror} onClick=${() => setMirror(!mirror)} /><${IconBtn} n="contrast" label="黑白" on=${gray} onClick=${() => setGray(!gray)} /></div>
      <${Btn} icon="image-plus" onClick=${put}>把這一格放到板上</${Btn}>
    </div>`}
  </div>`;
}
