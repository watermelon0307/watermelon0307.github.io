// 誰看得到我的動態：預設給誰、看得到多久、開放給哪些好友、不看誰的。
// 剛加的好友互相看不到動態（「允許查看動態」預設關著），所以這裡要能一次開放很多位。
import { h, avatars, broken, waiting, row, list, section, switchRow, css } from '../social/kit.mjs';
import { rpc, minor, prefs, watch } from '../social/net.mjs';
import { contacts, pickFriends } from '../social/share.mjs';
import { pickAudience, audienceText } from '../social/audience.mjs';
import * as S from './store.mjs';

const DAYS = [['0', '全部'], ['180', '最近半年'], ['30', '最近一個月'], ['3', '最近三天']];
const doors = async (o) => { const r = await rpc('moment_doors', o); S.shake(); return r; };
/** 選哪些好友看得到我的動態。回傳開放了幾位，取消是 null */
export async function openDoors(stage) {
  const c = await contacts(), was = c.friends.filter((f) => f.see_me).map((f) => f.id), now = await pickFriends(stage, { title: '誰能看我的動態', value: was.length ? was : c.friends.map((f) => f.id), allowEmpty: true, ok: '開放' }); if (!now) return null;
  await doors({ p_open: now.filter((id) => !was.includes(id)), p_shut: was.filter((id) => !now.includes(id)) }); await contacts(); stage.toast(now.length ? '開放給 ' + now.length + ' 位好友了' : '現在沒有好友看得到'); return now.length;
}

export async function openRules(stage) {
  await css(import.meta.url, './moments.css');
  return stage.push((v) => {
    let c = null, miss = null; const load = async () => { try { await contacts((d) => { c = d; miss = null; if (v.alive) v.redraw(); }); } catch (e) { miss = e; if (v.alive) v.redraw(); } };
    const set = (patch) => { S.setRules(patch); v.redraw(); };
    const who = async () => { const r = await pickAudience(stage, { title: '發動態時預設給誰看', value: S.rules() }); if (r) set(r); };
    const days = async () => { const d = await stage.choose({ title: '別人看得到多久以前的', value: String(S.rules().days || 0), items: DAYS.map(([id, title]) => ({ id, title })) }); if (d != null) set({ days: +d || null }); };
    const mute = stage.run(async () => {
      const was = c.friends.filter((f) => !f.see_them).map((f) => f.id), now = await pickFriends(stage, { title: '不看誰的動態', value: was, allowEmpty: true, ok: '不看' }); if (!now) return;
      await doors({ p_mute: now.filter((id) => !was.includes(id)), p_show: was.filter((id) => !now.includes(id)) }); await load();
    });
    v.title('誰看得到');
    v.draw(() => {
      if (!c) return miss ? broken(miss, load) : waiting();
      const r = S.rules(), all = c.friends, can = all.filter((f) => f.see_me), mutes = all.filter((f) => !f.see_them).length, long = DAYS.find(([d]) => d === String(r.days || 0))?.[1] || '最近 ' + r.days + ' 天';
      return h('div.mo-rules', { key: 'rules' },
        h('div.sum', { key: 'sum', role: 'status' }, can.length > 0 && avatars(can, 40, 6), h('p', !all.length ? '還沒有好友，現在寫的只有自己看得到。' : !can.length ? '現在沒有好友看得到你的動態。' : [can.length === all.length ? (all.length > 1 ? all.length + ' 位好友都' : '你的好友') : all.length + ' 位好友裡有 ' + can.length + ' 位', '看得到你的動態', r.days ? '，' + (long.startsWith('最近') ? '只到' + long : long) + '。' : '。'])),
        h('div', { key: 'sets' }, all.length > 0 && section('好友', { key: 'f' }, list(
          row({ key: 'doors', title: '開放給誰看', value: can.length + ' / ' + all.length + ' 位', onclick: stage.run(async () => { if (await openDoors(stage) != null) await load(); }) }),
          row({ key: 'mute', title: '不看誰的動態', value: mutes ? mutes + ' 位' : '沒有', onclick: mute }))),
        section('寫的時候', { key: 'w' }, list(row({ key: 'who', title: '預設給誰看', value: audienceText(r), onclick: who }), row({ key: 'days', title: '看得到多久', value: long, onclick: days }),
          !minor() && switchRow({ key: 'str', title: '陌生人看得到公開動態', on: r.strangers !== false, onchange: (on) => set({ strangers: on }) })))));
    });
    load(); prefs.get('moments').then(() => v.alive && v.redraw(), () => {}); v.on(prefs.on('moments', () => v.redraw())).on(watch(['list'], load));
  });
}
