// Compose one observation from validated island state and the static field
// guide. No history, actor prompt, private title or other note is included.
import {stamp,phases,tide,watch} from './tide-engine.mjs';
import {t} from './strings.mjs';

export function caption(note){
  const info=watch[note?.id];
  if(!info||info.id!==note.id||!Number.isSafeInteger(note.at)||note.at<0||tide(note.at).phase!==info.phase)throw Error('gone');
  const {day,time}=stamp(note.at);
  return [t('潮汐列島'),t(info.pin.name),t('旅程日')+' '+day,time,t(phases[info.phase])].join(' · ')+'\n'+t(info.text);
}
