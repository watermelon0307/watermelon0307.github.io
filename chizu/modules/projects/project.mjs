// 一個專案：上面是名字、做到哪裡、還有幾天；下面主要是任務（十二種視圖），其他分頁放里程碑、筆記與檔案、分析、紀錄。
import { html, useState, useEffect, useMemo } from '../../core/lib.mjs';
import { Page, Icon, IconBtn, Btn, EditText, Empty, Seg, pickIcon, cx, useAsync } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePlace } from '../../ai/context.mjs';
import { titleOf, iconOf, isOn } from '../../core/registry.mjs';
import { go, usePane } from '../../core/router.mjs';
import { ViewHost } from '../../views/index.mjs';
import { tasksOf, statsOf, healthOf, needsLook, leftText } from './data.mjs';
import { projectSource, viewsOf, saveViews } from './source.mjs';
import { Track, Health, stateItems } from './parts.mjs';
import { TaskPanel, setHost, openTask } from './detail.mjs';
import { openInfo, openAdd, openTemplates } from './create.mjs';
import { openColumns } from './columns.mjs';
import { openReport } from './report.mjs';
import { Milestones } from './milestones.mjs';
import { Notes, openWall } from './notes.mjs';
import { Log } from './log.mjs';
import { Analysis } from './analysis.mjs';

const TABS = [['', '任務'], ['milestones', '里程碑', Milestones], ['notes', '筆記與檔案', Notes], ['analysis', '分析', Analysis], ['log', '紀錄', Log]];
export function Missing({ p }) { return html`<${Page} title="專案" back=${() => go('#/projects')}><${Empty} icon="kanban" title=${p ? `「${titleOf(p)}」在垃圾桶裡` : '找不到這個專案'} text=${p ? '' : '可能已經刪掉了，或是連結不完整。'} action=${p?.kind === 'project' ? html`<${Btn} onClick=${() => { const at = p.deletedAt; store.restore([p.id, ...store.all('task', { trash: true }).filter((t) => t.projectId === p.id && Math.abs(Date.parse(t.deletedAt) - Date.parse(at)) < 5000).map((t) => t.id)]); }}>救回來</${Btn}>` : html`<${Btn} onClick=${() => go('#/projects')}>看所有專案</${Btn}>`} /></${Page}>`; }

export function ProjectPage({ p, tab, query }) {
  const pane = usePane(), narrow = pane.size === 'narrow', wide = pane.width >= 1080, list = tasksOf(p.id), s = statsOf(p, list), h = healthOf(p, s), [open, setOpen] = useState(null), Tab = TABS.find((t) => t[0] === tab)?.[2], beside = wide && !Tab;
  useEffect(() => setHost((pid, id) => { if (pid !== p.id || !beside) return false; setOpen(id); return true; }), [beside, p.id]); useEffect(() => { if (query.t) openTask(p.id, query.t); }, [query.t]); useEffect(() => { if (!beside) setOpen(null); }, [beside]);
  usePlace?.({ title: `專案「${titleOf(p)}」`, ids: open ? [p.id, open] : [p.id] });
  const title = html`<h1 class="pj-t"><button type="button" aria-label="換圖示" style=${p.color ? { '--tc': p.color } : undefined} onClick=${async (e) => { const icon = await pickIcon(e.currentTarget, p.icon); if (icon) store.update(p.id, { icon }, { label: '換圖示' }); }}><${Icon} n=${iconOf(p)} /></button><${EditText} class="pj-tn" value=${p.title} placeholder="未命名" onSave=${(t) => store.update(p.id, { title: t || '未命名' }, { label: '改名' })} /></h1>`;
  const sub = html`<button type="button" class="pj-sum" aria-label="專案資訊" onClick=${() => openInfo(p)}><${Track} s=${s} /><b>${s.total ? `${s.done}/${s.total} 完成` : '還沒有任務'}</b>${s.left !== null && p.status !== 'done' && html`<span class=${s.left < 0 ? 'is-bad' : ''}>${leftText(s.left)}</span>`}${needsLook(h) && s.left !== null && s.left >= 0 ? html`<${Health} h=${h} />` : ''}${!narrow && p.desc && html`<span class="pj-desc">${p.desc}</span>`}</button>`;
  const more = () => [{ label: '專案資訊', icon: 'pencil-simple', run: () => openInfo(p) }, { label: '看板的欄', icon: 'columns', run: () => openColumns(p.id) }, { label: '套用範本', icon: 'copy', run: () => openTemplates(p) }, { label: '進度報告', icon: 'file-text', run: () => openReport(p) }, isOn('calendar') && { label: '算算哪天做得完', icon: 'hourglass', run: () => import('../calendar/open.mjs').then((m) => m.openExtra('deadline', { project: p.id })) }, p.work && isOn('creator') && { label: '到創作工坊', icon: 'palette', run: () => go('#/creator/w/' + p.id) }, isOn('sticky') && { label: '便利貼牆', icon: 'sticker', run: () => openWall(p) }, '-', ...stateItems(p, { after: () => go('#/projects') })];
  return html`<${Page} class=${cx('pj-page', beside && open && 'has-panel')} wide flush=${!Tab} title=${title} sub=${sub} back=${() => go('#/projects')} more=${more} actions=${!Tab && (narrow ? html`<${IconBtn} n="plus" label="新增任務" onClick=${() => openAdd(p)} />` : html`<${Btn} kind="primary" size="s" icon="plus" onClick=${() => openAdd(p)}>新增任務</${Btn}>`)}
    tabs=${html`<${Seg} size="s" block=${narrow} label="專案分頁" value=${TABS.some((t) => t[0] === tab) ? tab : ''} onChange=${(v) => go('#/projects/' + p.id + (v ? '/' + v : ''), { replace: true })} options=${TABS.map(([v, label]) => ({ v, label }))} />`}>
    ${Tab ? html`<div class="pj-body"><${Tab} p=${p} list=${list} s=${s} /></div>` : html`${p.work && isOn('creator') && html`<${Drawn} p=${p} />`}<div class="pj-work"><${Work} p=${p} v=${query.v} empty=${!list.length} />${beside && open && html`<${TaskPanel} projectId=${p.id} id=${open} onOpen=${setOpen} onClose=${() => setOpen(null)} />`}</div>`}</${Page}>`;
}
/** 這個專案是創作工坊的作品：分鏡和動畫總共做到哪，也在這裡看得到 */
function Drawn({ p }) { const [m] = useAsync(() => import('../story/progress.mjs'), []); return m ? html`<${m.Making} workId=${p.id} />` : null; }
function Work({ p, v, empty }) {
  const source = projectSource(p.id), views = useMemo(() => viewsOf(p, source), [p.views, p.columns, p.id]), last = settings.get('projects.views', {})[p.id], active = views.some((x) => x.id === v) ? v : views.some((x) => x.id === last) ? last : views[0].id;
  const pick = (id) => { settings.set('projects.views', { ...settings.peek('projects.views', {}), [p.id]: id }); if (v) go('#/projects/' + p.id, { replace: true }); };
  return html`<${ViewHost} source=${source} views=${views} activeId=${active} onActive=${pick} onViews=${(list, o) => saveViews(p.id, list, o)} more=${[{ label: '看板的欄', icon: 'columns', run: () => openColumns(p.id) }]} empty=${empty ? html`<${Empty} small icon="kanban" title="還沒有任務" text="直接新增，或從範本開始。" action=${html`<${Btn} onClick=${() => openTemplates(p)}>套用範本</${Btn}>`} />` : undefined} />`;
}
