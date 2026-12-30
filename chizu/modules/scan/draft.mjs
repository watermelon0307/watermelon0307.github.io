import {workspace} from '../../core/workspace.mjs';
import {fits} from './model.mjs';

export function blank(){
  return {title:'',pages:[],current:null,clip:null,cues:[],number:0,videos:0,removed:null,
    task:'ocr',question:'',answer:'',review:{},dirty:false};
}

function revise(prev,patch){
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
}

export const {sessionFor,leave}=workspace('scan',blank,revise);
// 成品與原圖分開暫存。即使在成品頁按下「全選」，也不會勾到未裁切或未遮蔽的圖片。
export const finished=workspace('scan',blank,revise);
