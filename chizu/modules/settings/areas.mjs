import { contextual, searchable } from '../../ai/memory.mjs';
// AI 資料權限：八類，讀取和修改分開。設定的「隱私與安全」和 AI 中心的「權限」是同一張。
import { html } from '../../core/lib.mjs';
import { kinds, modules, isOn, toolList } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { active } from '../../core/lang.mjs';
import { AREAS, areaOfKind, readState, writeState, setRead, setWrite, kindOff, setKind } from '../../core/privacy.mjs';
import { go } from '../../core/router.mjs';
import { Icon, Select, Btn, menu, confirm, cx, loadCSS } from '../../core/ui.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);   // AI 中心也用這一張

const NAMES = { off: active ? '不開放' : '關閉', ask: '先問我', allow: '允許' };
const opts = (l) => l.map((v) => ({ v, label: NAMES[v] }));
// 這一類包含哪些：做好、開著的功能才列
const seen = (k) => !k.module || isOn(k.module), HOME = { health: 'health', expense: 'ledger', collection: 'database', record: 'database', sticky: 'sticky', person: 'contacts', place: 'objects', media: 'media', file: 'files', deck: 'cards', card: 'cards' };
export const kindsIn = (a) => [...kinds.values()].filter((k) => k.kind !== 'plugin' && areaOfKind(k.kind, k)?.id === a.id && seen(k) && (!HOME[k.kind] || isOn(HOME[k.kind])));
async function open(a, what, v) {
  if (v === 'off' || !a.secret) return true;
  return confirm({ title: `讓芝芝${what}「${a.name}」？`, text: `每次對話${what}之前仍會先問你。使用雲端模型時，內容會送到你選的服務。`, ok: '開啟' });
}
export function AreaTable() {
  settings.get('ai.kinds'); const mem = settings.get('ai.memory', []), outside = toolList().filter((t) => t.mcp || t.perm === 'external');
  const row = (a) => {
    const r = readState(a), w = writeState(a), l = kindsIn(a), out = l.filter((k) => kindOff(k.kind)), states = a.secret ? ['off', 'ask'] : ['off', 'ask', 'allow'];
    const pick = (e) => menu(e.currentTarget, l.map((k) => ({ label: k.name, icon: k.icon, checked: !kindOff(k.kind), run: () => setKind(k.kind, kindOff(k.kind)) })), { title: '包含哪些' });
    const sub = a.each ? (mem.length ? `${mem.filter(m=>contextual(m)||searchable(m)).length} / ${mem.length} 條可以使用` : '還沒有記住的事') : l.length ? (out.length ? `不含${out.map((k) => k.name).join('、')}` : l.slice(0, 5).map((k) => k.name).join('、')) : '目前沒有這類資料';
    return html`<li key=${a.id} class=${cx(r === 'off' && 'is-off')}><${Icon} n=${a.icon} /><button type="button" class="se-ar-n" onClick=${a.each ? () => go('#/settings/you') : l.length ? pick : undefined} disabled=${!a.each && !l.length}><b>${a.name}</b><small>${sub}</small></button>
      <div class="se-ar-c"><span>讀取</span><${Select} size="s" label=${`讀取${a.name}`} value=${r} options=${opts(a.each ? ['off', 'allow'] : states)} onChange=${async (v) => { if (await open(a, '讀取', v)) setRead(a, v); }} /></div>
      <div class="se-ar-c"><span>修改</span><${Select} size="s" label=${`修改${a.name}`} value=${w} disabled=${r === 'off'} options=${opts(states)} onChange=${async (v) => { if (await open(a, '修改', v)) setWrite(a, v); }} /></div></li>`;
  };
  return html`<ul class="se-ar"><li class="se-ar-h" aria-hidden="true"><span>資料</span><span>讀取</span><span>修改</span></li>${AREAS.map(row)}
    <li><${Icon} n="lock-keyhole" /><span class="se-ar-n"><b>加密筆記</b><small>上鎖的內容</small></span><em>一律禁止讀取</em></li>
    <li><${Icon} n="plug" /><span class="se-ar-n"><b>外部工具</b><small>${outside.length ? `${outside.length} 個，按工具授權` : '還沒有連接'}</small></span><${Btn} size="s" onClick=${() => go(outside.length ? '#/agents/perms' : '#/agents/connect')}>${outside.length ? '逐項設定' : '連接'}</${Btn}></li></ul>`;
}
