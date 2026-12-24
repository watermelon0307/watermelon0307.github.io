// 什麼時候該再看一次：每個人自己的，存在單字的標記 know。不碰畫面、不碰網路，可以單獨測。
//   e 這張對我有多容易（130 到 300，一開始 250）、i 隔幾天、d 下一次（從 1970 年算的分鐘）、n 看過幾次、l 忘過幾次、t 上次看的時間（分鐘）
// 做法是 SM-2 的簡化：記得就把間隔乘上去，忘了就從頭來、以後長得慢一點。間隔七天以上的左右錯開一點，才不會同一天湧出來。
const MIN = 6e4, DAY = 1440, AGAIN = 10;
export const GRADES = [['忘了', 'forgot'], ['有點難', 'hard'], ['記得', 'good'], ['很熟', 'easy']];
const spread = (n, seed) => { if (n < 7) return n; let k = 7; for (const c of String(seed)) k = (k * 31 + c.charCodeAt(0)) >>> 0; return n + Math.round(n * .06 * ((k % 21) - 10) / 10); };

/** 這一張按了第 g 個之後變成怎樣 */
export function grade(k, g, now, seed = '') {
  const m = Math.floor(now / MIN), e0 = k?.e || 250, i0 = k?.i || 0; let e = e0, i;
  if (g === 0) return { e: Math.max(130, e - 20), i: 0, d: m + AGAIN, n: (k?.n || 0) + 1, l: (k?.l || 0) + (i0 ? 1 : 0), t: m };
  if (!i0) i = g === 3 ? 4 : 1;
  else if (g === 1) { i = Math.max(i0 + 1, i0 * 1.2); e -= 15; } else if (g === 2) i = Math.max(i0 + 1, i0 * e / 100); else { i = Math.max(i0 + 3, i0 * e / 100 * 1.5); e += 15; }
  i = Math.min(365, spread(Math.round(i), seed + (k?.n || 0)));
  return { e: Math.min(300, Math.max(130, e)), i, d: m + i * DAY, n: (k?.n || 0) + 1, ...(k?.l && { l: k.l }), t: m };
}
/** 該看了嗎：隔天以上的，當天任何時候都算到了；十分鐘後再看的，要真的過了十分鐘 */
export const due = (k, now) => !!k && (k.i ? k.d * MIN <= endOf(now) : k.d * MIN <= now);
const endOf = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() - 1; };
/** 記牢了：間隔三個禮拜以上 */
export const firm = (k) => (k?.i || 0) >= 21;
/** 下一次多久之後 */
export function gap(k, now) { if (!k) return ''; if (!k.i) return Math.max(1, Math.round(k.d - now / MIN)) + ' 分鐘'; return k.i < 30 ? k.i + ' 天' : k.i < 350 ? Math.round(k.i / 30) + ' 個月' : '一年'; }
/** 今天要看的：先看快忘的，新的夾在中間（每三張舊的一張新的）。words：[{ id, k }] */
export function queue(words, now, fresh = 15) {
  const old = words.filter((w) => due(w.k, now)).sort((a, b) => a.k.d - b.k.d), neu = words.filter((w) => !w.k).slice(0, fresh), out = [];
  while (old.length || neu.length) { out.push(...old.splice(0, neu.length ? 3 : old.length)); if (neu.length) out.push(neu.shift()); } return out;
}

// ---------- 對答案 ----------
const plain = (t) => String(t || '').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');
/** 打的字對不對：全形半形、大小寫、標點不計較；「高興、開心」這種寫了好幾個的，對一個就算 */
export function match(want, got) {
  const g = plain(got); if (!g) return false; const strip = (t) => t.replace(/[（(【[][^）)】\]]*[）)】\]]/g, '');
  return [want, strip(want), ...strip(want).split(/[、，,;；/／\n]|\s或\s/)].some((x) => plain(x) && plain(x) === g);
}
/** 選擇題的四個選項：從同一疊裡挑，先挑長度差不多的；不夠就少幾個 */
export function options(word, words, side, rnd = Math.random) {
  const text = (w) => String(w[side] || '').trim(), mine = text(word), seen = new Set([plain(mine)]), pool = [];
  for (const w of [...words].map((x) => [rnd() + Math.min(1, Math.abs(text(x).length - mine.length) / 12), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1])) { const t = text(w); if (!t || seen.has(plain(t))) continue; seen.add(plain(t)); pool.push(t); if (pool.length === 3) break; }
  const out = [mine, ...pool]; for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out;
}

// ---------- 唸出來 ----------
export const LANGS = [['', '自動'], ['en-US', '英文'], ['ja-JP', '日文'], ['ko-KR', '韓文'], ['fr-FR', '法文'], ['de-DE', '德文'], ['es-ES', '西班牙文'], ['it-IT', '義大利文'], ['vi-VN', '越南文'], ['th-TH', '泰文'], ['zh-TW', '中文']];
export const langOf = (t) => (/[\u3040-\u30ff]/.test(t) ? 'ja-JP' : /[\uac00-\ud7af]/.test(t) ? 'ko-KR' : /[\u0e00-\u0e7f]/.test(t) ? 'th-TH' : /[\u3400-\u9fff]/.test(t) ? 'zh-TW' : 'en-US');
export const canSay = () => typeof window !== 'undefined' && 'speechSynthesis' in window;
export function say(text, lang) {
  if (!canSay() || !text) return; const S = window.speechSynthesis, u = new SpeechSynthesisUtterance(String(text).replace(/[（(][^）)]*[）)]/g, '').slice(0, 200)), l = lang || langOf(text), all = S.getVoices();
  u.lang = l; u.rate = .92; const v = all.find((x) => x.lang.replace('_', '-') === l) || all.find((x) => x.lang.slice(0, 2) === l.slice(0, 2)); if (v) u.voice = v; S.cancel(); S.speak(u);
}

// ---------- 從別的地方貼進來 ----------
/** 試算表（Tab）、CSV、「word - 意思」、「單字：意思」都看得懂，混在一起貼也可以。回傳 { words:[{t,b,ex}], bad:[看不懂的行] } */
export function parse(text) {
  const src = String(text || '').replace(/^\ufeff/, '').replace(/\r\n?/g, '\n'), words = [], bad = []; if (!src.trim()) return { words, bad };
  const tab = src.includes('\t'), rows = tab ? cells(src, '\t').map((r) => (r.length === 1 ? loose(r[0]) : r)) : csv(src) ? cells(src, ',') : src.split('\n').map(loose);
  for (const r of rows) {
    const c = r.map((x) => x.replace(/\s+/g, ' ').trim()); if (!c.some(Boolean)) continue;
    const t = c[0].replace(/^(?:\d{1,4}[.)、．]|[-•*・])\s+/, ''), b = c[1] || '', ex = c.slice(2).filter(Boolean).join(' ');
    if (!t || !b) { bad.push(c.filter(Boolean).join(' ')); continue; } if (!words.length && /^(front|word|term|單字|正面|詞|詞彙)$/i.test(t)) continue;   // 第一列是欄位名稱
    words.push({ t: [...t].slice(0, 120).join(''), b: [...b].slice(0, 1000).join(''), ex: [...ex].slice(0, 300).join('') });
  }
  return { words, bad };
}
const csv = (s) => { const l = s.split('\n').filter((x) => x.trim()); return l.length > 0 && l.every((x) => x.startsWith('"') || /^[^,，]+,[^,]/.test(x)) && !l.some((x) => /\s[-–—=]\s|[：]/.test(x.replace(/"[^"]*"/g, ''))); };
function cells(s, sep) {
  const out = []; let row = [], cur = '', q = false;
  for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; } else if (c === '"' && !cur) q = true; else if (c === sep) { row.push(cur); cur = ''; } else if (c === '\n') { row.push(cur); out.push(row); row = []; cur = ''; } else cur += c; }
  row.push(cur); out.push(row); return out;
}
function loose(line) {
  const l = line.trim(); if (!l) return [''];
  for (const re of [/\s+[-–—]{1,2}\s+/, /\s*[：]\s*/, /\s*[=＝]\s*/, /:\s+/, /\s*[|｜]\s*/, /\s{2,}|\u3000+/, /[-–—]{2,}/, /[，,]\s*/]) { const m = re.exec(l); if (m && m.index > 0) return [l.slice(0, m.index), ...l.slice(m.index + m[0].length).split(/\s*[|｜]\s*/)]; }
  const m = /^([\x20-\x7e’éèêàçüöäñ]+?)\s+([\u3040-\u30ff\u3400-\u9fff（(].*)$/.exec(l) || /^([\u3040-\u30ff\u3400-\u9fff（(）)]+)\s+(.+)$/.exec(l); return m ? [m[1], m[2]] : [l];
}
export const toText = (words) => words.map((w) => [w.title, w.body, w.data?.ex].map((x) => String(x || '').replace(/[\t\n]+/g, ' ')).join('\t').replace(/\t$/, '')).join('\n');
