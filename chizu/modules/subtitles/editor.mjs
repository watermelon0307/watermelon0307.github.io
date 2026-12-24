// 字幕編輯：上面影片和逐句文字，下面時間軸。選一句、改字、改時間，三個地方一起動。
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { Btn, EditText, Empty, Icon, IconBtn, List, Page, Row, cx, confirm, menu, pickFiles, removeObject, toast } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { usePlace } from '../../ai/context.mjs';
import { ACCEPT } from '../media/engine/probe.mjs';
import { patch, relink, wavesOf } from '../media/data.mjs';
import { Bar, Controls, LoopChip, Stage, Time, useMedia } from '../media/player.mjs';
import { addTrack, dropTrack, fromTranscript, hasTr, setItems, trackOf } from './model.mjs';
import { checkAll, fixAll, merge, newCue, sorted, split } from './check.mjs';
import { parseSubs, readSubFile, spread } from './formats.mjs';
import { clockDeck } from './clock.mjs';
import { Timeline } from './timeline.mjs';
import { CueList } from './list.mjs';
import { Tap } from './tap.mjs';
import { exportSheet, styleSheet, timeSheet, translateSheet } from './sheets.mjs';

export default function Editor({ mediaId, query }) {
  const o = store.get(mediaId),
    pane = usePane();
  if (!o || o.deletedAt || o.kind !== 'media')
    return html`<${Page} title="字幕" back><${Empty} icon="captions-off" title="找不到這份字幕" text="可能刪掉了。垃圾桶裡還找得回來。" action=${html`<${Btn} onClick=${() => pane.go('#/subtitles')}>回字幕組</${Btn}>`} /></${Page}>`;
  const track = trackOf(o, query.track);
  return track ? html`<${Desk} key=${o.id + track.id} o=${o} track=${track} pane=${pane} />` : html`<${Begin} o=${o} pane=${pane} />`;
}
/** 選一個字幕檔 → 放成一軌。沒有時間的文字先平均分好，再用打點對 */
async function bring(o) {
  const [f] = await pickFiles({ accept: '.srt,.vtt,.ass,.ssa,.lrc,.sbv,.ttml,.txt' });
  if (!f) return null;
  try {
    const r = parseSubs(await readSubFile(f), { name: f.name });
    if (!r.items.length) throw new Error(`「${f.name}」裡面沒有讀到字幕。`);
    const id = addTrack(o.id, r.timed ? r.items : spread(r.items, o.duration || r.items.length * 3), { from: f.name, label: '匯入字幕' });
    toast(r.timed ? `放進 ${r.items.length} 句` : `放進 ${r.items.length} 句，時間先平均分。用「打點」對一次就準了`, { undo: true, ms: 5000 });
    return id;
  } catch (e) {
    toast(e.message, { tone: 'bad', ms: 6000 });
    return null;
  }
}

function Begin({ o, pane }) {
  const n = o.transcript?.length || 0;
  return html`<${Page} title=${o.title} back class="sbt-begin"><div class="sbt-from"><h2>字幕從哪裡來</h2>${n > 0 && html`<${Btn} kind="primary" size="l" block onClick=${() => fromTranscript(o)}>用現在的逐字稿　${n} 句</${Btn}>`}<${List}>${!n && html`<${Row} icon="audio-lines" title="把聲音變成文字" sub="用你的語音模型，或自己聽打" onClick=${() => pane.go(`#/media/${o.id}?tab=text`)} />`}<${Row} icon="file-text" title="匯入字幕檔" sub="SRT、VTT、ASS、LRC、純文字" onClick=${() => bring(o)} /><${Row} icon="keyboard" title="自己打" sub="一句一句寫，時間用拖的" onClick=${() => addTrack(o.id, [newCue(0, 2.5, '')], { from: '自己打的' })} /></${List}></div></${Page}>`;
}

function Desk({ o, track, pane }) {
  const m = useMedia(o),
    text = o.mediaType === 'subs',
    still = useMemo(() => (text ? clockDeck(Math.max(o.duration || 0, track.items.at(-1)?.end || 0) + 1) : null), [text]),
    deck = still || m.deck,
    items = track.items,
    [sel, setSel] = useState(items[0]?.id),
    [mode, setMode] = useState(''),
    [peaks, setPeaks] = useState(null),
    [listen, setListen] = useState(''),
    line = useRef(),
    focus = useRef(),
    view = useRef(),
    [tall, setTall] = useState(0),
    low = pane.width > 620 && (pane.height || innerHeight) < 480, // 手機橫著拿、分割成矮矮的一格：左邊影片和時間軸，右邊每一句
    one = low || pane.size === 'narrow' || pane.width < 900,
    issues = useMemo(() => checkAll(items), [items]),
    i = items.findIndex((x) => x.id === sel),
    cur = items[i],
    show = settings.get('subtitles.show', 'both');
  useEffect(() => {
    let on = true;
    if (o.blobId || (o.url && !o.site)) {
      setListen('正在畫出聲音');
      wavesOf(o.id, null, { onProgress: (k) => on && k < 1 && setListen(`正在畫出聲音 ${Math.round(k * 100)}%`) }).then(
        (p) => {
          if (!on) return;
          setPeaks(p);
          setListen(p.length ? '' : '這支影片沒有聲音');
        },
        () => on && setListen('')
      );
    }
    return () => {
      on = false;
      still?.pause();
    };
  }, [o.id, o.blobId]);
  usePlace({ title: `字幕：${o.title}`, ids: [o.id] });
  // 手機：影片和時間軸都黏在上面，時間軸要知道影片有多高
  useEffect(() => {
    if (!one || !view.current) return;
    const ob = new ResizeObserver(() => setTall(view.current?.offsetHeight || 0));
    ob.observe(view.current);
    return () => ob.disconnect();
  }, [one]);
  const put = (next, label, more) => setItems(o.id, track.id, next, label, more),
    at = () => deck.t.peek(),
    pick = (id, go) => {
      setSel(id);
      const x = items.find((c) => c.id === id);
      if (x && go && !deck.playing.peek()) deck.seek(x.t + 0.001);
    };
  const edit = (id, p, label = '改字幕', more) => {
    const next = items.map((x) => (x.id === id ? { ...x, ...p } : x));
    put('t' in p ? sorted(next) : next, label, more);
  };
  const act = {
    in: () => {
      if (!cur) return;
      const t = Math.round(at() * 1000) / 1000;
      edit(sel, { t, end: Math.max(cur.end, t + 0.3) }, '改開始時間');
    },
    out: () => {
      if (!cur) return;
      const end = Math.round(at() * 1000) / 1000;
      if (end <= cur.t + 0.05) return toast('結束要在開始之後。先播到這一句講完的地方。');
      edit(sel, { end }, '改結束時間');
    },
    split: () => {
      if (!cur) return;
      const next = split(items, i, { at: at() > cur.t && at() < cur.end ? at() : undefined });
      put(next, '分割');
      setSel(next[i + 1].id);
    },
    merge: () => {
      if (!cur || !items[i + 1]) return toast('後面沒有下一句可以合併。');
      put(merge(items, i), '合併');
    },
    remove: () => {
      if (!cur) return;
      put(
        items.filter((x) => x.id !== sel),
        '刪除一句'
      );
      setSel((items[i + 1] || items[i - 1])?.id);
      toast('刪掉一句', { undo: true });
    },
    add: (t = at()) => {
      const after = items.find((x) => x.t > t + 0.05),
        inside = items.find((x) => x.t <= t && x.end > t + 0.05),
        from = inside ? inside.end : t,
        end = Math.min(from + 2.5, after && after.t > from ? after.t : Infinity);
      const x = newCue(from, Math.max(from + 0.4, end), '');
      put(sorted([...items, x]), '加一句');
      setSel(x.id);
      setTimeout(() => focus.current?.(x.id), 40);
    },
    step: (d) => {
      const n = items[Math.min(items.length - 1, Math.max(0, i + d))];
      if (n) pick(n.id, true);
    },
    nudge: (d) =>
      cur &&
      edit(sel, { t: Math.max(0, +(cur.t + d).toFixed(3)), end: Math.max(0.1, +(cur.end + d).toFixed(3)) }, '微調時間', { merge: 'nudge' + sel })
  };
  const run = useRef(act);
  run.current = act;
  useEffect(() => {
    const press = (e) => {
      if (
        mode ||
        e.defaultPrevented ||
        e.isComposing ||
        e.target.closest?.('input,textarea,select,[contenteditable=true],[role=slider],[role=menu]') ||
        document.querySelector('[aria-modal=true]')
      )
        return;
      const k = e.key.toLowerCase(),
        a = run.current;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (k === ' ' && e.target.closest?.('button,a')) return;
      const fn = {
        ' ': deck.toggle,
        i: a.in,
        o: a.out,
        s: a.split,
        m: a.merge,
        n: () => a.add(),
        delete: a.remove,
        backspace: a.remove,
        arrowup: () => a.step(-1),
        arrowdown: () => a.step(1),
        arrowleft: () => deck.nudge(e.shiftKey ? -1 : -0.2),
        arrowright: () => deck.nudge(e.shiftKey ? 1 : 0.2),
        ',': () => deck.step(-1),
        '.': () => deck.step(1),
        '-': () => line.current?.zoom(0.7),
        '=': () => line.current?.zoom(1.4),
        '+': () => line.current?.zoom(1.4),
        enter: () => focus.current?.(sel)
      }[k];
      if (fn) {
        e.preventDefault();
        fn();
      }
    };
    addEventListener('keydown', press);
    return () => removeEventListener('keydown', press);
  }, [mode, sel, deck]);
  const again = async () => {
      const [f] = await pickFiles({ accept: ACCEPT });
      if (!f) return;
      try {
        await relink(o.id, f);
      } catch (e) {
        toast(e.message, { tone: 'bad', ms: 6000 });
      }
    },
    tidyUp = () => {
      const r = fixAll(items);
      if (!r.fixed) return toast('剩下的要自己看一下，例如太長的句子可以分成兩句。', { ms: 5000 });
      put(r.items, '自動處理');
      toast(`處理好 ${r.fixed} 個地方`, { undo: true });
    };
  const more = () => [
    {
      label: '打點對時間',
      icon: 'timer',
      run: () => {
        setMode('tap');
      }
    },
    { label: '整份時間', icon: 'move-horizontal', run: () => timeSheet({ o, track, deck, sel }) },
    { label: '樣式', icon: 'type', run: () => styleSheet({ o, track }) },
    '-',
    o.subtitles?.length > 1 && {
      label: '換一軌',
      icon: 'layers',
      sub: o.subtitles.map((t) => ({
        label: `${t.title}　${t.items.length} 句`,
        checked: t.id === track.id,
        run: () => pane.go(`#/subtitles/${o.id}?track=${t.id}`)
      }))
    },
    {
      label: '匯入另一份',
      icon: 'file-text',
      run: async () => {
        const id = await bring(o);
        if (id) pane.go(`#/subtitles/${o.id}?track=${id}`);
      }
    },
    !text && { label: '回播放頁', icon: 'video', run: () => pane.go('#/media/' + o.id) },
    text && { label: '加上影片', icon: 'file-video', run: again },
    { label: '快捷鍵', icon: 'keyboard', run: showKeys },
    '-',
    {
      label: '刪掉這份字幕',
      icon: 'trash-2',
      danger: true,
      run: async () => {
        if (text) {
          removeObject(o);
          return pane.go('#/subtitles');
        }
        if (await confirm({ title: '刪掉這份字幕？', text: '影片和逐字稿都會留著。', ok: '刪掉', danger: true })) {
          dropTrack(o.id, track.id);
          toast('刪掉了', { undo: true });
        }
      }
    }
  ];
  const caps = { items, style: track.style, show, version: track.style },
    btn = (n, label, run, off) => html`<${IconBtn} n=${n} label=${label} disabled=${off} onClick=${run} />`;
  const tools = html`<div class="sbt-tools">${one && html`<${Play} deck=${deck} /><${Time} deck=${deck} total=${o.duration} /><span class="mda-gap" />`}${btn('arrow-right-from-line', '這一句從現在開始（I）', act.in, !cur)}${btn('arrow-right-to-line', '這一句到現在結束（O）', act.out, !cur)}<i />${btn('plus', '在這裡加一句（N）', () => act.add())}${btn('scissors', '分成兩句（S）', act.split, !cur)}${btn('merge', '和下一句合併（M）', act.merge, !items[i + 1])}${!one && html`${btn('trash-2', '刪掉這一句（Delete）', act.remove, !cur)}<span class="mda-gap" />${btn('zoom-out', '時間軸縮小（-）', () => line.current?.zoom(0.6))}${btn('zoom-in', '時間軸放大（+）', () => line.current?.zoom(1.6))}`}${
    one &&
    btn('ellipsis', '更多', (e) =>
      menu(e.currentTarget, [
        { label: '刪掉這一句', icon: 'trash-2', run: act.remove, disabled: !cur },
        {
          label: `速度　${deck.rate.peek()}×`,
          icon: 'gauge',
          sub: [0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => ({ label: `${r}×`, checked: deck.rate.peek() === r, run: () => deck.setRate(r) }))
        },
        {
          label: '只重複這一句',
          icon: 'repeat',
          checked: !!deck.loop.peek(),
          run: () => (deck.loop.peek() ? deck.setLoop(null) : cur && (deck.setLoop([cur.t, cur.end]), deck.play()))
        },
        { label: '時間軸放大', icon: 'zoom-in', run: () => line.current?.zoom(1.8) },
        { label: '時間軸縮小', icon: 'zoom-out', run: () => line.current?.zoom(0.55) }
      ])
    )
  }</div>`;
  const timeline = html`<${Timeline} deck=${deck} items=${items} sel=${sel} peaks=${peaks} issues=${issues} api=${line} seconds=${o.duration} note=${listen} onSel=${pick} onAdd=${act.add} onOpen=${(
    id
  ) => {
    setSel(id);
    focus.current?.(id);
  }} onMove=${(id, p) => edit(id, p, '改時間')} />`;
  return html`<${Page} class=${cx('sbt-room', one && !low && 'is-one')} wide flush back title=${html`<${EditText} tag="h1" value=${o.title} placeholder="未命名" onSave=${(title) => patch(o.id, { title: title || '未命名' }, '改名字')} />`} actions=${html`${!one && html`<${Btn} icon="languages" onClick=${() => translateSheet({ o, track })}>翻譯</${Btn}>`}<${Btn} kind="primary" onClick=${() => exportSheet({ o, track, deck })}>匯出</${Btn}>`} more=${() => [one && { label: '翻譯', icon: 'languages', run: () => translateSheet({ o, track }) }, ...more()].filter(Boolean)}>
    <div class=${cx('sbt-desk', one && !low && 'is-one', low && 'is-low', text && 'is-text', mode === 'tap' && 'is-tap')} style=${one && tall ? { '--view-h': tall + 'px' } : undefined}><section class="sbt-view" aria-label="影片" ref=${view}>${!text && html`<div class="mda-screen"><${Stage} o=${o} m=${m} caps=${caps} onRelink=${again} /></div>`}${text && !one && html`<div class="sbt-only"><${Now} deck=${deck} items=${items} /></div>`}${text && html`<${Bar} o=${o} deck=${deck} />`}${!m.gone && !one && html`<${Controls} o=${text ? { ...o, mediaType: 'audio' } : o} deck=${deck} />`}<${LoopChip} deck=${deck} /></section>
      <section class="sbt-axis" aria-label="時間軸">${tools}${timeline}</section>
      <section class="sbt-side" aria-label="每一句">${mode === 'tap' ? html`<${Tap} deck=${deck} items=${items} sel=${sel} onSel=${setSel} onDone=${() => setMode('')} put=${put} />` : html`<${CueList} deck=${deck} items=${items} sel=${sel} issues=${issues} two=${hasTr(track)} wide=${!one || (!low && pane.width > 620)} focus=${focus} onSel=${pick} onEdit=${edit} put=${put} onAdd=${act.add} onFix=${tidyUp} onNext=${() => act.step(1)} />`}</section></div></${Page}>`;
}
const Play = ({ deck }) => {
  const on = deck.playing.value;
  return html`<button type="button" class="mda-play is-s" aria-label=${on ? '暫停' : '播放'} onClick=${deck.toggle}><${Icon} n=${on ? 'pause' : 'play'} fill /></button>`;
};
/** 只有字幕檔：把現在這一句放大給你看 */
function Now({ deck, items }) {
  const t = deck.t.value,
    x = items.find((c) => c.t <= t && c.end > t);
  return html`<p>${x ? html`${x.text}${x.tr && html`<small>${x.tr}</small>`}` : ' '}</p>`;
}
const KEYS = [
  ['空白', '播放、暫停'],
  ['I', '這一句從現在開始'],
  ['O', '這一句到現在結束'],
  ['↑ ↓', '上一句、下一句'],
  ['Enter', '改這一句的字'],
  ['N', '在這裡加一句'],
  ['S', '分成兩句'],
  ['M', '和下一句合併'],
  ['Delete', '刪掉這一句'],
  ['← →', '退、進 0.2 秒'],
  [', .', '上一格、下一格'],
  ['- +', '時間軸縮小、放大']
];
async function showKeys() {
  const { sheet } = await import('../../core/ui.mjs');
  sheet(
    () =>
      html`<dl class="mda-keys">${KEYS.map(([k, v]) => html`<div key=${k}><dt>${k.split(' ').map((x) => html`<kbd key=${x}>${x}</kbd>`)}</dt><dd>${v}</dd></div>`)}</dl><p class="mda-hint">拖時間軸時按住 Alt，就不會吸過去。</p>`,
    { title: '快捷鍵', size: 's' }
  );
}
