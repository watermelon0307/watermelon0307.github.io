// 手帳。寬的畫面攤開兩頁，窄的一次一頁；也可以看整個月貼了什麼。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { runTool, isOn } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { today, addDays, addMonths, startOfMonth, monthGrid, toDate, fmtDate, fmtRelDay, diffDays, WEEK } from '../../core/time.mjs';
import { settings } from '../../core/settings.mjs';
import { Page, Icon, IconBtn, Btn, cx, popover, pickDate, toast, confirm, download, useSize, loadCSS } from '../../core/ui.mjs';
import { ChizuFace } from '../../mascot/index.mjs';
import { usePlace } from '../../ai/context.mjs';
import { PROMPTS } from '../notes/types.mjs';
import { W, H, MOODS, byDate, pageOf, pairOf, setMood, isBlank, wordsOf } from './data.mjs';
import { lastMood, moodOf } from '../health/data.mjs';
import { Desk } from './desk.mjs';
import { Paper } from './page.mjs';
import { MainBar, SelBar, PenBar, fillPhoto } from './bars.mjs';

for (const f of ['iansui', 'huninn']) loadCSS(new URL(`../../fonts/${f}.css`, import.meta.url).href);
const NONE = { sel: null, edit: false, pen: null }, isDay = (s) => /^\d{4}-\d\d-\d\d$/.test(s || '');

export default function Journal({ path, query }) {
  const pane = usePane(), a = path[0], j = a && !/^\d{4}-/.test(a) && store.get(a); useEffect(() => { if (j) pane.go('#/journal/' + (j.date || today()), { replace: true }); }, [a]);
  return /^\d{4}-\d\d$/.test(a || '') ? html`<${Month} m=${a + '-01'} />` : html`<${Book} date=${isDay(a) ? a : isDay(query.date) ? query.date : today()} />`;
}
const promptOf = (d) => PROMPTS.journal[((diffDays('2024-01-01', d) % PROMPTS.journal.length) + PROMPTS.journal.length) % PROMPTS.journal.length];

function Book({ date }) {
  const pane = usePane(), T = today(), box = useRef(), size = useSize(box), [ui, setUi] = useState(NONE), [on, setOn] = useState(date), [turn, setTurn] = useState(0), two = size.w >= 860, pair = two ? pairOf(date) : [date], act = pair.includes(on) ? on : date;
  const w = size.w || pane.width, h = size.h || 640, k = two ? Math.min((w - 48) / (W * 2), (h - 12) / H, 1.25) : Math.min((w - 24) / W, 1.2, Math.max((h - 8) / H, (Math.min(w, 420) - 24) / W)), narrow = pane.size === 'narrow', sel = ui.sel && (pageOf(ui.sel.date)?.elements || []).find((e) => e.id === ui.sel.id);
  const go = (d, dir = Math.sign(diffDays(date, d))) => { setUi(NONE); setTurn(dir); setOn(d); pane.go(d === T ? '#/journal' : '#/journal/' + d, { replace: true }); }, flip = (n) => go(addDays(date, n * (two ? 2 : 1)), n), change = (u) => setUi((o) => { const n = typeof u === 'function' ? u(o) : u; if (n.sel) setOn(n.sel.date); return n; });
  useEffect(() => { setOn(date); }, [date]); useEffect(() => { if (ui.fill && ui.sel) fillPhoto(ui.sel.date, ui.sel.id); }, [ui.fill]); useEffect(() => { if (ui.sel && !sel) setUi(NONE); }, [ui.sel, sel]);
  useEffect(() => { const f = (e) => { if (ui.sel || ui.pen || e.target.closest?.('input,textarea,[role=dialog],[role=menu]') || e.metaKey || e.ctrlKey || e.altKey) return; if (e.key === 'ArrowLeft') flip(-1); else if (e.key === 'ArrowRight') flip(1); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); });
  usePlace({ title: `手帳 ${date}`, ids: pageOf(act) ? [pageOf(act).id] : [], text: () => wordsOf(pageOf(act)) });
  // 這一頁沒有貼心情的臉，就把健康紀錄裡那天的天氣畫在同一個位置
  const mood = (d) => { const m = pageOf(d)?.mood, sky = !m && isOn('health') && moodOf(lastMood(d)?.value); return html`<button type="button" data-skip class=${cx('jr-mood', !m && (sky ? 'is-sky t-' + sky.tint : 'is-none'))} aria-label=${m ? `心情：${MOODS.find((x) => x.id === m)?.name}，換一個` : sky ? `心情：${sky.say}，貼一張臉` : '記下心情'} onClick=${(e) => popover(e.currentTarget, ({ close }) => html`<div class="cz-pick"><div class="jr-moods" role="radiogroup" aria-label="心情">${MOODS.map((x) => html`<button type="button" key=${x.id} role="radio" aria-checked=${m === x.id} class=${m === x.id ? 'is-on' : ''} onClick=${() => { setMood(d, m === x.id ? null : x.id); close(); }}><${ChizuFace} mood=${x.id} size=${44} still wear=${{}} /><span>${x.name}</span></button>`)}</div></div>`, { width: 300 })}>${m ? html`<${ChizuFace} mood=${m} size=${54} still wear=${{}} />` : html`<${Icon} n=${sky ? sky.icon : 'smile-plus'} />`}</button>`; };
  const save = async () => { const close = toast('正在畫成圖片'); try { const m = await import('./export.mjs'), b = await m.toPNG(act, pageOf(act)); close?.(); download(b, `手帳 ${act}.png`); } catch (e) { close?.(); toast(e.message, { tone: 'bad' }); } }, wipe = async () => { const j = pageOf(act); if (!j) return; if (await confirm({ title: `清空${fmtRelDay(act)}這一頁？`, text: '會移到垃圾桶，隨時找得回來。', ok: '清空', danger: true })) { store.remove([j.id], { label: '清空一頁手帳' }); toast('清空了', { undo: true, icon: 'trash' }); } };
  const more = () => [{ label: '翻到哪一天', icon: 'calendar', run: async () => { const d = await pickDate(null, date, { clear: false }); if (d) go(d); } }, !isBlank(pageOf(act)) && { label: `把${fmtRelDay(act)}存成圖片`, icon: 'download-simple', run: save }, { label: '那天的每日筆記', icon: 'note', run: async () => { const r = await runTool('open_daily_note', { date: act }, { source: 'user' }); pane.go(r.open); } }, !isBlank(pageOf(act)) && '-', !isBlank(pageOf(act)) && { label: '清空這一頁', icon: 'trash', danger: true, run: wipe }].filter(Boolean);
  return html`<${Page} class="jr jr-b" wide flush title="手帳" actions=${html`<div class="jr-nav"><${IconBtn} n="caret-left" label="往前翻" onClick=${() => flip(-1)} /><${Btn} size="s" kind="plain" disabled=${pair.includes(T)} onClick=${() => go(T)}>今天</${Btn}><${IconBtn} n="caret-right" label="往後翻" onClick=${() => flip(1)} /></div><${IconBtn} n="calendar-days" label="看整個月" onClick=${() => pane.go('#/journal/' + date.slice(0, 7))} />`} more=${more}>
    <div class="jr-table" ref=${box}><div key=${pair[0]} class=${cx('jr-book', two && 'is-two', turn > 0 ? 'to-next' : turn < 0 && 'to-prev')}>${size.w > 0 && pair.map((d) => html`<${Desk} key=${d} date=${d} k=${k} ui=${ui} setUi=${change} onFlip=${flip} mood=${mood(d)} ghost=${d <= T && (d === T || !two) ? promptOf(d) : ''} active=${act === d} />`)}</div></div>
    <div class="jr-dock">${ui.pen ? html`<${PenBar} ui=${ui} setUi=${change} />` : sel ? html`<${SelBar} date=${ui.sel.date} e=${sel} ui=${ui} setUi=${change} />` : html`<${MainBar} date=${act} setUi=${change} narrow=${narrow} />`}</div>
  </${Page}>`;
}

function Month({ m }) {
  const pane = usePane(), T = today(), box = useRef(), size = useSize(box), first = settings.get('week.first', 1), days = monthGrid(m, first), d = toDate(m), n = days.filter((x) => x.slice(0, 7) === m.slice(0, 7) && !isBlank(byDate.value.get(x))).length, cell = Math.max(30, Math.min(150, (size.w - 6 * (size.w < 600 ? 4 : 12)) / 7)), go = (x) => pane.go('#/journal/' + startOfMonth(x).slice(0, 7), { replace: true });
  usePlace({ title: `手帳 ${m.slice(0, 7)}`, ids: [] });
  return html`<${Page} class="jr" title=${`${d.getFullYear() === new Date().getFullYear() ? '' : d.getFullYear() + ' 年 '}${d.getMonth() + 1} 月`} sub=${n ? `寫了 ${n} 天` : '這個月還沒寫'} back=${() => pane.go('#/journal')} actions=${html`<div class="jr-nav"><${IconBtn} n="caret-left" label="上個月" onClick=${() => go(addMonths(m, -1))} /><${Btn} size="s" kind="plain" disabled=${m.slice(0, 7) === T.slice(0, 7)} onClick=${() => go(T)}>這個月</${Btn}><${IconBtn} n="caret-right" label="下個月" onClick=${() => go(addMonths(m, 1))} /></div>`}>
    <div class="jr-month" ref=${box} style=${{ '--cw': cell + 'px' }}>${days.slice(0, 7).map((x) => html`<b key=${'h' + x}>${WEEK[toDate(x).getDay()]}</b>`)}${size.w > 0 && days.map((x) => { const j = byDate.value.get(x), out = x.slice(0, 7) !== m.slice(0, 7); return html`<button type="button" key=${x} class=${cx(out && 'is-out', x === T && 'is-today', isBlank(j) && 'is-blank')} aria-label=${`${fmtDate(x)}${isBlank(j) ? '，還沒寫' : ''}`} onClick=${() => pane.go(x === T ? '#/journal' : '#/journal/' + x)}><span>${+x.slice(8)}</span>${!isBlank(j) && !out ? html`<${Paper} date=${x} j=${j} k=${cell / W} />` : html`<i style=${{ height: (cell * H) / W + 'px' }} />`}</button>`; })}</div>
  </${Page}>`;
}
