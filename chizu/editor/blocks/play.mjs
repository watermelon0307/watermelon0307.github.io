// 錄音與影片：可以直接在這裡錄，也可以在某個時間點記一句話（marks），點了就跳過去。
import { html, useRef, useState, useEffect } from '../../core/lib.mjs';
import { cx } from '../../core/ui/hooks.mjs';
import { Icon, IconBtn, Btn } from '../../core/ui/base.mjs';
import { menu, prompt, toast } from '../../core/ui/overlay.mjs';
import { blobs } from '../../core/blobs.mjs';
import { useSrc, PickRow, Lost, saveFile, saveAs } from './pick.mjs';

export const clock = (s) => { s = Math.max(0, Math.round(s || 0)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
const bare = (n) => n.replace(/\.[^.]+$/, '');
const RATES = [0.75, 1, 1.25, 1.5, 2];

// 錄音：→ { on, sec, level, start, stop }。stop() 回一個檔案
export function useRecorder(onDone) {
  const r = useRef(null), [s, set] = useState({ on: false, sec: 0, level: 0 });
  const stop = (keep = true) => { const x = r.current; if (!x) return; x.keep = keep; x.rec.state !== 'inactive' && x.rec.stop(); };
  useEffect(() => () => stop(false), []);
  const start = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { toast('這個瀏覽器不能錄音', { tone: 'warn', icon: 'mic-off' }); return; }
    let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { toast('沒有麥克風的使用權限，請到瀏覽器設定打開', { tone: 'warn', icon: 'mic-off' }); return; }
    const mime = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find((m) => MediaRecorder.isTypeSupported(m)), rec = new MediaRecorder(stream, mime ? { mimeType: mime } : {}), parts = [], t0 = Date.now(), x = (r.current = { rec, keep: true });
    const ac = new (window.AudioContext || window.webkitAudioContext)(), an = ac.createAnalyser(), buf = new Uint8Array(256); an.fftSize = 512; ac.createMediaStreamSource(stream).connect(an);
    const tick = setInterval(() => { an.getByteTimeDomainData(buf); let p = 0; for (const v of buf) p = Math.max(p, Math.abs(v - 128)); set({ on: true, sec: (Date.now() - t0) / 1000, level: Math.min(1, p / 90) }); }, 90);
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    rec.onstop = () => { clearInterval(tick); stream.getTracks().forEach((t) => t.stop()); ac.close(); r.current = null; set({ on: false, sec: 0, level: 0 }); if (x.keep && parts.length) { const type = rec.mimeType || 'audio/webm', d = new Date(); onDone(new File(parts, `錄音 ${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}.${/mp4/.test(type) ? 'm4a' : 'webm'}`, { type: type.split(';')[0] }), (Date.now() - t0) / 1000); } };
    rec.start(1000); set({ on: true, sec: 0, level: 0 });
  };
  return { ...s, start, stop };
}

function Marks({ b, up, at, jump }) {
  const list = b.marks.slice().sort((x, y) => x.t - y.t); if (!list.length) return null; const cur = list.filter((m) => m.t <= at + 0.3).pop();
  const edit = (m) => (e) => { e.preventDefault(); menu(e, [{ label: '改文字', icon: 'pencil', run: async () => { const v = await prompt({ title: clock(m.t) + ' 的標記', value: m.text }); if (v != null) up({ marks: b.marks.map((x) => (x === m ? { ...m, text: v.trim() } : x)) }); } }, { label: '拿掉', icon: 'trash-2', danger: true, run: () => up({ marks: b.marks.filter((x) => x !== m) }) }]); };
  return html`<ol class="ed-mk">${list.map((m) => html`<li key=${m.t + m.text} class=${m === cur ? 'is-on' : ''}><button type="button" onClick=${() => jump(m.t)} onContextMenu=${up && edit(m)}><span class="num">${clock(m.t)}</span>${m.text || '標記'}</button>${up && html`<${IconBtn} n="ellipsis" label="這個標記的動作" size="s" onClick=${edit(m)} />`}</li>`)}</ol>`;
}
const addMark = async (b, up, t) => { const v = await prompt({ title: `在 ${clock(t)} 記一句`, placeholder: '講到什麼' }); if (v != null) up((x) => ({ marks: [...x.marks, { t: Math.round(t * 10) / 10, text: v.trim() }] }), { label: '加標記' }); };

function Audio({ b, ed, up }) {
  const { src, lost } = useSrc(b), a = useRef(), [p, set] = useState({ on: false, t: 0, d: b.sec || 0, rate: 1 }), patch = (x) => set((o) => ({ ...o, ...x }));
  const rec = useRecorder(async (f, sec) => up({ ...(await saveFile(f)), title: bare(f.name), sec: Math.round(sec * 10) / 10 }, { label: '加上錄音' }));
  if (!b.blobId && !b.url) {
    if (!ed) return null;
    if (rec.on) return html`<div class="ed-pick is-rec"><i style=${{ '--lv': rec.level }} /><p>錄音中<b class="num">${clock(rec.sec)}</b></p><span><${Btn} size="s" kind="plain" onClick=${() => rec.stop(false)}>不要了</${Btn}><${Btn} size="s" icon="square" onClick=${() => rec.stop()}>停止</${Btn}></span></div>`;
    return html`<${PickRow} id=${b.id} icon="mic" text="錄一段，或放一個音檔" accept="audio/*" onFiles=${async (f) => up({ ...(await saveFile(f[0])), title: bare(f[0].name) }, { label: '加上音檔' })} onUrl=${(url) => up({ url })}><${Btn} size="s" icon="mic" onClick=${rec.start}>開始錄音</${Btn}></${PickRow}>`;
  }
  if (lost) return html`<${Lost} name=${b.title} />`;
  const el = () => a.current, jump = (t) => { el().currentTime = t; patch({ t }); if (el().paused) el().play(); }, name = b.title || '錄音';
  // 剛錄好的檔案沒有寫長度：跳到最後面瀏覽器才算得出來
  const meta = () => { const x = el(); if (Number.isFinite(x.duration)) patch({ d: x.duration }); else if (!b.sec) { const f = () => { if (Number.isFinite(x.duration)) { x.removeEventListener('durationchange', f); x.currentTime = 0; patch({ d: x.duration }); } }; x.addEventListener('durationchange', f); x.currentTime = 1e7; } };
  const more = (e) => menu(e, [{ label: '改名', icon: 'pencil', run: async () => { const v = await prompt({ title: '錄音名稱', value: name }); if (v != null) up({ title: v.trim() }); } }, { label: '播放速度', icon: 'gauge', sub: RATES.map((r) => ({ label: r + ' 倍', checked: p.rate === r, run: () => { el().playbackRate = r; patch({ rate: r }); } })) }, { label: '下載', icon: 'download', run: async () => { const o = b.blobId && await blobs.get(b.blobId); saveAs(o?.blob || b.url, o?.name || name); } }]);
  return html`<div class="ed-au"><audio ref=${a} src=${src || undefined} preload="metadata" onLoadedMetadata=${meta} onTimeUpdate=${() => patch({ t: el().currentTime })} onPlay=${() => patch({ on: true })} onPause=${() => patch({ on: false })} onEnded=${() => patch({ on: false, t: 0 })} />
    <div class="ed-au-p"><button type="button" class="ed-au-b" aria-label=${p.on ? '暫停' : '播放'} onClick=${() => (p.on ? el().pause() : el().play().catch(() => toast('這個檔案播不出來', { tone: 'warn' })))}><${Icon} n=${p.on ? 'pause' : 'play'} /></button>
      <div class="ed-au-m"><b>${name}</b><div class="ed-au-l"><input type="range" min="0" max=${Math.max(p.d, 0.1)} step="0.1" value=${p.t} style=${{ '--p': (p.d ? (p.t / p.d) * 100 : 0) + '%' }} aria-label="播放位置" aria-valuetext=${clock(p.t)} onInput=${(e) => { el().currentTime = +e.target.value; patch({ t: +e.target.value }); }} />${b.marks.map((m) => p.d > 0 && html`<i key=${m.t} style=${{ left: (m.t / p.d) * 100 + '%' }} />`)}</div></div>
      <span class="num">${clock(p.t)}<em>／${clock(p.d)}</em></span>${p.rate !== 1 && html`<small>${p.rate}×</small>`}${ed && html`<${IconBtn} n="bookmark-plus" label="在這裡做標記" onClick=${() => addMark(b, up, p.t)} /><${IconBtn} n="ellipsis" label="錄音的更多動作" onClick=${more} />`}</div>
    <${Marks} b=${b} up=${ed && up} at=${p.t} jump=${jump} /></div>`;
}
function Video({ b, ed, up }) {
  const { src, lost } = useSrc(b), v = useRef(), [t, set] = useState(0);
  if (!b.blobId && !b.url) return ed ? html`<${PickRow} id=${b.id} icon="video" text="放一段影片" accept="video/*" onFiles=${async (f) => up({ ...(await saveFile(f[0])), title: bare(f[0].name) }, { label: '加上影片' })} onUrl=${(url) => (/\.(mp4|webm|mov|m4v|ogv)(\?|$)/i.test(url) ? up({ url }) : ed.update(b.id, { type: 'embed', url, h: 360, marks: undefined }))} />` : null;
  if (lost) return html`<${Lost} name=${b.title} />`;
  return html`<div class="ed-vi"><video ref=${v} src=${src || undefined} controls playsinline preload="metadata" onTimeUpdate=${() => set(v.current.currentTime)} />${(b.title || ed) && html`<div class="ed-under"><b>${b.title}</b>${ed && html`<${Btn} size="s" kind="plain" icon="bookmark-plus" onClick=${() => addMark(b, up, v.current.currentTime)}>在 ${clock(t)} 記一句</${Btn}><${IconBtn} n="pencil" size="s" label="改名" onClick=${async () => { const x = await prompt({ title: '影片名稱', value: b.title }); if (x != null) up({ title: x.trim() }); }} />`}</div>`}
    <${Marks} b=${b} up=${ed && up} at=${t} jump=${(x) => { v.current.currentTime = x; v.current.play(); }} /></div>`;
}
export { Audio as audio, Video as video, cx };
