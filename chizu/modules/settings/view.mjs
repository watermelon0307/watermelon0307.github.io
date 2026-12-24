// 設定：每個功能自己登記一節，這裡只負責排好、找得到。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { modules, isOn, regSig } from '../../core/registry.mjs';
import { Page, Duo, Search, Icon, Guard, Skeleton, Note, cx } from '../../core/ui.mjs';

export const panels = () => { regSig.value; return [...modules.values()].filter((m) => m.required || isOn(m.id)).flatMap((m) => (m.settings || []).map((s) => ({ ...s, from: m }))).sort((a, b) => (a.order || 50) - (b.order || 50)); };
const hit = (s, q) => !q || [s.title, s.words, s.from.id !== 'settings' && s.from.name, s.from.id !== 'settings' && s.from.keywords].some((t) => t && t.toLowerCase().includes(q));

export default function Settings({ path }) {
  const pane = usePane(), all = panels(), narrow = pane.size === 'narrow', at = all.find((s) => s.id === path[0]), cur = at || (narrow ? null : all[0]), [q, setQ] = useState(''), l = all.filter((s) => hit(s, q.trim().toLowerCase()));
  const list = html`<${Page} title="設定" class="se-l" end=${narrow} tabs=${html`<${Search} placeholder="找設定" value=${q} onInput=${setQ} onEnter=${() => l[0] && pane.go('#/settings/' + l[0].id)} />`}><nav class="se-nav" aria-label="設定">${l.map((s, i) => html`${i > 0 && !q && Math.floor((s.order || 50) / 20) !== Math.floor((l[i - 1].order || 50) / 20) && html`<hr />`}<a key=${s.id} href=${'#/settings/' + s.id} class=${cx(cur?.id === s.id && 'is-on')} aria-current=${cur?.id === s.id ? 'page' : undefined} onClick=${(e) => { e.preventDefault(); pane.go('#/settings/' + s.id); }}><${Icon} n=${s.icon} /><span>${s.title}</span>${narrow && html`<${Icon} n="caret-right" />`}</a>`)}${!l.length && html`<p class="se-none">沒有「${q}」的設定。</p>`}</nav></${Page}>`;
  return html`<${Duo} id="settings" width=${260} min=${200} max=${340} open=${!!at} list=${list} detail=${cur && html`<${Page} title=${cur.title} back=${narrow ? () => pane.go('#/settings') : undefined} class="se-d"><${Guard}><${Panel} key=${cur.id} s=${cur} /></${Guard}></${Page}>`} />`;
}
const got = new Map();
function Panel({ s }) {
  const [V, set] = useState(() => got.get(s.id) || null), [bad, setBad] = useState(false); useEffect(() => { if (V) return; let on = true; s.load().then((m) => { const v = m.default || m; got.set(s.id, v); if (on) set(() => v); }, (e) => { console.warn('設定載入失敗', s.id, e); if (on) setBad(true); }); return () => { on = false; }; }, []);
  return V ? html`<div class="se-p"><${V} /></div>` : bad ? html`<${Note} tone="bad">這一頁沒有載入成功，重新整理再試一次。</${Note}>` : html`<${Skeleton} />`;
}
