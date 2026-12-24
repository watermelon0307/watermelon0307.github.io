// 一則筆記的頁面：上面標題與一行資料，下面就是內容。改了就存，不用按任何按鈕。
import { html, useEffect, useMemo, useRef, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { snapshot } from '../../../core/versions.mjs';
import { usePane, useBare } from '../../../core/router.mjs';
import { usePlace } from '../../../ai/context.mjs';
import { Page, Btn, IconBtn, Empty, Icon, menu, toast, useSize, useHotkey, isTouch, cx } from '../../../core/ui.mjs';
import { BlockEditor } from '../../../editor/index.mjs';
import { nameOf, writeNote, draftOf, tidyUp, markOpened, wordsOf, isSealed, folderPath, homeOf } from '../data.mjs';
import { homeOfBlock } from '../links.mjs';
import * as ops from '../ops.mjs';
import { useExt } from '../ext.mjs';
import { asideIn, setAside, ASIDE_ROOM } from '../list/scope.mjs';
import { pageMenu } from './menu.mjs';
import { Cover, Title, MetaLine } from './head.mjs';
import { Aside } from './aside.mjs';
import { useRemarks, RemarkBox } from './remarks.mjs';
import { Locked, useOpen } from './locked.mjs';
import { ReadBar } from './read.mjs';
import { Source } from './source.mjs';
import { ReviewBar, saveReview } from './review.mjs';

const EMPTY_BLOCKS = [];
/** head：換掉標題列左邊的內容；tabs：標題列下面多一條（每日筆記的日期列）；hideTitle：內文上面不放標題；alone：左邊的清單收起來了；auto：不是自己點開的，是清單旁邊順便放的 */
export function NotePage({ id, query = {}, columns, head, tabs, hideTitle, alone, auto }) {
  const pane = usePane(), kept = store.get(id), note = kept || draftOf(id);
  if (!note) return html`<${Page} title="筆記" back=${pane.back}><${Empty} icon="file-question-mark" title="找不到這則筆記" text="可能已經永久刪除，或還沒同步到這台裝置。" action=${html`<${Btn} onClick=${() => pane.go('#/notes')}>回到筆記</${Btn}>`} /></${Page}>`;
  if (note.deletedAt) return html`<${Page} title=${nameOf(note)} back=${pane.back}><${Empty} icon="trash-2" title="這則筆記在垃圾桶裡" action=${html`<${Btn} icon="undo-2" onClick=${() => { store.restore(id); toast('放回來了', { undo: true }); }}>放回來</${Btn}>`} /></${Page}>`;
  return html`<${Opened} key=${id} note=${note} ...${{ query, columns, head, tabs, hideTitle, alone, auto }} />`;
}

// 上鎖、深度封存、別的地方存成純 Markdown 的，先變成可以寫的樣子
function Opened({ note, ...p }) {
  const id = note.id, body = useOpen(note), broken = useMemo(() => !note.sealed && ops.isBroken(note), [note.blocks]);
  useEffect(() => { if (note.packed) import('../pack.mjs').then((m) => m.wakeUp(id)).then(() => toast('從深度封存拿出來了')).catch((e) => toast(e.message, { tone: 'bad' })); }, []);
  useEffect(() => { if (!note.draft && !note.blocks?.length && !note.sealed && !note.packed && note.markdown) import('../../../fmt/md.mjs').then((m) => store.update(id, { blocks: m.mdToBlocks(note.markdown).blocks, markdown: null }, { undo: false, keepTime: true })); }, []);
  if (note.sealed && !body) return html`<${Locked} note=${note} />`;
  if (note.packed) return html`<${Page} title=${nameOf(note)} class="nt-page" />`;
  if (broken) return html`<${Broken} note=${note} columns=${p.columns} />`;
  return html`<${Sheet} note=${body ? { ...note, ...body } : note} ...${p} />`;
}
function Broken({ note, columns }) {
  const pane = usePane();
  return html`<${Page} title=${nameOf(note)} back=${!columns && pane.back}><${Empty} icon="triangle-alert" title="這則筆記的內容有些地方壞掉了" text="可能是同步到一半，或被別的程式改過。修復會留下讀得懂的部分，現在的樣子也會存成一個版本。" action=${html`<${Btn} kind="primary" onClick=${async () => { await ops.repair(note.id); toast('修好了'); }}>修復這則筆記</${Btn}>`} /></${Page}>`;
}

function Sheet({ note, query, columns, head, tabs, hideTitle, alone, auto }) {
  const id = note.id, pane = usePane(), box = useRef(), scroll = useRef(), api = useRef(null), dim = useSize(box), narrow = pane.size === 'narrow', now = useRef(note); now.current = note;
  const [mode, setMode] = useState(query.read ? 'read' : 'edit'), [sheetOn, setSheet] = useState(false), aside = narrow ? sheetOn : asideIn(pane), zen = mode === 'zen', read = mode === 'read', float = !!query.float;
  const types = useExt('types'), share = useExt('share'), ai = useExt('ai'), Body = useBody(types.bodies?.[note.type]), Strip = useBody(types.strips?.[note.type], true), blocks = note.review?.blocks || note.blocks || EMPTY_BLOCKS;
  const width = dim?.width || dim?.w || pane.width || 0, dock = aside && width >= ASIDE_ROOM, beside = aside && (dock || !auto);
  // 手機在打字的時候把底下那一排收起來，畫面多一行，也不會跟編輯列疊在一起
  const only = alone ?? settings.get('notes.only', false), [typing, setTyping] = useState(false), typed = (e) => setTyping(e.type === 'focusin' && e.target.matches('textarea,input,[contenteditable]'));
  useBare(zen || read || float || (narrow && typing));

  // ---------- 存 ----------
  const first = useRef(true);
  const save = (patch, info) => {
    const n = now.current;
    if (first.current && !n.draft && !n.sealed) { first.current = false; snapshot(id, '開始修改之前'); }
    if (patch.blocks && n.review) return saveReview(id, patch.blocks, info);
    if (n.sealed) return import('../lock.mjs').then((m) => m.writeOpen(id, patch, info));
    writeNote(id, patch, info);
  };
  useEffect(() => { if (note.draft) return; markOpened(id); settings.set('notes.last', id); }, [!!note.draft]);
  useEffect(() => () => { tidyUp(id); }, []);

  // ---------- 停在網址說的那一塊 ----------
  useEffect(() => {
    if (!query.b && !query.h) return;
    const t = setTimeout(() => { const at = query.b || (now.current.blocks || []).find((b) => b.type === 'heading' && b.content.trim() === query.h)?.id; if (at) api.current?.scrollTo(at); }, 60);
    return () => clearTimeout(t);
  }, [query.b, query.h]);

  const focusTitle = () => { const el = box.current?.querySelector('.nt-title'); if (!el) return false; el.focus(); el.setSelectionRange(el.value.length, el.value.length); return true; };
  const onLink = (x, e) => {
    if (x.type === 'tag') { pane.go('#/notes/tag/' + encodeURIComponent(x.tag)); return true; }
    if (x.type === 'blockref') { const home = homeOfBlock(x.target); if (home && home.id !== id) { pane.go(`#/notes/${home.id}?b=${x.target}`, { tab: !!(e?.metaKey || e?.ctrlKey) }); return true; } }
    return false;
  };
  usePlace(isSealed(note) || note.draft ? null : { title: nameOf(note), ids: [id], text: wordsOf(note).slice(0, 6000), apply: (md) => import('../../../fmt/md.mjs').then((m) => api.current?.insert(m.mdToBlocks(md).blocks, null, { focus: true })) });
  useHotkey('mod+shift+e', () => setMode(read ? 'edit' : 'read'), { allowInput: true });
  useHotkey('escape', () => { if (zen || read) setMode('edit'); });
  const toggleAside = () => (narrow ? setSheet(!aside) : setAside(pane, !beside));
  // 清單是為了右欄才收起來的，要清單就先把右欄關掉
  const toggleList = () => { const mine = settings.peek('notes.only', false); if (only && !mine) return setAside(pane, false); settings.set('notes.only', !mine); };
  const openMenu = (e) => menu(e.currentTarget, pageMenu({ note, api: api.current, mode, setMode, pane, at: e.currentTarget, share: share.openShare, ai, types, openAside: () => setAside(true) }));

  const crumb = html`<button type="button" class="nt-crumb" onClick=${(e) => import('../acts.mjs').then((m) => m.askMove(e.currentTarget, [id]))} disabled=${note.draft} aria-label="位置：${folderPath(homeOf(note))}"><${Icon} n=${homeOf(note) ? 'folder' : 'inbox'} /><span>${folderPath(homeOf(note))}</span></button>`;
  const remarks = useRemarks(note, save);
  // 手機翻每日筆記時多半只是看，不要每翻一天就跳出鍵盤那一列
  const editor = { ...remarks, blocks, readOnly: read, checkable: true, noteId: id, apiRef: api, onLink, label: nameOf(note), autoFocus: !!note.draft && !(note.daily && isTouch.peek()), onChange: (list, info) => save({ blocks: list }, info), onLeave: (way) => way === 'up' && focusTitle() };
  return html`<div class=${cx('nt-page-w', dock && 'has-aside', zen && 'is-zen', read && 'is-read', float && 'is-float', note.wide && 'is-wide')} ref=${box} style=${note.color ? { '--nc': note.color } : undefined}>
    <${Page} class=${cx('nt-page', note.color && 'has-c')} tabs=${!zen && !float && tabs} flush scrollRef=${scroll} headless=${float} back=${!columns && !float && pane.back} title=${head || html`${!zen && columns && html`<${IconBtn} n=${only ? 'panel-left-open' : 'panel-left-close'} label=${only ? '打開清單' : '只看這一則'} class="nt-only" onClick=${toggleList} />`}${crumb}`}
      actions=${zen ? html`<${Btn} size="s" onClick=${() => setMode('edit')}>離開全畫面</${Btn}>` : html`${share.openShare && !note.draft && html`<${IconBtn} n="share-2" label="分享" onClick=${() => share.openShare([id])} />`}<${IconBtn} n="panel-right" label="大綱、連結與資料" on=${beside} onClick=${toggleAside} /><${IconBtn} n="ellipsis" label="更多" onClick=${openMenu} />`}>
      <div class="nt-paper"><${Cover} note=${note} save=${save} locked=${read} />
        <article class="nt-in" onFocusIn=${typed} onFocusOut=${typed}>${!hideTitle && html`<${Title} note=${note} save=${save} readOnly=${read} toBody=${() => api.current?.focus(undefined, 'start')} />`}
          <${MetaLine} note=${note} save=${save} badge=${share.badge?.(note)} />
          ${note.review && html`<${ReviewBar} note=${note} />`}
          ${Strip && html`<${Strip} note=${note} save=${save} api=${api.current} />`}
          ${mode === 'source' ? html`<${Source} note=${note} save=${save} onDone=${() => setMode('edit')} />` : Body ? html`<${RemarkBox} value=${remarks}><${Body} note=${note} readOnly=${read} save=${save} apiRef=${api} narrow=${narrow} /></${RemarkBox}>` : html`<${BlockEditor} key=${id + (note.review ? ':r' : '')} ...${editor} />`}
        </article></div></${Page}>
    ${read && html`<${ReadBar} note=${note} box=${box} onExit=${() => setMode('edit')} />`}
    ${beside && html`<${Aside} note=${note} save=${save} api=${api} dock=${dock} ai=${ai} onClose=${toggleAside} />`}</div>`;
}
// 類型自己的畫面；quiet：只是多一條小工具，沒載入到就不說
function useBody(load, quiet) {
  const [m, set] = useState(null);
  useEffect(() => { set(null); if (!load) return; let on = true; load().then((x) => on && set(() => x.default || x)).catch((e) => { console.error(e); if (on && !quiet) toast('這種筆記的畫面沒有載入成功，先用一般的方式打開。', { tone: 'warn' }); }); return () => { on = false; }; }, [load]);
  return m;
}
