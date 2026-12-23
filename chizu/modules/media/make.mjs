// 做成檔案：先選一段，再選要變成什麼。做好可以下載，或收回影音庫。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { Btn, Empty, Icon, IconBtn, Note, Options, Page, Progress, Seg, Toggle, cx, download, toast } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { usePane, go } from '../../core/router.mjs';
import { sizeOf } from './engine/audio.mjs';
import { canBurn, recordFormat, soundGate } from './engine/record.mjs';
import { addFile, fileOf } from './data.mjs';
import { clock, spanText } from './logic.mjs';
import { Stage, useMedia } from './player.mjs';
import { JOBS, KINDS } from './outputs.mjs';

const TIP = {
  cut: (p) => (p.exact ? '從你選的那一格開始。要重新錄一次，影片多長就等多久。' : '不重新壓縮，畫質不變，幾秒就好。開頭會對齊到最近的完整畫面。'),
  gif: () => '最長 20 秒。畫面越大、越流暢，檔案越大。',
  sound: (p) => (p.wav ? 'WAV 檔案大，剪接軟體都能開。' : '原本的聲音直接取出來，音質不變。'),
  small: () => '重新錄一次，影片多長就等多久。畫面要留在前面，切走會先暫停。',
  frames: () => '每隔一段時間存一張圖，包成一個壓縮檔。',
  sheet: () => '把這一段平均分成幾格，排成一張圖。',
  clean: () => '減掉冷氣、電流這種一直都在的聲音。旁邊的人聲減不掉。',
  loud: () => '太小聲的調大，太大聲的壓下來。',
  trim: () => '去掉開頭和結尾沒有聲音的部分。'
};
export default function Make({ mediaId, query }) {
  const o = store.get(mediaId),
    pane = usePane();
  if (!o)
    return html`<${Page} title="做成檔案" back><${Empty} icon="video-off" title="找不到這段影音" action=${html`<${Btn} onClick=${() => pane.go('#/media')}>回影音庫</${Btn}>`} /></${Page}>`;
  return html`<${Inner} key=${mediaId} o=${o} query=${query} />`;
}
function Inner({ o, query }) {
  const m = useMedia(o),
    { deck } = m,
    D = deck.dur.value || o.duration || 0,
    kinds = KINDS[o.mediaType === 'audio' ? 'audio' : 'video'],
    [kind, setKind] = useState(kinds.includes(query.do) ? query.do : kinds[0]),
    [span, setSpan] = useState([+query.from || 0, +query.to || 0]),
    [opt, setOpt] = useState({}),
    [run, setRun] = useState(null),
    [out, setOut] = useState([]),
    [bad, setBad] = useState(''),
    stop = useRef(),
    job = JOBS[kind],
    to = span[1] || (job.max ? Math.min(D, span[0] + 5) : D),
    len = to - span[0],
    live = job.live?.(opt),
    o2 = (p) => setOpt((x) => ({ ...x, ...p }));
  useEffect(() => () => stop.current?.abort(), []);
  useEffect(() => {
    deck.setLoop(null);
  }, [kind]);
  const start = async () => {
    setBad('');
    const gate = live ? soundGate() : null;
    stop.current = new AbortController();
    setRun({ k: 0 });
    try {
      const f = await fileOf(o),
        r = await job.run({ o, f, from: span[0], to, opt, gate, signal: stop.current.signal, onProgress: (k, left) => setRun({ k, left }) });
      setOut((l) => [{ ...r, id: Date.now(), kind, url: URL.createObjectURL(r.blob) }, ...l]);
    } catch (e) {
      if (e.name !== 'AbortError') setBad(e.message || '沒有做成功，再試一次。');
    }
    setRun(null);
  };
  if (!o.blobId && o.site)
    return html`<${Page} title="做成檔案" back><${Empty} icon="scissors" title="這支影片只能線上看" text=${`${o.site} 沒有提供檔案，所以剪不了。把你有權使用的影片檔加進來，就能剪。`} /></${Page}>`;
  const need = live && !canBurn();
  return html`<${Page} title=${o.mediaType === 'audio' ? '處理聲音' : '做成檔案'} sub=${o.title} back class="mda-make"><div class="mda-make-in"><div class="mda-screen"><${Stage} o=${o} m=${m} /></div><${Span} o=${o} deck=${deck} dur=${D} from=${span[0]} to=${to} onChange=${(a, b) => setSpan([a, b])} />
    <${Options} value=${kind} onChange=${(k) => {
      setKind(k);
      setBad('');
    }} label="做成什麼" cols=${3} options=${kinds.map((k) => ({ v: k, label: JOBS[k].label, icon: JOBS[k].icon }))} />
    <div class="mda-opt">${kind === 'cut' && o.mediaType !== 'audio' && html`<${Line} t="從這一格開始"><${Toggle} on=${!!opt.exact} onChange=${(exact) => o2({ exact })} label="從這一格開始" /></${Line}>`}${kind === 'gif' && html`<${Line} t="寬度"><${Pick} v=${opt.width || 480} list=${[320, 480, 640]} on=${(width) => o2({ width })} /></${Line}><${Line} t="一秒幾格"><${Pick} v=${opt.fps || 10} list=${[6, 10, 15]} on=${(fps) => o2({ fps })} /></${Line}>`}${kind === 'sound' && html`<${Line} t="存成 WAV"><${Toggle} on=${!!opt.wav} onChange=${(wav) => o2({ wav })} label="存成 WAV" /></${Line}>`}${kind === 'small' && html`<${Line} t="寬度最多"><${Pick} v=${opt.width || 1280} list=${[640, 854, 1280, 1920]} on=${(width) => o2({ width })} /></${Line}>`}${kind === 'frames' && html`<${Line} t="每隔幾秒"><${Pick} v=${opt.every || 1} list=${[0.2, 0.5, 1, 5, 10]} on=${(every) => o2({ every })} /></${Line}>`}${
      kind === 'sheet' &&
      html`<${Line} t="排成"><${Seg} size="s" value=${`${opt.cols || 4}x${opt.rows || 3}`} onChange=${(v) => {
        const [cols, rows] = v.split('x').map(Number);
        o2({ cols, rows });
      }} label="幾格" options=${['3x3', '4x3', '4x4', '5x5'].map((v) => ({ v, label: v.replace('x', ' × ') }))} /></${Line}>`
    }${kind === 'clean' && html`<${Line} t="減多少"><${Pick} v=${opt.amount ?? 0.75} list=${[0.45, 0.75, 1]} names=${['少', '中', '多']} on=${(amount) => o2({ amount })} /></${Line}>`}<p class="mda-hint">${TIP[kind](opt)}${live && !need ? `　會存成 ${recordFormat()?.name}。` : ''}</p></div>
    ${need && html`<${Note} tone="warn">這個瀏覽器不能錄製畫面，這一項做不了。用新版的 Chrome、Edge 或 Safari 打開再試。</${Note}>`}${bad && html`<${Note} tone="bad">${bad}</${Note}>`}
    ${run ? html`<div class="mda-job" aria-live="polite"><${Progress} value=${run.k} max=${1} label="進度" /><span>${Math.round(Math.min(1, run.k) * 100)}%${run.left > 1 ? `，還要 ${spanText(run.left)}` : ''}</span><${Btn} size="s" kind="plain" onClick=${() => stop.current.abort()}>停止</${Btn}></div>` : html`<${Btn} kind="primary" size="l" block disabled=${!(len > 0.05) || need} onClick=${start}>${`${job.label}　${len < 60 ? `${+len.toFixed(1)} 秒` : clock(len)}`}</${Btn}>`}
    ${out.map(
      (r) =>
        html`<${Result} key=${r.id} r=${r} o=${o} onDrop=${() => {
          URL.revokeObjectURL(r.url);
          setOut((l) => l.filter((x) => x !== r));
        }} />`
    )}</div></${Page}>`;
}
const Line = ({ t, children }) => html`<div class="mda-set"><span>${t}</span>${children}</div>`,
  Pick = ({ v, list, names, on }) =>
    html`<${Seg} size="s" value=${String(v)} onChange=${(x) => on(+x)} label="選一個" options=${list.map((x, i) => ({ v: String(x), label: names?.[i] || String(x) }))} />`;

/** 選一段：兩個把手拖頭尾，或按「從這裡」「到這裡」用播放位置決定 */
export function Span({ o, deck, dur, from, to, onChange }) {
  const box = useRef(),
    hold = useRef(null),
    wave = o.wave?.length ? o.wave : null,
    pct = (t) => `${(t / (dur || 1)) * 100}%`,
    r1 = (t) => Math.round(t * 10) / 10;
  useEffect(() => {
    const el = box.current;
    return deck.t.subscribe((t) => el?.style.setProperty('--at', pct(t)));
  }, [deck, dur]);
  if (!dur) return null;
  const put = (which, t) => {
      t = r1(Math.min(dur, Math.max(0, t)));
      if (which === 'a') onChange(Math.min(t, to - 0.1), to);
      else onChange(from, Math.max(t, from + 0.1));
      deck.seek(t);
    },
    at = (e) => {
      const b = box.current.getBoundingClientRect();
      return ((e.clientX - b.left) / b.width) * dur;
    },
    down = (e) => {
      const t = at(e);
      hold.current = e.target.dataset.h || (Math.abs(t - from) < Math.abs(t - to) ? 'a' : 'b');
      if (!e.target.dataset.h) {
        hold.current = null;
        deck.seek(t);
      }
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    move = (e) => {
      if (e.buttons && hold.current) put(hold.current, at(e));
      else if (e.buttons) deck.seek(at(e));
    },
    key = (w) => (e) => {
      const d = { ArrowLeft: -0.1, ArrowRight: 0.1, PageDown: -5, PageUp: 5 }[e.key];
      if (d) {
        e.preventDefault();
        e.stopPropagation();
        put(w, (w === 'a' ? from : to) + d);
      }
    };
  const grip = (w, t, label) =>
    html`<b data-h=${w} style=${{ left: pct(t) }} role="slider" tabindex="0" aria-label=${label} aria-valuemin="0" aria-valuemax=${r1(dur)} aria-valuenow=${r1(t)} aria-valuetext=${clock(t)} onKeyDown=${key(w)} />`;
  return html`<div class="mda-span"><div class=${cx('mda-span-bar', wave && 'has-wave')} ref=${box} onPointerDown=${down} onPointerMove=${move} onPointerUp=${() => {
    hold.current = null;
  }}>${wave && html`<i>${wave.map((h, i) => html`<em key=${i} style=${{ height: `${Math.max(6, h * 100)}%` }} />`)}</i>`}<u style=${{ left: pct(from), width: pct(to - from) }} />${grip('a', from, '從哪裡開始')}${grip('b', to, '到哪裡結束')}<s /></div>
    <div class="mda-span-act"><button type="button" onClick=${() => put('a', deck.t.peek())}><small>從</small><time>${clock(from)}.${Math.floor((from * 10) % 10)}</time></button><${IconBtn} n=${deck.playing.value ? 'pause' : 'play'} label=${deck.playing.value ? '暫停' : '播這一段'} onClick=${() => {
      if (deck.playing.peek()) return deck.pause();
      deck.setLoop([from, to]);
      deck.play();
    }} /><button type="button" onClick=${() => put('b', deck.t.peek())}><small>到</small><time>${clock(to)}.${Math.floor((to * 10) % 10)}</time></button></div></div>`;
}
function Result({ r, o, onDrop }) {
  const box = useRef(),
    [kept, setKept] = useState(false),
    type = r.blob.type,
    media = /^(video|audio)\//.test(type),
    keep = async () => {
      try {
        const x = await addFile(new File([r.blob], r.name, { type }), { tags: o.tags || [], from: o.id });
        store.link(x.id, o.id);
        setKept(true);
        toast('收進影音庫了', { action: { label: '打開', run: () => go('#/media/' + x.id) } });
      } catch (e) {
        toast(e.message, { tone: 'bad' });
      }
    };
  useEffect(() => box.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), []);
  return html`<div class="mda-out" ref=${box}>${/^image\//.test(type) ? html`<img src=${r.url} alt=${r.name} />` : /^video\//.test(type) ? html`<video src=${r.url} controls playsinline preload="metadata" />` : /^audio\//.test(type) ? html`<audio src=${r.url} controls />` : html`<span class="mda-out-i"><${Icon} n="file-archive" /></span>`}<div><b>${r.name}</b><small>${sizeOf(r.blob.size)}${r.was ? `（原本 ${sizeOf(r.was)}）` : ''}　${r.text}</small><p><${Btn} size="s" icon="download" onClick=${() => download(r.blob, r.name, type)}>下載</${Btn}>${media && html`<${Btn} size="s" kind="plain" disabled=${kept} onClick=${keep}>${kept ? '已收進影音庫' : '收進影音庫'}</${Btn}>`}<${IconBtn} n="x" size="s" label="不要這個" onClick=${onDrop} /></p></div></div>`;
}
