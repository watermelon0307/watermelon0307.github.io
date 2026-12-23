// 給模型看的說明：有哪些元件、步驟，各有什麼屬性。從目錄自動產生，加了元件這裡就會有。
import { kit, KIT_GROUPS } from './catalog.mjs';
import { steps, STEP_GROUPS } from './steps.mjs';

const propText = (p) => `${p.id}${p.type === 'select' ? `(${p.options.map((o) => o.v).filter((v) => v !== '').join('|')})` : p.type === 'text' || p.type === 'longtext' ? '' : ':' + p.type}`;
const compText = (c, brief) => `- ${c.type}（${c.name}）${[c.kids && '可放元件', c.data === 'list' && '要 data 清單', c.data === 'value' && '可用 data 算數字', c.data === 'chart' && '要 data 的 group＋calc', c.bind && '有 bind'].filter(Boolean).join('、')}：${brief ? c.props.filter((p) => !p.adv).map((p) => p.id).join(' ') : c.props.filter((p) => !p.adv).map(propText).join('、')}${c.events.length ? `；事件 ${c.events.map((e) => e.id).join(' ')}` : ''}${c.desc ? `。${c.desc}` : ''}`;
const stepText = (s) => `- ${s.id}（${s.name}）：${s.fields.map((f) => (f.type === 'select' ? propText(f) : f.id)).join('、') || '不用填'}`;
export function guide({ part = 'all', brief = false } = {}) {
  const out = []; if (part !== 'steps') out.push('【元件】', ...KIT_GROUPS.flatMap(([id, name]) => [`${name}`, ...kit().filter((c) => c.group === id).map((c) => compText(c, brief))])); if (part !== 'components') out.push('【步驟】', ...STEP_GROUPS.flatMap(([id, name]) => [name, ...steps().filter((s) => s.group === id).map(stepText)])); return out.join('\n');
}
