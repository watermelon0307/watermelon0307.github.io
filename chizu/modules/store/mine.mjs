// 我裝的：有沒有新版、開關、最近移除的、訂閱的目錄
import { html, useEffect } from '../../core/lib.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, IconBtn, List, Row, Section, Tile, Toggle, Empty, menu, toast } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { allExts, setOn, restore, goneExts } from '../../ext/installed.mjs';
import { feeds, unsubscribe, refreshFeeds, subscribe } from '../../ext/feeds.mjs';
import { updates, catOf } from './shelf.mjs';
import { kindNames, trouble, addFeed, pickFile } from './install.mjs';
import { update } from './item.mjs';

const toneOf = (r) => catOf({ importer: 'files', exporter: 'files' }[r.kinds?.[0]] || r.kinds?.[0])?.tone || 'gray';
export function Mine() {
  const pane = usePane(), list = [...allExts()].sort((a, b) => a.title.localeCompare(b.title, 'zh-Hant')), fresh = updates(), gone = goneExts(), subs = feeds(); useEffect(() => { refreshFeeds({ old: 86400000 }).catch(() => {}); }, []);
  if (!list.length && !gone.length && !subs.length) return html`<${Empty} art=${html`<${Chizu} state="idle" size=${132} label="" />`} title="還沒有裝外掛" text="逛一逛，看到喜歡的再裝。隨時可以關掉或移除。" action=${html`<${Btn} kind="primary" onClick=${() => pane.go('#/store')}>去逛逛</${Btn}><${Btn} onClick=${pickFile}>從檔案安裝</${Btn}>`} />`;
  const row = (r) => html`<${Row} key=${r.id} lead=${html`<${Tile} n=${r.icon || 'puzzle'} tone=${toneOf(r)} />`} title=${r.title} sub=${`${kindNames(r.kinds || [])}・${r.version}`} href=${'#/store/ext/' + r.extId} end=${html`<${Toggle} on=${r.on} label=${`${r.title} 開關`} onChange=${(v) => setOn(r.extId, v).catch?.(trouble)} />`} class=${r.on ? '' : 'xs-off'} />`;
  return html`<div class="xs-mine">${fresh.length > 0 && html`<${Section} title="有新版" action=${fresh.length > 1 && html`<${Btn} size="s" kind="primary" onClick=${async () => { for (const f of fresh) if (!(await update(f.rec, f.to))) break; }}>全部更新</${Btn}>`}><${List}>${fresh.map(({ rec: r, to }) => html`<${Row} key=${r.id} lead=${html`<${Tile} n=${r.icon || 'puzzle'} tone=${toneOf(r)} />`} title=${r.title} sub=${`${r.version} → ${to.version}`} href=${'#/store/ext/' + r.extId} end=${html`<${Btn} size="s" onClick=${() => update(r, to)}>更新</${Btn}>`} />`)}</${List}></${Section}>`}
    <${Section} title="裝好的" note=${list.length ? `${list.length} 個` : ''}>${list.length ? html`<${List}>${list.map(row)}</${List}>` : html`<${Empty} small title="現在沒有裝外掛" action=${html`<${Btn} size="s" onClick=${() => pane.go('#/store')}>去逛逛</${Btn}>`} />`}</${Section}>
    ${(subs.length > 0 || list.length > 0) && html`<${Section} title="訂閱的目錄" action=${html`<${Btn} size="s" kind="plain" icon="plus" onClick=${addFeed}>訂閱</${Btn}>`}>${subs.length ? html`<${List}>${subs.map((f) => html`<${Row} key=${f.url} icon="rss" title=${f.name} sub=${f.error ? `上次沒有更新：${f.error}` : `${f.items.length} 個外掛・${fmtAgo(f.at)}看過`} href=${'#/store?feed=' + encodeURIComponent(f.url)} end=${html`<${IconBtn} n="ellipsis" label=${`${f.name} 的更多選項`} onClick=${(e) => menu(e, [{ label: '重新整理', icon: 'refresh-cw', run: () => subscribe(f.url).then(() => toast('更新好了'), trouble) }, { label: '取消訂閱', icon: 'trash-2', danger: true, run: () => { unsubscribe(f.url); toast(`不再看「${f.name}」。已經裝的不受影響`); } }], { title: f.name })} />`} />`)}</${List}>` : html`<p class="xs-small">把別人整理的目錄網址貼進來，新的外掛和更新會出現在這裡。</p>`}</${Section}>`}
    ${gone.length > 0 && html`<${Section} title="最近移除的"><${List}>${gone.map((r) => html`<${Row} key=${r.id} icon=${r.icon || 'puzzle'} title=${r.title} sub=${`${fmtAgo(r.deletedAt)}移除`} href=${'#/store/ext/' + r.extId} end=${html`<${Btn} size="s" onClick=${() => restore(r.extId).then(() => toast(`「${r.title}」回來了`, { tone: 'ok' }), trouble)}>還原</${Btn}>`} class="xs-off" />`)}</${List}></${Section}>`}</div>`;
}
