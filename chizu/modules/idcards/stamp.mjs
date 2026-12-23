// 加註影本：把「僅供某某使用」壓在證件照片上再交出去，比較不怕被拿去做別的事。密碼箱裡的照片不動。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { today } from '../../core/time.mjs';
import { Btn, Field, Input, Seg, download, toast, isTouch } from '../../core/ui.mjs';
import { photoBlob, during } from '../vault/safe.mjs';
import { idKind, titleOf, slash } from '../vault/kinds.mjs';
import { openSheet } from '../vault/parts.mjs';

const W = 1200, GAP = 36;
function draw(c, images, ratio, who) {
  const h = Math.round(W / ratio), g = c.getContext('2d'), text = `僅供${who.trim() || '　　　'}使用　${slash(today())}`; c.width = W; c.height = h * images.length + GAP * (images.length - 1);
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); images.forEach((img, i) => g.drawImage(img, 0, i * (h + GAP), W, h));
  // 斜著鋪滿整張，裁掉一角也還看得到
  g.translate(W / 2, c.height / 2); g.rotate(-Math.PI / 9); g.font = `600 42px ${getComputedStyle(document.body).fontFamily}`; g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,.6)'; g.fillStyle = 'rgba(176,32,24,.55)';
  const step = g.measureText(text).width + 90, far = Math.hypot(c.width, c.height) / 2; for (let y = -far, n = 0; y < far; y += 150, n++) for (let x = -far - (n % 2) * step / 2; x < far; x += step) { g.strokeText(text, x, y); g.fillText(text, x, y); }
}
function Stamp({ it, sides, close }) {
  const [who, setWho] = useState(''), [side, setSide] = useState(sides.length > 1 ? 'both' : sides[0]), [img, setImg] = useState(null), ref = useRef(), ratio = idKind(it).ratio, use = side === 'both' ? sides : [side];
  useEffect(() => { let on = true; Promise.all(sides.map(async (s) => [s, await createImageBitmap(await photoBlob(it.photos[s]))])).then((l) => on && setImg(Object.fromEntries(l)), () => toast('照片讀不出來', { tone: 'bad' })); return () => { on = false; }; }, []);
  useEffect(() => { if (img) draw(ref.current, use.map((s) => img[s]), ratio, who); }, [img, side, who]);
  const out = async () => {
    const blob = await new Promise((ok) => ref.current.toBlob(ok, 'image/jpeg', 0.9)), name = `${titleOf(it)}影本-${today()}.jpg`, file = new File([blob], name, { type: 'image/jpeg' });
    if (isTouch.value && navigator.canShare?.({ files: [file] })) { try { await during(() => navigator.share({ files: [file] })); close(); return; } catch (e) { if (e.name === 'AbortError') return; } } download(blob, name); toast('影本存好了，原本的照片沒有動', { icon: 'check' }); close();
  };
  return html`<div class="cz-form"><${Field} label="給誰、做什麼用"><${Input} value=${who} onInput=${setWho} onEnter=${() => who.trim() && out()} placeholder="例如 房東租屋簽約" maxlength="24" aria-label="給誰、做什麼用" /></${Field}>${sides.length > 1 && html`<${Seg} block label="哪一面" value=${side} onChange=${setSide} options=${[{ v: 'both', label: '兩面' }, { v: 'front', label: '正面' }, { v: 'back', label: '背面' }]} />`}
    <canvas ref=${ref} class="vt-stamp" style=${{ aspectRatio: `${W} / ${Math.round(W / ratio) * use.length + GAP * (use.length - 1)}` }} role="img" aria-label="加註後的影本預覽" /><${Btn} kind="primary" size="l" block icon="download" disabled=${!who.trim() || !img} onClick=${out}>存成圖片</${Btn}></div>`;
}
export const openStamp = (it) => openSheet(({ close }) => html`<${Stamp} it=${it} close=${close} sides=${['front', 'back'].filter((s) => it.photos[s])} />`, { title: '加註的影本', sub: '註明用途再交出去', size: 'm' });
