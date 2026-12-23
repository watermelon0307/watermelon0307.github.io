// 改電腦上真的檔名。網頁沒有「改名」這種指令可以一次保證成功，所以順序要先算好：
// 新名字現在有別的檔案在用（例如 A、B 互換）就先改成暫時的名字，全部騰空後再改成要的名字，絕不蓋掉任何檔案。
const key = (n) => n.normalize('NFC').toLowerCase();                          // Windows、macOS 的檔名不分大小寫
/** list：[{ from, to }]；existing：資料夾裡現在所有的名字 → { steps:[[從, 到]…], clash:[撞到的新名字] } */
export function renameSteps(list, existing) {
  const have = new Set(existing.map(key)), leaving = new Set(list.map((x) => key(x.from))), seen = new Set(), clash = [], first = [], then = []; let n = 0;
  for (const { from, to } of list) {
    if (from === to) continue; const k = key(to); if (seen.has(k) || (have.has(k) && !leaving.has(k))) { clash.push(to); continue; } seen.add(k);
    if (have.has(k)) { let t; do { t = `芝芝暫存 ${++n} ${from}`; } while (have.has(key(t))); first.push([from, t]); then.push([t, to]); } else then.push([from, to]);
  }
  return { steps: [...first, ...then], clash };
}
const exists = async (dir, name) => { try { await dir.getFileHandle(name); return true; } catch (e) { if (e.name === 'TypeMismatchError') return true; if (e.name === 'NotFoundError') return false; throw e; } };
async function moveOne(dir, from, to) {
  if (await exists(dir, to)) throw new Error(`「${to}」已經存在，停下來了，沒有蓋掉它。`); const h = await dir.getFileHandle(from);
  if (typeof h.move === 'function') try { await h.move(to); return; } catch (e) { if (e.name === 'NotAllowedError') throw e; }
  // 不支援直接改名的瀏覽器：先複製一份，大小對得上才刪掉原本的
  const src = await h.getFile(), n = await dir.getFileHandle(to, { create: true }), w = await n.createWritable(); try { await src.stream().pipeTo(w); } catch (e) { await dir.removeEntry(to).catch(() => {}); throw e; }
  if ((await n.getFile()).size !== src.size) { await dir.removeEntry(to).catch(() => {}); throw new Error(`「${from}」複製出來的大小不對，沒有改。`); } await dir.removeEntry(from);
}
/** 在資料夾 dir 裡照順序改。中途失敗就把已經改的改回去 → { done:[[從, 到]…] } */
export async function runRename(dir, list, existing, { step = () => {} } = {}) {
  const { steps, clash } = renameSteps(list, existing); if (clash.length) throw new Error(`「${clash[0]}」已經有別的檔案在用這個名字。換一個，或打開「撞名加數字」。`); const done = [];
  try { for (const [a, b] of steps) { step(done.length, b); await moveOne(dir, a, b); done.push([a, b]); } } catch (e) { let back = 0; for (const [a, b] of done.reverse()) try { await moveOne(dir, b, a); back++; } catch { /* 改不回去的留在新名字，下面會說 */ } throw new Error(`${e.name === 'NotAllowedError' ? '瀏覽器收回了這個資料夾的權限。' : e.message}${done.length ? (back === done.length ? '前面改好的已經改回原本的名字。' : `有 ${done.length - back} 個改不回去，請到資料夾看一下。`) : ''}`); }
  return { done };
}
