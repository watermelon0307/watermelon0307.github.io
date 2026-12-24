// 閱讀清單：貼網址、還沒讀的在最前面。另外兩頁是全部的畫線和分頁組。
import { html, useState, useMemo, useRef, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { has, foldReady } from '../../core/find.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { Page, Btn, IconBtn, Icon, Seg, Search, Chip, Empty, Img, Note, Progress, menu, toast, confirm, useMore, usePress, useFileDrop, cx } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { clips, allMarks, minutesOf, hasText, setState, STATE } from './data.mjs';
import { TakeBar, takeDrop, openPaste } from './add.mjs';
import { TabsList, openTabsForm } from './tabs.mjs';
import { letterOf } from './url.mjs';
import { isBroken } from './check.mjs';

const left = (c) => { const n = minutesOf(c); return !n ? '只有網址' : c.state === 'read' ? '讀過了' : c.progress > 0.03 ? `還有 ${Math.max(1, Math.round(n * (1 - c.progress)))} 分鐘` : `${n} 分鐘`; };
export const rowMenu = (c) => [{ label: c.state === 'read' ? '放回還沒讀' : '標成讀過了', icon: 'check-circle', run: () => { setState(c.id, c.state === 'read' ? 'new' : 'read'); toast(c.state === 'read' ? '放回還沒讀' : '讀過了', { undo: true, icon: 'check-circle' }); } }, c.url && { label: '打開原文', icon: 'arrow-up-right', run: () => window.open(c.url, '_blank', 'noopener') }, c.url && { label: '在芝芝裡看原文', icon: 'globe', run: async () => (await import('./browse.mjs')).browse(c.url) }, { label: '改標題、標籤…', icon: 'pencil', run: async () => (await import('./more.mjs')).editInfo(c) }, '-', { label: '刪除', icon: 'trash', danger: true, run: () => { store.remove(c.id, { label: '刪除剪藏' }); toast('已移到垃圾桶', { undo: true, icon: 'trash' }); } }];

function Cover({ clip }) { const [bad, set] = useState(false), l = letterOf(clip.url || clip.title, clip.site), mine = clip.cover || clip.blocks?.find((b) => b.type === 'image')?.blobId; return mine && !bad ? html`<span class="cw-cv"><${Img} id=${mine} onError=${() => set(true)} referrerpolicy="no-referrer" /></span>` : html`<span class=${'cw-cv is-l t-' + l.tone} aria-hidden="true">${l.letter}</span>`; }
function Item({ clip: c, on, to }) {
  const press = usePress((e) => menu(e, rowMenu(c), { title: c.title }), () => to(c)), marks = c.marks?.length || 0;
  return html`<div class=${cx('cw-it', on && 'is-on', c.state === 'read' && 'is-read')} ...${press}><button type="button" class="cw-it-m" aria-current=${on ? 'true' : undefined}><span class="cw-it-t"><small>${c.site || '貼上的內容'}</small><b>${c.title}</b><small class="cw-it-s">${left(c)}${marks > 0 && html`<i>・</i><${Icon} n="highlighter" size=${13} />${marks}`}${isBroken(c.check) && html`<i>・</i><${Icon} n="unlink" size=${13} />原文不見了`}</small>${c.state !== 'read' && c.progress > 0.03 && html`<${Progress} value=${c.progress} label="讀到哪裡" />`}</span><${Cover} clip=${c} /></button><${IconBtn} n="dots-three" label=${`「${c.title}」的更多`} size="s" onClick=${(e) => { e.stopPropagation(); menu(e, rowMenu(c)); }} /></div>`;
}

function Marks({ q }) {
  const pane = usePane(), all = allMarks(), list = q ? all.filter((m) => q([m.text, m.note, m.clip.title])) : all, [n, mark] = useMore(list.length, 60);
  if (!all.length) return html`<${Empty} icon="highlighter" title="還沒有畫線" text="讀剪藏的時候選一段字，挑個顏色就畫好了。全部的畫線會集中在這裡。" />`;
  return html`<div class="cw-quotes">${list.slice(0, n).map((m) => html`<a key=${m.clip.id + m.id} href=${`#/clipper/${m.clip.id}?mark=${m.id}`} class=${'cw-quote t-' + m.color}><blockquote data-no-hans="">${m.text}</blockquote>${m.note && html`<p>${m.note}</p>`}<small>${m.clip.title}</small></a>`)}${mark}</div>${!list.length && html`<${Empty} small icon="magnifying-glass" title="沒有符合的畫線" />`}`;
}

const FILTERS = [['', '還沒讀'], ['read', '讀過了'], ['all', '全部']];
export function ClipList({ tab, query = {}, now }) {
  const pane = usePane(), [q, setQ] = useState(''), [find, setFind] = useState(false), drop = useRef(), fold = foldReady(), show = settings.get('clipper.show', ''), tag = query.tag || '', all = clips();
  const match = useMemo(() => (q.trim() ? (t) => has(t, q) : null), [q, fold]);
  const list = useMemo(() => all.filter((c) => (match ? true : tag ? c.tags?.includes(tag) : show === 'all' || (show === 'read') === (c.state === 'read')) && (!match || match([c.title, c.site, c.byline, c.excerpt, ...(c.tags || []), ...(c.blocks || []).map((b) => (typeof b.content === 'string' ? b.content : ''))]))), [all, match, show, tag]), [n, mark] = useMore(list.length, 40);
  useFileDrop(drop, takeDrop); const [wait, setWait] = useState(0);
  const pull = async (first) => { try { const { takeQueue } = await import('./queue.mjs'), got = await takeQueue(); setWait(0); if (got) toast(`收進 ${got} 筆`, { undo: true, icon: 'scissors' }); else if (!first) toast('都收過了', { icon: 'check' }); } catch (e) { toast(e.message, { tone: 'warn' }); } };
  useEffect(() => { (async () => { const m = await import('./ext.mjs'); if (query.pull && query.ext) { m.rememberExt(query.ext); await pull(true); pane.go(query.pull === 'tabs' ? '#/clipper/tabs' : '#/clipper', { replace: true }); } else setWait(await m.waitingCount()); })(); }, [query.pull, query.ext]);
  const to = (c) => pane.go('#/clipper/' + c.id), narrow = pane.size === 'narrow', reading = list.filter((c) => c.state === 'reading' && !match && !show && !tag), rest = reading.length ? list.filter((c) => !reading.includes(c)) : list;
  const more = () => [{ label: '貼上一整頁的內容', icon: 'clipboard-paste', run: () => openPaste() }, { label: '存一組分頁', icon: 'layers', run: () => openTabsForm() }, { label: '開網頁', icon: 'globe', run: () => pane.go('#/clipper/open') }, { label: '在瀏覽器裡一按就剪', icon: 'puzzle', run: () => pane.go('#/clipper/ways') }, '-', ...(tab ? [] : FILTERS.map(([v, l]) => ({ label: l, checked: show === v, run: () => settings.set('clipper.show', v) }))), !tab && '-', all.length > 0 && { label: '檢查哪些原文不見了', icon: 'link', run: () => checkAll(all) }];
  const pick = (v) => pane.go('#/clipper' + (v ? '/' + v : ''));
  return html`<${Page} title="剪藏" class="cw-list" wide=${tab === 'marks'} actions=${html`<${IconBtn} n="magnifying-glass" label="搜尋" on=${find || undefined} onClick=${() => { setFind(!find); setQ(''); }} />`} more=${more} tabs=${html`<${Seg} block label="剪藏的分頁" value=${tab} onChange=${pick} options=${[{ v: '', label: '文章' }, { v: 'marks', label: '畫線' }, { v: 'tabs', label: '分頁組' }]} />`}>
    <div ref=${drop} class="cw-lp">${wait > 0 && html`<${Note} icon="scissors" action=${html`<${Btn} size="s" onClick=${() => pull()}>收進來</${Btn}>`}>擴充功能裡有 ${wait} 筆等著收進來。</${Note}>`}${find && html`<div class="cw-find"><${Search} value=${q} onInput=${setQ} auto placeholder=${tab === 'marks' ? '找畫線' : tab === 'tabs' ? '找分頁組' : '找標題、內容、標籤'} /></div>`}
    ${tab === 'marks' ? html`<${Marks} q=${match} />` : tab === 'tabs' ? html`<${TabsList} q=${match} add=${query.add} />` : html`${!find && html`<${TakeBar} auto=${!!query.add} />`}
      ${tag && html`<div class="cw-tagbar"><${Chip} icon="hash" on onRemove=${() => pane.go('#/clipper')}>${tag}</${Chip}></div>`}
      ${!all.length ? html`<${Empty} art=${html`<${Chizu} state="read" size=${120} label="" />`} title="看到想留的文章，貼到上面" text="芝芝會留下標題、內文和圖，拿掉選單跟廣告。" action=${narrow && html`<${Btn} icon="puzzle" onClick=${() => pane.go('#/clipper/ways')}>更快的剪法</${Btn}>`} />`
        : !list.length ? html`<${Empty} small icon=${match ? 'magnifying-glass' : 'check-circle'} title=${match ? '找不到' : show === 'read' ? '還沒有讀完的' : '都讀完了'} action=${!match && html`<${Btn} size="s" onClick=${() => settings.set('clipper.show', 'all')}>看全部</${Btn}>`} />`
          : html`${reading.length > 0 && html`<h2 class="cw-lh">讀到一半</h2>${reading.map((c) => html`<${Item} key=${c.id} clip=${c} on=${now === c.id} to=${to} />`)}<h2 class="cw-lh">還沒讀</h2>`}${rest.slice(0, n).map((c) => html`<${Item} key=${c.id} clip=${c} on=${now === c.id} to=${to} />`)}${mark}`}`}</div>
  </${Page}>`;
}
async function checkAll(all) {
  const list = all.filter((c) => c.url), { checkMany } = await import('./check.mjs'), { relayUrl } = await import('../../connect/index.mjs'); if (!list.length) { toast('沒有網址可以檢查'); return; }
  if (!(await confirm({ title: `檢查 ${list.length} 個網址？`, text: relayUrl() ? '會經過你自己的轉接，一個一個看還在不在。' : '沒有設定自己的轉接，只看得出網站還在不在，看不出那一頁有沒有被拿掉。', ok: '開始檢查' }))) return;
  toast('開始檢查，好了會告訴你', { icon: 'link' }); let bad = 0; try { await checkMany(list, { onEach: (id, r) => { store.update(id, { check: r }, { undo: false, keepTime: true }); if (isBroken(r)) bad++; } }); toast(bad ? `有 ${bad} 個原文不見了，清單上標起來了` : '都還在', { icon: bad ? 'unlink' : 'check-circle', ms: 5000 }); } catch (e) { toast(e.message, { tone: 'warn' }); }
}
