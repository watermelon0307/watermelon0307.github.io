// 讀音的換算：假名 → 羅馬字、注音 ↔ 漢語拼音。純函式。
// 韓文、泰文不自動標音：韓文有連音和同化，照字母硬轉會教錯，寧可留空讓人自己填或用朗讀聽。
const MONO = { あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o', か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko', が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go', さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so', ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo', た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to', だ: 'da', ぢ: 'ji', づ: 'zu', で: 'de', ど: 'do', な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no', は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho', ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo', ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po', ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo', や: 'ya', ゆ: 'yu', よ: 'yo', ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro', わ: 'wa', ゐ: 'i', ゑ: 'e', を: 'o', ん: 'n', ゔ: 'vu', ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o' };
const SMALL = { ゃ: 'a', ゅ: 'u', ょ: 'o' }, VOWEL = { ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o' }, FOREIGN = { ふ: 'f', ゔ: 'v', つ: 'ts', う: 'w', て: 't', で: 'd', し: 'sh', ち: 'ch', じ: 'j', と: 't', ど: 'd' }, LONG = { a: 'ā', i: 'ī', u: 'ū', e: 'ē', o: 'ō' };
const hira = (s) => String(s || '').replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
export const isKana = (s) => /^[\u3040-\u30ffー・\s]+$/.test(s || '');
// 赫本式。長音「ー」寫成 ā，おう、おお 照字面寫 ou、oo（和打字輸入一致，也查得到字典）
export function toRomaji(kana) {
  const s = [...hira(kana)]; let out = '', dbl = false; if (!s.length || !isKana(kana)) return '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i], n = s[i + 1]; let r; if (c === 'っ') { dbl = true; continue; } if (c === 'ー') { const v = out.at(-1); if (LONG[v]) out = out.slice(0, -1) + LONG[v]; continue; } if (c === '・' || /\s/.test(c)) { out += ' '; continue; }
    if (SMALL[n] && MONO[c]?.endsWith('i')) { const b = MONO[c].slice(0, -1); r = b + (/^(?:sh|ch|j)$/.test(b) ? '' : 'y') + SMALL[n]; i++; } else if (VOWEL[n] && FOREIGN[c]) { r = FOREIGN[c] + VOWEL[n]; i++; } else r = MONO[c] ?? c;
    if (dbl) { r = (r.startsWith('ch') ? 't' : r[0]) + r; dbl = false; } if (c === 'ん' && n && /^[あいうえおやゆよ]/.test(n)) r = "n'"; out += r;
  }
  return out;
}

// ---------- 注音 ↔ 拼音 ----------
const INIT = { ㄅ: 'b', ㄆ: 'p', ㄇ: 'm', ㄈ: 'f', ㄉ: 'd', ㄊ: 't', ㄋ: 'n', ㄌ: 'l', ㄍ: 'g', ㄎ: 'k', ㄏ: 'h', ㄐ: 'j', ㄑ: 'q', ㄒ: 'x', ㄓ: 'zh', ㄔ: 'ch', ㄕ: 'sh', ㄖ: 'r', ㄗ: 'z', ㄘ: 'c', ㄙ: 's' };
// 後面接的韻母：[有聲母時, 沒聲母時]
const FIN = { ㄚ: ['a', 'a'], ㄛ: ['o', 'o'], ㄜ: ['e', 'e'], ㄝ: ['ê', 'ê'], ㄞ: ['ai', 'ai'], ㄟ: ['ei', 'ei'], ㄠ: ['ao', 'ao'], ㄡ: ['ou', 'ou'], ㄢ: ['an', 'an'], ㄣ: ['en', 'en'], ㄤ: ['ang', 'ang'], ㄥ: ['eng', 'eng'], ㄦ: ['er', 'er'], ㄧ: ['i', 'yi'], ㄧㄚ: ['ia', 'ya'], ㄧㄛ: ['io', 'yo'], ㄧㄝ: ['ie', 'ye'], ㄧㄞ: ['iai', 'yai'], ㄧㄠ: ['iao', 'yao'], ㄧㄡ: ['iu', 'you'], ㄧㄢ: ['ian', 'yan'], ㄧㄣ: ['in', 'yin'], ㄧㄤ: ['iang', 'yang'], ㄧㄥ: ['ing', 'ying'], ㄨ: ['u', 'wu'], ㄨㄚ: ['ua', 'wa'], ㄨㄛ: ['uo', 'wo'], ㄨㄞ: ['uai', 'wai'], ㄨㄟ: ['ui', 'wei'], ㄨㄢ: ['uan', 'wan'], ㄨㄣ: ['un', 'wen'], ㄨㄤ: ['uang', 'wang'], ㄨㄥ: ['ong', 'weng'], ㄩ: ['ü', 'yu'], ㄩㄝ: ['üe', 'yue'], ㄩㄢ: ['üan', 'yuan'], ㄩㄣ: ['ün', 'yun'], ㄩㄥ: ['iong', 'yong'] };
const TONE = { ˉ: 1, ˊ: 2, ˇ: 3, ˋ: 4, '˙': 5 }, MARKS = { a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', ü: 'ǖǘǚǜ', ê: 'ê̄ếê̌ề' };
const mark = (p, tone) => { if (tone > 4) return p; const at = /[aeê]/.test(p) ? p.search(/[aeê]/) : p.includes('ou') ? p.indexOf('o') : Math.max(...['i', 'o', 'u', 'ü'].map((v) => p.lastIndexOf(v))); return at < 0 ? p : p.slice(0, at) + (MARKS[p[at]]?.[tone - 1] || p[at]) + p.slice(at + 1); };
function bare(z) { const i = INIT[z[0]] ? z[0] : '', f = z.slice(i ? 1 : 0); if (!f) return /[ㄓㄔㄕㄖㄗㄘㄙ]/.test(i) ? INIT[i] + 'i' : null; if (!FIN[f]) return null; if (!i) return FIN[f][1]; let v = FIN[f][0]; if (/[ㄐㄑㄒ]/.test(i)) v = v.replace('ü', 'u'); return INIT[i] + v; }
const cutZhuyin = (s) => String(s || '').match(/˙?[ㄅ-ㄩ]+[ˉˊˇˋ˙]?/g) || [];
export const isZhuyin = (s) => /[ㄅ-ㄩ]/.test(s || '');
export function toPinyin(zhuyin) { const out = cutZhuyin(zhuyin).map((z) => { const t = TONE[/[ˉˊˇˋ˙]/.exec(z)?.[0]] || 1, b = bare(z.replace(/[ˉˊˇˋ˙]/g, '')); return b && mark(b, t); }); return out.length && out.every(Boolean) ? out.join(' ') : ''; }
let table = null;                                                                    // 拼音（不帶調）→ 注音，第一次用到才排出來
function syllables() { if (table) return table; table = new Map(); const add = (z) => { const p = bare(z); if (p && !table.has(p)) table.set(p, z); }; for (const i of ['', ...Object.keys(INIT)]) { if (/[ㄓㄔㄕㄖㄗㄘㄙ]/.test(i)) add(i); for (const f of Object.keys(FIN)) { if (/[ㄐㄑㄒ]/.test(i) && !/^[ㄧㄩ]/.test(f)) continue; if (/[ㄓㄔㄕㄖㄗㄘㄙㄍㄎㄏㄈ]/.test(i) && /^[ㄧㄩ]/.test(f)) continue; if (f[0] === 'ㄩ' && i && !/[ㄋㄌㄐㄑㄒ]/.test(i)) continue; add(i + f); } } return table; }
export function toZhuyin(pinyin) {
  const s = String(pinyin || '').normalize('NFC').toLowerCase().replace(/v|u:/g, 'ü').replace(/[’'·-]/g, ' '), map = syllables(), flat = []; for (const c of s) { let hit = null; for (const [v, m] of Object.entries(MARKS)) { const k = [...m].indexOf(c); if (k >= 0 && v !== 'ê') hit = [v, k + 1]; } flat.push(hit || [c, 0]); }
  const out = []; let i = 0; while (i < flat.length) { if (/\s/.test(flat[i][0])) { i++; continue; } let n = Math.min(6, flat.length - i), z = null; for (; n > 0; n--) { const part = flat.slice(i, i + n); if (part.filter((x) => x[1]).length > 1) continue; z = map.get(part.map((x) => x[0]).join('')); if (z) break; } if (!z) return ''; let tone = flat.slice(i, i + n).find((x) => x[1])?.[1] || 0; i += n; if (!tone && /[1-5]/.test(flat[i]?.[0])) tone = +flat[i++][0]; tone = tone || 5; out.push(tone === 5 ? '˙' + z : z + ['', 'ˊ', 'ˇ', 'ˋ'][tone - 1]); }
  return out.join(' ');
}
// 依語言把另一種讀音補上：日文假名 → 羅馬字；中文注音 ↔ 拼音
export function fillReading({ lang, title, reading = '', roman = '' }) {
  if (lang === 'ja') { const kana = reading || (isKana(title) ? title : ''); return { reading: reading || '', roman: roman || toRomaji(kana) }; }
  if (lang === 'zh') { const z = isZhuyin(reading) ? reading : toZhuyin(reading || roman), p = roman || toPinyin(z); return { reading: z || reading, roman: p }; }
  return { reading, roman };
}
