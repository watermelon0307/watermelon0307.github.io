// 同好匹配：預設關閉，雙方都加入才看得到彼此。像翻一疊名片，一天最多五位。
//   openMatch(stage)
// 一定要成立的事：
// · 誰看得到誰、給看哪些欄位、相似度，全部由伺服器決定（20270502）；這裡只拿得到一次性代號 token，沒有對方的帳號。
// · 資料不夠的那一項是 null：寫「資料不夠」，不補數字。
// · 對方一離開（或封鎖、被檢舉）就收到 'match'，重新讀一次，牌馬上不見。
import { h, icon, btn, iconBtn, row, list, section, area, field, input, empty, waiting, broken, name, avatar, css } from '../social/kit.mjs';
import { rpc, minor, watch } from '../social/net.mjs';
import { go } from '../social/go.mjs';
import { den } from './store.mjs';
import { spine } from './covers.mjs';
import { STEPS, NOTE, blank, buddyName, gameText, talkText, sigil, worksIn, opened, BUDDY } from './match-kit.mjs';
await Promise.all([css(import.meta.url, './den.css'), css(import.meta.url, './match.css')]);

const PARTS = [['works', '共同作品'], ['types', '興趣類型'], ['game', '遊戲偏好'], ['talk', '交流習慣']];

export function openMatch(stage) {
  return stage.push((v) => {
    let S = null, error = null, at = 0, turn = '', dry = false;
    v.title('同好匹配'); v.el.classList.add('mt');
    let sent = 0, last = 0;   // 每次讀取編號：比較早送出、比較晚回來的，不能蓋掉剛翻開的名片
    const take = (s, n = ++sent) => { if (!v.alive || n < last) return; last = n; S = s; S.deck.sort((x, y) => (y.score.all ?? -1) - (x.score.all ?? -1)); error = null; at = Math.min(at, Math.max(0, S.deck.length - 1)); v.redraw(); foot(); };
    const load = async () => { const n = ++sent; try { take(await rpc('match'), n); } catch (e) { if (!S) error = e; if (v.alive) { v.redraw(); foot(); } } };
    const flip = (k) => { if (S.deck.length < 2) return; at = (at + k + S.deck.length) % S.deck.length; turn = k > 0 ? 'next' : 'prev'; v.redraw(); foot(); v.body.scrollTo({ top: 0 }); };
    const act = (d, what, said, back) => async () => { take(await rpc('match_act', { p_token: d.token, p_act: what })); stage.toast(said, back ? { action: { label: '復原', run: stage.run(async () => { take(await rpc('match_act', { p_token: d.token, p_act: 'back' })); }) } } : undefined); };
    const draw = stage.run(async () => { const had = S.deck.length; turn = 'deal'; at = 0; take(await rpc('match_draw')); dry = S.deck.length <= had; if (dry) v.redraw(); });
    const more = (d) => (e) => stage.menu(e.currentTarget, [
      { icon: 'eye-off', label: '不再看到', run: act(d, 'never', '彼此都不會再看到') }, '-',
      { icon: 'flag', label: '檢舉', run: async () => { const m = await import('../social/report.mjs'); m.openReport(stage, { kind: 'match', name: who(d), send: async ({ reason, note }) => { const s = await rpc('match_report', { p_token: d.token, p_reason: reason, p_note: note }); take(s); } }); } },
      { icon: 'ban', label: '封鎖', bad: true, run: async () => { if (await stage.confirm({ title: '封鎖這位同好？', text: '對方無法再找到你，也不能傳訊息或申請好友。', ok: '封鎖', danger: true })) await act(d, 'block', '已封鎖')().catch((x) => stage.fail(x)); } }]);

    v.draw(() => {
      if (minor() || S?.minor) return empty({ icon: 'shield-check', title: '受保護的帳號不開放', text: '同好匹配會遇到不認識的人，因此不提供給未成年帳號。', action: { label: '新增好友', onclick: () => go(stage, 'add'), kind: 'ghost' } });
      if (!S) return error ? broken(error, load) : waiting();
      if (!S.on) return intro();
      if (S.hidden) return empty({ icon: 'flag', title: '匹配暫停中', text: '有人檢舉了你的匹配內容，處理完之前別人看不到你。', action: { label: '查看設定', onclick: settings, kind: 'ghost' } });
      const d = S.deck[at]; if (!d) return pile();
      return h('div.mt-table', { key: 'table' },
        h('div.mt-stack', { key: 'stack', class: S.deck.length > 2 ? 'three' : S.deck.length > 1 ? 'two' : '' }, h('article.mt-card', { key: d.token + turn, class: turn, 'aria-label': who(d) + '的匹配名片', ontouchstart: swipe.start, ontouchend: swipe.end }, face(d, v))),
        S.deck.length > 1 && h('div.mt-turn', { key: 'turn' }, iconBtn('chevron-left', '上一張', () => flip(-1)), h('span', (at + 1) + ' / ' + S.deck.length), iconBtn('chevron-right', '下一張', () => flip(1))));
    });
    const swipe = { x: 0, y: 0, start: (e) => { swipe.x = e.touches[0].clientX; swipe.y = e.touches[0].clientY; }, end: (e) => { const t = e.changedTouches[0], dx = t.clientX - swipe.x, dy = t.clientY - swipe.y; if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.6) flip(dx < 0 ? 1 : -1); } };
    function foot() {
      v.right(...(S?.on ? [iconBtn('sliders', '匹配設定', settings)] : [])); const d = S?.on && !S.hidden && S.deck[at];
      if (!S || S.minor || error) return v.foot();
      if (!S.on) return v.foot(btn(S.was ? '重新加入' : '開始設定', () => (S.was && S.seat.kinds.length ? stage.run(async () => { take(await rpc('match_set', { p_seat: {}, p_on: true })); })() : setup(stage, S, take)), { kind: 'main', block: true }));
      if (d) return v.foot(btn('略過', stage.run(act(d, 'pass', '已略過', true)), { class: 'fit' }), btn('打招呼', () => ask(stage, d, take, load), { kind: 'main', icon: 'message' }), iconBtn('more', '更多', more(d)));
      return S.left && !S.hidden ? v.foot(btn('翻開今天的名片', draw, { kind: 'main', block: true })) : v.foot();
    }
    // ---------- 還沒加入 ----------
    const intro = () => [
      h('div.mt-intro', { key: 'i' }, overlap(), h('h2', '找看過同一批作品的人'), h('p', '雙方都加入才看得到彼此，隨時可以離開。')),
      h('dl.mt-facts', { key: 'f' }, h('div', h('dt', '拿去比的'), h('dd', '你選的坑單、公開名片的興趣、交友偏好')), h('div', h('dt', '對方看得到'), h('dd', '你們都有的作品、相似度，以及你打開的欄位')), h('div', h('dt', '不會提供'), h('dd', '精確位置、手機、Email、虹信號、UID'))),
      S.was && list(row({ key: 'edit', title: '匹配設定', value: S.seat.kinds.length + ' 種搭子', onclick: settings }))
    ];
    // ---------- 今天還沒翻、翻完了 ----------
    const pile = () => h('div.mt-pile', { key: 'pile' }, h('div.mt-backs', { 'aria-hidden': 'true', class: !S.left && 'gone' }, [3, 2, 1, 0].map((i) => h('span', { key: i, style: { '--k': i } }, i === 0 && sigil('back' + S.left, 92)))),
      h('h2', S.left ? '今天還能翻 ' + S.left + ' 位' : '今天翻完了'), S.left ? dry && h('p', '目前沒有新的同好，晚點再來翻。') : h('p', '明天再來，會有新的五位。'),
      S.seat.n < 5 && h('button.mt-hint', { onclick: () => go(stage, 'library') }, '放滿 5 部作品，才比得出共同作品', icon('chevron-right', 16)));
    const settings = () => prefs(stage, () => S, take);
    v.on(watch('match', load, { live: 300000, poll: 60000 }).stop); v.onShow(load); load();
  });
}

const who = (d) => d.nick || buddyName(d.kinds?.[0]);
const kindText = (a) => BUDDY.filter((b) => a.includes(b[0])).map((b) => b[1]).join('、');
// ---------- 一張匹配名片 ----------
function face(d, v, own) {
  const s = d.score, line = Object.keys(d.lines || {}).length > 0 && BUDDY.map((b) => d.lines[b[0]] && [b[1], d.lines[b[0]]]).filter(Boolean), same = s?.same || [], has = s ? PARTS.filter(([k]) => s[k] != null) : [], bits = s ? [...s.topics, ...s.likes.filter((x) => !s.topics.includes(x))].slice(0, 5) : [], plays = gameText(d.game || []), says = talkText(d.talk || {});
  return [
    h('header', d.avatar ? avatar({ id: 'm', nickname: d.nick || '同好', avatar: d.avatar }, 56, { plain: true }) : sigil(d.token || 'me'), h('div', h('h2', d.nick ? name(d.nick) : buddyName(d.kinds[0])), h('small', d.nick ? kindText(d.kinds) + '搭子' : d.kinds.length > 1 ? '也找' + kindText(d.kinds.slice(1)) + '搭子' : '沒有公開暱稱')),
      s && s.all != null && (h('span.mt-all', h('b', String(s.all)), h('i', '%'), h('small', '相似度')))),
    bits.length > 0 && h('p.bits', '都喜歡', bits.map((t, i) => [!i ? '' : i === bits.length - 1 ? '與' : '、', name(t)])),
    d.sign && h('p.sg', { 'data-no-hans': '' }, d.sign),
    line && h('div.say', line.slice(0, 3).map(([t, x]) => h('p', { key: t, 'data-no-hans': '' }, line.length > 1 && h('small', t), x))),
    s && [has.length > 0 && h('dl.mt-four', has.map(([k, t]) => h('div', { key: k }, h('dt', t), h('dd', h('i', { style: { '--v': s[k] / 100 } }), h('b', s[k] + '%'))))), has.length < 4 && h('p.mt-lack', has.length ? PARTS.filter(([k]) => s[k] == null).map((x) => x[1]).join('、') + '：資料不夠' : '資料不夠，還算不出相似度')],
    same.length > 0 && h('div.both', h('h3', '共同入坑作品', s.same_n > same.length && h('small', '共 ' + s.same_n + ' 部')), h('span.dn-shelf', same.slice(0, fit(same, v)).map((x, i) => spine({ id: 's' + i, title: x.title, cat: x.cat }, { h: 116 }))), h('span.dn-plank')),
    !own && h('div.mt-note', h('p', NOTE), h('button', { onclick: () => how(v.stage) }, '怎麼算的')),
    (d.topics || plays.length > 0 || says.length > 0 || d.area || d.link) && h('dl.mt-more', d.topics && h('div', h('dt', '常看題材'), h('dd', d.topics.join('、'))), plays.length > 0 && h('div', h('dt', '遊戲偏好'), h('dd', plays.join('、'))), says.length > 0 && h('div', h('dt', '交流習慣'), h('dd', says.map((x) => x[1]).join('、'))),
      [['地區', d.area], ['社交帳號', d.link]].map(([t, x]) => x && h('div', { key: t }, h('dt', t), h('dd', { 'data-no-hans': '' }, x))))
  ];
}
// 書架放得下幾本：書背 25–37 寬
const fit = (same, v) => { let w = Math.min(v.el.clientWidth || 390, 560) - 88, n = 0; for (const x of same) { let s = 7; for (const c of x.title) s = (s * 33 + c.codePointAt(0)) >>> 0; w -= 27 + (s % 5) * 3; if (w < 0) break; n++; } return Math.max(1, n); };
const how = (stage) => stage.sheet({ title: '怎麼算的', body: [h('dl.mt-how',
  h('div', h('dt', '共同作品'), h('dd', '兩邊坑單的作品重疊多少；越少人有的作品分量越重，想看算一半。各要有 5 部。')), h('div', h('dt', '興趣類型'), h('dd', '題材和分類的比例有多像，加上名片都寫到的興趣。')),
  h('div', h('dt', '遊戲偏好'), h('dd', '選的項目重疊多少。各要選 3 項。')), h('div', h('dt', '交流習慣'), h('dd', '回訊息、時間、劇透等習慣合不合。至少 3 題兩邊都選過。')),
  h('div', h('dt', '相似度'), h('dd', '四項照 40、25、15、20 加權；資料不夠的不算在內。'))), h('p.so-note', { style: { marginTop: '16px' } }, NOTE + '。')] });

// ---------- 打招呼：就是一般的好友申請 ----------
async function ask(stage, d, take, load) {
  let text = '', q = null, ans = '', err = '';
  const s = stage.sheet({ title: '打招呼', focus: true, body: () => [
    field('寫一句話', area({ value: text, max: 60, rows: 2, placeholder: d.score?.same?.[0] ? '你也喜歡《' + d.score.same[0].title + '》嗎' : '介紹一下自己', oninput: (x) => { text = x; count(); } }), { count: '0/60', hint: '對方會看到你的暱稱與名片。' }),
    q && field(name(q), input({ value: ans, max: 60, placeholder: '輸入答案', label: q, oninput: (x) => { ans = x; err = ''; } }), { error: err })
  ] });
  const count = () => { const c = s.body.querySelector('[data-count]'); if (c) c.textContent = [...text].length + '/60'; };
  s.foot(btn('送出申請', stage.run(async () => {
    if (!text.trim()) { stage.toast('先寫一句話'); return; }
    const r = await rpc('match_ask', { p_token: d.token, p_note: text, p_answer: ans || null }).catch((e) => { if (e.code === 'LINK_GONE') { s.close(); load(); } throw e; });
    if (r.state === 'ask') { q = r.question; s.redraw(); count(); return; }
    if (r.state === 'wrong') { err = '答案不對，再試一次。'; s.redraw(); count(); return; }
    s.close(); stage.toast(r.state === 'friend' ? '你們成為好友了' : '申請已送出', r.state === 'friend' ? undefined : { action: { label: '查看', run: () => go(stage, 'requests') } }); load();
  }), { kind: 'main', block: true }));
}

// ---------- 第一次設定：四步 ----------
const WALK = ['kinds', 'from', 'taste', 'show'];
function setup(stage, S, take) {
  const f = { ...blank(), ...(S.seat || {}) };
  return stage.push((v) => {
    let i = 0, seen = false, picked = f.lists.length > 0; v.el.classList.add('mt');
    // 先幫忙勾好主坑單；走過那一步之後就照本人勾的
    const pre = () => { if (!v.alive) return; seen = true; if (!picked && !f.own && i < 2) { const m = den.main(); f.lists = m && worksIn([m.id]) ? [m.id] : []; } v.redraw(); };
    den.ready().catch(() => {}).then(pre); v.on(den.on(pre));
    const step = () => STEPS[WALK[i]], paint = () => { v.redraw(); foot(); };
    const foot = () => { v.title(step().title); v.foot(i > 0 && btn('上一步', () => { i--; paint(); v.body.scrollTo({ top: 0 }); }, { class: 'fit' }), btn(i < 3 ? '下一步' : '加入匹配', i < 3 ? () => { if (i === 1) picked = true; i++; paint(); v.body.scrollTo({ top: 0 }); } : stage.run(async () => { take(await save(f, true)); v.ask = null; v.close(); }), { kind: 'main', disabled: !!step().ok(f) })); };
    v.guard(async () => { if (i > 0) { i--; paint(); return false; } return !f.kinds.length || stage.confirm({ title: '離開設定？', text: '還沒加入，剛才選的不會留下。', ok: '離開' }); });
    v.draw(() => [h('div.mt-steps', { key: 'steps', role: 'progressbar', 'aria-valuemin': 1, 'aria-valuemax': 4, 'aria-valuenow': i + 1, 'aria-label': '第 ' + (i + 1) + ' 步，共 4 步' }, WALK.map((k, n) => h('i', { key: k, class: n <= i && 'on' }))), h('div.mt-step', { key: 'step' + i }, i === 1 && !seen ? waiting() : step().body(f, paint))]);
    foot();
  });
}
const trim = (o) => Object.fromEntries(Object.entries(o).map(([k, x]) => [k, String(x).trim()]).filter((x) => x[1]));
const save = async (f, on = null) => { if (f.lists.length) await Promise.resolve(den.sync()).catch(() => {}); return rpc('match_set', { p_seat: { ...f, n: undefined, own: undefined, lines: trim(f.lines) }, p_on: on }); };

// ---------- 之後的設定 ----------
function prefs(stage, now, take) {
  const names = (a, all) => all.filter((x) => a.includes(x[0])).map((x) => x[1]);
  return stage.push((v) => {
    v.title('匹配設定'); v.el.classList.add('mt'); den.ready().then(() => v.alive && v.redraw(), () => {});
    const got = (s) => { take(s); if (v.alive) v.redraw(); };
    v.draw(() => { const S = now(), f = S.seat; if (!f) return empty({ title: '設定已經清除' });
      const edit = (k) => () => one(stage, k, f, got);
      return [list(row({ key: 'k', title: '想找的搭子', value: f.kinds.length > 2 ? f.kinds.length + ' 種' : names(f.kinds, BUDDY).join('、'), onclick: edit('kinds') }), row({ key: 'f', title: '拿什麼去比', value: (f.lists.length ? f.n + ' 部作品' : '沒有選坑單') + (f.card ? '、名片' : ''), onclick: edit('from') }),
          row({ key: 't', title: '交友偏好', value: f.game.length + Object.keys(f.talk).length ? '已填 ' + (f.game.length + Object.keys(f.talk).length) + ' 項' : '未填', onclick: edit('taste') }), row({ key: 's', title: '給對方看的', value: opened(f).length > 2 ? '已公開 ' + opened(f).length + ' 項' : opened(f).join('、') || '都沒公開', onclick: edit('show') })),
        S.me && section('對方看到的你', { key: 'me' }, h('div.mt-card.own', face({ ...S.me, token: 'me' }, v, true))),
        section('', { key: 'out', note: '離開後，立刻從所有人的名片裡消失。' }, list(S.on && row({ key: 'leave', title: '離開匹配', chevron: false, onclick: stage.run(async () => { take(await rpc('match_leave')); stage.toast('已離開匹配'); v.close(); }) }),
          row({ key: 'wipe', title: '清除匹配資料', bad: true, onclick: async () => { if (!(await stage.confirm({ title: '清除匹配資料？', text: '會離開匹配，並刪除這裡的全部設定與紀錄，無法復原。坑單與名片不受影響。', ok: '清除', danger: true }))) return; try { take(await rpc('match_leave', { p_wipe: true })); stage.toast('已清除'); v.close(); } catch (e) { stage.fail(e); } } })))];
    });
  });
}
function one(stage, key, seat, done) {
  const f = JSON.parse(JSON.stringify({ ...blank(), ...seat })), was = JSON.stringify(f), step = STEPS[key];
  return stage.push((v) => {
    v.title(step.title); v.el.classList.add('mt'); const paint = () => { v.redraw(); foot(); };
    const foot = () => v.foot(btn('儲存', stage.run(async () => { done(await save(f)); v.ask = null; stage.toast('已儲存'); v.close(); }), { kind: 'main', block: true, disabled: !!step.ok(f) }));
    v.guard(() => JSON.stringify(f) === was || stage.confirm({ title: '不儲存就離開？', text: '剛才的修改會不見。', ok: '離開' }));
    v.draw(() => h('div.mt-step', step.body(f, paint))); foot();
  });
}

// 兩疊書疊在一起的那幾本：這個功能在做的事
const overlap = () => h('div.mt-lap', { 'aria-hidden': 'true' }, h('span.a', book(3, 74), book(5, 88), book(1, 66)), h('span.m', book(0, 96), book(4, 84)), h('span.b', book(2, 70), book(6, 90), book(7, 78)), h('span.dn-plank'));
const book = (t, hh) => h('i', { class: 't' + t, style: { height: hh + 'px' } });
