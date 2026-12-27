'use strict';
/* Cutaway studies for BLUU's produce gallery. These are real closed surfaces
   with sculpted pulp, membranes, cloves, pith and seed clusters. The profile
   table is indexed by the same stable ingredient IDs as stock and purchases. */
const HarvestCuts=window.HarvestCuts=(()=>{
 const {pod,skin,leaf,ring,path,palette,fade,gloss,satin,matte}=Harvest;
 const {PI,sin,cos,abs,sqrt,max,min,hypot,pow}=Math,T=2*PI,Z=[0,0,0],milk='#fffbee',paper='#fff1c7';
 const by=(x,items)=>items.split(' ').includes(x);
 const seed=(g,p,col,r=.026,turn=0,size=.54)=>g.ball(p,[size*r,r,.338*r],col,{rot:[0,0,turn],seg:9,gloss:.36});
 const grain=(g,p,col,r=.013)=>g.ball(p,r,col,{seg:7,gloss:.26});
 const pipe=(g,f,r,c,n=22,o={})=>g.tube(path(n,f),r,c,{seg:7,sm:1,gloss:.22,...o});
 const circular=(a,r,z=0)=>[sin(a)*r,cos(a)*r,z];
 const table={};
 function item(id,peel,flesh,inside,type,section,slice,hint,cut,values={}){
   table[id]={id,peel:'#'+peel,flesh:'#'+flesh,inside:'#'+inside,type,section,slice,hint,cut,...values}
 }
 // Cross section and suggested cut are for visual comparison only.
 item('tomato','dc2825','fc6350','ec3826','tomato','剖面','切丁','紅色果肉分隔出數個籽室，籽粒浸在半透明的果膠裡。','方丁保留薄皮、果肉和小籽。',{h:.923,k:5,r:.033});
 item('strawberry','cd2342','f9515a','ffe8c3','strawberry','對切','切片','中央是偏白的果心。外皮上的小點是瘦果。','縱切能留下草莓的愛心輪廓。',{h:1.19,taper:.33,k:3,r:.025});
 item('carrot','e5641b','ff9b35','ffc652','root','剖面','切絲','切開可見較淺的中心柱，外圍的橙色肉層比較厚。','斜切成片再排成細條，橘色濃淡會略有差異。',{k:6,r:.019});
 item('daikon','dce1a2','fffbe8','e6e6c5','root','剖面','切塊','薄薄的外層下面是水分充足的白色根肉。','塊面潔白，靠近外緣的部分帶淡綠色。');
 item('potato','b38a53','ffedb0','ffdb88','root','對切','切丁','切面有細緻的澱粉質感。發綠、明顯發芽或變質的馬鈴薯要丟棄。','呈現去皮後的馬鈴薯小方塊。',{h:.826,k:4,r:.029});
 item('sweetpotato','af5e59','febc42','ff9836','root','剖面','切塊','薄皮包裹金黃色薯肉，不同品種也有白肉或紫肉。','保留紅皮的厚塊能看出皮肉的分界。',{k:5,r:.017});
 item('taro','84522f','ebe0d9','a77683','taro','剖面','切塊','乳白色芋肉間有紫紅色細紋，生芋頭可能刺激皮膚。','塊狀芋肉帶淡紫紋理，實際料理須徹底煮熟。');
 item('yam','c5996a','fffbef','ddd2b7','root','剖面','切片','淡棕色外皮和白色山藥肉間有清楚分界。','薄片的切面帶有黏液光澤。');
 item('burdock','8c5737','eddbab','b48652','root','剖面','切絲','米黃色的根肉有放射狀纖維紋和較深的褐色外皮。','長條細絲帶少量棕色邊。');
 item('beet','682240','ae1742','ef6684','beet','剖面','切片','深淺紫紅色在切面上形成同心環。','薄片能看見一層一層的紋路。',{k:6,r:.02});
 item('eggplant','51265f','f4e8b8','dbbe77','seedbed','剖面','切塊','紫色外皮包住淡色海綿狀果肉，可以看到細小的籽。','用不同角度分成帶皮的滾刀塊。');
 item('bell','cb251c','fb4f2f','ffb26e','bell','剖面','切條','紅色厚果壁內側有淺色筋膜，中央留有空腔。','去掉籽和筋，果壁自然彎成小弧。',{k:4,r:.096});
 item('greenpepper','257837','61b446','afe353','bell','剖面','切條','綠色果壁有稜角，淺色籽聚在蒂部附近。','青椒條皮面較深，內側偏淡綠。',{k:3,r:.084});
 item('okra','4b923b','91c743','d8eb91','okra','剖面','切片','橫切面常像一顆小星星，五個籽室裡藏著圓籽。','切成厚薄相近的小星片。',{k:5,r:.133});
 item('chili','b91f23','f25434','ffac57','bell','剖面','切圈','辣椒圈內有淡色筋和扁圓小籽。','輪切成細圈，可以看見空心結構。',{k:3,r:.047});
 item('pumpkin','d97026','ffb63e','f1801b','pumpkin','剖面','切塊','外皮一道道凸起。中間有金橙色纖維和扁平的種子。','去除籽與瓜瓤，留下厚厚的南瓜肉。',{k:10,r:.074,h:.882});
 item('cucumber','236b39','c3e17e','e8efb1','cucumber','剖面','切片','連皮橫切可看見三瓣排列的柔嫩瓜籽。','薄片的翠綠外圈對比半透明的瓜肉。',{k:8,r:.03});
 item('wintermelon','3b7448','f5f5d9','dedeb6','pumpkin','剖面','切塊','厚實白肉包住中間的淡色籽瓤。','將瓜肉分成白色方塊，燉煮後會逐漸透亮。');
 item('luffa','4e963f','d8ed97','f7edc2','cucumber','剖面','切塊','淺綠色瓜肉裡有嫩籽和纖維。','厚塊的切面有海綿狀細紋。',{k:10,r:.058});
 item('bitter','55993b','a7d95b','edf7b9','bell','剖面','切圈','外緣的瘤狀突起包住淺色瓜肉，籽瓤集中在中央。','去掉籽瓤後的圓環保留凹凸外皮。',{k:17,r:.062});
 item('zucchini','346a38','deec99','fff7d0','cucumber','剖面','切片','深綠皮下是細密的淺色肉和成列的嫩籽。','帶皮厚片有一圈深綠色的外緣。',{k:7,r:.024});
 item('chayote','91bf55','d9ec97','fdf6cd','pit','對切','切絲','佛手瓜中央通常有一顆扁長種子。','細絲保留清亮的淺綠色。',{taper:-.209,h:1.15,k:5,r:.057});
 item('celtuce','74a048','a5db67','d5efa0','root','剖面','切絲','莖的皮層下是透亮的淡綠色組織。','萵筍細絲的色澤由深到淺。');
 item('bamboo','ba7c39','ffecbf','e3c784','bamboo','剖面','切片','縱切能看到竹筍的層次與內部橫隔。','竹筍切成扇形薄片。實際食用前須適當處理並煮熟。',{taper:-.426,h:1.38});
 item('waterbamboo','becb75','fff4d5','e2d6ad','root','剖面','切片','柔嫩的白色莖肉有細密纖維。','斜切薄片可看見細長的纖維排列。',{h:1.37});
 item('onion','d69549','ffeed0','ddb365','onion','剖面','切圈','一片一片肉質鱗葉包住中央的芽。','橫切後分開鱗葉，就能看到大小不同的洋蔥圈。');
 item('shallot','923757','feedee','c85e78','onion','剖面','切圈','淡紫色細圈緊貼白色鱗葉。','小圈切片能看到紅紫色邊緣。',{h:1.15,taper:-.181});
 item('garlic','e5d6c4','ffe9c8','dec7a4','garlic','分瓣','切末','外皮裡的蒜瓣圍繞中央排列。','淺米色蒜末形狀不規則，與蒜瓣大小相差很多。',{k:7,r:.093,h:.86});
 item('egg','f0c49a','fffced','ffad22','yolk','對切','切片','以煮熟的蛋呈現。蛋白包住圓圓的金黃蛋黃。','切片可以看到不同位置的蛋黃面積。',{h:1.27,taper:-.118});
 item('apple','d92436','fff2cb','efcf90','apple','對切','切丁','果心有五個籽室，褐色種子被薄膜包住。','帶一點紅色果皮的小方丁。',{k:5,r:.032,h:.97,taper:.08});
 item('pear','96b134','fff3cb','e1c398','apple','對切','切塊','西洋梨的果心集中在較圓的下半部。','果塊的皮較薄，果肉是米白色。',{taper:-.37,h:1.28});
 item('asianpear','c38935','fff7df','dec391','apple','對切','切絲','圓梨切面有白色果肉與淺褐色果心。','淺色梨絲帶細細的水分光澤。',{h:.93});
 item('persimmon','e26414','ff9d1f','ffcf67','persimmon','剖面','切片','橙色果肉中央有放射狀的淡色星紋。','以薄片顯出橙黃漸層。',{k:4,r:.061,h:.857});
 item('mango','f19d36','ffc12c','ffa013','pit','對切','切丁','果肉包著扁長的果核。黃色、橙色會隨品種不同。','芒果丁有飽滿的橙黃色與濕潤切面。',{h:1.211,taper:.157});
 item('pineapple','d49939','ffd641','fff4aa','pineapple','剖面','切塊','中央較淡的圓形果心外，許多小果組成整顆鳳梨。','鳳梨塊的側面有細直的纖維。',{k:13,r:.025});
 item('banana','edbc2b','ffecaa','f0cc74','banana','剖面','切片','中央有三瓣放射形紋路和幾個細小深色點。','淺黃色小圓片的外圈比較緊實。',{k:5,r:.042});
 item('cantaloupe','cab982','ffa344','e27221','pumpkin','剖面','切塊','哈密瓜的網紋果皮與橘色果肉間，常有薄薄的綠色過渡區。','去皮後的小口瓜塊，中心不帶籽。',{h:1.058});
 item('pomegranate','b12137','ffe9a8','f4c582','ruby','剖面','取籽','淡色隔膜把寶石般的紅色小籽分隔成數區。','每顆籽外面都有紅色多汁的假種皮。',{k:5,r:.035});
 item('mangosteen','612047','b15b82','fff8e3','mangosteen','剖面','分瓣','深紫色厚果殼裡有白色瓣狀果肉。','剝成瓣的果肉大小不一，有些瓣內含種子。');
 item('blueberry','404285','c5d781','edf4b5','berry','剖面','壓碎','深藍色薄皮底下的果肉常呈淡黃綠，切面有小籽。','果皮壓破後果汁會帶上紫藍色。');
 item('cranberry','ba1435','ffdbcb','ec8e82','berry','剖面','切片','紅色外皮內有淺色果肉和數個氣室。','橫切的薄片能看到籽室。');
 item('grape','66216d','d9df91','b6c65e','berry','剖面','分顆','紫色葡萄的果肉可以是淡綠色。這裡展示有籽品種。','拆離果梗的一顆顆葡萄，表皮帶一層果粉。',{h:1.099});
 for(const [id,skin,meat,stone] of [['peach','eb7255','ffe49a','9a3e21'],['cherry','a41529','da2443','f2b852'],['plum','732455','f6a433','c95c19'],['apricot','f98021','ffbc52','a54c23'],['lychee','d8424b','fff8ea','5e2b20'],['longan','bc8743','fff2cd','432021'],['rambutan','da3f2b','fff7e3','be9054']]){
   const white=by(id,'lychee longan rambutan');
   item(id,skin,meat,stone,'pit','剖面',white?'剝殼':'切塊',white?'薄亮的白色果肉包住中心種子。':'中心的硬核和周圍柔軟果肉顏色不同。',white?'剝去外殼，展示半透明果肉與果核。':'保留一側薄皮的果肉小塊。',{h:id==='plum'||id==='rambutan'?1.14:.99,k:2,r:.027})
 }
 for(const [id,coat,meat,hue] of [['orange','f69616','ffae1e','ff7408'],['mandarin','ed7c17','ff9c24','f2650b'],['lemon','ffcd20','ffe572','efbd21'],['grapefruit','ffb538','ff6a54','e8384c'],['pomelo','a9bf4c','f1e394','cfbb6c'],['kumquat','f4880c','ffb32a','f3740d']]){
   item(id,coat,meat,hue,'citrus','剖面',by(id,'lemon kumquat')?'切片':'分瓣','白色海綿層和瓣膜包住一顆一顆的汁囊。','順著瓣膜分開或橫切，果肉裡可以看見細小汁囊。',{h:id==='mandarin'?.831:id==='kumquat'?1.156:1})
 }


 // Broad leaves are shown individually, with their own midrib and folds.
 for(const [id,green,vein,shade,w,wr,curl,tip,hint,cut] of [
  ['cabbage','b7d976','e5f4bc','579340',.376,.062,.21,.03,'外葉厚實，葉面有交錯的白綠色葉脈。','抽開葉片，厚梗和薄葉可以分開切絲。'],
  ['napa','cedd67','fffbe5','7d9e42',.24,.064,.18,.588,'葉身呈淡黃綠色，寬闊的白色葉柄向上收窄。','梗切斜片，葉片切成比較寬的短段。'],
  ['bokchoy','64ad50','fbf6d9','216932',.218,.055,.12,.42,'寬白葉柄上長出薄綠葉，葉緣略帶波浪。','白色梗和葉身切段，分開擺放。'],
  ['spinach','4e9c48','9ec94b','1f5833',.23,.014,.032,-.214,'葉片向葉尖收攏，主脈細長，葉柄有時偏紅。','沿葉柄垂直方向切段，保留葉片的柔軟彎度。'],
  ['qingjiang','599944','dbef9b','145932',.246,.021,.096,.35,'深綠色匙形葉，上方較寬，葉柄淺綠而肥厚。','沿梗分開青江菜，並排切段。'],
  ['kangkong','7cb241','b4dc76','3c8427',.143,.013,.055,-.47,'葉片呈箭頭形，連接圓筒狀的中空莖。','切段後可以看見空心菜梗的小圓孔。'],
  ['crown','8ec544','cee69f','38722b',.225,.395,.089,.135,'葉片有明顯裂刻和細小的圓鋸齒。','把帶香氣的嫩莖與葉片切成短段。'],
  ['gailan','67a365','cae79e','265738',.278,.126,.06,.07,'厚葉帶有蠟質感，圓莖中央較淺。','厚莖斜切成橢圓片，葉身切段。'],
  ['choysum','81ba45','d1eb83','488335',.237,.051,.08,.43,'葉片近橢圓形，葉柄窄而綠。','莖葉切段，用嫩葉搭配脆梗。'],
  ['spleaf','4b9e51','b3dd88','245937',.314,.033,.04,-.48,'部分品種有寬心形葉面，葉脈呈放射狀。','將葉柄和嫩葉分開整理成段。'],
  ['lettuce','9ada50','e6f0ac','5ba63a',.342,.104,.223,.39,'葉緣捲曲，葉基至葉尖的綠色逐漸變深。','把葉片分成寬條，保留波浪狀葉緣。'],
  ['arugula','72a942','bfd984','317029',.162,.433,.06,.267,'沿著中央葉脈可以看見兩側排列的深裂葉。','沿葉面切成短段，可辨識裂片邊緣。'],
  ['mint','77c75e','c7eb87','1b693f',.298,.062,.081,-.122,'葉面略凸，鋸齒葉緣圍著成對的葉脈。','疊起葉片切細絲，表面的小皺摺依然看得見。']
 ])item(id,shade,green,vein,'leaf','葉脈',by(id,'cabbage mint')?'切絲':id==='lettuce'?'寬條':'切段',hint,cut,{w,wr,curl,tip});
 item('lotus','cf9453','ffebca','b96b3e','lotus','剖面','切片','圓形根莖內有沿長軸延伸的孔道，橫切會出現花紋。','薄片保留整圈孔洞，轉到側面可以看清厚度。');
 for(const [id,p,f,i] of [['broccoli','267336','55a846','cae58d'],['cauliflower','b4b972','fff6d8','f9edbd']])
   item(id,p,f,i,'floret','花蕾','分朵','分枝的花梗上有一簇簇緊密的小花蕾。','順著花梗分開，帶著短莖的部分是單朵。');
 item('daylily','db7522','ffb427','fbc533','flower','花瓣','切段','細長花苞裡有重疊的橙黃色花瓣。切面為構造示意。','切開花苞可見層次。新鮮金針花不可生食，請依食品安全指引處理。');
 item('artichoke','58823b','d9d872','faf0c3','artichoke','對切','取心','層層苞片圍著中央細毛狀的小花和底部的花托。','去掉外層苞片與絨毛後，淡色花托就是常說的菜心。');
 for (const [id,p,f,i,hint,cut] of [
  ['asparagus','759332','b4d84d','edf191','圓形嫩莖的外層有纖維，中心淡綠。','讓斜切面朝上，看得到細小的維管束。'],
  ['celery','78ad3a','b7db66','eaffaa','葉柄外側有凸稜，內側帶有深槽。','橫切短段會留下彎月形的輪廓。'],
  ['scallion','43853a','8dcc57','f4ffaa','蔥綠是中空的管狀葉，蔥白由葉鞘層層包裹。','橫切蔥綠成小圈，蔥白則可以看到多層同心圓。'],
  ['chive','245e35','4f9c3a','bade6a','細長扁葉呈深綠色，中間有一條淺摺。','切段後仍能看到扁平細長的葉面。']
 ])item(id,p,f,i,'stalk',id==='chive'?'葉面':'剖面',id==='scallion'?'切圈':id==='asparagus'?'斜切':'切段',hint,cut);
 for(const soy of [false,true])
  item(soy?'soysprout':'mungsprout','bda649',soy?'ffcb38':'c6dc70','fff6de','sprout','子葉','去根',soy?'較大的黃色子葉抱住嫩芽，下面連著白色胚軸。':'兩片淡黃綠色子葉，下面是纖細彎曲的白色胚軸。','去掉根鬚後，保留子葉與脆嫩的胚軸。');
 for(const [id,p,f,i,hint] of [
  ['kelp','365129','748838','9baf54','寬大藻體帶有自然波浪和微厚的邊緣。'],
  ['kombu','182e20','485537','7a8548','厚實的片狀藻體和深色縱紋是乾昆布的特色。'],
  ['wakame','1b422d','549746','aabc61','柔韌的藻片左右分裂，沿較厚的中肋排列。'],
  ['nori','172426','36493a','78876a','薄薄的紫菜片是由細碎藻體交織而成。']
 ])item(id,p,f,i,'alga','藻片',by(id,'kelp nori')?'切絲':'切片',hint,by(id,'kelp nori')?'觀察切成細帶後的捲曲邊緣。':'小片藻體可以看見不同厚度和皺摺。');
 item('seagrape','248642','77bd39','b4dc51','sea','藻粒','分枝','每串有許多細柄連接的球形囊狀小枝。','沿著分枝分成小束，保留圓潤的藻粒。');
 for(const [id,p,f,i,hint] of [
  ['raspberry','b51248','fc3963','ff9c88','分開小核果後可以看見中央的空腔。'],
  ['blackberry','231734','4c264e','ba8794','一串深色的小核果包住中央的花托。'],
  ['mulberry','481637','86204a','d09083','細長果序由一朵朵小花的果實聚集而成。']
 ])item(id,p,f,i,'drupe','對切','壓碎',hint,'輕壓後有些顆粒仍然完整，旁邊流出一點果汁。');


 // The catalogue's original model already presents these fruits opened.
 for(const [id,p,f,i,h,k,r,taper,slice,hint,cut] of [
  ['papaya','ffc239','ff832c','ffc764',1.617,5,.031,-.179,'切丁','熟果呈長橢圓或梨形，果皮從綠色轉向金黃色。','去皮去籽後，果肉切成柔軟橙色小丁。'],
  ['guava','95c947','f5edbf','dfc48d',1.057,4,.023,-.129,'切塊','綠色薄皮有細小凸起，蒂端略窄。','切成帶皮小塊，可以看見接近果心的淡黃色小籽。'],
  ['passion','782957','ffb820','52212a',1.11,3,.01,-.042,'取籽','紫紅色果殼表面有零星淺色小點。','取出的果瓤有晶亮的橙黃果汁與深色種子。'],
  ['pitaya','f2396b','fff8e8','2e2835',1.196,4,.017,-.044,'切丁','厚厚的紅色果皮上長著捲起的綠色苞片。','白肉品種的小方塊上散有許多黑色細籽。'],
  ['coconut','855031','fff8eb','612f26',1.083,3,.017,-.051,'刨片','去除外層纖維後的褐色硬殼，一端有三個萌發孔。','白色椰肉薄片的側邊有褐色的種皮。'],
  ['watermelon','71b742','fc4951','332134',1.043,10,.011,0,'切片','西瓜外皮有不規則深綠條紋，部分品種也有單色外皮。','扇形果肉底部可見翠綠外皮和一層白色瓜皮。'],
  ['melon','b4ce62','e7ed95','e5c16d',1.072,10,.024,.011,'挖球','淡綠色果皮的縱溝從果梗向下延伸。','用半球形小匙舀出的淡綠色瓜球。'],
  ['kiwi','a37342','98ce34','f6f0bc',1.33,5,.009,0,'切片','褐色果皮上布滿細毛，兩端稍微收窄。','圓片有淺色果心，外圈黑籽排成放射狀。'],
  ['fig','7d3756','ffbd80','e03656',1.243,7,.021,-.379,'切瓣','梨形果實頂端有短柄，下面有一個小孔。','切開後，紅色的細小花果沿著內壁密集排列。'],
  ['avocado','31573b','cde65d','68ac36',1.397,6,.018,-.31,'切片','深綠色果皮有細密的凸點，一端較細。','沿著果核的弧度切成厚片，外層比中心的黃色果肉深。']
 ])item(id,p,f,i,'fruit','全果',slice,hint,cut,{h,k,r,taper});
 item('milk','a7cfed','fffbee','e5e3d9','milk','倒入','奶泡','傾倒時，牛奶會形成乳白色的連續細流。','細泡集中在表面，靠杯緣的泡泡比較明顯。');
 item('cheese','ef9c33','ffce57','d7791a','cheese','切片','切丁','以有氣孔的半硬質乳酪示意，孔洞分布會因種類而不同。','金黃色乳酪小方丁適合放進沙拉。');
 item('bread','bc651f','ffe6b4','e0ac76','bread','斷面','切丁','焦糖色外皮裡的麵包組織有許多不規則小氣孔。','有些小丁保留一面金黃色外皮。');
 item('salmon','395260','fc8050','fff1ce','fish','切片','切塊','魚肉由一束束橘色肌肉與淺色脂肪層交錯排列。','每個魚肉塊仍可以看見連續紋路。生鮮食材須妥善保存與烹調。');
 item('shiitake','824326','fff2c5','deae6b','mushroom','菌褶','切片','傘下有許多細緻的淺色菌褶，從中央向外放射。','切片能看見深褐色菌蓋表層和淺色的菌肉。');
 const spot=(g,p,r,c,angle=0,seg=18)=>g.ball(p,r,c,{...gloss,rot:[0,0,angle],seg});
 const buds=(g,p,w,c,b=7,rx=.154,ry=.153,rz=.015)=>{
   const [x,y,z]=p;
   for(let j=0;j<b;j++){
     const a=j*2.39996,t=sqrt((j+.39)/b),u=sin(a)*t*w,v=cos(a)*t*w;
     grain(g,[x+u,y+v,z+rz*sqrt(max(0,1-(u/rx)**2-(v/ry)**2))],c,w*.058*(1.13+.4*cos(j*3)))
   }
 };
 const colorWheel=(a,b,n=.68,c=.27)=>{
   const mix=palette(a,b);
   return (P,N,L)=>mix((hypot(L[0],L[1])/.49-n)/c+.057*sin(42*L[0]+11*L[1]))
 };
 const arc=(g,r,w,col,start=0,end=T,y=0,z=.023,h=1,n=34)=>
   pipe(g,t=>[sin(start+(end-start)*t)*r,y+cos(start+(end-start)*t)*r*h,z],w,col,n);
 const turn=(g,a,fn,at=Z)=>g.group(at,[0,0,-a/DEG],fn);
 const cluster=(g,n,fn,offset=0)=>ring(n,(a,j)=>turn(g,a,()=>fn(j,a)),offset);


 // Fruit plane faces +Z. Profile and flat cut share the exact same rim.
 // For slices the underside has the same pith colours. Closed side walls
 // allow a user to rotate the study all the way around.
 // Cross-sections share the exterior's exact ring and are sculpted as
 // one surface, so inner growth bands stay flush at very shallow angles.
 // Each tissue uses its own pattern in local polar coordinates.
 const rootTints={
   carrot:['#cc4f0b','#ff9032','#ffcd69'],potato:['#c89750','#ffe5af','#fff6d7'],
   sweetpotato:['#e27e1f','#ffb449','#ffdb87'],daikon:['#a5c18d','#f4f3d7','#fffef5'],
   yam:['#c5a577','#fff7e2','#fffcf2'],beet:['#711029','#ac1643','#ff8193'],
   burdock:['#855128','#e3c598','#ffeeca'],waterbamboo:['#c5b375','#fff1c9','#ffffed'],
   celtuce:['#4e8931','#b7e675','#ecf7aa']
 };
 function tissue(id,a,t,x,y){
   // Keep the centre continuous when all meridians meet at t = 0.
   const v=sin(52*x+17*y)+.69*sin(29*y+16*x)+.32*sin(91*y-64*x);
   const noise=.67*sin(138*x-73*y)*cos(81*y+27*x)+.39*cos(215*y-59*x);
   const wave=.048*sin(a*4+t*2)+.038*cos(5*a+t*4)+.018*sin(11*a-3*t);
   const fibres=a*29+1.2*sin(7*a+t)+.9*sin(a*4+t*3);
   const fine=.064*noise+.025*v;
   const ridge=(r,w)=>max(0,1-abs(r)/w)**2;
   const rays=sin(fibres)+.46*cos(14*a+.57*sin(t*9));
   const r=t*(1+wave*.494+.014*sin(fibres));
   switch(id){
     case 'carrot': {
       const core=r+.083*x+.042*y;
       const axis=.49-.086*min(core/.4,1);
       const inner=.139*t*(rays+cos(19*a+.9*sin(a*3+t*6)));
       const cambium=.76*ridge(core-.392,.079)-.48*ridge(core-.459,.047);
       const ray=.245*sin(fibres+.7*sin(11*a+4*t))+.148*cos(17*a+t);
       return fine+cambium+inner+(core<.422?axis:.014+ray*(1.15-t))-.369*t**5
     }
     case 'daikon':
       return .51+.195*v+fine+(.256*rays-.064*wave)*t+.23*cos(3*a+.3)*t-.48*t**6-.31*ridge(r-.888,.041);
     case 'burdock':
       return fine+.064*t*rays+.117*cos(t*13+wave*9)+
         (r<.56?.568*r*cos(32*a+1.357*sin(6*a)-t)-.064:.198+.24*rays)-.225*t**6
         +.337*ridge(r-.567,.091)-.316*ridge(r-.533,.067);
     case 'beet': {
       const growth=t*(1.004+.005*rays+.31*wave)+.008*v;
       const bands=5.18*growth+.074*sin(growth*12);
       const edge=cos(T*bands);
       return fine-.088+.291*edge+.416*max(0,edge)**3+.122*t*rays-.101*t**5
     }
     case 'sweetpotato': {
       const starch=.11*sin(t*17+v)+.09*cos(33*y+14*x);
       const ring=ridge(r-.741,.062);
       return .032+fine+.061*v+starch+ring*.49+(.168*ring+.10)*t*rays+.174*t**5
     }
     case 'potato':{
       const line=t*(1+.027*sin(4*a)+.072*sin(3*a+.38)+.193*wave);
       return fine+.144*v+.13*cos(9*x+2*y)+.084*sin(11*y+v*.7)
          +.295*ridge(line-.786,.106)-.298*ridge(line-.731,.053)-.029*t*rays+.22*t**6
     }
     case 'waterbamboo':
       return .349+.17*v+fine+.172*cos(21*x-2.3*y)+t*.16*rays+.107*sin(49*x+v)-.126*ridge(r-.82,.062);
     case 'celtuce':
       return .31+.133*v+fine-.176*t*rays+.211*ridge(r-.59,.063)-.36*ridge(r-.72,.068)-.132*t**5;
     default:
       return .486+.209*v+.145*noise+.089*t*rays-.191*t**5
   }
 }
 function rootFace(g,id,point,radius,h,rim,sides,thin,back=false){
   const [dark,main,light]=rootTints[id],low=palette(dark,main),high=palette(main,light),w=back?.98:1;
   const mineral=id==='waterbamboo'||id==='yam'||id==='daikon';
   const relief=(a,t)=>{
     const b=point(a,t*w,0);
     const micro=sin(93*b[0]+51*b[1])*cos(48*b[0]-46*b[1]);
     const ring=id==='beet'?cos(t*31.42+.5*sin(a*4)*t):cos(a*22+t*5+sin(a*4))*t;
     const q=(.00054*micro+.00064*ring)*(1-t*t);
     return back?-.106-.0021*(1-t**41)-q:thin?.009-.003*t**44+q:.012*(1-t**44)+q
   };
   const mesh=skin((u,t)=>{
       const a=T*(back?-u:u);
       return point(a,t*w,relief(a,t))
     },sides,thin?31:58);
   g.add(mesh,Z,(p,n,v)=>{
     const [x,y]=v,a=Math.atan2(x,y/h),r=hypot(x,y/h)/(w*radius(a));
     if(r>(id==='potato'||id==='yam'||id==='daikon'?.976:.963))return rim;
     const shade=tissue(id,a,r,x,y);
     return shade<0?low(shade+1):high(shade)
   },{gloss:mineral?.475:id==='burdock'?.236:.31,sheen:.445})
 }
 function rootDetail(g,id,point){
   // Characteristic pores and vascular flecks, touching the wet cut face.
   const [dark,base,light]=rootTints[id];
   const brown=palette(base,dark),soft=palette(base,light);
   const hash=i=>{const n=sin(183.77*i+19.551)*981.303;return n-Math.floor(n)};
   const fleck=(a,t,col,l,w,k=0)=>{
      const p=point(a,t,.01183);
      g.ball(p,[w,l,.00184],col,{rot:[0,0,k-a/DEG],seg:7,gloss:.281})
   };
   if(id==='carrot'||id==='burdock'){
     const count=id==='carrot'?31:45,carrot=id==='carrot';
     for(let j=0;j<count;j++){
       const a=(j+.4*hash(j))*T/count;
       const r0=carrot?.43+.218*hash(j*12):.136+.52*hash(j*12);
       const r1=min(.905,r0+.147+.259*hash(57*j));
       const pos=(t,twig=0)=>point(a+.012*sin(6*t+j)+(.016*cos(j*2)+twig)*t,r0+(r1-r0)*t,.01178);
       const hue=hash(j*79),col=hue<.43?brown(.21+.091*hash(j)):soft(.321+.237*hash(j));
       pipe(g,t=>pos(t),t=>.0009+.00149*sin(PI*t),col,8,{seg:5});
       if(j%4===1)pipe(g,t=>pos(.36+.56*t,.073*t),t=>.0021-.00124*t,col,7,{seg:5});
       if(j%3)fleck(a,r0+.03,brown(carrot?.281:.503),.006+.009*hash(j*6),.003);
     }
     return
   }
   if(id==='beet'){
     for(let j=0;j<54;j++){
       const a=j*2.399963,t=.104+.762*hash(j*7);
       fleck(a,t,soft(.348),.004+.007*hash(j*5),.00184,82)
     }
     return
   }
   if(id==='celtuce'||id==='waterbamboo'||id==='sweetpotato'){
     const translucent=id==='celtuce',pale=id==='waterbamboo';
     ring(pale?35:45,(a,i)=>{
       const t=(translucent?.764:.775)+.038*cos(a*6)+.069*(hash(i)-.5);
       const r=.011+.014*hash(i*5);
       fleck(a,t,soft(.587),r,r*.74);
       fleck(a-.008,t+.001,brown(translucent?.426:pale?.337:.244),r*.554,r*.419);
       if(i%2===1)fleck(a+.033,.11+hash(i*3)*.61,brown(pale?.263:.183),.010,.0036)
     });
     return
   }
   const n=id==='yam'?54:id==='daikon'?36:79;
   for(let j=0;j<n;j++){
     const a=j*2.39996,r=.018+.883*sqrt((j+.5)/n);
     fleck(a,r,j%5?soft(.62):brown(id==='potato'?.136:.124),.0031+.006*hash(j),.002+.0034*hash(j*3),36*sin(j*73))
   }
 }

 function half(g,d,thin=false,volume=1){
   const {id,peel,flesh,inside,type}=d,h=d.h||1,strip=thin&&by(id,'yam banana egg kiwi');
   const radius=a=>.476*(1+(d.r||0)*cos(a*(d.k||1)));
   const point=(a,t,z)=>{
     const r=radius(a)*t;
     return [sin(a)*r*(1+(d.taper||0)*cos(a)*t),cos(a)*r*h,z]
   };
   const textured=!!rootTints[id]&&(type==='root'||type==='beet');
   const sides=textured?(thin?84:144):(d.k||0)>8?80:56;
   const pith=type==='citrus',pithCol=pith?'#fff1c9':flesh;
   const rim=strip?palette(flesh,inside)(.21):peel;
   const interior=colorWheel(flesh,pithCol,.82,.144),pulp=palette(flesh,inside),core=palette(flesh,'#fff3cd');
   const shade=palette(rim,flesh);
   if(!thin){
     const depth=type==='root'||type==='onion'?.346:.438;
     const profile=(a,v)=>point(-T*a,sin(v*PI/2),-depth*cos(v*PI/2));
     g.add(skin(profile,sides,21),Z,fade(shade(.031),shade(.18),-.4,.96,.055),{gloss:by(id,'taro burdock yam')?.124:.383});
     if(id==='strawberry'){
       for(let i=0;i<87;i++){
         const u=i*.618034,v=.146+.824*sqrt(i/87),p=profile(u,v);
         const q=Q.from([0,0,1],V.norm([p[0],p[1]-.037,p[2]]));
         g.ball(p,[.0096,.018,.0075],'#ffcf70',{q,seg:8,gloss:.31})
       }
     }
   }else{
     g.add(skin((a,v)=>point(-T*a,1-.02*(1-v)**6,-.106+.112*v),sides,7),Z,rim,gloss);
     if(textured)rootFace(g,id,point,radius,h,rim,sides,true,true);
     else g.add(skin((u,v)=>point(-u*T,.98*v,-.106),sides,9),Z,interior,satin)
   }
   if(textured)rootFace(g,id,point,radius,h,rim,sides,thin);
   else g.add(skin((u,v)=>point(u*T,v,thin?.009-.003*v**44:.012*(1-v**44)),sides,22),Z,
    (P,N,L)=>{const angle=Math.atan2(L[0],L[1]/h),t=hypot(L[0]/(1+(d.taper||0)*L[1]/radius(angle)),L[1]/h)/radius(angle);
     if(t>(pith?.963:.949))return rim;
     if(pith||id==='pomegranate')return paper;
     const grain=sin(92*L[0]+13*L[1])+cos(96*L[1]-17*L[0]);
     if(id==='strawberry')return core(.59*(1-t)**1.35+.043*cos(17*angle+7*t)+.025*grain);
     if(type==='tomato')return core(.016*grain+.196*(1-t)**2);
     if(type==='yolk')return t>.92?'#fff6e5':milk;
     if(type==='root'||type==='taro'||type==='pit'||type==='banana')return pulp(.088+.048*grain+.047*sin(angle*12+t*4));
     if(type==='bell'||type==='cucumber'||type==='okra'||type==='pumpkin')return pulp(.29*(1-t)+.051*grain+.04*cos(16*angle));
     return interior(P,N,L)},{...gloss});
   const detail=()=>{
     const c=inside,center=[0,0,.015];
     switch(type){
      case 'tomato':
       cluster(g,5,j=>{
         const a=sin(j*3.2)*.36;
         const confit=palette('#d32018','#ff9c38');
         g.add(skin((u,t)=>{
           const k=sin(u*T),side=cos(u*T);
           return [.159*sin(PI*t)*k*(.8+t*.475)+.016*sin(t*6+j),.112+.28*t-.013*cos(2*T*u)*sin(PI*t),.011+.019*side*sin(PI*t)]
         },25,19),Z,(P,N,L)=>confit(.59-.854*L[1]+.197*cos(68*L[0]+16*L[1])),gloss);
         pipe(g,t=>[.013*sin(4*t+a),.038+.227*t,.022+.004*t],t=>.023+.019*abs(cos(.48*PI*t)),'#ff9061',12,{scale:[1,1,.413]});
         for(let k=0;k<6;k++){
           const q=(k-2.5)*.633+.069*sin(43*j+2*k);
           seed(g,[sin(q)*.095,.218+.102*cos(q),.027],'#ffda76',.024,-q/DEG,.641)
         }
         spot(g,[.058,.329,.021],[.021,.011,.004],'#ffa864',22,9)
       },.113);
       spot(g,center,[.103,.11,.006],'#ffa173');
       break;
      case 'strawberry':
       // A strawberry's core fades into the pink flesh. Slender strands
       // branch from the vascular tissue toward the yellow fruit on the skin.
       g.add(skin((u,t)=>[sin(u*T)*.145*max(0,sin(t*PI))**.797*(.38+1.26*t),-.348+t*.844,.011+cos(u*T)*.0087],24,23),Z,fade('#ffafa2','#fff0ca'),gloss);
       for(const s of [-1,1]){
         for(let j=0;j<12;j++){
           const a=(.37+j*.205+.028*sin(j))*s;
           const [x,y]=point(a,.917,0),v=.078*y;
           pipe(g,t=>[x*t*.872+s*.081*(1-t),y*(.51+.49*t)+.073*(1-t)+.042*sin(t*PI)+v,.0129],t=>.0082-.0058*t,'#ffac92',11);
           const [sx,sy]=point(a,.959,.015);
           seed(g,[sx,sy,.013],'#ffd271',.015,-a/DEG,.462)
         }
       }
       if(!thin){
         for(let i=-3;i<=3;i++)leaf(g,[0,.536,-.053],[-35+i,0,i*23],.245-.079*cos(i*1.2),.065,'#67b146',{vein:.71,curl:.018,wave:.012,broad:-.457,gl:.26});
         g.cap([0,.522,-.044],[.041,.69,-.057],.027,.022,'#54933c')
       }
       break;
      case 'root': case 'beet':
       rootDetail(g,id,point);
       break;
      case 'taro': case 'onion':
       if(type==='onion'){
         const n=7;
         for(let j=1;j<=n;j++)pipe(g,t=>point(t*T,(j/(n+1))*.996+.01*sin(3*t*T+j),.012),.0087,j%2?c:palette(c,flesh)(.35),54);
         if(type==='onion')for(let s of [-1,1])spot(g,[s*.034,.005,.015],[.026,.048,.006],c,s*18,12);
         break;
       }
       if(type==='taro'){
         for(let i=0;i<102;i++){
           const a=i*2.39996,p=point(a,.022+.87*sqrt(i/102),.013);
           seed(g,p,palette(c,peel)(.08+.37*sin(i)),.011+.01*abs(cos(i*2)),i*159,.33)
         }
         break;
       }
      case 'seedbed':
       cluster(g,3,()=>{
         for(let dir of [-1,1])for(let i=0;i<10;i++){
           const a=i*.422;
           seed(g,[dir*(.124+.071*sin(a)),.196+.081*cos(a),.015],c,.016,a/DEG,.766)
         }
       });
       break;
      case 'bell':
       cluster(g,d.k>8?6:3+(id==='bell'),(j,a)=>{
         spot(g,[0,.245,.008],[.158,.139,.018],palette(peel,'#733517')(.268));
         spot(g,[0,.276,.019],[.114,.076,.008],palette(peel,c)(.108));
         spot(g,[0,.127,.023],[.067,.114,.013],c);
         for(let i=-1;i<=1;i++)seed(g,[i*.055,.173+.03*cos(i*3),.035],'#fff2bc',.032,-i*47,.802)
       });
       spot(g,center,[.125,.116,.028],paper);
       break;
      case 'okra':
       cluster(g,5,()=>{
         spot(g,[0,.244,.014],[.122,.181,.012],c);
         spot(g,[0,.226,.023],[.081,.149,.015],'#87b735');
         for(let i=0;i<2;i++)spot(g,[.009*(i?1:-1),.154+.134*i,.038],[.062,.066,.025],milk,0,14)
       });
       spot(g,center,[.082,.085,.014],'#e1e99b');
       break;
      case 'pumpkin':
       spot(g,center,[.299,.276*h,.014],c);
       ring(28,(a,j)=>{
         const p=point(a,.382+.14*cos(j*2.27),.031+.01*sin(j*7));
         const u=point(a+.17,.66,.012);
         g.tube([u,V.add(V.mul(V.add(u,p),.5),[.011,.017,.007]),p],.005,palette(c,flesh)(.56),{seg:5});
         seed(g,p,'#fff0ad',.043+.008*sin(j*21),-a/DEG+sin(j*5)*17,.598)
       });
       break;
      case 'cucumber':
       cluster(g,3,()=>{
         spot(g,[0,.172,.009],[.161,.206,.017],c);
         for(let s of [-1,1])for(let k=0;k<4;k++)seed(g,[s*(.038+.042*sin(k*.911)),.078+.071*k,.026],'#fff9ce',.038,s*(13+10*k),.421)
       },.24);
       break;
      case 'bamboo':
       for(let j=0;j<8;j++){
         const y=(j-3.5)*.129,span=.328*(1-.095*(j-2));
         pipe(g,t=>[(2*t-1)*span,y-.12*(j>4?.7:1)*sin(t*PI),.012],.009,c,17)
       }
       break;
      case 'garlic':
       cluster(g,7,j=>{
         spot(g,[0,.228,.021],[.116,.157,.031],c,sin(j)*4);
         spot(g,[0,.222,.034],[.106,.14,.026],milk,sin(j)*4);
         seed(g,[0,.185,.06],'#e2df9e',.039)
       });
       break;
      case 'yolk':
       const r=.27*volume,coreEgg=palette('#ff951a','#ffca39');
       g.ball([0,-.066,.009],[r,r*.998,.022],(P,N,L)=>coreEgg(.368+.354*L[1]/r+.112*cos(L[0]*111+L[1]*49)*sin(L[1]*138)),{gloss:.092,seg:49});
       break;


      case 'pit':
       {
        const hard=by(id,'peach plum apricot'),length=by(id,'mango chayote'),a=id==='mango'?.319:id==='chayote'?.266:.203;
        const size=hard?.14:length?.114:id==='cherry'?.151:.22;
        spot(g,[0,-.016,.019],[size+.027,a+.019,.012],palette(flesh,peel)(.367),-7);
        spot(g,[0,-.016,.021],[size,a,hard?.075:length?.044:.049],fade(palette(c,peel)(.237),c,-a,a*2),-7,27);
        if(hard){
          for(let j=-3;j<=3;j++)pipe(g,t=>{
            const y=(t-.5)*.32,x=(.031*j+.008*sin(t*17+j))*sqrt(1-(y/a)**2);
            return [x+y*.122,y-.014,.021+.075*sqrt(max(.001,1-(y/a)**2-(x/size)**2))]
          },.007,palette(c,'#fdd281')(.376),16)
        }else if(!length)spot(g,[-.052,.045,.069],[.021,.036,.005],palette(c,'#fff9de')(.46),-21);
       }
       break;
      case 'apple':
       g.group([0,id==='pear'?-.097:0,0],Z,()=>{
         cluster(g,5,j=>{
           spot(g,[0,.123,.015],[.068,.11,.008],c,0,16);
           spot(g,[0,.127,.022],[.053,.083,.009],palette(c,milk)(.687),0,15);
           if(j!==3){
             seed(g,[0,.134,.035],'#773a22',.063,8,.511);
             seed(g,[-.009,.147,.056],'#c17a45',.029,8,.223)
           }
         });
       });
       break;
      case 'persimmon':
       cluster(g,8,j=>{
         pipe(g,t=>[.023*sin(t*4),.375*t,.016],t=>.004+.022*(1-t),c,10);
         if(j%2)seed(g,[.09,.22,.018],'#bb4c14',.087,-14,.371)
       },.22);
       break;
      case 'pineapple':
       cluster(g,13,j=>{
         spot(g,[0,.298,.012],[.079,.145,.009],'#ffca34',3);
         for(let i=-1;i<=1;i++)seed(g,[.036*i,.296,.023],c,.081,-i*8,.066);
         grain(g,[0,.427,.014],'#bc7e20',.017)
       });
       spot(g,center,[.154,.153,.015],c,0,32);
       buds(g,center,.112,'#f4d16b',43);
       break;
      case 'banana':
       cluster(g,3,j=>{
         pipe(g,t=>[.028*sin(t*4),.345*t,.014],t=>.004+.019*(1-t),c,14);
         for(let i of [-1,1])seed(g,[i*.037,.115,.015],'#9b5b34',.02,i*18,.686)
       },.23);
       break;
      case 'ruby':
       cluster(g,6,j=>{
         for(let k=0;k<14;k++){
           const row=Math.floor((sqrt(1+8*k)-1)*.5);
           const x=k-row*(row+1)*.5-row/2;
           spot(g,[x*.075,.071+row*.08,.024+.009*sin(k*2+j)],[.04,.047,.042],palette('#b71534','#ff3443')(.5+.485*sin(21*k+j)),sin(5*k+j)*24,11)
         }
       });
       break;
      case 'mangosteen':
       cluster(g,6,j=>{
         const big=j===3;
         spot(g,[0,.166,.016],[big?.12:.092,big?.216:.167,big?.112:.068],fade('#f9ddb0',milk,-.16,.197),4,19)
       });
       break;
      case 'berry':
       cluster(g,id==='cranberry'?4:id==='grape'?2:5,j=>{
         const cranberry=id==='cranberry';
         spot(g,[0,.173,.013],[cranberry?.12:.073,cranberry?.172:.14,.011],c);
         for(let i=0;i<(id==='grape'?1:3);i++)seed(g,[.045*sin(i*2),.133+.041*i,.024],id==='blueberry'?'#ad9247':'#98653a',id==='grape'?.071:.027,12+i*5,.552)
       },.667);
       break;
      case 'citrus':
       {
         const n=id==='kumquat'?6:10,rad=id==='pomelo'?.381:.418;
         cluster(g,n,(j,a)=>{
           const point=(u,t)=>{const b=(u-.5)*(T/n-.04)*(1-.089*abs(2*t-1)**6);
            const r=.046+(rad-.046)*t+.035*(u-.5)**2*(1-2*t);
            return [r*sin(b),r*cos(b)*h,.012+.011*sin(PI*t)+.006*sin(PI*u)]
           };
           const mix=palette(flesh,c);
           // Each segment has membrane walls and a back that sits inside
           // the cut plane. The arcs use the very same samples at each seam.
           const web=(u,t)=>{const p=point(u,t);p[2]=.0062;return p};
           const wall=(u,t,s)=>V.lerp(point(u,t),web(u,t),s);
           const pale=mix(.287);
           g.add(skin((u,t)=>web(1-u,t),13,8),Z,pale,matte);
           g.add(skin((u,s)=>wall(0,u,s),8,2),Z,pale,satin);
           g.add(skin((u,s)=>wall(1,1-u,s),8,2),Z,pale,satin);
           g.add(skin((u,s)=>wall(1-u,0,s),13,2),Z,pale,satin);
           g.add(skin((u,s)=>wall(u,1,s),13,2),Z,pale,satin);
           g.add(skin(point,13,8),Z,(P,N,L)=>mix(.24+.13*cos(89*L[0]+17*L[1])+.2*abs(sin(36*L[1]))),gloss);
           for(let k=0;k<17;k++){
             const t=.16+(k%4)*.21+.037*cos(j+k),u=.103+.8*((k*.6180339)%1);
             const [x,y,z]=point(u,t);
             seed(g,[x,y,z+.0015],palette(flesh,milk)(.142+.166*sin(j+7*k)),.036*h,6-14*u,.224)
           }
         });
         spot(g,center,[.047,.047*h,.01],milk)
       }
       break;
      case 'fruit': // kiwi slice
       spot(g,center,[.139,.176,.01],'#fbf0b7');
       ring(32,(a,j)=>{
         const p=circular(a,.349,.013);
         g.cap(circular(a,.131,.014),p,.008,.004,'#bddd65',{seg:5});
         const [x,y,z]=circular(a+.08,.224+.037*sin(j*3.1),.017);
         seed(g,[x,y,z],'#31212b',.026,-a/DEG,.63)
       });
       break;
      default:throw Error('Incomplete study '+id)
     }
   };
   if(thin){
     // Detail coordinates refer to the +.012 cut plane. Register each
     // side at its own cut plane so even tiny seeds stay on the flesh.
     g.group([0,0,-.003],Z,detail);
     g.group([0,0,-.094],[0,180,0],detail)
   }else detail();
 }
 const closedStrip=Harvest.closedStrip;
 // Small independent leaf studies expose petioles, branching and venation.
 function greens(g,d,chopped){
   const {id,peel,flesh,inside,w,wr,curl,tip}=d;
   const thick=by(id,'napa bokchoy qingjiang');
   if(!chopped){
     const n=id==='mint'?2:1;
     for(let i=0;i<n;i++){
       const width=w/(n===1?1:1.1),stem=id==='spinach'?'#cf7553':inside;
       g.group([0,-.525+i*.033,-.029*i],[-4,5*i,i?-32:9],()=>{
         const l=thick?.929:1.025;
         leaf(g,[0,thick?.142:.09,0],Z,l,width,flesh,{vein:1.33,wave:wr>.27?.018:.042,wrinkle:wr,gl:.33,broad:tip,curl,rib:inside,shade:peel,round:by(id,'lettuce cabbage')?.598:.844,twist:.166,n:24,m:63});
         if(id==='kangkong'){
           g.torus([0,.002,0],.025,.009,inside);
           g.cap([0,.004,0],[0,.188,.009],.032,.027,inside)
         }else{
           g.tube(path(13,t=>[0,.009+.53*t,.003+.015*sin(t*PI)+curl*t*t*.249]),t=>thick?.086-.077*t:.023-.015*t,fade(stem,inside,0,.4),{seg:15,sm:1,scale:[1,1,thick?.532:1]})
         }
       },i?.85:1)
     }
     return
   }
   // Cut a curved sheet along the midrib. Local coordinates are shared
   // by each face, the raised veins, the cut edges and the folded margins.
   const thin=d.slice==='切絲',lettuce=id==='lettuce',mint=id==='mint';
   const lobed=by(id,'arugula crown'),hollowed=id==='kangkong',sharp=by(id,'spinach kangkong');
   const strips=thin?mint?15:22:lettuce?6:lobed?8:7;
   const size=thin?(mint?.022:.03):lettuce?.163:hollowed?.083:Math.max(.092,w*.488);
   const tint=palette(peel,flesh),shine=palette(flesh,inside);
   // Put the bottom row down first. The actual contact height includes
   // veins, leaf curl and the sloping ends, measured against prior strips.
   const ordinal=['napa','bokchoy','spinach','qingjiang','kangkong','crown','gailan','choysum','spleaf','arugula','lettuce'].indexOf(id);
   for(let j=0;j<strips;j++){
     const a=j*2.399963+Math.max(0,ordinal)*.79,far=j<4;
     const l=(thin?(mint?.546:.719):sharp?.494:lettuce?.48:.402)*(1+.14*sin(a*2.8+.782));
     const row=thin?(mint?7:9):4;
     let x,z,spin;
     if(thin){
       x=.095*sin(a*1.4);
       z=((j*5%row)-(row-1)*.5)*(mint?.079:.086)+.013*sin(a);
       spin=(mint?7:9)*sin(a*1.4)+2;
       if(j>=2*row){z=(j-2*row-1.5)*.101;spin=27-7*j%11}
     }else if(lettuce){
       x=[-.294,.217,-.128,.283,-.253,.132][j];
       z=[-.251,-.216,.227,.187,.028,-.041][j];
       spin=[-53,-131,29,128,144,-71][j]
     }else{
       x=(far?j-1.5:j-5-(strips-7)*.5)*(far?.268:.247)+.019*sin(a*4);
       z=(far?-.276:-.07)+.031*cos(a*1.45);
       spin=(far?-92:114)+(j%2?1:-1)*(id==='qingjiang'?14:23+13*cos(a))+(far?(j-1.5)*5:0)
     }
     setCut(g,id,j,x,z,[3.4*sin(j),spin,3.1*cos(a)],()=>{
       const top=!thin&&(j%3===0||lobed||sharp||lettuce),slant=(lobed?.017:.026)*sin(a*1.6);
       const point=(s,t,c=sqrt(max(0,1-s*s)))=>{
         const edge=abs(s),k=j%2?1:-1;
         // Cut edges retain each leaf's shape. Arugula has broad lobes,
         // crown daisy narrower notches and lettuce a crimped torn edge.
         const teeth=id==='arugula'?23:id==='crown'?39:lettuce?47:17;
         const ripple=lobed?.91:lettuce?1.07:.63;
         const tapered=top?(sharp?.94:lobed?.76:lettuce?.32:.801):0;
         let span=size*(1+.114*cos(t*4+a))*(1+ripple*wr*cos(t*teeth+a)+.054*sin(t*7+a))*
           (1-tapered*t**(sharp?1.88:3));
         if(id==='spleaf'&&top)span*=1+.192*sin(t*5);
         const offset=.018*sin(t*3+a)+slant*(t-.5)**2;
         const lift=(lettuce?.032:.012)*edge*edge*sin(t*11+3*s+a)+.039*(t-.5)**2+.014*sin(5*t+a);
         const roll=thin?.019*sin(t*(mint?5:8)+a):.017*s*s+.009*s*k;
         return [(t-.5)*l+slant*s*(thin?.28:sharp?.283:.76),c*(thin?.0055:.0085)+lift+roll,span*s+offset]
       };
       const leafColor=(p,n,v)=>{
          const m=.531+.204*v[0]/l+.115*n[1]+.083*cos(37*v[1]+j)+.104*sin(7*a);
          if(thin&&j%5===4&&!mint)return shine(.557+.186*sin(v[0]*15+j));
          return tint(m)
       };
       closedStrip(g,(u,t)=>point(sin(T*u),t,cos(T*u)),thin?12:24,thin?24:lobed?66:48,
                   leafColor,thin?shine(.21):shine(.496),satin,sharp);
       if(thin){
          if(j%3!==1)pipe(g,t=>point(.096*sin(t*5+j),t),t=>.0025*(1-.4*t),shine(mint?.27:.49),18,{seg:5});
       }else{
          const ribs=lobed?5:lettuce?4:3;
          pipe(g,t=>point(0,t),t=>(.0108+.007*thick)*(1-.798*t),shine(.705),30);
          for(let k=0;k<ribs;k++)for(const s of [-1,1]){
            const start=.045+.739*k/ribs+.005*s;
            const branch=t=>point(s*(.026+.79*t),start+.211*t+.044*sin(PI*t));
            pipe(g,branch,t=>.00338*(1.1-t),shine(.386),16,{seg:5});
            if(!lobed&&k<ribs-1){
              const fork=t=>point(s*(.31+.322*t),start+.116+.152*t);
              pipe(g,fork,t=>.00185*(1-.76*t),shine(.31),12,{seg:4})
            }
          }
       }
     })
   }
   if(thin||lettuce)return;
   const pieces=thick?4:hollowed?5:3;
   for(let i=0;i<pieces;i++){
     const z=i-(pieces-1)/2,edge=thick?(id==='napa'?.269:.227):id==='gailan'?.252:lobed?.121:hollowed?.172:.159;
     setCut(g,id,strips+i,z*edge,.428+.023*sin(i),[hollowed?-7:3*sin(i),4*z+5*sin(i*4),2*z],()=>{
       const length=.277+.034*sin(7*i);
       if(hollowed){
         hollow(g,Z,[88+3*cos(i),4*cos(i),0],.048,length,.012,flesh,inside);
       }else if(thick){
         // Concave, fleshy white petioles, not rectangular blocks.
         const hue=palette(inside,flesh),broad=id==='napa',bulb=id==='qingjiang';
         const rib=(u,t)=>{
           const a=u*T,s=sin(a),c=cos(a),wid=(broad?.103:bulb?.087:.073)*(1.11-(broad?.15:.286)*t);
           return [-wid*s,(bulb?.05:.033)*c+(.038+.015*broad)*s*s-.023*t+.019*t*t+.0018*cos(9*s),
              length*(t-.5)+(broad?.069:.029)*c+.026*s]
         };
         closedStrip(g,rib,32,21,(p,n,v)=>hue((bulb?.29:.084)+.157*cos(v[2]*13)+.063*sin(v[0]*149)),inside,gloss);
         for(let k=-2;k<=2;k++)pipe(g,t=>rib(k*.049,t),t=>.0032*(1-.32*t),hue(.035),14,{seg:5})
       }else{
         const pink=id==='spinach',gailan=id==='gailan',herbs=id==='spleaf';
         const r=gailan?.076:lobed?.019:.035;
         const gradient=palette(pink?'#eb8769':herbs?'#993459':flesh,inside);
         const fn=(u,t)=>{
           const a=T*u,w=r*(1-.23*t)*(1+.048*cos(a*6));
           return [-w*sin(a)+.019*cos(PI*t),w*cos(a),length*(t-.5)+w*(gailan?.836:.145)*sin(a)]
         };
         const cutColor=(p,n,v)=>{
           const t=v[2]>0?1:0,x=v[0]-.019*cos(PI*t),z=hypot(x,v[1])/(r*(1-.23*t));
           return z>(gailan?.805:.75)?gradient(.184):gradient(.916-.271*z)
         };
         // The two end discs share all 24 samples with the stem, including
         // the oblique cut of the Chinese broccoli.
         g.add(skin(fn,24,14),Z,(p,n,v)=>gradient(.322+.15*sin(8*v[2])+.11*cos(v[0]*110)),satin);
         for(const t of [0,1]){
           const mid=[.019*cos(PI*t),0,length*(t-.5)];
           g.add(skin((u,s)=>V.lerp(mid,fn(u,t),t?1-s:s),24,4),Z,cutColor,satin);
         }
         if(gailan)for(const t of [0,1])ring(9,a=>{
           const rad=.711*r*(1-.23*t);
           grain(g,[-rad*sin(a)+.019*cos(PI*t),rad*cos(a),length*(t-.5)+rad*.836*sin(a)],flesh,.00279)
         });
         if(id==='choysum'){
           for(let n=0;n<6;n++){
             const q=fn(n/6,.937);
             const end=V.add(q,[.029*sin(T*n/6),.037+.026*cos(T*n/6),.064]);
             g.cap(q,end,.006,.004,'#92ab31');
             g.ball(end,[.022,.016,.015],n%2?'#fff279':'#ffd244',{seg:9})
           }
         }
       }
     })
   }
 }


 // A lathed edge with an inner wall and two rounded ends.
 function hollow(g,p,rot,r,len,thick,col,inner,n=27){
   const y=len/2,l=r-thick,s=min(y*.48,thick*.38);
   g.lathe(p,[[l,-y+s],[l+s,-y],[r-s,-y],[r,-y+s],[r,y-s],[r-s,y],[l+s,y],[l,y-s],[l,-y+s]],
     (P,N,L)=>abs(L[1])>=y-.001||hypot(L[0],L[2])<l+s*.5?inner:col,{rot,seg:n,...gloss})
 }
 // Nine elongated air canals surround a smaller central one. Joining
 // the polar sectors to rounded inner lips gives open passages even at
 // grazing angles; the seed holes are not dark marks on a solid disk.
 function lotus(g,d,chop){
   const span=PI/9,thick=chop?.056:.166;
   const ri=.065,ro=.466,bevel=.009,aperture=.062;
   const skinCol=palette('#f7dfb0','#a87045'),body=palette(d.flesh,'#f3cc95');
   const seat=i=>{
     const edge=(u,t,r,inner)=>{
       const a=T*(inner?1-u:u),rise=2*t-1;
       const corner=abs(rise)>.8,up=rise>0?1:-1;
       const c=corner?(abs(rise)-.8)*2.5*PI:0;
       const v=corner?up*(thick-bevel+bevel*sin(c)):(thick-bevel)*rise/.8;
       const R=r+(inner?1:-1)*bevel*(1-cos(c));
       return [sin(a)*R,v,R*cos(a)]
     };
     g.add(skin((u,t)=>edge(u,t,ro,false),126,20),Z,(P,N,[x,y,z])=>skinCol(.351+.072*sin(146*x)+.086*cos(58*z+17*y)),satin);
     g.add(skin((u,t)=>edge(u,t,ri,true),126,20),Z,body(.628),satin);
     const mouth=(a,s,c,q,y)=>{
       const r=.248+(.126+.007*q)*cos(c);
       const off=Math.asin(sin(c)*(aperture+.007*q)/r);
       const angle=a+s*off;
       return [sin(angle)*r,y,cos(angle)*r]
     };
     for(let j=0;j<9;j++){
       const center=j*T/9;
       for(const s of [-1,1]){
         const tube=(u,t)=>{
           const rise=2*t-1,up=rise>0?1:-1;
           const edge=abs(rise)>.8;
           const c=edge?(abs(rise)-.8)*2.5*PI:0;
           const y=edge?up*(thick-.007+.007*sin(c)):rise*(thick-.007)/.8;
           return mouth(center,s,(s>0?1-u:u)*PI,1-cos(c),y)
         };
         g.add(skin(tube,22,20),Z,(p,n,[x,y,z])=>body(.646+.112*cos(y*33+11*x)),satin);
         // Each half-sector runs from the central hole to the rind.
         for(const k of [-1,1]){
           const face=(u,t)=>{
             const v=t*30;
             const c=clamp(1-(v-4)/22,0,1)*PI;
             const r=v<=4?ri+bevel+(.115-ri-bevel)*v/4:v>=26?.381+(ro-bevel-.381)*(v-26)/4:.248+.133*cos(c);
             const lo=Math.asin(.069*sin(c)/r),w=k===s?1-u:u;
             const a=center+s*(lo+(span-lo)*w);
             return [sin(a)*r,k*thick,cos(a)*r]
           };
           g.add(skin(face,7,30),Z,(P,N,[x,y,z])=>{
             const r=hypot(x,z);
             return body(.211+.137*cos(16*r)+.076*cos(98*x+74*z)+.079*sin(202*z+91*x))
           },{gloss:.307,sheen:.392})
         }
       }
     }
   };
   if(!chop)g.group(Z,[78,-7,-9],seat);
   else for(let i=0;i<3;i++)setCut(g,'lotus',i,(1-i)*.282,(1-i)*.225,[-i*11,52,0],seat,.709+.041*i)
 }
 function floret(g,d,chop){
   const {id,peel,flesh,inside}=d,b=id==='broccoli';
   const one=(k)=>{
     const gradient=palette(b?'#234e30':'#d5c087',flesh);
     const shoot=(p,v,r)=>{
       g.cap(p,v,.06,r*.53,inside);
       g.ball(v,[r,r*.777,r],gradient(.762),{...matte,seg:12});
       for(let j=0;j<(b?21:14);j++){
         const a=j*2.39996,y=(j+1)/(b?21:14),w=sqrt(1-y*y);
         const q=V.add(v,V.mul([sin(a)*w,y*.781,cos(a)*w],r));
         g.ball(q,r*(b?.282:.358)*(1+.09*sin(j)),gradient(.602+.41*cos(j*11+k)),{...matte,seg:8});
         if(b&&!chop)g.ball(V.add(q,[.012,.019,-.013]),r*.175,'#8ac948',{seg:7})
       }
     };
     g.cyl([0,-.47,0],.13,.106,.469,.031,fade(inside,b?'#54b641':'#f4edca',0,.45),{seg:23});
     for(let j=0;j<6;j++){
       const a=j*T/6,p=[.22*sin(a),.116+.031*cos(4*a),.219*cos(a)];
       g.tube([[0,-.23,0],V.mul(p,.687),p],t=>.087-.027*t,inside,{seg:9});
       shoot(V.mul(p,.79),p,.171+.014*sin(a*21))
     }
     shoot([0,-.16,0],[0,.241,0],.186)
   };
   if(!chop)g.group(Z,[-13,17,-14],()=>one(0));
   else for(let i=-1;i<=1;i++)setCut(g,d.id,i+1,i*.398,i===0?.278:-.141,[i===0?-39:26,i*31,i*58],()=>one(3+i),.581)
 }
 function petals(g,d,chop){
   const {id,peel,flesh,inside}=d;
   if(id==='daylily'){
     if(!chop){
       ring(6,(a,i)=>{
         g.group([0,-.079,0],Z,()=>{
           g.cap(Z,[0,.18,.017],.021,.011,inside)
         });
         g.group(Z,[0,a/DEG,0],()=>{
           leaf(g,[0,-.031,0],[69-(i%2)*31,0,-3],.519,.128,flesh,{curl:.044,wave:.013,vein:.53,rib:inside,shade:'#d56818',round:.898,broad:.138});
           const p=[0,.344+.034*sin(i),.103];g.cap(Z,p,.012,.007,'#f8dc4d');
           g.ball(p,[.012,.035,.017],'#c2730f',{seg:9})
         })
       });
       g.cap([0,-.355,0],[0,-.003,0],.019,.076,'#9ba837')
     }else for(let i=0;i<8;i++){
       const p=i%4-1.5;
       const tint=palette('#dc6718','#ffcf48');
       setCut(g,id,i,p*.228+.024*sin(i*3.49),(i<4?-.182:.176)+.035*sin(13*i),[87+2*sin(i),3*p+7*cos(i*7),3*cos(i)],()=>{
         const h=.238+.037*sin(i*4);
         // Six curved tepals overlap in two whorls. Both ends expose
         // their walls and the slender filaments that run inside.
         ring(6,(a,j)=>{
           const inner=j%2===1,u=(s,t,c=0)=>{
             const q=a+s*(inner?.594:.642)+.186*t+.069*sin(PI*t)+i*4;
             const r=(inner?.058:.076)*(1-.113*t+.078*cos(PI*t+i))
                 +.011*s*s+.0097*c+.009*sin(8*t+j);
             return [sin(q)*r,h*(t-.5)+.011*s+.015*sin(q*2),cos(q)*r]
           };
           closedStrip(g,(v,t)=>u(sin(T*v),t,cos(T*v)),12,16,(P,N,L)=>tint(.576+.255*L[1]/h+.19*sin(3*j+i)+.1*cos(L[0]*129)),inside,satin);
           if(!inner)pipe(g,t=>u(-.24,t,.959),.0026,tint(.926),16,{seg:4});
           const w=a+.25;
           pipe(g,t=>[sin(w+.076*t)*(.043-.019*t),h*(t-.5),cos(w+.076*t)*(.043-.019*t)],t=>.0036+.002*t,
              j%2?'#ffde73':inside,9,{seg:6})
         })
       })
     }
   }else g.group(Z,[chop?8:0,0,0],()=>artichoke(g,d,chop))
 }
 // Separate longitudinal section and trimmed heart. The section uses
 // only the back half of each whorl, with actual cut faces on the rim,
 // the receptacle and the stem. The same profile shapes both specimens.
 function artichoke(g,d,chop){
   const split=!chop;
   const outer=palette('#51792c','#b5c453'),cream=palette('#dcb964','#fff5c5');
   const R=.414;
   const plane=u=>(u-.5)*PI*(split?1:2)+PI;
   const base=(a,t)=>{
     const s=max(0,sin(PI*t)),v=cos(PI*t);
     const r=R*s*(1+.019*cos(a*13)*s+.008*cos(26*a)*s);
     return [sin(a)*r,-.267-.114*v+.193*s*s+.006*s*cos(a*13),r*cos(a)]
   };
   const stem=(a,t)=>{
     const r=(.094+.093*t**4+.014*(1-t))*(1+.035*cos(13*a));
     return [r*sin(a),-.569+.287*t,r*cos(a)]
   };
   const splitSurface=(surface,n,m,body,fill)=>{
     g.add(skin((u,t)=>surface(plane(u),t),n,m),Z,body,satin);
     if(!split)return;
     // Connect the two lips along the vertical. A single horizontal fan
     // would fold backwards over the hollow at the centre of the heart.
     const front=surface===base?(u,t)=>{
       const a=(u<.5?1.5:.5)*PI,q=abs(u-.5);
       return V.lerp(base(a,q),base(a,1-q),t)
     }:(u,t)=>V.lerp(surface(PI*1.5,t),surface(PI*.5,t),u);
     g.add(skin(front,surface===base?m:n/2,surface===base?16:m),Z,fill,satin)
   };
   const cutTint=(P,N,[x,y])=>cream(.847+.065*cos(x*144+y*25)-.315*abs(x));
   splitSurface(stem,40,17,(P,N,[x,y,z])=>outer(.37+.31*cos(Math.atan2(x,z)*13)+.14*sin(y*7)),cutTint);
   g.add(skin((u,v)=>V.mul(stem(plane(1-u),0),1-v).map((x,k)=>k===1?-.569:x),40,4),Z,cream(.686),matte);
   splitSurface(base,64,48,(P,N,[x,y,z])=>{
     const r=hypot(x,z);
     return r>.359&&y<-.074?outer(.52+.24*cos(Math.atan2(x,z)*13)):cream(.82-.27*r+.094*cos(46*r))
   },cutTint);
   // On a longitudinal cut the vascular strands sweep from the central
   // stem towards the edges of the receptacle.
   if(split){
     for(const sign of [-1,1])for(let j=0;j<13;j++){
       const q=(j+1)/13;
       pipe(g,t=>[sign*(.079*q+.282*q*sin(t*PI/2)**3),-.533+t*(.347+.104*q*q),.0003],
         t=>.0009+.0021*sin(t*PI),j%3?'#f0d58c':'#fff2ba',21,{seg:5})
     }
   }
   // A shallow ring of scars marks the bracts removed from the heart.
   const n=split?9:18;
   for(let j=0;j<n;j++){
     const a=plane((j+.5)/n),h=.012*cos(7*j),r=.376;
     g.group([r*sin(a),-.139+h,r*cos(a)],[0,a/DEG,0],()=>{
       const cap=(u,t)=>{
         const w=sin(T*u),v=cos(T*u);
         const x=.072*w*sin(PI*t)**.713;
         const y=-.094+.174*t;
         return [x,y,.048*t-.042+(.044*v*sqrt(max(0,sin(PI*t))))+.021*sin(PI*t)-1.3*x*x]
       };
       g.add(skin(cap,18,19),Z,(P,N,[x,y,z])=>y>.042?cream(.64+.22*cos(134*x)):outer(.711+y*1.1-.13*cos(92*x)),satin)
     })
   }
   if(chop){
     for(let j=0;j<79;j++){
       const a=2.4*j;
       pipe(g,t=>{
         const m=.978-.144*sqrt((j+.5)/79)*t;
         const p=base(a+.025*t,m);p[1]+=.00072;return p
       },.0014,j%4?'#edd791':'#fff4c4',8,{seg:4})
     }
     return
   }
   // Rear half of each whorl, and the cut rims on either side.
   for(let layer=0;layer<6;layer++){
     const n=8-layer;
     const shade=layer<3?palette(['#46742c','#648328','#879338'][layer],'#ece889'):
                         palette(['#86822e','#b5754a','#ad4a69'][layer-3],'#fff0a9');
     for(let j=0;j<=n;j++){
       const a=PI*(.5+j/n),s=sin(a),c=cos(a);
       const h=[.632,.776,.859,.875,.783,.585][layer]+.047*cos((j+layer)*4.19),r0=.379-.039*layer;
       const y=-.177+.018*layer;
       const edge=j===0||j===n;
       const lamina=(u,t)=>{
         const w=sin(T*u),v=cos(T*u),flute=sin(PI*t),thick=pow(max(0,flute),.539);
         const k=pow(max(0,1-t),.715);
         const width=(.151-.007*layer)*k*(.571+.79*flute);
         const x=w*width;
         const edgeTurn=[.287,.113,.031,.017,.012,.017][layer];
         const r=r0*(1-t**1.66)+(.078-layer*.009)*flute+(edgeTurn+.019*cos(2.3*j+layer))*t*t+.029*t**12
             +(.026-.0017*layer)*thick*v-x*x*(1.39+.072*layer);
         return [r*s+x*c,y+h*t+.022*flute*w*w,r*c-x*s]
       };
       g.add(skin((u,t)=>lamina(edge?(j?.5:0)+u*.5:u,t),edge?12:18,27),Z,
         (P,N,[x,Y,z])=>shade(.873-1.03*(Y-y)/h+.056*sin(183*(x*c-z*s))),satin);
       if(layer<3)for(const delta of (edge?[j?-.013:.013]:[-.117,0,.117]))
         pipe(g,t=>lamina(delta,.054+.856*t),t=>.0024+.0011*sin(PI*t),shade(delta===0?.761:.442),29,{seg:5});
       if(edge){
         const mid=(u,t)=>V.lerp(lamina(.5,t),lamina(0,t),j?1-u:u);
         g.add(skin(mid,5,27),Z,(P,N,[x,Y])=>shade(.987-.496*(Y-y)/h-.05*cos(88*x)),matte);
         for(const f of [.16,.87])pipe(g,t=>mid(f,.03+.918*t),t=>.0012+.0019*sin(t*PI),shade(f<.5?.19:.37),27,{seg:5})
       }
     }
   }
   // Fine florets grow out of the pale, cupped surface.
   for(let i=0;i<136;i++){
     const k=i<51?(i-25)/25:null;
     const r=k!==null?.251*abs(k):.249*sqrt((i-51)/85);
     const a=k!==null?(k<0?1.5:.5)*PI:PI*(.513+.967*((i*.61803)%1));
     const start=base(a,1-Math.asin(r/R)/PI);
     start[2]-=k!==null?.004:0;start[1]-=.019;
     const L=.239-.101*(r/.251)**1.5+.016*sin(i*7.1);
     pipe(g,t=>[start[0]*(1-.269*t)+.003*sin(11*t+i),start[1]+t*L,start[2]*(1-.219*t)],
       t=>.0098-.0073*t,i%4?'#ffefbe':'#ebc481',7,{seg:5})
   }
 }

 function stalk(g,d,chop){
   const {id,peel,flesh,inside}=d;
   if(id==='chive'){
     for(let i=0;i<(chop?9:4);i++){
       const l=chop?.429+.051*sin(i*7.47):.989;
       const pos=chop?[(i%5-2+(i>=5?.5:0))*.164,rests[id]?.[i]??0,.19+.091*sin(i*3.24)]:[sin(i*2.39)*.096,-.492,i*.04];
       const rot=chop?[-80+2*sin(i*4),8.3*sin(i*19.42),6*sin(i*5)]:[1,i*3,(i-1.5)*17];
       arrange(g,chop&&d.id,i,pos,rot,()=>{
         const line=(a,t)=>[(chop?.061:.07)*sin(a)+.012*sin(i+t*3),t*l,.013*cos(a)+.086*t*t+.022*abs(sin(a))+.008*sin(6*t+i)*sin(a)];
         const shade=palette(flesh,peel);
         closedStrip(g,(u,t)=>line(T*u,t),24,28,(p,n,v)=>shade(v[1]/l+.062*cos(217*v[0])+.103*sin(i)),inside);
         for(let s=-2;s<=2;s++)pipe(g,t=>line(.381*s,t),s?.00132:.0032,shade(s?.18:0),18,{seg:5})
       })
     }
     return
   }
   const n=chop?(id==='scallion'?13:6):id==='scallion'?2:1;
   for(let i=0;i<n;i++){
     const a=i*2.39996,x=n===1?0:n===2?.224*(i*2-1):.364*sqrt(i/n)*cos(a);
     const z=chop?.362*sqrt(i/n)*sin(a):.014;
     const ringCut=id==='scallion',r=i%3,slanted=id==='asparagus';
     // Keep the rings loose and lay long celery ribs along the board.
     const at=chop?[ringCut?x*1.19:(r-1)*.394+.039*sin(a),rests[id]?.[i]??0,ringCut?z*1.19:(i<3?-.211:.184)+.052*sin(a)]:[x,.014,z];
     const rot=chop?(ringCut?[6*cos(a),i*17,4*sin(a)]:slanted?[1.4*cos(a),21*sin(a),-22+2*cos(a)]:[89+2*sin(a),11*cos(a),4*sin(a)]):[56,(i-1)*9,i*17];
     arrange(g,chop&&d.id,i,at,rot,()=>{
       if(id==='scallion'){
         const white=i%4===1;
         hollow(g,Z,Z,.231,chop?.104:.626,.052,white?'#c6dc73':peel,white?milk:flesh);
         if(white)for(let k=0;k<3;k++)hollow(g,Z,Z,.173-.052*k,chop?.106:.616,.047,inside,k%2?milk:flesh)
       }else if(id==='celery'){
         const thick=chop?.212:.39,groove=(a,r)=>.338+.109*r+.016*cos(a*14.3);
         const p=(u,t,v)=>{
           const a=(u-.5)*2.58,r=groove(a,t);
           return [r*sin(a),v*thick,.167-r*cos(a)]
         };
         for(const s of [-1,1]){
           // Join the two arc edges to produce the C-shaped rib.
           g.add(skin((u,t)=>p(.5-s*(u-.5),1-2*t,s),34,9),Z,inside,satin);
           g.add(skin((u,t)=>p(.5-s*(u-.5),s,t*2-1),34,9),Z,s<0?flesh:peel,gloss);
           g.add(skin((u,t)=>p(.5+s*.5,(2*u-1)*s,t*2-1),8,7),Z,flesh,satin)
         }
         for(let j=0;j<7;j++){
           const u=(j+.29)/6.58;
           g.cap(p(u,1,-.943),p(u,1,.943),.018,.021,flesh);
           grain(g,p(u,.388,.996),flesh,.012)
         }
       }else{
         const h=chop?.157:.298,rad=.356;
         const point=(a,t,z)=>[sin(a)*t*rad,z+sin(a)*t*rad*.41,t*rad*cos(a)];
         g.add(skin((u,t)=>point(u*T,1,h*(2*t-1)),42,8),Z,fade(peel,flesh,-h,h*2),satin);
         for(let s of [-1,1]){
           g.add(skin((u,t)=>point(-s*u*T,t,h*s),42,12),Z,inside,satin);
           ring(33,(a,j)=>grain(g,point(a,.827+.091*cos(j*13),s*h),flesh,.009))
         }
       }
     },chop?(id==='scallion'?.392:.483+.028*cos(77*i)):1)
   }
 }
 function sprouts(g,d,chop){
   const soy=d.id==='soysprout',n=chop?7:1;
   for(let i=0;i<n;i++){
     const row=i%4,k=chop?Math.floor(i/4):0;
     const gap=soy?.331:.285;
     const at=chop?[(row-1.5+k*.5)*gap,rests[d.id]?.[i]??0,(k?.093:-.066)+.06*sin(i*2.71)]:Z;
     const rot=chop?[-93+4*sin(i),i%3===2?165+5*i:5*row-8,7*sin(i*385)]:[-2,0,-14];
     arrange(g,chop&&d.id,i,at,rot,()=>{
       pipe(g,t=>[.096*sin(4.1*t),-.531+.823*t,.023*cos(t*PI)],t=>.046+.026*t,d.inside);
       if(!chop)pipe(g,t=>[.026*cos(t*13),-.528-.214*t,.023*t],t=>.021-.016*t,'#e0c488');
       for(let s of [-1,1]){
         spot(g,[s*.124-.073,.376,0],[soy?.157:.115,.182,.11],d.flesh,-27*s);
         leaf(g,[-.082,.335,.024],[2,-2,s*29],.293,.048,'#96bb44',{vein:.4,shade:d.peel})
       }
     },chop?.686:1)
   }
 }
 function sea(g,d,chop){
   const {peel,flesh,inside,id}=d;
   if(d.type==='sea'){
     const n=chop?3:1;
     for(let j=0;j<n;j++)arrange(g,chop&&id,j,chop?[.403*(j-1),rests[id]?.[j]??0,.065*cos(j*3)]:[0,0,.053],chop?[-87+3*sin(j),(j-1)*5,3*cos(j)]:[0,0,-21],()=>{
       const p=t=>[.084*sin(t*6),t-.538,.043*sin(8*t)];
       pipe(g,p,.024,peel);
       for(let i=0;i<14;i++){
         const a=i*2.39,k=i/15+.125,v=p(k),q=V.add(v,[.173*sin(a),.075,.173*cos(a)]);
         g.cap(v,q,.013,.019,flesh);
         g.ball(q,.104,fade(flesh,inside,-.104,.236),{...gloss,seg:16})
       }
     },chop?.637:1);
     return
   }
   const n=chop?(d.slice==='切絲'?10:5):1,slim=chop&&n>5;
   const h=chop?(slim?.838:.461):1.068;
   for(let i=0;i<n;i++){
     const w=slim?.045:chop?.158:id==='nori'?.43:.356;
     const row=slim?6:3;
     const at=chop?[(i%row-(row-1)*.5+(i>=row?.5:0))*(slim?.148:id==='wakame'?.487:.376),rests[id]?.[i]??0,
       (slim?0:(i<row?-.269:.247))+.5*h+.029*sin(i*7)]:[0,-.445,0];
     const rot=chop?[-90+(slim?3:6)*sin(i*3.57),(slim?8:5)*sin(4*i),(slim?2:4)*cos(i)]:[-6,0,-8];
     arrange(g,chop&&d.id,i,at,rot,()=>{
       const nori=id==='nori',wing=id==='wakame',knot=id==='kombu';
       const shift=i*1.327;
       const p=(a,t)=>{
         const s=sin(a),m=abs(s),side=s>0?1:-1;
         const u=t*(chop?2.281:4.34)+shift*.207;
         const edge=u+.044*sin(u*7+shift)+side*(.073*cos(12*t+shift)+.029);
         let width=wing?.522+.662*(.5+.5*cos(T*edge))**.48+.063*sin(2*edge):
           nori?1+.012*cos(43*t+side)+.006*sin(63*t+shift):
           1+.063*sin(19*t+side*2+shift)+.061*cos(t*11+side);
         if(!chop&&wing)width*=.924+.132*t;
         const guide=wing?.042*sin(5*t+shift):nori?.008*cos(6*t+shift):.022*sin(8*t+shift);
         const x=w*s*width, length=h*(1+(chop?.066*sin(7*i):0));
         const y=t*length+(wing?.006*m*m*sin(4*t+shift):.009*cos(s*9+i));
         const amp=nori?.012:slim?.044:knot?.036:.051;
         const curl=sin(t*((wing?7:8)+1.56*sin(8*i))+shift+2.65*x);
         const ripple=sin(7.48*s+3*t+shift);
         const fold=(wing?.032:knot?.017:slim?.006:.009)*m*m*ripple;
         const skin=nori?.004:slim?.009:wing?.009+.014*(1-m)**5:.014;
         const z=amp*curl+fold+skin*cos(a)+(nori?.0013*sin(19*s+24*t):.003*cos(12*s+6*t));
         return [x+guide,y,z]
       };
       const tint=palette(peel,flesh),moss=palette(flesh,inside);
       closedStrip(g,(u,t)=>p(u*T,t),slim?20:wing?64:56,slim?40:76,(P,N,L)=>{
         const [x,y,z]=L,vx=x/w;
         const k=.522+.142*sin(4*y+shift)+.16*cos(vx*5.614-.77*y)+.074*sin(13*vx+z*2)+.052*cos(27*y+shift);
         return tint(k+(nori?.207*sin(174*x-108*y):.053*cos(35*vx+7*y)))
       },tint(.737),nori?satin:gloss,wing);
       if(nori){
         // Short fibres run in different directions in the pressed sheet.
         for(let j=0;j<(slim?15:122);j++){
            const a=.97*sin(j*27+i*7),t=.035+.928*((j*.618)%1);
            pipe(g,h=>p(a+(slim?.21:.037)*(h-.5)*sin(11*j),t+.019*(h-.5)),h=>.00089+.001*sin(PI*h),
                j%3?moss(.19):peel,4,{seg:4})
         }
       }else{
         const axis=k=>pipe(g,t=>p(k,t),t=>(k?slim?.0021:.003:wing?.009:.0047)*(1.1-.24*t),k?tint(.831):moss(wing?.6:.15),54);
         axis(0);
         if(wing){
           for(let j=0;j<(chop?5:10);j++)for(let side of [-1,1]){
             const t=.05+j*(chop?.182:.093);
             pipe(g,v=>p(side*(.018+v*.932),t+.065*v),v=>.0037-.0021*v,tint(.792),14,{seg:5})
           }
         }else if(!slim)for(let j of [-2,-1,1,2])axis(j*.388);
       }
     })
   }
 }


 // Each pressed fruit has its own clump spacing and colour transitions.
 // All inclusions use the actual height of the pulp at their coordinates.
 function crushed(g,d){
   const {id,inside}=d;
   const blue=id==='blueberry',long=id==='mulberry',red=id==='raspberry';
   const index=blue?0:red?1:long?2:3,phase=index*1.87;
   const juice=palette(...[['#51255c','#bb5384'],['#a41949','#ff6571'],['#490b26','#b53452'],['#350d34','#974567']][index]);
   const pulp=palette(...[['#2f224d','#9273aa'],['#a20c37','#ff566b'],['#3e0f26','#c62d47'],['#24152f','#70335c']][index]);
   const A=long?.81:1;
   const bounds=a=>.473*(1+.093*sin(a*5+phase)+.077*cos(a*7-.31)+.056*sin(a*11+phase)-.008*sin(a*25));
   const surf=(x,z)=>{
     const r=hypot(x/A,z/.762)/bounds(Math.atan2(x/A,z/.762));
     return -.142+.133*max(0,1-r*r)**2+.011*cos(19*x+phase)*sin(31*z)*(1-r)
   };
   setCut(g,id,0,0,0,Z,()=>{
     g.add(skin((u,t)=>{
       const a=T*u,r=bounds(a)*max(0,sin(PI*t))**.421;
       const x=A*r*sin(a),z=.762*r*cos(a);
       const h=-.156-.014*cos(PI*t);
       const p=surf(x,z);
       return [x,h+(t>.5?p+.142:0),z]
     },112,38),Z,(P,N,[x,y,z])=>juice(.4+.175*cos(x*29-z*13+phase)*sin(z*23)+.31*sin(14*y+.4)),{gloss:.63,sheen:.27});
     const lobe=(x,z,r,k,big=false)=>{
       const h=r*(big?.837:.49)+.009;
       const y=surf(x,z)+.145*h;
       const iris=(u,t)=>{
         const a=u*T,s=sin(PI*t),w=1+.041*cos(3*a+k)+.078*sin(4*a-3*t+k)+.03*sin(7*a+t*6);
         const u0=s**.829;
         return [x+r*w*u0*sin(a),y+h*(-cos(PI*t)-.276*t**8+.081*u0*cos(a*2+k)),z+r*w*u0*cos(a)*(long?1.25:.836)]
       };
       g.add(skin(iris,23,15),Z,(P,N,[x,y,z])=>pulp(.468+.249*cos(k*3.9)+.242*y+.138*sin(74*x+27*z)),{gloss:.53,sheen:.285});
       if(big&&blue){
         // A ring and five curled tips around a recessed calyx.
         const rim=(t)=>iris(t,.921+.019*sin(5*T*t));
         pipe(g,rim,.0064,pulp(.29),18,{seg:6});
         for(let i=0;i<5;i++){
           const t=i*.2+.011*cos(k),p=rim(t);
           g.cap(p,V.add(p,[.006*sin(T*t),.012,.006*cos(T*t)]),.0068,.002,pulp(.128),{seg:6})
         }
       }else if(!blue&&k%4===0){
         const p=iris(.14+.063*sin(k),.907);
         g.ball(p,[.007,.006,.013],red?'#ffc391':inside,{seg:9,gloss:.36,rot:[-8,k*37,3]})
       }
     };
     const n=[9,14,12,11][index];
     for(let i=0;i<n;i++){
       const a=i*2.39996+phase,s=sqrt((i+1)/(n+1));
       const x=.277*s*sin(a)*A,z=.199*s*cos(a);
       if(blue&&x>.092&&z<-.024)continue;
       const r=(.063+.024*cos(i*43))*(blue?1.38:1);
       lobe(x,z,r,i);
     }
     if(blue){
       lobe(-.171,-.035,.13,20,true);lobe(.076,.136,.118,29,true);
     }else{
       const clusters=long?[[-.135,-.017,1],[.101,.038,7]]:red?[[-.123,-.061,4],[.119,.025,8]]:[[-.084,.053,5],[.13,-.106,6]];
       for(const [x,z,k] of clusters){
         const n=long?12:8;
         for(let i=0;i<n;i++){
           const a=T*i/n+k,rx=long?.064:.087,rz=long?.123:.077;
           const r=(long?.052:.067)+.008*cos(i*7+k*3);
           lobe(x+rx*sin(a),z+rz*cos(a),r,13+k*7+i,true)
         }
         if(!red)lobe(x,z,long?.064:.091,34+k,true)
       }
     }
     for(let i=0;i<31;i++){
       const a=i*2.4,b=bounds(a)*(.68+.16*cos(i*4.1));
       const x=b*sin(a)*A,z=.762*b*cos(a);
       const p=[x,surf(x,z),z];
       if(i%3)g.ball(p,.006+.008*sin(i*31)**2,juice(.3+.38*cos(i)),{seg:8,gloss:.61});
       else g.ball(p,[.006,.004,.011],blue?'#db9d84':red?'#e7aa66':inside,{seg:10,gloss:.32,rot:[11,i*77,18]})
     }
   });
   if(blue)setCut(g,id,1,.212,-.128,[-45,-19,21],()=>half(g,d),.466);
   for(let j=0;j<4;j++){
     const a=j*2.398-.36+phase*.17;
     const b=.568+.021*sin(j*4.215);
     const r=.031+.014*cos(a*7);
     setCut(g,id,j+(blue?2:1),b*sin(a)*A,b*cos(a)*.762,[0,a/DEG,0],()=>{
       pod(g,Z,[.838*r,.386*r,r*1.043],juice(.414+.14*cos(j*5)),{tilt:r*.168,power:.864,seg:17,rows:13,gloss:.616})
     })
   }
 }

 function aggregate(g,d,chop){
   const {id,peel,flesh,inside}=d;
   const juice=palette(peel,flesh);
   if(chop)return crushed(g,d);
   const length=id==='mulberry'?.564:.422;
   const shell=(a,t,f)=>{const r=(.365-.052*(id==='mulberry'))*f*sqrt(max(.05,1-t*t));
     return [r*cos(a),length*t,-r*sin(a)]
   };
   if(id!=='raspberry'){
     g.ball([0,0,-.078],[.256,length*.955,.107],inside,{...satin,seg:28});
     pipe(g,t=>[.017*sin(t*PI),length*(t*2-1),.024],.028,paper)
   }
   for(let j=0;j<9;j++){
     const t=(j-4)*.237,n=Math.ceil(6*sqrt(1-t*t)),r=id==='mulberry'?.095:.114;
     for(let i=0;i<=n;i++){
       const p=shell(PI*i/n,t,1);
       g.ball(p,[r,r*.883,r],juice(.44+.5*cos(37*i+9*j)),{seg:16,...gloss});
       if(i===0||i===n)spot(g,V.add(p,[0,0,r*.907]),[r*.627,r*.605,.019],inside)
     }
   }
 }
 function whole(g,d){
   const {id,peel,flesh,inside,k,r,h,taper}=d;
   const pal=palette(peel,({watermelon:'#154a2a',pitaya:'#f26681',coconut:'#46281b',papaya:'#589d3a',avocado:'#172819',guava:'#dae378',fig:'#b17958',melon:'#fbf686',kiwi:'#dcaa61',passion:'#c9545e'})[id]);
   const col=(P,N,L)=>{
     const a=Math.atan2(L[0],L[2]),y=L[1]/(.466*h);
     if(id==='watermelon')return pal(.512+.452*sin(9*a+.323*sin(y*18+a*7)+.193*sin(y*42+4*a)+.24*sin(31*a))+.116*sin(y*51-a));
     if(id==='papaya')return pal(.18+.447*y+.17*sin(5*a+.018*y));
     if(id==='melon')return pal(.2+.425*abs(sin(5*a))**16+.235*sin(y*3));
     if(id==='coconut')return pal(.428+.157*sin(53*a+3*y)+.217*sin(74*a-2*y));
     return pal(.242+.164*sin(a*7+.11*y)+.218*y+.132*sin(47*L[0]+34*L[1]))
   };
   const p=pod(g,Z,[.472,.472*h,.469],col,{ribs:k,ridge:r,taper,dent:by(id,'fig avocado')?.027:.067,base:.031,power:.936,seg:id==='watermelon'?144:77,rows:49,gloss:by(id,'kiwi coconut')?.097:.365});
   if(id==='pitaya'){
     for(let i=0;i<24;i++){
       const a=i*2.39996,t=.14+i*.75/24,q=p(a,t);
       g.group([q[0]*.942,q[1],q[2]*.942],[0,a/DEG,0],()=>{
         leaf(g,Z,[55-t*51,0,17*sin(6*i)],.297,.086,'#8eb943',{shade:'#ff416e',curl:.026,thickness:.022,vein:.29,broad:-.513,round:.875,rib:'#ffbd8a'})
       })
     }
     Harvest.crown(g,.502,.186,6,'#abcd56',28,0);
     return
   }
   if(id==='coconut'){
     // A compact triangle of depressed germination pores near the stalk.
     ring(3,a=>{
       const q=p(a+.17,.931);
       const axis=V.norm([q[0],q[1],q[2]]),t=Q.from([0,0,1],axis);
       g.ball(V.mul(q,.973),[.048,.043,.018],'#3a2117',{q:t,seg:16});
       g.torus(V.mul(q,.986),.044,.009,'#6a4026',{q:Q.mul(t,Q.x(PI/2)),sr:22,sc:8})
     });
     for(let i=0;i<61;i++)pipe(g,t=>p(i*.618034+.013*sin(8*t+i),.125+.69*t),.0038,pal(.5+.429*sin(83*i)),23);
     return
   }
   const n=({kiwi:530,avocado:343,guava:132,fig:96,passion:186,papaya:54,melon:51,watermelon:12})[id];
   for(let i=0;i<n;i++){
     const a=i*2.39996,v=.063+.862*i/n;
     const q=p(a,v),color=id==='passion'?'#dfa479':pal(.436+.4*cos(i*12));
     if(id==='kiwi'){
       const end=V.add(V.mul(q,1.007),[.004,.012,.005]);
       g.cap(q,end,.0021,.00041,color,{seg:4})
     }else grain(g,q,color,(id==='avocado'?.019:.011)*(.62+.328*sin(i*8)))
   }
   const tip=p(0,.999);
   if(id==='melon'){
     g.cap(tip,V.add(tip,[.018,.122,0]),.044,.032,'#67843e');
     g.cap(V.add(tip,[-.159,.126,0]),V.add(tip,[.219,.106,.018]),.026,.036,'#75913b')
   }else if(id==='kiwi')spot(g,V.add(tip,[0,.005,.013]),[.107,.028,.105],'#644425');
   else g.cap(tip,V.add(tip,[.044,id==='fig'?.162:.074,0]),.036,.023,by(id,'fig watermelon guava')?'#78923c':'#674724')
 }
 // Each stone fruit has its own skin, ratio of length to girth, and
 // an empty recess in the flesh left by the kernel. The two cut faces
 // run from the lip of that recess to the meridian at the skin.
 function stonefruit(g,d){
   const {id,peel,flesh}=d,fig=id==='fig',av=id==='avocado';
   const [x,h,z,throat,spread,tilt]={
     plum:[.151,.244,.313,.357,.83,.029],
     peach:[.166,.228,.323,.472,.903,.048],
     apricot:[.16,.233,.277,.398,.891,.026],
     cherry:[.152,.241,.256,.504,.957,.03],
     fig:[.199,.234,.314,0,.757,.336],
     avocado:[.11,.24,.436,.487,.511,.332]
   }[id];
   const n=av?5:3;
   const pal=palette(peel,id==='peach'?'#fff49b':id==='avocado'?'#72a843':'#cc6070');
   const meat=palette(av?'#f7ed9a':flesh,av?'#6ea836':fig?d.inside:id==='cherry'?'#ffe797':'#fff3be');
   for(let j=0;j<n;j++){
     const k=j-(n-1)*.5,a=j*.716;
     setCut(g,id,j,k*(av?.262:fig?.46:.385),.041*cos(7*j)+.046*abs(k),[0,av?k*1.78:-11+k*2,(av?8:13)+6*k],()=>{
       const width=1+.042*sin(3*j);
       const shift=av?.144:-.034;
       const pole=(t,u,w)=>{
         const theta=PI*t,body=sin(theta),vec=cos(theta);
         const fat=width*body*(1-tilt*vec)*(1+.032*cos(5*theta+a));
         // One of the separated segments contains a larger core hollow.
         const pit=fig?0:.022*body+throat*max(0,1-((vec+shift)/(av?.556:.512))**2)**.749;
         const r=pit*(1-w)+fat*w;
         return [x*r*sin(u*spread)/sin(spread),-h*r*cos(u*spread),-z*vec]
       };
       // The recess and both cut faces use exactly the same samples at the lips.
       const shell=(u,t)=>pole(t,u*2-1,1),longitudes=52;
       g.add(skin(shell,29,longitudes),Z,(P,N,[x,y,z])=>pal(.208+.111*cos(78*x+101*z)+.084*sin(134*y-74*x)+.116*cos(17*z+x*34)),
             {gloss:id==='peach'?.078:.32,sheen:id==='peach'?.74:.49});
       if(!fig)g.add(skin((u,t)=>pole(t,1-2*u,0),23,longitudes),Z,meat(.11),satin);
       for(const s of [-1,1]){
         const side=(t,v)=>pole(t,s,v);
         g.add(skin((u,t)=>side(t,s===1?1-u:u),18,longitudes),Z,(P,N,[X,Y,Z])=>{
           const p=hypot(Y/h,X/x*sin(spread)),v=abs(Z/z);
           const edge=p+.28*v;
           const m=.029*cos(X*167+Z*41)+.038*sin(68*X-54*Z)+.034*cos(91*Y+13*Z);
           if(fig)return meat(.916-.346*edge+m);
           if(av)return meat(.943*edge**2.43+m);
           return meat(.69-.42*p+.11*sin(76*p)+m)
         },{gloss:.47,sheen:.36});
         pipe(g,t=>side(.012+.976*t,.985),t=>.0027+.0034*sin(PI*t),av?meat(.881):fig?'#ffdea3':pal(.372),41,{seg:5});
         if(fig){
           // Individual achene clusters radiate away from the flower axis.
           for(let l=0;l<12;l++){
             const t=.111+.077*l;
             const target=.696-.134*sin(l*14);
             pipe(g,u=>side(t+.043*sin(u*PI),.21+u*target),u=>.00121+.00104*u,'#ff9658',8,{seg:4});
             for(let r=0;r<4;r++){
               const p=side(t+.025*sin(l+r),.221+r*.159+.069*cos(l+r));
               g.ball(p,[.0063,.0085,.0064],r%2?'#ffcb62':'#ffe5a8',{seg:7,...gloss})
             }
           }
         }else if(!av){
           const tint=palette(flesh,id==='peach'?'#f3846d':peel);
           for(let r=0;r<12;r++){
             const t=.366+(id==='cherry'||id==='peach'?.022:.024)*r;
             pipe(g,u=>side(t+.029*sin(PI*u)+.009*cos(7*r),.031+.226*u),u=>.0032*(1-.634*u),tint(.315+.13*sin(r)),7,{seg:4})
           }
         }
       }
     },1-.07*sin(6*j))
   }
 }
 function watermelon(g,d){
   const {peel,flesh}=d;
   const color=palette(flesh,'#ffb1a0'),green=palette('#24744a',peel);
   for(let j=0;j<3;j++){
     const angular=.537+.043*cos(j*11),r=.549+j*.039,len=.065;
     const vertex=(a,z,k)=>[k*sin(a),r*.56-k*cos(a),z];
     setCut(g,d.id,j,(j-1)*.144,(1-j)*.258,[-86-11*j,27,-19+j*3],()=>{
       for(let s of [-1,1]){
         const face=(u,t)=>vertex((.5-u)*s*2*angular,len*s,.009+(r-.009)*t);
         g.add(skin(face,48,32),Z,(P,N,[x,y,z])=>{
           const k=hypot(x,r*.56-y)/r;
           if(k>.932)return green(.441+.166*cos(51*x));
           if(k>.829)return paper;
           return color(.073+.029*cos(117*x+87*y)+.226*k**4+.041*sin(42*x+7*y))
         },gloss);
         g.add(skin((u,t)=>vertex(s*angular,s*(u-.5)*len*2,.009+(r-.009)*t),12,32),Z,(P,N,[x,y,z])=>{
           const k=hypot(x,r*.56-y)/r;
           return k>.916?peel:k>.818?paper:flesh
         },satin);
         for(let i=-2;i<=2;i++){
           const a=i*.186+.012*sin(i*j);
           seed(g,vertex(a,s*(len+.001),r*(.517+.084*cos(3*i+j))),'#502028',.026,-a/DEG,.538)
         }
         for(let i=0;i<6;i++){
           const a=.477-.168*i;
           seed(g,vertex(a,s*len,r*(.237+.057*cos(22*i+j))),'#fff0cb',.011,-a/DEG,.548)
         }
       }
       g.add(skin((u,t)=>vertex((u-.5)*angular*2,len*(2*t-1),r),48,12),Z,(P,N,L)=>green(.454+.404*cos(L[0]*57+L[2]*11+j*43)),gloss);
       g.add(skin((u,t)=>vertex((.5-u)*angular*2,len*(2*t-1),.009),48,12),Z,flesh,satin)
     })
   }
 }
 function dice(g,d){
   const {id,flesh,inside,peel}=d;
   const small=d.slice==='切丁',r=small?.244:.312;
   // Flat bottom row with a loose piece and a small supported upper layer.
   const seats=small?[[-1.09,-.56,0,3],[0,-.549,0,-1],[1.073,-.587,0,4],[-1.149,.519,0,3],[.006,.55,0,-7],[1.141,.526,0,-4],[-.608,-.123,1,19],[.662,.016,1,-6],[-.142,1.82,0,32]]:
     [[-.551,-.61,0,3],[.584,-.614,0,-6],[-.612,.516,0,9],[.55,.526,0,1],[.047,.016,1,22],[1.51,1.45,0,-21]];
   // Contact heights in cube sides, including raised seeds, textured flesh,
   // ridges and pores. Re-fit with qa/ingredient-stack.py after edits.
   const heights={
     potato:[.99901,.99945],sweetpotato:[.98886],taro:[.99083],daikon:[.99696],
     tomato:[.99927,1.00738],eggplant:[.98507],pumpkin:[.99052],wintermelon:[.9922],
     luffa:[.99018],mango:[.9988,.99943],pineapple:[.9922],papaya:[.99859,.9989],
     guava:[.9863],pitaya:[1.01111,1.00379],apple:[.97798,.99363],pear:[.9863],
     cantaloupe:[.99164],cheese:[1.00015,1.00017],bread:[.9999,.99991],salmon:[.99153],
   }[id];
   const cheese=id==='cheese',bread=id==='bread',salmon=id==='salmon',tomato=id==='tomato';
   const round=by(id,'eggplant luffa sweetpotato pumpkin apple pear guava');
   const peeled=by(id,'taro potato wintermelon carrot papaya mango cantaloupe melon');
   const withSkin=round||tomato||bread||salmon;
   const texture=palette(flesh,inside),husk=palette(peel,flesh);
   const fibers=by(id,'pineapple wintermelon daikon luffa taro');
   const edge=palette(flesh,by(id,'tomato papaya')?'#ffc287':milk);
   const grain=by(id,'pitaya bread eggplant guava luffa tomato');
   for(const [j,[x,z,floor,yaw]] of seats.entries()){
     const half=r*.5,index=j*13+id.charCodeAt(2);
     const sid=[2,-1,1,3,1,3,3,2,-3][j];
     const intact=withSkin&&(j%3!==1||id==='eggplant'||id==='sweetpotato');
     const corner=cheese?13:round?6:bread?11:small?10:8;
     const slant=round?.217:.038,tw=sin(index);
     const bias=round?.076:.043;
     const clearance=floor?1:small?1.068:1.045;
     const lift=floor?(heights?.[j-(small?6:4)]??1):0;
     g.group([x*r*clearance,lift*r,z*r*clearance],[0,yaw+(floor?12:5)+.79*tw,0],()=>{
       // Six patches meet on the same rounded, slightly irregular cube.
       // The solid is skewed in X and Z while the support faces stay level.
       for(let axis=0;axis<3;axis++)for(const s of [-1,1]){
         const face=(axis+1)*s,top=axis===1,key=index+face*3.1;
         const rind=intact&&sid===face;
         const holes=[];
         if((cheese||bread)&&face!==-2){
           const n=cheese?2:13;
           for(let i=0;i<n;i++){
             const a=i*2.39996+key;
             const t=(cheese?.366:.753*sqrt((i+.2)/n));
             holes.push([sin(a)*t,cos(a)*t,(cheese?.236:.058)*(1+.423*sin(i*39+key))])
           }
         }
         const width=1-.033*cos(index),height=1-.035*sin(3*index);
         const coord=(u,v)=>{
           const a=[0,0,0];a[axis]=s;a[(axis+1)%3]=s*u;a[(axis+2)%3]=v;
           const k=1/pow(1+abs(u)**corner+abs(v)**corner,1/corner);
           let [i,b,c]=a;
           let h=i*k*(width+bias*c*tw)+slant*tw*b;
           let y=b*k;
           let w=c*k*(height+bias*i*sin(index*2))+.063*sin(3*index)*b;
           if(round){
             h+=.054*c*b*tw;w+=.102*b*sin(index+2.7);
           }
           // Bread pores and cheese eyes are real concave wells, vanishing
           // before the boundary so neighboring patches close exactly.
           if(holes.length){
             let depth=0;
             for(const [p,q,r]of holes){
               const d=((u-p)**2+(v-q)**2)/(r*r);
               if(d<1)depth=max(depth,r*.57*(1-d)**1.53)
             }
             if(axis===0)h-=s*depth;
             if(axis===1)y-=s*depth;
             if(axis===2)w-=s*depth
           }
           return [half*h,half*y,half*w]
         };
         const resolution=cheese?22:bread?22:salmon?24:round?14:12;
         const mesh=skin((u,t)=>coord(2*u-1,2*t-1),resolution,resolution);
         const result=palette(flesh,peel),vary=palette(flesh,inside);
         g.add(mesh,Z,(P,N,L)=>{
           const [i,b,c]=V.mul(L,1/half);
           const uv=face===1||face===-1?c:i;
           const noise=.038*cos(135*i+43*c+23*b+key)+.036*sin(48*i-36*b+41*c);
           if(rind)return husk(.054+.041*sin(9*uv+key)+noise);
           if(salmon){
             const w=abs(sin((b*.72+c*.541-.324*i+.155*abs(i+c*.49)+.053*sin(4*c))*9.74+index));
             return w<.33?vary(.764+noise):texture(.115+noise)
           }
           if(cheese||bread){
             const d=max(0,1-abs(L[axis]/half));
             const shade=d>0&&abs(N[axis])>.776?d:0;
             return bread?vary(.038+noise+min(.35,shade*5)):result(.09+.039*i+noise+min(.86,shade*4))
           }
           if(tomato)return edge(.08+.168*(.5+.5*cos(4*i+3*c+key))+.062*b+noise);
           if(fibers){
             const density=abs(sin(15*uv+sin(4*b+i)+key))**6;
             return texture((id==='taro'?.023:.162)+.16*density+noise)
           }
           if(peeled)return edge((id==='cantaloupe'?.167:.092)+.047*b+.05*tw+noise);
           return texture(.062+.107*b+.051*tw+noise)
         },{gloss:bread?.108:by(id,'taro potato')?.205:tomato?.563:.411,sheen:.39});
         if(rind||face===-2)continue;
         // A normal-aligned oval is planted at a point on this very face.
         // Avoid assigning seeds to the rind, or to the bottom of the cut.
         const oval=(u,v,ru,rv,c,a=0,depth=.028)=>{
           const p=coord(u,v),du=V.sub(coord(u+.006,v),p),dv=V.sub(coord(u,v+.006),p);
           const n=V.norm(V.cross(du,dv)),q=Q.mul(Q.from([0,0,1],n),Q.z(a));
           g.ball(p,[ru*half,rv*half,depth*half],c,{seg:9,gloss:.382,q})
         };
         if(tomato&&sin(j*5+face)>.041){
           const c0=sin(key+1.6)*.174,c1=.143*cos(key);
           const soft=palette('#e43221','#ffb840');
           const pulp=(a,z)=>{
             const u=c0+.55*sin(a)*z,v=c1+.412*cos(a)*z;
             const p=coord(u,v);p[axis]+=s*half*(.062*(1-z*z)-.007);return p
           };
           g.add(skin((u,z)=>pulp(T*u,z),30,6),Z,(P,N,L)=>soft(.41+.218*cos(L[0]*61+L[2]*47)),{gloss:.618,sheen:.316});
           for(let k=0;k<5;k++){
             const a=k*T/5+key,p=pulp(a,.557+.074*cos(j*3+k));
             const n=[0,0,0];n[axis]=s;
             g.ball(p,V.mul([.067,.116,.037],half),'#ffda79',{q:Q.mul(Q.from([0,0,1],n),Q.z(a)),seg:10,gloss:.47})
           }
         }else if(id==='taro'){
           for(let k=0;k<8;k++){
             const a=k*2.4+key,t=.702*sqrt((k+.61)/8);
             oval(sin(a)*t,cos(a)*t,.017,.058+.035*sin(j*21+a),'#a86982',-.257+.27*sin(k),.013)
           }
         }else if(grain&&!bread&&!tomato){
           const black=id==='pitaya',count=black?9:5;
           const mask=!black&&cos(j+face*17)<-.105;
           if(mask)continue;
           for(let k=0;k<count;k++){
             const a=key+k*2.398,t=(black?.829:.46)*sqrt((k+.31)/count);
             oval(t*sin(a),t*cos(a),black?.042:.064,black?.064:.105,inside,a*9,.026)
           }
         }
         if(id==='pineapple'||id==='luffa'||id==='wintermelon'){
           for(let i=0;i<4;i++){
             const d=(i-1.5)*.39+.058*cos(i+key);
             pipe(g,t=>coord(d+.025*sin(8*t+i),1.42*t-.74),t=>.0005+.0016*sin(PI*t),edge(.422),9,{seg:4})
           }
         }
       }
     })
   }
 }
 // Static support heights are solved offline from the triangles, not
 // recomputed on the user's phone. See qa/ingredient-rest.py.
 const rests={
   abalone:[.111519,.111519,.111519,.111521,.111521],
   anise:[.060212,.058206,.059491,.063624],
   apricot:[.234354,.234295,.228586],
   arugula:[.011218,.013991,.045693,.058894,.029939,.066804,.061524,.056808,.017753,.017858,.017716],
   asianpear:[.038132,.043342,.035274,.038076,.046305,.119402,.124739,.124800,.132194,.203327,.217934,.217108,.285168,.296816],
   asparagus:[.078994,.253842,.378930,.075028,.276651,.271861],
   avocado:[.243923,.252498,.257892,.273875,.267661],
   bamboo:[.082272,.190119,.198869],
   banana:[.094451,.188088,.194006],
   beet:[.078727,.158100,.172719],
   bell:[.057499,.114386,.096208,.115640,.254643,.245667,.297033],
   bitter:[.051511,.147558,.259528,.393091],
   blackberry:[.173878,.009112,.028043,.037264,.009548],
   blueberry:[.170000,.402785,.007573,.011272,.017016,.007882],
   bokchoy:[.011786,.014557,.033729,.024168,.027053,.041025,.053646,.038204,.038233,.038234,.038267],
   brisket:[.124073,.137453,.135414,.123250,.243755],
   broccoli:[.189909,.186814,.181811],
   broth:[.130000,.130000],
   burdock:[.038132,.043342,.035274,.038076,.046305,.119402,.124739,.125536,.132194,.203327,.217934,.217108,.285168,.296816],
   cabbage:[.021878,.027495,.024539,.029570,.035981,.030733,.042814,.023541,.067055,.047684,.044769,.048011,.065776,.043578,.075230,.093427,.047102,.127444,.103798,.134314,.173244,.104519],
   carrot:[.038132,.043342,.035274,.038076,.046305,.119402,.124739,.124800,.132194,.203327,.217934,.217108,.285168,.296816],
   cauliflower:[.186460,.186814,.182356],
   celery:[.051023,.055342,.102551,.048458,.084079,.089392],
   celtuce:[.038132,.043342,.035274,.038076,.046305,.119402,.124739,.124800,.132194,.203327,.217934,.217108,.285168,.296816],
   chayote:[.038132,.043342,.035274,.038076,.046305,.119402,.124739,.124800,.132194,.203327,.217934,.217108,.285168,.296816],
   cherry:[.241978,.241085,.234025],
   chicken:[.046989,.307177,.302697,.390285,.360513,.310659,.378760,.360076],
   chili:[.040620,.040620,.106104,.202829,.285311,.362285],
   chive:[.029137,.029102,.032940,.033336,.028507,.058444,.071728,.071192,.065382],
   choysum:[.010230,.026543,.025926,.015517,.040476,.033833,.043501,.035615,.035442,.035676],
   coconut:[.101652,.106965,.103411,.102685,.185211,.157862,.161009],
   crab:[.033120,.046941,.052882,.070078,.054832,.077730,.049323,.072518,.046617,.074295,.075197,.079870,.076326,.060561,.075066,.091929,.065127,.073171,.091707,.084701,.088306,.089548,.092476,.102063,.067122,.077478,.103451,.087867,.132381,.104772,.101262,.124198,.099840,.095176,.119359,.105437,.117456,.104131,.142873,.146608,.120098,.133068,.109035],
   cranberry:[.091658,.180706,.184154],
   crown:[.010811,.022958,.027384,.026097,.040945,.053641,.089928,.077979,.017753,.017858,.017716],
   cucumber:[.095781,.188809,.196809],
   daylily:[.093107,.088260,.084579,.090534,.095819,.126725,.086555,.110877],
   duckmeat:[.062335,.095833,.104455,.090234,.091182],
   egg:[.090125,.184488,.190931],
   fig:[.239017,.249884,.259125],
   fishhead:[.038019,.332151],
   gailan:[.010099,.024926,.025879,.030776,.035935,.052848,.088374,.068529,.070390,.070418],
   garlic:[.034173,.047174,.034796,.033125,.057350,.044149,.072892,.104793,.040585,.041518,.137969,.036810,.034839,.036789,.035767,.111230,.176426,.041091,.057165,.076408,.054330,.056682,.032691,.043480,.120018,.037694,.181697,.180379,.085952,.164203,.116459,.124668,.171865,.202503,.266118,.128828,.162314,.138678,.193904,.200400,.184400,.215354,.252214,.232900,.280308,.241489,.200025,.234759],
   ginger:[.024174,.023656,.024522,.023416,.026333,.039057,.046622,.064258,.089567,.060558,.085666,.059635,.067391,.102635,.090084,.073207,.125634,.145660,.035253],
   grape:[.163698,.159205,.152275,.151263,.149531,.153838,.156984,.427261,.420493],
   grapefruit:[.129951,.121343,.136814,.131576],
   greenpepper:[.057499,.114386,.096208,.115640,.254643,.245667,.297033],
   kangkong:[.018518,.031694,.021661,.008219,.079101,.074848,.082027,.047851,.047900,.047783,.048020,.047809],
   kelp:[.013739,.058938,.038125,.070181,.046849,.004550,.104164,.066327,.086555,.051195],
   kiwi:[.086367,.174089,.174889],
   knuckle:[.065426,.128829,.117560,.128435,.112518],
   kombu:[.030786,.048746,.054574,.057597,.058835],
   kumquat:[.099499,.206663,.226573],
   lamb:[.107407,.109209,.108273],
   lemon:[.098136,.192859,.205119],
   lettuce:[.025780,.016330,.017868,.050086,.078828,.113219],
   longan:[.204151,.190322,.227599],
   lotus:[.039704,.114609,.176486],
   lychee:[.220181,.197544,.237061],
   mandarin:[.088328,.082534,.093090,.089512],
   mangosteen:[.124000,.107384,.137640,.118916,.112840],
   melon:[.157229,.151848,.147654,.144776,.144204,.145813,.149441,.402814,.415356],
   mince:[.174004,.175576,.175547],
   mint:[.018738,.044857,.020800,.025050,.028009,.041691,.112817,.028184,.058709,.102137,.083863,.085693,.187607,.102367,.188014],
   mulberry:[.170000,.010063,.018322,.008801,.009604],
   mungsprout:[.050292,.073816,.064577,.050246,.149035,.178374,.142184],
   napa:[.010414,.026943,.023921,.023343,.052450,.048108,.057384,.037784,.037869,.037902,.037912],
   nori:[.007753,.019321,.016133,.021399,.017206,.008161,.022495,.029585,.031849,.021441],
   okra:[.113197,.218537,.240193],
   onion:[.034500,.034500,.118453,.221921],
   orange:[.129951,.121343,.136814,.131576],
   passion:[.045065,.052480,.040328,.050592,.053703,.044244,.099093,.141750,.041887,.052279,.049181,.040600,.055145,.049837,.043324,.097381,.053567,.042742,.057929,.047929,.042506,.139548,.054014,.103984,.127422,.047832,.211801,.270029,.097547,.150103,.156585,.135026,.092127,.176434,.103435,.133633,.149482,.109378,.253935,.133947,.164710,.214591,.286961,.326519,.300687],
   peach:[.228834,.229142,.224966],
   persimmon:[.101954,.190534,.196124],
   plum:[.245186,.244801,.238369],
   pomegranate:[.085365,.081503,.073574,.075301,.070971,.064202,.065970,.077523,.065740,.077502,.085314,.067648,.089425,.075296,.068877,.077715,.064708,.063968,.068111,.075101,.070171,.083492,.081815,.066790,.085561,.066932,.162496,.177426,.153375,.150288,.219809,.132287,.130713,.187525,.172142,.131954,.177445,.171967,.165785,.146960,.132823,.196896,.274446,.287645,.322032,.211423,.288726,.261342,.278121,.230270,.266785,.290329],
   pomelo:[.129951,.121343,.136814,.131576],
   porkbelly:[.140316,.126732,.133631,.142839,.296999],
   qingjiang:[.023208,.029898,.027488,.029328,.061439,.066742,.058796,.055145,.055161,.055167,.055184],
   rambutan:[.227873,.189060,.228674],
   raspberry:[.170000,.038953,.008137,.010418,.017260],
   ribs:[.142497,.129079,.130264,.142811,.334663],
   ricevinegar:[.085791,.031920,.012320,.007840],
   rockcandy:[.086000,.021000,.022935,.024440,.023825,.023362,.026227,.025325,.023677,.021440],
   rosemary:[.035715,.034743,.039058,.034428,.020832,.038046,.032524,.035367,.044727,.035049],
   salt:[.086000,.010379,.020476,.014549,.017533,.027794,.013899,.014500,.013016,.011024,.042576,.014526,.013203,.011880,.014146,.014381,.017064,.011616,.052085,.014433,.012758,.012395,.014324,.014192,.012023,.012158,.014246,.014286,.029762],
   scallion:[.020384,.037017,.038806,.020560,.043047,.020855,.020487,.020491,.020504,.020883,.020490,.020471,.020464],
   scallop:[0,.000149,.000174,.000149],
   seagrape:[.168521,.168531,.175813],
   shallot:[.034500,.034500,.118453,.221921],
   shiitake:[.066295,.164910,.173400],
   soupbone:[.184370,.192622,.193344],
   soysauce:[.085791,.031920,.012320,.007840],
   soysprout:[.049979,.067803,.050580,.050246,.142869,.128329,.157151],
   spinach:[.020786,.010602,.012175,.024578,.024705,.049596,.055807,.032586,.032555,.032638],
   spleaf:[.009101,.026478,.025696,.027058,.066150,.071824,.072144,.032586,.032555,.032638],
   strawberry:[.082987,.185230,.197465],
   tendon:[.082184,.073508,.078597,.088535,.103950,.080103,.183408],
   thigh:[.117690,.121537,.131923,.122184,.117521],
   trotter:[.238854,.224923,.226422],
   wakame:[.026993,.086484,.096675,.086048,.065408],
   waterbamboo:[.078400,.184006,.194948],
   watermelon:[.082860,.242972,.372040],
   welsh:[.000186,.000105,.000146,.000142,.000164,.000113,.000126,.000092,.000059,.000111,.000190,.074435,.073640,.074429],
   wings:[.079118,.061777,.018402],
   yam:[.078412,.157703,.172259],
   zucchini:[.095781,.187276,.195198],
 };
 // A second, small rotation settles a whole piece around its actual
 // centre. All child details (fibres, seeds and skin) follow that piece.
 const tilts={
   abalone:[[0.000553,2.3e-05,-0.141421,3.458579],[0.000553,2.3e-05,-0.141421,3.458579],[0.000553,-2.3e-05,0.141421,3.458579],[0.000547,-6.8e-05,0.424264,3.424264],[0.000547,-6.8e-05,0.424264,3.424264]],
   anise:[[0.000177,-1.2e-05,-0.06066,-1.06066],[-0.000228,-9.8e-05,-2.080761,6.319239],[-0.001095,0.00357,12.86066,4.33934],[-0.001051,-1.2e-05,6.788225,-18.788225]],
   arugula:[[-0.000915,-0.000119,1.06066,-7.06066],[0.000397,-0.000354,2.899138,3.747666],[0.013587,0.006286,6.0,-5.8],[0.014219,0.032559,0.919239,0.919239],[0.01543,0.028924,-2.72132,1.97868],[-0.011861,0.074059,0.22254,-10.748023],[0.059551,0.016489,7.436753,-6.136753],[-0.032716,0.048072,5.258579,10.158579],[7e-06,0.0,0.0,5.6],[-5e-05,0.0,-0.141421,-7.358579],[-3e-06,1.7e-05,-2.12132,-0.22132]],
   asparagus:[[0.0,-0.0,-1.358579,-2.258579],[0.0,0.0,-6.385281,8.485281],[0.067471,-0.003494,-2.05061,-9.55061],[0.0,-0.0,-1.202082,-1.202082],[0.065294,0.015735,-1.22132,-21.87868],[0.058279,-0.004091,-2.444722,-27.040559]],
   bokchoy:[[-0.000517,0.000347,-2.687006,-3.312994],[0.014616,0.008325,5.444722,3.323402],[0.002729,-0.017565,-2.12132,-6.87868],[0.048802,0.010823,-3.737258,2.262742],[-0.000319,0.010152,3.218377,-0.281623],[0.005226,0.007212,5.055278,-2.440559],[0.073917,-0.017236,4.075736,-16.075736],[0.000257,3.4e-05,-0.4,3.0],[7.2e-05,0.000257,-2.899138,0.777817],[-4.3e-05,0.000283,-3.181981,-0.46066],[-0.000237,9.1e-05,-1.06066,-2.73934]],
   brisket:[[-6.4e-05,9e-06,-0.523402,-3.323402],[-0.000102,0.0,0.0,-5.1],[-6.9e-05,6.5e-05,-3.781981,-3.181981],[-3.6e-05,-5.1e-05,2.757716,-1.684924],[0.011226,-0.019797,6.989949,-0.11127]],
   broccoli:[[0.0,0.0,0.0,0.0],[0.0,0.012199,-23.3,0.0],[-0.005774,-0.005569,13.010765,-13.010765]],
   broth:[[0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0]],
   cabbage:[[6.1e-05,-0.000723,5.524264,0.424264],[-6e-06,-9e-06,2.53934,-1.26066],[-0.000471,0.007117,-5.022183,-0.777817],[0.000364,-0.000686,5.899138,2.899138],[-0.000349,0.008496,2.8,0.0],[-0.008166,0.023127,-6.579037,-4.879037],[-0.001173,0.003366,4.808326,-5.008326],[0.000281,0.029479,1.1,0.0],[0.004766,-0.007286,10.748023,-6.22254],[-0.041926,-0.03496,-8.4,0.0],[0.076779,0.020995,1.9,0.0],[-0.040991,0.043762,-8.510765,3.959798],[-0.002616,-0.04313,-4.22132,2.12132],[-0.053047,0.034772,-10.02132,-2.12132],[0.075978,-0.000189,5.4,0.0],[-0.0486,0.029909,0.9,0.0],[-0.020331,0.076323,3.882843,5.717157],[0.05668,0.005375,-7.197918,-1.202082],[-0.079749,0.003739,4.5,0.0],[0.064736,-0.043937,-4.775379,-10.424621],[-0.032655,-0.070756,-10.748023,-4.02254],[0.034824,0.049652,2.8,0.0]],
   cauliflower:[[-0.003432,0.003035,-8.024621,-8.924621],[0.0,0.013662,-23.3,0.0],[-0.006235,-0.006028,12.586501,-12.586501]],
   celery:[[-0.000172,-0.000772,0.9,-0.2],[0.041097,0.002805,-0.4,0.0],[0.041518,-0.01959,-0.72132,-21.87868],[0.0,0.000489,-0.6,0.0],[0.042364,-0.004571,3.901219,-16.101219],[0.048482,0.021957,-0.812637,-19.0832]],
   chicken:[[0.0,0.0,0.0,0.0],[0.000429,-0.002567,-1.7,0.0],[0.055669,0.023691,-0.494975,-0.494975],[0.031008,-0.007314,-0.758579,-0.141421],[0.042883,2.3e-05,-1.041421,0.141421],[-0.055669,0.023691,-0.494975,0.494975],[-0.02956,-0.00983,-0.958579,0.141421],[-0.042883,2.3e-05,-1.041421,-0.141421]],
   chive:[[0.005325,0.013366,-20.202439,4.068124],[0.003531,0.011333,-17.575736,2.775736],[0.000298,0.016095,-21.6,0.2],[-0.00051,0.012342,-20.12132,-0.42132],[0.000713,0.012672,-21.0,0.6],[0.031542,0.042708,-20.202439,-0.797561],[0.042778,-0.014141,-16.242641,-9.457359],[0.02256,-0.002569,-16.808326,-0.574517],[0.062612,0.034045,-20.485281,-2.285281]],
   choysum:[[-0.000243,-0.00072,3.692031,-1.343503],[0.00303,0.01257,2.616295,-3.383705],[-0.001627,5.3e-05,-0.424264,-11.375736],[0.029336,-0.030039,-0.4,0.848528],[-0.033394,0.037631,8.485281,-0.514719],[0.002519,0.037334,0.0,-6.0],[0.040433,0.041412,7.212489,-11.65513],[0.000326,0.0,0.0,3.6],[-0.000908,0.0,0.0,-12.0],[0.00012,0.000192,-2.545584,1.754416]],
   crab:[[0.0,0.0,0.0,0.0],[-0.003547,0.000945,-4.161522,1.838478],[0.003546,-0.009372,1.549242,6.363961],[-0.007747,0.009109,-0.458579,8.858579],[0.048733,0.003728,-4.384062,-2.086501],[-0.04024,-0.039801,-15.132085,7.355635],[2.6e-05,-2.6e-05,0.141421,0.141421],[0.050164,0.021807,-2.616295,-9.100862],[-0.019605,-0.012686,3.141421,-6.741421],[0.003258,-0.002144,6.22254,0.57746],[-0.006556,-0.031667,6.0,0.4],[-0.056901,0.000502,-2.8,18.0],[0.040835,0.044121,-8.16188,-11.808683],[-0.056516,-0.026356,3.254416,10.546299],[-0.016015,0.038263,6.22254,-5.77746],[0.042384,0.009297,-2.485281,8.202439],[-0.031103,-0.052574,-4.626346,7.626346],[-0.003621,0.049935,9.53934,-3.43934],[-0.017975,-0.02166,-9.382338,8.288225],[-0.043898,0.033396,15.768481,8.555992],[0.027378,0.055742,3.381981,-8.818019],[-0.042047,-0.031096,6.125841,7.2832],[0.023961,0.054722,15.323402,8.240559],[-0.02276,-0.007523,-7.77868,-4.07868],[0.00252,0.050987,5.252334,1.652334],[0.004076,0.043375,2.703301,0.696699],[0.010294,-0.032231,-14.707821,-0.479899],[0.009536,0.030403,6.22254,-15.86518],[0.041635,0.023713,-0.24386,-8.34386],[-0.040732,0.000287,-1.760303,11.030866],[0.031907,0.026755,18.879751,-3.890812],[-0.009837,-0.005401,-12.408683,10.8832],[-0.033694,-0.01177,14.172287,0.570354],[0.000515,0.057629,15.828784,-7.707464],[-0.002993,-0.019298,1.197918,11.080761],[-0.02136,0.043792,5.375736,-0.424264],[-0.048593,-0.029137,-6.920963,-7.364318],[-0.042461,0.004481,-2.909545,2.290455],[0.022966,0.031182,4.757359,6.827922],[0.03225,-0.018596,-16.647161,-3.889087],[-0.0208,0.024412,9.230152,1.530152],[0.014778,-0.058859,-8.667262,-2.403301],[-0.044069,0.00309,-7.333095,16.018377]],
   crown:[[-0.000174,-0.000591,4.666905,-1.466905],[0.043738,-0.022996,-4.275736,-11.575736],[0.007498,0.000113,-3.003301,-9.545942],[0.006118,0.00243,0.0,-10.3],[-0.011886,0.011458,12.0,0.0],[-0.016211,0.011211,-1.802082,-9.60452],[0.045765,0.03977,9.970206,-3.379037],[0.03788,0.03832,1.170206,-7.000357],[7e-06,0.0,0.0,5.6],[-5e-05,0.0,-0.141421,-7.358579],[-3e-06,1.7e-05,-2.12132,-0.22132]],
   daylily:[[-8.9e-05,0.000126,8.261017,4.261017],[-1.4e-05,2.4e-05,6.363961,2.906602],[0.000142,-4.2e-05,1.679037,5.727565],[-0.000189,4.1e-05,2.12132,9.62132],[4.2e-05,-1.7e-05,2.12132,4.336039],[0.000111,-5e-05,3.875736,11.575736],[-1e-05,0.00019,8.485281,0.385281],[6.3e-05,-0.000165,6.9,3.0]],
   duckmeat:[[-0.000102,-8.7e-05,-1.284924,1.484924],[0.022697,3.5e-05,0.46066,13.06066],[0.012178,0.00016,2.103301,8.303301],[0.031485,-0.000457,1.945584,16.666905],[0.055296,-0.006025,1.484924,15.584924]],
   fishhead:[[0.0,0.0,0.0,0.0],[-0.002513,-0.004452,-19.641421,3.741421]],
   gailan:[[-0.000184,-0.000442,2.687006,-1.187006],[0.019365,0.053624,4.666905,-0.818377],[0.002575,-0.01808,-4.242641,-7.242641],[0.050553,0.022198,-3.132085,-14.532085],[-0.04785,0.050107,14.899138,2.899138],[0.013822,0.036146,8.68873,0.989949],[0.014453,0.053232,19.424621,-9.545942],[0.000119,0.0,0.0,17.8],[5.9e-05,0.0,0.0,4.7],[-5.1e-05,-4e-06,0.282843,-3.934315]],
   ginger:[[0.0,0.000499,-5.4,0.0],[0.00011,0.000855,-9.276598,1.202082],[-0.000203,0.000261,-2.82132,-2.12132],[9.5e-05,0.000914,-10.13934,1.06066],[-0.006159,0.006199,4.7,0.0],[-0.003385,0.008642,-10.52132,-2.12132],[-0.002585,0.004962,-0.802944,1.697056],[-0.004525,0.045317,1.62132,-2.12132],[-0.00355,0.034161,-11.142641,-4.242641],[0.036715,0.025596,2.124264,0.424264],[-0.004533,0.000494,-6.163961,-6.363961],[0.02368,0.042748,1.5,0.0],[-0.00044,0.030259,0.67868,-2.12132],[-0.002452,0.000595,-8.106602,-6.363961],[0.034582,0.020217,11.7,0.0],[-0.017069,0.04235,5.17868,2.12132],[0.050045,0.030175,1.641421,0.141421],[0.022544,0.002457,-14.561017,-8.061017],[0.000194,-0.052201,2.918019,-1.06066]],
   kangkong:[[-4.9e-05,1.2e-05,-0.141421,-0.558579],[0.045291,0.019436,0.019744,-4.537615],[-0.000896,0.00023,-6.788225,-8.482338],[0.000746,-0.000604,4.242641,6.442641],[0.00051,0.0,0.0,2.6],[-0.019787,0.042877,9.87868,-3.4],[0.000492,0.00032,-1.897056,3.197056],[-0.0,-0.0,5.727565,-0.436396],[0.0,0.0,7.707464,-4.707464],[0.0,0.0,9.828784,-6.858936],[0.0,0.0,12.0,-3.8],[-0.0,-0.0,10.93934,2.018019]],
   kelp:[[-0.000309,-0.001953,4.666905,-2.633095],[-0.00055,-2.2e-05,0.494975,10.373654],[0.010295,0.018419,2.858579,5.058579],[-0.004446,5.3e-05,0.282843,14.434315],[-0.001414,0.000545,-1.979899,-3.394618],[0.048492,-0.049024,10.606602,0.336039],[-0.028696,-0.071991,-7.101219,12.301219],[0.069453,0.014085,5.303301,-2.375379],[0.039057,-0.02848,-2.454058,-5.045942],[0.051971,0.036078,6.22254,-3.079899]],
   knuckle:[[-5.5e-05,-2e-05,-0.46066,1.26066],[0.009058,0.007594,0.565685,2.665685],[0.021415,0.011435,-0.87868,7.863961],[0.009053,0.001175,0.224264,2.745584],[0.032174,0.012962,-1.03934,10.06066]],
   kombu:[[1.9e-05,-0.001397,5.1,0.2],[8.6e-05,1e-06,3.919239,-0.602082],[0.000383,0.00067,-4.797918,1.197918],[0.000269,0.001338,5.080761,-0.602082],[0.000398,0.001515,-7.06066,0.86066]],
   lamb:[[0.00052,-0.001191,-14.262742,-3.420101],[0.001317,-0.00107,-10.409545,-8.261017],[0.001452,-0.00056,-7.663961,-10.606602]],
   lettuce:[[0.000316,0.000815,-9.381981,3.181981],[0.000276,-0.000189,1.202082,1.802082],[0.000583,0.000374,-2.601219,4.101219],[0.019441,-0.008192,1.838478,-5.12132],[0.009074,0.052816,4.384062,-1.198781],[-0.004757,-0.006118,3.561017,8.061017]],
   mint:[[0.00012,0.000658,-4.122183,0.777817],[0.000494,-0.000372,-3.624264,-6.424264],[-0.00033,0.000572,-3.197056,-1.897056],[0.000301,2.8e-05,-0.896699,7.424621],[0.000101,-3e-06,-0.096699,-7.624621],[-0.001117,-0.004149,-3.87868,-2.12132],[0.01097,-0.00594,-2.798276,-7.919596],[0.029986,-0.017503,2.57868,-2.12132],[0.053401,0.001801,-0.985281,8.485281],[0.038621,0.038189,-2.890455,-5.061017],[0.074167,-0.017723,6.919239,1.802082],[8.2e-05,0.051838,0.353553,11.646447],[-0.038723,-0.054454,-3.914719,-8.485281],[-0.073444,-0.033387,8.651115,1.029794],[0.00151,0.031789,2.857359,4.242641]],
   mungsprout:[[-0.000174,-0.000584,8.626703,1.126703],[0.054723,0.03255,2.12132,-26.649242],[0.003115,0.00015,-5.717157,-10.634315],[5.2e-05,-0.000685,8.12132,-0.42132],[-0.043129,0.064486,25.597265,17.429141],[-0.006913,0.083804,14.042998,-4.279037],[0.026046,0.074436,8.285281,7.885281]],
   napa:[[0.0,-3.7e-05,0.2,0.0],[0.061187,0.038503,2.520101,-5.494618],[0.018938,-0.015029,1.626346,-7.626346],[0.033816,-0.004862,3.040559,0.640559],[-0.034792,0.037542,8.485281,1.385281],[0.065241,0.039026,6.919239,-1.202082],[0.06129,-0.009072,2.12132,-25.495837],[0.000222,-9.4e-05,0.636396,1.515076],[9e-06,0.000278,-1.838478,0.055635],[2.8e-05,0.000321,-2.12132,0.17868],[-0.00028,0.0,0.0,-1.9]],
   nori:[[1.9e-05,-0.000106,1.06066,0.56066],[-0.000292,6.7e-05,1.06066,2.018019],[-0.009825,0.011653,-1.06066,-2.16066],[-0.001174,0.000452,2.262742,3.137258],[-0.000167,0.000611,-2.981981,-0.418019],[0.02328,-0.049624,4.242641,-5.557359],[0.000976,0.028026,0.0,4.2],[0.078468,-0.001718,0.0,-16.7],[0.03628,-0.004453,0.0,2.8],[0.004215,0.026476,0.0,6.0]],
   porkbelly:[[-5.2e-05,3.5e-05,-1.52132,-2.12132],[-3e-05,-1.3e-05,0.6,-1.3],[-3e-05,1.1e-05,-0.46066,-1.26066],[-1.6e-05,-3e-05,1.202082,-0.602082],[-0.001378,0.000448,-10.387006,14.404163]],
   qingjiang:[[-0.000185,0.000239,-3.62132,-2.12132],[0.023185,0.014625,1.343503,-0.099138],[0.022792,0.000735,-2.485281,-7.785281],[0.000487,-0.000491,4.042641,4.842641],[-0.005374,0.015249,6.505382,-2.005382],[0.030302,0.066877,15.509545,-9.109545],[0.075046,0.024493,-1.358579,-12.741421],[0.000177,2.4e-05,-0.282843,2.065685],[4e-05,0.000244,-2.757716,0.436396],[-3e-05,0.000269,-3.040559,-0.319239],[-0.000155,7.8e-05,-0.919239,-1.797918]],
   ribs:[[8.7e-05,2.7e-05,0.565685,-1.834315],[5.8e-05,6e-06,0.141421,-1.358579],[9.8e-05,6e-06,0.141421,-2.258579],[6.5e-05,7e-06,0.141421,-1.358579],[0.041244,-0.001605,-8.826703,8.15614]],
   rosemary:[[0.000417,0.00061,3.40452,-3.040559],[3.9e-05,0.00089,7.373654,-0.494975],[0.0006,0.017693,5.939697,-0.769134],[0.000241,0.000329,2.12132,-2.12132],[-0.03386,0.049834,4.924264,11.575736],[0.000822,0.040834,6.422897,-0.777817],[7.6e-05,0.000509,4.197918,-0.919239],[-0.012608,0.029988,6.109545,2.061017],[-0.029338,0.056135,10.662742,2.262742],[0.0,0.000493,4.5,0.0]],
   scallion:[[0.0,0.0,-6.0,0.0],[-0.04983,0.02692,8.36518,6.505382],[0.0,-0.002592,-10.775736,2.375736],[-0.0,-0.0,-4.656497,0.777817],[-0.002372,-0.000706,-5.70675,2.192031],[0.0,0.0,1.697056,5.154416],[-0.0,0.0,-4.06066,-0.66066],[0.0,0.0,1.701219,-4.101219],[0.0,-0.0,3.040559,4.844722],[0.0,-0.0,-5.575736,-1.075736],[-0.0,-0.0,3.181981,-3.181981],[-0.0,-0.0,2.303301,3.581981],[0.0,0.0,-5.575736,0.224264]],
   scallop:[[0.0,0.0,0.0,0.0],[0.00075,0.001178,-0.777817,0.494975],[0.002784,0.00137,-0.904163,1.838478],[0.004542,-0.000606,0.4,3.0]],
   seagrape:[[0.002665,0.000374,-1.697056,11.154416],[0.003107,0.000816,-3.464823,11.252334],[-0.00319,0.001728,-7.141778,-10.737615]],
   soupbone:[[-6e-05,-0.00015,-18.363961,7.736039],[-0.000143,-6.1e-05,-7.424621,18.545942],[-0.000151,3.9e-05,4.701219,19.384062]],
   soysprout:[[-0.000202,-0.000662,8.687006,1.187006],[0.06269,0.025289,3.454416,-19.516147],[0.012323,0.000266,-5.12132,-0.62132],[5.8e-05,-0.000756,8.12132,-0.42132],[-0.04422,0.064738,24.819448,18.455487],[0.004224,0.075467,4.302944,-1.697056],[0.017883,0.0762,7.424621,12.103301]],
   spinach:[[-0.000688,0.000247,-7.212489,-6.287511],[0.005862,-0.000503,1.838478,-2.404163],[-2.4e-05,-2.4e-05,0.141421,-0.141421],[0.021583,0.016861,2.545584,-3.454416],[-0.037667,0.014384,-1.979899,4.979899],[-0.000451,0.008379,2.262742,-9.137258],[0.072072,0.029057,2.557716,-10.742284],[2.4e-05,0.0,0.0,9.0],[-3.5e-05,0.0,0.0,-4.3],[2.8e-05,1.3e-05,-1.343503,2.252334]],
   spleaf:[[-0.000546,-0.000564,3.040559,-3.040559],[0.037406,0.021849,2.97868,-5.636039],[0.004332,0.003658,1.697056,-7.954416],[0.049815,-0.01665,-0.040559,-5.076598],[0.080098,-0.003956,-0.424264,-5.775736],[0.032678,0.040546,-5.485281,-8.885281],[0.074132,0.029353,8.980256,-18.596908],[2.4e-05,0.0,0.0,9.0],[-3.5e-05,0.0,0.0,-4.3],[2.8e-05,1.3e-05,-1.343503,2.252334]],
   tendon:[[-0.001035,0.000651,7.863961,7.806602],[-0.00132,-6e-05,2.12132,17.37868],[-0.001536,-1.9e-05,-0.494975,13.626346],[-0.0011,0.000673,4.336039,6.963961],[0.001581,0.005769,15.085281,-5.285281],[-0.001453,-0.00119,-9.806602,7.863961],[-0.038547,-0.051766,-3.76066,19.109903]],
   thigh:[[-0.00014,2e-05,-3.419596,-9.050967],[-0.000149,-1e-05,1.626346,-9.383705],[-0.000145,6.2e-05,-6.22254,-7.105382],[-0.000145,-6.7e-05,5.927565,-7.000357],[-0.000301,3e-06,-0.424264,-14.575736]],
   trotter:[[-0.003784,0.011228,18.929141,6.141421],[0.00984,0.00508,9.672287,-17.172287],[0.008114,-0.007372,-13.930004,-14.247161]],
   wakame:[[-0.000744,-0.003444,8.485281,-8.085281],[-0.000105,-4.1e-05,-0.565685,2.065685],[0.000473,-0.001501,-11.944365,1.555635],[0.000695,0.000236,0.6,-1.7],[-0.001904,0.001007,-3.696699,-4.503301]],
   welsh:[[0.0,0.00319,-4.9,0.0],[-0.003988,-0.00014,0.224264,-6.424264],[0.001267,0.007075,-10.920101,1.979899],[0.001018,0.009463,-15.397056,1.697056],[0.001782,-0.002763,4.242641,2.742641],[0.003288,0.002227,-3.581981,5.303301],[0.002718,-0.006715,10.357359,4.242641],[0.004109,-0.008627,14.005382,6.82254],[-0.002945,0.001419,-2.176955,-4.525483],[-0.001619,-0.003645,5.868986,-2.616295],[-0.005769,0.004258,-6.545942,-8.945942],[-0.00936,0.005632,-8.146804,-13.040916],[-0.018476,0.004073,2.790307,7.990307],[-0.001321,0.003223,-6.46066,-0.86066]],
   wings:[[-0.002287,-0.004317,9.545942,-6.345942],[9.3e-05,0.000136,-0.636396,0.436396],[-0.003305,0.001503,-3.642641,-7.042641]],
 };
 function arrange(g,id,i,at,rot,build,size=1){
   const v=id&&tilts[id]?.[i];
   if(!v)return g.group(at,rot,build,size);
   const xyz=[at[0]+v[0],at[1],at[2]+v[1]];
   return g.group(xyz,[v[2],0,v[3]],()=>g.group(Z,rot,build,size))
 }
 function setCut(g,id,i,x,z,rot,build,size=1){
   return arrange(g,id,i,[x,rests[id]?.[i]??0,z],rot,build,size)
 }
 // Small fruit are modelled as arils with a rolled lip and an actual
 // concave seed pocket. The three views are whole, opened, and hollow.
 function arils(g,d){
   const {id,flesh}=d,L=id==='longan',R=id==='rambutan';
   const r=L?.207:R?.173:.196,h=L?.201:R?.257:.228;
   const tau=2*PI,stem=L?'#a87f52':R?'#b88748':'#d98374';
   const tint=palette(L?'#dbb474':R?'#bca56d':'#d9958e',flesh),ice=palette(flesh,'#fffffc');
   const kernel=L?'#281719':R?'#b1783d':'#6c281a';
   const views=[[-.078,-.256,16,-18,-38,.99],[-.265,.184,54,-7,8,.91],[.264,.113,53,12,-5,1.09]];
   for(const [i,[x,z,tilt,turn,spin,size]] of views.entries()){
     setCut(g,d.id,i,x,z,[tilt,turn,spin],()=>{
       const sw=R?.566:L?.631:.486,sh=R?.741:L?.669:.727;
       const seedR=r*sw,seedH=h*sh,ry=R?.853:1;
       const flutes=L?7:R?11:5,ax=L?.022:R?.035:.046;
       function lip(a){
         return .18+.127*sin(a*2+i)+.033*sin(a*7+.7*i)+.031*sin(17*a)+.017*cos(29*a)
       }
       function outside(u,t){
         const a=u*T,b=-PI*.5+(i?(PI*.5+lip(a)):PI)*t;
         const q=cos(b),y=sin(b);
         const amp=1-(!L?.078:.027)*y+ax*cos(flutes*a+.24*y)*q+.012*cos(3*a-3*y);
         const n=r*q*amp;
         const dimple=i?0:.079*Math.exp(-26*(1-y));
         return [n*sin(a),h*(y-dimple),n*cos(a)*(R?.96:1)]
       }
       function hollow(u,t){
         const a=u*T,b=(lip(a)*.914+PI*.5)*(1-t)-PI*.5;
         const s=.978+.012*cos(5*a)+.011*cos(11*a+.325);
         return [seedR*s*sin(a)*cos(b),.007+seedH*sin(b)*.982,ry*seedR*s*cos(a)*cos(b)]
       }
       function lipCurve(u,t){
         const a=outside(u,1),b=hollow(u,0),v=V.lerp(a,b,t);
         v[1]+=.026*sin(PI*t);
         return v
       }
       const opts={gloss:L?.614:.507,sheen:.315};
       g.add(skin(outside,72,28),Z,(P,N,[x,y,z])=>{
         const a=Math.atan2(x,z);
         const f=abs(cos(a*flutes*.5+.09*y/h));
         return tint(.756+.155*y/h+.076*sin(a*3+y*25)-.116*f**14+.03*sin(39*a+16*y))
       },opts);
       if(!i){
         const bud=outside(0,1);
         g.ball(bud,[.031,.006,.028],stem,{seg:16});
         g.ball(V.add(bud,[0,.005,0]),[.021,.005,.019],tint(.52),{seg:14});
         for(let j=0;j<7;j++)pipe(g,t=>outside(j/7+.024*sin(t*PI),.959-.175*t),t=>.0008+.0021*sin(PI*t),ice(.467),14,{seg:4});
         return
       }
       g.add(skin(lipCurve,72,8),Z,(P,N,[x,y,z])=>ice(.36+.29*sin(41*x+26*y+34*z)),opts);
       g.add(skin(hollow,72,21),Z,(P,N,[x,y,z])=>tint(.474+.41*(y+seedH)/h+.079*cos(7*Math.atan2(x,z))),opts);
       for(let j=0;j<(R?16:12);j++){
         const t=j/(R?16:12);
         pipe(g,s=>lipCurve(t+.017*sin(s*PI+j),.058+s*.88),u=>.0006+.0018*sin(PI*u),tint(.777),8,{seg:4});
       }
       if(i!==2)return
       // Longan has a pale scar on a smooth dark sphere. Rambutan has
       // a more elongated, grainy seed coat and lychee a chestnut sheen.
       const stone=palette(kernel,R?'#ffdf9d':L?'#503032':'#9a492b');
       const k=(u,t)=>{
         const a=T*u,b=PI*t;
         const rad=sin(b)*(1+(L?.007:.064)*cos(b)+(R?.021:.006)*sin(7*a+cos(b)));
         return [seedR*rad*sin(a),.007-seedH*cos(b),ry*seedR*rad*cos(a)]
       };
       g.add(skin(k,48,30),Z,(P,N,[x,y,z])=>stone(.341+.261*sin((R?31:5)*Math.atan2(x,z)+6*y)+.13*cos(42*y)),{gloss:R?.277:.729,sheen:.143});
       const q=k(L?.077:.188,L?.86:.906);
       const n=V.norm(V.sub(q,[0,.007,0]));
       const facing=Q.from([0,0,1],n);
       if(L){
         g.ball(q,[.035,.027,.008],'#f5e1b4',{seg:22,q:facing});
         g.ball(V.add(q,V.mul(n,.007)),[.014,.009,.0022],'#c79c63',{seg:16,q:facing})
       }else{
         for(let j=0;j<(R?15:4);j++){
           const a=R?j/15:.211+.009*j;
           pipe(g,t=>k(a+.019*sin(5*t+j),.53+.438*t),t=>.00054+.00136*sin(PI*t),stone(R?.817:.437),15,{seg:4})
         }
       }
     },size)
   }
 }

 function shreds(g,d){
   const {id,type,flesh,inside,peel}=d,thick=type==='bell';
   const bur=id==='burdock',pear=id==='asianpear',cel=id==='celtuce';
   const blend=palette(flesh,inside),accent=palette(flesh,peel),shine=palette(flesh,milk);
   const n=thick?7:14;
   for(let i=0;i<n;i++){
     const row=thick?(i<4?0:1):i<5?0:i<9?1:i<12?2:3;
     const col=i-(thick?[0,4]:[0,5,9,12])[row];
     const angle=(thick?1.125:1.291)*sin(i*10)+(thick?[-6,9]:[-6,13,-11,21])[row];
     const x=(col-((thick?3:4)-row)*.5)*(thick?(row?.252:.227):.148)+.008*sin(i*2.4);
     const z=.074*cos(i*7)+(i===4?.085:0);
     const rx=thick?.071:.039,ry=thick?.053:.032;
     const len=(thick?.738:.858)+.093*sin(9*i);
     setCut(g,id,i,x,z,[1.2*sin(i),angle,(thick?11:5)*sin(i)+((thick&&i%4===1)?167:0)],()=>{
       const f=(u,t)=>{
         const a=T*u;
         const power=thick?.796:.39,bias=x=>Math.sign(x)*abs(x)**power;
         let a0=-bias(sin(a)),a1=bias(cos(a));
         const w=1-(thick?.415:.189)*(t-.5)*sin(i*41)+.027*cos(6.19*t+i);
         const lean=(thick?.035:.015)*sin(PI*t+i*.59);
         const curve=(thick?.037:.007)*sin(PI*t*1.16-i*.66);
         const arc=thick?-.027*a0*a0+.025*sin(t*PI*2.73+1.14*i):.0025*cos(5.7*a0)*cos(t*6+i);
         return [a0*rx*w+lean,a1*ry*w+arc+curve,(t-.5)*len+rx*(.39*a0+.108*a1)*cos(i)]
       };
       const shade=sin(i*14);
       closedStrip(g,f,24,21,(P,N,[a,b,c])=>{
         if(thick)return N[1]>.45?accent(.71+.087*sin(c*21)+.049*shade):blend(max(0,-N[1])*.15+.092*shade);
         if(bur&&N[1]>.68&&i%3===1)return accent(.52+.094*sin(c*81+a*6));
         const stripe=.043*cos(214*a+7*c+13*b)+.032*cos(34*c+46*b);
         if(cel)return accent(.163+.117*shade+.17*N[0]+stripe);
         return blend(.248+.124*shade+.105*N[0]+stripe)
       },shine(pear?.079:.377),{gloss:thick?.447:pear?.502:bur?.148:.232,sheen:.427});
       if(thick){
         // Faint wall ribs follow the concave inner side.
         for(let j=-1;j<=1;j++){
           pipe(g,t=>f(.5+j*.082+.016*sin(5*t+i),.017+t*.946),t=>.0017+.0034*sin(PI*t),blend(.342+.18*j),18,{seg:5})
         }
       }else if(i%3||bur){
         const base=i%2?.942:.048;
         pipe(g,t=>f(base+.019*sin(i+4*t),.041+t*.889),t=>.00065+.0007*sin(t*PI),bur?accent(.245):shine(.366),15,{seg:4})
       }
     })
   }
 }
 function scoop(g,d){
   const {id,peel,flesh}=d,grape=id==='grape';
   const tint=grape?palette(peel,'#c6b3c4'):palette(flesh,'#a9bf4f');
   // Six around the base, one at the centre and a final pair on top.
   for(let i=0;i<9;i++){
     const a=(i+.14)*T/6,r=i<6?.354:i===6?0:.21;
     const b=i===7?-.89:i===8?2.08:a;
     const x=r*sin(b),z=r*cos(b);
     const az=(i%3===1?-1:1)*(26+24*cos(i*19));
     setCut(g,id,i,x,z,[az,i*61-62,24*sin(i*9)],()=>{
       if(grape){
         const pt=pod(g,Z,[.151,.172,.152],(P,N,[x,y,z])=>{
           const a=Math.atan2(x,z);
           const bloom=.065+.056*sin(4*a+y*18)+.029*cos(8*a-4*y)+.014*cos(33*a-154*y);
           return tint(.124+.18*y/.172+bloom)
         },{taper:-.042,base:.039,dent:.114,seg:36,rows:25,gloss:.31,sheen:.642});
         const p=pt(0,1);
         g.ball(p,[.029,.006,.028],'#754934',{seg:14});
         g.ball(V.add(p,[0,.004,0]),[.019,.006,.02],'#aea356',{seg:12});
         for(let j=0;j<6;j++)pipe(g,t=>pt(j/6+.018*t,.968-.077*t),t=>.0004+.0015*sin(PI*t),'#a36d6e',7,{seg:4})
       }else{
         // The flat left by the rim of a melon baller exposes a tight
         // whorl of fibres, instead of another featureless sphere.
         const r=.161,lat=.443,phi=PI-Math.acos(lat);
         const point=(u,t)=>{
           const a=u*T,c=t*phi;
           return [r*sin(c)*sin(a),-r*cos(c),r*sin(c)*cos(a)]
         };

         const lid=(u,t)=>{
           const [x,y,z]=point(u,1);
           return [x*(1-t),y+.006*sin(PI*t),z*(1-t)]
         };
         g.add(skin(point,47,27),Z,(P,N,L)=>tint(.173+.17*cos(L[1]*24+i)+.062*cos(133*L[0]+18*L[2])),{gloss:.46,sheen:.443});
         const seed=palette(flesh,'#fffada');
         g.add(skin(lid,47,18),Z,(P,N,L)=>seed(.33+.17*sin(166*hypot(L[0],L[2]))),gloss);
         for(let j=0;j<3;j++){
           pipe(g,t=>lid(t+.137*j,.11+.138*t+j*.232),t=>.00061+.00077*sin(PI*t),seed(.637),36,{seg:4})
         }
       }
     },.977+.081*sin(31*i))
   }
 }
 function scatter(g,d){
   const {id,flesh,inside}=d;
   if(by(id,'lychee longan rambutan'))return arils(g,d);
   if(by(id,'grape melon'))return scoop(g,d);
   const minced=id==='garlic',ruby=id==='pomegranate';
   const n=minced?48:ruby?52:45;
   const color=minced?palette('#e3c479',flesh):ruby?palette('#a00e3b','#ff5c58'):palette('#d86709','#ffdb60');
   const seedColor=palette(inside,'#fff7de');
   for(let i=0;i<n;i++){
     // Offset successive layers by half a cell and clip the corners.
     const tier=i<26?0:i<42?1:2;
     const cell=i-[0,26,42][tier],row=tier===0?Math.floor((cell+2)/6):tier===1?Math.floor((cell+2)/5):Math.floor((cell+1)/4);
     const col=cell+(tier===2?1:2)-(6-tier)*row;
     const stride=minced?.15:ruby?.178:.187;
     const x=(col-(5-tier)/2)*stride+(ruby?.01:.016)*sin(i*43);
     const z=(row-(4-tier)/2)*stride*(ruby?1:.958)+(ruby?.012:.017)*cos(i*14);
     const turn=minced?17:ruby?46:14;
     const tilt=turn*cos(i*16+1.43);
     setCut(g,id,i,x,z,[tilt,23*i,turn*sin(39*i)],()=>{
       const u=sin(7*i);
       if(minced){
         const f=(t,v)=>{
           const h=(x)=>Math.sign(x)*abs(x)**.535;
           const a=t*T;
           const x=-h(sin(a)),y=h(cos(a));
           const w=1+.441*(v-.5)*sin(i*14)+.112*y;
           return [.057*x*w+.011*y,.033*y*w+.006*cos(v*5+i),.091*(v-.5)+.016*sin(i+1)*x]
         };
         closedStrip(g,f,16,8,(P,N,L)=>color(.717+.172*u+.12*sin(64*L[2]+34*L[0])),color(.827+.147*u),satin);
         if(i%2)pipe(g,t=>f(.04+.026*sin(t*4),t),.0017,color(.535),9,{seg:4})
       }else if(ruby){
         const r=.062+.005*sin(i);
         const p=pod(g,Z,[r,.089,r*.921],(P,N,[x,y,z])=>{
           const stripe=.063*sin(8*Math.atan2(x,z)+i);
           return color(.517+.21*u+.361*y/.089+stripe)
         },{power:.714,ribs:5,ridge:.054,base:.069,dent:.073,taper:.213,seg:24,rows:13,gloss:.674,sheen:.228});
         const point=p(0,.008);
         g.ball(point,[.014,.008,.011],seedColor(.719),{seg:9,gloss:.516});
         for(let j=0;j<2;j++)pipe(g,t=>p(j/7+i*.413,.041+.36*t),t=>.00032+.0022*sin(t*PI),color(.84),8,{seg:4})
       }else{
         // An irregular notch leaves part of the dark, glossy seed visible.
         pod(g,[0,.016,.003],[.033,.026,.061],seedColor(.023),{taper:.21,rot:[26,0,-6],seg:22,rows:13,gloss:.79});
         const pulp=pod(g,Z,[.063,.048,.095],(P,N,L)=>color(.683+.147*u+.074*sin(74*L[2]-27*L[0])),
          {taper:.177,bend:.021,dent:.183,seg:24,rows:16,arc:.008*sin(i),base:.025,power:.816,gloss:.714,sheen:.18});
         pipe(g,t=>pulp(.25+.04*sin(4*t),.13+.71*t),t=>.00085+.0018*sin(t*PI),color(.948),12,{seg:5});
       }
     },(ruby?.942:.956)+(ruby?.084:.136)*sin(i*21))
   }
 }

 function dairy(g,d,chop){
   if(d.id==='milk'){
     // Open porcelain milk cup with a rippled, foam-topped surface.
     g.group([0,chop?0:-.245,0],Z,()=>{
       g.lathe(Z,[[0,-.332],[.278,-.332],[.307,-.299],[.371,.216],[.365,.242],[.343,.249],[.32,.213],[.271,-.28],[0,-.292]],fade('#9ac1e1','#dcedff',-.29,.54),gloss);
       g.torus([.334,-.047,0],.136,.044,'#bbd6ee',{rot:[90,0,0]});
       g.torus([0,.142,0],.364,.009,milk);
       g.cyl([0,-.275,0],.281,.332,.436,.013,d.flesh,gloss);
       for(let j=0;j<(chop?98:29);j++){
         const a=j*2.39996,r=chop?.283*sqrt(j/98):.276+.027*cos(j);
         g.ball([r*cos(a),.161+.044*(chop?1-r*.6:0),r*sin(a)],(chop?.051:.017)*(1+.42*sin(2*j)),milk,{gloss:.473,seg:9})
       }
       if(!chop){
         g.torus([0,.159,0],.143,.016,'#f7f3d8');
         g.group([-.133,.664,.023],[0,9,-122],()=>{
           g.lathe(Z,[[0,-.447],[.172,-.447],[.205,-.427],[.216,-.369],[.215,-.173],[.187,-.106],[.126,-.081],[.101,-.068],[.101,.034],[.085,.063],[.064,.058],[0,.035]],fade('#bbd5ed','#f3f8fc',-.398,.431),gloss);
           g.torus([0,.031,0],.1,.013,'#8eb7d9');
           g.cyl([0,-.356,0],.217,.218,.178,.004,'#7cb4df');
           g.torus([0,-.253,0],.217,.011,'#d5edff')
         });
         pipe(g,t=>[-.087*t**2.6,.155+.481*t,.025*t],t=>.023+.035*t**5+.029*(1-t)**9,d.flesh,23,{seg:16});
         ring(8,(a,i)=>{
           const p=t=>[.141*t*cos(a),.158+.063*abs(sin(i*8))*t+.074*sin(t*2),.142*t*sin(a)];
           pipe(g,p,t=>.042-.038*t,milk,9);
           grain(g,p(1.11),milk,.014)
         })
       }
     });
   }else if(chop)dice(g,d);
   else if(d.id==='salmon'){
     const sColor=palette('#f26c42','#ff9872');
     for(let i=-1;i<=1;i++){
       // Smooth flesh with continuous pale bands running down the side.
       const curve=(u,t)=>{
         const a=T*u,b=(t-.5)*PI;
         const wave=Math.sign(sin(a))*abs(sin(a))**.443;
         const end=max(0,cos(b))**.417;
         const x=.494*Math.sign(sin(b))*abs(sin(b))**.834;
         return [x, .091*Math.sign(cos(a))*abs(cos(a))**.411*end+.039*cos(x*6),
           end*wave*.168*(.95-x*.364)+.013*sin(6*x)]
       };
       const patch=(P,N,L)=>{
         const t=L[0]*6.5-.298*sin(9*L[2])+.105*sin(19*L[1])-i*.055;
         const v=abs(t-Math.round(t));
         if(v<.063)return '#fff0d4';
         return sColor(.53+.397*sin(t*T)+.06*sin(t*T*4))
       };
       g.group([.054*i,-.113*i,.318*i],[13,-6+i*4,-2],()=>{
         g.add(skin(curve,38,148),Z,patch,gloss)
       })
     }
   }else{
     // Recessed pores are part of the surface, including when viewed on edge.
     const bread=d.id==='bread',holes=bread?[]:[[-.267,.167,.068],[.057,.222,.085],[.201,-.113,.097],[-.057,-.014,.042],[-.19,-.21,.074],[.286,.124,.036],[-.224,-.027,.031],[.033,-.269,.039]];
     const edge=palette(d.peel,bread?'#f1af54':'#ffd775');
     const crumb=palette(d.flesh,d.inside);
     if(bread)for(let j=0;j<48;j++){
       const a=2.4*j,r=.319*sqrt(j/48);
       holes.push([r*sin(a),r*cos(a)+.024,.009+.014*abs(cos(7*j))])
     }
     const shape=(x,y,z)=>{
       const a=abs(x)-.378,b=abs(y)-.341,c=abs(z)-.055;
       let distance=min(0,max(a,b,c))+hypot(max(0,a),max(0,b),max(0,c))-.035;
       if(bread){
         // The domed crust sits on top of the straight pan sides.
         const q=hypot(x/.436,(y-.258)/.22),w=abs(z)-.051,b=(q-.912)*.328;
         distance=min(distance,min(0,max(b,w))+hypot(max(b,0),max(w,0))-.038)
       }else{
         for(const [a,b,s] of holes)distance=max(distance,s-hypot(x-a,y-b,z*.32))
       }
       return distance
     };
     const wheat=(P,N,L)=>{
       const [x,y,z]=L;
       const outer=abs(x)>.38||y<-.349||y>.241&&hypot(x/.434,(y-.258)/.218)>.884;
       if(outer)return edge(.33+.24*sin(55*x+41*y)+.121*sin(88*y+50*z));
       let mix=.092+.056*sin(x*109+y*41)+.05*cos(y*124);
       for(let [a,b,r] of holes){
         const t=hypot(a-x,1.14*(y-b));
         if(t<r)mix+=.754*(1-t/r)
       }
       return crumb(mix)
     };
     const cheese=(P,N,L)=>abs(L[2])<.07?edge(.46+.151*L[1]):crumb(.046+.017*sin(77*L[1])+L[0]*.054);
     g.add(sdfMesh(shape,[-.487,-.414,-.143],[.487,.534,.143],bread?.015:.0135,1),Z,bread?wheat:cheese,bread?matte:satin)
   }
 }
 function mushroom(g,d,chop){
   const {peel,inside,flesh}=d;
   if(!chop){
     g.group(Z,[-131,4,19],()=>{
       g.lathe(Z,[[0,.133],[.19,.092],[.473,.016],[.513,.042],[.508,.116],[.418,.244],[.256,.334],[.104,.363],[0,.369]],fade(peel,'#9e6237',.015,.375),{seg:64,...satin});
       g.lathe(Z,[[0,.07],[.46,.012],[.486,.019],[.463,.047],[0,.159]],inside,matte);
       ring(62,(a,i)=>g.group(Z,[0,a/DEG,0],()=>{
         g.ball([0,.048,.301],[.01,.051,i%2?.15:.18],flesh,{seg:10,rot:[9,0,0]})
       }));
       g.lathe(Z,[[0,-.376],[.114,-.371],[.13,-.323],[.108,-.023],[.151,.11],[0,.128]],fade(inside,flesh,-.39,.35),matte)
     });
   }else for(let i=0;i<3;i++)setCut(g,'shiitake',i,(1-i)*.314,(1-i)*.232,[-90-i*15,50,-56+i*13],()=>{
     g.group([0,.039,0],Z,()=>{
       g.box([0,-.131,0],[.219,.43,.142],.036,flesh,matte);
       g.add(skin((u,t)=>{
         const a=t*PI;
         return [.419*cos(a),.277*sin(a)*(.56+.48*sin(u*T)),.086*cos(u*T)]
       },25,32),Z,(P,N,L)=>L[1]>.229||abs(L[2])<.045?peel:flesh,satin);
       pipe(g,t=>[.416*cos(t*PI),.276*sin(t*PI),.029],.026,peel,35)
     })
   },.777)
 }
 function prep(g,d){
   const {id,flesh,inside,peel,slice,type}=d;
   if(slice==='切片'&&!by(id,'watermelon avocado')){
     const shape=id==='kiwi'?{...d,h:1.018}:id==='egg'?{...d,h:1.082,peel:'#ffffff',taper:0}:d;
     for(let i=0;i<3;i++){
       const j=1-i;
       // The leading slice sits on the board, the next two reveal both
       // faces when the camera is turned over. Offset the cuts by depth.
       setCut(g,id,i,j*.267,j*.217,[-90-[0,13,22][i],51,-32+j*12],()=>half(g,shape,true,i===2?.78:i===1?.91:1),.721-i*.045)
     }
   }else if(slice==='切圈'){
     const chili=id==='chili',bitter=id==='bitter';
     const n=chili?6:4;
     for(let i=0;i<n;i++){
       const a=i*2.39,p=i<2?.245:i===2?.13:.063;
       setCut(g,id,i,p*sin(a+.845),p*cos(a+.845),[i<2?0:4*sin(i*5),i*11,i<2?0:5*sin(i)],()=>{
         if(type==='bell'){
           const r=chili?.159:.261;
           // Each slice has an outer skin and paler inner wall. The folds
           // on a bitter melon run lengthwise, so the outer ring is lobed.
           const shape=(u,t)=>{
             const a=u*T,b=t*T;
             const wobble=bitter?.018*cos(19*a+.4*i)+.011*cos(11*a)+.013*cos(5*a+.3):.013*cos(3*a+i)+.004*cos(a*7);
             const w=r+wobble*(.6+.415*cos(b))+(bitter?.058:.036)*cos(b);
             return [w*sin(a),(bitter?.048:.037)*sin(b)+.004*sin(4*a),w*cos(a)]
           };
           g.add(skin(shape,bitter?95:41,22),Z,(P,N,[x,y,z])=>{
             const t=hypot(x,z)-r;
             return t>(bitter?.021:.015)?peel:t<-.028?inside:flesh
           },gloss);
           if(chili){
             const s=shape(.21*i+.324,.369);
             g.ball(s,[.026,.012,.022],paper,{seg:11,rot:[-21,23*i,8]})
           }
         }else{
           const r=.19+i*.054;
           hollow(g,Z,Z,r,.069,.049,inside,flesh,43);
           pipe(g,t=>[sin(T*t)*(r-.012),.0321,cos(T*t)*(r-.012)],.0029,peel,46)
         }
       })
     }
   }else if(type==='citrus'||id==='mangosteen'){
     const purple=id==='mangosteen',n=purple?5:4;
     const pom=id==='pomelo',mand=id==='mandarin';
     for(let j=0;j<n;j++){
       const a=j*T/n;
       const x=purple?.275*sin(a):(j-1.5)*.292;
       const z=purple?.275*cos(a):.094*cos(j*4);
       setCut(g,id,j,x,z,[purple?0:2,purple?a/DEG:8+2*cos(j),purple?0:7+3*sin(j*7)],()=>{
         if(purple){
           const pt=pod(g,Z,[.12,.124,.196],fade('#ffdea9',milk,-.157,.207),{seg:41,rows:21,power:.867,tilt:.013,taper:.053,arc:.012,rot:Z,bend:.036,gloss:.492});
           for(let i=0;i<4;i++){
             pipe(g,t=>pt(.327+.111*i+.014*sin(6*t),.234+.615*t),t=>.00075+.0013*sin(t*PI),'#fff4d5',11,{seg:4});
           }
           const p=pt(.446,.51);
           g.ball(p,[.026,.018,.019],'#ffe5bd',{seg:10})
         }else{
           // Two curving membranes converge into the pith, with individual
           // vesicles underneath. All three patches share their end points.
           const R=mand?.284:.338;
           const pt=(t,u)=>{
             const arc=.862-1.724*u,r=R*max(0,sin(PI*t))**(mand?.93:.735);
             return [r*sin(arc)*.431, .139-r*cos(arc)*.817,.369*cos(PI*t)]
           };
           const pith=t=>[0,.139+.024*sin(t*PI),.369*cos(t*PI)];
           const mix=palette(flesh,inside),silk=palette(flesh,paper);
           g.add(skin((u,t)=>pt(t,u),22,41),Z,fade(flesh,inside,-.125,.325,.16),gloss);
           for(let s of [1,-1]){
             const side=(t,u)=>V.lerp(pith(t),pt(t,s===1?0:1),u);
             g.add(skin((u,t)=>side(t,s===1?u:1-u),18,41),Z,(P,N,L)=>mix(.233+.191*sin(93*L[2]-15*L[1])),gloss);
             for(let k=1;k<15;k++){
               const t=k/15,wide=.64*sin(PI*t);
               const ahead=(v,offset=0)=>side(t+.03*sin(PI*v)/2+offset,.139+.769*v);
               pipe(g,v=>ahead(v),w=>.0017+.0013*sin(PI*w),silk(.664),10,{seg:4});
               // Juice sacs taper into the central membrane.
               for(let l=0;l<2;l++){
                 const n=t+.031+l*.011;
                 const b=side(n,.123+.303*l),e=side(n+.015,.493+.357*l);
                 const m=V.lerp(b,e,.5);
                 const q=Q.from([0,1,0],V.norm(V.sub(e,b)));
                 const length=.54*V.len(V.sub(e,b));
                 const tint=.18+.25*cos(j*7+k*3+l);
                 g.ball(m,[.014*wide,length,.019*wide],pom?silk(.41+tint):mix(tint),
                      {seg:10,q,gloss:.596,sheen:.305})
               }
             }
             pipe(g,t=>side(t,.972),w=>.0027+.0012*sin(PI*w),silk(.641),31,{seg:4})
           }
           pipe(g,pith,.0074,paper,23)
         }
       },purple?[1,.866,1.11,.959,.91][j]:.949+.068*sin(j*4.26))
     }
   }else if(id==='coconut'){
     for(let i=0;i<7;i++){
       const j=i<4?i-1.5:i-5;
       setCut(g,id,i,j*.246,.062*cos(i*2),[-4+4*sin(i*17),i<4?-7:15,4*cos(i*14)],()=>{
         const f=(u,t)=>{
           const a=T*u,x=-sin(a),y=cos(a);
           return [.093*x*(1+.196*cos(PI*t))+.021*sin(t*PI),.02*y-.082*sin(t*PI)+.024*x*x,.721*(t-.5)+.034*x]
         };
         closedStrip(g,f,21,29,(P,N,[x,y,z])=>N[1]<-.823||x>.096?peel:flesh,flesh,satin);
         for(let k=-2;k<=2;k++)pipe(g,t=>f(k*.049+.012*cos(t*5),.031+t*.94),.0012,'#eadac2',13,{seg:4})
       })
     }
   }else if(id==='watermelon')watermelon(g,d);
   else if(by(id,'avocado peach plum apricot cherry fig'))stonefruit(g,d);
   else if(by(slice,'剝殼 取籽 挖球 切末 分顆'))scatter(g,d);
   else if(slice==='壓碎')aggregate(g,d,true);
   else if(by(slice,'切絲 切條'))shreds(g,d);
   else if(by(slice,'切丁 切塊'))dice(g,d);
   else throw Error('Missing cut '+id)
 }
 const special={leaf:greens,stalk,sprout:sprouts,floret,flower:petals,artichoke:petals,sea,alga:sea,lotus,drupe:aggregate,bread:dairy,milk:dairy,cheese:dairy,fish:dairy,mushroom};
 function build(g,id,mode=1){
   if(window.HarvestKitchen?.has(id))return HarvestKitchen.build(g,id,mode);
   const d=table[id];
   if(!d)throw Error('No ingredient '+id);
   const chopped=mode===2;
   if(special[d.type])return special[d.type](g,d,chopped);
   if(chopped)return prep(g,d);
   if(d.type==='fruit')return whole(g,d);
   g.group(Z,[-7,0,0],()=>half(g,d))
 }
 function pose(id,mode=1){
   if(window.HarvestKitchen?.has(id))return HarvestKitchen.pose(id,mode);
   const d=table[id];
   if(mode===1){
     if(id==='artichoke')return [-11,.016];
     if(id==='lotus')return [-16,.046];
     if(id==='daylily')return [-21,.32];
     if(id==='milk')return [14,.013];
     if(id==='celery')return [-23,.093];
     if(id==='coconut')return [-37,.174];
     if(special[d.type]||d.type==='fruit')return [16,.11];
     return [28,.085]
   }
   if(d.type==='leaf')return [by(id,'mint cabbage')?27:8,by(id,'mint cabbage')?.525:.792];
   if(by(id,'kelp nori kombu wakame seagrape'))return [id==='seagrape'?12:-22,.686];
   if(by(d.type,'stalk sprout flower'))return [id==='scallion'?19:9,id==='celery'?.91:.74];
   if(id==='watermelon')return [13,.572];
   if(by(id,'avocado peach plum apricot cherry fig'))return [25,.686];
   if(id==='coconut')return [32,.474];
   if(by(id,'lychee longan rambutan'))return [8,.587];
   if(d.type==='drupe'||by(id,'blueberry grape'))return [19,.38];
   if(by(d.slice,'切絲 切條')&&d.type!=='leaf')return [51,.353];
   if(by(d.slice,'切圈 切片'))return [-19,.568];
   return [18,.36]
 }
 // Calculated by qa/ingredient-flight.py from the actual triangle meshes.
 const descent={
   lettuce:[0,1,2,3,5,4],
   arugula:[0,1,2,3,4,5,7,6,8,9,10],
   sweetpotato:[0,1,3,2,4,5],
   luffa:[1,0,2,3,4,5],
 };
 function sequence(id,n){
   return descent[id]?.length===n?descent[id].slice():Array.from({length:n},(_,i)=>i)
 }
 // Keep the index and vertex ranges of the original, settled draw.
 // The full model, isolated close-ups and the plate animation then share
 // one vertex array. These ten studies are a single contiguous serving.
 const fused=new Set('artichoke prawn milk beanpaste sesame blackpepper honey cornstarch glassnoodles sticky'.split(' '));
 function portions(g,id){
   if(fused.has(id)){build(g,id,2);return null}
   const list=[],group=g.group,own=Object.hasOwn(g,'group');
   g.group=function(...args){
     if(this.T)return group.apply(this,args);
     const first=this.i.length,vertex=this.p.length/3;
     const value=group.apply(this,args);
     list.push({first,vertex,count:this.i.length-first,vertices:this.p.length/3-vertex});
     return value
   };
   try{build(g,id,2)}
   finally{if(own)g.group=group;else delete g.group}
   // Skip segmentation if a future recipe adds ungrouped decoration.
   let i=0,v=0;
   for(const item of list){
     if(item.first!==i||item.vertex!==v||!item.count||!item.vertices)return null;
     i+=item.count;v+=item.vertices
   }
   return list.length>1&&i===g.i.length&&v*3===g.p.length?list:null
 }
 function citrusWheel(g,id){
   const d=table[id];
   if(d?.type==='citrus')half(g,d,true)
 }
 return {build,pose,table,tilts,setCut,portions,sequence,citrusWheel,divisible:id=>!!table[id]&&!fused.has(id)}
})();
