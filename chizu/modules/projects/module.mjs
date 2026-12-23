import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

const S = (title, extra) => ({ type: 'string', title, ...extra }), LIST = (title, items) => ({ type: 'array', title, items }), obj = (properties, required) => ({ type: 'object', properties, ...(required && { required }) }), DATE = '日期，寫成 YYYY-MM-DD', TEMPLATE = S('範本', { enum: ['軟體開發', '遊戲製作', '影片企劃', '讀書計畫', '搬家', '活動籌備', '論文'] });
const TASK = obj({ title: S('要做什麼'), due: S(`期限，${DATE}`), start: S(`哪天開始，${DATE}`), estimate: { type: 'integer', title: '預估幾分鐘', minimum: 1 }, assignee: S('負責人'), priority: S('重要性', { enum: ['low', 'normal', 'high', 'critical'] }), note: S('備註'), parent: S('母項的標題'), after: LIST('要先做完的任務標題', { type: 'string' }), milestone: { type: 'boolean', title: '是里程碑（重要的日子，不是一件工作）' } }, ['title']);
const heavy = () => import('./tools.mjs'), T = (name, title, perm, icon, desc, params, more = {}) => ({ name, title, perm, icon, desc, params, ...more, run: async (a) => (await heavy()).run[name](a), match: async (t) => (await heavy()).match[name]?.(t) || null, ...(perm === 'update' && { preview: async (a) => (await heavy()).preview[name]?.(a) }) });

export default defineModule({
  id: 'projects', name: '專案', en: 'Projects', icon: 'kanban', tint: 'caramel', group: 'core', order: 6, base: import.meta.url, desc: '看板、甘特、時間軸等十二種視圖', keywords: '看板 kanban 甘特 里程碑 進度 範本 時間軸 專案管理',
  tools: [
    T('create_project', '建立專案', 'create', 'kanban', '建立一個專案，可以同時放進任務或套用範本。使用者說「我要準備搬家」「幫我規劃一場活動」這種有很多步驟、會持續好幾天的事時用。只有一件事請用 create_task。', obj({ title: S('專案名稱'), desc: S('想做到什麼'), start: S(`開始，${DATE}`), due: S(`期限，${DATE}`), template: TEMPLATE, tasks: LIST('任務', TASK) }, ['title']), { keywords: '新專案 規劃 計畫', brief: (a) => [`專案「${a.title || ''}」`, a.template && `套用「${a.template}」`, a.tasks?.length && `${a.tasks.length} 件任務`, a.due && `期限 ${a.due}`].filter(Boolean).join('・') }),
    T('add_project_tasks', '在專案裡加任務', 'create', 'list-checks', '在已經有的專案裡加一件或好幾件任務。after 寫要先做完的任務，甘特圖就會有相依。', obj({ project: S('專案名稱或編號'), tasks: LIST('任務', TASK), column: S('放在哪一欄（不寫就是第一欄）') }, ['project', 'tasks']), { keywords: '加任務 拆成任務', bulk: (a) => a.tasks?.length || 1, brief: (a) => `${a.project}：${(a.tasks || []).slice(0, 3).map((t) => t.title || t).join('、')}${a.tasks?.length > 3 ? ` 等 ${a.tasks.length} 件` : ''}` }),
    T('move_task', '把任務移到另一欄', 'update', 'arrow-right', '把專案看板上的任務移到另一欄，例如從「待處理」移到「進行中」。移到算完成的欄就會打勾。', obj({ task: S('任務的標題或編號'), column: S('要移到哪一欄'), project: S('專案（標題重複時才需要）') }, ['task', 'column']), { keywords: '看板 狀態 拖到' }),
    T('project_status', '看專案進度', 'read', 'gauge', '專案做到哪裡、下一個期限、過期和卡住的事。不給 project 就看全部，並說出哪個需要注意。', obj({ project: S('專案名稱或編號') }), { keywords: '進度 狀況 落後 卡住 還剩多少' }),
    T('project_report', '整理專案進度報告', 'read', 'file-text', '把一段時間內做完的、接下來要做的、要注意的整理成報告。save 為 true 時存成筆記。', obj({ project: S('專案名稱或編號'), days: { type: 'integer', title: '看最近幾天，0 是從頭到現在', minimum: 0, default: 7 }, save: { type: 'boolean', title: '存成筆記' } }, ['project']), { keywords: '週報 月報 回報' }),
    T('apply_project_template', '在專案裡套用範本', 'update', 'copy', '把一整套範本任務（含先後順序和里程碑）放進已經有的專案，日期照開始和期限自動排。', obj({ project: S('專案名稱或編號'), template: TEMPLATE, start: S(`從哪天開始，${DATE}`), due: S(`做到哪天，${DATE}`) }, ['project', 'template']), { keywords: '範本 模板' })
  ],
  commands: [
    { id: 'projects.new', title: '建立專案', icon: 'kanban', keywords: '新專案 規劃', run: () => go('#/projects/new') },
    { id: 'projects.care', title: '哪個專案需要看一下', icon: 'gauge', keywords: '進度 落後 卡住 過期', run: () => go('#/projects') }
  ],
  widgets: [{ id: 'projects.one', title: '一個專案', desc: '做到哪裡、接下來三件事', icon: 'kanban', sizes: ['s', 'm'], load: () => import('./widgets.mjs').then((m) => m.One) }]
});
