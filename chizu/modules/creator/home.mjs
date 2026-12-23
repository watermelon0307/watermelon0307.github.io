// 創作工坊首頁：一面書架。第一眼看到自己的作品，下面是最近碰過的角色和幾張工作桌。
import { html, useState } from '../../core/lib.mjs';
import { go, usePane } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { Btn, ColorDots, Empty, Field, Icon, Input, Options, Page, sheet, toast } from '../../core/ui.mjs';
import { DOTS } from '../../core/ui/pickers.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { WORK_TYPES, assetsOf, mine, newWork, people, workUrl, works } from './data.mjs';
import { CastRow, Cover, Part, countText } from './kit.mjs';

/** 建立作品：叫什麼、是哪一種、一句話。其他之後再說 */
function NewWork({ close, start }) {
  const [d, setD] = useState({ title: '', type: 'game', line: '', color: DOTS[4][0], ...start }), [err, setErr] = useState(''), set = (p) => { setErr(''); setD({ ...d, ...p }); };
  const save = () => {
    if (!d.title.trim()) return setErr('先取一個名字，之後都能改');
    const w = newWork({ ...d, title: d.title.trim(), line: d.line.trim() });
    close(w); return go(workUrl(w.id));
  };
  return html`<form class="cr-form" onSubmit=${(e) => { e.preventDefault(); save(); }}>
    <${Field} label="名稱" error=${err}><${Input} auto value=${d.title} placeholder="例如：晚潮郵局" aria-label="作品名稱" onInput=${(title) => set({ title })} onEnter=${save} /></${Field}>
    <${Field} label="這是"><${Options} label="作品種類" value=${d.type} onChange=${(type) => set({ type })} options=${WORK_TYPES.map((t) => ({ v: t.id, label: t.name, icon: t.icon }))} /></${Field}>
    <${Field} label="一句話"><${Input} value=${d.line} placeholder="別人問你在做什麼時，你會怎麼說" aria-label="一句話介紹" onInput=${(line) => set({ line })} /></${Field}>
    <${Field} label="顏色"><${ColorDots} value=${d.color} onChange=${(color) => set({ color })} /></${Field}>
    <${Btn} kind="primary" size="l" block type="submit">建立作品</${Btn}></form>`;
}
export const addWork = (start) => sheet(({ close }) => html`<${NewWork} close=${close} start=${start} />`, { title: '新作品', size: 's' }).done;

const DESKS = [['spark', '靈感抽卡', 'dices', '抽四張牌，湊出一個開頭', () => ''], ['live', '直播企劃', 'radio', '流程、倒數、待回覆', () => mine('stream').length], ['video', '影片企劃', 'clapperboard', '從題目寫到發布', () => mine('vidplan').length], ['deals', '委託', 'handshake', '接的案子和找人畫的', () => '']];
export function Home() {
  const pane = usePane(), list = works(), cast = [...people.all()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  usePlace({ title: '創作工坊', ids: [], text: () => `作品：${list.map((w) => `${w.title}（${w.desc || '沒有簡介'}）`).join('、') || '還沒有'}` });
  const more = [{ label: '劇情與分鏡', icon: 'split', run: () => pane.go('#/story') }, { label: '素材箱', icon: 'shapes', run: () => pane.go('#/assets') }, { label: '提示詞庫', icon: 'quote', run: () => pane.go('#/prompts') }, { label: '自動化範本', icon: 'workflow', run: () => openFlows(pane) }, '-', { label: '角色用表格看', icon: 'table', run: () => pane.go(people.table()) }];
  if (!list.length) return html`<${Page} title="創作工坊" more=${more} class="cr"><${Empty} art=${html`<${Chizu} state="think" size=${128} label="" />`} title="從一個作品開始" text="一個世界、一款遊戲、一部漫畫。角色、劇情、分鏡、素材都會收在它底下。" action=${html`<${Btn} kind="primary" icon="plus" onClick=${() => addWork()}>新作品</${Btn}><${Btn} kind="plain" icon="dices" onClick=${() => pane.go('#/creator/spark')}>先抽幾張靈感</${Btn}>`} /></${Page}>`;
  return html`<${Page} title="創作工坊" actions=${html`<${Btn} icon="plus" onClick=${() => addWork()}>新作品</${Btn}>`} more=${more} class="cr cr-home">
    <div class="cr-shelf">${list.map((w) => html`<a key=${w.id} href=${workUrl(w.id)}><${Cover} w=${w} /><b>${w.title}</b><span>${w.desc || countText(w)}</span></a>`)}</div>
    ${cast.length > 0 && html`<${Part} title="角色" href="#/creator/who" note=${cast.length}><${CastRow} list=${cast.slice(0, 12)} /></${Part}>`}
    <${Part} title="工作桌"><nav class="cr-desks">${[...DESKS, ['', '素材箱', 'shapes', '圖、模型、音效和授權', () => assetsOf().length, '#/assets'], ['', '劇情與分鏡', 'split', '分支、試玩、動態腳本', () => mine('story').length + mine('shots').length, '#/story']].map(([to, name, icon, note, count, url]) => html`<a key=${name} href=${url || '#/creator/' + to}><${Icon} n=${icon} /><span><b>${name}</b><small>${note}</small></span>${count() ? html`<em>${count()}</em>` : null}</a>`)}</nav></${Part}>
  </${Page}>`;
}
export function dropWork(w, after) {
  store.remove(w.id, { label: `刪除「${w.title}」` }); toast(`「${w.title}」已移到垃圾桶，角色和劇情都還在`, { undo: true, icon: 'trash-2' }); after?.();
}
/** 跟創作有關的現成自動化：整理素材、每週回顧、備份提示詞…… */
async function openFlows(pane) {
  const { findTemplate } = await import('../../flow/templates/index.mjs'), list = ['reference-board', 'palette', 'characters', 'asset-index', 'storyboard', 'creative-weekly', 'prompt-backup'].map(findTemplate).filter(Boolean);
  sheet(({ close }) => html`<ul class="cr-flows">${list.map((t) => html`<li key=${t.id}><button type="button" onClick=${() => { close(); pane.go('#/flow/market/' + t.id); }}><span><b>${t.title}</b><small>${t.sub}</small></span><${Icon} n="chevron-right" /></button></li>`)}</ul>`, { title: '自動化範本', size: 's' });
}
