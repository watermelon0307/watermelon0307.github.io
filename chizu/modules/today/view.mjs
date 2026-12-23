// 今日：招呼、一句簡報、輸入列、四個數字，下面是可以自己排的小工具。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { store, loaded } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { today, fmtDate, greeting } from '../../core/time.mjs';
import { usePane } from '../../core/router.mjs';
import { addSamples, removeSamples, hasSamples } from '../../core/samples.mjs';
import { Btn, IconBtn, menu, prompt, confirm, toast, useNow, cx, Card, headEnd, headStart } from '../../core/ui.mjs';
import { AskLine } from '../../shell/ask.mjs';
import { booting } from '../../shell/state.mjs';
import { aiReady } from '../../ai/providers.mjs';
import { usePlace } from '../../ai/context.mjs';
import { briefText, counts, saved, rewrite, readAloud } from './brief.mjs';
import { Board, addWidget, layouts, currentLayout, saveLayout, newLayout, PRESETS } from './board.mjs';

const wish = (h) => (h >= 21 || h < 4 ? '今天過得怎麼樣？' : h >= 18 ? '還想做些什麼？' : '今天想做些什麼？');
function Counters() {
  const c = counts(), pane = usePane();
  const list = [['tasks', '待辦', c.tasks, '#/tasks'], ['events', '日程', c.events, '#/calendar/' + today()], ['notes', '筆記', c.notes, '#/notes'], ['focus', '專注', c.focus, '#/focus', '分']];
  return html`<nav class="td-nums" aria-label="今天的數字">${list.map(([k, n, v, to, u]) => html`<a key=${k} href=${to} onClick=${(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); pane.go(to); }}><b class="num">${v}${u && html`<small>${u}</small>`}</b><span>${n}</span></a>`)}</nav>`;
}
function Welcome() {
  const [busy, set] = useState(false), off = settings.get('today.welcome') === 'off', empty = !store.count('task') && !store.count('event') && !store.count('note');
  if (off || !empty || !loaded.value || booting.value) return null;
  return html`<${Card} class="td-hi"><div><b>第一次來嗎？</b><p>放一組範例進來，看看每個地方長什麼樣子。不想要了可以一次清掉。</p></div><footer><${Btn} kind="plain" size="s" onClick=${() => settings.set('today.welcome', 'off')}>我自己開始</${Btn}><${Btn} size="s" busy=${busy} onClick=${async () => { set(true); try { await addSamples(); } catch (e) { toast(e.message, { tone: 'bad' }); } set(false); }}>放入範例</${Btn}></footer></${Card}>`;
}
export default function Today({ query }) {
  const pane = usePane(), [edit, setEdit] = useState(!!query?.edit), [busy, setBusy] = useState(false), now = useNow(60000), h = new Date(now).getHours(), L = currentLayout(), show = settings.get('today.show', {}), text = saved()?.text || briefText();
  usePlace({ title: '今日', ids: [], text: () => `今天是 ${today()}。${briefText()}` });
  useEffect(() => { if (query?.edit) setEdit(true); }, [query?.edit]);
  useEffect(() => { const k = (e) => { if (e.key === 'Escape' && edit) setEdit(false); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [edit]);
  const pick = (e) => menu(e.currentTarget, [
    ...layouts().map((l) => ({ label: l.name, icon: l.icon, checked: l.id === L.id, run: () => { settings.set('today.auto', false); settings.set('today.layout', l.id); } })), '-',
    { label: '依時間自動切換', icon: 'clock', checked: settings.get('today.auto', false), run: () => settings.toggle('today.auto') },
    { label: '另存成新版面', icon: 'plus', run: async () => { const n = await prompt({ title: '新版面', label: '名稱', placeholder: '例如：週末', ok: '建立' }); if (n?.trim()) { newLayout(n.trim()); setEdit(true); } } },
    { label: '改名', icon: 'pencil-simple', run: async () => { const n = await prompt({ title: '改名', value: L.name }); if (n?.trim()) saveLayout(L.id, { name: n.trim() }); } },
    layouts().length > 1 && { label: '刪除這個版面', icon: 'trash', danger: true, run: async () => { if (await confirm({ title: `刪除「${L.name}」版面？`, text: '只是拿掉這個排法，待辦、筆記和日程都不會動。', ok: '刪除', danger: true })) { settings.set('today.layouts', layouts().filter((x) => x.id !== L.id)); settings.set('today.layout', layouts()[0].id); } } }
  ].filter(Boolean), { title: '首頁版面' });
  const more = (e) => menu(e.currentTarget, [
    { label: '編輯首頁', icon: 'pencil-simple', run: () => setEdit(true) }, { label: `版面：${L.name}`, icon: L.icon, sub: layouts().map((l) => ({ label: l.name, icon: l.icon, checked: l.id === L.id, run: () => { settings.set('today.auto', false); settings.set('today.layout', l.id); } })) }, '-',
    { label: '唸簡報給我聽', icon: 'speaker-high', run: readAloud }, aiReady() && { label: saved() ? '用原本的簡報' : '請芝芝重寫簡報', icon: 'sparkle', run: async () => { if (saved()) return settings.set('today.brief', null); setBusy(true); try { await rewrite(); } catch (err) { toast(err.message, { tone: 'bad' }); } setBusy(false); } }, '-',
    { label: '顯示簡報', checked: show.brief !== false, run: () => settings.set('today.show', { ...show, brief: show.brief === false }) }, { label: '顯示四個數字', checked: show.nums !== false, run: () => settings.set('today.show', { ...show, nums: show.nums === false }) }, { label: '顯示輸入列', checked: show.ask !== false, run: () => settings.set('today.show', { ...show, ask: show.ask === false }) },
    hasSamples() && '-', hasSamples() && { label: '清掉範例資料', icon: 'broom', run: clear }
  ].filter(Boolean));
  const clear = async () => { if (await confirm({ title: '清掉範例資料？', text: '你自己建立的都不會動。範例會移到垃圾桶，30 天內還能放回來。', ok: '清掉' })) { removeSamples(); toast('範例資料已清掉', { undo: true }); } };
  return html`<div class=${cx('cz-page td', edit && 'has-foot')}><div class="cz-pb cz-scroll"><div class="td-in">
    <header class="td-h">${headStart.value && html`<${headStart.value} />`}<p class="td-d">${fmtDate(today()).replace(' ', '・')}</p>${pane.size !== 'narrow' && html`<${Btn} size="s" kind="plain" class="td-lay" icon=${L.icon} iconEnd="caret-down" onClick=${pick}>${L.name}</${Btn}>`}<${IconBtn} n="dots-three" label="首頁設定" onClick=${more} />${show.ask === false && headEnd.value && html`<${headEnd.value} />`}<h1>${greeting(new Date(now))}，${wish(h)}</h1></header>
    ${show.brief !== false && html`<p class=${cx('td-say', busy && 'is-busy')} aria-live="polite">${booting.value ? '' : text}</p>`}
    ${show.ask !== false && html`<${AskLine} />`}
    ${show.nums !== false && html`<${Counters} />`}
    <${Welcome} />
    <${Board} layout=${L} size=${pane.size} edit=${edit} />
    ${!edit && html`<footer class="td-f"><${Btn} kind="plain" size="s" icon="squares-four" onClick=${() => setEdit(true)}>編輯首頁</${Btn}>${hasSamples() && html`<${Btn} kind="plain" size="s" icon="broom" onClick=${clear}>清掉範例資料</${Btn}>`}</footer>`}
  </div></div>${edit && html`<footer class="cz-pf td-ed"><${Btn} icon="plus" onClick=${() => addWidget(L.id)}>加小工具</${Btn}>${PRESETS.some((p) => p.id === L.id) && html`<${Btn} kind="plain" onClick=${() => { const p = PRESETS.find((x) => x.id === L.id), before = L.items; saveLayout(L.id, { items: p.items }); toast('已恢復預設排法', { action: { label: '復原', run: () => saveLayout(L.id, { items: before }) } }); }}>恢復預設</${Btn}>`}<span class="sp" /><${Btn} kind="primary" onClick=${() => setEdit(false)}>完成</${Btn}></footer>`}</div>`;
}
