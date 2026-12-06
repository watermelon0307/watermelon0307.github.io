const { chromium } = require('playwright'); const http=require('http'),fs=require('fs'),path=require('path');
const root=require('path').resolve(__dirname,'../..');
const srv=http.createServer((q,r)=>{let p=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(!fs.existsSync(p)||fs.statSync(p).isDirectory()){r.writeHead(404);return r.end();}r.writeHead(200,{'content-type':p.endsWith('.html')?'text/html':'text/javascript'});fs.createReadStream(p).pipe(r);}).listen(8766);
(async()=>{const b=await chromium.launch();const pg=await b.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));
await pg.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());
await pg.goto('http://127.0.0.1:8766/os/Home.dc.html');await pg.waitForTimeout(2000);
const out=await pg.evaluate(async()=>{const host=document.createElement('div');document.body.appendChild(host);
 let set;function C(){const [on,s]=React.useState(true);set=s;return React.createElement('p',null,'早安',on?'今天晴':null,'。');}
 ReactDOM.render(React.createElement(C),host);
 const p=host.querySelector('p');const t=[...p.childNodes].find(n=>n.nodeValue==='今天晴');const f=document.createElement('font');f.textContent='今天晴（翻譯）';p.replaceChild(f,t);
 try{ReactDOM.flushSync?ReactDOM.flushSync(()=>set(false)):set(false);await new Promise(r=>setTimeout(r,300));return 'ok:'+p.textContent;}catch(e){return 'throw:'+e.message;}});
const ok=out.startsWith('ok:')&&!errs.length;console.log(ok?'✓ 翻譯或外掛換掉文字後，React 重畫不會出現 removeChild 錯誤':'✗ '+out+' '+JSON.stringify(errs));process.exitCode=ok?0:1;await b.close();srv.close();})();
