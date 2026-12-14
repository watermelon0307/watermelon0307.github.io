// 新霓世界的低解析度底圖。地形與通行格共用同一份資料，人物、日照和天氣另外畫。
(() => {
  'use strict';
  const tile = 16, cols = 54, rows = 36;
  const ink = '#23365a';
  const regions = [
    ['hanakyo', 297, 70, 'pagoda'], ['greenfield', 90, 209, 'mill'],
    ['moontide', 554, 229, 'beacon'], ['academy', 407, 139, 'clock'],
    ['green', 202, 151, 'cedar'], ['center', 302, 207, 'city'],
    ['alley', 205, 273, 'shop'], ['harbor', 389, 267, 'wheel'],
    ['seawall', 305, 344, 'beacon']
  ];
  function random(seed) {
    return () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
  }
  function layer(w,h,seed) {
    const cv = document.createElement('canvas');
    cv.width=w;cv.height=h;
    const g=cv.getContext('2d'), rnd=random(seed);
    function box(x,y,w,h,c) { g.fillStyle=c;g.fillRect(Math.floor(x),Math.floor(y),w,h); }
    function line(x,y,a,b,c,r=1) {
      const n=Math.max(1,Math.abs(a-x),Math.abs(b-y));
      for(let j=0;j<=n;j++) box(x+(a-x)*j/n,y+(b-y)*j/n,r,r,c);
    }
    function oval(x,y,rx,ry,c) {
      for(let j=-ry;j<=ry;j++){
        const k=Math.round(rx*Math.sqrt(1-j*j/(ry*ry)));
        box(x-k,y+j,2*k+1,1,c);
      }
    }
    function sea(shore=false){
      const grad=g.createLinearGradient(0,0,w,h);
      const colors=shore?['#206ba6','#219abe','#2ca7c2','#1a79af','#155998']:['#1d70a6','#297fba','#209dc1','#1e76b5','#1877a7'];
      colors.forEach((c,i)=>grad.addColorStop(i/4,c));
      g.fillStyle=grad;g.fillRect(0,0,w,h);
      for(let i=0;i<w*h/94;i++){
        const x=rnd()*w,y=rnd()*h;
        box(x,y,2+Math.floor(rnd()*12),1,rnd()<.6?'#06398922':'#aaf6ff47');
        if(i%4===0)box(x+3,y+2,4,1,'#a6f9ff75');
      }
    }
    function pine(x,y,r=6,snow=false){
      oval(x,y,r,2,'#22576867');
      box(x-1,y-5,3,6,'#794549');
      for(let j=0;j<3;j++){
        const a=y-3-j*Math.ceil(r*.68);
        for(let i=0;i<=r;i++){
          const t=(r-i);
          box(x-t,a-i,t*2+1,1,'#1a585e');
          box(x-t+1,a-i,t,1,snow?'#b1e4f1':'#2c9175');
          if(i>r*.46)box(x-t,a-i,t*2+1,1,snow?'#f1fcff':'#7ec275');
        }
      }
    }
    function tree(x,y,r,pink=false){
      const p=pink?['#964b76','#dc6685','#ff97a9','#ffd3cd']:['#13545a','#21815c','#57b661','#abdc67'];
      oval(x,y,r+2,Math.ceil(r/3),'#15466c48');
      box(x-2,y-r,5,r+1,'#653b47');box(x-1,y-r,2,r,'#ac6449');
      const b=Math.floor(r*.62),a=y-r-4;
      for(const [l,t] of [[-b,0],[b,0],[0,1],[0,-b]]){
        oval(x+l,a+t,b+1,b+2,p[0]);oval(x+l,a+t-1,b,b,p[1]);
        oval(x+l-1,a+t-3,b-1,b-1,p[2]);oval(x+l-2,a+t-b,Math.ceil(b/2),1,p[3]);
      }
      for(let i=0;i<r;i++)box(x+rnd()*r*1.9-r,a+rnd()*b*1.5-b,2,2,p[i%3+1]);
    }
    function mountain(x,y,r){
      for(let j=0;j<r;j++){
        const a=r-j;
        box(x-a,y-j,a*2,1,'#416491');box(x-a,y-j,a,1,'#7aafc2');
        if(j>r*.55){box(x-a,y-j,a*2,1,'#b6daee');box(x-a,y-j,a,1,'#f2ffff');}
      }
      for(let i=0;i<6;i++)pine(x-r+rnd()*r*2,y+rnd()*4,4,true);
    }
    function landmark(k,x,y){
      g.save();g.translate(x,y);
      oval(1,0,22,5,'#0b476452');
      const rect=(x,y,w,h,c)=>{box(x-1,y-1,w+2,h+2,ink);box(x,y,w,h,c);};
      const cross=(x,y,r,c)=>{line(x-r,y,x+r,y,c,2);line(x,y-r,x,y+r,c,2);};
      function roof(r,y,c){
        for(let i=0;i<8;i++){const a=r-i;box(-a,y-i,a*2+1,1,i===0?ink:i===1?'#ffd589':i===7?'#ffbf88':c);}
      }
      if(k==='city'){
        for(const [l,h] of [[-18,21],[12,29],[-11,36],[4,24],[-4,46],[10,15],[-14,12]]){
          rect(l,-h,9,h,'#526da6');box(l+6,-h,3,h,'#354176');box(l,-h,9,2,'#b0eeff');
          for(let j=4;j<h-2;j+=4)box(l+1,-h+j,5,2,rnd()>.45?'#5df0ec':'#f3aeff');
        }
        line(0,-56,0,-45,ink);box(-1,-56,3,3,'#ff4885');
      }else if(k==='beacon'){
        rect(-5,-26,10,26,'#fff5cd');box(2,-26,3,26,'#ccb7bb');
        for(const j of [8,20])box(-5,-j,10,5,'#de4555');
        rect(-7,-28,14,2,'#5d6888');rect(-4,-36,8,7,'#ffda69');roof(7,-36,'#f56f52');
        box(-2,-34,4,4,'#fffed8');rect(-3,-7,5,7,'#935461');
      }else if(k==='wheel'){
        line(-10,0,0,-21,ink,3);line(10,0,0,-21,ink,3);
        for(let i=0;i<12;i++){
          const pt=j=>[Math.round(18*Math.cos(j*Math.PI/6)),Math.round(18*Math.sin(j*Math.PI/6))-22];
          const [a,b]=pt(i);
          line(a,b,...pt(i+1),ink,2);line(a,b,0,-22,'#ffe4db');
          rect(a-2,b-1,5,5,['#ee5e92','#92f1ff','#ffd54b'][i%3]);
        }
        oval(0,-22,4,4,ink);oval(0,-22,3,3,'#fff5ad');
      }else if(k==='cedar'){
        pine(-12,0,10);pine(10,-3,11);tree(0,1,13);
      }else{
        rect(-15,-14,30,14,'#ffe1a3');
        for(const l of [-12,-7,6,11])rect(l,-11,3,6,'#75c1dc');
        rect(-3,-10,6,10,'#995065');roof(19,-14,k==='shop'?'#d44d53':'#4864a1');
        if(k==='pagoda'){
          for(let i=1;i<4;i++){rect(-10+i,-12-i*9,20-2*i,7,'#ea6446');roof(18-2*i,-12-i*9,'#484974');}
          line(0,-55,0,-46,'#ffce63',2);
        }else if(k==='clock'){
          rect(-6,-33,12,22,'#c7684b');roof(9,-33,'#318f9c');
          oval(0,-27,5,5,ink);oval(0,-27,4,4,'#fff4ca');line(0,-27,0,-30,ink);line(0,-27,3,-26,ink);
        }else if(k==='mill'){
          rect(-7,-28,14,20,'#f6bf71');roof(10,-28,'#d94e51');
          for(const a of [-1,1])for(const b of [-1,1]){
            line(0,-24,a*16,b*16-24,ink,2);line(a*6,b*6-24,a*16,b*16-24,'#fff5d6',4);
          }
          oval(0,-23,3,3,ink);
        }else{
          for(let i=0;i<6;i++)box(-15+i*5,-14,5,4,i%2?'#fff4db':'#ff8184');
        }
      }
      g.restore();
    }
    return {cv,g,rnd,box,line,oval,sea,pine,tree,mountain,landmark};
  }

  function overview(vertical) {
    const W=vertical?404:640,H=vertical?640:404;
    const project=(x,y)=>vertical?[y,x]:[x,y];
    const hubs=regions.map(([id,x,y,k])=>[id,...project(x,y),k]);
    const {cv,rnd,box,sea,pine,tree,mountain,landmark}=layer(W,H,604);
    sea();
    const land=[[301,225,147,128],[242,185,103,76],[382,185,98,111],
      [291,331,68,43],[297,58,87,51],[87,186,59,92],[556,220,60,80],
      [511,285,30,27],[600,143,20,10],[405,340,24,15],[76,307,20,13]].map(([a,b,r,t])=>[...project(a,b),...project(r,t)]);
    function height(x,y){
      let v=-Infinity;
      for(const [a,b,r,t] of land)v=Math.max(v,(1-Math.hypot((x-a)/r,(y-b)/t))*Math.min(r,t));
      return v+5*Math.sin(x*.086+y*.13)+3*Math.cos(y*.21-x*.19)+1.6*Math.sin(x*.65+y*.44);
    }
    for(let y=0;y<H;y+=2)for(let x=0;x<W;x+=2){
      const z=height(x,y);
      if(z < -13) continue;
      const color=z<-8?'#33bccf':z<-4?'#5bdacf':z<-2?'#d9fcea':z<1?'#b28467':
        z<5?'#ffe198':(vertical?x:y)<107?'#b9e5ec':(vertical?y:x)>490?'#8dce86':z<10?'#3c926d':z<18?'#76c578':'#95d675';
      box(x,y,2,2,color);
      if(z>8 && rnd()<.12)box(x,y,2,1,'#ffef9450');
    }
    for(let i=0;i<670;i++){
      const x=Math.floor(rnd()*W),y=Math.floor(rnd()*H);
      if(height(x,y)>9&&hubs.every(([,a,b])=>Math.hypot(a-x,b-y)>33)){
        if((vertical?x:y)<95||rnd()<.63)pine(x,y,4,(vertical?x:y)<90);
        else tree(x,y,4,x<150||y<124);
      }
    }
    for(const [x,y,r] of [[263,60,34],[323,47,35],[355,62,26],[243,132,24],[164,215,20],[336,146,30],[422,219,24]]) mountain(...project(x,y),r);
    for(const [a,b] of [[0,4],[0,3],[1,4],[1,6],[2,7],[3,5],[4,5],[5,6],[5,7],[6,8],[7,8],[3,7],[6,4]]){
      const [,x,y]=hubs[a],[,u,v]=hubs[b],n=Math.ceil(Math.hypot(u-x,v-y));
      for(let i=0;i<n;i++){
        const t=i/n,dx=x+t*(u-x),dy=y+t*(v-y)+Math.sin(t*Math.PI)*11;
        if(a>2 || i%8<4)box(dx-2,dy-1,5,5,'#42647a');
      }
      for(let i=0;i<n;i++){
        const t=i/n,dx=x+t*(u-x),dy=y+t*(v-y)+Math.sin(t*Math.PI)*11;
        if(a>2||i%8<4)box(dx-1,dy,3,3,a<3?'#ffffff':'#f8d087');
      }
    }
    for(const [,x,y,k] of hubs){
      if(k==='mill')for(let j=0;j<5;j++)box(x-31,y-20+j*4,61,3,j%2?'#ffc150':'#e89144');
      landmark(k,x,y);
    }
    return {cv,hubs};
  }
  const mid=n=>n*tile+tile/2;
  function town(index,spots,season) {
    const w=tile*cols,h=tile*rows;
    const {cv,g,rnd,box,line,oval,sea,pine,tree,landmark}=layer(w,h,345+index);
    const snow=season===3&&index!==2,pink=index===0,coast=index===2;
    const grass=snow?'#c0dce5':coast?'#b6d97d':season===2?'#d9bd64':pink?'#98cb74':'#9acf65';
    const ground=coast?'#ffdfa0':snow?'#f9f3ea':pink?'#cfb8a3':'#efc06e';
    const grid=new Uint8Array(cols*rows);
    const free=(x,y)=>x>=0&&y>=0&&x<cols&&y<rows&&!!grid[y*cols+x];
    const river=y=>Math.round([18,34,22][index]+Math.sin(y/5)*3);
    sea(true);
    for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
      const inlet=coast?Math.round(1.3+1.3*Math.cos(x*.5)):Math.round(.8+.8*Math.sin(x*.44));
      const edge=1+Math.max(0,Math.round(Math.sin(y*.54+index)*1.5));
      const d=Math.min(x-edge,cols-1-edge-x,y-1-inlet,rows-2-y-inlet,Math.abs(x-river(y))-2);
      if(d<0)continue;
      grid[y*cols+x]=1;
      const a=x*tile,b=y*tile;
      box(a,b,16,16,d===0?'#f9e5ae':grass);
      if(d===0){
        if(y===rows-2){box(a,b+16,16,4,'#a37a60');box(a,b+20,16,2,'#c0f2e4');}
        continue;
      }
      for(let i=0;i<7;i++)box(a+rnd()*14,b+rnd()*14,2,2,i%2?'#3b70461e':'#fffbad4f');
      if(rnd()<.16)for(let i=0;i<3;i++){
        const u=a+rnd()*12,v=b+rnd()*12;
        box(u,v,1,4,'#4f8b44');box(u-1,v,3,2,['#fffbd2','#f28290','#fff3ae'][i]);
      }
    }
    // 水邊的沙灘、護岸與碎浪依鄰格繪製，保留格網的碰撞邊界。
    for(let y=1;y<rows-1;y++)for(let x=1;x<cols-1;x++){
      if(!free(x,y))continue;
      for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]]){
        if(free(x+dx,y+dy))continue;
        const horizontal=dx===0,cliff=dy===1;
        const a=mid(x)+dx*8,b=mid(y)+dy*8;
        const palette=coast?['#ecc379','#fffbdd','#78e4d8','#39cccd','#32bbc5']:['#8a643f','#e5b875','#fff0b5','#78dace','#52bbcc'];
        for(let i=0;i<16;i+=2){
          const u=a+(horizontal?i-8:0),v=b+(horizontal?0:i-8);
          for(let k=0;k<5;k++)box(u+dx*k*2,v+dy*k*2,2,2,palette[k]);
          if(rnd()<.45)box(u+dx*10,v+dy*10,2,2,'#6dcfce');
          if(cliff&&!coast)box(u,v,2,4,rnd()<.5?'#b57d4a':'#945e4a');
          if(rnd()<.32)box(u-dx*4,v-dy*4,2,1,'#c69a62');
        }
      }
    }
    // 兩條跨河步道，所有地標接入最近的一條。
    const lanes=[12,27];
    function path(x,y){
      if(!free(x,y))return;
      box(x*16,y*16,16,16,ground);
      if(pink)for(let j=0;j<2;j++){
        const a=x*16,b=y*16+j*8;
        box(a,b,15,7,'#ab8b80');box(a,b,15,6,rnd()<.6?'#c6b3a9':'#d3c5b2');box(a,b,15,1,'#eddccb');
      }
      for(let j=0;j<4;j++)box(x*16+rnd()*13,y*16+rnd()*14,3,1,j%2?'#af764842':'#fffad789');
    }
    for(const y of lanes)for(let x=3;x<cols-3;x++)for(let j=-1;j<=1;j++)path(x,y+j);
    for(const x of [8,45])for(let y=12;y<=27;y++)for(let j=-1;j<=1;j++)path(x+j,y);
    for(const s of spots){
      const goal=s.y<20?12:27;
      for(let y=Math.min(s.y,goal);y<=Math.max(s.y,goal);y++)for(let j=-1;j<=1;j++)path(s.x+j,y);
    }
    for(const y of lanes){
      const x=river(y)-4,b=y*16;
      for(let i=0;i<9;i++){
        for(let j=-1;j<=1;j++)grid[(y+j)*cols+x+i]=1;
        box((x+i)*16,b-16,16,48,'#6e4650');
        for(let k=0;k<2;k++){
          box((x+i)*16+k*8,b-16,7,48,'#ba784c');box((x+i)*16+k*8,b-15,3,46,'#df9c60');
        }
      }
      for(const a of [b-21,b+26]){
        box(x*16,a,144,5,'#673d4a');box(x*16,a,144,2,pink?'#ff644b':'#ffcd7a');
        for(let j=0;j<=6;j++){box(x*16+j*24,a-4,5,10,'#71404a');box(x*16+j*24,a-5,5,3,'#ffe3aa');}
      }
    }
    function palm(x,y){
      oval(x,y,15,4,'#31676a50');
      line(x-2,y-35,x+1,y-4,'#955e45',5);line(x-2,y-35,x+1,y-4,'#c99354',2);
      for(let j=0;j<7;j++){
        const a=Math.PI*j/3.5;
        for(let i=0;i<21;i++){
          const u=x+Math.cos(a)*i,v=y-35+Math.sin(a)*i*.6+(i-9)*(i-9)/12;
          box(u-2,v,5,4,'#216959');box(u-1,v-2,3,3,i%3?'#51b757':'#a7de4e');
        }
      }
    }
    for(let y=3;y<rows-2;y++)for(let x=2;x<cols-2;x++){
      if(!free(x,y)||!free(x-1,y)||Math.abs(x-river(y))<=4||
         lanes.some(v=>Math.abs(y-v)<3)||[8,45].some(v=>Math.abs(x-v)<2)||
         spots.some(s=>Math.abs(x-s.x)<=5&&Math.abs(y-s.y)<=6))continue;
      if(rnd()>(x<4||y<5||y>31||x>49 ? .56 : .076))continue;
      grid[y*cols+x]=0;
      if(coast)palm(mid(x),mid(y));
      else if(snow||!pink&&rnd()<.36)pine(mid(x),mid(y),12,snow);
      else tree(mid(x),mid(y),12,pink&&rnd()<.82);
    }
    function station(x,y){
      // 車站周邊：石燈籠、牧場穀堆與碼頭救生圈。
      if(pink){
        for(let j=0;j<3;j++){
          const b=y-75+j*8,r=30+j*5;
          box(x-r,b,2*r,9,'#b1423a');box(x-r,b,2*r,2,'#f9935b');
          for(let i=-r+3;i<r;i+=8)box(x+i,b,2,7,'#642f50');
          box(x-r-8,b-4,2*r+16,5,'#383958');box(x-r-7,b-3,2*r+14,1,'#e8b075');
        }
        box(x-2,y-94,4,15,'#f6b857');oval(x,y-92,3,3,ink);
      }else if(coast){
        for(let j=0;j<11;j++)box(x-44+j*8,y-39,8,6,j%2?'#52d1d0':'#fffce2');
        oval(x+26,y-47,8,8,'#f56a39');oval(x+26,y-47,5,5,'#fffaf2');oval(x+26,y-47,4,4,'#234061');
        for(let i=-8;i<=8;i+=14)box(x+26+i,y-49,3,4,'#fffaf2');
      }else{
        line(x-22,y-44,x-22,y-93,ink,3);box(x-20,y-92,22,12,'#fff9ce');box(x-20,y-89,22,6,'#ed6f44');
        for(let j=0;j<8;j++)box(x+12+j*2,y-43-j*2,3,4,'#ffcd87');
      }
    }
    function fence(x,y,len){
      for(const b of [-9,-4]){box(x,y+b,len,4,'#824540');box(x,y+b,len,2,'#ffce83');}
      for(let k=0;k<=len;k+=16){box(x+k,y-12,5,14,'#844338');box(x+k,y-12,3,12,'#e89650');box(x+k-1,y-14,7,3,'#ffe1a7');}
    }
    for(const s of spots){
      const x=mid(s.x),y=mid(s.y);
      for(const side of [-1,1]){
        const a=x+side*73,b=y-15;
        if(!free(s.x+side*5,s.y-1)||!free(s.x+side*4,s.y-1))continue;
        for(let j=1;j<=3;j++){
          grid[(s.y-j)*cols+s.x+side*4]=0;
          grid[(s.y-j)*cols+s.x+side*5]=0;
        }
        if(pink){
          tree(a,b-28,17,true);
          box(a-8,b-4,17,5,ink);box(a-4,b-22,9,18,'#676882');
          box(a-7,b-32,15,13,ink);box(a-5,b-30,11,8,'#ffaf56');box(a-2,b-28,5,5,'#fff4a7');
          for(let j=0;j<6;j++)box(a-10+j,b-32-j,21-j*2,2,'#3e425e');
          box(a-1,b-40,3,4,'#ffcb60');
        }else if(coast){
          palm(a,b-12);
          for(let j=0;j<=1;j++){
            const u=a+j*11-6,v=b+j*3;
            box(u-8,v-16,16,16,'#563f54');box(u-7,v-15,14,13,'#ba754b');
            line(u-6,v-14,u+5,v-3,'#efb863',2);line(u+5,v-14,u-6,v-3,'#efb863',2);
          }
        }else{
          box(a-18,b-40,36,35,'#a55e3b');
          for(let i=0;i<4;i++)for(let j=0;j<8;j++){
            const u=a+j*4-15,v=b-7-i*9;
            box(u,v-8,2,8,'#6e8b3a');box(u-1,v-8,4,4,'#ffb319');box(u,v-9,2,3,'#fff565');
          }
          fence(a-16,b,32);
        }
      }
    }
    // 水面點綴。橋下留給通行的步道。
    for(let y=4;y<rows-3;y+=3){
      if(lanes.some(v=>Math.abs(v-y)<3))continue;
      const x=mid(river(y)),b=mid(y);
      if(coast){
        box(x-14,b,28,3,ink);box(x-11,b+3,22,4,'#dc6044');box(x-2,b-25,2,25,ink);
        for(let j=0;j<18;j++)box(x,b-4-j,17-Math.floor(j*.85),1,j>11?'#f79486':'#fff7d7');
      }else for(let j=0;j<6;j++){
        const u=x+rnd()*44-22,v=b+rnd()*18;
        oval(u,v,6,3,'#207461');oval(u,v-1,5,2,'#81bd66');
        if(j%3===0){oval(u,v-3,3,2,'#ffbed1');box(u-1,v-4,2,2,'#fffbd9');}
      }
    }
    function house(x,y,roof,wall){
      oval(x,y,57,9,'#573b5444');
      box(x-43,y-46,86,45,ink);box(x-41,y-42,82,38,wall);box(x-41,y-42,82,10,'#8d4c4e44');
      for(const i of [-40,-12,10,38])box(x+i,y-41,3,38,'#89464a');
      for(const i of [-35,16]){
        box(x+i,y-30,19,17,ink);box(x+i+2,y-28,15,13,'#a4e8ee');
        box(x+i+9,y-28,1,13,ink);box(x+i+2,y-21,15,1,ink);
        box(x+i-1,y-13,21,3,'#a0573e');
        for(let j=0;j<5;j++)box(x+i+j*4,y-16,3,3,j%2?'#ff8065':'#4b9b50');
      }
      box(x-8,y-28,16,28,ink);box(x-6,y-26,12,25,'#a65d44');box(x+3,y-15,2,3,'#ffe797');
      box(x-12,y-3,24,5,'#99664a');box(x-12,y-3,24,2,'#fff3c1');
      for(let j=0;j<5;j++){
        const r=51-3*j;
        box(x-r,y-43-5*j,r*2,7,ink);box(x-r+1,y-43-5*j,r*2-2,5,roof);
        for(let k=2;k<r*2;k+=6)box(x-r+k,y-43-5*j,2,5,'#17264d33');
        box(x-r,y-43-5*j,2*r,1,snow?'#fff':'#ffd3af');
      }
      for(const i of [-44,44]){
        box(x+i,y-39,2,8,ink);oval(x+i,y-29,4,6,pink?'#ef5646':'#ffe77c');box(x+i-2,y-31,2,4,'#fff3c8');
      }
    }
    for(const [i,s] of spots.entries()){
      const a=mid(s.x),b=mid(s.y)-15;
      const big=i===0||i===4;
      // 入口格在建物南邊。地標以外的草地可斜向通行。
      const radius=big?3:2;
      for(let x=s.x-radius;x<=s.x+radius;x++)for(let j=1;j<=(big?4:3);j++)grid[(s.y-j)*cols+x]=0;
      if(big){
        house(a,b,i===0?['#45406b','#bf3e35','#217db4'][index]:pink?'#6c5094':coast?'#269b9c':'#d45542',i===0?'#ffedb2':'#ffe1ad');
        if(i===0){station(a,b);oval(a,b-47,8,8,ink);oval(a,b-47,6,6,'#fff4ca');line(a,b-47,a,b-52,ink);line(a,b-47,a+4,b-46,ink);}
      }else if(index===1&&i===1){
        box(a-42,b-51,84,51,'#81513a');box(a-40,b-49,80,47,'#a7653e');
        for(let j=0;j<3;j++)box(a-39,b-13-16*j,78,6,'#593940');
      }else if(i===1&&pink){
        for(const dx of [-23,20]){box(a+dx,b-50,6,50,'#af3344');box(a+dx,b-50,2,50,'#fa6946');box(a+dx-1,b-8,8,8,ink);}
        box(a-33,b-40,68,5,'#e74d34');box(a-39,b-51,80,6,'#ed5d36');box(a-42,b-54,86,4,ink);
        box(a-6,b-49,13,13,'#ffc46b');box(a-4,b-47,9,9,ink);
      }else{
        g.save();g.translate(a,b);g.scale(1.5,1.5);landmark(s.icon,0,0);g.restore();
      }
    }
    return {cv,free};
  }
  // 側視公寓的書架。顯示設定與等距家具兌換分開，切換視角不會消耗物品。
  const framed=new WeakMap();
  function shelf(g,l){
    function rect(x,y,w,h,c){g.fillStyle=c;g.fillRect(x,y,w,h);}
    const id=l.flags['trail.frame']-1,shot=l.world?.atlas?.wildlife?.[id];
    if(shot&&window.NeonWildlife?.animals[id]){
      if(!framed.has(shot))framed.set(shot,NeonWildlife.photo(id,shot));
      rect(950,39,98,58,'#33284b');rect(952,41,94,54,'#ffe7bb');
      g.drawImage(framed.get(shot),955,44,88,48);
    }
    if(l.flags['life.shelf.0']&&l.inv['life.gift.0']){
      rect(781,42,18,15,'#793b43');rect(783,40,14,15,'#d49649');
      rect(786,38,8,2,'#e14e68');rect(783,45,14,9,'#ffda85');
      rect(789,46,3,7,'#f04972');rect(787,48,7,3,'#f04972');
    }
    if(l.flags['life.shelf.1']&&l.inv['life.gift.1']){
      rect(808,42,16,14,'#477948');rect(806,48,20,8,'#89483b');rect(808,50,16,7,'#eead50');
      for(const [x,y,c] of [[804,41,'#ff4776'],[811,35,'#fff3da'],[819,39,'#ff87bf'],[813,42,'#ff6171']]){
        rect(x+2,y,4,8,c);rect(x,y+2,8,4,c);rect(x+3,y+3,2,2,'#ffca3d');
      }
    }
    if(l.flags['life.shelf.2']&&l.inv['life.gift.2']){
      rect(835,53,17,4,'#514391');rect(837,51,13,3,'#fff299');
      for(let i=-2;i<=2;i++){
        const top=35+Math.abs(i)*3;
        rect(841+i*4,top,4,51-top,'#577bcb');rect(841+i*4,top+2,3,49-top,'#adfbff');
      }
    }
  }
  function water(){
    const paper=layer(420,420,974);
    paper.sea();
    return paper.cv;
  }
  window.NeonAtlasArt={layer,regions,tile,cols,rows,mid,town,overview,shelf,water};
})();
