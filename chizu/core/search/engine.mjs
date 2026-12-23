// 索引本體：在 Worker 裡跑（worker.mjs），開不了 Worker 時直接在這裡跑（host.mjs）。只收純資料，不碰資料庫。
//   search(q, { kinds, limit }) → { hits:[{ id, score, hits, by? }], fixed }　　by:'sound' 靠讀音、'fix' 改過錯字、'near' 名稱很像；fixed 是改成了什麼
import { SearchIndex } from '../../text/search.mjs';
import { fold } from '../../text/hans.mjs';
import { canHear, heardIn, soundOf, spell, typedSound } from './sound.mjs';

const HAN = /[\u3400-\u9fff]/, STALE = 60000;
export function createEngine() {
  let ix = new SearchIndex(), names = null, sounds = null, heardAt = 0;
  const changed = () => { names = null; return ix.size; };

  // 每個名稱的讀音，第一次有人打注音或拼音才算
  const nameList = () => (names ||= ix.docs.flatMap((d) => (d?.title ? [{ id: d.id, kind: d.kind, t: fold(d.title), han: [...d.title].filter((c) => HAN.test(c)).length, say: null }] : [])));
  // 內容裡出現過的兩個字 → 念起來一樣的有哪些
  function soundMap() {
    if (sounds && Date.now() - heardAt < STALE) return sounds;
    sounds = new Map(); heardAt = Date.now();
    const put = (w, n) => { if (w.length !== 2 || !HAN.test(w[0]) || !HAN.test(w[1])) return; const k = soundOf(w), l = sounds.get(k); if (!l) sounds.set(k, new Map([[w, n]])); else l.set(w, (l.get(w) || 0) + n); };
    for (const [w, l] of ix.post.title) put(w, l.length * 4);
    for (const [w, l] of ix.post.text) if (l.length > 1) put(w, l.length);
    return sounds;
  }
  const often = (w) => (ix.post.title.get(w)?.length || 0) + (ix.post.tags.get(w)?.length || 0) + (ix.post.text.get(w)?.length || 0);

  // 索引裡的字是折過的（簡繁當成一樣），要給人看就回原文撈一次
  function written(w, hits) { for (const h of hits) { const d = ix.docs[ix.byId.get(h.id)]; for (const t of d ? [d.title, d.text] : []) { const i = fold(t).indexOf(w); if (i >= 0) return t.slice(i, i + w.length); } } return w; }
  /** 打錯同音字：兩個字一組，資料裡從來沒出現過、前後也接不起來的，換成念起來一樣而且真的有的 → [{ at, w }] */
  function fix(q) {
    if (!canHear()) return [];
    const c = [...fold(q)], pair = (i) => (i >= 0 && i + 1 < c.length && HAN.test(c[i]) && HAN.test(c[i + 1]) ? c[i] + c[i + 1] : ''), out = [];
    for (let i = 0; i + 1 < c.length; i++) {
      const w = pair(i); if (!w || often(w)) continue;
      const left = pair(i - 1), right = pair(i + 1), l = !!left && often(left) > 0, r = !!right && often(right) > 0; if (l && r) continue;   // 兩個詞的交界，本來就不會連著出現
      const same = [...(soundMap().get(soundOf(w)) || [])].filter(([x]) => (!l || x[0] === w[0]) && (!r || x[1] === w[1])).map(([x, n]) => [x, n + (left ? often(left[0] + x[0]) * 3 : 0) + (right ? often(x[1] + right[1]) * 3 : 0) + (x[0] === w[0] || x[1] === w[1] ? n : 0)]).sort((a, b) => b[1] - a[1])[0];
      if (same) { out.push({ at: i, w: same[0] }); [c[i], c[i + 1]] = same[0]; i++; }
    }
    return out;
  }
  /** 名稱差一兩個字：打漏了、多打了、選錯字 */
  function near(q, only) {
    const s = [...fold(q).replace(/\s+/g, '')]; if (s.length < 3 || s.length > 16) return [];
    const miss = s.length > 5 ? 2 : 1, out = [];
    for (const n of nameList()) {
      if (only && !only.includes(n.kind)) continue;
      let k = 0, at = 0; for (const ch of s) { const i = n.t.indexOf(ch, at); if (i >= 0 && i - at < 4 + at) { k++; at = i + 1; } }
      if (k >= s.length - miss && k > 1) out.push({ id: n.id, score: (k / s.length) * Math.min(1, (s.length + 2) / n.t.length), by: 'near' });
    }
    return out.sort((a, b) => b.score - a.score).slice(0, 8);
  }
  /** 只打了注音或拼音，開頭或整個音都可以 */
  function heard(typed, only) {
    if (!canHear() || typed.s.length < 2) return [];
    const out = [];
    for (const n of nameList()) {
      if (n.han < 2 || (only && !only.includes(n.kind))) continue;
      const fit = heardIn(n.say ||= spell(n.t), typed); if (fit) out.push({ id: n.id, score: fit * Math.min(1, 0.4 + typed.s.length / Math.max(1, n.say[0].py.length)), by: 'sound' });
    }
    return out.sort((a, b) => b.score - a.score).slice(0, 12);
  }

  return {
    add(list) { for (const [id, doc] of list) ix.add(id, doc); return changed(); },
    remove(ids) { for (const id of ids) ix.remove(id); return changed(); },
    load(json) { ix = SearchIndex.from(JSON.parse(json)); sounds = null; return changed(); },
    dump: () => JSON.stringify(ix.toJSON()),
    size: () => ix.size,
    similar: (id, k = 6) => ix.similar(id, k),
    search(q, { kinds, limit = 30 } = {}) {
      const hits = ix.search(q, { kinds, limit }), seen = new Map(hits.map((h) => [h.id, h])); let fixed = '';
      // 讀音、相近名稱的分數和全文的不同單位：照自己的第一名換算
      const more = (list, share) => { const best = list[0]?.score || 1, base = hits[0]?.score || 10; for (const h of list) if (!seen.has(h.id)) { const x = { hits: [], ...h, score: (h.score / best) * base * share }; seen.set(h.id, x); hits.push(x); } };
      const typed = typedSound(q); if (typed) more(heard(typed, kinds), hits.length ? 0.5 : 1);
      const wrong = /["“「-]/.test(q) ? [] : fix(q);
      if (wrong.length) {
        const c = [...q]; for (const { at, w } of wrong) c.splice(at, 2, ...w); const list = ix.search(c.join(''), { kinds, limit });
        for (const h of list) { const old = seen.get(h.id), score = h.score * 0.9; if (!old) { const x = { ...h, score, by: 'fix' }; seen.set(h.id, x); hits.push(x); } else if (score > old.score) Object.assign(old, { ...h, score, by: 'fix' }); }
        if (list.length) { const o = [...q]; for (const { at, w } of wrong) o.splice(at, 2, ...written(w, list)); fixed = o.join(''); }
      }
      if (hits.length < 3) more(near(q, kinds), 0.6);
      return { hits: hits.sort((a, b) => b.score - a.score).slice(0, limit), fixed };
    }
  };
}
