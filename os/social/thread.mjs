// 訊息串：一則訊息和它底下所有的回覆。最上面那一則是整串的開頭，字大一點；下面一則一則用細線隔開，最底下直接回。
//   openThread(stage, { room, id })      id 是第一則或其中任何一則回覆都可以
import { h, icon, iconBtn, avatar, name, pic, waiting, broken, copy, area, btn, time } from './kit.mjs';
import { rpc, me, pid, uuid, watch } from './net.mjs';
import { faces } from './media.mjs';
import { style, prose, sticker, bytes, hold, messagePic, toMessage } from './chatkit.mjs';
import { CARDS, linkCard } from '../link/cards.mjs';
import { bundleCard } from './bundle.mjs';

const drafts = new Map();   // 打到一半先回去看聊天，再進來字還在

export async function openThread(stage, o) {
  await style(); const text = await prose();
  return stage.push((v) => {
    let d = null, error = null, older = false, room = null, words = drafts.get(o.id) || '', sending = []; const people = new Map();
    const who = (m) => (m.kind === 'bot' ? { id: m.meta?.key || m.sender, nick: m.meta?.name || '角色' } : m.sender === pid() ? { ...me(), nick: '我' } : people.get(m.sender) || { id: m.sender, nick: '群友' });
    const meet = async () => { if (room) return; room = await rpc('room', { p_room: o.room }); const all = [...(room.members || []), room.peer].filter(Boolean); await faces.fill(all).catch(() => {}); for (const p of all) people.set(p.id, p); };
    const load = async () => {
      error = null;
      try { const [r] = await Promise.all([rpc('thread', { p_room: o.room, p_id: o.id }), meet()]); if (!v.alive) return; const low = r.replies[0]?.id; r.replies = [...(d?.replies || []).filter((m) => low && m.id < low), ...r.replies]; r.more = d && d.replies.length && d.replies[0].id < low ? d.more : r.more; d = r; } catch (e) { error = d ? null : e; if (d) throw e; }
      v.redraw();
    };
    const back = async () => { older = true; v.redraw(); try { const r = await rpc('thread', { p_room: o.room, p_id: o.id, p_before: d.replies[0].id }); if (!v.alive) return; d.replies = [...r.replies, ...d.replies]; d.more = r.more; } catch (e) { stage.fail(e); } older = false; v.redraw(); };

    // ---------- 一則的內容 ----------
    const said = (m) => {
      const t = m.meta || {};
      if (m.kind === 'image' || (m.kind === 'asset' && /^image\//.test(t.mime))) return pic(() => messagePic(m), { key: 'p' + m.id, class: 'ch-shot', ratio: Math.max(.6, Math.min(2.4, (t.w || 4) / (t.h || 3))), alt: '看圖片', onclick: () => stage.viewer([{ src: () => messagePic(m) }]) });
      if (m.kind === 'sticker') { const e = sticker(t.id); return e ? h('p.emo', { role: 'img', 'aria-label': '表情' }, e) : t.img ? h('img.ch-stk', { src: t.img, alt: '表情' }) : h('p.quiet', t.name || '表情'); }
      if (m.kind === 'asset') return h('p.quiet', icon('file', 16), h('span.fn', { 'data-no-hans': '' }, t.name || '檔案'), h('small', bytes(t.size)));
      if (m.kind === 'voice') return h('p.v', icon('mic', 15), h('span', m.body));
      if (m.kind === 'card' && t.card?.t === 'bundle') return h('button.ch-inset', { onclick: () => import('./go.mjs').then((x) => x.go(stage, 'bundle', { id: t.card.id })) }, bundleCard(t.card));
      if (m.kind === 'card' && CARDS[t.card?.t]) return linkCard(t.card, stage);
      return text.say(m.body, { act: m.kind === 'bot' });
    };
    const tools = (m) => hold((el) => stage.menu(el.querySelector('time') || el, [{ icon: 'arrow-up-right', label: '在聊天裡看', run: () => toMessage(o.room, m.id) }, m.body && { icon: 'copy', label: '複製', run: async () => stage.toast((await copy(m.body)) ? '複製好了' : '這個瀏覽器不讓複製') }]));
    const reply = (m) => { const p = who(m), deep = m.reply && m.reply !== d.id && m.ref; return h('li', { key: m.id, ...tools(m) }, avatar(p, 32), h('div.x', h('p.w', h('b', name(p.remark || p.nick || p.nickname)), m.kind === 'bot' && h('i', 'AI'), h('button', { 'aria-label': '在聊天裡看這一則', onclick: () => toMessage(o.room, m.id) }, h('time', time.dayKey(m.at) === time.dayKey(d.root?.at || Date.now()) ? time.clock(m.at) : time.at(m.at)))), deep && h('p.q', name(m.ref.name), h('span.so-clip', m.ref.text)), h('div.say', { 'data-no-hans': '' }, said(m)), m.edited && h('small.ed', '已編輯'))); };
    const lead = (m) => { const p = who(m); return h('header.lead', { key: 'lead', ...tools(m) }, h('p.w', avatar(p, 32), h('b', name(p.remark || p.nick || p.nickname)), h('time', time.at(m.at))), h('div.say', { 'data-no-hans': '' }, said(m))); };

    // ---------- 回覆 ----------
    const send = async (x) => {
      x.err = ''; v.redraw();
      try { await rpc('send', { p_room: o.room, p_kind: 'text', p_body: x.body, p_meta: { reply: d.root ? d.id : d.replies.at(-1)?.id }, p_client_id: x.cid }); await load().catch(() => {}); sending = sending.filter((y) => y !== x); v.redraw(); down(); } catch (e) { x.err = e.message || '沒送出去'; v.redraw(); }
    };
    const go = () => { const body = words.trim(); if (!body || !d) return; words = ''; drafts.delete(o.id); foot(); const x = { cid: uuid(), body }; sending.push(x); send(x); down(); };
    const down = () => requestAnimationFrame(() => { if (v.alive) v.body.scrollTo({ top: v.body.scrollHeight, behavior: 'smooth' }); });
    // 按送出的時候焦點留在輸入框，手機的鍵盤才不會一直收起來又跳出來
    const foot = () => v.foot(h('div.ch-reply', { key: 'reply' }, area({ value: words, max: 2000, rows: 1, tall: 120, placeholder: '回覆這一串', label: '回覆', oninput: (t) => { words = t; drafts.set(o.id, t); foot(); } }), h('button.go', { 'aria-label': '送出', disabled: !words.trim(), onpointerdown: (e) => e.preventDefault(), onclick: go }, icon('arrow-up', 20))));

    v.title('訊息串'); v.right(iconBtn('arrow-up-right', '在聊天裡看', () => d && toMessage(o.room, d.id)));
    v.draw(() => {
      if (error) { v.foot(); return broken(error, load); } if (!d) return waiting(); if (!v.f) foot();
      return h('article.ch-thread', { key: 'th' }, d.root ? lead(d.root) : h('p.gone', { key: 'lead' }, '開頭那一則已經看不到了'),
        h('p.count', { key: 'n' }, h('span', d.n ? (d.n > 99 ? '99+' : d.n) + ' 則回覆' : '還沒有人回')),
        d.more && btn(older ? '載入中…' : '更早的回覆', back, { key: 'more', kind: 'text', small: true, disabled: older }),
        h('ol', { key: 'list' }, d.replies.map(reply), sending.map((x) => h('li.wait', { key: x.cid }, avatar(me(), 32), h('div.x', h('p.w', h('b', '我'), h('time', x.err ? '' : '傳送中')), h('div.say', h('p.ch-p', x.body)), x.err && h('p.err', { role: 'alert' }, x.err, h('button', { onclick: () => send(x) }, '再送一次')))))));
    });
    load();
    v.on(watch(['room'], load));
  });
}
