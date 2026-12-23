// 別人給的連結、二維碼、卡片打開來：一張邀請函。要審核的群，撕線底下是回函，寫完送出就蓋章等著；不用審核的直接進去。
//   go(stage, 'join', { code })          沒給 code 就先讓人輸入
import { h, iconBtn, btn, area, waiting, broken, nameOf, time } from './kit.mjs';
import { rpc, prefs, watch } from './net.mjs';
import { chat } from './person.mjs';
import { go } from './go.mjs';
import { style, seal } from './group/core.mjs';
import { letter, blank } from './group/letter.mjs';

const DRAFT = 'draft:join';
/** 每一種狀態蓋什麼章、底下一句話 */
const STAMP = { wait: ['等待審核', 't0'], in: ['已經加入', 't2'], full: ['人數已滿', 't7'], closed: ['暫不開放', 't7'], guard: ['暫不開放', 't7'] };
const WHY = { wait: '管理的人同意之後會通知你。', full: (d) => d.cap + ' 個人都滿了，等有人離開再來。', closed: '現在不能加入這個群。', guard: '你的帳號有保護，只能加入好友邀請的群。' };

export async function openJoin(stage, { code } = {}) {
  await style(); if (!code) return ask(stage);
  const kept = prefs.peek(DRAFT, null); let d = null, lost = null, text = kept?.code === code ? kept.text : '', err = '', fresh = false;
  return stage.push((v) => {
    v.title('邀請函');
    const load = async () => { try { const r = await rpc('join_look', { p_code: code }); if (d && d.state !== r.state) fresh = true; d = r; lost = null; } catch (e) { lost = e; if (!d) { v.redraw(); return; } throw e; } v.redraw(); };
    v.on(watch(['group', 'room'], load, { first: true, poll: 40000 }).stop);
    const enter = stage.run(async () => {
      if (d.review && d.question && !text.trim()) { err = '先回答問題再送出。'; v.redraw.now(); v.inner.querySelector('textarea')?.focus(); return; }
      const r = await rpc('join_ask', { p_code: code, p_answer: text }).catch((e) => { load().catch(() => {}); throw e; }); if (!v.alive) return;
      prefs.set(DRAFT, null); fresh = true; d = { ...d, state: r.state, room: r.room }; v.redraw();
      if (r.state === 'in') setTimeout(() => { if (v.alive && stage.top === v) chat(r.room); }, 900);   // 先看到章蓋上去，再進聊天室
    });
    const back = stage.run(async () => { await rpc('join_undo', { p_code: code }); fresh = false; await load(); stage.toast('收回來了'); });
    const report = () => go(stage, 'report', { kind: 'room', ref: d.room || code, user: d.by?.id, name: d.name });
    v.draw(() => {
      if (!d) { v.foot(); return lost ? broken(lost, load) : waiting(); }
      v.right(d.state !== 'gone' && iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [{ icon: 'flag', label: '檢舉這個群', run: report }])));
      if (d.state === 'gone') { v.foot(); return h('div.gr-desk', { key: 'desk' }, blank('', h('i.r'), h('i.r'), h('i.r'), seal('失效', 't7')), h('p.gr-fate', { key: 'fate' }, h('b', '這張邀請函失效了'), '請群裡的人再給你一張。')); }
      const open = d.state === 'open', s = STAMP[d.state], why = WHY[d.state];
      v.foot(open ? btn(d.review ? '送出' : '加入', enter, { kind: 'main', block: true }) : d.state === 'in' ? btn('打開聊天', () => chat(d.room), { kind: 'main', block: true }) : d.state === 'wait' ? btn('收回申請', back, { kind: 'text', block: true }) : null);
      const slip = open && d.review && h('div.gr-back', { key: 'slip' }, h('h3', '回函'), h('p', { 'data-no-hans': '' }, d.question || '想說的話'), area({ value: text, max: 200, rows: 2, tall: 200, placeholder: d.question ? '寫在這裡' : '選填', label: d.question || '想說的話', oninput: (t) => { text = t; err = ''; v.redraw(); prefs.set(DRAFT, t ? { code, text: t } : null); } }), err && h('p.err', { role: 'alert' }, err));
      return h('div.gr-desk', { key: 'desk' }, letter(d, d.by.me ? '你' : nameOf(d.by), { note: s && h('div.stamp', { key: 'st' + d.state, class: fresh && 'now' }, seal(...s)), under: slip }),
        !open && why && h('p.gr-fate', { key: 'fate' }, typeof why === 'function' ? why(d) : why), open && d.expires && Date.parse(d.expires) - Date.now() < 1728e5 && h('p.gr-fate', { key: 'exp' }, time.day(d.expires) + ' ' + time.clock(d.expires) + ' 到期'));
    });
  });
}
const clean = (x) => x.replace(/[^0-9a-z]/gi, '').toUpperCase().slice(0, 10);
/** 手上只有一串邀請碼的人：空白的邀請函，一格填一個 */
function ask(stage) {
  let t = '', err = '';
  return stage.push((v) => {
    v.title('輸入邀請碼');
    const look = stage.run(async () => { const c = t; if (c.length !== 10) { err = '邀請碼是 10 個英文字母和數字。'; v.redraw.now(); return; } const r = await rpc('join_look', { p_code: c }); if (r.state === 'gone') { err = '沒有這張邀請函，或是已經失效了。'; v.redraw(); return; } openJoin(stage, { code: c }); });
    v.foot(btn('看邀請函', look, { kind: 'main', block: true }));
    const type = (e) => { t = e.currentTarget.value = clean(e.currentTarget.value); err = ''; v.redraw(); };
    v.draw(() => h('div.gr-desk', { key: 'desk' }, blank('邀請碼', h('label.gr-code', { key: 'code' }, h('input', { value: t, maxlength: 14, 'aria-label': '邀請碼，十個英文字母和數字', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', enterkeyhint: 'go', 'data-no-hans': '', oninput: type, onkeydown: (e) => { if (e.key === 'Enter') look(); } }), h('span', { 'aria-hidden': 'true' }, Array.from({ length: 10 }, (_, i) => h('i', { key: String(i), class: i === Math.min(9, t.length) && 'now' }, t[i] || '')))))),
      h('p.gr-fate', { key: 'say', class: err && 'bad', role: err && 'alert' }, err || '朋友那張邀請函上，二維碼旁邊那一串。')));
    v.onShow(() => v.inner.querySelector('.gr-code input')?.focus({ preventScroll: true }));
  });
}
