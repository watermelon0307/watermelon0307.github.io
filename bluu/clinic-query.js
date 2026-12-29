'use strict';
/* Stateless queries on area partitions. The only cache is public data.
   The caller owns a short lived cursor. No search terms go to storage,
   logs, links or remote services. Skip untouched provinces for pagination. */
window.BluuClinics=(()=>{
 const W=window.BluuClinicWorld,M=window.BluuHealthIndex,map=window.BluuClinicPairs||window.BluuClinicFold;
 const cache=new Map();
 let tw;
 // Shared by the small, interruptible cursor and a disposable search worker.
 // These functions are self-contained. All queries travel by postMessage.
 function filters(map){
    // In a hosted build the worker receives one pair string. Expand only
    // on first use in this realm and iterate by code point, not code unit.
    const fold=k=>{
       if(typeof map==='string'){
          const pairs=map;
          map=Object.create(null);
          let left='';
          for(const point of pairs){
             if(!left)left=point;
             else{map[left]=point;left=''}
          }
       }
       return map[k]||k
    };
    const included=(c,mode,src)=>c!=='JP'||(mode==='dept'?src==='mhlw'||src.endsWith('+'):src!=='mhlw');
    const norm=s=>clean(String(s??'').normalize('NFKC').toLowerCase());
    const clean=s=>s.replace(/[ァ-ヶ]/g,k=>String.fromCharCode(k.charCodeAt(0)-96))
       .replace(/[\p{White_Space}\p{P}\p{S}]/gu,'').replace(/[\u3400-\u9fff]|[\u{20000}-\u{2ffff}]/gu,fold);
    // Directory scans repeatedly see the same glyphs. Remember only how
    // to fold individual BMP characters, never user terms or whole rows.
    // Normalize each entire field first so composed names stay equivalent.
    const glyphs=[];
    const publicText=value=>{
       const raw=String(value??'');
       if(!raw)return '';
       if(/^[\x20-\x7e]+$/.test(raw))return raw.toLowerCase().replace(/[^a-z0-9]/g,'');
       const s=raw.normalize('NFKC').toLowerCase();
       let out='';
       for(let i=0;i<s.length;i++){
          const c=s.charCodeAt(i);
          if(c>=0xd800&&c<=0xdfff)return clean(s);
          out+=(glyphs[c]??=clean(s[i]))
       }
       return out
    };
    function match({c,mode,wanted,dept,type,phone,labels,types,names}){
       const cache=new Map();
       const tag=k=>{
          if(!cache.has(k))cache.set(k,norm(k)+'|'+norm(types[k]||labels[k]));
          return cache.get(k)
       };
       return (x,terms)=>{
          if(!included(c,mode,x[6])||phone&&!x[1]||dept&&!x[5].includes(wanted)||type&&type!==x[3])return false;
          if(!terms?.length)return true;
          const body=publicText(x[0])+'|'+publicText(x[2])+'|'+publicText(x[1])+'|'+publicText(x[4])+'|'+publicText(x[7]?.length?x[7]:'')+'|'+tag(x[3]);
          return terms.every(words=>words.some(word=>body.includes(word)||x[5].some(i=>tag(names[i]).includes(word))))
       }
    }
    function bytes(data){
       if(Uint8Array.fromBase64)return Uint8Array.fromBase64(data);
       const raw=atob(data),a=new Uint8Array(raw.length);
       for(let i=0;i<raw.length;i++)a[i]=raw.charCodeAt(i);
       return a
    }
    return {included,norm,match,bytes,publicText}
 }
 const {included,norm,match,bytes,publicText}=filters(map);
 function directoryThread(rules){
    let accepts,decode;
    self.onmessage=async({data})=>{
       try{
          if(data.seed){
             const f=rules(data.seed.map);
             decode=f.bytes;
             accepts=f.match(data.seed);
             return
          }
          const raw=new Blob([decode(data.raw)]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
          const a=await new Response(raw).json();
          if(a.length!==data.count)throw Error('Incomplete region');
          const ix=[],sample=[];
          for(let i=data.from;i<a.length;i++)if(accepts(a[i],data.terms)){
             ix.push(i);
             if(sample.length<data.limit)sample.push(a[i])
          }
          const ids=Uint32Array.from(ix);
          self.postMessage({ix:ids,sample},[ids.buffer])
       }catch{self.postMessage(null)}
    }
 }
 // Only emit code from these two static functions. Never interpolate a
 // record, search term or external script URL. Send one public block at a
 // time and close the worker when the view changes, fails, or finishes.
 function localScan(seed){
    if(typeof Worker!=='function'||typeof DecompressionStream!=='function')return;
    let url,worker,pending,timer;
    function finish(data){
       const resolve=pending;
       pending=null;clearTimeout(timer);
       resolve?.(data)
    }
    function close(){
       worker?.terminate();worker=null;
       if(url)URL.revokeObjectURL(url);
       url='';finish(null)
    }
    try{
       const source="'use strict';("+directoryThread.toString()+")("+filters.toString()+")";
       url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
       worker=new Worker(url);
       worker.onerror=e=>{e.preventDefault();close()};
       worker.onmessage=e=>e.data?finish(e.data):close();
       worker.addEventListener('messageerror',close);
       worker.postMessage({seed:{...seed,map}});
       return {
          close,
          block:data=>new Promise(resolve=>{
             if(!worker){resolve(null);return}
             pending=resolve;
             timer=setTimeout(close,12000);
             try{worker.postMessage(data)}catch{close()}
          })
       }
    }catch{close()}
 }
 function taiwan(){
    if(tw)return tw;
    const depts=M.fields(),by={},data={},counts={},tags=[];
    for(const z of M.cities()){by[z]=[0,0];counts[z]=0;data[z]=[]}
    for(const x of M.clinic()){
       const z=x.city;
       data[z].push([x.n,x.phone,x.address,'',x.code,x.dept.split(',').map(s=>depts.indexOf(s.trim())).filter(i=>i>=0),'mohw25',x.zone]);
       counts[z]++;by[z][0]++;if(x.phone)by[z][1]++
    }
    return tw={depts,by,counts,tags,data,total:M.sites.count}
 }
 const lib=c=>c==='TW'?taiwan():window.BluuRegions[c];
 const zones=c=>{
    const a=Object.keys(lib(c).by),preset={KR:['서울','부산','인천','제주','경기'],US:['CA','NY','TX','WA','FL'],JP:['東京都','大阪府','京都府','北海道','福岡県'],CN:['北京','上海','廣東','福建','浙江','江蘇'],TW:['臺北市','新北市','桃園市','臺中市','臺南市','高雄市']}[c];
    return [...new Set([...preset,...Object.keys(W.places[c]||{}),...a])].filter(z=>a.includes(z))
 };
 function block(c,z){
    const l=lib(c),key=c+'.'+z;
    if(!Object.hasOwn(l.by,z))return [];
    if(c==='TW')return l.data[z];
    const hit=cache.get(key);
    if(hit){cache.delete(key);cache.set(key,hit);return hit}
    const a=JSON.parse(new TextDecoder().decode(fflate.inflateSync(bytes(l.data[z]))));
    if(a.length!==l.counts[z])throw Error('資料未完整載入');
    cache.set(key,a);
    while(cache.size>2)cache.delete(cache.keys().next().value);
    return a
 }
 const variants={
    JP:{
       東京大學:'東京大学',東大醫院:'東京大学医学部附属病院',醫院:'病院',診所:'診療所',牙科:'歯科',小兒科:'小児科',兒科:'小児科',婦產科:'産婦人科',骨科:'整形外科',藥局:'薬局',復健科:'リハビリテーション科',耳鼻喉科:'耳鼻咽喉科',橫濱:'横浜',札幌:'札幌',沖繩:'沖縄'
    },
    KR:{首爾大學:'서울대학교',延世大學:'연세대학교',延世:'연세',三星:'삼성',峨山:'아산',江南:'강남',江北:'강북',弘大:'홍대',明洞:'명동',麻浦:'마포',松坡:'송파',梨泰院:'이태원',海雲臺:'해운대',西面:'서면',濟州市:'제주시',西歸浦:'서귀포',京畿道:'경기도',水原:'수원',城南:'성남',大學:'대학교',大學醫院:'대학교병원',兒科:'소아청소년과',牙醫:'치과',首爾市:'서울',Severance:'세브란스',Samsung:'삼성',Asan:'아산'},
    CN:{廣州:'Guangzhou',深圳:'Shenzhen',廈門:'Xiamen',福州:'Fuzhou',杭州:'Hangzhou',寧波:'Ningbo',南京:'Nanjing',蘇州:'Suzhou',成都:'Chengdu',武漢:'Wuhan',昆明:'Kunming',長沙:'Changsha',西安:'Xian',青島:'Qingdao',濟南:'Jinan',大連:'Dalian',沈陽:'Shenyang',南寧:'Nanning',鄭州:'Zhengzhou',海口:'Haikou',珠海:'Zhuhai',東莞:'Dongguan',哈爾濱:'Harbin',南昌:'Nanchang',台北:'Taipei',烏魯木齊:'Urumqi',合肥:'Hefei',桂林:'Guilin',拉薩:'Lhasa',長春:'Changchun',蘭州:'Lanzhou',石家莊:'Shijiazhuang',天津:'Tianjin',重慶:'Chongqing',北京:'Beijing',上海:'Shanghai'},
    US:{洛杉磯:'Los Angeles',舊金山:'San Francisco',三藩市:'San Francisco',聖荷西:'San Jose',聖地牙哥:'San Diego',奧克蘭:'Oakland',芝加哥:'Chicago',波士頓:'Boston',華盛頓:'Washington',西雅圖:'Seattle',檀香山:'Honolulu',休士頓:'Houston',休斯頓:'Houston',拉斯維加斯:'Las Vegas',聖路易:'St Louis',奧蘭多:'Orlando',邁阿密:'Miami',費城:'Philadelphia',布魯克林:'Brooklyn',皇后區:'Queens',達拉斯:'Dallas',奧斯汀:'Austin',亞特蘭大:'Atlanta',波特蘭:'Portland',巴爾的摩:'Baltimore',丹佛:'Denver',加利福尼亞:'California',麻州:'Massachusetts',紐約市:'New York',紐約州:'NY',新澤西:'New Jersey',德克薩斯:'Texas',哈佛:'Harvard',史丹佛:'Stanford',梅約:'Mayo',兒童:'Children',醫院:'hospital'},
    TW:{台大醫院:'臺灣大學醫學院附設醫院',臺大:'臺灣大學',北榮:'臺北榮民總醫院',榮總:'榮民總醫院',中國醫藥大學附醫:'中國醫藥大學附設醫院',台北:'臺北',高醫:'高雄醫學大學',牙科:'牙醫',長庚:'長庚'}
 };
 const lookup={};
 function aliases(c){
    if(lookup[c])return lookup[c];
    const a=variants[c];
    if(c==='KR'){
       for(const [k,v]of Object.entries({...W.types,...W.depts}))if(/[가-힣]/.test(k))a[v]??=k;
       for(const [k,v]of Object.entries(W.places.KR)){
          const [zh,en]=v.split(' ');if(k==='전남광주')continue;
          a[zh]=k;a[en]=k
       }
    }
    return lookup[c]=Object.entries(a).map(([k,v])=>[norm(k),norm(v)]).filter(([k,v])=>k&&k!==v).sort((a,b)=>b[0].length-a[0].length)
 }
 function words(c,s){
   return String(s||'').slice(0,150).normalize('NFKC').trim().split(/\s+/).map(norm).filter(Boolean).slice(0,18).map(k=>{
       let alias=k;
       for(const [a,b]of aliases(c))if(alias.includes(a))alias=alias.replaceAll(a,b);
       const a=new Set([k,alias]);
       if(c==='JP'&&alias.endsWith('大学病院')){
          for(const v of ['大学医学部附属病院','大学附属病院','大学医学部付属病院'])a.add(norm(alias.slice(0,-4)+v))
       }
       return [...a]
   })
 }
 function unpack(c,z,a){
   const [n,phone,address,type,code,ids,src,alt='',site='']=a;
   const depts=lib(c).depts;
   return {country:W.names[c],c,z,n,phone,address,type,code,depts:ids.map(i=>depts[i]),src,alt,site:site?'https://'+site:''}
 }
 const total=(c,mode='',phone=false,city='')=>Object.entries(lib(c).by).reduce((n,[z,x])=>n+(!city||city===z?x[(c==='JP'&&mode==='dept'?2:0)+(phone?1:0)]:0),0);

 // A 239-byte presence map per prefecture avoids decompressing regions
 // missing the requested department. It only excludes impossible matches.
 // Older and incomplete packs use the same full scan as before.
 const extras=/*JP-AREAS*/null;
 function offers(l,raw,wanted){
    if(wanted<0)return false;
    if(!raw)return true;
    try{
       const bits=bytes(raw);
       return bits.length!==Math.ceil(l.depts.length/8)||!!(bits[wanted>>3]&(1<<(wanted&7)))
    }catch{return true}
 }
 /* Count and paginate without retaining all 239k Japanese rows. A text
    search is a resumable scan split into chunks so country changes,
    input edits and close can cancel it before the next chunk. */
 function find(input,background=false){
    const {c,mode,city='',dept='',type='',phone=false,q=''}=input;
    if(!W.cc.includes(c))throw Error('未知的名冊');
    const l=lib(c),terms=words(c,q),wanted=dept?l.depts.indexOf(dept):-1;
    const rows=[],areas=city?(Object.hasOwn(l.by,city)?[city]:[]):zones(c);
    const presence=c==='JP'?(l.specialties||extras):null;
    const scopes=dept&&presence?areas.filter(z=>offers(l,presence[z],wanted)):areas;
    const pos=(c==='JP'&&mode==='dept'?2:0)+(phone?1:0);
    const basic=!terms.length&&!dept&&!type;
    const j={count:0,done:basic||!scopes.length,scanned:0,length:scopes.length};
    const seed={c,mode,wanted,dept,type,phone,labels:W.depts,types:W.types,names:l.depts};
    const accepts=match(seed);
    const zoneTerms=z=>{
       const place=norm(z)+'|'+norm(W.region(c,z))+'|';
       return terms.filter(t=>!t.some(s=>place.includes(s)))
    };
    // Keep just the first two pages and matching indices. A sparse result
    // may span more provinces than the two-entry decompression cache.
    const budget=50;
    if(basic)for(const z of scopes){
       const count=l.by[z][pos];rows.push({z,count});j.count+=count
    }
    let worker,stopped=false,from=0;
    function dispose(){
       if(worker)worker.close();
       worker=null;j.advance=null
    }
    j.abort=()=>{stopped=true;dispose()};
    if(background&&!basic&&!['TW','CN'].includes(c)&&scopes.length&&
       (scopes.length>1||!cache.has(c+'.'+scopes[0]))){
       worker=localScan(seed);
       if(worker&&cache.has(c+'.'+scopes[0])){
          // The opening page has usually decoded Tokyo or Seoul already.
          // Reuse a short prefix for the first results while the thread starts.
          const z=scopes[0],a=block(c,z),pending=zoneTerms(z),ix=[],sample=[];
          const end=performance.now()+3.5;
          while(from<a.length&&sample.length<25){
             if(accepts(a[from],pending)){ix.push(from);sample.push(a[from])}
             if(++from%64===0&&performance.now()>=end)break
          }
          if(ix.length){rows.push({z,ix,sample,count:ix.length});j.count=ix.length}
       }
       if(worker)j.advance=async()=>{
          const z=scopes[j.scanned];
          const result=await worker.block({raw:l.data[z],from,terms:zoneTerms(z),count:l.counts[z],limit:Math.max(0,budget-j.count)});
          if(stopped)return;
          if(!result){dispose();return}
          from=0;
          const {ix,sample}=result;
          rows.push({z,ix,sample,count:ix.length});
          j.count+=ix.length;
          if(++j.scanned===scopes.length){j.done=true;dispose()}
       }
    }
    function* walk(){
       if(basic)return;
       // If a worker was unavailable or interrupted, start at the first
       // unscanned region. Never append a province's results twice.
       for(const z of scopes.slice(j.scanned)){
          const a=block(c,z),pending=zoneTerms(z);
          const ix=[],r={z,ix,sample:[],count:0};rows.push(r);
          const begin=from;
          from=0;
          for(let i=begin;i<a.length;i++){
             if(i&&i%512===0)yield;
             const x=a[i];if(!accepts(x,pending))continue;
             if(j.count<budget)r.sample.push(x);
             ix.push(i);r.count++;j.count++
          }
          j.scanned++;
          yield
       }
       j.done=true
    }
    const fn=walk();
    j.next=()=>{if(!j.done&&!stopped)fn.next();return j.done};
    j.page=(offset=0,size=25)=>{
       const result=[];
       for(const r of rows){
          if(offset>=r.count){offset-=r.count;continue}
          if(r.ix){
            let a;
            for(let i=offset;i<r.ix.length&&result.length<size;i++){
               const x=r.sample[i]??(a??=block(c,r.z))[r.ix[i]];
               result.push(unpack(c,r.z,x))
            }
          }else{
            for(const x of block(c,r.z)){
               if(!accepts(x))continue;
               if(offset>0){offset--;continue}
               result.push(unpack(c,r.z,x));if(result.length===size)break
            }
          }
          if(result.length===size)break;
          offset=0
       }
       return result
    };
    return j
 }
 return {W,lib,zones,block,norm,publicText,words,unpack,included,total,find}
})();
