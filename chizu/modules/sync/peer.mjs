// 傳到另一台：兩台面對面，掃一次 QR、再回掃一次就連上。內容不經過任何伺服器。
import { html, useState, useEffect, useRef, useAsync } from './use.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, Icon, Field, Area, Options, Progress, Spinner, Empty, Note, copyText, toast, sheet } from '../../core/ui.mjs';
import { canPeer, hostPeer, joinPeer, meetPeer, peersBefore } from '../../sync/peer.mjs';
import { Qr } from '../flow/qr.mjs';
import { ago } from './look.mjs';
import { Oops, Switch } from './bits.mjs';

// 讀 QR：先用採集那邊的讀碼器，沒有就用瀏覽器內建的，再沒有就只能貼文字
async function reader() { const own = await import('../../ocr/codes.mjs').then((m) => m.readCodes).catch(() => null); if (own) return async (c) => (await own(c)).map((x) => x.text); if ('BarcodeDetector' in globalThis) { const d = new BarcodeDetector({ formats: ['qr_code'] }); return async (c) => (await d.detect(c)).map((x) => x.rawValue); } return null; }
function Scan({ close }) {
  const v = useRef(), [bad, setBad] = useState(''), [text, set] = useState('');
  useEffect(() => {
    let on = true, stream, timer; (async () => {
      const read = await reader(); if (!read) return setBad('這個瀏覽器不會讀 QR，改用貼上的'); try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }); } catch { return setBad('沒有相機可以用，改用貼上的'); } if (!on) return stream.getTracks().forEach((t) => t.stop());
      v.current.srcObject = stream; await v.current.play().catch(() => {}); const c = document.createElement('canvas');
      const look = async () => { if (!on) return; const w = v.current?.videoWidth; if (w) { c.width = w; c.height = v.current.videoHeight; c.getContext('2d', { willReadFrequently: true }).drawImage(v.current, 0, 0); const hit = (await read(c).catch(() => [])).find((x) => /CZ1\./.test(x)); if (hit) return close(hit); } timer = setTimeout(look, 220); }; look();
    })(); return () => { on = false; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
  }, []);
  return html`<div class="cz-form">${bad ? html`<${Note} icon="camera-off">${bad}</${Note}>` : html`<div class="sy-cam"><video ref=${v} playsinline muted /></div>`}<${Field} label="或貼上那一段文字"><${Area} value=${text} onInput=${set} rows=${3} placeholder="CZ1. 開頭" aria-label="連線資料" /></${Field}><${Btn} kind="primary" block disabled=${!/CZ1\./.test(text)} onClick=${() => close(text)}>用這一段</${Btn}></div>`;
}
const scan = (title) => sheet(({ close }) => html`<${Scan} close=${close} />`, { title, size: 's' }).done;
const Card = ({ code, label }) => html`<div class="sy-qr"><${Qr} text=${code} label=${label} /><${Btn} kind="plain" icon="copy" onClick=${async () => toast((await copyText(code)) ? '複製好了，用任何方式傳給另一台' : '複製不了，長按上面的圖試試')}>複製成文字</${Btn}></div>`;
const Step = ({ n, title, children }) => html`<div class="sy-step"><i>${n}</i><div><b>${title}</b>${children}</div></div>`;

export default function Peer() {
  const pane = usePane(), [before] = useAsync(peersBefore, []), [role, setRole] = useState('host'), [stage, setStage] = useState('pick'), [code, setCode] = useState(''), [secret, setSecret] = useState(false), [run, setRun] = useState(null), [bad, setBad] = useState(null), [out, setOut] = useState(null), pc = useRef(null), live = useRef(true);
  const drop = () => { pc.current?.close(); pc.current = null; }; useEffect(() => () => { live.current = false; drop(); }, []);
  const fail = (e) => { if (!live.current) return; drop(); setBad(e); setStage('pick'); setRun(null); }, reset = () => { drop(); setBad(null); setOut(null); setStage('pick'); };
  const meet = async (ch, host) => { setStage('run'); setRun({ text: '連上了', at: 0.02 }); const r = await meetPeer(ch, { host, secret, report: (x) => live.current && setRun(x) }); if (!live.current) return; setOut(r); setStage('done'); setTimeout(drop, 1500); };
  const start = async () => { setBad(null); setStage('wait'); try { pc.current = await hostPeer(); setCode(pc.current.code); setStage('host'); } catch (e) { fail(e); } };
  const answer = async () => { const t = await scan('掃另一台的回覆'); if (!t) return; setStage('link'); try { const ch = await pc.current.accept(t); await meet(ch, true); } catch (e) { if (e.code === 'format') { toast(e.message, { tone: 'bad' }); setStage('host'); } else fail(e); } };
  const join = async () => { const t = await scan('掃另一台的 QR'); if (!t) return; setBad(null); setStage('wait'); try { pc.current = await joinPeer(t); setCode(pc.current.code); setStage('guest'); await meet(await pc.current.ready, false); } catch (e) { fail(e); } };
  const body = { wait: () => html`<div class="sy-wait"><${Spinner} /><p>準備中</p></div>`, link: () => html`<div class="sy-wait"><${Spinner} /><p>連線中，兩台都不要關</p></div>`,
    host: () => html`<${Step} n="1" title="用另一台掃這個"><p>另一台打開芝芝 → 同步與備份 → 直接傳到另一台 → 選「掃對方」。</p><${Card} code=${code} label="給另一台掃的 QR" /></${Step}><${Step} n="2" title="再掃另一台出現的"><${Btn} kind="primary" size="l" block icon="qr-code" onClick=${answer}>掃回覆</${Btn}></${Step}>`,
    guest: () => html`<${Step} n="1" title="回到先開的那一台，掃這個"><p>按那邊的「掃回覆」。掃到就會自己連上。</p><${Card} code=${code} label="回覆用的 QR" /></${Step}>`,
    run: () => html`<div class="sy-run"><${Icon} n="smartphone" size=${30} /><b>${run?.text || '傳送中'}</b><${Progress} value=${run?.at || 0} label="傳送進度" /><p>兩台都停在這個畫面，不要鎖螢幕。</p></div>`,
    done: () => html`<${Empty} icon="circle-check" title=${`和「${out.name}」一樣了`} text=${[out.pushed && `給了 ${out.pushed} 項`, out.pulled && `收到 ${out.pulled} 項`, out.conflicts && `${out.conflicts} 處兩邊都改過`].filter(Boolean).join('，') || '本來就一樣，沒有要傳的。'} action=${html`${out.conflicts > 0 && html`<${Btn} kind="primary" onClick=${() => pane.go('#/sync/conflicts')}>去決定</${Btn}>`}<${Btn} onClick=${reset}>再傳一次</${Btn}>`} />`,
    pick: () => html`<div class="cz-form sy-form">${bad && html`<${Oops} e=${bad} />`}<${Field} label="這台要做什麼"><${Options} label="這台要做什麼" cols=${2} value=${role} onChange=${setRole} options=${[{ v: 'host', label: '先開', icon: 'qr-code', sub: '出一個 QR 給對方掃' }, { v: 'guest', label: '掃對方', icon: 'camera', sub: '對方已經開好了' }]} /></${Field}><${Switch} label="連私密的也傳" hint="健康、上鎖的筆記。兩台都要打開才會傳" on=${secret} onChange=${setSecret} /><${Btn} kind="primary" size="l" block onClick=${role === 'host' ? start : join}>${role === 'host' ? '顯示 QR' : '打開相機'}</${Btn}><p class="sy-quiet sy-center">兩台要同時開著、在同一個 Wi‑Fi。公司、旅館的網路常常連不起來。傳完兩邊會一樣，改過的不會互相蓋掉。</p>${before?.length > 0 && html`<p class="sy-quiet sy-center">上次是和「${before[0].name}」，${ago(before[0].at)}。這次只傳有變的。</p>`}</div>` };
  if (!canPeer()) return html`<${Page} title="傳到另一台" class="sy" back=${() => pane.go('#/sync')}><${Empty} icon="wifi-off" title="這個瀏覽器不能直接傳" text="改用「存成一個檔」帶過去。" action=${html`<${Btn} onClick=${() => pane.go('#/sync/export')}>存成一個檔</${Btn}>`} /></${Page}>`;
  return html`<${Page} title="傳到另一台" class="sy sy-narrow" back=${() => (stage === 'pick' || stage === 'done' ? pane.go('#/sync') : reset())}>${body[stage]()}</${Page}>`;
}
