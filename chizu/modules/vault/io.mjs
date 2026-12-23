// 匯出、還原、給備份用的整份密文。加密檔就是資料庫裡那些密文原封不動放進一個檔案：鎖著也做得出來，打開要用匯出當時的主密碼或復原碼。
//   vaultCopy() → 文字｜null（還沒有密碼箱）　　restoreVault(文字, { password｜code }) → { added, updated, same }
import * as safe from './safe.mjs';
import { headToText, headFromText, rowToText, rowFromText, openVault, unseal, unsealBytes, CryptError } from './crypt.mjs';
import { writeCsv } from './import-csv.mjs';
import { nowISO, today } from '../../core/time.mjs';

const FORMAT = 'chizu-vault', BAD = '這不是密碼箱匯出的加密檔，或檔案不完整。';
const packed = (list) => Object.fromEntries(list.map(([id, r]) => [id, rowToText(r)])), opened = (map) => Object.entries(map).map(([id, r]) => [id, rowFromText(r)]);
export async function vaultCopy() { const all = await safe.raw(); return all && JSON.stringify({ format: FORMAT, v: 1, at: nowISO(), head: headToText(all.head), rows: packed(all.rows), parts: packed(all.parts) }); }
export function readCopy(text) {
  let p; try { p = JSON.parse(text); } catch { throw new Error(BAD); }
  if (p?.format !== FORMAT || !p.head?.pass || !p.rows) throw new Error(BAD); if (p.v > 1) throw new Error('這個檔案是比較新的版本匯出的，先更新芝芝再試。');
  try { return { at: p.at, head: headFromText(p.head), rows: opened(p.rows), parts: opened(p.parts || {}) }; } catch { throw new Error(BAD); }
}
export async function restoreVault(text, by) {
  const copy = typeof text === 'string' ? readCopy(text) : text; await safe.boot(); let key;
  try { key = await openVault(copy.head, by); } catch (e) { throw e.code === 'wrong' ? new CryptError('wrong', by.code ? '復原碼不對' : '主密碼不對。要用匯出當時的那一組。') : e; }
  const items = (await Promise.all(copy.rows.map(async ([id, r]) => { const v = await unseal(key, 'row', id, r); return v && v.type !== 'draft' ? { ...v, id } : null; }))).filter(Boolean);
  if (safe.state.peek() === 'none') { await safe.adopt(copy); await safe.unlock(by); return { added: items.length, updated: 0, same: 0 }; }
  const parts = new Map(copy.parts), entries = []; let updated = 0, same = 0;
  for (const it of items) {
    const old = safe.find(it.id); if (old && old.updatedAt >= it.updatedAt) { same++; continue; } if (old) updated++;
    const photos = {}; for (const [side, ref] of Object.entries(it.photos || {})) photos[side] = new Blob([await unsealBytes(key, ref, ref.parts.map((p) => parts.get(p)))], { type: ref.type });
    entries.push({ item: it, photos });
  }
  if (entries.length) await safe.saveMany(entries); return { added: entries.length - updated, updated, same };
}
export const fileName = (ext) => `芝芝密碼箱-${today()}.${ext}`;
export const plainCsv = () => writeCsv(safe.live.peek());
export const plainJson = () => JSON.stringify({ format: 'chizu-vault-plain', at: nowISO(), items: safe.live.peek().map(({ photos, files, ...it }) => it) }, null, 2);
