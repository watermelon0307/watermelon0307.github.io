/* WARMTH app package & capability contract. Shared verbatim by the CLI, the
   unprivileged preview host, the trusted launcher and the local API. */
(function(root){
  'use strict';
  const permissions=Object.freeze(['notes.propose','agenda.propose']);
  const id=/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*(?:\.[a-z][a-z0-9]*(?:-[a-z0-9]+)*){2,5}$/;
  const ver=/^(?:0|[1-9]\d{0,4})(?:\.(?:0|[1-9]\d{0,4})){2}$/;
  const local=/^[a-z0-9]{4,24}$/i;
  const hex=/^[a-f0-9]{64}$/;
  const encoder=new TextEncoder();
  const utf8=v=>encoder.encode(v);
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const check=(ok,reason='invalid_package',status=400)=>{
    if(!ok)throw Object.assign(new Error(reason),{status});
  };
  function record(o,keys,required=keys) {
    return o && typeof o==='object' && !Array.isArray(o) &&
      Object.keys(o).every(k=>keys.includes(k)) && required.every(k=>own(o,k));
  }
  function plain(v,n,min=1){
    return typeof v==='string' && v===v.trim() && v.length>=min && v.length<=n &&
      !/[<>\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(v);
  }
  function manifest(m) {
    check(record(m,['api','id','version','permissions']));
    check(m.api===1,'unsupported_api');
    check(typeof m.id==='string' && m.id.length<=64 && id.test(m.id),'invalid_id');
    check(typeof m.version==='string' && ver.test(m.version),'invalid_version');
    const p=m.permissions;
    check(Array.isArray(p) && p.length<=permissions.length && new Set(p).size===p.length &&
      p.every(k=>permissions.includes(k)),'invalid_permission');
    return {api:1,id:m.id,version:m.version,permissions:[...p].sort()};
  }
  // There are no external URLs or paths in this format. Hash only executable
  // bytes and the exact metadata shown to the user, in a stable field order.
  function normalize(o) {
    check(record(o,['schema','schemaVersion','name','icon','author','description','sdk','html'],
      ['schema','schemaVersion','name','sdk','html']) && o.schema==='warmth.app' && o.schemaVersion===1);
    const sdk=manifest(o.sdk);
    const {name,author='',description='',icon={emoji:'✦',color:'#5773BC'},html}=o;
    check(plain(name,16)&&plain(author,24,0)&&plain(description,80,0),'invalid_label');
    check(record(icon,['emoji','color'])&&plain(icon.emoji,8)&&typeof icon.color==='string'&&
      /^#[\da-f]{6}$/i.test(icon.color),'invalid_icon');
    check(typeof html==='string' && html.trim() && html.length<=150000 && utf8(html).length<=150000 &&
      !/[\u0000\p{Cs}]/u.test(html),'invalid_html');
    return {schema:'warmth.app',schemaVersion:1,name,icon:{emoji:icon.emoji,color:icon.color.toUpperCase()},
      author,description,sdk,html:html.replace(/\r\n?/g,'\n')};
  }
  function parse(text) {
    check(typeof text==='string'&&text.length<=400000&&utf8(text).length<=400000,'package_limit');
    let doc;
    try{doc=JSON.parse(text);}catch{check(false,'invalid_json');}
    return normalize(doc);
  }
  const serialize=p=>JSON.stringify(normalize(p));
  const toHex=b=>Array.from(b,n=>n.toString(16).padStart(2,'0')).join('');
  const random=()=>toHex(root.crypto.getRandomValues(new Uint8Array(16)));
  async function digest(p) {
    const bytes=utf8(serialize(p));
    const raw=await root.crypto.subtle.digest('SHA-256',bytes);
    return toHex(new Uint8Array(raw));
  }
  function compare(a,b) {
    check(typeof a==='string'&&typeof b==='string'&&ver.test(a)&&ver.test(b),'invalid_version');
    const x=a.split('.'),y=b.split('.');
    return Math.sign(x[0]-y[0]||x[1]-y[1]||x[2]-y[2]);
  }
  function pinKey(aid) {
    check(typeof aid==='string'&&local.test(aid),'invalid_app');
    return 'warmth.local.sdk.v1.'+aid;
  }
  // Device consent is bound to the publisher as well as the package
  // digest. A synced or restored program cannot inherit a different origin.
  function source(m) {
    if(!own(m,'seal'))return '';
    const s=m.seal;
    check(record(s,['format','issuer','rights','pin','key','signature'])&&s.format==='warmth.release/1'&&
      s.pin===m.pin&&typeof s.issuer==='string'&&hex.test(s.issuer)&&['original','licensed'].includes(s.rights)&&
      typeof s.key==='string'&&/^04[a-f0-9]{128}$/.test(s.key)&&
      typeof s.signature==='string'&&/^[a-f0-9]{128}$/.test(s.signature),'changed',409);
    return [s.issuer,s.key,s.rights].join('.');
  }
  function stored(m,b) {
    check(m?.sdk && b?.sdk && JSON.stringify(manifest(m.sdk))===JSON.stringify(manifest(b.sdk)) &&
      source(m)===source(b) && m.seal?.signature===b.seal?.signature &&
      m.pin===b.pin && typeof m.pin==='string' && hex.test(m.pin),'changed',409);
    return normalize({schema:'warmth.app',schemaVersion:1,name:m.name,author:m.author,description:m.desc,
      icon:{emoji:m.emoji,color:m.color},sdk:b.sdk,html:b.html});
  }
  function request(key,data,now) {
    check(permissions.includes(key),'invalid_permission');
    if(key==='notes.propose') {
      check(record(data,['title','text']) && plain(data.title,100) &&
        !/^(?:\.|\.\.)$|[\\/]/.test(data.title) && data.title.normalize('NFC')===data.title &&
        typeof data.text==='string' && data.text.length<=8000 && data.text.trim().length>0 &&
        !/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\p{Cs}]/u.test(data.text),
        'invalid_request');
      return {title:data.title,text:data.text};
    }
    check(record(data,['title','due']) && plain(data.title,120) && Number.isSafeInteger(data.due) &&
      Number.isSafeInteger(now) && data.due>now && data.due<=now+366*86400000,'invalid_request');
    return {title:data.title,due:data.due};
  }
  const value=Object.freeze({permissions,manifest,normalize,parse,serialize,random,digest,compare,
    pinKey,source,stored,request,check,record});
  if(typeof module==='object' && module.exports)module.exports=value;
  else Object.defineProperty(root,'YWDevKit',{value});
})(globalThis);
