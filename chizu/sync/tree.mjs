// 看得懂的檔案：筆記是 Markdown、其他是 JSON、附件照原檔，和自動化的「備份」同一種樣子。只從芝芝寫過去，沒改過的不送。
import { filesOf, connection } from '../connect/index.mjs';
import { book } from './local.mjs';
import { Repo } from './repo.mjs';
import { rulesOf, ALL } from './parts.mjs';
import { slices } from './engine.mjs';

export const TREE = '芝芝備份';
const typeOf = (p) => (p.endsWith('.json') ? 'application/json' : p.endsWith('.md') ? 'text/markdown;charset=utf-8' : undefined);
export async function runTree(p, { signal, report }) {
  const { planBackup } = await import('../flow/nodes/backup.mjs'), plan = await planBackup({ what: p.parts || ALL, includePrivate: false }), max = rulesOf(p).maxFile, big = plan.files.filter((f) => f.read && f.size > max), files = plan.files.filter((f) => !big.includes(f));
  const repo = new Repo({ files: filesOf(p.connId), root: p.dir || TREE, batch: connection(p.connId)?.service === 'github', signal }), key = 'tree:' + p.id, there = await repo.list(repo.root);
  const old = there.length ? (await book.get('kv', key)) || {} : {}, now = Object.fromEntries(files.map((f) => [f.path, f.hash])), news = files.filter((f) => old[f.path] !== f.hash), total = news.reduce((n, f) => n + f.size, 0) || 1; let sent = 0;
  const groups = slices(news, 8e6, (f) => f.size + 2000);
  for (const [i, g] of groups.entries()) {
    const list = []; for (const f of g) list.push({ path: repo.at(f.path), data: f.read ? await f.read() : new TextEncoder().encode(f.data), type: typeOf(f.path), f });
    await repo.send(list, `芝芝備份${groups.length > 1 ? `（${i + 1}/${groups.length}）` : ''}：${g.length} 個檔案`, { onDone: ({ f }) => { old[f.path] = f.hash; sent += f.size; report({ text: '放上檔案', at: 0.1 + 0.85 * (sent / total) }); } }); await book.set('kv', key, old);
  }
  const gone = Object.keys(old).filter((x) => !(x in now)); if (p.prune) { await repo.removeMany(gone.map((x) => repo.at(x))); for (const x of gone) delete old[x]; } if (gone.length) await book.set('kv', key, old);
  return { pushed: news.length, count: plan.counts.filter((c) => c.v !== 'files').reduce((n, c) => n + c.n, 0), files: files.filter((f) => f.read).length, bytes: files.reduce((n, f) => n + f.size, 0), skipped: big.length };
}
/** 讀回來核對：每個檔案都真的下載一次 */
export async function checkTree(p, { signal, report }) {
  const { planBackup } = await import('../flow/nodes/backup.mjs'), repo = new Repo({ files: filesOf(p.connId), root: p.dir || TREE, signal }), old = (await book.get('kv', 'tree:' + p.id)) || {}, paths = Object.keys(old), plan = new Map((await planBackup({ what: p.parts || ALL })).files.map((f) => [f.path, f])), bad = []; let bytes = 0;
  for (const [i, path] of paths.entries()) {
    report({ text: path.split('/').pop(), at: i / paths.length }); let got = null; try { got = await repo.read(repo.at(path)); } catch (e) { if (e.code !== 'notfound') throw e; }
    const f = plan.get(path), same = f && f.hash === old[path]; bytes += got?.length || 0;
    if (!got || (same && (f.read ? got.length !== f.size : new TextDecoder().decode(got) !== f.data))) { bad.push({ path, name: path.split('/').pop(), why: got ? '內容不一樣' : '不見了' }); delete old[path]; }
  }
  if (bad.length) await book.set('kv', 'tree:' + p.id, old); return { objects: paths.length, files: paths.filter((x) => plan.get(x)?.read).length, bytes, bad };                 // 不對的從記錄拿掉，下次備份就會補
}
