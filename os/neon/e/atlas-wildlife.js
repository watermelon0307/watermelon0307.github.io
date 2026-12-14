// 風谷生態攝影。只記錄構圖與拍攝條件，重開圖鑑時用同一份像素圖重繪。
(() => {
  'use strict';
  const animals=[
    {name:'雪耳兔',color:'#faf1dc',shade:'#f4aebe',note:'跑過果樹下的草叢，停下來聽風聲。',art:[
      '..##..##.....','..#o#.#o#....','..#o#.#o#....','..#o#.#o#....','..#oo#oo#....','.#ooooooo#...','#oooooooo#...',
      '#o#ooo#ooo##.','#o#ooo#ooooo#','#**o*oo**ooo#','.#ooooooo##o#','..##ooooo#o#.','..#oo#oooo#..','...########..']},
    {name:'赤尾狐',color:'#f7843d',shade:'#fff7c6',note:'入夜後沿著果園石徑散步，尾巴尖像盞小燈。',art:[
      '.#.....#.......','.#o#..#o#......','.#oo##oo#....##','.#oooooo#...#*#','#oooooooo#.#**#','#o#oooo#o##**o#',
      '#*#oooo#*#oooo#','.#**#***#oooo#.','..#****ooooo#..','..#o**oooo##...','..#oo#o##o#....','..###.##.##....']},
    {name:'晴空鳳蝶',color:'#21cbf1',shade:'#f8ffff',note:'張開雙翼時，翅膀的藍色幾乎和瀑布融在一起。',art:[
      '###.........###','#**##.#.#.##**#','#*ooo#.#.#ooo*#','#oo*oo###oo*oo#','.#oo*oo#oo*oo#.','..#####o#####..',
      '..#**oo#oo**#..','.#*ooo###ooo*#.','.#ooo#.#.#ooo#.','..#o#.....#o#..','...#.......#...']},
    {name:'月紋梟',color:'#b69fe5',shade:'#ffe68e',note:'守在鈴蘭花叢旁，兩隻眼睛映著月色。',art:[
      '.#.........#.','.#o#######o#.','.#ooooooooo#.','#o***ooo***o#','#**#**o**#**#','#**#**o**#**#','#o***o*o***o#',
      '#ooooo*ooooo#','#oo#ooooo#oo#','#oo#*o*o*#oo#','.#o#ooooo#o#.','..#########..','...**...**...']},
    {name:'橘鉗蟹',color:'#ff664b',shade:'#ffde8d',note:'退潮後的第一批訪客，喜歡躲在彩色海玻璃旁。',art:[
      '.#.#..#...#..#.#.','#o*o#.#...#.#o*o#','#ooo#.#####.#ooo#','.###.#ooooo#.###.','..#o#ooooooo#o#..',
      '...#oo#ooo#oo#...','..##ooooooooo##..','.#oo#*******#oo#.','#..#o#######o#..#','..#...#...#...#..']},
    {name:'星砂海龜',color:'#69c477',shade:'#e4fdb5',note:'踏著碎浪回到淺灘，背甲有星星一樣的亮點。',art:[
      '.......####.....','.....##o*oo##...','....#*ooo*ooo#..','...#oo*o*ooo*o#.','###o*oooo*o*oo#.',
      '#**#oo*o*oooo*##','#*#*#*********#.', '#***o#########..','.####o#...#oo#..','...#oo#....###..','....##..........']}
  ];
  const index=(site,m)=>(site-1)*2+Number(m<360||m>=1020);
  const width=224,height=122;
  function scene(id,wx){
    const layer=NeonAtlasArt.layer(width,height,id+27);
    const {g,rnd,box,oval,line,pine,tree}=layer;
    const night=id%2===1,site=Math.floor(id/2);
    box(0,0,width,height,night?'#222c65':'#7ed7ff');
    oval(174,20,12,12,night?'#fff6c8':'#ffeb97');
    if(night)for(let i=0;i<56;i++)box(rnd()*224,rnd()*43,1,1,'#fffad2');
    for(let i=0;i<11;i++)oval(i*24,53,32,10+rnd()*23|0,night?'#353d73':'#88adc0');
    box(0,47,width,75,'#58b8ce');
    for(let i=0;i<150;i++)box(rnd()*224,47+rnd()*65,6,1,i%3?'#217ca8':'#b1eeed');
    if(site===2){
      for(let i=0;i<width;i++){
        const y=78+Math.round(Math.sin(i*.055)*4);
        box(i,y,1,50,'#ffe3a6');box(i,y,1,2,'#edfced');
      }
      for(let i=0;i<13;i++){
        const x=i*18,y=99+rnd()*18;
        oval(x,y,7,4,'#807697');oval(x-1,y-2,6,3,'#b7aec2');
      }
    }else{
      box(0,55,width,68,'#87c653');
      for(let i=0;i<14;i++){
        const x=i*18,y=55+(rnd()*13|0);
        if(site===0){
          tree(x,y,15);
          for(let j=0;j<6;j++)oval(x-10+22*rnd(),y-11-25*rnd(),2,2,'#e34247');
        }else if(x<85||x>140)pine(x,y,16);
      }
      if(site===1){
        for(let i=0;i<11;i++){
          const x=90+i*4;box(x,19,4,48,['#4dcced','#b5f2ff','#8ed9ff'][i%3]);
          oval(x,67,10,4,'#e5ffee');
        }
        oval(110,73,37,5,'#50b3cc');
      }
      for(let i=0;i<100;i++){
        const x=rnd()*224,y=67+rnd()*56;
        line(x,y,x-2,y-4,'#418252');
        if(i%2)box(x-3,y-5,3,3,i%3?'#fef6be':'#f78ac4');
      }
    }
    if(night)box(0,0,width,height,'#15165777');
    if(wx==='fog')box(0,0,width,height,'#d5dbf949');
    if(wx==='rain')for(let i=0;i<97;i++){const x=rnd()*224,y=rnd()*122;line(x,y,x-1,y+4,'#ebfcff8c');}
    return layer;
  }
  function paint(layer,id,x,y){
    const {art,color,shade}=animals[id];
    layer.oval(x,y+art.length,15,3,'#0e244969');
    for(let j=0;j<art.length;j++)for(let i=0;i<art[j].length;i++){
      const c=art[j][i];
      if(c!=='.')layer.box(x+2*i-art[0].length,y+2*j-art.length,2,2,c==='#'?'#262144':c==='*'?shade:color);
    }
  }
  function photo(id,shot){
    const layer=scene(id,shot.wx);
    paint(layer,id,shot.x,shot.y);
    return layer.cv;
  }
  function focus(id,wx,reduced){
    const base=scene(id,wx).cv,layer=NeonAtlasArt.layer(width,height,1);
    const {cv,g,box}=layer;
    cv.tabIndex=0;cv.className='na-lens';cv.setAttribute('aria-label','點選動物或用方向鍵移動取景框');
    let a=112,b=61,x=55,y=80;
    const began=performance.now();
    function move(u,v){
      a=Math.max(17,Math.min(width-17,Math.round(u)));
      b=Math.max(17,Math.min(height-17,Math.round(v)));
      draw();
    }
    cv.onpointerdown=e=>{
      const r=cv.getBoundingClientRect();
      move((e.clientX-r.left)*width/r.width,(e.clientY-r.top)*height/r.height);
    };
    cv.onkeydown=e=>{
      const d={ArrowUp:[0,-6],ArrowDown:[0,6],ArrowLeft:[-6,0],ArrowRight:[6,0]}[e.key];
      if(d){e.preventDefault();move(a+d[0],b+d[1]);}
    };
    const ready=()=>Math.abs(a-x)<=14&&Math.abs(b-y)<=14;
    function draw(){
      g.drawImage(base,0,0);
      paint(layer,id,x,y);
      const c=ready()?'#74ffb1':'#fff';
      for(const i of [-1,1])for(const j of [-1,1]){
        box(a+i*19,b+j*19,-i*9,-j*2,c);
        box(a+i*19,b+j*19,-i*2,-j*9,c);
      }
      box(a-1,b-1,2,2,c);
    }
    let last=0;
    function tick(now){
      if(!cv.isConnected)return;
      if(now-last>=66&&!document.hidden){
        last=now;
        const t=(now-began)/1000;
        x=Math.round(112-59*Math.cos(t*.49));
        y=Math.round((id===2?57:80)+4*Math.sin(t*3));
        draw();
      }
      requestAnimationFrame(tick);
    }
    draw();
    if(!reduced)requestAnimationFrame(tick);
    return {cv,snap:()=>ready()?{x,y,wx}:null};
  }
  window.NeonWildlife={animals,index,photo,focus};
})();
