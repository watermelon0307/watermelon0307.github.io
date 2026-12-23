// 加進影音庫：選檔案、錄一段、貼連結。
import { html, signal, useEffect, useRef, useState } from '../../core/lib.mjs';
import { Btn, Check, Icon, IconBtn, Input, Note, Seg, Spinner, cx, isTouch, menu, pickFiles, sheet, toast, loadCSS } from '../../core/ui.mjs';
import { go } from '../../core/router.mjs';
import { fmtRelDay } from '../../core/time.mjs';
import { ACCEPT, isMedia } from './engine/probe.mjs';
import { addFile, addLink, bare, library } from './data.mjs';
import { clock } from './logic.mjs';
import { nowId, voice } from './deck.mjs';
import { cleanUrl, look } from './links.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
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
    { label: '錄一段', icon: 'mic', run: () => recordSheet() },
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
  const have = new Set(library().map((o) => o.url)),
    fresh = feed.episodes.filter((e) => !have.has(e.url)),
    old = feed.episodes.length - fresh.length,
    [on, set] = useState(() => new Set([0])),
    flip = (i) =>
      set((s) => {
        const n = new Set(s);
        if (!n.delete(i)) n.add(i);
        return n;
      }),
    save = () => {
      const r = [...on].map((i) => {
        const e = fresh[i];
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
  const head = html`<b class="mda-feed-t"><${Icon} n="podcast" />${feed.title}${old > 0 && html`<small>已經加了 ${old} 集</small>`}</b>`;
  if (!fresh.length) return html`${head}<p class="mda-hint">沒有新的，這個節目的每一集都在影音庫裡了。</p>`;
  return html`${head}<ul class="mda-plan is-tall">${fresh.slice(0, 100).map((e, i) => html`<li key=${e.url}><${Check} on=${on.has(i)} onChange=${() => flip(i)} label=${e.title} /><button type="button" onClick=${() => flip(i)}><b>${e.title}</b>${e.at && html`<small>${fmtRelDay(e.at.slice(0, 10))}</small>`}</button></li>`)}</ul><${Btn} kind="primary" block disabled=${!on.size} onClick=${save}>加入 ${on.size} 集</${Btn}>`;
}

// ---------- 錄一段 ----------
const WHAT = [
  { v: 'mic', label: '聲音', name: '錄音' },
  { v: 'cam', label: '鏡頭', name: '錄影' },
  { v: 'screen', label: '螢幕', name: '螢幕錄影' }
];
export function recordSheet() {
  sheet(({ close }) => html`<${Record} close=${close} />`, { title: '錄一段', size: 's', sticky: true });
}
const stamped = (name, ext) => {
  const d = new Date(),
    p = (x) => String(x).padStart(2, '0');
  return `${name} ${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}${p(d.getMinutes())}.${ext}`;
};
function Record({ close }) {
  const [what, setWhat] = useState('mic'),
    [ways, setWays] = useState(['mic']),
    [now, setNow] = useState('idle'), // idle 還沒開始｜ready 鏡頭開好了｜on 錄音中｜hold 暫停｜save 正在存
    [t, setT] = useState(0),
    [bad, setBad] = useState(''),
    [facing, setFacing] = useState('user'),
    live = useRef(null),
    free = useRef(null),
    turn = useRef(0),
    meter = useRef(),
    view = useRef();
  const drop = () => {
      turn.current++;
      live.current?.cancel();
      live.current = null;
      free.current?.();
      free.current = null;
    },
    open = async () => {
      const me = ++turn.current;
      setBad('');
      try {
        const [{ openLive }, { takeMic }] = await Promise.all([import('./engine/record.mjs'), import('../voice/mic.mjs')]),
          r = await openLive(what, { facing });
        if (me !== turn.current) return r.cancel(); // 等的時候換成別種，或關掉視窗了
        free.current = takeMic('recorder');
        live.current = Object.assign(r, { what });
        r.onEnd = end;
        return r;
      } catch (e) {
        if (me === turn.current) setBad(e.message);
      }
    },
    store = async () => {
      const { what, stop } = live.current,
        done = stop();
      live.current = null;
      const r = await done;
      free.current?.();
      return addFile(new File([r.blob], stamped(WHAT.find((w) => w.v === what).name, r.ext), { type: r.blob.type }), { from: what });
    },
    // 錄到一半把視窗關掉：錄到的先存起來，不要丟掉
    leave = () => {
      if (!(live.current?.seconds() > 1)) return drop();
      store()
        .then(() => toast('錄到的已經存進影音庫'))
        .catch((e) => toast(e.message, { tone: 'bad' }));
    },
    end = async () => {
      if (!live.current) return;
      setNow('save');
      try {
        const x = await store();
        close();
        go('#/media/' + x.id);
      } catch (e) {
        setBad(e.message);
        setNow('idle');
      }
    },
    press = async () => {
      if (now === 'on' || now === 'hold') return end();
      if (nowId.peek()) voice().pause(); // 不要把正在放的聲音錄進去
      const r = live.current || (await open());
      if (!r) return;
      r.begin();
      setNow('on');
    };
  useEffect(() => {
    import('./engine/record.mjs').then((m) => setWays(WHAT.map((w) => w.v).filter(m.canRecord)));
    const timer = setInterval(() => live.current && setT(live.current.seconds()), 200);
    let raf = 0;
    const spin = () => {
      meter.current?.style.setProperty('--lv', live.current?.level() || 0);
      raf = requestAnimationFrame(spin);
    };
    spin();
    return () => {
      clearInterval(timer);
      cancelAnimationFrame(raf);
      leave();
    };
  }, []);
  // 鏡頭先開好，看得到自己再開始錄
  useEffect(() => {
    if (what !== 'cam') return;
    open().then((r) => {
      if (!r) return;
      setNow('ready');
      if (view.current) view.current.srcObject = r.stream;
    });
    return () => {
      drop();
      setNow('idle');
    };
  }, [what, facing]);
  const rolling = now === 'on' || now === 'hold',
    say =
      now === 'save'
        ? '正在存'
        : now === 'hold'
          ? '暫停中'
          : now === 'on'
            ? '按一下停止，會存進影音庫'
            : what === 'screen'
              ? '按下去選要錄的畫面。要錄到它的聲音，記得打開分享音訊'
              : '按一下開始';
  return html`<div class=${cx('mda-rec', what === 'cam' && 'is-cam')}>${
    ways.length > 1 &&
    html`<${Seg} block value=${what} onChange=${(v) => {
      if (rolling || now === 'save') return;
      setBad('');
      setWhat(v);
    }} label="錄什麼" options=${WHAT.filter((w) => ways.includes(w.v))} />`
  }
    ${what === 'cam' && html`<div class="mda-cam"><video ref=${view} autoplay muted playsinline class=${facing === 'user' && 'is-mirror'} />${isTouch.value && now === 'ready' && html`<${IconBtn} n="switch-camera" label="換前後鏡頭" onClick=${() => setFacing(facing === 'user' ? 'environment' : 'user')} />`}</div>`}
    <div class=${cx('mda-rec-dot', now === 'on' && 'is-on')} ref=${meter}><button type="button" onClick=${press} disabled=${now === 'save'} aria-label=${rolling ? '停止並存起來' : '開始錄'}><${Icon} n=${rolling ? 'square' : what === 'mic' ? 'mic' : 'video'} fill=${rolling} /></button></div><time>${clock(t)}</time>${bad && html`<${Note} tone="warn">${bad}</${Note}>`}<p class="mda-hint">${say}</p>${
      rolling &&
      html`<${Btn} icon=${now === 'hold' ? 'play' : 'pause'} onClick=${() => {
        if (now === 'hold') live.current.resume();
        else live.current.pause();
        setNow(now === 'hold' ? 'on' : 'hold');
      }}>${now === 'hold' ? '接著錄' : '暫停'}</${Btn}>`
    }</div>`;
}
