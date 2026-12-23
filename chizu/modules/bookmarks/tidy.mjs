// 整理：同一頁收了兩次的合在一起；打不開的找備份、換網址或刪掉。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { Page, Btn, IconBtn, Icon, Empty, Progress, menu, toast, prompt } from '../../core/ui.mjs';
import { STATES, isBroken, checkMany } from '../clipper/check.mjs';
import { cleanUrl, hostOf, archiveLinks, searchLinks } from '../clipper/url.mjs';
import { bookmarks, duplicates, mergeSame } from './data.mjs';

export function Tidy() {
  const pane = usePane(), all = bookmarks(), same = duplicates(all), [run, setRun] = useState(null), stop = useRef(null), [relay, setRelay] = useState(null), last = all.reduce((a, b) => (b.check?.at > a ? b.check.at : a), ''), bad = all.filter((b) => isBroken(b.check)), odd = all.filter((b) => b.check && ['moved', 'error'].includes(b.check.state));
  useEffect(() => { import('../../connect/index.mjs').then((m) => setRelay(!!m.relayUrl())); return () => stop.current?.abort(); }, []);
  const check = async () => { const c = stop.current = new AbortController(); setRun({ n: 0 }); let n = 0; try { await checkMany(all, { signal: c.signal, onEach: (id, r) => { store.update(id, { check: r }, { undo: false, keepTime: true }); setRun({ n: ++n }); } }); toast('檢查好了', { icon: 'check-circle' }); } catch (e) { if (e.name !== 'AbortError') toast(e.message, { tone: 'warn' }); } setRun(null); };
  const merge = (g) => { const n = mergeSame(g); toast(`合併好了，收掉 ${n} 份`, { undo: true, icon: 'check' }); }, more = (b) => [...archiveLinks(b.url).all ? [{ label: '看網站時光機的備份', icon: 'archive', run: () => window.open(archiveLinks(b.url).all, '_blank', 'noopener') }] : [], ...searchLinks(b.url, b.title).map((s) => ({ label: s.label, icon: 'magnifying-glass', run: () => window.open(s.url, '_blank', 'noopener') })), { label: '換成新的網址…', icon: 'link', run: async () => { const v = await prompt({ title: '新的網址', value: b.url, ok: '換掉', validate: (x) => (cleanUrl(x) ? '' : '這個網址看起來不完整') }), u = v && cleanUrl(v); if (u) { store.update(b.id, { url: u, check: null }, { label: '換網址' }); toast('換好了', { undo: true, icon: 'link' }); } } }];
  return html`<${Page} title="重複和失效的" back=${() => pane.go('#/bookmarks')} class="bm-tidy">
    ${!all.length ? html`<${Empty} icon="bookmark-simple" title="還沒有書籤" />` : html`<section><header><h2>收藏了兩次以上</h2>${same.length > 1 && html`<${Btn} size="s" onClick=${() => merge(same)}>全部合併</${Btn}>`}</header>
      ${!same.length ? html`<p class="bm-ok"><${Icon} n="check-circle" />沒有重複的</p>` : same.slice(0, 100).map((g) => html`<div class="bm-dup" key=${g[0].id}><span><b>${g[0].title}</b><small>${hostOf(g[0].url)}・${g.length} 份${[...new Set(g.map((b) => b.folder).filter(Boolean))].map((f) => '・' + f.replace(/\//g, ' › ')).join('')}</small></span><${Btn} size="s" onClick=${() => merge([g])}>合併</${Btn}></div>`)}</section>
    <section><header><h2>打不開的</h2>${run ? html`<${Btn} size="s" onClick=${() => stop.current?.abort()}>停下來</${Btn}>` : html`<${Btn} size="s" icon="link" onClick=${check}>${last ? '再檢查一次' : '開始檢查'}</${Btn}>`}</header>
      ${run ? html`<div class="bm-run"><${Progress} value=${run.n / all.length} label="檢查進度" /><small>${run.n}／${all.length}</small></div>` : html`<p class="bm-note">${last ? `上次檢查是${fmtAgo(last)}。` : `${all.length} 個網址，一個一個看還在不在。`}${relay === false ? '沒有設定自己的轉接，只看得出網站還在不在，看不出那一頁有沒有被拿掉。' : ''}</p>`}
      ${[...bad, ...odd].slice(0, 200).map((b) => { const s = STATES[b.check.state]; return html`<div class="bm-dup" key=${b.id}><a href=${b.url} target="_blank" rel="noopener noreferrer"><b>${b.title}</b><small class=${s.tone ? 't-' + s.tone : ''}><${Icon} n=${s.icon} size=${14} />${s.name}・${hostOf(b.url)}</small></a><${IconBtn} n="wrench" label=${`修理「${b.title}」`} onClick=${(e) => menu(e.currentTarget, more(b))} /><${IconBtn} n="trash" label=${`刪除「${b.title}」`} onClick=${() => { store.remove(b.id, { label: '刪除書籤' }); toast('刪掉了', { undo: true, icon: 'trash' }); }} /></div>`; })}
      ${last && !run && !bad.length && !odd.length && html`<p class="bm-ok"><${Icon} n="check-circle" />都還在</p>`}</section>`}
  </${Page}>`;
}
