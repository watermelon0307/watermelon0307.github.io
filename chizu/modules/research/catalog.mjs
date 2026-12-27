import { payload } from '../living/web.mjs';
import { decodeEntities } from '../../fmt/entities.mjs';

export const engines=[
  {id:'wiki',name:'中文維基百科',host:'zh.wikipedia.org'},
  {id:'crossref',name:'Crossref 學術文獻',host:'api.crossref.org'},
  {id:'library',name:'Open Library 書目',host:'openlibrary.org'},
  {id:'enwiki',name:'英文維基百科',host:'en.wikipedia.org'}
];
export function endpoint(id,query){
  const engine=engines.find(x=>x.id===id);
  if(!engine)throw Error('請選擇資料來源。');
  const q=query.trim().slice(0,180);
  if(!q)throw Error('請輸入搜尋關鍵字。');
  const wiki=id==='wiki'||id==='enwiki';
  const url=new URL('https://'+engine.host+(wiki?'/w/api.php':id==='library'?'/search.json':'/works'));
  url.search=new URLSearchParams(wiki?
    {action:'query',format:'json',formatversion:2,origin:'*',generator:'search',gsrsearch:q,gsrnamespace:0,gsrlimit:6,prop:'extracts',explaintext:1,exintro:1,exlimit:6}:
    id==='library'?{q,limit:6,fields:'key,title,author_name,first_publish_year,first_sentence'}:
    {'query.bibliographic':q,rows:6,select:'title,author,published,abstract,DOI,container-title,publisher'});
  return url.href;
}
const plain=value=>decodeEntities(String(value||'').slice(0,40000).replace(/<[^>]*>/g,' '),{html:true}).replace(/\s+/g,' ').trim();
export function parseResults(id,x){
  const engine=engines.find(e=>e.id===id);
  if(!engine)return [];
  let rows=[];
  if(id==='wiki'||id==='enwiki'){
    rows=Object.values(x?.query?.pages||{}).filter(p=>p?.pageid>0).sort((a,b)=>a.index-b.index).map(p=>({
      title:p.title,url:'https://'+engine.host+'/?curid='+Number(p.pageid),publisher:engine.name,
      text:p.extract,format:'百科摘要'
    }));
  }else if(id==='crossref'){
    rows=(x?.message?.items||[]).filter(p=>/^10\.\d{4,9}\//i.test(p?.DOI)).map(p=>({
      title:plain(p.title?.[0]),url:'https://doi.org/'+p.DOI.split('/').map(encodeURIComponent).join('/'),
      publisher:plain(p['container-title']?.[0]||p.publisher),published:p.published?.['date-parts']?.[0]?.[0],
      author:(p.author||[]).slice(0,10).map(a=>[a.given,a.family||a.name].filter(Boolean).join(' ')).join('、'),
      text:plain(p.abstract),format:p.abstract?'學術摘要':'書目'
    }));
  }else{
    rows=(x?.docs||[]).filter(p=>/^\/works\/OL[0-9]+W$/.test(p?.key)).map(p=>({
      title:p.title,url:'https://openlibrary.org'+p.key,publisher:'Open Library',published:p.first_publish_year,
      author:p.author_name?.slice(0,10).join('、'),text:[].concat(p.first_sentence||[])[0]||'',
      format:p.first_sentence?.length?'書摘':'書目'
    }));
  }
  return rows.filter(r=>r.title).slice(0,6).map(r=>({...r,published:String(r.published||''),text:String(r.text||'').slice(0,12000),provider:engine.name}));
}
export async function discover(ids,query,signal){
  const services=engines.filter(x=>ids.includes(x.id));
  if(!services.length)throw Error('請至少選一個搜尋來源。');
  const results=await Promise.allSettled(services.map(async engine=>{
    const answer=await payload(endpoint(engine.id,query),{signal,json:true,limit:2000000});
    if(answer?.error)throw Error();
    return parseResults(engine.id,answer);
  }));
  const rows=[],failed=[];
  results.forEach((r,i)=>r.status==='fulfilled'?rows.push(...r.value):failed.push(services[i].name));
  return {rows,failed};
}
