// Live2D 模型當桌寵。真正畫圖的是隔離頁（app/live2d.html），這裡只把模型交過去、告訴它現在要擺什麼樣子。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { blobs } from '../../core/blobs.mjs';
import { cx } from '../../core/ui.mjs';
import { touchNow } from './pet.mjs';
import { openPack, partOf } from './live-file.mjs';

const PAGE = new URL('../../app/live2d.html', import.meta.url).href, TAG = 'chizu-live2d', BROKEN = '這個模型打不開，檔案可能壞了。重新下載或匯出一次再放進來。', AWAY = '畫 Live2D 的程式還沒下載到。連上網路後再試一次。';
const image = (s) => (typeof s === 'string' && s.length < 60000 && /^data:image\/(webp|png);base64,[\w+/=]+$/.test(s) ? s : '');

// 打開隔離頁，認得是自己開的那一頁才把模型交出去；之後都走專用的線，別的網頁插不進來
function connect(frame, pack, first, on) {
  let port = null; const slow = setTimeout(() => on({ type: 'error', text: '模型載入太久了。重新整理一次再試。' }), 30000);
  const hear = ({ data: m }) => { if (!['ready', 'error', 'lost'].includes(m?.type)) return; clearTimeout(slow); on({ type: m.type, text: String(m.text || BROKEN).slice(0, 90), thumb: image(m.thumb) }); };
  const hello = (e) => { if (port || e.source !== frame.contentWindow || e.origin !== location.origin || e.data?.tag !== TAG || e.data.type !== 'hello') return; const line = new MessageChannel(); port = line.port1; port.onmessage = hear; e.source.postMessage({ tag: TAG, type: 'load', pack, first }, location.origin, [line.port2, ...pack.files.map((f) => f.bytes)]); };
  const missing = () => setTimeout(() => { if (!port && frame.isConnected) { clearTimeout(slow); on({ type: 'error', text: AWAY }); } }, 1500);
  addEventListener('message', hello); frame.addEventListener('load', missing); frame.src = PAGE;
  return { send: (m) => port?.postMessage(m), close() { clearTimeout(slow); removeEventListener('message', hello); frame.removeEventListener('load', missing); port?.close(); } };
}
// 放進來之前先真的開一次：打不開就不留，順便拍一張清單用的小圖
export function tryLive(bytes, map) {
  const frame = document.createElement('iframe'); frame.className = 'mp-try'; frame.tabIndex = -1; frame.setAttribute('aria-hidden', 'true'); document.body.append(frame); let line = null;
  return new Promise((ok, no) => { line = connect(frame, openPack(bytes), { ...partOf({ map }, 'idle'), thumb: true, still: true }, (m) => (m.type === 'ready' ? ok({ thumb: m.thumb }) : no(new Error(m.text)))); }).finally(() => { line?.close(); frame.remove(); });
}

export function Live({ body, state = 'idle', size, flip, still, poke = 0 }) {
  const frame = useRef(), line = useRef(null), was = useRef(state), [ready, setReady] = useState(false), [err, fail] = useState(''), [round, again] = useState(0);
  const look = { ...partOf(body, state), zoom: body.zoom || 1, x: body.x || 0, y: body.y || 0, walk: state === 'walk' ? (flip ? -1 : 1) : 0, still: !!still }, sign = JSON.stringify(look), eyes = touchNow().look && !still;
  useEffect(() => {
    let live = true, own = null; setReady(false); fail('');
    (async () => {
      const blob = await blobs.blob(body.blob); if (!blob) throw new Error('找不到模型檔。可能換了裝置，請重新放進來。'); const pack = openPack(new Uint8Array(await blob.arrayBuffer())); if (!live) return;
      own = line.current = connect(frame.current, pack, JSON.parse(sign), (m) => { if (!live) return; if (m.type === 'ready') setReady(true); else if (m.type === 'lost' && round < 2) again(round + 1); else { setReady(false); fail(m.type === 'lost' ? '這台裝置的顯示記憶體不夠，先換小一點的模型。' : m.text); } });
    })().catch((e) => live && fail(e.message || BROKEN));
    return () => { live = false; own?.close(); if (line.current === own) line.current = null; };
  }, [body.blob, round]);
  useEffect(() => { if (ready) line.current?.send({ type: 'set', ...look }); }, [ready, sign]);
  // 同時換了姿勢就讓姿勢自己演，不要被「點一下」蓋掉
  useEffect(() => { const same = was.current === state; was.current = state; if (poke && same) line.current?.send({ type: 'tap', ...(body.map?.tap || {}) }); }, [poke, state]);
  // 捲到看不見的地方就停；分頁在背景時那一頁自己會停
  useEffect(() => { const io = new IntersectionObserver((l) => line.current?.send({ type: 'show', on: l.at(-1).isIntersecting })); io.observe(frame.current); return () => io.disconnect(); }, [ready]);
  useEffect(() => {
    if (!ready || !eyes) return; let raf = 0, idle = 0; const send = (x, y) => line.current?.send({ type: 'look', x, y }), rest = () => send(0, 0);
    const see = (e) => { raf ||= requestAnimationFrame(() => { raf = 0; const b = frame.current?.getBoundingClientRect(); if (!b) return; const x = e.clientX - b.left - b.width / 2, y = b.top + b.height * 0.3 - e.clientY, d = Math.hypot(x, y) || 1, k = Math.min(1, d / 260); send(x / d * k, y / d * k); clearTimeout(idle); idle = setTimeout(rest, 4000); }); };
    addEventListener('pointermove', see, { passive: true }); return () => { cancelAnimationFrame(raf); clearTimeout(idle); removeEventListener('pointermove', see); rest(); };
  }, [ready, eyes]);
  const box = { width: size + 'px', height: size + 'px' };
  return html`<span class=${cx('mp-solid', ready && 'is-ready')} style=${box}><iframe ref=${frame} title="Live2D" tabindex="-1" aria-hidden="true" style=${box} />${err && html`<small>${err}</small>`}</span>`;
}
