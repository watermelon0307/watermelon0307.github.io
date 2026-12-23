// 設備：每一台下面是它的濾網與耗材，還剩多少用一條線表示；打開看得到維修過什麼、壞了打給誰。
import { html } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { today } from '../../core/time.mjs';
import { Btn, Empty, Icon, IconBtn, Page, confirm, cx, menu, toast } from '../../core/ui.mjs';
import { openForm } from './life/form.mjs';
import { Gone, attempt, money, shortDate, sum, uid } from './life/kit.mjs';
import { openFile } from './life/photo.mjs';
import { addGear, addRepair, changePart, gear } from './data.mjs';
import { everyText, gearIcon, partState } from './facts.mjs';

const leftWords = (s) => (s.left < 0 ? `可以換了` : s.left === 0 ? '今天可以換' : s.left < 60 ? `還有 ${s.left} 天` : `還有 ${Math.round(s.left / 30.4)} 個月`);
export function Part({ g, p, full }) {
  const s = partState(p, today()), ripe = s.left <= 0;
  return html`<div class=${cx('hm-part', ripe && 'is-ripe')}><span><b>${p.name}</b><small>${leftWords(s)}${p.stock > 0 ? `・備品 ${p.stock}` : full && p.stock === 0 && ripe ? '・沒有備品了' : ''}</small></span><i><u style=${{ width: s.part * 100 + '%' }}></u></i>${(ripe || full) && html`<${Btn} size="s" onClick=${(e) => { e.preventDefault(); attempt(() => changePart(g.id, p.id), `${p.name}好了，下次大約 ${shortDate(partState({ ...p, last: today() }, today()).next)}`); }}>好了</${Btn}>`}</div>`;
}
export function GearPage({ id, tabs }) {
  if (id) return html`<${One} id=${id} />`; const all = [...gear.all()].sort((a, b) => worst(a) - worst(b)), add = (size) => html`<${Btn} kind="primary" size=${size} icon="plus" onClick=${() => openGear()}>加一台</${Btn}>`;
  return html`<${Page} title="家" tabs=${tabs} actions=${all.length > 0 && add('s')}>${!all.length ? html`<${Empty} icon="plug" title="濾網多久沒洗了？" text="把冷氣、除濕機、濾水器記下來，該洗該換的時候會說。壞了也查得到型號和維修電話。" action=${add('m')} />` : html`<ul class="hm-gear">${all.map((g) => html`<li key=${g.id}><a href=${'#/home/gear/' + g.id}><span class="hm-tile"><${Icon} n=${g.icon || gearIcon(g.title)} /></span><b>${g.title}</b><small>${[g.place, g.model].filter(Boolean).join('・')}</small></a>${(g.parts || []).length > 0 ? g.parts.map((p) => html`<${Part} key=${p.id} g=${g} p=${p} />`) : html`<p class="hm-quiet">${g.repairs?.length ? `修過 ${g.repairs.length} 次，最近是 ${shortDate(g.repairs[0].at)}` : '沒有要換的耗材'}</p>`}</li>`)}</ul>`}</${Page}>`;
}
const worst = (g) => Math.min(9999, ...(g.parts || []).map((p) => partState(p, today()).left));
export const openGear = ({ id, value } = {}) => { const g = id ? gear.peek(id) : value || {}; return openForm({
  title: id ? `修改「${g.title}」` : '加一台設備', ok: id ? '儲存' : '加進來', value: g, fields: [{ id: 'title', label: '是什麼', required: '寫一下是什麼設備', auto: !id, placeholder: '客廳冷氣', hint: id ? null : '濾網、濾心這些常見的耗材會先幫你列好' }, { id: 'place', label: '放在哪', half: true, placeholder: '客廳' }, { id: 'model', label: '型號', half: true }, { id: 'service', label: '壞了找誰', half: true, placeholder: '原廠客服' }, { id: 'phone', label: '維修電話', half: true, inputmode: 'tel' },
    { id: 'serial', label: '序號', half: true, more: true }, { id: 'bought', label: '買的日期', type: 'date', half: true, more: true }, { id: 'manualUrl', label: '說明書網址', more: true, inputmode: 'url' }, { id: 'files', label: '說明書、保固卡', type: 'files', more: true }, { id: 'note', label: '備註', type: 'area', rows: 1, more: true }],
  save: (d) => (id ? gear.save(id, { ...d, icon: gearIcon(d.title) }) : addGear(d))
}).then((r) => { if (r?.id && !id) toast(`「${r.title}」加好了`, { undo: true }); return r; }); };
const openPart = (g, p) => openForm({
  title: p ? '修改耗材' : '加一樣耗材', size: 's', value: p || { every: 90, last: today(), stock: 0 }, remove: p && (() => attempt(() => gear.save(g.id, { parts: g.parts.filter((x) => x.id !== p.id) }), '拿掉了')), fields: [{ id: 'name', label: '要做什麼', required: '例如「換濾心」', placeholder: '換濾心', auto: !p }, { id: 'every', label: '幾天一次', type: 'number', unit: '天', half: true, required: '填幾天', hint: (d) => (d.every > 0 ? everyText({ every: +d.every }) : '') }, { id: 'last', label: '上次是哪天', type: 'date', half: true }, { id: 'stock', label: '家裡還有幾個備品', type: 'step', min: 0, max: 99 }],
  save: (d) => { const parts = g.parts || [], row = { id: p?.id || uid(), name: d.name, every: Math.max(1, Math.round(d.every)), last: d.last || today(), stock: d.stock || 0 }; return gear.save(g.id, { parts: p ? parts.map((x) => (x.id === p.id ? row : x)) : [...parts, row] }); }
});
const openRepair = (g, r) => openForm({
  title: r ? '修改維修紀錄' : `${g.title}修了什麼`, size: 's', value: r || { at: today(), service: g.service || '' }, remove: r && (() => attempt(() => gear.save(g.id, { repairs: g.repairs.filter((x) => x.id !== r.id) }), '刪掉了')), fields: [{ id: 'what', label: '怎麼了、怎麼修的', type: 'area', rows: 2, required: '寫一下修了什麼', placeholder: '不冷，補冷媒' }, { id: 'at', label: '哪天', type: 'date', half: true, required: true }, { id: 'cost', label: '花了多少', type: 'money', half: true }, { id: 'service', label: '誰來修的' }, { id: 'book', label: '順便記帳', type: 'toggle', when: (d) => !r && Number(d.cost) > 0 }, { id: 'files', label: '收據、照片', type: 'files' }],
  save: async ({ book, ...d }) => { const x = r ? gear.save(g.id, { repairs: g.repairs.map((y) => (y.id === r.id ? { ...y, ...d } : y)).sort((a, b) => (a.at < b.at ? 1 : -1)) }) : addRepair(g.id, d); if (book && d.cost > 0) await (await import('../ledger/data.mjs')).record({ title: `修${g.title}`, amount: d.cost, category: '居家', date: d.at, shop: d.service || '' }, { label: '記一筆維修費' }); return x; }
});
function One({ id }) {
  const g = gear.get(id), pane = usePane(); if (!g) return html`<${Gone} what="這台設備" home="#/home/gear" />`; const total = sum(g.repairs || [], (r) => r.cost);
  const drop = async () => { if (await confirm({ title: `刪除「${g.title}」？`, text: '維修紀錄會一起移到垃圾桶。', ok: '刪除', danger: true })) { attempt(() => gear.drop(id, `刪除「${g.title}」`), '刪掉了'); pane.go('#/home/gear', { replace: true }); } };
  const facts = [['型號', g.model], ['序號', g.serial], ['買的日期', g.bought && g.bought.replace(/-/g, '/')], ['備註', g.note]].filter(([, v]) => v);
  return html`<${Page} title=${g.title} note=${g.place} back=${() => pane.go('#/home/gear')} actions=${html`<${Btn} kind="primary" size="s" icon="wrench" onClick=${() => openRepair(g)}>記維修</${Btn}>`} more=${() => [{ label: '修改', icon: 'pencil', run: () => openGear({ id }) }, { label: '加一樣耗材', icon: 'plus', run: () => openPart(g) }, '-', { label: '刪除', icon: 'trash-2', danger: true, run: drop }]}>
    <div class="hm-one"><section class="hm-sec"><h2>濾網與耗材</h2>${(g.parts || []).map((p) => html`<div class="hm-edit" key=${p.id}><${Part} g=${g} p=${p} full /><${IconBtn} n="ellipsis" label=${`${p.name}：更多`} onClick=${(e) => menu(e.currentTarget, [{ label: `${everyText(p)}，修改`, icon: 'pencil', run: () => openPart(g, p) }, { label: '買了備品', icon: 'package-plus', run: () => attempt(() => gear.save(id, { parts: g.parts.map((x) => (x.id === p.id ? { ...x, stock: (x.stock || 0) + 1 } : x)) }), '備品加一個') }])} /></div>`)}<button type="button" class="hm-add" onClick=${() => openPart(g)}><${Icon} n="plus" />加一樣耗材</button></section>
      ${g.phone && html`<a class="hm-call" href=${'tel:' + g.phone.replace(/[^\d+#*,]/g, '')}><${Icon} n="phone" /><span><b>${g.service || '維修電話'}</b><small>${g.phone}</small></span></a>`}
      ${(facts.length > 0 || g.manualUrl || g.files?.length > 0) && html`<section class="hm-sec"><h2>資料</h2><dl class="lf-kv">${facts.map(([k, v]) => html`<dt key=${k}>${k}</dt><dd>${v}</dd>`)}${g.manualUrl && html`<dt>說明書</dt><dd><a class="hm-link" href=${/^https?:/i.test(g.manualUrl) ? g.manualUrl : 'https://' + g.manualUrl} target="_blank" rel="noopener">打開網頁</a></dd>`}${(g.files || []).map((f) => html`<dt key=${f.blobId}>附件</dt><dd><button type="button" class="hm-link" onClick=${() => openFile(f)}>${f.name}</button></dd>`)}</dl></section>`}
      <section class="hm-sec"><h2>維修紀錄${total > 0 && html`<small>共 ${money(total)}</small>`}</h2>${g.repairs?.length ? html`<ul class="hm-fix">${g.repairs.map((r) => html`<li key=${r.id}><button type="button" onClick=${() => openRepair(g, r)}><time>${shortDate(r.at)}</time><span><b>${r.what}</b><small>${[r.service, money(r.cost)].filter(Boolean).join('・')}</small></span></button></li>`)}</ul>` : html`<p class="hm-quiet">還沒修過。修了記一筆，下次師傅問就答得出來。</p>`}</section></div></${Page}>`;
}
