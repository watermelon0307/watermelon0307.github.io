// 專屬助手：上半是能聊的對話，設定裡決定它叫什麼、怎麼說話、能做什麼。它只看得到這一個應用。
import { html, useEffect, useLayoutEffect, useRef, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { db } from '../../../core/db.mjs';
import { shortId } from '../../../core/id.mjs';
import { nowISO } from '../../../core/time.mjs';
import { usePane } from '../../../core/router.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { Page, Section, Btn, IconBtn, Icon, Input, Area, Field, Toggle, Seg, Select, Empty, Chip, pickObject, confirm, loadCSS, useTalk, cx } from '../../../core/ui.mjs';
import { Session } from '../../../ai/agent.mjs';
import { pickProvider, providers } from '../../../ai/providers.mjs';
import { TONES, LENGTHS } from '../../../ai/personas.mjs';
import { skillList } from '../../../ai/skills.mjs';
import { mcpSig } from '../../../ai/mcp.mjs';
import { specOf, appTables } from '../../../genesis/install.mjs';
import { Message } from '../../chat/message.mjs';
import { CAN, helperOf, saveHelper, personaFor, newHelper } from './assist.mjs';
import { answer } from './offline.mjs';

loadCSS(new URL('../../chat/style.css', import.meta.url).href);
const live = new Map(), KEY = (id) => 'genesis.chat.' + id, KEEP = 60;
/** 每個應用一段對話，關掉再打開會接著。sub：不讓它去找別的助手幫忙，那樣會看到別的資料 */
async function talkTo(id) {
  if (live.has(id)) return live.get(id); const s = new Session({ persona: personaFor(store.peek(id)), save: false, sub: true }); s.appId = id; live.set(id, s); const old = await db.kvGet(KEY(id)).catch(() => null); if (Array.isArray(old) && !s.messages.peek().length) s.messages.value = old.map((m) => (m.state === 'run' ? { ...m, state: 'stopped' } : m));
  let t = 0; s.messages.subscribe((l) => { clearTimeout(t); t = setTimeout(() => db.kvSet(KEY(id), l.slice(-KEEP)).catch(() => {}), 400); }); return s;
}
const ready = (h) => navigator.onLine !== false && !!pickProvider('chat', h.provider);
/** 問一句。沒有模型（或離線）就用看得懂的幾種說法回答，照樣照權限走 */
export async function ask(s, id, text) {
  const app = store.peek(id), h = helperOf(app); s.persona.value = personaFor(app); if (ready(h)) return s.send(text, { refs: [id] });
  s.messages.value = [...s.messages.peek(), { id: 'm' + shortId(8), role: 'user', text, images: [], refs: [], at: nowISO() }]; let r; try { r = await answer(app, text); } catch (e) { r = { text: e.message }; }
  s.messages.value = [...s.messages.peek(), { id: 'm' + shortId(8), role: 'ai', who: s.persona.peek(), at: nowISO(), state: 'done', via: { id: 'rules', name: '離線規則' }, parts: [{ t: 'text', id: shortId(6), text: r.text }, r.ids?.length && { t: 'objects', id: shortId(6), ids: r.ids }].filter(Boolean) }]; return r;
}
function tipsOf(app) { const t = appTables(app).find((x) => !x.kind && x.source); if (!t) return ['這個應用可以做什麼？']; const pick = t.fields.find((f) => f.options?.length), num = t.fields.find((f) => ['rating', 'number', 'currency'].includes(f.type)); return [`一共有幾筆${t.name}？`, pick && `${pick.options[pick.options.length > 1 ? 1 : 0].name}的有哪些？`, num && (num.type === 'currency' ? `${num.name}加起來多少？` : `平均${num.name}是多少？`)].filter(Boolean); }

export function HelperChat({ id, close, page }) {
  const pane = usePane(), app = store.get(id), h = helperOf(app), [s, setS] = useState(null), [text, set] = useState(''), box = useRef(), talk = useTalk({ value: text, set, who: 'genesis-helper', sep: '，' });
  useEffect(() => { let on = true; talkTo(id).then((x) => on && setS(x)); return () => { on = false; }; }, [id]);
  const msgs = s?.messages.value || [], busy = !!s?.busy.value; useLayoutEffect(() => { const el = box.current; if (el) el.scrollTop = el.scrollHeight; }, [msgs]);
  const send = (t) => { t = String(t ?? text).trim(); if (!t || !s || busy) return; set(''); ask(s, id, t); };
  if (!h) return null;
  return html`<div class=${cx('ge-chat', page && 'is-page')}><div class="ge-chat-in cz-scroll" ref=${box} aria-live="polite" aria-busy=${busy}>${msgs.length ? msgs.map((m, i) => html`<${Message} key=${m.id} m=${m} s=${s} last=${i === msgs.length - 1} />`) : html`<div class="ge-hello"><p>${h.greeting}</p><div class="cz-chips">${tipsOf(app).map((t) => html`<${Chip} key=${t} onClick=${() => send(t)}>${t}</${Chip}>`)}</div>${!ready(h) && html`<p class="ge-hmm">還沒接上模型，現在聽得懂：加、找、幾筆、平均。<button type="button" class="cz-link" onClick=${() => { close?.(); pane.go('#/agents/models'); }}>接上模型</button></p>`}</div>`}</div>
    <form class="ge-ask" onSubmit=${(e) => { e.preventDefault(); send(); }}><${Area} value=${text} onInput=${set} rows=${1} max=${140} placeholder=${`問${h.name}`} onEnter=${() => send()} />${talk.can && html`<${IconBtn} n="microphone" label=${talk.on ? '停止聽寫' : '用說的'} on=${talk.on} onClick=${talk.toggle} />`}${busy ? html`<${IconBtn} n="stop" label="停止" onClick=${() => s.stop()} />` : html`<button type="submit" class="ge-send" disabled=${!text.trim()} aria-label="送出"><${Icon} n="arrow-up" /></button>`}</form></div>`;
}
const Picks = ({ list, empty, add, onAdd, onDrop }) => html`<div class="cz-chips">${list.map((x) => html`<${Chip} key=${x.id} onRemove=${() => onDrop(x.id)}>${x.name}</${Chip}>`)}<button type="button" class="ge-add" onClick=${onAdd}><${Icon} n="plus" />${list.length ? add : empty}</button></div>`;
function Settings({ app, h }) {
  const spec = (p) => saveHelper(app.id, p), own = (p) => saveHelper(app.id, undefined, p), skills = skillList(), servers = mcpSig.value.servers || [], names = (ids, of) => ids.map((x) => ({ id: x, name: of(x) || '已經不在了' })), flip = (l, x) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]);
  return html`<div class="ge-set"><${Field} label="名字"><${Input} value=${h.name} maxlength=${12} onChange=${(v) => v.trim() && spec({ name: v.trim() })} /></${Field}><${Field} label="開場白"><${Input} value=${h.greeting} maxlength=${60} onChange=${(v) => spec({ greeting: v.trim() })} /></${Field}>
    <${Field} label="說話方式"><${Seg} block value=${h.tone} options=${TONES.map(({ v, label }) => ({ v, label }))} onChange=${(tone) => own({ tone })} /></${Field}><${Field} label="回答長短"><${Seg} block value=${h.length} options=${LENGTHS.map(({ v, label }) => ({ v, label }))} onChange=${(length) => own({ length })} /></${Field}>
    <${Field} label="還要知道的事" hint="例如：我不喜歡被劇透"><${Area} value=${h.prompt} rows=${3} onChange=${(e) => spec({ prompt: e.target.value })} /></${Field}>
    <${Section} title="能做什麼"><div class="ge-perms">${CAN.map(([k, name, sub]) => html`<${Field} key=${k} row label=${name} hint=${sub}><${Toggle} label=${name} on=${h.can[k]} onChange=${(on) => spec({ can: { [k]: on } })} /></${Field}>`)}</div>
      ${h.can.external && (servers.length ? html`<div class="cz-chips">${servers.map((x) => html`<${Chip} key=${x.id} on=${h.mcp.includes(x.id)} onClick=${() => own({ mcp: flip(h.mcp, x.id) })}>${x.name}</${Chip}>`)}</div>` : html`<p class="ge-hmm">還沒有接任何外部工具。<a href="#/agents/tools">到 AI 助理接一個</a></p>`)}</${Section}>
    <${Section} title="知識" note="除了這個應用的資料，還可以看"><${Picks} list=${names(h.refs, (x) => titleOf(store.get(x)))} empty="加筆記或檔案" add="再加" onAdd=${async (e) => { const o = await pickObject(e.currentTarget, { not: [app.id, ...h.refs], title: '讓它看哪一個' }); if (o) own({ refs: [...h.refs, o.id].slice(0, 8) }); }} onDrop=${(x) => own({ refs: h.refs.filter((y) => y !== x) })} /></${Section}>
    ${skills.length > 0 && html`<${Section} title="技能"><div class="cz-chips">${skills.slice(0, 24).map((x) => html`<${Chip} key=${x.id} on=${h.skills.includes(x.id)} onClick=${() => own({ skills: flip(h.skills, x.id) })}>${x.title}</${Chip}>`)}</div></${Section}>`}
    <${Field} label="用哪個模型"><${Select} value=${h.provider || ''} options=${[{ v: '', label: '自動挑' }, ...providers().map((p) => ({ v: p.id, label: p.name }))]} onChange=${(v) => own({ provider: v || null })} /></${Field}>
    <${Btn} kind="plain" icon="trash-2" onClick=${async () => { if (await confirm({ title: `不要「${h.name}」了？`, text: '對話會清掉，應用和資料不受影響。', ok: '拿掉助手', danger: true })) { live.get(app.id)?.clear(); live.delete(app.id); db.kvSet(KEY(app.id), []); saveHelper(app.id, null); } }}>拿掉助手</${Btn}></div>`;
}
export default function Helper({ id }) {
  const pane = usePane(), app = store.get(id), [tab, setTab] = useState('chat'), back = () => pane.go('#/genesis/apps/' + id); if (!app || app.deletedAt || !specOf(app)) return html`<${Page} title="助手" back><${Empty} icon="app-window" title="找不到這個應用" /></${Page}>`; const h = helperOf(app);
  if (!h) return html`<${Page} title="助手" sub=${app.title} back=${back}><${Empty} icon="sparkles" title=${`給「${app.title}」一個助手`} text="可以問它問題、請它幫你記一筆。它只看得到這個應用的資料，刪除前一定會先問你。" action=${html`<${Btn} kind="primary" onClick=${() => saveHelper(id, newHelper())}>加一個助手</${Btn}>`} /></${Page}>`;
  return html`<${Page} class="ge-helper" title=${h.name} sub=${app.title} back=${back} flush=${tab === 'chat'} actions=${html`<${Seg} value=${tab} options=${[{ v: 'chat', label: '對話' }, { v: 'set', label: '設定' }]} onChange=${setTab} />`} more=${[{ label: '清掉對話', icon: 'eraser', run: () => live.get(id)?.clear() }, { label: '打開應用', icon: 'app-window', run: () => pane.go('#/genesis/app/' + id) }]}>${tab === 'chat' ? html`<${HelperChat} id=${id} page />` : html`<${Settings} app=${app} h=${h} />`}</${Page}>`;
}
