// 用一句話改應用（沒有模型也能用）：把話拆成一件一件的改動，每一件都能單獨取消。
import { list, uniqueId, walkApp } from '../../../genesis/spec.mjs';
import { THEMES } from '../../../genesis/theme.mjs';
import { el, bind } from '../templates/kit.mjs';
import { guessField, splitNouns, pageKind, lookIn, timeIn, HUES, same } from './words.mjs';
import { pageOps, ownTables, mainTable, hasComp, PAGE_SAYS } from './pages.mjs';
import { applyOps } from './ops.mjs';

const NEXT = '圓|方一|直角|深色|淺色|固定|助手|提醒|每|排|照|加|多一|多加|多個|換|改|新增|增加|刪|拿掉|移除|去掉|可以|把|讓|還要|要|不要|並|首頁|名字|按鈕|每天|每週|字|圓角|選單|用';
export const clausesOf = (said) => String(said || '').replace(/\s+/g, ' ').split(new RegExp(`[，,。；;！!？?\\n]+|、(?=(?:再|也|還)?(?:${NEXT}))|(?:然後|再來|還有|並且|而且|順便|接著|另外)|再(?=加|把|新增|換|改|幫)`)).map((s) => s.replace(/^(?:請|麻煩|幫我|幫忙|我想要?|我要|想要?|希望|也|還要|還|再|並|就)+/, '').trim()).filter((s) => s.length > 1);
const ADD = /^(?:(.*?)(?:要可以|可以|要能夠?|能夠?|要有|也要|要|多了?|再)?)?(加上|加入|加個|加|新增|增加|多一|多|建立|自訂|記錄|記|填|上傳|支援|顯示|要有|有)(.*)$/;
const FEEL = /(?:更|比較|看起來|感覺)[^，]{0,4}有|[^溫濕痛]感$|(?:氣氛|靈魂|溫度|個性|活力)$/;                // 說的是感覺，不是一個欄位
const CUT = /(拿掉|刪掉|刪除|移除|去掉|不要|不用|取消|砍掉|藏起來|隱藏)/;
const theme = (value) => [{ op: 'theme', value }], quote = (s) => `「${s}」`;
const nameOf = (id) => THEMES.find((t) => t[0] === id)?.[1] || id;
const clean = (s) => String(s || '').replace(/[「」『』"']/g, '').replace(/^(?:一|個|的|這個|那個|整個)+/, '').replace(/(?:這一?頁|那一?頁|頁面|分頁|的?欄位|這一?欄|功能|的?按鈕|這個|頁)$/, '').trim();

/** 話裡提到的東西：頁、欄位、元件的文字 */
function find(spec, word) {
  const w = clean(word); if (!w) return null; if (/^(?:首頁|第一頁|主頁)的?$/.test(String(word).trim())) { const p = spec.pages.find((x) => x.id === spec.start) || spec.pages[0]; return { kind: 'page', o: p, name: p.title }; } const eq = (x) => x && (same(x, w) || (w.length > 1 && same(clean(x), w)));
  const p = spec.pages.find((x) => eq(x.title)) || spec.pages.find((x) => x.title && !x.title.includes('{{') && w.length > 1 && (x.title.includes(w) || w.includes(x.title))); if (p) return { kind: 'page', o: p, name: p.title };
  for (const t of ownTables(spec)) { if (eq(t.name)) return { kind: 'table', o: t, name: t.name }; const f = t.fields.find((x) => eq(x.name)); if (f) return { kind: 'field', o: f, table: t, name: f.name }; }
  let node = null; walkApp(spec, (n) => { if (node) return false; const s = n.props || {}; if ([s.text, s.title, s.label].some((x) => typeof x === 'string' && eq(x))) node = n; return !node; }); if (node) return { kind: 'node', o: node, name: w };
  const type = [['search', /搜尋/], ['float', /新增鈕|浮動/], ['mascot', /芝芝|吉祥物|貓/], ['calendar', /月曆|日曆/], ['donut', /圓餅圖/], ['bar', /長條圖/]].find(([, re]) => re.test(w))?.[0]; if (type) { walkApp(spec, (n) => { if (!node && n.type === type) node = n; return !node; }); if (node) return { kind: 'node', o: node, name: w }; } return null;
}
const homeList = (spec, t) => { let hit = null; walkApp(spec, (n, i) => { if (!hit && ['cards', 'list', 'repeat', 'table'].includes(n.type) && n.data?.table === t.id) hit = { n, ...i }; return !hit; }); return hit; };
/** 加一個欄位的那一件事 */
export function fieldChange(spec, t, f) { const id = f.id && !t.fields.some((x) => x.id === f.id) ? f.id : uniqueId('f1', t.fields.map((x) => x.id)), field = { ...f, id }; return { icon: f.type === 'image' ? 'image-plus' : 'list-plus', title: `${quote(t.name)}多一欄${quote(f.name)}`, sub: f.type === 'image' && homeList(spec, t)?.n.type === 'cards' ? '卡片會用它當封面' : '新增和修改時都能填', ops: [{ op: 'field', table: t.id, field }] }; }
export function pageChange(spec, kind, opts) { const { ops, page, need } = pageOps(kind, spec, opts); return { icon: page.icon, title: `多一頁${quote(page.title)}`, sub: (PAGE_SAYS[kind] || PAGE_SAYS.note) + (need.length ? `。會多一欄${quote(need[0].name)}` : ''), ops }; }
export function searchChange(spec, t) { const at = homeList(spec, t); if (!at || hasComp(spec, 'search')) return null; const v = uniqueId('q', spec.vars.map((x) => x.id)); return { icon: 'search', title: '加上搜尋', sub: `在${quote(at.screen.title)}`, ops: [{ op: 'var', value: { id: v, name: '搜尋', type: 'text', value: '' } }, { op: 'insert', into: at.parent?.id || at.screen.id, index: at.index, nodes: [el('search', { placeholder: '找名稱或內容' }, bind('vars.' + v))] }, { op: 'node', id: at.n.id, patch: { data: { search: `{{vars.${v}}}` } } }] }; }
export function remindChange(spec, said) { const time = timeIn(said) || '21:00', day = said.match(/(?:每個?)?(?:週|周|星期|禮拜)([一二三四五六日天])/)?.[1], week = !!day || /每週|每周|每星期|每個?禮拜/.test(said), nth = day ? '一二三四五六日'.indexOf(day === '天' ? '日' : day) + 1 : 1, what = said.replace(/^.*?(?:提醒我?|通知我?)/, '').replace(/[，。].*$/, '').trim(), body = what.length > 1 ? what : `打開「${spec.name}」看一下`; return { icon: 'bell', title: `${week ? '每週' + '一二三四五六日'[nth - 1] : '每天'} ${time} 提醒`, sub: '先關著，到應用的「流程」打開就會開始', ops: [{ op: 'automation', value: { id: uniqueId('remind', list(spec.automations).map((a) => a.id)), name: `${week ? '每週' : '每天'}提醒`, desc: body, flow: { trigger: { type: 'repeat', every: week ? 'week' : 'day', ...(week ? { days: [nth] } : null), time }, nodes: [{ id: 'n1', type: 'notification.send', name: '提醒我', params: { title: spec.name, body }, dependsOn: [] }] } } }] }; }

const RULES = [
  // 長相
  (s) => { const id = lookIn(s); return id && !CUT.test(s) ? [{ icon: 'palette', title: `換成${quote(nameOf(id))}`, sub: '整個應用的顏色', ops: theme({ id }) }] : null; },
  (s) => { const m = /按鈕|重點色|強調色|主色|主題色/.test(s) && Object.entries(HUES).find(([k]) => s.includes(k)); return m ? [{ icon: 'palette', title: `重點色換成${m[0]}色`, ops: theme({ accent: m[1] }) }] : null; },
  (s) => { const v = /深色|暗色|夜晚模式|夜間/.test(s) ? 'dark' : /淺色|亮色|白天模式/.test(s) ? 'light' : null; return v ? [{ icon: v === 'dark' ? 'moon' : 'sun', title: v === 'dark' ? '固定用深色' : '固定用淺色', ops: theme({ mode: v }) }] : null; },
  (s) => { const v = /字體|字型|字(?=換|改|用)|^字/.test(s) && (/手寫/.test(s) ? ['hand', '手寫字'] : /襯線|明體|書本/.test(s) ? ['serif', '襯線字'] : /等寬|打字機/.test(s) ? ['mono', '等寬字'] : /圓體|圓潤|預設/.test(s) ? ['round', '圓體字'] : null); return v ? [{ icon: 'type', title: `換成${v[1]}`, ops: theme({ font: v[0] }) }] : null; },
  (s) => { const v = /圓一點|更圓|圓角大/.test(s) ? 'soft' : /直角|方一點|不要圓角|方方/.test(s) ? 'sharp' : null; return v ? [{ icon: 'square-round-corner', title: v === 'soft' ? '圓角大一點' : '改成直角', ops: theme({ round: v }) }] : null; },
  (s) => { const v = /緊湊|密一點|擠一點|小一點/.test(s) ? true : /寬鬆|鬆一點/.test(s) ? false : null; return v === null ? null : [{ icon: 'rows-3', title: v ? '排得緊一點' : '排得鬆一點', ops: theme({ dense: v }) }]; },
  (s) => { if (!/選單|導覽|分頁列|頁籤/.test(s)) return null; const v = /左|側|旁/.test(s) ? ['side', '旁邊'] : /上面|上方|頂/.test(s) ? ['top', '上面'] : /下面|下方|底/.test(s) ? ['bottom', '下面'] : CUT.test(s) ? ['none', ''] : null; return v ? [{ icon: 'panel-left', title: v[1] ? `選單放在${v[1]}` : '不要選單', ops: [{ op: 'app', value: { nav: { type: v[0] } } }] }] : null; },
  // 一排放幾個：卡片牆是給最窄寬度，照手機寬度換算
  (s, spec) => { const m = s.match(/(?:一排|每排|一行|一列)(?:放|排|要)?([一二兩三四1-4])(?:個|張|欄|格)|^(?:改成|改為|換成|變成)?([二兩三四2-4])欄$/); if (!m) return null; const n = { 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4 }[m[1] || m[2]] || +(m[1] || m[2]), t = mainTable(spec), at = t && homeList(spec, t); return at?.n.type === 'cards' ? [{ icon: 'layout-grid', title: `卡片一排放 ${n} 個`, sub: `在${quote(at.screen.title)}`, ops: [{ op: 'node', id: at.n.id, patch: { props: { min: [0, 300, 150, 100, 76][n] } } }] }] : null; },
  // 卡片上多寫一行什麼
  (s, spec) => { const m = s.match(/(?:卡片|清單|列表|每一?張)(?:上|下面)?(?:面)?(?:也|還)?(?:要|改成|改為)?(?:顯示|露出|寫出?|看得到)(.+)$/); if (!m) return null; const t = mainTable(spec), at = t && homeList(spec, t), f = t && t.fields.find((x) => same(x.name, clean(m[1]))); return f && at && ['cards', 'list'].includes(at.n.type) ? [{ icon: 'text-cursor-input', title: `${at.n.type === 'cards' ? '卡片' : '清單'}上寫出${quote(f.name)}`, sub: `在${quote(at.screen.title)}`, ops: [{ op: 'node', id: at.n.id, patch: { props: { sub: `{{item.${f.id}}}` } } }] }] : null; },
  // 換欄位種類
  (s, spec) => { const m = s.match(/^(?:把|將)?[「『]?(.+?)[」』]?(?:這一?欄|欄位)?(?:的(?:種類|類型))?(?:改成|改為|換成|變成)(?:可以)?(單選|複選|多選|數字|文字|長文|日期|評分|星星|勾選|圖片|網址|金額|標籤|進度)(?:的?(?:欄位|類型))?$/), x = m && find(spec, m[1]); if (x?.kind !== 'field') return null; const type = { 單選: 'select', 複選: 'multi', 多選: 'multi', 數字: 'number', 文字: 'text', 長文: 'longtext', 日期: 'date', 評分: 'rating', 星星: 'rating', 勾選: 'check', 圖片: 'image', 網址: 'url', 金額: 'currency', 標籤: 'tags', 進度: 'progress' }[m[2]]; return type === x.o.type ? [{ have: `${quote(x.name)}本來就是${m[2]}` }] : [{ icon: 'replace', title: `${quote(x.name)}改成${m[2]}`, sub: '已經填的會照新的種類轉，轉不過去的會空著', risky: true, ops: [{ op: 'field', table: x.table.id, field: { id: x.o.id, type } }] }]; },
  // 提醒
  (s, spec) => (/提醒|通知/.test(s) && !CUT.test(s) ? [remindChange(spec, s)] : null),
  // 名字
  (s, spec) => { const m = s.match(/^(?:把)?(?:應用|App|名字|名稱|它|這個應用|這個 ?App)?(?:的名字|的名稱)?(?:改名(?:為|成|叫)?|改叫|改成|改為|換成|叫做|取名|命名為?)[「『]?([^「」『』]{1,16})[」』]?$/i); return m && /名|叫/.test(s) ? [{ icon: 'pencil', title: `改名叫${quote(m[1])}`, ops: [{ op: 'app', value: { name: m[1] } }] }] : null; },
  // 拿掉
  (s, spec) => {
    if (!CUT.test(s)) return null; const words = splitNouns(s.replace(CUT, '、').replace(/^(?:把|將)/, '')).filter((w) => !/^(?:把|將)$/.test(w)), out = [];
    for (const w of words) { const x = find(spec, w.replace(/^(?:把|將)/, '')); if (!x) continue; if (x.kind === 'page' && spec.pages.length > 1) out.push({ icon: 'trash-2', title: `拿掉${quote(x.name)}頁`, sub: '這一頁的畫面不見，資料還在', ops: [{ op: 'dropPage', id: x.o.id }] }); else if (x.kind === 'field') out.push({ icon: 'trash-2', title: `拿掉${quote(x.table.name)}的${quote(x.name)}`, sub: '已經填的內容會留著，加回來就看得到', risky: true, ops: [{ op: 'dropField', table: x.table.id, id: x.o.id }] }); else if (x.kind === 'node') out.push({ icon: 'trash-2', title: `拿掉${quote(x.name)}`, ops: [{ op: 'dropNode', id: x.o.id }] }); }
    return out.length ? out : null;
  },
  // 照什麼排
  (s, spec) => { const m = s.match(/(?:依照?|照|按照?|用)(.+?)(?:來)?(?:排序|排列|排|分組)/); if (!m) return null; const t = mainTable(spec), f = t && (t.fields.find((x) => same(x.name, clean(m[1]))) || t.fields.find((x) => m[1].includes(x.name))), at = t && homeList(spec, t); if (!f || !at) return null; const dir = /小到大|舊到新|低到高|由舊|最舊|正序/.test(s) ? 'asc' : 'desc'; return [{ icon: 'arrow-up-down', title: `照${quote(f.name)}排`, sub: dir === 'desc' ? '大的、新的在前面' : '小的、舊的在前面', ops: [{ op: 'node', id: at.n.id, patch: { data: { sort: [{ field: f.id, dir }] } } }] }]; },
  // 助手
  (s, spec) => { if (!(/助手|助理|小幫手|AI/i.test(s) || (spec.assistant && /^(?:語氣|說話|口氣)/.test(s))) || CUT.test(s)) return null; const m = s.match(/(?:叫做?|名字(?:是|叫|改成)|取名)[「『]?([^「」『』，]{1,10})/), tone = s.match(/(?:語氣|說話|口氣)(?:要|像|改成)?(.{2,12})/), name = m?.[1] || spec.assistant?.name || '小幫手'; return [{ icon: 'sparkles', title: tone && !m ? `助手說話${tone[1]}` : spec.assistant ? `助手改成${quote(name)}` : `加一個助手${quote(name)}`, sub: '看得到這個應用的資料，刪除一律先問', ops: [{ op: 'assistant', value: { name, ...(tone ? { prompt: `${spec.assistant?.prompt || ''}\n說話${tone[1]}。`.trim() } : spec.assistant ? null : { prompt: `你是「${spec.name}」的小幫手，回答簡短、親切。`, greeting: '想知道什麼？' }), can: { read: true, ...(spec.assistant ? null : { create: true, update: false, delete: false }) } } }] }]; },
  // 改字：把「A」改成「B」
  (s, spec) => { const m = s.match(/^(?:把|將)?[「『]?(.+?)[」』]?(?:這一?頁)?(?:的?(?:標題|名字|名稱|文字))?(?:改名(?:為|成|叫)?|改叫|改成|改為|換成)[「『]?([^「」『』]{1,20})[」』]?$/); if (!m) return null; const x = find(spec, m[1]); if (!x) return null; const to = m[2], title = `${quote(x.name)}改成${quote(to)}`; if (x.kind === 'page' && /標題/.test(s)) { let big = null; walkApp({ pages: [x.o], dialogs: [] }, (n) => { if (!big && ['heading', 'hero'].includes(n.type) && typeof (n.props?.text ?? n.props?.title) === 'string') big = n; return !big; }); if (big) return [{ icon: 'pencil', title: `${quote(x.name)}的標題改成${quote(to)}`, ops: [{ op: 'node', id: big.id, patch: { props: { [big.props.text !== undefined ? 'text' : 'title']: to } } }] }]; } if (x.kind === 'page') return [{ icon: 'pencil', title, ops: [{ op: 'patchPage', id: x.o.id, value: { title: to } }] }]; if (x.kind === 'field') return [{ icon: 'pencil', title, sub: '只改名字，資料不動', ops: [{ op: 'field', table: x.table.id, field: { id: x.o.id, name: to } }] }]; if (x.kind === 'node') { const k = ['text', 'title', 'label'].find((p) => typeof x.o.props?.[p] === 'string'); return [{ icon: 'pencil', title, ops: [{ op: 'node', id: x.o.id, patch: { props: { [k]: to } } }] }]; } return null; },
  // 加東西：頁、欄位、搜尋、匯出
  (s, spec) => {
    const m = s.match(ADD); if (!m || /^(?:卡片|清單|列表)/.test(s) || FEEL.test(s)) return null; const subject = m[1] || '', rest = m[3] || '', t = ownTables(spec).find((x) => (subject + rest).includes(x.name)) || mainTable(spec), whole = /^(?:一|個|兩|新的)*(?:分?頁|頁面)/.test(rest) || /頁$|頁面$/.test(rest), out = [];
    for (const raw of splitNouns(rest.replace(/^(?:一|個|兩|新的|些)*(?:分?頁|頁面)?/, ''))) {
      const noun = raw.replace(/^(?:一|個|兩|新的|自己的|的)+(?=.{2,})/, '').replace(/[「」『』]/g, ''), kind = pageKind(noun), name = noun.replace(/的?(?:頁面|分頁|頁|功能)$/, '');
      if (/搜尋/.test(noun)) { const c = t && searchChange(spec, t); out.push(c || { have: '本來就可以搜尋' }); continue; }
      if (whole || kind) { out.push(pageChange(spec, kind || 'note', { title: [...name].length <= 10 && name ? name : undefined, table: t || undefined })); continue; }
      const f = t && guessField(noun), had = f && t.fields.find((x) => same(x.name, f.name)); if (had) out.push({ have: `${quote(t.name)}已經有${quote(had.name)}了` }); else if (f) out.push(fieldChange(spec, t, f));
    }
    return out.length ? out : null;
  }
];
/** (規格, 一句話) → { changes:[{ id, icon, title, sub, risky, ops }], left:[看不懂的話], have:[本來就有的] }。後面的改動看得到前面的 */
export function editByRules(spec, said) {
  const changes = [], left = [], have = [], read = (s) => { for (const rule of RULES) { const hit = rule(s, now); if (hit?.length) return hit; } return null; }; let now = spec;
  // 「加一個月曆頁，還有地圖」：後半句沒有動詞，接著前一句的「加」
  for (const s of clausesOf(said)) { const hit = read(s) || ((changes.length || have.length) && [...s].length < 10 && !/^一?排|[0-9一二兩三四]\s*(?:個|張|欄|格)$|一點$|放在|顯示/.test(s) ? read('加' + s) : null); if (!hit) { left.push(s); continue; } for (const c of hit) { if (c.have) { have.push(c.have); continue; } changes.push({ id: 'c' + (changes.length + 1), ...c }); now = applyOps(now, c.ops).spec; } }
  return { changes, left, have };
}
