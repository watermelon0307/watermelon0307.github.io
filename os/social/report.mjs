// 檢舉：帳號、訊息、動態、名片、坑單、裝扮……共用的一張面板。
//   go(stage, 'report', { kind: 'user', user, name })
//   go(stage, 'report', { kind: 'message', ref: 訊息編號, user: 說的人, name, text? })     可以連同前五則一起送
//   go(stage, 'report', { kind: 'moment', ref: 內容編號, user: 作者, name })              其他種類由各自的伺服器函式提供內容
// 關掉之後 (await …).done 會是 { sent, blocked }；沒有送出就是 undefined。底下已經有頁面時是面板，沒有（從聊天室直接開）時是一整頁。
import { h, icon, btn, row, area, field, switchRow, name, css } from './kit.mjs';
import { rpc, pid } from './net.mjs';

const WHY = [['騷擾', '辱罵、威脅、一直打擾'], ['詐騙', '借錢、假投資、冒充別人'], ['不當內容', '色情、血腥、仇恨'], ['兒少安全', '傷害或引誘未成年人'], ['侵權', '盜用作品、洩漏個資'], ['其他', '寫在下面']];
const half = new Map();   // 寫到一半關掉：這次打開 App 期間再點同一個還在

export async function openReport(stage, o = {}) {
  await css(import.meta.url, './reach.css');
  const kind = o.kind || 'user', ref = String(o.ref ?? o.user ?? ''), key = kind + ':' + ref, f = half.get(key) || { why: '', note: '', more: false };
  let sent = null, shut = false, s;
  const them = o.name ? name(o.name) : '對方', keep = () => half.set(key, f);
  const pick = (k) => { f.why = k; keep(); s.redraw(); foot(); };
  const form = () => [
    o.text && h('blockquote.re-quote', { 'data-no-hans': '' }, String(o.text).slice(0, 200)),
    h('div.so-list.flat', { role: 'group', 'aria-label': '檢舉原因' }, WHY.map(([k, sub]) => row({ key: k, title: k, sub, checked: f.why === k, class: 're-why', onclick: () => pick(k) }))),
    f.why === '兒少安全' && h('p.re-sos', { key: 'sos', role: 'note' }, icon('phone', 17), '有人正在危險中，先打 113 或 110。'),
    kind === 'message' && h('div.so-list.flat', { key: 'more' }, switchRow({ title: '附上前五則訊息', on: f.more, onchange: (v) => { f.more = v; keep(); } })),
    h('div.re-note', { key: 'note' }, field('補充', area({ value: f.note, max: 300, rows: 2, placeholder: '發生了什麼事', oninput: (t) => { f.note = t; keep(); } })))
  ];
  const thanks = () => h('div.re-done', { key: 'done' }, icon('circle-check', 34), (sent.hidden ? ['好幾個人都檢舉了這則內容', '已經先藏起來，等我們看過'] : ['我們看過之後會處理', '對方不會知道是誰檢舉的']).map((t) => h('p', { key: t }, t)));
  const send = stage.run(async () => {
    sent = await rpc('report_item', { p_kind: kind, p_ref: ref + (kind === 'message' && f.more ? '+5' : ''), p_reason: f.why, p_note: f.note.trim() });
    half.delete(key); if (shut) return; s.title('已送出'); s.redraw(); foot();
  });
  const block = stage.run(async () => {
    await rpc('block', { p_user: o.user }); s.close({ sent: true, blocked: true });
    stage.toast('已封鎖', { action: { label: '復原', run: () => rpc('unblock', { p_user: o.user }).then(() => stage.toast('已解除封鎖'), (e) => stage.fail(e)) } });
  });
  const foot = () => (sent ? s.foot(o.user && o.user !== pid() && btn(['封鎖', them], block, { kind: 'bad', class: 're-who' }), btn('完成', () => s.close({ sent: true, blocked: false }), { kind: 'main' }))
    : s.foot(btn('送出檢舉', send, { kind: 'main', block: true, disabled: !f.why })));
  const body = () => (sent ? thanks() : form()), title = o.name ? ['檢舉', them] : '檢舉';
  if (stage.top) s = stage.sheet({ title, body });
  else { const v = stage.push((x) => { x.title(title); x.draw(() => h('div.re-page', body())); }); s = { redraw: v.redraw, title: (t) => v.title(t), foot: (...n) => v.foot(...n), close: (r) => v.close(r), done: v.done }; }
  s.done.then(() => { shut = true; }); foot();
  return s;
}
