// 對芝芝說、指令面板、小工具都走這裡。

import { settings } from '../../core/settings.mjs';
import { nowISO } from '../../core/time.mjs';
import { go } from '../../core/router.mjs';
import { has } from '../../core/find.mjs';
import { titleOf, kindInfo } from '../../core/registry.mjs';
import { toast, download } from '../../core/ui.mjs';
import { syncAll, syncPlace, places, placesReady, startSync, nameOf, restorePoints, openPoint, compare, restore, packAll, packMarkdown, packICS, packCSV, sourceOf, sizeText } from '../../sync/index.mjs';
import { when } from './look.mjs';

const NONE = { message: '還沒有放備份的地方。先選一個：雲端硬碟、NAS、電腦的資料夾都可以。', open: '#/sync/add' };
// 每個地方都為了同一件事失敗時，只說一次
const sayBad = (bad, n) => (!bad.length ? [] : bad.length === n && new Set(bad.map((r) => r.error.message)).size === 1 ? [bad[0].error.code === 'offline' ? '現在沒有網路，連上就會自動放' : `沒有備份成功：${bad[0].error.message}`] : bad.map((r) => `「${nameOf(r.place)}」沒有成功：${r.error.message}`));
/** 一次備份的結果說成一句話 */
export function sayResult(list) {
  if (!list.length) return NONE.message; const bad = list.filter((r) => !r.ok && !r.stopped), good = list.filter((r) => r.ok), sum = (k) => good.reduce((n, r) => n + (r[k] || 0), 0), up = sum('pushed'), down = sum('pulled'), clash = sum('conflicts');
  const parts = [good.length && (up || down ? `備份好了${up ? `，放上 ${up} 項` : ''}${down ? `，收進 ${down} 項` : ''}` : '都是最新的，沒有要放的'), clash && `有 ${clash} 處兩邊都改過，等你決定`, ...sayBad(bad, list.length)].filter(Boolean); return parts.join('。') || '已經停止，下次會接著做';
}
export async function pressBackup(id) { await startSync(); if (!places.peek().length) { go('#/sync/add'); return []; } const list = id ? [{ place: places.peek().find((p) => p.id === id), ...(await syncPlace(id, { point: true })) }] : await syncAll({ point: true }), bad = list.some((r) => !r.ok && !r.stopped); toast(sayResult(list), { tone: bad ? 'bad' : 'ok', ...(list.some((r) => r.conflicts) ? { action: { label: '去看', run: () => go('#/sync/conflicts') } } : {}) }); return list; }
const all = async (o) => { await startSync(); if (!places.peek().length) return NONE; const list = await syncAll(o); return { message: sayResult(list) + '。', data: list.map((r) => ({ place: nameOf(r.place), ok: r.ok, pushed: r.pushed || 0, pulled: r.pulled || 0, conflicts: r.conflicts || 0, error: r.error?.message })), open: list.some((r) => r.conflicts) ? '#/sync/conflicts' : '#/sync' }; };
export const backupNow = () => all({ point: true }), syncNow = () => all({});
/** 執行前說清楚會連到哪裡（DEV.md：對外連線的對象要寫在預覽裡）。only：只看某一種放法。只讀清單，不會開始同步 */
export async function previewPlaces(only) {
  await placesReady(); const l = places.peek().filter((p) => !only || p.how === only); if (!l.length) return only === 'vault' ? '還沒有連 Obsidian，不會連到任何地方。會帶你去加一個地點。' : '還沒有放備份的地方，不會連到任何地方。會帶你去加一個。';
  return `會連到你設定的${l.length > 1 ? ` ${l.length} 個` : ''}地點：${l.map((p) => `「${nameOf(p)}」`).join('、')}。${only === 'vault' ? '筆記和日程會寫成 Markdown 檔放過去。' : '只傳上次之後改過的內容。'}`;
}
export async function syncNotes() { await startSync(); const p = places.peek().filter((x) => x.how === 'vault'); if (!p.length) return { message: '還沒有連 Obsidian。選一個放法是「Obsidian 筆記」的地點，連好之後就會自動寫過去。', open: '#/sync/add' }; const list = []; for (const x of p) list.push({ place: x, ...(await syncPlace(x.id)) }); return { message: sayResult(list) + '。', open: '#/sync/place/' + p[0].id }; }
const idOf = (p) => `${p.from}:${p.id}`;
export async function listBackups({ limit = 10 } = {}) { const { points, errors } = await restorePoints(), l = points.filter((p) => p.at).slice(0, limit); return { message: (l.length ? `可以回到這些時間：\n${l.map((p) => `- ${when(p.at)}　${p.name}${p.label ? `（${p.label}）` : ''}`).join('\n')}` : '還沒有任何備份。') + (errors.length ? `\n${errors.map((e) => `「${e.name}」讀不到：${e.message}`).join('\n')}` : ''), data: l.map((p) => ({ id: idOf(p), at: p.at, place: p.name, label: p.label, count: p.count })), open: '#/sync/restore' }; }
async function chosen({ backup, find, overwrite }) {
  const { points } = await restorePoints(), p = backup ? points.find((x) => idOf(x) === backup || x.id === backup || x.label === backup) : points.find((x) => x.id !== 'now'); if (!p) throw new Error(points.length ? '找不到這一份備份。' : '還沒有任何備份可以還原。'); const pack = await openPoint(p), c = compare(pack), hit = (o) => !find || has(titleOf(o), find);
  return { p, pack, back: [...c.missing, ...c.trashed].filter(hit), changed: overwrite || find ? c.changed.filter((x) => hit(x.then)) : [] };
}
export async function previewRestore(a) { const { p, back, changed } = await chosen(a), list = [...back.slice(0, 30).map((o) => ({ title: titleOf(o), before: '（現在沒有）', after: `放回${kindInfo(o.kind)?.name || ''}` })), ...changed.slice(0, 30).map((x) => ({ title: titleOf(x.then), before: `現在的樣子${x.newer ? '（比較新）' : ''}`, after: `改回 ${when(p.at)} 的樣子` }))]; return list.length ? list : `和 ${when(p.at)} 的備份比，沒有東西需要放回來。`; }
export async function restoreBackup(a) { const { p, pack, back, changed } = await chosen(a), ids = [...back.map((o) => o.id), ...changed.map((x) => x.id)]; if (!ids.length) return { message: `和 ${when(p.at)} 的備份比，沒有東西需要放回來。`, open: '#/sync/restore' }; const r = await restore(pack, { ids }); return { message: `放回 ${r.back} 項${r.changed ? `，改回 ${r.changed} 項` : ''}。不對的話可以復原。`, ids, undo: r.undo }; }
export async function importData({ from } = {}) { const s = from && sourceOf(from), to = s ? '#/sync/import/' + s.id : '#/sync/import'; go(to); return { message: s ? `打開了「${s.name}」的搬家畫面。${s.how[0]}。` : '選一下要從哪裡搬。', open: to }; }
const PACKS = { all: packAll, markdown: packMarkdown, ics: packICS, csv: packCSV };
export async function exportData({ format = 'all' } = {}) { const r = await PACKS[format](); settings.set('sync.exported', nowISO()); download(r.blob, r.name); return { message: `打包好了：${r.name}（${r.count} 項，${sizeText(r.blob.size)}）。沒有自動下載的話，到「帶走」再按一次。`, open: '#/sync/export' }; }
