// 文件：直接顯示 ext/README.md，寫的和程式庫裡是同一份。讀過一次就留一份在裝置上，離線也看得到。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { db } from '../../core/db.mjs';
import { Md, Note, Btn, Skeleton, Search, Empty } from '../../core/ui.mjs';
import { has } from '../../core/find.mjs';

const SRC = new URL('../../ext/README.md', import.meta.url).href, KEEP = 'ext-readme';
async function read() { try { const r = await fetch(SRC, { cache: 'no-cache' }); if (!r.ok) throw new Error(String(r.status)); const t = await r.text(); db.kvSet(KEEP, t).catch(() => {}); return { text: t }; } catch { const old = await db.kvGet(KEEP).catch(() => null); if (old) return { text: old, old: true }; throw new Error('現在讀不到文件，連上網路再試一次'); } }
const parts = (t) => { const [head, ...rest] = t.split(/^## /m); return [{ name: '開始', body: head.replace(/^# .*\n/, '') }, ...rest.map((s) => ({ name: s.slice(0, s.indexOf('\n')).trim(), body: s.slice(s.indexOf('\n') + 1) }))]; };
export function Docs({ at }) {
  const [d, set] = useState(null), [bad, setBad] = useState(''), [q, setQ] = useState(''), box = useRef(), load = () => { setBad(''); read().then(set, (e) => setBad(e.message)); }; useEffect(load, []); const list = d ? parts(d.text) : [], jump = (i, smooth = true) => box.current?.querySelector(`[data-i="${i}"]`)?.scrollIntoView({ block: 'start', behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
  useEffect(() => { if (d && at) { const i = list.findIndex((s) => s.name === at); if (i >= 0) setTimeout(() => jump(i, false), 60); } }, [d, at]);
  if (bad) return html`<${Empty} icon="cloud-off" title="讀不到文件" text=${bad} action=${html`<${Btn} onClick=${load}>再試一次</${Btn}>`} />`; if (!d) return html`<${Skeleton} lines=${12} />`; const seen = list.map((s, i) => ({ ...s, i })).filter((s) => !q.trim() || has(`${s.name} ${s.body}`, q.trim()));
  return html`<div class="dv-docs"><nav aria-label="目錄"><${Search} value=${q} onInput=${setQ} placeholder="在文件裡找" />${seen.map((s) => html`<button type="button" key=${s.i} onClick=${() => jump(s.i)}>${s.name}</button>`)}</nav><div ref=${box}>${d.old && html`<${Note}>現在離線，這是上次讀到的版本。</${Note}>`}${seen.length ? seen.map((s) => html`<section key=${s.i} data-i=${s.i}>${s.i > 0 && html`<h2>${s.name}</h2>`}<${Md} text=${s.body} /></section>`) : html`<${Empty} small icon="search" title=${`文件裡沒有「${q}」`} />`}</div></div>`;
}
