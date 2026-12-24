// 新的朋友：收到與送出的好友申請、陌生訊息收件箱、加好友的驗證問題。
//   openRequests(stage)                 收到的／送出的
//   openStrangers(stage)                陌生訊息：不是好友、也沒有申請，只傳了一句話的人
//   openAsk(stage)                      設定驗證問題（隱私頁也開這個）
//   showRequest(v, 對方編號, 名片)        把一個申請畫在現成的一頁上（名片頁發現對方正在申請我時用）
// 一定要成立的事：
// · 接受之前沒有聊天入口。這裡的一來一往是申請附帶的話，存在申請裡，不進聊天列表、不能傳圖片和連結（伺服器會擋）。
// · 婉拒不告訴對方：對方看到的一直是「等待通過」，直到過期。
import { h, btn, iconBtn, avatar, avatars, row, list, field, input, chips, segmented, empty, waiting, broken, nameOf, name, time, css } from './kit.mjs';
import { rpc, minor, watch, cache, maybe } from './net.mjs';
import { hero, apply, extras, blank, optsOf, befriended, openMutuals, sourceText } from './person.mjs';
import { go } from './go.mjs';
await css(import.meta.url, './requests.css');

const box = cache('requests', 900000);
// 後端還沒更新時少幾個欄位，補成空的；接受申請也退回舊的寫法（備註、標籤之後再設）
const read = async () => { const r = await rpc('requests'); return box.set({ ...r, incoming: r.incoming || [], outgoing: r.outgoing || [], strangers: r.strangers || [] }); };
const respond = (id, opts) => rpc('respond', { p_id: id, p_accept: true, p_opts: opts }).catch((e) => { if (e.code !== 'MISSING') throw e; return rpc('respond', { p_id: id, p_accept: true }); });
const seen = () => maybe(rpc('request_seen'), null).catch(() => {});   // 已經看到了：還沒送出的推播就不用送
/** 換成好友頁。等檔案的時候已經離開了就不打開 */
const friend = async (stage, v, id) => { try { const m = await import('./friend.mjs'); if (v.alive && (await m.openFriend(stage, { id })) && v.alive) stage.pop(v); } catch (e) { console.warn('[social] 好友頁打不開', e); if (v.alive) v.close(); } };
/** 我自己正在處理這一頁（按了接受、加好友）：伺服器的通知先不動它，不然會先收掉再換頁、或疊出兩頁好友；處理完還留著就再對一次 */
const hold = (v, fn, after) => async (...a) => { v.going = true; try { return await fn(...a); } finally { v.going = false; if (v.alive) after(); } };

/** 接受：備註、標籤、分組、權限可以現在填，也可以不填。成為好友回傳 { state, room } */
export async function accept(stage, q) {
  const f = blank(), s = stage.sheet({ title: '接受申請', body: () => extras(stage, f, q.from, () => s.redraw()), foot: btn('接受', stage.run(async () => s.close(await respond(q.id, optsOf(f)))), { kind: 'main', block: true }) });
  const r = await s.done; if (r?.state === 'friend') befriended(stage, r.room); else if (r) stage.toast('申請已過期');
  return r || null;
}
async function decline(stage, q) {
  if (!(await stage.confirm({ title: '婉拒申請？', text: '對方不會收到通知。', ok: '婉拒' }))) return false;
  await rpc('respond', { p_id: q.id, p_accept: false }); stage.toast('已婉拒'); return true;
}
/** 檢舉並封鎖，一步做完 */
async function report(stage, q) {
  let why = '騷擾';
  const s = stage.sheet({ title: '封鎖並檢舉', body: () => [h('p.so-lead', '對方將無法再聯絡你，這些訊息會交給管理員檢查。'), h('div', { style: { marginTop: '16px' } }, chips(['騷擾', '詐騙', '不當內容', '兒少安全', '其他'].map((x) => [x, x]), why, (x) => { why = x; s.redraw(); }, { label: '原因' }))],
    foot: btn('封鎖並檢舉', stage.run(async () => { await rpc('request_report', { p_id: q.id, p_reason: why }); s.close(true); }), { kind: 'bad', block: true }) });
  if ((await s.done) !== true) return false;
  stage.toast('已封鎖並檢舉'); return true;
}

// ---------- 申請裡的話 ----------
const words = (q, mine) => [q.note && { mine, body: q.note, at: q.at }, ...(q.notes || [])].filter(Boolean);
const lastWord = (q, mine) => { const x = words(q, mine).at(-1); return x ? (x.mine ? '我：' : '') + x.body : ''; };
const answered = (q) => !!q.notes?.some((x) => !x.mine);
/** 剩 7 天；最後一天寫小時 */
const remain = (t) => { const h = Math.max(1, Math.ceil((new Date(t) - Date.now()) / 36e5)); return h > 24 ? '剩 ' + Math.ceil(h / 24) + ' 天' : '剩 ' + h + ' 小時'; };
const stateOf = (q) => (q.status === 'pending' ? (q.kind === 'talk' ? (answered(q) ? '已回覆' : '等待回覆') : '等待通過') : q.status === 'accepted' ? '已通過' : '已過期');
const bubble = (m, i, all) => h('div.rq-bub', { key: 'b' + i, class: [m.mine && 'mine', all[i + 1]?.mine === m.mine && 'on'] }, h('p', { 'data-no-hans': '' }, m.body), h('time', time.stamp(m.at)));
/** 一行輸入加送出。f 是 { text } */
const say = (f, placeholder, send, redraw) => h('div.rq-say', { key: 'say' },
  input({ value: f.text, max: 200, placeholder, label: placeholder, enter: 'send', oninput: (t) => { const had = !!f.text.trim(); f.text = t; if (had !== !!t.trim()) redraw(); }, onenter: () => f.text.trim() && send() }),
  iconBtn('send', '傳送', send, { on: !!f.text.trim(), disabled: !f.text.trim() }));

/** 一個申請：q.from 是別人申請我，q.to 是我送出的。同一頁會重畫很多次，打到一半的字留在 v.say */
function draw(v, q, reload) {
  const stage = v.stage, mine = !!q.to, p = mine ? q.to : q.from, f = v.say ||= { text: '' }, live = q.status === 'pending', lines = words(q, mine);
  v.title(mine ? '我的申請' : '好友申請');
  const send = stage.run(async () => { const t = f.text.trim(); if (!t) return; await rpc('request_note', { p_id: q.id, p_body: t }); f.text = ''; await reload(); });
  const again = stage.run(async () => { if (q.source?.by === 'match') { await go(stage, 'match'); if (v.alive) stage.pop(v); return; } const { openPerson } = await import('./person.mjs'); await openPerson(stage, { id: p.id }); if (v.alive) stage.pop(v); });
  if (mine) {
    v.right();
    v.foot(live ? btn('撤回申請', stage.run(async () => { if ((await rpc('request_cancel', { p_id: q.id })).canceled === 0) return reload(); stage.toast('申請已撤回'); v.close(); }), { block: true }) : btn('重新申請', again, { block: true }));
  } else {
    v.right(iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [{ icon: 'ban', label: '封鎖並檢舉', bad: true, run: stage.run(async () => { if (await report(stage, q)) v.close(); }) }])));
    v.foot(btn('婉拒', stage.run(async () => { if (await decline(stage, q)) v.close(); }), { class: 'fit' }),
      btn('接受', stage.run(hold(v, async () => { const r = await accept(stage, q); if (r?.state === 'friend') await friend(stage, v, p.id); else if (r) v.close(); }, reload)), { kind: 'main' }));
  }
  if (p.mutual > 0 && !v.mutuals) maybe(rpc('mutuals', { p_user: p.id }), null).then((r) => { if (r && v.alive) { v.mutuals = r; v.redraw(); } }, () => {});
  const talk = live && !minor() && (!mine || answered(q));   // 對方還沒回之前，申請的人用原本那句就好
  v.draw(() => [hero(p, { stage }),
    h('div.rq-letter', { key: 'letter' },
      h('p.t', { class: !lines.length && 'none', 'data-no-hans': lines.length ? '' : undefined }, lines[0]?.body || '沒有附上訊息'),
      !mine && q.question && h('dl', h('dt', name(q.question)), h('dd', name(q.answer || '沒有回答'))),
      h('time', time.at(q.at))),
    lines.length > 1 && h('div.rq-lines', { key: 'lines' }, lines.slice(1).map(bubble)),
    talk && say(f, lines.length > 1 ? '輸入訊息' : '先回一句話', send, () => v.redraw()),
    list(!mine && q.source?.by && row({ key: 'from', title: '來源', value: name(sourceText(q.source).replace(/^來自/, '')), chevron: false }),
      p.mutual > 0 && row({ key: 'mutual', title: '共同好友', end: h('span.ps-mutual', v.mutuals && avatars(v.mutuals, 26, 3), h('span.so-row-v', p.mutual + ' 位')), chevron: true, onclick: () => openMutuals(stage, p, v.mutuals) }),
      mine && row({ key: 'state', title: '狀態', value: stateOf(q), chevron: false }),
      live && row({ key: 'left', title: '有效期限', value: remain(q.expires), chevron: false }))]);
}
/** 讓這一頁跟著伺服器走：對方撤回就離開、對方通過了就換成好友頁 */
const follow = (v, find) => async () => {
  if (v.going) return; const q = find(await read()); if (!v.alive || v.going) return;
  if (!q) { v.stage.toast('申請已結束'); v.close(); return; }
  if (q.to && q.status === 'accepted') { v.going = true; v.stage.toast('對方通過了申請'); await friend(v.stage, v, q.to.id); return; }
  draw(v, q, follow(v, find));
};
export async function showRequest(v, id, brief) {
  const find = (r) => { const q = r.incoming.find((x) => x.from.id === id); return q && brief ? { ...q, from: { ...q.from, ...brief } } : q; };
  const q = find(await read()); if (!v.alive) return;
  if (!q) throw Object.assign(new Error('申請已處理過'), { code: 'LINK_GONE' });
  const load = follow(v, find); draw(v, q, load); v.on(watch(['list'], load).stop); seen();
}
const openOne = (stage, q) => stage.push((v) => { const load = follow(v, (r) => r[q.to ? 'outgoing' : 'incoming'].find((x) => x.id === q.id)); draw(v, q, load); v.on(watch(['list'], load).stop); });

// ---------- 新的朋友 ----------
const STEP = 40;
export function openRequests(stage) {
  let data = box.get(), error = null, tab = 'in', n = STEP;
  return stage.push((v) => {
    v.title('新的朋友').right(iconBtn('shield-check', '驗證問題', () => openAsk(stage)), iconBtn('user-plus', '新增好友', () => go(stage, 'add')));
    const load = async () => { try { data = await read(); error = null; if (data.incoming.length) seen(); } catch (e) { if (!data || e.code === 'MISSING') { data = null; error = e; } } if (v.alive) v.redraw(); };
    const take = (q) => stage.run(async () => { const r = await accept(stage, q); if (r) { data = { ...data, incoming: data.incoming.filter((x) => x.id !== q.id) }; v.redraw(); load(); } });
    const more = (all) => all.length > n && h('div', { key: 'more', style: { textAlign: 'center' } }, btn('顯示更多', () => { n += STEP; v.redraw(); }, { kind: 'text' }));
    const sent = (q) => row({ key: q.id, person: q.to, title: name(q.to.nickname), sub: name(q.kind === 'talk' ? lastWord(q, true) : q.note || q.to.handle), value: stateOf(q), chevron: false, class: q.status !== 'pending' && 'rq-past',
      onclick: () => (q.kind === 'talk' && q.status === 'pending' ? openTalk(stage, q) : q.status === 'accepted' || q.to.state === 'friend' ? go(stage, 'person', { id: q.to.id }) : openOne(stage, q)) });
    const got = (q) => h('div.so-row.person.rq-req', { key: q.id }, h('button', { onclick: () => openOne(stage, q) }, avatar(q.from, 44), h('span.so-row-x', h('b', h('span.so-clip', name(nameOf(q.from)))), h('small', name(lastWord(q) || sourceText(q.source))))), btn('接受', take(q), { small: true, kind: 'soft', label: '接受 ' + q.from.nickname }));
    v.draw(() => {
      if (!data) return error ? broken(error, load) : waiting();
      const seg = segmented([['in', '收到的'], ['out', '送出的']], tab, (x) => { tab = x; n = STEP; v.body.scrollTop = 0; v.redraw(); }, { name: 'requests', label: '收到或送出', key: 'seg' }), S = data.strangers;
      if (tab === 'out') return [seg, data.outgoing.length ? list(data.outgoing.slice(0, n).map(sent)) : empty({ key: 'none', icon: 'send', title: '還沒有送出申請' }), more(data.outgoing)];
      const door = list(row({ key: 'strangers', icon: 'inbox', tone: 't7', title: '陌生訊息', value: S.length ? '' : '無', badge: S.length, onclick: () => openStrangers(stage) }));
      return [seg, S.length > 0 && door, data.incoming.length ? list(data.incoming.slice(0, n).map(got)) : empty({ key: 'none', icon: 'user-check', title: '沒有新的申請', action: { label: '新增好友', onclick: () => go(stage, 'add') } }), more(data.incoming), !S.length && door];
    });
    v.on(watch(['list'], load, { first: true }).stop); v.onShow(load);
  });
}

// ---------- 陌生訊息 ----------
export function openStrangers(stage) {
  let data = box.get(), error = null;
  return stage.push((v) => {
    v.title('陌生訊息');
    const load = async () => { try { data = await read(); error = null; if (data.strangers.length) seen(); } catch (e) { if (!data || e.code === 'MISSING') { data = null; error = e; } } if (v.alive) v.redraw(); };
    v.draw(() => {
      if (!data) return error ? broken(error, load) : waiting();
      if (!data.strangers.length) return empty({ icon: 'inbox', title: '沒有陌生訊息', action: { label: '隱私設定', kind: 'ghost', onclick: () => go(stage, 'privacy') } });
      return [list(data.strangers.map((q) => row({ key: q.id, person: q.from, title: name(q.from.nickname), sub: name(lastWord(q)), value: time.stamp(words(q).at(-1)?.at || q.at), chevron: false, onclick: () => openTalk(stage, q) }))),
        h('p.so-note', { key: 'note', style: { margin: '12px 24px 0' } }, '對方最多傳三句，不能傳圖片與連結')];
    });
    v.on(watch(['list'], load, { first: true }).stop); v.onShow(load);
  });
}
/** 名片上再按一次「打招呼」：對方還沒回的那一段接著說（伺服器一個人只留一段，再開一段會被當成重複、丟掉）。沒說過是 false */
export async function goOn(stage, id) { const q = (await read()).outgoing.find((x) => x.kind === 'talk' && x.status === 'pending' && x.to.id === id); if (q) openTalk(stage, q); return !!q; }
/** 和還不是好友的人說話。q.from＝對方找我，q.to＝我找對方 */
function openTalk(stage, q) {
  const mine = !!q.to, side = mine ? 'outgoing' : 'strangers', f = { text: '' };
  return stage.push((v) => {
    const p = () => (mine ? q.to : q.from), down = () => requestAnimationFrame(() => { v.body.scrollTop = v.body.scrollHeight; });
    v.title(name(p().nickname), { sub: '還不是好友' });
    let turned = null;   // 正在看的時候對方改成好友申請：同一頁換成申請，打到一半的字留著
    const load = async () => {
      if (turned) return turned(); if (v.going) return;
      const r = await read(), next = r[side].find((x) => x.id === q.id), asked = !mine && r.incoming.find((x) => x.id === q.id); if (!v.alive || v.going || turned) return;
      if (asked) { v.say = f; turned = follow(v, (x) => x.incoming.find((y) => y.id === q.id)); draw(v, asked, turned); stage.toast('對方想加你為好友'); seen(); return; }
      if (!next || next.status === 'accepted') { stage.toast(next || r.outgoing.some((x) => x.to.id === p().id && x.status === 'accepted') ? '你們是好友了' : '這段對話已結束'); v.close(); return; }
      const more = words(next).length !== words(q).length; q = next; redraw(); if (more) down();
    };
    const send = stage.run(async () => { const t = f.text.trim(); if (!t) return; await rpc('request_note', { p_id: q.id, p_body: t }); f.text = ''; await load(); });
    const add = stage.run(hold(v, async () => {
      const r = await apply(stage, p()); if (!r) return;
      if (r.state === 'friend') { befriended(stage, r.room); await friend(stage, v, p().id); } else stage.toast(r.state === 'not_found' ? '對方暫不接受申請' : '申請已送出');
    }, load));
    const bad = stage.run(async () => { if (await report(stage, q)) v.close(); });
    v.right(iconBtn('user-plus', '加好友', add), iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, mine
      ? [{ icon: 'undo', label: '撤回訊息', run: stage.run(async () => { await rpc('request_cancel', { p_id: q.id }); v.close(); }) }]
      : [{ icon: 'trash', label: '刪除對話', run: stage.run(async () => { await rpc('respond', { p_id: q.id, p_accept: false }); v.close(); }) }, { icon: 'ban', label: '封鎖並檢舉', bad: true, run: bad }])));
    const redraw = () => { foot(); v.redraw(); };
    const foot = () => {
      const used = words(q, mine).filter((x) => x.mine).length, full = mine && !answered(q) && used >= 3;
      v.foot(minor() ? null : full ? h('p.rq-wait', '等待對方回覆') : say(f, '輸入訊息', send, redraw));
    };
    v.draw(() => [!(mine && answered(q)) && h('p.rq-rule', { key: 'rule' }, mine ? '對方回覆前最多傳三句' : '回覆即可繼續對話，不會成為好友'), h('div.rq-lines.talk', { key: 'lines' }, words(q, mine).map(bubble)),
      !mine && !words(q).some((x) => x.mine) && h('div.rq-pick', { key: 'pick' }, btn('封鎖並檢舉', bad, { small: true, kind: 'bad' }), btn('加好友', add, { small: true, kind: 'soft' }))]);
    foot(); v.on(watch(['list'], load).stop); seen();
  });
}

// ---------- 驗證問題 ----------
/** 別人加我好友時要先回答的問題。不填答案＝答案寫在申請裡由我自己看；填了＝答對才送得出來（伺服器只存雜湊） */
export function openAsk(stage) {
  let q = '', a = '', had = false, exact = false, ready = false, err = '';
  const s = stage.sheet({ title: '驗證問題', body: () => (ready ? [
    field('問題', input({ value: q, max: 40, placeholder: '例：我們在哪認識？', oninput: (t) => { q = t; if (err) { err = ''; s.redraw(); } } }), { key: 'q', error: err }),
    field('答案（選填）', input({ value: a, max: 60, placeholder: exact ? '已設定' : '輸入答案', oninput: (t) => { a = t; } }), { key: 'a', hint: exact ? '留空則沿用原答案' : '填了答案，答對才能申請' })] : waiting()) });
  const save = stage.run(async () => {
    if (!q.trim()) { err = '還沒填問題'; s.redraw(); return; }
    if (exact && !a.trim() && q.trim() !== had) { err = '換了問題，請重新輸入答案'; s.redraw(); return; }
    if (exact && !a.trim()) { s.close(true); return; }   // 沒有改
    await rpc('ask', { p_question: q.trim(), p_answer: a.trim() }); stage.toast('已儲存'); s.close(true);
  });
  const drop = stage.run(async () => { await rpc('ask', { p_question: '', p_answer: '' }); stage.toast('已移除驗證問題'); s.close(true); });
  rpc('privacy').then((x) => { q = had = x.ask?.q || ''; exact = !!x.ask?.exact; ready = true; s.redraw(); s.foot(had && btn('移除', drop, { class: 'fit' }), btn('儲存', save, { kind: 'main' })); }, (e) => { s.close(); stage.fail(e); });
  return s.done;
}
