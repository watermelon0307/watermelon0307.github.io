// 芝芝用的：工作回放、看版本、回到之前的樣子、留一個還原點。整個芝芝回到還原點用 snapshot_restore（在流程的備份節點裡）。
import { store } from '../../core/store.mjs';
import { versionsByTime } from './past.mjs';
import { lookBack } from './ask.mjs';
import { titleOf, kindInfo, canShareWithAI } from '../../core/registry.mjs';
import { today, addDays, diffDays, startOfWeek, endOfMonth, ymd, timeOf, fmtRelDay, fmtDate, fmtDuration, hm } from '../../core/time.mjs';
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

// ---------- 工作回放 ----------
const DATE = { type: 'string', pattern: '^\\d{4}-\\d\\d-\\d\\d$' }, DOES = { event: '日程', done: '做完', add: '新增', edit: '改過', gone: '刪掉' }, doing = (r) => (r.what === 'time' ? (r.focus ? '專注' : '記下的時間') : DOES[r.what]);
const spanOf = ({ date, from, to } = {}) => { const [a, b] = [date || from || today(), date || to || from || today()].sort(), T = today(); return [a, b > T ? T : b]; };
function tellDay(day, rows, { sumOf, sayOf, touched }) {
  const own = rows.filter((r) => !touched(r)), line = (r) => `・${r.at ? timeOf(r.at) : r.allDay ? '整天' : '　　'}　${r.what === 'done' ? `做完「${r.title}」` : r.what === 'time' ? `${r.focus ? '專注' : '記下'} ${fmtDuration(r.minutes)}${r.title === '專注' ? '' : '：' + r.title}` : r.title}`;
  const kept = ['add', 'edit', 'gone'].map((w) => { const l = [...new Set(rows.filter((r) => r.what === w).map((r) => r.title).filter(Boolean))]; return l.length && `${DOES[w]}：${l.slice(0, 4).map((x) => `「${x}」`).join('')}${l.length > 4 ? `等 ${l.length} 筆` : ''}`; }).filter(Boolean);
  return [`${fmtDate(day)}：${sayOf(sumOf(rows)) || '沒有留下紀錄'}`, ...own.slice(0, 14).map(line), own.length > 14 && `還有 ${own.length - 14} 件，打開時光機看完整的。`, ...kept].filter(Boolean).join('\n');
}
// 兩週以內每天一句，兩個月以內每週一句，更長的每個月一句
function tellSpan(from, to, days, { sumOf, sayOf, most }) {
  const rows = [...days.values()].flat(), top = most(rows), long = diffDays(from, to), step = long < 14 ? 1 : long < 62 ? 7 : 30, lines = [];
  for (let d = from; d <= to;) { const end = step === 1 ? d : [step === 7 ? addDays(startOfWeek(d), 6) : endOfMonth(d), to].sort()[0], l = [...days].filter(([x]) => x >= d && x <= end).flatMap(([, r]) => r), say = sayOf(sumOf(l), { all: false }); if (say) lines.push(`・${fmtDate(d, { week: step === 1 })}${end > d ? `到 ${fmtDate(end, { week: false })}` : ''}　${say}`); d = addDays(end, 1); }
  return [`${fmtDate(from, { week: false })}到 ${fmtDate(to, { week: false })}：${sayOf(sumOf(rows)) || '沒有留下紀錄'}`, top.length && `時間花最多：${top.map((x) => `${x.title} ${fmtDuration(x.minutes)}`).join('、')}`, ...lines].filter(Boolean).join('\n');
}

export const historyTools = [
  // 不叫 look_back：回憶館有一支同名的，翻的是回憶
  { name: 'replay_day', title: '工作回放', icon: 'history', perm: 'read', keywords: '回放 做了什麼 在忙什麼 那一天 工作紀錄 時光機', desc: '看某一天或某段日子做過什麼：日程、做完的待辦、專注與記下的時間、新增／改過／刪掉的東西，照時間排好。date 是一天；from、to 是一段；都不寫就是今天。timeFrom、timeTo（HH:MM）只看那天的一段。照發生過的說，不要打分數或評價。',
    params: { type: 'object', properties: { date: { ...DATE, description: '哪一天，YYYY-MM-DD' }, from: { ...DATE, description: '從哪一天' }, to: { ...DATE, description: '到哪一天' }, timeFrom: { type: 'string', description: 'HH:MM' }, timeTo: { type: 'string', description: 'HH:MM' } } }, brief: (a) => { const [d, e] = spanOf(a); return `看${d === e ? fmtRelDay(d) : `${fmtDate(d, { week: false })}到 ${fmtDate(e, { week: false })}`}做了什麼`; },
    match: (t, c) => { const r = lookBack(t, c), { from, to, ...part } = r || {}; return r && { args: { ...(from === to ? { date: from } : { from, to }), ...part }, score: 0.94 }; },
    async run(a = {}, ctx) {
      const [from, to] = spanOf(a); if (from > today()) throw new Error('那一天還沒到，還沒有東西可以看。'); const [m, { readIndex, flushKeep }] = await Promise.all([import('./replay.mjs'), import('./keep.mjs')]); await flushKeep().catch(() => {});
      const days = m.collect(from, to, await readIndex(), ctx?.source === 'ai' ? { ok: canShareWithAI } : {}), one = from === to, open = `#/history${one ? '' : '/week'}${from === today() ? '' : '?day=' + from}`;
      if (!one) return { message: tellSpan(from, to, days, m), data: [...days].sort().map(([date, l]) => ({ date, ...m.sumOf(l) })), open };
      const at = (r) => (r.at ? timeOf(r.at) : ''), rows = (days.get(from) || []).filter((r) => !a.timeFrom || (at(r) >= a.timeFrom && (!a.timeTo || a.timeTo <= a.timeFrom || at(r) < a.timeTo)));
      return { message: tellDay(from, rows, m), data: rows.slice(0, 80).map((r) => ({ time: at(r), what: doing(r), title: r.title, ...(r.minutes && { minutes: r.minutes }) })), ids: [...new Set(rows.filter((r) => r.o.kind !== 'session' && r.what !== 'gone').map((r) => r.o.id))].slice(0, 12), open };
    } },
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
