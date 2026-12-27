// 專注與休息沿用同一份時鐘。只有動作名稱進入立體場景，不傳入個人的待辦名稱或筆記。
export const studyKey='study3d';
export const studyInfo={name:'芝芝的書房',note:'3D 起司貓・翻書聲、鳥鳴',ink:'#573826',mix:{birds:.19,page:.16,wind:.12}};
export function action(kind,act){
  if(kind==='break')return 'rest';
  if(kind==='over')return 'done';
  if(kind!=='focus')return 'ready';
  if(act==='read')return 'read';
  if(act==='code'||act==='work')return 'type';
  if(act==='music')return 'listen';
  if(act==='draw')return 'draw';
  return 'write';
}
const captions={rest:'芝芝在休息',done:'芝芝收好東西了',ready:'芝芝在書桌前等你',read:'芝芝在翻書',type:'芝芝在打字',listen:'芝芝在聽音樂',draw:'芝芝在畫畫',write:'芝芝在寫筆記'};
export function describe(r){
  return r&&r.kind!=='over'&&!r.from?'芝芝也跟著暫停了':captions[action(r?.kind,r?.act)];
}
