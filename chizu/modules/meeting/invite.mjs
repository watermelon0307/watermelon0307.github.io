// 讓手機加入（開會的這台）：一次接一支。沒有伺服器，所以兩邊要互相掃一次。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { Btn, Note, Spinner, sheet, toast } from './kit.mjs';
import { hostPeer } from '../../sync/peer.mjs';
import { room, seat } from './link.mjs';
import { Code, Scan } from './scan.mjs';

/** 給手機掃的是一個網址：手機內建的相機就能掃，掃了直接打開加入的畫面。連線資料放在 # 後面，不會送到網站 */
export const joinLink = (code) => `${new URL('../../', import.meta.url).href}#/meeting/join?c=${code}`;
export const invite = (id) => sheet(({ close }) => html`<${Invite} id=${id} close=${close} />`, { title: '讓手機加入', size: 's' });
function Invite({ id, close }) {
  const [step, set] = useState('wait'), [bad, setBad] = useState(null), pc = useRef(null), used = useRef(false), on = useRef(true), n = room.value.id === id ? room.value.list.length : 0;
  const open = async () => { setBad(null); set('wait'); used.current = false; try { const it = await hostPeer(); if (!on.current) return it.close(); pc.current = it; set('show'); } catch (e) { setBad(e); set('bad'); } };
  useEffect(() => { open(); return () => { on.current = false; if (!used.current) pc.current?.close(); }; }, []);
  const answer = async (t) => { set('link'); const it = pc.current; try { const ch = await it.accept(t); used.current = true; seat(id, ch, () => it.close()); toast('手機加入了', { icon: 'check' }); if (on.current) open(); } catch (e) { if (!on.current) return; if (e.code === 'format') { toast(e.message, { tone: 'bad' }); return set('show'); } it.close(); setBad(e); set('bad'); } };
  const wait = (t) => html`<div class="mt-wait"><${Spinner} /><p>${t}</p></div>`;
  return html`<div class="cz-form mt-invite">${n > 0 && html`<p class="mt-by">${n} 支手機連著。這一頁要開著，關掉就斷線。</p>`}${{
    wait: () => wait('準備中'), link: () => wait('連線中，兩台都不要關'), back: () => html`<${Scan} onGot=${answer} />`,
    show: () => html`<p><b>1　用手機的相機掃這個</b></p><${Code} code=${joinLink(pc.current.code)} label="給手機掃的 QR" /><p><b>2　再掃手機上出現的</b></p><${Btn} kind="primary" size="l" block icon="qr-code" onClick=${() => set('back')}>掃手機</${Btn}><p class="mt-fine">要在同一個 Wi‑Fi，一次接一支。內容直接傳，不經過伺服器。</p>`,
    bad: () => html`<${Note} tone="bad"><b>${bad?.message || '沒有連上'}</b>${(bad?.steps || []).map((t) => html`<br />${t}`)}</${Note}><${Btn} block onClick=${open}>再試一次</${Btn}><${Btn} kind="plain" block onClick=${() => close()}>不用手機，看同一個螢幕</${Btn}>`
  }[step]()}</div>`;
}
