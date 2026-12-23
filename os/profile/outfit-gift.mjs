// 節日限定頭像框：領取。什麼時候能領由伺服器決定，這裡只顯示。
import { h, btn, select } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { outfit } from './wear.mjs';

const day = (s) => { const [, m, d] = s.split('-').map(Number); return m + ' 月 ' + d + ' 日'; };
const WHEN = { newyear: '元旦前後', spring: '過年前一週到元宵', valentine: '2 月情人節前後', sakura: '3 月下旬到 4 月', qixi: '七夕前後', halloween: '萬聖節前後', xmas: '12 月下旬', birthday: '生日前後' };
/** 回傳 { v:新的裝扮資料, wear:要不要馬上戴 }，沒做事是 null */
export async function claimSheet(stage, id, F, til, birth, thumb) {
  let m = birth ? +birth.slice(0, 2) : 0, d = birth ? +birth.slice(3) : 0, last = null; const pic = h('div.of-gift', thumb({ fest: id }, 150)), days = () => [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1] || 31;
  setTimeout(() => pic.firstChild?.__go?.(), 0);
  const ask = id === 'birthday' && !birth, l = stage.sheet({ title: F.n, body: () => [pic, ask ? h('div.of-bd', select([[0, '月'], ...Array.from({ length: 12 }, (_, i) => [i + 1, i + 1 + ' 月'])], m, (x) => { m = +x; d = Math.min(d, days()); l.redraw(); foot(); }, { label: '月' }), select([[0, '日'], ...Array.from({ length: days() }, (_, i) => [i + 1, i + 1 + ' 日'])], d, (x) => { d = +x; foot(); }, { label: '日' })) : null,
    h('p.so-lead', { style: { textAlign: 'center' } }, ask ? '只用來領生日款，別人看不到。300 天內只能改一次。' : til ? day(til) + '前領取，領了就一直能戴' : WHEN[id] + '開放領取')] });
  const foot = () => { if (ask) l.foot(btn('存生日', stage.run(async () => { last = { v: await rpc('wear_birth', { p_day: String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'), p_tz: outfit.tz }) }; l.close(last); stage.toast(last.v.open?.birthday ? '現在就可以領' : '生日前後會開放領取'); }), { kind: 'main', block: true, disabled: !m || !d })); else if (til) l.foot(btn('領取並戴上', stage.run(async () => { l.close({ v: await rpc('fest_claim', { p_fest: id }), wear: true }); }), { kind: 'main', block: true })); };
  foot(); return (await l.done) || null;
}
