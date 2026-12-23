// 提醒卡：時間到了從上面滑下來。按「關閉」只是關掉提醒，不會當成做完；不會因為沒按就一直跳。
import { html } from '../core/lib.mjs';
import { alerts, dismiss, wayOf } from '../core/remind.mjs';
import { go } from '../core/router.mjs';
import { hm } from '../core/time.mjs';
import { Icon, IconBtn, Btn } from '../core/ui/base.mjs';
import { toast } from '../core/ui/overlay.mjs';
import { cx } from '../core/ui/hooks.mjs';

const clock = (t) => { try { const d = new Date(t), same = d.toDateString() === new Date().toDateString(); return (same ? '' : `${d.getMonth() + 1}/${d.getDate()} `) + hm(d); } catch { return ''; } };
export function Alerts() {
  const l = alerts.value.filter((a) => wayOf(a) === 'card'); if (!l.length) return null;   // 桌寵說的那幾則不再出卡片
  const act = async (a, x) => { try { await x.run?.(); } catch (e) { toast(e.message, { tone: 'bad' }); return; } dismiss(a.key); };
  return html`<div class="sh-als" role="region" aria-label="提醒" aria-live="assertive">${l.slice(-3).map((a) => html`<section class=${cx('sh-al cz-glass', a.urgent && 'is-urgent')} key=${a.key}>
    <header><span class=${cx('sh-al-ic', 't-' + (a.tone || 'cheese'))}><${Icon} n=${a.icon || 'bell-ringing'} /></span><div><b>${a.title}</b>${a.body && html`<p>${a.body}</p>`}${!a.list && html`<time>${clock(a.t)}</time>`}</div><${IconBtn} n="x" size="s" label="關閉提醒" onClick=${() => dismiss(a.key)} /></header>
    ${a.list && html`<ul>${a.list.slice(0, 6).map((x) => html`<li key=${x.key}><button type="button" onClick=${() => { dismiss(a.key); if (x.open) go(x.open); }}><time>${clock(x.t)}</time><span>${x.title}</span></button></li>`)}${a.list.length > 6 && html`<li class="cz-dim">還有 ${a.list.length - 6} 個</li>`}</ul>`}
    <footer>${(a.actions || []).slice(0, 4).map((x, i) => html`<${Btn} key=${x.id || i} size="s" kind=${i ? 'soft' : 'primary'} onClick=${() => act(a, x)}>${x.label}</${Btn}>`)}${a.open && html`<${Btn} size="s" kind=${a.actions?.length ? 'plain' : 'soft'} onClick=${() => { dismiss(a.key); go(a.open); }}>${a.list ? '看今天' : '打開'}</${Btn}>`}</footer>
  </section>`)}</div>`;
}
