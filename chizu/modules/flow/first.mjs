// 第一次來：說一句想自動完成的事就開始，或拿一個現成的改。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, Icon, Area, toast } from '../../core/ui.mjs';
import { TEMPLATES, blankFlow, startMode } from '../../flow/index.mjs';
import { Mini } from './mini.mjs';

const IDEAS = ['每天早上生成晨間簡報', '每天晚上備份所有筆記', '匯入影片後自動生成逐字稿', '每週整理專案開發報告'];
const make = (t) => { try { return t.make(Object.fromEntries((t.vars || []).map((v) => [v.id, v.default]))); } catch (e) { console.warn('模板畫不出來', t.id, e); return null; } };

export function newBlank(pane) {
  try { const f = store.create('flow', blankFlow({ title: '未命名的自動化', ...startMode() }), { label: '新增自動化' }); pane.go('#/flow/edit/' + f.id); } catch (e) { toast(e.message, { tone: 'bad' }); }
}
export function FirstTime() {
  const pane = usePane(), [text, set] = useState(''), begin = (t) => pane.go('#/flow/new' + (t.trim() ? '?text=' + encodeURIComponent(t.trim()) : '')), picks = TEMPLATES.slice(0, 3);
  return html`<section class="fs-first"><form class="fs-say" onSubmit=${(e) => { e.preventDefault(); begin(text); }}><label for="fs-want">想讓什麼自動完成？</label>
      <${Area} id="fs-want" rows=${2} value=${text} onInput=${set} onEnter=${() => begin(text)} placeholder="例如：每天早上七點整理今天的行程和待辦，寫成一份簡報" /><footer><${Btn} kind="plain" icon="workflow" onClick=${() => newBlank(pane)}>自己從空白開始</${Btn}><span class="sp" /><${Btn} kind="primary" type="submit" icon="sparkles">讓芝芝安排</${Btn}></footer></form>
    <div class="fs-ideas" role="group" aria-label="試試這些">${IDEAS.map((t) => html`<button type="button" key=${t} onClick=${() => begin(t)}>${t}<${Icon} n="arrow-right" /></button>`)}</div>
    ${picks.length > 0 && html`<header><h2>或是拿一個現成的</h2><${Btn} kind="plain" size="s" iconEnd="caret-right" onClick=${() => pane.go('#/flow/market')}>看全部 ${TEMPLATES.length} 個</${Btn}></header>
      <div class="fs-picks">${picks.map((t) => html`<button type="button" key=${t.id} onClick=${() => pane.go('#/flow/market/' + t.id)}><${Mini} flow=${make(t)} height=${116} /><b>${t.title}</b><small>${t.desc}</small></button>`)}</div>`}</section>`;
}
