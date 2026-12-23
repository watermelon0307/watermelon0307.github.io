// 存放的地方長什麼樣子。每台裝置只寫自己的檔案，而且寫過就不改（只有「裝置」那一張小卡會更新），所以兩台同時存也不會互相蓋掉。
//   芝芝同步/
//     說明.txt             給人看的
//     庫.json              這一份的編號；有加密的話，這裡放鎖（打不開內容，沒有密語就沒用）
//     裝置/<裝置>          每台一張：放到第幾個變更檔了、用哪一份底稿
//     變更/<裝置>/<序號>   一段時間的改動，壓縮過
//     底稿/<編號>/1、2、3… 全部內容現在的樣子，和一般備份用同一種格式（chizu.backup、chizu.files）
//     還原點/<編號>        那一份底稿的目錄。內容都放好才寫，所以這裡看得到的就一定是完整的一份
//     附件/<前兩碼>/<雜湊> 圖片、錄音這些檔案，內容一樣的只存一份
import { bytesOf, sha256, gzip, gunzip, utf8, text } from './bytes.mjs';
import { makeBox, SealError } from './seal.mjs';

export const ROOT = '芝芝同步';
export class RepoError extends Error { constructor(message, code, steps = []) { super(message); this.name = 'RepoError'; this.code = code; this.steps = steps; } }
const README = `這個資料夾是芝芝放同步與備份的地方。\n\n- 請不要改名、不要移動裡面的檔案，芝芝會自己整理。\n- 要在新的裝置找回來：打開芝芝 → 同步與備份 → 加一個地點，選這個資料夾上面那一層。\n- 想要一般軟體打得開的檔案：芝芝 → 同步與備份 → 帶走 → Markdown。\n`;
const missing = (e) => ['notfound', 'empty'].includes(e?.code) || e?.status === 404;                       // empty：全新的 GitHub 儲存庫
const pause = (ms) => new Promise((ok) => { setTimeout(ok, ms); }), folderOf = (path) => path.split('/').slice(0, -1).join('/');

export class Repo {
  // files：connect 的 filesOf()；batch：這個地方適合一次送很多檔（GitHub 一次一個 commit）
  constructor({ files, root = ROOT, batch = false, signal }) { Object.assign(this, { files, root, batch, signal, box: null, moved: { up: 0, down: 0 } }); }
  at(...parts) { return [this.root, ...parts].filter((x) => x !== '').join('/'); }
  name(s) { return this.box ? this.box.nameOf(s) : s; }
  async unlock(dek) { this.box = dek ? await makeBox(dek) : null; }
  stop() { if (this.signal?.aborted) throw new RepoError('已經停止', 'stopped'); }

  // ── 這一份 ──
  async card() { try { return JSON.parse(await this.files.get(this.at('庫.json'), { as: 'text', signal: this.signal })); } catch (e) { if (missing(e)) return null; if (e instanceof SyntaxError) throw new RepoError('這裡的「庫.json」壞掉了，讀不懂', 'broken', ['還有別台裝置放得上來的話，從那一台重新放一份', '或是換一個資料夾']); throw e; } }
  async create({ id, lock = null, at }) {
    const card = { type: 'chizu.sync', version: 1, id, createdAt: at, ...(lock ? { lock } : {}) };
    await this.send([{ path: this.at('說明.txt'), data: utf8(README), type: 'text/plain;charset=utf-8' }, { path: this.at('庫.json'), data: utf8(JSON.stringify(card, null, 1) + '\n'), type: 'application/json' }], '建立芝芝的同步資料夾');
    return card;
  }
  async setLock(card, lock) { const next = { ...card, lock }; await this.send([{ path: this.at('庫.json'), data: utf8(JSON.stringify(next, null, 1) + '\n'), type: 'application/json' }], '更新加密設定'); return next; }

  // ── 包起來、打開 ──
  async pack(value, path) { const small = gzip(utf8(JSON.stringify(value))); return this.box ? this.box.seal(small, path) : small; }
  async unpack(bytes, path) { try { return JSON.parse(text(gunzip(this.box ? await this.box.open(bytes, path) : bytes))); } catch (e) { if (e instanceof SealError) throw new RepoError(e.message, 'broken'); throw new RepoError(`「${path.split('/').slice(1).join('/')}」壞掉了，讀不出來`, 'broken'); } }
  async read(path) { this.stop(); const b = await this.files.get(path, { as: 'bytes', signal: this.signal }); this.moved.down += b.length; return b; }
  async readJson(path) { return this.unpack(await this.read(path), path); }
  /** 照順序送出，送完讀回來比對雜湊；不一樣就再送一次，還是不一樣就停下來說清楚 */
  async send(list, message, { check = true, onDone } = {}) {
    for (let round = 0; list.length; round++) {
      this.stop();
      if (this.batch && this.files.putMany) await this.files.putMany(list, { message, signal: this.signal });
      else for (const f of list) { this.stop(); f.etag = (await this.files.put(f.path, f.data, { type: f.type || 'application/octet-stream', signal: this.signal, blobId: f.blobId }))?.etag || null; }
      list.forEach((f) => { this.moved.up += f.data.size ?? f.data.length; });
      const bad = [];
      for (const f of list) { if (check && !(await this.matches(f))) bad.push(f); else await onDone?.(f); }
      if (bad.length && round >= 2) throw new RepoError(`「${bad[0].path.split('/').pop()}」放上去之後，讀回來的內容不一樣`, 'verify', ['多半是網路不穩，等一下再按一次「現在備份」', '一直這樣的話，換一個地點放']);
      list = bad;
    }
  }
  async matches(f) {
    if ((f.data.size ?? f.data.length) > 16e6) { const got = (await this.files.list(folderOf(f.path), { signal: this.signal })).find((x) => x.path === f.path || x.name === f.path.split('/').pop()); return !!got && (!got.size || got.size === (f.data.size ?? f.data.length)); }   // 很大的檔案只比大小，內容留給「檢查備份」
    const back = await this.readBack(f.path), mine = await bytesOf(f.data);
    return !!back && back.length === mine.length && (await sha256(back)) === (await sha256(mine));
  }
  // 剛放上去的，有些雲端硬碟要過一下才找得到：等一下再看，急著重放會變成同名的兩個
  async readBack(path) { for (const wait of [300, 1200, 0]) { try { return await this.files.get(path, { as: 'bytes', signal: this.signal }); } catch (e) { if (!missing(e)) throw e; } if (wait) await pause(wait); } return null; }
  /** 要同時放好幾個檔時，先把資料夾一個一個建好：Google 雲端硬碟允許同名的資料夾，同時建會變成兩個 */
  ensure(path) { const dir = folderOf(path); this.dirs ||= new Map(); if (!this.dirs.has(dir)) this.dirs.set(dir, (this.lastDir = Promise.resolve(this.lastDir).then(() => this.files.mkdir?.(dir, { signal: this.signal })).catch(() => {}))); return this.dirs.get(dir); }
  async list(path) { this.stop(); try { return await this.files.list(path, { signal: this.signal }); } catch (e) { if (missing(e)) return []; throw e; } }
  async remove(path) { try { await this.files.remove(path, { signal: this.signal }); } catch (e) { if (!missing(e)) throw e; } }
  /** 一次拿掉好幾個。GitHub 合成一次，不然每個檔案都會多一筆紀錄 */
  async removeMany(paths) { if (!paths.length) return; if (this.batch && this.files.putMany) { await this.files.putMany([], { message: '芝芝同步：整理舊的', remove: paths, signal: this.signal }); return; } for (const p of paths) { this.stop(); await this.remove(p); } }
  /** 拿掉幾份底稿。目錄先拿，中途斷掉也不會留下打不開的還原點。刪資料夾時，有的地方會連裡面一起刪，S3、GitHub、Google 不會，所以再看一次剩什麼 */
  async dropBases(ids, more = []) {
    const heads = ids.map((id) => this.baseAt(id, 0)), left = []; if (!this.batch) await this.removeMany(heads);
    for (const id of ids) { const dir = this.at('底稿', id); if (!this.batch) await this.remove(dir).catch((e) => { if (e?.code === 'stopped') throw e; }); left.push(...(await this.list(dir)).filter((f) => !f.dir).map((f) => `${dir}/${f.name}`)); }
    await this.removeMany([...(this.batch ? heads : []), ...left, ...more]);
  }

  // ── 各種檔案的位置 ──
  heads() { return this.list(this.at('裝置')).then((l) => l.filter((f) => !f.dir)); }
  headAt(name) { return this.at('裝置', name); }
  async changeAt(dev, n) { return this.at('變更', await this.name(dev), String(n).padStart(6, '0')); }
  baseAt(id, part) { return part ? this.at('底稿', id, String(part)) : this.at('還原點', id); }
  /** 放好的每一份底稿的編號 */
  points() { return this.list(this.at('還原點')).then((l) => l.filter((f) => !f.dir).map((f) => f.name)); }
  async fileAt(hash) { const n = await this.name(hash); return this.at('附件', n.slice(0, 2), n); }
  async sealFile(data, path) { return this.box ? this.box.seal(await bytesOf(data), path) : data; }
  async openFile(bytes, path) { return this.box ? this.box.open(bytes, path) : bytes; }
}
