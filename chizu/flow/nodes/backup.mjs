// 備份與還原點。
//   backup.run：筆記轉成 Markdown、其他內容存成 JSON、附件照原檔，下載、寫進電腦資料夾，或傳到連接的空間。
//               增量：記住每個檔案上次的雜湊，只送改過的。上鎖的筆記與私密資料預設不放進去；金鑰永遠不會在裡面。
//   snapshot.create：把全部內容現在的樣子留在這台裝置，之後可以整個回來（restoreSnapshot）。
import { store } from '../../core/store.mjs';
import { db } from '../../core/db.mjs';
import { shortId } from '../../core/id.mjs';
import { defineTool, kindInfo } from '../../core/registry.mjs';
import { alerts } from '../../core/remind.mjs';
import { hm } from '../../core/time.mjs';
import { connection, connections, filesOf } from '../../connect/connections.mjs';
import { serviceOf } from '../../connect/registry.mjs';
import { defineNode } from '../registry.mjs';
import { connIssues } from './conn.mjs';
import { bullets, clip, fail, joinParts, nowISO, oneLine, show, sizeText, stopped, toText, today } from './util.mjs';

// ---------- 備份什麼 ----------
const PARTS = [{ v: 'notes', label: '筆記', kinds: ['note', 'folder'] }, { v: 'tasks', label: '待辦、專案與習慣', kinds: ['task', 'project', 'goal', 'habit', 'session'] }, { v: 'events', label: '日程', kinds: ['event', 'calendar'] }, { v: 'data', label: '資料庫與記帳', kinds: ['collection', 'record', 'expense'] }, { v: 'flows', label: '自動化', kinds: ['flow', 'flowtpl', 'flownode'] }, { v: 'other', label: '其他內容', kinds: [] }, { v: 'files', label: '附件', kinds: [] }];
const partOf = (kind) => PARTS.find((p) => p.kinds.includes(kind))?.v || 'other', chosen = (p) => { const l = [].concat(p.what ?? []).filter((v) => PARTS.some((x) => x.v === v)); return l.length ? l : PARTS.map((x) => x.v); };
const isPrivate = (o) => !!o.secret || !!kindInfo(o.kind).private, DIR = { note: '筆記', data: '資料' };
const digest = (s) => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (b >>> 0).toString(36) + (a >>> 0).toString(36) + s.length.toString(36); };
const textSize = (s) => new Blob([s]).size;
// 一筆一行：放進 GitHub 這類地方時，看得出改了哪一筆
const kindFile = (kind, list) => `{"type":"chizu.backup","version":1,"kind":${JSON.stringify(kind)},"objects":[\n${list.map((o) => JSON.stringify(o)).join(',\n')}\n]}\n`;
/** 列出要放進備份的檔案：[{ path, hash, size, data 字串 | read() → Blob }]。附件只比編號與大小（內容存進去就不會變），沒改過的不用讀出來 */
export async function planBackup({ what, includePrivate = false, raw = true } = {}) {
  const parts = chosen({ what }), [{ blobIdsIn }, { objectsToVault }] = await Promise.all([import('../../core/blobs.mjs'), import('../../fmt/obsidian.mjs')]), all = store.everything(), left = all.filter((o) => !includePrivate && isPrivate(o)), use = all.filter((o) => (includePrivate || !isPrivate(o)) && parts.includes(partOf(o.kind)));
  const files = [], hidden = new Set(left.flatMap((o) => [...blobIdsIn(o)])), shown = new Set(all.filter((o) => !left.includes(o)).flatMap((o) => [...blobIdsIn(o)])), rows = (parts.includes('files') ? await db.all('blobs') : []).filter((b) => b.blob && (shown.has(b.id) || !hidden.has(b.id))), text = (path, data) => files.push({ path, data, hash: digest(data), size: textSize(data) });
  // 附件先用記號代替內容排好位置，等確定要送再讀
  const marks = new Map(rows.map((b) => [new Uint8Array([1]), b])), place = [];
  if (parts.includes('notes')) for (const [path, data] of Object.entries(objectsToVault({ notes: use.filter((o) => o.kind === 'note'), folders: use.filter((o) => o.kind === 'folder'), attachments: [...marks].map(([bytes, b]) => ({ id: b.id, name: b.name, bytes })) }))) { if (path.endsWith('/')) continue; const b = marks.get(data); if (b) place.push([`${DIR.note}/${path}`, b]); else text(`${DIR.note}/${path}`, data); }
  else for (const b of rows) place.push([`附件/${b.id}-${String(b.name).replace(/[\\/:*?"<>|]/g, '_')}`, b]);
  for (const [path, b] of place) files.push({ path, hash: `${b.id}:${b.size}`, size: b.size, read: async () => b.blob });
  for (const kind of [...new Set(use.map((o) => o.kind))].sort()) if (raw || !['note', 'folder'].includes(kind)) text(`${DIR.data}/${kind}.json`, kindFile(kind, use.filter((o) => o.kind === kind).sort((a, b) => (a.id < b.id ? -1 : 1))));
  if (place.length) text(`${DIR.data}/附件清單.json`, JSON.stringify({ type: 'chizu.files', version: 1, files: place.map(([path, b]) => ({ id: b.id, name: b.name, mime: b.mime, size: b.size, at: b.at, path })) }, null, 1) + '\n');
  return { files, counts: PARTS.map((p) => ({ ...p, n: p.v === 'files' ? rows.length : use.filter((o) => partOf(o.kind) === p.v).length })).filter((p) => p.n), hidden: left.length };
}

// ---------- 放到哪裡 ----------
const stores = () => connections.value.filter((c) => serviceOf(c.service)?.files), LOCAL = { device: '下載到這台裝置', folder: '電腦上的資料夾' };
const targets = () => [{ v: 'device', label: LOCAL.device }, { v: 'folder', label: LOCAL.folder }, ...stores().map((c) => ({ v: c.id, label: c.name || serviceOf(c.service)?.name }))];
function placeOf(p, log) {
  const id = typeof p.target === 'object' && p.target ? p.target.id : p.target; if (!id) throw fail('還沒選要備份到哪裡。'); if (id === 'device') return { type: 'device', name: '這台裝置的下載項目' };
  if (id === 'folder') { const l = stores().filter((c) => c.service === 'folder'); if (l.length === 1) return { type: 'files', id: l[0].id, name: l[0].name || '電腦上的資料夾' }; log?.(l.length ? '連了好幾個資料夾，請直接選其中一個。這次先改成下載' : '還沒有選過電腦上的資料夾，這次先改成下載。到「應用連接」加入一個資料夾，之後就會直接寫進去', 'warn'); return { type: 'device', name: '這台裝置的下載項目' }; }
  const c = connection(id); if (!c) throw fail('備份用的連線已經中斷，請重新選一個地方。', 'missing'); if (!serviceOf(c.service)?.files) throw fail(`「${c.name}」不能用來存檔案，請換一個地方。`, 'unsupported'); return { type: 'files', id: c.id, name: c.name || serviceOf(c.service).name };
}
const memory = (ctx, where) => `flow.backup:${ctx.flow?.id || 'try'}:${ctx.node?.id || ''}:${where.id || where.type}`, ios = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// iPhone 不讓網頁自己開始下載，要你按一下
async function handOver(blob, name) {
  const { download } = await import('../../core/ui/hooks.mjs'), go = () => download(blob, name, 'application/zip'); if (!ios() || navigator.userActivation?.isActive) return go();
  const key = 'flow-backup'; alerts.value = [...alerts.peek().filter((a) => a.key !== key), { key, t: Date.now(), title: '備份包好了', body: `${name}，${sizeText(blob.size)}`, icon: 'archive', tone: 'matcha', actions: [{ id: 'save', label: '下載', run: go }] }].slice(-6);
}
const ZIP_MAX = 700e6;
async function packZip(list, ctx) {
  const total = list.reduce((n, f) => n + f.size, 0); if (total > ZIP_MAX) throw fail(`這次有 ${sizeText(total)} 要備份，瀏覽器包不了這麼大的壓縮檔。改成寫進電腦上的資料夾或連接的空間，或先不要包含附件。`, 'limit');
  const { zip } = await import('../../fmt/zip.mjs'), files = {}; for (const [i, f] of list.entries()) { stopped(ctx.signal); files[f.path] = f.read ? new Uint8Array(await (await f.read()).arrayBuffer()) : f.data; ctx.progress?.(((i + 1) / list.length) * 0.8); } return new Blob([zip(files)], { type: 'application/zip' });
}
const clean = (path) => toText(path).trim().replace(/^\/+|\/+$/g, '');
defineNode({
  type: 'backup.run', name: '備份', desc: '把筆記、待辦和附件打包，下載或存到你的空間', icon: 'archive', group: 'action', keywords: '備份 匯出 增量 webdav github s3 雲端 硬碟 nas backup',
  fields: [
    { id: 'target', label: '備份到', type: 'select', required: true, default: 'device', options: targets, connect: 'files', need: ['update'], hint: '想存到 NAS、GitHub 或雲端硬碟，按「連接新的」。' }, { id: 'what', label: '備份哪些', type: 'multi', default: PARTS.map((p) => p.v), options: PARTS.map(({ v, label }) => ({ v, label })) },
    { id: 'incremental', label: '只備份改過的', type: 'toggle', default: true, hint: '第一次會備份全部，之後只處理上次之後改過的，比較快。' }, { id: 'path', label: '放在哪個資料夾', type: 'text', default: '芝芝備份', vars: true, when: (p) => p.target !== 'device', hint: '連線裡的位置。' },
    { id: 'prune', label: '同步刪除', type: 'toggle', default: false, advanced: true, when: (p) => p.target !== 'device', hint: '芝芝裡已經沒有的檔案，備份那邊也刪掉。關著比較安全。' }, { id: 'includePrivate', label: '包含上鎖與私密的內容', type: 'toggle', default: false, advanced: true, hint: '備份檔沒有加密，拿到檔案的人都看得到。' }
  ],
  outputs: [{ id: 'files', name: '備份了幾個檔案', type: 'number', sample: 12 }, { id: 'bytes', name: '多大（位元組）', type: 'number', sample: 1258291 }, { id: 'skipped', name: '略過幾個', type: 'number', sample: 340 }, { id: 'text', name: '結果說明', type: 'longtext', sample: '備份了 12 個檔案（1.2 MB）到「家裡的 NAS」，340 個沒有變動，略過。' }],
  perm: (p) => (!p?.target || LOCAL[p.target] ? 'backup.run' : ['backup.run', 'backup.upload']), level: 'create',
  check: (p) => (LOCAL[p.target] ? [] : connIssues(p.target, p.prune ? ['update', 'delete'] : ['update'], 'target')),
  summary: (p) => { const c = p.target && !LOCAL[p.target] ? connection(p.target) : null; return joinParts([p.target ? (LOCAL[p.target] || c?.name || '已中斷的連線') : '還沒選備份到哪裡', p.incremental === false ? '每次全部' : '只備份改過的'], '・'); },
  preview: async (ctx) => { const p = ctx.params, w = placeOf(p), plan = await planBackup(p), last = p.incremental === false ? {} : (await db.kvGet(memory(ctx, w)))?.files || {}, news = plan.files.filter((f) => last[f.path] !== f.hash); return joinParts([`會備份到「${w.name}」：\n${bullets(plan.counts.map((c) => `${c.label} ${c.n} 個`)) || '- 還沒有內容'}`, news.length ? `這次要處理 ${news.length} 個檔案，約 ${sizeText(news.reduce((n, f) => n + f.size, 0))}。` : plan.files.length ? '上次備份之後都沒有改過，這次不用再備份。' : '', plan.hidden && `不包含 ${plan.hidden} 個上鎖或私密的內容。`]); },
  run: async (ctx) => {
    const p = ctx.params, w = placeOf(p, ctx.log), key = memory(ctx, w), old = (await db.kvGet(key))?.files || {}, plan = await planBackup(p), full = p.incremental === false, news = full ? plan.files : plan.files.filter((f) => old[f.path] !== f.hash), now = Object.fromEntries(plan.files.map((f) => [f.path, f.hash])); stopped(ctx.signal);
    const gone = p.prune && w.type === 'files' ? Object.keys(old).filter((x) => !(x in now)) : [], skipped = plan.files.length - news.length, tail = [skipped && `${skipped} 個沒有變動，略過`, plan.hidden && `${plan.hidden} 個上鎖或私密的內容沒有放進去`].filter(Boolean).join('；');
    if (!plan.files.length) return { files: 0, bytes: 0, skipped: 0, text: '還沒有內容可以備份。' }; if (!news.length && !gone.length) { ctx.log?.('上次備份之後沒有變動'); return { files: 0, bytes: 0, skipped, text: `上次備份之後沒有變動，${skipped} 個檔案都是最新的。` }; }
    let bytes = news.reduce((n, f) => n + f.size, 0), name = '';
    if (w.type === 'device') { const z = await packZip(news, ctx); bytes = z.size; name = `芝芝備份 ${today()} ${hm().replace(':', '')}${full || !Object.keys(old).length ? '' : '（更新的部分）'}.zip`; await handOver(z, name); }
    else {
      const base = clean(p.path), at = (x) => (base ? `${base}/${x}` : x), list = []; for (const f of news) list.push({ path: at(f.path), data: f.read ? await f.read() : f.data, type: f.read ? undefined : f.path.endsWith('.json') ? 'application/json' : 'text/markdown' });
      await filesOf(w.id).putMany(list, { message: `芝芝備份 ${today()} ${hm()}`, remove: gone.map(at), signal: ctx.signal, onProgress: (x) => ctx.progress?.(x) });
    }
    await db.kvSet(key, { at: nowISO(), files: p.prune || w.type === 'device' ? now : { ...old, ...now } });
    const text = `備份了 ${news.length} 個檔案（${sizeText(bytes)}）到${w.type === 'device' ? `下載項目：${name}` : `「${w.name}」`}${gone.length ? `，刪掉 ${gone.length} 個已經不在的` : ''}${tail ? `。${tail}` : ''}。`; ctx.log?.(text); return { files: news.length, bytes, skipped, text, at: nowISO(), name };
  }
});
/** 把備份檔（zip 的 Blob 或位元組）放回芝芝：不見的、在垃圾桶的會回來；還在的不動，除非 overwrite。可以復原。回傳 { objects, files } */
export async function restoreBackup(input, { overwrite = false } = {}) {
  const [{ unzip, toText: decode }, { blobs }] = await Promise.all([import('../../fmt/zip.mjs'), import('../../core/blobs.mjs')]); let got; try { got = unzip(input instanceof Blob ? new Uint8Array(await input.arrayBuffer()) : input); } catch { throw fail('這個檔案打不開，它可能不是芝芝的備份檔，或下載時壞掉了。', 'format'); }
  const list = got instanceof Map ? [...got] : Array.isArray(got) ? got.map((f) => [f.name || f.path, f.data || f.bytes]) : Object.entries(got), objects = []; let index = [];
  for (const [path, data] of list) { if (!/(?:^|\/)資料\/[^/]+\.json$/.test(path)) continue; const j = JSON.parse(decode(data)); if (j.type === 'chizu.backup') objects.push(...j.objects); if (j.type === 'chizu.files') index = j.files; }
  if (!objects.length && !index.length) throw fail('這個檔案裡沒有芝芝的資料。', 'format'); const have = new Set(await blobs.keys()); let files = 0;
  for (const f of index) { const data = list.find(([path]) => path === f.path || path.endsWith('/' + f.path))?.[1]; if (data && !have.has(f.id)) { await blobs.put(new Blob([data], { type: f.mime }), { name: f.name, id: f.id }); files++; } }
  const lost = objects.filter((o) => !store.peek(o.id)), here = objects.filter((o) => { const now = store.peek(o.id); return now && !o.deletedAt && (overwrite || now.deletedAt); }); let n = store.importRaw(lost, { overwrite: true });
  store.tx('放回備份', () => { for (const o of here) { const keys = differ(store.peek(o.id), o); if (keys.length) { store.update(o.id, Object.fromEntries(keys.map((k) => [k, o[k]]))); n++; } } }, { source: 'flow' }); return { objects: n, files };
}

// ---------- 還原點 ----------
const LIST = 'flow.snapshots', KEEP = 20, ROOM = 80e6, keyOf = (id) => 'flow.snapshot:' + id, through = (data, Stream) => new Response(new Blob([data]).stream().pipeThrough(new Stream('gzip'))).arrayBuffer(), canZip = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
export const listSnapshots = async () => (await db.kvGet(LIST)) || [];
export async function dropSnapshot(id) { const l = await listSnapshots(); if (!l.some((s) => s.id === id)) return 0; await db.kvSet(LIST, l.filter((s) => s.id !== id)); await db.kvDel(keyOf(id)); return 1; }
export async function createSnapshot(label, { by = null } = {}) {
  const objects = store.everything({}).concat(store.everything({ trash: true })), json = JSON.stringify(objects), data = canZip ? await through(json, CompressionStream) : json, meta = { id: 'snap_' + shortId(10), label: clip(label || '還原點', 60), at: nowISO(), count: objects.filter((o) => !o.deletedAt).length, bytes: data.byteLength ?? data.length, zip: canZip, by };
  await db.kvSet(keyOf(meta.id), data); const all = [...(await listSnapshots()), meta]; let room = ROOM, from = all.length; while (from > 0 && all.length - from < KEEP && (room -= all[from - 1].bytes) > 0) from--; from = Math.min(from, all.length - 1);   // 至少留剛剛這一份
  for (const s of all.slice(0, from)) await db.kvDel(keyOf(s.id)); await db.kvSet(LIST, all.slice(from)); return meta;
}
const NOISE = new Set(['version', 'updatedAt', 'syncStatus', 'lastRun', 'nextRun']), differ = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !NOISE.has(k) && JSON.stringify(a[k]) !== JSON.stringify(b[k]));
async function openSnapshot(id) { const meta = (await listSnapshots()).find((s) => s.id === id), data = meta && (await db.kvGet(keyOf(id))); if (!data) throw fail('找不到這個還原點，它可能太舊，已經清掉了。', 'notfound'); return { meta, objects: JSON.parse(meta.zip ? new TextDecoder().decode(await through(data, DecompressionStream)) : data) }; }
/** 和現在比，會改回幾個、放回幾個、之後新增了幾個 */
export async function compareSnapshot(id) { const { meta, objects } = await openSnapshot(id), had = new Set(objects.map((o) => o.id)), changed = [], missing = []; for (const o of objects) { const now = store.peek(o.id); if (!now) missing.push(o); else if (differ(now, o).length) changed.push(o); } return { meta, changed, missing, added: store.everything().filter((o) => !had.has(o.id)) }; }
/** 回到還原點。當時之後才新增的預設留著；removeNew 才移到垃圾桶。整件事是一步，可以復原 */
export async function restoreSnapshot(id, { removeNew = false } = {}) {
  const d = await compareSnapshot(id); await createSnapshot(`回到「${clip(d.meta.label, 20)}」之前`);
  store.tx(`回到還原點「${d.meta.label}」`, () => { for (const o of d.missing) store.create(o.kind, o); for (const o of d.changed) store.update(o.id, Object.fromEntries(differ(store.peek(o.id), o).map((k) => [k, o[k]]))); if (removeNew && d.added.length) store.remove(d.added.map((o) => o.id)); }, { source: 'flow' });
  return { changed: d.changed.length, back: d.missing.length, removed: removeNew ? d.added.length : 0, label: d.meta.label };
}
const when = (at) => `${at.slice(0, 10) === today() ? '今天' : at.slice(5, 10).replace('-', '/')} ${at.slice(11, 16)}`;
defineNode({
  type: 'snapshot.create', name: '留一個還原點', desc: '記下全部內容現在的樣子，之後可以整個回來', icon: 'history', group: 'action', keywords: '還原點 快照 備份 復原 版本 snapshot',
  fields: [{ id: 'label', label: '名稱', type: 'text', vars: true, placeholder: '大整理之前', hint: '不填就用流程的名稱。最多留最近 20 個，存在這台裝置上。' }],
  outputs: [{ id: 'snapshotId', name: '還原點編號', type: 'text', sample: 'snap_sample' }, { id: 'count', name: '記下幾筆內容', type: 'number', sample: 128 }, { id: 'text', name: '說明', type: 'text', sample: '記下了 128 筆內容（64 KB）' }],
  perm: 'snapshot.create', level: 'create', summary: (p) => show(p.label, '用流程的名稱'), preview: async () => `會記下現在的 ${store.everything().length} 筆內容，存在這台裝置上。附件不會多存一份。`,
  run: async (ctx) => { const m = await createSnapshot(oneLine(toText(ctx.params.label) || `${ctx.flow?.title || '自動化'} ${today()} ${hm()}`, 60), { by: ctx.flow?.id || null }), text = `記下了 ${m.count} 筆內容（${sizeText(m.bytes)}）`; ctx.log?.(`${text}。要回來的時候，跟芝芝說「回到還原點」`); return { snapshotId: m.id, count: m.count, text }; },
  undo: (out) => dropSnapshot(out?.snapshotId)
});
const pick = async (id) => { const l = await listSnapshots(), s = id ? l.find((x) => x.id === id || x.label === id) : l.at(-1); if (!s) throw fail(l.length ? `找不到「${clip(id, 20)}」這個還原點。` : '還沒有留過還原點。', 'notfound'); return s; };
defineTool({ name: 'snapshot_list', title: '看還原點', icon: 'history', perm: 'read', desc: '列出留過的還原點：名稱、時間、記下幾筆內容', keywords: '還原點 快照 版本', params: { type: 'object', properties: {} }, match: (t) => (/^(?:列出|看看|查看|有哪些|有什麼)?.{0,4}還原點(?:有哪些|列表|清單)?$/.test(t.trim()) && !/回到|還原到/.test(t) ? { args: {}, score: 0.93 } : null),
  run: async () => { const l = (await listSnapshots()).slice().reverse(); return { message: l.length ? `有 ${l.length} 個還原點：\n${bullets(l.map((s) => `${s.label}（${when(s.at)}，${s.count} 筆）`))}` : '還沒有留過還原點。', data: l }; } });
defineTool({ name: 'snapshot_restore', title: '回到還原點', icon: 'undo-2', perm: 'update', always: true, desc: '把內容改回某個還原點記下的樣子；沒有指定就用最近的那一個', keywords: '還原點 快照 復原 回到 之前', params: { type: 'object', properties: { snapshotId: { type: 'string', description: '還原點編號或名稱，不給就是最近一個' }, removeNew: { type: 'boolean', description: '那之後新增的內容要不要移到垃圾桶' } } },
  match: (t) => (/(?:回到|還原到|恢復到).{0,12}還原點/.test(t) ? { args: {}, score: 0.93 } : null), preview: async (a) => { const s = await pick(a.snapshotId), d = await compareSnapshot(s.id); return `會回到「${s.label}」（${when(s.at)}）：\n${bullets([`${d.changed.length} 筆改回當時的樣子`, `${d.missing.length} 筆已經不在的放回來`, d.added.length && `那之後新增的 ${d.added.length} 筆${a.removeNew ? '移到垃圾桶' : '留著不動'}`])}`; },
  run: async (a) => { const s = await pick(a.snapshotId), r = await restoreSnapshot(s.id, a); return { message: `回到「${r.label}」了：改回 ${r.changed} 筆、放回 ${r.back} 筆${r.removed ? `、移走 ${r.removed} 筆` : ''}。`, data: r }; } });
