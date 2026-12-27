'use strict';
/* Little household objects shared between storage, travel packing,
   the refill shelf and dressing table. Local meshes only. */
const BluuGoods=window.BluuGoods=(()=>{
 const ivory='#fff9ee',foam='#f5fcff',cream='#fff1cf',sand='#efd6b4',gold='#e2a45e',brass='#ab7951',wood='#bd8660',rose='#fdacac',coral='#e6747e',mint='#86c9b7',sage='#65a590',lake='#699fc7',sky='#b6daec',ink='#3d5b78',blue='#436f96',dark='#293e5c',pale='#dce8f5',lilac='#b6acd9';
 const themes=[[lake,sky,blue],[coral,'#ffc1be','#b45264'],[sage,'#b9e4cd','#398681'],['#dea154','#ffe2a0','#ac6547'],['#998cc8','#e2dafa','#746795'],['#d3b18c','#f8e0b7','#96684c'],['#f2f8fd',pale,'#5a87ab'],[ink,'#7799b8',dark]];
 const swatches=['天空','草莓','薄荷','奶油','晚霞','木棉','牛奶','深海'];
 const soft={gloss:.12,sheen:.56},metal={gloss:.54,sheen:.30},ceramic={gloss:.35,sheen:.49},matte={gloss:.08,sheen:.65},velvet={gloss:.082,sheen:.84},clean={gloss:.47,sheen:.39};
 const labels={
   case:'收納盒',folder:'文件夾',key:'鑰匙圈',passport:'證件本',cable:'充電器',headset:'耳機',camera:'相機',tablet:'隨身裝置',luggage:'行李箱',pack:'背包',book:'筆記本',brolly:'摺疊傘',glasses:'眼鏡',wallet:'零錢包',bear:'小熊',plant:'盆栽',carton:'搬家紙箱',sneaker:'鞋子',tea:'隨行杯',shirt:'衣物',clock:'鬧鐘',pen:'文具',watch:'手錶',pillow:'抱枕',
   brush:'牙刷',paste:'牙膏',floss:'牙線',wash:'洗髮精',soap:'肥皂',towel:'毛巾',comb:'梳子',roll:'捲筒紙',tissues:'抽取紙',spray:'清潔噴霧',detergent:'洗衣精',sponge:'海綿',pads:'衛生用品',contacts:'隱形眼鏡盒',mask:'口罩',cotton:'化妝棉',refill:'補充包',
   lotion:'乳液',jar:'乳霜',tube:'軟管',toner:'化妝水',dropper:'精華瓶',sun:'防曬用品',compact:'粉盒',lip:'護唇膏',puff:'粉撲',mirror:'小圓鏡',dryer:'吹風機',pump:'沐浴乳',bottle:'瓶裝用品'
 };
 const defaults={case:0,folder:3,key:3,passport:7,cable:6,headset:0,camera:7,tablet:0,luggage:3,pack:0,book:2,brolly:1,glasses:5,wallet:1,bear:5,plant:2,carton:5,sneaker:0,tea:4,shirt:0,clock:1,pen:3,watch:0,pillow:4,
   brush:0,paste:2,floss:1,wash:2,soap:1,towel:0,comb:1,roll:6,tissues:0,spray:0,detergent:3,sponge:3,pads:4,contacts:0,mask:0,cotton:1,refill:2,lotion:4,jar:1,tube:2,toner:0,dropper:3,sun:3,compact:1,lip:1,puff:5,mirror:4,dryer:1,pump:0,bottle:0};
 const goods=Object.keys(labels),home=goods.slice(0,24),refill=goods.slice(24,41).concat(['pump','bottle']),beauty=goods.slice(41).concat(['wash','comb','soap','cotton','pads']);
 const rules=[
  [/保固|合約|信封|收據|文件|檢驗|報告|票券/,'folder'],[/証|證|護照|簽證|駕照|卡片/,'passport'],[/鑰匙|鑰|鑰圈/,'key'],[/充電|插座|轉接|電源|電池|傳輸線/,'cable'],[/耳機|耳麥/,'headset'],[/相機|鏡頭|攝影|底片/,'camera'],[/手機|平板|電腦|螢幕|遙控|手持/,'tablet'],[/行李|旅行箱|登機箱/,'luggage'],[/背包|書包|提袋|隨身包/,'pack'],[/衣物|上衣|外套|襪子|衣服|毛衣|褲子/,'shirt'],[/雨衣|雨傘|摺疊傘|陽傘/,'brolly'],[/隱形|鏡片|保養液/,'contacts'],[/眼鏡|太陽鏡/,'glasses'],[/錢夾|錢包|零錢/,'wallet'],[/公仔|玩偶|小熊|布偶|玩具/,'bear'],[/盆栽|花盆|綠植/,'plant'],[/紙箱|搬家/,'carton'],[/鞋子|鞋/,'sneaker'],[/飲料|杯|水壺/,'tea'],[/鬧鐘|時鐘/,'clock'],[/筆記本|書本|本子|日記|護理手冊/,'book'],[/手錶|手表|手環/,'watch'],[/鉛筆|文具|原子筆|筆盒/,'pen'],[/床單|寢具|被子|枕/,'pillow'],
  [/牙刷/,'brush'],[/牙膏/,'paste'],[/牙線/,'floss'],[/沐浴|洗手液|洗手乳/,'pump'],[/洗髮|洗頭|潤髮|護髮/,'wash'],[/皂/,'soap'],[/毛巾|抹布|浴巾/,'towel'],[/梳/,'comb'],[/捲筒|廁紙/,'roll'],[/紙巾|衛生紙|面紙|抽取|濕巾/,'tissues'],[/噴霧|除臭|清潔劑|清潔液/,'spray'],[/洗衣|洗碗|柔軟精|漂白/,'detergent'],[/海綿|菜瓜布/,'sponge'],[/衛生棉|護墊|經期用品|尿布/,'pads'],[/口罩/,'mask'],[/化妝棉|棉片/,'cotton'],[/補充包|替換包/,'refill'],
  [/化妝水|爽膚水|精華水/,'toner'],[/乳液|身體乳/,'lotion'],[/防曬/,'sun'],[/精華|滴管/,'dropper'],[/潔面|洗面|軟管|護手/,'tube'],[/霜|凝膠|凝凍/,'jar'],[/唇/,'lip'],[/粉底|粉餅|粉盒/,'compact'],[/粉撲/,'puff'],[/鏡子|化妝鏡/,'mirror'],[/吹風/,'dryer']
 ];
 const guess=(n,base='case')=>rules.find(([re])=>re.test(n))?.[1]||base;
 const colour=(id,t)=>Number.isInteger(+t)&&t!==''&&t!=null&&themes[+t]?+t:defaults[id]||0;
 const Z=[0,0,0],P=Math.PI,{sin,cos}=Math;
 function paw(g,p,s,col,rot=0){
  g.group(p,[0,0,rot],()=>{
    g.ball(Z,[.118,.092,.032],col,soft);
    for(const i of [-1,0,1])g.ball([i*.115,.15-.047*i*i,0],[.052,.065,.026],col,{...soft,rot:[0,0,-i*27],seg:14})
  },s)
 }
 function flower(g,p,s,col,rot=0){
  g.group(p,[0,0,rot],()=>{
    for(let i=0;i<5;i++)g.group(Z,[0,0,i*72],()=>{
      g.ball([0,.105,0],[.077,.109,.052],col,{seg:13,...soft})
    });
    g.ball([0,0,.046],[.078,.078,.05],cream,{seg:14})
  },s)
 }
 function blade(g,p,q,k,c){
  g.group(p,q,()=>{
    g.ball([0,.179,0],[.107,.22,.046],c,{seg:15,...soft});
    g.cap([0,.032,.036],[0,.336,.04],.011,.003,mint,{seg:6})
  },k)
 }
 function plant(g,p=Z,k=1,col=rose){
   g.group(p,[0,0,0],()=>{
    g.cyl(Z,.236,.30,.366,.045,col,soft);
    g.torus([0,.316,0],.276,.044,cream,{sc:9,sr:19});
    g.cyl([0,.331,0],.245,.247,.037,.012,'#835940',{seg:20});
    for(let i=0;i<11;i++){
     const a=i*137.5,large=i<6;
     blade(g,[.059*sin(a*P/180),.35,.059*cos(a*P/180)],[large?56:13+i*2,a,i%2?8:-6],large?.847:1.1+(i-9)*.047,i%3?i%2?'#5fb98d':'#94ce82':'#82ccac')
    }
    paw(g,[0,.15,.271],.469,ivory)
   },k)
 }
 const face=(g,x,y,z,size=1)=>g.group([x,y,z],Z,()=>{
   for(const s of [-1,1]){
     g.ball([s*.082,.019,0],[.023,.029,.012],ink,{seg:11,...ceramic});
     g.ball([s*.126,-.018,-.003],[.039,.016,.009],rose,{seg:11})
   }
   g.tube([[-.03,-.018,0],[0,-.033,.004],[.03,-.018,0]],.009,ink,{seg:7,sm:3})
 },size);
 function label(g,z,y,F,mark='paw'){
   g.box([0,y,z],[.30,.306,.038],.019,ivory,matte);
   if(mark==='sun'){
    for(let j=0;j<8;j++)g.group([0,y+.037,z+.021],[0,0,j*45],()=>g.box([0,.097,0],[.015,.036,.019],.006,gold));
    g.ball([0,y+.037,z+.023],[.067,.067,.023],F,soft)
   }else if(mark==='blossom')flower(g,[0,y+.045,z+.022],.44,F);
   else paw(g,[0,y+.012,z+.021],.51,F);
   g.box([0,y-.097,z+.021],[.166,.019,.013],.006,F)
 }
 function mug(g,F,B){
    g.lathe(Z,[[0,.002],[.226,.002],[.249,.046],[.267,.408],[.262,.441],[.231,.442],[.228,.406],[.216,.05],[0,.05]],F,{...ceramic,seg:25});
    g.torus([0,.42,0],.251,.019,ivory,{sc:7,sr:28});
    g.tube([[.224,.36,0],[.331,.36,0],[.414,.295,0],[.429,.192,0],[.374,.111,0],[.228,.114,0]],.038,F,ceramic);
    paw(g,[0,.195,.25],.706,B)
 }
 function tap(g,y,A,C=ivory){
   g.cyl([0,y,0],.114,.114,.096,.018,C,ceramic);
   g.cyl([0,y+.055,0],.051,.051,.12,.008,A,metal);
   g.box([.069,y+.182,0],[.32,.067,.104],.032,C,ceramic);
   g.box([.213,y+.162,0],[.079,.089,.101],.029,C,ceramic)
 }
 function build(g,id,t){
   const [F,B,D]=themes[colour(id,t)];
   const cap=(y,r,h,c)=>g.cyl([0,y,0],r,r,h,Math.min(.025,h*.36),c,{seg:26,...ceramic});
   const strip=(x,y,z,w,c,h=.021)=>g.box([x,y,z],[w,h,.014],.006,c,matte);
   const ring=(r,rr,x,y,z,c,opt={})=>g.torus([x,y,z],r,rr,c,{rot:[90,0,0],sc:10,sr:30,...metal,...opt});
   const wire=(p,r,c)=>g.tube(p,r,c,{seg:9,sm:4,...soft});
   const coin=(p,r,z,c,opt={})=>g.cyl(p,r,r,z,Math.min(z*.38,.026),c,{seg:24,rot:[90,0,0],...opt});
   switch(id){
    case 'case':case 'carton':{
     const box=id==='carton',f=box?'#d9a066':F;
     g.box([0,.29,0],[.91,.57,.676],box?.027:.078,f,matte);
     g.box([0,.573,0],[.957,.14,.72],box?.023:.046,box?'#f0bd7d':B);
     if(box){
       g.box([0,.643,0],[.182,.011,.715],.004,'#bf8449');
       g.box([0,.535,.359],[.182,.214,.019],.005,'#bf8449');
       for(const i of [-1,1])strip(i*.264,.423,.339,.149,brass,.029);
       g.box([.22,.19,.339],[.323,.209,.016],.006,cream);
       for(let i=0;i<10;i++)strip(.107+i*.024,.182,.351,i%2?.008:.017,brass,.108)
     }else{
       g.box([0,.32,.34],[.37,.148,.022],.011,ivory);
       g.box([0,.331,.357],[.21,.057,.018],.009,D);
       for(const i of [-1,1])g.ball([i*.27,.32,.335],[.029,.029,.022],gold)
     }
     break
    }
    case 'folder':{
     g.box([0,.384,-.08],[.926,.718,.095],.041,F);
     g.box([-.234,.732,-.075],[.418,.154,.087],.041,F);
     for(let i=0;i<3;i++)g.box([i*.029,.413,.015+.038*i],[.756,.632,.036],.018,i===1?cream:foam,{rot:[-.5,0,10-i*8]});
     g.box([0,.271,.172],[.928,.535,.114],.056,B,{rot:[7,0,0]});
     g.box([.158,.307,.233],[.427,.195,.028],.011,ivory,{rot:[7,0,0]});
     for(let i=0;i<2;i++)strip(i? .097:.144,.331-i*.062,.254-i*.008,i?.192:.281,F);
     break
    }
    case 'passport':case 'book':{
     const pp=id==='passport';
     g.box([0,.459,0],[.667,.915,.164],.061,F,soft);
     g.box([.019,.458,.001],[.653,.835,.103],.022,ivory,matte);
     for(const s of [-1,1])g.box([.006,.457,s*.098],[.673,.912,.065],.03,F,soft);
     g.box([-.293,.456,.017],[.097,.904,.244],.042,D);
     if(pp){
       ring(.145,.011,.028,.474,.133,gold);ring(.143,.009,.028,.474,.133,gold,{rot:[90,63,0]});
       strip(.027,.474,.143,.286,gold,.013);
       for(const i of [-1,1])strip(.027,.474+i*.079,.143,.231,gold,.011);
       strip(.027,.77,.13,.345,gold,.038);strip(.027,.216,.13,.193,gold)
     }else{
       g.box([.02,.566,.129],[.414,.323,.025],.012,cream);paw(g,[.021,.518,.152],.757,F);
       for(let i=0;i<6;i++)g.box([-.306,.134+i*.131,0],[.161,.038,.309],.019,gold,metal)
     }
     break
    }
    case 'key':{
     for(const s of [-1,1])g.group([s*.092,.65,-.055*s],[0,0,24*s],()=>{
       const c=s>0?gold:'#b6c1ce';
       g.box([0,-.323,0],[.115,.512,.084],.03,c,metal);
       for(let i=0;i<3;i++)g.box([.051,-.526+i*.113,0],[.121-.027*(i%2),.065,.08],.018,c,metal);
       ring(.136,.06,0,0,0,c)
     });
     ring(.19,.029,0,.861,.011,gold,{rot:[90,56,0]});
     g.ball([-.158,.79,.14],[.156,.151,.069],F);
     paw(g,[-.155,.759,.207],.589,cream);
     break
    }
    case 'cable':{
      g.box([.03,.314,0],[.54,.56,.558],.109,ivory,{...ceramic,seg:6});
      for(const i of [-1,1])g.box([.03+.134*i,.715,0],[.054,.309,.148],.024,'#a2b2c9',metal);
      g.box([.033,.335,.285],[.249,.106,.043],.019,ink);
      g.box([.033,.33,.311],[.187,.069,.016],.008,F);
      const line=Array.from({length:31},(_,i)=>{const a=i*.339;return[-.002+.427*sin(a),.111+.043*i/10,.369*cos(a)]});
      wire(line,.036,B);g.box([-.416,.241,-.11],[.146,.149,.2],.039,F);
      break
    }
    case 'headset':{
      ring(.367,.057,0,.462,0,F,{a0:P*.477,a1:P*1.523});
      ring(.317,.022,0,.462,.008,ivory,{a0:P*.5,a1:P*1.5});
      for(const s of [-1,1])g.group([s*.328,.278,0],[0,0,-s*11],()=>{
       g.box([s*.072,.181,0],[.069,.25,.11],.033,gold,metal);
       g.ball([s*.049,0,0],[.113,.208,.174],F,ceramic);
       g.ball([-s*.047,0,0],[.099,.207,.185],D,soft);
       g.ball([-s*.096,0,0],[.059,.152,.124],B);
       g.box([s*.094,.097,.126],[.053,.16,.044],.022,gold)
      });
      break
    }
    case 'camera':{
      g.box([0,.301,0],[.955,.589,.344],.086,F,soft);
      g.box([0,.489,.008],[.958,.209,.352],.052,B);
      g.box([-.024,.62,0],[.342,.134,.246],.042,F);
      g.box([-.02,.623,.131],[.19,.064,.04],.015,foam);
      g.cyl([.316,.571,0],.085,.085,.093,.025,gold,metal);
      coin([-.06,.277,.153],.246,.171,D,metal);
      coin([-.06,.277,.268],.204,.105,sky,clean);
      coin([-.06,.277,.355],.166,.042,dark,clean);ring(.098,.008,-.06,.277,.397,blue);
      g.ball([-.113,.34,.397],[.039,.033,.016],foam);
      g.box([.334,.276,.173],[.197,.299,.064],.031,D,soft);
      break
    }
    case 'tablet':{
      g.box([0,.432,0],[.538,.856,.145],.066,D);
      g.box([0,.436,.067],[.486,.787,.044],.022,F,clean);
      g.ball([-.087,.546,.083],[.119,.127,.017],cream);
      for(let i=0;i<2;i++)g.ball([i*.153-.069,.241+i*.045,.089],[.139,.085,.018],i?B:ivory);
      g.box([0,.766,.093],[.128,.038,.015],.007,ink);
      strip(0,.111,.093,.179,ivory);
      break
    }
    case 'luggage':case 'pack':{
     const bag=id==='pack';
     if(!bag)for(const s of [-1,1]){
        g.box([s*.146,.769,-.147],[.047,.409,.042],.021,'#adbbc8',metal);
        for(const z of [-1,1])g.ball([s*.236,.071,z*.126],[.061,.063,.057],D,metal)
     }
     if(bag){
       ring(.114,.035,0,.701,-.019,D);
       for(const s of [-1,1])g.ball([.222*s,.375,-.178],[.088,.25,.129],D,{...soft,rot:[0,0,-12*s]});
       g.box([0,.39,0],[.671,.734,.447],.204,F,{seg:6,...velvet});
       g.box([0,.211,.188],[.55,.342,.246],.111,B,velvet);
       g.box([0,.267,.307],[.442,.026,.038],.013,D);
       g.box([.162,.233,.326],[.05,.093,.027],.014,gold);
       paw(g,[0,.504,.222],.692,cream)
     }else{
       g.box([0,.951,-.146],[.373,.08,.091],.035,D,soft);
       g.box([0,.441,0],[.646,.731,.394],.095,F,ceramic);
       g.box([0,.442,-.048],[.652,.738,.038],.019,D);
       for(let i=-2;i<3;i++)g.box([i*.105,.441,.18],[.045,.565,.069],.022,B,ceramic);
       g.box([.164,.666,.214],[.216,.117,.031],.015,foam,{rot:[0,0,17]});
       strip(.163,.664,.232,.116,D,.031);
       paw(g,[-.132,.242,.222],.494,cream,-18)
     }
     break
    }
    case 'brolly':{
      wire([[.011,.293,0],[.011,.15,0],[.033,.076,0],[.104,.052,0],[.185,.072,0],[.199,.142,0]],.047,D);
      g.cyl([.011,.202,0],.041,.041,.787,.012,gold,metal);
      for(let i=0;i<8;i++)g.group([.011,.25,0],[0,i*45,0],()=>{
        g.cyl([0,.005,.127],.081,.026,.626,.022,i%2?B:F,{rot:[-10,0,0],seg:14,...soft})
      });
      g.cyl([.011,.47,0],.171,.152,.111,.019,B);
      g.ball([.007,.53,.164],[.034,.034,.019],gold,metal);
      break
    }
    case 'glasses':{
      for(const s of [-1,1]){
        ring(.18,.028,.227*s,.199,.27,F);
        g.ball([.227*s,.199,.27],[.167,.164,.029],sky,{...clean,gloss:.8});
        g.ball([.227*s-.049,.246,.29],[.032,.071,.015],foam,{rot:[0,0,-23]});
        wire([[.395*s,.268,.265],[.405*s,.273,.123],[.373*s,.266,-.208],[.339*s,.14,-.336]],.024,D)
      }
      wire([[-.064,.239,.27],[0,.252,.27],[.064,.239,.27]],.026,gold);
      break
    }
    case 'wallet':{
      g.box([0,.283,0],[.822,.585,.388],.182,F,{...soft,seg:6});
      g.box([0,.542,0],[.623,.118,.152],.053,gold,metal);
      for(const s of [-1,1])g.ball([.084*s,.652,.022*s],[.092,.091,.088],gold,metal);
      flower(g,[-.232,.296,.186],.524,B,-11);flower(g,[.175,.25,.197],.714,ivory);
      break
    }
    case 'bear':{
      g.ball([0,.291,0],[.246,.272,.191],F,velvet);
      g.ball([0,.269,.126],[.147,.169,.087],B);
      for(const s of [-1,1]){
        g.ball([.249*s,.766,-.014],[.127,.131,.08],F,velvet);
        g.ball([.249*s,.766,.021],[.093,.097,.063],B);
        g.ball([.242*s,.336,.084],[.093,.148,.091],F,{rot:[0,0,s*21],...velvet});
        g.ball([.184*s,.128,.113],[.132,.125,.16],F,velvet);
        g.ball([.184*s,.122,.244],[.084,.086,.038],cream);
        g.ball([.146*s,.666,.205],[.031,.037,.027],dark);
      }
      g.ball([0,.61,0],[.309,.265,.232],F,{...velvet,seg:22});
      g.ball([0,.559,.191],[.149,.108,.078],cream);
      g.ball([0,.589,.264],[.045,.033,.033],ink);
      wire([[-.033,.536,.262],[0,.523,.268],[.033,.536,.262]],.009,ink);
      g.torus([0,.386,0],.172,.036,rose);
      break
    }
    case 'plant':plant(g,Z,1,F);break;
    case 'sneaker':{
      g.box([0,.091,0],[.954,.194,.407],.095,ivory);
      g.box([.02,.164,.004],[.878,.217,.383],.108,B);
      g.box([-.169,.298,0],[.564,.426,.38],.161,F,{seg:6});
      g.box([-.173,.492,0],[.382,.062,.266],.03,D);
      g.ball([.259,.231,0],[.196,.106,.191],ivory);
      for(let i=0;i<3;i++)wire([[-.033+i*.06,.411-i*.062,.157],[.063+i*.065,.487-i*.054,.04],[.06+i*.062,.47-i*.061,-.097]],.023,foam);
      flower(g,[-.192,.32,.192],.387,cream);break
    }
    case 'tea':{
      g.cyl(Z,.197,.231,.7,.03,F,{seg:28,...ceramic});cap(.657,.245,.085,D);
      cap(.718,.208,.035,B);
      wire([[.021,.733,0],[.021,.864,0],[.136,.949,0]],.024,coral);
      face(g,0,.368,.215,.926);
      for(const s of [-1,1])g.ball([s*.091,.266,.194],[.054,.042,.02],B);
      break
    }
    case 'shirt':{
      g.box([0,.357,0],[.566,.717,.216],.095,F,{...velvet,seg:6});
      for(const s of [-1,1]){
        g.box([.316*s,.535,0],[.255,.355,.216],.068,F,{...velvet,rot:[0,0,45*s]});
        g.box([.411*s,.428,0],[.255,.072,.222],.027,B,{rot:[0,0,45*s]})
      }
      ring(.14,.028,0,.716,.108,ivory,{a0:-P*.424,a1:P*.424});
      paw(g,[.102,.396,.106],.609,cream,8);
      g.box([0,.057,0],[.577,.09,.224],.039,B);break
    }
    case 'clock':{
      for(const i of [-1,1]){
       g.box([i*.212,.148,0],[.069,.246,.094],.033,gold,{rot:[0,0,-i*21]});
       g.box([i*.156,.736,0],[.048,.197,.069],.019,gold,{rot:[0,0,-i*30]});
       g.ball([i*.25,.83,0],[.183,.114,.149],F,{...ceramic,rot:[0,0,-i*35]})
      }
      coin([0,.438,-.149],.364,.248,F,ceramic);
      coin([0,.438,.081],.324,.044,ivory);ring(.327,.021,0,.438,.122,D);
      for(let i=0;i<12;i++)g.group([0,.438,.124],[0,0,i*30],()=>g.box([0,.268,0],[.021,i%3?.029:.061,.013],.006,gold));
      wire([[-.112,.516,.142],[0,.438,.142],[.169,.552,.142]],.019,ink);
      coin([0,.438,.147],.043,.02,F);break
    }
    case 'pen':case 'brush':{
      mug(g,B,D);
      if(id==='pen')for(let i=0;i<5;i++)g.group([-.096+(i%3)*.1,.106,i<3?.034:-.077],[i*6-9,0,(1-i%3)*11],()=>{
        const y=.718+i*.033;
        g.cyl(Z,.043,.043,y,.008,[F,coral,gold,sage,blue][i],{seg:7});
        g.cyl([0,y,0],.043,.014,.101,.002,sand,{seg:7});
        g.cyl([0,y+.097,0],.016,.004,.03,.002,dark,{seg:7})
      });
      else for(const s of [-1,1])g.group([s*.036,.1,0],[0,-31,-s*10],()=>{
        const c=s>0?F:coral;
        g.box([0,.398,0],[.106,.784,.092],.045,c);
        g.box([.024,.77,0],[.138,.276,.101],.05,c);
        for(let j=0;j<4;j++)g.box([.115,.686+j*.055,0],[.136,.054,.094],.025,j===3?sky:foam)
      });
      break
    }
    case 'watch':{
      g.box([0,.476,0],[.281,.937,.102],.051,F);
      for(let i=0;i<4;i++)g.ball([0,.07+i*.041,.049],[.024,.012,.011],D);
      g.box([0,.881,.01],[.307,.075,.113],.03,gold,metal);
      g.box([0,.492,.04],[.457,.429,.196],.097,gold);
      g.box([0,.492,.106],[.426,.396,.136],.061,ink,clean);
      paw(g,[0,.452,.174],.839,B,-9);
      break
    }
    case 'pillow':{
      g.box([0,.332,0],[.851,.634,.428],.205,B,{...velvet,seg:7});
      for(const s of [-1,1])for(const u of [-1,1])g.ball([s*.313,.328+u*.201,0],[.147,.127,.146],B,velvet);
      wire([[-.439,.101,.008],[-.449,.319,.008],[-.442,.554,.008],[-.276,.661,.008],[0,.651,.008],[.276,.661,.008],[.446,.56,.008],[.453,.338,.008],[.44,.102,.008],[.307,.001,.008],[-.296,.001,.008],[-.439,.101,.008]],.014,F);
      flower(g,[0,.356,.209],1.423,cream,15);face(g,0,.341,.341,1);
      break
    }
    case 'paste':case 'tube':case 'sun':case 'refill':{
      const b=id==='refill',r=id==='paste'?.127:b?.279:.178;
      if(!b)cap(.003,r*.926,.17,D);
      g.group([0,b?.021:.129,0],[0,0,0],()=>{
        g.box([0,b?.3:.308,0],[r*2.34,b?.569:.6,r*1.714],.103,F,soft);
        g.group([0,.448,0],Z,()=>{
          g.lathe(Z,[[0,0],[r*.89,0],[r*.989,.033],[r*1.132,.178],[r*1.2,.281],[r*1.208,.304],[0,.304]],F,{...soft,seg:30})
        },[1,1,.415]);
        g.box([0,.756,0],[r*2.584,.066,r*.979],.027,B);
        label(g,r*.858,.334,D,id==='sun'?'sun':id==='tube'?'blossom':'paw')
      });
      if(b){
       g.box([-.294,.752,0],[.185,.139,.131],.035,D,{rot:[0,0,35]});
       g.box([-.35,.829,0],[.194,.129,.171],.042,B,{rot:[0,0,35]})
      }
      break
    }
    case 'floss':case 'soap':{
      if(id==='soap'){
        g.box([0,.11,0],[.863,.224,.623],.111,B,ceramic);
        g.box([0,.314,0],[.716,.292,.49],.144,F,{...soft,seg:6});
        g.group([0,.46,0],[-90,0,0],()=>paw(g,Z,.84,ivory));
        for(let i=0;i<4;i++)g.ball([.284+.061*cos(i*3),.427+.065*sin(2.45*i),.08+i*.045],.114-.021*i,foam,clean)
      }else{
        g.box([0,.297,0],[.621,.592,.356],.177,F);
        g.box([0,.596,0],[.632,.204,.369],.099,B);
        g.box([0,.493,0],[.598,.034,.341],.016,D);
        face(g,0,.311,.177,1.52);
        wire([[.238,.693,0],[.34,.842,.018],[.471,.798,.066],[.427,.632,.033]],.016,ivory)
      }
      break
    }
    case 'wash':case 'lotion':case 'toner':case 'bottle':case 'pump':case 'dropper':case 'spray':{
      const b=id==='bottle',d=id==='dropper',w=id==='wash'||id==='pump',l=id==='lotion',s=id==='spray';
      const r=d?.215:s?.213:w?.24:l?.213:.19,y=d?.503:w?.681:s?.581:.754,c=d?D:l?ivory:F;
      if(s)g.lathe(Z,[[0,0],[.216,0],[.241,.033],[.232,.236],[.181,.338],[.108,.447],[.099,y],[0,y]],F,ceramic);
      else g.lathe(Z,[[0,0],[r*.889,.001],[r,.038],[r,y*.841],[r*.924,y*.955],[r*.566,y],[0,y+.012]],c,ceramic);
      label(g,s?.236:d?r*1.004:r*.997,s?.184:y*.46,d?F:D,w||l?'blossom':d?'sun':'paw');
      if(w||l)tap(g,y-.009,D,l?F:ivory);
      else if(s){
       cap(y-.057,.117,.12,D);g.box([.034,y+.125,.001],[.393,.169,.167],.057,B);
       g.box([.252,y+.143,0],[.109,.118,.118],.023,D);
       wire([[.127,y+.102,0],[.113,y+.019,0],[.191,y-.124,0]],.032,D)
      }else if(d){
       cap(y,.105,.243,cream);cap(y-.016,.152,.142,gold);
       g.ball([0,y+.256,0],[.104,.124,.104],ivory)
      }else{
       cap(y-.03,b?.115:r*.994,b?.146:.193,b?B:D);
       cap(y-.028,b?.116:r,.026,gold)
      }
      break
    }
    case 'towel':case 'pads':case 'mask':case 'tissues':{
     if(id==='tissues'){
       g.box([0,.227,0],[.969,.455,.529],.093,F,soft);
       g.box([0,.452,0],[.591,.019,.15],.009,D);
       for(let i=0;i<3;i++)g.box([i*.082-.083,.562,0],[.384,.272,.063],.031,i%2?foam:ivory,{rot:[15-i*10,0,(i-1)*14]});
       for(let i=0;i<3;i++)flower(g,[i*.231-.231,.212,.267],i%2?.617:.424,i%2?ivory:B,16*i);
     }else if(id==='mask'){
       for(const s of [-1,1])g.group([.301*s,.182,0],[0,0,0],()=>ring(.143,.016,0,0,0,ivory));
       g.box([0,.183,.006],[.652,.362,.115],.046,B);
       for(let i=-1;i<2;i++)g.box([0,.19+.072*i,.06],[.591,.069,.048],.016,F,{rot:[17,0,0]});
       flower(g,[.197,.166,.091],.303,cream)
     }else if(id==='pads'){
       g.box([0,.291,0],[.804,.573,.502],.104,F,{...soft,seg:6});
       g.box([0,.558,0],[.834,.096,.45],.042,B);
       g.box([0,.472,.216],[.784,.11,.091],.043,B);
       flower(g,[0,.239,.252],.864,ivory,17)
     }else for(let i=0;i<3;i++){
       const y=i*.214+.117;
       g.box([0,y,0],[.884,.234,.563],.117,i===1?ivory:i?B:F,velvet);
       for(const j of [-1,1])g.box([j*.274,y,0],[.038,.247,.572],.011,i===1?F:cream,soft);
       g.box([.047,y-.033,.279],[.434,.017,.012],.006,i===1?sand:D)
     }
     break
    }
    case 'comb':{
      g.box([0,.104,0],[.981,.173,.116],.058,F);
      for(let i=0;i<9;i++)g.box([-.418+i*.061,.291,0],[.043,.32,.06],.021,i===8?F:B);
      flower(g,[.366,.107,.064],.333,ivory);break
    }
    case 'roll':{
      g.lathe(Z,[[.122,0],[.327,.002],[.342,.028],[.342,.562],[.324,.597],[.122,.599],[.122,.005]],ivory,velvet);
      g.lathe([0,.002,0],[[.117,0],[.121,0],[.121,.598],[.089,.598],[.089,0],[.117,0]],sand,matte);
      for(let i=0;i<3;i++)g.torus([0,.596,0],.187+i*.047,.003,'#f7eddb');
      g.box([.131,.33,.334],[.494,.536,.041],.02,F===foam?cream:F,{rot:[0,-4,0]});
      paw(g,[.169,.331,.369],.757,D,16);break
    }
    case 'detergent':{
      g.box([-.025,.311,0],[.566,.616,.415],.121,F);
      ring(.157,.049,.219,.513,-.009,D,{rot:[90,0,0]});
      g.cyl([-.121,.5,0],.216,.119,.286,.047,F);
      g.cyl([-.121,.754,0],.104,.13,.172,.023,D);
      g.cyl([-.121,.744,0],.131,.131,.061,.016,B);
      label(g,.197,.323,D,'blossom');break
    }
    case 'sponge':{
      g.box([0,.117,0],[.827,.204,.527],.098,sage,velvet);
      g.box([0,.298,0],[.813,.252,.519],.089,F,velvet);
      for(let i=0;i<24;i++)g.ball([.301*cos(i*4.124),.421,.179*sin(i*6.71)],[.022+i%3*.005,.012,.026],i%2?B:D,{seg:7});
      for(let i=0;i<3;i++)g.ball([.202-.047*i,.459+i*.091,.106-i*.105],.107-.018*i,foam,clean);
      face(g,0,.304,.264,1.46);break
    }
    case 'contacts':{
      g.box([0,.066,0],[.721,.119,.276],.055,B);
      for(const s of [-1,1]){
       const x=s*.241;
       g.cyl([x,0,0],.178,.193,.203,.035,ivory);
       g.cyl([x,.176,0],.209,.207,.112,.028,s>0?F:D);
       g.group([x,.279,0],[-90,0,0],()=>s>0?flower(g,Z,.517,ivory):paw(g,[0,-.021,0],.55,ivory))
      }
      break
    }
    case 'cotton':case 'jar':case 'compact':case 'puff':{
      const jar=id==='jar',cot=id==='cotton',puff=id==='puff';
      if(cot){
       for(let i=0;i<11;i++)g.cyl([.009*cos(i),i*.054,.009*sin(i*2)],.257,.256,.062,.026,i%2?ivory:foam,{...velvet,seg:22});
       g.box([0,.297,0],[.217,.611,.517],.041,F);
       flower(g,[0,.355,.26],.473,cream)
      }else if(puff){
       cap(0,.369,.177,B);
       g.box([0,.151,0],[.754,.129,.209],.064,F);
       g.group([0,.217,0],[-90,0,0],()=>flower(g,Z,.424,ivory))
      }else if(jar){
       cap(.01,.337,.311,B);cap(.319,.298,.051,gold);
       cap(.361,.349,.135,F);strip(0,.147,.339,.176,D,.036);
       flower(g,[0,.244,.336],.31,D)
      }else{
       cap(0,.322,.112,F);cap(.084,.282,.057,D);cap(.132,.264,.044,sand);
       g.group([0,.417,-.293],[74,0,0],()=>{
         cap(0,.332,.069,F);cap(.062,.301,.023,gold);cap(.079,.28,.038,sky)
       })
      }
      break
    }
    case 'lip':{
      cap(.001,.168,.453,F);cap(.438,.161,.051,gold);cap(.486,.143,.185,B);
      cap(.662,.111,.138,rose);g.ball([0,.797,0],[.112,.061,.111],rose);
      label(g,.154,.209,D,'blossom');break
    }
    case 'mirror':case 'dryer':{
     if(id==='mirror'){
       cap(.003,.281,.073,F);
       cap(.067,.049,.323,gold);
       ring(.305,.043,0,.603,0,F);
       coin([0,.603,-.034],.291,.063,sky,clean);
       for(const s of [-1,1])g.box([-.11+s*.043,.631,.036],[.038,s<0?.166:.287,.014],.006,ivory,{rot:[0,0,-37]})
     }else{
       g.box([-.08,.287,0],[.199,.529,.181],.082,F,{rot:[0,0,-17]});
       g.box([-.065,.335,.094],[.063,.131,.033],.014,D,{rot:[0,0,-17]});
       g.ball([-.053,.581,0],[.337,.235,.231],F);
       g.cyl([.092,.583,0],.215,.154,.356,.042,B,{rot:[0,0,-90]});
       g.cyl([.416,.583,0],.123,.114,.038,.012,D,{rot:[0,0,-90]});
       flower(g,[-.052,.601,.222],.673,cream,15)
     }
     break
    }
    default:throw RangeError('找不到收納造型')
   }
 }
 function geo(id,t){
   const g=new Geo();build(g,id,t);return g
 }
 function bounds(g){
   const min=[Infinity,Infinity,Infinity],max=min.map(()=>-Infinity);
   for(let i=0;i<g.p.length;i++){
     const j=i%3; min[j]=Math.min(min[j],g.p[i]);max[j]=Math.max(max[j],g.p[i])
   }
   const size=max.map((x,i)=>x-min[i]),center=max.map((x,i)=>(x+min[i])*.5);
   if(size.some(x=>!Number.isFinite(x)||x<=0))throw RangeError('收納造型尺寸無法讀取');
   return{min,max,size,center}
 }
 function object(id,t){
    const g=geo(id,t);
    return{m:G.mesh(g),...bounds(g)}
 }
 function fit(o,yaw=0,w=1,h=1,d=1){
   const [x,y,z]=o.size,c=Math.abs(cos(yaw)),s=Math.abs(sin(yaw));
   return Math.min(w/(x*c+z*s),h/y,d/(x*s+z*c))
 }
 function place(o,pt,yaw=0,w=1,h=1,d=1){
   const k=fit(o,yaw,w,h,d);
   const w0=M.mul(M.trs(pt,Q.y(yaw),k),M.trs([-o.center[0],-o.min[1],-o.center[2]],Q.id()));
   return {m:o.m,w:w0}
 }
 return{themes,swatches,labels,defaults,refill,beauty,home,goods,guess,colour,paw,flower,blade,plant,face,mug,build,geo,object,bounds,fit,place}
})();
