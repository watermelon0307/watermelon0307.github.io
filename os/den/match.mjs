// 同好匹配：每個人寫一張徵同好的啟事，底下是一排可以撕的紙條；撕下哪一條，就從那件事打招呼。
// 一天最多拿到八張，為什麼會是這一張寫得最大。成為好友之前，對方看得到的就是自己預覽過的那張紙；誰能看到誰、一天幾次，全部由伺服器決定。
// 和好友的重合也在這裡：兩邊都願意給對方看的坑單，放在一起對照。
import { h, svg, icon, btn, iconBtn, avatar, row, field, input, chips, empty, waiting, broken, name, nameOf, okImg, face, time, css } from '../social/kit.mjs';
import { rpc, cache, prefs, watch, me, pid, minor } from '../social/net.mjs';
import { go } from '../social/go.mjs';
import { chat } from '../social/person.mjs';
import { titles, lookup } from './games/titles.mjs';
import { hash, dice, ragged, width, tall, tallness } from './games/bits.mjs';
import { keyOf } from './lib/key.mjs';
import { statusText, stars } from './lib/base.mjs';

/** 想找什麼 → [印在紙上的字, 打招呼的第一句] */
const WANT = {
  watch: ['一起追番', ['最近想補哪一部？可以一起追', '有沒有一直想看，但找不到人陪的？']], game: ['遊戲搭子', ['你平常玩什麼？', '這週末有空一起開一場嗎？']], rp: ['語C 和劇情', ['你習慣寫長的還是短的？', '想從哪個世界觀開始？']],
  cos: ['Cos', ['下一個想出誰？', '你通常怎麼找攝影？']], chat: ['聊天', ['嗨，最近在看什麼？', '想聽你推一個坑']], expo: ['約展', ['下一場想去哪個展？', '我也在找人一起逛展']],
  goods: ['交換周邊', ['你在收誰的周邊？', '我手上有幾個想換，要不要看看？']], make: ['一起創作', ['你畫圖還是寫文？', '有想過一起出一本嗎？']]
};
const OPEN = {
  work: (t) => [`我也喜歡${t}，你看到哪裡了？`, `${t}裡面你最喜歡誰？`], who: (t) => [`我也喜歡${t}，你是從哪裡入坑的？`, `${t}的哪一幕你最忘不掉？`], topic: (t) => [`難得遇到也寫了${t}的人`, `你是怎麼開始喜歡${t}的？`]
};
const PAPERS = ['米黃', '粉紅', '淺綠', '淺藍', '白', '橘黃'], SHAPES = ['大字', '尋人', '公告'], TABS = 6, MAX = 12;
/** 一串名字：換行只換在頓號後面，不把一個名字切成兩半 */
const lines = (a) => a.map((x, i) => h('span.mt-w', (typeof x === 'string' ? x : x.label) + (i < a.length - 1 ? '、' : '')));

/* ---------- 一張啟事 ---------- */
// 字級照名字的長短挑：一行放得下就放到最大，放不下才折行
const wideFit = (u, w) => (u <= 5 ? Math.min(52, w / Math.max(u, 1)) : u <= 8 ? w / u : u <= 16 ? Math.min(35, w / Math.ceil(u / 2)) : u <= 27 ? w / Math.ceil(u / 3) : 22) * .97;
/** 直排的大字：幾欄、多大。一欄放得下就一欄 */
function tallFit(u) { const H = 282, cols = u <= 8 ? 1 : u <= 15 ? 2 : 3, per = Math.max(cols > 1 ? Math.ceil(u / cols + .6) : u, 1); return { per, size: Math.min(cols > 1 ? 41 : 52, H / per) }; }
/** 紙條上的字：六個字以內一般大，長的縮小，再長就排兩欄 */
const slipText = (t) => { const u = tallness(t); return u <= 6.5 ? tall(t) : h('span', { style: { fontSize: u <= 8 ? '.82em' : '.78em' } }, tall([...t].length > 16 ? [...t].slice(0, 15).join('') + '…' : t, { per: u <= 8 ? 9 : 8.3 })); };
/** 紙條：你們都有的排前面，再放想找的；不夠六條就重複，真的啟事也是這樣 */
function topics(x) {
  const want = (x.purposes || []).map((k) => ({ label: WANT[k]?.[0] || k, kind: 'want', want: k })), own = x.same?.length ? x.same : x.more || [];
  return [...own.slice(0, want.length ? TABS - Math.min(2, want.length) : TABS), ...want].slice(0, TABS);
}
/** x：{ name, avatar, line, purposes, look, same, more, card }。o.edit：{ tags, line, want, card } 在紙上填；o.tear(第幾條)、o.torn、o.see()；o.found 蓋「找到了」 */
export function notice(x, o = {}) {
  const shape = Math.floor((x.look || 0) / 6) % 3, paper = (x.look || 0) % 6, r = dice(x.id || x.name || ''), both = !!x.same?.length, [first, ...rest] = both ? x.same : x.more || [], E = o.edit;
  /** 自己在填的時候，每一塊都按得到；別人看的時候只是字 */
  const HINT = { tags: '寫下喜歡的作品、角色或主題', line: '寫一句話', want: '選想找什麼樣的人', card: '附一張名片' }, zone = (key, cls, kids, blank) => (E ? h('button.mt-z.' + cls, { key, onclick: E[key], 'aria-label': (kids ? '修改：' : '') + HINT[key] }, kids || h('span.ask', blank || HINT[key])) : kids && h('div.' + cls, { key }, kids));
  const few = rest.slice(0, 4), big = first && (shape ? h('b', { style: { '--f': wideFit(width(first.label), (shape === 1 ? 274 : 236) - (E ? 24 : 0)).toFixed(1), textWrap: 'balance' }, 'data-no-hans': '' }, first.label) : h('b', { style: { '--f': tallFit(tallness(first.label)).size.toFixed(1) }, 'data-no-hans': '' }, tall(first.label, { per: tallFit(tallness(first.label)).per })));
  const also = few.length > 0 && h('p.mt-also', { key: 'also' }, h('span', both ? '還有' : '也喜歡'), h('bdi', { 'data-no-hans': '' }, lines(few)), rest.length > 4 && h('small', '等 ' + rest.length + ' 個'));
  const lead = both ? '你們都喜歡' : '喜歡', hero = zone('tags', 'mt-hero', first && [h('small.mt-lead', shape ? lead : tall(lead)), big], !shape && tall(HINT.tags, { per: 10 }));
  const photo = h('span.mt-photo', { key: 'face' }, okImg(x.avatar) ? h('img', { src: x.avatar }) : h('b', { 'data-no-hans': '' }, face(x.name))), who = h('p.mt-name', { key: 'who' }, name(x.name));
  const line = zone('line', 'mt-line', x.line && h('span', { 'data-no-hans': '' }, x.line));
  const goals = (x.purposes || []).map((k) => WANT[k]?.[0] || k).join('、'), cells = [['想找', E ? zone('want', 'mt-want', goals) : goals],
    both && x.more?.length && ['也喜歡', h('span', { 'data-no-hans': '' }, lines(x.more))], shape === 2 && (E || x.line) && ['留言', line],
    ['附件', E ? zone('card', 'mt-want', x.card ? '名片一張' : null) : x.card && h('button.mt-clip', { onclick: o.see }, icon('paperclip'), '名片一張')]].filter((c) => c && c[1]);
  const rows = cells.length > 0 && h('dl.mt-rows', { key: 'rows' }, cells.map(([k, v]) => [h('dt', { key: k }, k), h('dd', { key: k + '-' }, v)]));
  const body = [
    () => [h('div.mt-top', { key: 'top' }, h('div.mt-side', h('span.mt-seal', { 'aria-hidden': 'true' }, h('b', '徵')), photo, who), hero), also, line, rows],
    () => [h('p.mt-head', { key: 'head', 'aria-hidden': 'true' }, [...'尋同好'].map((c) => h('span', c))), h('div.mt-top', { key: 'top' }, photo, h('div', who, line)), hero, also, rows],
    () => h('div.mt-frame', { key: 'frame' }, h('p.mt-head', { 'aria-hidden': 'true' }, [...'徵同好'].map((c) => h('span', c))), h('div.mt-top', h('div', who), photo), h('div.mt-cell', hero, also), rows)
  ][shape]();
  const list = topics(x), tab = (_, i) => {
    const t = list[i % (list.length || 1)], off = o.torn === i, dup = i >= list.length, kids = [h('i', { 'aria-hidden': 'true' }), h('span', t && h('b', { 'data-no-hans': '' }, slipText(t.label)))], style = { '--t': ((r() - .5) * 1.5).toFixed(2) + 'deg', '--rag': ragged(hash(x.id || x.name) + i, 'bottom', 70, 7) };
    return o.tear && t ? h('button.mt-tab', { key: 'tab' + i, class: off && 'off', style, disabled: !!o.shut, 'aria-hidden': dup || off || undefined, tabindex: dup || off ? -1 : undefined, 'aria-label': '撕下「' + t.label + '」打招呼', ...grab(() => o.tear(i, t)) }, kids) : h('div.mt-tab', { key: 'tab' + i, class: off && 'off', style, 'aria-hidden': 'true' }, kids);
  };
  return h('article.mt-n', { key: o.key || x.id || 'me', class: ['p' + paper, 'mt-l' + shape, o.class], 'aria-label': x.name + '的啟事', data: { id: x.id }, onclick: o.onclick }, h('div.mt-paper', body), h('div.mt-tabs', { 'data-snap': o.tear ? 'off' : undefined }, Array.from({ length: TABS }, tab)), o.found && h('span.mt-found', '找到了'));
}
// 紙條往下拉就撕下來；點一下也可以
let grip = null;
const grab = (run) => ({
  onpointerdown: (e) => { if (!e.button) { e.currentTarget.__pulled = 0; grip = { el: e.currentTarget, id: e.pointerId, y: e.clientY, d: 0 }; } },
  onpointermove: (e) => { const g = grip; if (!g || g.id !== e.pointerId) return; g.d = Math.max(0, e.clientY - g.y); if (g.d < 7 && !g.on) return; if (!g.on) { g.on = true; try { g.el.setPointerCapture(g.id); } catch { /* 合成事件 */ } g.el.classList.add('pull'); } g.el.lastChild.style.transform = `translate3d(0,${(g.d * .55).toFixed(1)}px,0) rotate(${Math.min(7, g.d * .07).toFixed(1)}deg)`; },
  onpointerup: (e) => drop(e, run), onpointercancel: (e) => drop(e), onclick: (e) => { if (Date.now() - (e.currentTarget.__pulled || 0) > 500) run(); }
});
function drop(e, run) { const g = grip; if (!g || g.id !== e.pointerId) return; grip = null; if (!g.on) return; g.el.classList.remove('pull'); g.el.lastChild.style.transform = ''; g.el.__pulled = Date.now(); if (run && g.d > 40) run(); }

/** 啟事都撕走了的牆：一堆用過的訂書針，有幾根底下還卡著紙角 */
function wall(title, text, action, seed = 'wall') {
  const r = dice(seed), tint = ['#F2E8CB', '#F1D9D6', '#DBE7D3', '#D4E1EB', '#F4DCB9'];   // lint-ok 內容美術：剩下的紙角
  const pins = Array.from({ length: 15 }, (_, i) => [14 + (i % 5) * 68 + r(38), 14 + Math.floor(i / 5) * 42 + r(26), r(60) - 30]);
  const pin = ([x, y, a]) => svg('g', { transform: `translate(${x} ${y}) rotate(${a})` }, svg('path', { d: 'M-8 1.6V0H8V1.6', fill: 'none', stroke: '#98A0A8', 'stroke-width': 1.7, 'stroke-linejoin': 'round' }));   // lint-ok 內容美術：訂書針
  // 紙角：上面是剪齊的紙邊，下面是撕的；撕開的地方露出一點白色的紙心
  const scrap = ([x, y, a], w, hh, fill) => {
    const low = Array.from({ length: 12 }, (_, i) => [w - (i / 11) * w * 2, hh * (.42 + .5 * Math.sin((i / 11) * Math.PI) * (.55 + r() * .5)) + r() * 3]), top = `M${-w} ${-hh * .34}L${w} ${-hh * .34}`, line = (d) => low.map(([p, q]) => `L${p.toFixed(1)} ${(q + d).toFixed(1)}`).join('');
    return svg('g', { transform: `translate(${x} ${y}) rotate(${a * .3})` }, svg('path', { d: top + line(2.6) + 'Z', fill: '#FBFAF6' }), svg('path', { d: top + line(0) + 'Z', fill }));   // lint-ok 內容美術
  };
  const held = [[1, 25, 34], [8, 34, 40], [10, 18, 26], [4, 15, 22]].map(([i, w, hh], k) => scrap(pins[i], w, hh, tint[(k + r(5)) % 5]));
  return h('div.mt-wall', { key: 'wall' }, svg('svg', { viewBox: '0 0 318 150', 'data-so': '', 'aria-hidden': 'true' }, held, pins.map(pin)), h('h2', title), text && h('p', text), action);
}
const seeCard = (stage, args, title = '附的名片') => async () => {
  const [card, { cardBox, template }] = await Promise.all([rpc('match_card', args), import('../profile/cards/art.mjs')]); await template(card.template);
  stage.sheet({ title, body: h('div.mt-see', cardBox(card, { w: 320, h: 560, key: 'card', class: 'pc-lift' })) });
};

/* ---------- 寫自己的那一張 ---------- */
const DRAFT = 'draft:match';
/** 在紙上填的那一頁。done(新的資料)：貼出去之後；first：第一次來 */
function writer(stage, v, start, { first, done }) {
  const mine = me() || {}, old = prefs.peek(DRAFT), f = { tags: start?.more || [], purposes: start?.purposes || [], line: start?.line || '', card: start?.picked || null, look: start?.look ?? hash(pid()) % 18, ...(old || {}) };
  const same = () => JSON.stringify([f.tags.map((t) => t.label), f.purposes, f.line, f.card, f.look]), was = start ? JSON.stringify([start.more.map((t) => t.label), start.purposes, start.line, start.picked || null, start.look]) : '';
  let ideas = null, bank = null; rpc('match_ideas').then((r) => { ideas = r; }, () => {}); titles().then((t) => { bank = t; }, () => {});
  const put = (x) => { Object.assign(f, x); prefs.set(DRAFT, { tags: f.tags, purposes: f.purposes, line: f.line, card: f.card, look: f.look }, 1200); v.redraw(); foot(); };
  const has = (label) => f.tags.findIndex((t) => keyOf(t.label) === keyOf(label));
  const flip = (label, kind) => { const i = has(label); if (i >= 0) put({ tags: f.tags.filter((_, n) => n !== i) }); else if (f.tags.length >= MAX) stage.toast('最多 12 個，先拿掉一個再加'); else put({ tags: [...f.tags, { label: label.trim(), ...(kind ? { kind } : {}) }] }); };

  function tags() {
    let q = '';
    const add = () => { const t = q.replace(/\s+/g, ' ').trim(); if (!t) return; const w = lookup(bank, t, 1)[0], exact = w && [w.name, w.via].some((x) => x && keyOf(x) === keyOf(t)); if (has(t) < 0) flip(t, exact ? 'work' : null); q = ''; const el = s.body.querySelector('#mt-q'); if (el) { el.value = ''; el.focus(); } s.redraw(); };
    const near = () => { const k = keyOf(q); if (!k) return []; const own = ideas ? [...ideas.works.map((t) => [t, 'work']), ...ideas.who.map((t) => [t, 'who']), ...ideas.topics.map((t) => [t, 'topic'])].filter(([t]) => keyOf(t).includes(k)) : []; const out = [...own, ...lookup(bank, q, 6).map((w) => [w.name, 'work'])], seen = new Set(); return out.filter(([t]) => { const x = keyOf(t); return !seen.has(x) && seen.add(x); }).slice(0, 6); };
    const pool = (title, a, kind) => a?.length > 0 && h('section.mt-idea', { key: kind }, h('h3', title), chips(a.map((t) => [t, h('bdi', { 'data-no-hans': '' }, t)]), a.filter((t) => has(t) >= 0), (on) => { const now = a.filter((t) => has(t) >= 0), t = on.find((x) => !now.includes(x)) || now.find((x) => !on.includes(x)); if (t) flip(t, kind); s.redraw(); }, { multi: true, label: title }));
    const s = stage.sheet({ title: '喜歡的', full: true, body: () => { const hit = q.trim() ? near() : []; return [
      h('div.mt-add', input({ id: 'mt-q', value: q, max: 40, placeholder: '作品、角色或主題', label: '加一個興趣', oninput: (t) => { q = t; s.redraw(); }, onenter: add }), btn('加入', add, { kind: 'soft', disabled: !q.trim() })),
      hit.length > 0 && h('div.mt-idea', { key: 'near' }, chips(hit.map(([t]) => [t, h('bdi', { 'data-no-hans': '' }, t)]), null, (t) => { flip(t, hit.find((x) => x[0] === t)[1]); q = ''; s.body.querySelector('#mt-q').value = ''; s.redraw(); }, { off: true, label: '找到的名字' })),
      h('div.mt-chosen', { key: 'chosen' }, f.tags.length ? f.tags.map((t, i) => h('button', { key: t.label, 'aria-label': t.label + '，第 ' + (i + 1) + ' 個', onclick: (e) => stage.menu(e.currentTarget, [i > 0 && { icon: 'arrow-up', label: '印在最前面', run: () => { put({ tags: [t, ...f.tags.filter((x) => x !== t)] }); s.redraw(); } }, { icon: 'x', label: '拿掉', run: () => { put({ tags: f.tags.filter((x) => x !== t) }); s.redraw(); } }]) }, h('bdi.so-clip', { 'data-no-hans': '' }, t.label), icon('chevron-down'))) : h('p', '寫 1 到 12 個，排第一個的印得最大')),
      !q.trim() && [pool('坑單裡的', ideas?.works, 'work'), pool('喜歡的角色', ideas?.who, 'who'), pool('常用的標籤', ideas?.topics, 'topic')]
    ]; } });
    return s;
  }
  function want() {
    const s = stage.sheet({ title: '想找', body: () => h('div.so-list.flat', Object.entries(WANT).map(([k, [label]]) => row({ key: k, title: label, checked: f.purposes.includes(k), onclick: () => { if (f.purposes.includes(k)) put({ purposes: f.purposes.filter((x) => x !== k) }); else if (f.purposes.length >= 4) stage.toast('最多四種'); else put({ purposes: Object.keys(WANT).filter((x) => x === k || f.purposes.includes(x)) }); s.redraw(); } }))), foot: () => btn('選好了', () => s.close(), { kind: 'main', block: true }) });
  }
  const line = async () => { const t = await stage.ask({ title: '一句話', value: f.line, max: 60, multi: true, placeholder: '例如：週末補番，不趕進度', hint: '不要放連結和聯絡方式，成為好友之後再給', ok: '寫上去' }); if (t != null) put({ line: t.replace(/\s+/g, ' ') }); };
  const card = stage.run(async () => {
    const [{ cards }, { cardBox }] = await Promise.all([rpc('cards'), import('../profile/cards/art.mjs')]), all = cards.filter((c) => c.who !== 'me' && !c.hidden);
    const pick = (id) => { put({ card: id }); s.close(); };
    const s = stage.sheet({ title: '附一張名片', body: () => (all.length ? h('div.mt-cards', { role: 'radiogroup' }, h('button', { key: 'none', role: 'radio', 'aria-checked': !f.card, onclick: () => pick(null) }, h('span.none', icon('ban')), h('span', '不附')), all.map((c) => h('button', { key: c.id, role: 'radio', 'aria-checked': f.card === c.id, onclick: () => pick(c.id) }, h('span', cardBox(c, { w: 118, h: 158, mini: true, key: 'c' + c.id, class: 'pc-lift' })), h('span.so-clip', { 'data-no-hans': '' }, c.title || '未命名'))))
      : empty({ small: true, title: cards.length ? '名片都設成只有自己' : '還沒有名片', text: cards.length ? '改成好友看得到，就能附上去。' : '做一張自我介紹，附在啟事後面。', action: { label: cards.length ? '去看名片' : '去做一張', onclick: () => { s.close(); go(stage, 'cards'); } } })) });
  });
  const preview = () => (f.card ? seeCard(stage, { p_card: f.card }, '對方看到的名片')() : null);
  const post = stage.run(async () => {
    const r = await rpc('match_join', { p_tags: f.tags, p_purposes: f.purposes, p_line: f.line, p_card: f.card, p_look: f.look }); if (!v.alive) return;
    prefs.set(DRAFT, null); done(r);
  });
  const foot = () => { const ready = f.tags.length > 0, changed = !start || same() !== was; v.foot(changed || first ? btn(first ? '貼出去' : '重新貼出去', post, { kind: 'main', disabled: !ready }) : h('p.mt-say', { key: 'say' }, '貼出去了，' + time.day(start.since) + '貼的')); };
  const pick = (label, a, value, set, draw) => a.map((n, i) => h('button', { key: label + i, role: 'radio', 'aria-checked': value === i, 'aria-label': n + label, onclick: () => put({ look: set(i) }) }, draw(i)));
  const LINES = ['M4 4h8v8H4zM15 4v25M19 4v25M4 16h8M4 20h6M4 33h16', 'M3 4h18v7H3zM3 15h8v10H3zM14 16h7M14 20h7M14 24h4M3 29h18M3 33h12', 'M2.5 3.5h19v29h-19zM2.5 9.5h19M16 9.5v8M2.5 17.5h19M6 22h12M6 27h12'];
  const draw = () => {
    const x = { id: 'mine', name: mine.nickname || '我', avatar: mine.avatar, line: f.line, purposes: f.purposes, look: f.look, same: [], more: f.tags, card: !!f.card };
    return h('div', { key: 'writer' }, h('div.mt-desk', notice(x, { key: 'mine', edit: { tags, want, line, card } })),
      h('div.mt-pick', { key: 'shape', role: 'radiogroup', 'aria-label': '排法' }, pick('排法', SHAPES, Math.floor(f.look / 6), (i) => i * 6 + (f.look % 6), (i) => [svg('svg', { viewBox: '0 0 24 36', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.4, 'data-so': '', 'aria-hidden': 'true' }, svg('path', { d: LINES[i] })), h('span', SHAPES[i])])),
      h('div.mt-pick.ink', { key: 'paper', role: 'radiogroup', 'aria-label': '紙的顏色' }, pick('的紙', PAPERS, f.look % 6, (i) => Math.floor(f.look / 6) * 6 + i, (i) => h('i.mt-swatch', { class: 'p' + i }))),
      f.card && h('p.mt-sent', { key: 'see' }, btn('看對方看到的名片', stage.run(preview), { kind: 'text' })),
      h('ul.mt-terms', h('li', icon('eye'), first ? '成為好友之前，對方只看得到這一張' : '陌生人看得到的就是這一張'), first && h('li', icon('calendar'), '一天最多拿到八張，不看位置和年齡'), first && h('li', icon('scissors'), '隨時可以撕下來，馬上就沒有人看得到')));
  };
  return { draw, foot };
}

/* ---------- 打招呼 ---------- */
const words = new Map();   // 寫到一半關掉：這次打開 App 期間還在
/** 面板最上面就是剛剛撕下來的那一條。回傳伺服器的結果，沒有送就是 null */
async function greet(stage, x, t, i, left) {
  const them = name(x.name), key = x.id; let text = words.get(key) || '', answer = '', ask = null;
  const lead = t.kind === 'want' ? WANT[t.want][1] : OPEN[t.kind](t.label);
  const fill = (s_) => { text = s_; words.set(key, s_); const el = s.body.querySelector('#mt-hi'); if (el) { el.value = s_; el.focus(); } s.redraw(); foot(); };
  const s = stage.sheet({ title: ['跟', them, '打招呼'], body: () => [
    h('div.mt-slip', { class: 'p' + ((x.look || 0) % 6), style: { '--rag': ragged(hash(x.id) + i, 'left', '9px', 11) }, 'data-no-hans': '' }, t.label),
    h('div', { key: 'say' }, field('一句話', input({ id: 'mt-hi', value: text, max: 60, placeholder: '對方會先看到這一句', label: '一句話', enter: 'send', oninput: (v) => { text = v; words.set(key, v); foot(); }, onenter: () => text.trim() && send() }))),
    ask && h('div', { key: 'ask', style: { marginTop: '18px' } }, field([them, '的問題：', ask.q], input({ id: 'mt-ans', value: answer, max: 60, placeholder: '答對才送得出去', label: '回答', oninput: (v) => { answer = v; foot(); } }), { error: ask.wrong ? '不是這個答案，再想想' : '' })),
    !ask && !text.trim() && h('div.mt-open', { key: 'open', role: 'group', 'aria-label': '可以這樣開頭' }, lead.map((l) => h('button', { key: l, onclick: () => fill(l) }, l)))
  ] });
  const send = stage.run(async () => {
    const r = await rpc('match_act', { p_id: x.id, p_action: 'hello', p_note: text.trim(), p_answer: answer.trim() });
    if (r.state === 'ask' || r.state === 'wrong') { ask = { q: r.question, wrong: r.state === 'wrong' }; s.redraw(); foot(); return; }
    words.delete(key); s.close(r);
  });
  const foot = () => s.foot(left <= 2 && h('p.mt-say.fit', { key: 'left' }, '今天還有 ' + left + ' 次'), btn('送出', send, { kind: 'main', disabled: !text.trim() || (!!ask && !answer.trim()) }));
  foot(); return (await s.done) || null;
}

/* ---------- 主畫面 ---------- */
const tore = new Map();   // 撕了哪一條，只記在這裡
export async function openMatch(stage) {
  await css(import.meta.url, './match.css');
  return stage.push((v) => {
    v.el.classList.add('mt-view'); v.title('同好匹配');
    const mem = cache('match', 900000); let d = mem.get(), err = null, order = null, at = 0, form = null, strip = null, torn = null, come = null;
    const take = (r) => { d = r; mem.set(r); err = null; if (r.joined) form = null; };
    /** 順序固定：新的在前面，等回覆的在後面；看到一半重新整理不會跳 */
    const hand = () => { const rank = { new: 0, asked: 0, friend: 1, hello: 2 }, ids = d.hand.map((x) => x.id); order ||= [...d.hand].sort((a, b) => rank[a.state] - rank[b.state]).map((x) => x.id); order = [...order.filter((id) => ids.includes(id)), ...ids.filter((id) => !order.includes(id))]; return order.map((id) => d.hand.find((x) => x.id === id)); };
    const load = async () => { try { const r = await rpc('match'); if (!v.alive) return; take(r); } catch (e) { if (!v.alive) return; err = e; if (d) stage.fail(e); } head(); v.redraw(); };
    const now = () => hand()[at];
    const slide = (i, smooth = true) => { const el = strip?.children[i]; if (el) strip.scrollTo({ left: el.offsetLeft - (strip.clientWidth - el.offsetWidth) / 2, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant' }); };
    const seen = () => { if (!strip) return; const mid = strip.scrollLeft + strip.clientWidth / 2; let best = 0, far = 1e9; [...strip.children].forEach((el, i) => { const k = Math.abs(el.offsetLeft + el.offsetWidth / 2 - mid); if (k < far) { far = k; best = i; } }); if (best !== at) { at = best; head(); } };

    /** 從手上拿掉：紙往下掉，可以復原 */
    const away = async (x, action, text) => {
      const i = order.indexOf(x.id), el = strip.children[i]; el?.classList.add('drop');
      try { await rpc('match_act', { p_id: x.id, p_action: action }); } catch (e) { el?.classList.remove('drop'); throw e; }
      if (!v.alive) return; gone(x); stage.toast(text, { action: { label: '復原', run: () => rpc('match_act', { p_id: x.id, p_action: 'back' }).then(() => { if (!v.alive) return; d.hand.push(x); order.splice(i, 0, x.id); mem.set(d); v.redraw.now(); at = i; head(); slide(i); }, (e) => stage.fail(e)) } });
    };
    const gone = (x) => { const i = order.indexOf(x.id); d.hand = d.hand.filter((y) => y.id !== x.id); mem.set(d); come = order[i + 1] || null; v.redraw.now(); at = Math.min(at, order.length); head(); setTimeout(() => { come = null; }, 320); };
    const tear = async (x, i, t) => {
      if (order.indexOf(x.id) !== at) { slide(order.indexOf(x.id)); return; }   // 旁邊露出來的那張：先翻過去
      if (d.hellos < 1) { stage.toast('今天打過五次招呼了，明天再繼續'); return; }
      torn = { id: x.id, i }; v.redraw.now(); const r = await greet(stage, x, t, i, d.hellos); if (!v.alive) return; torn = null;
      if (!r) { v.redraw(); return; }
      if (r.state === 'gone') { gone(x); stage.toast('這張啟事剛剛撕下來了'); return; }
      if (r.state === 'full') { v.redraw(); stage.toast(x.name + '今天收到很多招呼了，明天再試'); return; }
      tore.set(x.id, i); x.state = r.state === 'friend' ? 'friend' : 'hello'; if (r.room) x.room = r.room; d.hellos = Math.max(0, d.hellos - 1); mem.set(d); v.redraw(); head();
      if (r.state === 'friend') { stage.toast('你們是好友了'); load(); }
    };
    const more = (e) => { const x = d?.joined && now(); stage.menu(e.currentTarget, [d?.joined && { icon: 'notebook-text', label: '我的啟事', run: () => openMine() }, { icon: 'users', label: '和好友的重合', run: () => openPals(stage) },
      ...(x && x.state !== 'friend' ? ['-', { icon: 'eye-off', label: '不再看到這個人', run: () => away(x, 'never', '不會再看到了').catch((err_) => stage.fail(err_)) }, { icon: 'flag', label: '檢舉這張啟事', bad: true, run: async () => { const s = await go(stage, 'report', { kind: 'match', ref: x.id, name: x.name }), r = await s?.done; if (!v.alive) return; if (r?.sent) gone(x); else load(); } }] : [])]); };   // 送出之後用 ✕ 關掉的，重讀一次就會拿掉
    const openMine = () => stage.push((w) => {
      w.el.classList.add('mt-view'); w.title('我的啟事');
      const p = writer(stage, w, d.me, { first: false, done: (r) => { take(r); order = null; at = 0; w.close(); v.redraw(); head(); stage.toast('換上新的了'); } });
      w.right(iconBtn('trash', '撕下我的啟事', stage.run(async () => {
        if (!(await stage.confirm({ title: '撕下我的啟事？', text: '馬上從每個人手上消失，手上的啟事也會收走。寫過的內容留在這台裝置，之後想貼再貼。', ok: '撕下來' }))) return;
        const keep = { tags: d.me.more, purposes: d.me.purposes, line: d.me.line, card: d.me.picked || null, look: d.me.look };
        await rpc('match_leave'); prefs.set(DRAFT, keep); mem.drop(); order = null; at = 0; d = null; w.close(); await load(); stage.toast('撕下來了');
      })));
      w.draw(p.draw); p.foot();
    });

    function head() {
      const list = d?.joined && !d.held ? hand() : [], x = list[at], fresh_ = list.length;
      v.title('同好匹配', { sub: fresh_ ? (x ? '第 ' + (at + 1) + ' 張，共 ' + fresh_ + ' 張' : '看完了') : d && !d.joined && !d.minor && !d.held ? '貼一張，才看得到別人的' : '' }); v.right(d && !d.minor && iconBtn('more', '更多', more));
      if (!d || d.minor || d.held || !d.joined) { if (d && !d.minor && !d.held) form?.foot(); else v.foot(); return; }
      if (!x) v.foot();
      else if (x.state === 'friend') v.foot(btn('傳訊息', stage.run(async () => chat(x.room)), { key: 'chat', kind: 'main', icon: 'message', disabled: !x.room }));
      else if (x.state === 'hello') v.foot(h('p.mt-say', { key: 'wait' }, h('span', '打過招呼了，等', name(x.name), '回覆')));
      else if (x.state === 'asked') v.foot(btn('跳過', stage.run(() => away(x, 'skip', '跳過了')), { key: 'skip', class: 'fit' }), btn('對方先打招呼了，去回覆', stage.run(async () => { await go(stage, 'requests'); }), { key: 'reply', kind: 'main' }));
      else v.foot(btn('跳過', stage.run(() => away(x, 'skip', '跳過了')), { key: 'skip', class: 'fit' }), btn('打招呼', stage.run(() => tear(x, 0, topics(x)[0])), { key: 'hello', kind: 'main' }));
    }
    const when = (t) => { const g = time.dayGap(t); return (g === 0 ? '今天 ' : g === 1 ? '明天 ' : time.date(t) + ' ') + time.clock(t) + ' 之後會有新的'; };
    const last = (n) => (n ? wall('就這些了', d.next ? when(d.next) : '有人寫了一樣的興趣，就會多一張。', btn('改我的啟事', openMine, { icon: 'pencil' }), 'end') : wall('還沒有遇到', d.next ? '今天的看完了，' + when(d.next) + '。' : '有人寫了一樣的興趣，這裡就會多一張。多寫幾個，比較容易遇到。', btn('改我的啟事', openMine, { icon: 'pencil' }), 'none'));

    v.draw(() => {
      if (!d) return err ? broken(err, () => { err = null; v.redraw(); load(); }) : waiting();
      if (d.minor) return h('div.mt-solo', wall('保護中的帳號先不開放', '這裡會遇到不認識的人，所以要解除保護之後才能用。這兩個現在就能用。', null, 'minor'), h('div.so-list', { style: { marginTop: '22px' } }, row({ key: 'pals', icon: 'users', tone: 't4', title: '和好友的重合', onclick: () => openPals(stage) }), row({ key: 'arcade', icon: 'gamepad', tone: 't6', title: '小遊戲', onclick: () => go(stage, 'arcade') })));
      if (d.held) { const over = new Date(d.held) < Date.now(); return h('div.mt-solo', wall('你的啟事先收起來了', '有好幾個人檢舉。' + (over ? '現在可以改好再貼出去。' : time.date(d.held) + ' 之後可以改好再貼出去。'), over && btn('改我的啟事', openMine, { kind: 'main' }), 'held')); }
      if (!d.joined) { form ||= writer(stage, v, null, { first: true, done: (r) => { take(r); order = null; at = 0; v.redraw(); head(); v.body.scrollTop = 0; } }); return form.draw(); }
      const list = hand();
      return [d.open === false && h('div.mt-warn', { key: 'shut', role: 'note' }, h('span', '你沒有開放好友申請，別人看不到你的啟事'), btn('去打開', () => go(stage, 'privacy'), { kind: 'text', small: true })),
        h('div.mt-row', { key: 'row', ref: (el) => { strip = el; }, onscroll: seen, tabindex: '-1' }, list.map((x, i) => notice(x, { class: x.id === come && 'come', torn: torn?.id === x.id ? torn.i : x.state === 'hello' || x.state === 'friend' ? tore.get(x.id) ?? 0 : null, shut: x.state !== 'new', found: x.state === 'friend',
          tear: (n, t) => tear(x, n, t), see: stage.run(async () => { if (i !== at) { slide(i); return; } await seeCard(stage, { p_id: x.id })(); }), onclick: (e) => { if (i !== at && !e.target.closest('button')) slide(i); } })), last(list.length))];
    });
    v.el.addEventListener('keydown', (e) => { if (!/^Arrow(Left|Right)$/.test(e.key) || /^(INPUT|TEXTAREA)$/.test(e.target.tagName) || !d?.joined || stage.layers.length) return; e.preventDefault(); slide(Math.max(0, Math.min(strip.children.length - 1, at + (e.key === 'ArrowRight' ? 1 : -1)))); });
    head(); load(); const live = watch(['list'], load, { live: 120000, poll: 40000 }); v.on(live.stop); v.onShow(() => { head(); live.now(); });
  });
}

/* ---------- 和好友的重合 ---------- */
/** 目錄：一樣的有幾部、是誰。只算兩邊都給對方看的 */
export async function openPals(stage) {
  await css(import.meta.url, './match.css');
  return stage.push((v) => {
    v.title('和好友的重合'); const mem = cache('match.pals', 400000); let d = mem.get(), err = null;
    const load = async () => { err = null; try { d = mem.set(await rpc('match_friends')); } catch (e) { err = e; if (d) stage.fail(e); } if (v.alive) v.redraw(); };
    v.draw(() => {
      if (!d) return err ? broken(err, () => { err = null; v.redraw(); load(); }) : waiting();
      if (!d.mine) return empty({ icon: 'library', title: '坑單還是空的', text: '先放幾部在看的，才比得出和誰重合。', action: { label: '去坑單', onclick: () => go(stage, 'library') } });
      if (!d.pals) return empty({ icon: 'users', title: '還沒有好友', action: { label: '加好友', onclick: () => go(stage, 'add') } });
      const some = d.people.filter((p) => p.n), none = d.people.filter((p) => !p.n);
      return [some.length ? h('div.mt-index', some.map((p) => h('button.mt-pal', { key: p.id, onclick: () => openWith(stage, p) }, h('i', String(p.n), h('small', '部')), h('span', h('b', name(nameOf(p))), h('small', { 'data-no-hans': '' }, p.titles.join('、') + (p.n > p.titles.length ? '…' : ''))))))
        : empty({ icon: 'users', title: '還沒有重合的', text: d.people.length ? '再多記幾部，或看看好友的坑單。' : '好友還沒有把坑單開放給你看。' }),
      some.length > 0 && none.length > 0 && h('p.mt-rest', { key: 'none' }, '還沒有重合的：', none.slice(0, 40).map((p) => h('button', { key: p.id, onclick: () => go(stage, 'friend', { id: p.id }) }, name(nameOf(p)))))];
    });
    load();
  });
}
const score = (w) => (w.rating > 0 ? h('i', { 'aria-label': stars(w.rating) + ' 顆星' }, stars(w.rating), icon('star', 'fill')) : statusText(w));
export async function openWith(stage, p) {
  await Promise.all([css(import.meta.url, './match.css'), css(import.meta.url, './library.css')]); let cover = null; try { ({ cover } = await import('./lib/cover.mjs')); } catch { /* 封面還沒載到：只有字也看得懂 */ }
  return stage.push((v) => {
    const mem = cache('match.with.' + p.id, 200000); let d = mem.get(), err = null; const them = nameOf(p); v.title(name(them)); v.right(iconBtn('user', '好友資料', () => go(stage, 'friend', { id: p.id })));
    const load = async () => { err = null; try { d = mem.set(await rpc('match_with', { p_friend: p.id })); } catch (e) { err = e; if (d) stage.fail(e); } if (v.alive) v.redraw(); };
    v.draw(() => {
      if (!d) return err ? broken(err, () => { err = null; v.redraw(); load(); }) : waiting();
      const both = d.both || 0, kid = (x, o) => ({ ...x, title: o.title, kind: o.kind });
      const top = h('div.mt-pair', { key: 'pair' }, h('div', avatar(me(), 60), h('bdi', '我')), h('p', h('b', String(both)), h('small', '部一樣的')), h('div', avatar({ ...d.person, ...p }, 60), name(them)));
      if (!d.ok || !both) return [top, empty({ small: true, title: d.ok ? '還沒有一樣的' : '有一邊的坑單沒有開放', text: d.ok ? '你記了 ' + d.mine + ' 部，' + them + '記了 ' + d.theirs + ' 部。' : '兩邊都給對方看，才比得出來。', action: { label: '去坑單', kind: 'ghost', onclick: () => go(stage, 'library') } })];
      const now = d.works.filter((w) => w.mine.state === 'doing' && w.theirs.state === 'doing'), rest = d.works.filter((w) => !now.includes(w)), far = rest.filter((w) => w.mine.rating > 0 && w.theirs.rating > 0).sort((a, b) => Math.abs(b.mine.rating - b.theirs.rating) - Math.abs(a.mine.rating - a.theirs.rating))[0], gap = far ? Math.abs(far.mine.rating - far.theirs.rating) : 0;
      const big = Math.max(1, ...(d.tags || []).map((t) => t.mine + t.theirs));
      return [top,
        gap >= 3 ? h('p.mt-says', { key: 'far' }, '看法差最多的是', h('bdi', { 'data-no-hans': '' }, '〈' + far.title + '〉'), '：你給 ' + stars(far.mine.rating) + ' 顆，', name(them), '給 ' + stars(far.theirs.rating) + ' 顆') : d.done > 1 && h('p.mt-says', { key: 'done' }, '有 ' + d.done + ' 部兩個人都看到最後'),
        now.length > 0 && [h('h2.mt-h', { key: 'nh' }, '正在一起追'), h('div.mt-now', { key: 'now' }, now.map((w) => h('button', { key: w.key, onclick: () => go(stage, 'work', { id: w.mine.id }) }, cover && cover(kid(w.mine, w), { size: 128 }), h('b', { 'data-no-hans': '' }, w.title), h('small', '你' + statusText(kid(w.mine, w)), h('br'), name(them), statusText(kid(w.theirs, w))))))],
        rest.length > 0 && [h('h2.mt-h', { key: 'rh' }, now.length ? '還有這些' : '都在坑單裡'), h('div.mt-table', { key: 'table' }, rest.map((w) => h('div', { key: w.key }, h('span', { 'aria-label': '我' }, score(kid(w.mine, w))), h('b', { 'data-no-hans': '' }, w.title), h('span', score(kid(w.theirs, w))))))],
        d.tags?.length > 0 && [h('h2.mt-h', { key: 'th' }, '都常寫的標籤'), h('p.mt-words', { key: 'tags', 'data-no-hans': '' }, d.tags.map((t) => h('span', { key: t.t, class: t.mine + t.theirs < big * .5 && 'dim', style: { '--f': (15 + 15 * Math.sqrt((t.mine + t.theirs) / big)).toFixed(1) + 'px' } }, t.t)))],
        d.who?.length > 0 && [h('h2.mt-h', { key: 'wh' }, '都喜歡的角色'), h('p.mt-words', { key: 'who', 'data-no-hans': '' }, d.who.map((t) => h('span', { key: t, style: { '--f': '19px' } }, t)))],
        d.makers?.length > 0 && [h('h2.mt-h', { key: 'mh' }, '都看過他們的作品'), h('p.mt-words', { key: 'makers', 'data-no-hans': '' }, d.makers.map((t) => h('span', { key: t, style: { '--f': '17px' } }, t)))]];
    });
    load();
  });
}
