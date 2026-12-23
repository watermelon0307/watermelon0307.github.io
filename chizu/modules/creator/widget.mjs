// 今日頁的小工具：今天的角色（每天換一位，順便想想他），和正在做的作品。
import { html } from '../../core/lib.mjs';
import { today } from '../../core/time.mjs';
import { loadCSS } from '../../core/ui.mjs';
import { Box } from '../today/widgets.mjs';
import { castOf, people, tasksOf, workOf, workUrl, works } from './data.mjs';
import { isTaskOpen } from '../../core/agenda.mjs';
import { Cover } from './kit.mjs';
import { Portrait } from './portrait.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const dayNo = () => [...today()].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
const ASKS = ['今天他早餐吃什麼？', '他手機桌布是什麼？', '他上一次哭是什麼時候？', '他絕對不會原諒誰？', '他口袋裡現在有什麼？', '別人最常誤會他什麼？', '他睡不著的時候在想什麼？', '他會對誰說謊？', '他最丟臉的一次是？', '他現在最想回去的地方是哪裡？'];
export function TodayWho({ size }) {
  const all = people.all(), n = dayNo(), p = all[n % Math.max(1, all.length)], lines = p?.lines || []; if (!p) return html`<${Box} title="今天的角色" to="#/creator"><p class="cr-w-e">還沒有角色</p></${Box}>`;
  return html`<${Box} title="今天的角色" to=${'#/creator/who/' + p.id}><a class="cr-w" href=${'#/creator/who/' + p.id}><${Portrait} p=${p} crop="bust" /><span><b>${p.title}</b><small>${workOf(p.work?.[0])?.title || p.job || ''}</small>${size !== 's' && html`<q>${lines.length ? lines[n % lines.length].text : p.line || ''}</q>`}<em>${ASKS[(n >> 3) % ASKS.length]}</em></span></a></${Box}>`;
}
export function NowWork() { const w = works()[0]; if (!w) return html`<${Box} title="正在做的作品" to="#/creator"><p class="cr-w-e">還沒有作品</p></${Box}>`; const open = tasksOf(w.id).filter(isTaskOpen); return html`<${Box} title="正在做的作品" to=${workUrl(w.id)}><a class="cr-w is-work" href=${workUrl(w.id)}><${Cover} w=${w} /><span><b>${w.title}</b><small>${castOf(w.id).length} 位角色${open.length ? `・${open.length} 件待辦` : ''}</small>${open[0] && html`<em>接下來：${open[0].title}</em>`}</span></a></${Box}>`; }
