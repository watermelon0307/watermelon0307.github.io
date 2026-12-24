// 一個作品：封面、一句話，接著是角色、世界、劇情、分鏡、素材、待辦、最近改了什麼。
import { html, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { today } from '../../core/time.mjs';
import { isTaskOpen, setTaskDone } from '../../core/agenda.mjs';
import { Btn, Check, ColorDots, Icon, Page, cx, pickFiles, toast } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Gone, Lazy } from '../home/life/kit.mjs';
import { openForm } from '../home/life/form.mjs';
import { savePhoto } from '../home/life/photo.mjs';
import { ShotThumb, StoryMap, stats } from '../story/thumb.mjs';
import { Line, Making } from '../story/progress.mjs';
import { finalText, isFinal } from '../story/final.mjs';
import { stageName } from '../story/stage.mjs';
import { AssetThumb } from '../assets/thumb.mjs';
import { LORE_TYPES, WORK_TYPES, assetsOf, castOf, chaptersOf, loreOf, loreType, mine, tasksOf, touched, typeOf, uid, workOf, workUrl } from './data.mjs';
import { CastRow, Cover, Part, Recent, WorkTabs } from './kit.mjs';
import { dropWork } from './home.mjs';

const TABS = { who: () => import('./bonds.mjs').then((m) => m.CastTab), world: () => import('./world.mjs').then((m) => m.WorldTab), design: () => import('./gdd.mjs').then((m) => m.DesignTab), rights: () => import('./rights.mjs').then((m) => m.RightsTab), story: async () => StoryTab, assets: () => import('../assets/shelf.mjs').then((m) => m.WorkShelf) };
export function WorkRoute({ path = [], query }) {
  const [id, tab, ...rest] = path, w = workOf(id); if (!w) return html`<${Gone} what="這個作品" home="#/creator" />`;
  return TABS[tab] ? html`<${Lazy} key=${tab} load=${TABS[tab]} w=${w} path=${rest} query=${query} />` : html`<${Overview} w=${w} />`;
}
/** 作品的每一頁共用同一個外框：返回、名稱、分頁 */
export function WorkPage({ w, tab, children, actions, more = [], class: c, ...p }) {
  const pane = usePane();
  return html`<${Page} title=${w.title} back=${() => pane.go(tab ? workUrl(w.id) : '#/creator', { replace: true })} tabs=${html`<${WorkTabs} w=${w} value=${tab} />`} actions=${actions} more=${() => [...(typeof more === 'function' ? more() : more), more.length ? '-' : null, ...workMenu(w, pane)].filter(Boolean)} class=${cx('cr', c)} ...${p}>${children}</${Page}>`;
}
const workMenu = (w, pane) => [
  { label: '編輯作品', icon: 'pencil-line', run: () => editWork(w) }, { label: w.cover ? '換封面' : '放封面', icon: 'image', run: () => pickCover(w) }, { label: '章節', icon: 'list-ordered', run: () => editChapters(w) },
  w.work.type !== 'game' && { label: '寫企劃書', icon: 'notebook-text', run: () => pane.go(workUrl(w.id, 'design')) }, { label: '在專案裡看', icon: 'kanban', run: () => pane.go('#/projects/' + w.id) }, '-', { label: '刪除', icon: 'trash-2', danger: true, run: () => dropWork(w, () => pane.go('#/creator', { replace: true })) }
].filter(Boolean);
export async function pickCover(w) { const [f] = await pickFiles({ accept: 'image/*' }) || []; if (!f) return; try { const p = await savePhoto(f, { max: 1400 }); store.update(w.id, { cover: p.blobId }, { label: '換封面' }); } catch (e) { toast(e.message, { tone: 'bad' }); } }
export const editWork = (w) => openForm({ title: '編輯作品', value: { title: w.title, desc: w.desc, type: w.work.type, color: w.color, now: w.work.now, era: w.work.era }, fields: [
  { id: 'title', label: '名稱', required: '作品要有名字' }, { id: 'desc', label: '一句話', type: 'area' }, { id: 'type', label: '這是', type: 'opts', options: WORK_TYPES.map((t) => ({ v: t.id, label: t.name, icon: t.icon })) },
  { id: 'now', label: '故事現在是哪一年', type: 'number', half: true, placeholder: '412', hint: '填了就能檢查年齡' }, { id: 'era', label: '紀年叫什麼', half: true, placeholder: '潮曆' }, { id: 'color', label: '顏色', type: 'node', render: ({ value, put }) => html`<${ColorDots} value=${value} onChange=${put} />` }
], save: ({ title, desc, color, type, now, era }) => store.update(w.id, { title, desc, color, icon: typeOf({ work: { type } }).icon, work: { ...store.peek(w.id).work, type, now, era: era || '' } }, { label: '編輯作品' }) });
/** 章節：角色關係依它看不同時期，劇情也用它分段 */
export const editChapters = (w) => openForm({ title: '章節', sub: '關係圖會照章節看好感怎麼變', value: { list: chaptersOf(w).map((c) => c.name).join('\n') }, fields: [{ id: 'list', label: '一行一章', type: 'area', rows: 6, placeholder: '序章\n第一章　退潮\n第二章　空白郵票' }], save: ({ list }) => {
  const old = chaptersOf(w), chapters = list.split('\n').map((l) => l.trim()).filter(Boolean).map((name, i) => ({ id: old.find((c) => c.name === name)?.id || (old[i] && !list.split('\n').some((l) => l.trim() === old[i].name) ? old[i].id : uid()), name }));   // 改名的那一章沿用原本的編號，關係才不會斷
  return store.update(w.id, { work: { ...store.peek(w.id).work, chapters } }, { label: '修改章節' });
} });

function Tasks({ w }) {
  const list = tasksOf(w.id).filter(isTaskOpen).sort((a, b) => (a.due || '9').localeCompare(b.due || '9')), [text, setText] = useState(''), all = tasksOf(w.id).length;
  const add = () => { const title = text.trim(); if (!title) return; store.create('task', { title, projectId: w.id, category: 'create' }, { label: '新增待辦' }); setText(''); };
  return html`<${Part} title="待辦" href=${'#/projects/' + w.id} note=${all ? `${all - list.length}/${all}` : ''}><ul class="cr-tasks">${list.slice(0, 5).map((t) => html`<li key=${t.id}><${Check} on=${false} label=${`完成 ${t.title}`} onChange=${() => { setTaskDone(t.id, true); toast(`完成「${t.title}」`, { undo: true }); }} /><a href=${'#/tasks/' + t.id}>${t.title}</a>${t.due && html`<small class=${t.due < today() ? 'is-late' : ''}>${+t.due.slice(5, 7)}/${+t.due.slice(8)}</small>`}</li>`)}</ul>
    <label class="cr-add"><${Icon} n="plus" /><input value=${text} placeholder="加一件要做的" aria-label="加一件要做的" onInput=${(e) => setText(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(); } }} onBlur=${add} /></label></${Part}>`;
}
function Overview({ w }) {
  const pane = usePane(), cast = castOf(w.id), world = loreOf(w.id), stories = mine('story', w.id), shots = mine('shots', w.id), assets = assetsOf(w.id), recent = touched(w.id, 7), t = typeOf(w);
  usePlace({ title: `作品「${w.title}」`, ids: [w.id], text: () => `${w.title}（${t.name}）：${w.desc || ''}\n角色：${cast.map((p) => `${p.title}（${p.line || p.job || ''}）`).join('、')}\n設定：${world.map((l) => l.title).join('、')}` });
  const makeStory = async (kind) => { const m = await import('../story/data.mjs'), o = m.create(kind, { workId: w.id, title: kind === 'story' ? w.title : `${w.title} 分鏡` }); pane.go(m.urlOf(o)); };
  return html`<${WorkPage} w=${w} tab=""><div class="cr-over">
    <aside class="cr-side"><button type="button" class="cr-face" aria-label=${w.cover ? '換封面' : '放封面'} onClick=${() => pickCover(w)}><${Cover} w=${w} /></button><div class="cr-about"><p class="cr-line">${w.desc || html`<button type="button" class="cr-ghost" onClick=${() => editWork(w)}>寫一句話，讓人知道這是什麼</button>`}</p><p class="cz-side">${[t.name, w.work.now && `現在是${w.work.era || ''} ${w.work.now} 年`, chaptersOf(w).length && `${chaptersOf(w).length} 章`].filter(Boolean).join('・')}</p></div></aside>
    <div class="cr-main">
      <${Part} title="角色" href=${workUrl(w.id, 'who')} note=${cast.length || ''} action=${cast.length > 1 && html`<${Btn} size="s" kind="plain" icon="waypoints" onClick=${() => pane.go(workUrl(w.id, 'who') + '/bonds')}>關係圖</${Btn}>`}>${cast.length ? html`<${CastRow} list=${cast.slice(0, 14)} end=${html`<${AddWho} w=${w} />`} />` : html`<div class="cr-cast"><${AddWho} w=${w} /></div>`}</${Part}>
      <${Part} title="世界" href=${workUrl(w.id, 'world')} note=${world.length || ''}>${world.length ? html`<ul class="cr-lore-s">${[...world].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 6).map((l) => html`<li key=${l.id}><a href=${'#/creator/lore/' + l.id}><${Icon} n=${loreType(l.type).icon} /><b>${l.title}</b><span>${l.brief}</span></a></li>`)}</ul>` : html`<div class="cr-starts">${['place', 'nation', 'event', 'item'].map(loreType).map((x) => html`<${Btn} key=${x.id} icon=${x.icon} onClick=${async () => { const m = await import('./world.mjs'); const o = await m.newLore(w.id, x.id); if (o?.id) pane.go('#/creator/lore/' + o.id); }}>寫一個${x.name}</${Btn}>`)}</div>`}</${Part}>
      <${Part} title="劇情與分鏡" href=${workUrl(w.id, 'story')}><${Making} workId=${w.id} />${stories.length || shots.length ? html`<div class="cr-tales">${stories.slice(0, 2).map((s) => html`<${StoryCard} key=${s.id} s=${s} />`)}${shots.slice(0, 1).map((b) => html`<${BoardCard} key=${b.id} b=${b} />`)}</div>` : html`<div class="cr-starts"><${Btn} icon="split" onClick=${() => makeStory('story')}>畫分支劇情</${Btn}><${Btn} icon="clapperboard" onClick=${() => makeStory('shots')}>畫分鏡</${Btn}></div>`}</${Part}>
      ${assets.length > 0 && html`<${Part} title="素材" href=${workUrl(w.id, 'assets')} note=${assets.length}><div class="cr-pics">${assets.slice(0, 8).map((a) => html`<a key=${a.id} href=${'#/assets/' + a.id} title=${a.title}><${AssetThumb} a=${{ ...a.more, ...a.props, id: a.id, title: a.title }} /></a>`)}</div></${Part}>`}
    </div>
    <div class="cr-now"><${Tasks} w=${w} />${recent.length > 0 && html`<${Part} title="最近改過"><${Recent} list=${recent} /></${Part}>`}</div>
  </div></${WorkPage}>`;
}
const AddWho = ({ w }) => { const pane = usePane(); return html`<button type="button" class="cr-plus" onClick=${async () => { const p = await (await import('./who-edit.mjs')).addWho({ workId: w.id }); if (p) pane.go('#/creator/who/' + p.id); }}><span><${Icon} n="plus" size=${22} /></span><b>加角色</b></button>`; };
export const StoryCard = ({ s }) => { const n = stats(s); return html`<a class="cr-tale" href=${'#/story/s/' + s.id}><${StoryMap} s=${s} /><b>${s.title}</b><small>${isFinal(s) ? finalText(s) + '・' : ''}${n.parts} 段・${n.ends} 個結局${n.seen ? `・看過 ${n.seen} 個` : ''}</small></a>`; };
export const BoardCard = ({ b }) => html`<a class="cr-tale" href=${'#/story/b/' + b.id}><span class="cr-film">${(b.shots || []).slice(0, 6).map((x) => html`<${ShotThumb} key=${x.id} shot=${x} ratio=${b.ratio} />`)}<${Line} o=${b} /></span><b>${b.title}</b><small>${isFinal(b) ? finalText(b) + '・' : ''}${(b.shots || []).length} 格・${Math.round((b.shots || []).reduce((n, x) => n + (+x.sec || 0), 0))} 秒</small></a>`;
function StoryTab({ w }) {
  const pane = usePane(), groups = [['story', '劇情', '分支、選項、多結局', 'split', StoryCard, 's'], ['shots', '分鏡', '一格一格，排成動態腳本', 'clapperboard', BoardCard, 'b'], ['motion', '動畫', '圖層與關鍵影格', 'film', MotionCard, 'm']];
  const make = async (kind, name) => { const m = await import('../story/data.mjs'), o = m.create(kind, { workId: w.id, title: `${w.title}${kind === 'story' ? '' : ' ' + name}` }); pane.go(m.urlOf(o)); };
  return html`<${WorkPage} w=${w} tab="story"><${Making} workId=${w.id} />${groups.map(([kind, name, note, icon, Card, key]) => { const list = mine(kind, w.id); return html`<${Part} key=${kind} title=${name} note=${list.length || note} action=${html`<${Btn} size="s" icon="plus" onClick=${() => make(kind, name)}>新增</${Btn}>`}>${list.length ? html`<div class="cr-tales">${list.map((o) => html`<${Card} key=${o.id} s=${o} b=${o} />`)}</div>` : null}</${Part}>`; })}</${WorkPage}>`;
}
const MotionCard = ({ s }) => html`<a class="cr-tale" href=${'#/story/m/' + s.id}><span class="cr-film is-one">${s.thumb ? html`<${ShotThumb} shot=${s} ratio=${`${s.w}:${s.h}`} />` : html`<${Icon} n="film" size=${28} />`}<${Line} o=${s} /></span><b>${s.title}</b><small>${[isFinal(s) && finalText(s), `${(s.layers || []).length} 個圖層`, `${s.length} 秒`, s.stage && stageName(s.stage)].filter(Boolean).join('・')}</small></a>`;
