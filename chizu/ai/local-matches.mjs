// 對話裡的本機搜尋與筆記清單。找資料與顯示舊結果都要使用現在的權限。
import { tools, regSig, canLeave, canSearchLocally, permFor, isOn } from '../core/registry.mjs';
import { readPolicy } from '../core/privacy.mjs';
import { allowedTools, inScope, personaRaw } from './personas.mjs';

// 工具設為「每次詢問」時，這次同意只給這批編號使用。重載、換角色或變更權限後都要再問。
const agreed = new WeakMap();
export function rememberMatch(ids, personaId, policy) {
  if (policy && policy === readPolicy.peek()) agreed.set(ids, {personaId, policy});
}
export function matchScope(personaId, spaceId, tool = 'search_all', ids) {
  if (tool !== 'search_all' && tool !== 'list_notes') return null;
  regSig.value;
  const policy = readPolicy.value;
  const t = tools.get(tool), persona = personaRaw(personaId || 'chizu');
  if (!t || !persona || (t.module && !isOn(t.module)) || !allowedTools(persona, [t]).length) return null;
  const access = permFor(t, {source:'ai',local:true,spaceId});
  const once = tool === 'list_notes' && ids && agreed.get(ids);
  if (access !== 'allow' && !(access === 'ask' && once?.policy === policy && once.personaId === persona.id)) return null;
  return o => canSearchLocally(o) && canLeave(o) && inScope(persona, o)
    && (tool !== 'list_notes' || o.kind === 'note' && !o.archived);
}
