// 我的今日：芝芝的輸入卡，下面是自己排的小工具。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { store, loaded } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { today, fmtDate } from '../../core/time.mjs';
import { look } from '../../core/theme.mjs';
import { usePane } from '../../core/router.mjs';
import { addSamples, removeSamples, hasSamples } from '../../core/samples.mjs';
import { Btn, IconBtn, menu, confirm, toast, useNow, cx, Card, headEnd, Start, leave, LeaveBtn, isPhone } from '../../core/ui.mjs';
import { booting, tiny } from '../../shell/state.mjs';
import { aiReady } from '../../ai/providers.mjs';
import { usePlace } from '../../ai/place.mjs';
import { agenda, briefText, briefLine, counts, saved, rewriting, rewrite, stopRewrite, clearBrief, readAloud } from './brief.mjs';
import { layouts, currentLayout, miniLayout, useLayout } from './layout.mjs';
import { Board } from './board.mjs';
import { EditPanel, addLayout, openClock } from './edit.mjs';
import { AskCard } from './ask.mjs';
import { Stuck } from './stuck.mjs';

function Counters({ summary }) {
  const c = counts(today(),summary), pane = usePane();
  const list = [['tasks', '待辦', c.tasks, '#/tasks'], ['events', '日程', c.events, '#/calendar/' + today()], ['notes', '筆記', c.notes, '#/notes'], ['focus', '專注', c.focus, '#/focus', '分']];
  return html`<nav class="td-nums" aria-label="今天的數字">${list.map(([k, n, v, to, u]) => html`<a key=${k} href=${to} onClick=${(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); pane.go(to); }}><b class="num">${v}${u && html`<small>${u}</small>`}</b><span>${n}</span></a>`)}</nav>`;
}
function Welcome() {
  const [busy, set] = useState(false), off = settings.get('today.welcome') === 'off', empty = !store.count('task') && !store.count('event') && !store.count('note');
  if (off || !empty || !loaded.value || booting.value) return null;
  return html`<${Card} class="td-hi"><div><b>第一次來嗎？</b><p>放一組範例進來，看看每個地方長什麼樣子。不想要了可以一次清掉。</p></div><footer><${Btn} kind="plain" size="s" onClick=${() => settings.set('today.welcome', 'off')}>我自己開始</${Btn}><${Btn} size="s" busy=${busy} onClick=${async () => { set(true); try { await addSamples(); } catch (e) { toast(e.message, { tone: 'bad' }); } set(false); }}>放入範例</${Btn}></footer></${Card}>`;
}
const clear = async () => { if (await confirm({ title: '清掉範例資料？', text: '你自己建立的都不會動。範例會移到垃圾桶，30 天內還能放回來。', ok: '清掉' })) { removeSamples(); toast('範例資料已清掉', { undo: true }); } };

export default function Today({ query }) {
  const pane = usePane(), [edit, setEdit] = useState(!!query?.edit), busy = rewriting.value, hour = new Date(useNow(60000)).getHours(), small = tiny.value, L = small ? miniLayout() : currentLayout(), show = settings.get('today.show', {});
  const day = today(), ready = !booting.value && !small && !edit;
  const summary = ready && (show.nums || (show.ask !== false && show.brief !== false)) ? agenda(day) : null;
  const text = !summary || show.brief === false ? '' : saved()?.text || briefLine(day,summary);
  useEffect(() => () => stopRewrite(),[]);
  usePlace({ title: '我的今日', ids: [], text: () => `今天是 ${today()}。${briefText(today(),{ai:true})}` });
  useEffect(() => { const k = (e) => { if (e.key === 'Escape' && edit && !e.defaultPrevented) setEdit(false); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [edit]);
  useEffect(() => { if (query?.edit) { setEdit(true); pane.go('#/today', { replace: true }); } }, [query?.edit]);
  const turn = (k, on) => settings.set('today.show', { ...show, [k]: on }), pick = () => [...layouts().map((l) => ({ label: l.name, icon: l.icon, checked: l.id === L.id, run: () => useLayout(l.id) })), '-', { label: '介面模式', icon: 'layout-template', run: async () => (await import('./mode-pick.mjs')).openModes() }, { label: '依時段切換', icon: 'clock', checked: settings.get('today.auto', false), run: openClock }, { label: '新增佈局', icon: 'plus', run: async () => { await addLayout(); setEdit(true); } }];
  const more = (e) => menu(e.currentTarget, [
    { label: `佈局：${L.name}`, icon: L.icon, sub: pick() }, { label: '編輯佈局', icon: 'pencil-simple', run: () => setEdit(true) }, '-',
    { label: '唸今天的簡報', icon: 'speaker-high', run: readAloud }, busy ? { label:'停止重寫簡報',icon:'stop',run:stopRewrite } :
      saved() ? { label:'用原本的簡報',icon:'sparkle',run:clearBrief } :
        aiReady('write','plan') && { label:'請芝芝重寫簡報',icon:'sparkle',run:async () => {
          try { await rewrite(); }
          catch (err) { if (err.name !== 'AbortError') toast(err.message,{tone:'bad'}); }
        } }, '-',
    { label: '顯示輸入卡', checked: show.ask !== false, run: () => turn('ask', show.ask === false) }, { label: '顯示簡報', checked: show.brief !== false, run: () => turn('brief', show.brief === false) }, { label: '顯示四個數字', checked: !!show.nums, run: () => turn('nums', !show.nums) },
    hasSamples() && '-', hasSamples() && { label: '清掉範例資料', icon: 'broom', run: clear }
  ].filter(Boolean));
  return html`<div class=${cx('cz-page td', edit && 'has-foot')}><div class="cz-pb cz-scroll"><div class="td-in">
    <header class="td-h">${leave.value && pane.id === 'main' && isPhone.value ? html`<${LeaveBtn} />` : html`<${Start} />`}<div><p>${fmtDate(today())}</p><h1>我的今日</h1></div>${!small && !edit && look('style') === 'journal' && html`<${Stuck} hour=${hour} />`}${small ? headEnd.value && html`<${headEnd.value} />` : !edit && html`<span class="td-h-a">${pane.size !== 'narrow' && html`<${Btn} size="s" kind="plain" icon=${L.icon} iconEnd="caret-down" onClick=${(e) => menu(e.currentTarget, pick(), { title: '佈局' })}>${L.name}</${Btn}>`}<${Btn} size="s" onClick=${() => setEdit(true)}>編輯佈局</${Btn}><${IconBtn} n="dots-three" label="首頁的更多" onClick=${more} />${show.ask === false && headEnd.value && html`<${headEnd.value} />`}</span>`}</header>
    ${edit && html`<${EditPanel} layout=${L} />`}
    ${!edit && (small || show.ask !== false) && html`<${AskCard} compact=${small} text=${text} busy=${busy} hour=${hour} />`}
    ${!small && !edit && show.nums && html`<${Counters} summary=${summary || undefined} />`}
    ${!edit && html`<${Welcome} />`}
    <${Board} layout=${L} edit=${edit} />
    ${!edit && hasSamples() && html`<footer class="td-f"><${Btn} kind="plain" size="s" icon="broom" onClick=${clear}>清掉範例資料</${Btn}></footer>`}
  </div></div>${edit && html`<footer class="cz-pf td-ed"><span class="cz-side">拖曳換位置，拉右下角改大小</span><span class="sp" /><${Btn} kind="primary" onClick=${() => setEdit(false)}>完成</${Btn}></footer>`}</div>`;
}
