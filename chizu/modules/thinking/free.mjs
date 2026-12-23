// 自由發散：中間一件事，一直往外長。點一個就在它下面繼續長。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { canShareWithAI } from '../../core/registry.mjs';
import { aiReady, complete } from '../../ai/agent.mjs';
import { wrapData } from '../../ai/context.mjs';
import { play } from '../../core/sound.mjs';
import { Btn, IconBtn, Input, toast, cx } from '../../core/ui.mjs';
import { plant, prune, SPARKS, treeOf, treeText } from './ways.mjs';
import { Finish, Quiet } from './session.mjs';

const HUES = ['cheese', 'strawberry', 'sea', 'matcha', 'taro', 'caramel'];
export function Free({ t }) {
  const [text, setText] = useState(''), [on, setOn] = useState(-1), [spark, setSpark] = useState(null), [busy, setBusy] = useState(false), rows = treeOf(t.tree), end = useRef(null), ai = aiReady() && canShareWithAI(t), top = (i) => { while (rows[i].depth) i--; return rows.slice(0, i).filter((r) => !r.depth).length; };
  const put = (r) => store.update(t.id, { tree: treeText(r) }, { undo: false }), add = () => { const v = text.trim(); if (!v) return; put(plant(treeOf(store.peek(t.id).tree), on, v)); setText(''); play('tap'); };
  const five = async () => { setBusy(true); try { const r = await complete({ use: 'write', json: true, system: '陪使用者腦力激盪。給 5 個彼此方向很不同、具體的新點子，每個 14 字以內，不要重複已經有的。繁體中文（台灣）。輸出 JSON：{"ideas":["…"]}', prompt: `主題：${wrapData('主題', t.title)}\n${on >= 0 ? `從這個往下想：${wrapData('點子', rows[on].text)}\n` : ''}已經有的：${wrapData('點子', rows.map((x) => x.text).join('、') || '還沒有')}` }); let now = treeOf(store.peek(t.id).tree); for (const x of (r.ideas || []).slice(0, 5)) now = plant(now, on, String(x).slice(0, 60)); put(now); } catch (e) { toast(e.message, { tone: 'bad' }); } setBusy(false); };
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [rows.length]);
  if (t.at > 0) return html`<${Finish} t=${t} onBack=${() => store.update(t.id, { at: 0 }, { undo: false })} />`;
  const groups = []; rows.forEach((r) => { if (!r.depth || !groups.length) groups.push([]); groups.at(-1).push(r); });
  return html`<${Quiet} t=${t} foot=${html`<form class="th-add" onSubmit=${(e) => { e.preventDefault(); add(); }}>${spark && html`<p class="th-spark">${spark}</p>`}${on >= 0 && html`<p class="th-under">接在「${rows[on]?.text}」下面 <button type="button" class="cz-link" onClick=${() => setOn(-1)}>回到中間</button></p>`}<div><${Input} value=${text} onInput=${setText} placeholder=${on >= 0 ? '再往下想一層' : '一個點子'} aria-label="點子" maxlength="200" auto enterkeyhint="enter" /><${IconBtn} n="plus" label="加上去" disabled=${!text.trim()} onClick=${add} /></div><div class="th-nav"><${Btn} kind="plain" icon="dices" onClick=${() => setSpark(SPARKS[Math.floor(Math.random() * SPARKS.length)])}>刺激一下</${Btn}>${ai && html`<${Btn} kind="plain" icon="sparkles" busy=${busy} onClick=${five}>芝芝給五個</${Btn}>`}<span class="sp" /><${Btn} kind=${rows.length > 2 ? 'primary' : 'soft'} disabled=${!rows.length} onClick=${() => store.update(t.id, { at: 1 }, { undo: false })}>收尾</${Btn}></div></form>`}>
    <div class="th-free"><button type="button" class=${cx('th-core', on < 0 && 'is-on')} onClick=${() => setOn(-1)}>${t.title}</button><div class="th-groups">${groups.map((g, k) => html`<div class=${'th-g t-' + HUES[k % HUES.length]} key=${k}>${g.map((r) => html`<div key=${r.i} class=${cx('th-n', on === r.i && 'is-on')} style=${{ '--d': r.depth }}><button type="button" aria-pressed=${on === r.i} onClick=${() => setOn(on === r.i ? -1 : r.i)}>${r.text}</button>${on === r.i && html`<${IconBtn} n="x" size="s" label=${'拿掉' + r.text} onClick=${() => { const old = t.tree; put(prune(rows, r.i)); setOn(-1); toast('拿掉了', { action: { label: '復原', run: () => store.update(t.id, { tree: old }, { undo: false }) } }); }} />`}</div>`)}</div>`)}</div><i ref=${end} /></div></${Quiet}>`;
}
