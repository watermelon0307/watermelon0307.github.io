// 圖表與數字：「新增一個圓餅圖」「首頁放平均評分」「每月看完幾部的長條圖」
import { uniqueId, walk, list } from '../../../../genesis/spec.mjs';
import { finishOf } from '../../../../genesis/stamp.mjs';
import { el, box, from } from '../../templates/kit.mjs';
import { rolesOf } from '../pages.mjs';
import { CUT, quote, fieldIn, tableIn, pageIn, mainPages, optionOf, slot, statGrid } from './spot.mjs';

const CHARTS = [['donut', /圓餅圖|圓形圖|派圖|甜甜圈圖?|環狀圖|餅圖|比例圖|[占佔](?:多少|比|幾成)|各(?:有)?幾|各(?:個|種)?.{1,6}?(?:的|有|各)?(?:幾|多少)(?:部|本|個|筆|次|張|件)|分布/, '圓餅圖'], ['bar', /長條圖|柱狀圖|直條圖|條狀圖|棒狀圖/, '長條圖'], ['line', /折線圖|曲線圖|走勢圖?|線圖|趨勢圖?/, '折線圖'], ['area', /面積圖/, '面積圖'], ['radar', /雷達圖/, '雷達圖'], ['ranking', /排行榜?|前[三五十\d]+名/, '排行']];
const TIMES = [['month', /每(?:一)?個?月|按月|各月|各個月|月份/, '每個月'], ['week', /每(?:一)?個?(?:週|周|星期|禮拜)|按週/, '每週'], ['day', /每(?:一)?[天日]|按天/, '每天'], ['year', /每(?:一)?年|按年|歷年/, '每年']];
const MANY = /(?:幾|多少)(部|本|個|筆|次|張|件|首|位|隻|家|道|場|則|項|款|份|種|集|組)/, DID = /看完|讀完|做完|完成|聽完|玩完|寫完/, COST = /花(?:了|掉)?(?:多少|的錢|幾)|花費|支出|金額|多少錢/, NUMBER = (f) => ['currency', 'number', 'rating', 'duration', 'progress', 'percent'].includes(f.type);
/** 「讀了幾頁」：幾後面那個字是某一欄的單位，就是在問那一欄 */
const askedOf = (s, t) => { const u = s.match(/(?:幾|多少)([^\s，的了])/)?.[1], l = u ? t.fields.filter((f) => f.type === 'number' && (f.unit === u || f.name.includes('幾' + u) || f.name === u + '數')) : []; return l.find((f) => /一共|總/.test(f.name)) || l[0] || null; };
/** 問的是花多少錢還是花多久；這張表沒有那種欄位就不猜 */
const spentOf = (s, r, t) => (/時間|多久|小時|分鐘/.test(s) ? t.fields.find((f) => f.type === 'duration') : r.money) || null;
const unitOf = (s, f) => s.match(MANY)?.[1] || (f?.type === 'currency' ? '元' : f?.type === 'rating' ? '分' : f?.unit || '筆');
const doneOnly = (p) => (p ? { [p.state.id]: p.done || true } : null), DAY = { id: 'day', name: '日期', type: 'date', def: 'today' };
/** 放到哪一頁：說了就照說的；沒說就放在有圖表的那一頁，都沒有就開一頁統計 */
function put(spec, s, nodes, { chart = true } = {}) {
  const hasChart = (p) => { let hit = false; walk(list(p.children), (n) => { if (['donut', 'bar', 'line', 'area', 'radar', 'ranking', 'stat'].includes(n.type)) hit = true; return !hit; }); return hit; }, told = pageIn(spec, s), others = mainPages(spec).slice(1), page = told || (chart ? others.find((p) => /統計|分析|圖表|報表|回頭看|現況|總覽|花去/.test(p.title)) || others.find(hasChart) : mainPages(spec)[0]);
  if (!page) { const id = uniqueId('charts', spec.pages.map((p) => p.id)); return { where: '統計', ops: [{ op: 'page', value: { id, title: '統計', icon: 'chart-pie', children: nodes } }] }; }
  const home = page === mainPages(spec)[0], l = list(page.children), end = l.findIndex((n) => n.type === 'float'), grid = !chart && statGrid(page); return { where: page.title, page, ops: [{ op: 'insert', into: grid ? grid.id : page.id, index: grid ? undefined : home || !chart ? slot(page) : end < 0 ? l.length : end, nodes: grid ? nodes[0].children : nodes }] };
}
const twin = (page, node) => { let hit = false; if (page) walk(list(page.children), (n) => { if (n.type === node.type && ['table', 'group', 'calc', 'field', 'bucket'].every((k) => (n.data?.[k] ?? '') === (node.data?.[k] ?? ''))) hit = true; return !hit; }); return hit; };

function chart(s, spec) {
  if (CUT.test(s) || /提醒|通知/.test(s)) return null; const said = CHARTS.find(([, re]) => re.test(s)), time = TIMES.find(([, re]) => re.test(s)); if (!said && !(time && (MANY.test(s) || COST.test(s) || /(?:幾|多少)[^\s，]$/.test(s)))) return null; if (said?.[0] === 'ranking' && !/圖/.test(s) && /頁/.test(s)) return null;
  const t = tableIn(spec, s); if (!t) return null; const r = rolesOf(t), pair = DID.test(s) ? finishOf(t) : null, type = said && !(said[0] === 'donut' && time) ? said[0] : 'bar', ops = []; let date = pair?.date || fieldIn(spec, s, (f) => f.type === 'date')?.f || finishOf(t)?.date || r.date;
  const num = COST.test(s) ? spentOf(s, r, t) : fieldIn(spec, s, (f) => NUMBER(f))?.f || askedOf(s, t), plain = !time && fieldIn(spec, s, (f) => f.type === 'text')?.f, picks = [r.pick, r.tags, ...r.picks].filter(Boolean), named = fieldIn(spec, s, (f) => picks.includes(f))?.f || plain, avg = /平均/.test(s), filter = pair ? { filter: doneOnly(pair) } : null;
  if (!num && (COST.test(s) || (!MANY.test(s) && /(?:幾|多少)[^\s，]/.test(s) && !/各/.test(s)))) return null;
  if (type === 'ranking') { const f = num || r.rating || r.num; if (!f) return null; const node = el('ranking', { title: '{{item.title}}', field: f.id, unit: unitOf('', f), top: 5 }, from(t.id, { sort: [{ field: f.id, dir: 'desc' }] })), at = put(spec, s, [node]); return twin(at.page, node) ? [{ have: `${quote(at.where)}已經有排行了` }] : [{ icon: 'trophy', title: `照${quote(f.name)}的排行`, sub: `放在${quote(at.where)}`, ops: at.ops }]; }
  if (time || (['line', 'area'].includes(type) && !named)) {
    if (!date) { date = DAY; ops.push({ op: 'field', table: t.id, field: DAY }); } const [bucket, , word] = time || TIMES[0], calc = num ? { calc: avg ? 'avg' : 'sum', field: num.id } : { calc: 'count' }, what = num ? `${avg ? '平均' : ''}${num.name}` : `${pair ? s.match(DID)[0] : ''}${MANY.test(s) ? s.match(MANY)[0] : '幾筆'}`, title = num ? `${word}的${what}` : word + what, node = el(type === 'donut' || type === 'radar' ? 'bar' : type, { title, unit: unitOf(s, num) }, from(t.id, { group: date.id, bucket, ...calc, ...filter })), at = put(spec, s, [node]);
    return twin(at.page, node) ? [{ have: `${quote(at.where)}已經有${word}的圖了` }] : [{ icon: 'chart-column', title: `多一張圖${quote(title)}`, sub: `照${quote(date.name)}算，放在${quote(at.where)}${ops.length ? '。會多一欄「日期」' : ''}`, ops: [...ops, ...at.ops] }];
  }
  for (const g of named ? [named] : picks) {
    const calc = num && num !== g ? { calc: avg ? 'avg' : 'sum', field: num.id } : { calc: 'count' }, title = num && num !== g ? `${g.name}的${avg ? '平均' : ''}${num.name}` : g.name, node = el(type, { title, unit: unitOf(s, num), ...(type === 'bar' ? { horizontal: true } : null) }, from(t.id, { group: g.id, ...calc, ...filter })), at = put(spec, s, [node]);
    if (twin(at.page, node)) { if (named || g === picks.at(-1)) return [{ have: `${quote(at.where)}已經有${quote(g.name)}的${said[2]}了` }]; continue; } return [{ icon: type === 'donut' ? 'chart-pie' : 'chart-column', title: `多一張${said[2]}${quote(title)}`, sub: `放在${quote(at.where)}`, ops: at.ops }];
  } return null;
}
const METRICS = [['avg', /平均/, '平均'], ['max', /最高|最大|最貴|最重|最長/, '最高'], ['min', /最低|最小|最便宜|最短|最輕/, '最低'], ['sum', /加總|總和|合計|累計|總(?:共|計)?花|總花費|總金額|總價|花(?:了)?多少/, ''], ['count', /(?:幾|多少)(?:部|本|個|筆|次|張|件|首|位|隻|家|道|場|則|項|款|份|種)|總數|筆數/, '']], SPAN = [['thisYear', /今年|這一?年/, '今年'], ['thisMonth', /這個?月|本月/, '這個月'], ['thisWeek', /這(?:個)?(?:週|周|星期|禮拜)|本週/, '這週'], ['today', /今天|今日/, '今天']];
function number(s, spec) {
  if (CUT.test(s) || /提醒|通知|欄|按鈕|改成|改為|可以|能記|記錄/.test(s) || !(/放|顯示|秀|看得?到|看到|加|列|統計|要有|多|寫|平均/.test(s) || /^(?:今年|這一?年|這個?月|本月|這個?[週周]|本週|今天|今日).{0,4}?(?:幾|多少).{1,2}$/.test(s))) return null; const t = tableIn(spec, s); if (!t) return null; const r = rolesOf(t), named = fieldIn(spec, s, NUMBER)?.f, m = METRICS.find(([, re]) => re.test(s)) || (named && pageIn(spec, s) && !/卡片|清單|每/.test(s) ? ['sum', null, ''] : null); if (!m) return null;
  let [calc, , word] = m; const span = SPAN.find(([, re]) => re.test(s)), pair = finishOf(t), done = DID.test(s) && pair, choice = calc === 'count' && !done ? t.fields.flatMap((f) => f.options || []).filter((o) => s.includes(o.name)).sort((a, b) => b.name.length - a.name.length)[0] : null, f = calc === 'count' ? null : named || (calc === 'sum' ? (COST.test(s) ? spentOf(s, r, t) : r.money || r.num) : r.rating || r.num); if (calc !== 'count' && !f) return null; if (f?.type === 'rating' && calc === 'sum') calc = 'avg', word = '平均';
  const day = span && ((/看|讀|完/.test(s) && pair?.date) || r.date), hit = choice && optionOf(spec, choice.name), filter = { ...(done ? doneOnly(pair) : null), ...(hit ? { [hit.field.id]: choice.name } : null), ...(day ? { [day.id]: span[0] } : null) }; if (span && !day) return null;
  const label = calc === 'count' ? `${span?.[2] || ''}${done ? s.match(DID)[0] : choice?.name || (span ? '有' : '一共')}` : calc === 'sum' ? `${span?.[2] || ''}${f.type === 'currency' ? '花了' : f.name}` : word + f.name, node = el('stat', { label, unit: unitOf(calc === 'count' ? s : '', f) }, from(t.id, { calc, ...(f ? { field: f.id } : null), ...(Object.keys(filter).length ? { filter } : null) })), at = put(spec, s, [box('grid', { min: 120, gap: 12 }, [node])], { chart: false });
  let had = false; if (at.page) walk(list(at.page.children), (n) => { if (n.type === 'stat' && JSON.stringify(n.data || {}) === JSON.stringify(node.data)) had = true; }); return had ? [{ have: `${quote(at.where)}已經有${quote(label)}了` }] : [{ icon: 'hash', title: `放一個數字${quote(label)}`, sub: `在${quote(at.where)}`, ops: at.ops }];
}
export default [chart, number];
