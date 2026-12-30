// 純色與台詞都在測試內建立。674 px 的捲動拆成三張圖，第一張標題、最後一張輸入框各留一次。
export async function makeScenes(){
  const canvas=(width,height)=>Object.assign(document.createElement('canvas'),{width,height});
  const png=c=>new Promise(ok=>c.toBlob(ok,'image/png'));
  const colors=['#d48237','#639590','#9d849f','#a96662'];
  const W=366,H=620,top=68,bottom=56,max=674;
  const content=canvas(W,H+max-top-bottom),g=content.getContext('2d');
  function chip(g,x,y,w,h,r,fill){
    g.fillStyle=fill;g.beginPath();
    if(g.roundRect)g.roundRect(x,y,w,h,r);else g.rect(x,y,w,h);
    g.fill();
  }
  function label(g,x,y,txt,size=15,color='#353341',bold=false){
    g.fillStyle=color;g.font=(bold?'600 ':'')+size+'px sans-serif';g.fillText(txt,x,y);
  }
  g.fillStyle='#f3f4f8';g.fillRect(0,0,W,content.height);
  const notes=['下週的散步路線選好了嗎？','想去看河邊的落羽松。','那就先在舊書店集合吧。','週六下午兩點見！',
    '要帶哪一本書交換？','我帶一本植物圖鑑。','我找到上次拍的銀杏了。','很適合做成這次的書籤！',
    '我會帶幾支彩色筆。','一起畫張小地圖吧。','我們把路上的聲音也記下來。','好，帶上錄音筆。','有空再去看日落。','別忘了穿暖一點。','週末見。'];
  for(let i=0;i<notes.length;i++){
    const y=12+i*77,b=i%2,w=notes[i].length*15+26,at=b?W-w-13:61;
    if(!b){
      chip(g,12,y,38,38,18,colors[(i/2)%4]);label(g,23,y+25,'林',16,'#fff',true);
    }
    chip(g,at,y,w,43,15,b?'#fbe6ad':'white');
    label(g,at+13,y+27,notes[i]);
    label(g,b?W-51:at+3,y+58,'14:'+String(12+i).padStart(2,'0'),11,'#646e7f');
  }
  const chat=(size,scroll=0)=>{
    const c=canvas(W,size),g=c.getContext('2d');
    g.fillStyle='#fff';g.fillRect(0,0,W,size);
    g.drawImage(content,0,scroll,W,size-top-bottom,0,top,W,size-top-bottom);
    label(g,18,40,'‹',28,'#76634b');label(g,54,39,'週末散步',17,'#2b2c34',true);
    label(g,316,38,'···',20,'#76634b');
    chip(g,0,top-1,W,1,0,'#e7e9ed');
    chip(g,0,size-bottom,W,1,0,'#e7e9ed');
    chip(g,51,size-bottom+9,256,38,19,'#f4f5f7');
    label(g,15,size-19,'＋',19);label(g,69,size-22,'寫下訊息',13,'#777d86');
    chip(g,320,size-44,32,32,16,'#f7d478');label(g,329,size-22,'↑',16);
    return c;
  };
  const shifts=[0,343,674];
  const frames=shifts.map(t=>chat(H,t));
  const shots=await Promise.all(frames.map(png));
  const transpose=async blob=>{
    const c=canvas(H,W),ctx=c.getContext('2d');
    const pic=new Image(),url=URL.createObjectURL(blob);
    try{
      pic.src=url;await pic.decode();ctx.setTransform(0,1,1,0,0,0);
      ctx.drawImage(pic,0,0);return await png(c);
    }finally{URL.revokeObjectURL(url);}
  };
  // 不在不同 y 處重畫圓角（WebKit 抗鋸齒會相差一個色階）。使用來源的實際首尾列。
  const expected=canvas(W,H+max),goal=expected.getContext('2d');
  goal.drawImage(frames[0],0,0,W,top,0,0,W,top);
  goal.drawImage(content,0,top);
  goal.drawImage(frames.at(-1),0,H-bottom,W,bottom,0,H+max-bottom,W,bottom);
  const files=shots.map((blob,i)=>new File([blob],'週末-private-'+[1,2,10][i]+'.png',{type:blob.type}));
  window.stitchScene={expected,files,shifts,H,W,png,canvas,transpose,content,top,bottom};
}
