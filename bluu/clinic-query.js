'use strict';
/* Stateless queries on area partitions. The only cache is public data.
   The caller owns a short lived cursor. No search terms go to storage,
   logs, links or remote services. Skip untouched provinces for pagination. */
window.BluuClinics=(()=>{
 const W=window.BluuClinicWorld,M=window.BluuHealthIndex,map=window.BluuClinicFold;
 const cache=new Map();
 let tw;
 const slab=v=>v?.length?v:'';
 const norm=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,m=>String.fromCharCode(m.charCodeAt(0)-96))
    .replace(/[\p{White_Space}\p{P}\p{S}]/gu,'').replace(/[\u3400-\u9fff]|[\u{20000}-\u{2ffff}]/gu,m=>map[m]||m);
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
    const s=atob(l.data[z]),u=new Uint8Array(s.length);
    for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);
    const a=JSON.parse(new TextDecoder().decode(fflate.inflateSync(u)));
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
 for(const c of W.cc){
    const a=variants[c];
    if(c==='KR'){
       for(const [k,v]of Object.entries({...W.types,...W.depts}))if(/[가-힣]/.test(k))a[v]??=k;
       for(const [k,v]of Object.entries(W.places.KR)){
          const [zh,en]=v.split(' ');if(k==='전남광주')continue;
          a[zh]=k;a[en]=k
       }
    }
    lookup[c]=Object.entries(a).map(([k,v])=>[norm(k),norm(v)]).filter(([k,v])=>k&&k!==v).sort((a,b)=>b[0].length-a[0].length)
 }
 function words(c,s){
   return String(s||'').slice(0,150).normalize('NFKC').trim().split(/\s+/).map(norm).filter(Boolean).slice(0,18).map(k=>{
       let alias=k;
       for(const [a,b]of lookup[c])if(alias.includes(a))alias=alias.replaceAll(a,b);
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
 const included=(c,mode,src)=>c!=='JP'||(mode==='dept'?src==='mhlw'||src.endsWith('+'):src!=='mhlw');
 const total=(c,mode='',phone=false,city='')=>Object.entries(lib(c).by).reduce((n,[z,x])=>n+(!city||city===z?x[(c==='JP'&&mode==='dept'?2:0)+(phone?1:0)]:0),0);

 /* Count and paginate without retaining all 239k Japanese rows. A text
    search is a resumable scan split into chunks so country changes,
    input edits and close can cancel it before the next chunk. */
 function find(input){
    const {c,mode,city='',dept='',type='',phone=false,q=''}=input;
    if(!W.cc.includes(c))throw Error('未知的名冊');
    const l=lib(c),terms=words(c,q),wanted=dept?l.depts.indexOf(dept):-1;
    const rows=[],scopes=city?(Object.hasOwn(l.by,city)?[city]:[]):zones(c);
    const pos=(c==='JP'&&mode==='dept'?2:0)+(phone?1:0);
    const basic=!terms.length&&!dept&&!type;
    const j={count:0,done:basic,scanned:0,length:scopes.length};
    const accepts=x=>included(c,mode,x[6])&&(!phone||!!x[1])&&(!dept||x[5].includes(wanted))&&(!type||type===x[3]);
    const place=z=>norm(z)+'|'+norm(W.region(c,z))+'|';
    const textCache=new Map();
    const tx=k=>{
       if(!textCache.has(k))textCache.set(k,norm(k)+'|'+norm(W.types[k]||W.depts[k]));
       return textCache.get(k)
    };
    if(basic)for(const z of scopes){
       const count=l.by[z][pos];rows.push({z,count});j.count+=count
    }
    function* walk(){
       if(basic)return;
       for(const z of scopes){
          const a=block(c,z),zone=place(z),pending=terms.filter(t=>!t.some(s=>zone.includes(s)));
          const ix=[],r={z,ix,count:0};rows.push(r);
          for(let i=0;i<a.length;i++){
             if(i&&i%800===0)yield;
             const x=a[i];if(!accepts(x))continue;
             if(pending.length){
                const body=norm(x[0])+'|'+norm(x[2])+'|'+norm(x[1])+'|'+norm(x[4])+'|'+norm(slab(x[7]))+'|'+tx(x[3]);
                if(!pending.every(t=>t.some(s=>body.includes(s)||x[5].some(b=>tx(l.depts[b]).includes(s)))))continue
             }
             ix.push(i);r.count++;j.count++
          }
          j.scanned++;
          yield
       }
       j.done=true
    }
    const fn=walk();
    j.next=()=>{if(!j.done)fn.next();return j.done};
    j.page=(offset=0,size=25)=>{
       const result=[];
       for(const r of rows){
          if(offset>=r.count){offset-=r.count;continue}
          const a=block(c,r.z);
          if(r.ix){
            for(let i=offset;i<r.ix.length&&result.length<size;i++)result.push(unpack(c,r.z,a[r.ix[i]]))
          }else{
            for(const x of a){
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
 return {W,lib,zones,block,norm,words,unpack,included,total,find}
})();
