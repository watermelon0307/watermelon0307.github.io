// 區域：牆上畫一塊，拖進來就歸類。可以順便排日期、加標籤、換顏色、標成做完。
import { store } from '../../core/store.mjs';
import { mix, isHex } from '../../core/color.mjs';
import { today, addDays, weekday, isDate, fmtRelDay, nowISO } from '../../core/time.mjs';

export const DAY_RULES = [['today', '今天'], ['tomorrow', '明天'], ['week', '這星期五'], ['next', '下星期一'], ['', '清掉日期']];
export const dayOf = (rule, day = today()) => (rule === '' ? null : isDate(rule) ? rule : { today: day, tomorrow: addDays(day, 1), week: addDays(day, Math.max(0, 5 - weekday(day))), next: addDays(day, 8 - weekday(day)) }[rule] ?? undefined);
/** 拖進這個區域要改什麼；沒有要改就回 null */
export function rulePatch(zone, o) {
  const r = zone?.data?.rule; if (!r || !o) return null; const up = {}; if ('due' in r) { const d = dayOf(r.due); if (d !== undefined && (o.due || null) !== d) Object.assign(up, d ? { due: d, ...(o.start && o.start > d && { start: d }) } : { due: null, start: null }); }
  if (r.tag && !(o.tags || []).includes(r.tag)) up.tags = [...(o.tags || []), r.tag]; if (r.color && isHex(r.color) && o.color !== r.color) up.color = r.color; if (r.done && !o.done) Object.assign(up, { done: true, doneAt: nowISO() }); return Object.keys(up).length ? up : null;
}
export function sayRule(zone, up, n) { const what = [up.done && '標成做完', 'due' in up && (up.due ? `排到 ${fmtRelDay(up.due)}` : '拿掉日期'), up.tags && `加上 #${zone.data.rule.tag}`, up.color && '換了顏色'].filter(Boolean).join('、'); return `${n > 1 ? n + ' 張' : ''}放進「${zone.data.title || '區域'}」：${what}`; }
export const ruleText = (rule) => { if (!rule) return '只是放在一起'; const out = ['due' in rule && (rule.due === '' ? '清掉日期' : `排到${DAY_RULES.find(([k]) => k === rule.due)?.[1] || fmtRelDay(rule.due)}`), rule.tag && `加上 #${rule.tag}`, rule.color && '換成區域的顏色', rule.done && '標成做完'].filter(Boolean); return out.join('、') || '只是放在一起'; };

export function paintZone(session, n, el, ctx) {
  let p = el.swZone; if (!p) { el.textContent = ''; el.classList.add('sw-z'); p = el.swZone = { head: document.createElement('header'), name: document.createElement('b'), count: document.createElement('span'), hint: document.createElement('p') }; p.head.dataset.cvDrag = ''; p.head.append(p.name, p.count); el.append(p.head, p.hint); }
  el.dataset.look = session.wall?.look || 'cream'; if (isHex(n.data.tint)) el.style.setProperty('--z', n.data.tint); else el.style.removeProperty('--z');
  const kids = session.surface ? session.surface.getDoc().nodes.reduce((k, x) => k + (x.parentId === n.id && x.type === 'note'), 0) : store.all('sticky').filter((s) => s.zoneId === n.id).length;
  if (p.title !== n.data.title) p.name.textContent = p.title = n.data.title || ''; p.count.textContent = kids || ''; p.hint.textContent = kids ? '' : n.data.hint || ''; p.name.hidden = !!ctx.editing;
  if (!ctx.editing) { p.input?.remove(); p.input = null; return; } if (p.input) return;
  const i = p.input = document.createElement('input'); Object.assign(i, { className: 'sw-z-in', value: n.data.title || '', placeholder: '區域名稱', maxLength: 40 }); i.setAttribute('aria-label', '區域名稱'); session.typing = { id: n.id, zone: true, text: i.value }; i.addEventListener('input', () => { if (session.typing) session.typing.text = i.value; ctx.edit.input(i.value); }); i.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); e.stopPropagation(); ctx.edit.finish(); } }); p.head.prepend(i); i.focus({ preventScroll: true }); i.select();
}
export function zoneLod(n, night) { const c = isHex(n.data.tint) ? n.data.tint : night ? '#8a8478' : '#b9b09e'; return { fill: mix(c, night ? '#201d19' : '#ffffff', night ? 0.82 : 0.76), stroke: null, bars: null }; }
export function drawZone(n, p, { w, h }) { const c = isHex(n.data.tint) ? n.data.tint : '#b9b09e'; p.rect(0, 0, w, h, { radius: 18, fill: c, opacity: 0.2 }); if (n.data.title) p.text(n.data.title, 22, 25, { size: 17, weight: 600, color: 'ink' }); }
