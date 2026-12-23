// 指令：點一下說，說完就做。看得到聽到什麼、要做什麼；改動和刪除會先問。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { runTool } from '../../core/registry.mjs';
import { tidyPreview } from '../../core/preview.mjs';
import { usePane } from '../../core/router.mjs';
import { listen, stopSpeak } from '../../core/speech.mjs';
import { Btn, Chip, Field, Icon, IconBtn, Input, Row, Spinner, Toggle, cx, prompt, toast } from '../../core/ui.mjs';
import { micKey } from './dictate.mjs';
import { takeMic } from './mic.mjs';
import { history, obey, reply, waiting } from './order.mjs';
import { Shell } from './shell.mjs';
import { wake, wakeOff, wakeOn } from './wake.mjs';
import { useWhere } from './where.mjs';

const TRY = ['打開日程', '新增待辦 買牛奶', '明天下午三點開會', '開始專注 25 分鐘'];
/** 會改成什麼樣子：工具給一段字，或一條一條的前後對照 */
const Preview = ({ p }) => { const v = tidyPreview(p); if (!v) return null; return v.changes.length ? html`<ul class="vc-pre">${v.changes.slice(0, 6).map((c, i) => html`<li key=${i}>${[[c.title, c.field].filter(Boolean).join('・'), [c.from, c.to].filter(Boolean).join(' → ')].filter(Boolean).join('：')}</li>`)}</ul>` : v.text && html`<p class="vc-pre">${v.text}</p>`; };
/** 一句話的經過：聽到什麼、要做什麼、做完了什麼。喚醒詞跳出來的小卡也用它 */
export function Order({ x, big }) {
  const pane = usePane(), [own, setOwn] = useState(''), undo = async () => { const got = await store.undoStep(x.undoId); toast(got === false ? '這一步已經沒辦法復原' : '復原了'); };
  const chat = async () => { const { ask } = await import('../../shell/ai.mjs'); ask(x.text); }, inbox = async () => { try { const r = await runTool('add_inbox', { text: x.text, from: 'voice' }, { source: 'user' }); toast(r.message || '放進收件箱了', { undo: true }); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  return html`<article class=${cx('vc-order', big && 'is-big', 'is-' + x.state)}><p class="vc-heard">${x.text}</p>
    ${x.state === 'think' && html`<p class="vc-say"><${Spinner} /></p>`}
    ${x.state === 'ask' && html`<div class="vc-say"><b>${x.q.text}</b><p class="vc-opts">${(x.q.options || []).slice(0, 5).map((o) => html`<${Chip} key=${o.label ?? o} onClick=${() => reply(x.id, o)}>${o.label ?? o}</${Chip}>`)}</p><${Input} value=${own} onInput=${setOwn} onEnter=${() => own.trim() && reply(x.id, own.trim())} placeholder="或自己寫" aria-label=${x.q.text} /><${Btn} size="s" kind="plain" onClick=${() => reply(x.id, null)}>算了</${Btn}></div>`}
    ${x.state === 'confirm' && html`<div class="vc-say"><b>${x.unsure ? '是要這樣嗎？' : ''}${x.brief}</b><${Preview} p=${x.preview} /><p class="vc-opts"><${Btn} kind="primary" onClick=${() => reply(x.id, true)}>好，做吧</${Btn}><${Btn} onClick=${() => reply(x.id, false)}>不要</${Btn}></p></div>`}
    ${x.state === 'done' && html`<p class="vc-say"><${Icon} n="check" /><span>${x.message}</span>${(x.open || x.undoId) && html`<span class="vc-links">${x.open && html`<button type="button" class="vc-link" onClick=${() => pane.go(x.open)}>看看</button>`}${x.undoId && html`<button type="button" class="vc-link" onClick=${undo}>復原</button>`}</span>`}</p>`}
    ${x.state === 'fail' && html`<p class="vc-say is-bad"><${Icon} n="circle-alert" /><span>${x.message}</span></p>`}${x.state === 'no' && html`<p class="vc-say"><span>好，沒有做。</span></p>`}
    ${x.state === 'none' && html`<div class="vc-say"><span>聽不懂這是要做什麼。</span><p class="vc-opts"><${Btn} size="s" icon="sparkles" onClick=${chat}>問芝芝</${Btn}><${Btn} size="s" icon="tray" onClick=${inbox}>放進收件箱</${Btn}></p></div>`}</article>`;
}
/** 叫名字就聽：開關放在看得到的地方，打開之後頂端會一直顯示「在聽」 */
function WakeRow() {
  const on = !!wake.value, name = settings.get('voice.wake', '芝芝');
  const rename = async () => {
    const v = await prompt({ title: '要怎麼叫它', value: name, placeholder: '芝芝', ok: '好' }), s = v?.trim(); if (v == null) return;
    if (s && s.replace(/\s/g, '').length < 2) return toast('太短了，平常講話就會叫到它', { tone: 'warn' }); settings.set('voice.wake', s.slice(0, 12) || '芝芝');
  };
  return html`<div class="vc-wakes"><${Field} row label=${`叫「${name}」就聽`} end=${html`<${IconBtn} n="pencil" size="s" label="換一個名字" onClick=${rename} />`} hint="芝芝開在畫面上才聽得到，換到別的 App 就停"><${Toggle} on=${on} label=${`叫「${name}」就聽`} onChange=${(v) => (v ? wakeOn() : wakeOff())} /></${Field}></div>`;
}
export default function Command() {
  const [live, setLive] = useState(null), [own, setOwn] = useState(''), ear = useRef(null), where = useWhere(), can = where.kind !== 'none' && where.kind !== 'shut', list = history.value, now = list[0]; useEffect(() => () => ear.current?.stop(), []);
  const talk = async () => { if (live !== null) return ear.current?.stop(); stopSpeak(); const free = takeMic('command'); setLive(''); try { ear.current = await listen({ who: 'command', onText: setLive }); const t = await ear.current.done; if (t.trim()) obey(t); else toast('沒有聽到，再說一次'); } catch (e) { toast(e.message, { tone: 'warn' }); } finally { free(); ear.current = null; setLive(null); } };
  const send = () => { if (own.trim()) { obey(own); setOwn(''); } };
  return html`<${Shell} tab="command" more=${[can && { label: '叫名字就聽', icon: 'ear', checked: !!wake.value, run: () => (wake.peek() ? wakeOff() : void wakeOn()) }, { label: '清掉紀錄', icon: 'eraser', disabled: !list.length, run: () => { history.value = []; } }].filter(Boolean)} foot=${html`<div class=${cx('vc-foot', live !== null ? 'is-hear' : waiting()?.state === 'confirm' && 'is-wait')}>${live === null && html`<${Input} value=${own} onInput=${setOwn} onEnter=${send} placeholder="或打字" aria-label="打字下指令" end=${own.trim() && html`<${IconBtn} n="arrow-up" size="s" label="送出" onClick=${send} />`} />`}${can && micKey(live !== null, false, talk)}<small>${live !== null ? where.short || '正在聽' : where.text}</small></div>`}>
    ${live !== null ? html`<p class="vc-big">${live || html`<span>正在聽</span>`}</p>` : now ? html`<${Order} key=${now.id} x=${now} big />${list.length > 1 && html`<div class="vc-past">${list.slice(1).map((x) => html`<${Order} key=${x.id} x=${x} />`)}</div>`}` : html`<div class="vc-tries"><h2>說說看</h2>${TRY.map((t) => html`<${Row} key=${t} title=${t} icon="quote" onClick=${() => obey(t)} />`)}${can && html`<${WakeRow} />`}</div>`}</${Shell}>`;
}
