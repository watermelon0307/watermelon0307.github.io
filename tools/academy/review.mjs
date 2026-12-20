// Produce a single offline editorial copy without adding it to the catalog.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import questions from '../../os/academy/questions.js';

const compiler=fileURLToPath(new URL('build.py',import.meta.url));
const groups={alpha:'發音題',vocab:'詞義題',vocab2:'選字題',cloze:'填空題',grammar:'文法題',reading:'閱讀題'};

export function draft(lang) {
  if(!/^[a-z]{2,3}$/.test(lang))throw Error('請指定語言代碼');
  const raw=execFileSync('python3',['-I',compiler,lang,'--review-json'],{encoding:'utf8',maxBuffer:8*1024*1024});
  const doc=JSON.parse(raw);
  if(doc.meta.lang!==lang||doc.meta.release!=='review')throw Error('請檢查題庫版本');
  const {chs}=questions.library().build(lang,doc);
  const entries=[];
  for(const chapter of chs){
    const add=(type,id,name,paragraphs,problem=null)=>{
      if(!type||!id||!name)throw Error('校對項目缺少標示');
      entries.push({type,id,chapter:chapter.n,name,lines:paragraphs.filter(Boolean),problem});
    };
    for(const v of chapter.vocab){
      add(v.lv==='intro'?'發音':'詞卡',v.id,v.w,[
        [v.r,v.p,v.t].filter(Boolean).join('　'),v.m,v.ex,v.exz
      ]);
    }
    for(const g of chapter.grammar)add('重點',g.id,g.pat,[g.e,g.ex,g.exz]);
    for(const r of chapter.read)add('閱讀',r.id,r.t,[r.ps,r.pz]);
    for(const t of chapter.talk)add('會話',t.id,t.t,t.lines.map(([person,line,tr])=>person+'　'+line+'\n'+tr));
    for(const q of chapter.q){
      const {id,c,ps,q:stem,hint,o,a,e}=q;
      if(!e||!o[a]||new Set(o).size!==o.length)throw Error('校對題錯誤 '+id);
      add(groups[c],id,stem,[ps,hint],{options:o,answer:a,why:e});
    }
  }
  const stats=doc.meta.counts;
  if(entries.length!==stats.alpha+stats.vocab+stats.grammar+stats.reading+stats.dialog+stats.q||
    new Set(entries.map(x=>x.id)).size!==entries.length)throw Error('校對項目不完整或有重複');
  const title=doc.meta.title;
  const digest=createHash('sha256').update(JSON.stringify({title,entries})).digest('hex');
  return {title,lang,notice:doc.meta.notice,stats,digest,entries};
}

export async function render(lang) {
  const data=draft(lang);
  const [html,script]=await Promise.all(['review-template.html','review-browser.js'].map(p=>readFile(new URL(p,import.meta.url),'utf8')));
  // Keep arbitrary learning text out of markup, including </script>.
  const safe=JSON.stringify(data).replaceAll('<','\\u003c');
  return html.replace('<!--review-data-->',()=>'<script type="application/json" id="bank">'+safe+'</script>')
    .replace('<!--review-logic-->',()=>'<script>'+script+'</script>');
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  const [lang,path]=process.argv.slice(2);
  if(!path?.endsWith('.html'))throw Error('node tools/academy/review.mjs yue /path/to/review.html');
  await writeFile(path,await render(lang),{flag:'wx'});
  console.log('已建立離線校對稿',path);
}
