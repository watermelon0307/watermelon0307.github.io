// 密碼箱（密碼、證件）不在一般資料裡，整份都是密文，要主密碼才打得開。
// 地點有打開「私密的內容」而且有加密時，把密文另外放一份：每台裝置各寫各的，不互相覆蓋。放回來要在「回到以前」輸入主密碼。
import { sha256, utf8 } from './bytes.mjs';

const DIR = '密碼箱', markOf = ({ at, ...rest }) => sha256(utf8(JSON.stringify(rest)));
/** 有變才放。回傳這次的指紋，下次拿來比 */
export async function sendSafe(repo, dev, device, last = null) {
  const { vaultCopy } = await import('../modules/vault/io.mjs'), copy = await vaultCopy(); if (!copy) return last; const card = { ...JSON.parse(copy), device }, mark = await markOf(card); if (mark === last) return last;
  const path = repo.at(DIR, await repo.name(dev)); await repo.send([{ path, data: await repo.pack(card, path) }], '芝芝同步'); return mark;
}
/** 每台裝置放的那一份，新的在前：[{ name, device, at, text }]。讀不出來的 text 是 null */
export async function readSafes(repo) {
  const out = []; for (const f of await repo.list(repo.at(DIR))) if (!f.dir) try { const c = await repo.readJson(repo.at(DIR, f.name)); out.push({ name: f.name, device: c.device || '', at: c.at, text: JSON.stringify(c) }); } catch (e) { if (!['broken', 'notfound'].includes(e.code)) throw e; out.push({ name: f.name, device: '', at: '', text: null }); }
  return out.sort((a, b) => (a.at < b.at ? 1 : -1));
}
