// 錄畫面：整個畫面或只錄一塊，可以加麥克風、倒數、暫停。換到別頁也會繼續錄，頂端有小牌子可以停。
import { html, signal, useState, useRef, useEffect } from '../../core/lib.mjs';
import {
  Page,
  Btn,
  IconBtn,
  Icon,
  Field,
  Seg,
  List,
  Row,
  Toggle,
  Empty,
  toast,
  download,
  pickFiles, loadCSS,
} from '../../core/ui.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane, go } from '../../core/router.mjs';
import { fmtClock, fmtShort, ymd, hm } from '../../core/time.mjs';
import { askScreen, videoOf, canGrab } from './data.mjs';
import { resizeBox, clampBox } from './marks.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const rec = signal(null); // { state:'pick'|'count'|'on'|'pause'|'done', left, ms, blob, url, video, name }
const put = (p) => {
  rec.value = rec.peek() ? { ...rec.peek(), ...p } : p;
};
let live = null;
const kindOf = () =>
  [
    'video/mp4;codecs=avc1.640028,mp4a.40.2',
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm',
  ].find((t) => {
    try {
      return MediaRecorder.isTypeSupported(t);
    } catch {
      return false;
    }
  }) || '';
const even = (n) => Math.max(2, Math.floor(n / 2) * 2),
  wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** 只留下一塊區域。新的瀏覽器直接裁每一格；其他的畫在畫布上（用背景計時器，切到別的視窗才不會停） */
function cropTrack(stream, video, box) {
  const b = { x: even(box.x), y: even(box.y), width: even(box.w), height: even(box.h) },
    track = stream.getVideoTracks()[0];
  if (typeof MediaStreamTrackProcessor === 'function' && typeof MediaStreamTrackGenerator === 'function') {
    const out = new MediaStreamTrackGenerator({ kind: 'video' }),
      cut = new TransformStream({
        transform(f, c) {
          try {
            const r = {
              x: Math.min(b.x, even(f.codedWidth) - 2),
              y: Math.min(b.y, even(f.codedHeight) - 2),
              width: Math.min(b.width, even(f.codedWidth - b.x)),
              height: Math.min(b.height, even(f.codedHeight - b.y)),
            };
            c.enqueue(new VideoFrame(f, { visibleRect: r, displayWidth: r.width, displayHeight: r.height }));
          } finally {
            f.close();
          }
        },
      });
    new MediaStreamTrackProcessor({ track }).readable
      .pipeThrough(cut)
      .pipeTo(out.writable)
      .catch(() => {});
    return { track: out, stop: () => out.stop() };
  }
  const c = document.createElement('canvas'),
    url = URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),33)'], { type: 'text/javascript' })),
    w = new Worker(url);
  c.width = b.width;
  c.height = b.height;
  const g = c.getContext('2d'),
    paint = () => g.drawImage(video, b.x, b.y, b.width, b.height, 0, 0, b.width, b.height);
  paint();
  w.onmessage = paint;
  const out = c.captureStream(30).getVideoTracks()[0];
  return {
    track: out,
    stop: () => {
      w.terminate();
      URL.revokeObjectURL(url);
      out.stop();
    },
  };
}
/** 電腦的聲音和麥克風混在一起 */
function mixAudio(list) {
  const l = list.filter((s) => s?.getAudioTracks().length);
  if (!l.length) return { tracks: [], stop() {} };
  if (l.length === 1) return { tracks: l[0].getAudioTracks(), stop() {} };
  const ctx = new AudioContext(),
    to = ctx.createMediaStreamDestination();
  for (const s of l) ctx.createMediaStreamSource(s).connect(to);
  return { tracks: to.stream.getAudioTracks(), stop: () => ctx.close() };
}
const close = () => {
  const l = live;
  live = null;
  if (!l) return;
  clearInterval(l.timer);
  l.part?.stop();
  l.mix?.stop();
  for (const s of [l.stream, l.mic]) s?.getTracks().forEach((t) => t.stop());
  if (l.video) l.video.srcObject = null;
};
const hold = (e) => {
  e.preventDefault();
  e.returnValue = '';
};

export async function begin(o) {
  if (typeof MediaRecorder !== 'function') throw new Error('這個瀏覽器不能錄影，更新到新版再試。');
  let mic = null;
  if (o.mic)
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      throw new Error('麥克風打不開。到瀏覽器的網站設定允許麥克風，或先關掉麥克風。');
    }
  const stream = await askScreen({ audio: !!o.sound, stay: o.area === 'part' });
  if (!stream) {
    mic?.getTracks().forEach((t) => t.stop());
    return;
  }
  live = { stream, mic, o, video: await videoOf(stream) };
  stream
    .getVideoTracks()[0]
    .addEventListener('ended', () =>
      ['on', 'pause'].includes(rec.peek()?.state) ? stop() : (close(), (rec.value = null)),
    );
  if (o.area === 'part') return put({ state: 'pick', video: live.video, name: `錄影 ${fmtShort(ymd())} ${hm()}` });
  rec.value = { state: 'count', name: `錄影 ${fmtShort(ymd())} ${hm()}` };
  await roll(null);
}
export async function roll(box) {
  const l = live;
  if (!l) return;
  for (let n = l.o.count || 0; n > 0; n--) {
    put({ state: 'count', left: n });
    await wait(1000);
    if (live !== l) return;
  }
  if (box) l.part = cropTrack(l.stream, l.video, box);
  l.mix = mixAudio([l.stream, l.mic]);
  const mimeType = kindOf(),
    size = box ? box.w * box.h : l.video.videoWidth * l.video.videoHeight,
    r = new MediaRecorder(new MediaStream([l.part?.track || l.stream.getVideoTracks()[0], ...l.mix.tracks]), {
      ...(mimeType && { mimeType }),
      videoBitsPerSecond: Math.round(Math.min(12e6, Math.max(2e6, size * 4))),
    });
  l.rec = r;
  l.chunks = [];
  l.ms = 0;
  l.at = performance.now();
  r.ondataavailable = (e) => e.data.size && l.chunks.push(e.data);
  r.onerror = () => {
    toast('錄到一半出錯了，已經錄好的部分留下來。', { tone: 'bad' });
    stop();
  };
  r.onstop = () => {
    const blob = new Blob(l.chunks, { type: (r.mimeType || 'video/webm').split(';')[0] });
    close();
    removeEventListener('beforeunload', hold);
    put({ state: 'done', blob, url: URL.createObjectURL(blob), video: null });
    if (!location.hash.startsWith('#/capture/record'))
      toast('錄好了', { action: { label: '去看', run: () => go('#/capture/record') } });
  };
  r.start(1000);
  addEventListener('beforeunload', hold);
  dispatchEvent(new Event('chizu:rec'));
  l.timer = setInterval(() => put({ ms: spent() }), 250);
  put({ state: 'on', ms: 0, left: 0, video: null });
}
const spent = () =>
  live ? live.ms + (live.rec?.state === 'recording' ? performance.now() - live.at : 0) : rec.peek()?.ms || 0;
export function pause() {
  const l = live;
  if (!l?.rec) return;
  if (l.rec.state === 'recording') {
    l.ms = spent();
    l.rec.pause();
    put({ state: 'pause' });
  } else {
    l.at = performance.now();
    l.rec.resume();
    put({ state: 'on' });
  }
}
export function stop() {
  const l = live;
  if (!l?.rec || l.rec.state === 'inactive') return;
  put({ ms: spent() });
  l.rec.stop();
}
export function cancel() {
  if (rec.peek()?.url) URL.revokeObjectURL(rec.peek().url);
  close();
  removeEventListener('beforeunload', hold);
  rec.value = null;
}

const BASE = { area: 'all', sound: true, mic: false, count: 3 };
export default function Record() {
  const pane = usePane(),
    r = rec.value,
    back = () => pane.go('#/capture');
  if (!canGrab())
    return html`<${Page} title="錄畫面" back=${back}><${Empty} icon="video-off" title="這個裝置的瀏覽器不讓網頁錄畫面" text="iPhone 和 iPad 從控制中心按錄影鈕，Android 從下拉選單按螢幕錄影。錄好再放進來。" action=${html`<${Btn} kind="primary" icon="upload" onClick=${async () => {
      const f = await pickFiles({ accept: 'video/*' });
      if (f?.length) (await import('../media/add.mjs')).takeFiles(f);
    }}>放進影片</${Btn}>`} /></${Page}>`;
  return html`<${Page} title="錄畫面" back=${back}>${!r ? html`<${Setup} />` : r.state === 'pick' ? html`<${Area} video=${r.video} />` : r.state === 'count' ? html`<div class="cp-fill"><b class="cp-count" key=${r.left}>${r.left || ''}</b><${Btn} kind="plain" onClick=${cancel}>先不要錄</${Btn}></div>` : r.state === 'done' ? html`<${Done} r=${r} />` : html`<div class="cp-fill cp-onair"><b>${fmtClock(r.ms / 1000)}</b><p>${r.state === 'pause' ? '暫停中' : '正在錄，去你要錄的地方操作吧'}</p><div class="cp-row"><${Btn} size="l" icon=${r.state === 'pause' ? 'play' : 'pause'} onClick=${pause}>${r.state === 'pause' ? '繼續' : '暫停'}</${Btn}><${Btn} size="l" kind="primary" icon="square" onClick=${stop}>錄好了</${Btn}></div></div>`}</${Page}>`;
}
function Setup() {
  const [o, setO] = useState({ ...BASE, ...settings.peek('capture.record', {}) }),
    [busy, setBusy] = useState(false),
    put2 = (p) => {
      const n = { ...o, ...p };
      setO(n);
      settings.set('capture.record', n);
    },
    start = async () => {
      setBusy(true);
      try {
        await begin(o);
      } catch (e) {
        toast(e.message, { tone: 'bad' });
      }
      setBusy(false);
    };
  return html`<div class="cz-form cp-setup"><${Field} label="錄哪裡"><div class="cz-opts" style=${{ '--cols': 2 }}>${[
    ['all', '整個畫面', 'monitor'],
    ['part', '只錄一塊', 'crop'],
  ].map(
    ([v, name, icon]) =>
      html`<button type="button" key=${v} class=${o.area === v ? 'is-on' : ''} aria-pressed=${o.area === v} onClick=${() => put2({ area: v })}><${Icon} n=${icon} /><span>${name}</span></button>`,
  )}</div></${Field}>
    <${Field} label="倒數"><${Seg} block label="倒數" value=${o.count} options=${[
      { v: 0, label: '不用' },
      { v: 3, label: '3 秒' },
      { v: 5, label: '5 秒' },
      { v: 10, label: '10 秒' },
    ]} onChange=${(count) => put2({ count })} /></${Field}>
    <${List}><${Row} icon="volume-2" title="電腦的聲音" sub="在瀏覽器的面板裡也要勾「分享音訊」" end=${html`<${Toggle} on=${o.sound} label="電腦的聲音" onChange=${(sound) => put2({ sound })} />`} /><${Row} icon="mic" title="我的聲音" sub="開始前會先問你麥克風的權限" end=${html`<${Toggle} on=${o.mic} label="我的聲音" onChange=${(mic) => put2({ mic })} />`} /></${List}>
    <${Btn} kind="primary" size="l" block icon="video" busy=${busy} onClick=${start}>開始錄</${Btn}></div>`;
}
/** 在畫面上框出要錄的那一塊 */
function Area({ video }) {
  const box = useRef(),
    W = video.videoWidth,
    H = video.videoHeight,
    [b, setB] = useState({
      x: Math.round(W * 0.15),
      y: Math.round(H * 0.15),
      w: Math.round(W * 0.7),
      h: Math.round(H * 0.7),
    }),
    g = useRef(null);
  useEffect(() => {
    video.className = '';
    box.current.prepend(video);
    video.play().catch(() => {});
    return () => video.remove();
  }, [video]);
  const at = (e) => {
      const r = box.current.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H];
    },
    down = (id) => (e) => {
      e.stopPropagation();
      box.current.setPointerCapture?.(e.pointerId);
      g.current = { id, p: at(e), b };
    },
    move = (e) => {
      const s = g.current;
      if (!s) return;
      const [x, y] = at(e);
      setB(
        s.id === 'new'
          ? clampBox(
              { x: Math.min(s.p[0], x), y: Math.min(s.p[1], y), w: Math.abs(x - s.p[0]), h: Math.abs(y - s.p[1]) },
              W,
              H,
            )
          : s.id === 'move'
            ? {
                ...s.b,
                x: Math.round(Math.max(0, Math.min(W - s.b.w, s.b.x + x - s.p[0]))),
                y: Math.round(Math.max(0, Math.min(H - s.b.h, s.b.y + y - s.p[1]))),
              }
            : clampBox(resizeBox(s.b, s.id, x, y), W, H),
      );
    };
  return html`<div class="cp-setup is-wide"><div class="cp-area" ref=${box} style=${{ aspectRatio: `${W} / ${H}`, '--r': W / H }} onPointerDown=${down('new')} onPointerMove=${move} onPointerUp=${() => {
    g.current = null;
  }}><div style=${{ left: (b.x / W) * 100 + '%', top: (b.y / H) * 100 + '%', width: (b.w / W) * 100 + '%', height: (b.h / H) * 100 + '%' }} onPointerDown=${down('move')}>${['nw', 'ne', 'se', 'sw'].map((id) => html`<i key=${id} class=${'is-' + id} onPointerDown=${down(id)} />`)}</div></div>
    <div class="cp-row"><span class="cp-num">${b.w} × ${b.h}</span><i class="cp-gap" /><${Btn} kind="plain" onClick=${cancel}>取消</${Btn}><${Btn} kind="primary" icon="video" disabled=${b.w < 32 || b.h < 32} onClick=${() =>
      roll(b).catch((e) => {
        cancel();
        toast(e.message, { tone: 'bad' });
      })}>錄這一塊</${Btn}></div></div>`;
}
function Done({ r }) {
  const [busy, setBusy] = useState(false),
    ext = r.blob.type.includes('mp4') ? 'mp4' : 'webm',
    name = `${r.name.replace(/[/:]/g, '.')}.${ext}`,
    keep = async () => {
      setBusy(true);
      try {
        const { addFile } = await import('../media/data.mjs'),
          o = await addFile(new File([r.blob], name, { type: r.blob.type }), { title: r.name, from: '錄影' });
        cancel();
        go('#/media/' + o.id);
        toast('存好了');
      } catch (e) {
        toast(e.message || '存不進去，先下載留著。', { tone: 'bad' });
        setBusy(false);
      }
    };
  return html`<div class="cp-setup is-wide"><video class="cp-video" src=${r.url} controls playsinline aria-label="錄好的影片" /><div class="cp-row"><${Btn} kind="plain" icon="rotate-ccw" onClick=${cancel}>重錄</${Btn}><i class="cp-gap" /><${Btn} icon="download" onClick=${() => download(r.blob, name, r.blob.type)}>下載</${Btn}><${Btn} kind="primary" icon="check" busy=${busy} onClick=${keep}>存起來</${Btn}></div></div>`;
}
/** 頂端的小牌子：在別頁也看得到、停得了 */
export function Status() {
  const r = rec.value;
  return r && ['on', 'pause'].includes(r.state)
    ? html`<span class="cp-air"><i class=${r.state === 'pause' ? 'is-off' : ''} /><a href="#/capture/record">${fmtClock(r.ms / 1000)}</a><${IconBtn} n="square" size="s" label="停止錄影" onClick=${stop} /></span>`
    : null;
}
