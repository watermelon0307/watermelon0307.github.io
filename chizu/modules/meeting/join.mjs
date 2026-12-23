// 手機加入別人的會議：看現在談什麼、投票、匿名提問、要求停止錄音。這支手機上不會留下任何會議內容。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { Page, Card } from '../../core/ui.mjs';
import { Btn, Area, Empty, Note, Section, Spinner, Icon, toast, useNow, usePane, clockText, isLong, cx } from './kit.mjs';
import { shortId } from '../../core/id.mjs';
import { canPeer, joinPeer } from '../../sync/peer.mjs';
import { Code, Scan } from './scan.mjs';

export function Join({ code }) {
  const pane = usePane(), [step, set] = useState('scan'), [bad, setBad] = useState(null), [now, setNow] = useState(null), pc = useRef(null), ch = useRef(null), on = useRef(true), leave = () => pane.go('#/meeting');
  useEffect(() => () => { on.current = false; pc.current?.close(); }, []);
  const fail = (e) => { if (!on.current) return; pc.current?.close(); setBad(e); set('bad'); };
  const enter = async (t) => {
    set('wait'); try { const it = await joinPeer(t); if (!on.current) return it.close(); pc.current = it; set('reply'); const c = await it.ready; ch.current = c;
      c.onmessage = (e) => { let x; try { x = JSON.parse(e.data); } catch { return; } if (x.t === 'end') return set('end'); if (x.t === 'now') { setNow({ ...x, got: Date.now() }); set('in'); } }; c.addEventListener('close', () => on.current && set((s) => (s === 'end' ? s : 'gone'))); } catch (e) { fail(e); }
  };
  // 用相機掃進來的：網址裡就有連線資料，直接連
  useEffect(() => { if (code && canPeer()) enter(code); }, [code]);
  const say = (x) => { try { ch.current.send(JSON.stringify(x)); return true; } catch { toast('斷線了，再加入一次', { tone: 'bad' }); return false; } };
  const page = (title, body) => html`<${Page} title=${title} class="mt" back=${leave}>${body}</${Page}>`, again = html`<${Btn} onClick=${() => { setBad(null); set('scan'); }}>重新加入</${Btn}>`;
  if (!canPeer()) return page('加入會議', html`<${Empty} icon="wifi-off" title="這個瀏覽器不能直接連" text="看開會那台的螢幕，投票和提問用傳的也可以。" />`);
  if (step === 'in' && now) return page(now.title, html`<${Seat} now=${now} say=${say} />`);
  return page('加入會議', { scan: () => html`<div class="mt-joinbox cz-form"><p>掃開會那台上的 QR。</p><${Scan} onGot=${enter} /></div>`, wait: () => html`<div class="mt-wait"><${Spinner} /><p>準備中</p></div>`,
    reply: () => html`<div class="mt-joinbox"><p>給開會那台掃這個，掃到就會自己連上。</p><${Code} code=${pc.current.code} label="回覆用的 QR" /></div>`, bad: () => html`<div class="mt-joinbox cz-form"><${Note} tone="bad"><b>${bad?.message || '沒有連上'}</b>${(bad?.steps || []).map((t) => html`<br />${t}`)}</${Note}>${again}</div>`,
    gone: () => html`<${Empty} icon="wifi-off" title="和會議斷線了" text="投過的票、送出的問題都還在那台。" action=${again} />`, end: () => html`<${Empty} icon="circle-check" title="會議結束了" action=${html`<${Btn} onClick=${leave}>好</${Btn}>`} />`, in: () => null }[step]());
}
/** 坐在會議裡的樣子 */
function Seat({ now, say }) {
  useNow(1000); const { item } = now, left = item ? item.left - (item.run ? Date.now() - now.got : 0) : null, [t, set] = useState(''), ask = () => { if (t.trim() && say({ t: 'ask', text: t.trim() })) { set(''); toast('送出了，沒有名字', { icon: 'check' }); } };
  return html`<div class="mt-col"><div>${now.rec && html`<div class="mt-rec" role="status"><i class="mt-dot" /><b>正在錄音</b><p></p><button type="button" onClick=${() => { if (say({ t: 'stop' })) toast('已經請他們停止'); }}>要求停止</button></div>`}
    <section class=${cx('mt-now', left < 0 && 'is-past')}><p class="mt-topic">${item ? item.title : now.title}</p>${left !== null && html`<div class=${cx('mt-clock', isLong(clockText(left)) && 'is-long')}><b class="num">${clockText(left)}</b><small>${!item.run ? '暫停中' : left < 0 ? '超過了' : '還剩'}</small></div>`}${now.next && html`<p class="mt-then"><span>接著談「${now.next}」</span></p>`}</section>
    ${now.polls.map((p) => html`<${Vote} key=${p.id} p=${p} say=${say} />`)}
    <${Section} title="匿名提問"><div class="mt-form cz-form"><${Area} value=${t} onInput=${set} rows=${2} placeholder="直接寫，不會有名字" aria-label="匿名提問" maxlength="300" /><${Btn} block disabled=${!t.trim()} onClick=${ask}>送出</${Btn}></div></${Section}></div></div>`;
}
// 同一次加入用同一個隨機碼，改票才不會變成兩票
const mine = shortId(12);
function Vote({ p, say }) {
  const [picks, setPicks] = useState([]), [sent, setSent] = useState(false), tap = (o) => { setSent(false); setPicks(p.multi ? (picks.includes(o) ? picks.filter((x) => x !== o) : [...picks, o]) : [o]); };
  return html`<${Card} class="mt-vote"><h2>${p.q}</h2><div class="mt-picks">${p.options.map((o) => html`<button type="button" key=${o.id} aria-pressed=${picks.includes(o.id)} class=${picks.includes(o.id) ? 'is-on' : ''} onClick=${() => tap(o.id)}>${o.text}</button>`)}</div>${sent ? html`<p class="mt-by"><${Icon} n="check" />投好了，開票前都可以改</p>` : html`<${Btn} kind="primary" size="l" block disabled=${!picks.length} onClick=${() => { if (say({ t: 'vote', p: p.id, o: picks, k: mine })) setSent(true); }}>投這個</${Btn}>`}</${Card}>`;
}
