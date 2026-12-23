// 自訂動作：自己排姿勢和秒數，再配一句話。桌面上的芝芝閒著時偶爾會做，也可以從小選單叫牠做。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { Btn, IconBtn, Field, Input, Select, Stepper, Toggle, Row, List, Empty, sheet, toast } from '../../core/ui.mjs';
import { Chizu, STATE_NAMES } from '../../mascot/index.mjs';
import { Body } from './body.mjs';
import { acts } from './pet.mjs';

export const POSES = ['idle', 'wave', 'happy', 'cheese', 'read', 'work', 'music', 'create', 'think', 'remind', 'rest', 'oops', 'done', 'wait'];
const MAX = 12, OPTIONS = POSES.map((v) => ({ v, label: STATE_NAMES[v] })), total = (a) => a.steps.reduce((n, s) => n + s.sec, 0);
export const tell = (a) => a.steps.map((s) => STATE_NAMES[s.state]).join('、') + `，${total(a)} 秒`;
// 一步一步播：回傳現在該擺的姿勢；播完回 null
export function usePlay() {
  const [p, set] = useState(null); useEffect(() => { if (!p) return; const t = setTimeout(() => set(p.i + 1 < p.act.steps.length ? { act: p.act, i: p.i + 1 } : null), p.act.steps[p.i].sec * 1000); return () => clearTimeout(t); }, [p]);
  return { state: p?.act.steps[p.i].state || null, say: p?.act.say || '', id: p?.act.id, index: p ? p.i : -1, play: (act) => set(act?.steps.length ? { act, i: 0 } : null) };
}

function Editor({ act, close }) {
  const [d, set] = useState(() => (act ? { title: act.title, say: act.say || '', auto: act.auto !== false, steps: act.steps.map((s) => ({ ...s })) } : { title: '', say: '', auto: true, steps: [{ state: 'wave', sec: 3 }, { state: 'cheese', sec: 5 }] })), [err, setErr] = useState(''), now = usePlay();
  const edit = (i, p) => set({ ...d, steps: d.steps.map((s, n) => (n === i ? { ...s, ...p } : s)) }), last = d.steps.at(-1);
  const save = () => { const title = d.title.trim(); if (!title) return setErr('先取個名字'); const v = { ...d, title, say: d.say.trim() }; act ? store.update(act.id, v, { label: `修改動作「${title}」` }) : store.create('mascot', { type: 'act', ...v }, { label: `新增動作「${title}」` }); close(true); };
  return html`<div class="ms-edit">
    <div class="ms-edit-v"><${Body} size=${148} state=${now.state || d.steps[0].state} /><div><${Btn} size="s" icon=${now.state ? 'square' : 'play'} onClick=${() => now.play(now.state ? null : d)}>${now.state ? '停' : '試一次'}</${Btn}>${now.state && now.say && html`<p>${now.say}</p>`}</div></div>
    <${Field} label="名字" error=${err}><${Input} value=${d.title} maxlength="12" placeholder="例如：下午茶" onInput=${(v) => { set({ ...d, title: v }); setErr(''); }} /></${Field}>
    <${Field} label="動作"><ol class="ms-steps">${d.steps.map((s, i) => html`<li key=${i} class=${now.index === i ? 'is-on' : ''}><${Select} label="動作" value=${s.state} options=${OPTIONS} onChange=${(v) => edit(i, { state: v })} /><${Stepper} label="秒數" unit="秒" min=${1} max=${60} value=${s.sec} onChange=${(v) => edit(i, { sec: v })} /><${IconBtn} n="x" size="s" label="拿掉這一步" disabled=${d.steps.length < 2} onClick=${() => set({ ...d, steps: d.steps.filter((_, n) => n !== i) })} /></li>`)}</ol>
      ${d.steps.length < MAX && html`<${Btn} kind="plain" icon="plus" onClick=${() => set({ ...d, steps: [...d.steps, { state: POSES[(POSES.indexOf(last.state) + 1) % POSES.length], sec: last.sec }] })}>加一步</${Btn}>`}</${Field}>
    <${Field} label="說一句話"><${Input} value=${d.say} maxlength="20" placeholder="可以不寫" onInput=${(v) => set({ ...d, say: v })} /></${Field}>
    <${Field} label="閒著時偶爾自己做" row><${Toggle} label="閒著時偶爾自己做" on=${d.auto} onChange=${(v) => set({ ...d, auto: v })} /></${Field}>
    <footer>${act && html`<${Btn} kind="plain" icon="trash-2" onClick=${() => { store.remove(act.id, { label: `刪除動作「${act.title}」` }); toast('已刪除', { undo: true }); close(); }}>刪除</${Btn}>`}<span class="sp" /><${Btn} kind="primary" onClick=${save}>儲存</${Btn}></footer></div>`;
}
export const editAct = (act) => sheet(({ close }) => html`<${Editor} act=${act} close=${close} />`, { title: act ? act.title : '新動作', size: 's' });

export function Acts({ now }) {
  const list = acts(); if (!list.length) return html`<${Empty} art=${html`<${Chizu} state="create" size=${132} label="" />`} title="排一段自己的動作" text="選幾個姿勢、各做幾秒，再配一句話。" action=${html`<${Btn} icon="plus" onClick=${() => editAct()}>新動作</${Btn}>`} />`;
  return html`<${List}>${list.map((a) => html`<${Row} key=${a.id} title=${a.title} sub=${tell(a)} onClick=${() => editAct(a)} lead=${html`<${Chizu} state=${a.steps[0].state} size=${48} animated=${false} label="" />`} end=${html`<${IconBtn} n=${now.id === a.id ? 'square' : 'play'} label=${now.id === a.id ? '停' : `播放「${a.title}」`} onClick=${() => now.play(now.id === a.id ? null : a)} />`} />`)}</${List}><p class="ms-add"><${Btn} icon="plus" onClick=${() => editAct()}>新動作</${Btn}></p>`;
}
