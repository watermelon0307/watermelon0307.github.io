// Browser SQLite and real Wasm heap. Disposable fixtures only.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser();
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try {
  page.setDefaultTimeout(70000);
  await page.addInitScript(()=>{
    if(self!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_bytes',login:'fixture',nick:'資料測試'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  const report=await page.evaluate(()=>{
    const db=YWVecMemApp.db;

    const lines=['','ASCII','短'.repeat(96),'長'.repeat(97),'\0','桌\0面','\0\0🌙','封存後\u0000的訊息🖋','\ufeff開頭','\ufeff'+'床邊的燈'.repeat(87),
      'ＡＢＣ\u0000ｶﾀｶﾅ','會議記錄'.repeat(15000)+'\u0000最後一筆'];
    let param, original;
    db.raw.db.create_function("pass_text",function(value){param=value;return original;});
    for(const value of lines){
      original=value;
      const row=db.get("SELECT ? AS source,hex(?) AS bytes,pass_text(?) AS echo,yw_fold(?) AS folded",value,value,value,value);
      const raw=new TextEncoder().encode(value);
      const hex=Array.from(raw,b=>b.toString(16).padStart(2,'0')).join('').toUpperCase();
      if(row.bytes!==hex)throw Error('input truncation');
      if(row.source!==value || param!==value || row.echo!==value || row.folded!==WarmthSearch.fold(value))
        throw Error('truncated value at byte length '+raw.length+' (column / callback / result / fold) '+
          [row.source===value,param===value,row.echo===value,row.folded===WarmthSearch.fold(value)].join('/'));
    }
    // Returning a boolean must preserve the old match operation, including
    // counted NUL, astral characters, compatibility folding and kana.
    const patterns=['', 'i', 'ab', 'a\u0301', '\u0000', '\ufeff', '有\u0000字', '最後一筆', 'ｶﾀｶﾅ','タカ','𠮷','🎧'];
    const verifyContains=()=>{
      let trials=0;
      for (const line of [...lines,'😺🎧𠮷', 'Ａ\u0301', '有\u0000字']) for (const pattern of patterns) {
        const needle=WarmthSearch.fold(pattern);
        const row=db.get('SELECT yw_contains(?,?) AS flag,instr(yw_fold(?),?)>0 AS before',line,needle,line,needle);
        if(row.flag!==row.before || row.flag!==Number(WarmthSearch.fold(line).includes(needle)))
          throw Error('substring changed on trial '+trials);
        trials++;
      }
      return trials;
    };
    const trials=verifyContains();
    original=null;
    // Round-trip a small database, including a reverted edit and a reused
    // statement, without adding any application records.
    const Database=db.raw.db.constructor;
    const scratch=new Database();
    let copy;
    try{
      const big=scratch.prepare("SELECT 9223372036854775807, -9223372036854775808, ? UNION ALL SELECT 0,0,NULL");
      try{
        for(const value of ['\0長','簡','🪄'.repeat(3000)]){
          big.bind([value]);
          if(!big.step())throw Error('missing integer row');
          const [max,min,text]=big.get(null,{useBigInt:true});
          if(max!==9223372036854775807n || min!==-9223372036854775808n || text!==value)
            throw Error('64-bit int or text column mismatch');
          // Interrupt the result set and rebind before consuming row 2.
          if(!big.reset())throw Error('active statement reset failed');
          if(!big.step() || big.get()[2]!==null)throw Error('reset retained bindings');
        }
      }finally{big.free();}
      scratch.run('CREATE TABLE sample(id INTEGER PRIMARY KEY,value TEXT)');
      const add=scratch.prepare('INSERT INTO sample(value) VALUES(?)');
      try{for(const value of lines)add.run([value]);}finally{add.free();}
      const conflict=scratch.prepare('INSERT INTO sample(id,value) VALUES(?,?)');
      try{
        let caught=false;
        try{conflict.run([1,lines.at(-1)]);}catch{caught=true;}
        if(!caught)throw Error('expected primary key conflict');
        conflict.reset();
        scratch.run('BEGIN');
        conflict.run([lines.length+1,'rebound']);
        scratch.run('ROLLBACK');
      }finally{conflict.free();}
      scratch.run("BEGIN; UPDATE sample SET value='modified'; ROLLBACK");
      copy=new Database(scratch.export());
      const restored=copy.exec('SELECT value FROM sample ORDER BY id')[0].values;
      if(restored.length!==lines.length||restored.some(([actual],i)=>actual!==lines[i]))
        throw Error('rollback or re-open changed the saved text');
    }finally{scratch.close();copy?.close();}

    const size=768*1024+1;
    const input=Uint8Array.from({length:size},(_,i)=>(i*127+253)&255);
    const held=[];
    db.raw.db.create_function("retain_bytes",function(bytes){
      held.push(bytes);
      return bytes;
    });
    const sample=db.get("SELECT ? AS first,retain_bytes(?) AS second,retain_bytes(x'') AS empty,NULL AS absent",input,input);
    if(held.length!==2 || sample.absent!==null || sample.empty.length || held[1].length)
      throw Error('NULL or zero-length value changed');
    const rows=db.all("SELECT ? AS part UNION ALL SELECT ? AS part",input,input);
    const kept=[sample.first,sample.second,held[0],rows[0].part,rows[1].part];
    for(const bytes of kept){
      if(!(bytes instanceof Uint8Array) || bytes.length!==size || !input.every((x,i)=>bytes[i]===x))
        throw Error('byte mismatch');
    }
    if(new Set([...kept,input].map(bytes=>bytes.buffer)).size!==kept.length+1)
      throw Error('aliased buffers');
    input.fill(0);
    sample.first.fill(0);
    db.get('SELECT zeroblob(?) AS scratch',size+2);
    const saved=db.raw.exportSnapshot();
    for(const bytes of kept.slice(1))if(!bytes.every((x,i)=>x===((i*127+253)&255)))
      throw Error('another statement or snapshot overwrote a retained row');
    if(!saved.length || db.get("SELECT yw_fold('ＡＢＣ') AS value").value!=='abc')
      throw Error('search did not survive export');

    const chars=Array.from({length:65536},(_,i)=>String.fromCharCode(i));
    const fold=s=>s.normalize('NFKC').toLowerCase().replace(/[ァ-ヶヽヾ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96));
    const safe=chars.filter(c=>/[\x00-\x40\x5b-\x7f\u3001\u3002\u3008-\u3011\u3400-\u4dbf\u4e00-\u9fff]/.test(c)).join('');
    const samples=[safe,chars.join(''),safe+'ＡßKΣ',safe+'ｱｲｳｴｵ',safe+'A\u0301',safe+'漢𠮷🪄',
      safe+'각',safe+'﨑',safe+'カタカナ',safe+'123','很長的一句話。'.repeat(74)];
    for(const text of samples)if(WarmthSearch.fold(text)!==fold(text))throw Error('text folding mismatch');
    if(verifyContains()!==trials)throw Error('lookup after export');
    return {bytes:size,records:kept.length,characters:safe.length,utf8:lines.length,comparisons:trials*2};
  });
  assert.equal(report.records,5);
  assert.ok(report.characters>27000);
  assert.deepEqual(errors,[]);
  console.log('SQLite blobs, statement reuse, snapshot and Unicode folding',report);
}finally{
  await browser.close();
  srv.close();
}
