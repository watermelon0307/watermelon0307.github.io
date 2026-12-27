'use strict';
/* Two read-only Government Open Data snapshots. These public indexes
   neither contain nor cache a user's search, appointments or medication. */
const BluuHealthIndex=window.BluuHealthIndex=(()=>{
 const sites=window.BluuHospitalData,packs=window.BluuPackData;
 let institutions,drugs;
 const norm=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/台/g,'臺').replace(/\s+/g,' ').trim();
 const key=s=>norm(s).replace(/[\s"“”「」『』()（）,，〝〞]/g,'');
 const inflate=d=>{
   const raw=atob(d.packed),a=new Uint8Array(raw.length);
   for(let i=0;i<raw.length;i++)a[i]=raw.charCodeAt(i);
   return JSON.parse(new TextDecoder().decode(fflate.inflateSync(a)))
 };
 const clinic=()=>institutions??=inflate(sites).map(([code,n,phone,zone,address,dept],i)=>({
   i,code,n,phone,zone,address,dept,city:zone.slice(0,3),hay:norm([n,code,zone,address,dept,phone].join(' '))
 }));
 const names=()=>drugs??=inflate(packs).map(([code,n,en,form,maker],i)=>({
    i,code,n,en,form,maker,codeKey:key(code),nKey:key(n),enKey:key(en)
 }));
 const fields=()=>[...new Set(clinic().flatMap(x=>x.dept.split(',')).map(s=>s.trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-Hant'));
 const cities=()=>[...new Set(clinic().map(x=>x.city))].sort((a,b)=>a.localeCompare(b,'zh-Hant'));
 const find=(s,city='',dept='')=>{
   const terms=norm(s).split(/\s+/).filter(Boolean);
   const list=clinic().filter(x=>(!city||x.city===city)&&(!dept||x.dept.split(',').some(y=>y.trim()===dept))&&terms.every(t=>x.hay.includes(t)));
   return list
 };
 // With photos, require an exact printed name or full licence number in
 // the reviewed text. Never look up a medicine by physical appearance.
 function scan(s){
    const text=key(s);
    if(text.length<4)return [];
    const codes=[],named=[];
    for(const x of names()){
       if(text.includes(x.codeKey)){codes.push(x);continue}
       if(x.nKey.length>=4&&text.includes(x.nKey)||x.enKey.length>=6&&text.includes(x.enKey))named.push(x)
    }
    return [...codes,...named]
 }
 function match(s){
    const text=key(s);
    if(text.length<3||/^\d+$/.test(text))return [];
    const exact=[],part=[];
    for(const x of names()){
       if(x.codeKey===text||x.nKey===text||x.enKey===text)exact.push(x);
       else if(x.nKey.includes(text)||x.codeKey.includes(text)||x.enKey.includes(text))part.push(x)
    }
    return [...exact,...part]
 }
 return {sites,packs,clinic,names,fields,cities,find,match,scan,norm,key}
})();
