// 記一筆的其他欄位：店家、幣別與匯率、標籤、專案、備註。平常收著，要用才打開。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { Area, Btn, Field, Input, Select, TagField, confirm, sheet, toast } from '../../core/ui.mjs';
import { rateNote, rateOf, setRate, updateRates } from '../calc/rates.mjs';
import { base, entries } from './data.mjs';
import { CODES, nameOf } from './money.mjs';

/** 匯率：用過的先帶出來；可以自己填，也可以從公開網站更新 */
export function RateField({ from, to, value, onChange }) {
  const known = rateOf(from, to),
    [busy, setBusy] = useState(false);
  if (from === to) return null;
  return html`<${Field} label=${`1 ${nameOf(from)}換多少${nameOf(to)}`} hint=${value ? '會記住，下次先帶出來' : known ? rateNote() : '沒有匯率也能記，只是不會算進合計'}><div class="lg-rate"><${Input} inputmode="decimal" value=${value ? String(value) : known ? String(+known.toPrecision(5)) : ''} placeholder="例如 0.21" onInput=${(v) => { const n = Number(v); onChange(n > 0 ? n : null); }} /><${Btn} busy=${busy} icon="refresh-cw" onClick=${async () => { setBusy(true); const ok = await updateRates({ confirm, toast }); setBusy(false); if (ok) onChange(rateOf(from, to)); }}>更新</${Btn}></div></${Field}>`;
}
function More({ d, set, focus, close }) {
  const box = useRef();
  useEffect(() => { if (focus) box.current?.querySelector(`[data-f="${focus}"] button, [data-f="${focus}"] select`)?.focus(); }, []);
  const [x, setX] = useState({ shop: d.shop, currency: d.currency, rate: d.rate, tags: d.tags, projectId: d.projectId, note: d.note }),
    put = (p) => setX((o) => ({ ...o, ...p })),
    projects = store.all('project', { archived: false });
  const used = [
      ...new Set([
        base(),
        ...entries()
          .slice(0, 300)
          .map((e) => e.currency || 'TWD')
      ])
    ],
    codes = [...used, ...CODES.filter((c) => !used.includes(c))];
  const ok = () => {
    if (x.currency !== base() && x.rate && base() === 'TWD')
      try {
        setRate(x.currency, x.rate);
      } catch {
        /* 清單外的幣別只記在這一筆 */
      }
    set(x);
    close();
  };
  return html`<form class="cz-form" ref=${box} onSubmit=${(e) => { e.preventDefault(); ok(); }}>
    <${Field} label="店家"><${Input} value=${x.shop || ''} placeholder="在哪裡買的" onInput=${(shop) => put({ shop })} /></${Field}>
    <div data-f="currency"><${Field} label="幣別"><${Select} label="幣別" value=${x.currency} options=${codes.map((c) => ({ v: c, label: `${nameOf(c)} ${c}` }))} onChange=${(currency) => put({ currency, rate: null })} /></${Field}></div>
    <${RateField} from=${x.currency} to=${base()} value=${x.rate} onChange=${(rate) => put({ rate })} />
    <${Field} label="標籤"><${TagField} value=${x.tags || []} onChange=${(tags) => put({ tags })} /></${Field}>
    ${projects.length > 0 && html`<${Field} label="專案"><${Select} label="專案" value=${x.projectId || ''} options=${[{ v: '', label: '沒有' }, ...projects.map((p) => ({ v: p.id, label: p.title || '未命名專案' }))]} onChange=${(v) => put({ projectId: v || null })} /></${Field}>`}
    <${Field} label="備註"><${Area} value=${x.note || ''} rows=${2} onInput=${(note) => put({ note })} /></${Field}>
    <${Btn} type="submit" kind="primary" size="l" block>好了</${Btn}></form>`;
}
/** focus：打開時直接停在哪一欄，例如 'currency' */
export const openMore = (d, set, { focus } = {}) => sheet(({ close }) => html`<${More} d=${d} set=${set} focus=${focus} close=${close} />`, { title: '更多', size: 's' });
