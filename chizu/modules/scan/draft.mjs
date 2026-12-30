import {workspace} from '../../core/workspace.mjs';
import {fits} from './model.mjs';

export function blank(){
  return {title:'',pages:[],current:null,clip:null,cues:[],number:0,videos:0,removed:null,
    task:'ocr',question:'',answer:'',review:{},dirty:false};
}

export const {sessionFor,leave}=workspace('scan',blank,(prev,patch)=>{
  if(patch.pages)fits(patch.pages);
  const next={...prev,...patch};
  // 編輯、取消勾選或清除敏感畫面之後，不再帶出先前清單中的內容。
  if('pages' in patch||'answer' in patch){
    const {pages,answer}=prev.review;
    next.review={
      ...(!patch.pages&&pages&&{pages}),
      ...(!('answer' in patch)&&answer&&{answer})
    };
  }
  return next;
});
