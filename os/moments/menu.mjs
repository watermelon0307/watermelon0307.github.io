// 一則真人動態的「更多」：改可見範圍、編輯、傳給好友、收藏、不看、檢舉、刪除。時間線和單則頁共用。
import { h, btn, list, row, area, field, name, nameOf } from '../social/kit.mjs';
import { shareCard } from '../social/share.mjs';
import * as D from './data.mjs';
import { gist } from './body.mjs';

/** o：{ open(畫面, 參數), local() 本機給 AI 的那一份一起刪, gone() 這則不在了 }。回傳做了什麼 */
export async function momentMenu(s, m, o = {}) {
  const own = D.mine(m), co = !own && m.co?.includes(D.meId()), can = own ? !m.until : m.open && !m.until;
  const k = await s.choose({ title: own ? '我的動態' : name(nameOf(D.who(m.by))) , items: [
    own && !m.until && { id: 'see', icon: 'eye', title: '誰可以看', sub: await seeText(m) }, own && !m.until && !['game', 'joint', 'year', 'anon'].includes(m.type) && { id: 'edit', icon: 'edit', title: '編輯' }, own && m.until && { id: 'views', icon: 'users', title: '誰看過' },
    co && { id: 'cosee', icon: 'eye', title: '我的可見範圍' }, co && { id: 'leave', icon: 'log-out', title: '退出這則', bad: true },
    can && { id: 'send', icon: 'send', title: '傳到聊天' }, !own && !m.until && { id: 'keep', icon: 'bookmark', title: m.kept ? '取消收藏' : '收藏' },
    !own && { id: 'hide', icon: 'eye-off', title: '不看這則' }, !own && !co && { id: 'report', icon: 'flag', title: '檢舉', bad: true }, own && { id: 'drop', icon: 'trash', title: '刪除', bad: true }] });
  if (k === 'cosee' || k === 'see' && m.type === 'joint') { await (await import('./joint.mjs')).changeAim(s, m.data.joint); return k; }
  if (k === 'leave') { if (await (await import('./joint.mjs')).leave(s, m.data.joint)) { await wait0(s); } return k; }
  if (k === 'see') { const { pickAim } = await import('./see.mjs'), a = await pickAim(s, { see: m.see, see_ids: m.see_ids }, { ok: '儲存', ai: false }); if (a) { await D.edit(m.id, { see: a.see, see_ids: a.see_ids }); s.toast('可見範圍已更新'); } }
  if (k === 'edit') await o.open?.('compose', { edit: m.id });
  if (k === 'send') await sendMoment(s, m);
  if (k === 'views') (await import('./story.mjs')).openViews(s, m);
  if (k === 'keep') { await D.keepIt(m.id, !m.kept); s.toast(m.kept ? '已取消收藏' : '已收藏'); }
  if (k === 'hide') { await D.hide(m.id); o.gone?.(); await undoable(s, '不再顯示這則', () => D.hide(m.id, false)); }
  if (k === 'report') { if (await reportMoment(s, m)) o.gone?.(); }
  if (k === 'drop' && await s.confirm({ title: '刪除這則動態？', text: '讚與留言會一起刪除，幾秒內可以復原。', ok: '刪除', danger: true })) { await D.drop(m.id); o.local?.(); o.gone?.(); await undoable(s, '已刪除', () => D.drop(m.id, true)); }
  return k;
}
const wait0 = (s) => (s.views.length ? null : new Promise((r) => setTimeout(r, 2000)));
/** 帶「復原」的提示。沒有整頁墊著的時候，這一層留到提示收起、復原也做完（復原失敗要說得出來） */
async function undoable(s, text, run) {
  let job = null; s.toast(text, { action: { label: '復原', run: () => { job = run().catch((e) => s.fail(e)); } } });
  while (!s.views.length && (job || s.toastEl.isConnected && s.toastEl.classList.contains('on'))) { const j = job; await (j || new Promise((r) => setTimeout(r, 250))); if (job === j) job = null; }
}
export async function seeText(m) { if (m.type === 'joint') return '每位作者都開放的好友'; if (m.see === 'private' || m.see === 'public') return D.SEE[m.see]; const c = await D.circle().catch(() => null); if (!c) return D.SEE[m.see]; const n = D.reach(m, c).see.length; return n ? n + ' 位好友' : '還沒有人看得到'; }
/** 只有公開的、或自己的，能傳到聊天（伺服器也會擋） */
export async function sendMoment(s, m) {
  if (m.until) { s.toast('限時動態無法轉傳'); return pause(s); } if (!D.mine(m) && !m.open) { s.toast('僅好友可見的動態無法轉傳'); return pause(s); }
  if (D.mine(m) && m.see !== 'public') { const ok = await s.confirm({ title: '傳到聊天？', text: '聊天室的人只看得到標題與第一張圖；不在可見範圍內的人點不開全文。', ok: '選擇聊天' }); if (!ok) return; }
  await shareCard(s, { t: 'moment', id: String(m.id) }, '[動態] ' + gist(m, 30)); await pause(s);
}
const pause = (s) => (s.views.length ? null : new Promise((r) => setTimeout(r, 2200)));
/** 檢舉一則動態或底下的留言。送出後這裡就不再顯示 */
export async function reportMoment(s, m, c) {
  let why = '', note = '';
  const l = s.sheet({ title: c ? '檢舉留言' : '檢舉動態', body: () => [list(['騷擾', '詐騙', '不當內容', '兒少安全', '侵權', '其他'].map((x) => row({ key: x, title: x, checked: why === x, onclick: () => { why = x; l.redraw(); foot(); } }))), h('div', { style: { marginTop: '20px' } }, field('補充說明', area({ value: note, max: 300, rows: 2, placeholder: '選填', oninput: (t) => { note = t; } }))), h('p.so-note', '內容會交由管理人員查看，不會通知對方。')] });
  const foot = () => l.foot(btn('送出檢舉', s.run(async () => { await D.report(m.id, why, note, c?.id); l.close('ok'); }), { kind: 'bad', block: true, disabled: !why })); foot();
  if ((await l.done) !== 'ok') return false; s.toast('已送出檢舉'); await pause(s); return true;
}
