// 剪貼簿：複製過的東西一張一張排好，點一下就再複製一次。另一頁是常用片語。
import { html, useState, useEffect, useRef, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane, go } from '../../core/router.mjs';
import { runTool, tools, routeOf } from '../../core/registry.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Page, Btn, IconBtn, Icon, Seg, Search, Chip, Empty, menu, toast, lightbox, usePress, useMore, useHotkey, inField, isTouch, cx } from '../../core/ui.mjs';
import { fmtAgo, fmtRelDay, dateOf } from '../../core/time.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { clips, phrases, filter, copyClip, setPin, drop, take, takeNow } from './data.mjs';
import { TYPES, typeInfo, linkOf } from './sense.mjs';
import { Face, Mark, lineOf } from './slip.mjs';
import { openBench } from './bench.mjs';
import { openPhrase } from './phrase-edit.mjs';
import { Phrases } from './phrase-view.mjs';
import { open as openPanel, panelKey } from './catch.mjs';

const TABS = [{ v: 'history', label: '複製過的' }, { v: 'phrases', label: '常用片語' }];
const webOpen = (url) => window.open(url, '_blank', 'noopener');

// ── 一張可以做的事 ──
/** 這種東西最可能想做的一件事：連結打開、電話撥出去、地址看地圖 */
function mainUse(c) {
  const t = c.text.trim();
  if (c.type === 'link') return { label: '打開連結', icon: 'arrow-square-out', run: () => webOpen(linkOf(t)) };
  if (c.type === 'email') return { label: '寫信給他', icon: 'mail', run: () => webOpen('mailto:' + t.replace(/^mailto:/i, '')) };
  if (c.type === 'phone') return { label: '撥這個電話', icon: 'phone', run: () => webOpen('tel:' + t.replace(/(?:#|分機|轉).*$/, '').replace(/[^\d+]/g, '')) };
  if (c.type === 'address') return { label: '在地圖上看', icon: 'map-pin', run: () => webOpen('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(t)) };
  if (c.type === 'image') return { label: '放大看', icon: 'maximize-2', run: () => lightbox([{ blobId: c.blobId, caption: '' }]) };
  return null;
}
async function toNote(c) {
  const [{ createNote }, { newBlock }] = await Promise.all([import('../notes/data.mjs'), import('../../fmt/blocks.mjs')]);
  const n = await createNote({ ...(c.blobId ? { title: '剪貼的圖片', blocks: [newBlock('image', { blobId: c.blobId })] } : c.html ? { html: c.html } : { markdown: c.text }), source: 'clipboard' });
  toast('做成筆記了', { icon: 'check', undo: true }); go(routeOf(store.peek(n.id)));
}
async function toInbox(c) {
  const files = c.blobId ? [{ id: c.blobId, name: '剪貼簿的圖片.png', mime: 'image/png' }] : [];
  const r = await runTool('add_inbox', { text: c.text, files, from: 'clip' }, { source: 'user' }); toast('放進收件箱了', { icon: 'check', undo: r.undoId, action: { label: '去看看', run: () => go('#/inbox') } });
}
async function toFiles(c) {
  const [{ blobs }, { addAndTell }] = await Promise.all([import('../../core/blobs.mjs'), import('../files/acts.mjs')]), r = await blobs.get(c.blobId);
  if (r) await addAndTell([new File([r.blob], `剪貼的圖片 ${dateOf(c.createdAt)}.png`, { type: r.blob.type })]);
}
const safely = (fn) => () => Promise.resolve().then(fn).catch((e) => toast(/[\u4e00-\u9fff]/.test(e.message) ? e.message : '沒有成功，再試一次', { tone: 'bad' }));
function clipMenu(at, c, act) {
  const words = !c.blobId;
  return menu(at, [
    { label: '複製', icon: 'copy', run: () => act.copy(c) }, c.html && { label: '只複製文字', icon: 'remove-formatting', run: () => copyClip(c, { plain: true }) }, words && { label: '改一下再複製', icon: 'pencil-simple', run: () => openBench([c.text]) }, mainUse(c), '-',
    { label: c.pinned ? '不釘了' : '釘住，不會過期', icon: c.pinned ? 'pin-off' : 'pin', run: () => setPin(c.id, !c.pinned) }, words && { label: '存成片語', icon: 'message-square-plus', run: () => openPhrase({ text: c.text }) },
    { label: '做成筆記', icon: 'file-pen-line', run: safely(() => toNote(c)) }, tools.has('add_inbox') && { label: '放進收件箱', icon: 'tray', run: safely(() => toInbox(c)) }, c.blobId && { label: '放進檔案櫃', icon: 'folder-plus', run: safely(() => toFiles(c)) },
    words && { label: '認錯了，這是…', icon: typeInfo(c.type).icon, sub: TYPES.filter((t) => t.id !== 'image').map((t) => ({ label: t.name, icon: t.icon, checked: t.id === c.type, run: () => store.update(c.id, { type: t.id }, { label: '改種類' }) })) }, '-',
    { label: '選取多個', icon: 'check-square', run: () => act.pick(c.id) }, { label: '刪除', icon: 'trash', danger: true, run: () => drop(c.id) }
  ].filter(Boolean), { title: lineOf(c) });
}

// ── 一張 ──
function Slip({ c, row, no, picking, done, act }) {
  const press = usePress((e) => (picking ? act.pick(c.id) : clipMenu(e, c, act)), () => (picking ? act.pick(c.id) : act.copy(c))), t = typeInfo(c.type);
  const meta = done ? html`<${Icon} n="check" /><span>複製好了</span>` : html`${!row && html`<${Icon} n=${t.icon} />`}<span>${[fmtAgo(c.usedAt), c.from].filter(Boolean).join('・')}</span>`;
  const drag = !isTouch.value && !c.blobId ? { draggable: true, onDragStart: (e) => { e.dataTransfer.setData('text/plain', c.text); e.dataTransfer.effectAllowed = 'copy'; } } : {};
  return html`<div class=${cx('cb-s', row && 'is-row', 'is-' + c.type, no > 0 && 'is-sel', done && 'is-done')}><button type="button" class="cb-sb" data-c=${c.id} aria-label=${`${picking ? '選' : '複製'} ${lineOf(c)}`} aria-pressed=${picking ? no > 0 : undefined} ...${press} ...${drag}>${row ? html`<${Mark} c=${c} /><span class="cb-l-t">${lineOf(c)}</span>` : html`<${Face} c=${c} />`}<span class="cb-m">${meta}</span></button>
    ${picking ? html`<i class="cb-no" aria-hidden="true">${no || ''}</i>` : html`<span class="cb-a">${(!row || c.pinned) && html`<${IconBtn} n="pin" size="s" on=${c.pinned} label=${c.pinned ? '不釘了' : '釘住'} onClick=${() => setPin(c.id, !c.pinned)} />`}<${IconBtn} n="dots-three" size="s" label="更多" onClick=${(e) => clipMenu(e.currentTarget, c, act)} /></span>`}</div>`;
}
/** 釘住的在最前面，其他照哪一天分開 */
function groupsOf(list) {
  const pins = list.filter((c) => c.pinned), out = pins.length ? [{ name: '釘住的', list: pins }] : [];
  for (const c of list) { if (c.pinned) continue; const name = fmtRelDay(dateOf(c.usedAt)), last = out.at(-1); if (last?.name === name) last.list.push(c); else out.push({ name, list: [c] }); }
  return out;
}
const SEL = ({ sel, setSel, all }) => {
  const list = sel.map((id) => all.find((c) => c.id === id)).filter(Boolean), texts = list.filter((c) => !c.blobId).map((c) => c.text), ids = list.map((c) => c.id), pinned = list.length > 0 && list.every((c) => c.pinned);
  return html`<div class="cb-sel" role="toolbar" aria-label="選取的剪貼"><${IconBtn} n="x" label="不選了" onClick=${() => setSel(null)} /><span>${list.length ? `選了 ${list.length} 筆` : '照順序點要的'}</span><${IconBtn} n=${pinned ? 'pin-off' : 'pin'} label=${pinned ? '不釘了' : '釘住'} disabled=${!ids.length} onClick=${() => { setPin(ids, !pinned); setSel(null); }} /><${IconBtn} n="trash" label="刪除" disabled=${!ids.length} onClick=${() => { drop(ids); setSel(null); }} /><${Btn} kind="primary" disabled=${!texts.length} onClick=${async () => { if (await openBench(texts) === undefined) setSel(null); }}>${texts.length > 1 ? '合併' : '改一下'}</${Btn}></div>`;
};

function History({ pane, seg }) {
  const [q, setQ] = useState(''), [type, setType] = useState(''), [sel, setSel] = useState(null), [done, setDone] = useState(''), root = useRef(), row = pane.size === 'narrow';
  const all = clips(), list = filter(all, { q, type }), [max, mark] = useMore(list.length, 120), groups = groupsOf(list.slice(0, max)), kinds = useMemo(() => TYPES.filter((t) => all.some((c) => c.type === t.id)), [all.length, all[0]?.id]);
  const act = { copy: async (c) => { if (await copyClip(c, { quiet: true })) { setDone(c.id); setTimeout(() => setDone((d) => (d === c.id ? '' : d)), 1500); } }, pick: (id) => setSel((s) => (s || []).includes(id) ? s.filter((x) => x !== id) : [...(s || []), id]) };
  // 直接按貼上也會留下來，不用瀏覽器給讀取的權限
  useEffect(() => { const f = (e) => { if (inField(e.target) || document.querySelector('.cz-sheet, .cz-pop')) return; const d = e.clipboardData, image = [...(d?.files || [])].find((x) => x.type.startsWith('image/')), text = d?.getData('text/plain') || ''; if (!image && !text) return; e.preventDefault(); take({ text, html: d.getData('text/html'), image }, '貼進來'); }; addEventListener('paste', f); return () => removeEventListener('paste', f); }, []);
  useHotkey('esc', () => sel && setSel(null));
  const keys = (e) => {
    const at = e.target.closest?.('[data-c]'); if (!at) return; const l = [...root.current.querySelectorAll('[data-c]')], i = l.indexOf(at), step = row ? 1 : Math.max(1, l.findIndex((x, k) => k > 0 && x.getBoundingClientRect().top > l[0].getBoundingClientRect().top + 4)), d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: step, ArrowUp: -step }[e.key];
    if (d) { e.preventDefault(); l[Math.max(0, Math.min(l.length - 1, i + d))].focus(); } else if (e.key === 'Delete') { e.preventDefault(); (l[i + 1] || l[i - 1])?.focus(); drop(at.dataset.c); }
  };
  const more = () => [all.length > 1 && { label: '選幾段來合併', icon: 'check-square', run: () => setSel([]) }, { label: '新的片語', icon: 'message-square-plus', run: () => openPhrase() }, !isTouch.value && { label: '打字時叫出來', icon: 'clipboard-list', keys: panelKey() || undefined, run: openPanel }, '-', { label: '留多久、留幾筆', icon: 'sliders-horizontal', run: () => pane.go('#/settings/clipboard') }].filter(Boolean);
  const blank = html`<${Empty} art=${html`<${Chizu} state="idle" size=${112} />`} title="還沒有複製過東西" text="在芝芝裡複製的會自己留在這裡。別的 App 複製的，回到這裡按「貼進來」；瀏覽器不讓網頁自己去看。" action=${html`<${Btn} icon="clipboard-paste" onClick=${() => takeNow('貼進來')}>貼進來</${Btn}>`} />`;
  return html`<${Page} class="cb" wide=${!row} title="剪貼簿" note=${all.length ? `${all.length} 筆` : ''} more=${more} actions=${all.length > 0 && html`<${Btn} kind="primary" icon="clipboard-paste" onClick=${() => takeNow('貼進來')}>貼進來</${Btn}>`} foot=${sel ? html`<${SEL} sel=${sel} setSel=${setSel} all=${all} />` : null}
      tabs=${html`${seg}${all.length > 0 && html`<${Search} value=${q} onInput=${setQ} placeholder="找複製過的" />`}`}><div ref=${root} onKeyDown=${keys}>
      ${kinds.length > 1 && html`<div class="cb-k" role="group" aria-label="種類"><${Chip} on=${!type} onClick=${() => setType('')}>全部</${Chip}>${kinds.map((t) => html`<${Chip} key=${t.id} icon=${t.icon} on=${type === t.id} onClick=${() => setType(type === t.id ? '' : t.id)}>${t.name}</${Chip}>`)}</div>`}
      ${!all.length ? blank : !list.length ? html`<${Empty} icon="magnifying-glass" title="沒有找到" action=${html`<${Btn} onClick=${() => { setQ(''); setType(''); }}>清掉條件</${Btn}>`} />` : groups.map((g) => html`<section key=${g.name} class="cb-g"><h2>${g.name}</h2><div class=${row ? 'cb-rows' : 'cb-grid'}>${g.list.map((c) => html`<${Slip} key=${c.id} c=${c} row=${row} no=${sel ? sel.indexOf(c.id) + 1 : 0} picking=${!!sel} done=${done === c.id} act=${act} />`)}</div></section>`)}${mark}</div></${Page}>`;
}
export default function Clipboard({ path = [] }) {
  const pane = usePane(), tab = path[0] === 'phrases' ? 'phrases' : 'history'; usePlace({ title: tab === 'phrases' ? '常用片語' : '剪貼簿' });
  const seg = html`<${Seg} label="看哪一種" value=${tab} options=${TABS} onChange=${(v) => pane.go(v === 'phrases' ? '#/clipboard/phrases' : '#/clipboard', { replace: true })} />`;
  return tab === 'phrases' ? html`<${Phrases} pane=${pane} seg=${seg} />` : html`<${History} pane=${pane} seg=${seg} />`;
}
