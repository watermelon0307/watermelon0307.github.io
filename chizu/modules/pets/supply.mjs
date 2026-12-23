// 寵物頁的「用品」：飼料、貓砂、罐頭還能用幾天。開新的一包、買了、加到購物清單都在這裡。
import { html } from '../../core/lib.mjs';
import { isOn, runTool } from '../../core/registry.mjs';
import { today } from '../../core/time.mjs';
import { Btn, Icon, cx, menu, toast } from '../../core/ui.mjs';
import { openForm } from '../home/life/form.mjs';
import { attempt } from '../home/life/kit.mjs';
import { isLow, stockLeft, stockText } from '../home/life/stock.mjs';
import { SUPPLIES, supplyKind } from './facts.mjs';
import { addSupply, boughtSupply, countSupply, family, onList, openSupply, pets, putOnList, supplies, suppliesFor, whose } from './data.mjs';

const isPack = (d) => d.by !== 'count', isCount = (d) => d.by === 'count';
/** 新增或修改。先選是什麼，怎麼算、大約幾天會先填好 */
export function openSupplyForm({ id, petId } = {}) {
  const old = id && supplies.peek(id), mates = family(), have = old && stockLeft(old, today()).have, start = (v) => { const k = supplyKind(v); return { by: k.by, unit: k.unit, lasts: k.lasts ?? null, perDay: k.perDay ?? null }; };
  return openForm({
    title: old ? `修改「${old.title}」` : '加用品', ok: old ? '儲存' : '加進來', value: old ? { ...old, stock: have, spare: old.stock || 0 } : { kind: 'food', opened: today(), stock: 0, lead: 7, petIds: mates.length > 1 && petId ? [petId] : [], ...start('food') }, remove: old && (() => attempt(() => supplies.drop(id, `刪除「${old.title}」`), '刪掉了')),
    fields: [
      { id: 'kind', label: '是什麼', type: 'opts', cols: 4, options: SUPPLIES.map(({ v, label, icon }) => ({ v, label, icon })), change: (v) => start(v) },
      { id: 'title', label: '名稱', required: '寫一下是哪一款', placeholder: '室內貓飼料 3 公斤', auto: !old },
      mates.length > 1 && { id: 'petIds', label: '給誰用', type: 'multi', options: mates.map((p) => ({ v: p.id, label: p.title })), hint: '不選就是大家一起用' },
      { id: 'by', label: '怎麼用', type: 'seg', options: [{ v: 'pack', label: '一包用好幾天' }, { v: 'count', label: '一天用幾個' }] },
      { id: 'opened', label: '現在這包哪天開的', type: 'date', half: true, when: isPack, placeholder: '還沒開' }, { id: 'lasts', label: '一包大約用幾天', type: 'number', unit: '天', half: true, when: isPack, hint: '先猜一個，開下一包時會自己修準' },
      { id: 'perDay', label: '一天用幾個', type: 'number', half: true, when: isCount }, { id: 'stock', label: '家裡有幾個', type: 'number', half: true, when: isCount }, { id: 'spare', label: '還沒開的有幾包', type: 'step', min: 0, max: 99, when: isPack },
      { id: 'lead', label: '剩幾天的時候提醒', type: 'number', unit: '天', half: true, more: true, def: 7 }, { id: 'unit', label: '單位', half: true, more: true, def: supplyKind(old?.kind || 'food').unit, list: ['包', '袋', '罐', '盒', '瓶', '片', '顆'] }, { id: 'size', label: '規格', half: true, more: true, placeholder: '3 公斤' }, { id: 'price', label: '一包多少錢', type: 'money', half: true, more: true }, { id: 'shop', label: '在哪裡買', more: true }, { id: 'note', label: '備註', type: 'area', rows: 1, more: true }
    ].filter(Boolean),
    // 一天用幾個的：數字沒動就別重寫，不然扣過的會再扣一次
    save: ({ spare, stock, ...d }) => { const same = old?.by === 'count' && isCount(d) && Number(stock) === have, row = { ...d, icon: supplyKind(d.kind).icon, ...(isPack(d) ? { stock: Number(spare) || 0 } : same ? {} : { stock: Number(stock) || 0, countedAt: today() }) }; return old ? supplies.save(id, row) : addSupply(row); }
  }).then((r) => { if (r?.id && !old) toast(`${r.title}加進來了，${stockText(r, today())}`, { undo: true }); return r; });
}
const openBuy = (s) => openForm({
  title: `買了${s.title}`, size: 's', ok: '補上', value: { n: s.by === 'count' ? 12 : 1, cost: s.price || null, shop: s.shop || '' }, fields: [{ id: 'n', label: `幾${s.unit || '包'}`, type: 'step', min: 1, max: 999 }, { id: 'cost', label: '花了多少', type: 'money', half: true }, { id: 'shop', label: '在哪裡買', half: true }, isOn('ledger') && { id: 'book', label: '順便記帳', type: 'toggle', when: (d) => Number(d.cost) > 0 }].filter(Boolean),
  save: async ({ n, cost, shop, book }) => { const r = boughtSupply(s.id, Number(n) || 1, { ...(shop && { shop }), ...(cost > 0 && { price: s.by === 'count' ? s.price : Math.round(cost / (Number(n) || 1)) }) }); if (book && cost > 0) await (await import('../ledger/data.mjs')).record({ title: s.title, amount: cost, category: '寵物', date: today(), shop }, { label: '記一筆寵物花費' }); return r; }
}).then((r) => r?.id && toast(stockText(r, today()), { undo: true }));
const openCount = (s) => openForm({ title: s.title, size: 's', ok: '就是這樣', value: { n: stockLeft(s, today()).have }, fields: [{ id: 'n', label: `手邊還剩幾${s.unit || '包'}`, type: 'step', min: 0, max: 999 }], save: ({ n }) => countSupply(s.id, Number(n) || 0) });
const toList = (s) => (isOn('kitchen') ? attempt(() => putOnList(s.id), `${s.title}放到購物清單了`) : attempt(() => runTool('create_task', { title: `買${s.title}` }), '記成待辦了'));

export function Supplies({ p }) {
  const list = suppliesFor(p.id), day = today(), wanted = onList();
  const more = (s) => (e) => menu(e.currentTarget, [s.by === 'count' ? { label: '重新數一下', icon: 'list-checks', run: () => openCount(s) } : { label: '開了新的一包', icon: 'package-open', run: () => attempt(() => openSupply(s.id), stockLeft(s, day).have ? null : '記好了') }, { label: '買了', icon: 'plus', run: () => openBuy(s) }, !wanted.has(s.id) && { label: '加到購物清單', icon: 'shopping-basket', run: () => toList(s) }, '-', s.by !== 'count' && { label: '剩下的沒開的有幾包', icon: 'list-checks', run: () => openCount(s) }, { label: '修改', icon: 'pencil', run: () => openSupplyForm({ id: s.id }) }].filter(Boolean), { title: s.title });
  return html`<section class="pt-sec"><header><h3>用品</h3><${Btn} kind="plain" size="s" icon="plus" onClick=${() => openSupplyForm({ petId: p.id })}>加用品</${Btn}></header>${list.length ? html`<ul class="pt-stock">${list.map((s) => { const low = isLow(s, day), { share } = stockLeft(s, day), who = pets.all().length > 1 && whose(s); return html`<li key=${s.id} class=${cx(low && 'is-low')}><button type="button" onClick=${more(s)}><span class="pt-ic"><${Icon} n=${supplyKind(s.kind).icon} /></span><span><b>${s.title}</b><small class=${cx('lf-due', low && 'is-soon')}>${stockText(s, day)}${who && who !== p.title ? `・${who}一起用` : ''}</small><i aria-hidden="true" style=${{ '--p': Math.round(share * 100) + '%' }} /></span></button>${wanted.has(s.id) ? html`<a href="#/kitchen/shop">在購物清單</a>` : low && html`<${Btn} size="s" onClick=${() => toList(s)}>要買</${Btn}>`}</li>`; })}</ul>` : html`<p class="pt-quiet">飼料、貓砂記一次，就知道還能用幾天，快沒了會提醒你。</p>`}</section>`;
}
