// 最近來訪：像展場門口的簽到簿，一天一頁，一個人一天只記一次，留 30 天。
//   openVisitors(stage)
// 兩邊都打開才算數：看得到誰來過，自己去別人那裡也會留下名字。預設關著；關掉就把留在別人那裡的一起收走。
import { h, svg, btn, iconBtn, avatar, segmented, switchRow, empty, waiting, broken, name, nameOf, time, css } from '../social/kit.mjs';
import { rpc, pid, me, maybe, watch } from '../social/net.mjs';
import { faces } from '../social/media.mjs';
import { go } from '../social/go.mjs';
import { byId } from './blocks.mjs';
import { dress } from './home.mjs';

/** 兩扇對著開的門，中間一排腳印：開了自己的，才走得到對面 */
const doors = () => svg('svg.pf-door.two', { viewBox: '0 0 320 190', 'data-so': '', 'aria-hidden': 'true' }, svg('path', { d: 'M0 152H320', class: 'l' }), svg('path', { d: 'M22 152V26h78v126M220 152V26h78v126', class: 'f' }), svg('path', { d: 'M30 152V34h62v118zM228 152V34h62v118z', class: 'g' }), svg('path', { d: 'M92 34l27 13v122l-27-17zM228 34l-27 13v122l27-17z', class: 'd' }), svg('circle', { cx: 113, cy: 106, r: 2.8, class: 'k' }), svg('circle', { cx: 207, cy: 106, r: 2.8, class: 'k' }),
  svg('path', { class: 's', d: [[130, 170], [143, 180], [156, 170], [169, 180], [182, 170]].map(([x, y]) => `M${x} ${y}c0-2.600 2.400-3.400 5-3s4 1.200 4 2.700s-1.600 2.600-4 2.700s-5 .3-5-2.400zM${x - 4.5} ${y + .3}c-1.700 0-2.800.8-2.800 1.900s1 1.700 2.500 1.500z`).join('') }));

export async function openVisitors(stage) {
  await css(import.meta.url, './profile.css');
  let d = null, who = new Map(), error = null, old = false, side = 'in';
  return stage.push((v) => {
    const fix = dress(v, () => ({ id: pid(), open: true, style: 'plain' }));
    async function load() {
      try { const r = await maybe(rpc('visitors', { p_known: await faces.known() }), 'old'); if (!v.alive) return; if (r === 'old') { old = true; v.redraw(); return; } await faces.fill(r.people || []); if (!v.alive) return; d = r; who = byId(r.people); error = null; v.redraw(); } catch (e) { error = e; if (v.alive) v.redraw(); throw e; }
    }
    const set = async (p) => { const r = await rpc('visitors_set', p); if (v.alive) { Object.assign(d, r); v.redraw(); load().catch(() => {}); } };
    const open = stage.run(() => set({ p_on: true }));
    const shut = stage.run(async () => { await set({ p_on: false }); stage.toast('關掉了，留在別人那裡的也收走了', { action: { label: '再打開', run: () => set({ p_on: true }).catch((e) => stage.fail(e)) } }); });
    /** 收回足跡：先從畫面拿掉，失敗再放回來 */
    const wipe = async (id) => { const was = d.out; d.out = id ? d.out.filter((x) => x.id !== id) : []; v.redraw(); try { await rpc('visit_clear', { p_user: id || null }); stage.toast(id ? '收回了，他那裡不會再看到' : '全部收回了'); } catch (e) { d.out = was; v.redraw(); stage.fail(e); } };
    const all = async () => { if (await stage.confirm({ title: '收回全部足跡', text: '這 30 天去過的地方都不會再看到你來過。收回就放不回去了。', ok: '全部收回', danger: true })) wipe(); };
    /** 同一天的排在一起，日子用大大的數字 */
    const days = (list) => { const out = new Map(); for (const x of list) { const k = time.dayKey(new Date(x.at)); if (!out.has(k)) out.set(k, []); out.get(k).push(x); } return [...out]; };
    const line = (x) => { const p = who.get(x.id), n = nameOf(p); return h('li', { key: x.id }, h('button', { onclick: () => go(stage, 'home', { user: x.id }) }, avatar(p, 40), h('b', name(n)), h('time', { datetime: x.at }, time.clock(x.at))), side === 'out' && iconBtn('x', '收回在' + n + '那裡的足跡', () => wipe(x.id))); };
    const book = (list) => h('div.pf-log', { key: 'log' + side }, days(list).map(([k, xs]) => h('section', { key: k }, h('header', h('b', String(+k.slice(8))), h('span', time.dayGap(k) === 0 ? '今天' : time.dayGap(k) === -1 ? '昨天' : +k.slice(5, 7) + ' 月'), h('small', time.weekday(k))), h('ol', xs.map(line)))));
    const off = () => h('div.pf-pad.pf-gate', { key: 'off' }, doors(), h('h2', '兩邊都打開，才看得到'), h('p', '打開之後，你會知道誰來過你的主頁；你去別人的主頁，也會在那裡留下名字。'), h('ul', h('li', '一個人一天只記一次，留 30 天'), h('li', '去過的地方隨時可以收回'), h('li', '關掉就全部收走，別人不會收到通知')));
    v.draw(() => {
      fix(); v.title('最近來訪'); v.foot(d && !d.on ? btn('打開', open, { kind: 'main', block: true }) : null);
      if (old) return h('div.pf-pad', empty({ icon: 'hourglass', title: '最近來訪還沒開通', text: '伺服器更新之後就會出現。' }));
      if (!d) return h('div.pf-pad', error ? broken(error, () => load().catch(() => {})) : waiting());
      if (!d.on) return off(); const list = d[side];
      return h('div.pf-pad.pf-visit', { key: 'on' }, h('div.pf-seg', { key: 'seg' }, segmented([['in', '來過我這裡'], ['out', '我去過的']], side, (k) => { side = k; v.redraw(); }, { label: '哪一邊' })),
        list.length ? book(list) : empty({ key: 'none' + side, icon: 'footprints', title: side === 'in' ? '這 30 天還沒有人來過' : '這 30 天沒有留下足跡', text: side === 'in' ? '對方也打開了才會記下來。' : '去開了來訪的主頁才會留名字。' }),
        side === 'out' && list.length > 1 && h('button.pf-plus', { key: 'all', onclick: all }, '全部收回'),
        h('div.so-list.flat', { key: 'set' }, switchRow({ title: '在主頁上顯示人數', sub: '只有數字，看不到是誰', on: d.show, onchange: (x) => set({ p_show: x }) }), switchRow({ title: '記錄來訪', sub: '關掉會收走你留在別人那裡的足跡', on: true, onchange: shut })));
    });
    const w = watch(['home'], load, { first: true }); v.on(w.stop); v.onShow(() => { load().catch(() => {}); });
  });
}
