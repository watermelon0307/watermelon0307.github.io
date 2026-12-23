// 收據帶入與掃條碼：把買的東西變成冰箱裡的東西，順便可以記帳。
import { html, useMemo, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { today } from '../../core/time.mjs';
import { Area, Btn, Check, confirm, pickFiles, prompt, sheet, toast } from '../../core/ui.mjs';
import { parseReceipt } from '../../text/index.mjs';
import { Foot, attempt, money, shortDate } from '../home/life/kit.mjs';
import { readPhoto } from '../home/life/read.mjs';
import { scanCode } from '../home/life/scan.mjs';
import { fillIn, isKnown, placeName, readOne } from './foods.mjs';
import { codeName, putIn, qtyLabel } from './data.mjs';
import { Food } from './art.mjs';

const SHAPE = '{"store":"店名","date":"YYYY-MM-DD","total":金額數字,"items":[{"name":"品名","qty":數量,"price":金額}]}';
export const openReceipt = () => sheet(({ close }) => html`<${Receipt} close=${close} />`, { title: '把收據放進冰箱', size: 's' }).done;

function Receipt({ close }) {
  const [text, setText] = useState(''), [read, setRead] = useState(null), [busy, setBusy] = useState(false), [off, setOff] = useState({}), [book, setBook] = useState(false);
  const got = useMemo(() => read || (text.trim() ? parseReceipt(text, { now: new Date() }) : null), [text, read]), rows = (got?.items || []).filter((i) => i.name).map((i) => ({ ...fillIn({ ...readOne(i.name), qty: i.qty || 1 }, today()), known: isKnown(i.name), price: i.price })).filter((x) => x.name), on = (i) => (off[i] === undefined ? rows[i].known : !off[i]);
  const photo = async () => { const [f] = await pickFiles({ accept: 'image/*' }); if (!f) return; setBusy(true); const r = await attempt(() => readPhoto(f, SHAPE)); if (r?.data) setRead({ ...r.data, photo: r.photo }); setBusy(false); };
  const save = async () => {
    const list = rows.filter((_, i) => on(i)); if (!list.length) { toast('先勾要放進冰箱的', { tone: 'warn' }); return; }
    const done = await attempt(() => putIn(list), `${list.length} 樣放進冰箱了`); if (!done) return;
    if (book && got.total) await attempt(async () => (await import('../ledger/data.mjs')).record({ title: got.store || '採買', amount: got.total, category: '餐飲', date: got.date || today(), shop: got.store || '' }, { label: '記一筆採買', files: read?.photo ? [read.photo] : undefined })); close();
  };
  return html`<div class="lf-form"><div class="lf-full">${read ? html`<p class="cz-dim">${[got.store, shortDate(got.date), money(got.total)].filter(Boolean).join('・')}</p>` : html`<${Area} rows=${5} auto value=${text} placeholder=${'把電子發票或購物明細貼上來\n鮮乳 1 89\n雞蛋 1 65'} aria-label="收據文字" onInput=${setText} />`}</div>
    ${!read && html`<div class="lf-full"><${Btn} icon="camera" busy=${busy} onClick=${photo}>讀收據照片</${Btn}></div>`}
    ${rows.length > 0 && html`<ul class="lf-full kt-rows">${rows.map((x, i) => html`<li key=${i}><${Check} on=${on(i)} onChange=${(v) => setOff({ ...off, [i]: !v })} label=${x.name} /><${Food} name=${x.name} size=${32} /><span><b>${x.name}</b><small>${[qtyLabel(x), placeName(x.place), x.expire && `約 ${shortDate(x.expire)}`].filter(Boolean).join('・')}</small></span><em>${money(x.price)}</em></li>`)}</ul>`}
    ${got?.total > 0 && html`<label class="lf-full kt-book"><${Check} on=${book} onChange=${setBook} label="順便記帳" /><span>順便記帳 ${money(got.total)}</span></label>`}
    ${text.trim() && !rows.length && html`<p class="lf-note">還看不出品項。一行寫一樣，例如「鮮乳 1 89」。</p>`}
    <${Foot} ok="放進冰箱" disabled=${!rows.length} onOk=${save} /></div>`;
}

/** 掃條碼 → 名稱。掃過的記得；沒掃過的問一次，或在同意後到 Open Food Facts 查 */
export async function scanFood() {
  const code = await scanCode({ title: '掃商品條碼' }); if (!code) return null;
  const known = codeName(code); if (known) return [known.name, known.size].filter(Boolean).join('');
  const found = await lookUp(code), name = await prompt({ title: '這是什麼', text: found ? '查到的名稱，可以改短一點。下次掃就會記得。' : `條碼 ${code}。取個名字，下次掃就會記得。`, value: found || '', placeholder: '例如：鮮乳', ok: '記住' });
  if (!name?.trim()) return null;
  settings.set('kitchen.codes', { ...settings.peek('kitchen.codes', {}), [code]: { name: name.trim() } }); return name.trim();
}
async function lookUp(code) {
  if (settings.peek('ai.localOnly', false) || !navigator.onLine || !/^\d{8,13}$/.test(code)) return null;
  let ok = settings.peek('kitchen.lookup'); if (ok === undefined) { ok = await confirm({ title: '要上網查名稱嗎', text: '會把這串條碼數字送到 Open Food Facts（公開的食品資料庫）。以後都照這次的選擇，可以在廚房的「提醒」裡改。', ok: '查', cancel: '不用' }); settings.set('kitchen.lookup', !!ok); }
  if (!ok) return null;
  try { const { request } = await import('../../connect/http.mjs'), p = (await request(`https://world.openfoodfacts.org/api/v2/product/${code}.json`, { query: { fields: 'product_name,product_name_zh,brands,quantity' }, as: 'json', timeout: 8, name: '食品資料庫（openfoodfacts.org）' })).data?.product; return p?.product_name_zh || p?.product_name || null; } catch { return null; }
}
