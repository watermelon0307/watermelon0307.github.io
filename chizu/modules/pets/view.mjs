// 寵物：每隻一頁，最上面是牠的護照。往下是今天的小事、接下來的疫苗與驅蟲、用品還剩多少、體重，最後是給臨時照顧的人看的飲食和電話。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { LineChart } from '../../charts/index.mjs';
import { usePane } from '../../core/router.mjs';
import { settings } from '../../core/settings.mjs';
import { today } from '../../core/time.mjs';
import { Btn, Empty, Icon, IconBtn, Img, Page, confirm, cx, lightbox, menu, pickFiles } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { Gone, Lazy, attempt, daysTo, leftText, money, relDate, shortDate } from '../home/life/kit.mjs';
import { openFile, photoOf, savePhoto } from '../home/life/photo.mjs';
import { RECORDS, SEX, ageText, birthdayIn, humanAge, kindOf, mrz, weightNote, weightsOf } from './facts.mjs';
import { again, dueFor, family, lastSeen, latestWeight, pets, records, recordsOf, schedule, tick, todayFor } from './data.mjs';
import { openDaily, openPet, openRecord, openReminders } from './forms.mjs';
import { Supplies } from './supply.mjs';

const POSTER = () => import('./poster.mjs').then((m) => m.PosterPage);
export default function Pets({ path = [] }) {
  const [id, sub] = path, all = family(), p = id ? pets.get(id) : lastSeen();
  if (id && !p) return html`<${Gone} what="這隻寵物" home="#/pets" />`;
  if (!all.length) return html`<${Page} title="寵物"><${Empty} art=${html`<${Chizu} state="think" size=${120} label="" />`} title="家裡有誰？" text="每隻一本護照：疫苗、體重、吃什麼、緊急電話，要給別人照顧時一頁就夠。" action=${html`<${Btn} kind="primary" icon="plus" onClick=${() => openPet()}>加一隻</${Btn}>`} /></${Page}>`;
  return sub === 'poster' ? html`<${Lazy} key=${'x' + p.id} load=${POSTER} id=${p.id} />` : html`<${One} key=${p.id} p=${p} all=${all} />`;
}
export const Face = ({ p, size = 44 }) => html`<span class="pt-face" style=${{ width: size + 'px', height: size + 'px' }}>${photoOf(p) ? html`<${Img} id=${photoOf(p)} alt=${p.title} />` : html`<${Icon} n=${kindOf(p.kind).icon} />`}</span>`;

function One({ p, all }) {
  const pane = usePane(), list = recordsOf(p.id), due = dueFor(p.id);
  useEffect(() => { if (settings.peek('pets.last') !== p.id) settings.set('pets.last', p.id); }, [p.id]);
  const drop = async () => { if (await confirm({ title: `刪除「${p.title}」的護照？`, text: '所有紀錄會一起移到垃圾桶。想留著紀念的話，可以改成封存。', ok: '刪除', danger: true })) { attempt(() => pets.drop([p.id, ...list.map((r) => r.id)], `刪除「${p.title}」`), '移到垃圾桶了'); pane.go('#/pets', { replace: true }); } };
  const more = () => [{ label: '修改護照', icon: 'pencil', run: () => openPet({ id: p.id }) }, { label: '再加一隻', icon: 'plus', run: () => openPet() }, { label: '走失海報', icon: 'megaphone', run: () => pane.go(`#/pets/${p.id}/poster`) }, '-', { label: '提醒', icon: 'bell', run: openReminders }, { label: '用表格看', icon: 'table', run: () => pane.go(records.table()) }, '-', { label: '封存', icon: 'archive', run: () => { attempt(() => pets.save(p.id, { archived: true }, { label: `封存「${p.title}」` }), '收起來了，紀錄都還在'); pane.go('#/pets', { replace: true }); } }, { label: '刪除', icon: 'trash-2', danger: true, run: drop }];
  return html`<${Page} title="寵物" more=${more} actions=${html`<${Btn} kind="primary" size="s" icon="plus" onClick=${() => openRecord(p.id)}>記一筆</${Btn}>`}>
    ${all.length > 1 && html`<nav class="pt-who" aria-label="哪一隻">${all.map((x) => html`<a key=${x.id} href=${'#/pets/' + x.id} aria-current=${x.id === p.id ? 'page' : undefined}><${Face} p=${x} size=${48} /><span>${x.title}</span></a>`)}</nav>`}
    <div class="pt-page"><div><${Passport} p=${p} /><${Today} p=${p} /><${Soon} p=${p} due=${due} /><${Supplies} p=${p} /></div><div><${Weight} p=${p} list=${list} /><${History} p=${p} list=${list} /><${Life} p=${p} /></div></div></${Page}>`;
}
/** 放不進半欄的（中文算兩格）佔一整列 */
const wide = (v) => [...String(v)].reduce((n, c) => n + (c > '\u00ff' ? 2 : 1), 0) > 12;
/** 護照：照片在左、資料在右、最下面兩行機器讀的字 */
function Passport({ p }) {
  const day = today(), photo = photoOf(p), human = humanAge(p.kind, p.born, day), cake = birthdayIn(p.born, day), w = latestWeight(p.id);
  const shoot = async () => { const [f] = await pickFiles({ accept: 'image/*' }); if (f) attempt(async () => pets.save(p.id, { photo: [await savePhoto(f)] }), '照片放上去了'); };
  const rows = [['品種', [kindOf(p.kind).label, p.breed].filter(Boolean).join('・')], ['性別', [SEX.find((s) => s.v === p.sex && s.v)?.label, p.fixed && '已結紮'].filter(Boolean).join('・')], ['生日', p.born && `${p.born.replace(/-/g, '.')}（${ageText(p.born, day)}）`], ['來家裡', p.home && p.home.replace(/-/g, '.')], ['體重', w && `${w.value} 公斤`], ['特徵', p.coat], ['晶片', p.chip]].filter(([, v]) => v);
  return html`<section class="pt-pass"><header><span>寵物護照</span><i>PET PASSPORT</i></header><div class="pt-id"><button type="button" class=${cx('pt-photo', !photo && 'is-none')} aria-label=${photo ? '看大圖' : '加照片'} onClick=${() => (photo ? lightbox([{ blobId: photo, caption: p.title }]) : shoot())}>${photo ? html`<${Img} id=${photo} alt=${p.title} />` : html`<${Icon} n=${kindOf(p.kind).icon} /><span>加照片</span>`}</button>
      <div><h2>${p.title}</h2><dl>${rows.map(([k, v]) => html`<div key=${k} class=${cx(wide(v) && 'is-wide')}><dt>${k}</dt><dd>${v}</dd></div>`)}</dl></div></div>
    ${(cake === 0 || cake <= 14 || human) && html`<p class="pt-age">${cake === 0 ? `今天生日，滿 ${ageText(p.born, day)}` : cake !== null && cake <= 14 ? `再 ${cake} 天生日` : `換算成人大約 ${human} 歲`}</p>`}<pre aria-hidden="true">${mrz(p).join('\n')}</pre></section>`;
}
function Today({ p }) {
  const list = todayFor(p), left = list.filter((x) => !x.done).length;
  return html`<section class="pt-sec"><header><h3>今天</h3><small>${list.length ? (left ? `還有 ${left} 件` : '都做好了') : ''}</small><${Btn} kind="plain" size="s" onClick=${() => openDaily(p.id)}>${list.length ? '調整' : '設定每天的事'}</${Btn}></header>${list.length > 0 && html`<div class="pt-day">${list.map((x) => html`<button type="button" key=${x.key} role="checkbox" aria-checked=${x.done} class=${cx(x.done && 'is-done')} onClick=${() => attempt(() => tick(p.id, x.key), null)}><${Icon} n=${x.done ? 'check' : x.icon} /><b>${x.name}</b><small>${x.done ? '好了' : [x.at, x.note].filter(Boolean).join(' ') || '還沒'}</small></button>`)}</div>`}</section>`;
}
function Soon({ p, due }) {
  if (!due.length) return html`<section class="pt-sec"><header><h3>接下來</h3></header><p class="pt-quiet">記一次疫苗或驅蟲，下次的日子會列在這裡。</p></section>`;
  const row = (r) => { const n = daysTo(r.next); return html`<li key=${r.id}><button type="button" onClick=${(e) => menu(e.currentTarget, [{ label: '做好了，記一筆', icon: 'check', run: () => openRecord(p.id, { value: again(r) }) }, { label: '排進日程', icon: 'calendar-plus', run: () => attempt(() => schedule(r), `排在 ${shortDate(r.next)}，日程看得到`) }, { label: '改日子', icon: 'pencil', run: () => openRecord(p.id, { id: r.id }) }], { title: r.title })}><time><b>${+r.next.slice(8)}</b><small>${+r.next.slice(5, 7)} 月</small></time><span><b>${r.title}</b><small class=${cx('lf-due', n < 0 ? 'is-soon' : n < 14 && 'is-soon')}>${n < 0 ? `晚了 ${-n} 天，有空再安排` : n === 0 ? '今天' : leftText(n, { left: '還有' }).replace('到期', '')}${r.clinic ? `・${r.clinic}` : ''}</small></span><${Icon} n="ellipsis" /></button></li>`; };
  return html`<section class="pt-sec"><header><h3>接下來</h3></header><ul class="pt-soon">${due.slice(0, 5).map(row)}</ul></section>`;
}
function Weight({ p, list }) {
  const w = weightsOf(list), last = w.at(-1), note = weightNote(w), add = () => openRecord(p.id, { value: { kind: 'weight', weight: null } });
  return html`<section class="pt-sec"><header><h3>體重</h3><small>${last ? relDate(last.date) : ''}</small><${Btn} kind="plain" size="s" icon="plus" onClick=${add}>量體重</${Btn}></header>${last ? html`<p class="pt-kg"><b>${last.value}</b>公斤<span>${note?.text || ''}</span></p>${w.length > 1 && html`<${LineChart} unit="公斤" data=${w.map(({ date, value }) => ({ date, value }))} height=${168} onPick=${() => {}} />`}${note?.big && html`<p class="pt-quiet">變化有一點大，下次看診可以順便提一下。</p>`}` : html`<p class="pt-quiet">一個月量一次就夠，曲線會畫在這裡。</p>`}</section>`;
}
const FILTERS = [['', '全部'], ['vaccine', '疫苗'], ['deworm', '驅蟲'], ['visit', '看診'], ['med', '用藥']];
function History({ p, list }) {
  const [f, setF] = useState(''), [all, setAll] = useState(false), base = list.filter((r) => r.kind !== 'weight'), rows = f ? base.filter((r) => r.kind === f) : base; if (!base.length) return null;
  return html`<section class="pt-sec"><header><h3>紀錄</h3></header>${base.length > 4 && html`<div class="cz-chips pt-filter">${FILTERS.map(([v, l]) => html`<button type="button" key=${v} class=${cx('cz-chip', f === v && 'is-on')} aria-pressed=${f === v} onClick=${() => setF(v)}><span>${l}</span></button>`)}</div>`}
    <ul class="pt-log">${rows.slice(0, all ? 500 : 6).map((r) => html`<li key=${r.id}><button type="button" onClick=${() => openRecord(p.id, { id: r.id })}><span class=${'pt-ic is-' + r.kind}><${Icon} n=${RECORDS[r.kind]?.icon || 'pencil'} /></span><span><b>${r.title}</b><small>${[r.kind === 'med' ? [r.dose, r.until ? `吃到 ${shortDate(r.until)}` : ''].filter(Boolean).join('，') : r.clinic, r.note, money(r.cost)].filter(Boolean).join('・')}</small></span><time>${shortDate(r.date)}</time></button>${(r.files || []).length > 0 && html`<${IconBtn} n="paperclip" label="看附件" onClick=${() => openFile(r.files[0])} />`}</li>`)}</ul>${!rows.length && html`<p class="pt-quiet">沒有這一類的紀錄</p>`}${rows.length > 6 && !all && html`<${Btn} kind="plain" onClick=${() => setAll(true)}>看全部 ${rows.length} 筆</${Btn}>`}</section>`;
}
const tel = (n) => 'tel:' + String(n).replace(/[^\d+#*,]/g, '');
/** 給臨時照顧的人看的：吃什麼、怕什麼、出事打給誰 */
function Life({ p }) {
  const rows = [['吃什麼', p.food], ['不能吃', p.allergy], ['喜歡', p.likes], ['害怕', p.fears], ['備註', p.note]].filter(([, v]) => v), calls = [[p.vet || '獸醫', p.vetPhone, 'stethoscope'], [p.sos || '24 小時醫院', p.sosPhone, 'siren'], [p.owner || '主人', p.ownerPhone, 'user-round']].filter(([, n]) => n);
  if (!rows.length && !calls.length) return html`<section class="pt-sec"><button type="button" class="pt-fill" onClick=${() => openPet({ id: p.id, open: 'life' })}><${Icon} n="clipboard-list" /><span><b>寫給臨時照顧的人</b><small>吃什麼、怕什麼、出事打給誰</small></span><${Icon} n="chevron-right" /></button></section>`;
  return html`<section class="pt-sec"><header><h3>照顧牠的時候</h3><${Btn} kind="plain" size="s" onClick=${() => openPet({ id: p.id, open: 'life' })}>修改</${Btn}></header>${rows.length > 0 && html`<dl class="lf-kv">${rows.map(([k, v]) => html`<dt key=${k}>${k}</dt><dd>${v}</dd>`)}</dl>`}${calls.length > 0 && html`<ul class="pt-calls">${calls.map(([name, n, icon]) => html`<li key=${name + n}><a href=${tel(n)}><${Icon} n=${icon} /><span><b>${name}</b><small>${n}</small></span><${Icon} n="phone" /></a></li>`)}</ul>`}</section>`;
}
