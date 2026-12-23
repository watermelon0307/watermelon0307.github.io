// 小隊跑起來的樣子：一位接一位，看得到每個人交出什麼、動了什麼。離開這一頁也會繼續跑，回來時接著看。
import { html, signal, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { PERMS, titleOf, tools, runTool } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { Icon, Btn, Chip, Clamp, Input, Md, Spinner, ObjChip, copyText, toast, cx } from '../../core/ui.mjs';
import { runTeam, keepRun, roleOf, whoOf } from '../../ai/team.mjs';
import { personaRaw } from '../../ai/personas.mjs';
import { Preview } from '../chat/message.mjs';
import { Portrait, fail, talkTo } from './kit.mjs';

const live = new Map();                                                               // 小隊 id → { run, wait, ctl }
export const liveOf = (id) => { if (!live.has(id)) live.set(id, { run: signal(null), wait: signal(null), ctl: null }); return live.get(id); };
const here = (id) => location.hash.includes('/team/' + id);
/** 開始跑。需要你決定的事會停下來等，不在這一頁時用提示叫你回來 */
export async function startTeam(id, goal, input) {
  const L = liveOf(id); if (L.ctl) return false; const name = titleOf(store.peek(id)); L.ctl = new AbortController();
  L.run.value = { goal, steps: [], used: { calls: 0, tokens: 0, coins: 0, ms: 0 }, state: 'run' };
  const hold = (x) => new Promise((yes) => { L.wait.value = { ...x, done: (v) => { L.wait.value = null; yes(v); } }; if (!here(id)) toast(`「${name}」在等你決定`, { icon: 'hand', action: { label: '去看', run: () => go('#/agents/team/' + id) } }); });
  let ok = false;
  try {
    const r = await runTeam(id, { goal, input, signal: L.ctl.signal, onStep: (x) => { L.run.value = x; }, confirm: (x) => hold({ type: 'confirm', ...x }), ask: (question, options) => hold({ type: 'ask', question, options }) });
    keepRun(id, r); ok = true; if (!here(id)) toast(r.ok ? `「${name}」做完了` : `「${name}」停下來了：${r.stopped || r.error?.message}`, { action: { label: '去看', run: () => go('#/agents/team/' + id) } });
  } catch (e) { fail(e); } finally { L.ctl = null; L.wait.value?.done(null); L.run.value = null; }
  return ok;
}
export const stopTeam = (id) => { const L = liveOf(id); L.ctl?.abort(); L.wait.value?.done(null); };

// ---------- 等你決定 ----------
// 工具的參數用它自己的中文名稱列出來，不把程式的寫法丟給人看
function Args({ name, args = {} }) {
  const props = tools.get(name)?.params?.properties || {}, list = Object.entries(args).filter(([, v]) => v != null && v !== '');
  return list.length ? html`<dl class="ag-args">${list.map(([k, v]) => html`<div key=${k}><dt>${props[k]?.title || k}</dt><dd>${typeof v === 'object' ? JSON.stringify(v, null, 1) : String(v)}</dd></div>`)}</dl>` : null;
}
export function Waiting({ w }) {
  const [v, set] = useState('');
  if (w.type === 'ask') return html`<section class="ag-hold" role="alert"><${Icon} n="circle-question-mark" /><div><b>${w.question}</b>${w.options?.length > 0 && html`<div class="cz-chips">${w.options.map((o, i) => html`<${Chip} key=${i} onClick=${() => w.done(o)}>${o.label ?? o}</${Chip}>`)}</div>`}<div class="ag-hold-t"><${Input} value=${v} onInput=${set} onEnter=${() => v.trim() && w.done(v.trim())} placeholder="或自己寫" /><${Btn} disabled=${!v.trim()} onClick=${() => w.done(v.trim())}>回答</${Btn}></div></div></section>`;
  return html`<section class="ag-hold" role="alert"><${Icon} n="hand" /><div><b>${w.step?.name || '小隊'}想${PERMS[w.perm]}：${w.title}</b><${Preview} value=${w.preview} />${!w.preview && html`<${Args} name=${w.name} args=${w.args} />`}<footer class="ag-foot"><${Btn} onClick=${() => w.done(false)}>先不要</${Btn}><${Btn} kind=${w.perm === 'delete' ? 'danger' : 'primary'} onClick=${() => w.done(true)}>可以，${PERMS[w.perm]}</${Btn}></footer></div></section>`;
}

// ---------- 過程：一位一段，中間用線接起來 ----------
const sec = (ms) => (ms < 1000 ? '' : ms < 60000 ? `${Math.round(ms / 1000)} 秒` : `${Math.floor(ms / 60000)} 分 ${Math.round((ms % 60000) / 1000)} 秒`);
const MARK = { ok: 'check', bad: 'x', stop: 'square' }, DID = { ok: 'check', ask: 'hand', run: 'dots-three', no: 'prohibit', stop: 'square' };
export const Head = ({ role, persona, size = 36 }) => { const d = roleOf(role), p = persona && personaRaw(persona); return p ? html`<${Portrait} p=${p} size=${size} />` : html`<span class=${'ag-role t-' + d.tone} style=${{ '--av': size + 'px' }}><${Icon} n=${d.icon} /></span>`; };
function Step({ s }) {
  const d = roleOf(s.role), next = s.plan && s.plan.next !== 'done' && roleOf(s.plan.next), made = [...new Set((s.did || []).flatMap((x) => x.ids || []))].filter((id) => store.peek(id) && !store.peek(id).deletedAt).slice(0, 8), acts = (s.did || []).filter((x) => x.perm !== 'read');
  return html`<li class=${cx('ag-leg', 'is-' + s.status)}><${Head} role=${s.role} persona=${s.persona} /><div class="ag-leg-b"><header><b>${s.name}</b>${s.who && html`<span>${s.who}</span>`}${s.round && html`<em>第 ${s.round} 次修改</em>`}${s.verdict && html`<em class=${s.verdict === 'pass' ? 't-ok' : 't-warn'}>${s.verdict === 'pass' ? '通過' : '退回修改'}</em>`}<span class="sp" /><small>${sec(s.ms)}</small>${s.status === 'run' ? html`<${Spinner} size=${16} />` : html`<${Icon} n=${MARK[s.status] || 'check'} />`}</header>
    ${next ? html`<p>下一步交給${next.name}${s.plan.why ? `：${s.plan.why}` : ''}</p>` : s.text && html`<${Clamp} lines=${s.role === 'guardian' ? 6 : 4}><${Md} text=${s.text} /></${Clamp}>`}${s.error && html`<p class="ag-bad">${s.error}</p>`}${!s.text && !s.error && s.status === 'run' && html`<p>${d.job}中</p>`}
    ${acts.length > 0 && html`<ul class="ag-did">${acts.map((x) => html`<li key=${x.id}><${Icon} n=${DID[x.status] || 'x'} />${x.message || x.title}</li>`)}</ul>`}${made.length > 0 && html`<div class="cz-chips">${made.map((id) => html`<${ObjChip} key=${id} id=${id} />`)}</div>`}</div></li>`;
}
export function Relay({ run, team }) {
  const on = run.state === 'run', done = new Set(run.steps.map((s) => s.role)), left = on && team.mode !== 'lead' ? team.roles.filter((r) => !r.off && !done.has(r.role)) : [];
  return html`<ol class="ag-relay">${run.steps.map((s) => html`<${Step} key=${s.id} s=${s} />`)}${left.map((r) => html`<li key=${r.id} class="ag-leg is-next"><${Head} role=${r.role} persona=${whoOf(r)?.id} /><div class="ag-leg-b"><header><b>${roleOf(r.role).name}</b><span>${whoOf(r)?.title || ''}</span></header></div></li>`)}</ol>`;
}
export const usedText = (u) => [u.calls && `呼叫模型 ${u.calls} 次`, u.coins && `${u.coins} 虹幣`, sec(u.ms || 0)].filter(Boolean).join('，');

// ---------- 成果 ----------
export function Result({ run, team, again }) {
  const save = async () => {
    const line = run.text.split('\n').find((l) => l.trim()) || run.goal, title = line.replace(/^#+\s*/, '').replace(/[*_`]/g, '').slice(0, 60), markdown = run.text.replace(/^#\s+.*\n+/, '');
    try { const to = tools.has('create_note') ? (await runTool('create_note', { title, markdown }, { source: 'user' })).open : '#/notes/' + store.create('note', { title, markdown }, { label: '把成果存成筆記' }).id; toast('存成筆記了', { icon: 'notebook-text', action: { label: '打開', run: () => go(to || '#/notes') } }); } catch (e) { fail(e); }
  };
  return html`<section class="ag-card ag-res"><header><div><b>${run.ok ? '成果' : run.state === 'stopped' ? '停在一半' : '沒有做完'}</b><small>${fmtAgo(run.at)}${usedText(run.used) ? `，${usedText(run.used)}` : ''}</small></div></header>
    ${!run.ok && html`<p class="ag-need"><${Icon} n="info" />${run.stopped || run.error?.message || '中途出了問題'}${run.text ? '。已經做好的部分留在下面。' : '。'}</p>`}
    ${run.text ? html`<${Clamp} lines=${18}><${Md} text=${run.text} /></${Clamp}>` : run.ok && html`<p class="ag-quiet">沒有要交出的文字，做了什麼看下面的過程。</p>`}
    <footer class="ag-adds">${run.text && html`<${Btn} icon="notebook-text" onClick=${save}>存成筆記</${Btn}><${Btn} icon="copy" onClick=${async () => (await copyText(run.text)) && toast('已複製')}>複製</${Btn}><${Btn} icon="message-circle" onClick=${() => talkTo('chizu', `這是「${team.title}」小隊做出來的成果，我想接著討論：\n\n${run.text.slice(0, 6000)}`)}>跟芝芝討論</${Btn}>`}<${Btn} kind="plain" icon="refresh-cw" onClick=${() => again(run.goal)}>再跑一次</${Btn}></footer></section>`;
}
