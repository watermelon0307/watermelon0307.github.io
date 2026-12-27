// 芝芝的起司罐：芝芝知道你什麼、記得什麼、怎麼回你。每一條記憶都能單獨關掉、改、忘掉。
import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { TONES, LENGTHS, LEADS, personaRaw, savePersona, personaList } from '../../ai/personas.mjs';
import { Section, List, Field, Area, Input, Select, Toggle, Btn, IconBtn, Row, prompt, toast } from '../../core/ui.mjs';

const S = (k, d) => settings.get(k, d), set = (k, d) => (v) => settings.set(k, v === d ? undefined : v);
export function You() {
  return html`<${Section} title="個人資料"><div class="cz-form"><${Field} label="怎麼稱呼你"><${Input} value=${S('ai.call', '')} onInput=${set('ai.call', '')} placeholder="名字或暱稱" aria-label="怎麼稱呼你" /></${Field}><${Field} label="關於你"><${Area} value=${S('ai.about', '')} rows=${3} onInput=${set('ai.about', '')} placeholder="例如：設計系大三，平日下午有課" aria-label="關於你" /></${Field}></div></${Section}>`;
}

export { Memory } from './memory.mjs';

// 和 AI 中心「助手」裡芝芝的設定是同一份
export function Reply() {
  const p = personaRaw('chizu'), v = p?.voice || {}, up = (k) => (x) => savePersona('chizu', { voice: { ...v, [k]: x } }), o = (l) => l.map(({ v: x, label }) => ({ v: x, label }));
  return html`<${Section} title="回覆偏好"><${List}><${Field} row label="語氣"><${Select} size="s" label="語氣" value=${v.tone || 'warm'} options=${o(TONES)} onChange=${up('tone')} /></${Field}><${Field} row label="長短"><${Select} size="s" label="長短" value=${v.length || 'mid'} options=${o(LENGTHS)} onChange=${up('length')} /></${Field}><${Field} row label="主動提醒"><${Select} size="s" label="主動提醒" value=${v.lead || 'wait'} options=${o(LEADS)} onChange=${up('lead')} /></${Field}><${Field} row label="預設助手"><${Select} size="s" label="預設助手" value=${S('ai.persona', 'chizu')} options=${personaList().map((x) => ({ v: x.id, label: x.title }))} onChange=${set('ai.persona', 'chizu')} /></${Field}></${List}>
    <div class="cz-form"><${Field} label="其他要求"><${Area} value=${S('ai.tone', '')} rows=${2} onInput=${set('ai.tone', '')} placeholder="例如：講重點就好，不用每次都鼓勵我" aria-label="其他要求" /></${Field}></div></${Section}>`;
}
