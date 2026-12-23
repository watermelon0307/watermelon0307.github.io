// 掃 QR 加日程：用相機或照片。認得行事曆資料、Google 與 Outlook 的「加入行事曆」連結、芝芝的連結、訂閱網址；都不是就把文字讀一遍。
import { html, useState, useEffect, useRef } from '../../../core/lib.mjs';
import { sheet, Btn, Icon, Field, Input, Note, pickFiles } from '../../../core/ui.mjs';
import { calTz } from '../../../core/agenda.mjs';
import { addDays, addMinutes } from '../../../core/time.mjs';
import { zonedToISO } from '../../../cal/tz.mjs';
import { fromEvent, blankForm } from '../create/draft.mjs';
import { readPassage } from '../create/read-file.mjs';
import { openCreate, openExtra } from '../open.mjs';
import { eventFrom, unpack } from './link.mjs';

// ---------- QR 裡的文字 → 日程 ----------
const stamp = (s, tz) => { const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(s || ''); if (!m) return null; const d = `${m[1]}-${m[2]}-${m[3]}`; return !m[4] ? d : m[7] ? new Date(`${d}T${m[4]}:${m[5]}:00Z`).toISOString() : zonedToISO(d, `${m[4]}:${m[5]}`, tz); };
const fits = (e) => fromEvent({ timezone: null, reminders: [{ offsetMinutes: 15, channel: 'notification' }], ...e });
function fromLink(raw) {
  let u; try { u = new URL(raw); } catch { return null; } const q = u.searchParams, tz = q.get('ctz') || calTz(), text = (k) => (q.get(k) || '').slice(0, 2000).trim();
  if (/calendar\.google\.com$|(^|\.)google\.com$/.test(u.hostname) && q.get('dates')) { const [a, b] = q.get('dates').split('/').map((x) => stamp(x, tz)); if (a) { const allDay = a.length === 10; return { forms: [fits({ title: text('text'), startAt: a, endAt: allDay ? (b > a ? addDays(b, -1) : a) : b || addMinutes(a, 60), allDay, location: text('location') || null, description: text('details').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '') })] }; } }
  if (/outlook\.(live|office)\.com$/.test(u.hostname) && q.get('startdt')) { const a = q.get('startdt'), b = q.get('enddt') || a, ok = !Number.isNaN(Date.parse(a)), allDay = q.get('allday') === 'true'; if (ok) return { forms: [fits({ title: text('subject'), startAt: allDay ? a.slice(0, 10) : new Date(a).toISOString(), endAt: allDay ? b.slice(0, 10) : new Date(b).toISOString(), allDay, location: text('location') || null, description: text('body').replace(/<[^>]+>/g, ' ') })] }; }
  const own = /[?&](add|vote|reply)=([\w-]+)/.exec(u.hash); if (own && u.origin === location.origin) return own[1] === 'add' ? { forms: [fits(eventFrom(unpack(own[2])))] } : { arrive: { [own[1]]: own[2] } };
  if (/\.ics($|\?)/i.test(u.pathname + u.search) || /^webcals?:$/.test(u.protocol)) return { feed: raw }; if (/^https?:$/.test(u.protocol)) return { forms: [{ ...blankForm(), title: '', start: null, end: null, date: null, endDate: null, url: u.href }], page: u.hostname }; return null;
}
export async function readCode(text, base = {}) {
  if (/BEGIN:V(CALENDAR|EVENT)/i.test(text)) { const { readICS } = await import('../sync/ics.mjs'), r = readICS(text); if (r.rows.length) return { forms: r.rows.map((x) => fromEvent({ ...x.event, reminders: x.event.reminders?.length ? x.event.reminders : [{ offsetMinutes: 15, channel: 'notification' }] })) }; }
  const l = fromLink(text.trim()); if (l) return l; const r = await readPassage(text, base, { name: 'QR' }); return { forms: r.forms || [], text };
}

// ---------- 讀圖 ----------
async function reader() {
  if ('BarcodeDetector' in globalThis) { try { if ((await BarcodeDetector.getSupportedFormats()).includes('qr_code')) { const d = new BarcodeDetector({ formats: ['qr_code'] }); return async (src) => (await d.detect(src)).map((x) => x.rawValue); } } catch { /* 有些系統有介面但沒有真的功能，改用下面的 */ } }
  try { const { readCodes } = await import('../../../ocr/codes.mjs'); return async (src) => (await readCodes(src)).map((x) => x.text); } catch { return null; }
}
export const scan = (args = {}) => sheet(({ close }) => html`<${Scan} args=${args} close=${close} />`, { title: '掃 QR', sub: '活動海報、朋友的日程、「加入行事曆」連結', size: 's' }).done;
function Scan({ args, close }) {
  const video = useRef(), [state, setState] = useState('wait'), [err, setErr] = useState(''), [text, setText] = useState(''), read = useRef(null), over = useRef(false);
  const got = async (t) => {
    if (over.current) return; over.current = true;
    try { const r = await readCode(t, args); if (r.arrive) { close(); (await import('./vote.mjs')).arrive(r.arrive); return; } if (r.feed) { close(); openExtra('sync', { view: 'feed', url: r.feed }); return; } if (!r.forms.length) throw new Error(`QR 裡是「${t.slice(0, 60)}」，沒有日期可以加。`); const out = { name: r.page ? `${r.page} 的連結` : 'QR', forms: r.forms }; close(out); if (!args.pick) openCreate({ forms: out.forms, from: out.name }); } catch (e) { setErr(e.message); setTimeout(() => { over.current = false; }, 1500); }
  };
  useEffect(() => {
    let live = true, stream, timer; (async () => {
      read.current = await reader(); if (!live) return; if (!read.current) { setState('none'); return; } if (!navigator.mediaDevices?.getUserMedia) { setState('photo'); return; }
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }); } catch (e) { if (live) setState(e.name === 'NotAllowedError' ? 'denied' : 'photo'); return; } if (!live) { stream.getTracks().forEach((t) => t.stop()); return; }
      video.current.srcObject = stream; await video.current.play().catch(() => {}); setState('live'); const look = async () => { if (!live) return; if (video.current?.readyState >= 2 && !over.current) { const [t] = await read.current(video.current).catch(() => []); if (t) await got(t); } timer = setTimeout(look, 260); }; look();
    })(); return () => { live = false; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
  }, []);
  const photo = async () => { const [f] = await pickFiles({ accept: 'image/*' }); if (!f) return; setErr(''); try { const b = await createImageBitmap(f), [t] = await read.current(b); b.close?.(); if (t) await got(t); else setErr('照片裡沒有找到 QR。靠近一點、拍正一點再試一次。'); } catch { setErr('這張照片打不開，換一張試試。'); } };
  const WHY = { denied: '相機沒有開放。到瀏覽器的網站設定允許相機，或改用照片。', photo: '這台裝置沒有可以用的相機，改用照片。', none: '這個瀏覽器不能讀 QR。用手機相機掃，再把看到的連結貼在下面。' };
  return html`<div class="cm-panel">${!['photo', 'none', 'denied'].includes(state) && html`<div class="cm-scan"><video ref=${video} playsinline muted />${state === 'wait' ? html`<p>正在打開相機</p>` : html`<i />`}</div>`}${WHY[state] && html`<${Note}>${WHY[state]}</${Note}>`}${err && html`<p class="cm-ok is-full" role="alert"><${Icon} n="triangle-alert" />${err}</p>`}
    ${state !== 'none' && html`<${Btn} block icon="image" disabled=${state === 'wait'} onClick=${photo}>從照片讀</${Btn}>`}<${Field} label="或貼上連結"><${Input} value=${text} placeholder="https://" onInput=${setText} onEnter=${() => { over.current = false; if (text.trim()) got(text); }} end=${text.trim() && html`<${Btn} size="s" kind="plain" onClick=${() => { over.current = false; got(text); }}>讀取</${Btn}>`} /></${Field}></div>`;
}
