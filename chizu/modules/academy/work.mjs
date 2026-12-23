// 作業：全部的清單，和一份作業的細節（步驟、附檔、期限）。底下就是一般待辦，在待辦那邊也看得到。
import { html, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { childrenOf, isTaskOpen, setTaskDone } from '../../core/agenda.mjs';
import { addDays, today } from '../../core/time.mjs';
import { Area, Btn, Check, DateField, EditText, Empty, Field, IconBtn, Input, Progress, Section, TimeField, blobs, confirm, download, pickFiles, sheet, toast, useBlobUrl, cx } from './kit.mjs';
import { Frame, Sub, leftText } from './bits.mjs';
import { WorkLine } from './home.mjs';
import { addSteps, assignments, progressOf } from './data.mjs';
import { CoursePick, workForm } from './forms.mjs';
import { spreadSteps, suggestSteps } from './plan.mjs';

function All() {
  const T = today(), open = assignments(), done = assignments({ open: false }).filter((t) => !isTaskOpen(t)).sort((a, b) => ((a.doneAt || '') < (b.doneAt || '') ? 1 : -1)), [show, setShow] = useState(false);
  const groups = [['過期了', open.filter((t) => t.due && t.due < T)], ['這七天', open.filter((t) => t.due && t.due >= T && t.due <= addDays(T, 7))], ['之後', open.filter((t) => t.due > addDays(T, 7))], ['沒有期限', open.filter((t) => !t.due)]];
  return html`<${Frame} tab="work" title="作業" actions=${html`<${Btn} icon="plus" onClick=${() => workForm()}>新增</${Btn}>`}>${!open.length && html`<${Empty} icon="file-check" title="沒有要交的作業" text="老師出了作業就記在這裡，可以拆成小步驟慢慢做。" action=${html`<${Btn} kind="primary" size="l" onClick=${() => workForm()}>新增作業</${Btn}>`} />`}
    ${groups.map(([name, l]) => l.length > 0 && html`<${Section} key=${name} title=${name}><div class="ac-lines">${l.map((t) => html`<${WorkLine} key=${t.id} t=${t} />`)}</div></${Section}>`)}
    ${done.length > 0 && html`<${Section} title="交出去的" action=${html`<${Btn} size="s" kind="plain" onClick=${() => setShow(!show)}>${show ? '收起來' : `${done.length} 份`}</${Btn}>`}>${show && html`<div class="ac-lines">${done.slice(0, 60).map((t) => html`<${WorkLine} key=${t.id} t=${t} />`)}</div>`}</${Section}>`}</${Frame}>`;
}
function splitForm(t) {
  return sheet(({ close }) => {
    const [text, set] = useState(suggestSteps(t.title).join('\n')), list = text.split('\n').map((x) => x.trim()).filter(Boolean), days = spreadSteps(list, today(), t.due);
    return html`<div class="cz-form"><${Field} label="一行一步" hint="先放了常見的做法，改成你自己的"><${Area} auto rows=${6} value=${text} onInput=${set} /></${Field}>${t.due && t.due > today() && html`<p class="cz-dim">從今天到 ${leftText(t.due)}，平均分下去：${days.map((d) => (d.start === today() ? '今天' : `${+d.start.slice(5, 7)}/${+d.start.slice(8)}`)).join('、')}</p>`}<${Btn} kind="primary" size="l" block disabled=${!list.length} onClick=${() => { addSteps(t, days); close(true); }}>加這 ${list.length} 步</${Btn}></div>`;
  }, { title: '拆成小步驟', size: 's' });
}
function FileLine({ f, onRemove }) { const url = useBlobUrl(/^image\//.test(f.type || '') ? f.id : null), open = async () => { const b = await blobs.blob(f.id); if (!b) return toast('這個檔案不在這台裝置上', { tone: 'bad' }); download(b, f.name, f.type); }; return html`<div class="ac-file"><button type="button" onClick=${open}>${url ? html`<img src=${url} alt="" />` : html`<i>${(/\.(\w+)$/.exec(f.name)?.[1] || '檔案').toUpperCase().slice(0, 4)}</i>`}<span>${f.name}</span></button><${IconBtn} n="x" label="拿掉附檔" onClick=${onRemove} /></div>`; }
function One({ id }) {
  const pane = usePane(), t = store.get(id), [step, setStep] = useState(''); if (!t || t.deletedAt || t.kind !== 'task') return html`<${Sub} title="作業"><${Empty} icon="file-text" title="找不到這份作業" text="可能已經刪掉了，垃圾桶裡 30 天內還找得到。" action=${html`<${Btn} onClick=${() => pane.go('#/academy/work')}>看全部作業</${Btn}>`} /></${Sub}>`;
  const kids = childrenOf(id), p = progressOf(t), open = isTaskOpen(t), files = t.attachments || [], up = (patch) => store.update(id, patch), add = () => { if (step.trim()) { addSteps(t, [{ title: step }]); setStep(''); } };
  const attach = async () => { const fs = await pickFiles({ multiple: true }); if (!fs?.length) return; try { const got = []; for (const f of fs) got.push({ id: await blobs.put(f, { name: f.name }), name: f.name, size: f.size, type: f.type }); up({ attachments: [...(store.peek(id).attachments || []), ...got] }); } catch (e) { toast(e.message || '檔案沒有存成功', { tone: 'bad' }); } };
  const finish = () => { setTaskDone(id, open); if (open) toast('交出去了', { undo: true }); };
  return html`<${Sub} title=${html`<${EditText} tag="h1" value=${t.title} onSave=${(title) => title && up({ title })} />`} sub=${t.due ? (open ? `${leftText(t.due)}${t.dueTime ? ` ${t.dueTime}` : ''}要交` : '已經交了') : open ? '沒有期限' : '已經交了'} more=${[{ label: '附檔', icon: 'paperclip', run: attach }, { label: '在待辦裡打開', icon: 'arrow-up-right', run: () => pane.go('#/tasks/' + id) }, '-', { label: '刪除', icon: 'trash', danger: true, run: async () => { if (await confirm({ title: '刪除這份作業？', text: kids.length ? `底下的 ${kids.length} 個步驟也會一起刪除。` : '30 天內可以從垃圾桶放回來。', ok: '刪除', danger: true })) { store.remove([id, ...kids.map((k) => k.id)], { label: '刪除作業' }); toast('已刪除', { undo: true }); pane.go('#/academy/work'); } } }]}
    foot=${html`<${Btn} kind=${open ? 'primary' : 'soft'} size="l" block onClick=${finish}>${open ? '做完了，交出去' : '改回還沒交'}</${Btn}>`}>
    <${Section} title="步驟" note=${p ? `${p.done}/${p.total}` : ''} action=${kids.length === 0 && html`<${Btn} size="s" icon="list-plus" onClick=${() => splitForm(t)}>拆成小步驟</${Btn}>`}>${p && html`<${Progress} value=${p.done} max=${p.total} label="作業進度" />`}<div class="ac-steps">${kids.map((k) => html`<div key=${k.id} class=${cx(!isTaskOpen(k) && 'is-done')}><${Check} on=${!isTaskOpen(k)} label=${k.title} onChange=${(on) => setTaskDone(k.id, on)} /><${EditText} value=${k.title} onSave=${(title) => title && store.update(k.id, { title })} />${k.start && isTaskOpen(k) && html`<time class=${cx(k.start < today() && 'is-late')}>${leftText(k.start)}</time>`}<${IconBtn} n="x" size="s" label="拿掉這一步" onClick=${() => { store.remove(k.id, { label: '拿掉一個步驟' }); toast('已拿掉', { undo: true }); }} /></div>`)}<form onSubmit=${(e) => { e.preventDefault(); add(); }}><${Input} icon="plus" value=${step} onInput=${setStep} placeholder="加一步" aria-label="加一步" /></form></div></${Section}>
    <${Section} title="細節"><div class="cz-form"><div class="cz-form-2"><${Field} label="期限"><${DateField} clear value=${t.due} onChange=${(due) => up({ due })} placeholder="沒有期限" /></${Field}><${Field} label="幾點前"><${TimeField} clear value=${t.dueTime} onChange=${(dueTime) => up({ dueTime })} placeholder="當天就好" /></${Field}></div><${Field} label="科目"><${CoursePick} value=${t.courseId} onChange=${(courseId) => up({ courseId })} /></${Field}><${Field} label="備註"><${Area} auto rows=${3} value=${t.note || ''} onChange=${(note) => up({ note })} placeholder="頁數、格式、繳交方式" /></${Field}></div></${Section}>
    ${files.length > 0 && html`<${Section} title="附檔"><div class="ac-files">${files.map((f) => html`<${FileLine} key=${f.id} f=${f} onRemove=${() => { up({ attachments: files.filter((x) => x.id !== f.id) }); toast('已拿掉附檔', { undo: true }); }} />`)}</div></${Section}>`}
  </${Sub}>`;
}
export default function Work({ id }) { return id ? html`<${One} id=${id} />` : html`<${All} />`; }
