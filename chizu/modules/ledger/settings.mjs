// 設定 → 通知與提醒 → 固定收支
import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { Section, Field, List, Toggle, TimeField } from '../../core/ui.mjs';
import { remindOf } from './tools.mjs';

export default function LedgerRemind() {
  const c = remindOf(settings.get), put = (p) => settings.set('ledger.remind', (o = {}) => ({ ...o, ...p }));
  return html`<${Section} title="固定收支"><${List}><${Field} row label="到期前提醒" hint="每一筆可以自己選提前幾天"><${Toggle} on=${c.on} label="到期前提醒" onChange=${(on) => put({ on })} /></${Field}>${c.on && html`<${Field} row label="幾點提醒"><${TimeField} size="s" clear=${false} value=${c.at} onChange=${(at) => put({ at })} /></${Field}><${Field} row label="通知裡寫出金額" hint="關著時只寫名稱"><${Toggle} on=${c.amount} label="通知裡寫出金額" onChange=${(amount) => put({ amount })} /></${Field}>`}</${List}></${Section}>`;
}
