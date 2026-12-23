// 自介問卷：自己出題、自己先答，傳給朋友填同一份，再把兩個人的回答並排看。
//   openAsks(stage)               我出的、我填過的
//   openAsks(stage, { id, msg })  一份：自己的是看回答，別人的是填寫（msg＝聊天裡那則卡片，沒有它或沒填過就打不開）
//   openAsks(stage, { create })   直接新增
// 填的人要先答完才看得到出題人的回答；別人填了什麼不會讓第三個人知道。都由伺服器判斷。
import { h, btn, iconBtn, row, list, section, area, input, field, avatar, toggle, empty, waiting, broken, name, nameOf, time, css } from '../social/kit.mjs';
import { rpc, uuid, watch, me } from '../social/net.mjs';
import { shareCard } from '../social/share.mjs';
import { LIST } from './hundred-list.mjs';
await css(import.meta.url, './qa.css');

const START = { t: '認識一下', q: ['你最常被誤會成哪一種人？', '最近迷上了什麼？', '訊息多久回算正常？', '我們可以一起做什麼？'] };
const qid = () => Math.random().toString(36).slice(2, 10).padEnd(8, '0');

export function openAsks(stage, o = {}) {
  if (o.id) return openOne(stage, o);
  let d = null, error = null;
  return stage.push((v) => {
    v.title('自介問卷', { big: true });
    const load = async () => { try { d = await rpc('card_sheets'); error = null; } catch (e) { if (!d) error = e; else stage.fail(e); } if (v.alive) v.redraw(); };
    const make = () => edit(stage, null, load);
    v.draw(() => {
      if (error) return broken(error, load); if (!d) return waiting(); v.foot(d.mine.length ? btn('新增問卷', make, { kind: 'main', block: true, icon: 'plus', disabled: d.mine.length >= 12 }) : null);
      return [d.mine.length ? section('我出的', { key: 'm' }, list(d.mine.map((s) => row({ key: s.id, title: s.title, sub: s.n + ' 題・' + (s.fills ? s.fills + ' 人填過' : '尚無人填寫'), badge: s.fresh, onclick: () => openOne(stage, { id: s.id }) })))) : empty({ icon: 'clipboard', title: '出一份自己的問卷', action: { label: '新增問卷', icon: 'plus', onclick: make } }),
        d.filled.length > 0 && section('我填過的', { key: 'f' }, list(d.filled.map((s) => row({ key: s.id, person: s.who, title: s.title, sub: h('span', name(nameOf(s.who)), '・' + time.ago(s.at)), onclick: () => openOne(stage, { id: s.id }) }))))];
    });
    v.onShow(load); v.on(watch(['cards'], load, { live: 180000, poll: 90000 })); load(); if (o.create) setTimeout(make, 0);
  });
}

/** 出題：題目和自己的回答寫在一起 */
function edit(stage, s, done) {
  const id = s?.id || uuid(); let title = s?.title || START.t, items = (s?.items || START.q.map((q) => ({ id: qid(), q, a: '', on: true }))).map((x) => ({ ...x })); const key = () => JSON.stringify([title, items]), base = s ? key() : '';
  return stage.push((v) => {
    v.title(s ? '編輯問卷' : '新增問卷'); let saved = false;
    const store = stage.run(async () => { const l = items.filter((x) => x.q.trim()); if (!title.trim()) { stage.toast('請輸入問卷名稱'); return; } if (!l.length) { stage.toast('至少寫一題'); return; } await rpc('card_sheet_save', { p_id: id, p_title: title.trim(), p_items: l }); saved = true; done?.(); v.ask = null; v.close(id); if (!s) openOne(stage, { id }); });
    v.guard(async () => saved || key() === base || (!s && items.every((x) => !x.a)) || stage.confirm({ title: '放棄修改', text: '這次的修改不會保留。', ok: '放棄', danger: true }));
    const inspire = async () => { const used = new Set(items.map((x) => x.q)), pool = LIST.filter((x) => !used.has(x.q)).sort(() => Math.random() - .5).slice(0, 6), q = await stage.choose({ title: '挑一題', items: pool.map((x) => ({ id: x.q, title: x.q, wrap: true })) }); if (q) { items.push({ id: qid(), q, a: '', on: true }); v.redraw(); } };
    const more = (i, e) => stage.menu(e.currentTarget, [i > 0 && { icon: 'arrow-up', label: '上移', run: () => { items.splice(i - 1, 0, items.splice(i, 1)[0]); v.redraw(); } }, i < items.length - 1 && { icon: 'arrow-down', label: '下移', run: () => { items.splice(i + 1, 0, items.splice(i, 1)[0]); v.redraw(); } }, { icon: 'trash', label: '刪除這題', bad: true, run: () => { items.splice(i, 1); v.redraw(); } }]);
    v.draw(() => {
      v.foot(btn('儲存', store, { kind: 'main', block: true }));
      return [field('問卷名稱', input({ value: title, max: 30, oninput: (t) => { title = t; } }), { key: 'title' }),
        h('ol.as-edit', { key: 'l' }, items.map((x, i) => h('li', { key: x.id }, h('header', h('span.no', String(i + 1)), h('input.as-q', { value: x.q, maxlength: 60, placeholder: '輸入題目', 'aria-label': '第 ' + (i + 1) + ' 題', oninput: (e) => { x.q = e.currentTarget.value; } }), iconBtn('more', '第 ' + (i + 1) + ' 題的更多選項', (e) => more(i, e))), area({ value: x.a, max: 300, rows: 1, placeholder: '我的答案', label: '我的答案', oninput: (t) => { x.a = t; } }), h('label.as-pub', h('span', '填完後可看我的答案'), toggle(x.on !== false, (y) => { x.on = y; }, '填完後可看我的答案'))))),
        items.length < 30 && h('div.as-add', { key: 'add' }, btn('新增一題', () => { items.push({ id: qid(), q: '', a: '', on: true }); v.redraw.now(); v.inner.querySelector('.as-edit li:last-child .as-q')?.focus(); }, { icon: 'plus' }), btn('從 100 問挑', inspire, { icon: 'shuffle' }))];
    });
  });
}

function openOne(stage, { id, msg }) {
  let s = null, error = null, ans = {}, again = false, at = 0;
  return stage.push((v) => {
    v.title('自介問卷');
    const load = async () => { try { const r = await rpc('card_sheet', { p_id: id, p_msg: msg || null }); if (!v.alive) return; s = r; error = null; if (!again) ans = { ...r.answers }; } catch (e) { if (!s) error = e; else stage.fail(e); } v.redraw(); };
    const send = stage.run(async () => { const l = Object.fromEntries(Object.entries(ans).filter(([, a]) => a?.trim())); if (!Object.keys(l).length) { stage.toast('至少回答一題'); return; } s = await rpc('card_sheet_fill', { p_id: id, p_answers: l, p_msg: msg || null }); again = false; ans = { ...s.answers }; stage.toast('已送出回答'); v.redraw(); v.body.scrollTop = 0; });
    const drop = async () => { const own = s.mine; if (!(await stage.confirm({ title: own ? '刪除問卷' : '收回回答', text: own ? '題目與所有人的回答將永久刪除，無法復原。' : '對方將看不到你的回答，無法復原。', ok: own ? '刪除' : '收回', danger: true }))) return; try { await rpc('card_sheet_drop', { p_id: id }); v.ask = null; v.close(); } catch (e) { stage.fail(e); } };
    const share = () => shareCard(stage, { t: 'asks', id }, '', { title: '傳給' });
    v.guard(async () => !s || s.mine || (s.filled && !again) || !Object.values(ans).some((a) => a?.trim()) || stage.confirm({ title: '還沒送出', text: '離開後，已填的回答不會保留。', ok: '離開', danger: true }));
    // 兩個人的回答放在一起：左邊細線是對方
    const pair = (x, l) => h('li', { key: x.id }, h('h3', x.q), l.map(([p, a, no], i) => h('div.as-a', { key: i, class: i && 'other' }, avatar(p, 24), h('p', { class: !a && 'no' }, a || no || '沒有作答'))));
    v.draw(() => {
      if (error) return broken(error, load); if (!s) return waiting(); if (s.gone) { v.foot(); v.right(); return empty({ icon: 'clipboard', title: '看不到這份問卷', text: '可能已收回，或未對你開放。' }); }
      const self = { id: me()?.id, nickname: me()?.nickname, avatar: me()?.avatar };
      if (s.mine) {
        const f = s.fills[at]; v.right(iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [{ icon: 'pencil', label: '編輯', run: () => edit(stage, s, load) }, { icon: 'trash', label: '刪除', bad: true, run: drop }]))); v.foot(btn('傳給朋友', share, { kind: 'main', block: true, icon: 'send' }));
        return [h('header.as-top', { key: 't' }, h('h1', s.title), h('p', s.items.length + ' 題・' + (s.fills.length ? s.fills.length + ' 人填過' : '尚無人填寫'))),
          s.fills.length > 0 && h('div.as-who', { key: 'w', role: 'tablist', 'aria-label': '看誰的回答' }, s.fills.map((x, i) => h('button', { key: x.who.id, role: 'tab', 'aria-selected': i === at, onclick: () => { at = i; v.redraw(); } }, avatar(x.who, 46), h('small.so-clip', name(nameOf(x.who)))))),
          h('ol.as-list', { key: 'l' }, s.items.map((x) => pair(x, f ? [[self, x.a], [f.who, f.answers[x.id]]] : [[self, x.a]])))];
      }
      const form = !s.filled || again; v.right(s.filled && iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [{ icon: 'pencil', label: '修改回答', run: () => { again = true; v.redraw(); } }, { icon: 'undo', label: '收回回答', bad: true, run: drop }]))); v.foot(form ? btn('送出回答', send, { kind: 'main', block: true }) : null);
      return [h('header.as-top', { key: 't' }, h('h1', s.title), h('p', name(nameOf(s.owner)), form ? ' 會看到你的回答' : ' 和你的回答')),
        form ? h('ol.as-list', { key: 'f' }, s.items.map((x) => h('li', { key: x.id }, h('h3', x.q), area({ value: ans[x.id] || '', max: 300, rows: 2, placeholder: '輸入答案', label: x.q, oninput: (t) => { ans[x.id] = t; } })))) : h('ol.as-list', { key: 'l' }, s.items.map((x) => pair(x, [[self, s.answers[x.id]], [s.owner, x.a, '未公開']])))];
    });
    v.on(watch(['cards'], () => { if (s?.mine) load(); }, { live: 180000, poll: 60000 })); load();
  });
}
