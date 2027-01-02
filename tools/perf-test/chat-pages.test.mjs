// node tools/perf-test/chat-pages.test.mjs
// Exercise the actual classic Worker and the same Unicode folding used by
// SQLite. The browser fixture separately exercises visibility and mutations.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=file=>readFileSync(new URL('../../os/'+file,import.meta.url),'utf8');
const ui=source('chat-search.js'), script=source('chat-search-worker.js');
const {fold,blocks}=runInNewContext(ui+'\nself.WarmthSearch',{self:{},Uint32Array,Uint8Array});
function worker(memory=4,decoding=TextDecoder) {
  let ret,id=0;
  const context={TextDecoder:decoding,Uint8Array,Uint32Array,onmessage:null,navigator:{deviceMemory:memory},postMessage:data=>ret=data};
  context.self=context;
  context.importScripts=path=>{
    assert.equal(path,'./chat-search.js');
    runInNewContext(ui,context);
  };
  runInNewContext(script,context);
  return payload=>{
    ret=null;
    context.onmessage({data:{id:++id,...payload}});
    assert.equal(ret?.id,id);
    return Array.isArray(ret.value)?Array.from(ret.value):ret.value;
  };
}

let seed=8464;
const pick=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n};
const syll=['','a','  ','é','Æ','𩸽','猫','ゃっ','Ａ','ｴﾞ','ｶﾞ','ガ','キ','𐐏','✨','🪟','  ◀','䩋','食','あ','シ','主人','對話','Ｍ2','🧬','ⓐ','  ','ℎ℉','ｶ','～','Σ','Σδ','ΣΣΔ','最後一格','\u0000','\u200b','暮霞'];
const str=()=>Array.from({length:pick(8)},()=>syll[pick(syll.length)]).join('');
const many=Array.from({length:1568},(_,i)=>({pos:Number.MAX_SAFE_INTEGER-17*i,content:str(),sub:i%3?'':str(),caption:i%5?'':str()}));
const send=worker();
for(let i=0;i<many.length;i+=160) assert.equal(send({batch:many.slice(i,i+160)}),true);
const plain=many.map(x=>fold(x.content+' '+x.sub));
const full=many.map(x=>fold(x.content+' '+x.caption+' '+x.sub));
const cases=new Set(syll.map(fold));
for(let i=0;i<720;i++) {
  const s=(pick(2)?full:plain)[pick(many.length)], k=pick(s.length);
  cases.add(s.slice(k,k+1+pick(7)));
}
cases.delete('');
for(const needle of cases) for(const includeCaption of [true,false]) {
  const expected=[];
  (includeCaption?full:plain).forEach((s,i)=>{if(s.includes(needle))expected.push(many[i].pos)});
  assert.deepEqual(send({needle,includeCaption}),expected.length>1500?null:expected);
}
const index=worker(2);
for(let i=0;i<100000;i+=160) {
  const batch=[];
  for(let j=i;j<i+160;j++)batch.push({pos:j+1,content:'第'+j+'則 '+'午後散步去看海。'.repeat(1+j%7),caption:'',sub:''});
  assert.equal(index({batch}),true);
}
for(const k of [0,159,160,161,15999,16000,98081,99999]) {
  for(const includeCaption of [true,false]) assert.deepEqual(index({needle:'第'+k+'則',includeCaption}),[k+1]);
}
assert.equal(index({needle:'午後'}),null);
assert.deepEqual(index({needle:'  第',includeCaption:true}),[]);
assert.deepEqual(index({needle:'世界'}),[]);
const large={pos:102001,content:'海'.repeat(65536),sub:'',caption:''};
assert.equal(index({batch:Array(128).fill(large)}),false);
assert.equal(index({needle:'第1則'}),null); // Never use a truncated index.
assert.equal(index({batch:[large]}),false);
assert.equal(worker()({batch:[{...large,pos:Number.MAX_SAFE_INTEGER+1}]}),false);
console.log('chat pages OK · 100000 rows, Unicode comparisons',2*cases.size);

// The SQL bridge emits comma-separated JSON arrays in cursor order. A
// recalled row has no body. An oversize record has a placeholder and is
// always handed back to SQL, where the final predicates apply.
const packed=worker();
for(let i=0;i<many.length;i+=160) {
  const page=many.slice(i,i+160);
  const wire=page.map(({pos,content,sub,caption})=>JSON.stringify([pos,125,content,sub,caption])).join(',');
  const compact=page.map(({pos,content,sub,caption})=>JSON.stringify([pos,125,content,sub,caption])).join('\x1e');
  const hint=i%320===0?packed({packed:compact,separated:true}):packed({packed:wire});
  assert.equal(hint.pos,page.at(-1).pos);
  assert.equal(hint.ts,125);
  assert.equal(hint.rows,page.length);
  assert.equal(hint.visible,page.length);
}
for(const needle of cases) for(const includeCaption of [true,false])
  assert.deepEqual(packed({needle,includeCaption}),send({needle,includeCaption}));
// A transferred page is a SQL.js-owned byte view. A peek row may
// follow the end of the view in the buffer and must never be indexed.
const utf8=new TextEncoder();
const encodePage=rows=>utf8.encode(rows.map(row=>JSON.stringify(row)).join('\x1e'));
const chunks=worker();
for(let i=0;i<many.length;i+=480) {
  const page=many.slice(i,i+480), buffers=[];
  for(let j=0;j<page.length;j+=160){
    const rows=page.slice(j,j+160).map(({pos,content,sub,caption})=>[pos,125,content,sub,caption]);
    const withPeek=encodePage([...rows,[2,125,'lookahead']]);
    buffers.push(withPeek.subarray(0,withPeek.lastIndexOf(30)));
  }
  const payload=structuredClone({buffers},{transfer:buffers.map(b=>b.buffer)});
  assert.ok(buffers.every(b=>b.byteLength===0));
  assert.equal(chunks(payload).visible,page.length);
}
for(const needle of cases) for(const includeCaption of [true,false])
  assert.deepEqual(chunks({needle,includeCaption}),send({needle,includeCaption}));
assert.deepEqual(chunks({needle:'lookahead'}),[]);
const special=worker();
const ctrl='日記\x1e\x00☂️\n結尾';
assert.equal(special({buffers:[encodePage([[10,10],[9,10,ctrl]]),
  encodePage([[8,9,'📸','ｶﾒﾗ','獨立標題'],[7,8,null]])]}).visible,2);
assert.deepEqual(special({needle:ctrl}),[7,9]);
assert.deepEqual(special({needle:'かめら'}),[7,8]);
assert.deepEqual(special({needle:'獨立標題'}),[7]);
assert.deepEqual(special({needle:'獨立標題',includeCaption:true}),[7,8]);
assert.equal(special({buffers:[encodePage([[6,8,'資料']]),new Uint8Array([0xff])]}),false);
assert.equal(special({needle:'資料'}),null);
assert.equal(special({needle:ctrl}),null);
// Include every point in the normalization shortcut and compare against
// the exact full normalizer over mixed boundaries as well as single rows.
assert.equal(worker()({buffers:[]}),false);
assert.equal(worker()({buffers:Array(5).fill(encodePage([[1,2,'內容']]))}),false);
const basic=worker();
let value='';
for(let i=0;i<=0xffff;i++){
  const ch=String.fromCharCode(i);
  if (/^[\t\n\r\x20-\x40\x5b-\x7e\u3001\u3002\u3041-\u3096\u3400-\u9fff]$/.test(ch)) value+=ch;
}
assert.equal(fold(value),value);
for (let i=0;i<value.length;i+=2048){
  const run=value.slice(i,i+2048);
  assert.equal(basic({buffers:[encodePage([[i+1,15,run]])]}).visible,1);
  assert.deepEqual(basic({needle:fold(run)}),[i+1]);
}
console.log('✓ byte views, multiple pages, cap, lookahead, control marks and invalid UTF-8');
const edge=worker();
const summary=edge({packed:'[4,99],[3,99,"讀書會"],[2,99,null],[1,98]'});
assert.equal(summary.rows,4);
assert.equal(summary.visible,1);
assert.equal(summary.pos,1);
assert.deepEqual(edge({needle:'讀書'}),[2,3]);
assert.deepEqual(edge({needle:'沒有'}),[2]);
for (const packed of ['[1,2,','[2,3,4]','[9007199254740992,1,"字"]','[1,1,null],'.repeat(192)+'[3,2,null]']) {
  const fail=worker();
  assert.equal(fail({packed}),false);
  assert.equal(fail({needle:'字'}),null);
}
const {mark}=runInNewContext(ui+'\nself.WarmthSearch',{self:{}});
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
assert.equal(mark('風<花>風','風',escape),'<mark>風</mark>&lt;花&gt;<mark>風</mark>');
assert.equal(mark('Ｆｏｏ','foo',escape),'<mark>Ｆｏｏ</mark>');
assert.equal(mark('e\u0301','é',escape),'<mark>e\u0301</mark>');
console.log('✓ compact pages, oversized and hidden records, exact Unicode spans',2*cases.size);

// Drawer snippets are opt-in, unescaped plain text. Presentation adds
// ellipses after matching so they cannot create a punctuation hit.
{
  const {excerpt}=runInNewContext(ui+'\nself.WarmthSearch',{self:{}});
  const check=(start,hit,end,q=hit)=>{
    const text=start+hit+end;
    const part=excerpt(text,q);
    assert.ok(part.text.includes(hit),JSON.stringify({q,cut:part.clip}));
    assert.ok(part.text.length<=Math.max(160,hit.length*3+40));
    assert.ok(text.includes(part.text));
    assert.ok(part.text.indexOf(hit)<=24);
    assert.ok(!/^[\uDC00-\uDFFF\u0300-\u036f\u200D]|[\uD800-\uDBFF\u200D]$/.test(part.text));
    return part;
  };
  assert.equal(check('短','文','').clip,0);
  assert.equal(check('a'.repeat(80000),'結尾','').clip,1);
  assert.equal(check('','開頭','訊息'.repeat(300)).clip,2);
  assert.equal(check('風'.repeat(222),'這裡','雨'.repeat(234)).clip,3);
  assert.equal(check('👩‍💻'.repeat(33),'ＡＢＣ','📚'.repeat(200),'abc').clip,3);
  assert.equal(check('ﬀ'.repeat(360),'ＴＥＳＴ','e\u0301'.repeat(360),'test').clip,3);
  assert.equal(check('e\u0301'.repeat(320),'ｶﾞ','後'.repeat(120),'が').clip,3);
  assert.equal(check('한글'.repeat(87),'e\u0301','👩‍💻'.repeat(131),'é').clip,3);
  assert.equal(check('前'.repeat(45),'ﬀ','後'.repeat(128),'f').clip,3);
  const html=check('外'.repeat(200),'<b>底</b>','<img>');
  assert.ok(!mark(html.text,'底',escape).includes('<img>'));
  assert.equal(excerpt('語'.repeat(510),'').text.length,128);
  assert.equal(excerpt('語'.repeat(510),'只在附註').clip,2);
  const old=runInNewContext(ui+'\nself.WarmthSearch',{self:{},Intl:{}});
  const mobile=old.excerpt('😀'.repeat(92)+'!'+ '😀'.repeat(180),'!');
  assert.ok(mobile.text.includes('!') && !mobile.text.includes('�'));
  console.log('✓ Local previews keep Unicode highlights, bounded markup and the original source');
}

// v2 keeps raw text separate from the rowid vector. Literal separator bytes,
// text resembling metadata and empty text must not cross row boundaries.
function compact(entries,ids=entries.map((_,i)=>i+1)) {
  return {keys:[JSON.stringify(ids)],buffers:[Uint8Array.from(entries.flatMap((s,i)=>
    [...(i?[255]:[]),...new TextEncoder().encode(s)]))]};
}
const packed2=worker();
for(let i=0;i<many.length;i+=512) {
  const rows=many.slice(i,i+512);
  const payload=compact(rows.map(({content,caption,sub})=>caption||sub
    ? JSON.stringify([content,sub,caption]) : 'T'+content),rows.map(x=>x.pos));
  assert.equal(packed2(payload).visible,rows.length);
}
for (const needle of cases) for(const includeCaption of [true,false])
  assert.deepEqual(packed2({needle,includeCaption}),send({needle,includeCaption}));
const v2=worker();
const first=v2(compact(['T漢字','D','T','TL','TD','T[9,"冒充"]',JSON.stringify(['A','轉寫','字幕'])]));
assert.equal(first.layout,2);
assert.equal(first.visible,6);
assert.deepEqual(v2({needle:fold('漢字')}),[1]);
assert.deepEqual(v2({needle:'轉寫'}),[7]);
assert.deepEqual(v2({needle:'字幕'}),[]);
assert.deepEqual(v2({needle:'字幕',includeCaption:true}),[7]);
assert.deepEqual(v2({needle:'冒充'}),[6]);
assert.deepEqual(v2({needle:'字  l'}),[]);
const controls='前\x1e後\x00\uFEFF🎒';
const another=v2(compact(['T'+controls,'L','T後','D'],[8,9,10,11]));
assert.equal(another.visible,2);
assert.deepEqual(v2({needle:controls}),[9,8]);
assert.deepEqual(v2({needle:'後'}),[9,8,10]);
for (const bad of [
  compact(['T字'],[2,3]),compact(['T丟失'],[9007199254740992]),
  compact(['["缺欄"]']),compact(['{1}']),compact(['D後綴']),
  compact(['T字','T字'],[1]),compact(Array(193).fill('L')),
  {keys:[],buffers:[new Uint8Array([84])]}, {keys:['[1]'],buffers:[new Uint8Array([84,192,128])]}
]) {
  const index=worker();
  assert.equal(index(compact(['T前頁'])).visible,1);
  assert.equal(index(bad),false);
  assert.equal(index({needle:'前頁'}),null);
}
console.log('✓ Complete v2 pages only, exact control characters, raw labels, hidden and oversized rows');

// Pure text and captioned rows can share a worker. The two spaces after
// each body are different search boundaries, not part of the next row.
{
  const messages=worker(), expected=[];
  let pos=Number.MAX_SAFE_INTEGER;
  function loadPage(list) {
    const keys=list.map(()=>pos--);
    assert.equal(messages(compact(list.map(x=>typeof x==='string'?'T'+x:JSON.stringify(x)),keys)).visible,list.length);
    list.forEach((x,i)=>{
      const [body,sub='',caption='']=typeof x==='string'?[x]:x;
      expected.push({id:keys[i],plain:fold(body+' '+sub),full:fold(body+' '+caption+' '+sub)});
    });
  }
  const data=['','',' ','前','後','很長的句子','\n昨日','。','a','a ','今日','見面','ひらがな','0','\t','x    y'];
  loadPage(Array.from({length:512},(_,i)=>data[i%data.length]));
  loadPage(['今日',['後','轉錄','說明'],'昨日']);
  loadPage(['','前','後','\x1eT今日','結尾','文字\u0000']);
  loadPage(['昨日','Σ','Ｔ','今天','ぎ','ｷﾞ','😺','e\u0301']);
  const unicode=['T字',' \uff21Ｂc','e\u0301','İzmir','ＡΣ','Σ','ΟΔΟΣ','ς˙','ŉ','\u0301','\u0308Ｆ','\u200d','エー','ｷﾞ','ㄅ','가','ﾊﾟ','👨‍👦','行\n二','？','\ufeff','\u0000','\u3000'];
  loadPage(Array.from({length:512},(_,i)=>unicode[i%unicode.length]));
  // Force the mixed-row and oversize fallbacks after a non-ASCII row.
  loadPage(['🔔',['ΣΑ','神','夜晚'], '空白']);
  loadPage(Array(32).fill('備忘🚲'.repeat(521)));
  loadPage(['今日']);
  for (const includeCaption of [true,false]) {
    for (const needle of [...data.slice(2),...unicode.map(fold),...unicode.map(v=>fold(v+' ')),'σ  σ','σ  ο','神','夜晚','空白','🔔','備忘🚲','  ','   ','前 ','前  ','前  後','\x1e','\x1et','轉錄','說明','t','ぎ','😺','é','日  今','\x00','σ']) {
      assert.deepEqual(messages({needle,includeCaption}),
        expected.filter(row=>row[includeCaption?'full':'plain'].includes(needle)).map(row=>row.id),JSON.stringify({needle,includeCaption}));
    }
  }
  console.log('✓ Plain and mixed pages preserve search boundaries, Unicode, captions and 53-bit positions');
}

// The 12 MiB low-memory worker can finish one query across many batches,
// even when the full normalized thread won't fit. A speculative picker has
// no query, and a broad or different term must never see partial results.
{
  const probe={needle:'atlas',includeCaption:true};
  function plainPage(page,hit=false) {
    const ids=Array.from({length:512},(_,i)=>page*512+i+1);
    const width=298;
    const bytes=new Uint8Array(width*ids.length-1).fill(97);
    for (let i=0;i<ids.length;i++) {
      if (i) bytes[width*i-1]=255;
      bytes[width*i]=84;
    }
    if (hit) bytes.set(new TextEncoder().encode('atlas'),1);
    return {keys:[JSON.stringify(ids)],buffers:[bytes],bounded:true};
  }
  const scan=worker(2);
  const background=worker(2);
  const manual=worker(8);
  let firstLimit;
  for (let i=0;i<48;i++) {
    const page=scan({...plainPage(i,i===0||i===46),probe});
    assert.equal(page.visible,512);
    const reduced=manual({...plainPage(i,i===0||i===46),probe,lowMemory:i===0});
    assert.equal(reduced.visible,page.visible);
    assert.equal(reduced.limited,page.limited,'manual limit should match 2 GiB even if later batches omit the setting');
    if (!firstLimit) {
      const passive=background(plainPage(i));
      if (page.limited) {
        firstLimit=i;
        assert.equal(passive.limited,true);
        assert.equal(passive.visible,undefined);
        assert.equal(background(probe),null);
      } else assert.equal(passive.visible,512);
    }
  }
  assert.ok(firstLimit>35 && firstLimit<46);
  const extra=scan({...compact(['D','L',JSON.stringify(['A','注釋','ＡＴＬＡＳ'])],
    [60001,60002,60003]),bounded:true,probe});
  assert.equal(extra.visible,1);
  assert.equal(extra.limited,true);
  assert.deepEqual(scan(probe),[1,46*512+1,60002,60003]);
  assert.equal(scan({needle:'atlas',includeCaption:false}),null);
  assert.equal(scan({needle:'different',includeCaption:true}),null);
  // A damaged page invalidates the whole result, including earlier batches.
  scan({...compact(['Tbroken'],[60004,60005]),bounded:true,probe});
  assert.equal(scan(probe),null);
  const broad=worker(2);
  const common={needle:'a',includeCaption:false,scanOnly:true};
  for(let i=0;i<3;i++) {
    const value=broad({...plainPage(i),probe:common});
    if (i<2) assert.equal(value.limited,true);
    else assert.ok(!value.visible);
  }
  assert.equal(broad(common),null);
  console.log('✓ Fixed-space scans, hidden rows, caption isolation, speculative and invalid batches');
}

// A directory is a negative filter only. Exercise worker output, including
// sparse rowid holes inside a dense import and literal control characters.
{
  const producer=worker();
  const probe={needle:'設計圖',includeCaption:false,scanOnly:true};
  const lo=-122, range={lo,hi:lo+512*9-1};
  const fixtures=[
    ['T散歩 カタカナ','T點一下','D'],
    ['D','D'],
    ['T設計圖',JSON.stringify(['語音','文字稿','ＡＢＣＤ'])],
    ['T長文\u001e\u0000尾端','TÅngström 🧸','T𠮷野家'],
    ['L'],
    ['T'+'x'.repeat(210)+'雲朵'],
    ['T包含 👩🏽‍🔧、ß、İ、ＡＢＣ 和 e\u0301','T踏雪。'],
    ['TＡΣ','Tカ\u3099 𠮷','T全角／半角'],
  ];
  const encode=(lines,page)=>compact(lines,lines.map((_,i)=>lo+512*page+i));
  for (const [page,rows] of fixtures.entries()) {
    const status=producer({...encode(rows,page),probe,range:page===0?range:undefined,bounded:true});
    assert.equal(status.limited,true);
  }
  const {directory,ids}=producer({...probe,takeDirectory:true});
  assert.deepEqual([...ids],[lo+2*512,lo+4*512]);
  assert.deepEqual(Object.keys(directory).sort(),['bits','format','hi','lo']);
  assert.equal(directory.bits.byteLength,4096*9);
  // Model the structured clone of a worker-to-host transfer.
  const copy=structuredClone(directory);
  const rule=needle=>blocks.exclusions(copy,needle);
  for (const term of ['','本','𠮷'.slice(0,1)]) assert.equal(rule(term),null);
  for (const fault of [{format:0},{hi:NaN},{lo:1.5},{bits:new Uint32Array(1)}])
    assert.equal(blocks.exclusions({...copy,...fault},'設計圖'),null);
  for(const broken of [null,{},new Uint8Array(blocks.WORDS),new Uint32Array(1),copy.bits])
    assert.equal(blocks.missesPage(broken,'設計圖'),false);
  assert.equal(copy.format,2);
  const first=new Uint32Array(blocks.WORDS);
  blocks.addText(first,0,'散歩 かたかな 點一下');
  const compatible={format:1,bits:first,lo,hi:lo+511};
  assert.deepEqual([...blocks.exclusions(compatible,'散歩')],[0]);
  assert.deepEqual([...blocks.exclusions(compatible,'設計圖')],[1]);
  assert.equal(blocks.exclusions(compatible,'散歩',true),null);
  assert.equal(blocks.missesSlices(copy.bits.subarray(0,blocks.WORDS),'設計圖'),true);
  assert.equal(blocks.missesPage(first,''),false);
  assert.equal(blocks.missesPage(first,'圖'),false);
  assert.equal(blocks.missesPage(first,'設計圖'),true);
  const missing=rule('無法出現的詞句');
  assert.deepEqual([...missing],[1,1,1,1,0,1,1,1,1]);
  let checks=0;
  for (const [i,rows] of fixtures.entries()) for (const line of rows) {
    if (line==='D'||line==='L') continue;
    const [body,sub='',caption='']=line.startsWith('T')?[line.slice(1)]:JSON.parse(line);
    for (const text of [fold(body+' '+sub),fold(body+' '+caption+' '+sub)]) {
      const preview=new Uint32Array(blocks.WORDS);
      blocks.addText(preview,0,text);
      for (let at=0;at<text.length-1;at++) {
        for (const len of [2,3,70,200]) {
          const term=text.slice(at,at+len);
          assert.equal(rule(term)[i],0,JSON.stringify(term));
          assert.equal(blocks.missesPage(preview,term),false);
          assert.equal(blocks.exclusions(copy,term,true)[4*i],0);
          assert.equal(blocks.missesSlices(copy.bits.subarray(i*blocks.WORDS,(i+1)*blocks.WORDS),term),false);
          checks++;
        }
      }
    }
  }
  // If a caller sends a page that straddles ranges, never save a directory.
  const broken=worker();
  broken({...compact(['T分開','T設計圖'],[lo,lo+512]),bounded:true,probe,range});
  assert.deepEqual(broken({...probe,takeDirectory:true}),[lo+512]);
  console.log('✓ Dense page exclusions never hide matches, including captions and Unicode:',checks);
}

// Hand the actual worker discontiguous rowids, control bytes, expanding
// Unicode, captions, hidden records and one SQL-only outlier. A hit close
// to either edge of each slice must remain in that particular slice.
{
  for (const lo of [-503,Number.MAX_SAFE_INTEGER-1600]) {
    const make=worker();
    const range={lo,hi:lo+1424};
    const probe={needle:'全欄位檢查',includeCaption:true,scanOnly:true};
    const pages=[
      [[0,'T雪人'],[127,'T雪峰'],[128,'T海港'],[255,'T白鳥'],[256,'T山雀'],[383,'T灰鯨'],[384,'T黑雨'],[511,'T赤松']],
      [[0,'T半角１２３'],[126,'D'],[129,'TＡカタカナ'],[255,'T萬象'],[256,'T文字'],[382,'T乙丁'],[511,'T末端']],
      [[127,'T𠮷野\\0家'],[128,JSON.stringify(['白貓','大橋','🌻相片'])],[255,'Tﬃle'],[256,'L'],[384,'Tエ\\u3099\\x1e終點']]
    ];
    for(const [i,rows]of pages.entries()){
      const input=compact(rows.map(([,r])=>r),rows.map(([n])=>lo+512*i+n));
      const out=make({...input,range:i===0?range:undefined,bounded:true,probe});
      assert.ok(out.limited);
    }
    const {directory}=make({...probe,takeDirectory:true});
    assert.equal(directory.bits.byteLength,3*4096);
    const parts=term=>[...blocks.exclusions(directory,term,true)];
    assert.deepEqual(parts(probe.needle),[1,1,1,1,1,1,1,1,1,1,0,1]);
    for(const [i,rows]of pages.entries())for(const [n,record]of rows){
      if(record==='D'||record==='L')continue;
      const [text,sub='',caption='']=record.startsWith('T')?[record.slice(1)]:JSON.parse(record);
      const index=i*4+Math.floor(n/128);
      for(const raw of [text+' '+sub,text+' '+caption+' '+sub]){
        const folded=fold(raw);
        for(let k=0;k+1<folded.length;k++)for(const width of [2,3,16]){
          const term=folded.slice(k,k+width);
          assert.equal(parts(term)[index],0,'false exclusion '+index+' '+JSON.stringify(term));
        }
      }
    }
  }
  console.log('✓ Each 128-row slice protects its own matches at the original memory budget');
}

// Check the complete additional ranges against the UI's real Unicode
// folding. Use one row per block to avoid masking a miss with another row.
{
  let decoded=0;
  class Measured extends TextDecoder {
    decode(...args) {
      decoded++;
      return super.decode(...args);
    }
  }
  const ranges=[[0xc0,0xff],[0x200d],[0x2013,0x2014],[0x2018,0x201f],
    [0x22ef],[0x2600,0x27bf],[0x3001,0x3011],[0x30fb,0x30fc],[0xac00,0xd7a3],
    [0xfe0e,0xfe0f],[0x1f1e6,0x1f1ff],[0x1f300,0x1faff]];
  const symbols=[];
  for(const [lo,hi=lo] of ranges)
    for(let cp=lo;cp<=hi;cp++) symbols.push(String.fromCodePoint(cp));
  const samples=[];
  for(let i=0;i<symbols.length;i+=96) samples.push('Ａ'+symbols.slice(i,i+96).join('文')+'Ｒ');
  const push=worker(4,Measured),range={lo:1,hi:(samples.length+1)*512};
  const probe={needle:'這一段並不存在於測試樣本',includeCaption:true,scanOnly:true};
  assert.ok(push({...compact(['T開始']),bounded:true,probe,range}).limited);
  const count=decoded;
  for(const [i,t]of samples.entries())
    assert.equal(push({...compact(['T'+t],[513+i*512]),bounded:true,probe})?.visible,1);
  const {directory}=push({...probe,takeDirectory:true});
  for(const [i,t]of samples.entries()){
    const ref=new Uint32Array(256);
    blocks.addText(ref,0,fold(t+'  '),255);
    const from=(i+1)*blocks.WORDS;
    for(let j=0;j<256;j++)assert.equal(directory.bits[from+j]&ref[j],ref[j]|0,'missing folded text '+i);
  }
  assert.ok(decoded-count<3,'ordinary misses should not need a string for each page');
  // A malformed continuation is not an absence proof, even at the end.
  for(const bad of [[0xf0,0x9f,0x98],[0xf0,0x9f,0x8d,0x32],[0xc3],[0xc3,0xff],[0xed,0xa0,0x80]]){
    const send=worker();
    assert.ok(send({...compact(['T開始']),bounded:true,probe,range}).limited);
    const page=compact(['T'],[513]);
    page.buffers[0]=Uint8Array.of(84,...bad);
    assert.equal(send({...page,bounded:true,probe}),false);
    assert.equal(send({...probe,takeDirectory:true}),null);
  }
  console.log('✓ Covered',symbols.length,'additional code points with no missing hints');
}

// Force the byte path after the first page with a supplementary scalar,
// a split surrogate at each boundary, and fallback records on either side.
{
  const run=worker(), probe={needle:'無關字詞',includeCaption:false,scanOnly:true};
  const range={lo:1,hi:2048};
  const pages=[
    [[1,'起點']],
    [[513,'一🌊'],[640,'🌻集'],[641,'🏳️‍🌈'],[768,'☀︎雲'],[769,'👩🏽‍🔧值班'],[896,'🇹🇼早安'],[897,'🫧散步'],[1024,'終點🍂']],
    [[1025,'🍀Ａカタカナ'],[1152,'⭐夜'],[1153,'✈️旅程'],[1280,'星星🪽'],[1409,'🇦🇿，🏿零']],
    // Combining sequences, compatibility symbols, embedded NUL, CJK extension.
    [[1537,'👩🏽‍🔧ｅ\u0301'],[1665,'𠮷🌲'],[1793,'🄰🏡'],[1921,'🌠\0月']]
  ];
  for(const [i,rows] of pages.entries()){
    const out=run({...compact(rows.map(([,s])=>'T'+s),rows.map(([id])=>id)),probe,range:i?undefined:range,bounded:true});
    assert.equal(out?.visible,rows.length);
  }
  const {directory,ids}=run({...probe,takeDirectory:true});
  assert.deepEqual([...ids],[]);
  for(const rows of pages)for(const [id,content] of rows){
    const value=fold(content+'  ');
    for(let i=0;i<value.length-1;i++)for(const n of [2,3,8]){
      const key=value.slice(i,i+n);
      const skip=blocks.exclusions(directory,key,true);
      assert.equal(skip[(id-1)>>7],0,'missed '+JSON.stringify(key)+' in '+content);
    }
  }
  console.log('✓ Emoji, flags, variation selectors, joined sequences and fallback text');
}

// A large dense import can reach the memory limit before the user types.
// Only a complete, compatible directory may leave a speculative worker.
// Never use a later batch as if the text from the first batch were present.
{
  const range={lo:1,hi:100000};
  const first=worker();
  const setup=engine=>{
    let status;
    for (let page=0;page<8;page++) {
      const rows=Array.from({length:512},(_,j)=>'T'+(page===0 && !j ? '最早一則' : '甲乙丙丁')+'a'.repeat(142));
      status=engine({...compact(rows,rows.map((_,i)=>1+page*512+i)),bounded:true,
        prepareBlocks:true,range:page===0?range:undefined});
      assert.equal(status.visible,512);
    }
    assert.equal(status.blocksOnly,true);
    assert.equal(status.limited,false);
  };
  setup(first);
  const query={needle:'最早一則',includeCaption:false};
  const next=first({...compact(['T第九頁','L'],[4097,4098]),bounded:true,probe:query});
  assert.equal(next.blocksOnly,true);
  assert.equal(first(query),null);
  const directory=structuredClone(first({finishBlocks:true}));
  assert.deepEqual(Object.keys(directory).sort(),['bits','format','hi','lo']);
  assert.equal(directory.bits.byteLength,4096*Math.ceil(range.hi/512));
  const filtered=blocks.exclusions(directory,query.needle);
  assert.equal(filtered[0],0);
  assert.equal(filtered[5],1);
  assert.equal(filtered[8],0);
  assert.equal(first({finishBlocks:true}),null);
  const failed=worker();
  setup(failed);
  assert.equal(failed({...compact(['Tbad'],[4097,4098]),bounded:true}),false);
  assert.equal(failed({finishBlocks:true}),null);
  assert.equal(failed(query),null);
  console.log('✓ A worker preparing a large picker never returns partial text, rowids or a failed directory');
}

// Deleted, recalled, inactive or unreadable records have no text in the
// stream. Index their neighbours without allocating text for the page.
{
  let reads=0;
  class Count extends TextDecoder {
    decode(...args){ reads++; return super.decode(...args); }
  }
  const start=-5002,range={lo:start,hi:start+512*6-1};
  const run=worker(4,Count), probe={needle:'留存關鍵詞',includeCaption:true,scanOnly:true};
  const send=(batch,page,scan=run)=>scan({...compact(batch,batch.map((_,i)=>start+page*512+i)),bounded:true,probe,
    range:page===0?range:undefined});
  assert.equal(send(['T起點'],0).visible,1);
  reads=0;
  const labels=['教室日曆','晴日咖啡','🌊🌴','サクラ','🇹🇼海灘','カフェ','小狗','再見🪴'];
  const records=Array(512).fill('D'), keep=[1,126,128,254,257,383,385,510];
  keep.forEach((i,n)=>{records[i]='T'+labels[n];});
  const trial=compact(records,records.map((_,i)=>start+512+i));
  const original=trial.buffers[0].slice();
  assert.equal(run({...trial,bounded:true,probe}).visible,8);
  assert.deepEqual(trial.buffers[0],original,'negative filter restores omission markers');
  assert.equal(send(Array(512).fill('D'),2).visible,0);
  assert.equal(send(['TD','D','T','D','TT','D','T全文','D'],3).visible,4);
  assert.equal(reads,0,'skipped rows do not require decoding an entire negative page');
  assert.equal(send(['D','T留存關鍵詞','D','T留存關鍵詞','D'],4).visible,2);
  assert.ok(reads>0,'positive page needs exact text inspection');
  const before=reads;
  assert.equal(send(['D','T內文\x1eT','D','Tカ\u3099','D'],5).visible,2);
  assert.ok(reads>before,'unusual payloads use the normal decoder');
  const {directory,ids}=run({...probe,takeDirectory:true});
  assert.deepEqual([...ids],[start+2048+1,start+2048+3]);
  keep.forEach((i,n)=>{
    const content=fold(labels[n]+'  ');
    for(let k=0;k<content.length-1;k++)for(const len of [2,3,8]){
      const skipped=blocks.exclusions(directory,content.slice(k,k+len),true);
      assert.equal(skipped[4+(i>>7)],0,'missed visible text beside an omitted row');
    }
  });
  for(const bad of [['D無效'],['T文字','D錯誤','D'],['D','D '],['D','D','X']]){
    const broken=worker();
    assert.equal(send(['T一'],0,broken).visible,1);
    assert.equal(send(bad,1,broken),false);
    assert.equal(broken(probe),null);
  }
  console.log('✓ Negative pages with isolated, adjacent and whole blocks of omitted rows');
}


// Sparse metadata must not send hundreds of ordinary neighbours through
// the slower decoder, or hide a caption, subtitle or matching plain row.
{
  const lo=-4100,range={lo,hi:lo+1023};
  const probes=[
    [0,'字串Ａ','特殊讀音','航班照片'],
    [127,'右邊界','あの日','海鷗🌊'],
    [128,'左邊界','轉寫甲','海鷗🌊'],
    [255,'收據','第二張','亮星'],
    [256,'星期六','說明文','旗幟🏳️‍🌈'],
    [383,'カ\u3099','逐字稿','尾巴'],
    [384,'第一張','韓文한글','記號\x1e'],
    [511,'結尾','終點照片','第九張']
  ];
  const rows=Array.from({length:512},(_,i)=>'T第'+i+'則中文內容');
  const ids=rows.map((_,i)=>lo+512+i);
  const metadata=probes.map(([index,...record])=>rows[index]=JSON.stringify(record));
  for (const at of [1,17,126,129,382,510]) rows[at]='D';
  let decoded=0;
  class Counting extends TextDecoder {
    decode(bytes){decoded+=bytes.byteLength;return super.decode(bytes);}
  }
  for (const [needle,includeCaption] of [
    ['不存在的字詞',true],['海鷗🌊',true],['海鷗🌊',false],['あの日',false],
    ['旗幟🏳️‍🌈',true],['韓文한글',false],['が',false],['第100則',true],['字串a',false]
  ]) {
    const scan=worker(4,Counting),probe={needle,includeCaption,scanOnly:true};
    assert.equal(scan({...compact(['T引言'],[lo]),probe,bounded:true,range}).visible,1);
    decoded=0;
    const payload=compact(rows,ids), original=payload.buffers[0].slice();
    assert.equal(scan({...payload,probe,bounded:true}).visible,506);
    if (needle==='不存在的字詞') {
      assert.equal(decoded,new TextEncoder().encode(metadata.join('')).length,'only decode metadata rows');
      assert.deepEqual(payload.buffers[0],original);
    }
    const result=scan({...probe,takeDirectory:true});
    const match=[];
    for (let n=0;n<rows.length;n++) {
      const entry=rows[n];
      if (entry==='D') continue;
      const [content,sub='',caption='']=entry.startsWith('T')?[entry.slice(1)]:JSON.parse(entry);
      const body=fold(content+' '+sub), full=fold(content+' '+caption+' '+sub);
      if ((includeCaption?full:body).includes(needle)) match.push(ids[n]);
      if (needle==='不存在的字詞') for (const text of [body,full]) {
        for(let i=0;i+1<text.length;i++) {
          const skip=blocks.exclusions(result.directory,text.slice(i,i+3),true);
          assert.equal(skip[4+(n>>7)],0,'missing phrase at row '+n);
        }
      }
    }
    assert.deepEqual([...result.ids],match);
  }
  // More than 32 metadata rows take the full decoder. The last item
  // cannot go missing when the sparse optimization decides to back off.
  for (const size of [1,32,33,512]) {
    const scan=worker(4,Counting),probe={needle:'星河的相簿',includeCaption:true,scanOnly:true};
    scan({...compact(['T一'],[lo]),range,probe,bounded:true});
    const dense=ids.map((_,i)=>i<size?JSON.stringify(['今日','',i===size-1?probe.needle:'註解']):'T凡例');
    assert.equal(scan({...compact(dense,ids),probe,bounded:true}).visible,512);
    assert.deepEqual([...scan(probe)],[ids[size-1]]);
  }
  for (const bad of ['[1,2,3]','["x","y"]','["x","y","z"]!','[']) {
    const check=worker(),probe={needle:'壞資料',includeCaption:true,scanOnly:true};
    check({...compact(['T起點'],[lo]),range,probe,bounded:true});
    assert.equal(check({...compact(['T安全',bad,'D'],ids.slice(0,3)),probe,bounded:true}),false);
    assert.equal(check(probe),null);
  }
  console.log('✓ Sparse caption and subtitle fields preserve both search modes without decoding unrelated rows');
}

// The streaming directory can skip decoding a plain, non-matching page.
// Check its negative answers against the reference Unicode normalizer.
{
  let decoded=0;
  class StatsDecoder extends TextDecoder {
    decode(...args){ decoded++; return super.decode(...args); }
  }
  const scan=worker(4,StatsDecoder);
  const probe={needle:'不可能整句出現在此頁的內容',includeCaption:false,scanOnly:true};
  const lo=-9007198;
  const encode=(rows,slot)=>compact(rows,rows.map((_,i)=>lo+slot*blocks.BLOCK+i));
  const units=[[0,29],[31,127],[0x3000,0x3002],[0x3008,0x3011],[0x3041,0x3096],[0x30a1,0x30f6],[0x30fd,0x30fe],[0x3400,0x9fff],[0xff01,0xff5e]];
  const alphabet=units.map(([a,b])=>Array.from({length:b-a+1},(_,i)=>String.fromCharCode(a+i)).join('')).join('');
  const pages=[[''],['',' ','  ',' ＡＢＣ  ','漢字。','A...Z'],['詞','與','字'.repeat(5000)]];
  for(let i=0;i<alphabet.length;i+=4096) {
    const words=alphabet.slice(i,i+4096);
    pages.push(words.match(/[\s\S]{1,13}/g));
  }
  const range={lo,hi:lo+blocks.BLOCK*(pages.length+2)-1};
  scan({...encode(['T起始'],0),bounded:true,range,probe});
  decoded=0;
  for(const [i,texts] of pages.entries()) {
    const reply=scan({...encode(texts.map(t=>'T'+t),i+1),bounded:true,probe});
    assert.equal(reply.limited,true);
    assert.equal(reply.visible,texts.length);
  }
  assert.equal(decoded,0,'negative blocks should not allocate decoded text pages');
  const hit=pages.length+1;
  const complex=['T'+probe.needle,'TＡＺ濁点は\u3099','Tﬃ','T𠮷野家','TＡ\u0301','Tx\u001eT','D',
    JSON.stringify(['本文','語音稿','相片說明'])];
  const reply=scan({...encode(complex,hit),bounded:true,probe});
  assert.equal(reply.visible,complex.length-1);
  assert.ok(decoded>0);
  const {ids,directory}=scan({...probe,takeDirectory:true});
  assert.deepEqual(Array.from(ids),[lo+hit*blocks.BLOCK]);
  for(const [i,texts] of pages.entries()) {
    const reference=new Uint32Array(blocks.WORDS);
    // Each independent mask must include every pair and triple from
    // every folded row, including the last pair in a 128-row slice.
    for(let j=0;j<texts.length;j+=128) {
      const full=new Uint32Array(blocks.WORDS);
      blocks.addText(full,0,texts.slice(j,j+128).map(t=>fold(t)+'  ').join(''));
      for(let k=0;k<full.length;k++) reference[j*2+(k%256)]|=full[k];
    }
    const mask=directory.bits.subarray((i+1)*blocks.WORDS,(i+2)*blocks.WORDS);
    for(let j=0;j<mask.length;j++) assert.equal(reference[j] & ~mask[j],0,'lost an n-gram');
  }
  for(const body of ['Å','á','ＡＺ','𠮷野家','ffi','語音稿','相片說明','x\u001eT','は\u3099']) {
    const term=fold(body);
    if(term.length>1) assert.equal(blocks.exclusions(directory,term)[hit],0);
  }
  for(const includeCaption of [true,false]) {
    const run=worker();
    const texts=['早安','ABC','冰的！','サクラ','あいう','ＡｂＣ','冰的!','さくラ'];
    const ask={...probe,needle:includeCaption?'さくら':'abc',includeCaption};
    run({...encode(['T起始'],0),bounded:true,range,probe:ask});
    run({...encode(texts.map(t=>'T'+t),1),bounded:true,probe:ask});
    const found=run({...ask,takeDirectory:true});
    assert.deepEqual([...found.ids],texts.flatMap((text,i)=>fold(text).includes(ask.needle)?[lo+blocks.BLOCK+i]:[]));
    for(const term of texts)
      assert.equal(blocks.exclusions(found.directory,fold(term))[1],0);
  }
  for(const bytes of [[84,0xe3,0x80],[84,0xe5,65,0x80],[84,0xc1,0x80],[84,255,84,84],[84,255]]) {
    const run=worker();
    run({...encode(['T先讀一頁'],0),bounded:true,range,probe});
    const x=run({buffers:[Uint8Array.from(bytes)],keys:[JSON.stringify([lo+512])],bounded:true,probe});
    assert.equal(x,false);
    assert.equal(run({...probe,takeDirectory:true}),null);
  }
  console.log('✓ Direct UTF-8 exclusions keep all canonical pairs, triples and complex fallback matches');
}
