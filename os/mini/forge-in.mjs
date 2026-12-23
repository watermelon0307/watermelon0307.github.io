// 沙盒裡面的那一半：小程式拿到的 room、ui 和基本樣式。這兩段字串會放進 iframe 的 srcdoc，跟外面沒有共用任何東西。
//   room.me / room.people [{id,name}] / room.all('votes') / await room.add('votes', {…}) → id / room.set(id, {…}) / room.del(id)
//   room.on(fn) 資料變了就叫 / room.now() 伺服器時間 / room.name(id) / room.toast('字')
//   ui.icon('x|plus|minus|check|trash|left|right|up|down|star|heart', 大小)
//   ui.h('button.main', { onclick }, '字') / ui.put(el, ...內容) / ui.ask('確定嗎', '清掉') → true|false / ui.ago(時間) / ui.day(時間)
export const SHIM = `(function(){
'use strict';
var S={me:'',people:[],rows:[],skew:0},subs=[],wait={},n=0,live=false,top=window.parent;
['RTCPeerConnection','webkitRTCPeerConnection','RTCDataChannel','RTCSessionDescription','WebTransport','WebSocket','EventSource','Worker','SharedWorker'].forEach(function(k){try{Object.defineProperty(window,k,{value:undefined,configurable:false,writable:false})}catch(e){}});
function send(m){m.app=1;top.postMessage(m,'*')}
var mem={};try{window.localStorage}catch(e){['localStorage','sessionStorage'].forEach(function(k){var d={};try{Object.defineProperty(window,k,{value:{getItem:function(a){return Object.prototype.hasOwnProperty.call(d,a)?d[a]:null},setItem:function(a,b){d[a]=String(b)},removeItem:function(a){delete d[a]},clear:function(){d={}}}})}catch(x){}})}
function toast(t){send({t:'toast',text:String(t)})}
window.alert=toast;window.confirm=function(){return true};window.prompt=function(){return null};window.open=function(){return null};
addEventListener('error',function(e){send({t:'error',text:(e.message||'錯誤')+(e.lineno?' @'+e.lineno:'')})});
addEventListener('unhandledrejection',function(e){var r=e.reason;if(r&&r.room){toast(r.message);e.preventDefault()}else send({t:'error',text:String(r&&r.message||r)})});
function call(op,args){return new Promise(function(ok,no){var i=++n;wait[i]=[ok,no];send({t:'do',n:i,op:op,args:args})})}
function tell(){subs.forEach(function(f){try{f()}catch(e){send({t:'error',text:String(e&&e.message||e)})}})}
addEventListener('message',function(e){
  if(e.source!==top)return;var m=e.data;if(!m||m.room!==1)return;
  if(m.t==='look'){var r=document.documentElement;for(var k in m.look)if(k!=='night')r.style.setProperty('--'+k,m.look[k]);r.classList.toggle('night',!!m.look.night);return}
  if(m.t==='state'){S.me=m.me;S.people=m.people;S.rows=m.rows;S.skew=m.now-Date.now();live=true;tell();return}
  if(m.t==='done'&&wait[m.n]){var w=wait[m.n];delete wait[m.n];if(m.e){var x=new Error(m.e);x.room=true;w[1](x)}else w[0](m.r)}
});
var room=window.room={
  get me(){return S.me},get people(){return S.people.slice()},
  all:function(k){return S.rows.filter(function(r){return r['in']===k}).map(function(r){return Object.assign({},r)}).sort(function(a,b){return a.at-b.at})},
  add:function(k,x){return call('add',[k,x])},set:function(i,x){return call('set',[i,x])},del:function(i){return call('del',[i])},
  on:function(f){subs.push(f);if(live)f();return function(){subs=subs.filter(function(g){return g!==f})}},
  now:function(){return Date.now()+S.skew},name:function(i){for(var j=0;j<S.people.length;j++)if(S.people[j].id===i)return S.people[j].name;return '離開的人'},toast:toast};
Object.freeze(room);
function flat(a,o){a.forEach(function(x){if(Array.isArray(x))flat(x,o);else if(x!=null&&x!==false&&x!==true)o.push(x)});return o}
function h(s,p){var a=[].slice.call(arguments,2),q=s.split('.'),el=document.createElement(q[0]||'div');if(q.length>1)el.className=q.slice(1).join(' ');
  if(p&&(typeof p!=='object'||p.nodeType||Array.isArray(p))){a.unshift(p);p=null}
  for(var k in p||{}){var v=p[k];if(v==null||v===false)continue;if(k.slice(0,2)==='on')el.addEventListener(k.slice(2),v);else if(k==='style'&&typeof v==='object')for(var c in v)c.slice(0,2)==='--'?el.style.setProperty(c,v[c]):el.style[c]=v[c];else if(k==='value'||k==='checked'||k==='disabled')el[k]=v;else if(k==='class')el.className+=' '+v;else el.setAttribute(k,v===true?'':v)}
  flat(a,[]).forEach(function(x){el.appendChild(x.nodeType?x:document.createTextNode(String(x)))});if(el.tagName==='BUTTON'&&!el.type)el.type='button';return el}
function put(el){var a=flat([].slice.call(arguments,1),[]).map(function(x){return x.nodeType?x:document.createTextNode(String(x))});el.replaceChildren.apply(el,a);return el}
var P={x:'M18 6 6 18M6 6l12 12',plus:'M5 12h14M12 5v14',minus:'M5 12h14',check:'M20 6 9 17l-5-5',trash:'M10 11v6M14 11v6M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',right:'M9 18l6-6-6-6',left:'M15 18l-6-6 6-6',up:'M18 15l-6-6-6 6',down:'M6 9l6 6 6-6',star:'M12 2.500l2.900 6 6.600.900-4.800 4.600 1.200 6.500-5.900-3.200-5.900 3.200 1.200-6.500L2.500 9.400l6.600-.900z',heart:'M12 20.500C5 15.500 2 12.500 2 8.500a5 5 0 0 1 10-1.500 5 5 0 0 1 10 1.500c0 4-3 7-10 12z'};
function icon(k,z){var N='http://www.w3.org/2000/svg',v=document.createElementNS(N,'svg'),d=document.createElementNS(N,'path');v.setAttribute('viewBox','0 0 24 24');v.setAttribute('width',z||18);v.setAttribute('height',z||18);v.setAttribute('aria-hidden','true');v.setAttribute('class','ic');d.setAttribute('d',P[k]||P.check);v.appendChild(d);return v}
function two(x){return x<10?'0'+x:''+x}
window.ui=Object.freeze({h:h,put:put,icon:icon,
  ask:function(t,ok){return new Promise(function(r){var b=h('div.ask',{role:'dialog','aria-modal':'true','aria-label':t},h('div',h('p',t),h('div',h('button',{onclick:function(){b.remove();r(false)}},'取消'),h('button.main',{onclick:function(){b.remove();r(true)}},ok||'確定'))));document.body.appendChild(b);b.querySelector('button').focus()})},
  day:function(t){var d=new Date(t);return (d.getMonth()+1)+'月'+d.getDate()+'日'},key:function(t){var d=new Date(t);return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate())},
  ago:function(t){var s=Math.max(0,room.now()-t)/1000;return s<60?'剛剛':s<3600?Math.floor(s/60)+' 分鐘前':s<86400?Math.floor(s/3600)+' 小時前':ui.day(t)}});
addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href]');if(a&&a.getAttribute('href').charAt(0)!=='#')e.preventDefault()},true);
addEventListener('submit',function(e){e.preventDefault()},true);
addEventListener('DOMContentLoaded',function(){send({t:'ready'})});
})();`;

// 跟餘溫同一種樣子：小程式不寫任何樣式也看得過去。字級、間距、按鈕的最小高度都先給好
export const BASE = `:root{--serif:"Songti TC","Noto Serif TC","Noto Serif CJK TC",Georgia,serif;color-scheme:light}:root.night :is(input,select,textarea){color-scheme:dark}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}html{height:100%;-webkit-text-size-adjust:100%}
body{margin:0;min-height:100%;padding:20px 20px calc(44px + env(safe-area-inset-bottom));font:400 16px/1.55 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC","Noto Sans CJK TC",system-ui,sans-serif;color:var(--ink,#26303d);overflow-wrap:anywhere;background:transparent}
h1,h2,h3,p{margin:0}h1{font:700 26px/1.3 var(--serif);letter-spacing:.02em}h2{margin:28px 0 10px;font-size:14px;font-weight:600;color:var(--ink2)}h3{font:600 17px/1.45 var(--serif)}p+p{margin-top:8px}
button,input,textarea,select{font:inherit;color:inherit}button{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:46px;padding:0 18px;border:0;border-radius:15px;font-size:15px;font-weight:500;background:var(--solid,#fff);box-shadow:inset 0 0 0 1px var(--line,#dfe4ea);cursor:pointer}
button.main{font-weight:600;color:var(--btn-ink);background:var(--btn);box-shadow:none}button.wide{width:100%}button.quiet{padding:0 10px;color:var(--ink2);background:none;box-shadow:none}button.bad{color:var(--bad)}button:disabled{opacity:.45}button:active:not(:disabled){opacity:.7}
:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
input:not([type=checkbox],[type=radio],[type=range]),textarea,select{width:100%;min-width:0;min-height:48px;padding:0 14px;border:0;border-radius:15px;background:var(--surface2,#eef1f5);outline:none;-webkit-appearance:none;appearance:none}textarea{min-height:88px;padding:12px 14px;resize:vertical}input:focus-visible,textarea:focus-visible,select:focus-visible{outline:2px solid var(--acc);outline-offset:0}::placeholder{color:var(--ink3)}label{display:block;margin:16px 0 6px;font-size:14px;color:var(--ink2)}
.card,.list{border-radius:20px;background:var(--solid,#fff);box-shadow:inset 0 0 0 1px var(--line)}.card{padding:18px}.card+.card,.card+.list,.list+.card{margin-top:14px}.list>*{display:flex;align-items:center;gap:12px;width:100%;min-height:56px;padding:10px 16px;border-radius:0;box-shadow:none;background:none;text-align:left;justify-content:flex-start}.list>*+*{border-top:1px solid var(--line)}
.row{display:flex;align-items:center;gap:10px}.row>.grow,.grow{flex:1;min-width:0}.wrap{display:flex;flex-wrap:wrap;gap:8px}.end{margin-left:auto}.muted,small{font-size:13px;line-height:1.5;color:var(--ink2)}small{display:block}.big{font:700 44px/1.15 var(--serif);font-variant-numeric:tabular-nums}.num{font-variant-numeric:tabular-nums}.empty{padding:44px 12px;text-align:center;color:var(--ink2)}
.chip{min-height:44px;padding:0 15px;border-radius:22px;font-size:14.5px;color:var(--ink2)}.chip[aria-pressed=true]{font-weight:600;color:var(--sel);background:var(--acc-soft);box-shadow:inset 0 0 0 1.5px var(--acc)}.bar{display:block;height:8px;border-radius:4px;background:var(--surface2);overflow:hidden}.bar>i{display:block;height:100%;border-radius:4px;background:var(--acc)}.space{margin-top:16px}.ic{flex:none;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}.ic.fill{fill:currentColor}
.ask{position:fixed;inset:0;z-index:99;display:grid;place-items:center;padding:24px;background:rgba(20,26,34,.42)}.ask>div{width:min(320px,100%);padding:22px 20px 18px;border-radius:22px;background:var(--solid,#fff);text-align:center}.ask p{font-size:16px}.ask>div>div{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:18px}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}`;
