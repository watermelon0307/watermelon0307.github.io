// 內建範本：不用 AI 就能放進聊天室，也當作 AI 改版的起點。跟使用者自己做的走同一條路（一樣在沙盒裡、一樣只拿得到 room 和 ui）。
// 每個都要：沒資料時看得懂、多人同時用不會互蓋、名字很長不跑版。寫法見 forge-in.mjs 最上面。
const doc = (body, code) => body + '\n<script>\n' + code.trim() + '\n</' + 'script>\n';

const split = doc(`<div id="sum"></div><h2>新增一筆</h2><div class="card"><input id="what" placeholder="項目" maxlength="30"><div class="row space"><input id="money" type="number" inputmode="decimal" min="0" step="any" placeholder="金額"><select id="payer" aria-label="誰付的"></select></div><label>誰要分</label><div id="who" class="wrap"></div><button id="add" class="main wide space">加入</button></div><div id="log"></div>`, `
const {h, put} = ui, $ = (id) => document.getElementById(id); let out = new Set(), ready = false;
const cash = (n) => (Math.round(n * 100) / 100).toLocaleString('zh-TW');
function draw() {
  const people = room.people, bills = room.all('bills'), pays = room.all('pays');
  if (!ready && people.length) { ready = true; put($('payer'), people.map((p) => h('option', { value: p.id }, p.name + '付'))); $('payer').value = room.me; chips(); }
  const owe = {}; const give = (id, n) => { owe[id] = (owe[id] || 0) + n; };
  for (const b of bills) { give(b.payer, b.money); for (const id of b.who) give(id, -b.money / b.who.length); }
  for (const p of pays) { give(p.from, p.money); give(p.to, -p.money); }
  const plus = [], minus = []; for (const id in owe) { if (owe[id] > 0.5) plus.push([id, owe[id]]); if (owe[id] < -0.5) minus.push([id, -owe[id]]); }
  plus.sort((a, b) => b[1] - a[1]); minus.sort((a, b) => b[1] - a[1]); const todo = [];
  for (let i = 0, j = 0; i < plus.length && j < minus.length;) { const n = Math.min(plus[i][1], minus[j][1]); todo.push([minus[j][0], plus[i][0], n]); plus[i][1] -= n; minus[j][1] -= n; if (plus[i][1] < 0.5) i++; if (minus[j][1] < 0.5) j++; }
  const total = bills.reduce((n, b) => n + b.money, 0);
  put($('sum'), h('small', '總共花了'), h('div.big', '$' + cash(total)), !bills.length ? null : !todo.length ? h('p.muted.space', '都結清了') : h('div.list.space', todo.map(([a, b, n]) => h('div', h('span.grow', room.name(a) + ' 給 ' + room.name(b), h('small.num', '$' + cash(n))), h('button', { onclick: async () => { if (await ui.ask(room.name(a) + ' 已經給 ' + room.name(b) + ' $' + cash(n) + '？', '已結清')) room.add('pays', { from: a, to: b, money: Math.round(n * 100) / 100 }); } }, '結清')))));
  const all = bills.map((b) => ({ ...b, t: 'bill' })).concat(pays.map((p) => ({ ...p, t: 'pay' }))).sort((a, b) => b.at - a.at);
  put($('log'), all.length ? [h('h2', '紀錄'), h('div.list', all.slice(0, 80).map((x) => h('div', h('span.grow', x.t === 'bill' ? x.what : room.name(x.from) + ' 給 ' + room.name(x.to), h('small', x.t === 'bill' ? room.name(x.payer) + '付，' + x.who.length + ' 人分' : '已結清')), h('b.num', '$' + cash(x.money)), h('button.quiet', { 'aria-label': '刪除' + (x.what || '結清'), onclick: async () => { if (await ui.ask('刪除這筆紀錄？', '刪除')) room.del(x.id); } }, '刪除'))))] : null);
}
function chips() { put($('who'), room.people.map((p) => h('button.chip', { 'aria-pressed': String(!out.has(p.id)), onclick: () => { out.has(p.id) ? out.delete(p.id) : out.add(p.id); chips(); } }, p.name))); }
$('add').onclick = async () => {
  const money = Math.round(parseFloat($('money').value) * 100) / 100, who = room.people.map((p) => p.id).filter((id) => !out.has(id));
  if (!(money > 0 && money < 1e9)) return room.toast('先填金額'); if (!who.length) return room.toast('至少選一個人分');
  await room.add('bills', { what: $('what').value.trim() || '花費', money, payer: $('payer').value, who }); $('what').value = $('money').value = '';
};
room.on(draw);`);

const draw = doc(`<div id="out" aria-live="polite"></div><h2>籤筒</h2><div id="slips" class="wrap"></div><div class="row space"><input id="one" class="grow" placeholder="加一支籤" maxlength="20"><button id="plus">加入</button></div><div class="row space"><span class="grow muted">抽出幾支</span><button id="less" aria-label="減少" style="width:46px;padding:0"></button><b id="n" class="num" style="min-width:28px;text-align:center">1</b><button id="more" aria-label="增加" style="width:46px;padding:0"></button></div><button id="go" class="main wide space">抽籤</button><div id="past"></div>
<style>.slip{display:inline-flex;align-items:center;justify-content:center;min-width:64px;min-height:132px;padding:18px 12px;border-radius:12px 12px 32px 32px;font:700 21px/1.35 var(--serif);writing-mode:vertical-rl;letter-spacing:.08em;background:var(--solid);box-shadow:inset 0 0 0 1px var(--line),inset 0 12px 0 var(--acc-soft)}#out{min-height:176px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;text-align:center}#out>div{display:flex;flex-wrap:wrap;gap:12px;justify-content:center}.fresh .slip{animation:up .42s cubic-bezier(.2,.8,.2,1) both}@keyframes up{from{opacity:0;transform:translateY(34px)}}</style>`, `
const {h, put} = ui, $ = (id) => document.getElementById(id); let slips = null, n = 1, last = '';
// 結果由伺服器給的號碼算出來：每個人的畫面都一樣，誰都不能重抽或改掉
function pick(names, k, luck) { const a = names.slice(); let s = Math.floor(luck * 1e9) || 1; const next = () => { s = (s * 48271) % 2147483647; return s / 2147483647; }; for (let i = 0; i < 5; i++) next(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, k); }
function bag() { put($('slips'), slips.length ? slips.map((s, i) => h('button.chip', { 'aria-label': '拿掉 ' + s, onclick: () => { slips.splice(i, 1); n = Math.min(n, Math.max(1, slips.length)); bag(); } }, s, ui.icon('x', 14))) : h('p.muted', '籤筒是空的')); $('n').textContent = n; $('go').disabled = slips.length < 2; }
function draw() {
  if (!slips) { slips = room.people.map((p) => p.name); bag(); }
  const all = room.all('luck_draw').reverse(), top = all[0];
  put($('out'), top ? [h('div', pick(top.names, top.n, top.luck).map((s) => h('span.slip', s))), h('small', room.name(top.by) + ' 抽的，' + top.names.length + ' 支籤，' + ui.ago(top.at))] : [h('div', h('span.slip', '一起抽')), h('small', '結果每個人看到的都一樣')]);
  $('out').classList.toggle('fresh', !!top && !!last && top.id !== last); last = top ? top.id : 'none';
  put($('past'), all.length > 1 ? [h('h2', '之前'), h('div.list', all.slice(1, 21).map((x) => h('div', h('span.grow', pick(x.names, x.n, x.luck).join('、')), h('small', ui.ago(x.at)))))] : null);
}
const plus = () => { const t = $('one').value.trim(); if (!t) return; if (slips.length >= 100) return room.toast('最多 100 支'); slips.push(t); $('one').value = ''; bag(); };
$('plus').onclick = plus; $('one').onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) plus(); };
put($('less'), ui.icon('minus')); put($('more'), ui.icon('plus')); $('less').onclick = () => { n = Math.max(1, n - 1); bag(); }; $('more').onclick = () => { n = Math.min(slips.length || 1, n + 1); bag(); };
$('go').onclick = async () => { $('go').disabled = true; try { await room.add('luck_draw', { names: slips, n }); scrollTo({ top: 0, behavior: 'smooth' }); } finally { $('go').disabled = false; } };
room.on(draw);`);

const days = doc(`<div id="top"></div><div id="list"></div><h2>新增日子</h2><div class="card"><input id="name" placeholder="名稱" maxlength="24"><input id="date" class="space" type="date" aria-label="日期"><button id="add" class="main wide space">加入</button></div>
<style>#top .card{padding:26px 20px;text-align:center}#top .big{font-size:84px}#top h3{font-size:20px}</style>`, `
const {h, put} = ui, $ = (id) => document.getElementById(id);
const gap = (d) => { const [y, m, k] = d.split('-').map(Number), t = new Date(room.now()); return Math.round((new Date(y, m - 1, k) - new Date(t.getFullYear(), t.getMonth(), t.getDate())) / 864e5); };
const say = (n) => (n > 0 ? '還有' : n < 0 ? '已經過了' : '就是今天');
const drop = async (x) => { if (await ui.ask('刪除「' + x.name + '」？', '刪除')) room.del(x.id); };
function draw() {
  const all = room.all('days').map((x) => ({ ...x, n: gap(x.date) })).sort((a, b) => (a.n < 0) - (b.n < 0) || Math.abs(a.n) - Math.abs(b.n)), [a, ...rest] = all;
  put($('top'), a ? h('div.card', h('h3', a.name), h('small', say(a.n)), h('div.big', a.n ? String(Math.abs(a.n)) : '0'), h('small', '天・' + a.date.replaceAll('-', '/')), h('button.quiet', { onclick: () => drop(a) }, '刪除')) : h('div.empty', h('h3', '還沒有要等的日子'), h('p.muted', '旅行、生日、活動都可以放')));
  put($('list'), rest.length ? h('div.list.space', rest.map((x) => h('div', h('span.grow', x.name, h('small', x.date.replaceAll('-', '/'))), h('b.num', x.n ? say(x.n) + ' ' + Math.abs(x.n) + ' 天' : '今天'), h('button.quiet', { onclick: () => drop(x) }, '刪除')))) : null);
}
$('add').onclick = async () => { const name = $('name').value.trim(), date = $('date').value; if (!name || !date) return room.toast('名稱和日期都要填'); await room.add('days', { name, date }); $('name').value = $('date').value = ''; };
room.on(draw); setInterval(draw, 60000);`);

const check = doc(`<div id="goals"></div><h2>新增目標</h2><div class="row"><input id="name" class="grow" placeholder="每天喝水" maxlength="24"><button id="add">加入</button></div>
<style>.goal .wk{display:grid;grid-template-columns:minmax(0,1fr) repeat(7,28px);gap:8px 6px;align-items:center;margin:16px 0}.wk span{font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.wk em{font-style:normal;font-size:12px;text-align:center;color:var(--ink2)}.dot{width:26px;height:26px;border-radius:9px;background:var(--surface2)}.dot.on{background:var(--acc)}.dot.now{box-shadow:0 0 0 1.5px var(--acc)}</style>`, `
const {h, put, key} = ui, $ = (id) => document.getElementById(id), DAY = 864e5;
function draw() {
  const goals = room.all('goals'), done = room.all('my_done'), now = room.now(), week = [6, 5, 4, 3, 2, 1, 0].map((i) => key(now - i * DAY)), today = week[6];
  const has = (g, p, d) => done.find((x) => x.goal === g && x.by === p && x.day === d);
  put($('goals'), goals.length ? goals.map((g) => {
    const mine = has(g.id, room.me, today); let run = 0; for (let t = now - (mine ? 0 : DAY); has(g.id, room.me, key(t)); t -= DAY) run++;
    return h('div.card.goal', h('div.row', h('h3.grow', g.name), g.mine ? h('button.quiet', { onclick: async () => { if (await ui.ask('刪除「' + g.name + '」？', '刪除')) room.del(g.id); } }, '刪除') : null),
      h('small', run ? '我連續 ' + run + ' 天' : '今天開始'),
      h('div.wk', h('span'), week.map((d) => h('em', '日一二三四五六'[new Date(d + 'T12:00').getDay()])), room.people.map((p) => [h('span', p.name), week.map((d) => h('i', { class: 'dot' + (has(g.id, p.id, d) ? ' on' : '') + (d === today ? ' now' : ''), role: 'img', 'aria-label': p.name + ' ' + d + (has(g.id, p.id, d) ? ' 有打卡' : ' 沒有打卡') }))])),
      h('button.wide', { class: mine ? '' : 'main', onclick: () => (mine ? room.del(mine.id) : room.add('my_done', { goal: g.id, day: today })) }, mine ? '今天完成了' : '打卡'));
  }) : h('div.empty', h('h3', '還沒有目標'), h('p.muted', '一起每天做一件小事')));
}
$('add').onclick = async () => { const name = $('name').value.trim(); if (!name) return room.toast('先寫目標'); await room.add('goals', { name }); $('name').value = ''; };
room.on(draw); setInterval(draw, 300000);`);

const score = doc(`<div id="board"></div><div class="row space"><input id="name" class="grow" placeholder="加一位或一隊" maxlength="16"><button id="add">加入</button></div><div class="row space" id="ops"></div>
<style>#board>*{margin-top:10px}#board>*:first-child{margin-top:0}.p{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:4px 12px}.p .big{font-size:40px;min-width:64px;text-align:right}.p .row{grid-column:1/-1}.p .row button{flex:1;padding:0}.p.lead{box-shadow:inset 0 0 0 1.5px var(--acc)}</style>`, `
const {h, put} = ui, $ = (id) => document.getElementById(id);
function draw() {
  const all = room.all('teams').sort((a, b) => b.n - a.n || a.at - b.at), best = all.length > 1 && all[0].n > all[1].n ? all[0].id : '';
  put($('board'), all.length ? all.map((x) => h('div.card.p', { class: x.id === best ? 'lead' : '' }, h('div', h('h3', x.name), x.id === best ? h('small', '領先') : null), h('div.big', String(x.n)), h('div.row', [-1, 1, 5].map((k) => h('button', { 'aria-label': x.name + (k > 0 ? ' 加 ' : ' 減 ') + Math.abs(k), onclick: () => room.set(x.id, { n: x.n + k }) }, (k > 0 ? '+' : '−') + Math.abs(k))), h('button.quiet', { onclick: async () => { if (await ui.ask('拿掉「' + x.name + '」？', '拿掉')) room.del(x.id); } }, '拿掉')))) : h('div.empty', h('h3', '還沒有人'), h('button.main', { onclick: async () => { for (const p of room.people.slice(0, 12)) await room.add('teams', { name: p.name, n: 0 }); }, class: 'space' }, '加入所有人')));
  put($('ops'), all.some((x) => x.n) ? h('button.quiet', { onclick: async () => { if (await ui.ask('全部歸零？', '歸零')) for (const x of all) await room.set(x.id, { n: 0 }); } }, '全部歸零') : null);
}
$('add').onclick = async () => { const name = $('name').value.trim(); if (!name) return; await room.add('teams', { name, n: 0 }); $('name').value = ''; };
room.on(draw);`);

const roster = doc(`<div id="list"></div><h2>新增輪值</h2><div class="card"><input id="name" placeholder="倒垃圾" maxlength="20" aria-label="要輪什麼"><label>多久換一次</label><div id="every" class="wrap"></div><label>順序，點一下加入或拿掉</label><div id="who" class="wrap"></div><button id="add" class="main wide space">加入</button></div>
<style>.turn{font:700 28px/1.3 var(--serif);margin-top:6px}.next{display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:12px;padding-top:12px;border-top:1px solid var(--line)}</style>`, `
const {h, put, day} = ui, $ = (id) => document.getElementById(id), DAY = 864e5; let every = 7, order = null;
const start = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const step = (x) => Math.max(0, Math.floor(Math.round((start(room.now()) - x.from) / DAY) / x.every));
function form() { put($('every'), [[1, '每天'], [7, '每週'], [14, '兩週']].map(([k, t]) => h('button.chip', { 'aria-pressed': String(every === k), onclick: () => { every = k; form(); } }, t))); put($('who'), room.people.map((p) => { const i = order.indexOf(p.id); return h('button.chip', { 'aria-pressed': String(i >= 0), onclick: () => { i >= 0 ? order.splice(i, 1) : order.push(p.id); form(); } }, i >= 0 ? (i + 1) + ' ' + p.name : p.name); })); }
function draw() {
  if (!order) { order = room.people.map((p) => p.id); form(); }
  const all = room.all('duty');
  put($('list'), all.length ? all.map((x) => { const n = step(x), at = (k) => x.order[(n + k + (x.skip || 0)) % x.order.length]; return h('div.card', h('div.row', h('small.grow', x.name + '・' + (x.every === 1 ? '今天' : '到 ' + day(x.from + (n + 1) * x.every * DAY - DAY))), h('button.quiet', { onclick: async () => { if (await ui.ask('刪除「' + x.name + '」？', '刪除')) room.del(x.id); } }, '刪除')), h('div.turn', at(0) === room.me ? '輪到我' : room.name(at(0))), x.order.length > 1 ? h('div.next', [1, 2, 3].filter((k) => k < Math.max(2, x.order.length)).map((k) => h('small', day(x.from + (n + k) * x.every * DAY) + ' ' + room.name(at(k)))), h('button.quiet.end', { onclick: () => room.set(x.id, { skip: ((x.skip || 0) + 1) % x.order.length }) }, '換下一位')) : null); }) : h('div.empty', h('h3', '還沒有輪值'), h('p.muted', '家事、值日、開車都可以輪')));
}
$('add').onclick = async () => { const name = $('name').value.trim(); if (!name) return room.toast('先寫要輪什麼'); if (!order.length) return room.toast('至少選一個人'); await room.add('duty', { name, every, order, from: start(room.now()), skip: 0 }); $('name').value = ''; scrollTo({ top: 0, behavior: 'smooth' }); };
room.on(draw); setInterval(draw, 300000);`);

const either = doc(`<div id="now"></div><h2>出一題</h2><div class="card"><input id="a" placeholder="海邊" maxlength="24" aria-label="第一個選項"><input id="b" class="space" placeholder="山上" maxlength="24" aria-label="第二個選項"><button id="add" class="main wide space">出題</button></div><div id="past"></div>
<style>.vs{display:grid;grid-template-columns:1fr 1fr;gap:12px}.vs button{position:relative;flex-direction:column;min-height:170px;padding:18px 12px;border-radius:22px;font:700 22px/1.4 var(--serif);overflow:hidden}.vs button>*{position:relative}.vs button>i{position:absolute;left:0;right:0;bottom:0;background:var(--acc-soft);transform-origin:bottom;transition:transform .4s cubic-bezier(.2,.8,.2,1);height:100%}.vs button[aria-pressed=true]{box-shadow:inset 0 0 0 2px var(--acc)}.vs small{font-family:-apple-system,"PingFang TC","Noto Sans TC",sans-serif;font-weight:400}</style>`, `
const {h, put} = ui, $ = (id) => document.getElementById(id);
const START = [['早起', '熬夜'], ['貓', '狗'], ['甜的', '鹹的'], ['先看結局', '不准劇透'], ['計畫好', '走到哪算哪'], ['夏天', '冬天']];
function draw() {
  const asks = room.all('asks').reverse(), picks = room.all('my_pick'), q = asks[0], of = (x, s) => picks.filter((p) => p.ask === x.id && p.side === s), mine = (x) => picks.find((p) => p.ask === x.id && p.by === room.me);
  const side = (x, s, t) => { const me = mine(x), n = of(x, s).length, all = of(x, 'a').length + of(x, 'b').length; return h('button', { 'aria-pressed': String(!!me && me.side === s), onclick: () => (me ? me.side !== s && room.set(me.id, { side: s }) : room.add('my_pick', { ask: x.id, side: s })) }, h('i', { style: { transform: 'scaleY(' + (me && all ? n / all : 0) + ')' } }), h('span', t), me ? h('small', n + ' 人', of(x, s).length ? h('br') : null, of(x, s).slice(0, 6).map((p) => room.name(p.by)).join('、')) : null); };
  put($('now'), q ? [h('div.vs', side(q, 'a', q.a), side(q, 'b', q.b)), h('p.muted.space', { style: { textAlign: 'center' } }, mine(q) ? '點另一邊可以改' : '選了才看得到大家的答案')] : h('div.empty', h('h3', '還沒有題目'), h('button.main', { class: 'space', onclick: () => { const [a, b] = START[Math.floor(Math.random() * START.length)]; room.add('asks', { a, b }); } }, '隨便來一題')));
  put($('past'), asks.length > 1 ? [h('h2', '之前'), h('div.list', asks.slice(1, 31).map((x) => { const A = of(x, 'a').length, B = of(x, 'b').length; return h('div', h('span.grow', x.a + '／' + x.b), h('small.num', mine(x) ? A + ' : ' + B : A + B + ' 人選了')); }))] : null);
}
$('add').onclick = async () => { const a = $('a').value.trim(), b = $('b').value.trim(); if (!a || !b) return room.toast('兩個選項都要寫'); await room.add('asks', { a, b }); $('a').value = $('b').value = ''; scrollTo({ top: 0, behavior: 'smooth' }); };
room.on(draw);`);

const timer = doc(`<div id="list"></div><h2>新增計時</h2><div class="card"><input id="name" placeholder="煮麵" maxlength="20" aria-label="名稱"><div id="min" class="wrap space"></div><button id="add" class="main wide space">開始</button></div>
<style>.t .big{font-size:60px;margin:4px 0 10px}.t.end .big{color:var(--bad)}.t .bar>i{transition:width 1s linear}.t .row{margin-top:16px}.t .row button{flex:1}</style>`, `
const {h, put} = ui, $ = (id) => document.getElementById(id); let min = 5, rang = {}, sound = null; const nodes = {};
const left = (x) => Math.max(0, x.end ? x.end - room.now() : x.rest), clock = (ms) => { const s = Math.ceil(ms / 1000), m = Math.floor(s / 60); return (m > 59 ? Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
function pick() { put($('min'), [1, 3, 5, 10, 25, 45].map((k) => h('button.chip', { 'aria-pressed': String(min === k), onclick: () => { min = k; pick(); } }, k + ' 分'))); }
function ring() { try { sound = sound || new AudioContext(); [0, .28, .56].forEach((t) => { const o = sound.createOscillator(), g = sound.createGain(); o.frequency.value = 784; g.gain.setValueAtTime(.0001, sound.currentTime + t); g.gain.exponentialRampToValueAtTime(.2, sound.currentTime + t + .02); g.gain.exponentialRampToValueAtTime(.0001, sound.currentTime + t + .24); o.connect(g); g.connect(sound.destination); o.start(sound.currentTime + t); o.stop(sound.currentTime + t + .26); }); } catch (e) {} }
function draw() {
  const all = room.all('timers').reverse();
  put($('list'), all.length ? all.map((x) => { const go = !!x.end, big = h('div.big'), bar = h('i'), card = h('div.card.t', h('div.row', { style: { marginTop: 0 } }, h('h3.grow', x.name), h('small', room.name(x.by))), big, h('div.bar', bar), h('div.row', h('button', { class: go ? '' : 'main', onclick: () => { ring.on = true; go && left(x) ? room.set(x.id, { end: null, rest: left(x) }) : room.set(x.id, { end: room.now() + (left(x) || x.all), rest: null }); } }, go && left(x) ? '暫停' : left(x) ? '繼續' : '再一次'), h('button', { onclick: () => room.del(x.id) }, '刪除'))); nodes[x.id] = { x, big, bar, card, over: left(x) === 0 }; return card; }) : h('div.empty', h('h3', '沒有正在跑的計時'), h('p.muted', '每個人看到的時間都一樣')));
  tick();
}
function tick() { for (const x of room.all('timers')) { const n = nodes[x.id]; if (!n) continue; const ms = left(x); n.big.textContent = ms ? clock(ms) : '時間到'; n.bar.style.width = (100 - ms / x.all * 100) + '%'; n.card.classList.toggle('end', !ms); if (!ms && !n.over && x.end && !rang[x.id + x.end]) { rang[x.id + x.end] = 1; ring(); room.toast(x.name + '：時間到'); draw(); } } }
$('add').onclick = async () => { try { sound = sound || new AudioContext(); sound.resume(); } catch (e) {} await room.add('timers', { name: $('name').value.trim() || min + ' 分鐘', all: min * 60000, end: room.now() + min * 60000 }); $('name').value = ''; scrollTo({ top: 0, behavior: 'smooth' }); };
pick(); room.on(draw); setInterval(tick, 500);`);

/** 鍵 → [名字, 圖示, 顏色, 一句說明, 程式] */
export const TPL = {
  split: ['分帳', 'receipt', 't1', '誰該給誰多少', split], draw: ['抽籤', 'ticket', 't3', '公平抽出一位', draw], days: ['倒數', 'hourglass', 't0', '還有幾天', days], check: ['打卡', 'calendar-check', 't2', '一起養成習慣', check],
  score: ['記分板', 'trophy', 't5', '桌遊、比賽', score], roster: ['輪值表', 'repeat', 't6', '這次輪到誰', roster], either: ['二選一', 'split', 't4', '選了才看答案', either], timer: ['計時器', 'timer', 't7', '大家同步倒數', timer]
};
/** 程式跟內建範本一模一樣：不是別人寫的，不用先問 */
export const isTpl = (html) => Object.values(TPL).some((t) => t[4] === html);
