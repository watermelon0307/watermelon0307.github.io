// 共同動態：一個人發起，受邀的好友各自放照片、寫一句話，同意了才一起發。
//   openJoint(stage, {})            發起新的（{ text } 帶進來的字）
//   openJoint(stage, { id })        一份：發起人看進度並發布；受邀的人寫自己的一段、同意或不參加
//   openJoint(stage, { list:true }) 我的共同動態：等我回的、進行中的、發過的
// 誰看得到：每位作者都開放的人（伺服器取最嚴的）。任何一位隨時可以退出，內容馬上刪掉。
import { h, btn, iconBtn, icon, avatar, avatars, list, row, section, area, name, nameOf, empty, waiting, broken, time, css } from '../social/kit.mjs';
import { watch, uuid } from '../social/net.mjs';
import { mediaURL } from '../social/media.mjs';
import { pickFriends } from '../social/share.mjs';
import { go } from '../social/go.mjs';
import * as D from './data.mjs';
import { body } from './body.mjs';
import { photos, upload } from './media.mjs';
import { pickAim, tell, lastAim } from './see.mjs';
css(import.meta.url, './compose.css'); css(import.meta.url, './joint.css');

const SAY = { in: '已同意', asked: '等待回覆', no: '不參加' };
const RULE = '每位作者都開放的好友才看得到。', MAX = 4;
const get = async (id) => { const j = await D.call('joint', { p_id: id }, false); await D.meet(j.people); return j; };
const names = (l) => { const n = l.map((p) => nameOf(p)); return n.length > 2 ? n[0] + '等 ' + n.length + ' 人' : n.join('、'); };
/** 我的照片：最多四張，可以加、可以拿掉 */
function shots(stage, files, change) {
  const url = (f) => Promise.resolve(f.src || mediaURL(f.id));
  return h('div.mj-pics', files.map((f, i) => h('span.mj-pic', { key: f.key || f.id }, h('img', { alt: '第 ' + (i + 1) + ' 張', ref: (el) => { if (el.__of === f) return; el.__of = f; url(f).then((u) => { el.src = u; }, () => {}); } }), h('button', { 'aria-label': '移除第 ' + (i + 1) + ' 張', onclick: () => { files.splice(i, 1); change(); } }, icon('x', 15)))),
    files.length < MAX && h('button.mj-add', { key: 'add', class: !files.length && 'one', onclick: stage.run(async () => { const got = await photos(MAX - files.length); if (got.length) { files.push(...got); change(); } }) }, icon('image-plus'), !files.length && h('span', '加入照片')));
}
/** 改我這一段給誰看（發布之後也可以） */
export async function changeAim(stage, id) {
  const j = await get(id), a = await pickAim(stage, j.aim || { see: 'friends' }, { ai: false, ok: '儲存' }); if (!a) return;
  if (a.see === 'private') { stage.toast('共同動態不能僅自己可見'); return; }
  await D.call('joint_part', { p_id: id, p: { see: a.see, see_ids: a.see_ids } }, false); stage.toast('可見範圍已更新'); D.soon();
}
export async function leave(stage, id) {
  if (!await stage.confirm({ title: '退出這則共同動態？', text: '你的照片與文字會立即刪除，無法復原。其他人的內容會保留。', ok: '退出', danger: true })) return false;
  await D.call('joint_leave', { p_id: id }, false); stage.toast('已退出，內容已刪除'); D.soon(); return true;
}

export function openJoint(stage, { id, text = '', list: all } = {}) { return all ? openList(stage) : id ? openOne(stage, id) : openNew(stage, { text }); }

// ---------- 發起、修改 ----------
function openNew(stage, { text = '', j } = {}) {
  const mine = j?.people.find((p) => p.id === D.meId()), d = { text: j ? j.text || '' : text, files: (mine?.media || []).map((f) => ({ ...f })), people: j ? j.people.filter((p) => p.id !== D.meId() && p.state !== 'no').map((p) => p.id) : [] }, fixed = new Set(j ? j.people.filter((p) => p.state === 'in').map((p) => p.id) : []);
  let aim = j?.aim || { ...lastAim() }, circle = null, busy = 0; if (aim.see === 'private') aim = { see: 'friends', see_ids: [] }; const key = j?.id || uuid();
  return stage.push((v) => {
    v.title(j ? '編輯' : '共同動態'); v.el.classList.add('mc', 'mj');
    const had = JSON.stringify([d.text, d.files.length, d.people]); v.guard(async () => (busy ? false : JSON.stringify([d.text, d.files.length, d.people]) === had ? true : stage.confirm({ title: '放棄這份內容？', text: '尚未送出的內容不會保留。', ok: '放棄', danger: true })));
    const ch = () => { v.redraw(); foot(); }, who = () => d.people.map((k) => circle?.friends.find((f) => f.id === k) || D.who(k));
    const pick = stage.run(async () => { const r = await pickFriends(stage, { title: '一起發的好友', value: d.people, max: 8, ok: '選好了' }); if (r) { d.people = [...new Set([...fixed].filter((k) => k !== D.meId()).concat(r))]; ch(); } });
    const send = async () => {
      if (busy) return; busy = .02; foot();
      try { const media = await upload(d.files, (p) => { busy = Math.max(.02, p); foot(); }), r = await D.call('joint_save', { p: { id: key, text: d.text.trim(), media, people: d.people, see: aim.see, see_ids: aim.see_ids } }, false); v.ask = null; busy = 0; await D.meet(r.people); stage.toast(j ? '已更新，等待重新同意' : '已送出邀請'); if (j) v.close(r); else { openOne(stage, r.id); stage.pop(v); } } catch (e) { busy = 0; foot(); stage.fail(e); }
    };
    function foot() { const t = tell(aim, circle); v.foot(h('button.mc-aim', { 'aria-label': '誰可以看：' + t.text, onclick: async () => { const a = await pickAim(stage, aim, { ai: false }); if (a?.see === 'private') { stage.toast('共同動態不能僅自己可見'); return; } if (a) { aim = a; foot(); } } }, icon(aim.see === 'public' ? 'globe' : 'eye'), h('span', h('b', t.text)), icon('chevron-right', 16)), btn(busy ? '傳送中' : j ? '儲存' : '送出邀請', send, { kind: 'main', class: 'mc-go', disabled: !!busy || !d.people.length || !d.text.trim() && !d.files.length })); }
    v.draw(() => [h('textarea.mc-text', { key: 'text', value: d.text, maxlength: 1000, rows: 1, placeholder: '一起做了什麼', 'aria-label': '內容', ref: (el) => requestAnimationFrame(() => fit(el)), oninput: (e) => { d.text = e.currentTarget.value; fit(e.currentTarget); foot(); } }), shots(stage, d.files, ch),
      list(row({ title: '一起發的好友', wrap: true, value: d.people.length ? null : '選擇好友', end: d.people.length ? h('span.mj-who', avatars(who(), 28, 5)) : null, onclick: pick, chevron: true })), h('p.so-note', RULE + (j ? '修改後需重新同意。' : '好友同意後才會出現在動態裡。'))]);
    D.circle((c) => { circle = c; if (v.alive) ch(); }).then((c) => { circle = c; if (v.alive) ch(); }, () => {}); foot();
  });
}
const fit = (el) => { if (!el.isConnected) return; el.style.height = 'auto'; el.style.height = el.scrollHeight + 2 + 'px'; };

// ---------- 一份 ----------
function openOne(stage, id) {
  let j = null, err = null, my = null, aim = null, circle = null, busy = false, dirty = false;
  return stage.push((v) => {
    v.title('共同動態'); v.el.classList.add('mj');
    const me = () => j.people.find((p) => p.id === D.meId()), own = () => j.own;
    const take = (x) => { j = x; err = null; if (!dirty) { my = { text: me()?.text || '', files: (me()?.media || []).map((f) => ({ ...f })) }; aim = x.aim; } if (v.alive) { v.redraw(); foot(); top(); } };
    const load = async () => { try { const x = await get(id); if (x.moment) { v.ask = null; go(stage, 'moment', { id: x.moment }); setTimeout(() => stage.pop(v), 500); return; } take(x); } catch (e) { err = e; if (e.code === 'LINK_NOT_FOUND') j = null; if (v.alive) { v.redraw(); foot(); top(); } } };
    const act = (fn, a) => D.call(fn, a, false);
    const top = () => v.right(j && iconBtn('more', '更多', more));
    const more = async () => { const k = await stage.choose({ title: '共同動態', items: own() ? [{ id: 'edit', icon: 'edit', title: '編輯與邀請' }, { id: 'drop', icon: 'trash', title: '取消這份', bad: true }] : [me()?.state !== 'asked' && { id: 'leave', icon: 'log-out', title: '退出', bad: true }, { id: 'no', icon: 'x', title: '不參加', bad: true }].filter(Boolean).slice(0, 1) });
      try { if (k === 'edit') { const r = await openNew(stage, { j }).done; if (r) take(r); } if (k === 'drop' && await stage.confirm({ title: '取消這份共同動態？', text: '所有人的照片與文字都會刪除，無法復原。', ok: '刪除', danger: true })) { await act('joint_drop', { p_id: id }); v.ask = null; stage.toast('已取消'); v.close(); } if (k === 'leave' && await leave(stage, id)) { v.ask = null; v.close(); } if (k === 'no') await decline(); } catch (e) { stage.fail(e); } };
    const decline = async () => { if (!await stage.confirm({ title: '不參加？', text: '你在這裡加入的內容會刪除，發起人會看到你不參加。', ok: '不參加' })) return; await act('joint_part', { p_id: id, p: { ok: false } }); v.ask = null; stage.toast('已回覆'); v.close(); };
    const say = async () => { if (busy) return; busy = true; foot(); try { const media = await upload(my.files, () => {}); const r = await act('joint_part', { p_id: id, p: { text: my.text.trim(), media, see: aim.see, see_ids: aim.see_ids, ok: true, rev: j.rev } }); dirty = false; await D.meet(r.people); take(r); stage.toast('已同意，等待發布'); } catch (e) { stage.fail(e); await load(); } busy = false; foot(); };
    const publish = stage.run(async () => {
      const wait = j.people.filter((p) => p.state === 'asked'); if (wait.length && !await stage.confirm({ title: '先發布？', text: names(wait) + ' 尚未同意，不會出現在這則動態裡，也無法再加入。', ok: '發布' })) return;
      const m = await D.call('joint_send', { p_id: id, p_now: wait.length > 0 }); stage.toast('已發布'); D.soon(); w.stop?.(); v.ask = null; await go(stage, 'moment', { id: m.id }); stage.pop(v);
    });
    const ready = () => j.people.filter((p) => p.state === 'in' && p.id !== D.meId()).length;
    function foot() {
      if (!j) return v.foot(); if (own()) { const w = j.people.filter((p) => p.state === 'asked').length; return v.foot(btn(!ready() ? '等待好友同意' : w ? '先發布' : '發布', publish, { kind: 'main', block: true, disabled: !ready() })); }
      const agreed = me()?.state === 'in'; v.foot(!agreed && btn('不參加', stage.run(decline)), btn(busy ? '傳送中' : agreed ? '更新內容' : '同意一起發', say, { kind: 'main', block: agreed, disabled: busy || agreed && !dirty }));
    }
    const touch = () => { dirty = true; v.redraw(); foot(); };
    const part = (p) => { const L = p.media || []; return h('article.mj-one', { key: p.id }, h('header', avatar(p, 36, { plain: true }), h('b', name(nameOf(p))), p.id === j.by ? h('small', '發起人') : h('small', { class: p.state }, p.state === 'in' && icon('check', 14), SAY[p.state])),
      p.text && h('p', p.text), L.length > 0 && h('div.mj-row', { class: 'n' + Math.min(4, L.length) }, L.map((f, i) => h('button', { key: f.id, 'aria-label': '看第 ' + (i + 1) + ' 張', onclick: () => stage.viewer(L.map((x) => ({ src: () => mediaURL(x.id) })), i) }, h('img', { alt: '', ref: (el) => { if (!el.__on) { el.__on = 1; mediaURL(f.id).then((u) => { el.src = u; }, () => {}); } } }))))); };
    v.draw(() => {
      if (!j) return err ? (err.code === 'LINK_NOT_FOUND' ? empty({ icon: 'users', title: '這份共同動態已不在了', text: '可能已發布、取消，或你已退出。' }) : broken(err, load)) : waiting();
      const others = j.people.filter((p) => p.id !== j.by && (own() || p.id !== D.meId())), boss = j.people.find((p) => p.id === j.by) || { id: j.by };
      return [j.text && h('p.mj-say', j.text), h('div.mj-all', part(boss), others.map(part)),
        !own() && section('我的部分', {}, h('div.mj-my', area({ value: my.text, max: 200, rows: 2, placeholder: '寫一句話', label: '我的一句話', oninput: (t) => { my.text = t; if (!dirty) { dirty = true; } foot(); } }), shots(stage, my.files, touch)),
          list(row({ title: '我的可見範圍', value: tell(aim, circle).text, onclick: async () => { const a = await pickAim(stage, aim, { ai: false }); if (a?.see === 'private') return stage.toast('共同動態不能僅自己可見'); if (a) { aim = a; touch(); } } }))),
        h('p.so-note', own() ? RULE + '好友可以隨時退出。' : RULE + '發布後仍可退出，內容會一併刪除。')];
    });
    const w = watch(['moment'], load, { first: true }); v.on(() => w.stop?.()); v.guard(async () => (dirty && !busy ? stage.confirm({ title: '放棄這份內容？', text: '尚未送出的內容不會保留。', ok: '放棄', danger: true }) : !busy));
    D.circle((c) => { circle = c; }).then((c) => { circle = c; if (v.alive && j) v.redraw(); }, () => {});
  });
}

// ---------- 全部 ----------
function openList(stage) {
  let L = null, err = null;
  return stage.push((v) => {
    v.title('共同動態'); v.right(iconBtn('plus', '發起共同動態', () => openNew(stage)));
    const load = async () => { try { const r = await D.call('joints', {}, false); for (const j of r.list) await D.meet(j.people); L = r.list; err = null; } catch (e) { err = e; } if (v.alive) v.redraw(); };
    const sub = (j) => { if (j.moment) return time.date(j.at) + '發布'; if (!j.own && j.mine === 'asked') return nameOf(D.who(j.by)) + ' 邀請你一起發'; const n = j.people.filter((p) => p.state === 'asked').length; return n ? n + ' 位尚未同意' : j.own ? '可以發布了' : '等待發布'; };
    const one = (j) => row({ key: j.id, lead: h('span.mj-faces', avatars(j.people, 26, 3)), title: j.text || names(j.people), sub: sub(j), wrap: false, onclick: () => (j.moment ? go(stage, 'moment', { id: j.moment }) : openOne(stage, j.id)) });
    v.draw(() => { if (!L) return err ? broken(err, load) : waiting(); if (!L.length) return empty({ icon: 'users', title: '和好友一起發一則', text: '每個人放自己的照片，各寫一句話。', action: { label: '發起共同動態', onclick: () => openNew(stage) } });
      const ask = L.filter((j) => !j.moment && !j.own && j.mine === 'asked'), on = L.filter((j) => !j.moment && !ask.includes(j)), done = L.filter((j) => j.moment);
      return [ask.length > 0 && section('等你回覆', {}, list(ask.map(one))), on.length > 0 && section('進行中', {}, list(on.map(one))), done.length > 0 && section('已發布', {}, list(done.map(one)))]; });
    const w = watch(['moment'], load, { first: true }); v.on(() => w.stop?.());
  });
}
