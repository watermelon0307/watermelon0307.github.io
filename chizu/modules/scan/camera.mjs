// 連續拍：對準紙，框線會自己貼上去；停穩了就自動拍。拍完馬上能拍下一頁，拉正和去陰影在背景做。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { Btn, IconBtn, Icon, Img, Seg, Empty, toast, pickFiles, loadCSS, reduced, cx } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane, useBare } from '../../core/router.mjs';
import { newCanvas } from '../../ocr/image.mjs';
import { readCodes } from '../../ocr/codes.mjs';
import { findIn } from './work.mjs';
import { dist } from './geometry.mjs';
import { addPage, newScan, isImage } from './data.mjs';

void loadCSS(new URL('../capture/style.css', import.meta.url).href);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const WHY = {
  NotAllowedError: '相機沒有開。到瀏覽器的網站設定允許相機，再試一次。',
  NotFoundError: '這台裝置沒有相機。',
  NotReadableError: '相機被別的程式用著。關掉它再試一次。',
};
export const hasCamera = () => !!navigator.mediaDevices?.getUserMedia;
/** 拿一張清楚的：手機的相機能拍照就用拍的，不行就用畫面上這一格 */
async function still(video, track) {
  if (typeof ImageCapture === 'function' && /Android/i.test(navigator.userAgent))
    try {
      const b = await Promise.race([new ImageCapture(track).takePhoto(), wait(2500)]);
      if (b?.size > 20000) return b;
    } catch {
      /* 有的手機只給影像 */
    }
  const c = newCanvas(video.videoWidth, video.videoHeight);
  c.getContext('2d').drawImage(video, 0, 0);
  return c;
}
const frame = (video, max) => {
  const k = Math.min(1, max / Math.max(video.videoWidth, video.videoHeight)),
    c = newCanvas(video.videoWidth * k, video.videoHeight * k);
  c.getContext('2d', { willReadFrequently: true }).drawImage(video, 0, 0, c.width, c.height);
  return c;
};
const drift = (a, b) => (a && b ? Math.max(...a.map((p, i) => dist(p, b[i]))) : 1);

export default function Camera({ query = {} }) {
  const pane = usePane(),
    v = useRef(),
    [mode, setMode] = useState(query.mode === 'qr' ? 'qr' : 'doc'),
    [bad, setBad] = useState(''),
    [turn, setTurn] = useState(0),
    [ratio, setRatio] = useState(0.75),
    [quad, setQuad] = useState(null),
    [flash, setFlash] = useState(0),
    [torch, setTorch] = useState(null),
    [auto, setAuto] = useState(settings.peek('scan.auto', true)),
    [hold, setHold] = useState(0),
    [code, setCode] = useState(null),
    [id, setId] = useState(query.to || null),
    track = useRef(null),
    now = useRef({}),
    scan = useRef(query.to || null);
  now.current = { mode, auto, code };
  useBare();
  const doc = id && store.get(id),
    pages = doc?.pages || [],
    last = pages.at(-1),
    leave = () => (pages.length ? pane.go('#/scan/' + id, { replace: true }) : pane.go('#/scan', { replace: true }));
  const take = async (source) => {
      scan.current ||= newScan().id;
      setId(scan.current);
      try {
        const r = await addPage(scan.current, source);
        r?.done.catch(() => {});
      } catch (e) {
        toast(e.message, { tone: 'bad' });
      }
    },
    shoot = async () => {
      if (!track.current || now.current.busy) return;
      now.current.busy = true;
      setFlash((n) => n + 1);
      try {
        await take(await still(v.current, track.current));
      } finally {
        now.current.busy = false;
      }
    };
  const pick = async () => {
    const l = [...((await pickFiles({ accept: 'image/*,.heic', multiple: true })) || [])].filter(isImage);
    for (const f of l) await take(f);
    if (l.length) pane.go('#/scan/' + scan.current, { replace: true });
  };
  useEffect(() => {
    let dead = false,
      stream;
    setBad('');
    (async () => {
      if (!hasCamera()) return setBad('這個瀏覽器不能直接開相機。');
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 } },
        });
      } catch (e) {
        return !dead && setBad(WHY[e.name] || '相機打不開，再試一次。');
      }
      if (dead) return stream.getTracks().forEach((t) => t.stop());
      const el = v.current;
      el.srcObject = stream;
      track.current = stream.getVideoTracks()[0];
      await el.play().catch(() => {});
      if (track.current.getCapabilities?.().torch) setTorch(false);
      const size = () => el.videoWidth && setRatio(el.videoWidth / el.videoHeight);
      size();
      el.onresize = size;
      watch();
    })();
    // 框線：每一格都找一次紙；連續停穩一秒就拍。拍過的那張要先移開，才會拍下一張
    const watch = async () => {
      let past = null,
        since = 0,
        taken = null,
        miss = 0;
      while (!dead) {
        const el = v.current,
          n = now.current;
        if (!el?.videoWidth || document.hidden) {
          await wait(300);
          continue;
        }
        if (n.mode === 'qr') {
          setQuad(null);
          if (!n.code) {
            const [c] = await readCodes(frame(el, 1000)).catch(() => []);
            if (c && !dead) {
              setCode(c);
              navigator.vibrate?.(40);
            }
          }
          await wait(180);
          continue;
        }
        const r = await findIn(frame(el, 340), { quick: true }).catch(() => null),
          q = r?.score > 0.72 ? r.quad : null;
        if (dead) return;
        if (!q) {
          if (++miss > 3) {
            past = null;
            since = 0;
            setQuad(null);
            setHold(0);
          }
          if (miss > 5) taken = null;
          await wait(90);
          continue;
        }
        miss = 0;
        const moved = drift(past, q);
        past = past && moved < 0.05 ? past.map((p, i) => [p[0] * 0.5 + q[i][0] * 0.5, p[1] * 0.5 + q[i][1] * 0.5]) : q;
        setQuad(past);
        if (moved > 0.022) {
          since = performance.now();
          if (taken && drift(taken, q) > 0.09) taken = null;
        }
        if (!since) since = performance.now();
        const t = performance.now() - since;
        if (n.auto && !taken) {
          setHold(Math.min(1, t / 1000));
          if (t > 1000) {
            taken = past;
            setHold(0);
            since = 0;
            await shoot();
          }
        } else setHold(0);
        await wait(70);
      }
    };
    return () => {
      dead = true;
      stream?.getTracks().forEach((t) => t.stop());
      track.current = null;
    };
  }, [turn]);
  const light = async () => {
    try {
      await track.current.applyConstraints({ advanced: [{ torch: !torch }] });
      setTorch(!torch);
    } catch {
      setTorch(null);
    }
  };
  return html`<div class="sc-cam"><header><${IconBtn} n="x" label="關掉相機" onClick=${leave} /><${Seg} size="s" label="掃什麼" value=${mode} options=${[
    { v: 'doc', label: '文件' },
    { v: 'qr', label: 'QR、條碼' },
  ]} onChange=${(m) => {
    setMode(m);
    setCode(null);
    setHold(0);
  }} />${torch === null ? html`<i class="sc-none" />` : html`<${IconBtn} n=${torch ? 'zap' : 'zap-off'} label=${torch ? '關燈' : '開燈'} on=${torch} onClick=${light} />`}</header>
    <div class="sc-room">${
      bad
        ? html`<div class="sc-bad"><${Empty} icon="camera-off" title=${bad} text="也可以用裝置的相機拍好，再選進來。" action=${html`<${Btn} onClick=${() => setTurn((n) => n + 1)}>再試一次</${Btn}><${Btn} kind="primary" onClick=${pick}>選照片</${Btn}>`} /></div>`
        : html`<div class=${cx('sc-view', mode === 'qr' && 'is-qr')} style=${{ '--r': ratio }}><video ref=${v} muted playsinline autoplay aria-label="相機畫面" />
      ${quad && mode === 'doc' && html`<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polygon points=${quad.map(([x, y]) => `${(x * 100).toFixed(2)},${(y * 100).toFixed(2)}`).join(' ')} style=${{ '--h': hold }} /></svg>`}${flash > 0 && !reduced.value && html`<i class="sc-flash" key=${flash} />`}</div>`
    }</div>
    ${
      mode === 'qr'
        ? html`<footer class="is-qr">${code ? html`<${Found} code=${code} again=${() => setCode(null)} />` : html`<p>對準 QR 或商品條碼</p>`}</footer>`
        : html`<footer><button type="button" class="sc-last" onClick=${leave} disabled=${!pages.length} aria-label=${pages.length ? `拍好了，看 ${pages.length} 頁` : '還沒有拍'}>${last ? html`<${Img} key=${last.id} id=${last.out || last.raw} alt="" /><b>${pages.length}</b>` : html`<${Icon} n="files" />`}</button>
      <button type="button" class="sc-shut" aria-label="拍這一頁" disabled=${!!bad} onClick=${shoot} />${
        pages.length
          ? html`<${Btn} kind="primary" onClick=${leave}>好了</${Btn}>`
          : html`<button type="button" class=${cx('sc-auto', auto && 'is-on')} aria-pressed=${auto} onClick=${() => {
              settings.set('scan.auto', !auto);
              setAuto(!auto);
            }}>${auto ? '自動拍' : '手動拍'}</button>`
      }</footer>`
    }</div>`;
}
function Found({ code, again }) {
  const [C, set] = useState(null);
  useEffect(() => {
    import('../capture/read.mjs').then((m) => set(() => m.Code));
  }, []);
  return html`<div class="sc-found">${C && html`<${C} c=${code} />`}<${Btn} block onClick=${again}>再掃一個</${Btn}></div>`;
}
