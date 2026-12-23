// 一個應用用哪個模型。設定存在 app.helper（這台裝置自己的事，不寫進規格）：
//   mode：'auto' 芝芝選（先用平常的那個，做不到才換）、'site' 跟著全站的分工、'pick' 指定 provider（連線）與 model（同一個服務裡的另一個模型）
//   heat：創意程度 0～1，null 是照服務自己的
//   modelFor(app.helper, { text, images, tools }) → { provider, why, heat, trouble }　provider 是 null 時 trouble 說明原因
import { providers, usable, takesHeat, isLocal } from '../ai/providers.mjs';
import { routeFor } from '../ai/route.mjs';

export const modeOf = (own) => own?.mode || (own?.provider ? 'pick' : 'auto');
/** 指定的連線，換成指定的模型 */
export function pickedOf(own) { const p = providers().find((x) => x.id === own?.provider); return p && own.model && own.model !== p.model ? { ...p, ...own.modelSpec, model: own.model } : p || null; }

const LONG = 20000;
/** 平常用的那個做不做得到這件事；做不到回一句為什麼要換 */
const lacks = (p, { text, images, tools }) => (images?.length && p.vision === false ? '看得懂圖' : tools && p.tools === false ? '會查資料' : (text?.length || 0) > LONG && p.context && p.context < text.length ? '讀得下這麼長的內容' : '');
function auto(need) {
  const { provider: first, why } = routeFor({ use: need.use, text: need.text, images: need.images }); if (!first) return { provider: null, why };
  const want = lacks(first, need); if (!want) return { provider: first, why };
  const others = providers().filter((p) => p.id !== first.id && usable(p) && !lacks(p, need)).sort((a, b) => isLocal(b) - isLocal(a) || (a.tested?.ms ?? 1e6) - (b.tested?.ms ?? 1e6));
  return others.length ? { provider: others[0], why: `換成${want}的` } : { provider: first, why };
}
export function modelFor(own, need = {}) {
  const mode = modeOf(own), ask = { use: 'chat', text: '', ...need }; let r;
  if (mode === 'pick') { const p = pickedOf(own); if (!usable(p)) return { mode, provider: null, why: '', heat: null, trouble: p ? `指定的「${p.name}」現在不能用。` : '指定的模型已經拿掉了。' }; r = { provider: p, why: '這個應用指定用它' }; }      // 指定了就不偷偷換別家，內容才不會送到沒答應的地方
  else r = mode === 'auto' ? auto(ask) : routeFor({ use: ask.use, text: ask.text, images: ask.images });
  return { mode, ...r, heat: Number.isFinite(own?.heat) && takesHeat(r.provider) ? own.heat : null, trouble: r.provider ? '' : '還沒接上模型。' };
}
export const MODES = [{ v: 'auto', label: '芝芝選', icon: 'sparkles', sub: '做不到才換' }, { v: 'site', label: '跟著全站', icon: 'globe', sub: '照 AI 中心' }, { v: 'pick', label: '指定', icon: 'cpu', sub: '固定用一個' }];
export const HEATS = [{ v: 0.2, label: '穩定' }, { v: null, label: '剛好' }, { v: 1, label: '多變' }];
/** 給人看的一句話：現在會用哪一個 */
export function modelSays(own) { const m = modelFor(own), p = m.provider, name = p && [p.name, p.type !== 'warmth' && p.model].filter(Boolean).join('・'); return p ? `${MODES.find((x) => x.v === m.mode).label}・${name}` : m.trouble; }
