// 流程（自動化）這種物件：和筆記、待辦一樣存在物件庫，所以搜尋、復原、版本、匯出都通用。
import { defineKind } from '../core/registry.mjs';
import { blankFlow } from './model.mjs';
import { nextRuns, describeTrigger } from './triggers.mjs';

const PLAIN = ['title', 'icon'];                                                    // 這幾個由物件外殼決定，不要被預設值蓋掉
const defaults = (data = {}) => { const f = blankFlow(data); for (const k of PLAIN) if (data[k] === undefined && k !== 'icon') delete f[k]; return f; };

defineKind({
  kind: 'flow', name: '自動化', icon: 'workflow', color: 'cheese', shared: true,
  route: (o) => '#/flow/edit/' + o.id,
  when: (o) => { if (!o.enabled) return null; try { return nextRuns(o, { count: 1 })[0] || null; } catch { return null; } },
  text: (o) => [o.title, o.desc, ...(o.nodes || []).map((n) => n.name)].filter(Boolean).join('\n'),
  sub: (o) => { try { return `${describeTrigger(o.trigger)}${o.enabled ? '' : '・已暫停'}`; } catch { return ''; } },
  defaults
});
