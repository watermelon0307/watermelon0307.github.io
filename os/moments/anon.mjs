// 匿名箱。畫面就是一個信箱的正面：上面是名牌和投信口，我的箱子底下是信，別人的箱子從投信口伸出一張紙。
//
//   go(stage, 'anon')                    我的箱子
//   go(stage, 'anon', { user | code })   投給別人；自己的連結打開是別人看到的樣子
//   go(stage, 'anon', { to: 'sent' })    我投出去的
//
// 寄件人只有伺服器知道：這裡拿到的每一份資料都沒有是誰，也沒有幾點幾分。信在整點和半點一起送到，
// 所以畫面只在「下次收信」的時候再看一次，平常不去問伺服器。
import { h, svg, icon, btn, iconBtn, avatar, area, row, list, segmented, switchRow, empty, waiting, broken, paint, css, qr, copy, name, nameOf, time } from '../social/kit.mjs';
import { rpc, uuid, uid, me, pid, cache, prefs } from '../social/net.mjs';
import { faces, save } from '../social/media.mjs';
import { contacts, shareCard } from '../social/share.mjs';
import { stamp, style as peopleStyle } from '../social/people.mjs';
import { snap } from '../social/snap.mjs';
import { go } from '../social/go.mjs';

export const PROMPT = '有話想跟我說嗎';
const WHO = { friends: ['好友', '通訊錄裡的人'], link: ['有連結的人', '好友，還有拿到連結或掃過 QR 碼的人'], all: ['所有人', '找得到你主頁的人都可以'] };
const MAX_ASK = 300, MAX_ANSWER = 1000, still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');
const count = (t) => [...String(t)].length, dayOf = (key) => time.fromKey(key);

// ---------- 我的箱子：清單和單獨一封看的是同一份，在哪邊改都一起變 ----------
const S = { who: '', info: null, tabs: {} }, ears = new Set();
const mine = () => { if (S.who !== uid()) Object.assign(S, { who: uid(), info: cache('anon').get(), tabs: {} }); return S; };
const tell = () => { for (const f of [...ears]) f(); };
const learn = (info) => { mine().info = info; cache('anon').set(info); tell(); };
const look = async () => { const who = uid(), r = await rpc('anon'); if (who === uid()) learn(r); };
/** 讀一疊信。伺服器給過一次就算看過，所以「新的」要在這裡留著，不然重讀一次就不見了 */
async function pull(tab, more) {
  const who = uid(), old = mine().tabs[tab], r = await rpc('anon_letters', { p_tab: tab, p_after: more ? old.items.at(-1).id : null }); if (who !== uid()) return;
  const had = new Map((old?.items || []).map((x) => [x.id, x])), got = r.items.map((x) => (had.get(x.id)?.fresh ? { ...x, fresh: true } : x));
  S.tabs[tab] = { items: more ? [...old.items, ...got.filter((x) => !had.has(x.id))] : got, more: r.more }; tell();
}
const pile = (x) => (x.answer ? 'done' : x.aside ? 'aside' : 'wait');
/** 這封變了：換到該在的那一疊（gone＝哪一疊都不在了） */
function put(x, gone = false) {
  for (const k in mine().tabs) {
    const t = S.tabs[k], i = t.items.findIndex((y) => y.id === x.id), here = !gone && k === pile(x);
    if (here && i >= 0) t.items[i] = { ...x, fresh: t.items[i].fresh }; else if (here) { t.items.unshift(x); if (k === 'wait') t.items.sort((a, b) => (a.day === b.day ? (a.id < b.id ? -1 : 1) : a.day < b.day ? 1 : -1)); } else if (i >= 0) t.items.splice(i, 1);
  }
  tell();
}
/** 先照按下去的樣子改，伺服器不答應就放回去。back＝復原要做的那幾步 */
async function act(stage, x, what, next, said, back) {
  put({ ...x, ...next }, !next);
  try { const r = await rpc('anon_act', { p_id: x.id, p_do: what }); if (next) put(r); } catch (e) { put(x); stage.fail(e); return false; }
  look().catch(() => {});
  if (said) stage.toast(said, back && { action: { label: '復原', run: async () => { try { let r; for (const b of back) r = await rpc('anon_act', { p_id: x.id, p_do: b }); put(r.day ? r : x); look().catch(() => {}); } catch (e) { stage.fail(e); } } } });
  return true;
}
// 動態發出去了、記回信上的時候斷線：下次打開再補記
const debts = () => cache('anon-owe');
async function settle() {
  for (const d of debts().get() || []) {
    try { put(await rpc('anon_answer', d)); } catch (e) { if (e.code === 'NET') return; }
    debts().set((debts().get() || []).filter((x) => x.p_moment !== d.p_moment));
  }
}

// ---------- 信箱的樣子 ----------
const envelope = () => svg('svg', { viewBox: '0 0 156 56', 'data-so': '' }, svg('path.p', { d: 'M0 0h156v52a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4z' }), svg('path.l', { d: 'M1 55 70 6h16l69 49' }));
/** 封著的信封：蓋了一塊蠟 */
const sealed = () => svg('svg.an-seal', { viewBox: '0 0 128 88', 'data-so': '', 'aria-hidden': 'true' }, svg('path.p', { d: 'M4 1h120a3 3 0 0 1 3 3v80a3 3 0 0 1-3 3H4a3 3 0 0 1-3-3V4a3 3 0 0 1 3-3z' }), svg('path.l', { d: 'M2 86 54 44M126 86 74 44' }), svg('path.f', { d: 'M1.6 3.4 57 49.6a11 11 0 0 0 14 0l55.4-46.2A3 3 0 0 0 124 1H4a3 3 0 0 0-2.4 2.4z' }),
  svg('path.w', { d: 'M63 37.6c4.2-.9 5.8 1.9 9 3.6s7.2 2.6 7.3 7-2.9 5.2-3.7 8.9-2.7 7-7.3 6.7-6.1-1-10-1.4-6.6-3.4-6.7-7.6-2.8-4.9-1.4-9 4.9-3.3 7.1-5.1 2.8-2.5 5.7-3.1z' }), svg('path.m', { d: 'M56.5 48h16M59 52.5h11' }));
/** 正面。text 名牌上的字、sub 小字、at＋when 右邊的時間、shut 蓋起來 */
const front = (o) => h('div.an-front', { key: 'front', class: o.shut && 'shut' },
  h(o.onclick ? 'button.an-plate' : 'div.an-plate', { onclick: o.onclick, 'aria-label': o.label }, h('span.x', h('b', { class: count(o.text) > 26 && 'long', 'data-no-hans': o.own ? '' : undefined }, o.text), o.sub && h('small', o.sub)), o.at && h('span.when', h('b', time.clock(o.at)), h('small', o.when))),
  h('div.an-slot', { 'aria-hidden': 'true' }));
const peek = (n) => h('div.an-mouth.an-peek', { key: 'peek', 'aria-hidden': 'true' }, Array.from({ length: Math.min(3, n) }, envelope));
/** 日期掛在左邊，像本子的頁邊；同一天只寫一次 */
const margin = (key) => { const t = dayOf(key), g = time.dayGap(t); return h('span.an-day', h('b', { 'aria-hidden': 'true' }, String(new Date(t).getDate())), h('small', h('span.so-sr', time.date(t)), h('span', { 'aria-hidden': 'true' }, g >= 0 ? '今天' : g === -1 ? '昨天' : new Date(t).getMonth() + 1 + ' 月'))); };
/** 一問一答。foot 放底下那一行 */
const pair = (x, o = {}) => h('article.an-qa', { key: x.id, class: o.class }, o.top, h('p.q', { 'data-no-hans': '' }, h('i', { 'aria-hidden': 'true' }, '問'), x.ask ?? x.text), x.answer && h('p.a', { 'data-no-hans': '' }, h('i', { 'aria-hidden': 'true' }, '答'), x.answer), o.foot);

// ---------- 匿名到什麼程度 ----------
const FACTS = [
  ['收信的人看不到是誰', '看得到信和哪一天，看不到名字、頭像和幾點。'],
  ['整點和半點一起送到', '沒辦法用「誰剛剛在線上」來猜。送到之前可以拿回來。'],
  ['認識的人少就容易猜到', '只開給好友、好友又不多的時候，語氣和你們聊過的事會說出是你。連結只傳給你一個人，對方也會知道。'],
  ['伺服器留著寄件人', '信被檢舉的時候管理員才會查看，也不會告訴收信的人。你把信從清單收掉一個月後就清掉。'],
  ['可以不收某個人的信', '收信的人選一封，之後那個人的信都不會到，但不會知道他是誰。投信的人也不會知道。']
];
const facts = (stage) => stage.sheet({ title: '匿名到什麼程度', body: h('ul.an-facts', FACTS.map(([b, t]) => h('li', h('b', b), h('span', t)))) });

export async function openAnon(stage, o = {}) {
  await Promise.all([css(import.meta.url, './anon.css'), peopleStyle()]); const p = o || {};
  return p.to === 'sent' ? openSent(stage) : p.code || (p.user && p.user !== pid()) ? openBox(stage, p) : openMine(stage);
}

// ---------- 我的箱子 ----------
function openMine(stage) {
  return stage.push((v) => {
    let tab = 'wait', miss = null, who = 'friends', pals = [], tick = 0; mine();
    v.el.classList.add('an-skin'); v.title('匿名箱');
    const live = () => S.info?.box, had = () => { const n = S.info.n; return n.wait + n.done + n.aside > 0; };
    const load = async () => {
      try { await look(); miss = null; if (live().open || had()) await pull(tab); arm(); if (S.info.pals.length) contacts((c) => { pals = S.info.pals.map((id) => c.friends.find((f) => f.id === id)).filter(Boolean); if (v.alive) v.redraw(); }).catch(() => {}); } catch (e) { miss = e; if (S.info && v.alive) stage.fail(e); }
      if (v.alive) v.redraw();
    };
    // 下一次收信的時候再看一次。畫面沒在前面就等回來再看
    const arm = () => { clearTimeout(tick); const ms = Date.parse(S.info.next) - Date.now(); if (v.alive && ms > 0 && ms < 36e5) tick = setTimeout(() => (document.hidden ? 0 : load()), ms + 3000); };
    const seen = () => { if (!document.hidden && S.info && Date.now() > Date.parse(S.info.next)) load(); };
    const ear = () => v.redraw(); document.addEventListener('visibilitychange', seen); ears.add(ear);
    v.on(() => { document.removeEventListener('visibilitychange', seen); ears.delete(ear); clearTimeout(tick); S.tabs = {}; }).onShow(() => look().catch(() => {}));
    const set = async (patch) => { learn(await rpc('anon_set', { p_patch: patch })); arm(); };
    const words = stage.run(async () => { const t = await stage.ask({ title: '名牌上的字', value: live().prompt, placeholder: PROMPT, max: 60, multi: true, ok: '換上去' }); if (t != null) await set({ prompt: t.replace(/\s+/g, ' ') }); });
    const turnOn = stage.run(async () => { await set({ open: true, who }); await pull(tab); stage.toast('打開了'); });
    const flip = (k) => { tab = k; v.redraw(); if (!S.tabs[k]) pull(k).catch((e) => stage.fail(e)); };
    const share = () => openShare(stage, set), menu = (e) => { const b = live(), n = S.info.n; stage.menu(e.currentTarget, [
      b.open && { icon: 'eye', label: '別人看到的樣子', run: () => openBox(stage, { user: pid() }) }, { icon: 'send', label: '我投出去的', run: () => openSent(stage) },
      n.blocks > 0 && { icon: 'user-x', label: '不收的名單', run: () => openBlocks(stage) }, { icon: 'circle-help', label: '匿名到什麼程度', run: () => facts(stage) }, b.code && '-', b.code && { icon: 'settings', label: '設定', run: () => openSet(stage, set) }]); };

    const letters = () => {
      const n = S.info.n, t = S.tabs[tab], names = { wait: '還沒回', done: '回過', aside: '放一邊' };
      const tabs = n.done + n.aside > 0 || tab !== 'wait' ? h('div.an-in.an-seg', { key: 'tabs' }, segmented(Object.entries(names).map(([k, l]) => [k, n[k] ? l + ' ' + n[k] : l]), tab, flip, { label: '哪一疊信' })) : null;
      const none = { wait: live().open ? ['信箱是空的', n.done ? '都回完了。' : '先讓別人知道這裡可以投信。'] : ['沒有還沒回的信', ''], done: ['還沒有回過的信', ''], aside: ['沒有放一邊的信', ''] }[tab];
      return [tabs, h('div.an-in', { key: 'list' }, !t ? waiting('拿信中…') : !t.items.length ? h('div.an-none', { key: 'none' }, h('h2', none[0]), none[1] && h('p', none[1]), tab === 'wait' && live().open && btn('給別人看', share, { kind: n.done ? '' : 'main', icon: 'share' }))
        : h('div.an-list', { class: ['an-cols', tab === 'done' && 'qa'] }, t.items.map((x, i) => (tab === 'done' ? answered(stage, x) : slip(stage, x, x.day !== t.items[i - 1]?.day)))), t?.more && h('div.an-more', { key: 'more', class: tab !== 'done' && 'l' }, btn('更早的', stage.run(() => pull(tab, true)), { kind: 'text' })))];
    };
    const intro = () => h('div.an-in.an-intro', { key: 'intro' }, h('p', '打開之後，別人可以不留名地寫信給你。你看得到信和哪一天，看不到是誰。'), pickWho(live().only ? 'friends' : who, (w) => { who = w; v.redraw(); }, live().only), h('p.an-say', h('button', { onclick: () => facts(stage) }, '匿名到什麼程度')));
    const others = () => { const s = S.info.sent; return pals.length || s.n ? h('div.an-in.an-others', { key: 'others' }, h('header.an-h', h('h2', '投給別人')), pals.length ? h('div.an-pals', { role: 'group', tabindex: '0', 'aria-label': '開著匿名箱的好友' }, pals.map((p) => h('button', { key: p.id, onclick: () => openBox(stage, { user: p.id }) }, avatar(p, 52), h('span.so-clip', name(nameOf(p)))))) : null,
      s.n > 0 && h('button.an-line', { onclick: () => openSent(stage) }, h('span', '我投出去的'), s.fresh > 0 && h('b', s.fresh + ' 封有新回答'), h('i', String(s.n)), icon('chevron-right', 16))) : null; };
    v.draw(() => {
      const b = live(); v.right(b?.open && iconBtn('share', '給別人看', share), b && iconBtn('more', '更多', menu));
      if (!b) { v.foot(); return miss ? broken(miss, load) : waiting(); }
      const use = b.open || had(); v.foot(b.open ? null : btn(use ? '重新打開' : '打開匿名箱', turnOn, { kind: 'main' }));
      return [front(b.open ? { text: b.prompt || PROMPT, own: !!b.prompt, sub: WHO[b.who][0] + '可以投', at: S.info.next, when: '下次收信', onclick: words, label: '改名牌上的字：' + (b.prompt || PROMPT) } : { text: use ? '暫時不收信' : b.prompt || PROMPT, own: !use && !!b.prompt, sub: use ? '以前的信都還在' : '還沒打開', shut: true }),
        b.open && S.info.n.wait > 0 ? peek(S.info.n.wait) : h('div.an-gap', { key: 'gap' }), use ? letters() : intro(), others()];
    });
    load(); settle().catch(() => {});
  });
}
/** 誰可以投 */
const pickWho = (value, onpick, only) => h('div.an-pick', { key: 'who', role: 'radiogroup', 'aria-label': '誰可以投' }, h('h2', only ? '未成年保護開著，只收好友的信' : '誰可以投'),
  Object.entries(WHO).filter(([k]) => !only || k === 'friends').map(([k, [b, t]]) => h('button', { key: k, role: 'radio', 'aria-checked': value === k, onclick: () => value !== k && onpick(k) }, h('span', h('b', b), h('small', t)), h('span.so-check', icon('check')))));

/** 清單上的一封：字直接看得到，封著的只看得到信封 */
const slip = (stage, x, first) => h('button.an-l', { key: x.id, class: [first && 'first', x.fresh && 'fresh'], onclick: () => openLetter(stage, x.id) }, h('span', first && margin(x.day)),
  h('span', x.fresh && h('span.so-sr', '新的'), x.text == null ? h('span.shutin', sealed(), h('span', h('b', '封著的信'), h('small', '可能有難聽的話或連結'))) : h('span.t', { 'data-no-hans': '' }, x.text)));
/** 回過的一封 */
const answered = (stage, x) => pair(x, { foot: h('footer', h('time', time.date(dayOf(x.answered))), h('span', { class: x.hidden && 'off' }, icon(x.hidden ? 'shield' : x.place === 'page' ? 'mailbox' : 'lock'), x.hidden ? '被檢舉，先收起來了' : x.place === 'page' ? '箱子上' : '只有對方'), x.post && h('span', icon('camera'), '動態'), iconBtn('more', '這封信', (e) => stage.menu(e.currentTarget, choices(stage, x)))) });

/** 一封信能做的事。清單的 ⋯ 和信那一頁的 ⋯ 是同一份；leave＝做完這一頁就沒有東西了 */
function choices(stage, x, leave = () => {}) {
  const run = (...a) => async () => { leave(); await act(stage, x, ...a); }, done = !!x.answer;
  const report = async () => { const s = await go(stage, 'report', { kind: 'anon', ref: x.id, text: x.text }), r = await s?.done; if (!r?.sent) return; put({ ...x, reported: true }); if (!x.blocked) stage.toast('檢舉送出了', { action: { label: '不再收他的信', run: block } }); };
  const block = run('block', done ? { blocked: true } : null, '不再收這個人的信了', done ? ['unblock'] : ['unblock', 'undrop']);
  return [
    done && { icon: 'pencil', label: '改回答', run: () => openLetter(stage, x.id) },
    done && (x.place === 'page' ? { icon: 'lock', label: '從箱子上拿下來', run: run('only', { place: 'only' }, '只有對方看得到了') } : { icon: 'mailbox', label: '放到箱子上', run: run('page', { place: 'page' }, '放到箱子上了') }),
    done && (x.post ? { icon: 'camera', label: '看那則動態', run: () => go(stage, 'moment', { id: x.post }) } : { icon: 'camera', label: '發成動態', run: () => publish(stage, x, x.answer) }),
    done && { icon: 'undo', label: '收回回答', run: run('take', { answer: undefined, place: undefined, post: undefined, edited: undefined }, '收回了，信放回還沒回') },
    !done && (x.aside ? { icon: 'inbox', label: '放回還沒回', run: run('back', { aside: undefined }, '放回去了') } : { icon: 'archive', label: '放到一邊', run: run('aside', { aside: true }, '放到一邊了', ['back']) }),
    '-', x.blocked ? { icon: 'user-check', label: '再收這個人的信', run: run('unblock', { blocked: undefined }, '之後會再收到') } : { icon: 'user-x', label: '不再收這個人的信', sub: '不會知道他是誰', run: block },
    !x.reported && x.text != null && { icon: 'flag', label: '檢舉', run: stage.run(report) }, { icon: 'trash', label: '丟掉', bad: true, run: run('drop', null, '丟掉了', ['undrop']) }];
}
/** 問和答一起發成動態。在寫動態的那一頁送出之後，記回這封信上。回傳有沒有發 */
async function publish(stage, x, text) {
  const v = await go(stage, 'compose', { type: 'anon', text, anon: { ask: x.text } }), post = await v?.done; if (!post?.id) return false;
  const said = [...(post.text || text)].slice(0, MAX_ANSWER).join('');   // 在那一頁可能又改過字，回信照發出去的那一份
  debts().set([...(debts().get() || []), { p_id: x.id, p_text: said, p_place: x.answer ? x.place : 'only', p_moment: post.id }]); await settle(); look().catch(() => {}); return true;
}

// ---------- 一封信 ----------
/** 郵戳：只有日期 */
const postmark = (key) => { const d = new Date(dayOf(key)); return svg('svg.an-stamp', { viewBox: '0 0 116 70', 'data-so': '', role: 'img', 'aria-label': time.date(d) }, svg('circle', { cx: 36, cy: 35, r: 32 }), svg('circle', { cx: 36, cy: 35, r: 23, 'stroke-width': .8 }), svg('path', { d: 'M71 22c7-5 12 5 19 0s12 5 22 0M71 31c7-5 12 5 19 0s12 5 22 0M71 40c7-5 12 5 19 0s12 5 22 0M71 49c7-5 12 5 19 0s12 5 22 0' }), svg('text.n', { x: 36, y: 34 }, (d.getMonth() + 1) + '.' + d.getDate()), svg('text', { x: 36, y: 48, style: { 'font-size': '10.5px' } }, '星期' + time.weekShort(d))); };
const PLACES = [['page', '放在箱子上'], ['only', '只回給對方'], ['moment', '發成動態']];
const WHERE = { page: '看得到箱子的人，都會看到這封信和你的回答。', only: '只有寫信的人看得到。', moment: '接著選誰看得到。這封信會和回答一起出現在動態裡。' };
function openLetter(stage, id) {
  return stage.push((v) => {
    const find = () => Object.values(mine().tabs).flatMap((t) => t.items).find((x) => x.id === id), key = 'draft:anon.' + id;
    let x = find(), text = prefs.peek(key) || x?.answer || '', place = x?.place || prefs.peek('anon', {}).place || 'page';
    const ear = () => { x = find() || x; v.redraw(); }; ears.add(ear); v.on(() => ears.delete(ear)); v.el.classList.add('an-plainview');
    v.title(x?.answer ? '改回答' : '一封信');
    const n = h('i', { 'aria-hidden': 'true' }), type = (t) => { text = t; paint(n, count(t) + '/' + MAX_ANSWER); prefs.set(key, t && t !== x.answer ? t : null, 1200); }; type(text);
    const send = stage.run(async () => {
      const t = text.trim(); if (!t) { v.el.querySelector('textarea').focus(); return; }
      if (place === 'moment') { if (await publish(stage, x, t)) { prefs.set(key, null, 0); v.close(); } return; }   // 發布了、好友看不看得到，寫動態的那一頁會說
      const was = x, r = await rpc('anon_answer', { p_id: id, p_text: t, p_place: place }); prefs.set(key, null, 0); prefs.set('anon', { ...prefs.peek('anon', {}), place }); put(r); look().catch(() => {}); v.close();
      stage.toast(was.answer ? '改好了' : place === 'page' ? '放在箱子上了' : '回好了，只有對方看得到', { action: { label: '復原', run: async () => { try { put(was.answer ? await rpc('anon_answer', { p_id: id, p_text: was.answer, p_place: was.place }) : await rpc('anon_act', { p_id: id, p_do: 'take' })); look().catch(() => {}); } catch (e) { stage.fail(e); } } } });
    });
    const unseal = stage.run(async () => { put(await rpc('anon_open', { p_id: id })); }), toss = () => { v.close(); act(stage, x, 'drop', null, '丟掉了', ['undrop']); };
    v.draw(() => {
      if (!x) { v.right(); v.foot(); return empty({ icon: 'mail', title: '這封信已經不在了' }); }
      v.right(iconBtn('more', '這封信', (e) => stage.menu(e.currentTarget, choices(stage, x, () => v.close()).filter((m) => m?.label !== '改回答'))));
      if (x.text == null) { v.foot(btn('丟掉', toss, { class: 'fit' }), btn('打開看', unseal, { kind: 'main' })); return h('div.an-letter.shut', { key: 'shut' }, sealed(), h('h2', '這封先封起來了'), h('p', '裡面可能有難聽的話，或是陌生的連結。要不要看由你決定，丟掉的話對方不會知道。')); }
      v.foot(btn(place === 'moment' ? '下一步' : x.answer ? '存起來' : '回答', send, { kind: 'main', block: true }));
      return h('div.an-letter', { key: 'open' }, h('article.an-sheet', { key: 'sheet' }, h('div.l', postmark(x.day), h('p.t', { 'data-no-hans': '' }, x.text), h('p.by', '匿名')),
        h('div.r', area({ key: 'a', value: text, max: MAX_ANSWER, rows: 4, tall: 1400, label: '回答', placeholder: '寫回答，寫到一半會留著', oninput: type }), h('p.by', n, name(me().nickname)))),
        h('div.an-place', { key: 'where' }, segmented(x.answer ? PLACES.slice(0, 2) : PLACES, place, (k) => { place = k; v.redraw(); }, { label: '回答放在哪裡' }), h('p', WHERE[place])));
    });
  });
}

// ---------- 別人的箱子 ----------
function openBox(stage, o) {
  return stage.push((v) => {
    let d = null, miss = null, step = 'write', due = '', sent = '', f = { text: '', client: '', was: '' }, tick = 0; const code = o.code || null;
    v.el.classList.add('an-skin'); v.title('匿名箱');
    const key = () => 'draft:anon.to.' + d.owner.id, view = () => !!d?.mine;
    const load = async () => {
      try {
        const r = await rpc('anon_box', { p_user: o.user || null, p_code: code }); await faces.fill([r.owner]); if (!v.alive) return;
        const first = !d; d = r; miss = null; if (first) { f.text = view() ? '' : prefs.peek(key()) || ''; v.title(view() ? '別人看到的樣子' : count(nameOf(r.owner)) > 8 ? '匿名箱' : [name(nameOf(r.owner)), '的匿名箱']); } arm();
      } catch (e) { if (d && v.alive) stage.fail(e); else miss = e; }
      if (v.alive) v.redraw();
    };
    // 名牌上的「幾點送到」過了就換下一班
    const arm = () => { clearTimeout(tick); const ms = Date.parse(d.next) - Date.now() - 3e5; if (v.alive && ms > 0 && ms < 36e5) tick = setTimeout(() => (document.hidden ? 0 : load()), ms + 1500); };
    const seen = () => { if (!document.hidden && d && Date.now() > Date.parse(d.next) - 3e5) load(); }; document.addEventListener('visibilitychange', seen); v.on(() => { clearTimeout(tick); document.removeEventListener('visibilitychange', seen); });
    const n = h('span', { 'aria-hidden': 'true' }), type = (t) => { f.text = t; paint(n, count(t) + '/' + MAX_ASK); prefs.set(key(), t || null, 1200); };
    const more = stage.run(async () => { const r = await rpc('anon_box', { p_user: d.owner.id, p_code: code, p_after: d.items.at(-1).id }), had = new Set(d.items.map((x) => x.id)); d = { ...d, items: [...d.items, ...r.items.filter((x) => !had.has(x.id))], more: r.more }; v.redraw(); });
    const drop = stage.run(async () => {
      const text = f.text.trim(); if (!text) { v.el.querySelector('textarea').focus(); return; }
      if (f.was !== text) { f.client = uuid(); f.was = text; }   // 斷線重按是同一封；改過字就是新的一封
      const ask = (sure) => rpc('anon_ask', { p_user: d.owner.id, p_code: code, p_text: text, p_client: f.client, p_sure: sure }); let r = await ask(false);
      if (r.rude) { if (!await stage.confirm({ title: '這封信可能會傷人', text: '裡面有難聽的話，或是連結。還是要投的話，對方會先看到封起來的信封，自己決定要不要打開。', ok: '還是要投', cancel: '改一改', danger: true })) return; r = await ask(true); }
      due = r.due; sent = r.id; prefs.set(key(), null, 0); f = { text: '', client: '', was: '' }; if (!v.alive) return;
      document.activeElement?.blur?.(); step = 'in'; v.redraw.now(); v.body.scrollTo({ top: 0, behavior: still() ? 'auto' : 'smooth' });
      setTimeout(() => { if (v.alive) { step = 'done'; v.redraw(); } }, still() ? 0 : 420);
    });
    const recall = stage.run(async () => { const r = await rpc('anon_sent_act', { p_id: sent, p_do: 'recall' }); step = 'write'; type(r.text); v.redraw(); });
    const flag = (x) => go(stage, 'report', { kind: 'anon', ref: x.id, user: d.owner.id, name: nameOf(d.owner), text: x.answer });
    v.draw(() => {
      if (!d) { v.foot(); if (!miss) return waiting(); return miss.code === 'LINK_NOT_FOUND' ? [front({ text: '這個匿名箱沒有開', sub: '可能收起來了，或是換了連結', shut: true }), h('div.an-in', { key: 'shut' }, h('div.an-done', h('div', btn('看我的匿名箱', () => openMine(stage), { icon: 'mailbox' }))))] : broken(miss, load); }
      const paper = step !== 'done' && h('div.an-mouth', { key: 'mouth' }, h('div.an-paper', { key: 'paper', class: step === 'in' && 'away' }, h('header', h('p', '給', name(nameOf(d.owner))), stamp(d.owner)), area({ key: 'ask', value: f.text, max: MAX_ASK, rows: 5, tall: 900, label: '寫一封匿名信', placeholder: '寫在這裡', oninput: type }), h('footer', h('b', '匿名'), n)));
      if (step === 'write') paint(n, count(f.text) + '/' + MAX_ASK);
      v.foot(step !== 'write' ? null : view() ? null : btn('投進去', drop, { kind: 'main', block: true }));
      return [front({ text: d.prompt || PROMPT, own: !!d.prompt, at: d.next, when: '送到' }), paper || h('div.an-gap', { key: 'gap' }),
        h('div.an-in', { key: 'say' }, step === 'done' ? h('div.an-done', { key: 'done', role: 'status' }, h('h2', '投進去了'), h('p', h('b', time.clock(due)), ' 送到，在那之前可以拿回來。有回答會通知你。'), h('div', btn('拿回來', recall, { icon: 'undo' }), btn('再寫一封', () => { step = 'write'; v.redraw(); })))
          : step === 'write' && [h('p.an-say', name(nameOf(d.owner)), '不會知道是誰寫的，但可以公開回答，你寫的字會一起出現。', h('button', { onclick: () => facts(stage) }, '匿名到什麼程度')), d.trail && h('p.an-say', '你開著來訪足跡，從主頁進來的話，對方會看到你今天來過。')]),
        d.items.length > 0 && h('div.an-in', { key: 'said' }, h('header.an-h', h('h2', '回過的信')), h('div.an-cols', d.items.map((x) => pair(x, { foot: h('footer', h('time', time.date(dayOf(x.day))), x.edited && h('span', '改過'), x.mine && h('span.me', '你投的'), !view() && iconBtn('more', '這則回答', (e) => stage.menu(e.currentTarget, [{ icon: 'copy', label: '複製回答', run: async () => stage.toast((await copy(x.answer)) ? '複製好了' : '複製不了，請長按選取') }, { icon: 'flag', label: '檢舉', run: () => flag(x) }]))) }))), d.more && h('div.an-more', btn('更早的', more, { kind: 'text' })))];
    });
    load();
  });
}

// ---------- 我投出去的 ----------
function openSent(stage) {
  return stage.push((v) => {
    let d = null, miss = null, tick = 0; const people = {}; v.title('我投出去的');
    const load = async (after) => {
      try {
        const r = await rpc('anon_sent', { p_after: after || null, p_known: await faces.known() }); await faces.fill(Object.values(r.people)); if (!v.alive) return;
        Object.assign(people, r.people); const fresh = new Set((d?.items || []).filter((x) => x.fresh).map((x) => x.id)), got = r.items.map((x) => (fresh.has(x.id) ? { ...x, fresh: true } : x));
        d = { items: after ? [...d.items, ...got] : got, more: r.more }; miss = null; arm();
      } catch (e) { if (d) stage.fail(e); else miss = e; }
      v.redraw();
    };
    const arm = () => { clearTimeout(tick); const next = Math.min(...d.items.filter((x) => x.due).map((x) => Date.parse(x.due))), ms = next - Date.now(); if (ms > 0 && ms < 36e5) tick = setTimeout(() => (document.hidden ? 0 : load()), ms + 2000); };
    v.on(() => clearTimeout(tick)).onShow(() => load());
    const cut = (x) => { d.items = d.items.filter((y) => y.id !== x.id); v.redraw(); };
    const recall = (x) => stage.run(async () => { const r = await rpc('anon_sent_act', { p_id: x.id, p_do: 'recall' }); prefs.set('draft:anon.to.' + x.to, r.text, 0); cut(x); stage.toast('拿回來了，字還留著', { action: { label: '接著寫', run: () => openBox(stage, { user: x.to }) } }); });
    const hide = async (x) => { const was = d.items; cut(x); try { await rpc('anon_sent_act', { p_id: x.id, p_do: 'off' }); stage.toast('收掉了', { action: { label: '復原', run: () => rpc('anon_sent_act', { p_id: x.id, p_do: 'on' }).then(() => load(), (e) => stage.fail(e)) } }); } catch (e) { d.items = was; v.redraw(); stage.fail(e); } };
    const menu = (x) => (e) => stage.menu(e.currentTarget, [x.post && { icon: 'camera', label: '看那則動態', run: () => go(stage, 'moment', { id: x.post }) }, { icon: 'mailbox', label: '打開他的匿名箱', run: () => openBox(stage, { user: x.to }) }, x.answer && { icon: 'flag', label: '檢舉回答', run: () => go(stage, 'report', { kind: 'anon', ref: x.id, user: x.to, name: nameOf(people[x.to]), text: x.answer }) }, !x.due && { icon: 'x', label: '從這裡收掉', run: () => hide(x) }]);
    const state = (x) => (x.state === 'way' ? h('p.st', time.clock(x.due) + ' 送到', h('button', { onclick: recall(x) }, '拿回來')) : h('p.st', x.state === 'done' ? (x.page ? '也放在箱子上' : '只有你看得到') : x.state === 'back' ? '回答拿掉了' : '還沒回', x.edited && '，改過', iconBtn('more', '這封信', menu(x))));
    v.draw(() => (!d ? (miss ? broken(miss, () => load()) : waiting()) : !d.items.length ? empty({ icon: 'send', title: '還沒有投過信', text: '好友打開匿名箱的時候，在他的主頁上看得到。' })
      : h('div.an-in', { key: 'sent' }, h('div.an-cols', d.items.map((x) => pair(x, { class: 'sent', top: h('header.an-to', avatar(people[x.to], 28), h('b.so-clip', name(nameOf(people[x.to]))), x.fresh && h('i', '新回答'), h('time', time.stamp(x.at))), foot: state(x) }))), d.more && h('div.an-more', btn('更早的', stage.run(() => load(d.items.at(-1).id)), { kind: 'text' })))));
    load();
  });
}

// ---------- 不收的名單 ----------
function openBlocks(stage) {
  return stage.push((v) => {
    let all = null, miss = null; v.title('不收的名單');
    const load = async () => { try { all = await rpc('anon_blocks'); miss = null; } catch (e) { miss = e; } if (v.alive) v.redraw(); };
    const free = (x) => stage.run(async () => { await rpc('anon_act', { p_id: x.id, p_do: 'unblock' }); all = all.filter((y) => y !== x); v.redraw(); look().catch(() => {}); stage.toast('之後會再收到這個人的信'); });
    v.draw(() => (!all ? (miss ? broken(miss, load) : waiting()) : !all.length ? empty({ icon: 'mailbox', title: '每個人的信都收', text: '在一封信的選單裡，可以不再收那個人的信。' })
      : h('div.an-in', { key: 'all' }, h('p.an-say', '只留著當時的那封信，不知道是誰。'), h('ul.an-blocks', all.map((x) => h('li', { key: x.id }, h('span', h('q', { 'data-no-hans': '' }, x.text || '沒有打開的信'), h('small', time.date(dayOf(x.day)) + '開始不收')), btn('再收', free(x), { small: true })))))));
    load();
  });
}

// ---------- 設定、分享 ----------
function openSet(stage, set) {
  const s = stage.sheet({ title: '設定', body: () => { const b = S.info.box; return [
    list(switchRow({ title: '收信', sub: b.open ? '' : '以前的信都還在', on: b.open, onchange: async (on) => { await set({ open: on }); s.redraw(); } })),
    pickWho(b.who, stage.run(async (w) => { const was = b.who; b.who = w; s.redraw(); try { await set({ who: w }); } catch (e) { b.who = was; throw e; } finally { s.redraw(); } }), b.only),
    h('div', { style: { marginTop: '18px' } }, list(row({ icon: 'refresh', title: '換一個連結', sub: '以前的連結和海報就打不開了', chevron: false, onclick: stage.run(async () => { await set({ code: true }); stage.toast('換好了'); }) })))
  ]; } });
}
let lib = null;
const qrReady = () => window.qrcode ? Promise.resolve() : lib ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('../../vendor/qrcode-generator/qrcode.js', import.meta.url).href; s.onload = ok; s.onerror = () => { lib = null; no(new Error('QR 碼沒有載入，檢查網路後再試一次。')); }; document.head.append(s); });
const linkOf = (code) => new URL('index.html?yw_open=' + encodeURIComponent('/link/social/anon=' + code), new URL('..', new URL('.', document.baseURI))).href;
/** 海報：信箱的正面，投信口伸出來的是 QR 碼。540 × 720 */
const poster = (b) => { const p = me(), t = b.prompt || PROMPT; return h('div.an-poster', h('div.an-plate', h('b', { class: count(t) > 33 ? 'long' : count(t) > 18 ? 'mid' : count(t) < 8 && 'big', 'data-no-hans': '' }, t), h('span', avatar(p, 34, { plain: true }), name(p.nickname))), h('div.an-slot'), h('div.an-qr', qr(linkOf(b.code), { label: '匿名箱的 QR 碼' }), h('p', '掃一下，投一封'), h('small', '不會知道是誰投的'))); };
async function openShare(stage, set) {
  try { await qrReady(); } catch (e) { stage.fail(e); return; }
  const url = () => linkOf(S.info.box.code), made = {};
  /** 海報先做好：按下去才能馬上叫出手機的分享。名牌、連結改過就重做 */
  const image = () => { const k = S.info.box.code + S.info.box.prompt; return (made[k] ||= snap(s.body.querySelector('.an-poster'), { scale: 2, width: 540, height: 720 }).catch((e) => { delete made[k]; throw e; })); };
  const link = stage.run(async () => { if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ title: '匿名箱', url: url() }); return; } catch (e) { if (e.name === 'AbortError') return; } } stage.toast((await copy(url())) ? '連結複製好了' : '複製不了，請長按選取'); });
  const s = stage.sheet({ title: '給別人看', body: () => { const b = S.info.box; return [
    h('div.an-frame', { key: 'f' + b.code + b.prompt, 'aria-hidden': 'true' }, poster(b)),
    h('div.an-acts', { key: 'acts' }, h('button', { onclick: stage.run(() => shareCard(stage, { t: 'anon', id: b.code }, '[匿名箱]')) }, icon('messages'), '傳到聊天'), h('button', { onclick: link }, icon('link'), '連結'), h('button', { onclick: stage.run(async () => { await save(await image(), '匿名箱.png', 'image/png'); }) }, icon('download'), '存海報')),
    b.who === 'friends' && h('p.an-say', { key: 'only' }, '現在只有好友打得開。', !b.only && h('button', { onclick: stage.run(async () => { await set({ who: 'link' }); s.redraw(); stage.toast('拿到連結的人都可以投了'); }) }, '改成有連結就能投'))
  ]; } });
  image().catch(() => {});
}
