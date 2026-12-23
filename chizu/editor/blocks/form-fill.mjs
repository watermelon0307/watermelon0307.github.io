// 在文章裡直接填一份表單。題目怎麼畫、回覆怎麼收都用「表單」自己的，這裡只負責打開；按了才載入。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { nowISO } from '../../core/time.mjs';
import { isDark } from '../../core/theme.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';
import { sheet } from '../../core/ui/overlay.mjs';
import { Player } from '../../modules/forms/fill/player.mjs';
import { take, isClosed } from '../../modules/forms/model.mjs';
import { Pic, wantFont } from '../../modules/forms/mini.mjs';
import { copyOut } from '../../modules/forms/receive.mjs';
import { Trouble } from './kit.mjs';

for (const f of ['fill/player.css', 'style.css']) loadCSS(new URL('../../modules/forms/' + f, import.meta.url).href);

function Filler({ id }) {
  const form = store.get(id), hasCalc = !!form?.questions?.some((q) => q.type === 'calc'), [calculate, setCalc] = useState(null);
  useEffect(() => { if (hasCalc) import('../../calc/formula.mjs').then((m) => setCalc(() => m.calculate)); }, [hasCalc]);
  if (!form || form.deletedAt || isClosed(form)) return html`<${Trouble} icon="clipboard-list" text="這份表單已經停止收回覆了" />`;
  wantFont(form.look);
  const send = async (a, { ms }) => { await take(id, { a, at: nowISO(), ms }, { via: 'kiosk' }); copyOut(id); };
  return html`<div class="fz-tryin"><${Player} form=${form} ctx=${{ seed: 'n' + id, dark: isDark.value, Img: Pic, calculate }} onSend=${send} after=${({ restart }) => html`<button type="button" class="ff-link" onClick=${restart}>再填一份</button>`} /></div>`;
}
export const openFill = (form) => sheet(() => html`<${Filler} id=${form.id} />`, { title: '填表單', size: 'full', center: true, cls: 'fz-try' });
