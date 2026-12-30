// Exercise the same formatter used by Main. Use a tiny element factory so the
// test can count work, compare every mark and check reference identity.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

function load(file) {
  let made=0;
  const window={React:{createElement:(tag,props,...children)=>{
    ++made;
    return {tag,props,children};
  }}};
  runInNewContext(readFileSync(file,'utf8'), {window,document:{documentElement:{}}});
  return {api:window.YWProse,created:()=>made};
}
const path=new URL('../../os/chat-prose.js',import.meta.url);
const current=load(path);
const reference=load(path);
const {api}=current, render=api.stream(), other=api.stream();
const show=text=>reference.api.view(text,'long','p',1);
let comparisons=0;
function same(text,showStream=render) {
  const expected=show(text), actual=showStream(text,'long','p',1);
  assert.equal(JSON.stringify(actual),JSON.stringify(expected));
  comparisons++;
  return actual;
}
const cases=[
  '  \n  # 陣雨\n\n「今天要往哪走？」\n\n*她攤開**舊地圖**，垂下目光。*\n  （門開了。）',
  '【地圖】\n\n空白\n　\n\n \n*註記*\n- 線索一\n（2）線索二\n---\n※※※\n **出口**：\n',
  'A short line\n  \nNext paragraph\n  \nInline *action* and **bold**.\n“Hi!”\n**未完成',
  '春\n風\n起\n'+'x'.repeat(76)+'\n「嵐の夜、『約束』」\r\n＊足音＊＊強調＊＊＊\n새로운 대화 🇯🇵',
  'English text with line breaks\nTwenty character key\nMore words are required here to cross the threshold.\n漢字',
  '3*4=12\n\n# 章節\nA\n   \n\n「半句…\n    \n小小的\n \n',
  '🌤️ 計畫\n１．二\n1) **完成**\n\t\n\t\n＊\n\r\n【雨】\n— — —',
  '「'.repeat(20)+'『她說：\n「一段對白\n繼續……」\n——'
];
for(const seed of cases){
  for(let i=0;i<=seed.length;i++){
    same(seed.slice(0,i));
    if(i%9===0)same('其他角色\n'+seed.slice(-i),other);
  }
  for(let i=seed.length;i>=0;i-=3)same(seed.slice(0,i));
  same(seed+' revised');
  same('更正\n'+seed);
}
let state=37;
function random(n){ state=state*48271%2147483647;return state%n; }
const glyphs=['\n',' a','\n\n','\n　\t','*','**',' 「','」','（','）','〝','〞','9','1)','∴','■','a','b','+','—','---',' 🦋','한','字'];
let s='';
for(let i=0;i<640;i++){
  if(i%41===0)s=s.slice(0,random(s.length+1));
  if(i%37===0)s='\n\n'+s;
  s+=glyphs[random(glyphs.length)];
  same(s);
}
const a=same('第 1 段\n**第二段**\n小');
const b=same('第 1 段\n**第二段**\n小小');
assert.equal(a.children[0][0],b.children[0][0]);
assert.notEqual(a.children[0][2],b.children[0][2]);
const c=same('第 1 段\n**第二段**\n   ');
assert.notEqual(b.children[0][1],c.children[0][1]);
assert.equal(JSON.stringify(b),JSON.stringify(show('第 1 段\n**第二段**\n小小')));
// The line before a blank suffix can change its invisible, selectable spaces.
same('第 1 段\n**第二段**\n ');
same('第 1 段\n**第二段**\n x');
const quoted='「'.repeat(21000)+'『前言』'+'」'.repeat(8);
const plain=api.parse(quoted,false);
assert.equal(plain.blocks[0].kids[0][1],'「'.repeat(20992));
// Long pasted tables and CRLF heading fragments must preserve every byte.
const spaces=' \t　'.repeat(5000);
for (const text of ['甲'+spaces+'乙','**甲**'+spaces+'乙','#'+spaces+'甲\r',
                    '甲'+'（('.repeat(24000)+'乙','(a)（b）(cd)（ef）\u00a0 ']) {
  const block=api.parse(text,false).blocks[0];
  assert.equal(block.t,'p');
  const flat=k=>k.map(x=>x.length===2?x[1]:x[1]+flat(x[2])+x[3]).join('');
  assert.equal(block.pre+flat(block.kids)+block.post,text);
  same(text);
}
assert.equal(api.parse('**甲**'+spaces+'：'+spaces,false).blocks[0].t,'h');
assert.equal(api.parse('# '+spaces+'甲',false).blocks[0].t,'h');
const line='「星期五，去河邊吧。」 *我想了想，補上一句：* **記得帶傘**。\n';
const intro=line.repeat(96);
const follow=api.stream();
const before=current.created(), full=reference.created();
for(let i=1;i<=80;i++)same(intro+'下'.repeat(i),follow);
const cached=current.created()-before, rebuilt=reference.created()-full;
assert.ok(cached<rebuilt/10);
console.log({comparisons,rebuilt,cached});
