// 模擬 WebKit 在單字段落已回報尾端選區、實際卻把新字放到第一個字前面的輸入。
// 編輯器本身、選區、輸入事件與內容回讀都在瀏覽器執行。
import {withBrowser} from './browser.mjs';
import assert from 'node:assert/strict';

await withBrowser(async({open})=>{
  const p=await open({size:'desktop',path:'/chizu/index.html#/notes'});
  const cases=await p.evaluate(async()=>{
    const {Surface}=await import('/chizu/editor/surface.mjs');
    const root=document.createElement('div'), row=document.createElement('p');
    root.contentEditable='true';
    row.dataset.tid='sample';
    root.append(row);
    document.body.append(root);
    let value='';
    const s=new Surface(root,{
      content(){return value;},
      typed(id,v){value=v;}
    });
    try{
      function enter(start,addition,input,at,after,{composing=false,range=at,type='insertText'}={}){
        row.textContent=value=start;
        const node=row.firstChild;
        root.focus();
        const sel=getSelection();
        sel.collapse(node,at);
        const opts={inputType:type,data:addition,bubbles:true,isComposing:composing};
        const before=new InputEvent('beforeinput',{...opts,cancelable:true});
        Object.defineProperty(before,'getTargetRanges',{value:()=>[{
          startContainer:node,startOffset:range,endContainer:node,endOffset:range
        }]});
        if(composing)root.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
        if(!root.dispatchEvent(before))throw Error('不可攔截原生編輯');
        node.data=input;
        sel.collapse(node,after);
        root.dispatchEvent(new InputEvent('input',opts));
        if(composing) root.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:addition}));
        return [value,sel.focusOffset];
      }
      return [
        enter('把','首','首把',1,1),
        enter('𠮷','野','野𠮷',2,1),
        enter('開','始','開始',1,2),
        enter('記','筆','筆記',0,1),
        enter('當','適','適當',1,1,{range:0}),
        enter('當','適','適當',1,1,{composing:true}),
        enter('當','適','適當',1,1,{type:'insertReplacementText'})
      ];
    }finally{s.destroy();root.remove();}
  });
  assert.deepEqual(cases,[['把首',2],['𠮷野',3],['開始',2],['筆記',1],['適當',1],['適當',1],['適當',1]]);
  assert.deepEqual(p.errors,[]);
  console.log('✓ 修正錯位的單字尾端輸入，保留句首插字、組字、取代文字和特殊字元');
});
