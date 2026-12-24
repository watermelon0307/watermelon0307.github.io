// 劇情與分鏡的入口：三種東西各一排，點進去是各自的編輯器。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { Btn, Empty, Icon, Page, Seg, menu } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { Gone, Lazy } from '../home/life/kit.mjs';
import { KINDS, clock, create, get, list, secondsOf, urlOf } from './data.mjs';
import { ShotThumb, StoryMap, stats } from './thumb.mjs';
import { Line } from './progress.mjs';
import { finalText, isFinal } from './final.mjs';
import { stageName } from './stage.mjs';

const work = (o) => (o.workId ? store.get(o.workId)?.title : '') || '';
const sub = (o) => { if (o.kind === 'story') { const n = stats(o); return `${n.parts} 段・${n.ends} 個結局`; } return o.kind === 'shots' ? `${(o.shots || []).length} 格・${clock(secondsOf(o))}` : `${(o.layers || []).length} 個圖層・${o.length} 秒${o.stage ? `・${stageName(o.stage)}` : ''}`; };
function Card({ o }) { return html`<a class="ju-card" href=${urlOf(o)}><span class=${'ju-card-p k-' + o.kind}>${o.kind === 'story' ? html`<${StoryMap} s=${o} />` : o.kind === 'shots' ? (o.shots || []).slice(0, 4).map((x) => html`<${ShotThumb} key=${x.id} shot=${x} ratio="16:9" />`) : o.thumb ? html`<${ShotThumb} shot=${o} ratio=${`${o.w}:${o.h}`} />` : html`<${Icon} n="film" size=${30} />`}<${Line} o=${o} /></span><b>${o.title}</b><small>${[isFinal(o) && finalText(o), work(o), sub(o)].filter(Boolean).join('・')}</small></a>`; }
function Home() {
  const pane = usePane(), make = (kind) => pane.go(urlOf(create(kind))), [only, setOnly] = useState(''), groups = [['story', '劇情'], ['shots', '分鏡'], ['motion', '動畫']].map(([k, name]) => [k, name, list(k)]).filter(([, , l]) => l.length), any = groups.length > 0, all = groups.flatMap(([, , l]) => l).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), shown = groups.some(([k]) => k === only) ? all.filter((o) => o.kind === only) : all;
  const add = (e) => menu(e.currentTarget, [...Object.entries(KINDS).map(([k, i]) => ({ label: i.name, icon: i.icon, run: () => make(k) })), '-', { label: '匯入 Twine 的 Twee 檔', icon: 'file-up', run: async () => (await import('./editor.mjs')).importTwee(null, (o) => pane.go(urlOf(o))) }, { label: '貼上劇本，拆成分鏡', icon: 'text-cursor-input', run: async () => { const o = await (await import('./script-in.mjs')).pasteScript(); if (o) pane.go(urlOf(o)); } }]);
  if (!any) return html`<${Page} title="劇情與分鏡" class="ju"><${Empty} art=${html`<${Chizu} state="read" size=${124} label="" />`} title="今天想做哪一種？" text="分支劇情可以馬上試玩，分鏡會播成動態腳本。" action=${html`<${Btn} kind="primary" icon="split" onClick=${() => make('story')}>分支劇情</${Btn}><${Btn} icon="clapperboard" onClick=${() => make('shots')}>分鏡</${Btn}><${Btn} icon="film" onClick=${() => make('motion')}>動畫</${Btn}>`} /></${Page}>`;
  return html`<${Page} title="劇情與分鏡" class="ju" actions=${html`<${Btn} icon="plus" onClick=${add}>新增</${Btn}>`} tabs=${all.length > 6 && groups.length > 1 && html`<${Seg} label="看哪一種" value=${shown === all ? '' : only} onChange=${setOnly} options=${[{ v: '', label: '全部' }, ...groups.map(([k, name]) => ({ v: k, label: name }))]} />`}><div class="ju-cards">${shown.map((o) => html`<${Card} key=${o.id} o=${o} />`)}</div></${Page}>`;
}
const load = { s: () => import('./editor.mjs').then((m) => m.Editor), play: () => import('./play.mjs').then((m) => m.Play), b: () => import('./board.mjs').then((m) => m.Board), reel: () => import('./reel.mjs').then((m) => m.Reel), m: () => import('./anim.mjs').then((m) => m.Anim) };
export default function Story({ path = [], query = {} }) {
  const [part, id, act] = path; if (part === 's' || part === 'b' || part === 'm') {
    const kind = Object.keys(KINDS).find((k) => KINDS[k].part === part), o = get(kind, id); if (!o) return html`<${Gone} what=${'這份' + KINDS[kind].name} home="#/story" />`;
    const which = act === 'play' ? (part === 's' ? 'play' : 'reel') : part; return html`<${Lazy} key=${id + which} load=${load[which]} story=${o} board=${o} anim=${o} at=${query.at} />`;
  }
  return html`<${part === 'new' ? Create : Home} kind=${id} query=${query} />`;
}
/** 指令「新的分鏡」會走這裡：建好就換過去，返回鍵不會回到這一頁 */
function Create({ kind, query }) { const pane = usePane(); useEffect(() => { const o = create(KINDS[kind] ? kind : 'story', { workId: query.work || null }); pane.go(urlOf(o), { replace: true }); }, []); return null; }
