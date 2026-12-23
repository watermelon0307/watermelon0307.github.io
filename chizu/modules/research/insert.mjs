// 把引用放進筆記：文中一段（連回來源），最後一塊是會自己更新的參考書目。
import { store } from '../../core/store.mjs';
import { style, zhEmph, look } from './data.mjs';
import { makeCiter, asMd } from './cite/cite.mjs';

const LINK = /#\/research\/s\/([\w-]+)/g;
/** 這些區塊裡引用過的來源，照先後 */
export const citedIn = (blocks) => [...new Set([...JSON.stringify(blocks || []).matchAll(LINK)].map((m) => m[1]))].map(look).filter((s) => s?.kind === 'source' && !s.deletedAt);
/** 一段引用。給 before（已經引用過的）時 IEEE 的編號才會接下去 */
export const citeMd = (s, { before = [], at = '', style: st } = {}) => { const list = [...before.filter((x) => x.id !== s.id), s]; return `[${asMd(makeCiter(list, { style: st || style(), zhEmph: zhEmph() }).cite(s.id, { at }))}](#/research/s/${s.id})`; };
export async function putCite(noteId, s, { at = '', text = '' } = {}) {
  const [{ writeNote }, { newBlock, newBlockId }] = await Promise.all([import('../notes/data.mjs'), import('../../fmt/blocks.mjs')]), blocks = store.peek(noteId)?.blocks; if (!Array.isArray(blocks)) return false;
  const p = newBlock('paragraph', { content: (text ? text + ' ' : '') + citeMd(s, { before: citedIn(blocks), at }) }), i = blocks.findIndex((b) => b.type === 'refs'); writeNote(noteId, { blocks: i < 0 ? [...blocks, p, { id: newBlockId(), type: 'refs', indent: 0, style: '' }] : [...blocks.slice(0, i), p, ...blocks.slice(i)] }, { label: '插入引用' }); return true;
}
