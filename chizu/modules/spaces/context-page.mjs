// 一個情境：會改哪些開關、什麼時候自動開始。自動的都要自己打開。
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf, moduleList, modules, isOn } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { allThemes } from '../../core/theme.mjs';
import { WEEK } from '../../core/time.mjs';
import { CATEGORIES } from '../../core/kinds.mjs';
import { Page, Btn, Icon, EditText, Field, Options, Select, Toggle, TimeField, Input, Chip, Seg, Empty, Spinner, menu, sheet, toast, useAsync, confirm, cx, loadCSS } from '../../core/ui.mjs';
import { PRESETS } from '../noise/sounds.mjs';
import { layouts } from '../today/board.mjs';
import { prefs } from '../planner/daykind.mjs';
import { NOTIFY } from './presets.mjs';
import { contextOf, setContext, dropContext, now, start, end } from './context.mjs';
import { prepare } from './offline.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const opt = (l) => l.map(([v, label]) => ({ v, label })), SAME = { v: '', label: '不變' };
export default function ContextPage({ id }) {
  const pane = usePane(), c = contextOf(id), n = now(), on = n?.id === id;
  if (!c) return html`<${Page} title="情境" back=${pane.back}><${Empty} icon="sparkle" title="找不到這個情境" action=${html`<${Btn} onClick=${() => pane.go('#/spaces/context')}>看全部情境</${Btn}>`} /></${Page}>`;
  // 進行中改了開關，馬上照新的來；自動切換的條件不用重來
  const set = (p) => { setContext(id, p); if (on && !('auto' in p) && !('tools' in p) && !('title' in p)) start(id, { by: n.by, why: n.why, until: n.until, key: n.key, allDay: n.allDay, again: true }); };
  const time = { on: false, days: [1, 2, 3, 4, 5], from: c.from || '09:00', to: c.to || '12:00', ...c.auto?.time }, cal = { on: false, category: c.cat || '', word: c.word || '', ...c.auto?.cal }, rule = (k, v) => set({ auto: { ...c.auto, [k]: v } }), rest = prefs().rest, byRest = isOn('planner') && (c.id === 'off' || c.custom || c.auto?.rest?.on);
  const cals = [{ id: 'main', title: '我的日程' }, ...store.all('calendar').filter((x) => x.id !== 'main')], shown = c.cals || cals.map((x) => x.id), tools = (c.tools || []).map((x) => modules.get(x)).filter(Boolean);
  const go = async () => { if (on) return end(); try { await start(id, { checked: true }); toast(`「${c.title}」開始`, { icon: c.icon }); if (c.offline) checkOffline(); } catch (e) { toast(e.message, { tone: 'bad' }); } }, drop = async () => { if (await confirm({ title: `刪除「${c.title}」？`, ok: '刪除', danger: true })) { const back = dropContext(id); toast('刪掉了', { undo: store.addUndo('刪除情境', back) }); pane.go('#/spaces/context', { replace: true }); } };
  return html`<${Page} class="sp is-context" back=${pane.back} more=${c.custom && [{ label: '刪除這個情境', icon: 'trash-2', danger: true, run: drop }]} title=${c.custom ? html`<h1><${EditText} value=${c.title} onSave=${(title) => title && set({ title })} /></h1>` : c.title} foot=${html`<${Btn} kind=${on ? 'soft' : 'primary'} size="l" block onClick=${go}>${on ? '結束，恢復原樣' : `開始「${c.title}」`}</${Btn}>`}>
    <section><h2>通知</h2><${Options} label="通知" cols=${3} value=${c.notify} options=${NOTIFY} onChange=${(notify) => set({ notify })} />${c.notify === 'quiet' && html`<${Field} row label="安靜到幾點" hint=${c.quietTo ? '' : '沒有設定就是到情境結束'}><${TimeField} value=${c.quietTo || null} clear label="安靜到幾點" onChange=${(quietTo) => set({ quietTo })} /></${Field}>`}</section>
    <section><h2>畫面</h2><${Field} row label="日夜"><${Seg} size="s" label="日夜" value=${c.mode || ''} options=${opt([['', '不變'], ['light', '白天'], ['dark', '夜晚']])} onChange=${(mode) => set({ mode })} /></${Field}><${Field} row label="配色"><${Select} label="配色" value=${c.theme || ''} options=${[SAME, ...allThemes().map((t) => ({ v: t.id, label: t.name }))]} onChange=${(theme) => set({ theme })} /></${Field}><${Field} row label="今日頁"><${Select} label="今日頁" value=${c.today || ''} options=${[SAME, ...layouts().map((l) => ({ v: l.id, label: l.name }))]} onChange=${(today) => set({ today })} /></${Field}><${Field} row label="桌寵"><${Select} label="桌寵" value=${c.pet || ''} options=${opt([['', '不變'], ['quiet', '安靜待著'], ['sleepy', '睡覺'], ['hide', '先收起來']])} onChange=${(pet) => set({ pet })} /></${Field}>
      ${cals.length > 1 && html`<${Field} label="顯示哪些日曆"><div class="cz-chips">${cals.map((x) => html`<${Chip} key=${x.id} on=${shown.includes(x.id)} onClick=${() => { const l = shown.includes(x.id) ? shown.filter((y) => y !== x.id) : [...shown, x.id]; set({ cals: l.length === cals.length || !l.length ? null : l }); }}>${titleOf(x)}</${Chip}>`)}</div></${Field}>`}</section>
    <section><h2>其他</h2><${Field} row label="背景聲音"><${Select} label="背景聲音" value=${c.noise || ''} options=${[{ v: '', label: '不播放' }, ...PRESETS.map((p) => ({ v: p.id, label: p.name }))]} onChange=${(noise) => set({ noise })} /></${Field}><${Field} row label="開始時檢查離線能不能用"><${Toggle} on=${!!c.offline} label="開始時檢查離線能不能用" onChange=${(offline) => set({ offline })} /></${Field}>${c.offline && html`<${Btn} size="s" icon="wifi-off" onClick=${checkOffline}>現在檢查</${Btn}>`}
      <${Field} label="最常用的"><div class="cz-chips">${tools.map((m) => html`<${Chip} key=${m.id} icon=${m.icon} onRemove=${() => set({ tools: c.tools.filter((x) => x !== m.id) })}>${m.name}</${Chip}>`)}${tools.length < 4 && html`<${Chip} class="is-ghost" icon="plus" onClick=${(e) => menu(e.currentTarget, moduleList().filter((m) => !c.tools?.includes(m.id) && m.id !== 'spaces').map((m) => ({ label: m.name, icon: m.icon, run: () => set({ tools: [...(c.tools || []), m.id] }) })), { title: '放哪一個' })}>加一個</${Chip}>`}</div></${Field}></section>
    <section><h2>自動開始</h2><${Field} row label="時間到就開始"><${Toggle} on=${time.on} label="時間到就開始" onChange=${(v) => rule('time', { ...time, on: v })} /></${Field}>${time.on && html`<div class="sp-rule"><div class="sp-wd" role="group" aria-label="哪幾天">${[1, 2, 3, 4, 5, 6, 7].map((d) => html`<button type="button" key=${d} aria-pressed=${time.days.includes(d)} aria-label=${'週' + WEEK[d % 7]} class=${cx(time.days.includes(d) && 'is-on')} onClick=${() => rule('time', { ...time, days: time.days.includes(d) ? time.days.filter((x) => x !== d) : [...time.days, d].sort() })}>${WEEK[d % 7]}</button>`)}</div><span class="sp-span"><${TimeField} value=${time.from} clear=${false} label="從幾點" onChange=${(from) => rule('time', { ...time, from })} /><i>到</i><${TimeField} value=${time.to} clear=${false} label="到幾點" onChange=${(to) => rule('time', { ...time, to })} /></span></div>`}
      <${Field} row label="日曆上有這種行程時開始"><${Toggle} on=${cal.on} label="日曆上有這種行程時開始" onChange=${(v) => rule('cal', { ...cal, on: v })} /></${Field}>${cal.on && html`<div class="sp-rule is-cal"><${Select} label="哪一類" value=${cal.category} options=${[{ v: '', label: '任何一類' }, ...CATEGORIES.map((x) => ({ v: x.id, label: x.name }))]} onChange=${(category) => rule('cal', { ...cal, category })} /><${Input} value=${cal.word} placeholder="名稱裡有…" aria-label="名稱裡有哪些字" onInput=${(word) => rule('cal', { ...cal, word: word.trim() })} /></div>${!cal.category && !cal.word && html`<p class="cz-dim">選一類，或寫名稱裡會有的字。</p>`}`}
      ${byRest && html`<${Field} row label="休息日整天" hint=${rest.length ? `每${rest.map((d) => '週' + WEEK[d % 7]).join('、')}，還有單獨改成休息的那天` : '在設定的「規劃」選哪幾天休息'}><${Toggle} on=${!!c.auto?.rest?.on} label="休息日整天" onChange=${(on) => rule('rest', { on })} /></${Field}>`}
      <p class="cz-dim">自動切換時最上面會說明是哪一條，結束後恢復原樣。</p></section></${Page}>`;
}
/** 出門前看一眼：離線打不打得開、附件在不在 */
export const checkOffline = () => sheet(() => html`<${Offline} />`, { title: '沒有網路也能用嗎', size: 's', center: true }).done;
function Offline() { const [rows] = useAsync(() => prepare(), []); return rows ? html`<div class="sp-off">${rows.map((r) => html`<div key=${r.title} class=${r.ok ? 'is-ok' : ''}><${Icon} n=${r.ok ? 'circle-check' : 'circle-alert'} /><span><b>${r.title}</b><small>${r.text}</small></span></div>`)}</div>` : html`<p><${Spinner} /> 檢查中</p>`; }
