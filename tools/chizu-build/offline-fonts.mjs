// 單檔工坊和離線清單沿用芝芝的字型分片，依實際文字挑選。
import {readFileSync} from 'node:fs';

const resource=(path,encoding)=>readFileSync(new URL('../../chizu/'+path,import.meta.url),encoding);
export function tcFaces(text){
  const wanted=new Set();
  for(const t of text){
    const cp=t.codePointAt(0);
    if((cp>=0x3000 && cp<=0x9fff)||(cp>=0xf900 && cp<=0xfaff)||(cp>=0xff00 && cp<=0xffef))wanted.add(cp);
  }
  if(!wanted.size)return [];
  const css=resource('fonts/noto.css','utf8').replaceAll('\r\n','\n'),faces=[];
  for(const line of css.split('\n')){
    if(!line.startsWith('@font-face'))continue;
    const name=line.match(/url\((noto\/[\w-]+\.woff2)\)/)?.[1];
    const ranges=line.match(/unicode-range:([^;}]+)/)?.[1];
    if(!name||!ranges)throw Error('請檢查繁中字型分片格式。');
    const used=ranges.split(',').some(range=>{
      const [a,b=a]=range.trim().slice(2).split('-').map(n=>parseInt(n,16));
      for(let cp=a;cp<=b;cp++)if(wanted.has(cp))return true;
      return false;
    });
    if(used)faces.push({line,name});
  }
  return faces;
}

export function offlineTC(text){
  if(!/[\u3000-\u9fff\uf900-\ufaff\uff00-\uffef]/u.test(text))return '';
  const faces=tcFaces(text).map(({line,name})=>line.replace(name,'data:font/woff2;base64,'+resource('fonts/'+name,'base64')));
  if(!faces.length)throw Error('找不到繁中字型。');
  const license=resource('vendor/licenses/noto-sans-tc-OFL.txt','utf8').replaceAll('\r\n','\n');
  return ['/* Noto Sans TC',license,'*/',...faces].join('\n')+'\n';
}
