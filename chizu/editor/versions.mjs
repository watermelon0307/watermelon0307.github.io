// 之前的版本：左邊照時間排，右邊看那一版長什麼樣子、和現在差在哪裡；可以換回去、另存一份、替重要的一版取名字。
import { html, useState, useEffect, useMemo } from '../core/lib.mjs';
import { store } from '../core/store.mjs';
import { versionsOf, restoreVersion, dropVersion, nameVersion, snapshot } from '../core/versions.mjs';
import { titleOf, routeOf } from '../core/registry.mjs';
import { fmtRelDay, fmtAgo, hm, ymd, toDate } from '../core/time.mjs';
import { usePane } from '../core/router.mjs';
import { cx, isPhone, copyText } from '../core/ui/hooks.mjs';
import { Icon, Btn, IconBtn, Empty, Spinner } from '../core/ui/base.mjs';
import { Seg } from '../core/ui/form.mjs';
import { sheet, menu, prompt, toast } from '../core/ui/overlay.mjs';
import { diffBlocks, summarizeDiff } from '../text/diff.mjs';
import { blocksToText, cloneBlocks } from '../fmt/blocks.mjs';
import { blocksToMd } from '../fmt/md.mjs';
import { typeOf } from './types.mjs';
import { BlockView } from './view.mjs';
import { Words } from './review.mjs';

const count = (v) => { const t = blocksToText(v.blocks || []).replace(/\s/g, ''); return [...t].length; }, when = (at) => { const d = toDate(at); return { day: fmtRelDay(ymd(d)), time: hm(d) }; };
// 那一版 → 現在：少了什麼、多了什麼。用紅綠標，看得出換回去會怎樣
function Changes({ from, to }) {
  const list = useMemo(() => diffBlocks(from, to), [from, to]), rows = []; let same = 0; const rest = (k) => { if (same) rows.push(html`<li class="ed-rv-s" key=${'s' + k}>${same} 段一樣</li>`); same = 0; };
  list.forEach((x, i) => { if (x.op === 'same' || x.op === 'move') { same++; return; } rest(i); rows.push(html`<li key=${i} class=${'ed-rv-i is-' + x.op}><div><small>${x.op === 'add' ? '後來加的' : x.op === 'del' ? '後來刪掉的' : x.a.type !== x.b.type ? `${typeOf(x.a).name} → ${typeOf(x.b).name}` : '後來改的'}</small>${x.words ? html`<${Words} list=${x.words} />` : html`<${BlockView} blocks=${[{ ...(x.op === 'del' ? x.a : x.b), indent: 0 }]} compact />`}</div></li>`); }); rest('z');
  return html`<div class="ed-rv ed-vs-diff"><p class="ed-vs-sum">${summarizeDiff(list).text || '內容和現在一樣'}</p><ul>${rows}</ul></div>`;
}
function One({ v, now, back, restore, more }) {
  const [mode, set] = useState('diff'), w = when(v.at), same = blocksToText(v.data.blocks || []) === blocksToText(now.blocks || []) && v.data.title === now.title;
  return html`<section class="ed-vs-one"><header>${back && html`<${IconBtn} n="caret-left" label="回到版本清單" onClick=${back} />`}<div><b>${v.label || `${w.day} ${w.time}`}</b><small>${v.label ? `${w.day} ${w.time}` : v.reason}</small></div><span class="sp" /><${Seg} size="s" label="怎麼看" value=${mode} onChange=${set} options=${[{ v: 'diff', label: '差在哪裡' }, { v: 'full', label: '整篇' }]} /></header>
    <div class="ed-vs-b cz-scroll">${mode === 'diff' ? html`${v.data.title !== now.title && html`<p class="ed-vs-t">標題原本是「${v.data.title || '沒有標題'}」</p>`}<${Changes} from=${v.data.blocks || []} to=${now.blocks || []} />` : html`<h2>${v.data.title || '沒有標題'}</h2><${BlockView} blocks=${v.data.blocks || []} empty="這一版是空的" />`}</div>
    <footer><${IconBtn} n="dots-three" label="這一版的更多動作" onClick=${more} /><span class="sp" /><${Btn} kind="primary" icon="undo-2" disabled=${same || now.locked} onClick=${restore}>${same ? '和現在一樣' : '換回這一版'}</${Btn}></footer></section>`;
}
function Versions({ id, close }) {
  const now = store.get(id), pane = usePane(), phone = isPhone.value, [list, set] = useState(null), [at, setAt] = useState(null), load = () => versionsOf(id).then((l) => { set(l); if (!phone) setAt((k) => (l.some((v) => v.key === k) ? k : l[0]?.key)); }); useEffect(() => { load(); }, [id]);
  if (!list) return html`<div class="ed-vs is-wait"><${Spinner} /></div>`; if (!now) return null; const v = list.find((x) => x.key === at), by = []; for (const x of list) { const d = when(x.at).day, g = by[by.length - 1]; if (g?.d === d) g.l.push(x); else by.push({ d, l: [x] }); }
  const restore = async () => { await restoreVersion(id, v.key); toast('換回去了，剛才的也留了一份', { undo: true }); close(); }, name = async () => { const t = await prompt({ title: '替這一版取名字', text: '取了名字的版本會一直留著。', value: v.label, placeholder: '例如：交出去的那一版' }); if (t == null) return; await nameVersion(id, v.key, t.trim()); load(); };
  const more = (e) => menu(e.currentTarget, [{ label: v.label ? '改名字' : '取個名字留著', icon: 'bookmark', run: name }, { label: '另存成新的一篇', icon: 'copy-plus', run: () => { const { id: _i, version: _v, createdAt: _c, updatedAt: _u, kind, ...d } = v.data, n = store.create(kind, { ...d, title: `${titleOf(v.data)}（${when(v.at).day}的版本）`, pinned: false, ...(d.blocks ? { blocks: cloneBlocks(d.blocks) } : {}) }); close(); pane.go(routeOf(n)); toast('另存成新的一篇', { undo: true }); } }, { label: '複製這一版的文字', icon: 'copy', run: async () => { if (await copyText(blocksToMd(v.data, { frontmatter: false, title: false }))) toast('已複製', { icon: 'check' }); } }, '-', { label: '刪掉這一版', icon: 'trash', danger: true, run: async () => { await dropVersion(v.key); setAt(null); load(); } }]);
  if (!list.length) return html`<div class="ed-vs"><${Empty} icon="history" title="還沒有之前的版本" text="開始修改之後，每隔十分鐘會自動留一份。" action=${html`<${Btn} icon="bookmark" onClick=${async () => { await snapshot(id, '手動', { force: true }); load(); }}>現在留一份</${Btn}>`} /></div>`;
  return html`<div class=${cx('ed-vs', phone && 'is-one')}>${(!phone || !v) && html`<nav class="ed-vs-l cz-scroll" aria-label="版本">${by.map((g) => html`<h4 key=${g.d}>${g.d}</h4>${g.l.map((x) => { const i = list.indexOf(x), n = count(x.data), p = list[i + 1] ? n - count(list[i + 1].data) : 0; return html`<button type="button" key=${x.key} class=${cx(x.key === at && 'is-on')} aria-current=${x.key === at} onClick=${() => setAt(x.key)}><b>${x.label ? html`<${Icon} n="bookmark" />${x.label}` : when(x.at).time}</b><small>${x.label ? when(x.at).time + '・' : ''}${n} 字${p ? html` <i class=${p > 0 ? 'is-up' : 'is-down'}>${p > 0 ? '+' : '−'}${Math.abs(p)}</i>` : ''}</small></button>`; })}`)}</nav>`}
    ${v && html`<${One} key=${v.key} v=${v} now=${now} back=${phone ? () => setAt(null) : null} restore=${restore} more=${more} />`}</div>`;
}
export const openVersions = (id) => sheet(({ close }) => html`<${Versions} id=${id} close=${close} />`, { title: '之前的版本', size: 'l', cls: 'is-vs', sub: `${titleOf(store.peek(id))}・${fmtAgo(store.peek(id)?.updatedAt)}改過` }).done;
