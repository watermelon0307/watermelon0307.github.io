// 手機當遙控器：電腦出一個 QR，手機掃了再出一個回覆，電腦掃回來就連上。按鍵直接傳，不經過伺服器，兩台要在同一個 Wi‑Fi。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { Page, Btn, IconBtn, Field, Area, Note, Spinner, Empty, sheet, toast, copyText } from '../../core/ui.mjs';
import { usePane, useBare } from '../../core/router.mjs';
import { canPeer, hostPeer, joinPeer } from '../../sync/peer.mjs';
import { deviceName } from '../../sync/places.mjs';
import { Qr } from '../flow/qr.mjs';
import { addRemote, remotes } from './link.mjs';
import { clock } from './practice.mjs';

async function reader() { const own = await import('../../ocr/codes.mjs').then((m) => m.readCodes).catch(() => null); if (own) return async (c) => (await own(c)).map((x) => x.text); if ('BarcodeDetector' in globalThis) { const d = new BarcodeDetector({ formats: ['qr_code'] }); return async (c) => (await d.detect(c)).map((x) => x.rawValue); } return null; }
/** 開相機找 QR；沒有相機就貼文字 */
function Scan({ onGot }) {
  const v = useRef(), [bad, setBad] = useState(''), [text, set] = useState('');
  useEffect(() => {
    let on = true, stream, timer; const done = () => { on = false; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
    (async () => {
      const read = await reader(); if (!on) return; if (!read) return setBad('這個瀏覽器不會讀 QR，改用貼上的');
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }); } catch { return setBad('沒有相機可以用，改用貼上的'); } if (!on) return done();
      v.current.srcObject = stream; await v.current.play().catch(() => 0); const c = document.createElement('canvas');
      const look = async () => { if (!on) return; const w = v.current?.videoWidth; if (w) { c.width = w; c.height = v.current.videoHeight; c.getContext('2d', { willReadFrequently: true }).drawImage(v.current, 0, 0); const hit = (await read(c).catch(() => [])).find((x) => /CZ1\./.test(x)); if (hit && on) { done(); onGot(hit); return; } } timer = setTimeout(look, 220); }; look();
    })(); return done;
  }, []);
  return html`${bad ? html`<${Note} icon="camera-off">${bad}</${Note}>` : html`<div class="sl-cam"><video ref=${v} playsinline muted /></div>`}<${Field} label="或貼上那一段文字"><${Area} value=${text} onInput=${set} rows=${3} placeholder="CZ1. 開頭" /></${Field}><${Btn} block disabled=${!/CZ1\./.test(text)} onClick=${() => onGot(text)}>用這一段</${Btn}>`;
}
const Code = ({ code, label }) => html`<div class="sl-qr"><${Qr} text=${code} label=${label} /><${Btn} kind="plain" icon="copy" onClick=${async () => toast((await copyText(code)) ? '複製好了，傳給另一台貼上' : '複製不了，改用掃的')}>複製成文字</${Btn}></div>`;
const Wait = ({ children }) => html`<div class="sl-wait"><${Spinner} /><p>${children}</p></div>`;
const Bad = ({ e, again }) => html`<${Note} tone="bad"><b>${e?.message || '沒有連上'}</b>${(e?.steps || []).map((t) => html`<br />${t}`)}</${Note}><${Btn} block onClick=${again}>再試一次</${Btn}>`;

/** 電腦這一頭 */
function Host({ close }) {
  const [step, set] = useState('wait'), [code, setCode] = useState(''), [bad, setBad] = useState(null), pc = useRef(null), kept = useRef(false), live = useRef(true);
  const fail = (e) => { if (!live.current) return; pc.current?.close(); setBad(e); set('bad'); }, open = async () => { set('wait'); try { pc.current = await hostPeer(); if (!live.current) return pc.current.close(); setCode(pc.current.code); set('show'); } catch (e) { fail(e); } };
  useEffect(() => { open(); return () => { live.current = false; if (!kept.current) pc.current?.close(); }; }, []);
  const answer = async (t) => { set('link'); const it = pc.current; try { const ch = await it.accept(t); kept.current = true; addRemote(ch, () => it.close()); toast('手機連上了', { icon: 'check' }); close(); } catch (e) { if (e.code === 'format') { toast(e.message, { tone: 'bad' }); set('show'); } else fail(e); } };
  if (!canPeer()) return html`<${Empty} small icon="wifi-off" title="這個瀏覽器不能直接連" text="換用新一點的瀏覽器，或直接用鍵盤和簡報筆。" />`;
  return html`<div class="sl-form">${{ wait: () => html`<${Wait}>準備中</${Wait}>`, link: () => html`<${Wait}>連線中，兩台都不要關</${Wait}>`, show: () => html`<p><b>1　用手機掃這個</b><br />手機打開芝芝的「簡報」，右上角的更多，選「拿這台當遙控器」。</p><${Code} code=${code} label="給手機掃的 QR" /><p><b>2　再用這台的相機掃手機上的</b></p><${Btn} kind="primary" size="l" block icon="qr-code" onClick=${() => set('back')}>掃手機</${Btn}><p class="sl-hint">兩台要在同一個 Wi‑Fi。</p>`, back: () => html`<${Scan} onGot=${answer} />`, bad: () => html`<${Bad} e=${bad} again=${open} />` }[step]()}</div>`;
}
export const hostRemote = () => (remotes.peek().length ? sheet(({ close }) => html`<div class="sl-form"><p>已經連著 ${remotes.value.length} 支手機。</p><${Btn} block onClick=${() => { remotes.peek().forEach((r) => r.stop()); close(); }}>中斷連線</${Btn}><${Btn} block kind="plain" onClick=${() => { close(); sheet(({ close: c }) => html`<${Host} close=${c} />`, { title: '手機當遙控器', size: 's' }); }}>再連一支</${Btn}></div>`, { title: '手機當遙控器', size: 's' }) : sheet(({ close }) => html`<${Host} close=${close} />`, { title: '手機當遙控器', size: 's' }));

/** 手機這一頭 */
export function Remote() {
  const pane = usePane(), [step, set] = useState('scan'), [code, setCode] = useState(''), [bad, setBad] = useState(null), [st, setSt] = useState(null), [now, tick] = useState(Date.now()), pc = useRef(null), ch = useRef(null); useBare(step === 'on');
  useEffect(() => { const t = setInterval(() => tick(Date.now()), 1000); return () => { clearInterval(t); pc.current?.close(); }; }, []);
  const enter = async (t) => { set('wait'); try { pc.current = await joinPeer(t); setCode(pc.current.code); set('reply'); const c = (ch.current = await pc.current.ready); c.onmessage = (e) => { const m = JSON.parse(e.data); setSt(m.t === 'state' ? m : null); }; c.addEventListener('close', () => { setBad({ message: '和電腦斷線了', steps: ['回到電腦，再按一次「手機當遙控器」'] }); set('bad'); }); c.send(JSON.stringify({ t: 'hello', name: deviceName() })); set('on'); } catch (e) { setBad(e); set('bad'); } };
  const tap = (act) => { navigator.vibrate?.(12); if (ch.current?.readyState === 'open') ch.current.send(JSON.stringify({ t: 'cmd', do: act })); };
  if (step === 'on') return html`<div class="sl-rm"><header><b>${st ? st.title : '連上了'}</b>${st && html`<span>${st.i + 1} / ${st.n}</span><time>${clock(now - st.began)}</time>`}<${IconBtn} n="x" label="離開遙控器" onClick=${() => pane.go('#/slides', { replace: true })} /></header>${st ? html`<div class="sl-rm-n"><h2>${st.name}</h2>${st.notes ? html`<p>${st.notes}</p>` : html`<p class="is-none">這一張沒有備註</p>`}${st.next && html`<small>下一張：${st.next}</small>`}</div><nav><${IconBtn} n="moon" label="黑幕" on=${!!st.black} onClick=${() => tap('black')} /><${Btn} size="l" icon="caret-left" onClick=${() => tap('prev')}>上一步</${Btn}><${Btn} size="l" kind="primary" onClick=${() => tap('next')}>下一步</${Btn}></nav>` : html`<${Empty} icon="presentation-chart" title="等電腦開始播放" text="電腦按下播放，這裡就會出現備註和按鈕。" />`}</div>`;
  return html`<${Page} title="當遙控器" back><div class="sl-form">${!canPeer() ? html`<${Empty} icon="wifi-off" title="這個瀏覽器不能直接連" text="換用新一點的瀏覽器。" />` : { scan: () => html`<p class="sl-hint">在電腦打開要播放的簡報，按播放工具列的「更多」，選「手機當遙控器」，再掃電腦上的 QR。</p><${Scan} onGot=${enter} />`, wait: () => html`<${Wait}>準備中</${Wait}>`, reply: () => html`<p><b>把這個給電腦掃</b><br />按電腦上的「掃手機」，鏡頭對著這裡，掃到就會自己連上。</p><${Code} code=${code} label="給電腦掃的 QR" />`, bad: () => html`<${Bad} e=${bad} again=${() => { pc.current?.close(); set('scan'); }} />` }[step]()}</div></${Page}>`;
}
