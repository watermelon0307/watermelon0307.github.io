// 名字排進通訊錄的哪一格：先看姓氏的多音字，再用瀏覽器的拼音排序；英文看字母，日文、韓文、符號放「#」。
const SURNAME = Object.fromEntries(Object.entries({ B: '薄', D: '都', G: '蓋盖', H: '郝黑', J: '紀纪', L: '樂乐', N: '寧宁', O: '區区', P: '樸朴', Q: '仇覃瞿祁', R: '任', S: '單单沈冼', W: '翁', X: '解冼洗', Y: '尉員员葉叶', Z: '曾翟查祭' }).flatMap(([k, t]) => [...t].map((c) => [c, k])));
// 每個拼音開頭在排序裡的第一個字
const FIRST = [...'阿八嚓哒妸发旮哈讥咔垃妈拏噢妑七呥仨他屲夕丫帀'], LETTER = 'ABCDEFGHJKLMNOPQRSTWXYZ', by = new Intl.Collator('zh-Hans-CN-u-co-pinyin');
export const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ#'];
export function initial(name) {
  const c = [...String(name || '').normalize('NFKD').trim()][0] || '';
  if (/[a-z]/i.test(c)) return c.toUpperCase();
  if (!/\p{Script=Han}/u.test(c)) return '#';
  if (SURNAME[c]) return SURNAME[c];
  let i = 0; while (i < FIRST.length - 1 && by.compare(c, FIRST[i + 1]) >= 0) i++;
  return LETTER[i];
}
/** 分段：[[字母, [人…]]…]，段內照拼音排 */
export function sections(people, nameOf = (p) => p.remark || p.nickname) {
  const m = new Map(LETTERS.map((l) => [l, []])); for (const p of people) m.get(initial(nameOf(p))).push(p);
  return [...m].filter(([, l]) => l.length).map(([l, a]) => [l, a.sort((x, y) => by.compare(nameOf(x), nameOf(y)))]);
}
