// 手機聯絡人：拿號碼去問哪些人已經在用餘溫，而且願意被手機號找到。
//   openPhones(stage)
// 一定要成立的事：
// · 按了「比對」才會送出，而且只送號碼；聯絡人的名字只留在這一頁的記憶體裡，關掉就沒有了。
// · 沒開放手機號搜尋的人、還沒註冊的人，看起來一樣（伺服器只回找得到的）。未成年帳號不提供（伺服器也會擋）。
import { h, icon, btn, row, list, section, field, area, select, empty, name, nameOf, css } from './kit.mjs';
import { rpc, minor } from './net.mjs';
import { phonesOf, phoneText, regions } from './add.mjs';
import { openPerson } from './person.mjs';
import { go } from './go.mjs';
await css(import.meta.url, './add.css');

/** 選聯絡人的系統畫面。規定只能從最外層的視窗開；沒有這個功能的手機回 null */
const picker = () => { try { const n = window.top.navigator; return n.contacts?.select && 'ContactsManager' in window.top ? n.contacts : null; } catch { return null; } };
const MAX = 200;   // 伺服器一次收這麼多
const STATE = { self: '自己', pending_out: '等待通過', pending_in: '想加你', blocked: '已封鎖' };
/** 打進來的字 → 號碼（不重複）。本地寫法照選的地區補國碼 */
export const numbersIn = (text, cc) => [...new Set(String(text).split(/[\n,，;；、]+/).flatMap((x) => phonesOf(x, cc)).map((x) => x.e164))];

export function openPhones(stage) {
  let text = '', cc = regions()[0]?.[0] || '', found = null, asked = 0, names = new Map();
  return stage.push((v) => {
    v.title('手機聯絡人');
    if (minor()) { v.draw(() => empty({ icon: 'shield-check', title: '此帳號不提供', text: '未成年帳號不比對手機聯絡人', action: { label: '我的二維碼', kind: 'ghost', onclick: () => import('./add.mjs').then((m) => m.myCode(stage)) } })); return; }
    const compare = async (list) => {
      if (!list.length) { stage.toast('沒有可以比對的號碼'); return; }
      const out = []; for (let i = 0; i < list.length; i += MAX) out.push(...(await rpc('phones', { p_phones: list.slice(i, i + MAX) })).people);
      if (!v.alive) return; const seen = new Set(); found = out.filter((x) => x.person && !seen.has(x.person.id) && seen.add(x.person.id)); asked = list.length; v.body.scrollTop = 0; show();
    };
    const choose = stage.run(async () => {
      const people = await picker().select(['name', 'tel'], { multiple: true }); if (!people?.length || !v.alive) return;
      names = new Map(); for (const p of people) for (const t of p.tel || []) for (const n of phonesOf(t, cc)) names.set(n.e164, p.name?.[0] || '');
      await compare([...names.keys()]);
    });
    const typed = stage.run(() => compare(numbersIn(text, cc)));
    const show = () => {
      if (found) { v.foot(btn('重新比對', () => { found = null; names = new Map(); show(); }, { block: true })); v.redraw(); return; }
      const n = numbersIn(text, cc).length, sys = picker();
      v.foot(sys && !n ? btn('選擇聯絡人', choose, { kind: 'main', block: true }) : btn(n ? '比對 ' + n + ' 個號碼' : '比對', typed, { kind: 'main', block: true, disabled: !n })); v.redraw();
    };
    const result = () => {
      const fresh = found.filter((x) => x.person.state !== 'friend'), old = found.filter((x) => x.person.state === 'friend');
      const one = ({ phone, person: p }) => row({ key: p.id, person: p, title: name(nameOf(p)), sub: name([names.get(phone), phoneText(phone)].filter(Boolean).join('　')), value: STATE[p.state] || '', chevron: !STATE[p.state], onclick: () => openPerson(stage, { person: p, from: { by: 'phone' } }) });
      if (!found.length) return empty({ icon: 'search', title: '沒有找到好友', text: '對方可能未註冊或未開放手機號搜尋', action: { label: '分享邀請連結', icon: 'link', onclick: () => go(stage, 'invites') } });
      return [fresh.length > 0 && section('可添加', { key: 'new' }, list(fresh.map(one))), old.length > 0 && section('已是好友', { key: 'old' }, list(old.map(one))),
        asked > found.length && list(row({ key: 'rest', icon: 'link', tone: 't1', title: '邀請其他人', value: asked - found.length + ' 個號碼', onclick: () => go(stage, 'invites') }))];
    };
    v.draw(() => (found ? result() : [
      h('div.ad-lead', { key: 'lead' }, h('h2', '看看誰也在餘溫'), h('p.so-safe', icon('shield-check'), '僅比對號碼，不保存、不上傳名字')),
      field('地區', select(regions().map(([x, n]) => [x, n + '　' + x]), cc, (x) => { cc = x; show(); }), { key: 'cc' }),
      field('手機號', area({ value: text, max: 4000, rows: 4, placeholder: '每行一個號碼', oninput: (t) => { text = t; show(); } }), { key: 'tel' })]));
    show();
  });
}
