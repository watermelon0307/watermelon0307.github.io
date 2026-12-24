// 長相：風格、重點色、日夜、字體、字的大小、圓角、鬆緊、選單位置、一排幾個、卡片還是清單。
import { THEMES } from '../../../../genesis/theme.mjs';
import { ownTables, mainTable, itemsOf, rolesOf } from '../pages.mjs';
import { lookIn, HUES, same } from '../words.mjs';
import { CUT, quote, clean, homeList } from './spot.mjs';

const theme = (value) => [{ op: 'theme', value }], nameOf = (id) => THEMES.find((t) => t[0] === id)?.[1] || id;
const size = (s, spec) => {
  if (!/字/.test(s) && !/(?:放|看)大(?:一點)?$|看不清楚|老花/.test(s)) return null; const big = /大一?點|大一些|放大|加大|調大|變大|再大|大字|字(?:要|可以)?大|看不清楚|太小|老花/.test(s), small = !big && /小一?點|小一些|縮小|調小|變小|再小|太大/.test(s), normal = /(?:正常|原本|一般|預設)(?:的)?大小/.test(s); if (!big && !small && !normal) return null;
  const now = spec.theme.size || '', value = normal ? null : big ? (now === 'l' || now === 'xl' ? 'xl' : now === 's' ? null : 'l') : now === 'xl' ? 'l' : now === 'l' ? null : 's'; if ((value || '') === now) return [{ have: big ? '字已經是最大了' : small ? '字已經是最小了' : '字本來就是一般大小' }];
  return [{ icon: 'type', title: value === null ? '字回到一般大小' : big ? '字大一點' : '字小一點', sub: '每一頁的字一起換，版面不動', ops: theme({ size: value }) }];
};
/** 卡片牆和清單互換 */
export function showAs(spec, t, look) {
  const at = t && homeList(spec, t); if (!at) return null; const now = at.n.type === 'cards' ? 'cards' : at.n.type === 'list' ? 'list' : at.n.type, word = look === 'cards' ? '卡片' : '清單'; if (now === look) return { have: `${quote(t.name)}本來就是${word}` };
  const { filter, search, sort, limit } = at.n.data || {}, image = rolesOf(t).image, made = itemsOf(spec, t, Object.fromEntries(Object.entries({ filter, search, sort, limit }).filter(([, v]) => v !== undefined)), look === 'list' ? 'list' : undefined), node = look === 'cards' && made.type !== 'cards' ? { ...made, type: 'cards', props: { title: '{{item.title}}', sub: made.props.sub, look: 'card', min: 150, empty: made.props.empty } } : made;
  return { icon: look === 'cards' ? 'layout-grid' : 'layout-list', title: `${quote(t.name)}改成${word}`, sub: `在${quote(at.screen.title)}${look === 'cards' && !image ? '。加一欄圖片會更好看' : ''}`, ops: [{ op: 'swap', id: at.n.id, node: { ...node, on: at.n.on || node.on, style: at.n.style } }] };
}
export default [
  size,
  (s) => { const id = !/標題|大標|名字|名稱|改名|改叫|叫做|取名/.test(s) && lookIn(s); return id && !CUT.test(s) ? [{ icon: 'palette', title: `換成${quote(nameOf(id))}`, sub: '整個應用的顏色', ops: theme({ id }) }] : null; },
  (s) => { const m = /按鈕|重點色|強調色|主色|主題色/.test(s) && Object.entries(HUES).find(([k]) => s.includes(k)); return m ? [{ icon: 'palette', title: `重點色換成${m[0]}色`, ops: theme({ accent: m[1] }) }] : null; },
  (s) => { const v = /深色|暗色|夜晚模式|夜間/.test(s) ? 'dark' : /淺色|亮色|白天模式/.test(s) ? 'light' : null; return v ? [{ icon: v === 'dark' ? 'moon' : 'sun', title: v === 'dark' ? '固定用深色' : '固定用淺色', ops: theme({ mode: v }) }] : null; },
  (s) => { const v = /字體|字型|字(?=換|改|用)|^字/.test(s) && (/手寫/.test(s) ? ['hand', '手寫字'] : /襯線|明體|書本/.test(s) ? ['serif', '襯線字'] : /等寬|打字機/.test(s) ? ['mono', '等寬字'] : /圓體|圓潤|預設/.test(s) ? ['round', '圓體字'] : null); return v ? [{ icon: 'type', title: `換成${v[1]}`, ops: theme({ font: v[0] }) }] : null; },
  (s) => { const v = /圓一點|更圓|圓角大/.test(s) ? 'soft' : /直角|方一點|不要圓角|方方/.test(s) ? 'sharp' : null; return v ? [{ icon: 'square-round-corner', title: v === 'soft' ? '圓角大一點' : '改成直角', ops: theme({ round: v }) }] : null; },
  (s) => { const v = /緊湊|密一點|擠一點|小一點/.test(s) ? true : /寬鬆|鬆一點/.test(s) ? false : null; return v === null ? null : [{ icon: 'rows-3', title: v ? '排得緊一點' : '排得鬆一點', ops: theme({ dense: v }) }]; },
  (s) => { if (!/選單|導覽|分頁列|頁籤/.test(s) || /下拉|改成選單|欄位/.test(s)) return null; const v = /左|側|旁/.test(s) ? ['side', '旁邊'] : /上面|上方|頂/.test(s) ? ['top', '上面'] : /下面|下方|底/.test(s) ? ['bottom', '下面'] : CUT.test(s) ? ['none', ''] : null; return v ? [{ icon: 'panel-left', title: v[1] ? `選單放在${v[1]}` : '不要選單', ops: [{ op: 'app', value: { nav: { type: v[0] } } }] }] : null; },
  // 一排放幾個：卡片牆是給最窄寬度，照手機寬度換算
  (s, spec) => { const m = s.match(/(?:一排|每排|一行|一列)(?:放|排|要)?([一二兩三四1-4])(?:個|張|欄|格)|^(?:改成|改為|換成|變成)?([二兩三四2-4])欄$/); if (!m) return null; const n = { 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4 }[m[1] || m[2]] || +(m[1] || m[2]), t = mainTable(spec), at = t && homeList(spec, t); return at?.n.type === 'cards' ? [{ icon: 'layout-grid', title: `卡片一排放 ${n} 個`, sub: `在${quote(at.screen.title)}`, ops: [{ op: 'node', id: at.n.id, patch: { props: { min: [0, 300, 150, 100, 76][n] } } }] }] : null; },
  // 卡片上多寫一行什麼
  (s, spec) => { const m = s.match(/(?:卡片|清單|列表|每一?張)(?:上|下面)?(?:面)?(?:也|還)?(?:要|改成|改為)?(?:顯示|露出|寫出?|看得到)(.+)$/); if (!m) return null; const t = mainTable(spec), at = t && homeList(spec, t), f = t && t.fields.find((x) => same(x.name, clean(m[1]))); return f && at && ['cards', 'list'].includes(at.n.type) ? [{ icon: 'text-cursor-input', title: `${at.n.type === 'cards' ? '卡片' : '清單'}上寫出${quote(f.name)}`, sub: `在${quote(at.screen.title)}`, ops: [{ op: 'node', id: at.n.id, patch: { props: { sub: `{{item.${f.id}}}` } } }] }] : null; },
  (s, spec) => { if (/加|新增|頁|欄|顯示(?!$)|露出|寫/.test(s)) return null; const m = s.match(/(?:改成|改為|換成|變成|改用|用|想要|要|排成|顯示成)(?:一張一?張的?|大)?(卡片|海報|照片牆|大圖|清單|列表|條列|一行一行)/); if (!m) return null; const t = ownTables(spec).find((x) => s.includes(x.name)) || mainTable(spec), c = showAs(spec, t, /清單|列表|條列|一行/.test(m[1]) ? 'list' : 'cards'); return c && [c]; }
];
