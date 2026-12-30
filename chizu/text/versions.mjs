// 文件用行號定位，保留重複行和段落前後的空白。最後一行有沒有換行不算差異。
import {align} from './diff.mjs';

function documentLines(value,trim) {
  const text=String(value??'').replace(/\r\n?/g,'\n');
  const lines=text.split('\n');
  if(lines[lines.length-1]==='')lines.pop();
  const offsets=new Uint32Array(lines.length+1);
  for(let i=0;i<lines.length;i++)offsets[i+1]=offsets[i]+lines[i].length+1;
  return {text,lines,offsets,keys:trim?lines.map(v=>v.trim()):lines};
}

// 大量短行時，以出現次序配對同文的行，再取不交錯的最長子序列。
// 不建長度乘積的矩陣，也不為每一行重跑全文比對。
function ordered(a,b) {
  const index=new Map(),next=new Int32Array(b.length);
  for(let j=b.length-1;j>=0;j--){
    next[j]=index.get(b[j])??-1;
    index.set(b[j],j);
  }
  const prev=new Int32Array(a.length),pair=new Int32Array(a.length),tails=[];
  for(let i=0;i<a.length;i++){
    const j=index.get(a[i])??-1;
    if(j<0)continue;
    index.set(a[i],next[j]);
    let lo=0,hi=tails.length;
    while(lo<hi){
      const k=(lo+hi)>>>1;
      if(pair[tails[k]]<j)lo=k+1;else hi=k;
    }
    pair[i]=j;
    prev[i]=lo?tails[lo-1]:-1;
    tails[lo]=i;
  }
  const link=new Int32Array(a.length).fill(-1);
  for(let i=tails[tails.length-1];i>=0;i=prev[i])link[i]=pair[i];
  return link;
}

function matching(a,b) {
  const link=new Int32Array(a.length).fill(-1);
  let start=0,n=a.length,m=b.length;
  while(start<n&&start<m&&a[start]===b[start]){link[start]=start;start++;}
  while(start<n&&start<m&&a[n-1]===b[m-1])link[--n]=--m;
  if(start===n||start===m)return link;
  const x=a.slice(start,n),y=b.slice(start,m);
  const middle=x.length+y.length<=1200?align(x,y):ordered(x,y);
  for(let i=0;i<middle.length;i++)if(middle[i]!==-1)link[start+i]=start+middle[i];
  return link;
}

function unique(lines) {
  const map=new Map();
  for(let i=0;i<lines.length;i++){
    const s=lines[i];
    if(s.trim())map.set(s,map.has(s)?-1:i);
  }
  return map;
}

export function compareVersions(first,second,{trim=false}={}) {
  const left=documentLines(first,trim),right=documentLines(second,trim);
  const a=left.keys,b=right.keys,link=matching(a,b);
  const inverse=new Int32Array(b.length).fill(-1);
  let same=0;
  for(let i=0;i<link.length;i++)if(link[i]!==-1){inverse[link[i]]=i;same++;}
  const items=[],counts={edit:0,add:0,del:0,move:0};
  if(same===a.length&&same===b.length)return {left,right,items,counts,same,trim};
  const from=new Int32Array(b.length).fill(-1),moved=new Uint8Array(a.length);
  // 只把兩份文件都出現一次的同文行標為移動。多次出現時，無法推斷哪一行被搬走。
  if(same&&same<a.length&&same<b.length){
    const x=unique(a),y=unique(b);
    for(const [s,i] of x){
      if(i<0||link[i]!==-1)continue;
      const j=y.get(s);
      if(j>=0&&j!==i&&inverse[j]===-1){moved[i]=1;from[j]=i;}
    }
  }
  const add=(kind,i,n,j,m)=>{
    counts[kind]++;
    items.push({kind,i,n,j,m});
  };
  let i=0,j=0;
  while(i<a.length||j<b.length){
    if(i<a.length&&link[i]===j){i++;j++;continue;}
    if(moved[i]){i++;continue;}
    if(from[j]>=0){
      const pos=j;
      do{j++;}while(j<b.length&&from[j]>=0&&from[j]===from[j-1]+1);
      add('move',from[pos],j-pos,pos,j-pos);
      continue;
    }
    const old=i,next=j;
    while(i<a.length&&link[i]===-1&&!moved[i])i++;
    while(j<b.length&&inverse[j]===-1&&from[j]<0)j++;
    add(i===old?'add':j===next?'del':'edit',old,i-old,next,j-next);
  }
  return {left,right,items,counts,same,trim};
}

// HTML 的文字欄會將 CRLF 換成 LF。位置採用同一份正規化文字，讓表情符號也能對齊。
export function passage(doc,start,count) {
  if(!count)return null;
  const from=doc.offsets[start],to=doc.offsets[start+count]-1;
  return {text:doc.text.slice(from,to),from,to,line:start+1,last:start+count};
}
export const passages=(d,item)=>[passage(d.left,item.i,item.n),passage(d.right,item.j,item.m)];
export const kindLabel={edit:'修改',add:'新增',del:'移除',move:'移動'};
export const locationOf=p=>p.line===p.last?String(p.line):p.line+'–'+p.last;
export const countsOf=d=>Object.keys(d.counts).filter(k=>d.counts[k]).map(k=>kindLabel[k]+' '+d.counts[k]+' 處').join(' · ');

export function firstChange(a,b) {
  let i=0;
  while(i<a.length&&i<b.length&&a.charCodeAt(i)===b.charCodeAt(i))i++;
  return i;
}
function edge(text,pos) {
  return pos>0&&pos<text.length&&text.charCodeAt(pos)>=0xdc00&&text.charCodeAt(pos)<=0xdfff?pos-1:pos;
}
export function excerpt(text,at,width) {
  if(!Number.isFinite(width)||text.length<=width)return text;
  const begin=edge(text,Math.max(0,Math.min(text.length-width,at-Math.floor(width/3))));
  const end=edge(text,begin+width);
  return (begin?'…':'')+text.slice(begin,end)+(end<text.length?'…':'');
}
export function changeText(d,item,width=240) {
  const [a,b]=passages(d,item);
  const line=p=>'第 '+locationOf(p)+' 行';
  if(item.kind==='move')return '原稿'+line(a)+' → 新稿'+line(b)+'\n'+excerpt(b.text,0,width);
  const at=a&&b?firstChange(a.text,b.text):0;
  const block=(label,p)=>label+line(p)+'\n'+(excerpt(p.text,at,width)||'（空白行）');
  return [a&&block('原稿',a),b&&block('新稿',b)].filter(Boolean).join('\n');
}
export function versionText(d,names,{limit=24,width=320}={}) {
  const chunks=['逐行比較','原稿 · '+names[0]+'\n新稿 · '+names[1]];
  if(d.trim)chunks.push('已略過行首和行尾的空白。');
  if(!d.items.length)chunks.push('兩份內容相同。');
  else{
    chunks.push(countsOf(d));
    for(let k=0;k<Math.min(limit,d.items.length);k++){
      const item=d.items[k];
      chunks.push((k+1)+'. '+kindLabel[item.kind]+'\n'+changeText(d,item,width));
    }
    if(d.items.length>limit)chunks.push('共 '+d.items.length+' 處，列出前 '+limit+' 處。');
  }
  return chunks.join('\n\n');
}
