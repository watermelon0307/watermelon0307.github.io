// 一起看餘溫的相冊：按了打開才讀，只讀不改；要留在芝芝的再收進來。
import { html, useEffect, useMemo, useState } from '../../core/lib.mjs';
import { toISO } from '../../core/time.mjs';
import { Btn, Empty, Icon, Page, cx, lightbox, toast, useMore } from '../../core/ui.mjs';
import { Hint, attempt } from '../home/life/kit.mjs';
import { monthName } from './data.mjs';
import { resultText } from './bring.mjs';
import { copyIn, listWarmth, warmthFull, warmthThumb } from './warmth.mjs';

const dayOfP = (p) => toISO(new Date(p.at || p.added || 0)).slice(0, 10);
export default function Warmth() {
  const [list, setList] = useState(null), [busy, setBusy] = useState(false), [sel, setSel] = useState(null), [n, mark] = useMore(list?.length || 0, 60), open = async () => { setBusy(true); try { const l = await listWarmth(); setList(l || []); if (l === null) toast('這台裝置上還沒有餘溫的相冊', { icon: 'image' }); } catch (e) { console.warn(e); toast('讀不到餘溫的相冊，先在餘溫打開一次再回來', { tone: 'bad' }); } setBusy(false); };
  const months = useMemo(() => { const m = new Map(); for (const p of (list || []).slice(0, n)) { const k = dayOfP(p).slice(0, 7); (m.get(k) || m.set(k, []).get(k)).push(p); } return [...m]; }, [list, n]), tap = (p) => { if (!sel) { see(p); return; } const s = new Set(sel); if (!s.delete(p.id)) s.add(p.id); setSel(s); };
  const see = async (p) => { const b = await warmthFull(p.id); if (!b) { toast('這張只存在別台裝置', { tone: 'warn' }); return; } const u = URL.createObjectURL(b); lightbox([{ url: u, caption: p.note || dayOfP(p) }]).done.then(() => URL.revokeObjectURL(u)); }, bring = async () => { setBusy(true); await attempt(() => copyIn(list.filter((p) => sel.has(p.id))), resultText, { undo: false }); setBusy(false); setSel(null); };
  return html`<${Page} title="餘溫的相冊" back=${true} note=${list?.length ? `${list.length} 張` : ''} actions=${list?.length > 0 && html`<${Btn} onClick=${() => setSel(sel ? null : new Set())}>${sel ? '取消' : '選取'}</${Btn}>`} foot=${sel?.size > 0 && html`<${Btn} kind="primary" block busy=${busy} icon="download" onClick=${bring}>收進芝芝 ${sel.size} 張</${Btn}>`}>
    ${!list ? html`<${Empty} icon="album" title="打開才會讀" text="只看不改。設成私密的、已經刪掉的不會出現。" action=${html`<${Btn} kind="primary" busy=${busy} onClick=${open}>打開來看</${Btn}>`} />` : !list.length ? html`<${Empty} icon="image" title="餘溫的相冊是空的" text="在餘溫存過照片，這裡就看得到。" />` : html`<${Hint} icon="eye">只是一起看，餘溫那邊不會變。</${Hint}>${months.map(([k, l]) => html`<section key=${k} class="al-w"><h2>${monthName(k)}</h2><div>${l.map((p) => html`<button type="button" key=${p.id} class=${cx(sel?.has(p.id) && 'is-on')} aria-pressed=${sel ? sel.has(p.id) : undefined} aria-label=${`${dayOfP(p)} ${p.note || p.name || ''}`} onClick=${() => tap(p)}><${Pic} id=${p.id} col=${p.col} />${p.fav && html`<i class="al-fav"><${Icon} n="heart" fill /></i>`}${sel?.has(p.id) && html`<i class="al-tick is-on"><${Icon} n="check" /></i>`}</button>`)}</div></section>`)}${mark}`}</${Page}>`;
}
function Pic({ id, col }) { const [u, set] = useState(null); useEffect(() => { let live = true, made = null; warmthThumb(id).then((b) => { if (!b || !live) return; made = URL.createObjectURL(b); set(made); }, () => {}); return () => { live = false; if (made) setTimeout(() => URL.revokeObjectURL(made), 1000); }; }, [id]); return html`<span class="al-th" style=${{ background: typeof col === 'string' ? col : undefined }}>${u && html`<img src=${u} alt="" draggable=${false} />`}</span>`; }
