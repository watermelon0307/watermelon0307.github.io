// 芝芝用的：看版本、回到之前的樣子、留一個還原點。整個芝芝回到還原點用 snapshot_restore（在流程的備份節點裡）。
import { store } from '../../core/store.mjs';
import { versionsByTime } from './past.mjs';
import { titleOf, kindInfo } from '../../core/registry.mjs';
import { today, addDays, ymd, timeOf, fmtRelDay, hm } from '../../core/time.mjs';
import { has, same as alike } from '../../core/find.mjs';

const at = (iso) => `${fmtRelDay(ymd(new Date(iso)))} ${timeOf(iso)}`, clean = (s) => String(s || '').trim().replace(/^[「『"]|[」』"]$/g, '');
function find({ id, title }) {
  if (id) { const o = store.peek(id); if (!o) throw new Error('找不到這一個，它可能已經永久刪除了'); return o; } const q = clean(title).toLowerCase(); if (!q) throw new Error('要說是哪一個');
  const all = [...store.everything(), ...store.everything({ trash: true })].filter((o) => titleOf(o)), same = all.filter((o) => alike(titleOf(o), q)), like = same.length ? same : all.filter((o) => has(titleOf(o), q)); if (!like.length) throw new Error(`找不到「${title}」`);
  if (like.length > 1) throw new Error(`有 ${like.length} 個符合「${title}」，說清楚是哪一個：${like.slice(0, 5).map((o) => `${titleOf(o)}（${kindInfo(o.kind).name}）`).join('、')}`); return like[0];
}
// 還原到哪一版：指定編號、指定日期（那天結束時的樣子），都沒說就是上一版
async function target(a) {
  const o = find(a); if (a.day) { const { statesOn } = await import('./past.mjs'), s = (await statesOn(o.id, a.day)).after; if (!s.data) throw new Error(s.exact ? `${fmtRelDay(a.day)}的時候還沒有「${titleOf(o)}」` : `${fmtRelDay(a.day)}沒有留下「${titleOf(o)}」的樣子`); return { o, data: s.data, at: s.at, say: s.exact ? `${fmtRelDay(a.day)}結束時` : `最接近的一份（${at(s.at)}）` }; }
  const l = await versionsByTime(o.id), v = a.versionId ? l.find((x) => String(x.key) === String(a.versionId)) : l[0]; if (!v) throw new Error(`「${titleOf(o)}」還沒有之前的版本`); return { o, data: v.data, at: v.at, say: at(v.at) };
}
const obj = (more = {}) => ({ type: 'object', properties: { id: { type: 'string', description: '物件 id' }, title: { type: 'string', description: '沒有 id 時用標題找' }, ...more } });
const DAYS = { 昨天: -1, 前天: -2, 大前天: -3, 上週: -7, 上星期: -7, 上禮拜: -7, 一週前: -7, 三天前: -3, 兩天前: -2 };
function dayIn(s) { if (s in DAYS) return addDays(today(), DAYS[s]); const n = /^(\d{1,2})\s*天前$/.exec(s); if (n) return addDays(today(), -n[1]); const m = /^(\d{1,2})[\/月](\d{1,2})[日號]?$/.exec(s); if (!m) return ''; const y = +today().slice(0, 4), d = (yy) => `${yy}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`; return d(y) <= today() ? d(y) : d(y - 1); }

export const historyTools = [
  { name: 'list_versions', title: '看版本紀錄', icon: 'history', perm: 'read', keywords: '版本 歷史 之前 時光機', desc: '列出一個東西留過的版本：編號、時間、原因、名字', params: obj({ limit: { type: 'integer', minimum: 1, maximum: 80 } }), brief: (a) => `看「${clean(a.title) || titleOf(store.peek(a.id)) || '它'}」的版本`,
    match: (t) => { const m = /^(?:看看?|列出|打開|查看?)?(.{1,40}?)的(?:版本紀錄|歷史版本|版本歷史|修改紀錄|版本)$/.exec(t.trim()); return m ? { args: { title: clean(m[1]) }, score: 0.86 } : null; },
    async run(a) { const o = find(a), l = (await versionsByTime(o.id)).slice(0, a.limit || 20); return { message: l.length ? `「${titleOf(o)}」留了 ${l.length} 版：\n${l.map((v) => `・${at(v.at)}　${v.label || (v.reason === '每天' ? '那天改之前' : v.reason)}`).join('\n')}` : `「${titleOf(o)}」還沒有之前的版本。`, ids: [o.id], data: l.map((v) => ({ versionId: v.key, at: v.at, reason: v.reason, label: v.label })) }; } },
  // 不叫 restore_version：筆記模組有一支同名、只管筆記的，後登錄的會蓋掉先登錄的
  { name: 'restore_object_version', title: '回到之前的樣子', icon: 'undo-2', perm: 'update', always: true, keywords: '版本 還原 復原 回到 時光機', desc: '把任何一種東西（筆記、待辦、日程、專案…）改回之前的樣子。給 day（YYYY-MM-DD）是那天結束時的樣子，給 versionId 是指定那一版，都沒給就是上一版。會先留一份現在的',
    params: obj({ versionId: { type: 'string', description: 'list_versions 給的編號' }, day: { type: 'string', description: 'YYYY-MM-DD' } }), brief: (a) => `「${clean(a.title) || titleOf(store.peek(a.id)) || '它'}」回到${a.day ? fmtRelDay(a.day) : '之前的樣子'}`,
    match: (t) => { const m = /^(?:請|幫我)?把(.{1,40}?)(?:還原|回復|恢復|改回|退回|回)(?:到|成)?(.{2,6}?)(?:的?(?:樣子|版本|時候|內容))?$/.exec(t.trim()), day = m && dayIn(m[2].trim()); return m && (day || /^(?:上一版|前一版|之前)$/.test(m[2].trim())) ? { args: { title: clean(m[1]), ...(day && { day }) }, score: 0.9 } : null; },
    async preview(a) { const { o, data, say } = await target(a), { compare } = await import('./words.mjs'), d = compare(o, data), rows = d.rows.map((r) => ({ title: r.label, before: r.words ? r.words.filter((w) => w.op !== 'add').map((w) => w.text).join('').slice(0, 200) : r.before, after: r.words ? r.words.filter((w) => w.op !== 'del').map((w) => w.text).join('').slice(0, 200) : r.after })); if (d.blocks) { const { summarizeDiff } = await import('../../text/diff.mjs'); rows.push({ title: '內容', before: '現在的內容', after: `${say}的內容（${summarizeDiff(d.blocks).text}）` }); } return rows.length ? rows : `「${titleOf(o)}」現在就是${say}的樣子。`; },
    async run(a) { const { o, data, say } = await target(a), { bringBack } = await import('./past.mjs'); await bringBack(o.id, data); return { message: `「${titleOf(data)}」回到${say}的樣子了，剛才那一版也留著。`, ids: [o.id] }; } },
  { name: 'create_restore_point', title: '留一個還原點', icon: 'bookmark', perm: 'create', keywords: '還原點 快照 備份 時光機 記下', desc: '記下整個芝芝現在的樣子，之後可以全部回來', params: { type: 'object', properties: { label: { type: 'string', description: '名稱，例如「大整理之前」' } } }, brief: (a) => `留還原點「${a.label || '現在'}」`,
    match: (t) => { const m = /^(?:請|幫我)?(?:留|建立|做|存|記|加)(?:一?個|下)?還原點(?:[，,：:\s]*(?:叫做?|名稱是?)?\s*(.{1,30}))?$/.exec(t.trim()); return m ? { args: m[1] ? { label: clean(m[1]) } : {}, score: 0.95 } : null; },
    async run(a) { const { makePoint, dropPoint } = await import('./points.mjs'), p = await makePoint(clean(a.label) || `${fmtRelDay(today())} ${hm()}`); return { message: `留好還原點「${p.label}」，記下了 ${p.count} 筆。`, data: { id: p.id, label: p.label, count: p.count }, open: '#/history/points', undo: () => dropPoint(p.id) }; } }
];
