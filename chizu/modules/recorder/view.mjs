// 錄音筆：清單和大大的錄音鍵；錄音中整頁都是檯面；點一段就聽。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { fmtRelDay, timeOf } from '../../core/time.mjs';
import { usePane } from '../../core/router.mjs';
import { canListen } from '../../core/speech.mjs';
import { Btn, Check, Duo, Empty, IconBtn, List, Page, Row, Search, cx, isTouch, menu, objectMenu, removeObject, sheet, toast, useMore, usePress } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { fold } from '../../text/index.mjs';
import { clock } from '../media/logic.mjs';
import { recordings, when } from './data.mjs';
import { Desk, Taping } from './desk.mjs';
import { checkRoom, live } from './engine.mjs';
import { Cut, Join } from './cut.mjs';
import { Play } from './play.mjs';

const words = (o) => fold([o.title, ...(o.marks || []).map((m) => m.text), ...(o.transcript || []).map((l) => l.text), ...(o.tags || [])].join(' '));
function Take({ o, on, pick, setPick }) {
  const pane = usePane(), press = usePress((e) => menu(e, objectMenu(o, { hide: ['open'] }))), marks = (o.marks || []).length, sub = [`${fmtRelDay(when(o))} ${timeOf(when(o)) || ''}`, o.others && '有其他人', marks && `${marks} 個標記`, o.transcript?.length && '有文字'].filter(Boolean).join('，'), sel = pick?.includes(o.id);
  if (pick) return html`<${Row} lead=${html`<${Check} on=${sel} label=${o.title} onChange=${() => setPick(sel ? pick.filter((x) => x !== o.id) : [...pick, o.id])} />`} title=${o.title} sub=${sub} meta=${clock(o.duration)} on=${sel} onClick=${() => setPick(sel ? pick.filter((x) => x !== o.id) : [...pick, o.id])} />`;
  return html`<${Row} title=${o.title} sub=${sub} meta=${clock(o.duration)} on=${on} onClick=${() => pane.go('#/recorder/' + o.id)} ...${press} />`;
}
const flag = (key, label, def, after) => { const on = settings.get(key, def); return { label, checked: on, run: () => { settings.set(key, !on); after?.(!on); } }; };
function Shelf({ id }) {
  const pane = usePane(), narrow = pane.size === 'narrow', all = recordings(), [q, setQ] = useState(''), [pick, setPick] = useState(null), hit = q.trim() ? all.filter((o) => words(o).includes(fold(q.trim()))) : all, [n, tail] = useMore(hit.length, 40);
  const more = () => [canListen() && flag('recorder.text', '邊錄邊出文字', !isTouch, (on) => { if (on && isTouch) toast('手機上，文字和錄音可能會搶麥克風。先錄一小段試試，沒聲音就關掉。'); }), flag('recorder.clean', '減少環境雜音', true), flag('recorder.high', '高音質', false, checkRoom), flag('recorder.beep', '有其他人時先響一聲', true), '-', { label: '合併幾段', icon: 'merge', disabled: all.length < 2, run: () => setPick([]) }].filter(Boolean);
  const join = () => sheet(({ close }) => html`<${Join} ids=${[...pick].sort((a, b) => when(store.peek(a)).localeCompare(when(store.peek(b))))} close=${close} done=${(o) => { setPick(null); pane.go('#/recorder/' + o.id); }} />`, { title: '合併', size: 's' });
  const foot = pick ? html`<div class="rc-foot"><${Btn} kind="primary" size="l" disabled=${pick.length < 2} onClick=${join}>${pick.length < 2 ? '點要接在一起的' : `合併 ${pick.length} 段`}</${Btn}><${Btn} size="l" onClick=${() => setPick(null)}>取消</${Btn}></div>` : narrow && html`<${Desk} />`;
  return html`<${Page} class="rc-shelf" title="錄音筆" note=${all.length > 8 ? all.length : ''} actions=${!narrow && id && html`<${IconBtn} n="mic" label="錄新的" onClick=${() => pane.go('#/recorder')} />`} more=${more} foot=${foot}>${all.length > 8 && html`<${Search} value=${q} onInput=${setQ} placeholder="找名稱、標記、說過的話" />`}
    ${all.length ? html`<${List}>${hit.slice(0, n).map((o) => html`<${Take} key=${o.id} o=${o} on=${o.id === id} pick=${pick} setPick=${setPick} />`)}</${List}>${tail}${!hit.length && html`<p class="rc-dim rc-pad">沒有找到「${q}」。</p>`}` : html`<${Empty} art=${html`<${Chizu} state="idle" size=${96} />`} title="還沒有錄音" text="邊錄邊存在這台裝置，關掉分頁也不會不見。" />`}</${Page}>`;
}
export default function Recorder({ path = [], query = {} }) {
  const pane = usePane(), id = path[0] || '', o = id && store.get(id), cutting = path[1] === 'edit'; useEffect(() => { checkRoom(); }, []);
  if (live.value) return html`<${Taping} />`; if (cutting && o && !o.deletedAt) return html`<${Cut} key=${id} o=${o} tab=${query.do} />`;
  const gone = id && (!o || o.deletedAt), right = gone ? html`<${Page} title="" back=${pane.size === 'narrow'}><${Empty} icon="file-x" title="找不到這段錄音" text="可能刪掉了，到垃圾桶看看。" action=${html`<${Btn} onClick=${() => pane.go('#/recorder')}>回清單</${Btn}>`} /></${Page}>` : o ? html`<${Play} key=${id} o=${o} at=${+query.t || 0} />` : html`<div class="rc-hero"><${Desk} hero /></div>`;
  return html`<${Duo} id="recorder" class=${cx('rc-duo')} list=${html`<${Shelf} id=${id} />`} detail=${right} open=${!!id} />`;
}
