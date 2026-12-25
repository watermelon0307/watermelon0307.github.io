// 設定：八個分類。左邊選分類，右邊是那一類的內容；各功能自己的設定收在分類裡，不各佔一列。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Duo, Search, Icon, Guard, Skeleton, Note, List, Row, Section, cx } from '../../core/ui.mjs';
import { CATS, sections, linksOf, whereIs, find } from './cats.mjs';

export default function Settings({ path }) {
  const pane = usePane(), narrow = pane.size === 'narrow', at = path[0] ? whereIs(path[0]) : null, cur = at || (narrow ? null : { cat: CATS[0] }), [q, setQ] = useState(''), s = q.trim().toLowerCase(), hits = s ? find(s) : null, own = cur?.sec?.page ? cur.sec : null;
  const nav = (href) => (e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); pane.go(href); };
  const list = html`<${Page} title="設定" hub=${false} class="se-l" end=${narrow} tabs=${html`<${Search} placeholder="找設定" value=${q} onInput=${setQ} onEnter=${() => hits?.[0] && pane.go(hits[0].href)} />`}><nav class="se-nav" aria-label="設定">${(hits || CATS.map((c) => ({ id: c.id, icon: c.icon, title: c.title, sub: c.note, href: '#/settings/' + c.id }))).map((x) => { const on = !hits && cur?.cat.id === x.id; return html`<a key=${x.id} href=${x.href} class=${cx(on && 'is-on')} aria-current=${on ? 'page' : undefined} onClick=${nav(x.href)}><${Icon} n=${x.icon} /><span><b>${x.title}</b><small>${x.sub}</small></span>${narrow && html`<${Icon} n="caret-right" />`}</a>`; })}${hits && !hits.length && html`<p class="se-none">沒有「${q}」的設定</p>`}</nav></${Page}>`;
  const back = own ? () => pane.go('#/settings/' + cur.cat.id) : narrow ? () => pane.go('#/settings') : undefined;
  return html`<${Duo} id="settings" width=${272} min=${220} max=${340} open=${!!at} list=${list} detail=${cur && html`<${Page} key=${own?.id || cur.cat.id} title=${own ? own.title : cur.cat.title} back=${back} hub=${false} class=${cx('se-d', !own && 'is-' + cur.cat.id)}>${own ? html`<${Panel} s=${own} />` : html`<${Cat} c=${cur.cat} to=${cur.sec?.id} go=${nav} />`}</${Page}>`} />`;
}
// 一個分類：直接攤開的幾節，下面是點進去才看的
function Cat({ c, to, go }) {
  const l = sections().filter((s) => s.cat === c.id), flat = l.filter((s) => !s.page), more = l.filter((s) => s.page), own = more.filter((s) => s.from.id === 'settings'), apps = more.filter((s) => s.from.id !== 'settings'), links = linksOf(c), box = useRef();
  // 從別的地方直接連到某一節：捲過去。面板是分開載入的，載好之前位置會變，所以等一下再捲一次
  useEffect(() => { if (!to) return; const f = () => box.current?.querySelector(`[data-sec="${to}"]`)?.scrollIntoView({ block: 'start' }), a = setTimeout(f, 60), b = setTimeout(f, 420); return () => { clearTimeout(a); clearTimeout(b); }; }, [to]);
  const rows = (x) => html`<${List}>${x.map((s) => html`<${Row} key=${s.id || s.href} icon=${s.icon} title=${s.title} sub=${s.note || s.sub || ''} href=${s.href || '#/settings/' + s.id} onClick=${go(s.href || '#/settings/' + s.id)} end=${html`<${Icon} n="caret-right" />`} />`)}</${List}>`;
  const link = links.length > 0 && rows(links);
  return html`<div class="se-cat" ref=${box}>${c.first && link}${own.length > 0 && rows(own)}${flat.map((s) => html`<div key=${s.id} data-sec=${s.id}><${Panel} s=${s} /></div>`)}${!c.first && link}${apps.length > 0 && html`<${Section} title="各功能">${rows(apps)}</${Section}>`}</div>`;
}
const got = new Map();
function Panel({ s }) {
  const [V, set] = useState(() => got.get(s.id) || null), [bad, setBad] = useState(false); useEffect(() => { if (V) return; let on = true; s.load().then((m) => { const v = m.default || m; got.set(s.id, v); if (on) set(() => v); }, (e) => { console.warn('設定載入失敗', s.id, e); if (on) setBad(true); }); return () => { on = false; }; }, []);
  return html`<${Guard}>${V ? html`<div class="se-p"><${V} /></div>` : bad ? html`<${Note} tone="bad">這一頁沒有載入成功，重新整理再試一次。</${Note}>` : html`<${Skeleton} />`}</${Guard}>`;
}
