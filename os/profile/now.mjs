// 最近在看、在讀、在玩、在聽：一人一份，放了「最近」那一欄的名片都會帶出來，附上更新日期。更新不算改版。
//   openNow(stage)     自己寫，或從公開的坑單帶入（本人選）
import { h, btn, row, list, section, input, field, segmented, empty, waiting, broken, time, iconBtn, switchRow } from '../social/kit.mjs';
import { rpc, prefs } from '../social/net.mjs';
import { NOW } from './fields.mjs';
import { publicWorks } from './fromden.mjs';
import { placeRow } from './oncard.mjs';

const same = (a, b) => a.c === b.c && a.t === b.t;
/** 從坑單自動更新：開著的時候，把「進行中而且公開」的作品帶上去；自己寫的留著。伺服器沒變就不會真的寫入 */
export async function syncNow() {
  if (!(await prefs.get('cardnow', {}))?.auto) return null; const all = await publicWorks({ strict: true }).catch(() => null); if (!all) return null; const w = all.filter((x) => x.on && NOW[x.c]).slice(0, 8);
  const r = await rpc('card_now'), mine = r.items.filter((x) => !x.lib); if (!w.length && mine.length === r.items.length) return null;   // 看完了：從坑單帶來的那幾筆要拿下來
  const next = [...w.map((x) => ({ c: x.c, t: x.t, s: x.s || '', lib: true })), ...mine.filter((x) => !w.some((y) => same(x, y)))].slice(0, 12);
  return rpc('card_now', { p_items: next });
}
export function openNow(stage) {
  let l = null, at = null, error = null, works = [], auto = false;
  return stage.push((v) => {
    v.title('最近在看'); const place = placeRow(stage, v, 'now', { on: true, mood: true });
    const load = async () => { try { const r = await rpc('card_now'); if (!v.alive) return; l = r.items; at = r.at; error = null; } catch (e) { if (!l) error = e; else stage.fail(e); } v.redraw(); };
    const store = async (next) => { const old = l; l = next; v.redraw(); try { const r = await rpc('card_now', { p_items: next }); l = r.items; at = r.at; } catch (e) { l = old; stage.fail(e); } v.redraw(); };
    const edit = async (i) => {
      const d = i < 0 ? { c: 'watch', t: '', s: '' } : { ...l[i] };
      const s = stage.sheet({ title: i < 0 ? '新增' : '編輯', right: i >= 0 && iconBtn('trash', '移除', () => s.close('drop')), body: () => [segmented(Object.entries(NOW), d.c, (c) => { d.c = c; s.redraw(); }, { name: 'now', label: '類別' }), h('div', { style: { height: '18px' } }), field('名稱', input({ value: d.t, max: 60, oninput: (t) => { d.t = t; } }), { key: 't' }), field('進度', input({ value: d.s || '', max: 40, placeholder: '例：第 8 集', oninput: (t) => { d.s = t; } }), { key: 's' })], foot: btn('完成', () => { if (!d.t.trim()) { stage.toast('請輸入名稱'); return; } s.close(d); }, { kind: 'main' }) });
      const x = await s.done; if (x === 'drop') store(l.filter((_, n) => n !== i)); else if (x) { const y = { ...x, t: x.t.trim(), lib: false }, rest = l.filter((z, n) => n !== i && !same(z, y)); store(i < 0 ? [y, ...rest] : [...rest.slice(0, i), y, ...rest.slice(i)]); }
    };
    const bring = async () => { const on = new Set(); const s = stage.sheet({ title: '從坑單帶入', body: () => list(works.map((x, i) => row({ key: i, title: x.t, sub: [NOW[x.c], x.s].filter(Boolean).join('・'), checked: on.has(i), onclick: () => { if (on.has(i)) on.delete(i); else on.add(i); s.redraw(); } }))), foot: btn('加入', () => s.close('ok'), { kind: 'main' }) }); if ((await s.done) === 'ok') { const add = [...on].map((i) => ({ c: works[i].c, t: works[i].t, s: works[i].s || '', lib: true })); store([...add, ...l.filter((x) => !add.some((y) => same(x, y)))].slice(0, 12)); } };
    v.draw(() => {
      if (error) return broken(error, load); if (!l) return waiting(); v.foot(l.length && l.length < 12 ? btn('新增', () => edit(-1), { kind: 'main', block: true, icon: 'plus' }) : null);
      return [l.length ? section(at ? '更新於' + time.ago(at).replace(/^(?=\d)/, ' ') : null, { key: 'l' }, list(l.map((x, i) => row({ key: x.c + x.t, title: x.t, sub: [NOW[x.c] || '最近', x.s].filter(Boolean).join('・'), onclick: () => edit(i) })))) : empty({ icon: 'clapperboard', title: '最近在看什麼', action: { label: '新增', icon: 'plus', onclick: () => edit(-1) } }),
        section(null, { key: 'w' }, list(switchRow({ key: 'auto', title: '跟著坑單更新', sub: works.length ? '僅帶入公開的作品' : '坑單尚無公開的作品', on: auto, onchange: async (x) => { auto = x; prefs.set('cardnow', { auto: x }); if (x) { await syncNow(); load(); } } }), works.length > 0 && row({ title: '從坑單帶入', onclick: bring }), place()))];
    });
    load(); Promise.resolve(prefs.get('cardnow', {})).then((x) => { auto = !!x?.auto; v.redraw(); }, () => {}); publicWorks().then((w) => { if (v.alive) { works = w.filter((x) => x.t && NOW[x.c]); v.redraw(); } }, () => {});
  });
}
