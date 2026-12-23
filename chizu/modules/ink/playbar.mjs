// 回放列：聽錄音（寫到哪裡亮到哪裡，點字就跳到那一刻），或沒有聲音只看書寫過程。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { blobs } from '../../core/blobs.mjs';
import { fmtClock, fmtShort, dateOf, timeOf } from '../../core/time.mjs';
import { IconBtn, Slider, menu, toast } from '../../core/ui.mjs';
import { Player, written, timeline, wallOf, secOf } from './replay.mjs';

const SPEEDS = [0.5, 1, 1.5, 2, 4], iso = (ms) => { const d = new Date(ms), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
export const recName = (r) => `${fmtShort(dateOf(iso(r.at)))} ${timeOf(iso(r.at))}`;

export function PlayBar({ sheet, recordings = [], start, close, onDelete, tapRef }) {
  const [rec, setRec] = useState(start?.rec || null), [pos, setPos] = useState(start?.sec || 0), [on, setOn] = useState(false), [speed, setSpeed] = useState(1), audio = useRef(null), player = useRef(null), line = useRef(null), at = useRef(start?.sec || 0), raf = useRef(0), last = useRef(0);
  const total = rec ? rec.dur : (line.current?.total || 0) / 1000;
  const show = (sec, jump) => { at.current = sec; const t = rec ? wallOf(rec, sec) : line.current.wall(sec * 1000); if (jump) player.current.seek(t); else player.current.go(t); setPos(sec); };
  useEffect(() => {
    const items = written(sheet.pages); line.current = timeline(items); player.current = new Player(sheet, items, rec ? 0.16 : 0); let url = '', live = true; show(start?.sec || 0, true);
    if (rec) blobs.url(rec.blobId).then((u) => { if (!live) return; if (!u) return toast('這段錄音不在這台裝置上，同步完再聽。', { tone: 'warn' }); url = u; const a = audio.current = new Audio(u); a.preload = 'auto'; a.playbackRate = speed; a.onended = () => setOn(false); a.onerror = () => { setOn(false); toast('這段錄音放不出來。', { tone: 'bad' }); }; a.currentTime = at.current; play(); }); else play();
    return () => { live = false; cancelAnimationFrame(raf.current); audio.current?.pause(); audio.current = null; player.current?.close(); };
  }, [rec]);
  const play = () => { if (at.current >= total - 0.05 && total) show(0, true); if (rec) { if (!audio.current) return; audio.current.currentTime = at.current; audio.current.play().then(() => setOn(true)).catch(() => setOn(false)); } else setOn(true); }, stop = () => { audio.current?.pause(); setOn(false); };
  // 聲音是準的：畫面跟著聲音走，不自己數
  useEffect(() => { if (!on) return; last.current = performance.now(); const step = (now) => { const dt = (now - last.current) / 1000; last.current = now; const sec = rec ? audio.current?.currentTime ?? at.current : at.current + dt * speed; if (!rec && sec >= total) { show(total); setOn(false); return; } show(sec); raf.current = requestAnimationFrame(step); }; raf.current = requestAnimationFrame(step); return () => cancelAnimationFrame(raf.current); }, [on, speed, rec, total]);
  useEffect(() => { if (audio.current) audio.current.playbackRate = speed; }, [speed]);
  const seek = (sec) => { if (audio.current) audio.current.currentTime = sec; show(sec, true); };
  tapRef.current = (s) => { if (!s?.t) return; const sec = rec ? secOf(rec, s.t) : line.current.at(s.t) / 1000; if (sec === null) return toast('這一筆不是這段錄音的時候寫的。'); seek(sec); if (!on) play(); };
  const pick = (e) => menu(e.currentTarget, [...recordings.map((r) => ({ label: recName(r), icon: 'mic', checked: rec?.id === r.id, run: () => { stop(); at.current = 0; setRec(r); } })), { label: '不聽聲音，只看書寫過程', icon: 'pen-line', checked: !rec, run: () => { stop(); at.current = 0; setRec(null); } }, ...(rec && onDelete ? ['-', { label: '刪除這段錄音', icon: 'trash-2', danger: true, run: () => onDelete(rec, close) }] : [])], { title: '回放' });
  return html`<div class="ik-play cz-glass" role="group" aria-label="回放"><${IconBtn} n=${on ? 'pause' : 'play'} label=${on ? '暫停' : '播放'} onClick=${on ? stop : play} /><span class="num">${fmtClock(Math.floor(pos))}</span><${Slider} value=${Math.min(pos, total)} min=${0} max=${Math.max(0.1, total)} step=${0.05} label="時間" onChange=${seek} /><span class="num">${fmtClock(Math.ceil(total))}</span><button type="button" class="ik-speed num" aria-label=${`速度 ${speed} 倍`} onClick=${() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])}>${speed}×</button>${recordings.length > 0 && html`<${IconBtn} n=${rec ? 'mic' : 'pen-line'} label="換一段" onClick=${pick} />`}<${IconBtn} n="x" label="離開回放" onClick=${close} /></div>`;
}
