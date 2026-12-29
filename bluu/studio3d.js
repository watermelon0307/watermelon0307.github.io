'use strict';
/* 同一隻布嚕、同一份家具網格。所有穿搭色彩都在綁定座標取樣。 */
const CLOTHBOOK={
 rain:['檸檬雨衣','#f4bc47','#ffffef',1,.56],
 stars:['星星睡衣','#808bdb','#fff1af',2,.04],
 garden:['野花工作服','#78b498','#fffbed',3,.15],
 magic:['月光披肩','#6359aa','#ffde84',4,.21],
 berry:['草莓牛奶衫','#eb6575','#fff1c6',5,.12],
 chef:['奶油圍裙','#e89374','#fff7db',7,.15],
 sailor:['水手條紋衫','#508dc0','#fffdfa',6,.2],
 hike:['蜂蜜探險服','#bf8351','#fff4ce',1,.27],
 snow:['雪花針織衫','#7faac8','#fffdfa',2,.1],
 tea:['杏桃花背心','#f3a4a1','#fff3f0',3,.05],
 polar:['薄荷羊毛衫','#55abae','#d8f0f1',6,.05],
 holly:['冬青絨衫','#bf4c51','#ffdf8e',2,.13],
 rail:['星空站長服','#34588c','#ffce73',1,.21],
 helper:['奶白照護服','#e8f6ff','#74aecc',7,.12],
 sport:['蘇打運動衫','#539ddb','#baf0ec',6,.22]
};
const LOOKBOOK=[
 ['classic','原味布嚕','classic',{},'sig_wave','hello','保留水藍色毛皮、深藍垂耳和奶白色小肚皮。'],
 ['duck','雨天小鴨','rain',{hat:'duckHat',coat:'rain'},'w_rain','honk','檸檬黃雨衣上縫著小圓扣，帽簷是一張小鴨嘴。'],
 ['night','星星睡衣布嚕','cloud',{hat:'sleepcap',coat:'stars',neck:'bow'},'sig_cloud','yawn','戴好小睡帽，抱住一朵雲。'],
 ['garden','森林園丁','forest',{coat:'garden',hat:'straw',back:'backpack'},'zen_scent','sniff','小花佈滿工作服，背包裡裝著今天看到的種子。'],
 ['mage','月光魔法師','moon',{coat:'magic',hat:'moonHat',neck:'bow'},'sig_soda','shine','帽尖掛著星星，胸前藏著一彎月亮。'],
 ['berry','草莓小布嚕','berry',{coat:'berry',hat:'berryHat'},'sig_bounce','pop','草莓小帽上有一圈新鮮綠葉。'],
 ['chef','布嚕大廚','cheese',{coat:'chef',hat:'chefhat',neck:'bow'},'sig_tilt','clink','戴上奶油色高帽，準備和芝芝一起料理。'],
 ['sailor','海風水手','rain',{coat:'sailor',hat:'picnicHat',neck:'bow'},'trip_shell','bark','帶著藍白條紋和一枚貝殼，出發去海邊。'],
 ['acorn','橡實探險家','forest',{hat:'acornHat',coat:'hike',back:'backpack'},'trip_autumn','rustle','橡實小帽和旅行背包，最適合在林間撿落葉。'],
 ['snow','初雪小狗','cloud',{coat:'snow',neck:'scarf'},'w_snow','purr','鬆鬆圍巾接住飄落的小雪花。'],
 ['floral','杏桃花茶會','berry',{coat:'tea',hat:'crown'},'sig_tilt','giggle','花圈與杏桃粉花背心，像一杯剛泡好的花茶。'],
 ['sprout','薄荷小芽','forest',{coat:'polar',hat:'sproutHat',face:'glasses'},'lookaround','hm','圓眼鏡上方冒出了兩片嫩葉。'],
 ['santa','冬青小郵差','winter',{coat:'holly',hat:'santa',back:'backpack'},'trip_letter','ding','把節日明信片裝進背包，從小屋出發。'],
 ['train','星空列車長','moon',{coat:'rail',hat:'railHat',neck:'bow'},'care_time','tick','金色帽章和深藍外套，陪著晚安列車穿過星空。'],
 ['nurse','棉花小幫手','cheese',{hat:'nurse',coat:'helper'},'care_cool','ok','帶著涼涼的小袋子和棉白色圍裙。'],
 ['sport','蘇打教練','classic',{coat:'sport',hat:'sportsBand'},'co_wave','boing','薄荷藍細條紋搭配軟棉頭帶。']
];
const BluuStudio=window.BluuStudio={
 // 試穿動作的預覽幀與角度。App 與圖鑑縮圖產生器使用同一份順序。
 fitGallery:[
  ['toy_disc','接飛盤',127,12,.11],['care_towel','擦乾小爪',69,16,.17],['h_sleep','抱枕頭',142,25,.04],['care_time','拿鬧鐘',145,-20],
  ['trip_atlas','讀手冊',162,23,.13],['trip_letter','明信片',139,6,.04],['tool_plane','紙飛機',94,-15],['toy_hide','躲進紙箱',161,18],
  ['sig_wave','揮爪',61,8],['mv_side','側彎',75,0],['t_highfive','擊掌',68,-18],['co_chair','椅上伸展',60,28],
  ['co_reach','舒展',109,5],['sig_spin','轉圈',46,8,.08],['sig_bounce','彈跳',49,-11],['mini_roll','翻身',82,60,.34],
  ['stand2','站立',27,-12],['sit','坐下',26,14],['stand','四足',26,-36],['lie','趴下',26,25,.07],
  ['paws_fold','交疊',105,-11,.08],['h_meditate','冥想',160,9],['scratch_ear','抓耳朵',96,-14],['learn_type','打字',109,19,.05]
 ],
 current:null,isolated:false,objectOnly:false,active:false,loop:false,paused:false,rate:1,
 items:new Map(),startClock:0,
 build(mkProp=mk){
  if(this.built)return;
  this.built=true;
  const prop=(id,f)=>PROPS[id]=[{m:mkProp(f)}];
  const ink='#304466',snow='#fffaf0',honey='#f4bc4f',coral='#ee7282',leaf='#78b483',denim='#385587';
  const base=(g,col,sz=1)=>{
    g.group([0,0,0],[0,0,0],q=>{
     q.lathe([0,-.015,0],[[0,0],[.228,.005],[.243,.024],[.239,.064],[.21,.129],[.16,.163],[.098,.181],[0,.19]],col,{sheen:1,seg:32});
     q.torus([0,.015,0],.224,.024,col,{sheen:1})
    },sz)
  };
  const blossom=(g,c,r=.052)=>{
    for(let j=0;j<5;j++)g.group([0,0,0],[0,0,j*72],q=>q.ball([0,r*.52,0],[r*.37,r*.57,.025],c,{seg:10}));
    g.ball([0,0,.012],r*.36,honey,{seg:12})
  };
  const star=(g,c,r=.056)=>{
    for(let j=0;j<5;j++)g.group([0,0,0],[0,0,j*72],q=>q.cap([0,r*.1,0],[0,r*.91,0],r*.437,r*.123,c,{seg:10,emi:.13}))
  };
  prop('duckHat',g=>{
    base(g,'#ffd55c',1.035);
    g.ball([0,.019,.248],[.121,.044,.109],'#ed9049',{gloss:.31});
    for(const d of [-1,1]){
      g.ball([.091*d,.089,.198],[.02,.025,.022],ink);
      g.ball([.091*d-.004,.098,.216],.005,snow,{seg:8});
      g.ball([.157*d,.05,.182],[.031,.013,.018],'#f6a091');
    }
    g.cap([0,.16,0],[.042,.227,-.024],.038,.016,'#f6bd42')
  });
  prop('berryHat',g=>{
    base(g,'#ef6276',1.05);
    for(let i=0;i<8;i++)g.group([0,.187,0],[0,45*i,0],q=>{
      q.ball([0,-.006,.071],[.042,.015,.092],i%2?leaf:'#92c57a',{rot:[13,0,0]});
      for(let h=0;h<2;h++)q.group([0,0,0],[0,h*21,0],b=>b.ball([0,h?-.12:-.064,h?.237:.204],[.011,.017,.009],'#fff0c5',{seg:10}))
    });
    g.cap([0,.182,0],[.019,.247,0],.018,.013,'#6ca768')
  });
  prop('moonHat',g=>{
    g.lathe([0,-.012,0],[[0,0],[.302,0],[.316,.015],[.31,.036],[.202,.049],[.161,.075],[.13,.146],[.069,.291],[.034,.344],[0,.371]],'#6357a0',{sheen:.89,seg:40});
    g.torus([0,.075,0],.162,.017,honey);
    g.group([0,.115,.15],[0,0,8],q=>star(q,'#ffd775',.061));
    g.ball([0,.377,0],.029,honey)
  });
  prop('railHat',g=>{
    g.lathe([0,-.02,0],[[0,0],[.2,0],[.248,.028],[.246,.082],[.288,.128],[.286,.154],[.25,.191],[.161,.216],[0,.224]],denim);
    g.torus([0,.064,0],.239,.011,honey);
    g.ball([0,.011,.189],[.232,.021,.163],'#293958');
    g.ball([0,.116,.277],[.054,.054,.023],honey);
    g.group([0,.115,.294],[0,0,0],q=>star(q,snow,.037))
  });
  prop('sproutHat',g=>{
    g.cap([0,-.009,0],[0,.19,0],.017,.012,leaf);
    for(const d of [-1,1])g.ball([.102*d,.211,0],[.127,.054,.083],d>0?'#91c56f':leaf,{rot:[10,0,d*24]})
  });
  prop('picnicHat',g=>{
    base(g,snow);g.torus([0,.046,0],.23,.017,'#6592c7');
    g.group([.075,.1,.207],[0,19,0],q=>star(q,honey))
  });
  prop('acornHat',g=>{
    base(g,'#ca8547');
    g.torus([0,.066,0],.224,.022,'#aa6d40');
    g.cap([0,.156,0],[.046,.247,0],.029,.023,'#9b6539');
    g.ball([.097,.213,.02],[.082,.028,.022],leaf,{rot:[0,0,8]});
    g.group([-.101,.075,.217],[0,-24,0],q=>blossom(q,snow,.046))
  });
  this.plinth=mkProp(g=>{
    g.cyl([0,-.188,0],.922,.965,.16,.065,'#93badf',{seg:64});
    g.cyl([0,-.09,0],.976,.948,.089,.034,'#fff7e7',{seg:64});
    g.torus([0,-.001,0],.862,.007,'#e7c88d',{seg:64});
    for(let i=0;i<16;i++){
      g.group([0,0,0],[0,22.5*i,0],q=>q.ball([0,-.121,.944],[.021,.021,.017],i%2?snow:'#ffd693',{seg:10}))
    }
    for(const d of [-1,1])g.group([0,0,0],[0,34*d,0],q=>{
      q.ball([0,.001,.724],[.055,.005,.04],'#efc98e');
      for(let i=-1;i<=1;i++)q.ball([i*.05,.002,.647+Math.abs(i)*.014],[.018,.005,.024],'#efc98e',{seg:9})
    })
  });
  this.ground=mkProp(g=>g.cyl([0,-.285,0],22,22,.102,.009,'#d5e8f8',{seg:28}));
  this.ball=mkProp(g=>g.ball([0,0,0],.08,snow,{seg:16}));
  this.spark=mkProp(g=>star(g,'#ffcd60',.066));
  poseParts();
  for(const n of HOME.nodes){
    if(!n.piece)continue;
    const id='room_'+n.piece;
    const list=this.items.get(id)||[];list.push({...n,w:new Float32Array(n.w)});
    this.items.set(id,list)
  }
  this.pedestal=mkProp(g=>{
    g.lathe([0,0,0],[[0,0],[.195,.002],[.21,.012],[.21,.037],[.162,.052],[.139,.207],[.197,.225],[.208,.236],[.204,.255],[0,.255]],'#f2d5ac',{seg:36});
    g.torus([0,.236,0],.201,.009,'#fff6dc',{seg:32});
    g.cyl([0,.26,0],.199,.197,.009,.004,'#ffecc7')
  });
  this.plantModels(prop,blossom);
  for(const [key,parts] of Object.entries(PROPS)){
    if(parts.some(p=>p.skin))continue;
    this.items.set(key,parts.map(p=>({...p,w:M.id()})))
  }
  this.layout=new Map();
  this.ribbons={};
 },
 plantModels(prop,blossom){
   const mint='#70b786',pine='#477c66',leaf='#9ece84';
   for(const [id,c,form] of [['rosePot','#f2acae',0],['mintPot','#8ac8c8',1],['berryPot','#f7cc8e',2],['palmPot','#8da8db',3],['bonsai','#9cd2ae',4]]){
     prop(id,g=>{
       g.lathe([0,0,0],[[0,0],[.12,.002],[.15,.022],[.192,.212],[.18,.225],[.02,.218],[0,.21]],c);
       g.torus([0,.212,0],.181,.024,c);g.cyl([0,.208,0],.165,.165,.014,0,'#875e49');
       for(const d of [-1,1])g.ball([.063*d,.13,.159],.014,'#4c5c72',{seg:10});
       g.ball([0,.109,.173],[.021,.014,.01],'#fff7ed',{seg:12});
       for(let i=0;i<6;i++){
         const h=.363+(i%3)*.065;
         g.group([0,0,0],[0,i*60,0],q=>{
          if(form===4){q.cap([0,.19,0],[0,h,.089],.035,.018,'#ae825b');q.ball([0,h,.093],[.116,.105,.134],[pine,leaf,mint][i%3]);return}
          if(form<3)q.cap([0,.197,0],[0,h,.123],.013,.01,mint);
          q.ball([0,.32,.122],[.066,.032,.122],i%2?leaf:mint,{rot:[form===3?-55:-22,0,8]});
          if(form===0)q.group([0,h,.133],[-18,0,0],r=>blossom(r,i%2?'#ff95b7':'#fff4f1',.07));
          if(form===1||form===3)q.ball([0,h,.078],[.069,.145,.034],i%2?mint:pine,{rot:[19,0,12]});
          if(form===2){q.ball([0,h-.015,.146],[.059,.077,.056],'#e96375');q.ball([0,h+.038,.15],[.063,.019,.049],pine)}
         })
       }
     })
   }
   // 隨房間擺放的桌上紀念品。每件都有封底和可繞看的背面。
   prop('islandGlobe',g=>{
    g.lathe([0,0,0],[[0,0],[.154,0],[.178,.013],[.18,.046],[.144,.077],[.079,.084],[.065,.11],[0,.113]],'#b77b55');
    g.torus([0,.05,0],.169,.009,'#f5cf75');
    g.cap([0,.08,0],[0,.18,0],.03,.023,'#efc578');
    g.tube(Array.from({length:21},(_,i)=>[.258*Math.sin(i*PI/20-.28),.394+.264*Math.cos(i*PI/20-.28),0]),.016,'#efc578',{seg:12,sm:2});
    g.group([0,.394,0],[0,0,16],q=>{
     q.ball([0,0,0],.226,'#6fb3d8',{gloss:.27,seg:34});
     for(const side of [-1,1])q.ball([0,.227*side,0],[.078,.023,.078],'#fffff2');
     for(const [x,y,a,b,c] of [[-21,-18,.104,.079,0],[-5,-30,.06,.043,1],[-31,26,.07,.086,0],[61,45,.067,.11,1],[138,0,.133,.071,1],[206,-12,.096,.102,0],[5,58,.032,.031,1],[44,-31,.054,.032,1],[-87,-12,.072,.039,1]])q.group([0,0,0],[y,x,0],u=>u.ball([0,0,.211],[a,b,.031],c?'#a2cd8b':'#75ae80'));
     for(let i=0;i<10;i++)q.group([0,0,0],[0,i*36,0],u=>u.ball([0,.022,.228],[.007,.006,.007],'#fff4d1',{seg:9}))
    })
   });
   prop('sproutLamp',g=>{
     g.cyl([0,.036,0],.185,.19,.072,.032,'#93bb85');
     g.cyl([0,.079,0],.154,.154,.043,.017,'#faeabd');
     g.ball([0,.222,0],[.166,.176,.166],'#ffe6a1',{emi:.38,seg:32});
     g.group([0,.352,0],[0,0,0],q=>{for(let i=0;i<5;i++)q.group([0,0,0],[0,72*i,0],o=>o.ball([0,0,.062],[.063,.024,.116],'#7fbc88',{rot:[18,0,0]}))});
     g.cap([.006,.343,0],[.008,.46,0],.021,.016,'#70ae7f');
     for(const d of [-1,1]){
      g.ball([d*.084,.47,0],[.106,.037,.043],d>0?'#8cc486':'#67ac79',{rot:[0,0,d*31]});
      g.ball([d*.057,.219,.157],[.014,.022,.013],'#524455');
      g.ball([d*.093,.192,.137],[.026,.013,.017],'#f9a48a')
     }
     g.ball([0,.178,.162],[.014,.012,.007],'#995242')
   });
   prop('cheeseMug',g=>{
     const c='#ffcf72';
     g.lathe([0,0,0],[[0,0],[.141,0],[.155,.012],[.171,.048],[.184,.315],[.18,.329],[.172,.332],[.16,.31],[.154,.038],[0,.027]],c,{seg:34,gloss:.4});
     g.torus([0,.316,0],.17,.014,'#fff7dd',{seg:36});
     g.cyl([0,.294,0],.166,.166,.012,.005,'#d6986b',{gloss:.4,seg:32});
     g.tube([[.138,.246,0],[.249,.254,0],[.298,.197,0],[.282,.104,0],[.206,.069,0],[.14,.102,0]],.029,c,{seg:12,sm:5});
     for(let i=0;i<9;i++)g.group([0,0,0],[0,40*i,0],q=>q.ball([0,.074+(i*5%4)*.053,.167],[.037,.036,.013],i%3?'#f7ae58':'#ffefad'));
     g.ball([.07,.308,-.046],[.059,.033,.061],'#fff5e9');
     g.box([-.064,.313,.061],[.075,.072,.065],.019,'#fff6e7',{rot:[-5,-23,14]});
     g.tube([[.074,.273,-.065],[.147,.51,-.119]],.014,'#ed8463',{seg:14})
   });
   prop('berryMacaron',g=>{
     g.cyl([0,.028,0],.243,.224,.055,.024,'#ffefd4',{seg:40});
     g.torus([0,.047,0],.224,.013,'#f7c56c');
     for(const [i,c] of ['#f27b8f','#9acaaa','#ffcc72'].entries()){
      g.group([(i-1)*.008,.118+i*.13,0],[i*2,i*30,(i-1)*2],q=>{
       q.ball([0,0,0],[.167,.048,.167],'#fff5e8');
       for(const d of [-1,1]){
        q.ball([0,.036*d,0],[.164,.042,.164],c,{seg:30});
        q.torus([0,.019*d,0],.151,.012,c);
        for(let j=0;j<19;j++)q.group([0,0,0],[0,j*360/19,0],k=>k.ball([0,.02*d,.153],.012,c,{seg:6}))
       }
      })
     }
     g.ball([0,.489,0],[.068,.075,.065],'#e5576d');
     for(let i=0;i<5;i++)g.group([0,.551,0],[0,72*i,0],q=>q.ball([0,0,.029],[.019,.012,.047],'#69af75'))
   });
   prop('cloudFrame',g=>{
     g.box([0,.03,0],[.58,.057,.245],.029,'#9bbde0');
     g.group([0,.263,0],[-6,0,0],q=>{
      q.box([0,0,0],[.492,.446,.079],.039,'#fff3dc');
      q.box([0,.002,.041],[.414,.348,.014],.008,'#73acd8');
      q.ball([.127,.092,.054],[.043,.043,.013],'#ffdd75');
      for(const d of [-1,1])q.ball([.091*d,-.117,.059],[.115,.062,.017],d>0?'#66a986':'#8ebe79');
      q.ball([-.048,.002,.073],[.092,.094,.032],'#9fd7f4');
      q.ball([-.093,.003,.094],[.038,.05,.015],'#6cadd5');
      for(const d of [-1,1]){q.ball([-.048+d*.088,.015,.079],[.029,.074,.029],'#477fa8',{rot:[0,0,27*d]});q.ball([-.048+d*.037,-.004,.106],.011,'#2b4059')}
      q.ball([-.048,-.023,.108],[.016,.011,.011],'#2b4059');
      for(let j=-2;j<=2;j++)q.ball([j*.097,.185,.012],[.080,.062+(j===0?.044:0),.043],'#f4fbff');
      q.group([.208,-.155,.046],[0,0,-5],u=>blossom(u,'#fff8f1',.056))
     })
   });
   prop('rainBoots',g=>{
     for(const d of [-1,1])g.group([d*.129,0,d*.022],[0,d*13,0],q=>{
      q.box([0,.032,.055],[.217,.064,.376],.034,'#ba774a');
      q.ball([0,.094,.129],[.11,.085,.129],'#ffbf3f');
      q.lathe([0,.014,0],[[0,.026],[.094,.026],[.097,.121],[.104,.32],[.111,.37],[.095,.385],[.086,.362],[.072,.22],[0,.185]],'#ffbf3f');
      q.torus([0,.385,0],.101,.014,'#fff6d9');q.torus([0,.336,0],.103,.012,'#f29242');
      q.cyl([0,.303,0],.091,.091,.023,.012,'#b67b48');
      for(let i=-1;i<=1;i+=2)q.ball([.043*i,.25,.091],[.011,.016,.015],'#4d525f');
      q.ball([0,.214,.103],[.06,.019,.048],'#f28943')
     })
   });
   // 小廚師芝芝。獨立的臉部、耳朵與帽子輪廓。
   prop('chizhi',g=>this.chizhi(g));
 },
 // The same shapes serve the collection and the animated kitchen helper.
 chizhi(g,part='all'){
   const fur='#f5c16f',cream='#fff1cf',ink='#4b3e48',mint='#72b99c';
   if(part==='all'||part==='body'){
     g.ball([0,.237,0],[.24,.241,.189],fur);
     g.ball([0,.223,.083],[.19,.187,.138],cream);
     for(const s of [-1,1]){
       g.ball([s*.107,.067,.088],[.106,.067,.149],fur);
       g.ball([s*.049,.328,.208],[.073,.044,.024],mint,{rot:[0,0,s*23]});
       if(part==='all')g.ball([s*.209,.253,.129],[.076,.102,.086],fur,{rot:[3,0,s*20]})
     }
   }
   if(part==='head'||part==='all'){
     const offset=part==='head'?[0,-.548,-.035]:[0,0,0];
     g.group(offset,[0,0,0],()=>{
       for(const s of [-1,1]){
         g.ball([s*.271,.696,0],[.153,.147,.081],fur);
         g.ball([s*.283,.703,.031],[.112,.108,.071],'#f69788')
       }
       g.ball([0,.548,.035],[.347,.286,.26],fur,{seg:36});
       for(const s of [-1,1]){
         if(part==='all')g.ball([s*.127,.535,.278],[.026,.034,.024],ink);
         g.ball([s*.181,.497,.261],[.044,.019,.009],'#f18e80');
         g.ball([s*.038,.484,.277],[.062,.048,.045],cream)
       }
       g.ball([0,.507,.325],[.024,.018,.018],ink);
       g.cyl([0,.795,0],.139,.142,.094,.022,cream);
       for(let i=-1;i<=1;i++)g.ball([i*.103,.911+(1-Math.abs(i))*.044,0],[.105,.094,.087],'#fffaf1')
     })
   }
   if(part==='eye'){
     g.ball([0,0,0],[.026,.034,.024],ink,{seg:12});
     g.ball([-.006,.013,.019],[.007,.009,.006],'#fffaf3',{seg:7})
   }
   if(part==='paw'){
     g.ball([0,0,0],[.076,.077,.076],fur,{seg:12});
     g.ball([0,-.016,.046],[.055,.052,.034],cream,{seg:10})
   }
 },
 dress(w,hide){
   const key=[w.coat,w.color,w.fabric,hide].join('|');
   if(key===this.dressKey)return;
   this.dressKey=key;
   const c=Object.hasOwn(CLOTHBOOK,w.coat)?CLOTHBOOK[w.coat]:null;
   if(hide||!c){W.jacket=null;return}
   const color=/^#[0-9a-f]{6}$/i.test(w.color)?w.color:c[1];
   W.jacket={key:w.coat,fabric:[...hex(color),c[3]],trim:[...hex(c[2]),({matte:.035,satin:.62})[w.fabric]??c[4]]}
 },
 bounds(key){
   if(this.layout.has(key))return this.layout.get(key);
   const list=this.items.get(key);
   if(!list?.length)return;
   const min=[Infinity,Infinity,Infinity],max=min.map(x=>-x);
   for(const p of list){
     const data=new Float32Array(p.m.buf);
     for(let i=0;i<data.length;i+=p.m.st/4){
       const v=M.pt(p.w,[data[i],data[i+1],data[i+2]]);
       for(let j=0;j<3;j++){min[j]=Math.min(min[j],v[j]);max[j]=Math.max(max[j],v[j])}
     }
   }
   const size=V.sub(max,min),center=V.lerp(min,max,.5);
   const layout={size,center,min,max,list};
   this.layout.set(key,layout);return layout
 },
 placed(key,at,scale,yaw=0,tint=null){
   const b=this.bounds(key);if(!b)return [];
   const basis=M.mul(M.trs(at,Q.y(yaw),scale),M.trs([-b.center[0],-b.min[1],-b.center[2]],Q.id()));
   return b.list.map(x=>({...x,w:M.mul(basis,x.w),tint:tint&&(!x.tex||x.piece==='rug')?tint:x.tint}))
 },
 station(z){
   // 窗台、書堆和餐桌直接承托。臥室與教室使用自己的小木座。
   const pos={living:[-.49,.521,-1.71,.386],study:[-1.51,.785,-1.01,.252],bed:[-1.125,.265,-.42,.375],gym:[-1.31,.265,-1.405,.39],kitchen:[2.67,.486,.645,.373]}[z];
   if(!pos)return;
   return {at:[pos[0]+ZONES[z].x,pos[1],pos[2]],width:pos[3],stand:['bed','gym'].includes(z)}
 },
 shelves(list){
   const z=W.zone,slot=this.ribbons[z];
   if(slot&&!this.items.has(slot))window.TableToys?.ensure(slot);
   if(!slot||!this.items.has(slot))return;
   const b=this.bounds(slot),size=Math.max(...b.size),place=this.station(z);
   if(!place)return;
   const p=place.at;
   if(Math.hypot(p[0]-W.A.root.x,p[2]-W.A.root.z)<.78)return;
   if(place.stand)list.push({m:this.pedestal,w:M.trs([p[0],0,p[2]],Q.id())});
   list.push(...this.placed(slot,p,place.width/size,p[0]>ZONES[z].x?-.24:.24))
 },

 snapshot(){
   if(this.saved)return;
   // 從圖鑑深層連結開機時，小屋可能尚未畫過一幀。先為還原後
   // 要穿衣的原角色建立骨架與頭部座標，不推進小屋的行為佇列。
   if(!W.A.rig.qh){W.A.update(1/60);W.stepProps(1/60)}
   const save=(object,keys)=>Object.fromEntries(keys.split(' ').map(k=>[k,object[k]]));
   this.saved={
     w:save(W,'A weather scene zone env props req icons pts outfit tod todAuto zm zmT free orbit snap goal fade fadeT cutFn cutT partT nightSession dreamStage bones chef playing partyT party time tvOn tvBlank jacket gazeT oy'),
     brain:save(Brain,'A mode cur attn place label moodHold tune energy ck kk ckNew kkNew gl glT log onDress onSay onZone onChange lookAt idle pause layer'),
     parts:Object.entries(HOME.parts).map(([id,n])=>[id,n.r.slice(),n.s,n.at.slice()]),
     tune:Snd.tune
   };
   Brain.cur=null;Brain.log=[];Brain.onDress=Brain.onSay=Brain.onZone=Brain.onChange=null;
   Snd.music(null)
 },
 exit(){
   this.floating=false;
   if(!this.saved)return;
   this.active=false;this.isolated=false;this.current=null;this.paused=false;this.queue=null;this.completed=null;
   Brain.stop();W.exhibit=null;
   Object.assign(W,this.saved.w);Object.assign(Brain,this.saved.brain);
   for(const [key,r,s,at] of this.saved.parts)Object.assign(HOME.parts[key],{r,s,at});
   poseParts();W.snap=1;W.skyKey='';
   Snd.music(this.saved.tune||null);
   if(W.A.pose?.face){applyFace(W.face,W.A.pose.face);G.update(W.face)}
   this.saved=null;this.dressKey='';this.dress(W.outfit||{},W.chef)
 },
 set(item,opt={}){
   this.snapshot();if(this.active)Brain.stop();
   this.focusCuffs=!!opt.focusCuffs;
   this.cuffSide=this.focusCuffs&&['left','right'].includes(opt.cuffSide)?opt.cuffSide:'both';
   this.active=true;this.autoFit=false;this.current=item;this.clock=0;this.finished=false;this.paused=false;
   const a=new Actor();a.face=W.face;
   this.objectOnly=!!item.model&&this.items.has(item.model);
   this.pose=item.clip||'';
   const clip=CLIPS[this.pose],world=item.zone||'living';
   const behavioral=clip&&(clip.act||clip.cook);
   this.onDisk=!!(clip?.blend||['roll','turns','turnspot','sig_spin','hopping','restmode'].includes(item.clip));
   this.isolated=!(behavioral&&!this.onDisk||item.zone||item.dreamScene);
   this.friend=!!item.friend;
   this.tint=opt.tint||null;
   this.color=opt.back||item.back||'#d5e8f8';
   this.silent=!!opt.silent;this.reduced=!!opt.reduced;
   this.scaleUp=this.reduced?1:0;
   const wear={...(item.wear||opt.wear||{})};
   const park=world==='park'||['butterfly','puddle'].includes(item.clip);
   const zone=clip?.target&&HOME.furn[clip.target]?Brain.zoneOf(HOME.furn[clip.target].x):item.clip==='s_all'||item.dreamScene?'bed':clip?.cook?'kitchen':world==='park'?'living':world;
   if(park)PARK.build();
   Object.assign(W,{A:a,oy:0,weather:item.weather||'clear',scene:park?'park':'home',zone,
    props:{},req:{},icons:[],pts:[],outfit:wear,tod:item.tod||'day',todAuto:false,
    zm:1,zmT:1,free:true,orbit:{y:0,p:0,ty:0,tp:0,idle:0},snap:1,fade:0,fadeT:0,cutFn:null,
    partT:{},nightSession:false,bones:false,chef:!!clip?.cook,playing:false,partyT:0,party:0,exhibit:this});
   for(const [key,n] of Object.entries(HOME.parts)){
     n.r=[0,0,0];n.s=key==='disco'?.001:1
   }
   poseParts();
   W.env=mixEnv({},W.wantEnv(),1);W.skyKey='';
   Object.assign(Brain,{A:a,mode:'studio',cur:null,attn:0,place:null,label:item.name,gl:null,glT:1e5,lookAt:null,pause:false});
   a.X.prop=W.prop;a.X.puff=W.puff;a.X.icon=W.icon;
   a.X.sfx=(n,k)=>{if(!this.silent&&this.active&&!this.paused)Snd.play(n,k)};
   a.onStep=()=>{if(!this.silent)Snd.play('step')};
   a.time=0;a.blinkT=opt.still?100:2.7;a.lookK=this.isolated?0:1;
   const rootX=park?0:ZONES[zone].x;
   a.posture=behavioral?'sit':clip?.base||item.posture||'stand2';
   Object.assign(a.root,{x:rootX,y:0,z:this.isolated?0:park?.05:zone==='kitchen'?1.29:.64,yaw:0});
   if(item.emo)a.mood({[item.emo]:1});
   if(item.dreamScene&&typeof NightWorld!=='undefined'){
      const bed=HOME.furn.bed;
      W.nightSession=true;NightWorld.begin(item.dreamScene);
      Brain.place={x:bed.x,z:bed.spot[1],yaw:0};
      Object.assign(a.root,{x:bed.x,y:bed.floor,z:bed.z+.14,yaw:0});
      a.posture='curl';a.sleep=1;
      W.shot({w:3.55,h:2.81,lock:[bed.x,.79,bed.z+.21],pitch:.23});
   }else if(!this.isolated)W.shot({w:3.58,h:2.96,off:[0,.93,-.01],pitch:.16});
   else{
     const level=this.objectOnly||['curl','back','side','lie','rest','flop'].includes(a.posture);
     const sitting=['sit','sit2','stand'].includes(a.posture);
     const tall=['moonHat','sleepcap','chefhat','santa'].includes(wear.hat);
     const jump=['sig_soda','sig_bounce','triple_bounce'].includes(item.clip);
     const pair=this.friend,cap=jump?.36:tall?.28:wear.hat?.16:0;
     const extent=this.objectOnly?2.2:level?2.12:sitting?2.03+cap:2.28+cap;
     this.basePose={w:pair?3.12:Math.max(2.16,extent-.07),h:extent,lock:[pair?.36:0,this.objectOnly?.627:level?.61:(sitting?.72:.847)+cap*.47,.014],pitch:this.objectOnly?.295:.139};
     if(item.garment)this.basePose={w:1.28,h:1.39,lock:[0,.518,.005],pitch:.115};
     W.shot(this.basePose)
   }
   if(this.isolated&&this.objectOnly)this.angle(18,0,true);
   W.stepCam(.001);
   for(let j=0;j<(opt.still?32:14);j++){a.update(1/60);W.stepProps(1/60)}
   if(behavioral){
     this.behavior=true;
     Brain.clip(item.clip);this.duration=0
   }else{
     this.behavior=false;
     if(clip){a.play(clip);a.ft=1}
     else if(item.dreamScene)a.play('s_breath');
     this.duration=clip?Math.min(clip.dur,60):0;
   }
   this.focusCuffs=this.focusCuffs&&this.canFocusCuffs();
   this.tick(.0001);
   W.snap=1
 },
 canFocusCuffs(){
   return this.isolated&&!this.objectOnly&&!this.friend&&!this.current?.garment&&!!W.jacket
 },
 // Frame both cuffs even when a paw moves well above the opposite shoulder.
 // The camera reads the two actual sleeve rails. It never moves the arms.
 sleeveCamera(side=this.cuffSide){
   const r=W.A.rig,rail=r.tb,c=r.at('Chest'),f=(r.cuffRatio||.55)*6;
   const i=Math.min(5,Math.floor(f)),t=f-i;
   if(side==='left'||side==='right'){
     // 左右依角色本身的視角，鏡頭轉到背面時也跟隨同一個袖口。
     const j=(side==='left'?0:28)+4*i;
     const lock=[0,1,2].map(k=>lerp(rail[j+k],rail[j+4+k],t));
     return {w:.84,h:.808,pitch:.123,lock}
   }
   const low=['lie','rest','curl','side','back','flop'].includes(W.A.posture);
   let high=0,far=0;
   for(const j of [4*i,28+4*i]){
     const x=lerp(rail[j],rail[j+4],t),y=lerp(rail[j+1],rail[j+5],t),z=lerp(rail[j+2],rail[j+6],t);
     high=Math.max(high,y-c[1]);far=Math.max(far,Math.hypot(x-c[0],z-c[2]))
   }
   const lift=clamp(high-.016,0,.30);
   return {w:Math.max(1.45,2*far+.53),h:1.084+lift*.92,
    lock:[c[0],c[1]-(low?.01:.057)+lift*.55,c[2]],pitch:low?.208:.107}
 },
 tick(dt){
   if(this.custom)return this.custom.tick(dt);
   if(window.BluuCooking?.active)return BluuCooking.tick(dt);
   if(window.Album?.spin)W.orbit.ty+=dt*.73;
   if(this.paused){W.ddt=0;W.stepCam(dt);return}
   const delta=dt*(this.rate||1);
   this.scaleUp=Math.min(1,this.scaleUp+dt*3.1);this.clock+=delta;
   W.ddt=delta;W.step(delta);W.stepPts(delta);
   if(window.BluuTouchBook?.running)BluuTouchBook.tick(delta);
   // 翻身和趴臥時頭部會橫移，攝影機保持在身體與頭部之間。
   if(window.BluuTouch?.closeUp&&BluuTouch.frameDetail(dt))return;
   if(this.focusCuffs)W.shot(this.sleeveCamera());
   else if(this.isolated&&!this.objectOnly&&!this.current.garment&&!this.friend&&this.basePose&&W.A.rig.hc){
     if(this.onDisk)W.shot(this.basePose);
     const head=W.A.rig.hc,side=Math.hypot(head[0],head[2]),k=smooth(.18,.74,side);
     if(k>.001||this.autoFit){
       const p=this.basePose;
       W.goal.lock=[head[0]*.57*k,lerp(p.lock[1],.628,k*.58),lerp(p.lock[2],head[2]*.56,k)];
       W.goal.w=Math.max(p.w,side*1.9+1.47);W.goal.h=Math.max(p.h,head[1]+.76);
       this.autoFit=k>.001
     }
   }
   if(!this.finished&&(this.behavior?!Brain.cur:this.duration&&W.A.ct>=this.duration)){
     this.finished=true;
     if(!this.behavior)W.A.stopClip(.28);
     if(this.completed)this.completed()
   }
 },
 angle(deg,tilt=0,instant=false){
   if(window.Stage?.ok&&!Stage.running)Stage.schedule();
   const o=W.orbit;
   o.ty+=wrapAng(deg*DEG-o.ty);o.tp=tilt;
   if(instant){o.y=o.ty;o.p=o.tp}o.idle=0
 },
 zoom(k){W.zmT=clamp(k,.47,1.64);if(window.Stage?.ok&&!Stage.running)Stage.schedule()},
 draw(L,e){
   if(this.custom)return this.custom.draw(L,e);
   if(window.BluuCooking?.active)return BluuCooking.draw(L,e);
   const dark=W.tod==='night';
   const frost=hex(this.color);
   const c=dark?[.25,.35,.54]:frost;
   Object.assign(e,{
     fog:[1,1,1,0],winZ:-30,wins:[],lamps:[],orbC:[0,0,0,0],
     top:V.lerp(c,dark?[.25,.35,.54]:[.68,.82,.98],.32),
     mid:V.lerp(c,dark?[.31,.39,.55]:[1,1,1],.48),bot:c,focus:[0,.55,0],shR:2.95,aoK:1.62,bloom:.045
   });
   // Detailed ingredient study rotates around the object's centre. Hide the
   // plinth in this one mode so it cannot obscure low-angle views.
   if(this.objectOnly&&this.floating){
     if(window.PrepStudy?.active)return PrepStudy.draw(L,e);
     const key=this.current.model,{size}=this.bounds(key),s=1.49/Math.max(.01,...size);
     L.push(...this.placed(key,[0,.72-size[1]*s*.5,0],s,0,this.tint));return
   }
   L.push({m:this.ground,w:M.id(),tint:[...c,.9],cast:0},{m:this.plinth,w:M.id()});
   if(this.objectOnly){
     const b=this.bounds(this.current.model),v=b.size;
     const scale=Math.min(1.49/Math.max(.01,v[1]),1.49/Math.max(.01,v[0],v[2]));
     const k=this.scaleUp;
     L.push(...this.placed(this.current.model,[0,-.13*(1-k),0],scale*(.82+.18*ease.back(k)),0,this.tint))
   }else if(this.friend){
     const w=.91+.018*S1(this.clock,.52);
     L.push(...this.placed('chizhi',[.94,.012,0],w,-.28+.11*S1(this.clock,.4)))
   }
   if(this.objectOnly||!this.reduced){
     for(let i=0;i<5;i++){
       const x=[-.83,.82,.79,-.935,.956][i],t=this.reduced?0:this.clock;
       const y=[1.25,.76,1.53,.54,1.09][i]+.032*S1(t,.41,i*.53);
       const z=-.59-.096*i;
       L.push({m:i%2?this.ball:this.spark,w:M.trs([x,y,z],Q.mul(Q.y(W.orbit.y),Q.z(.24*Math.sin(t+3*i))),[.91,.5,.61,.38,.46][i]),cast:0})
     }
   }
 }
};
