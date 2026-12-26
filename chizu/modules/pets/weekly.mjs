// 成長週報（Mofu Weekly）：這一週記了什麼。沒有紀錄的項目直接寫「未記錄」，不往下推測。
import { html, useState } from '../../core/lib.mjs';
import { active, lang, tr, unit } from '../../core/lang.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { today, addDays, weekday } from '../../core/time.mjs';
import { fmtDate } from './day.mjs';
import { complete } from '../../ai/agent.mjs';
import { Btn, IconBtn, Icon, Img, lightbox, toast, AreaLock } from '../../core/ui.mjs';
import * as D from './data.mjs';
import { Frame, wText, TypeIc, leftText } from './ui.mjs';
import { PetBody, dressed } from './scene.mjs';
import { money } from './wallet.mjs';

export const monday = (d = today()) => addDays(d, 1 - weekday(d));
// 整段話太長，畫面查不到對照：外語時一句一句先換好再接起來
const T = (x) => (active ? tr(x) + (lang === 'ja' ? '' : ' ') : x);
/** 一段照著紀錄寫的話：沒有的不提，也不說好壞 */
export function wrap(p, w) {
  const n = D.nameOf(p), out = []; if (!w.total && !w.moments.length) return `這週還沒有${n}的紀錄。`; const a = [w.photos.length && `留下了 ${w.photos.length} 張照片`, w.feed && `記了 ${w.feed} 次餵食`, w.care && `完成 ${w.care} 項照護`].filter(Boolean); if (a.length) out.push(T(active ? `這週的小紀錄：${a.join('，')}。` : `這週${a.join('，')}。`));
  if (w.weight != null && w.weightWas != null && w.weight !== w.weightWas) { const d = w.weight - w.weightWas; out.push(T(`體重從 ${wText(p, w.weightWas)} 到 ${wText(p, w.weight)}，${d > 0 ? '多了' : '少了'} ${wText(p, Math.abs(d))}。`)); } if (w.actN) out.push(T(`一起活動了 ${w.actN} 次${w.act ? `，共 ${w.act} 分鐘` : ''}。`)); if (w.sym.length) out.push(T(`有 ${w.sym.length} 筆症狀紀錄，看診時可以帶上。`));
  const m = w.moments.find((x) => x.first) || w.moments.find((x) => x.title); if (m) out.push(T(`最值得收藏的是「${m.first || m.title}」那天。`)); return out.join('');
}
export function Weekly({ pet: p, query }) {
  const pane = usePane(), [from, setFrom] = useState(query.w || monday()), [busy, setB] = useState(false), w = D.week(p.id, from), was = D.week(p.id, addDays(from, -7)), now = from === monday(), key = `${p.id}:${from}`, said = settings.get('pets.weekly', {})[key], cost = w.cost.reduce((a, e) => a + (e.amount || 0), 0), cur = settings.get('ledger.currency', 'TWD'), dif = (a, b, u) => (a && b && a !== b ? `上週 ${b}${u}` : '');
  const ai = async () => { setB(true); try { const t = await complete({ area: 'pets', use: 'write', system: '你幫飼主寫寵物的一週小結，溫柔、具體、兩三句，繁體中文（台灣用語）。只能用給你的紀錄，沒有的就不要提，不評論健康狀態、不給醫療建議、不自稱寵物。', prompt: JSON.stringify({ 名字: D.nameOf(p), 期間: `${w.from} 到 ${w.to}`, 餵食次數: w.feed || undefined, 吃了: w.kinds, 照護: w.care || undefined, 活動分鐘: w.act || undefined, 照片: w.photos.length || undefined, 手帳: w.moments.map((m) => [m.date, m.first, m.title, m.text].filter(Boolean).join('　')) }) }); settings.set('pets.weekly', (o = {}) => Object.fromEntries([...Object.entries(o).filter(([k]) => k !== key), [key, String(t).trim()]].slice(-60))); } catch (e) { toast(e.message || '現在寫不出來', { tone: 'bad' }); } setB(false); };
  const Num = ({ n, u, t, note }) => html`<div class="mf-wn"><span>${t}</span><b class=${n ? '' : 'is-none'}>${n || '未記錄'}${n ? html`<small>${unit(n, u)}</small>` : ''}</b>${note && html`<i>${note}</i>`}</div>`, Line = ({ icon, t, v, note }) => html`<li><${Icon} n=${icon} /><span>${t}</span><b class=${v ? '' : 'is-none'}>${v || '未記錄'}</b>${note && html`<small>${note}</small>`}</li>`;
  return html`<${Frame} title=${`${D.nameOf(p)}的一週小生活`} en="PAWS WEEKLY" class="mf-wk" back=${() => pane.go('#/pets/diary')} more=${() => [{ label: '印出或存成 PDF', icon: 'printer', run: () => import('./paper.mjs').then((m) => m.printWeek(p, w, said || wrap(p, w))) }]}>
    <div class="mf-wk-h"><${IconBtn} n="caret-left" label="上一週" onClick=${() => setFrom(addDays(from, -7))} /><b>${fmtDate(w.from)} – ${fmtDate(w.to)}</b><${IconBtn} n="caret-right" label="下一週" disabled=${now} onClick=${() => setFrom(addDays(from, 7))} /></div>
    <div class="mf-two is-wide"><div class="mf-col"><section class="mf-box mf-wk-t"><${PetBody} look=${dressed(p, w.to)} pose="greet" scale=${2} /><div class="mf-wns"><${Num} t="餵食紀錄" n=${w.feed} u="次" note=${dif(w.feed, was.feed, ' 次')} /><${Num} t="照片收藏" n=${w.photos.length} u=${lang === 'en' ? '張照片' : '張'} note=${dif(w.photos.length, was.photos.length, lang === 'en' ? ' 張照片' : ' 張')} /><${Num} t="照護完成" n=${w.care} u="項" note=${dif(w.care, was.care, ' 項')} /></div></section>
      <section class="mf-box"><header><h3>芝芝的小小總結</h3><${Btn} size="s" kind="plain" icon="sparkle" busy=${busy} disabled=${!w.total && !w.moments.length} onClick=${ai}>${said ? '重寫' : '換 AI 寫'}</${Btn}></header><p class="mf-pre">${said || wrap(p, w)}</p>${said && html`<p class="mf-foot">由 AI 依紀錄整理</p>`}</section>
      ${w.photos.length > 0 && html`<section class="mf-box"><header><h3>可愛瞬間</h3></header><div class="mf-moms">${w.photos.slice(0, 6).map((x, i) => html`<button type="button" key=${x.id} onClick=${() => lightbox(w.photos.map((y) => ({ id: y.id })), i)}><${Img} id=${x.id} alt=${fmtDate(x.date)} /></button>`)}</div></section>`}</div>
    <div class="mf-col"><section class="mf-box"><header><h3>這週的紀錄</h3></header><ul class="mf-wl"><${Line} icon="utensils" t="飲食" v=${w.feed && (w.feedG ? `${w.feedG} g` : `${w.feed} 次`)} note=${w.kinds.slice(0, 3).join('、')} /><${Line} icon="droplets" t="飲水" v=${w.water && (w.waterMl ? `${w.waterMl} ml` : `${w.water} 次`)} /><${Line} icon="scale" t="體重" v=${w.weight != null && wText(p, w.weight)} note=${w.weight != null && w.weightWas != null && w.weightWas !== w.weight ? `之前 ${wText(p, w.weightWas)}` : ''} /><${Line} icon="activity" t="活動量" v=${w.actN && (w.act ? `${w.act} 分鐘` : `${w.actN} 次`)} /><${Line} icon="stethoscope" t="醫療" v=${w.med.length && `${w.med.length} 筆`} note=${[...new Set(w.med.map((o) => o.what || D.TYPE[o.type].name))].slice(0, 3).join('、')} /><${Line} icon="clipboard-list" t="症狀" v=${w.sym.length && `${w.sym.length} 筆`} note=${w.sym.map((o) => o.what).slice(0, 2).join('、')} /><${Line} icon="wallet" t="支出" v=${cost && money(cost, cur)} /></ul></section>
      ${w.next.length > 0 && now && html`<section class="mf-box"><header><h3>接下來</h3></header><ul class="mf-list is-flat">${w.next.map((x) => html`<li key=${x.plan.id}><${TypeIc} type=${x.plan.type} /><span><b>${x.plan.title}</b><small>${fmtDate(x.date)}</small></span><em>${leftText(x.date)}</em></li>`)}</ul></section>`}<${AreaLock} area="pets" /></div></div></${Frame}>`;
}
