// 按鈕：隨機抽一部、一鍵標成已看完、去某一頁、開網址、回到最上面。
import { uniqueId, walkApp, list } from '../../../../genesis/spec.mjs';
import { el, from, css, click, on, open, close, go, to, put, set, show, tell } from '../../templates/kit.mjs';
import { rolesOf, hasComp } from '../pages.mjs';
import { CUT, quote, bare, tableIn, pageIn, homePage, optionOf, slot, beforeForm } from './spot.mjs';

const SAYS = /按鈕|按鍵|按一下|一鍵|一按|點一下|快速(?:標|完成)/, LUCK = /隨機|抽(?:出|一|籤|選|個)|幫我(?:選|挑|決定)|(?:挑|選)一[部本個張首道家]|不知道(?:要)?(?:看|讀|吃|聽|玩|選|做)什麼|看運氣/;
const oneOf = (s) => `一${s.match(/(?:抽|選|挑|決定)(?:出)?一([部本個張首道家件隻款份])/)?.[1] || '個'}`;
/** 還沒完成的才抽；說了「從想看的」就只抽那一種 */
function pool(spec, s, t) { const o = t.fields.flatMap((f) => (f.options || []).map((x) => ({ f, x }))).filter(({ x }) => s.includes(x.name)).sort((a, b) => b.x.name.length - a.x.name.length)[0]; if (o) return { filter: { [o.f.id]: o.x.name }, say: `從${quote(o.x.name)}裡抽` }; const f = t.fields.find((x) => ['select', 'status'].includes(x.type) && x.options?.some((y) => y.done)); return f ? { filter: { [f.id]: f.options.filter((x) => !x.done).map((x) => x.name) }, say: `從還沒${f.options.find((x) => x.done).name.replace(/^已/, '')}的裡面抽` } : { filter: null, say: '從全部裡面抽' }; }
export function luckChange(spec, t, s = '抽一個') {
  const id = uniqueId('luck', spec.dialogs.map((d) => d.id)), v = uniqueId('luck_id', spec.vars.map((x) => x.id)), home = homePage(spec), one = spec.pages.find((p) => p.of === t.id), { filter, say } = pool(spec, s, t), name = `抽${oneOf(s)}`;
  return { icon: 'dices', title: `多一顆按鈕「隨機${name}」`, sub: `${say}，放在${quote(home.title)}`, ops: [{ op: 'var', value: { id: v, name: '抽到的', type: 'text', value: '' } }, { op: 'dialog', value: { id, title: `隨機${name}`, children: [el('lots', { text: name }, from(t.id, filter ? { filter } : {}), on('done', set(v, '{{event.item.id}}'))), ...(one ? [el('button', { text: '打開看看', icon: 'arrow-right' }, show(`vars.${v} != ""`), click(close, go(one.id, `{{vars.${v}}}`)))] : [])] } }, { op: 'insert', into: home.id, index: slot(home), nodes: [el('button', { text: `隨機${name}`, icon: 'dices' }, css({ align: 'start' }), click(set(v, ''), open(id)))] }] };
}
export function doneChange(spec, t, name) {
  const page = spec.pages.find((p) => p.of === t.id); if (!page) return null; const pick = name ? optionOf(spec, name) : null, f = pick?.field || t.fields.find((x) => ['select', 'status'].includes(x.type) && x.options?.some((o) => o.done)), o = pick?.o || f?.options.find((x) => x.done), check = !f && rolesOf(t).check; if (!o && !check) return null;
  let had = false; walkApp({ pages: [page], dialogs: [] }, (n) => { if (list(n.on?.click).some((x) => x.do === 'update' && Object.entries(x.values || {}).some(([k, v]) => (f ? k === f.id && [o.name, o.id].includes(v) : k === check.id)))) had = true; }); const word = o ? o.name : check.name; if (had) return { have: `一筆的頁裡已經有標成${quote(word)}的按鈕了` };
  return { icon: 'check', title: `多一顆按鈕標成${quote(word)}`, sub: `打開一筆${t.name}就看得到，按一下就改好`, ops: [{ op: 'insert', into: page.id, index: beforeForm(page), nodes: [el('button', { text: `標成${word}`, icon: 'check' }, css({ align: 'start' }), show(f ? `record.${f.id} != "${o.name}"` : `!record.${check.id}`), click(put(t.id, { [f ? f.id : check.id]: f ? o.name : true }, '{{params.id}}'), tell(`標成${word}了`)))] }] };
}
function button(s, spec) {
  if (CUT.test(s) || (!SAYS.test(s) && !LUCK.test(s)) || (/頁/.test(s) && !SAYS.test(s))) return null; const t = tableIn(spec, s); if (LUCK.test(s) && t) return hasComp(spec, 'lots', 'wheel') ? [{ have: '本來就可以抽一個' }] : [luckChange(spec, t, s)]; if (!SAYS.test(s)) return null;
  const home = homePage(spec), add = (text, icon, steps, sub) => [{ icon, title: `多一顆按鈕${quote(text)}`, sub: `${sub}，放在${quote(home.title)}`, ops: [{ op: 'insert', into: home.id, index: slot(home), nodes: [el('button', { text, icon }, css({ align: 'start' }), click(...steps))] }] }];
  const url = s.match(/https:\/\/[^\s，。「」]+/)?.[0]; if (url) return add(bare(s.match(/叫(?:做)?[「『]?([^「」『』，]{1,10})/)?.[1] || '打開網站'), 'external-link', [{ do: 'url', url }], '按了開這個網址'); if (/(?:回|到)(?:到)?最?(?:上面|頂端|頂部)/.test(s)) return add('回到最上面', 'arrow-up', [{ do: 'top' }], '捲到最上面');
  const what = s.replace(/^.{0,6}?(?:加|新增|放|多|做|弄)(?:上|了)?(?:一|幾)?(?:個|顆)(?:新的)?(?:按鈕|按鍵)?(?:，|：)?/, ''), page = /去|到|打開|開啟|跳|前往|看/.test(what) && pageIn(spec, what); if (page && page !== home) return add(page.title, page.icon || 'arrow-right', [to(page.id)], `按了到${quote(page.title)}`);
  const op = t && t.fields.flatMap((f) => f.options || []).filter((o) => s.includes(o.name)).sort((a, b) => b.name.length - a.name.length)[0]; if (t && (op || /完成|看完|讀完|做完|打勾|勾掉/.test(s))) { const c = doneChange(spec, t, op?.name); return c ? [c] : null; }
  if (t && /新增|加一[部本個筆張]|記一筆/.test(what)) { let d = null; walkApp(spec, (n) => { const x = list(n.on?.click).find((y) => y.do === 'open'); if (x && !d && JSON.stringify(spec.dialogs.find((y) => y.id === x.dialog) || '').includes(`"table":"${t.id}"`)) d = x.dialog; return !d; }); if (d) return [{ have: `本來就有新增${t.name}的按鈕` }]; } return null;
}
export default [button];
