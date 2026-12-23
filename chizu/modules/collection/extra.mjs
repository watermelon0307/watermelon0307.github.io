// 自己加的欄位：在資料庫裡加的欄位，這裡也看得到、改得到。
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { Icon } from '../../core/ui.mjs';
import { Cell, collectionSource } from '../../views/index.mjs';
import { editField } from '../../views/fieldedit.mjs';
import { bookOf } from './data.mjs';

export default function Extra({ id, part }) {
  const b = bookOf(part), source = collectionSource(b.find()?.id), r = store.get(id); if (!source || !r) return null; const own = new Set(b.fields.map((f) => f.id)), list = source.fields.filter((f) => !f.main && !own.has(f.id));
  return html`<div class="cl-facts is-own">${list.map((f) => html`<div key=${f.id}><dt>${f.name}</dt><dd><${Cell} field=${f} source=${source} item=${r} value=${source.get(r, f.id)} onChange=${(v) => source.set([id], f.id, v)} placeholder="填一下" /></dd></div>`)}<button type="button" class="cl-more" onClick=${() => editField(source, null, {})}><${Icon} n="plus" />自己加一個欄位</button></div>`;
}
