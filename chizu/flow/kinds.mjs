// 流程（自動化）這種物件：和筆記、待辦一樣存在物件庫，所以搜尋、復原、版本、匯出都通用。
// 開機就要登記，所以這裡不載入模型與排程；triggers.mjs 載入時會自己接上來（link）。
import { defineKind } from '../core/registry.mjs';

let F = null;                                                                       // { blankFlow, nextRuns, describeTrigger }
export const link = (api) => { F = api; };
const PLAIN = ['title', 'icon'];                                                    // 這幾個由物件外殼決定，不要被預設值蓋掉
const defaults = (data = {}) => { if (!F) return { desc: '', icon: 'workflow', version: '1.0.0', enabled: false, executionMode: 'approval', trigger: { type: 'manual' }, nodes: [], variables: [], permissions: [], granted: [], ...data }; const f = F.blankFlow(data); for (const k of PLAIN) if (data[k] === undefined && k !== 'icon') delete f[k]; return f; };

defineKind({
  kind: 'flow', name: '自動化', icon: 'workflow', color: 'cheese', shared: true,
  route: (o) => '#/flow/edit/' + o.id,
  when: (o) => { if (!o.enabled || !F) return null; try { return F.nextRuns(o, { count: 1 })[0] || null; } catch { return null; } },
  text: (o) => [o.title, o.desc, ...(o.nodes || []).map((n) => n.name)].filter(Boolean).join('\n'),
  sub: (o) => { if (!F) return o.enabled ? '' : '已暫停'; try { return `${F.describeTrigger(o.trigger)}${o.enabled ? '' : '・已暫停'}`; } catch { return ''; } },
  defaults
});
