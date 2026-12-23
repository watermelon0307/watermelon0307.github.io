// 空間：什麼佔最多、哪裡可以省。圖點下去就看那一類的大檔案。
import { html, useState, useEffect, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { db } from '../../core/db.mjs';
import { blobs } from '../../core/blobs.mjs';
import { usePane } from '../../core/router.mjs';
import { titleOf } from '../../core/registry.mjs';
import { Page, Btn, Icon, Row, List, Check, Chip, Empty, Progress, Skeleton, sheet, toast, useAsync, useMore } from '../../core/ui.mjs';
import { addDays, today, dateOf, fmtDate } from '../../core/time.mjs';
import { Treemap } from '../../charts/index.mjs';
import { load, loaded, allRows, madeFiles, leftovers, removeFiles, tick } from './data.mjs';
import { typeInfo, sizeText, TYPES } from './types.mjs';
import { aboutOf } from './about.mjs';
import { sameGroups } from './hash.mjs';
import { openShrink, archive } from './acts.mjs';
import { freeNow } from './same.mjs';
import { Thumb } from './thumbs.mjs';

const sum = (l) => l.reduce((n, r) => n + r.size, 0), BIG = 1.5e6;
const fat = (r) => r.type === 'image' && r.size > BIG && /^(jpe?g|png|webp|bmp)$/.test(r.ext);
// 有幾種檔案的圖示同色；面積圖上兩塊同色會看成同一類，所以大的先用自己的顏色，重複的換一個還沒用的
const TONES = ['sea', 'matcha', 'strawberry', 'taro', 'caramel', 'cocoa', 'cheese', 'gray'];
const tinted = (l) => { const used = new Set(); return l.sort((a, b) => b.value - a.value).map((d) => { const t = used.has(d.tone) ? TONES.find((x) => !used.has(x)) || d.tone : d.tone; used.add(t); return { ...d, color: `var(--${t})` }; }); };
/** 很久沒動的專案：專案本身和它底下的東西都三個月沒改過，也沒有還沒到的期限 */
export function sleeping(days = 90) {
  const edge = addDays(today(), -days), last = new Map(); for (const o of store.everything()) if (o.projectId && o.updatedAt > (last.get(o.projectId) || '')) last.set(o.projectId, o.updatedAt);
  return store.all('project', { archived: false }).map((p) => ({ p, at: [p.updatedAt, last.get(p.id) || ''].sort().at(-1) })).filter(({ p, at }) => dateOf(at) < edge && !(p.due && p.due >= today())).sort((a, b) => (a.at < b.at ? -1 : 1)).map((x) => ({ ...x, files: allRows().filter((r) => r.owners.length && r.owners.every((o) => o.id === x.p.id || store.peek(o.id)?.projectId === x.p.id)) }));
}
function Pick({ list, text, row, ok, onOk, start = list, close }) {
  const [on, setOn] = useState(new Set(start.map((x) => x.id))), picked = list.filter((x) => on.has(x.id)), [n, mark] = useMore(list.length, 60), flip = (id) => setOn((s) => { const m = new Set(s); m.has(id) ? m.delete(id) : m.add(id); return m; });
  return html`<div class="fx-pk"><p>${text}</p><label class="fx-pk-a"><${Check} on=${picked.length === list.length} half=${picked.length > 0 && picked.length < list.length} label="全部選取" onChange=${() => setOn(new Set(picked.length === list.length ? [] : list.map((x) => x.id)))} /><span>全部</span><small>${picked.length} / ${list.length}</small></label>
    <div class="fx-pk-l">${list.slice(0, n).map((x) => html`<label key=${x.id}><${Check} on=${on.has(x.id)} label=${`選 ${row(x).title}`} onChange=${() => flip(x.id)} />${row(x).lead}<span><b>${row(x).title}</b><small>${row(x).sub}</small></span><em>${row(x).meta}</em></label>`)}${mark}</div><${Btn} kind="primary" size="l" block disabled=${!picked.length} onClick=${() => { close(); onOk(picked); }}>${ok(picked)}</${Btn}></div>`;
}
const pick = (title, p) => sheet(({ close }) => html`<${Pick} ...${p} close=${close} />`, { title, size: 'm', center: true });
const fileRow = (r) => ({ lead: html`<${Thumb} r=${r} />`, title: r.name, sub: r.at ? `${fmtDate(r.at.slice(0, 10), { week: false })} 加入` : '', meta: sizeText(r.size) });

function clean({ rows, locked }) {
  const mine = rows.some((r) => r.obj); pick('沒人在用的檔案', { list: [...rows].sort((a, b) => !!a.obj - !!b.obj || b.size - a.size), start: rows.filter((r) => !r.obj), text: `沒有任何內容、舊版本或設定用到這些檔案，也沒有放進資料夾、加標籤或備註。${mine ? '你自己放進來的先不勾，要清哪些再點。' : ''}${rows.some((r) => !r.obj) ? '先勾好的是刪掉的內容留下來的，清掉就救不回來。' : ''}${locked ? `有 ${locked} 則鎖起來的筆記看不到裡面，如果附件只用在那裡，也會列在這裡，請先看清楚。` : ''}`, row: fileRow, ok: (l) => `刪掉 ${l.length} 個，${sizeText(sum(l))}`, onOk: async (l) => {
    // 目錄裡看不到的（程式自己做的封面、縮圖）沒有垃圾桶可放，直接清掉
    const known = new Set(allRows().map((r) => r.id)), auto = l.filter((r) => !known.has(r.id)); if (auto.length) await blobs.remove(auto.map((r) => r.id)); const { removed } = removeFiles(l.filter((r) => known.has(r.id)).map((r) => r.id)); toast(removed.length ? `${removed.length} 個檔案移到垃圾桶` : '清掉了', { icon: 'trash', undo: removed.length ? true : undefined });
  } });
}
function park(list) {
  pick('很久沒動的專案', { list: list.map((x) => ({ ...x, id: x.p.id })), text: '封存後不會出現在專案清單，內容都還在，隨時可以拿回來。', row: (x) => ({ lead: html`<${Icon} n="kanban" />`, title: x.p.title, sub: `最後一次動是 ${fmtDate(x.at.slice(0, 10), { week: false, year: true })}`, meta: x.files.length ? sizeText(sum(x.files)) : '' }), ok: (l) => `封存 ${l.length} 個專案`, onOk: (l) => {
    store.tx(`封存 ${l.length} 個專案`, () => l.forEach((x) => store.update(x.p.id, { archived: true }))); const files = l.flatMap((x) => x.files); toast(`封存了 ${l.length} 個專案`, { icon: 'archive', undo: true, action: files.length ? { label: `附件收成 zip`, run: () => archive(files, l.length === 1 ? l[0].p.title : '封存的專案') } : undefined, ms: 9000 });
  } });
}
export default function Space() {
  const pane = usePane(), [type, setType] = useState(''), [est] = useAsync(() => db.estimate(), [tick.value]), [left] = useAsync(async () => { await load(); return leftovers(); }, [tick.value]); useEffect(() => { load(); }, []);
  const rows = allRows(), extra = madeFiles(), made = extra.filter((f) => f.auto), bin = extra.filter((f) => f.bin || f.old), onlyFiles = bin.every((f) => f.bin), total = sum(rows) + sum(extra), data = useMemo(() => tinted(TYPES.map((t) => ({ id: t.id, name: t.name, value: sum(rows.filter((r) => r.type === t.id)), tone: t.tone })).filter((d) => d.value)), [rows]);
  const list = useMemo(() => [...(type ? rows.filter((r) => r.type === type) : rows)].sort((a, b) => b.size - a.size), [rows, type]), [n, mark] = useMore(list.length, 20); if (!loaded.value) return html`<div class="cz-page"><${Skeleton} lines=${8} /></div>`;
  const same = sameGroups(rows.map((r) => ({ ...r, hash: aboutOf(r.id).hash }))), big = rows.filter(fat), old = sleeping(), go = (h) => pane.go(h);
  const saves = [
    { icon: 'copy', title: '重複的檔案', sub: same.length ? `${same.length} 組內容完全一樣` : '比對內容，找出一樣的', size: same.reduce((s, g) => s + sum(g.slice(1)), 0), label: same.length ? '去合併' : '找找看', run: () => go('#/files/same') },
    big.length && { icon: 'image-down', title: '很大的圖片', sub: `${big.length} 張超過 1.5 MB，壓縮後看起來差不多`, size: sum(big), label: '壓縮', run: () => openShrink([...big].sort((a, b) => b.size - a.size)) },
    left?.rows.length > 0 && { icon: 'file-x', title: '沒人在用的', sub: `${left.rows.length} 個檔案沒有內容用到`, size: sum(left.rows), label: '看看', run: () => clean(left) },
    old.length > 0 && { icon: 'archive', title: '很久沒動的專案', sub: `${old.length} 個專案三個月沒有動過`, size: old.reduce((s, x) => s + sum(x.files), 0), label: '封存', run: () => park(old) },
    bin.length > 0 && { icon: 'trash', title: '垃圾桶裡的檔案', sub: `${bin.length} 個，還沒真的刪掉`, size: sum(bin), label: onlyFiles ? '清掉' : '看垃圾桶', run: () => { if (!onlyFiles) { go('#/trash'); return; } const ids = store.everything({ trash: true }).filter((o) => o.kind === 'media' && bin.some((b) => b.id === o.blobId)).map((o) => o.id); freeNow(ids, sum(bin)); } }
  ].filter(Boolean);
  if (!rows.length && !extra.length) return html`<${Page} title="空間" back=${pane.size !== 'wide'}><${Empty} icon="chart-pie" title="還沒有檔案" text="放進檔案之後，這裡會看到誰佔最多。" /></${Page}>`;
  return html`<${Page} title="空間" back=${pane.size !== 'wide'} class="fx-sp"><div class="fx-sp-top"><p><b>${sizeText(total)}</b><span>${rows.length} 個檔案</span></p>${est?.quota > 0 && html`<div><${Progress} value=${est.used} max=${est.quota} label="這台裝置的空間" /><small>芝芝一共用了 ${sizeText(est.used)}，瀏覽器還可以再放 ${sizeText(est.quota - est.used)}</small></div>`}</div>
    <div class="fx-sp-g"><div>${data.length > 0 && html`<div class="fx-sp-m"><${Treemap} data=${data} height=${260} bare label="各類檔案佔的空間" format=${sizeText} onPick=${(d) => setType(d.id === type ? '' : d.id)} /></div>`}
        <section class="cz-sec"><header><h2>${type ? `最大的${typeInfo(type).name}` : '最大的檔案'}</h2><span class="cz-side">${type && html`<${Chip} onRemove=${() => setType('')}>${typeInfo(type).name}</${Chip}>`}</span></header><div class="fx-rows">${list.slice(0, n).map((r) => html`<div class="fx-row" key=${r.id}><button type="button" class="fx-rb" onClick=${() => go('#/files/all?f=' + r.id)}><${Thumb} r=${r} /><span class="fx-row-t"><b>${r.name}</b><small>${r.owners.length ? `用在「${titleOf(store.peek(r.owners[0].id))}」` : typeInfo(r.type).name}</small></span><span class="fx-row-s is-big">${sizeText(r.size)}</span></button></div>`)}</div>${mark}</section></div>
      <section class="cz-sec fx-sp-s"><header><h2>可以省下來的</h2></header><${List}>${saves.map((s) => html`<${Row} key=${s.title} icon=${s.icon} title=${s.title} sub=${s.sub} end=${html`<span class="fx-sp-e">${s.size > 0 && html`<b>${sizeText(s.size)}</b>`}<${Btn} size="s" onClick=${s.run}>${s.label}</${Btn}></span>`} />`)}</${List}>${sum(made) > 1e6 && html`<p class="fx-quiet">另外有 ${sizeText(sum(made))} 是影片封面這類自動做的小圖。</p>`}</section></div></${Page}>`;
}
