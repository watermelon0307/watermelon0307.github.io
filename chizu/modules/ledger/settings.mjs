// 設定頁的「記帳」：主要幣別與匯率、分類的順序與名稱、收據怎麼讀。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { Btn, Card, Field, Icon, IconBtn, Input, List, Row, Section, Seg, Select, Toggle, confirm, loadCSS, menu, pickIcon, prompt, toast } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { rateNote, rateOf, setRate, updateRates } from '../calc/rates.mjs';
import { base, budgets, entries, myCats, setBudget } from './data.mjs';
import { setSub, subs } from '../subs/data.mjs';
import { catList, catName } from './cats.mjs';
import { CODES, nameOf } from './money.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const box = (t) => (t === 'in' ? 'in' : 'out'),
  write = (type, list) =>
    settings.set('ledger.cats', (o) => ({
      out: o?.out || [],
      in: o?.in || [],
      [box(type)]: list.map(({ name, icon, off, was }) => ({ name, icon, ...(off && { off }), ...(was && was !== name && { was }) }))
    }));
/** 用過舊名字的都一起改：帳、固定收支、訂閱、收據、預算。→ 改了幾筆帳 */
function swapName(from, name, type) {
  const l = store.all('expense').filter((e) => catName(e.category, e.type) === from && box(e.type) === type);
  store.tx(`分類「${from}」改成「${name}」`, () => {
    for (const e of [...l, ...(type === 'out' ? store.all('receipt') : []), ...store.all('bill').filter((b) => box(b.type) === type)])
      if (e.category === from || l.includes(e)) store.update(e.id, { category: name });
    if (type === 'out') {
      for (const s of subs()) if (s.category === from) setSub(s.id, { category: name });
      for (const [k, b] of Object.entries(budgets()))
        if (b.cats?.[from]) {
          const { [from]: v, ...rest } = b.cats;
          setBudget(k, { ...b, cats: { ...rest, [name]: v } });
        }
    }
  });
  return l;
}
function Cats() {
  const [type, setType] = useState('out'),
    mine = myCats(),
    shown = catList(type, mine),
    hidden = (mine?.[type] || []).filter((c) => c.off),
    all = [...shown, ...hidden],
    save = (l) => write(type, l),
    move = (i, by) => {
      const l = [...shown],
        [x] = l.splice(i, 1);
      l.splice(Math.max(0, i + by), 0, x);
      save([...l, ...hidden]);
    };
  const rename = async (c) => {
    const name = (
      await prompt({
        title: '分類名稱',
        value: c.name,
        validate: (v) => (!v.trim() ? '名稱不能空白' : all.some((x) => x.name === v.trim() && x.name !== c.name) ? '已經有這個分類了' : '')
      })
    )?.trim();
    if (!name || name === c.name) return;
    const l = swapName(c.name, name, type);
    save(all.map((x) => (x.name === c.name ? { ...x, name, was: x.was || x.name } : x)));
    toast(l.length ? `改好了，${l.length} 筆帳也一起改了` : '改好了', { icon: 'check' });
  };
  const add = async () => {
    const name = (
      await prompt({
        title: '新的分類',
        placeholder: '例如 咖啡',
        validate: (v) => (!v.trim() ? '名稱不能空白' : shown.some((x) => x.name === v.trim()) ? '已經有這個分類了' : '')
      })
    )?.trim();
    if (name) save([{ name, icon: 'tag' }, ...all.filter((x) => x.name !== name)]);
  };
  return html`<${Section} title="分類" note="常用的會自動排前面" action=${html`<${Btn} size="s" kind="plain" icon="plus" onClick=${add}>新增</${Btn}>`}><${Seg} block label="收支" value=${type} options=${[{ v: 'out', label: '支出' }, { v: 'in', label: '收入' }]} onChange=${setType} /><${Card} class="lg-catcard"><div class="lg-catset">${shown.map((c, i) => html`<div key=${c.name}><${IconBtn} n=${c.icon} label=${`${c.name}的圖示`} onClick=${async (e) => { const icon = await pickIcon(e.currentTarget, c.icon); if (icon) save(all.map((x) => (x.name === c.name ? { ...x, icon } : x))); }} /><b>${c.name}</b><${IconBtn} n="dots-three" label=${`${c.name}的選項`} onClick=${(e) => menu(e.currentTarget, [{ label: '改名稱', icon: 'pencil', run: () => rename(c) }, ...(i ? [{ label: '往前移', icon: 'arrow-up', run: () => move(i, -1) }] : []), ...(i < shown.length - 1 ? [{ label: '往後移', icon: 'arrow-down', run: () => move(i, 1) }] : []), { label: '不要出現', icon: 'eye-slash', run: () => save(all.map((x) => (x.name === c.name ? { ...x, off: true } : x))) }])} /></div>`)}${hidden.filter((c) => !shown.some((x) => x.name === c.name)).map((c) => html`<div key=${c.name} class="is-off"><${IconBtn} n=${c.icon || 'tag'} label=${c.name} disabled /><span>${c.name}</span><${Btn} size="s" kind="plain" onClick=${() => save(all.map((x) => (x.name === c.name ? { ...x, off: false } : x)))}>放回來</${Btn}></div>`)}</div></${Card}></${Section}>`;
}
function Rates() {
  const home = base(),
    used = [
      ...new Set(
        entries()
          .map((e) => e.currency)
          .filter((c) => c && c !== home)
      )
    ],
    [busy, setBusy] = useState(false),
    list = [...new Set([...used, 'USD', 'JPY'])].filter((c) => c !== home).slice(0, 8);
  return html`<${Section} title="幣別" note=${rateNote()} action=${html`<${Btn} size="s" kind="plain" icon="refresh-cw" busy=${busy} onClick=${async () => { setBusy(true); await updateRates({ confirm, toast }); setBusy(false); }}>更新匯率</${Btn}>`}><${Field} label="主要用哪一種錢"><${Select} label="主要幣別" value=${home} options=${CODES.map((c) => ({ v: c, label: `${nameOf(c)} ${c}` }))} onChange=${(v) => settings.set('ledger.base', v)} /></${Field}>${home === 'TWD' && html`<div class="lg-maps">${list.map((c) => html`<label key=${c}><span>${nameOf(c)}</span><${Input} inputmode="decimal" value=${rateOf(c, 'TWD') ? String(+rateOf(c, 'TWD').toPrecision(5)) : ''} placeholder="1 單位換多少台幣" onChange=${(v) => { try { if (String(v).trim()) setRate(c, Number(v)); } catch (e) { toast(e.message, { tone: 'bad' }); } }} /></label>`)}</div>`}</${Section}>`;
}
export default function LedgerSettings() {
  const pane = usePane();
  return html`<div class="lg lg-set"><${Cats} /><${Rates} /><${Section} title="收據"><${Field} row label="讀不出來時，請芝芝看圖" hint="照片會送給你選的 AI 服務"><${Toggle} on=${settings.get('receipts.ai', true)} label="請芝芝看圖" onChange=${(v) => settings.set('receipts.ai', v)} /></${Field}></${Section}><${List}><${Row} icon="file-spreadsheet" title="匯入與匯出" meta=${html`<${Icon} n="caret-right" size=${16} />`} onClick=${() => pane.go('#/ledger/import')} /></${List}></div>`;
}
