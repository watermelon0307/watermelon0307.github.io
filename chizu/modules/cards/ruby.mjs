// 讀音放在字上面。「食べる」＋「たべる」→ 只有「食」上面標「た」；注音、拼音則一個字一個音。純函式。
const HAN = /[\u3400-\u9fff\uf900-\ufaff々〆ヶ〇]/, hira = (s) => s.replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60)), isKana = (s) => /^[\u3040-\u30ffー・\s]+$/.test(s);
// → [{ t:'食', r:'た' }, { t:'べる' }]；對不起來回 null。一個漢字至少配一個假名，才不會把「毎日食」標成「た」
export function furigana(word, reading) {
  const w = String(word || ''), r = String(reading || '').trim(); if (!w || !r || !HAN.test(w)) return null;
  if (!isKana(r)) { const parts = r.split(/[\s·]+/), chars = [...w]; return parts.length === chars.length && chars.every((c) => HAN.test(c)) ? chars.map((t, i) => ({ t, r: parts[i] })) : [{ t: w, r }]; }
  const groups = w.match(/[\u3400-\u9fff\uf900-\ufaff々〆ヶ〇]+|[^\u3400-\u9fff\uf900-\ufaff々〆ヶ〇]+/g), read = hira(r).replace(/\s/g, ''), orig = r.replace(/\s/g, '');
  const walk = (i, at) => { if (i === groups.length) return at === read.length ? [] : null; const g = groups[i]; if (!HAN.test(g[0])) { const k = hira(g).replace(/\s/g, ''); return read.startsWith(k, at) ? prepend({ t: g }, walk(i + 1, at + k.length)) : null; } for (let n = Math.max([...g].length, i === groups.length - 1 ? read.length - at : 1); at + n <= read.length; n++) { const rest = walk(i + 1, at + n); if (rest) return [{ t: g, r: orig.slice(at, at + n) }, ...rest]; } return null; };
  return walk(0, 0);
}
const prepend = (x, l) => (l ? [x, ...l] : null);
// 句子裡的「私は食べる[たべる]」：往前找到對得起來的那一段。→ { skip 前面不動的字數, parts }
export function readingBefore(run, reading) {
  const r = String(reading || '').trim(); if (!isKana(r)) { const n = r.split(/[\s·]+/).length, at = n > 1 ? Math.max(0, [...run].length - n) : 0, parts = furigana(run.slice(at), r); return parts && { skip: at, parts }; }
  // 「お母さん」「ご飯」的 お、ご 是字的一部分；其他假名多半是前一個字的助詞（と友達），不算進來
  for (let i = 0; i < run.length; i++) { if (!HAN.test(run[i])) continue; const at = /[おご]/.test(run[i - 1] || '') && r[0] === run[i - 1] ? i - 1 : i, parts = furigana(run.slice(at), r); if (parts) return { skip: at, parts }; } return null;
}
