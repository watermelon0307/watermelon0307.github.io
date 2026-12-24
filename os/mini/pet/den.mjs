// 寵物和伺服器之間：帶回家、取名字、照顧、誰剛剛做了什麼。規則都在 care.mjs，這裡只管讀和送。
import { marks, myMark } from '../store.mjs';
import { idOf } from '../farm/sim.mjs';
import { seedOf } from './math.mjs';
import { TOYS } from './motion.mjs';
import * as C from './care.mjs';

export const MOST = 6;
export class Den {
  constructor(app) { this.app = app; this.s = app.store; this.sent = new Set(); }
  get now() { return this.s.now(); }
  get room() { return this.s.base || this.app.room.id; }
  get pets() { return this.s.list('pet', { sort: (a, b) => a.made - b.made || (a.id < b.id ? -1 : 1) }); }
  pet(id) { const x = this.s.get(id); return x?.kind === 'pet' ? x : null; }
  /** 這一隻的紀錄，舊的在前 */
  log(id) { return C.mine(this.pet(id) || { id }, this.s.list('care')); }
  feel(pet) { return C.feel(pet, this.log(pet.id), this.now); }
  who(pid) { return pid === this.app.me ? '你' : this.app.room.nameOf(pid); }
  name(pet) { return C.callIt(pet, marks(pet, 'name')); }

  /** 帶一隻回家。位子的編號是算出來的：兩個人同時按，只會來一隻，後按的人看到先來的那一隻 */
  async adopt(k, c) {
    const tz = -new Date().getTimezoneOffset(), have = new Set(this.pets.map((x) => x.id)); if (have.size >= MOST) throw Object.assign(new Error('這裡已經有六隻了'), { code: 'LINK_LIMIT' });
    for (let n = 0, turn = 0; n < 40; ) {
      const id = idOf(`pet:${this.room}:${n}:${turn}`); if (have.has(id)) { n++; turn = 0; continue; }
      try { const x = await this.s.add('pet', { title: '', data: { k, c, s: seedOf(id) % 9973, tz, room: 'window', bed: C.NOOKS[k][0][0], toy: TOYS[k][0][0] } }, id); return { pet: x, by: x.author !== this.app.me || x.data.k !== k || x.data.c !== c ? x.author : null }; } catch (e) { if (e.code !== 'LINK_GONE') throw e; turn++; if (turn > 24) { turn = 0; n++; } }   // 這個位子的上一隻去了新家
    }
    throw new Error('現在帶不回來，等一下再試');
  }

  // ---------- 名字 ----------
  ideas(pet) { return C.ideas(pet, marks(pet, 'name')); }
  mine(pet) { return myMark(pet, 'name'); }
  async call(pet, text) { await this.s.mark(pet.id, 'name', text); this.settle(this.pet(pet.id)); }
  /** 兩個人說的一樣就定下來 */
  settle(pet) { const x = pet && C.agreed(pet, marks(pet, 'name'), this.app.room.people.length); if (!x || this.sent.has(pet.id + x.title)) return; this.sent.add(pet.id + x.title); this.s.save(pet.id, x).catch(() => this.sent.delete(pet.id + x.title)); }
  /** 等了一天沒有人回，先用這個 */
  decide(pet, text) { return this.s.save(pet.id, { title: text, data: { nm: [...(pet.data.nm || []), [Math.round(this.now), text]].slice(-8) } }); }

  // ---------- 照顧 ----------
  care(pet, a, v) { return this.s.add('care', { parent: pet.id, data: v ? { a, v } : { a } }); }
  /** 我可以把剛剛按錯的收回來 */
  undo(id) { return this.s.drop(id); }
  /** 別人在這個時間之後做的事，最新的一件 */
  fresh(pet, since) { return this.log(pet.id).filter((x) => x.author !== this.app.me && x.made > since && this.now - x.made < 90000).at(-1) || null; }
  /** 正在摸牠的人 */
  hand(pet, since) { return marks(pet, 'touch').filter((m) => m.p !== this.app.me && m.at > since && this.now - m.at < 12000).sort((a, b) => b.at - a.at)[0] || null; }
  feelHand(pet, part, t) { return this.s.mark(pet.id, 'touch', part + ':' + t.toFixed(2)); }

  /** 每天第一個打開的人把前幾天的紀錄加進統計（習慣、體重從這裡來）。寫不進去就算了，下一個人會寫 */
  keep(pet) { const sum = C.tally(pet, this.log(pet.id), this.now), k = pet.id + sum?.d; if (!sum || this.sent.has(k)) return; this.sent.add(k); this.s.save(pet.id, { data: { sum } }).catch(() => {}); }
  put(pet, data) { return this.s.save(pet.id, { data }); }
}
