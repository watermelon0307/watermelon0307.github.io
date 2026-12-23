// 專屬助手：上半是能聊的對話，設定裡決定它叫什麼、怎麼說話、能做什麼。它只看得到這一個應用。
import { html, useEffect, useLayoutEffect, useRef, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { db } from '../../../core/db.mjs';
import { shortId } from '../../../core/id.mjs';
import { nowISO } from '../../../core/time.mjs';
import { usePane } from '../../../core/router.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { Page, Section, Btn, IconBtn, Icon, Input, Area, Field, Toggle, Seg, Select, Options, Slider, Empty, Chip, pickObject, confirm, loadCSS, toast, useTalk, cx } from '../../../core/ui.mjs';
import { speak, stopSpeak, canSpeak } from '../../../core/speech.mjs';
import { Session } from '../../../ai/agent.mjs';
import { providers, takesHeat, isLocal } from '../../../ai/providers.mjs';
import { MODES, HEATS, modeOf, modelFor, pickedOf } from '../../../genesis/brain.mjs';
import { TONES, LENGTHS } from '../../../ai/personas.mjs';
import { skillList } from '../../../ai/skills.mjs';
import { mcpSig } from '../../../ai/mcp.mjs';
import { specOf, appTables } from '../../../genesis/install.mjs';
import { Message } from '../../chat/message.mjs';
import { CAN, MAX_REFS, helperOf, saveHelper, personaFor, newHelper } from './assist.mjs';
import { answer } from './offline.mjs';

loadCSS(new URL('../../chat/style.css', import.meta.url).href);
const live = new Map(), KEY = (id) => 'genesis.chat.' + id, KEEP = 60;
/** 每個應用一段對話，關掉再打開會接著。sub：不讓它去找別的助手幫忙，那樣會看到別的資料 */
async function talkTo(id) {
  if (live.has(id)) return live.get(id); const s = new Session({ persona: personaFor(store.peek(id)), save: false, sub: true }); s.appId = id; live.set(id, s); const old = await db.kvGet(KEY(id)).catch(() => null); if (Array.isArray(old) && !s.messages.peek().length) s.messages.value = old.map((m) => (m.state === 'run' ? { ...m, state: 'stopped' } : m));
  let t = 0; s.messages.subscribe((l) => { clearTimeout(t); t = setTimeout(() => db.kvSet(KEY(id), l.slice(-KEEP)).catch(() => {}), 400); }); return s;
}
const brain = (h, text) => modelFor(h, { use: 'chat', text, tools: true }), ready = (h) => navigator.onLine !== false && !!brain(h).provider;
const plain = (t) => String(t).replace(/[*_`#>|]|\[\[|\]\]/g, ''), voiceOf = (h) => ({ rate: h.rate || 1, ...(h.voice ? { voice: h.voice } : null) });
/** 問一句。沒有模型（或離線）就用看得懂的幾種說法回答，照樣照權限走 */
export async function ask(s, id, text) {
  const app = store.peek(id), h = helperOf(app); s.persona.value = personaFor(app); s.voice = voiceOf(h);
  if (ready(h)) { const { provider, why, heat } = brain(h, text), own = modeOf(h) === 'pick'; s.over = { provider: provider.id, why, heat, ...(own && h.model ? { model: h.model, modelSpec: h.modelSpec } : null) }; const m = await s.send(text, { refs: [id] }); if (h.say && m?.state === 'done' && canSpeak()) speak(plain(m.parts.filter((p) => p.t === 'text').map((p) => p.text).join('\n')), { id: m.id, ...s.voice }).catch(() => {}); return m; }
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
  return html`<div class=${cx('ge-chat', page && 'is-page')}><div class="ge-chat-in cz-scroll" ref=${box} aria-live="polite" aria-busy=${busy}>${msgs.length ? msgs.map((m, i) => html`<${Message} key=${m.id} m=${m} s=${s} last=${i === msgs.length - 1} />`) : html`<div class="ge-hello"><p>${h.greeting}</p><div class="cz-chips">${tipsOf(app).map((t) => html`<${Chip} key=${t} onClick=${() => send(t)}>${t}</${Chip}>`)}</div>${!ready(h) && html`<p class="ge-hmm">${brain(h).trouble || '現在沒有網路。'}現在聽得懂：加、找、幾筆、平均。<button type="button" class="cz-link" onClick=${() => { close?.(); pane.go('#/agents/models'); }}>接上模型</button></p>`}</div>`}</div>
    <form class="ge-ask" onSubmit=${(e) => { e.preventDefault(); send(); }}><${Area} value=${text} onInput=${set} rows=${1} max=${140} placeholder=${`問${h.name}`} onEnter=${() => send()} />${talk.can && html`<${IconBtn} n="microphone" label=${talk.on ? '停止聽寫' : '用說的'} on=${talk.on} onClick=${talk.toggle} />`}${busy ? html`<${IconBtn} n="stop" label="停止" onClick=${() => s.stop()} />` : html`<button type="submit" class="ge-send" disabled=${!text.trim()} aria-label="送出"><${Icon} n="arrow-up" /></button>`}</form></div>`;
}
const Picks = ({ list, empty, add, onAdd, onDrop }) => html`<div class="cz-chips">${list.map((x) => html`<${Chip} key=${x.id} onRemove=${() => onDrop(x.id)}>${x.name}</${Chip}>`)}<button type="button" class="ge-add" onClick=${onAdd}><${Icon} n="plus" />${list.length ? add : empty}</button></div>`;
/** 用哪個模型：三選一；指定時再挑服務和裡面的模型。創意程度只在那個模型收得下時出現 */
function Brain({ h, own }) {
  const mode = modeOf(h), list = providers(), now = brain(h), one = pickedOf(h);
  const service = (id) => { const p = list.find((x) => x.id === id); own({ mode: 'pick', provider: p?.id || null, model: null, modelSpec: null }); };
  const model = async () => { const { pickModel } = await import('../../agents/model-edit.mjs'); pickModel(one, (m) => own({ model: m.id, modelSpec: { ...(m.vision !== undefined ? { vision: m.vision } : null), ...(m.tools !== undefined ? { tools: m.tools } : null) } })); };
  return html`<${Options} label="用哪個模型" value=${mode} options=${MODES} onChange=${(m) => (m === 'pick' && !h.provider ? service((now.provider || list[0])?.id) : own({ mode: m }))} />
    ${mode === 'pick' && html`<div class="ge-two"><${Field} label="服務"><${Select} label="服務" value=${h.provider || ''} options=${[...(one ? [] : [{ v: h.provider || '', label: '已經拿掉了' }]), ...list.map((p) => ({ v: p.id, label: p.name }))]} onChange=${service} /></${Field}><${Field} label="模型"><button type="button" class="cz-sel" disabled=${!one} onClick=${model}><span>${one?.type === 'warmth' ? { 'warmth-advanced': '進階' }[one.model] || '基本' : one?.model || '選模型'}</span><${Icon} n="caret-down" class="cz-sel-c" /></button></${Field}></div>`}
    <p class="ge-hmm">${now.provider ? (mode === 'pick' ? (isLocal(now.provider) ? '這是本機模型，內容不會離開你的裝置。' : `問它的時候，會把相關的資料送到「${now.provider.name}」。`) : `現在會用「${now.provider.name}」。`) : html`${now.trouble}<a href="#/agents/models">接上模型</a>`}</p>
    ${now.provider && (takesHeat(now.provider) ? html`<${Field} label="創意程度"><${Seg} block label="創意程度" value=${h.heat} options=${HEATS} onChange=${(heat) => own({ heat })} /></${Field}>` : html`<p class="ge-hmm">「${now.provider.name}」不能調創意程度。</p>`)}`;
}
/** 唸出來的聲音。只列這台裝置有的 */
function Voice({ h, own }) {
  const [list, set] = useState([]), [test, setTest] = useState(false); useEffect(() => { let on = true; import('../../voice/reader.mjs').then(async (m) => { const l = await m.voicesFor('中文'); if (on) set(l.map((v) => ({ v: v.voiceURI, label: m.voiceName(v) }))); }).catch(() => {}); return () => { on = false; stopSpeak(); }; }, []);
  const gone = h.voice && list.length && !list.some((x) => x.v === h.voice), listen = async () => { if (test) return stopSpeak(); setTest(true); try { await speak(`你好，我是${h.name}。${h.greeting}`, { id: 'helper-try', ...voiceOf(h) }); } catch (e) { toast(e.message, { tone: 'warn' }); } finally { setTest(false); } };
  return html`<${Field} label="唸出來的聲音" hint=${gone ? '原本選的聲音這台沒有，先用平常的' : ''}><div class="ge-voice"><${Select} label="聲音" value=${gone ? '' : h.voice} options=${[{ v: '', label: '平常的聲音' }, ...list]} onChange=${(voice) => own({ voice })} /><${IconBtn} n=${test ? 'square' : 'volume-2'} label=${test ? '停' : '試聽'} onClick=${listen} /></div></${Field}>
    <${Field} label="唸的速度"><${Slider} label="唸的速度" min=${0.6} max=${1.8} step=${0.1} value=${h.rate || 1} format=${(x) => `${(+x).toFixed(1)} 倍`} onChange=${(rate) => own({ rate })} /></${Field}><${Field} row label="回答完直接唸" hint="不想唸時，按停止就好"><${Toggle} label="回答完直接唸" on=${!!h.say} onChange=${(say) => own({ say })} /></${Field}>`;
}
function Settings({ app, h }) {
  const spec = (p) => saveHelper(app.id, p), own = (p) => saveHelper(app.id, undefined, p), skills = skillList(), servers = mcpSig.value.servers || [], names = (ids, of) => ids.map((x) => ({ id: x, name: of(x) || '已經不在了' })), flip = (l, x) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]);
  return html`<div class="ge-set"><${Field} label="名字"><${Input} value=${h.name} maxlength=${12} onChange=${(v) => v.trim() && spec({ name: v.trim() })} /></${Field}><${Field} label="開場白"><${Input} value=${h.greeting} maxlength=${60} onChange=${(v) => spec({ greeting: v.trim() })} /></${Field}>
    <${Section} title="模型"><${Brain} app=${app} h=${h} own=${own} /></${Section}>
    <${Section} title="說話"><${Field} label="語氣"><${Seg} block value=${h.tone} options=${TONES.map(({ v, label }) => ({ v, label }))} onChange=${(tone) => own({ tone })} /></${Field}><${Field} label="回答長短"><${Seg} block value=${h.length} options=${LENGTHS.map(({ v, label }) => ({ v, label }))} onChange=${(length) => own({ length })} /></${Field}>${canSpeak() && html`<${Voice} h=${h} own=${own} />`}</${Section}>
    <${Section} title="它要知道的事"><${Field} label="給它的話" hint="例如：我不喜歡被劇透"><${Area} value=${h.prompt} rows=${3} onChange=${(e) => spec({ prompt: e.target.value })} /></${Field}>
      <${Field} label="參考內容" hint=${h.refs.length > 8 ? '前 8 份每次都先讀，其他的要用到才找' : '除了這個應用的資料，還可以看這些'}><${Picks} list=${names(h.refs, (x) => titleOf(store.get(x)))} empty="加筆記或檔案" add="再加" onAdd=${async (e) => { if (h.refs.length >= MAX_REFS) return toast(`最多放 ${MAX_REFS} 份，先拿掉用不到的。`); const o = await pickObject(e.currentTarget, { not: [app.id, ...h.refs], title: '讓它看哪一個' }); if (o) own({ refs: [...h.refs, o.id] }); }} onDrop=${(x) => own({ refs: h.refs.filter((y) => y !== x) })} /></${Field}>
      <${Field} row label="我的自我介紹和記憶" hint="芝芝平常記得的事，也讓它知道"><${Toggle} label="我的自我介紹和記憶" on=${!!h.about} onChange=${(about) => own({ about })} /></${Field}></${Section}>
    <${Section} title="能做什麼"><div class="ge-perms">${CAN.map(([k, name, sub]) => html`<${Field} key=${k} row label=${name} hint=${sub}><${Toggle} label=${name} on=${h.can[k]} onChange=${(on) => spec({ can: { [k]: on } })} /></${Field}>`)}</div>
      ${h.can.external && (servers.length ? html`<div class="cz-chips">${servers.map((x) => html`<${Chip} key=${x.id} on=${h.mcp.includes(x.id)} onClick=${() => own({ mcp: flip(h.mcp, x.id) })}>${x.name}</${Chip}>`)}</div>` : html`<p class="ge-hmm">還沒有接任何外部工具。<a href="#/agents/tools">到 AI 助理接一個</a></p>`)}</${Section}>
    ${skills.length > 0 && html`<${Section} title="技能"><div class="cz-chips">${skills.slice(0, 24).map((x) => html`<${Chip} key=${x.id} on=${h.skills.includes(x.id)} onClick=${() => own({ skills: flip(h.skills, x.id) })}>${x.title}</${Chip}>`)}</div></${Section}>`}
    <${Btn} kind="plain" icon="trash-2" onClick=${async () => { if (await confirm({ title: `不要「${h.name}」了？`, text: '對話會清掉，應用和資料不受影響。', ok: '拿掉助手', danger: true })) { live.get(app.id)?.clear(); live.delete(app.id); db.kvSet(KEY(app.id), []); saveHelper(app.id, null); } }}>拿掉助手</${Btn}></div>`;
}
export default function Helper({ id }) {
  const pane = usePane(), app = store.get(id), [tab, setTab] = useState('chat'), back = () => pane.go('#/genesis/apps/' + id); if (!app || app.deletedAt || !specOf(app)) return html`<${Page} title="助手" back><${Empty} icon="app-window" title="找不到這個應用" /></${Page}>`; const h = helperOf(app);
  if (!h) return html`<${Page} title="助手" sub=${app.title} back=${back}><${Empty} icon="sparkles" title=${`給「${app.title}」一個助手`} text="可以問它問題、請它幫你記一筆。它只看得到這個應用的資料，刪除前一定會先問你。" action=${html`<${Btn} kind="primary" onClick=${() => saveHelper(id, newHelper())}>加一個助手</${Btn}>`} /></${Page}>`;
  return html`<${Page} class="ge-helper" title=${h.name} sub=${app.title} back=${back} flush=${tab === 'chat'} actions=${html`<${Seg} value=${tab} options=${[{ v: 'chat', label: '對話' }, { v: 'set', label: '設定' }]} onChange=${setTab} />`} more=${[{ label: '清掉對話', icon: 'eraser', run: () => live.get(id)?.clear() }, { label: '打開應用', icon: 'app-window', run: () => pane.go('#/genesis/app/' + id) }]}>${tab === 'chat' ? html`<${HelperChat} id=${id} page />` : html`<${Settings} app=${app} h=${h} />`}</${Page}>`;
}
