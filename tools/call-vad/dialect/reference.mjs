// Optional reference comparison for the *public reading* fixture.
// SHA-256 joins labels to exact WAV files independently of archive order.
// No labels are sent to a detector, microphone, model or outside the test.
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {join} from "node:path";

export function loadLabels(folder,rows,count){
  if(!process.env.FLEURS_LABELS)return [];
  const all=JSON.parse(readFileSync(process.env.FLEURS_LABELS,"utf8"));
  return Array.from({length:count},(_,i)=>{
    const file=join(folder,"test-"+rows[i%rows.length]+"-"+Math.floor(i/rows.length)+".wav");
    const key=createHash("sha256").update(readFileSync(file)).digest("hex");
    const text=Object.hasOwn(all,key)&&all[key];
    if(typeof text!=="string"||!text.length||text.length>5000)throw Error("No label for "+file);
    return {text,zh:/^(cmn|yue)/.test(rows[i%rows.length])};
  });
}

// This function runs *after* recognition on the isolated loopback page.
export function enableScoring(){
  window.difference=(words,ref)=>{
    if(!ref)return;
    const normalize=text=>{
      const base=String(text).normalize("NFKC").toLowerCase();
      const normalized=ref.zh?YWSTT.toTW(base):base;
      return Array.from(normalized.replace(/[^\p{L}\p{M}\p{N}]/gu,""));
    };
    const label=normalize(ref.text),hyp=normalize(words);
    const previous=Uint32Array.from({length:label.length+1},(_,i)=>i);
    for(let t=1;t<=hyp.length;t++){
      let diagonal=previous[0]++;
      for(let j=1;j<=label.length;j++){
        const old=previous[j];
        previous[j]=Math.min(old+1,previous[j-1]+1,diagonal+Number(hyp[t-1]!==label[j-1]));
        diagonal=old;
      }
    }
    return [previous[label.length],label.length];
  };
}
