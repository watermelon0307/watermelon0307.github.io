// 頁：移到前面、對調、一打開先看哪一頁、加一頁自己取名的、刪掉。
import { pageKind, splitNouns } from '../words.mjs';
import { quote, bare, CUT, find, mainPages, clean } from './spot.mjs';
import { pageChange, numberOf } from './changes.mjs';

const TO = '(?:移|搬|拉|挪|調|排|放|換|擺)(?:動)?(?:到|在|去|成|至)?', MOVE = new RegExp(`^(?:把|將|讓)?(.+?)${TO}(最前面?|最前頭|最左邊?|開頭|第一(?:個|頁|位)?|最後面?|最後(?:一個|一頁)|最右邊?|第([一二三四五六1-6])(?:個|頁|位)?|(.+?)(?:的)?(前面|後面|之前|之後|前|後))$`), SWAP = /^(?:把|將)?(.+?)(?:和|跟|與)(.+?)(?:的(?:位置|順序))?(?:對調|交換|互換|調換)(?:位置|順序)?$/, FIRST = /^(?:一)?(?:打開|開啟|進來|進去)(?:應用|App)?(?:的?時候?|就|時)?(?:要|直接|最)?(?:先)?(?:看到?|是|到|顯示)(.+)$|^(.+?)(?:當|當作|當成|設成|設為|作為)(?:首頁|第一頁|主頁)$|^(?:先看到|首頁(?:改成|換成|用))(.+)$/i;
const pageOf = (spec, w) => { const x = find(spec, bare(w).replace(/^(?:我的|那個)/, '')); return x?.kind === 'page' && !x.o.of ? x.o : null; };
const moved = (spec, p, i) => { const l = mainPages(spec), at = l.indexOf(p); if (at === i) return [{ have: `${quote(p.title)}本來就在${i ? '那裡' : '最前面'}` }]; return [{ icon: 'arrow-left-right', title: `${quote(p.title)}移到${i === 0 ? '最前面' : i >= l.length - 1 ? '最後面' : `第 ${i + 1} 個`}`, sub: i === 0 ? '選單排第一個，打開應用就先看到它' : '選單的順序一起換', ops: [{ op: 'movePage', id: p.id, to: i }] }]; };
function move(s, spec) {
  if (CUT.test(s) || mainPages(spec).length < 2) return null; const l = mainPages(spec), sw = s.match(SWAP); if (sw) { const a = pageOf(spec, sw[1]), b = pageOf(spec, sw[2]); if (!a || !b || a === b) return null; const [i, j] = [l.indexOf(a), l.indexOf(b)].sort((x, y) => x - y); return [{ icon: 'arrow-left-right', title: `${quote(l[i].title)}和${quote(l[j].title)}對調`, sub: '選單的順序一起換', ops: [{ op: 'movePage', id: l[j].id, to: i }, { op: 'movePage', id: l[i].id, to: j }] }]; }
  const f = s.match(FIRST); if (f) { const p = pageOf(spec, f[1] || f[2] || f[3]); if (p) return moved(spec, p, 0); }
  const m = s.match(MOVE), p = m && pageOf(spec, m[1]); if (!p) return null; const last = l.length - 1; if (/^(?:最前|最左|開頭|第一)/.test(m[2])) return moved(spec, p, 0); if (/^(?:最後|最右)/.test(m[2])) return moved(spec, p, last); if (m[3]) return moved(spec, p, Math.min(last, numberOf(m[3]) - 1));
  const q = pageOf(spec, m[4]); if (!q || q === p) return null; const rest = l.filter((x) => x !== p); return moved(spec, p, rest.indexOf(q) + (/後/.test(m[5]) ? 1 : 0));
}
/** 「加一頁叫心得」「新增一個頁面叫做備忘」：名字照他說的 */
function add(s, spec) {
  if (CUT.test(s)) return null; const m = s.match(/^(?:.{0,4}?)(?:加上?|新增|增加|添加|多(?:加|了)?|建立|弄|要有)(?:一|兩)?(?:個)?(?:新的?)?(?:空白的?)?(?:分頁|頁面|頁)(?:，|：|:)?(?:叫做?|名叫|名稱(?:是|叫)|是|放|寫|專門(?:放|寫)|來?(?:放|寫|記))?\s*(.*)$/) || s.match(/^(?:.{0,4}?)(?:加上?|新增|增加|添加|多(?:加|了)?|建立)(?:一|兩)?(?:個)?(?:叫做?)?(.+?)的?(?:分頁|頁面|頁)$/); if (!m) return null;
  const names = splitNouns(bare(m[1])).map((n) => clean(n) || n).filter((n) => [...n].length <= 10); if (!names.length) return [{ ...pageChange(spec, 'note', {}), sure: true }];
  return names.map((n) => { const had = mainPages(spec).find((p) => p.title === n); return had ? { have: `本來就有${quote(n)}那一頁` } : { ...pageChange(spec, pageKind(n) || 'note', { title: n }), sure: true }; });
}
export default [move, add];
