// 年度回憶影片：把這一年的照片和手帳標題，一張張畫進畫布錄下來。在這台裝置上做，不上傳。
import { html, useState, useRef } from '../../core/lib.mjs';
import { tr } from '../../core/lang.mjs';
import { blobs } from '../../core/blobs.mjs';
import { today } from '../../core/time.mjs';
import { paint } from '../../pixel/grid.mjs';
import { drawPet, SIZE } from '../../pixel/pet.mjs';
import { Btn, Field, Seg, Progress, sheet, toast, download } from '../../core/ui.mjs';
import * as D from './data.mjs';
import { dressed } from './scene.mjs';

export const canFilm = () => typeof MediaRecorder !== 'undefined' && !!HTMLCanvasElement.prototype.captureStream;
const W = 1080, H = 1080, FONT = 'system-ui, "PingFang TC", "Noto Sans TC", sans-serif';
export const openFilm = (p) => sheet(({ close }) => html`<${Film} p=${p} close=${close} />`, { title: '年度回憶影片', sub: D.nameOf(p), icon: 'film-strip', size: 's' }).done;
function Film({ p }) {
  const ph = D.photosOf(p.id), years = [...new Set(ph.map((x) => x.date.slice(0, 4)))], [y, setY] = useState(years[0] || today().slice(0, 4)), [sec, setSec] = useState(2.5), [at, setAt] = useState(null), [out, setOut] = useState(null), cv = useRef(), stop = useRef(false), l = ph.filter((x) => x.date.startsWith(y)).reverse(), pics = l.length > 40 ? l.filter((_, i) => i % Math.ceil(l.length / 40) === 0) : l;
  if (!canFilm()) return html`<p class="mf-quiet">這個瀏覽器不能錄影片，可以改用「印成紀念冊」。</p>`; if (!years.length) return html`<p class="mf-quiet">還沒有照片。手帳放幾張照片，就能做成影片。</p>`;
  const make = async () => {
    stop.current = false; setOut(null); setAt(0); const c = cv.current, x = c.getContext('2d'), mime = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m)), parts = [], pet = document.createElement('canvas'); pet.width = pet.height = SIZE; paint(pet.getContext('2d'), drawPet(dressed(p), 'happy', 0));
    const card = (a, b) => { x.fillStyle = '#F5F9FF'; x.fillRect(0, 0, W, H); x.fillStyle = '#A9D5F5'; x.fillRect(0, H - 190, W, 190); x.imageSmoothingEnabled = false; x.drawImage(pet, W / 2 - 192, H - 190 - 360, 384, 384); x.imageSmoothingEnabled = true; x.textAlign = 'center'; x.fillStyle = '#4B5B70'; x.font = `600 74px ${FONT}`; x.fillText(a, W / 2, 300); x.font = `400 38px ${FONT}`; x.fillText(b, W / 2, 376); };
    const bmps = []; for (const o of pics) { try { bmps.push([o, await createImageBitmap(await blobs.blob(o.id))]); } catch { /* 讀不出來的跳過 */ } }
    card(tr(`${D.nameOf(p)}的 ${y} 年`), tr(`${l.length} 張照片`)); const rec = new MediaRecorder(c.captureStream(30), { ...(mime && { mimeType: mime }), videoBitsPerSecond: 6e6 }); rec.ondataavailable = (e) => e.data.size && parts.push(e.data); const done = new Promise((ok) => { rec.onstop = ok; }); rec.start(500);
    const run = (ms, f) => new Promise((ok) => { const t0 = performance.now(), step = () => { const t = Math.min(1, (performance.now() - t0) / ms); f(t); if (t >= 1 || stop.current) ok(); else setTimeout(step, 33); }; step(); });
    await run(2000, () => card(`${D.nameOf(p)}的 ${y}`, `${l.length} 張照片`));
    for (let i = 0; i < bmps.length && !stop.current; i++) { const [o, b] = bmps[i], fit = Math.max(W / b.width, H / b.height); await run(sec * 1000, (t) => { const k = fit * (1.02 + t * 0.06); x.globalAlpha = Math.min(1, t * 6); x.drawImage(b, (W - b.width * k) / 2, (H - b.height * k) / 2, b.width * k, b.height * k); x.globalAlpha = 1; const txt = [o.date.slice(5).replace('-', '.'), o.m?.first || o.m?.title].filter(Boolean).join('  '); x.font = `500 40px ${FONT}`; x.textAlign = 'left'; const n = x.measureText(txt).width; x.fillStyle = 'rgba(255,255,255,.9)'; x.beginPath(); x.roundRect ? x.roundRect(48, H - 128, n + 56, 76, 18) : x.rect(48, H - 128, n + 56, 76); x.fill(); x.fillStyle = '#4B5B70'; x.fillText(txt, 76, H - 76); }); setAt((i + 1) / bmps.length); }
    if (!stop.current) await run(2200, () => card(tr('謝謝你陪著我'), 'MOFUTOPIA')); rec.stop(); await done; bmps.forEach(([, b]) => b.close?.()); setAt(null); if (stop.current) return; const type = (mime || 'video/webm').split(';')[0], blob = new Blob(parts, { type }); setOut({ blob, url: URL.createObjectURL(blob), name: `${D.nameOf(p)} ${y}.${/mp4/.test(type) ? 'mp4' : 'webm'}` });
  };
  const share = async () => { const f = new File([out.blob], out.name, { type: out.blob.type }); if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; } } download(out.blob, out.name); };
  return html`<div class="mf-form"><canvas ref=${cv} width=${W} height=${H} class="mf-film" hidden=${at == null} />${out && html`<video class="mf-film" src=${out.url} controls playsinline />`}${at == null && !out && html`<${Field} label="哪一年"><${Seg} block label="哪一年" value=${y} options=${years.slice(0, 5).map((v) => ({ v, label: v }))} onChange=${setY} /></${Field}><${Field} label="每張停多久"><${Seg} block label="每張停多久" value=${sec} options=${[{ v: 1.5, label: '1.5 秒' }, { v: 2.5, label: '2.5 秒' }, { v: 4, label: '4 秒' }]} onChange=${setSec} /></${Field}><p class="mf-foot">${pics.length} 張照片，影片約 ${Math.round(pics.length * sec + 4)} 秒，製作也要一樣久。過程中請讓畫面開著。</p>`}${at != null && html`<${Progress} value=${at} max=${1} label="製作中" />`}
    <footer class="mf-form-f"><span class="sp" />${at != null ? html`<${Btn} onClick=${() => { stop.current = true; }}>停下來</${Btn}>` : out ? html`<${Btn} onClick=${() => setOut(null)}>重做</${Btn}><${Btn} kind="primary" icon="download-simple" onClick=${share}>存下來</${Btn}>` : html`<${Btn} kind="primary" icon="film-strip" disabled=${!pics.length} onClick=${() => make().catch((e) => { console.error(e); setAt(null); toast('沒有做成，再試一次', { tone: 'bad' }); })}>開始製作</${Btn}>`}</footer></div>`;
}
