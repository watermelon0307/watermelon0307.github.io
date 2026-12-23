// 寄給朋友：做成一個自己就能打開的 HTML 檔。裡面只有加密過的內容，時間到了才解得開。
import { store } from '../../core/store.mjs';
import { download } from '../../core/ui.mjs';
import { escapeHtml } from './html.mjs';
import { addressOf, dayText } from './letters.mjs';
import { markSVG, stampOf, stampSVG } from './art.mjs';
import { canShareFile, shareFile } from '../countdown/photo.mjs';

// 收信的人看到的顏色固定用一組淺色，不跟寄信人的主題跑
const TONES = { taro: '#B8B0DF #ECE9F8 #574C8C', cheese: '#FFD66B #FFF3CF #7A5600', sea: '#A9CBE0 #E4F0F7 #2F5F7C', matcha: '#B9CFA4 #EAF2E2 #4B6535', caramel: '#E0B583 #F8EBDB #7F5120', strawberry: '#F2B5BC #FCE9EB #94424E', gray: '#C9C4BB #EFEDE8 #5C574F', cocoa: '#A78A78 #EFE6E0 #5F4638' };
const CSS = `[hidden]{display:none!important}*{box-sizing:border-box;margin:0}html{height:100%}body{min-height:100%;display:grid;place-items:center;padding:32px 20px 48px;background:#f7f2e8;color:#33302a;font:17px/2 "LXGW WenKai TC","Kaiti TC","BiauKai","DFKai-SB",serif;-webkit-text-size-adjust:100%}
main{width:min(620px,100%);display:grid;justify-items:center;gap:26px;text-align:center}button,input{font:inherit}.env{position:relative;width:min(400px,100%);aspect-ratio:16/10;border-radius:10px;background:#fffdf8;box-shadow:0 0 0 1px #e6dfd0,0 14px 34px -18px #6b5a3a66;text-align:left}
.env p{position:absolute;left:9%;bottom:24%;right:34%;font-size:1.35rem;line-height:1.5;overflow-wrap:anywhere}.env small{position:absolute;left:9%;bottom:8%;font-size:.8rem;color:#8a8272}.env .st{position:absolute;right:6%;top:8%;width:17%}.env .mk{position:absolute;right:16%;top:11%;width:36%;color:#7c6f5b;opacity:.7}
.n{font-size:1.05rem}.n b{font-size:3.4rem;line-height:1.1;font-weight:500;margin:0 .15em;font-variant-numeric:tabular-nums}form,.go{display:grid;gap:12px;justify-items:center;width:min(320px,100%)}input{width:100%;min-height:48px;padding:0 14px;border:1px solid #d9d0be;border-radius:12px;background:#fff;text-align:center}
.b{min-height:50px;padding:0 34px;border:0;border-radius:999px;background:#ffd66b;color:#33302a;cursor:pointer;font-size:1.05rem}.b:focus-visible,input:focus-visible{outline:3px solid #c89a2b;outline-offset:2px}.er{color:#a43c2c;font-size:.95rem;min-height:2em}
.pp{width:100%;padding:36px clamp(20px,7vw,52px);border-radius:6px;background:#fffdf8;box-shadow:0 0 0 1px #e6dfd0,0 18px 44px -26px #6b5a3a88;text-align:left;white-space:pre-wrap;overflow-wrap:anywhere;animation:up .7s both}.pp img{display:block;max-width:100%;height:auto;margin:18px auto 0;border-radius:6px}.d{margin-top:24px;text-align:right;color:#8a8272;font-size:.9rem;white-space:normal}.f{font-size:.8rem;color:#8a8272}@keyframes up{from{opacity:0;transform:translateY(24px)}}@media(prefers-reduced-motion:reduce){*{animation:none!important}}`;
// 在對方的瀏覽器裡跑：看日期、解開、把信攤開。內容一律用 textContent 放進去
const JS = `(function(){var L=JSON.parse(document.getElementById('chizu-letter').textContent),$=function(i){return document.getElementById(i)},E=new TextEncoder(),D=new TextDecoder(),T=Date.parse(L.openAt);
function b(s){return Uint8Array.from(atob(s),function(c){return c.charCodeAt(0)})}
async function un(p){var s=L.sealed,a=E.encode(L.id+'|'+L.openAt),k=await crypto.subtle.importKey('raw',E.encode('chizu-letter|'+L.id+'|'+L.openAt+'|'+p.trim()),'PBKDF2',false,['deriveKey']);
k=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:b(s.salt),iterations:s.rounds},k,{name:'AES-GCM',length:256},false,['decrypt']);var r=await crypto.subtle.decrypt({name:'AES-GCM',iv:b(s.kiv),additionalData:a},k,b(s.kbox));
k=await crypto.subtle.importKey('raw',r,'AES-GCM',false,['decrypt']);return JSON.parse(D.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b(s.iv),additionalData:a},k,b(s.box))))}
function tick(){var d=T-Date.now();if(d<=0){$('w').hidden=true;$('o').hidden=false;return}var n=Math.floor(d/864e5),h=Math.floor(d%864e5/36e5),m=Math.floor(d%36e5/6e4),s=Math.floor(d%6e4/1e3);$('n').innerHTML='';[[n,'天'],[h,'小時'],[m,'分'],[s,'秒']].filter(function(x,i){return n?i<2:i>0}).forEach(function(x){var e=document.createElement('b');e.textContent=x[0];$('n').append(e,x[1])});setTimeout(tick,1000)}
if(!window.crypto||!crypto.subtle){$('w').hidden=false;$('n').textContent='這個瀏覽器太舊，請換一個新的瀏覽器打開這個檔案。';return}
if(L.sealed.pass)$('p').hidden=false;tick();
$('o').addEventListener('submit',async function(ev){ev.preventDefault();$('e').textContent='';try{var c=await un($('p').value||''),p=document.createElement('article');p.className='pp';p.textContent=c.body;if(c.note){p.textContent=(c.body?c.body+'\\n\\n':'')+c.note.title+'\\n\\n'+(c.note.text||'')}
(c.photos||[]).forEach(function(x){var i=new Image();i.alt='信裡的照片';i.src=URL.createObjectURL(new Blob([b(x.data)],{type:x.mime}));p.append(i)});var d=document.createElement('p');d.className='d';d.textContent=L.day+(L.from?'　'+L.from:'');p.append(d);$('m').replaceChildren(p)}catch(x){$('e').textContent=L.sealed.pass?'通關密語不對，再試一次。':'這個檔案不完整，請對方重新傳一次。'}})})()`;

export function letterFile(l) {
  const [tc, ts, ti] = TONES[stampOf(l.stamp).tone].split(' '), data = { v: 1, id: l.id, openAt: l.openAt, sentAt: l.sentAt, from: l.fromName, day: dayText(l.sentAt), paper: l.paper, stamp: l.stamp, face: l.face, sealed: l.sealed };
  return `<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${escapeHtml(l.fromName ? `${l.fromName}寄來的信` : '一封信')}</title><style>${CSS}</style></head>
<body><main id="m"><div class="env"><p>${escapeHtml(addressOf(l))}</p><small>${escapeHtml(l.fromName ? l.fromName + '寄' : dayText(l.sentAt) + '寄')}</small><svg class="st" viewBox="0 0 44 52" aria-hidden="true" style="--env:#fffdf8;--tc:${tc};--ts:${ts};--ti:${ti};--cheese:#FFD66B">${stampSVG(l.stamp)}</svg><svg class="mk" viewBox="0 0 98 56" aria-hidden="true">${markSVG(l.sentAt)}</svg></div>
<section id="w"><p class="n" id="n" role="timer">${escapeHtml(dayText(l.openAt))}打得開</p><p class="f">${escapeHtml(dayText(l.openAt))}以後，再打開這個檔案。</p></section>
<form id="o" hidden><label class="go"><span id="l">這封信可以拆了</span><input id="p" hidden autocomplete="off" placeholder="通關密語" aria-label="通關密語"></label><button class="b">拆開</button><p class="er" id="e" role="alert"></p></form>
<noscript><p>請用瀏覽器打開這個檔案，預覽畫面裡拆不開。</p></noscript></main>
<script type="application/json" id="chizu-letter">${JSON.stringify(data).replace(/</g, '\\u003c')}</script><script>${JS}</script></body></html>`;
}
export async function handOver(l) {
  const now = store.peek(l.id) || l, file = new File([letterFile(now)], `給${now.toName || '你'}的信.html`, { type: 'text/html' });
  if (canShareFile(file)) await shareFile(file); else download(file, file.name);
}
