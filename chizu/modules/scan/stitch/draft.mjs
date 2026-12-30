import {workspace} from '../../../core/workspace.mjs';
import {handoff} from '../../../core/handoff.mjs';
import {history,blank} from './layout.mjs';

export const {sessionFor,leave}=workspace('scan',()=>{
  const doc=blank();
  return {...history(doc,doc),name:'',picked:null};
});
const {stage,take}=handoff('scan',['scan']);
export const collect=token=>take(token,'scan');

export function start(pane,files){
  // 只傳入所選影像的像素與尺寸。逐頁的 OCR、註記與來源資訊留在原來的工具。
  const id=stage('scan',files.map(f=>f.blob?{blob:f.blob,width:f.width,height:f.height,time:f.time}:f));
  if(id)pane.go('#/scan?tool=stitch&from='+id);
}
