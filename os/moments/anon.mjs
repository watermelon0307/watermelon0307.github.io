// 匿名箱。openAnon(stage, {})               我的：收到的信、回答過的、我投出的；沒開過就先說清楚是什麼
//         openAnon(stage, { user | code })   投給別人（從好友頁、對方的動態、專屬連結進來）
//         openAnon(stage, { tab: 'sent' })   直接看我投出的
// 匿名的規則在 supabase/migrations/20270427…：這裡拿到的信只有內容和日期，不要想辦法猜是誰，也不要把送出時間寫出來。
import { h, svg, btn, iconBtn, icon, avatar, list, row, section, area, chips, segmented, switchRow, name, nameOf, empty, waiting, broken, time, css, copy } from '../social/kit.mjs';
import { watch, uuid, minor, rpc } from '../social/net.mjs';
import { pickRooms, sendText } from '../social/share.mjs';
import { go } from '../social/go.mjs';
import { shareLink } from '../social/add.mjs';
import * as D from './data.mjs';
import { body } from './body.mjs';
import { PAPERS, PLEDGE, askMenu, askDo } from './more.mjs';
import { pickAim, tell, lastAim } from './see.mjs';
css(import.meta.url, './compose.css'); css(import.meta.url, './anon.css');

const WHO = { friends: '好友', fof: '好友的好友', link: '知道連結的人' };
const link = (code) => new URL('index.html?ask=' + encodeURIComponent(code), new URL('..', new URL('.', document.baseURI))).href;
const call = (fn, a = {}) => rpc(fn, a);
const day = (d) => time.date(d + 'T12:00:00');
/** 用細線畫的信：一筆翻開的信封、一張露出來的紙 */
const drawn = () => svg('svg', { class: 'mnb-art', viewBox: '0 0 200 130', 'aria-hidden': 'true' }, svg('path', { d: 'M38 58 L100 18 L162 58 V116 H38 Z M38 58 L88 90 M162 58 L112 90 M38 116 L90 84 Q100 78 110 84 L162 116' }), svg('path', { class: 'pp', d: 'M56 70 V34 H144 V70 L108 92 Q100 97 92 92 Z' }), svg('path', { class: 'ht', d: 'M70 48 q6 -5 12 0 t12 0 t12 0 t10 -1 M70 60 q6 -5 12 0 t12 0 t6 -1' }), svg('path', { class: 'ht', d: 'M170 22 q4 8 12 10 q-8 3 -11 11 q-2 -8 -11 -11 q8 -2 10 -10' }));

export function openAnon(stage, o = {}) { return o.code || o.user && o.user !== D.meId() ? openWriteTo(stage, o) : openBox(stage, o); }

// ---------- 投給別人 ----------
function openWriteTo(stage, { user, code }) {
  let b = null, err = null, text = '', busy = false, sent = false; const key = { v: uuid() };
  return stage.push((v) => {
    v.title('匿名投稿'); v.el.classList.add('mnb');
    const load = async () => { try { b = await call('box_of', { p_user: user ?? null, p_code: code ?? null }); if (b.own) { openBox(stage); stage.pop(v); return; } await D.meet([b.user]); err = null; } catch (e) { err = e; } if (v.alive) { v.redraw(); foot(); } };
    v.guard(async () => (text.trim() && !sent ? stage.confirm({ title: '放棄這則投稿？', text: '寫好的內容不會保留。', ok: '放棄', danger: true }) : true));
    const send = async () => { if (busy) return; busy = true; foot(); try { await call('ask_send', { p: { ...(code ? { code } : { user: b.user.id }), text: text.trim(), key: key.v } }); sent = true; b.left -= 1; } catch (e) { stage.fail(e); } busy = false; if (v.alive) { v.redraw(); foot(); } };
    const again = () => { sent = false; text = ''; key.v = uuid(); v.redraw(); foot(); };
    const can = () => b?.live && !b.ban && b.left > 0;
    function foot() { if (!b) return v.foot(); if (sent) return v.foot(b.left > 0 && btn('再寫一則', again), btn('完成', () => v.close(), { kind: 'main', block: b.left <= 0 })); if (!can()) return v.foot(); v.foot(btn(busy ? '投出中' : '匿名投出', send, { kind: 'main', block: true, disabled: busy || !text.trim() })); }
    v.draw(() => {
      if (!b) return err ? (err.code === 'LINK_NOT_FOUND' ? empty({ icon: 'mail', title: '這個匿名箱已關閉', text: '可能換了連結，或不再收信。' }) : broken(err, load)) : waiting();
      if (sent) return h('div.mnb-hi', drawn(), h('h2', '已投出'), h('p', '會在一小時內隨機送達。回覆後可在「我投出的」看到。'), h('button.so-tb', { onclick: () => { openBox(stage, { tab: 'sent' }); } }, '查看我投出的'));
      const who = name(nameOf(b.user)); if (!b.live) return empty({ icon: 'mail', title: ['', who, ' 目前不收匿名信'] });
      if (b.ban) return empty({ icon: 'ban', title: '匿名投稿暫停中', text: '因多次遭檢舉，' + time.date(b.ban) + '後恢復。' });
      if (b.left <= 0) return empty({ icon: 'mail', title: '今天已投滿 3 則', text: '明天可以再寫。', action: { label: '查看我投出的', onclick: () => openBox(stage, { tab: 'sent' }) } });
      return [h('div.mnb-sheet', h('header', avatar(b.user, 40, { plain: true }), h('span', h('small', '給'), h('b', who))), b.title && h('p.ti', b.title), h('textarea', { key: 'text', value: text, maxlength: 300, rows: 6, placeholder: '想說什麼', 'aria-label': '內容', oninput: (e) => { text = e.currentTarget.value; const c = v.inner.querySelector('.mnb-n'); if (c) c.textContent = [...text].length + '/300'; foot(); } }), h('i.mnb-n', [...text].length + '/300')),
        h('p.so-note.mnb-pl', icon('shield', 16), h('span', PLEDGE)), b.few && h('p.so-note.mnb-pl', icon('users', 16), h('span', '對方的好友不多，仍可能從內容猜到是你。'))];
    });
    load();
  });
}

// ---------- 我的匿名箱 ----------
function openBox(stage, { tab = 'new' } = {}) {
  let box = null, err = null; const L = {}; let cut = false;
  return stage.push((v) => {
    v.title('匿名箱'); v.el.classList.add('mnb');
    const fetch = (t, more) => (t === 'sent' ? call('asks_out', { p_before: more ?? null }) : call('asks_in', { p_tab: t, p_before: more ?? null }));
    const load = async () => { const t = cut ? 'cut' : tab; try { const [b, r] = await Promise.all([call('box'), fetch(t)]); if (t === 'sent') await D.meet(r.list.map((x) => x.to)); box = b; L[t] = r; err = null; } catch (e) { err = e; } if (v.alive) { top(); v.redraw(); } };
    const more = stage.run(async () => { const t = cut ? 'cut' : tab, r = await fetch(t, L[t].next); if (t === 'sent') await D.meet(r.list.map((x) => x.to)); L[t] = { ...r, list: [...L[t].list, ...r.list.filter((x) => !L[t].list.some((y) => y.id === x.id))] }; v.redraw(); });
    const top = () => v.right(box?.code ? iconBtn('settings', '設定', () => openSet(stage, box).done.then(load)) : null);
    const open = async (p) => { box = await call('box', { p: { live: true, ...p } }); top(); v.redraw(); load(); };
    const letter = (x) => h('button.mnb-let', { key: x.id, class: [x.new && 'new', x.answer && 'done'], onclick: () => (x.answer ? openDone(stage, x) : openLetter(stage, x)).done.then(load) }, h('p', x.text), x.answer && h('p.re', x.answer), h('small', day(x.day), x.new && h('b', '新'), x.answer && h('span', x.open ? '已公開' : '已回覆')));
    const mine = (x) => h('article.mnb-out', { key: x.id }, h('header', avatar(x.to, 30, { plain: true }), h('b', name(nameOf(D.who(x.to.id)))), h('small', { class: x.answer && 'ok' }, x.answer ? '已回覆' : x.way ? '尚未送達' : '已送達')), h('p', x.text), x.answer && h('p.re', x.answer),
      x.way ? h('button.so-tb', { onclick: stage.run(async () => { await call('ask_undo', { p_id: x.id }); stage.toast('已收回'); await load(); }) }, '收回') : x.post ? h('button.so-tb', { onclick: () => go(stage, 'moment', { id: x.post }) }, '看公開的回答') : x.moment ? h('button.so-tb', { onclick: () => go(stage, 'moment', { id: x.moment }) }, '看問答') : null);
    v.draw(() => {
      if (!box) return err ? broken(err, load) : waiting(); const t = cut ? 'cut' : tab, r = L[t];
      if (!box.code && tab !== 'sent') return h('div.mnb-hi', drawn(), h('h2', '收一封不具名的信'), h('p', '好友可以匿名問你問題，由你決定回不回、公不公開。'), btn('開啟匿名箱', stage.run(() => open()), { kind: 'main' }), h('button.so-tb', { onclick: () => { tab = 'sent'; load(); v.redraw(); } }, '我投出的'));
      const n = r?.n || L.new?.n || {}, body0 = !r ? (err ? broken(err, load) : waiting()) : !r.list.length ? (t === 'sent' ? empty({ icon: 'send', small: true, title: '還沒有投出的信', text: '從好友的資料頁可以匿名投稿。' }) : t === 'done' ? empty({ icon: 'mail-open', small: true, title: '還沒有回答過' }) : t === 'cut' ? empty({ icon: 'filter', small: true, title: '沒有過濾的信' }) : box.live ? empty({ icon: 'mail', small: true, title: '還沒有信', text: box.who === 'link' ? '把連結分享出去，就會收到。' : '', action: { label: '告訴好友', onclick: () => invite(stage, box) } }) : empty({ icon: 'mail', small: true, title: '匿名箱已關閉', text: '重新開啟後才能收信。', action: { label: '開啟', onclick: stage.run(() => open()) } }))
        : [h('div', { class: t === 'sent' ? 'mnb-outs' : 'mnb-lets' }, r.list.map(t === 'sent' ? mine : letter)), r.next && h('div.mnb-more', btn('載入更多', more))];
      return [cut ? h('div.mnb-cut', h('button', { onclick: () => { cut = false; load(); v.redraw(); } }, icon('chevron-left', 18), '已過濾')) : h('div.mnb-tabs', segmented([['new', '收到'], ['done', '已回答'], ['sent', '我投出的']], tab, (x) => { tab = x; v.redraw(); load(); }, { label: '匿名箱' })), body0,
        !cut && tab === 'new' && n.cut > 0 && list(row({ title: '已過濾', value: n.cut + ' 則', onclick: () => { cut = true; v.redraw(); load(); } }))];
    });
    const w = watch(['moment'], load, { first: true }); v.on(() => w.stop?.());
  });
}
/** 告訴好友我開了匿名箱：傳一句話；開放連結的話附上連結 */
async function invite(stage, box) {
  const url = box.who === 'link' && link(box.code), text = (box.title || '我開了匿名箱，想問什麼都可以。') + (url ? '\n' + url : '\n從我的資料頁點「匿名投稿」就能寫。');
  if (url) { const k = await stage.choose({ title: '分享匿名箱', items: [{ id: 'chat', icon: 'send', title: '傳到聊天' }, { id: 'link', icon: 'share', title: '分享連結' }, { id: 'copy', icon: 'copy', title: '複製連結' }] }); if (k === 'link') return shareLink(stage, box.title || '匿名問我', url); if (k === 'copy') { await copy(url); return stage.toast('已複製連結'); } if (!k) return; }
  const to = await pickRooms(stage, { title: '傳給誰' }); if (!to) return; for (const r of to) await sendText(r.id, text); stage.toast('已傳送');
}

// ---------- 一封信：回答 ----------
function openLetter(stage, x) {
  let text = '', step = 'write', look = 0, aim = { ...lastAim() }, circle = null; if (aim.see === 'private') aim = { see: 'friends', see_ids: [] };
  return stage.push((v) => {
    v.title(''); v.el.classList.add('mnb'); v.right(iconBtn('more', '更多', async () => { const k = await stage.choose({ title: '這封信', items: await askMenu(x) }); if (k) { try { if (await askDo(stage, x, k)) { v.ask = null; v.close(); } } catch (e) { stage.fail(e); } } }));
    v.guard(async () => { if (step === 'post') { step = 'write'; v.title(''); v.redraw(); foot(); return false; } return text.trim() ? stage.confirm({ title: '放棄這則回答？', text: '寫好的內容不會保留。', ok: '放棄', danger: true }) : true; });
    const answer = (how, p) => stage.run(async () => { await call('ask_answer', { p_id: x.id, p_text: text.trim(), p_how: how, p: p || {} }); v.ask = null; stage.toast(how === 'post' ? '已發布' : '已回覆'); D.soon(); v.close('ok'); });
    function foot() {
      if (step === 'post') { const t = tell(aim, circle); return v.foot(h('button.mc-aim', { 'aria-label': '誰可以看：' + t.text, onclick: async () => { const a = await pickAim(stage, aim, { ai: false }); if (a) { aim = a; foot(); } } }, icon(aim.see === 'public' ? 'globe' : aim.see === 'private' ? 'lock' : 'eye'), h('span', h('b', t.text)), icon('chevron-right', 16)), btn('發布', (e) => answer('post', { see: aim.see, see_ids: aim.see_ids, look })(e), { kind: 'main', class: 'mc-go' })); }
      const no = !text.trim(); v.foot(btn('只回覆', answer('back'), { disabled: no }), btn('公開回答', () => { step = 'post'; v.title('公開回答'); v.redraw(); foot(); }, { kind: 'main', disabled: no }));
    }
    v.draw(() => (step === 'post' ? [h('div.mc-pad.mnb-pre', body({ id: 0, type: 'anon', text: text.trim(), data: { q: x.text, look }, media: [] })), h('div.mc-pad', chips(PAPERS.map((t, i) => [i, t]), look, (i) => { look = i; v.redraw(); }, { label: '信紙' })), h('p.so-note', '投稿者也看得到回答，但不會顯示他是誰。')]
      : [h('article.mnb-read', h('small', day(x.day)), h('p', x.text)), h('div.mc-pad', area({ key: 'a', value: text, max: 1000, rows: 4, placeholder: '寫下回答', label: '回答', oninput: (t) => { text = t; foot(); } })), h('p.so-note', '「只回覆」僅投稿者看得到。')]));
    foot(); D.circle((c) => { circle = c; }).then((c) => { circle = c; if (v.alive) foot(); }, () => {});
  });
}
function openDone(stage, x) {
  return stage.push((v) => { v.title(''); v.el.classList.add('mnb'); v.right(iconBtn('more', '更多', async () => { const k = await stage.choose({ title: '這封信', items: await askMenu(x) }); if (k) { try { if (await askDo(stage, x, k)) v.close(); } catch (e) { stage.fail(e); } } }));
    v.draw(() => [h('article.mnb-read', h('small', day(x.day)), h('p', x.text)), h('div.mnb-ans', h('small', x.open ? '公開回答' : '只回覆給對方'), h('p', x.answer)), x.post && h('div.mc-pad', btn('查看動態', () => go(stage, 'moment', { id: x.post }), { block: true }))]); });
}

// ---------- 設定 ----------
function openSet(stage, box) {
  let b = box;
  return stage.push((v) => {
    v.title('匿名箱設定'); const put = async (p) => { b = await call('box', { p }); v.redraw(); }, kid = b.protected || minor();
    const who = stage.run(async () => { const k = await stage.choose({ title: '誰可以投稿', value: b.who, text: kid ? '受保護帳號僅開放好友投稿。' : '', items: Object.entries(WHO).filter(([id]) => !kid || id === 'friends').map(([id, title]) => ({ id, title, sub: { fof: '與你有共同好友', link: '收得到陌生人的信' }[id] })) }); if (k && k !== b.who) await put({ who: k }); });
    const title = stage.run(async () => { const t = await stage.ask({ title: '開場白', value: b.title, max: 40, placeholder: '想被問什麼' }); if (t != null) await put({ title: t }); });
    const words = stage.run(async () => { const t = await stage.ask({ title: '自訂過濾字', value: b.words.join('、'), max: 200, multi: true, placeholder: '用、分開', hint: '含有這些字的信會放到「已過濾」，不會通知投稿者。最多 30 個。' }); if (t != null) await put({ words: t.split(/[、,，\n]/).map((x) => x.trim()).filter(Boolean) }); });
    const blocked = stage.run(async () => { let r = await call('ask_blocks'); const l = stage.sheet({ title: '已封鎖的投稿者', body: () => (r.list.length ? [list(r.list.map((x) => row({ key: x.id, title: x.line, sub: time.date(x.at) + '封鎖', end: h('button.so-tb', { onclick: stage.run(async () => { r = await call('ask_blocks', { p_off: x.id }); l.redraw(); }) }, '解除') }))), h('p.so-note', '以當時那封信的開頭表示，不會顯示是誰。')] : empty({ icon: 'ban', small: true, title: '沒有封鎖任何人' })) }); await l.done; b = await call('box'); v.redraw(); });
    v.draw(() => [section('', { tight: true }, list(switchRow({ title: '接受匿名信', on: b.live, onchange: (x) => put({ live: x }) }), row({ title: '誰可以投稿', value: WHO[b.who], onclick: who }), row({ title: '開場白', value: b.title || '未填寫', onclick: title }))),
      b.who === 'link' && b.live && section('專屬連結', { note: '拿到連結的人都能投稿，包括不認識的人。' }, list(row({ title: '分享連結', onclick: () => invite(stage, b) }), row({ title: '更換連結', onclick: stage.run(async () => { if (await stage.confirm({ title: '更換連結？', text: '舊的連結會立即失效。', ok: '更換' })) { await put({ renew: true }); stage.toast('已更換'); } }) }))),
      section('過濾', {}, list(switchRow({ title: '過濾不友善內容', on: b.sift, onchange: (x) => put({ sift: x }) }), row({ title: '自訂過濾字', value: b.words.length ? b.words.length + ' 個' : '未設定', onclick: words }), row({ title: '已封鎖的投稿者', value: b.blocked ? b.blocked + ' 筆' : '無', onclick: blocked }))),
      h('p.so-note', { style: { margin: '14px calc(var(--pad) + 4px) 0' } }, '連結、電話與帳號一律無法投稿。每人每天最多 3 則，檢舉滿 3 次會暫停投稿。')]);
  });
}
