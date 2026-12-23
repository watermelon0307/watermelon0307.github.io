// QR Code：左邊填，右邊就是可以掃的圖。也能反過來讀一張圖裡的 QR。
import { html, useState, useEffect, useMemo } from '../../../core/lib.mjs';
import { Btn, IconBtn, Icon, Seg, Input, Area, Field, Select, ColorDots, pickFiles, download, toast, cx } from '../../../core/ui.mjs';
import { contrast } from '../../../core/color.mjs';
import { Bad, useKept, copy, Tick } from '../parts.mjs';
import { wifiText, cardText } from '../logic/small.mjs';
import { qrCells, qrPath, qrPNG, qrSVG } from '../logic/qr.mjs';

const INKS = [['#1d1a16', '墨黑'], ['#5b4a86', '芋紫'], ['#2c5c78', '海藍'], ['#466130', '抹茶'], ['#953c47', '莓紅'], ['#7f4a16', '焦糖']], CARD = [['name', '名字'], ['phone', '電話'], ['email', 'Email'], ['org', '公司'], ['job', '職稱'], ['url', '網址'], ['address', '地址']];
/** 讀圖裡的 QR：先用共用的辨識，沒有就用瀏覽器內建的 */
async function scanFile(file) {
  const shared = await import('../../../ocr/codes.mjs').catch(() => null);
  if (shared?.readCodes) return (await shared.readCodes(file)).map((c) => c.text);
  if (!('BarcodeDetector' in globalThis)) throw new Error('這個瀏覽器不會讀 QR 圖，用手機相機掃，或換 Android 的 Chrome。');
  const bmp = await createImageBitmap(file); try { return (await new globalThis.BarcodeDetector({ formats: ['qr_code'] }).detect(bmp)).map((c) => c.rawValue); } finally { bmp.close(); }
}
export function QrMaker({ query }) {
  const [kind, setKind] = useKept('qr.kind', 'text'), [text, setText] = useKept('qr.text', query?.text || ''), [wifi, setWifi] = useKept('qr.wifi', { ssid: '', pass: '', type: 'WPA', hidden: false }), [card, setCard] = useKept('qr.card', {}), [ink, setInk] = useKept('qr.ink', INKS[0][0]), [level, setLevel] = useKept('qr.level', 'M'), [cells, setCells] = useState(null), [bad, setBad] = useState(''), [show, setShow] = useState(false), [read, setRead] = useState(null);
  const content = kind === 'text' ? text : kind === 'wifi' ? (wifi.ssid ? wifiText(wifi) : '') : card.name ? cardText(card) : '';
  useEffect(() => { let on = true; if (!content) { setCells(null); setBad(''); return; } qrCells(content, level).then((c) => { if (on) { setCells(c); setBad(''); } }, (e) => { if (on) { setCells(null); setBad(e.message); } }); return () => { on = false; }; }, [content, level]);
  const path = useMemo(() => (cells ? qrPath(cells) : null), [cells]), name = kind === 'wifi' ? `wifi-${wifi.ssid}` : kind === 'card' ? card.name : 'qrcode', pale = contrast(ink, '#ffffff') < 4;
  const png = async () => download(await qrPNG(cells, { ink }), name + '.png', 'image/png'), copyImage = async () => { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': qrPNG(cells, { ink }) })]); toast('圖片複製好了'); } catch { toast('這個瀏覽器不能複製圖片，改用下載', { tone: 'warn' }); } };
  const scan = async () => { const [f] = await pickFiles({ accept: 'image/*' }) || []; if (!f) return; try { const list = await scanFile(f); if (!list.length) return toast('這張圖裡沒有看到 QR，拍正一點、亮一點再試', { tone: 'warn' }); setRead(list); } catch (e) { toast(e.message || '讀不了這張圖', { tone: 'bad' }); } };
  return html`<div class="tb-qr"><div class="tb-form"><${Seg} block label="裡面放什麼" value=${kind} onChange=${setKind} options=${[{ v: 'text', label: '文字、網址' }, { v: 'wifi', label: 'Wi‑Fi' }, { v: 'card', label: '名片' }]} />
      ${kind === 'text' && html`<${Area} rows=${4} max=${220} value=${text} onInput=${setText} placeholder="貼上網址或打字" aria-label="內容" auto />`}
      ${kind === 'wifi' && html`<${Field} label="Wi‑Fi 名稱"><${Input} value=${wifi.ssid} onInput=${(ssid) => setWifi({ ...wifi, ssid })} autocapitalize="off" spellcheck="false" /></${Field}><${Field} label="密碼" hint="密碼只畫進圖裡，不會存起來"><${Input} type=${show ? 'text' : 'password'} value=${wifi.pass} onInput=${(pass) => setWifi({ ...wifi, pass })} autocomplete="off" end=${html`<${IconBtn} n=${show ? 'eye-off' : 'eye'} size="s" label=${show ? '遮起來' : '看密碼'} onClick=${() => setShow(!show)} />`} /></${Field}><${Tick} on=${wifi.hidden} onChange=${(hidden) => setWifi({ ...wifi, hidden })} label="這是隱藏的網路" />`}
      ${kind === 'card' && html`<div class="cz-form-2">${CARD.map(([k, label]) => html`<${Field} key=${k} label=${label}><${Input} value=${card[k] || ''} onInput=${(v) => setCard({ ...card, [k]: v })} inputmode=${k === 'phone' ? 'tel' : k === 'email' ? 'email' : k === 'url' ? 'url' : undefined} /></${Field}>`)}</div>`}
      <div class="tb-line is-wrap"><${ColorDots} label="QR 的顏色" value=${ink} colors=${INKS} onChange=${setInk} /><span class="sp" /><${Select} label="多耐髒" value=${level} onChange=${setLevel} options=${[{ v: 'L', label: '一般' }, { v: 'M', label: '耐一點髒' }, { v: 'Q', label: '要印出來' }, { v: 'H', label: '中間要放圖' }]} /></div>${pale && html`<p class="tb-hint">顏色太淺，有些手機會掃不到。</p>`}
      <${Btn} kind="plain" icon="scan-line" onClick=${scan}>讀一張圖裡的 QR</${Btn}>${read && html`<ul class="tb-ids">${read.map((t) => html`<li key=${t}><button type="button" onClick=${() => copy(t)}><code>${t}</code><${Icon} n="copy" /></button></li>`)}</ul>`}</div>
    <section class="tb-qr-o">${bad ? html`<${Bad}>${bad}</${Bad}>` : path ? html`<div class="tb-qr-p"><svg viewBox=${`0 0 ${path.size} ${path.size}`} role="img" aria-label=${'QR Code：' + content.slice(0, 60)} shape-rendering="crispEdges"><path d=${path.d} fill=${ink} /></svg></div><footer><${Btn} kind="primary" icon="download" onClick=${png}>下載圖片</${Btn}><${Btn} icon="copy" onClick=${copyImage}>複製</${Btn}><${Btn} kind="plain" onClick=${() => download(qrSVG(path, { ink }), name + '.svg', 'image/svg+xml')}>SVG</${Btn}></footer>` : html`<div class="tb-qr-p is-empty"><${Icon} n="qr-code" size=${48} /><span>${kind === 'text' ? '打字就會出現' : kind === 'wifi' ? '填 Wi‑Fi 名稱' : '填名字'}</span></div>`}</section></div>`;
}
