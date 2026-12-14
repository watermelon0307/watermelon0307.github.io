// 三鎮沿用原來的格子座標。原野補上鎮與鎮之間的河谷、橋及步道。
(() => {
  'use strict';
  const A=window.NeonAtlasArt, {tile,mid}=A;
  const origins=[[57,0],[0,40],[114,40]];
  const width=168, height=79;
  const field=[
    {name:'風谷郵局',x:84,y:61},
    {name:'水車果林',x:69,y:52,item:'糖心蘋果',id:'apple',skill:'garden',verb:'摘下熟蘋果'},
    {name:'雲瀑花谷',x:91,y:46,item:'鈴蘭壓花',id:'bloom',skill:'craft',verb:'收集落花做壓花'},
    {name:'白沙潮池',x:103,y:62,item:'彩紋海玻璃',id:'glass',skill:'photo',verb:'尋找海玻璃'},
    {name:'風鈴營地',x:72,y:69},
    {name:'新霓市南站',x:84,y:73}
  ];
  const inns=[
    {name:'櫻庭旅籠',price:160,roof:'#964357',wall:'#f3d3b0'},
    {name:'向陽木屋',price:100,roof:'#b65335',wall:'#efb960'},
    {name:'潮聲旅店',price:140,roof:'#17698b',wall:'#fff1cc'}
  ];
  function zone(x,y){
    return origins.findIndex(([a,b])=>x>=a&&y>=b&&x<a+A.cols&&y<b+A.rows);
  }
  function globalPoint(p,i){
    const [a,b]=origins[i];
    return {...p,x:p.x+a,y:p.y+b};
  }
  function scenery(points,season){
    const w=width*tile,h=height*tile;
    const {cv,g,rnd,box,line,oval,sea,pine,tree,landmark}=A.layer(w,h,391);
    const grid=new Uint8Array(width*height),road=new Uint8Array(grid.length);
    const free=(x,y)=>x>=0&&y>=0&&x<width&&y<height&&!!grid[y*width+x];
    const snow=season===3,autumn=season===2;
    const grass=snow?'#cae6eb':autumn?'#dbb761':'#87c964';
    const dark='#2b3653';
    sea(true);
    // 水道通往南面海灣。河上兩條橫向步道與北面的山路相接。
    const river=y=>77+Math.round(2*Math.sin(y*.3));
    for(let y=36;y<height-1;y++)for(let x=54;x<114;x++){
      const v=1.6*Math.sin(.44*x)+Math.sin(.28*y);
      const shore=Math.min(x-54,113-x,y-36-v,76-y+v,Math.abs(x-river(y))-2,
        32-Math.hypot(x-84,(y-57)*1.3)+v);
      if(shore<0)continue;
      const a=x*tile,b=y*tile;
      grid[y*width+x]=1;
      box(a,b,16,16,shore<1.25?'#ffe2a3':shore<2?'#b7d678':grass);
      for(let k=0;k<10;k++){
        const u=a+rnd()*14,j=b+rnd()*14;
        box(u,j,2,1,k%2?'#296b5438':'#fffca85e');
        if(k===2&&rnd()<.16){
          box(u,j,1,4,'#418345');box(u-1,j,3,2,rnd()<.5?'#ffffdb':'#f98688');
        }
      }
    }
    for(let i=0;i<3;i++){
      const ground=A.town(i,points[i],season),[a,b]=origins[i];
      g.drawImage(ground.cv,a*tile,b*tile);
      for(let y=0;y<A.rows;y++)for(let x=0;x<A.cols;x++)
        grid[(b+y)*width+x+a]=+ground.free(x,y);
      ground.cv.width=ground.cv.height=1;
    }
    function track(x,y){
      const n=y*width+x;
      const a=x*tile,b=y*tile;
      if(road[n])return;
      road[n]=1;
      grid[n]=1;
      box(a,b,tile,tile,snow?'#f1f5eb':'#ecc589');
      for(let i=0;i<7;i++)box(a+13*rnd(),b+14*rnd(),3,1,i%2?'#c8905d77':'#ffebbc');
    }
    function vertical(x,y1,y2){
      for(let y=y1;y<=y2;y++)for(let dx=-1;dx<=1;dx++)track(x+dx,y);
    }
    function across(y,x1,x2){
      for(let x=x1;x<=x2;x++)for(let dy=-1;dy<=1;dy++)track(x,y+dy);
    }
    vertical(65,27,52);
    across(52,48,119);across(67,48,119);
    vertical(84,52,73);vertical(91,46,52);vertical(103,52,67);
    vertical(69,52,67);vertical(72,66,69);
    // 橋面與護欄。每段跨過水域的格子也加入尋路網格。
    function bridge(x,y,len,upright=false){
      g.save();g.translate(x*tile,mid(y));
      if(upright)g.rotate(Math.PI/2);
      const span=len*tile;
      box(0,-24,span,50,'#633c46');
      for(let a=0;a<span;a+=8){
        box(a,-23,7,47,a%3?'#ae6648':'#c57550');
        box(a,-22,2,44,'#e6a462');
        box(a+3,Math.floor(rnd()*20)-15,1,14,'#92583a');
      }
      for(const b of [-25,19]){
        box(0,b,span,6,dark);box(0,b,span,3,'#fcad5f');
        for(let a=1;a<span;a+=24){
          box(a,b-4,6,12,'#6e4a41');box(a-1,b-6,8,4,'#ffef9d');box(a,b-4,5,2,'#e9964d');
        }
      }
      g.restore();
    }
    for(const y of [52,67]){bridge(49,y,8);bridge(73,y,9);bridge(111,y,8);}
    bridge(65.5,32,9,true);
    const paintGrass=(x,y)=>{
      const a=mid(x),b=mid(y);
      if(snow||rnd()<.3)pine(a,b,10+Math.floor(rnd()*6),snow);
      else tree(a,b,9+Math.floor(rnd()*6),autumn||y<46);
    };
    for(let y=39;y<76;y++)for(let x=55;x<113;x++){
      if(!free(x,y)||road[y*width+x]||road[(y+1)*width+x]||road[(y-1)*width+x]||
        field.some(p=>Math.abs(x-p.x)<5&&Math.abs(y-p.y)<6))continue;
      if(rnd()<.13){
        paintGrass(x,y);grid[y*width+x]=0;
      }else if(rnd()<.16){
        const a=mid(x),b=mid(y);
        for(let i=0;i<5;i++){
          const u=a-8+15*rnd(),v=b-6+10*rnd();
          box(u,v,1,5,'#317053');box(u-2,v,5,3,['#ffdb54','#f48688','#fff9e8'][i%3]);
          box(u,v+1,1,1,'#de7438');
        }
      }
    }
    function cottage(x,y,station){
      const wall=station?'#edce9c':'#f6b668',roof=station?'#29527a':'#a83a41';
      oval(x,y,65,8,'#234c5b58');
      box(x-54,y-54,108,55,dark);box(x-52,y-52,104,49,wall);
      for(let j=0;j<9;j++)box(x-52,y-51+j*5,104,1,'#9f5d4755');
      for(const j of [-46,-18,15,43])box(x+j,y-52,4,49,'#75404a');
      for(const j of [-41,20]){
        box(x+j,y-35,21,26,dark);box(x+j+2,y-32,17,21,'#abebef');
        box(x+j+3,y-32,2,21,'#ecffff');box(x+j+10,y-32,2,21,dark);
        box(x+j+2,y-24,17,2,dark);box(x+j-1,y-9,23,4,'#af6349');
      }
      box(x-11,y-37,22,36,dark);box(x-9,y-35,18,34,'#684451');box(x-6,y-31,12,14,'#ffe4a4');
      box(x+4,y-13,3,4,'#ffbd49');box(x-14,y-3,28,6,'#b57450');box(x-14,y-3,28,2,'#ffe5ae');
      box(x+33,y-88,13,28,dark);box(x+35,y-86,9,26,'#d8654b');
      for(let j=0;j<6;j++){
        const r=62-j*4;
        box(x-r,y-51-j*5,r*2,7,dark);box(x-r+1,y-51-j*5,r*2-2,5,roof);
        for(let u=0;u<r*2;u+=8)box(x-r+u,y-50-j*5,3,4,'#24133144');
        box(x-r,y-51-j*5,r*2,1,snow?'#ffffff':'#ffbc7a');
      }
      if(station){oval(x,y-55,13,13,dark);oval(x,y-55,10,10,'#fff6ce');line(x,y-55,x,y-63,dark,2);line(x,y-55,x+6,y-55,dark,2);}
      else{
        box(x-16,y-65,32,20,dark);box(x-14,y-63,28,16,'#fff5d3');
        for(const d of [-1,1])line(x,y-54,x+d*14,y-63,'#e15e48',2);
        box(x+65,y-16,4,17,dark);box(x+56,y-29,21,18,dark);
        box(x+58,y-27,17,14,'#ef4e46');box(x+60,y-24,12,3,'#5b2f41');
        box(x+61,y-17,11,2,'#ffeda4');
      }
    }
    function waterfall(x,y){
      for(let j=0;j<4;j++)for(let i=0;i<5;i++){
        const a=x-61+i*25,b=y-80+j*15;
        box(a,b,24,18,'#405371');box(a,b,21,13,'#7b91a3');box(a,b,17,4,'#a6be9b');
        if(!j){box(a,b-2,25,6,'#477052');box(a,b-4,25,4,'#8fc94e');}
      }
      oval(x,y-8,63,12,'#258ba5');oval(x,y-8,54,10,'#51dae2');
      for(let i=-22;i<22;i+=4){
        box(x+i,y-81,4,73,['#8fe9e9','#cffbf3','#5ed0e3'][Math.floor(rnd()*3)]);
        box(x+i,y-75+Math.floor(36*rnd()),2,11,'#fff');oval(x+i,y-10,9,5,'#edfffa');
      }
      for(const d of [-1,1])for(let k=0;k<32;k++){
        const a=x+d*(39+Math.floor(27*rnd())),b=y-6-Math.floor(15*rnd());
        box(a,b,1,6,'#2b885a');box(a-2,b-2,5,4,rnd()<.5?'#ffe4ff':'#d393ff');
      }
    }
    for(const [j,p] of field.entries()){
      const x=mid(p.x),y=mid(p.y)-16;
      for(let d=1;d<=4;d++)for(let u=-3;u<=3;u++)grid[(p.y-d)*width+p.x+u]=0;
      if(j===0||j===5)cottage(x,y,j===5);
      if(j===1){
        g.save();g.translate(x,y);g.scale(2,2);landmark('mill',0,0);g.restore();
        for(const d of [-1,1]){
          tree(x+d*49,y,17);for(let k=0;k<9;k++)oval(x+d*49+rnd()*24-12,y-30+rnd()*15,2,2,'#ff5448');
        }
      }
      if(j===2)waterfall(x,y);
      if(j===3){
        oval(x,y-11,59,19,'#ffe3a1');oval(x,y-13,50,16,'#60d7d9');oval(x,y-15,43,12,'#288fb9');
        for(let k=0;k<30;k++)box(x-36+rnd()*70,y-21+rnd()*13,5,1,'#a7faff');
        for(const d of [-1,1]){oval(x+d*46,y-5,12,8,'#655066');oval(x+d*46,y-8,11,6,'#9a8f94');}
        for(let k=0;k<8;k++)box(x-23+6*k,y-2+rnd()*4,4,3,k%2?'#e393a5':'#a2fffc');
      }
      if(j===4){
        for(let i=0;i<41;i++){
          box(x-55+i,y-i,100-i*2,1,'#be5b41');
          box(x-54+i,y-i,52-i,1,'#ffbb45');
          box(x-18+i*.5,y-i,i<32?32-i:0,1,'#423753');
        }
        pine(x+48,y,15,snow);pine(x-54,y-7,17,snow);
        line(x-62,y-47,x+64,y-47,dark,2);
        for(let k=0;k<9;k++)oval(x-59+15*k,y-43,3,4,k%2?'#fff5a3':'#ffac63');
      }
    }
    return {cv,free};
  }

  // 旅店在各鎮商店樓上。家具前方留出玩家站位，桌面和床鋪本身不可穿越。
  const furnishings=[
    {name:'床鋪',x:4,y:11},{name:'早餐桌',x:13,y:8},
    {name:'盥洗台',x:21,y:9},{name:'旅人手帳',x:8,y:7},{name:'回到街上',x:13,y:14}
  ];
  function room(i,night){
    const w=416,h=256;
    const {g,cv,box,line,oval,tree,pine,rnd}=A.layer(w,h,157+i);
    const dark='#372541',timber=['#743f48','#895139','#476681'][i];
    const trim=['#d68369','#c98546','#82aab0'][i],linen=['#e5758c','#6aa36d','#43aac3'][i];
    const lite=['#ffc8be','#f5de95','#bbf4e6'][i];
    function panel(x,y,w,h,color,edge=dark){
      box(x,y,w,h,edge);box(x+2,y+2,w-4,h-4,color);box(x+2,y+2,w-4,1,'#fff7cb99');
    }
    function pot(x,y){
      oval(x,y+1,13,3,'#37213555');
      panel(x-9,y-15,18,16,'#d07358');panel(x-11,y-18,22,6,'#de8851');
      for(let n=-2;n<=2;n++){
        const v=y-34+Math.abs(n)*5;
        line(x,y-18,x+n*6,v,'#235749',2);
        oval(x+n*6,v,6,5,'#347658');oval(x+n*6,v-2,5,3,'#84bc65');
        if(n%2)oval(x+n*6,v-4,3,3,lite);
      }
    }
    box(0,0,w,h,dark);
    for(let y=80;y<h-4;y+=10){
      box(0,y,w,9,y%20?trim:timber);box(0,y+1,w,7,'#facc8341');
      for(let x=(y%30)*3;x<w;x+=68)box(x,y,1,10,'#462b41');
      for(let x=0;x<20;x++)box(rnd()*390,y+rnd()*8,15,1,'#5026352b');
    }
    if(i===0){
      for(let y=94;y<245;y+=48)for(let x=10;x<409;x+=80)
        panel(x,y,79,48,'#c5ae72','#766647');
    }
    panel(0,0,w,92,inns[i].wall);
    for(let x=6;x<w;x+=10)box(x,7,2,79,'#fffaed38');
    for(const x of [0,75,153,255,334,406])panel(x,0,10,89,timber);
    panel(0,0,w,11,timber);panel(0,79,w,13,timber);
    for(const x of [91,267]){
      panel(x-5,18,69,55,timber);
      g.save();g.beginPath();g.rect(x,22,59,46);g.clip();
      box(x,22,59,46,night?'#1b2658':'#76d4e9');
      oval(x+38,33,6,6,night?'#fffce7':'#ffe38a');
      for(let k=0;k<8;k++)box(x+Math.floor(rnd()*56),24+rnd()*19,2,1,'#fff');
      box(x,45,59,24,i===2?'#1d91bb':'#9cce60');
      if(i===2){
        for(let k=0;k<14;k++)box(x+rnd()*56,45+rnd()*23,8,1,'#8eebff');
        line(x+28,41,x+28,56,dark,2);box(x+20,54,18,4,timber);
        for(let k=0;k<10;k++)box(x+29,52-k,10-k,1,'#fff1da');
      }else{
        tree(x+7,61,12,i===0);pine(x+46,63,9);tree(x+57,65,9,i===0);
      }
      if(night)box(x,42,59,28,'#1a215a88');
      g.restore();
      box(x+28,21,3,49,timber);box(x,43,59,3,timber);
      for(let k=0;k<12;k++){
        const inset=k<6?k:11-k;
        box(x-5+k,17,1,50-inset, k%3?linen:lite);
        box(x+51+k,17,1,50-inset,k%3?linen:lite);
      }
      panel(x-9,15,76,6,trim);panel(x-9,68,76,7,timber);
    }
    // 書架、掛鐘、壁畫
    panel(14,25,57,79,timber);
    for(let row=0;row<3;row++){
      const y=31+row*22;box(18,y,49,18,dark);
      for(let j=0;j<8;j++){
        const k=Math.floor(rnd()*6);
        box(20+j*6,y+k+2,5,16-k,[linen,'#dcb566',lite,'#bb6053','#7db8be'][j%5]);
        box(20+j*6,y+13,5,1,'#fffda1');
      }
    }
    oval(207,39,20,20,dark);oval(207,39,17,17,trim);oval(207,39,14,14,'#ffe8bb');
    line(207,39,207,28,dark,2);line(207,39,216,41,dark,2);
    panel(349,21,45,43,timber);box(353,25,37,35,'#99d3d3');oval(377,35,6,6,'#ffce6d');
    for(let n=0;n<33;n++)box(354+n,59-Math.round(14*Math.sin(n/10)),2,Math.round(14*Math.sin(n/10)),'#478876');
    // 地毯與桌椅
    panel(130,139,160,72,linen);panel(136,145,148,60,linen,lite);
    for(let x=141;x<282;x+=10)for(const y of [151,198]){box(x,y,5,2,lite);box(x+2,y-2,1,5,lite);}
    for(let k=0;k<3;k++){oval(210,175,34-k*6,16-k*3,k%2?linen:lite);}
    for(const x of [166,239]){panel(x,95,20,25,timber);panel(x+2,100,16,12,linen);}
    panel(183,92,59,32,timber);panel(181,88,63,29,trim);
    for(const x of [198,224]){oval(x,102,10,7,dark);oval(x,101,9,6,'#fff9ea');oval(x,101,6,4,'#d57441');}
    panel(205,92,10,10,lite);
    // 棉被與床頭燈
    panel(23,111,79,65,timber);panel(25,115,75,54,'#fff0c7');
    for(const x of [31,63])panel(x,117,29,14,'#fffcf1','#d9b391');
    panel(24,131,77,39,linen);
    for(let x=29;x<97;x+=8)box(x,134,2,32,lite);
    box(26,133,73,6,'#fff2de');box(27,160,73,3,'#63536562');
    panel(106,118,23,26,timber);box(115,104,4,15,dark);panel(106,98,22,13,'#ffe595');
    // 手帳、盥洗台、門口
    panel(112,80,47,26,timber);panel(119,81,31,15,'#fff3d3');box(134,82,2,12,linen);
    for(let j=0;j<3;j++)box(123,85+3*j,9,1,timber);
    panel(311,102,68,43,timber);panel(309,100,72,28,'#edeacf');
    oval(344,113,19,9,dark);oval(344,113,17,7,'#83cddd');box(341,98,5,12,'#648299');
    panel(370,91,9,16,linen);panel(321,130,46,13,trim);
    pot(389,154);pot(37,216);pot(292,109);pot(377,222);
    panel(311,182,48,29,timber);panel(311,181,48,14,trim);panel(330,188,9,10,'#ffca5b');
    for(const x of [0,406])panel(x,0,10,h,timber);
    panel(0,245,176,11,timber);panel(251,245,165,11,timber);
    panel(178,222,70,26,trim);
    for(let i=0;i<3;i++)box(181,225+7*i,64,2,lite);
    if(night){
      box(0,0,w,h,'#1b114a60');
      for(const [x,y] of [[117,106],[210,99]]){
        const light=g.createRadialGradient(x,y,0,x,y,96);
        light.addColorStop(0,'#ffd6859d');light.addColorStop(1,'#ffdd8100');
        g.fillStyle=light;g.fillRect(x-96,y-96,192,192);
      }
    }
    const free=(x,y)=>x>0&&x<25&&y>=6&&y<15&&
      !(x<=5&&y<11)&&!(x<10&&y<7)&&!(x>=10&&x<=15&&y<=7)&&
      !(x===7&&y<=8)&&!(x>=19&&y<9)&&!(x>=19&&x<=22&&y>=11&&y<13)&&
      !(x<4&&y>=12)&&!(x>=23&&y>=11)&&!(x===18&&y===6);
    return {cv,free};
  }

  window.NeonFrontier={room,furnishings,origins,width,height,zone,globalPoint,scenery,field,inns};
})();
