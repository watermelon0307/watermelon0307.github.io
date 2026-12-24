// 區塊種類的登記處。文字類在 blocks-text.mjs，特殊區塊在 blocks/，其他模組也可以加自己的。
//
//   defineBlock({
//     type, name, group, icon, keywords,        group：下面 GROUPS 的 id 或中文名稱
//     text: true|false,                         是不是一段可以打字的行內文字
//     make() → 欄位（或整個區塊）,                新增時的預設內容；id、indent 由編輯器補
//     View({ block, update, api, readOnly, selected }),
//                                               text:false 畫整個區塊；text:true 只畫文字左邊那一小塊（圖示、角色名），文字本身由編輯器畫
//     toText(block) → 純文字,                    搜尋、字數、轉換成文字時用
//     menu(block, api) → 選單項目,               放進區塊選單最上面
//     still(block, blocks) → 一般區塊的陣列,     連到別的東西的區塊（試算表、小應用）離開芝芝時變成什麼；匯出、分享、快照用，見 still.mjs
//     turnInto: [type…],                        可以轉換成哪些種類（文字類彼此之間不用寫）
//     from(block) → 欄位,                        從別種區塊轉過來時怎麼接內容（沒給就用純文字放進 content）
//     variants: [{ id, name, icon, keywords, fields }],   同一種區塊在選單裡分成好幾項（標題 1、2、3）
//     when() → 真假                             現在能不能新增
//   })
//   update(patch, { merge, label })             改這一塊；連續調整（拖拉寬度、打字）給同一個 merge 就併成一步復原
import { signal } from '../core/lib.mjs';
import { newBlock, isBlockType, newBlockId, blocksToText } from '../fmt/blocks.mjs';

export const GROUPS = [
  ['text', '基礎文字'], ['list', '清單'], ['media', '媒體'], ['code', '程式開發'], ['math', '數學'], ['data', '資料庫'],
  ['visual', '視覺化'], ['interact', '互動'], ['relate', '關聯'], ['ai', 'AI'], ['more', '進階']
];
const types = new Map();
export const blocksSig = signal(0);                     // 有新的種類登記時加一，選單與畫面跟著更新

const groupId = (g) => GROUPS.find(([id, name]) => id === g || name === g)?.[0] || 'more';

export function defineBlock(def) {
  if (!def?.type) throw new Error('defineBlock 要給 type');
  const d = { name: def.type, icon: 'square', keywords: '', text: false, turnInto: [], ...def, group: groupId(def.group) };
  types.set(d.type, d);
  blocksSig.value = blocksSig.peek() + 1;
  return d;
}
export const blockType = (type) => types.get(type) || null;
export const isTextType = (type) => !!types.get(type)?.text;
export const blockName = (block) => {
  const d = types.get(block?.type);
  const v = d?.variants?.find((x) => matches(block, x.fields));
  return v?.name || d?.name || '內容';
};
const matches = (block, fields) => Object.entries(fields || {}).every(([k, v]) => block[k] === v);

// 選單要的清單：[{ id, name, items:[{ id, type, name, icon, keywords, fields }] }]
export function blockGroups({ textOnly = false } = {}) {
  blocksSig.value;
  const items = [...types.values()].filter((d) => (!textOnly || d.text) && !d.hidden && (!d.when || d.when())).flatMap(itemsOf);
  return GROUPS.map(([id, name]) => ({ id, name, items: items.filter((x) => x.group === id) })).filter((g) => g.items.length);
}
function itemsOf(d) {
  const base = { type: d.type, group: d.group, icon: d.icon };
  if (!d.variants) return [{ ...base, id: d.type, name: d.name, keywords: d.keywords, fields: null }];
  return d.variants.map((v) => ({ ...base, ...v, id: v.id || d.type, icon: v.icon || d.icon, keywords: `${d.name} ${d.keywords} ${v.keywords || ''}`, fields: v.fields || null }));
}

// 新的一塊。模組自己定義的種類 fmt/ 不認得，直接組起來；其餘交給 fmt/ 補齊欄位
export function createBlock(type, fields = {}) {
  const made = { ...(types.get(type)?.make?.() || {}), ...fields };
  if (isBlockType(type)) return newBlock(type, { ...made, id: fields.id });
  return { content: '', indent: 0, ...made, type, id: fields.id || newBlockId() };
}
// 一塊的純文字
export function blockText(block) {
  const d = types.get(block?.type);
  if (d?.toText) return String(d.toText(block) ?? '');
  return isBlockType(block?.type) ? blocksToText([{ ...block, indent: 0 }]) : String(block?.content || '');
}
