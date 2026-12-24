// 播放頁：左邊看、右邊寫。手機上下排，播放器黏在上面。
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { Btn, EditText, Empty, Field, Icon, Input, Page, Seg, TagField, cx, pickFiles, removeObject, sheet, toast } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { usePlace } from '../../ai/context.mjs';
import { ACCEPT } from './engine/probe.mjs';
import { hasFile, patch, relink, setQuiet } from './data.mjs';
import { clock } from './logic.mjs';
import { Bar, Controls, Cover, Ends, LoopChip, Stage, showKeys, useKeys, useMedia } from './player.mjs';
import { closeVoice } from './deck.mjs';
import { aboutGroup, albumUrl, groupOf, keyOf, nextOf, skip } from './albums.mjs';
import Transcript from './transcript.mjs';
import Notes, { setNote, shoot } from './notes.mjs';
import Chapters from './chapters.mjs';
import Digest from './digest.mjs';
import Typing, { Listening } from './typing.mjs';

const TABS = (o) => [
  { v: 'text', label: o.album ? '歌詞' : '逐字稿' },
  { v: 'chapters', label: '章節' },
  { v: 'notes', label: '筆記' },
  { v: 'digest', label: '重點' }
];
export default function Room({ id, query }) {
  const o = store.get(id),
    pane = usePane();
  if (!o || o.deletedAt || o.kind !== 'media')
    return html`<${Page} title="影音" back><${Empty} icon="video-off" title="找不到這段影音" text="可能刪掉了。垃圾桶裡還找得回來。" action=${html`<${Btn} onClick=${() => pane.go('#/media')}>回影音庫</${Btn}>`} /></${Page}>`;
  return html`<${Inside} key=${id} o=${o} query=${query} pane=${pane} />`;
}
function Inside({ o, query, pane }) {
  const start = query.t !== undefined && query.t !== '' ? +query.t : null,
    m = useMedia(o, { start: Number.isFinite(start) ? start : null }),
    { deck, made } = m,
    box = useRef(),
    notes = useRef(null),
    lying = pane.width > 620 && (pane.height || innerHeight) < 480, // 手機橫著看、分割成矮矮的一格：上下排的話影片只剩一條，改成左右排
    one = !lying && (pane.size === 'narrow' || pane.width < 860);
  const [tab, setTab] = useState(
      query.tab || (query.t !== undefined && !o.transcript?.length && o.marks?.length ? 'notes' : settings.peek('media.tab', 'text'))
    ),
    [mode, setMode] = useState(''),
    capsOn = settings.get('media.captions', true),
    track = o.subtitles?.[0],
    pick = (v) => {
      setTab(v);
      setMode('');
      settings.set('media.tab', v);
    };
  const caps = useMemo(() => {
      const items = track?.items?.length ? track.items : o.transcript || [];
      return { items: capsOn ? items : [], style: track?.style, show: 'both', all: items.length };
    }, [track, o.transcript, capsOn]),
    flip = () => settings.set('media.captions', !capsOn);
  // 網址帶著新的時間進來（從筆記、搜尋點過來）就跳過去
  useEffect(() => {
    if (Number.isFinite(start) && start !== null && deck.dur.peek()) deck.seek(start);
  }, [query.t]);
  // 官方播放器會告訴我們標題和長度，補上去
  const info = deck.info?.value;
  useEffect(() => {
    if (info)
      setQuiet(o.id, {
        ...(info.duration && { duration: info.duration }),
        ...(info.title && (!o.title || o.title === o.site || o.title === '連結') && { title: info.title }),
        ...(info.author && !o.author && { author: info.author })
      });
  }, [info?.title, info?.duration]);
  const note = () => {
      pick('notes');
      setTimeout(() => notes.current?.focus(), 60);
    },
    shot = async () => {
      if (made || o.mediaType === 'audio') return;
      if (tab === 'notes') return notes.current?.shot();
      try {
        const s = await shoot(o, deck),
          { addMark } = await import('./data.mjs');
        addMark(o.id, s);
        toast('截下來了，放在筆記裡', { icon: 'camera', action: { label: '看', run: () => pick('notes') } });
      } catch (e) {
        toast(e.message, { tone: 'bad' });
      }
    };
  useKeys(deck, { onNote: note, onShot: shot, onCaps: flip, box });
  usePlace({ title: `影音：${o.title}`, ids: [o.id] });
  const again = async () => {
    const [f] = await pickFiles({ accept: ACCEPT });
    if (!f) return;
    try {
      await relink(o.id, f);
      toast('接回來了');
    } catch (e) {
      toast(e.message, { tone: 'bad', ms: 6000 });
    }
  };
  const key = keyOf(o),
    turn = m.sound && [
      nextOf(o, -1) && { label: '上一個', icon: 'skip-back', run: () => skip(-1) },
      nextOf(o) && { label: '下一個', icon: 'skip-forward', run: () => skip(1) }
    ];
  const more = () => [
    key && { label: o.show ? '這個節目' : '這張專輯', icon: 'library', run: () => pane.go(albumUrl(key)) },
    { label: '字幕', icon: 'captions', run: () => pane.go('#/subtitles/' + o.id) },
    hasFile(o) && {
      label: o.mediaType === 'audio' ? '剪一段、降噪…' : '剪一段、轉 GIF、取出聲音…',
      icon: 'scissors',
      run: () => pane.go(`#/media/${o.id}/make`)
    },
    hasFile(o) && o.mediaType !== 'audio' && { label: '關鍵畫面', icon: 'images', run: () => pane.go(`#/media/${o.id}/frames`) },
    '-',
    { label: '說明與標籤', icon: 'tag', run: () => about(o.id) },
    made && { label: '在原本的網站打開', icon: 'external-link', run: () => window.open(o.url, '_blank', 'noopener') },
    hasFile(o) &&
      o.blobId && {
        label: '下載檔案',
        icon: 'download',
        run: async () => {
          const { fileOf } = await import('./data.mjs'),
            { download } = await import('../../core/ui.mjs');
          try {
            const f = await fileOf(o);
            download(f.blob, f.name, f.mime);
          } catch (e) {
            toast(e.message, { tone: 'bad' });
          }
        }
      },
    hasFile(o) && !made && { label: '換檔案', icon: 'replace', run: again },
    { label: '快捷鍵', icon: 'keyboard', run: showKeys },
    '-',
    {
      label: '刪除',
      icon: 'trash',
      danger: true,
      run: () => {
        closeVoice();
        removeObject(o);
        pane.go('#/media');
      }
    }
  ];
  const bar = html`<${Bar} o=${o} deck=${deck} chapters=${o.chapters} marks=${o.marks} />`,
    panel =
      mode === 'type'
        ? html`<${Typing} o=${o} deck=${deck} onDone=${() => setMode('')} />`
        : mode === 'listen' || mode === 'device'
          ? html`<${Listening} o=${o} deck=${deck} how=${mode} onDone=${() => setMode('')} />`
          : tab === 'text'
            ? html`<${Transcript} o=${o} deck=${deck} onMode=${setMode} find=${query.q} />`
            : tab === 'chapters'
              ? html`<${Chapters} o=${o} deck=${deck} />`
              : tab === 'notes'
                ? html`<${Notes} o=${o} deck=${deck} api=${notes} />`
                : html`<${Digest} o=${o} deck=${deck} onText=${() => pick('text')} />`;
  return html`<${Page} class=${cx('mda-room', one && 'is-one')} wide flush back title=${html`<${EditText} tag="h1" value=${o.title} placeholder="未命名" onSave=${(title) => patch(o.id, { title: title || '未命名' }, '改名字')} />`} more=${more}>
    <div class=${cx('mda-two', one && 'is-one', lying && 'is-low')} ref=${box}><section class=${cx('mda-l', m.sound && 'is-sound')} aria-label="播放器"><div class="mda-screen"><${Stage} o=${o} m=${m} caps=${made ? null : caps} onRelink=${again} />${!m.gone && html`${one ? html`<${Ends} deck=${deck} total=${o.duration}>${bar}</${Ends}>` : bar}${(!made || deck.knows) && html`<${Controls} o=${o} deck=${deck} tight=${lying} hasCaps=${!made && caps.all > 0} capsOn=${capsOn} onCaps=${flip} onShot=${shot} extra=${turn ? turn.filter(Boolean) : []} />`}`}</div><${LoopChip} deck=${deck} />${made && caps.items.length > 0 && html`<${Line} deck=${deck} items=${caps.items} />`}${!one && html`<${Below} o=${o} pane=${pane} />`}</section>
      <section class="mda-r" aria-label="文字與筆記"><div class="mda-tabs"><${Seg} block value=${tab} onChange=${pick} label="右邊看什麼" options=${TABS(o)} /></div>${panel}${one && tab === 'digest' && html`<${Below} o=${o} pane=${pane} />`}</section></div></${Page}>`;
}
/** 官方播放器上面不能疊東西，字幕放在下面一行 */
function Line({ deck, items }) {
  const t = deck.t.value,
    x = items.findLast ? items.findLast((c) => c.t <= t && c.end > t) : [...items].reverse().find((c) => c.t <= t && c.end > t);
  return html`<p class="mda-under" aria-live="off">${x ? html`${x.text}${x.tr && html`<small>${x.tr}</small>`}` : ' '}</p>`;
}
/** 影片下面：說明，和同主題的其他影音 */
function Below({ o, pane }) {
  const [near, setNear] = useState([]);
  useEffect(() => {
    let on = true;
    const t = setTimeout(async () => {
      const { related } = await import('./related.mjs');
      const l = await related(o.id).catch(() => []);
      if (on) setNear(l);
    }, 600);
    return () => {
      on = false;
      clearTimeout(t);
    };
  }, [o.id, o.transcript?.length]);
  const key = keyOf(o),
    group = groupOf(key),
    g = group.length > 1 && aboutGroup(key, group);
  return html`<div class="mda-below">${g && html`<a class="mda-of" href=${albumUrl(key)}><${Icon} n="library" /><span>${g.title}</span><small>${g.show ? `${group.length} 集` : `第 ${group.findIndex((x) => x.id === o.id) + 1} 首，共 ${group.length} 首`}</small><${Icon} n="chevron-right" /></a>`}${(o.author || o.site || o.note || o.tags?.length > 0) && html`<div class="mda-info">${(o.author || o.site) && html`<small>${[o.author, o.site].filter(Boolean).join('・')}</small>`}${o.note && html`<p>${o.note}</p>`}${o.tags?.length > 0 && html`<small>${o.tags.map((t) => '#' + t).join('　')}</small>`}</div>`}${near.length > 0 && html`<h3>講到類似的事</h3><div class="mda-near">${near.map(({ object: x, why, t }) => html`<button key=${x.id} type="button" onClick=${() => pane.go(`#/media/${x.id}${t ? `?t=${Math.floor(t)}` : ''}`)}><${Cover} o=${x} /><span><b>${x.title}</b><small>${why}${t ? `，${clock(t)}` : ''}</small></span></button>`)}</div>`}</div>`;
}
function about(id) {
  sheet(() => html`<${About} id=${id} />`, { title: '說明與標籤', size: 'm' });
}
function About({ id }) {
  const o = store.get(id),
    song = o.mediaType === 'audio' && !o.site,
    field = (k, label, more) =>
      html`<${Field} label=${label}><${Input} value=${String(o[k] || '')} onInput=${(v) => patch(id, { [k]: more ? +v || null : v }, '改資料', { merge: k + id })} aria-label=${label} ...${more} /></${Field}>`;
  return html`<div class="mda-form">${song && html`<div class="mda-song">${field('author', o.show ? '節目' : '演出者')}${!o.show && field('album', '專輯')}${!o.show && field('track', '第幾首', { inputmode: 'numeric' })}</div>`}<div class="cz-field"><textarea class="mda-note" value=${o.note || ''} placeholder="這段影音是什麼、從哪裡來" aria-label="說明" onInput=${(e) => setNote(o, e.currentTarget.value)} /></div><${TagField} value=${o.tags || []} onChange=${(tags) => patch(id, { tags }, '改標籤')} /><dl class="mda-facts">${[
    ['長度', o.duration ? clock(o.duration) : ''],
    ['畫面', o.w ? `${o.w} × ${o.h}` : ''],
    ['格式', (o.codecs || []).join('、')],
    ['檔案', o.fileName || ''],
    ['網址', o.url || '']
  ]
    .filter(([, v]) => v)
    .map(([k, v]) => html`<div key=${k}><dt>${k}</dt><dd>${v}</dd></div>`)}</dl></div>`;
}
