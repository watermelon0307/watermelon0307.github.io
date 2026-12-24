// 改名、拿掉、排序、助手：不分是頁、欄位還是畫面上的字，照名字找。
import { walkApp } from '../../../../genesis/spec.mjs';
import { splitNouns, same } from '../words.mjs';
import { quote, bare, CUT, find, fieldNamed, homeList, homePage, tableIn } from './spot.mjs';

const BE = '(?:改名(?:為|成|叫)?|改叫做?|改成叫?|改為|換成|換名叫?|叫做|重新命名為?|命名為?|取名叫?)', NOT_NAME = /^(?:可以|能|要|會|更|比較|很|太|不|自動|每|照|用|放|有|只|都|左|右|上面|下面|旁邊)|(?:一點|一些|的樣子|方式|模式|那樣|這樣|位置|顏色|色)$/;
/** 應用自己的名字 */
function app(s) {
  const m = s.match(new RegExp(`^(?:把|將)?(應用|App|它|這個應用|這個 ?App)?(?:的)?(名字|名稱)?${BE}[「『]?([^「」『』]{1,16})[」』]?$`, 'i')); if (!m || (!m[1] && !m[2] && !/名|叫/.test(s)) || (m[1] && !m[2] && !/名|叫/.test(s))) return null;
  return [{ icon: 'pencil', title: `改名叫${quote(m[3])}`, ops: [{ op: 'app', value: { name: m[3] } }] }];
}
/** 拿掉：頁、欄位、畫面上的一塊 */
function cut(s, spec) {
  if (!CUT.test(s)) return null; const words = splitNouns(s.replace(CUT, '、').replace(/^(?:把|將)/, '').replace(/(?:好了|就好|吧|了|掉)$/, '')).filter((w) => !/^(?:把|將|再|顯示)$/.test(w)), out = [];
  for (const w of words) {
    const x = find(spec, w.replace(/^(?:把|將)/, '')); if (!x) continue; const base = { icon: 'trash-2', title: `拿掉${quote(x.name)}`, sure: x.kind === 'page' || !/頁$|頁面$/.test(w) };
    if (x.kind === 'page' && x.o.of) continue; if (x.kind === 'page' && spec.pages.filter((p) => !p.of).length > 1) out.push({ ...base, title: base.title + '頁', sub: '這一頁的畫面不見，資料還在', ops: [{ op: 'dropPage', id: x.o.id }] });
    else if (x.kind === 'page') out.push({ have: `只有${quote(x.name)}這一頁，不能拿掉` }); else if (x.kind === 'title') out.push({ have: `${quote(x.name)}是每一筆的名字，不能拿掉，可以改名` });
    else if (x.kind === 'field') out.push({ ...base, title: `拿掉${quote(x.table.name)}的${quote(x.name)}`, sub: '已經填的內容會留著，加回來就看得到', risky: true, ops: [{ op: 'dropField', table: x.table.id, id: x.o.id }] }); else if (x.kind === 'node') out.push({ ...base, ops: [{ op: 'dropNode', id: x.o.id }] });
  } return out.length ? out : null;
}
/** 照什麼排 */
function sort(s, spec) {
  const m = s.match(/(?:依照?|照|按照?|用|以)(.+?)(?:的(?:順序|高低|先後|大小))?(?:來)?(?:排序|排列|排|分組)/) || s.match(/^(.+?)(高|低|大|小|新|舊|多|少|近|早|晚)的?(?:排|放|在)(?:在)?(?:最)?(?:前|上)面?$/) || s.match(/^(.+?)(?:由|從)?(高|低|大|小|新|舊|多|少|近|遠|早|晚)(?:排)?到[高低大小新舊多少近遠早晚](?:來)?(?:排序|排列|排)?$/); if (!m) return null;
  const t = tableIn(spec, s), at = t && homeList(spec, t), name = bare(m[1]), f = t && (fieldNamed(spec, name)?.f || t.fields.find((x) => name.includes(x.name))), own = /名稱|名字|書名|片名|筆畫|字母/.test(name) || (t && same(name, t.titleName)) ? 'title' : /加入|新增|建立/.test(name) ? 'createdAt' : ''; if (!at || (!f && !own)) return null;
  const asc = /小到大|舊到新|低到高|少到多|早到晚|由舊|最舊|正序/.test(s) || /^[低小舊少早]$/.test(m[2] || '') || (own === 'title' && !/倒/.test(s)); return [{ icon: 'arrow-up-down', title: `照${quote(f?.name || (own === 'title' ? t.titleName || '名稱' : '加入時間'))}排`, sub: own === 'title' ? '照名字的順序' : asc ? '小的、舊的在前面' : '大的、新的在前面', ops: [{ op: 'node', id: at.n.id, patch: { data: { sort: [{ field: f?.id || own, dir: asc ? 'asc' : 'desc' }] } } }] }];
}
function helper(s, spec) {
  if (!(/助手|助理|小幫手|AI/i.test(s) || (spec.assistant && /^(?:語氣|說話|口氣)/.test(s))) || CUT.test(s)) return null; const m = s.match(/(?:叫做?|名字(?:是|叫|改成)|取名)[「『]?([^「」『』，]{1,10})/), tone = s.match(/(?:語氣|說話|口氣)(?:要|像|改成)?(.{2,12})/), name = m?.[1] || spec.assistant?.name || '小幫手';
  return [{ icon: 'sparkles', title: tone && !m ? `助手說話${tone[1]}` : spec.assistant ? `助手改成${quote(name)}` : `加一個助手${quote(name)}`, sub: '看得到這個應用的資料，刪除一律先問', ops: [{ op: 'assistant', value: { name, ...(tone ? { prompt: `${spec.assistant?.prompt || ''}\n說話${tone[1]}。`.trim() } : spec.assistant ? null : { prompt: `你是「${spec.name}」的小幫手，回答簡短、親切。`, greeting: '想知道什麼？' }), can: { read: true, ...(spec.assistant ? null : { create: true, update: false, delete: false }) } } }] }];
}
/** 把「A」改成「B」：頁、欄位、資料表、每一筆的名字、畫面上的字 */
function rename(s, spec) {
  const m = s.match(new RegExp(`^(?:把|將)?[「『]?(.+?)[」』]?(?:這一?頁|這一?欄|這個欄位|欄位)?(?:的?(標題|大標|名字|名稱|文字))?${BE}[「『]?([^「」『』]{1,20})[」』]?$`)); if (!m) return null; const to = m[3].replace(/(?:好了|了|吧|喔)$/, ''), big = /^(?:首頁的?)?(?:標題|大標題?)$/.test(bare(m[1])), sure = !!m[2] || /改名|改叫|叫|命名|[「『]/.test(s) || !NOT_NAME.test(to), x = (big && { kind: 'page', o: homePage(spec), name: homePage(spec).title }) || find(spec, m[1]) || ((y) => y && { kind: 'field', o: y.f, table: y.t, name: y.f.name })(fieldNamed(spec, m[1])); if (!x) return null;
  const title = `${quote(x.name)}改成${quote(to)}`, one = (ops, more) => [{ icon: 'pencil', title, sure, ops: [ops], ...more }]; if (same(x.name, to)) return [{ have: `${quote(x.name)}本來就叫這個名字` }];
  if (x.kind === 'page' && (big || /標題|大標/.test(m[2] || ''))) { let head = null; walkApp({ pages: [x.o], dialogs: [] }, (n) => { if (!head && ['heading', 'hero'].includes(n.type) && typeof (n.props?.text ?? n.props?.title) === 'string') head = n; return !head; }); if (head) return one({ op: 'node', id: head.id, patch: { props: { [head.props.text !== undefined ? 'text' : 'title']: to } } }, { title: `${quote(x.name)}的標題改成${quote(to)}` }); }
  if (x.kind === 'page') return one({ op: 'patchPage', id: x.o.id, value: { title: to } }); if (x.kind === 'field') return one({ op: 'field', table: x.table.id, field: { id: x.o.id, name: to } }, { sub: '只改名字，資料不動' }); if (x.kind === 'table') return one({ op: 'patchTable', id: x.o.id, value: { name: to } }, { sub: '只改名字，資料不動' }); if (x.kind === 'title') return one({ op: 'patchTable', id: x.table.id, value: { titleName: to } }, { sub: '只改名字，資料不動' });
  if (x.kind === 'node') return one({ op: 'node', id: x.o.id, patch: { props: { [['text', 'title', 'label'].find((p) => typeof x.o.props?.[p] === 'string')]: to } } }); return null;
}
export default [app, cut, sort, helper, rename];
