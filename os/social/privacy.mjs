// 隱私與黑名單。所有開關都在伺服器上生效（warmth_link__can），這裡只是把它們改成看得懂的話；
// 動態的兩項存在 prefs 的 moments，個人主頁那一項屬於主頁自己的設定。
import { h, icon, btn, row, list, section, switchRow, name, field, input, css, empty, waiting, broken, time } from './kit.mjs';
import { rpc, me, minor, maybe, prefs, cache, watch } from './net.mjs';
import { pickAudience, audienceText } from './audience.mjs';

// 別人找得到我的路：伺服器的鍵、開關上的字、放進句子裡的字
const WAYS = [['searchable', '暱稱'], ['handle', '虹信號'], ['uid', 'UID'], ['phone', '手機號碼'], ['group', '同一個群'], ['card', '朋友推薦']];
const DAYS = [[0, '全部'], [180, '最近半年'], [30, '最近一個月'], [3, '最近三天']], SEEN = [['online', '在線'], ['busy', '忙碌'], ['hidden', '隱身']];
const label = (set, v) => (set.find((x) => x[0] === v) || set[0])[1];
const words = (a) => a.flatMap((x, i) => [i ? (i === a.length - 1 ? '和' : '、') : '', h('b', { key: x }, x)]);
/** 現在的設定合起來是什麼意思：放在最上面的一句話 */
export function summary(p) {
  if (!p.requests) return ['現在誰都不能加你好友。'];
  const on = p.protected ? [] : WAYS.filter(([k]) => p[k] && (k !== 'phone' || p.tel)).map((x) => x[1]);
  return [...(on.length ? ['別人能從', ...words(on), '找到你，'] : ['拿到你的好友碼才能加你，']), p.ask ? (p.ask.exact && p.auto ? '答對問題就是好友。' : p.ask.exact ? '答對問題，再等你同意。' : '先回答你的問題，再等你同意。') : p.auto ? '一加就是好友。' : '你同意才算好友。'];
}

export async function openPrivacy(stage) {
  await css(import.meta.url, './reach.css');
  const box = cache('privacy');
  return stage.push((v) => {
    let p = box.get(), home = null, blocked = null, miss = null; const kid = minor();
    v.title('隱私');
    const take = (r) => { p = box.set(r); if (v.alive) v.redraw(); return r; };
    // 開關先動，伺服器說不行再退回去（退回與說明由 toggle 處理）
    const flip = (k) => async (on) => { p = { ...p, [k]: on }; v.redraw(); try { take(await rpc('privacy', { p_options: { [k]: on } })); } catch (e) { p = { ...p, [k]: !on }; if (v.alive) v.redraw(); throw e; } };
    const sw = (k, title, sub) => switchRow({ key: k, title, sub, on: !!p[k], onchange: flip(k) });
    const how = () => (p.ask ? 'ask' : p.auto ? 'auto' : 'check');
    const pickHow = (to) => stage.run(async () => {
      if (to === how()) { if (to === 'ask') await question(); return; }
      if (to === 'ask') { await question(); return; }
      const old = p.ask; if (old) take(await rpc('ask', { p_question: '' }));
      if ((to === 'auto') !== p.auto) take(await rpc('privacy', { p_options: { auto: to === 'auto' } }));
      if (old) prefs.set('draft:ask', { q: old.q, a: '' });
    });
    const question = async () => { const r = await askSheet(stage, p); if (r) take(r); };
    const seen = async () => { const to = await stage.choose({ title: '上線時顯示', value: p.presence, items: SEEN.map(([id, title]) => ({ id, title })) }); if (to && to !== p.presence) try { take(await rpc('privacy', { p_options: { presence: to } })); } catch (e) { stage.fail(e); } };
    const mo = () => prefs.peek('moments') || {}, setMo = (to) => { prefs.set('moments', { ...mo(), ...to }); v.redraw(); };
    const moWho = async () => { const r = await pickAudience(stage, { title: '發動態時預設給誰看', value: { who: 'friends', ...mo() } }); if (r) setMo(r); };
    const moDays = async () => { const d = await stage.choose({ title: '別人看得到多久以前的動態', value: String(mo().days || 0), items: DAYS.map(([d, t]) => ({ id: String(d), title: t })) }); if (d != null) setMo({ days: +d || null }); };
    const homeWho = async () => { const r = await pickAudience(stage, { title: '誰看得到我的主頁', value: home }); if (r) try { const x = await rpc('home_set', { p_patch: r }); home = x.set || home; if (v.alive) v.redraw(); } catch (e) { stage.fail(e); } };
    const reset = async () => {
      if (!await stage.confirm({ title: '換一組好友碼', text: '舊的好友碼和二維碼馬上失效，已經加的好友不受影響。', ok: '換一組' })) return;
      try { me().code = (await rpc('code_reset')).code; if (v.alive) v.redraw(); stage.toast('換好了'); } catch (e) { stage.fail(e); }
    };
    const asked = () => !p.ask ? null : [name(p.ask.q), p.ask.exact ? '（有標準答案）' : ''];
    v.draw(() => {
      if (!p) return miss ? broken(miss, load) : waiting();
      const code = me()?.code || '';
      return [h('p.re-sum', { key: 'sum', role: 'status' }, summary(p)), h('div.re-cols', { key: 'cols' },
        h('div', { key: 'a' },
          section('加我的方式', { key: 'ways', note: kid ? '受保護的帳號只能用好友碼、二維碼和邀請連結加好友。' : null }, list(sw('requests', '接受好友申請'),
            p.requests && !kid && WAYS.map(([k, t]) => (k === 'phone' && !p.tel ? row({ key: k, title: t, value: '還沒綁定', onclick: () => window.WOS?.go?.('Account') }) : sw(k, t, k === 'phone' ? '尾號 ' + p.tel : null))))),
          p.requests && section('加我的時候', { key: 'how' }, list(
            [['auto', '直接通過'], ['check', '要我同意'], ['ask', '回答問題']].filter(([k]) => !(kid && k === 'auto')).map(([k, t]) => row({ key: k, title: t, sub: k === 'ask' ? asked() : null, checked: how() === k, onclick: pickHow(k) })),
            p.ask && row({ key: 'edit', title: '改問題', onclick: stage.run(question) }))),
          section('好友碼', { key: 'code' }, h('div.re-code', h('b', { 'data-no-hans': '', 'aria-label': '我的好友碼 ' + code }, code.slice(0, 4), h('i'), code.slice(4)), btn('換一組', reset, { small: true, kind: 'soft' })))),
        h('div', { key: 'b' },
          section('聊天', { key: 'chat' }, list(!kid && sw('strangers', '收陌生人的訊息'), sw('receipts', '讓對方知道我讀了'))),
          section('好友看得到', { key: 'see' }, list(!kid && row({ key: 'presence', title: '上線時', value: label(SEEN, p.presence), onclick: seen }), !kid && sw('mood', '我的狀態'), sw('mutual', '共同好友'))),
          section('動態', { key: 'mo' }, list(row({ key: 'who', title: '預設給誰看', value: audienceText(mo()), onclick: moWho }), row({ key: 'days', title: '看得到多久', value: label(DAYS, mo().days || 0), onclick: moDays }),
            !kid && switchRow({ key: 'str', title: '陌生人也看得到', sub: '設成公開的動態', on: mo().strangers !== false, onchange: (on) => setMo({ strangers: on }) }))),
          home && section('個人主頁', { key: 'home' }, list(row({ title: '誰看得到', value: audienceText(home), onclick: homeWho }))),
          section(null, { key: 'black' }, list(row({ title: '黑名單', value: blocked ? blocked + ' 位' : '', onclick: () => openBlocked(stage) })))))];
    });
    async function load() {
      miss = null;
      try { take(await rpc('privacy')); } catch (e) { miss = e; if (v.alive) v.redraw(); return; }
      prefs.get('moments').then(() => v.alive && v.redraw(), () => {});
      const count = async () => { blocked = (await rpc('blocks')).blocks.length; if (v.alive) v.redraw(); };
      count().catch(() => {}); if (!v.counting) { v.counting = true; v.onShow(() => count().catch(() => {})); }
      maybe(rpc('home'), null).then((r) => { if (r?.set) { home = r.set; if (v.alive) v.redraw(); } }, () => { /* 主頁那一項先不列 */ });
    }
    load(); v.on(prefs.on('moments', () => v.redraw())); v.on(watch(['list'], async () => { take(await rpc('privacy')); }).stop);
  });
}

/** 出題：答案由伺服器收成指紋，之後連自己都看不到，所以改題目時要重新填 */
async function askSheet(stage, p) {
  const old = prefs.peek('draft:ask') || {}; let q = p.ask?.q ?? old.q ?? '', a = '', auto = !!(p.ask && p.auto), err = '';
  const s = stage.sheet({ title: '回答問題', focus: !p.ask, body: () => [
    field('問題', input({ key: 'q', value: q, max: 40, placeholder: '我們在哪裡認識的', oninput: (t) => { q = t; keep(); } }), { error: err }),
    field('標準答案', input({ key: 'a', value: a, max: 40, placeholder: p.ask?.exact ? '重新填一次' : '不填就由你看過再決定', oninput: (t) => { const had = !!a.trim(); a = t; if (had !== !!a.trim()) s.redraw(); } })),
    a.trim() ? h('div.so-list.flat.re-gap', { key: 'auto' }, switchRow({ title: '答對就是好友', on: auto, onchange: (v) => { auto = v; } })) : null
  ], foot: btn('儲存', () => save(), { kind: 'main', block: true }) });
  const keep = () => { prefs.set('draft:ask', { q }, 1500); if (err) { err = ''; s.redraw(); } };
  const save = stage.run(async () => {
    if (!q.trim()) { err = '先寫一個問題。'; s.redraw.now(); return; }
    let r = await rpc('ask', { p_question: q, p_answer: a }); const want = auto && !!a.trim();
    if (want !== r.auto) r = await rpc('privacy', { p_options: { auto: want } });
    prefs.set('draft:ask', null); s.close(r);
  });
  const r = await s.done; return r && typeof r === 'object' ? r : null;
}

export async function openBlocked(stage) {
  await css(import.meta.url, './reach.css');
  return stage.push((v) => {
    let people = null, miss = null; v.title('黑名單');
    const load = async () => { miss = null; try { people = (await rpc('blocks')).blocks; } catch (e) { miss = e; } if (v.alive) v.redraw(); };
    const free = (x) => stage.run(async () => {
      await rpc('unblock', { p_user: x.id }); people = people.filter((y) => y.id !== x.id); if (v.alive) v.redraw();
      stage.toast(['已解除封鎖 ', name(x.nickname)], { action: { label: '復原', run: () => rpc('block', { p_user: x.id }).then(load, (e) => stage.fail(e)) } });
    });
    v.draw(() => (!people ? miss ? broken(miss, load) : waiting() : people.length ? list(people.map((x) => row({ key: x.id, person: x, title: name(x.nickname), sub: x.at ? time.date(x.at) + '封鎖' : null, end: btn('解除', free(x), { small: true, label: '解除封鎖 ' + x.nickname }) })))
      : empty({ icon: 'ban', title: '沒有封鎖任何人', text: '在對方的名片或好友頁可以封鎖。' })));
    load();
  });
}
