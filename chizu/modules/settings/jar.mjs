// 芝芝的起司罐：芝芝知道你什麼、記得什麼、怎麼回你。每一條記憶都能單獨關掉、改、忘掉。
import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { fmtAgo, nowISO } from '../../core/time.mjs';
import { shortId } from '../../core/id.mjs';
import { areaOf, readState, setRead, writeState, setWrite } from '../../core/privacy.mjs';
import { TONES, LENGTHS, LEADS, personaRaw, savePersona, personaList } from '../../ai/personas.mjs';
import { Section, List, Field, Area, Input, Select, Toggle, Btn, IconBtn, Row, prompt, toast } from '../../core/ui.mjs';

const S = (k, d) => settings.get(k, d), set = (k, d) => (v) => settings.set(k, v === d ? undefined : v);
export function You() {
  return html`<${Section} title="個人資料"><div class="cz-form"><${Field} label="怎麼稱呼你"><${Input} value=${S('ai.call', '')} onInput=${set('ai.call', '')} placeholder="名字或暱稱" aria-label="怎麼稱呼你" /></${Field}><${Field} label="關於你"><${Area} value=${S('ai.about', '')} rows=${3} onInput=${set('ai.about', '')} placeholder="例如：設計系大三，平日下午有課" aria-label="關於你" /></${Field}></div></${Section}>`;
}

export function Memory() {
  const mind = areaOf('mind'), on = readState(mind) !== 'off', mem = S('ai.memory', []), put = (l) => settings.set('ai.memory', l.length ? l : undefined);
  const add = async () => { const t = await prompt({ title: '要芝芝記住什麼', placeholder: '例如：我對花生過敏' }); if (t?.trim()) put([...mem, { id: shortId(), text: t.trim().slice(0, 300), at: nowISO() }]); };
  const edit = async (m) => { const t = await prompt({ title: '修改記憶', value: m.text }); if (t?.trim()) put(mem.map((x) => (x.id === m.id ? { ...x, text: t.trim().slice(0, 300) } : x))); };
  const drop = (m) => { put(mem.filter((x) => x.id !== m.id)); toast('已忘掉', { action: { label: '復原', run: () => put(mem) } }); };
  const flip = (m, v) => put(mem.map((x) => { if (x.id !== m.id) return x; const n = { ...x, off: true }; if (v) delete n.off; return n; }));
  return html`<${Section} title="記憶" action=${html`<${Btn} size="s" icon="plus" onClick=${add}>新增</${Btn}>`}><${List}><${Field} row label="回答時使用記憶"><${Toggle} on=${on} label="回答時使用記憶" onChange=${(v) => setRead(mind, v ? 'allow' : 'off')} /></${Field}>
    ${on && html`<${Field} row label="聊天時自動記住" hint="只記你要求記住的事"><${Select} size="s" label="聊天時自動記住" value=${writeState(mind)} options=${[{ v: 'allow', label: '直接記' }, { v: 'ask', label: '先問我' }, { v: 'off', label: '不記' }]} onChange=${(v) => setWrite(mind, v)} /></${Field}>`}
    ${mem.map((m) => html`<${Row} key=${m.id} class=${m.off || !on ? 'is-dim' : ''} title=${m.text} sub=${[m.at && fmtAgo(m.at), m.off && '暫不使用'].filter(Boolean).join('・')} onClick=${() => edit(m)} end=${html`<${Toggle} on=${!m.off} disabled=${!on} label=${`使用「${m.text.slice(0, 12)}」`} onChange=${(v) => flip(m, v)} /><${IconBtn} n="trash" size="s" label=${`忘掉「${m.text.slice(0, 12)}」`} onClick=${() => drop(m)} />`} />`)}</${List}>${!mem.length && html`<p class="se-none">還沒有。聊天時說「記住……」就會出現在這裡。</p>`}</${Section}>`;
}

// 和 AI 中心「助手」裡芝芝的設定是同一份
export function Reply() {
  const p = personaRaw('chizu'), v = p?.voice || {}, up = (k) => (x) => savePersona('chizu', { voice: { ...v, [k]: x } }), o = (l) => l.map(({ v: x, label }) => ({ v: x, label }));
  return html`<${Section} title="回覆偏好"><${List}><${Field} row label="語氣"><${Select} size="s" label="語氣" value=${v.tone || 'warm'} options=${o(TONES)} onChange=${up('tone')} /></${Field}><${Field} row label="長短"><${Select} size="s" label="長短" value=${v.length || 'mid'} options=${o(LENGTHS)} onChange=${up('length')} /></${Field}><${Field} row label="主動提醒"><${Select} size="s" label="主動提醒" value=${v.lead || 'wait'} options=${o(LEADS)} onChange=${up('lead')} /></${Field}><${Field} row label="預設助手"><${Select} size="s" label="預設助手" value=${S('ai.persona', 'chizu')} options=${personaList().map((x) => ({ v: x.id, label: x.title }))} onChange=${set('ai.persona', 'chizu')} /></${Field}></${List}>
    <div class="cz-form"><${Field} label="其他要求"><${Area} value=${S('ai.tone', '')} rows=${2} onInput=${set('ai.tone', '')} placeholder="例如：講重點就好，不用每次都鼓勵我" aria-label="其他要求" /></${Field}></div></${Section}>`;
}
