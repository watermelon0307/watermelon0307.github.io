// 加進影音庫：選檔案、錄一段、貼連結。
import { html, signal, useEffect, useRef, useState } from '../../core/lib.mjs';
import { Btn, Check, Icon, IconBtn, Input, Note, Spinner, cx, menu, pickFiles, sheet, toast } from '../../core/ui.mjs';
import { go } from '../../core/router.mjs';
import { fmtRelDay } from '../../core/time.mjs';
import { ACCEPT, isMedia } from './engine/probe.mjs';
import { addFile, addLink, bare } from './data.mjs';
import { clock } from './logic.mjs';
import { cleanUrl, look } from './links.mjs';

export const adding = signal([]); // [{ id, name, bad }]
const SUBS = /\.(srt|vtt|ass|ssa|lrc|sbv)$/i;
let n = 0;
/** 一次放好幾個檔案。同名的字幕檔會自動配給那支影片 */
export async function takeFiles(files, { open = true } = {}) {
  const all = [...files],
    subs = all.filter((f) => SUBS.test(f.name)),
    list = all.filter((f) => !SUBS.test(f.name) && isMedia(f)),
    odd = all.length - subs.length - list.length,
    made = [];
  if (!list.length) return toast(subs.length ? '先打開那支影片，再把字幕檔放進逐字稿' : '這不是影片或聲音檔', { ms: 5000 });
  for (const f of list) {
    const id = ++n;
    adding.value = [...adding.value, { id, name: f.name }];
    const done = (p) => {
      adding.value = p ? adding.value.map((x) => (x.id === id ? { ...x, ...p } : x)) : adding.value.filter((x) => x.id !== id);
    };
    try {
      const r = await addFile(f);
      done();
      made.push(r);
      if (r.why) toast(r.why, { tone: 'warn', ms: 9000 });
      const sub = subs.find((s) => bare(s.name).startsWith(bare(f.name)));
      if (sub) {
        const [{ readSubFile, parseSubs }, { setTranscript }] = await Promise.all([import('../subtitles/formats.mjs'), import('./data.mjs')]),
          p = parseSubs(await readSubFile(sub), { name: sub.name });
        if (p.timed) setTranscript(r.id, p.items, { by: 'file', name: sub.name });
      }
    } catch (e) {
      done({ bad: e.message || '這個檔案加不進來。' });
    }
  }
  if (made.length === 1 && open && list.length === 1) {
    if (made[0].same) toast('這個檔案已經在影音庫裡了');
    go('#/media/' + made[0].id);
  } else if (made.length) toast(`加了 ${made.length} 個${odd ? `，${odd} 個不是影音檔，沒有放進來` : ''}`, { undo: made.length === 1 });
  return made;
}
export const chooseFiles = async () => {
  const l = await pickFiles({ accept: ACCEPT, multiple: true });
  if (l.length) takeFiles(l);
};
export const addMenu = (e) =>
  menu(e.currentTarget, [
    { label: '選檔案', icon: 'file-video', run: chooseFiles },
    { label: '錄一段', icon: 'mic', run: recordSheet },
    { label: '貼連結', icon: 'link', run: () => linkSheet() }
  ]);
export function Adding() {
  const l = adding.value;
  return l.length
    ? html`<div class="mda-adding" aria-live="polite">${l.map((x) =>
        x.bad
          ? html`<${Note} key=${x.id} tone="bad" action=${html`<${IconBtn} n="x" label="知道了" size="s" onClick=${() => {
              adding.value = adding.value.filter((y) => y.id !== x.id);
            }} />`}><b>${x.name}</b>　${x.bad}</${Note}>`
          : html`<p key=${x.id}><${Spinner} />正在讀「${x.name}」</p>`
      )}</div>`
    : null;
}

// ---------- 連結 ----------
export function linkSheet(url = '') {
  sheet(({ close }) => html`<${Link} url=${url} close=${close} />`, {
    title: '貼連結',
    sub: 'YouTube、Vimeo、Bilibili、播客訂閱，或影音檔的網址',
    size: 'm'
  });
}
function Link({ url: first, close }) {
  const [v, set] = useState(first),
    [got, setGot] = useState(null),
    [busy, setBusy] = useState(false),
    [bad, setBad] = useState(''),
    stop = useRef(),
    seq = useRef(0);
  const see = async (text) => {
    const url = cleanUrl(text);
    stop.current?.abort();
    setGot(null);
    setBad('');
    if (!url) return setBusy(false);
    const me = ++seq.current;
    stop.current = new AbortController();
    setBusy(true);
    try {
      const r = await look(url, { signal: stop.current.signal });
      if (me === seq.current) setGot(r);
    } catch (e) {
      if (me === seq.current && e.name !== 'AbortError') setBad(e.message);
    }
    if (me === seq.current) setBusy(false);
  };
  useEffect(() => {
    const t = setTimeout(() => see(v), 350);
    return () => clearTimeout(t);
  }, [v]);
  useEffect(() => () => stop.current?.abort(), []);
  const save = () => {
    const r = addLink(got);
    close();
    if (r.same) toast('這個連結已經在影音庫裡了');
    go('#/media/' + r.id);
  };
  return html`<div class="mda-form"><${Input} value=${v} onInput=${set} icon="link" clear auto placeholder="https://" inputmode="url" aria-label="網址" />${busy && html`<p class="mda-hint"><${Spinner} />正在看這個網址</p>`}${bad && html`<${Note} tone="warn">${bad}</${Note}>`}
    ${got?.type === 'feed' ? html`<${Feed} feed=${got} close=${close} />` : got && html`<div class="mda-found">${got.cover && html`<img src=${got.cover} alt="" referrerpolicy="no-referrer" />`}<div><b>${got.title || got.site || '影音檔'}</b><small>${[got.author, got.site || '直接播放那個檔案', got.duration && clock(got.duration)].filter(Boolean).join('・')}</small></div></div>`}
    ${got?.type !== 'feed' && html`<${Btn} kind="primary" block disabled=${!got} onClick=${save}>加入影音庫</${Btn}>`}${got?.site && html`<p class="mda-hint">用 ${got.site} 自己的播放器看，不會下載影片。筆記、章節、貼上的字幕都能用。</p>`}</div>`;
}
function Feed({ feed, close }) {
  const [on, set] = useState(() => new Set([0])),
    flip = (i) =>
      set((s) => {
        const n = new Set(s);
        if (!n.delete(i)) n.add(i);
        return n;
      }),
    save = () => {
      const r = [...on].map((i) => {
        const e = feed.episodes[i];
        return addLink({
          type: 'audio',
          url: e.url,
          title: e.title,
          author: feed.title,
          cover: e.cover,
          note: e.note,
          publishedAt: e.at,
          show: feed.url
        });
      });
      close();
      if (r.length === 1) go('#/media/' + r[0].id);
      else toast(`加了 ${r.length} 集`);
    };
  return html`<b class="mda-feed-t"><${Icon} n="podcast" />${feed.title}</b><ul class="mda-plan is-tall">${feed.episodes.slice(0, 100).map((e, i) => html`<li key=${e.url}><${Check} on=${on.has(i)} onChange=${() => flip(i)} label=${e.title} /><button type="button" onClick=${() => flip(i)}><b>${e.title}</b>${e.at && html`<small>${fmtRelDay(e.at.slice(0, 10))}</small>`}</button></li>`)}</ul><${Btn} kind="primary" block disabled=${!on.size} onClick=${save}>加入 ${on.size} 集</${Btn}>`;
}

// ---------- 錄一段 ----------
export function recordSheet() {
  sheet(({ close }) => html`<${Record} close=${close} />`, { title: '錄一段', size: 's', sticky: true });
}
function Record({ close }) {
  const [rec, setRec] = useState(null),
    [t, setT] = useState(0),
    [bad, setBad] = useState(''),
    [hold, setHold] = useState(false),
    [busy, setBusy] = useState(false),
    meter = useRef(),
    live = useRef(null);
  useEffect(() => {
    const timer = setInterval(() => {
      const r = live.current;
      if (!r) return;
      setT(r.seconds());
    }, 200);
    let raf = 0;
    const spin = () => {
      meter.current?.style.setProperty('--lv', live.current?.level() || 0);
      raf = requestAnimationFrame(spin);
    };
    spin();
    return () => {
      clearInterval(timer);
      cancelAnimationFrame(raf);
      live.current?.cancel();
      live.current = null;
    };
  }, []);
  const start = async () => {
    setBad('');
    try {
      const { recordMic } = await import('./engine/record.mjs');
      live.current = await recordMic();
      setRec(live.current);
    } catch (e) {
      setBad(e.message);
    }
  };
  const end = async () => {
    setBusy(true);
    const r = await live.current.stop();
    live.current = null;
    const d = new Date(),
      p = (x) => String(x).padStart(2, '0'),
      name = `錄音 ${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}${p(d.getMinutes())}.${r.ext}`;
    try {
      const x = await addFile(new File([r.blob], name, { type: r.blob.type }), { from: 'mic' });
      close();
      go('#/media/' + x.id);
    } catch (e) {
      setBad(e.message);
      setBusy(false);
    }
  };
  return html`<div class="mda-rec"><div class=${cx('mda-rec-dot', rec && !hold && 'is-on')} ref=${meter}><button type="button" onClick=${rec ? end : start} disabled=${busy} aria-label=${rec ? '停止並存起來' : '開始錄'}><${Icon} n=${rec ? 'square' : 'mic'} fill=${!!rec} /></button></div><time>${clock(t)}</time>${bad && html`<${Note} tone="warn">${bad}</${Note}>`}<p class="mda-hint">${busy ? '正在存' : rec ? (hold ? '暫停中' : '按一下停止，會存進影音庫') : '按一下開始'}</p>${
    rec &&
    !busy &&
    html`<${Btn} icon=${hold ? 'mic' : 'pause'} onClick=${() => {
      if (hold) rec.resume();
      else rec.pause();
      setHold(!hold);
    }}>${hold ? '接著錄' : '暫停'}</${Btn}>`
  }</div>`;
}
