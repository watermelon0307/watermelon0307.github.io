// 健康的入口與首頁。首頁第一眼只有兩件每天都會做的事：喝水、昨晚睡得怎樣；其他打開的紀錄排在下面。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtDate, fmtRelDay, today } from '../../core/time.mjs';
import { Btn, Card, Empty, Icon, IconBtn, List, Page, Row, Skeleton, toast, useNow } from '../../core/ui.mjs';
import { activeMeds, askDoctor, dosesOn, lastOf, nextVisit, prefs, savePrefs } from './data.mjs';
import { MEASURES, TYPES, withUnit } from './measures.mjs';
import { cycleLine, unusual } from './summary.mjs';
import { solo } from './parts.mjs';
import { WaterCard, openWater } from './water.mjs';
import { NightCard, Rhythm, openNight } from './sleep.mjs';

const PAGES = {
  water: () => import('./water-page.mjs'), sleep: () => import('./sleep-page.mjs'), cycle: () => import('./cycle-page.mjs'), visits: () => import('./visits.mjs'), meds: () => import('./meds.mjs'),
  papers: () => import('./papers.mjs'), m: () => import('./measure-page.mjs'), setup: () => import('./setup.mjs'), privacy: () => import('./privacy.mjs'), import: () => import('./import.mjs')
};
const ready = new Map();
export default function Health({ path = [], query = {} }) {
  const name = path[0] || '', load = PAGES[name], [, tick] = useState(0), [bad, setBad] = useState(false), V = ready.get(name), pane = usePane();
  useEffect(() => { setBad(false); if (!load || V) return; let live = true; load().then((m) => { ready.set(name, m.default); if (live) tick((n) => n + 1); }, (e) => { console.error(e); if (live) setBad(true); }); return () => { live = false; }; }, [name]);
  if (V) return html`<${V} key=${name} path=${path} query=${query} />`;
  if (load && !bad) return html`<${Page} title=" " class="hl"><${Skeleton} lines=${6} /></${Page}>`;
  if (name) return html`<${Page} title=${bad ? '沒有打開' : '沒有這一頁'} back=${true} class="hl"><${Empty} icon="circle-help" title=${bad ? '這一頁沒有載入成功' : '沒有這一頁'} text=${bad ? '可能是網路斷了，重新整理再試一次。' : '網址可能打錯了。'} action=${html`<${Btn} onClick=${() => (bad ? location.reload() : pane.go('#/health'))}>${bad ? '重新整理' : '回健康'}</${Btn}>`} /></${Page}>`;
  return html`<${Home} log=${query?.log} />`;
}

function Home({ log }) {
  const pane = usePane(), p = prefs(), go = (to) => () => pane.go('#/health/' + to), on = (id) => p.on.includes(id); useNow(60000);
  // 桌面圖示的捷徑：直接跳出要記的那一張，記完或關掉就把網址清乾淨
  useEffect(() => { if (log !== 'water' && log !== 'sleep') return; (log === 'sleep' ? openNight() : openWater()).done.then(() => pane.go('#/health', { replace: true })); }, [log]);
  const more = [{ label: '要記哪些', icon: 'list-checks', run: go('setup') }, { label: '提醒', icon: 'bell', run: go('setup/remind') }, { label: '匯入紀錄', icon: 'download', run: go('import') }, { label: '隱私與匯出', icon: 'shield', run: go('privacy') }];
  return html`<${Page} title=${solo() ? '起司健康' : '健康'} note=${fmtDate(today())} more=${more} class="hl"><div class="hl-home">
    ${on('water') && html`<${WaterCard} onMore=${go('water')} />`}${on('sleep') && html`<${NightCard} onMore=${go('sleep')} />`}
    <${Books} />${on('sleep') && html`<${Card} class="hl-card hl-week"><header><h2>這週幾點睡</h2></header><${Rhythm} onPick=${(d) => openNight(d)} /></${Card}>`}
  </div></${Page}>`;
}
function Books() {
  const pane = usePane(), p = prefs(), has = (id) => p.on.includes(id), go = (to) => () => pane.go('#/health/' + to), v = nextVisit(), due = dosesOn().filter((d) => !d.done).length;
  const add = async (t) => (await import('./measure-form.mjs')).openMeasure(t), chev = html`<${Icon} n="chevron-right" />`;
  return html`<${Card} class="hl-books"><${Odd} /><${List}>
    ${has('cycle') && html`<${Row} icon="calendar-heart" title="經期" sub=${cycleLine()} meta=${chev} onClick=${go('cycle')} />`}
    ${has('visits') && html`<${Row} icon="stethoscope" title="就診" sub=${v ? [fmtRelDay(v.date), v.time, v.name].filter(Boolean).join(' ') : '看診前的準備、醫生說的話'} meta=${chev} onClick=${go('visits')} />`}
    ${has('visits') && activeMeds().length > 0 && html`<${Row} icon="pill" title="用藥" sub=${due ? `今天還有 ${due} 次` : '今天的都好了'} meta=${chev} onClick=${go('meds')} />`}
    ${TYPES.filter(has).map((t) => { const m = MEASURES[t], o = lastOf(t); return html`<${Row} key=${t} icon=${m.icon} title=${m.name} sub=${o ? `${withUnit(t, o)}・${fmtRelDay(o.date)}` : '還沒有紀錄'} onClick=${go('m/' + t)} end=${html`<${IconBtn} n="plus" label=${`記${m.name}`} onClick=${() => add(t)} />`} />`; })}
    <${Row} icon="circle-plus" title="記別的" sub="體重、血壓、步數、心情…" meta=${chev} onClick=${go('setup')} /></${List}></${Card}>`;
}
// 和自己平常差很多時提一次，不用警告色，也不說原因
function Odd() {
  const o = unusual(), seen = prefs().seen; if (!o || seen === o.id) return null;
  const keep = () => { const v = askDoctor(`${o.date.slice(5).replace('-', '/')} ${o.text}，${o.usual}`); savePrefs({ seen: o.id }); toast(v ? '寫進下次看診要問的了' : '先記著，下次看診會放進去', { icon: 'stethoscope' }); };
  return html`<div class="hl-odd"><${Icon} n="notebook-pen" /><div style=${{ display: 'block', margin: 0 }}><b>${o.text}，和你平常不一樣</b><p>${o.usual}。要不要記下來問醫生？</p></div><div><${Btn} size="s" kind="plain" onClick=${keep}>記下來</${Btn}><${Btn} size="s" kind="plain" onClick=${() => savePrefs({ seen: o.id })}>不用</${Btn}></div></div>`;
}
