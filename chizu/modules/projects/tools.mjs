// 專案的工具。這裡只有定義（開機就載入），資料和規則在用到時才載入。
import { loadDraft as D } from '../calendar/draft-loader.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, addDays, diffDays, fmtRelDay, fmtShort, fmtDuration } from '../../core/time.mjs';

const P = () => import('./data.mjs');
const S = (title, more) => ({ type: 'string', title, ...more }), L = (title, items = { type: 'string' }) => ({ type: 'array', items, title });
const pick = { id: S('專案編號'), query: S('名稱（沒有編號時用名稱找）') };
const live = () => store.all('project', { archived: false });
export function findOne(a) {
  if (a.id) { const p = store.peek(a.id); if (p?.kind === 'project' && !p.deletedAt) return p; throw new Error('找不到這個專案'); }
  const q = String(a.query || '').trim().toLowerCase(), l = live(); if (!q && l.length === 1) return l[0]; if (!q) throw new Error('要說是哪一個專案');
  const hit = l.find((p) => titleOf(p).toLowerCase() === q) || l.filter((p) => titleOf(p).toLowerCase().includes(q) || q.includes(titleOf(p).toLowerCase())).sort((x, y) => titleOf(y).length - titleOf(x).length)[0]; if (!hit) throw new Error(`找不到叫「${a.query}」的專案`); return hit;
}
// 句子裡提到哪個專案：名字要整個出現，或至少對上前面四個字
const said = (text) => { const s = text.toLowerCase(); return live().map((p) => { const n = titleOf(p).toLowerCase(), k = n.replace(/(計畫|專案|project)$/i, '').trim(); return { p, n: s.includes(n) ? n.length + 10 : k.length >= 2 && s.includes(k) ? k.length : 0 }; }).filter((x) => x.n).sort((a, b) => b.n - a.n)[0]?.p; };
const dueIn = async (t, ctx) => { const x = (await D()).readLine(t + ' 交', ctx).items[0]?.args; return x?.due || x?.date || null; };
const STEP = { type: 'array', title: '要做的事', items: { type: 'object', properties: { title: S('事情'), due: S('哪天前', { description: 'YYYY-MM-DD' }), estimate: { type: 'integer', title: '大約幾分鐘' }, stage: S('放在哪個階段') } } };
const steps = (l = []) => l.map((x) => (typeof x === 'string' ? { title: x } : x)).filter((x) => x?.title);
const brief = (p, m) => { const pr = m.progressOf(p); return { id: p.id, 名稱: titleOf(p), 狀態: m.statusOf(p).name, 期限: p.due || undefined, 進度: `${pr.done}/${pr.total}`, 過期: pr.late || undefined, 下一步: m.nextOf(p)[0] ? titleOf(m.nextOf(p)[0]) : undefined }; };

/** 幫專案排步驟：有接 AI 就照專案的說明想，沒有就套最像的範本。回傳 { list:[{title,due,start,estimate}], by, name } */
export async function planFor({ title, desc, start, due, template, have = [], context }) {
  const m = await P(), from = start && start > today() ? start : today(), end = due && due > from ? due : null;
  try {
    const { complete } = await import('../../ai/agent.mjs'), days = end ? diffDays(from, end) : null;
    const r = await complete({ area: 'plan', use: 'write', json: true, system: '把專案拆成具體、做得到、照先後順序的待辦。每件是一個動作，18 個字以內，用台灣用語。第一件要今天就能開始。只回 JSON 陣列，每項 {"title":"","at":0到1（在整段時間的哪裡做完，最後一件是 1）,"hours":大約幾小時}。', prompt: `專案：${title}${desc ? '\n說明：' + desc : ''}${context ? '\n' + context : ''}\n從 ${from} 開始${end ? `，${end} 截止（共 ${days} 天）` : '，沒有期限'}${have.length ? '\n已經有的（不要重複）：\n' + have.map((x) => '- ' + x).join('\n') : ''}\n拆成 5 到 12 件。`, maxTokens: 1200 });
    const l = (Array.isArray(r) ? r : r?.steps || r?.tasks || []).filter((x) => x?.title && !have.includes(x.title)); if (l.length) return { list: m.schedule(l, { start: from, due: end }), by: 'ai' };
  } catch (e) { if (e.code !== 'none') throw e; }
  const tp = m.TEMPLATES.find((t) => t.id === template) || m.guessTemplate(title), l = (tp?.steps || [['寫下做完時會是什麼樣子', 0.05, 0.5], ['列出需要的東西和人', 0.12, 0.5], ['做出最簡單的版本', 0.45, 4], ['給一個人看，記下意見', 0.6, 0.5], ['照意見修改', 0.9, 3], ['收尾，把結果放到找得到的地方', 1, 1]]).filter((s) => !have.includes(s[0])); return { list: m.schedule(l, { start: from, due: end }), by: 'rule', name: tp?.name };
}
const stepItems = (l) => l.map((t) => ({ title: t.title, sub: [t.due && fmtRelDay(t.due), t.estimate && fmtDuration(t.estimate)].filter(Boolean).join('・') || undefined, icon: 'check-circle' }));

async function patchOf(a) { const m = await P(), d = await D(), p = findOne(a), out = {}; if (a.title) out.title = a.title; if (a.desc !== undefined) out.desc = a.desc; for (const k of ['start', 'due']) if (a[k] !== undefined) out[k] = a[k] ? d.readDate(a[k]) : null; if (a.status) out.status = a.status; if (a.milestone?.title) out.marks = [...(p.marks || []), m.newMark(a.milestone.title, d.readDate(a.milestone.date) || p.due || addDays(today(), 7))]; return [p, out, m]; }

export const projectTools = [
  { name: 'create_project', title: '開新專案', icon: 'kanban', core: true, perm: 'create', keywords: '計畫 企劃 專題 一堆事 看板', takeAs: '專案', desc: '開一個專案，把有共同目標、要分很多步的事放在一起。tasks 可以直接帶要做的事；template 是 report 寫報告、event 辦活動、trip 旅行、move 搬家、make 做作品、app 做程式、learn 學東西（會排好步驟和日期）。只有一件事用 create_task。',
    params: { type: 'object', required: ['title'], properties: { title: S('名稱'), desc: S('說明'), start: S('開始', { description: 'YYYY-MM-DD' }), due: S('期限', { description: 'YYYY-MM-DD' }), template: S('套範本', { enum: ['report', 'event', 'trip', 'move', 'make', 'app', 'learn'] }), columns: L('看板的階段（最後一個是完成）'), tasks: STEP } },
    take: (o) => { const t = String(o.content || o.title || '').trim(); return t && t.length < 200 ? { title: t.split('\n')[0].slice(0, 60), ...(t.includes('\n') && { tasks: t.split('\n').slice(1).map((x) => ({ title: x.replace(/^[-*•\d.、)\s]+/, '').trim() })).filter((x) => x.title) }) } : null; },
    brief: (a) => [a.due && `${fmtRelDay(a.due)}截止`, a.tasks?.length && `${a.tasks.length} 件事`].filter(Boolean).join('・') || '專案',
    async match(text, ctx) {
      const s = text.trim().replace(/[。.]$/, ''), V = '^(?:請)?(?:幫我)?(?:開|建|建立|新增|做|弄|開始)(?:一個|個)?', a = new RegExp(V + '\\s*(?:新的?)?\\s*(?:專案|計畫案)[:：,，\\s]*(?:叫做?|名稱是?)?\\s*(.+)$').exec(s), b = !a && new RegExp(V + '\\s*(?:新的?)?(?:叫做?)?\\s*(.{1,40}?)的?專案(?:[，,、\\s]+(.+))?$').exec(s); if (!a && !b) return null;
      let title = (a || b)[1], tail = b?.[2] || ''; if (a) { const i = title.search(/[，,、\s]/); if (i > 0) { tail = title.slice(i + 1); } const d = tail && await dueIn(tail, ctx); if (d) title = title.slice(0, i); else tail = ''; }
      title = title.replace(/^[「『"]|[」』"]$/g, '').trim(); const due = tail && await dueIn(tail, ctx); return title ? { args: { title, ...(due && { due }) }, score: 0.94 } : null;
    },
    async run(a) {
      const m = await P(), d = await D(), due = a.due ? d.readDate(a.due) : null, start = a.start ? d.readDate(a.start) : null, tp = m.TEMPLATES.find((t) => t.id === a.template), list = steps(a.tasks).map((t) => ({ ...t, due: t.due ? d.readDate(t.due) : null })); if (!String(a.title || '').trim()) throw new Error('要給專案一個名稱');
      const p = m.createProject({ title: a.title.trim(), desc: a.desc || '', start, due, template: a.template, columns: a.columns, tasks: list.length ? list : tp ? m.schedule(tp.steps, { start: start || today(), due }) : [], icon: a.icon, color: a.color }), n = m.tasksOf(p.id).length;
      return { message: `開了專案「${titleOf(p)}」${p.due ? `，${fmtShort(p.due)} 截止` : ''}${n ? `，裡面有 ${n} 件事` : ''}`, ids: [p.id], open: '#/projects/' + p.id, data: brief(p, m) };
    } },
  { name: 'list_projects', title: '看專案', core: true, perm: 'read', keywords: '進度 有哪些專案', desc: '列出專案、進度和下一步。', params: { type: 'object', properties: { status: S('狀態', { enum: ['active', 'someday', 'paused', 'done', 'all'], default: 'active' }) } },
    match: (t) => (/^(我)?(現在|目前)?(有|在做)?(哪些|什麼|幾個)?(的)?專案(有哪些|列表|清單|進度|的進度)?[？?。]?$/.test(t.trim()) ? { args: {}, score: 0.94 } : null),
    async run({ status = 'active' }) { const m = await P(), l = live().filter((p) => status === 'all' || (p.status || 'active') === status); return { message: l.length ? `${status === 'all' ? '一共' : m.STATUS.find((s) => s.id === status).name + '的專案'}有 ${l.length} 個\n\n${l.map((p) => { const r = m.progressOf(p), n = m.nextOf(p)[0]; return `- **${titleOf(p)}** ${r.done}/${r.total}${m.leftText(p) ? `，${m.leftText(p)}` : ''}${r.late ? `，過期 ${r.late} 件` : ''}${n ? `\n  下一步：${titleOf(n)}` : ''}`; }).join('\n')}` : '沒有專案', ids: l.map((p) => p.id), data: l.map((p) => brief(p, m)) }; } },
  { name: 'project_report', title: '專案進度報告', core: true, perm: 'read', keywords: '進度 週報 做得怎麼樣 來得及嗎 還剩多少', desc: '說明一個專案做到哪裡：進度、照現在的速度哪天做完、最近做完的、卡住的、接下來要做的。save 為 true 時存成一篇筆記。', params: { type: 'object', properties: { ...pick, days: { type: 'integer', title: '看最近幾天', default: 7 }, save: { type: 'boolean', title: '存成筆記' } } },
    match(t) { const s = t.trim(); if (!/(進度|週報|報告|怎麼樣|怎樣|如何|來得及|還剩|剩多少|還要多久|做到哪)/.test(s)) return null; const p = said(s); return p ? { args: { id: p.id, ...(/(存成|寫成|做成|幫我寫).*(筆記|週報|報告)|^(幫我)?(寫|做).*週報/.test(s) && { save: true }) }, score: 0.93 } : null; },
    async run(a) {
      const m = await P(), p = findOne(a), md = m.reportOf(p, a.days || 7); if (!a.save) return { message: `**${titleOf(p)}**\n\n${md}`, ids: [p.id], open: '#/projects/' + p.id, data: brief(p, m) };
      const { mdToBlocks } = await import('../../fmt/md.mjs'), blocks = mdToBlocks(md).blocks, n = store.tx('寫進度報告', () => { const n = store.create('note', { title: `${titleOf(p)}進度 ${fmtShort(today())}`, blocks, tags: ['週報'] }); store.link(n.id, p.id, '屬於'); return n; }); return { message: `「${titleOf(n)}」寫好了，放在這個專案的資料裡`, ids: [n.id], open: '#/notes/' + n.id };
    } },
  { name: 'plan_project', title: '幫專案排步驟', core: true, perm: 'create', keywords: '拆解 規劃 步驟 時程 怎麼開始', desc: '把一個專案拆成有順序、有日期的待辦。steps 填了就照填的加；沒填會用範本或模型想。套用前會先給使用者看。', params: { type: 'object', properties: { ...pick, due: S('期限'), steps: STEP } }, bulk: (a) => steps(a.steps).length,
    async preview(a, ctx) { const p = findOne(a), l = steps(a.steps); if (!l.length) { const m = await P(), r = await planFor({ title: titleOf(p), desc: p.desc, start: p.start, due: a.due || p.due, template: p.template, have: m.tasksOf(p.id).map(titleOf) }); a.steps = r.list; return { text: `會在「${titleOf(p)}」加上這幾件`, items: stepItems(r.list) }; } return { text: `會在「${titleOf(p)}」加上這幾件`, items: stepItems(l) }; },
    match(t) { const s = t.trim(), m = /(排|規劃|拆|安排|計畫|分成|列出).*(步驟|時程|計畫|待辦|幾步|怎麼做)|(怎麼開始|從哪(裡|邊)開始)/.test(s) && said(s); return m ? { args: { id: m.id }, score: 0.9 } : null; },
    async run(a) { const m = await P(), d = await D(), p = findOne(a), l = steps(a.steps).length ? steps(a.steps) : (await planFor({ title: titleOf(p), desc: p.desc, start: p.start, due: a.due || p.due, template: p.template, have: m.tasksOf(p.id).map(titleOf) })).list; const ids = store.tx(`幫「${titleOf(p)}」加 ${l.length} 件事`, () => l.map((t) => m.addTask(store.peek(p.id), { title: t.title, due: t.due ? d.readDate(t.due) : null, start: t.start || null, estimate: t.estimate || null, ...(t.stage && { columnId: m.colsOf(p).find((c) => c.name === t.stage)?.id || m.colsOf(p)[0].id }) }).id)); return { message: `在「${titleOf(p)}」加了 ${l.length} 件事`, ids, open: '#/projects/' + p.id }; } },
  { name: 'update_project', title: '修改專案', core: true, perm: 'update', keywords: '改名 改期限 完成專案 暫停 先放著', desc: '改專案的名稱、說明、期限、狀態，或加一個里程碑（milestone）。只填要改的。', params: { type: 'object', properties: { ...pick, title: S('新的名稱'), desc: S('說明'), start: S('開始'), due: S('期限'), status: S('狀態', { enum: ['active', 'someday', 'paused', 'done'] }), milestone: { type: 'object', title: '加一個里程碑', properties: { title: S('名稱'), date: S('日期') } } } },
    async preview(a) { const [p, x, m] = await patchOf(a), N = { title: '名稱', desc: '說明', start: '開始', due: '期限', status: '狀態', marks: '里程碑' }, say = (k, v) => (!v || (Array.isArray(v) && !v.length) ? '沒有' : k === 'status' ? m.STATUS.find((s) => s.id === v)?.name : k === 'marks' ? v.map((y) => y.title).join('、') : k === 'start' || k === 'due' ? fmtRelDay(v) : String(v)); return { changes: Object.keys(x).map((k) => ({ title: titleOf(p), field: N[k], from: say(k, p[k]), to: say(k, x[k]) })) }; },
    async match(t, ctx) {
      const s = t.trim(), p = said(s); if (!p || !/專案|計畫/.test(s)) return null; const st = /(完成了?|結束了?|結案|做完了?)[。.]?$/.test(s) ? 'done' : /(暫停|先放著|擱置|先不做)/.test(s) ? 'paused' : /(重新開始|繼續做|恢復)/.test(s) ? 'active' : null; if (st) return { args: { id: p.id, status: st }, score: 0.92 };
      if (/(期限|截止|延到|延後到|改到)/.test(s)) { const due = await dueIn(s.replace(titleOf(p), '').replace(/專案|期限|截止|延後到|延到|改到|改成|把|的/g, ' '), ctx); if (due) return { args: { id: p.id, due }, score: 0.92 }; } return null;
    },
    async run(a) { const [p, x, m] = await patchOf(a); if (!Object.keys(x).length) throw new Error('沒有說要改什麼'); store.update(p.id, x, { label: `修改「${titleOf(p)}」` }); const n = store.peek(p.id); return { message: a.status ? `「${titleOf(n)}」標成${m.statusOf(n).name}` : `已更新「${titleOf(n)}」${x.due ? `，${fmtRelDay(x.due)}截止` : ''}`, ids: [p.id], open: '#/projects/' + p.id }; } },
  { name: 'delete_project', title: '刪除專案', core: true, perm: 'delete', keywords: '刪掉專案', desc: '把專案移到垃圾桶。tasks 為 true 時裡面的待辦一起移過去，沒填就留在待辦清單。', params: { type: 'object', properties: { ...pick, tasks: { type: 'boolean', title: '裡面的待辦一起刪' } } },
    async preview(a) { const m = await P(), p = findOne(a), n = m.tasksOf(p.id).length; return { text: `會移到垃圾桶${n ? (a.tasks ? `，裡面 ${n} 件待辦一起` : `，裡面 ${n} 件待辦會留在待辦清單`) : ''}`, items: [p.id] }; },
    match(t) { const p = /^(把)?.*(刪掉|刪除|移除)/.test(t) && /專案/.test(t) && said(t); return p ? { args: { id: p.id }, score: 0.92 } : null; },
    async run(a) { const p = findOne(a); await dropProject(p.id, !!a.tasks); return { message: `「${titleOf(p)}」移到垃圾桶了`, ids: [p.id] }; } }
];
export async function dropProject(id, withTasks) {
  const m = await P(), p = store.peek(id), l = m.tasksOf(id).map((t) => t.id);
  store.tx(`刪除專案「${titleOf(p)}」`, () => { if (withTasks) store.remove([id, ...l]); else { l.forEach((t) => store.update(t, { projectId: null, columnId: null }, { keepTime: true })); store.remove(id); } });
}
