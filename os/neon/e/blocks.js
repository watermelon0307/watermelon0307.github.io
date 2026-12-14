// 新霓市步行區。每個街廓共用一份門牌、地磚與碰撞資料。
(() => {
  'use strict';
  const T=16, cols=13, rows=15, W=cols*T, H=rows*T;
  const width=cols*15,height=rows*6;
  // 每列五個街廓，留白是步行公園。住宅與市民的所在地分開記錄。
  const plan={
    green:[
      'library2:shelf community:board clinic:cross petshop:doghouse petpark:dog',
      'cafe2:table florist:flowers park:fountain greenhouse:glass market:stall',
      '- - gym:hoop - -'
    ],
    center:[
      'estate:board cityhall:columns bank:columns exchange:screen hotel:hotel',
      'post:mailbox store:mart plaza:holo station:terminal tower:spire',
      '- mall:mannequin restaurant:table observatory:dome -'
    ],
    academy:[
      'langlab:board - ai_lab:robot smarthome:sofa techmall:server',
      'canteen:table lib:columns clock:clock classroom:desk musicroom:piano',
      '- artroom:easel - gamedev:arcade vr:screen'
    ],
    alley:[
      'laundry:washer barber:vanity nail:mirror - dolls:claw',
      'books:bookcase tea:table night:market mart:mart toast:oven',
      'records:jukebox thrift:rack bakery:oven teashop:counter -'
    ],
    seawall:[
      '- station0:terminal antique:clockwork gallery:easel retro:arcade',
      'ferry:boat aquarium:tank light:light dock:pier park:wheel',
      '- - beach:shore - -'
    ],
    harbor:[
      'live:camera photo:camera fashion:rack doujin:stall boardgame:table',
      'agency:screen studio:guitar arena:stage cinema:film arcade:arcade',
      '- trainee:speaker cafe:counter theatre:curtain mochi:oven'
    ]
  };
  const districts=Object.keys(plan);
  const themes={
    green:  ['#7ea782','#cbd3ad','#dfddbf','#447057','#317f70','#db985c','#528279','#c7fc99'],
    center: ['#616e98','#a4b6ce','#c1d6de','#51578e','#52789f','#5665b3','#466797','#5afafa'],
    academy:['#889670','#cfc3ab','#eadabb','#b46958','#956050','#72677f','#956254','#ffd779'],
    alley:  ['#918674','#cfad8b','#f1c98a','#a75344','#795264','#597885','#9e563b','#ff985f'],
    seawall:['#75adac','#edc990','#fff3d6','#367994','#419d9f','#a35554','#39869b','#92f4ff'],
    harbor: ['#6b6499','#b1a4ca','#f0c0d6','#6c4787','#9554a4','#507fbd','#bf528e','#ff83da']
  };
  const zone=(x,y)=>districts[Math.floor(y/(3*rows))*3+Math.floor(x/(5*cols))];
  function city(venues){
    const lots=[],addresses=new Map(),centres={};
    districts.forEach((did,d)=>{
      const list=venues[did];
      plan[did].join(' ').split(' ').forEach((name,k)=>{
        const [id,kind]=name.split(':');
        const col=d%3*5+k%5,row=Math.floor(d/3)*3+Math.floor(k/5);
        const v=list.find(item=>item.id===id);
        const lot={col,row,did,id,kind,v,seed:911+d*67+k*281,
          x:col*cols+6,y:row*rows+10,left:col*W,top:row*H};
        lots[row*15+col]=lot;
        if(k===7)centres[did]=lot;
        if(v)addresses.set(did+'/'+id,lot);
      });
    });
    return {lots,addresses,centres};
  }
  function free(x,y){
    if(x<0||y<0||x>=width||y>=height)return false;
    const a=x%cols,b=y%rows;
    // 轉角步道、兩側巷道與橫向大道。花圃、路燈和店內空間佔用實體格。
    if(b===0||a===0||a===12||b>=11)return true;
    if(b===10)return a>=3&&a<=9;
    return false;
  }
  const ink='#26243f',cream='#fff3cb',white='#fff9e8';
  const {shade:sh,mix,draw:prop,prim,textW}=NEON_SPR;
  function paint(lot,season,night,open){
    const {seed,did,id,kind,v}=lot;
    const {cv,g,box:B,line,oval:O,rnd}=NeonAtlasArt.layer(W,H,seed);
    const [ground,paving,wall,...colors]=themes[did];
    const accent=colors[4],roof=colors[seed%4],dark=sh(roof,-.49);
    const ice=season===3,autumn=season===2,coast=did==='seawall',old=did==='alley';
    const neon=did==='center'||did==='harbor',leaves=ice?'#bdd7d7':autumn?'#e39048':did==='academy'&&season===0?'#ed93ad':coast?'#469e7e':'#62ab60';
    const glow=night&&open?'#ffe988':'#afe5ee';
    const ri=n=>Math.floor(rnd()*n);
    const box=(x,y,w,h,c,b=ink)=>{B(x,y,w,h,b);B(x+1,y+1,w-2,h-2,c);};
    const trim=(x,y,w,h,c)=>{box(x,y,w,h,c);B(x+1,y+1,w-2,1,sh(c,.43));B(x+1,y+h-2,w-2,1,sh(c,-.31));};
    const text=(s,x,y,c,k=1)=>prim.text(g,s,x-Math.floor(textW(s,k)/2),y,c,k);
    const sprite=(k,x,y,w,h,c=roof)=>prop(g,k,x,y,w,h,{c,c2:accent,s:1},0);
    function pots(x,y,w,flowers=true){
      trim(x,y-6,w,8,'#986553');B(x-1,y-6,w+2,2,'#e8b687');
      for(let i=x+2;i<x+w-2;i+=3){
        const h=3+ri(5);B(i-1,y-6-h,4,h,'#356952');B(i,y-7-h,2,h,'#95ce5b');
        if(flowers&&ri(3))B(i-1,y-9-h,3,3,[cream,'#ff866d','#ffacc1'][ri(3)]);
      }
    }
    function tree(x,y,r,c=leaves){
      O(x+4,y,r,4,'#212e4e52');
      B(x-3,y-24,7,25,ink);B(x-2,y-24,4,24,'#865443');B(x-1,y-23,2,23,'#bc8753');
      for(const s of [-1,1])line(x,y-8,x+s*9,y-21,'#664246',3);
      for(const [a,b,z] of [[0,0,1],[-.61,.14,.72],[.63,.06,.71],[0,-.63,.78]]){
        const u=x+Math.round(r*a),j=y-r-15+Math.round(r*b),n=Math.round(z*r);
        O(u,j,n+1,n,sh(c,-.61));O(u,j-2,n,n-1,sh(c,-.28));O(u-1,j-4,n-1,n-3,c);
        O(u-3,j-7,n-5,n-6,sh(c,.23));
        for(let k=0;k<n*2;k++){
          const dx=ri(2*n)-n,dy=ri(2*n)-n;
          if(dx*dx+dy*dy<(n-2)**2)B(u+dx,j+dy-2,ri(3)+1,2,sh(c,dy>1?-.23:.44));
        }
      }
    }
    function lamp(x,y){
      O(x+3,y,8,2,'#24214450');
      trim(x-3,y-7,8,8,dark);box(x-1,y-36,4,30,roof);
      trim(x-4,y-38,10,4,ink);box(x-5,y-49,12,12,night?'#ffe179':'#d3edec');
      B(x,y-48,1,10,white);trim(x-6,y-52,14,4,roof);B(x,y-55,2,4,ink);
    }
    function pavement(){
      B(0,0,W,H,ground);
      for(let y=0;y<192;y+=8)for(let x=0;x<W;x+=16){
        B(x,y,15,7,sh(paving,rnd()*.11-.04));
        B(x+ri(11),y+ri(6),3,1,'#ffffff3b');
      }
      for(const x of [0,W-16]){
        B(x,0,16,192,'#62436819');B(x+1,0,1,192,'#ffffff54');
        for(let y=8;y<160;y+=28)B(x+5,y,6,2,'#fff5cf88');
      }
      for(const y of [183,188])B(0,y,W,2,sh(paving,-.19));
      for(let x=0;x<W;x+=16){
        B(x,189,15,3,sh(paving,.3));B(x,192,16,2,'#4d445c');
        if(ice)B(x,187,ri(13)+1,3,'#eefaff');
      }
      const road=coast?'#846f73':neon?'#454b6f':old?'#7d6969':'#67667a';
      B(0,194,W,46,road);
      if(coast)for(let y=194;y<239;y+=6){
        B(0,y,W,1,'#614e59');B(0,y+1,W,1,'#d29e74');
        for(let x=ri(32);x<W;x+=48)B(x,y,1,6,'#614e59');
      }
      for(let i=0;i<175;i++)B(ri(W),195+ri(44),ri(3)+1,1,i%3?'#3a335633':'#ffd49f33');
      for(const y of [196,235])B(0,y,W,2,'#f8cf79');
      for(let x=26;x<W-28;x+=31)B(x,215,19,2,'#f8f0daae');
      for(let y=198;y<235;y+=6){
        B(0,y,13,4,'#fff2d8cc');B(W-13,y,13,4,'#fff2d8cc');
      }
      for(let y=198;y<232;y+=6)for(const x of [17,188])B(x,y,2,4,'#fff7cb9c');
      for(let x=44;x<59;x+=3)B(x,190,2,4,'#393447');
      if(!coast&&seed%3){
        const a=seed%2?129:58;
        O(a,227,8,5,'#312f4a');O(a,226,7,4,sh(road,.16));O(a,226,5,3,road);
        for(let i=0;i<4;i++)B(a-4,224+i,8,1,i%2?'#ffffff33':'#37305a99');
      }
      if(neon||coast)for(let i=0;i<6;i++){
        const x=30+i*28;
        B(x,190,8,3,ink);B(x+1,191,6,1,accent);
      }
      if(seed%2===0)for(const s of [-1,1]){
        const a=104-s*20,y=216+s*10,c='#fffacebc';
        B(a-10,y,20,3,c);
        line(a+s*5,y+6,a+s*11,y+1,c,2);
        line(a+s*5,y-5,a+s*11,y+1,c,2);
      }
      if(autumn||did==='academy'){
        for(let j=0;j<29;j++)B(ri(W),162+ri(44),3,2,autumn?'#ffbd45':'#ffcee3');
      }
    }
    function sash(x,y,w,h,col){
      box(x,y,w,h,dark);B(x+2,y+2,w-4,h-4,col);
      B(x+2,y+2,w-4,3,'#33305545');
      B(x+4,y+4,2,h-7,'#fffde689');B(x+7,y+4,1,h-9,'#fffde67d');
      B(x+(w>>1),y+1,2,h-2,dark);B(x+2,y+8,w-4,1,dark);
      trim(x-2,y+h-1,w+4,4,sh(wall,-.07));
    }
    function awning(x,y,w,c){
      const n=Math.round(w/9);
      for(let i=0;i<n;i++){
        const u=x+Math.floor(w*i/n),a=x+Math.floor(w*(i+1)/n)-u;
        const col=i%2?cream:c;
        B(u,y,a,13,col);B(u,y,a,2,sh(col,.33));B(u,y+8,a,5,sh(col,-.18));
        B(u+1,y+13,a-2,1,dark);
      }
      B(x,y+14,w,4,'#34264344');
    }
    function shopfront(x,w){
      const c=sh(wall,-.1);
      B(x,91,w,66,ink);B(x+2,92,w-4,63,c);
      trim(x,150,w,7,dark);
      for(const u of [x+5,122]){
        const ww=81-x;
        box(u,108,ww,39,'#314460');B(u+2,110,ww-4,35,open?glow:'#6d748b');
        if(open){
          B(u+2,112,ww-4,30,night?'#c88458':'#91b4bd');
          B(u+3,112,ww-7,4,cream);
          const goods={cross:'shelf',dome:'telescope',spire:'server',film:'tv',terminal:'bench',hotel:'sofa',clockwork:'clock',glass:'flowers',columns:'bookcase',mart:'shelf'};
          const obj=goods[kind]||kind;
          sprite(obj,u+4,119,Math.min(29,ww-10),24,roof);
          if(ww>43)sprite(['plant','lamp','chair'][ri(3)],u+ww-16,122,11,21,accent);
          B(u+2,110,ww-4,35,'#a2f7ff26');
          for(let i=0;i<4;i++)line(u+5+i,137,u+17+i,111,'#f8feff58');
          B(u+Math.floor(ww*.58),109,2,37,dark);
          B(u+1,116,ww-2,2,dark);
        }else{
          for(let j=112;j<144;j+=4){B(u+2,j,ww-4,1,'#9ba0b2');B(u+2,j+1,ww-4,1,'#43425c');}
        }
        trim(u-1,147,ww+2,4,roof);
      }
      box(89,106,30,51,dark);
      for(const u of [91,105]){
        box(u,108,13,47,sh(roof,.19));B(u+2,110,9,29,open?glow:'#51678a');
        B(u+3,111,2,24,'#ffffff8c');B(u+3,142,7,9,dark);
      }
      B(101,132,2,7,'#a8713a');B(106,132,2,7,'#a8713a');
      trim(84,154,40,4,'#c3bbbe');trim(81,158,46,3,'#e5d5b8');
      if(neon||kind==='mart'){
        trim(x-2,100,w+4,8,dark);
        B(x-1,102,w+2,2,accent);B(x-1,105,w+2,1,white);
      }else awning(x-2,96,w+4,roof);
    }
    function sign(y,c,marquee=false){
      const title=(v.sign||v.en||v.id).toUpperCase().replace(/[^A-Z0-9 .&'!+-]/g,'').trim().slice(0,18);
      const k=title.length>15?1:2;
      const w=Math.max(88,textW(title,k)+22),x=104-Math.round(w*.5);
      trim(x-2,y-1,w+4,21,dark);box(x,y,w,18,c);
      const color=open?neon?accent:cream:'#a2a7bb';
      B(x+2,y+1,w-4,1,color);B(x+2,y+16,w-4,1,color);
      text(title,104,y+(k===1?7:4),color,k);
      if(marquee)for(let u=x+2;u<x+w-2;u+=6)for(const b of [y,y+17])B(u,b,2,2,'#ffe896');
    }
    function pitched(x,w,y,c){
      const peak=y-32;
      for(let i=0;i<34;i++){
        const a=17-Math.floor(i/2),u=x+a,l=w-2*a;
        B(u-2,peak+i,l+4,1,ink);B(u,peak+i,l,1,i%6===5?sh(c,-.32):i%6===0?sh(c,.26):c);
        for(let j=4;j<l-4;j+=9)B(u+j,peak+i,1,1,'#fff1bf40');
      }
      trim(x-3,y,w+6,6,sh(c,-.28));
      trim(x+15,peak-2,w-30,5,ice?'#edfaff':c);
      if(ice)B(x-3,y,w+6,3,white);
    }
    // 星港各場館有自己的燈箱圖樣。海報不依賴網路圖片。
    function poster(){
      const hot='#ff669d',mint='#82fff5',gold='#ffcf71',purple='#9b77ff';
      const style={
        studio:['MIX','#563478',mint],arena:['LIVE','#4a2068',hot],cinema:['CINEMA','#882755',gold],
        cafe:['CAFE','#b34d7d',cream],arcade:['ARCADE','#3f3087',mint],theatre:['OPERA','#64154d',gold],
        trainee:['DANCE','#215c80','#6cfbb3'],fashion:['MODE','#933d86','#ffccf4'],live:['LIVE','#5b3875',hot],
        photo:['FILM','#29355f',white],boardgame:['PLAY','#34538c',gold],doujin:['ZINE','#d26469',cream],
        mochi:['MOCHI','#77467a','#ffb3c4'],agency:['STAR','#4e3786',mint]
      }[id]||['NEON','#233656',mint];
      const [word,c,hue]=style;
      trim(26,25,156,51,c);
      box(30,29,148,43,hue);B(32,31,144,39,c);
      for(let i=0;i<9;i++)B(32,32+4*i,144,2,'#23153829');
      for(let k=0;k<34;k++)B(34+ri(139),33+ri(34),1,1,'#ffc8e9bc');
      if(id==='arena'){
        for(let j=0;j<31;j++){
          const h=ri(22)+6;B(43+4*j,67-h,3,h,j%2?'#834cc3':'#4e7ac4');
        }
        for(const u of [20,157]){
          trim(u,16,32,71,'#3a244d');
          for(const y of [34,66]){
            O(u+16,y,13,13,ink);O(u+16,y,11,11,hot);O(u+16,y,9,9,'#63368d');O(u+16,y,5,5,ink);O(u+15,y-1,3,3,mint);
          }
        }
        for(let j=0;j<5;j++){
          const x=60+21*j;
          for(let k=0;k<30;k++)B(x-(k>>2),20+k,1+2*(k>>2),1,j%2?'#95fafa44':'#ffd4f554');
          trim(x-6,16,12,8,'#281b50');B(x-4,21,8,3,j%2?mint:hot);
        }
        text('LIVE',105,41,'#c32079',5);text('LIVE',103,39,white,5);
      }else if(id==='studio'||id==='records'){
        O(77,49,33,33,ink);
        for(let r=30;r>11;r-=4){O(77,49,r,r,'#50427c');O(77,49,r-1,r-1,'#28203c');}
        O(77,49,11,11,hot);O(77,49,4,4,cream);
        line(71,23,75,37,'#cfb2ed',2);
        for(let j=0;j<12;j++)B(114+4*j,60-ri(10),2,8,hue);
        text('MIX',137,34,hue,3);
      }else if(id==='cinema'||id==='photo'){
        for(let j=34;j<172;j+=8){B(j,32,5,3,cream);B(j,65,5,3,cream);}
        for(const x of [53,79]){
          O(x,49,12,12,ink);O(x,49,11,11,'#ecb57b');O(x,49,3,3,dark);
          for(let j=0;j<5;j++)O(x+Math.round(7*Math.sin(j*1.257)),49+Math.round(7*Math.cos(j*1.257)),2,2,dark);
        }
        text(word,131,42,hue,3);
        trim(17,73,174,5,'#b8445b');for(let u=20;u<188;u+=5)B(u,74,2,2,cream);
      }else if(id==='arcade'||id==='boardgame'){
        for(let i=0;i<7;i++){line(104,51,38+22*i,69,purple);}
        for(const x of [53,153]){
          for(let j=0;j<5;j++)for(let k=0;k<7;k++)if(['0100010','0111110','1101011','1111111','1010101'][j][k]==='1')B(x-10+k*3,40+j*3,3,3,x===53?hot:mint);
        }
        text(word,104,41,white,2);
      }else if(id==='theatre'){
        for(const d of [-1,1])for(let j=0;j<17;j++)
          B(104+(j+1)*4*d,31,4,10+Math.floor(j*1.7),j%2?'#ad3860':'#e65155');
        text(word,104,48,gold,3);
      }else{
        O(148,49,16,16,hue);
        if(id==='agency'||id==='trainee')O(143,44,12,12,c);
        else {O(141,48,2,2,ink);O(154,48,2,2,ink);B(145,55,5,2,ink);}
        for(let j=0;j<4;j++)B(38,36+j*9,13-j*2,2,hue);
        text(word,90,40,hue,3);text('STAR PORT',92,58,cream);
      }
    }
    function stalls(){
      // 舊巷的木格拉門、小吃招牌、蒸籠和攤車。
      for(const a of [22,122]){
        for(const b of [47,101]){
          const left=a===22,lower=b>80;
          const color=left?(lower?'#d45645':'#458679'):(lower?'#455481':'#df8b30');
          box(a,b,65,47,'#bb6538');B(a+3,b+6,59,35,'#51243f');
          for(let u=4;u<62;u+=4)B(a+u,b+6,1,24,'#995137');
          B(a+3,b+11,59,2,'#ffcf6a');
          if(lower&&left){
            for(let j=0;j<7;j++){
              const x=a+10+j*5;
              B(x,b+14,1,18,'#ffda8b');
              for(let k=0;k<3;k++)O(x,b+17+4*k,2,2,k===1?'#fff6a3':'#f2714a');
            }
          }else if(!left&&!lower){
            for(let j=0;j<3;j++)trim(a+8+j*12,b+16,10,17,['#cfcd66','#6ec7d5','#ef9175'][j]);
          }else for(let j=0;j<3;j++){
            O(a+13+j*12,b+29,6,4,cream);O(a+13+j*12,b+27,5,2,'#e97930');
          }
          trim(a+1,b+32,63,6,'#ef9754');
          for(let u=5;u<61;u+=5)B(a+u,b+40,2,5,'#6e3541');
          trim(a-2,b-3,69,6,color);
          for(let j=0;j<7;j++){B(a+j*9,b+3,8,9,color);B(a+j*9+3,b+5,2,4,cream);}
          box(a+47,b+9,13,23,'#f4c675');
          for(let j=0;j<4;j++)B(a+49,b+13+j*4,5+ri(4),2,'#a83c37');
          lantern(a-1,b+17);
        }
      }
      for(let i=16;i<192;i++)B(i,17+Math.round(Math.sin((i-16)*Math.PI/176)*12),1,2,ink);
      for(let i=0;i<8;i++)lantern(26+i*22,28+Math.round(12*Math.sin(i*.45)));
    }
    function banner(x,c){
      B(x-2,47,16,3,ink);
      for(let i=0;i<12;i++){
        const h=31-Math.abs(i-6);
        B(x+i,50,1,h,ink);
        if(i>0&&i<11)B(x+i,51,1,h-3,i%5===0?sh(c,.25):c);
      }
      B(x+1,53,10,2,cream);B(x+1,70,10,1,cream);
      for(let j=0;j<7;j++)B(x+2+Math.abs(j-3),59+j,7-2*Math.abs(j-3),1,cream);
    }
    function marineWindow(){
      trim(40,44,128,35,'#277098');
      for(let j=0;j<5;j++)B(43,47+j*6,122,6,['#5ed2df','#42b6d6','#339ec3','#2982b8','#2b629b'][j]);
      for(let j=0;j<34;j++){
        const x=45+ri(116),y=49+ri(26);
        if(j%5)B(x,y,1,1,white);
        else {O(x,y,2,2,'#befffe');B(x-1,y-1,2,3,'#428fc4');}
      }
      for(const [x,y] of [[55,55],[66,68],[144,66],[155,56]]){
        O(x,y,4,2,'#ffac49');B(x-1,y-2,1,4,white);B(x+5,y-2,2,4,'#ffcf70');
      }
      O(96,63,18,9,'#154576');O(96,66,16,6,'#bbe8ed');O(97,62,17,6,'#386292');
      B(84,61,2,2,ink);B(84,60,1,1,white);
      for(let i=0;i<18;i++)B(110+i,60-Math.floor(i*i/42),2,7-Math.floor(i/4),'#386292');
      line(127,54,120,49,'#386292',3);line(127,54,134,51,'#386292',3);
      for(const s of [-1,1])line(94,53,94+s*4,49,'#ccffff',2);
      B(93,51,2,4,'#ccffff');
    }
    function storefrontDetail(x,w){
      if(kind==='tank')marineWindow();
      if(kind==='mart'){
        for(let j=0;j<4;j++)B(x-1,99+j*2,w+2,2,['#81d391',white,'#ffae59','#df5d43'][j]);
        trim(59,41,90,30,'#1e354d');B(62,44,84,2,'#ffae59');
        text(did==='center'?'FRESH':'OPEN 24',104,52,'#a4ffd1',2);
      }
      if(did==='academy'){
        banner(x+6,roof);banner(x+w-18,roof);
        if(kind==='piano')for(let i=0;i<18;i++){
          const a=50+6*i;
          B(a,56,5,19,white);if(i%7!==3&&i%7!==0)B(a-1,56,3,12,ink);
        }
      }
      if(kind==='flowers'||kind==='table'&&did==='green'){
        for(let i=0;i<16;i++){
          const a=x+10+9*i,h=7+ri(20);
          line(a,44,a-3,44+h,'#468058',2);
          for(let j=0;j<h;j+=4)O(a-j%8,46+j,3,2,j%8?'#9ec74c':'#56a060');
          O(a-2,44+h,2,2,ri(2)?'#ff879b':'#f3c2fa');
        }
      }
    }
    function building(){
      const x=neon?22:26+ri(3)*3,w=208-2*x;
      const masonry=old||did==='academy',c=masonry?mix(wall,roof,.36):wall;
      B(x+5,32,w+6,131,'#21294359');B(x+12,162,w-4,4,'#2129432c');
      box(x,32,w,124,c);
      if(masonry){
        for(let i=0;i<12;i++){
          B(x+2,36+i*5,w-4,1,'#602f392d');
          for(let u=x+3+6*(i%2);u<x+w-8;u+=12)B(u,36+i*5,1,5,'#602f392a');
        }
      }
      if(neon){
        // 星港的燈箱、中心區的玻璃帷幕與獨立屋頂機房。
        const stage=did==='harbor',cc=stage?'#573a78':'#445a87';
        trim(x,23,w,70,cc);
        for(let i=0;i<7;i++){
          const a=x+5+22*i;
          for(let j=0;j<3;j++){
            const y=28+j*15;
            box(a,y,21,15,night&&ri(4)===1?'#ffd896':sh(roof,rnd()*.32-.18));
            B(a+2,y+2,2,11,'#9df6f970');B(a+18,y+2,1,11,'#b3d8fb60');
            B(a+3,y+11,15,2,'#30183b69');
          }
        }
        for(let i=0;i<4;i++){
          const a=x+12+ri(w-38);
          trim(a,13,22,12,'#93a1bb');for(let j=0;j<4;j++)B(a+4,15+j*2,13,1,dark);
        }
        trim(x-3,23,w+6,5,roof);B(x-2,24,w+4,1,accent);
        if(stage||kind==='screen')poster();
        if(kind==='terminal'||kind==='dome'||kind==='spire'){
          if(kind==='spire'){
            for(let i=0;i<6;i++){trim(76+3*i,44-7*i,56-6*i,10,'#536bad');B(80+3*i,47-7*i,48-6*i,2,accent);}
            B(103,0,2,12,ink);B(102,0,4,3,'#f34692');
          }else{
            O(104,50,43,35,dark);O(104,50,40,32,'#79c9ef');
            for(const r of [10,26,38])for(let i=0;i<32;i++){
              const dx=Math.floor(r*Math.sqrt(1-(i/32)**2));
              B(104-dx,50-i,2,1,dark);B(104+dx,50-i,2,1,dark);
            }
            for(let y=48;y<76;y+=9)B(68,y,72,3,dark);
            if(kind==='terminal')clock(104,51,14);
            else {
              O(104,49,24,26,'#25255a');
              for(let j=0;j<26;j++)B(89+ri(30),30+ri(39),1,2,'#aefaff');
              for(const s of [-1,1])line(104,53,104+9*s,68,cream,2);
              line(91,56,115,38,'#7cd4ee',6);line(110,38,117,47,ink,3);
              line(111,37,118,46,white,2);
            }
          }
        }
        for(const a of [x,x+w-6]){trim(a,23,6,114,dark);B(a+2,27,2,64,accent);}
      }else{
        // 住宅街陽台、學院拱窗、舊巷瓦頂和海堤小屋。
        for(let i=0;i<4;i++){
          const a=x+10+i*Math.floor((w-12)/4);
          const color=night&&ri(2)?'#ffd57d':coast?'#76c5dc':'#92b7c9';
          if(did==='academy'){O(a+11,56,13,12,dark);O(a+11,56,11,10,color);}
          sash(a,51,23,23,color);
          if(old||did==='green')pots(a-1,78,25);
          if(coast){B(a-4,51,4,23,roof);B(a+23,51,4,23,roof);}
        }
        if(old){
          for(let a=x+3;a<x+w;a+=7)B(a,68,2,10,dark);
          B(x,68,w,2,dark);
        }
        if(kind==='columns'||kind==='hotel'||kind==='terminal'){
          trim(x-5,32,w+10,9,roof);
          for(let i=0;i<25;i++){
            B(104-i*3,8+i,i*6+2,1,dark);
            if(i>=6)B(104-(i-6)*3,8+i,(i-6)*6,1,cream);
          }
          for(let j=0;j<5;j++)trim(x+2+j*Math.floor((w-8)/4),41,6,39,white);
          clock(104,29,8);
        }else{
          trim(x+26,5,14,24,sh(roof,-.18));trim(x+24,4,18,6,ice?white:roof);
          pitched(x-4,w+8,42,roof);
          if(!old){
            trim(91,24,26,21,cream);sash(96,26,16,15,'#9adbea');
            for(let i=0;i<13;i++){B(103-i,10+i,3+i*2,1,ink);if(i>3)B(106-i,10+i,2*i-4,1,cream);}
          }
        }
      }
      shopfront(x,w);storefrontDetail(x,w);
      if(id==='records')poster();
      if(kind==='cross'){
        box(92,25,24,24,white);B(101,28,6,18,'#ef4752');B(95,34,18,6,'#ef4752');
      }
      if(kind==='glass'){
        for(let i=0;i<62;i++){
          const r=Math.round(73*Math.sqrt(1-(i/62)**2));
          B(104-r,91-i,2*r,1,i%16<2?dark:'#67bdb5');
          for(let j=-4;j<=4;j++)B(104+Math.round(j*r/4),91-i,2,1,'#caffec');
        }
        for(let j=0;j<13;j++){
          const a=50+9*j,r=7+ri(8);
          O(a,76,7,r,'#2c7660');O(a,73,6,r-2,j%2?'#51a471':'#85c55a');
          line(a,76,a-1,77-r,'#d3ea84');
          for(let k=0;k<3;k++)O(a+ri(9)-4,74-ri(r),1,2,j%2?'#f79888':'#ffd17a');
        }
        for(let x=45;x<167;x+=23)B(x,58,1,19,'#dbffffa2');
      }
      if(old){
        for(const a of [x+6,x+w-6]){
          for(let y=94;y<144;y+=21)lantern(a,y);
        }
      }else if(neon){
        const a=x+w-9;
        trim(a,46,18,44,dark);
        for(let j=0;j<4;j++){B(a+3,51+j*9,11,1,accent);B(a+4+j*2,49+j*9,2,6,accent);}
      }
      sign(78,neon?'#131731':dark,neon||kind==='film');
      if(!neon){pots(x-2,156,24);pots(x+w-19,156,22);}
      else sprite('vending',x+1,125,17,31,seed%2?'#e76d72':'#65cbf6');
    }
    function lantern(x,y){
      B(x-1,y-10,2,24,ink);O(x,y,7,9,dark);O(x,y,6,8,'#f1404c');
      B(x-4,y-4,2,7,'#ff8963');B(x-3,y-7,7,2,cream);B(x-3,y+5,7,2,cream);
      B(x,y+10,2,5,'#ffb750');
    }
    function clock(x,y,r){
      O(x,y,r+2,r+2,ink);O(x,y,r,r,cream);
      for(let j=0;j<12;j++){
        const a=Math.PI*j/6;
        B(x+Math.round((r-2)*Math.sin(a)),y+Math.round((r-2)*Math.cos(a)),1,2,dark);
      }
      lot.clock={x,y,r};
    }
    // 海堤連續的潮線使用世界座標，棧橋沿著可通行的南北向巷道延伸。
    function bay(){
      const tones=['#276998','#2e80ae','#328eb9','#3caacc','#45bfd2','#6fdbda'];
      for(let x=0;x<W;x++){
        const t=lot.left+x;
        const edge=102+Math.floor(7*Math.sin(t/27)+2*Math.cos(t/6)+2*Math.sin(t/9));
        B(x,edge,1,156-edge,'#ffdf9f');
        B(x,edge,1,8,'#eab778');B(x,edge,1,4,'#fff8d8');
        for(let i=0;i<tones.length;i++){
          const y=16+Math.floor((edge-16)*i/6);
          B(x,y,1,edge-y,tones[i]);
        }
        B(x,edge-5,1,5,'#adf2df');
        if(ri(3))B(x,edge-9,1,2,'#fbfbe3');
      }
      for(let j=0;j<230;j++){
        const a=16+ri(169),b=19+ri(75);
        B(a,b,ri(7)+1,1,j%3?'#d8ffff88':'#15588075');
        if(j%12===0)B(a+1,b-1,2,3,'#edfff7');
      }
      for(let j=0;j<90;j++)B(17+ri(173),118+ri(36),ri(3)+1,1,j%2?'#b5795266':'#fffbe5');
      for(const x of [0,W-16]){
        B(x,16,16,140,'#784954');
        for(let y=16;y<156;y+=5){
          B(x,y,16,4,ri(2)?'#bc8256':'#dca467');B(x,y,16,1,'#fce3a6');
          B(x+2,y+2,1,1,dark);B(x+12,y+2,1,1,dark);
        }
        const a=x===0?16:x-2;
        for(let y=27;y<153;y+=31){
          if(y>27){
            line(a,y-13,a+2,y-26,'#fff1bf',2);line(a+2,y-26,a,y-43,'#fff1bf',2);
          }
          box(a-2,y-13,6,17,'#9a644c');B(a-1,y-9,4,4,'#f8dfb5');O(a+1,y-13,3,2,'#fad28d');
        }
      }
      for(let j=0;j<4;j++){
        const x=30+ri(144),y=117+ri(36);
        O(x,y,4,2,'#d19a67');O(x,y-1,3,2,j%2?'#fff3d9':'#fc937e');B(x,y-3,1,3,white);
      }
      for(let i=0;i<3;i++){
        const a=26+ri(150),b=26+ri(24);
        for(const s of [-1,1])line(a,b,a+s*5,b-3,white,2);
      }
      if(!kind||kind==='shore'){
        const a=45+ri(113),b=46+ri(27);
        O(a,b+4,22,3,'#14548376');O(a,b,18,4,cream);B(a-12,b+1,25,3,'#e75348');
        B(a,b-34,2,33,ink);
        for(let j=0;j<26;j++){
          B(a+2,b-33+j,1+Math.floor(j*.48),1,j%10<3?'#ff9274':white);
          B(a-1-Math.floor(j*.54),b-30+j,1+Math.floor(j*.54),1,'#ffd068');
        }
      }
    }
    function holoCourt(){
      trim(15,15,178,141,'#363866');
      for(let y=18;y<151;y+=9)for(let x=17;x<190;x+=16)B(x,y,15,8,ri(3)?'#424e77':'#485889');
      for(const side of [-1,1]){
        for(let j=0;j<4;j++){
          const a=104+side*(70-4*j),b=45+j*11;
          const tint=j%2?'#5393c9':accent;
          B(a,18,1,b-18,tint);line(a,b,a-side*30,b+21,tint);
          B(a-side*30-1,b+20,3,3,cream);
        }
        for(let j=0;j<2;j++){
          const x=104+side*65,y=102-j*45;
          trim(x-10,y-5,21,8,'#677fb1');trim(x-5,y-37,11,33,ink);
          B(x-2,y-34,5,26,accent);B(x,y-34,2,26,white);
        }
      }
      for(let j=0;j<4;j++)O(104,114,71-4*j,27-3*j,['#202444',accent,'#414b7f','#212a57'][j]);
    }
    function lawn(){
      const turf=ice?'#e2eef1':autumn?'#cead67':'#8fc56d';
      trim(15,15,178,141,sh(paving,-.12));B(18,18,172,135,turf);
      for(let j=0;j<240;j++)B(20+ri(164),20+ri(130),3,1,j%3?'#173b5629':'#ffefae80');
      for(let i=0;i<6;i++){trim(90,103+i*9,28,9,'#e8cca4');B(104,104+i*9,1,6,'#976747');}
      for(const x of [22,136]){
        trim(x,30,49,101,'#71994c');
        for(let j=0;j<22;j++){
          const a=x+4+ri(40),b=35+ri(90);
          B(a,b,2,4,'#466c44');O(a,b,2,2,[white,'#ff9e84','#fdea72'][j%3]);
        }
        tree(x+17,86,18);tree(x+21,118,15);
      }
    }
    function landmark(){
      if(coast)bay();
      else if(kind==='holo')holoCourt();
      else if(kind!=='market')lawn();
      switch(kind){
        case 'holo':
          for(let j=0;j<4;j++){
            O(104,135-6*j,57-6*j,12,dark);
            O(104,132-6*j,55-6*j,10,j%2?'#5be9f0':'#4958a2');
          }
          for(let i=0;i<48;i++){
            const r=24-Math.abs(24-i);
            B(104-r,31+i,2*r,1,i%3?'#4ad8f5':'#a2f8ff');
            B(104,31+i,r,1,i%3?'#537dea':'#b8d9ff');
          }
          for(let j=0;j<5;j++)B(86-j*3,83+j*6,36+j*6,2,'#c0ffff');
          for(const x of [54,149])sprite('kiosk',x-7,106,14,37,roof);
          break;
        case 'market':
          B(16,18,176,134,'#594458');
          for(let j=0;j<17;j++)for(let x=18;x<186;x+=12)B(x,18+j*8,11,7,ri(2)?'#876976':'#765768');
          for(let j=0;j<5;j++)B(87,62+j*15,31,2,'#efad727a');
          stalls();
          break;
        case 'clock':
          trim(77,66,54,78,'#a64e41');sash(88,100,32,36,glow);
          for(let y=71;y<136;y+=6)for(const x of [80,124])B(x,y,5,2,'#e29c72');
          trim(83,36,42,60,'#e9af78');
          for(const x of [84,119])trim(x,43,5,48,cream);
          trim(79,90,50,7,'#ffe5ac');trim(75,96,58,4,roof);
          for(let x=91;x<118;x+=5)B(x,81,2,6,roof);
          clock(104,61,15);
          for(let i=0;i<33;i++){const r=2+Math.round(i*.74);B(104-r,i+6,r*2,1,i%6===0?'#749ca3':'#355572');}
          trim(78,38,52,6,roof);B(102,1,4,8,'#f2c858');
          sprite('bench',24,133,39,17,'#a15f40');sprite('bench',145,133,39,17,'#a15f40');
          break;
        case 'fountain':
          O(104,108,57,27,sh(paving,-.4));O(104,104,55,25,'#ffe7bd');O(104,104,50,20,'#56b9cf');
          for(let j=0;j<67;j++){
            const a=ri(82)-41,b=ri(29)-14;
            if(a*a+6*b*b<2048)B(104+a,105+b,2+ri(6),1,ri(2)?'#a2e7df':'#388cb4');
          }
          for(const s of [-1,1])for(let i=0;i<=37;i++){
            B(104+s*i,66+Math.round((i-15)**2/13),3,6,'#bff8ff');
          }
          trim(97,62,14,46,'#ede0c4');O(104,65,24,7,'#a37e69');O(104,62,24,6,cream);O(104,61,21,4,'#62c5d8');
          B(99,69,3,37,white);B(108,70,2,36,'#987755');
          trim(92,104,24,5,'#e7bc85');trim(88,109,32,4,cream);
          B(102,37,4,25,'#f1fcff');O(104,36,4,5,'#90e4f9');
          break;
        case 'light':
          for(let i=0;i<79;i++){
            const r=12+Math.floor(i/9);
            B(104-r,49+i,r*2,1,ink);B(106-r,49+i,2*r-4,1,Math.floor(i/16)%2?'#e55a4d':'#fffadc');B(98+r,49+i,5,1,'#4d2a5259');
          }
          trim(82,45,44,6,roof);trim(88,23,32,22,'#ffcd57');
          for(let x=91;x<120;x+=8)B(x,24,2,20,dark);
          for(let i=0;i<17;i++)B(102-i,6+i,i*2+4,1,'#ad3549');
          box(98,107,12,20,dark);sprite('boat',124,57,56,25,roof);
          for(const x of [51,61,136,148,123,74,86,41]){
            const y=118+ri(12);
            O(x,y,10,6,'#435977');O(x,y-2,9,5,'#81959f');B(x-5,y-5,10,2,'#bed1cb');
          }
          for(let i=0;i<3;i++)trim(92-i*3,126+2*i,24+i*6,3,cream);
          break;
        case 'wheel':
          for(const x of [75,131])line(x,141,104,75,ink,5);
          for(let i=0;i<12;i++){
            const a=i*Math.PI/6,u=104+Math.round(52*Math.cos(a)),b=74+Math.round(52*Math.sin(a));
            const c=a+Math.PI/6;
            line(104,74,u,b,cream,2);line(u,b,104+Math.round(52*Math.cos(c)),74+Math.round(52*Math.sin(c)),dark,3);
            trim(u-7,b,15,12,i%2?'#ff556a':'#ffc84e');B(u-4,b+2,9,4,white);
          }
          O(104,75,10,10,dark);O(104,75,6,6,cream);
          break;
        case 'pier':case 'boat':
          for(let j=0;j<6;j++)trim(79+j*8,49,8,95,'#b67150');
          for(const a of [75,129])for(let y=44;y<135;y+=30){B(a,y,5,20,dark);O(a+2,y,3,2,cream);}
          sprite('boat',24,44,49,30,white);sprite('boat',133,64,53,32,roof);
          sprite('anchor',48,103,23,31,roof);
          break;
        case 'dog':sprite('doghouse',75,67,59,48,'#c06849');sprite('swing',35,107,42,35,roof);break;
        case 'hoop':sprite('hoop',80,25,43,88,roof);sprite('slide',126,82,42,51,roof);break;
        default:
          if(!coast){tree(98,77,21);sprite('bench',72,109,57,25,'#bd7846');}
          else if(lot.col%3===0){
            sprite('boat',108,76,55,24,roof);
            for(let j=0;j<3;j++)sprite('surfboard',42+20*j,86,17,58,[white,roof,'#ff927e'][j]);
            sprite('deckchair',127,114,42,24,cream);
          }else{
            sprite('umbrella',41,73,55,57,roof);sprite('deckchair',86,111,42,24,white);
            if(lot.col%3===1)sprite('surfboard',149,80,19,60,roof);
            else sprite('umbrella',127,76,48,56,'#ff8469');
          }
      }
      if(v&&kind!=='market')sign(133,dark);
    }
    pavement();
    if(!v||['holo','market','clock','fountain','light','wheel','pier','boat','dog','hoop','shore'].includes(kind))landmark();
    else building();
    if(!coast&&seed%3!==0)tree(25,163,13);
    else pots(21,163,28);
    if(!coast&&seed%3===0)tree(177,161,15);
    else pots(157,164,29);
    lamp(184,171);
    if(!open&&v){
      trim(86,118,36,36,'#696787');
      for(let i=0;i<7;i++)B(88,120+i*5,32,1,'#333952');
      box(93,130,22,10,dark);text('SHUT',104,133,cream);
    }
    return cv;
  }
  window.NeonBlocks={T,W,H,width,height,districts,zone,city,free,paint,themes};
})();
