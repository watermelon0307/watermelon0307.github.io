// 逐字稿：播到哪裡跟著亮、自己捲；點一句跳過去；可以改字、找字、整段讀。還沒有文字時，這裡就是「怎麼變成文字」。
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import {
  Area,
  Btn,
  Icon,
  IconBtn,
  Note,
  Progress,
  Row,
  Search,
  Select,
  Spinner,
  List,
  confirm,
  copyText,
  cx,
  download,
  menu,
  pickFiles,
  prompt,
  sheet,
  toast
} from '../../core/ui.mjs';
import { useLate } from './late.mjs';
import { pickEar } from './ear.mjs';
import { earsOf } from './engine/speech.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { hasFile, patch, setTranscript, addMark } from './data.mjs';
import { clock, lineAt, marked, paragraphs, tidy } from './logic.mjs';
import { clearJob, jobOf, plan, stopJob, transcribe } from './jobs.mjs';

const BY = (f) =>
  !f
    ? ''
    : f.by === 'model'
      ? `由「${f.name}」的 ${f.model} 轉成`
      : f.by === 'track'
        ? '影片裡附的字幕'
        : f.by === 'file'
          ? `匯入自 ${f.name || '檔案'}`
          : f.by === 'listen'
            ? '用麥克風聽寫，會有聽錯的地方'
            : f.by === 'device'
              ? '這台裝置辨識的'
              : f.by === 'hand'
                ? '自己打的'
                : '';
export const scrollBox = (el) => {
  let p = el?.parentElement;
  while (p && p !== document.body) {
    const s = getComputedStyle(p).overflowY;
    if ((s === 'auto' || s === 'scroll') && p.scrollHeight > p.clientHeight + 2) return p;
    p = p.parentElement;
  }
  return null;
};
/** 把某一列放到看得舒服的高度（上方三分之一），手機上要讓開黏在上面的播放器 */
export function showRow(el, smooth = true) {
  const box = scrollBox(el);
  if (!el || !box) return;
  const r = el.getBoundingClientRect(),
    b = box.getBoundingClientRect(),
    head = box.querySelector('.mda-l')?.matches('.is-stuck, .mda-two.is-one .mda-l')
      ? box.querySelector('.mda-l').getBoundingClientRect().bottom - b.top
      : 0,
    want = head + (b.height - head) * 0.3;
  box.scrollBy({ top: r.top - b.top - want, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
}

export default function Transcript({ o, deck, onMode, find }) {
  const lines = o.transcript || [],
    job = jobOf(o.id);
  if (!lines.length) return html`<${GetText} o=${o} deck=${deck} job=${job} onMode=${onMode} />`;
  return html`<${Lines} o=${o} deck=${deck} lines=${lines} job=${job} onMode=${onMode} find=${find} />`;
}
function Lines({ o, deck, lines, job, onMode, find }) {
  const read = settings.get('media.read', false),
    [q, setQ] = useState(find || ''),
    [open, setOpen] = useState(!!find),
    [edit, setEdit] = useState(-1),
    [away, setAway] = useState(false),
    list = useRef(),
    cur = useRef(-1),
    follow = useRef(true),
    late = useLate(q, 160),
    hits = useMemo(() => {
      const w = late.trim();
      return w ? lines.map((x, i) => (marked(x.text + (x.tr || ''), w).some(([, on]) => on) ? i : -1)).filter((i) => i >= 0) : null;
    }, [late, lines]),
    [at, setAt] = useState(0),
    parts = useMemo(() => (read ? paragraphs(lines) : null), [read, lines]);
  const row = (i) => list.current?.querySelector(`[data-i="${i}"]`),
    light = (t, force) => {
      const i = lineAt(lines, t);
      if (i === cur.current && !force) return;
      row(cur.current)?.classList.remove('is-now');
      cur.current = i;
      const el = row(i);
      el?.classList.add('is-now');
      if (el && follow.current && (deck.playing.peek() || force)) showRow(el, !force);
    };
  useEffect(() => {
    cur.current = -1;
    light(deck.t.peek(), true);
    return deck.t.subscribe((t) => light(t));
  }, [deck, lines, read]);
  // 自己往上翻的時候不要把人拉回去，等按了「回到現在」再跟
  useEffect(() => {
    const el = list.current,
      leave = () => {
        if (follow.current && deck.playing.peek()) {
          follow.current = false;
          setAway(true);
        }
      };
    el.addEventListener('wheel', leave, { passive: true });
    el.addEventListener('touchmove', leave, { passive: true });
    return () => {
      el.removeEventListener('wheel', leave);
      el.removeEventListener('touchmove', leave);
    };
  }, [deck]);
  useEffect(() => {
    if (hits?.length) {
      setAt(0);
      showRow(row(hits[0]));
    }
  }, [hits]);
  const back = () => {
      follow.current = true;
      setAway(false);
      showRow(row(cur.current));
    },
    jump = (t) => {
      follow.current = true;
      setAway(false);
      deck.seek(t, { play: true });
    },
    turn = (d) => {
      if (!hits?.length) return;
      const n = (at + d + hits.length) % hits.length;
      setAt(n);
      showRow(row(hits[n]));
    };
  const change = (fn, label) =>
    store.update(
      o.id,
      (d) => {
        d.transcript = tidy(fn(d.transcript), o.duration);
      },
      { label }
    );
  const rowMenu = (e, i) =>
    menu(e, [
      { label: '改這一句', icon: 'pencil', run: () => setEdit(i) },
      {
        label: '記到筆記',
        icon: 'bookmark-plus',
        run: () => {
          addMark(o.id, { t: lines[i].t, text: lines[i].text });
          toast('記到筆記了', { undo: true });
        }
      },
      {
        label: '從這裡開始新的一章',
        icon: 'list-video',
        run: async () => {
          const title = await prompt({ title: '這一章叫什麼', value: [...lines[i].text].slice(0, 14).join('') });
          if (title)
            store.update(
              o.id,
              (d) => {
                d.chapters = [...(d.chapters || []).filter((c) => Math.abs(c.t - lines[i].t) > 1), { t: lines[i].t, title }].sort(
                  (a, b) => a.t - b.t
                );
              },
              { label: '加一章' }
            );
        }
      },
      {
        label: '說話的人',
        icon: 'user',
        run: async () => {
          const was = lines[i].who || '',
            who = await prompt({ title: '這是誰說的', value: was, placeholder: '名字' });
          if (who === null) return;
          change((l) => l.map((x, k) => ((was ? x.who === was : k === i) ? { ...x, who: who.trim() || undefined } : x)), '改說話的人');
        }
      },
      '-',
      i > 0 && {
        label: '接到上一句',
        icon: 'merge',
        run: () =>
          change(
            (l) =>
              l.flatMap((x, k) =>
                k === i
                  ? []
                  : k === i - 1
                    ? [
                        {
                          ...x,
                          end: l[i].end,
                          text: x.text + (/[A-Za-z0-9,.]$/.test(x.text) ? ' ' : '') + l[i].text,
                          ...(x.tr && { tr: `${x.tr} ${l[i].tr || ''}`.trim() })
                        }
                      ]
                    : [x]
              ),
            '合併兩句'
          )
      },
      { label: '複製', icon: 'copy', run: () => copyText(lines[i].text) },
      {
        label: '刪掉這一句',
        icon: 'trash',
        danger: true,
        run: () => {
          change((l) => l.filter((_, k) => k !== i), '刪除一句逐字稿');
          toast('刪掉了', { undo: true });
        }
      }
    ]);
  const save = (i, text) => {
    setEdit(-1);
    if (text !== lines[i].text)
      change((l) => (text.trim() ? l.map((x, k) => (k === i ? { ...x, text } : x)) : l.filter((_, k) => k !== i)), '改逐字稿');
  };
  const word = (s) => (late.trim() ? marked(s, late).map(([x, on], k) => (on ? html`<mark key=${k}>${x}</mark>` : x)) : s);
  return html`<div class="mda-panel"><header class="mda-top">${
    open
      ? html`<${Search} value=${q} onInput=${setQ} auto placeholder="在逐字稿裡找" onKeyDown=${(e) => {
          if (e.key === 'Enter') turn(e.shiftKey ? -1 : 1);
          if (e.key === 'Escape') {
            setOpen(false);
            setQ('');
          }
        }} />${hits && html`<span class="mda-n" aria-live="polite">${hits.length ? `${at + 1}/${hits.length}` : '沒有'}</span>`}<${IconBtn} n="chevron-down" label="下一個" size="s" onClick=${() => turn(1)} disabled=${!hits?.length} /><${IconBtn} n="x" label="關閉搜尋" size="s" onClick=${() => {
          setOpen(false);
          setQ('');
        }} />`
      : html`<small class="mda-by">${BY(o.transcriptFrom)}</small><${IconBtn} n="search" label="找字" size="s" onClick=${() => setOpen(true)} /><${IconBtn} n=${read ? 'list' : 'text'} label=${read ? '一句一句看' : '當文章讀'} size="s" onClick=${() => settings.set('media.read', !read)} /><${IconBtn} n="ellipsis" label="逐字稿的更多功能" size="s" onClick=${(e) => textMenu(e, o, deck, onMode)} />`
  }</header>
    <${Job} o=${o} job=${job} />
    ${
      read
        ? html`<div class="mda-read" ref=${list}>${parts.map((p) => html`<p key=${p.from}>${p.who && html`<b>${p.who}</b>`}<button type="button" class="mda-t" onClick=${() => jump(p.t)}>${clock(p.t)}</button>${p.items.map((x, k) => html`<span key=${k} data-i=${p.from + k} onClick=${() => !getSelection().toString() && jump(x.t)}>${word(x.text)}${/[A-Za-z0-9,.!?]$/.test(x.text) ? ' ' : ''}</span>`)}</p>`)}</div>`
        : html`<ol class="mda-lines" ref=${list}>${lines.map((x, i) => html`<li key=${i} data-i=${i} class=${cx(hits && !hits.includes(i) && 'is-dim', edit === i && 'is-edit')} onContextMenu=${(e) => rowMenu(e, i)}>${edit === i ? html`<${EditLine} x=${x} onSave=${(t) => save(i, t)} onStop=${() => setEdit(-1)} />` : html`<button type="button" class="mda-line" onClick=${() => jump(x.t)} onDblClick=${() => setEdit(i)}><time>${clock(x.t)}</time><span>${x.who && x.who !== lines[i - 1]?.who && html`<b>${x.who}</b>`}${word(x.text)}${x.tr && html`<small>${word(x.tr)}</small>`}</span></button><${IconBtn} n="ellipsis" label="這一句" size="s" class="mda-dots" onClick=${(e) => rowMenu(e.currentTarget, i)} />`}</li>`)}</ol>`
    }
    ${away && html`<button type="button" class="mda-back" onClick=${back}><${Icon} n="arrow-down" />回到現在</button>`}</div>`;
}
function EditLine({ x, onSave, onStop }) {
  const [v, set] = useState(x.text);
  return html`<div class="mda-edit"><time>${clock(x.t)}</time><${Area} value=${v} onInput=${set} auto rows=${1} max=${220} aria-label="改這一句" onKeyDown=${(
    e
  ) => {
    if (e.isComposing) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onSave(v.trim());
    }
    if (e.key === 'Escape') {
      e.stopPropagation();
      onStop();
    }
  }} /><${Btn} size="s" onClick=${() => onSave(v.trim())}>改好了</${Btn}></div>`;
}

/** 正在轉的進度；停在一半時可以接著做 */
function Job({ o, job }) {
  if (job?.state === 'run')
    return html`<div class="mda-job" aria-live="polite"><${Progress} value=${job.done} max=${job.total || 1} label="轉成文字的進度" /><span>${job.step}　${clock(job.done)}／${clock(job.total)}</span><${Btn} size="s" kind="plain" onClick=${() => stopJob(o.id)}>先停</${Btn}></div>`;
  const left = o.job?.kind === 'hear' ? o.job : null;
  if (!left && job?.state !== 'error') return null;
  const go = () =>
    transcribe(o.id).then(
      (l) => l && toast('整段都變成文字了', { icon: 'check' }),
      () => {}
    );
  return html`<${Note} tone=${job?.state === 'error' ? 'bad' : 'info'} action=${html`<${Btn} size="s" onClick=${go}>${left ? '接著做' : '再試一次'}</${Btn}>`}>${job?.state === 'error' ? job.error : `做到 ${clock(left.done)}，還有 ${clock((left.total || o.duration) - left.done)}。`}${job?.steps && html`<ul>${job.steps.map((s) => html`<li key=${s}>${s}</li>`)}</ul>`}</${Note}>`;
}

// ---------- 還沒有文字 ----------
export const SUB_ACCEPT = '.srt,.vtt,.ass,.ssa,.lrc,.sbv,.ttml,.xml,.txt,text/plain';
/** 讀字幕檔或貼上的文字 → 放進逐字稿 */
export async function takeText(o, text, name = '') {
  const { parseSubs, spread } = await import('../subtitles/formats.mjs'),
    r = parseSubs(text, { name });
  if (!r.items.length) throw new Error('這裡面沒有看到文字。換 SRT、VTT、LRC 或純文字檔試試。');
  if (!r.timed && !o.duration) throw new Error('這份文字沒有時間，影片也還不知道多長。先播放一下，再放一次。');
  const l = r.timed ? r.items : spread(r.items, o.duration);
  setTranscript(o.id, l, { by: 'file', name: name || '貼上的文字' });
  toast(r.timed ? `放進 ${l.length} 句` : `放進 ${l.length} 句。原本沒有時間，先照字數分，可以到字幕組對準`, {
    undo: true,
    ms: r.timed ? 3000 : 6000
  });
}
export async function bringFile(o) {
  const [f] = await pickFiles({ accept: SUB_ACCEPT });
  if (!f) return;
  const { readSubFile } = await import('../subtitles/formats.mjs');
  try {
    await takeText(o, await readSubFile(f), f.name);
  } catch (e) {
    toast(e.message, { tone: 'bad', ms: 5000 });
  }
}
export function pasteText(o) {
  sheet(({ close }) => html`<${Paste} o=${o} close=${close} />`, {
    title: '貼上文字',
    sub: '有時間的字幕、影片網站的逐字稿，或一般的文字都可以',
    size: 'm'
  });
}
function Paste({ o, close }) {
  const [v, set] = useState(''),
    [bad, setBad] = useState('');
  return html`<div class="mda-form"><${Area} value=${v} onInput=${(x) => {
    set(x);
    setBad('');
  }} rows=${9} max=${380} auto placeholder=${'0:05\n大家好，今天要講…'} aria-label="字幕或文字" />${bad && html`<p class="mda-bad">${bad}</p>`}<${Btn} kind="primary" block disabled=${!v.trim()} onClick=${async () => {
    try {
      await takeText(o, v);
      close();
    } catch (e) {
      setBad(e.message);
    }
  }}>放進來</${Btn}></div>`;
}

function GetText({ o, deck, job, onMode }) {
  const file = hasFile(o),
    [info, setInfo] = useState(null),
    [lang, setLang] = useState(''),
    [device, setDevice] = useState(false),
    langs = [
      { v: '', label: '自動判斷語言' },
      { v: 'zh', label: '中文' },
      { v: 'en', label: '英文' },
      { v: 'ja', label: '日文' },
      { v: 'ko', label: '韓文' },
      { v: 'yue', label: '粵語' }
    ];
  const choose = async () => {
    const ear = await pickEar(info?.ear);
    if (ear) plan(o).then(setInfo, (e) => toast(e.message, { tone: 'bad' }));
  };
  useEffect(() => {
    let on = true;
    if (file) {
      plan(o).then(
        (p) => on && setInfo(p),
        (e) => on && setInfo({ none: e.message, steps: e.steps })
      );
      import('./jobs.mjs').then((m) => m.deviceReady()).then((y) => on && setDevice(y));
    }
    return () => {
      on = false;
    };
  }, [o.id, o.duration]);
  if (job?.state === 'run')
    return html`<div class="mda-panel"><${Job} o=${o} job=${job} /><div class="mda-wait"><${Spinner} /><p>第一段好了就會出現在這裡。<br />可以先去做別的事。</p></div></div>`;
  const go = async () => {
    transcribe(o.id, { ear: info.ear, lang }).then(
      (l) =>
        l &&
        toast(`「${o.title}」變成文字了`, {
          icon: 'check',
          action: { label: '看', run: () => import('../../core/router.mjs').then((r) => r.go('#/media/' + o.id)) }
        }),
      () => {}
    );
  };
  return html`<div class="mda-panel mda-get"><h2>把聲音變成文字</h2>
    ${job?.state === 'error' && html`<${Job} o=${o} job=${job} />`}
    ${file && info?.ear && html`<div class="mda-hear"><p>${info.text}。<button type="button" class="mda-link" onClick=${choose}>換模型</button></p><${Select} value=${lang} options=${langs} onChange=${setLang} label="說的是什麼語言" /><${Btn} kind="primary" size="l" block icon="audio-lines" onClick=${go}>轉成文字</${Btn}></div>`}
    <${List}>${device && html`<${Row} icon="cpu" title="用這台裝置辨識" sub=${`不送出去，要從頭播一次，約 ${Math.max(1, Math.round((o.duration || 60) / 60))} 分鐘`} onClick=${() => onMode('device')} />`}
      <${Row} icon="file-text" title="匯入字幕或文字檔" sub="SRT、VTT、ASS、LRC、TXT" onClick=${() => bringFile(o)} /><${Row} icon="clipboard-paste" title="貼上文字" onClick=${() => pasteText(o)} />
      <${Row} icon="keyboard" title="自己聽打" sub="打字時自動暫停，按 Enter 接著播" onClick=${() => onMode('type')} />${deck.kind === 'file' && html`<${Row} icon="mic" title="播放時用麥克風聽寫" sub="要開喇叭，吵的地方會聽錯" onClick=${() => onMode('listen')} />`}</${List}>
    ${file && info?.none && (earsOf().length ? html`<div class="mda-hear"><p>選好會聽聲音的模型，就能整段自動轉。</p><${Btn} size="l" block icon="audio-lines" onClick=${choose}>選模型</${Btn}></div>` : html`<p class="mda-hint">接上會聽聲音的模型，就能整段自動轉。<a href="#/ai">到 AI 中心設定</a></p>`)}${!file && html`<p class="mda-hint">${o.site} 的影片拿不到聲音，所以不能自動轉。影片網站上的逐字稿可以複製過來貼上。</p>`}</div>`;
}

// ---------- 更多 ----------
async function saveAs(o, kind) {
  const F = await import('../subtitles/formats.mjs'),
    l = o.transcript,
    both = l.some((x) => x.tr),
    name = o.title.replace(/[\\/:*?"<>|]/g, '_'),
    out = { srt: () => F.toSRT(l), vtt: () => F.toVTT(l), txt: () => F.toTXT(l), txtt: () => F.toTXT(l, { times: true }) }[kind]();
  download((kind === 'srt' ? '\ufeff' : '') + out, `${name}${both ? '（雙語）' : ''}.${kind.slice(0, 3)}`, 'text/plain;charset=utf-8');
}
export function textMenu(e, o, deck, onMode) {
  const again = async () => {
    let p;
    try {
      p = await plan({ ...o, job: null });
    } catch (x) {
      return toast(x.message, { ms: 5000 });
    }
    if (await confirm({ title: '重新轉成文字？', text: `${p.text}。現在的逐字稿會換掉，可以復原。`, ok: '重新轉' })) {
      clearJob(o.id);
      transcribe(o.id, { ear: p.ear, fresh: true }).catch(() => {});
    }
  };
  menu(e.currentTarget, [
    { label: o.transcript.some((x) => x.tr) ? '重新翻譯' : '翻譯', icon: 'languages', run: () => translateSheet(o) },
    { label: '做成字幕', icon: 'captions', run: () => import('../../core/router.mjs').then((r) => r.go('#/subtitles/' + o.id)) },
    '-',
    {
      label: '複製全文',
      icon: 'copy',
      run: () =>
        copyText(
          paragraphs(o.transcript)
            .map((p) => (p.who ? p.who + '：' : '') + p.items.map((x) => x.text).join(''))
            .join('\n\n')
        )
    },
    {
      label: '匯出',
      icon: 'download',
      sub: [
        { label: 'SRT 字幕檔', run: () => saveAs(o, 'srt') },
        { label: 'VTT 字幕檔', run: () => saveAs(o, 'vtt') },
        { label: '純文字', run: () => saveAs(o, 'txt') },
        { label: '純文字，附時間', run: () => saveAs(o, 'txtt') }
      ]
    },
    '-',
    { label: '換一份字幕檔', icon: 'file-text', run: () => bringFile(o) },
    hasFile(o) && { label: '重新轉成文字', icon: 'audio-lines', run: again },
    { label: '接著自己打', icon: 'keyboard', run: () => onMode('type') },
    {
      label: '清掉逐字稿',
      icon: 'trash',
      danger: true,
      run: () => {
        clearJob(o.id);
        patch(o.id, { transcript: [], transcriptFrom: null, job: null }, '清掉逐字稿');
        toast('清掉了', { undo: true });
      }
    }
  ]);
}
export function translateSheet(o) {
  sheet(({ close }) => html`<${Translate} o=${o} close=${close} />`, { title: '翻譯逐字稿', size: 's' });
}
function Translate({ o, close }) {
  const [to, setTo] = useState(() => settings.peek('translate.to', 'zh-Hant')),
    [busy, setBusy] = useState(null),
    [bad, setBad] = useState(''),
    [langs, setLangs] = useState([]),
    stop = useRef();
  useEffect(() => {
    import('../translate/langs.mjs').then((m) => setLangs(m.LANGS.map((l) => ({ v: l.id, label: l.name }))));
    return () => stop.current?.abort();
  }, []);
  const go = async () => {
    const { translateLines } = await import('./think.mjs'),
      l = o.transcript.map((x) => ({ ...x }));
    let n = 0;
    stop.current = new AbortController();
    setBusy(0);
    setBad('');
    try {
      await translateLines(l, {
        to,
        signal: stop.current.signal,
        title: o.title,
        onPart: (m) => {
          for (const [i, t] of m) {
            l[i].tr = t;
            n++;
          }
          setBusy(n);
        }
      });
      store.update(o.id, { transcript: l, trLang: to }, { label: '翻譯逐字稿' });
      toast(`翻好 ${n} 句`, { undo: true });
      close();
    } catch (e) {
      if (n && e.name !== 'AbortError') store.update(o.id, { transcript: l, trLang: to }, { label: '翻譯逐字稿' });
      setBusy(null);
      if (e.name !== 'AbortError') setBad(e.message + (n ? `　已經先存好 ${n} 句。` : ''));
    }
  };
  return html`<div class="mda-form"><${Select} value=${to} options=${langs} onChange=${setTo} label="翻成什麼語言" />${busy !== null && html`<${Progress} value=${busy} max=${o.transcript.length} label="翻譯進度" />`}${bad && html`<p class="mda-bad">${bad}</p>`}<${Btn} kind="primary" block busy=${busy !== null} onClick=${go}>${busy === null ? `翻譯 ${o.transcript.length} 句` : `${busy}／${o.transcript.length}`}</${Btn}></div>`;
}
