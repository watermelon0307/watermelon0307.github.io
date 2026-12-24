// 筆記中心：左邊選範圍、中間清單、右邊就是那一則。平板兩欄，手機一層一層。
import { html, untracked, useEffect, useMemo, useRef, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { search, searchSig } from '../../../core/search.mjs';
import { usePane } from '../../../core/router.mjs';
import { Page, Duo, Btn, IconBtn, Icon, Search, Empty, Chip, ColorDots, Seg, Field, Guard, popover, useFileDrop, cx } from '../../../core/ui.mjs';
import { Chizu } from '../../../mascot/index.mjs';
import { TYPES, typeOf, createNote } from '../data.mjs';
import { importHere, askImport, fromClipboard } from '../acts.mjs';
import { startWriting } from '../start.mjs';
import { NotePage } from '../page/page.mjs';
import { Daily } from '../page/daily.mjs';
import { Side, newHref } from './side.mjs';
import { NoteList, NoteCards } from './rows.mjs';
import { OtherView, pickView, viewInfoOf } from './views.mjs';
import { BatchBar } from './batch.mjs';
import { useExt } from '../ext.mjs';
import * as S from './scope.mjs';

const { ui } = S;

// 打字停一下才找；null 表示沒有在搜尋
function useHits(q) {
  const text = S.useSettled(q.trim(), 140), [hits, set] = useState(null), ready = searchSig.value.ready;
  useEffect(() => { if (!text) return set(null); let on = true; search(text, { kinds: ['note'], limit: 300 }).then((l) => on && set(l), () => on && set([])); return () => { on = false; }; }, [text, ready]);
  return text && q.trim() ? hits : null;
}

// ---------- 排序與篩選 ----------
function FilterForm({ close }) {
  const f = ui.filter.value, sort = settings.get('notes.sort', 'updated'), set = (p) => { ui.filter.value = { ...ui.filter.peek(), ...p }; }, flip = (k, v) => set({ [k]: f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v] });
  const used = new Set(store.all('note').map((n) => typeOf(n.type).id)), types = TYPES.filter((t) => used.has(t.id));
  return html`<div class="cz-form cz-pad nt-filter">
    <${Field} label="排序"><${Seg} block value=${sort} onChange=${(v) => settings.set('notes.sort', v)} options=${S.SORTS} /></${Field}>
    <${Field} label="裡面有"><div class="nt-chips">${S.HAS.map((h) => html`<${Chip} key=${h.v} on=${f.has.includes(h.v)} onClick=${() => flip('has', h.v)}>${h.label}</${Chip}>`)}</div></${Field}>
    <${Field} label="改過的時間"><div class="nt-chips">${S.DAYS.map((d) => html`<${Chip} key=${d.v} on=${f.days === d.v} onClick=${() => set({ days: f.days === d.v ? null : d.v })}>${d.label}</${Chip}>`)}</div></${Field}>
    ${types.length > 1 && html`<${Field} label="類型"><div class="nt-chips">${types.map((t) => html`<${Chip} key=${t.id} on=${f.types.includes(t.id)} onClick=${() => flip('types', t.id)}>${t.name}</${Chip}>`)}</div></${Field}>`}
    <${Field} label="顏色"><${ColorDots} custom=${false} value=${f.color} onChange=${(c) => set({ color: c === f.color ? null : c })} /></${Field}>
    <footer><${Btn} kind="plain" disabled=${!S.countFilter(f)} onClick=${() => { ui.filter.value = S.NO_FILTER; }}>清除篩選</${Btn}><${Btn} onClick=${() => close()}>好</${Btn}></footer></div>`;
}
function FilterChips({ f }) {
  const set = (p) => { ui.filter.value = { ...f, ...p }; }, chip = (key, label, off) => html`<${Chip} key=${key} onRemove=${off}>${label}</${Chip}>`;
  return html`<div class="nt-chips nt-active">${f.has.map((v) => chip(v, '有' + S.HAS.find((h) => h.v === v).label, () => set({ has: f.has.filter((x) => x !== v) })))}${f.days && chip('d', S.DAYS.find((d) => d.v === f.days).label, () => set({ days: null }))}${f.types.map((v) => chip(v, typeOf(v).name, () => set({ types: f.types.filter((x) => x !== v) })))}${f.color && html`<${Chip} color=${f.color} onRemove=${() => set({ color: null })}>這個顏色</${Chip}>`}</div>`;
}

function Nothing({ scope, q, filtered }) {
  const pane = usePane(), info = S.infoOf(scope);
  if (q) return html`<${Empty} small icon="search-x" title=${`找不到「${q}」`} text=${scope === 'all' ? '換個詞試試，上鎖的筆記不會出現在這裡。' : `這裡是「${info.name}」的範圍。`} action=${scope !== 'all' && html`<${Btn} size="s" onClick=${() => pane.go('#/notes/smart/all')}>在全部筆記裡找</${Btn}>`} />`;
  if (filtered) return html`<${Empty} small icon="list-filter" title="沒有符合條件的筆記" action=${html`<${Btn} size="s" onClick=${() => { ui.filter.value = S.NO_FILTER; }}>清除篩選</${Btn}>`} />`;
  if (scope !== 'all') return html`<${Empty} small icon=${info.icon} title=${info.none} action=${!['recent', 'pinned', 'todo', 'orphan', 'archive', 'unsorted'].includes(scope) && html`<${Btn} size="s" icon="plus" onClick=${() => (scope === 'daily' ? pane.go('#/notes/daily') : startWriting(S.seedOf(scope), pane))}>${scope === 'daily' ? '寫今天的' : '寫一則'}</${Btn}>`} />`;
  return html`<${Empty} art=${html`<${Chizu} state="read" size=${120} label="" />`} title="還沒有筆記" text="想到什麼就寫下來，之後再整理就好。" action=${html`<${Btn} kind="primary" icon="square-pen" onClick=${() => startWriting({}, pane)}>寫第一則</${Btn}>`} />`;
}

// 檔案、文字、網址拖進來就存成筆記，放在現在這個範圍
function DropIn({ scope, children, ...p }) {
  const box = useRef(), pane = usePane();
  useFileDrop(box, ({ files, text, url, html: rich }) => { const seed = S.seedOf(scope); if (files.length) importHere(files, seed); else if (text || url) createNote({ ...seed, ...(rich ? { html: rich } : { markdown: text || url }), ...(url && { sourceUrl: url }) }).then((n) => pane.go('#/notes/' + n.id)); });
  return html`<div ...${p} ref=${box}>${children}</div>`;
}

export function Center({ path, query, openId, daily }) {
  const pane = usePane(), { size } = pane, narrow = S.oneColumn(pane), wide = size === 'wide', templates = useExt('templates'), share = useExt('share'), types = useExt('types'), ai = useExt('ai');
  const fixed = S.scopeOf(path), saved = S.lastScope(), view = settings.get('notes.view', 'list'), inList = view === 'list';
  // 打開右欄時，旁邊的欄位先收起來讓出位置：先收分類，還不夠再收清單。關掉右欄就回來
  const wantSide = wide && settings.get('notes.side', true), asideOn = !narrow && inList && !!(openId || daily) && S.asideIn(pane), left = pane.width - settings.get('duo.notes', 304) - 9, enough = S.ASIDE_ROOM + 22;
  const sideOn = wantSide && (!asideOn || left - 212 >= enough), squeezed = asideOn && left < enough && pane.width >= enough, only = settings.get('notes.only', false) || squeezed, showSide = () => { settings.set('notes.side', true); if (asideOn) S.setAside(pane, false); };
  const scope0 = fixed && S.scopeAlive(fixed) ? fixed : saved;
  // 從別的地方直接打開一則：它不在現在的範圍裡，就把清單換成全部，左右才對得起來
  const here = useMemo(() => !openId || !store.has(openId) || untracked(() => S.notesIn(scope0).some((n) => n.id === openId)), [openId, scope0]), scope = here || narrow ? scope0 : store.peek(openId)?.archived ? 'archive' : 'all', info = S.infoOf(scope);
  useEffect(() => { if (fixed || scope !== saved) settings.set('notes.scope', scope); }, [scope]);

  const q = ui.q.value, filter = ui.filter.value, picked = ui.picked.value, sort = settings.get('notes.sort', 'updated'), hits = useHits(q);
  const notes = S.usePaced(() => S.notesIn(scope), [scope]), shown = useMemo(() => S.sortNotes(S.filterNotes(notes, filter), scope, sort), [notes, filter, scope, sort]);
  const found = useMemo(() => { if (!hits) return null; const ok = new Map(shown.map((n) => [n.id, n])); return hits.filter((h) => ok.has(h.id)).map((h) => ({ id: h.id, note: ok.get(h.id), hit: h.hits?.find((x) => x.field === 'text') || h.hits?.[0] })); }, [hits, shown]);
  const items = useMemo(() => found || S.groupNotes(shown, scope, sort, view === 'cards'), [found, shown, scope, sort, view]), order = useMemo(() => items.filter((x) => x.note).map((x) => x.id), [items]);

  const last = useRef(null), pick = (id, how) => {
    const next = new Set(ui.picked.peek() || []), a = order.indexOf(last.current), b = order.indexOf(id);
    if (how === 'range' && a >= 0) order.slice(Math.min(a, b), Math.max(a, b) + 1).forEach((x) => next.add(x)); else if (next.has(id)) next.delete(id); else next.add(id);
    last.current = id; ui.picked.value = next;
  };
  useEffect(() => () => { ui.picked.value = null; }, [scope]);

  const open = (n) => pane.go('#/notes/' + n.id), menuExtra = { pick: () => { ui.picked.value = new Set(); }, share: share.openShare, types: !!types.convertNote };
  const switchView = async (e) => { const v = await pickView(e.currentTarget, view); if (!v) return; settings.set('notes.view', v); if (v !== 'list' && openId) pane.go(S.hrefOf(scope)); };
  const more = () => [
    { label: '選取多則', icon: 'list-checks', run: () => { ui.picked.value = new Set(); } }, '-',
    ...(ai.pages || []).map((p) => ({ label: p.label, icon: p.icon, run: () => pane.go(p.hash) })),
    { label: '隨機打開一則', icon: 'dices', run: () => pane.go('#/notes/random') }, '-',
    templates.pickTemplate && { label: '模板', icon: 'layout-template', run: () => pane.go('#/notes/templates') },
    { label: '匯入檔案', icon: 'file-up', hint: 'Markdown、Word、網頁、圖片', run: () => askImport(S.seedOf(scope)) },
    { label: '從剪貼簿新增', icon: 'clipboard-paste', run: () => fromClipboard(S.seedOf(scope)) }, '-',
    { label: '找重複的筆記', icon: 'copy', run: () => import('./dupes.mjs').then((m) => m.openDupes()) }
  ].filter(Boolean);

  // 有一則打不開時，清單和其他筆記照樣能用
  const page = (id) => html`<${Guard} key=${id} name="這則筆記"><${NotePage} id=${id} query=${query} columns=${!narrow && inList} alone=${only} auto=${!openId} /></${Guard}>`;
  if (narrow && (openId || daily)) return daily ? html`<${Daily} date=${daily} query=${query} />` : page(openId);
  if (!inList && openId) return page(openId);
  const side = html`<${Side} scope=${scope} page=${!wide} onHide=${() => settings.set('notes.side', false)} />`, folders = path[0] === 'folders';
  if (narrow && folders) return side;

  const mainNew = !sideOn && !narrow && !inList, props = { onOpen: open, picked, onPick: pick, menuExtra, sort, place: !scope.startsWith('folder:') };
  const empty = html`<${Nothing} scope=${scope} q=${q.trim()} filtered=${S.countFilter(filter) > 0 && notes.length > 0} />`, waiting = q.trim() && !hits;
  const listPane = html`<${DropIn} class=${cx('nt-mid', 'is-' + view)} scope=${scope}><${Page} title=${info.name} note=${notes.length ? String(notes.length) : ''} flush wide=${!inList} back=${!wide && (() => pane.go('#/notes/folders'))} more=${more}
    actions=${html`${wide && !sideOn && html`<${IconBtn} n="panel-left-open" label="打開分類" onClick=${showSide} />`}<${IconBtn} n=${viewInfoOf(view).icon} label=${`看法：${viewInfoOf(view).label}`} onClick=${switchView} />${mainNew ? html`<${Btn} kind="primary" icon="plus" onClick=${() => pane.go(newHref(scope))}>新筆記</${Btn}>` : !sideOn && html`<${IconBtn} n="square-pen" label="新筆記" onClick=${() => pane.go(newHref(scope))} />`}`}>
    <div class="nt-fill"><div class="nt-find"><${Search} value=${q} onInput=${(v) => { ui.q.value = v; }} placeholder=${scope === 'all' ? '搜尋筆記' : `在「${info.name}」裡找`} /><${IconBtn} n="list-filter" label="排序與篩選" on=${S.countFilter(filter) > 0} onClick=${(e) => popover(e.currentTarget, ({ close }) => html`<${FilterForm} close=${close} />`, { width: 330 })} /></div>
      ${S.countFilter(filter) > 0 && html`<${FilterChips} f=${filter} />`}
      ${waiting ? html`<div class="nt-list" />` : inList ? html`<${NoteList} items=${items} openId=${openId} empty=${empty} ...${props} />` : view === 'cards' ? html`<${NoteCards} items=${items} empty=${empty} ...${props} />` : !notes.length ? empty : html`<${OtherView} type=${view} notes=${found ? found.map((x) => x.note) : shown} openId=${openId} seed=${S.seedOf(scope)} picked=${picked} onPicked=${(s) => { ui.picked.value = s.size ? s : null; }} onOpen=${open} />`}
      ${picked && html`<${BatchBar} picked=${picked} all=${order} narrow=${narrow || inList} onChange=${(s) => { ui.picked.value = s; }} />`}</div></${Page}></${DropIn}>`;
  if (narrow) return listPane;
  if (!inList) return html`<div class="nt-cols">${sideOn && side}${folders && !wide ? side : listPane}</div>`;

  // 還沒點哪一則時，右邊放上次看的；沒有就放清單第一則
  const recent = settings.peek('notes.last', null), auto = order.includes(recent) ? recent : order[0];
  const detail = daily ? html`<${Daily} date=${daily} query=${query} alone=${only} />` : openId || auto ? page(openId || auto) : html`<div class="nt-blank"><${Icon} n="notebook-pen" /><p>${notes.length ? '選一則來看' : '寫下的筆記會出現在這裡'}</p></div>`;
  const solo = only && !!(openId || daily);
  return html`<div class="nt-cols">${sideOn && !solo && side}<${Duo} id="notes" solo=${solo} width=${304} min=${268} max=${440} open=${!!openId} list=${folders && !wide ? side : listPane} detail=${detail} /></div>`;
}
