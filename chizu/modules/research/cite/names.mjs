// 作者的名字：怎麼看懂、怎麼寫出來。純函式，不碰畫面。
// 一位作者：{ family, given, suffix? } 是拆得開的西文人名；{ literal } 是機關，或中文、日文、韓文的全名。
const HAN = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uac00-\ud7af]/, SUFFIX = /^(?:jr|sr|ii|iii|iv)\.?$/i, PART = /^(?:von|van|de|der|den|del|della|di|da|dos|das|du|la|le|ten|ter|bin|ibn|al|el|af|av|zu)$/;
const ORG = /\b(?:university|institute|organi[sz]ation|association|ministry|department|committee|council|agency|cent(?:er|re)|foundation|society|group|inc|ltd|llc|corporation|corp|company|press|bureau|office|team|collaboration|consortium|commission|bank|union|museum|library|news|times|network|college|school|academy|laborator(?:y|ies)|service|administration|government|nations|project)\b/i;
export const isHan = (s) => HAN.test(String(s || ''));
export const HEAD = /^\{(.+)\}$/;

/** 一個名字的文字 → 作者。前後加大括號的一定當成機關，不拆 */
export function parseName(raw) {
  const s = String(raw || '').replace(/\s+/g, ' ').trim().replace(/[;；、,，]+$/, ''); if (!s) return null; const org = s.match(HEAD); if (org) return { literal: org[1].replace(/[{}]/g, '').trim() };
  if (isHan(s)) return { literal: s.replace(/([\u3040-\u9fff\uac00-\ud7af])[\s,，]+(?=[\u3040-\u9fff\uac00-\ud7af])/g, '$1') };
  const cut = s.split(/\s*,\s*/).filter(Boolean); if (cut.length > 1) { const suf = cut.slice(1).find((x) => SUFFIX.test(x)), given = cut.slice(1).filter((x) => x !== suf).join(' '); if (ORG.test(cut[0]) && !given) return { literal: s }; if (ORG.test(s) && cut.length > 2) return { literal: s }; return { family: cut[0], given, ...(suf ? { suffix: dotted(suf) } : null) }; }
  if (ORG.test(s)) return { literal: s }; const w = s.split(' '); let suf = ''; if (w.length > 2 && SUFFIX.test(w.at(-1))) suf = dotted(w.pop()); if (w.length === 1) return { literal: s };
  let i = w.length - 1; while (i > 1 && PART.test(w[i - 1])) i--; return { family: w.slice(i).join(' '), given: w.slice(0, i).join(' '), ...(suf ? { suffix: suf } : null) };
}
const dotted = (s) => (/^(jr|sr)$/i.test(s) ? s + '.' : s);
/** 一格文字（一行一位，或用分號、頓號、and 隔開）→ 作者們 */
export function parseNames(raw) {
  const s = String(raw || '').trim(); if (!s) return []; const lines = s.split(/\r?\n|[;；]/).map((x) => x.trim()).filter(Boolean);
  return lines.flatMap((l) => {
    if (HEAD.test(l)) return [l]; if (isHan(l)) return l.split(/[、,，]|\s+(?:and|&)\s+/); const bits = l.split(/,?\s+(?:and|&)\s+/i);
    // 「John Smith, Ann Lee and Bo Wu」：最後一位沒有逗號，前面的逗號就是在隔人，不是在隔姓名
    return bits.length > 1 && !bits.at(-1).includes(',') ? bits.flatMap((x) => (x.split(',').every((y) => y.trim().includes(' ')) ? x.split(',') : [x])) : bits;
  }).map(parseName).filter(Boolean);
}
/** 放回編輯格裡的樣子 */
export const nameText = (a) => (a?.literal ? (isHan(a.literal) || !/\s/.test(a.literal) ? a.literal : `{${a.literal}}`) : [a?.family, a?.given, a?.suffix].filter(Boolean).join(', '));
export const fullName = (a) => (a?.literal ? a.literal : [a?.given, a?.family, a?.suffix].filter(Boolean).join(' '));
export const familyOf = (a) => a?.literal || a?.family || a?.given || '';
/** Daniel J. → D. J.；Jean-Paul → J.-P. */
export const initials = (given) => String(given || '').replace(/\.(?=\S)/g, '. ').split(/\s+/).filter(Boolean).map((w) => w.split('-').filter(Boolean).map((p) => [...p][0].toUpperCase() + '.').join('-')).join(' ');
