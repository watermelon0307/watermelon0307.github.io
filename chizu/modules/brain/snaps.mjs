// 快照：留住現在的樣子，之後可以比較、回去。內容交給還原點那一套存，這裡多記一份「當時分成哪些主題」。
import { html, useState } from '../../core/lib.mjs';
import { db } from '../../core/db.mjs';
import { go } from '../../core/router.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today } from '../../core/time.mjs';
import { Btn, Toggle, sheet, toast, loadCSS } from '../../core/ui.mjs';
import { compareSnapshot, createSnapshot, dropSnapshot, listSnapshots, restoreSnapshot } from '../../flow/nodes/backup.mjs';
import { loadTopics, mapOf, pool, topicName } from './data.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const KEEP = 'brain.shapes', shapes = async () => (await db.kvGet(KEEP).catch(() => null)) || {};
async function shapeNow() { const t = await loadTopics(), list = pool(); return { notes: list.length, links: mapOf(list).edges.filter((e) => !String(e.to).startsWith('want:')).length, topics: t.topics.map((x) => ({ name: topicName(x), n: x.ids.length })) }; }
export async function take(label = '') {
  const shape = await shapeNow(), meta = await createSnapshot(label.trim() || `知識庫 ${today()}`), all = await shapes(), alive = new Set((await listSnapshots()).map((s) => s.id));
  await db.kvSet(KEEP, Object.fromEntries(Object.entries({ ...all, [meta.id]: shape }).filter(([id]) => alive.has(id)))); return { ...meta, shape };
}
export async function takeWithToast() { try { const s = await take(); toast(`留好了：${s.shape.notes} 則、${s.shape.links} 條連結`, { action: { label: '看', run: () => go('#/brain/time') } }); return s; } catch (e) { toast(`沒有留成：${e.message}`, { tone: 'bad' }); return null; } }
export async function snaps() { const [l, s] = await Promise.all([listSnapshots(), shapes()]); return l.map((x) => ({ ...x, shape: s[x.id] })).reverse(); }
export const forget = (id) => dropSnapshot(id);

/** 和現在比給人看，確定了才回去 */
export async function compareSheet(snap, onBack) {
  const d = await compareSnapshot(snap.id), t = await loadTopics(), had = new Set((snap.shape?.topics || []).map((x) => x.name)), fresh = snap.shape ? t.topics.map(topicName).filter((n) => !had.has(n)) : [];
  return sheet(({ close }) => html`<${Compare} snap=${snap} d=${d} fresh=${fresh} close=${close} onBack=${onBack} />`, { title: snap.label, icon: 'history', size: 'm' }).done;
}
const Names = ({ title, list }) => (list.length ? html`<section><h4>${title}<small>${list.length}</small></h4><p>${list.slice(0, 24).map((o) => titleOf(o)).join('、')}${list.length > 24 ? ` 等 ${list.length} 筆` : ''}</p></section>` : null);
function Compare({ snap, d, fresh, close, onBack }) {
  const [gone, setGone] = useState(false), [busy, setBusy] = useState(false), same = !d.changed.length && !d.missing.length && !d.added.length;
  const back = async () => { setBusy(true); try { const r = await restoreSnapshot(snap.id, { removeNew: gone }); close(); toast(`回到「${r.label}」了`, { undo: true }); onBack?.(); } catch (e) { setBusy(false); toast(e.message, { tone: 'bad' }); } };
  return html`<div class="br-sheet br-diff">${same ? html`<p class="br-dim">和現在一模一樣。</p>` : html`${fresh.length > 0 && html`<section><h4>那時候還沒有的主題</h4><p>${fresh.join('、')}</p></section>`}<${Names} title="之後改過的" list=${d.changed} /><${Names} title="現在不在的" list=${d.missing} /><${Names} title="之後新增的" list=${d.added} />
    ${d.added.length > 0 && html`<div class="br-line"><span>之後新增的也移到垃圾桶</span><${Toggle} on=${gone} onChange=${setGone} label="之後新增的也移到垃圾桶" /></div>`}
    <p class="br-dim">不只筆記，全部內容都會回到那時候。回去之前會先留一份現在的樣子。</p><footer class="br-foot"><${Btn} block busy=${busy} icon="undo-2" onClick=${back}>回到那時候</${Btn}></footer>`}</div>`;
}
