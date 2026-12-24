// 分頁組：把一整個視窗的分頁存成一組，之後一次打開。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane, go, tabs, activeTab, panes, route, parseHash, hashOf } from '../../core/router.mjs';
import { modules, titleOf } from '../../core/registry.mjs';
import { nowISO, fmtAgo } from '../../core/time.mjs';
import { Page, Btn, IconBtn, Icon, Input, Area, Field, Empty, Note, sheet, menu, toast, useMore, copyText, cx, loadCSS } from '../../core/ui.mjs';
import { tabsets, addTabset, addClip, findClip, lookClip } from './data.mjs';
import { urlsIn, hostOf, letterOf, ownHash } from './url.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);

const Letter = ({ url }) => { const l = letterOf(url); return html`<span class=${'cw-ico t-' + l.tone} aria-hidden="true">${l.letter}</span>`; };
/** 芝芝自己開著的頁面：每一個分頁和並排的每一格。瀏覽器裡別的分頁，網頁是看不到的 → [{ url, title }] */
export function ownPages() {
  const at = panes.peek().main, all = [...tabs.peek().map((t) => (t.id === activeTab.peek() ? route.peek().hash : t.hash)), ...Object.keys(panes.peek().side).filter((k) => k !== at).map(hashOf)], base = location.href.replace(/#.*$/, '');
  return [...new Set(all)].map((hash) => ({ hash, r: parseHash(hash) })).filter(({ r }) => r.id && !['clipper', 'chat'].includes(r.id)).map(({ hash, r }) => { const o = r.path.map((p) => store.peek(p)).find(Boolean); return { url: base + hash, title: o ? titleOf(o) : modules.get(r.id)?.name || '芝芝' }; });
}
/** 一次打開。瀏覽器通常只讓一次點擊開一頁，被擋下的回傳出來讓人自己點；芝芝自己的頁面開在芝芝的分頁裡 */
export function openAll(urls) { const blocked = []; for (const x of urls) { const own = ownHash(x.url); if (own) { go(own, { tab: true }); continue; } const w = window.open(x.url, '_blank'); if (!w) { blocked.push(x); continue; } try { w.opener = null; } catch { /* 已經跳到別的網站，拿不到也就沒有關係了 */ } } return blocked; }

export function openTabsForm({ set: old, text = '' } = {}) { return sheet(({ close }) => html`<${Form} old=${old} text=${text} close=${close} />`, { title: old ? '改這一組' : '存一組分頁', size: 'm' }); }
function Form({ old, text: first, close }) {
  const [title, setTitle] = useState(old?.title || ''), [text, set] = useState(old ? old.urls.map((x) => (x.title ? `${x.title}\n${x.url}` : x.url)).join('\n') : first), list = urlsIn(text), mine = old ? [] : ownPages().filter((p) => !list.some((x) => x.url === p.url));
  const save = () => { const data = { title: title.trim(), urls: list }; if (old) { store.update(old.id, { title: data.title || old.title, urls: list }, { label: '改分頁組' }); close(old); } else { const o = addTabset(data); close(o); toast(`存好 ${list.length} 個分頁`, { undo: true, icon: 'layers' }); go('#/clipper/tabs/' + o.id); } };
  return html`<div class="cz-form"><${Field} label="這一組叫什麼"><${Input} value=${title} onInput=${setTitle} placeholder="例如：京都旅行" auto=${!old} /></${Field}><${Field} label="網址" hint=${list.length ? `認得 ${list.length} 個` : '一行一個，標題寫在網址前面或上一行都可以'}><${Area} rows=${6} max=${360} value=${text} onInput=${set} placeholder=${'https://…\nhttps://…'} class="cw-urls" /></${Field}>${!old && html`<div class="cw-own">${mine.length > 0 && html`<${Btn} size="s" icon="plus" onClick=${() => set([text.trimEnd(), ...mine.map((p) => `${p.title}\n${p.url}`)].filter(Boolean).join('\n'))}>加上芝芝裡開著的 ${mine.length} 頁</${Btn}>`}<p>瀏覽器不讓網頁看別的分頁。要一次收整個視窗，用<a class="cz-link" href="#/clipper/ways" onClick=${() => close()}>擴充功能</a>。</p></div>`}<${Btn} kind="primary" block disabled=${!list.length} onClick=${save}>${old ? '儲存' : list.length ? `存好這 ${list.length} 個分頁` : '存好'}</${Btn}></div>`;
}

export function TabsList({ q, add }) {
  const pane = usePane(), all = tabsets(), list = q ? all.filter((t) => q([t.title, ...t.urls.map((u) => u.title + ' ' + u.url)])) : all, [n, mark] = useMore(list.length, 40); useEffect(() => { if (add) { pane.go('#/clipper/tabs', { replace: true }); openTabsForm(); } }, [add]);
  if (!all.length) return html`<${Empty} icon="layers" title="還沒有存過分頁組" text="開了一堆分頁、又捨不得關的時候，把網址貼進來存成一組，下次一次打開。" action=${html`<${Btn} icon="plus" onClick=${() => openTabsForm()}>存一組分頁</${Btn}>`} />`;
  return html`<div class="cw-sets">${list.slice(0, n).map((t) => html`<button type="button" key=${t.id} class="cw-set" onClick=${() => pane.go('#/clipper/tabs/' + t.id)}><span class="cw-set-i">${t.urls.slice(0, 4).map((u, i) => html`<${Letter} key=${i} url=${u.url} />`)}</span><b>${t.title}</b><small>${t.urls.length} 個分頁・${fmtAgo(t.openedAt || t.createdAt)}${t.openedAt ? '打開過' : ''}</small></button>`)}${mark}</div>`;
}

export function TabsPage({ id, back }) {
  const t = lookClip(id), [stuck, setStuck] = useState([]);
  if (!t || t.deletedAt) return html`<${Page} title="分頁組" back=${back}><${Empty} icon="layers" title="這一組已經不在了" /></${Page}>`;
  const all = () => { const left = openAll(t.urls); store.update(id, { openedAt: nowISO() }, { undo: false, keepTime: true }); setStuck(left.map((x) => x.url)); if (!left.length) toast(`打開了 ${t.urls.length} 個分頁`, { icon: 'layers' }); };
  const put = (urls, label) => store.update(id, { urls }, { label }), later = () => { const fresh = t.urls.filter((u) => !findClip(u.url)); if (!fresh.length) { toast('都已經在剪藏裡了', { icon: 'check' }); return; } store.tx('放進稍後讀', () => fresh.forEach((u) => addClip({ url: u.url, title: u.title, via: 'link' }))); toast(`${fresh.length} 頁放進稍後讀`, { undo: true, icon: 'book-open' }); };
  const row = (e, u, i) => menu(e, [!ownHash(u.url) && { label: '在芝芝裡打開', icon: 'globe', run: async () => (await import('./browse.mjs')).browse(u.url) }, { label: '複製網址', icon: 'copy', run: () => { copyText(u.url); toast('複製好了', { icon: 'check' }); } }, { label: '放進稍後讀', icon: 'book-open', run: () => { if (!findClip(u.url)) addClip({ url: u.url, title: u.title, via: 'link' }); toast('放好了', { undo: true, icon: 'book-open' }); } }, i > 0 && { label: '往上移', icon: 'arrow-up', run: () => put(t.urls.map((x, k) => (k === i - 1 ? t.urls[i] : k === i ? t.urls[i - 1] : x)), '調整順序') }, { label: '從這一組拿掉', icon: 'x', danger: true, run: () => { put(t.urls.filter((_, k) => k !== i), '拿掉一個分頁'); toast('拿掉了', { undo: true }); } }]);
  return html`<${Page} title=${t.title} back=${back} note=${`${t.urls.length} 個分頁`} actions=${html`<${Btn} kind="primary" size="s" icon="arrow-up-right" disabled=${!t.urls.length} onClick=${all}>全部打開</${Btn}>`} more=${[{ label: '改名稱與網址', icon: 'pencil', run: () => openTabsForm({ set: t }) }, { label: '全部放進稍後讀', icon: 'book-open', run: later }, { label: '全部存成書籤', icon: 'bookmark', run: async () => { const { addMany } = await import('../bookmarks/data.mjs'), n = addMany(t.urls.map((u) => ({ ...u, folder: t.title }))); toast(n ? `${n} 個存成書籤` : '都已經在書籤裡了', { undo: !!n, icon: 'bookmark' }); } }, { label: '複製全部網址', icon: 'copy', run: () => { copyText(t.urls.map((u) => (u.title ? `${u.title}\n${u.url}` : u.url)).join('\n')); toast('複製好了', { icon: 'check' }); } }, '-', { label: '刪除這一組', icon: 'trash', danger: true, run: () => { store.remove(id, { label: '刪除分頁組' }); toast('已移到垃圾桶', { undo: true, icon: 'trash' }); go('#/clipper/tabs', { replace: true }); } }]}>
    ${stuck.length > 0 && html`<${Note} tone="warn">瀏覽器擋下了 ${stuck.length} 頁。到網址列允許芝芝開啟彈出視窗，或直接點下面標了「還沒開」的。</${Note}>`}
    <div class="cw-tabs">${t.urls.map((u, i) => html`<div key=${u.url + i} class="cw-tab"><a href=${ownHash(u.url) || u.url} target=${ownHash(u.url) ? undefined : '_blank'} rel="noopener noreferrer" onClick=${() => setStuck((l) => l.filter((x) => x !== u.url))}><${Letter} url=${u.url} /><span><b>${u.title || hostOf(u.url)}</b><small>${ownHash(u.url) ? '芝芝' : hostOf(u.url)}</small></span>${stuck.includes(u.url) && html`<em>還沒開</em>`}</a><${IconBtn} n="dots-three" label=${`「${u.title || hostOf(u.url)}」的更多`} onClick=${(e) => row(e, u, i)} /></div>`)}</div>
  </${Page}>`;
}
