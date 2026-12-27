import {table} from './room-fittings.mjs';
const coral=0xea7351,teal=0x397e77,ivory=0xfffae6,yellow=0xffb924;

// 旋轉書頁繞著書脊，書籤、逐行文字與頁面留在同一個座標系。
function notebook(base,k){
  const {group,box,ball}=k,book=group(base,0,table+.15,1.676);
  const paint=(root,side,lines)=>{
    box(root,ivory,.666*side,0,0,1.316,.035,1.559,.013);
    for(let j=0;j<lines;j++){
      const w=.809+Math.cos(j*2.76)*.216;
      box(root,j%4===0?0x659996:0xdbbd8e,side*.632,.023,-.52+j*.209,w,.011,.046,.005);
    }
  };
  for(const s of [-1,1]){
    const leaf=group(book);
    leaf.rotation.z=s*.056;
    box(leaf,coral,s*.713,-.05,0,1.431,.106,1.716,.051);
    box(leaf,0xffdc9d,s*.666,.021,0,1.331,.137,1.587,.05);
    const top=group(leaf,0,.102,0);
    paint(top,s,s===-1?6:4);
  }
  box(book,teal,-.507,.18,.578,.14,.018,.811);
  const fold=group(book,0,.134,0);
  paint(fold,1,6);
  const pencil=group(book,.583,.216,-.113);
  const pen=group(pencil);
  pen.rotation.z=-.89;pen.rotation.x=-.446;pen.scale.y=.917;
  const {disk}=k;
  disk(pen,0x45352d,0,.043,0,.035,.091,.004);
  disk(pen,0xfdd99a,0,.124,0,.084,.125,.035);
  disk(pen,yellow,0,.779,0,.086,1.179);
  disk(pen,teal,0,1.344,0,.093,.124);
  disk(pen,0xfa948b,0,1.45,0,.082,.118);
  const art=group(book,.713,.179,.472);
  ball(art,yellow,0,0,0,.148,.009,.148);
  for(let i=0;i<6;i++)ball(art,coral,.211*Math.sin(i*Math.PI/3),.016,.211*Math.cos(i*Math.PI/3),.111,.012,.111);
  return {book,pencil,fold,art};
}
function laptop(root,k){
  const {group,box,paw,gilt}=k;
  const computer=group(root,0,table+.085,1.712);
  const lid=group(computer,0,.043,.697);
  lid.rotation.x=.295;lid.scale.y=.907;
  box(computer,teal,0,.07,0,2.67,.138,1.42,.065);
  box(computer,0x9adbc6,0,.125,0,2.612,.078,1.391,.036);
  for(let i=-4;i<=4;i++){
    for(let j=0;j<3;j++)box(computer,i===4&&j===2?yellow:ivory,i*.256,.191,.078+j*.211,.232,.056,.183,.026);
  }
  box(lid,teal,0,.702,0,2.68,1.49,.15,.074);
  box(lid,0x83baac,0,.711,.049,2.653,1.466,.128,.061);
  paw(lid,gilt,0,.742,.119,1);
  return computer;
}
function phones(head,k){
  const {group,box,face,path,gold}=k;
  const set=group(head);
  path(set,teal,.069,[[-1.273,.01,.105],[-1.231,.64,.096],[-.782,.957,.144],[0,1.069,.133],[.782,.957,.144],[1.231,.64,.096],[1.273,.01,.105]]);
  for(const side of [-1,1]){
    const ear=group(set,side*1.315,-.112,.09);
    ear.rotation.y=side*1.36;
    box(ear,0x213d3c,0,0,0,.812,.837,.294,.145);
    face(ear,teal,0,0,.177,.353,.188);
    face(ear,gold,0,0,.262,.225,.038);
  }
  return set;
}
export function accessories(root,k,head){
  const {group,box,shadow}=k;
  const closed=group(root,0,table+.164,1.662);
  closed.rotation.y=-.132;
  box(closed,0xffe0a7,0,.019,0,1.712,.218,1.434,.058);
  for(const y of [-.11,.149])box(closed,coral,0,y,0,1.785,.065,1.52,.021);
  box(closed,teal,.526,.048,.77,.112,.038,.434);
  box(closed,ivory,0,.197,0,.778,.031,.441,.013);
  shadow(root,0,table+.063,1.65,5.86,3.822,.41);
  const laptopModel=laptop(root,k),headphones=phones(head,k);
  const {book,pencil,fold,art}=notebook(root,k);
  function choose(mode){
    book.visible=['read','draw','write'].includes(mode);
    pencil.visible=mode==='draw'||mode==='write';
    art.visible=mode==='draw';
    laptopModel.visible=mode==='type';
    headphones.visible=mode==='listen';
    closed.visible=!laptopModel.visible&&!book.visible;
  }
  return {choose,book,pencil,fold};
}
