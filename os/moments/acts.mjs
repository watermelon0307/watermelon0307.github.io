// 一則動態的「更多」：自己的可以改、換給誰看、刪；別人的可以傳給朋友、不看他、檢舉。
import { copy, nameOf, time } from '../social/kit.mjs';
import { rpc, pid } from '../social/net.mjs';
import { shareCard } from '../social/share.mjs';
import { pickAudience, audienceText, audienceIcon } from '../social/audience.mjs';
import { go } from '../social/go.mjs';
import * as S from './store.mjs';

const SUB = { all: '不是好友也看得到' };
/** 選給誰看；選好了回傳 { who, tags, people } */
export const pickWho = (stage, value, title = '誰看得到') => pickAudience(stage, { title, value, sub: SUB });
/** 選一個時間（給定時發布用）。回傳毫秒，取消是 null */
export async function pickTime(stage, now) {
  const v = await stage.ask({ title: '什麼時候發布', type: 'datetime-local', value: time.toInput(now || Date.now() + 36e5), raw: true, allowEmpty: false, ok: '就這個時間', max: 40, check: (t) => { const n = time.fromInput(t); return !n ? '選一個日期和時間。' : n < Date.now() + 6e4 ? '這個時間過了，選晚一點的。' : n > Date.now() + 90 * 864e5 ? '最多排到 90 天後。' : ''; } });
  return v ? time.fromInput(v) : null;
}
export async function drop(stage, id) { await S.drop(id); stage.toast('刪掉了', { action: { label: '復原', run: () => S.undrop(id).catch((e) => stage.fail(e)) } }); }

export function more(stage, anchor, id, { then } = {}) {
  const p = S.post(id); if (!p) return null; const own = p.author === pid(), a = S.person(p.author), set = (patch, said) => () => S.edit(id, patch).then(() => stage.toast(said), (e) => stage.fail(e)), later = p.state === 'later';
  const share = (own || p.forward) && p.pal && !later && p.state !== 'past' && { icon: 'forward', label: '傳到聊天', run: () => shareCard(stage, { t: 'moment', id }, '[動態] ' + nameOf(a)).catch((e) => stage.fail(e)) };
  const take = p.text && { icon: 'copy', label: '複製文字', run: () => copy(p.text).then((ok) => stage.toast(ok ? '複製好了' : '複製不了，請長按選取')) };
  return stage.menu(anchor, own ? [
    later && { icon: 'send', label: '現在就發布', run: set({ now: true }, '發布了') }, later && { icon: 'clock', label: '換時間', run: async () => { const t = await pickTime(stage, p.at); if (t) set({ at: new Date(t).toISOString() }, '改到' + time.at(t))(); } },
    p.until && { icon: 'pin', label: '一直留著', run: set({ stay: true }, '會一直留著') }, share, { icon: 'pencil', label: '編輯', run: () => go(stage, 'compose', { edit: id }) },
    { icon: audienceIcon(p), label: '誰看得到', sub: audienceText(p), run: async () => { const v = await pickWho(stage, p); if (v) set(v, '改成' + audienceText(v))(); } },
    { icon: p.talk ? 'message' : 'messages', label: p.talk ? '關閉留言' : '開放留言', run: set({ talk: !p.talk }, p.talk ? '不能再留言了' : '可以留言了') }, { icon: p.forward ? 'lock' : 'lock-open', label: p.forward ? '不給轉傳' : '可以轉傳', run: set({ forward: !p.forward }, p.forward ? '別人不能轉傳了' : '別人可以轉傳了') }, '-',
    { icon: 'trash', label: '刪除', bad: true, run: () => drop(stage, id).then(then, (e) => stage.fail(e)) }
  ] : [
    share, take, a.friend && { icon: 'eye-off', label: '不看他的動態', run: () => mute(stage, a) }, { icon: 'flag', label: '檢舉', bad: true, run: () => go(stage, 'report', { kind: 'moment', ref: id, user: p.author, name: nameOf(a) }) }
  ]);
}
/** 不看這個人的動態：馬上可以復原 */
export async function mute(stage, a, on = true) {
  const list = [a.id]; try { await rpc('moment_doors', on ? { p_mute: list } : { p_show: list }); } catch (e) { stage.fail(e); return; }
  S.shake(); if (on) stage.toast('不會再看到' + nameOf(a) + '的動態', { action: { label: '復原', run: () => mute(stage, a, false) } });
}
