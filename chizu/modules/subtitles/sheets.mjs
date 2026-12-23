// 編輯器叫出來的面板：翻譯、樣式、整份時間、匯出、燒進影片。
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { Btn, IconBtn, Input, Note, Options, Progress, Seg, Select, Slider, Toggle, cx, download, sheet, toast } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { go } from '../../core/router.mjs';
import { sizeOf } from '../media/engine/audio.mjs';
import { canBurn, recordFormat, renderVideo, soundGate } from '../media/engine/record.mjs';
import { addFile, fileOf } from '../media/data.mjs';
import { clock, spanText } from '../media/logic.mjs';
import { safe } from '../media/outputs.mjs';
import { hasTr, setItems, setTrack, translateTrack } from './model.mjs';
import { fitTwo, scale, shift } from './check.mjs';
import { FONTS, PRESETS, STYLE, drawAt, drawCue, readyFont } from './draw.mjs';
import { cueTime, toASS, toLRC, toSRT, toTXT, toVTT } from './formats.mjs';

const line = (t, el) => html`<div class="mda-set"><span>${t}</span>${el}</div>`,
  live = (o, track) => {
    const x = store.get(o.id),
      t = x?.subtitles?.find((s) => s.id === track.id);
    return { o: x || o, track: t || track };
  };

// ---------- 翻譯 ----------
export const translateSheet = (p) => sheet(({ close }) => html`<${Translate} ...${p} close=${close} />`, { title: '翻譯字幕', size: 's' });
function Translate({ close, ...p }) {
  const { o, track } = live(p.o, p.track),
    [to, setTo] = useState(track.trLang || settings.peek('translate.to', 'zh-Hant')),
    left = track.items.filter((x) => x.text.trim() && !x.tr).length,
    some = left > 0 && left < track.items.length,
    [only, setOnly] = useState(true),
    [langs, setLangs] = useState([]),
    [busy, setBusy] = useState(null),
    [bad, setBad] = useState(''),
    stop = useRef();
  useEffect(() => {
    import('../translate/langs.mjs').then((m) => setLangs(m.LANGS.map((l) => ({ v: l.id, label: l.name }))));
    return () => stop.current?.abort();
  }, []);
  const n = some && only ? left : track.items.length,
    run = async () => {
      setBad('');
      setBusy([0, n]);
      stop.current = new AbortController();
      try {
        const r = await translateTrack(o, track, { to, only: some && only, signal: stop.current.signal, onProgress: (a, b) => setBusy([a, b]) });
        toast(`翻好 ${r.done} 句`, { undo: true });
        close();
      } catch (e) {
        setBusy(null);
        if (e.name !== 'AbortError') setBad(e.message + (e.done ? `　已經翻好的 ${e.done} 句留著，等一下可以接著翻。` : ''));
      }
    };
  return html`<div class="mda-form"><${Select} value=${to} options=${langs} onChange=${setTo} label="翻成什麼語言" />${some && line('只翻還沒翻的', html`<${Toggle} on=${only} onChange=${setOnly} label="只翻還沒翻的" />`)}${busy && html`<div class="mda-job"><${Progress} value=${busy[0]} max=${busy[1]} label="翻譯進度" /><span>${busy[0]}／${busy[1]}</span><${Btn} size="s" kind="plain" onClick=${() => stop.current.abort()}>停止</${Btn}></div>`}${bad && html`<p class="mda-bad">${bad}</p>`}${!busy && html`<${Btn} kind="primary" size="l" block onClick=${run}>翻譯 ${n} 句</${Btn}>`}<p class="mda-hint">時間不會動。前後句會一起看，名詞照翻譯裡的固定譯名。</p></div>`;
}

// ---------- 樣式 ----------
export const styleSheet = (p) => sheet(() => html`<${Style} ...${p} />`, { title: '字幕樣式', side: true, clear: true, size: 'm' });
const COLORS = ['#FFFFFF', '#FFE27A', '#FFC9C9', '#BFE8C2', '#BFDDF7', '#2E2822', '#000000'];
const Dots = ({ value, onChange, label }) =>
  html`<div class="sbt-dots" role="radiogroup" aria-label=${label}>${COLORS.map((c) => html`<button key=${c} type="button" role="radio" aria-checked=${value?.toUpperCase() === c} aria-label=${c} class=${cx(value?.toUpperCase() === c && 'is-on')} style=${{ '--c': c }} onClick=${() => onChange(c)} />`)}<label aria-label="自己選顏色"><input type="color" value=${value} onInput=${(e) => onChange(e.currentTarget.value.toUpperCase())} /></label></div>`;
/** 樣式小樣：真的用畫字幕的那一份畫 */
function Sample({ style }) {
  const r = useRef();
  useEffect(() => {
    let on = true;
    readyFont(style, '字幕').then(() => {
      if (!on || !r.current) return;
      const g = r.current.getContext('2d');
      g.clearRect(0, 0, 208, 96);
      const z = { ...STYLE, ...style },
        size = Math.min(38, 28 + (z.size - 5.4) * 3.4);
      drawCue(g, { text: '字幕' }, 208, 96, { ...z, size, margin: (100 - size * 1.34) / 2, place: 'bottom', outline: z.outline * (size / z.size) });
    });
    return () => {
      on = false;
    };
  }, []);
  return html`<canvas ref=${r} width="208" height="96" class="sbt-sample" />`;
}
function Style(p) {
  const { o, track } = live(p.o, p.track),
    s = { ...STYLE, ...track.style },
    set = (x) => setTrack(o.id, track.id, { style: { ...track.style, ...x } }, '改樣式', { merge: 'style' }),
    same = PRESETS.find((q) => JSON.stringify({ ...STYLE, ...q.style }) === JSON.stringify(s)),
    both = hasTr(track),
    show = settings.get('subtitles.show', 'both');
  return html`<div class="mda-form sbt-style"><${Options} cols=${3} label="現成的樣式" value=${same?.id} onChange=${(id) => setTrack(o.id, track.id, { style: PRESETS.find((q) => q.id === id).style }, '換樣式')} options=${PRESETS.map((q) => ({ v: q.id, label: q.name, node: html`<${Sample} style=${q.style} />` }))} />
    ${line('字體', html`<${Select} size="s" value=${s.font} options=${FONTS.map((f) => ({ v: f.v, label: f.label }))} onChange=${(font) => set({ font })} label="字體" />`)}${line('粗體', html`<${Toggle} on=${s.bold} onChange=${(bold) => set({ bold })} label="粗體" />`)}${line('大小', html`<${Slider} min=${3} max=${12} step=${0.2} value=${s.size} onChange=${(size) => set({ size })} label="大小" format=${(v) => v.toFixed(1)} />`)}${line('顏色', html`<${Dots} value=${s.color} onChange=${(color) => set({ color })} label="字的顏色" />`)}
    ${line('描邊', html`<${Slider} min=${0} max=${6} step=${0.2} value=${s.outline} onChange=${(outline) => set({ outline })} label="描邊粗細" format=${(v) => v.toFixed(1)} />`)}${s.outline > 0 && line('描邊顏色', html`<${Dots} value=${s.edge} onChange=${(edge) => set({ edge })} label="描邊顏色" />`)}${line(
      '底色',
      html`<${Seg} size="s" value=${s.back} onChange=${(back) => set({ back })} label="底色" options=${[
        { v: 'none', label: '沒有' },
        { v: 'box', label: '貼著字' },
        { v: 'bar', label: '整條' }
      ]} />`
    )}${s.back !== 'none' && html`${line('底的顏色', html`<${Dots} value=${s.backColor} onChange=${(backColor) => set({ backColor })} label="底的顏色" />`)}${line('底的濃度', html`<${Slider} min=${0.1} max=${1} step=${0.02} value=${s.backAlpha} onChange=${(backAlpha) => set({ backAlpha })} label="底的濃度" format=${(v) => Math.round(v * 100) + '%'} />`)}`}
    ${line(
      '位置',
      html`<${Seg} size="s" value=${s.place} onChange=${(place) => set({ place })} label="位置" options=${[
        { v: 'top', label: '上面' },
        { v: 'bottom', label: '下面' }
      ]} />`
    )}${line('離邊緣', html`<${Slider} min=${1} max=${40} step=${0.5} value=${s.margin} onChange=${(margin) => set({ margin })} label="離邊緣多遠" format=${(v) => Math.round(v) + '%'} />`)}
    ${
      both &&
      html`${line('顯示', html`<${Seg} size="s" value=${show} onChange=${(v) => settings.set('subtitles.show', v)} label="顯示哪些" options=${SHOW} />`)}${
        show === 'both' &&
        html`${line(
          '上面是',
          html`<${Seg} size="s" value=${s.first} onChange=${(first) => set({ first })} label="誰在上面" options=${[
            { v: 'text', label: '原文' },
            { v: 'tr', label: '譯文' }
          ]} />`
        )}${line('第二行大小', html`<${Slider} min=${0.5} max=${1.2} step=${0.05} value=${s.trSize} onChange=${(trSize) => set({ trSize })} label="第二行大小" format=${(v) => Math.round(v * 100) + '%'} />`)}${line('第二行顏色', html`<${Dots} value=${s.trColor} onChange=${(trColor) => set({ trColor })} label="第二行顏色" />`)}`
      }`
    }</div>`;
}
const SHOW = [
  { v: 'both', label: '雙語' },
  { v: 'text', label: '原文' },
  { v: 'tr', label: '譯文' }
];

// ---------- 整份時間 ----------
export const timeSheet = (p) =>
  sheet(({ close }) => html`<${Times} ...${p} close=${close} />`, { title: '整份時間', side: true, clear: true, size: 's' });
function Times({ deck, sel, close, ...p }) {
  const { o, track } = live(p.o, p.track),
    [how, setHow] = useState('move'),
    [by, setBy] = useState('0.5'),
    [rest, setRest] = useState(false),
    [k, setK] = useState('25/23.976'),
    [pin, setPin] = useState([null, null]),
    items = track.items,
    i = items.findIndex((x) => x.id === sel),
    cur = items[i],
    put = (next, label, say) => {
      setItems(o.id, track.id, next, label);
      toast(say, { undo: true });
    };
  const move = (dir) => {
      const n = Math.abs(parseFloat(by));
      if (!(n > 0)) return toast('輸入要移動幾秒，例如 0.5。');
      put(
        shift(items, dir * n, rest && cur ? { from: cur.t } : {}),
        '平移字幕',
        `${rest && cur ? '從這一句起' : '全部'}${dir > 0 ? '晚' : '早'} ${n} 秒`
      );
    },
    now = deck.t.value;
  const mark = (n) => {
      if (!cur) return toast('先在清單裡選一句。');
      setPin((x) => x.map((y, j) => (j === n ? { id: cur.id, at: deck.t.peek(), text: cur.text } : y)));
    },
    two = () => {
      const [a, b] = pin,
        x = items.findIndex((c) => c.id === a.id),
        y = items.findIndex((c) => c.id === b.id),
        next = fitTwo(items, [x, a.at], [y, b.at]);
      if (next === items) return toast('兩句要不一樣，前後順序也要對。');
      put(next, '兩點對齊', '照這兩句對好了');
      close();
    },
    factor = () => {
      const [a, b] = k.split('/').map(Number),
        f = b ? a / b : a;
      if (!(f > 0.2 && f < 5)) return toast('倍率要在 0.2 到 5 之間。');
      put(scale(items, f), '改變速度', '整份調整好了');
    };
  return html`<div class="mda-form"><${Seg} block value=${how} onChange=${setHow} label="怎麼調" options=${[
    { v: 'move', label: '早一點晚一點' },
    { v: 'two', label: '對兩句' },
    { v: 'speed', label: '越差越多' }
  ]} />
    ${how === 'move' && html`${line('移動幾秒', html`<div class="sbt-sec"><${Input} value=${by} onInput=${setBy} inputmode="decimal" aria-label="移動幾秒" /></div>`)}${cur && line('只動選到的這一句和後面', html`<${Toggle} on=${rest} onChange=${setRest} label="只動這一句和後面" />`)}<div class="sbt-pair"><${Btn} size="l" onClick=${() => move(-1)}>早一點出現</${Btn}><${Btn} size="l" onClick=${() => move(1)}>晚一點出現</${Btn}></div>`}
    ${how === 'two' && html`<p class="mda-hint">選開頭的一句，播到真的說那句的時候按第一顆。再選結尾的一句，做一樣的事。</p>${[0, 1].map((n) => html`<button key=${n} type="button" class=${cx('sbt-pin', pin[n] && 'is-on')} onClick=${() => mark(n)}><b>${pin[n] ? pin[n].text || '（沒有字）' : n ? '結尾這一句在這裡' : '開頭這一句在這裡'}</b><small>${pin[n] ? `放在 ${cueTime(pin[n].at, 1)}` : `現在播到 ${cueTime(now, 1)}`}</small></button>`)}<${Btn} kind="primary" size="l" block disabled=${!pin[0] || !pin[1]} onClick=${two}>照這兩句對齊</${Btn}>`}
    ${
      how === 'speed' &&
      html`<p class="mda-hint">開頭對得上、越後面差越多，通常是影片每秒幾格不一樣。</p><${Select} value=${k} onChange=${setK} label="影片格率" options=${[
        { v: '25/23.976', label: '字幕越來越早（× 1.043）' },
        { v: '23.976/25', label: '字幕越來越晚（× 0.959）' },
        { v: '1.001', label: '差一點點，字幕早（× 1.001）' },
        { v: '0.999', label: '差一點點，字幕晚（× 0.999）' }
      ]} /><${Btn} kind="primary" size="l" block onClick=${factor}>調整整份</${Btn}>`
    }</div>`;
}

// ---------- 匯出 ----------
export const exportSheet = (p) => sheet(({ close }) => html`<${Export} ...${p} close=${close} />`, { title: '匯出', size: 'm' });
const KIND = [
  { v: 'srt', label: 'SRT', sub: '到處都能用', icon: 'file-text' },
  { v: 'vtt', label: 'VTT', sub: '放網頁', icon: 'file-text' },
  { v: 'ass', label: 'ASS', sub: '連樣式一起', icon: 'type' },
  { v: 'txt', label: '文字', sub: '只有句子', icon: 'letter-text' },
  { v: 'lrc', label: 'LRC', sub: '歌詞', icon: 'music' },
  { v: 'video', label: '燒進影片', sub: '字印在畫面上', icon: 'film' }
];
function Export({ close, deck, ...p }) {
  const { o, track } = live(p.o, p.track),
    [kind, setKind] = useState(settings.peek('subtitles.out', 'srt')),
    both = hasTr(track),
    [show, setShow] = useState(both ? settings.peek('subtitles.show', 'both') : 'text'),
    left = both ? track.items.filter((x) => x.text.trim() && !x.tr).length : 0,
    film = !!o.blobId || (!!o.url && !o.site),
    video = film && o.mediaType !== 'audio',
    first = { ...STYLE, ...track.style }.first,
    usable = track.items.filter((x) => (x.text || x.tr || '').trim());
  const save = () => {
    const opt = { show, first },
      data =
        { srt: toSRT, vtt: toVTT, txt: toTXT, lrc: toLRC }[kind]?.(usable, opt) ??
        toASS(usable, { style: { ...STYLE, ...track.style }, w: o.w || 1920, h: o.h || 1080, title: o.title, show }),
      mime = { srt: 'application/x-subrip', vtt: 'text/vtt', ass: 'text/x-ssa', txt: 'text/plain', lrc: 'text/plain' }[kind];
    download(
      kind === 'vtt' ? data : '\ufeff' + data,
      `${safe(o.title)}${show === 'both' ? '（雙語）' : show === 'tr' ? '（譯文）' : ''}.${kind}`,
      mime
    );
    settings.set('subtitles.out', kind);
    toast('下載好了');
    close();
  };
  return html`<div class="mda-form"><${Options} cols=${3} label="存成什麼" value=${kind} onChange=${setKind} options=${KIND.map((x) => ({ ...x, disabled: x.v === 'video' && !video }))} />${both && line('要放哪些字', html`<${Seg} size="s" value=${show} onChange=${setShow} label="要放哪些字" options=${SHOW} />`)}${left > 0 && show !== 'text' && html`<p class="mda-hint">還有 ${left} 句沒有譯文，那幾句${show === 'tr' ? '會是空的' : '只有原文'}。</p>`}${kind === 'video' ? html`<${Burn} o=${o} track=${track} show=${show} deck=${deck} />` : html`<${Btn} kind="primary" size="l" block disabled=${!usable.length} onClick=${save}>下載 ${kind.toUpperCase()}</${Btn}>`}${!video && o.site && html`<p class="mda-hint">${o.site} 的影片拿不到檔案，字幕檔可以自己上傳到那個網站。</p>`}</div>`;
}
/** 燒進影片：一邊播一邊錄，影片多長就要等多久 */
function Burn({ o, track, show, deck }) {
  const [size, setSize] = useState('high'),
    [run, setRun] = useState(null),
    [out, setOut] = useState(null),
    [bad, setBad] = useState(''),
    stop = useRef(),
    url = useMemo(() => out && URL.createObjectURL(out.blob), [out]),
    style = { ...STYLE, ...track.style },
    secs = deck?.dur.peek() || o.duration;
  useEffect(
    () => () => {
      stop.current?.abort();
    },
    []
  );
  useEffect(
    () => () => {
      url && URL.revokeObjectURL(url);
    },
    [url]
  );
  if (!canBurn()) return html`<${Note} tone="warn">這個瀏覽器不能錄製畫面。先存成字幕檔，或用新版的 Chrome、Edge、Safari 再試。</${Note}>`;
  const start = async () => {
      setBad('');
      deck?.pause();
      const gate = soundGate();
      stop.current = new AbortController();
      setRun({ k: 0 });
      try {
        await readyFont(style, track.items.map((x) => x.text + (x.tr || '')).join(''));
        const f = await fileOf(o),
          r = await renderVideo(f, {
            quality: size,
            gate,
            signal: stop.current.signal,
            paint: (g, t, w, h) => drawAt(g, track.items, t, w, h, style, { show }),
            onProgress: (k, left) => setRun({ k, left })
          });
        setOut(r);
      } catch (e) {
        if (e.name !== 'AbortError') setBad(e.message || '沒有做成功，再試一次。');
      }
      setRun(null);
    },
    name = out && `${safe(o.title)}（字幕）.${out.ext}`;
  if (out)
    return html`<div class="mda-form"><video class="sbt-done" src=${url} controls playsinline /><p class="mda-hint">${sizeOf(out.blob.size)}，${out.w} × ${out.h}，${out.ext.toUpperCase()}</p><${Btn} kind="primary" size="l" block icon="download" onClick=${() => download(out.blob, name, out.blob.type)}>下載影片</${Btn}><${Btn} block onClick=${async (
      e
    ) => {
      try {
        const x = await addFile(new File([out.blob], name, { type: out.blob.type }));
        store.link(x.id, o.id);
        toast('收進影音庫了', { action: { label: '打開', run: () => go('#/media/' + x.id) } });
      } catch (err) {
        toast(err.message, { tone: 'bad' });
      }
    }}>收進影音庫</${Btn}></div>`;
  return html`<div class="mda-form">${line(
    '畫質',
    html`<${Seg} size="s" value=${size} onChange=${setSize} label="畫質" options=${[
      { v: 'high', label: '高' },
      { v: 'normal', label: '一般' },
      { v: 'small', label: '小檔案' }
    ]} />`
  )}<p class="mda-hint">一邊播一邊錄，要等 ${spanText(secs)}。這一頁要留在前面，切走會先暫停。會存成 ${recordFormat()?.name}。</p>${bad && html`<p class="mda-bad">${bad}</p>`}${run ? html`<div class="mda-job" aria-live="polite"><${Progress} value=${run.k} max=${1} label="燒字幕的進度" /><span>${Math.round(run.k * 100)}%${run.left > 1 ? `，還要 ${spanText(run.left)}` : ''}</span><${Btn} size="s" kind="plain" onClick=${() => stop.current.abort()}>停止</${Btn}></div>` : html`<${Btn} kind="primary" size="l" block onClick=${start}>開始錄製</${Btn}>`}</div>`;
}
