// 首頁的小工具：一次一則，看一眼就決定。
import { html } from '../../core/lib.mjs';
import { toast, Btn, IconBtn, loadCSS, menu } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { Box } from '../today/widgets.mjs';
import { fresh, guess, faceOf, whenOf, wordsOf, linkOf, hostOf, headOf, send, snooze, laterItems, toss } from './data.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export function next() {
  const pane = usePane(), l = fresh.value, o = l[l.length - 1], g = o && guess(o), text = o && wordsOf(o), u = o && linkOf(o);
  if (!o) return html`<${Box} title="整理一則" to="#/inbox"><p class="td-quiet">都整理好了。</p></${Box}>`; const [name, icon] = g ? faceOf(g) : ['', ''], when = g && whenOf(g);
  const go = async () => { if (g.to === 'event' && !g.args.date) return pane.go('#/inbox/' + o.id); try { const r = await send(o, g.to === 'event' && !g.args.start ? { ...g, args: { ...g.args, allDay: true } } : g); toast(r.message, { undo: r.undoId }); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  return html`<${Box} title="整理一則" to="#/inbox" note=${`還有 ${l.length} 則`}><button type="button" class="ib-w" onClick=${() => pane.go('#/inbox/' + o.id)}>${text === u ? hostOf(u) : text || headOf(o)}</button><div class="ib-w-b"><${Btn} size="s" icon=${icon} disabled=${!g} onClick=${go}>${name}${when ? `・${when}` : ''}</${Btn}><span class="sp" /><${IconBtn} n="clock" size="s" label="晚點再看" onClick=${(e) => menu(e.currentTarget, laterItems().map((x) => ({ label: x.label, icon: x.icon, hint: x.hint, run: () => { snooze([o.id], x.at); toast(`${x.label}再拿出來`, { undo: true }); } })))} /><${IconBtn} n="trash" size="s" label="丟掉" onClick=${() => { toss(o.id); toast('丟掉了', { undo: true }); }} /></div></${Box}>`;
}
