// 改應用的共通寫法。規則和模型都只能產生這幾種改動，改完一律再檢查一次。
import { mend } from './mend.mjs';
import { option, scale, moveField } from './ops-data.mjs';
import { withStamp } from '../../../genesis/stamp.mjs';
import { patchIn, patchScreen, updateNode, removeNodes, insertNodes, findNode, walkApp, uniqueId, isId, nodeId, list, screenOf, freshIds } from '../../../genesis/spec.mjs';

const need = (v, text) => { if (!v) throw new Error(text); return v; };
const tableOf = (s, id) => need(s.tables.find((t) => t.id === id && !t.kind), `沒有「${id}」這張資料表`);
const put = (s, key, value) => { need(isId(value?.id), '代號要用英文小寫開頭'); return s[key].some((x) => x.id === value.id) ? patchIn(s, key, value.id, () => value) : { ...s, [key]: [...s[key], value] }; };
const drop = (s, key, id) => { need(s[key].some((x) => x.id === id), `沒有「${id}」`); return { ...s, [key]: s[key].filter((x) => x.id !== id) }; };
const eachNode = (s, test, patch) => { const ids = []; walkApp(s, (n) => { if (test(n)) ids.push(n.id); }); return ids.reduce((x, id) => updateNode(x, id, patch), s); };
// 規則組出來的頁還沒有元件代號，補上才不會被當成「兩個元件同名」
const named = (n) => ({ ...n, id: n.id || nodeId(), ...(n.children ? { children: n.children.map(named) } : null) });
const merge = (a, b) => { const out = { ...a }; for (const [k, v] of Object.entries(b || {})) if (v === null) delete out[k]; else out[k] = v; return out; };
// 只換到別的主題時，原本自己挑的重點色會跟新主題打架，一起拿掉
const DO = {
  theme: (s, { value }) => ({ ...s, theme: merge(value.id && value.id !== s.theme.id && value.accent === undefined ? { ...s.theme, accent: undefined } : s.theme, value) }),
  app: (s, { value }) => { const next = { ...s }; for (const k of ['name', 'desc', 'icon', 'color', 'splash', 'nav', 'author']) if (value[k] !== undefined) next[k] = k === 'nav' ? { ...s.nav, ...value.nav } : value[k]; return value.name ? renameInside(next, s.name, value.name) : next; },
  table: (s, { value }) => put(s, 'tables', { ...value, fields: list(value.fields) }),
  field(s, { table, field }) {
    const t = tableOf(s, table), id = isId(field.id) ? field.id : uniqueId('f1', t.fields.map((x) => x.id)), old = t.fields.find((x) => x.id === id), f = { ...field, id };
    const next = patchIn(s, 'tables', table, { fields: old ? t.fields.map((x) => (x.id === id ? { ...x, ...f } : x)) : [...t.fields, f] }); if (old) return next;
    // 表單、明細列了欄位的要跟著加，不然新欄位沒有地方填
    const seen = eachNode(next, (n) => ['form', 'detail'].includes(n.type) && n.props?.table === table && Array.isArray(n.props.fields), (n) => ({ ...n, props: { ...n.props, fields: [...n.props.fields, id] } })), mine = (n) => ['cards', 'list'].includes(n.type) && n.data?.table === table;
    if (f.type === 'image') return eachNode(seen, (n) => mine(n) && !n.props?.image, (n) => ({ ...n, props: { ...n.props, image: `{{item.${id}}}` } }));
    return f.type === 'rating' ? eachNode(seen, (n) => n.type === 'cards' && mine(n) && !n.props?.rating, (n) => ({ ...n, props: { ...n.props, rating: `{{item.${id}}}` } })) : seen;
  },
  // 有用到這個欄位的地方（副標、排序、圖表）一起收乾淨
  dropField(s, { table, id }) { const t = tableOf(s, table); need(t.fields.some((f) => f.id === id), '沒有這個欄位'); return mend(eachNode(patchIn(s, 'tables', table, { fields: t.fields.filter((f) => f.id !== id) }), (n) => Array.isArray(n.props?.fields || n.props?.show) && (n.props.table || n.data?.table) === table, (n) => { const k = n.props.fields ? 'fields' : 'show'; return { ...n, props: { ...n.props, [k]: n.props[k].filter((x) => x !== id) } }; })).spec; },
  page(s, { value, at }) {
    const had = s.pages.some((p) => p.id === value.id), page = { ...value, children: list(value.children).map(named), id: isId(value.id) ? value.id : uniqueId('page', s.pages.map((p) => p.id)) }; if (had) return patchScreen(s, page.id, page);
    const top = s.pages.filter((p) => !p.of).length, i = at ?? (page.of ? s.pages.length : top), next = { ...s, pages: [...s.pages.slice(0, i), page, ...s.pages.slice(i)] }; if (page.of) return next;
    if (list(s.nav?.items).length) return { ...next, nav: { ...s.nav, items: [...s.nav.items, { page: page.id, label: [...page.title].length > 5 ? page.title.replace(/^(?:我的|年度)/, '').slice(0, 5) : page.title, icon: page.icon }] } };
    // 沒有選單的應用，新的一頁要在首頁留一個入口，不然走不到
    return s.nav?.type === 'none' && next.pages[0] ? insertNodes(next, [freshIds({ type: 'button', props: { text: page.title, icon: page.icon, kind: 'soft' }, style: { align: 'start' }, on: { click: [{ do: 'go', page: page.id }] } })], { into: next.pages[0].id }) : next;
  },
  patchPage: (s, { id, value }) => { need(screenOf(s, id), '沒有這一頁'); const { children, id: _, ...rest } = value, next = patchScreen(s, id, children ? { ...rest, children } : rest); return rest.title && list(s.nav?.items).length ? { ...next, nav: { ...s.nav, items: s.nav.items.map((x) => ((x.page || x) === id && typeof x === 'object' ? { ...x, label: rest.title } : x)) } } : next; },
  dropPage(s, { id }) { need(s.pages.length > 1, '只剩一頁，不能拿掉'); const next = drop(s, 'pages', id); const cut = eachNode({ ...next, nav: { ...next.nav, items: list(next.nav?.items).filter((x) => (x.page || x) !== id) } }, (n) => list(n.on?.click).some((x) => x.do === 'go' && x.page === id), (n) => ({ ...n, on: { ...n.on, click: n.on.click.filter((x) => !(x.do === 'go' && x.page === id)) } })); return mend(cut).spec; },
  // 選單照頁的順序排；移到第一個的，打開應用就先看到它
  movePage(s, { id, to }) {
    const top = s.pages.filter((p) => !p.of), page = need(top.find((p) => p.id === id), '沒有這一頁'), rest = top.filter((p) => p !== page), i = Math.max(0, Math.min(rest.length, Number(to) || 0)), pages = [...rest.slice(0, i), page, ...rest.slice(i)], order = new Map(pages.map((p, n) => [p.id, n])), at = (x) => order.get(x?.page || x) ?? 99;
    return { ...s, pages: [...pages, ...s.pages.filter((p) => p.of)], ...(s.start ? { start: pages[0].id } : null), nav: list(s.nav?.items).length ? { ...s.nav, items: [...s.nav.items].sort((a, b) => at(a) - at(b)) } : s.nav };
  },
  // 整個換成另一種樣子（卡片牆換清單），位置和代號不變
  swap: (s, { id, node }) => { need(findNode(s, id), '找不到這個元件'); return updateNode(s, id, () => ({ ...named(node), id })); },
  patchTable: (s, { id, value }) => { tableOf(s, id); return patchIn(s, 'tables', id, Object.fromEntries(['name', 'icon', 'titleName', 'titleUnique'].filter((k) => value?.[k] !== undefined).map((k) => [k, value[k]]))); },
  stamp: (s, { table }) => patchIn(s, 'tables', table, withStamp(tableOf(s, table))),
  moveField, option: (s, o) => { tableOf(s, o.table); return option(s, o); }, scale: (s, o) => { need(o.max >= 2 && o.max <= 1000, '滿分要在 2 到 1000 之間'); return scale(s, o); },
  node: (s, { id, patch }) => { need(findNode(s, id), '找不到這個元件'); return updateNode(s, id, (n) => ({ ...n, ...patch, id: n.id, props: merge(n.props || {}, patch.props), ...(patch.style ? { style: merge(n.style || {}, patch.style) } : null), ...(patch.on ? { on: merge(n.on || {}, patch.on) } : null), ...(patch.data ? { data: merge(n.data || {}, patch.data) } : null) })); },
  insert: (s, { into, index, nodes }) => { need(screenOf(s, into) || findNode(s, into), '找不到要放的地方'); return insertNodes(s, list(nodes).map((n) => freshIds({ props: {}, ...n })), { into, index }); },
  dropNode: (s, { id }) => { need(findNode(s, id), '找不到這個元件'); return removeNodes(s, [id]); },
  dialog: (s, { value }) => put(s, 'dialogs', { ...value, children: list(value.children).map(named) }), dropDialog: (s, { id }) => drop(s, 'dialogs', id),
  action: (s, { value }) => put(s, 'actions', { args: [], steps: [], ...value }), dropAction: (s, { id }) => drop(s, 'actions', id),
  automation: (s, { value }) => put(s, 'automations', value), dropAutomation: (s, { id }) => drop(s, 'automations', id),
  var: (s, { value }) => put(s, 'vars', value), assistant: (s, { value }) => ({ ...s, assistant: value === null ? null : { ...s.assistant, ...value, can: { ...s.assistant?.can, ...value.can } } })
};
export const OP_NAMES = Object.keys(DO);
// 首頁大標常常就是應用的名字，改名時一起換；別的字不動
function renameInside(s, from, to) { return !from || from === to ? s : eachNode(s, (n) => Object.values(n.props || {}).some((v) => v === from), (n) => ({ ...n, props: Object.fromEntries(Object.entries(n.props).map(([k, v]) => [k, v === from ? to : v])) })); }
/** 照順序套用 → { spec, skipped:[{ op, why }] }。套不上的跳過並說原因，不會改到一半壞掉 */
export function applyOps(spec, ops) { let s = spec; const skipped = []; for (const o of list(ops)) { try { s = need(DO[o?.op], `不認得「${o?.op}」`)(s, structuredClone(o)); } catch (e) { skipped.push({ op: o, why: e.message }); } } return { spec: s, skipped }; }
