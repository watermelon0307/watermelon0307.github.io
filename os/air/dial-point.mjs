// The OS accepts only bounded radio controls and the public programme
// position. No programme text, media URL, room, model or account payload.
import {dialBands} from './dial-plan.mjs';
export function dialPoint(input,now=Date.now()){
  const {band,ms,minutes,volume,until}=input||{};
  if(typeof band!=='string'||!Object.hasOwn(dialBands,band)||
     ![0,8,24,48].includes(minutes)||!Number.isInteger(volume)||volume<0||volume>100||
     ms!==null&&(!Number.isSafeInteger(ms)||ms<now-86400000||ms>now+1000)||
     until!==null&&(!minutes||!Number.isSafeInteger(until)||until<=now||until>now+minutes*60000+1)){
    throw Error('收聽位置或定時已失效，請跟上現在再試。');
  }
  return {band,ms,minutes,volume,until};
}
