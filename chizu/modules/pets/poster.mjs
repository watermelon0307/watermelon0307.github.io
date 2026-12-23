// 走失海報：填三件事就能印、能傳。照片和電話最大，因為那是路人唯一會看的兩樣。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { blobs } from '../../core/blobs.mjs';
import { usePane } from '../../core/router.mjs';
import { today } from '../../core/time.mjs';
import { Area, Btn, DateField, Field, Input, Page, TimeField, download, toast } from '../../core/ui.mjs';
import { printHTML } from '../../fmt/print.mjs';
import { Hint, attempt, shareText } from '../home/life/kit.mjs';
import { canvasOf, photoOf, toBlob } from '../home/life/photo.mjs';
import { SEX, ageText, kindOf } from './facts.mjs';
import { pets } from './data.mjs';

const W = 1080, H = 1528, FONT = '"PingFang TC","Noto Sans TC","Microsoft JhengHei",system-ui,sans-serif';
/** 中文逐字、英文照單字斷行；最多幾行，放不下的最後加… */
export function wrapText(measure, text, width, max = 9) { const out = []; let line = ''; for (const part of String(text || '').match(/[\x21-\x7e]+|\s+|[^\x21-\x7e\s]/g) || []) { if (measure(line + part) > width && line) { out.push(line.trim()); line = part.trim() ? part : ''; } else line += part; } if (line.trim()) out.push(line.trim()); if (out.length > max) { out.length = max; while (measure(out[max - 1] + '…') > width) out[max - 1] = out[max - 1].slice(0, -1); out[max - 1] += '…'; } return out; }
/** 字太長就縮小，一行放得下為止 */
const fit = (g, text, width, size, min, weight = 800) => { do { g.font = `${weight} ${size}px ${FONT}`; } while (g.measureText(text).width > width && (size -= 4) > min); return size; };

export async function drawPoster(canvas, p, d) {
  canvas.width = W; canvas.height = H; const g = canvas.getContext('2d'), pad = 64, inner = W - pad * 2; g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H); g.textBaseline = 'alphabetic';
  g.fillStyle = '#c8372d'; g.fillRect(0, 0, W, 208); g.fillStyle = '#ffffff'; g.textAlign = 'center'; const head = `協尋走失的${kindOf(p.kind).label === '其他' ? '寵物' : kindOf(p.kind).label}`; fit(g, head, inner, 128, 60); g.fillText(head, W / 2, 150);
  const file = photoOf(p) && await blobs.blob(photoOf(p)).catch(() => null), y0 = 236, h0 = 700;
  if (file) { const img = await createImageBitmap(file), k = Math.max(inner / img.width, h0 / img.height), sw = inner / k, sh = h0 / k; g.drawImage(img, (img.width - sw) / 2, Math.max(0, (img.height - sh) * 0.4), sw, sh, pad, y0, inner, h0); img.close?.(); }
  else { g.fillStyle = '#f0ece4'; g.fillRect(pad, y0, inner, h0); g.fillStyle = '#8b8276'; g.font = `500 44px ${FONT}`; g.fillText('先在護照放一張清楚的照片', W / 2, y0 + h0 / 2); }
  g.textAlign = 'left'; g.fillStyle = '#1d1a16'; let y = y0 + h0 + 104; fit(g, p.title, 460, 96, 48); g.fillText(p.title, pad, y); const nameW = g.measureText(p.title).width;
  g.font = `500 40px ${FONT}`; g.fillStyle = '#5b5348'; const facts = [p.breed, SEX.find((s) => s.v && s.v === p.sex)?.label, ageText(p.born, today())].filter(Boolean).join('・'); g.fillText(wrapText((s) => g.measureText(s).width, facts, inner - nameW - 32, 1)[0] || '', pad + nameW + 28, y - 4);
  y += 66; g.fillStyle = '#1d1a16'; g.font = `500 42px ${FONT}`; const lines = [d.look && `特徵：${d.look}`, (d.place || d.date) && `${d.date ? `${+d.date.slice(5, 7)}/${+d.date.slice(8)}${d.time ? ` ${d.time}` : ''} ` : ''}在${d.place || '附近'}走失`].filter(Boolean).flatMap((t) => wrapText((s) => g.measureText(s).width, t, inner, 2)).slice(0, 4); for (const l of lines) { g.fillText(l, pad, y); y += 60; }
  const top = H - 262; g.fillStyle = '#fff3c4'; g.fillRect(0, top, W, 262); g.fillStyle = '#1d1a16'; g.textAlign = 'center'; const phone = d.phone || '請填電話'; const size = fit(g, phone, inner, 124, 56, 800); g.fillText(phone, W / 2, top + 66 + size * 0.62); g.font = `500 38px ${FONT}`; g.fillText([d.who && `找${d.who}`, d.reward && `酬謝 ${d.reward}`, '看到請先打電話，不要追'].filter(Boolean).join('・'), W / 2, H - 46);
  return canvas;
}
export function PosterPage({ id }) {
  const p = pets.get(id), pane = usePane(), ref = useRef(), [d, setD] = useState(() => ({ look: p.coat || '', place: '', date: today(), time: null, phone: p.ownerPhone || '', who: p.owner || '', reward: '', ...p.lost })), [busy, setBusy] = useState(false), set = (x) => setD((o) => ({ ...o, ...x }));
  useEffect(() => { const t = setTimeout(() => ref.current && drawPoster(ref.current, p, d).catch((e) => toast(e.message, { tone: 'bad' })), 160); return () => clearTimeout(t); }, [d, p.photo]);
  useEffect(() => { const t = setTimeout(() => { if (JSON.stringify(d) !== JSON.stringify(p.lost || null)) pets.save(id, { lost: d }, { merge: 'lost' + id, undo: false }); }, 700); return () => clearTimeout(t); }, [d]);
  const image = async () => { if (!d.phone.trim()) throw new Error('先填電話，看到的人才找得到你。'); const c = canvasOf(W, H); await drawPoster(c, p, d); return toBlob(c, 'image/png'); };
  const act = (run) => async () => { setBusy(true); await attempt(run, null); setBusy(false); };
  const save = act(async () => download(await image(), `協尋 ${p.title}.png`, 'image/png'));
  const share = act(async () => { const file = new File([await image()], `協尋 ${p.title}.png`, { type: 'image/png' }), text = `協尋 ${p.title}：${[p.breed, d.look].filter(Boolean).join('，')}。${d.place ? `在${d.place}走失。` : ''}看到請打 ${d.phone}`; if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text }); } catch (e) { if (e.name !== 'AbortError') throw new Error('分享沒有成功，先存成圖片再傳。'); } } else { download(file, file.name, 'image/png'); await shareText(text); } });
  const print = act(async () => { const url = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); image().then((b) => r.readAsDataURL(b), (e) => { ok(null); toast(e.message, { tone: 'bad' }); }); }); if (url) await printHTML(`<img src="${url}" alt="" style="display:block;width:100%;max-height:272mm;object-fit:contain">`, `協尋 ${p.title}`, { footer: false, margin: 'narrow' }); });
  return html`<${Page} title="走失海報" back=${() => pane.go('#/pets/' + id)}><div class="pt-poster"><div><canvas ref=${ref} width=${W} height=${H} role="img" aria-label=${`${p.title}的走失海報`}></canvas></div>
    <div class="lf-form"><div class="lf-full"><${Field} label="電話"><${Input} value=${d.phone} inputmode="tel" placeholder="0912 345 678" aria-label="電話" onInput=${(phone) => set({ phone })} /></${Field}></div><div class="lf-half"><${Field} label="哪天不見的"><${DateField} value=${d.date} label="哪天" onChange=${(date) => set({ date })} /></${Field}></div><div class="lf-half"><${Field} label="幾點"><${TimeField} value=${d.time} label="幾點" onChange=${(time) => set({ time })} /></${Field}></div>
      <div class="lf-full"><${Field} label="在哪裡不見的"><${Input} value=${d.place} placeholder="民生公園北側" aria-label="在哪裡" onInput=${(place) => set({ place })} /></${Field}></div><div class="lf-full"><${Field} label="怎麼認"><${Area} rows=${2} value=${d.look} placeholder="橘白貓，左耳有缺角，戴藍色項圈" aria-label="怎麼認" onInput=${(look) => set({ look })} /></${Field}></div><div class="lf-half"><${Field} label="找誰"><${Input} value=${d.who} aria-label="找誰" onInput=${(who) => set({ who })} /></${Field}></div><div class="lf-half"><${Field} label="酬謝"><${Input} value=${d.reward} placeholder="可以不寫" aria-label="酬謝" onInput=${(reward) => set({ reward })} /></${Field}></div>
      <div class="lf-full pt-go"><${Btn} kind="primary" size="l" icon="share-2" busy=${busy} onClick=${share}>傳出去</${Btn}><${Btn} size="l" icon="printer" onClick=${print}>列印</${Btn}><${Btn} size="l" icon="download" onClick=${save}>存成圖</${Btn}></div><div class="lf-full"><${Hint} icon="lightbulb">先在走失的地方放牠睡過的墊子和水，晚上安靜的時候再去找一次。也打給附近的動物醫院和收容所。</${Hint}></div></div></div></${Page}>`;
}
