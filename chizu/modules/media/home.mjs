// 影音庫：接著看上次那一支，或找一支來看。搜尋會找進每一支講過的話，直接跳到那一秒。
import { html, useMemo, useRef, useState } from '../../core/lib.mjs';
import { Btn, Empty, Icon, Page, Search, Seg, menu, objectMenu, usePress, useFileDrop, useMore } from '../../core/ui.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane, go } from '../../core/router.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { goingOn, library, seen, typeOf } from './data.mjs';
import { clock, findIn, marked } from './logic.mjs';
import { Cover } from './player.mjs';
import { Adding, addMenu, chooseFiles, linkSheet, takeFiles } from './add.mjs';
import { cleanUrl } from './links.mjs';
import { useLate } from './late.mjs';
import { aboutGroup, albumUrl, groups, keyOf } from './albums.mjs';

const SORT = {
  new: ['最近加入', (a, b) => b.createdAt.localeCompare(a.createdAt)],
  seen: ['最近看過', (a, b) => (b.watchedAt || '').localeCompare(a.watchedAt || '')],
  name: ['名稱', (a, b) => a.title.localeCompare(b.title, 'zh-Hant')],
  long: ['長度', (a, b) => (b.duration || 0) - (a.duration || 0)]
};
export default function Home({ query }) {
  const pane = usePane(),
    all = library(),
    [q, setQ] = useState(query.q || ''),
    [kind, setKind] = useState('all'),
    late = useLate(q, 180),
    sort = settings.get('media.sort', 'new'),
    box = useRef(),
    going = goingOn()[0];
  const count = { video: 0, audio: 0, link: 0 };
  for (const o of all) count[typeOf(o)]++;
  const list = useMemo(() => stacked(all.filter((o) => kind === 'all' || typeOf(o) === kind).sort(SORT[sort][1])), [all, kind, sort]),
    [n, mark] = useMore(list.length, 36),
    finding = late.trim();
  useFileDrop(box, ({ files, url, text }) => {
    if (files.length) return takeFiles(files);
    const u = cleanUrl(url || text);
    if (u) linkSheet(u);
  });
  const more = () => [
    ...Object.entries(SORT).map(([k, [label]]) => ({ label, icon: 'arrow-up-down', checked: sort === k, run: () => settings.set('media.sort', k) })),
    '-',
    { label: '字幕組', icon: 'captions', run: () => go('#/subtitles') },
    {
      label: '自動處理',
      icon: 'workflow',
      sub: [
        { label: '影片：生成摘要', run: () => go('#/flow/market/video-summary') },
        { label: '錄音：轉成筆記', run: () => go('#/flow/market/transcribe') },
        { label: '字幕：雙語草稿', run: () => go('#/flow/market/subtitles') }
      ]
    }
  ];
  if (!all.length)
    return html`<${Page} title="影音" class="mda-home"><div ref=${box} class="mda-drop"><${Adding} /><${Empty} art=${html`<${Chizu} state="music" size=${132} />`} title="放一支影片或錄音進來" text="邊看邊記，或變成文字、整理重點。" action=${html`<div class="mda-first"><${Btn} kind="primary" size="l" icon="file-video" onClick=${chooseFiles}>選檔案</${Btn}><${Btn} size="l" icon="link" onClick=${() => linkSheet()}>貼連結</${Btn}></div>`} /></div></${Page}>`;
  return html`<${Page} title="影音" class="mda-home" actions=${html`<${Btn} kind="primary" icon="plus" onClick=${addMenu}>加入</${Btn}>`} more=${more}><div ref=${box} class="mda-drop"><${Adding} />
    <div class="mda-find"><${Search} value=${q} onInput=${setQ} placeholder="找標題，或影片裡講過的話" />${!finding && all.length > 4 && html`<${Seg} value=${kind} onChange=${setKind} label="看哪一種" options=${[{ v: 'all', label: '全部' }, count.video && { v: 'video', label: '影片' }, count.audio && { v: 'audio', label: '聲音' }, count.link && { v: 'link', label: '連結' }].filter(Boolean)} />`}</div>
    ${finding ? html`<${Found} all=${all} q=${finding} />` : html`${going && kind === 'all' && html`<${Going} o=${going} />`}<div class="mda-grid">${list.slice(0, n).map((x) => (x.group ? html`<${Stack} key=${x.group} k=${x.group} list=${x.list} />` : html`<${Tile} key=${x.id} o=${x} />`))}</div>${mark}${!list.length && html`<p class="mda-empty">這裡還沒有東西</p>`}`}</div></${Page}>`;
}
/** 同一張專輯、同一個節目收成一格，不然加一張專輯就把影音庫洗掉了 */
function stacked(list) {
  const all = groups(list),
    done = new Set();
  return list.flatMap((o) => {
    const k = keyOf(o),
      l = all.get(k);
    if (!l || l.length < 2) return o;
    if (done.has(k)) return [];
    done.add(k);
    return { group: k, list: l };
  });
}
function Stack({ k, list }) {
  const g = aboutGroup(k, list);
  return html`<a class="mda-tile" href=${albumUrl(k)}><span class="mda-tile-c"><${Cover} o=${g.face} /><em class="is-n">${list.length} ${g.unit}</em></span><b>${g.title}</b><small>${g.show ? '節目' : g.by || '專輯'}</small></a>`;
}
/** 接著看：一打開就想做的事，放最上面 */
function Going({ o }) {
  const k = seen(o);
  return html`<a class="mda-going" href=${'#/media/' + o.id}><${Cover} o=${o} /><div><small>接著看</small><b>${o.title}</b><span>看到 ${clock(o.position)}，還有 ${clock(o.duration - o.position)}</span><i style=${{ '--k': k }} /></div><span class="mda-big"><${Icon} n="play" fill /></span></a>`;
}
function Tile({ o }) {
  const press = usePress((e) => menu(e, objectMenu(o))),
    k = seen(o),
    has = [o.transcript?.length && '逐字稿', o.marks?.length && `${o.marks.length} 條筆記`].filter(Boolean);
  return html`<a class="mda-tile" href=${'#/media/' + o.id} ...${press}><span class="mda-tile-c"><${Cover} o=${o} />${o.duration > 0 && html`<em>${clock(o.duration)}</em>`}${o.site && html`<em class="is-site">${o.site}</em>`}${k > 0 && k < 1 && html`<i style=${{ '--k': k }} />`}</span><b>${o.title}</b><small>${has.length ? has.join('・') : fmtAgo(o.createdAt)}</small></a>`;
}
/** 跨所有影音找：每一支列出講到的時刻 */
function Found({ all, q }) {
  const pane = usePane(),
    list = useMemo(
      () =>
        all
          .map((o) => ({ o, name: marked(o.title, q).some(([, on]) => on), hits: findIn(o, q) }))
          .filter((x) => x.name || x.hits.length)
          .sort((a, b) => b.name - a.name || b.hits.length - a.hits.length),
      [all, q]
    );
  if (!list.length) return html`<${Empty} small icon="search-x" title=${`沒有找到「${q}」`} text="影片要先有逐字稿，才找得到裡面講的話。" />`;
  return html`<div class="mda-found-l">${list.slice(0, 30).map(({ o, hits }) => html`<section key=${o.id}><a href=${'#/media/' + o.id}><${Cover} o=${o} /><b>${marked(o.title, q).map(([s, on], i) => (on ? html`<mark key=${i}>${s}</mark>` : s))}</b></a>${hits.slice(0, 6).map((h) => html`<button key=${h.t + h.where} type="button" onClick=${() => pane.go(`#/media/${o.id}?t=${Math.floor(h.t)}&tab=${{ 章節: 'chapters', 筆記: 'notes' }[h.where] || 'text'}`)}><time>${clock(h.t)}</time><span>${marked(h.text, q, 18).map(([s, on], i) => (on ? html`<mark key=${i}>${s}</mark>` : s))}</span>${h.where !== '逐字稿' && html`<small>${h.where}</small>`}</button>`)}${hits.length > 6 && html`<a class="mda-more" href=${`#/media/${o.id}?tab=text&q=${encodeURIComponent(q)}`}>還有 ${hits.length - 6} 處</a>`}</section>`)}</div>`;
}
