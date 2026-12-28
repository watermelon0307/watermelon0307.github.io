'use strict';
/* 收藏冊以實際可展示的物件為準。系列、細分類與稀有度只描述美術內容。 */
const BluuBook={
 groups:{
  looks:['布嚕造型','NO','look_duck'],coat:['服裝','CLO','coat_stars'],wear:['配件','ACC','wear_berryHat'],
  move:['動作','ACT','move_sig_wave'],emo:['表情','EMO','emo_tsundere'],sound:['聲音','SND','disc'],
  room:['家具','FUR','room_sofa'],zone:['場景','MAP','zone_living'],food:['美食','DISH','d_cake'],
  ingredient:['食材','ING','harvest_carrot'],travel:['旅行','TRIP','postcard'],plant:['植物','PLT','rosePot'],
  sleep:['睡眠','ZZZ','pillow'],course:['運動','GYM','dumbbell'],event:['生活事件','DAY','duck'],
  festival:['節日','FES','starlet'],friend:['好友','PAL','chizhi'],memory:['回憶','PIC','camera']
 },
 sets:{
  cloud:['雲朵晚安','GOOD NIGHT','look_night','#e4dcf3'],
  forest:['森林小旅行','IN THE WOODS','look_garden','#d7ecdd'],
  berry:['草莓甜品','STRAWBERRY','look_berry','#fbe0e3'],
  moon:['星空魔法','STARDUST','look_mage','#e2e1f6'],
  rain:['雨天小屋','RAINY DAY','look_duck','#dceaf8'],
  cheese:['起司好朋友','SAY CHEESE','friend','#f8e9c8'],
  winter:['冬日郵局','SNOW MAIL','look_santa','#d8e8f8'],
  classic:['經典','BLUU ORIGINAL','look_classic','#dceaf8']
 },
 ranks:{N:'普通',R:'稀有',SR:'珍藏',SSR:'典藏',UR:'夢幻'},
 rooms:{bed:'雲朵床',sofa:'草莓奶油沙發',dress:'焦糖衣櫃',mirror:'圓圓穿衣鏡',tent:'糖果帳篷',toys:'翻蓋玩具箱',tv:'小電視',window:'晴天窗',rug:'雲朵地毯',pot:'窗邊盆栽',lamp:'奶油燈',record:'星光唱片機',desk:'橡木書桌',case:'旅行箱',files:'文件櫃',fridge:'薄荷冰箱',door:'小屋的門',medicine:'藥品櫃',calendar:'小日曆',computer:'小電腦',sink:'廚房水槽',stove:'小爐台',pantry:'食品櫃',island:'料理台',table:'餐桌',mat:'瑜伽墊',rack:'啞鈴架',yball:'瑜伽球',roller:'按摩滾筒',leafpot:'大葉盆栽',cooler:'飲水機'},
 sounds:{
  hello:['早安小狗','sig_wave'],bark:['一聲汪','t_name'],hm:['好奇鼻音','headtilt_l'],honk:['小鴨叫','toy_duck'],
  giggle:['咯咯笑','emo_happy'],hmph:['哼哼','emo_tsundere'],squeak:['捏捏玩具','toy_bear'],yawn:['哈啊……','yawn'],sigh:['小小嘆氣','sigh'],
  stretch:['伸個懶腰','stretch'],purr:['窩在軟墊','s_curl'],dream:['夢裡的小球','s_paw'],sniff:['鼻子嗅嗅','sniffair'],sneeze:['哈啾','nose_twitch'],
  pant:['跑跑喘氣','trot'],flap:['耳朵回彈','earshake'],flick:['甩一甩','shakeoff'],pat:['拍拍頭','t_head'],
  rustle:['紙張輕響','trip_letter'],squish:['軟綿綿','sig_melt'],tap:['輕輕敲','tool_click'],ok:['小小回應','sig_tilt'],
  done:['完成鈴','learn_tidy'],tick:['時鐘滴答','learn_timer'],ding:['清脆小鈴','care_time'],chop:['切切切','ck_cut'],
  sizzle:['小煎鍋','ck_pan'],stir:['攪拌一下','ck_mix'],splash:['踩水花','puddle'],water:['小水杯','care_water'],clink:['碰杯','ck_plate'],
  crack:['咔嚓','ck_take'],bubble:['泡泡浮起','toy_bubbles'],page:['翻頁','learn_mark'],door:['小屋開門','leave'],
  shine:['星星閃光','w_star'],whoosh:['風的聲音','zen_breeze'],boing:['糰子彈簧','sig_bounce'],land:['輕輕落地','hopping'],
  pop:['啵啵','sig_soda'],step:['木地板爪印','walk']
 },
 accessory:{
  straw:'田園草帽',nurse:'照護帽',santa:'冬日毛帽',sleepcap:'晚安睡帽',backpack:'旅行背包',bow:'小領結',scarf:'暖暖圍巾',glasses:'圓圓眼鏡',crown:'小花冠',chefhat:'奶油廚師帽',sportsBand:'運動頭帶',duckHat:'小鴨帽',berryHat:'草莓帽',railHat:'站長帽',moonHat:'彎月魔法帽',acornHat:'小橡實帽',picnicHat:'海風水手帽',sproutHat:'小芽帽'
 },
 parts:{coat:'服裝',hat:'帽子',face:'眼鏡',neck:'頸飾',back:'背包'},
 slot(key){return key==='backpack'?'back':key==='glasses'?'face':['bow','scarf'].includes(key)?'neck':'hat'},
 origins(item){
  if(item.hint)return item.hint;
  if(item.start)return '打開小屋時就有的收藏。';
  return ({move:'在小屋播放這個動作',emo:'在小屋試試這個表情',sound:'按下聲音試聽',room:'在小屋點選家具',zone:'到小屋探索這個房間',food:'在廚房收藏相關食譜',course:'在運動頁收藏這堂課',travel:'在花園散步或試玩旅行動作',event:'在小屋遇見這一幕',memory:'在攝影棚保存一張照片',plant:'在攝影棚挑選盆栽',festival:'試試這場節日演出',friend:'和芝芝合照',sleep:'到晚安世界看看'})[item.cat]||'在衣帽間試穿'
 },
 theme(c){
  if(c.id.includes('snow')||c.id==='w_xmas')return 'winter';
  if(['料理','玩具'].includes(c.cat))return 'cheese';
  if(['睡眠','靜心'].includes(c.cat)||/sleep|cloud|curl|rest|yawn|flop/.test(c.id))return 'cloud';
  if(['旅行','移動'].includes(c.cat)||/flower|garden|forest/.test(c.id))return 'forest';
  if(['學習','工具','天氣節日'].includes(c.cat)||/star|spark|soda|magic/.test(c.id))return 'moon';
  if(['觸摸','情緒'].includes(c.cat))return 'berry';
  if(c.cat==='換裝'||/rain|splash|water|puddle/.test(c.id))return 'rain';
  return 'classic'
 },
 motionGroups(c){
  const out=[c.cat];
  if(['待機','移動','學習','靜心','換裝'].includes(c.cat))out.push('日常');
  if(['觸摸','使用家具','家具','玩具'].includes(c.cat))out.push('互動');
  if(c.cat==='教練')out.push('運動');
  if(/^da_|^f_dj|^using_(record|gmirror)|^sig_spin/.test(c.id))out.push('舞蹈');
  if(/roll|tummy|soda|spin|peek|ball$|cheek|tsundere|playful|tongue|shake|toy_/.test(c.id))out.push('搞怪');
  return out
 },
 // Preserve synchronous lookup on deep links. A clean home does not need
 // every clothing set, motion and food entry to draw the dog.
 get list(){return this.init().list},
 get byId(){return this.init().byId},
 get cats(){return this.init().cats},
 get series(){return this.init().series},
 init(){
  if(this.index)return this.index;
  const list=[],byId=new Map(),cats={},series={};
  const add=(cat,id,name,set,fields={})=>{
   const group=cats[cat]??=[],code=this.groups[cat][1]+'.'+String(group.length+1).padStart(3,'0');
   if(!name||byId.has(id)||!this.sets[set])throw Error('圖鑑索引異常 '+id);
   const item={id,cat,name,code,set,art:id,rank:'N',...fields};
   group.push(item);byId.set(id,item);list.push(item);(series[set]??=[]).push(item)
  };
  for(const [i,[id,n,set,wear,sig,sfx,desc]] of LOOKBOOK.entries()){
    const start=i<4;
    add('looks','look_'+id,n,set,{wear,sig,sfx,desc,rank:['N','R','SR','R','UR','SSR','SR','R','SR','R','R','R','SSR','SSR','R','N'][i],start,posture:i?'stand2':'sit'})
  }
  for(const [k,[n]] of Object.entries(CLOTHBOOK)){
    const parent=cats.looks.find(e=>e.wear.coat===k);
    add('coat','coat_'+k,n,parent.set,{wear:{coat:k},start:parent.start,rank:parent.rank,sig:parent.sig,parent:parent.id})
  }
  for(const [k,n] of Object.entries(this.accessory)){
    const slot=this.slot(k),parent=cats.looks.find(e=>e.wear[slot]===k);
    add('wear','wear_'+k,n,parent?.set||'classic',{wear:{[slot]:k},start:parent?.start||['glasses','scarf'].includes(k),rank:parent?.rank||'N',sig:({hat:'style_cap',back:'style_pack',neck:'style_bow',face:'style_specs'})[slot],parent:parent?.id,turn:slot==='back'?147:0})
  }
  const poses=Object.values(CLIPS).filter(c=>c.cat);
  const priority=new Map(['stretch','sig_tummy','sig_wave','s_curl','sig_bounce','sig_cloud','sig_tilt','sig_melt','sig_peek','sig_soda','sig_spin','sig_ball'].map((k,i)=>[k,i]));
  const order=id=>priority.get(id)??1000;
  const voice=new Map();
  for(const [name,[,clip]] of Object.entries(this.sounds))if(!voice.has(clip))voice.set(clip,name);
  for(const c of poses.sort((a,b)=>order(a.id)-order(b.id))){
    const groups=this.motionGroups(c);
    const rank=c.id==='sig_soda'?'UR':c.cat==='招牌'?'SSR':c.act?'SR':c.cat==='玩具'||c.cat==='旅行'?'R':'N';
    add('move','move_'+c.id,c.id==='stretch'?'嘿咻伸懶腰':c.n,this.theme(c),{clip:c.id,start:order(c.id)<8||['breathe','blink','wag','lookaround','sit_idle','stand_idle','walk','t_head','t_paw','earshake'].includes(c.id),groups,rank,sfx:voice.get(c.id),label:c.cat,keywords:[c.code,c.n,c.id,...groups].join(' ')})
  }
  for(const [id,e] of Object.entries(EMO)){
    add('emo','emo_'+id,e.n,'berry',{emo:id,posture:'sit',start:['happy','sleepy','curious','relaxed'].includes(id),sig:'emo_'+id,rank:['proud','tsundere','shy'].includes(id)?'R':'N'})
  }
  for(const [sfx,[n,clip]] of Object.entries(this.sounds))add('sound','sound_'+sfx,n,this.theme(CLIPS[clip]),{sfx,clip,art:'move_'+clip,start:['hello','boing','pop','sniff'].includes(sfx),label:'小狗音效'});
  for(const [key,n] of Object.entries(sounds2))add('sound','listen_'+key,n+'的晚安話',key==='snow'?'winter':key==='forest'?'forest':key==='train'?'moon':key==='rain'?'rain':'cloud',{art:'night_'+key,dreamScene:key,tod:'night',speech:key,rank:'R',label:'晚安台詞'});
  for(const [piece,n] of Object.entries(this.rooms)){
    const area=Object.keys(SPOTS).find(r=>SPOTS[r].some(a=>a[0]===piece))||({lamp:'living',leafpot:'gym'})[piece];
    const sig=CLIPS['using_'+piece]?'using_'+piece:({bed:'s_all',toys:'f_dig',door:'leave',lamp:'w_star',leafpot:'zen_scent'})[piece];
    add('room','room_'+piece,n,({bed:'cloud',study:'moon',living:piece==='sofa'?'berry':'classic',gym:'forest',kitchen:'cheese'})[area],{model:'room_'+piece,piece,area,start:['bed','desk','fridge','rug','sofa','toys','mat'].includes(piece),sig,label:ROOMS.find(r=>r[0]===area)[1],rank:['bed','fridge','record','computer','sofa'].includes(piece)?'SR':'N'})
  }
  for(const [zone,n] of ROOMS){
    add('zone','zone_'+zone,({bed:'月光臥室',living:'雲朵客廳',study:'星塵書房',park:'晴天花園',kitchen:'芝芝小廚房',gym:'布嚕運動教室'})[zone],({bed:'cloud',study:'moon',living:'classic',gym:'rain',kitchen:'cheese',park:'forest'})[zone],{zone,posture:'sit',start:['living','bed'].includes(zone),tod:zone==='bed'?'night':'day',rank:zone==='park'?'SR':'R',label:n})
  }
  for(const [key,n] of Object.entries(sounds2))add('zone','night_'+key,({cloud:'星星雲朵島'})[key]||n,byId.get('listen_'+key).set,{dreamScene:key,tod:'night',rank:key==='cloud'?'UR':'SSR',label:'晚安世界',start:key==='cloud'});
  for(const [id,n] of Object.entries({d_don:'日式親子丼',d_riceball:'飯糰',d_pudding:'焦糖布丁',d_pancake:'蜂蜜鬆餅',d_cake:'草莓蛋糕',d_curry:'咖哩飯',d_pasta:'義大利麵',d_soup:'小湯碗',d_ramen:'拉麵',d_salad:'田園沙拉',d_toast:'厚片吐司',d_bento:'小小便當',d_stew:'暖暖燉菜',d_fish:'香煎魚',d_dumpling:'水餃',d_hotpot:'暖暖鍋物'})){
    const matches=RCP.filter(r=>dishProp(r)===id),recipe=(matches.find(r=>r.n.includes(n))||matches[0])?.id;
    add('food',id,n,['d_pudding','d_cake','d_pancake'].includes(id)?'berry':'cheese',{model:id,recipe,start:['d_cake','d_don','d_riceball'].includes(id),rank:id==='d_cake'?'SR':'R',sig:'ck_taste'})
  }
  const objects={
   ingredient:{egg:'雞蛋',tomato:'番茄',carrot:'胡蘿蔔',broccoli:'花椰菜',leaf:'嫩葉',salt:'海鹽',milk:'牛奶'},
   travel:{postcard:'花園明信片',shell:'海邊的貝殼',fallLeaf:'焦糖落葉',paperPlane:'紙飛機',locomotive:'晚安列車',basket:'野餐籃',umbrella:'小雨傘',lens:'放大鏡',rotor:'彩色風車'},
   plant:{rosePot:'小花的微笑',mintPot:'薄荷陶盆',berryPot:'草莓盆栽',palmPot:'袖珍椰子',bonsai:'小小盆景',daisy:'白色雛菊'},
   sleep:{cloudHug:'雲朵抱枕',pillow:'軟綿綿枕頭',teddy:'小熊睡伴',hare:'兔子睡伴',clocklet:'床頭鬧鐘',disc:'晚安唱片'},
   event:{duck:'浴室小鴨',ball:'草地球賽',cubeA:'積木塔',puffBalloon:'飄到天上',cup:'午後茶會',laptop:'小小工作室',book:'第一次讀書',dumbbell:'布嚕的教室'},
   festival:{starlet:'流星許願',cake:'生日蛋糕'},
   memory:{camera:'玩具相機',diary:'回憶手帳',board:'紀念板'}
  };
  const links={egg:'ck_take',tomato:'ck_cut',carrot:'ck_wash',broccoli:'ck_pan',leaf:'ck_mix',salt:'ck_season',milk:'ck_eat',postcard:'trip_letter',shell:'trip_shell',fallLeaf:'trip_autumn',paperPlane:'tool_plane',locomotive:'toy_rail',basket:'trip_field',umbrella:'w_rain',lens:'tool_lens',rotor:'toy_windmill',daisy:'zen_scent',cloudHug:'sig_cloud',pillow:'s_pillow',teddy:'toy_bear',hare:'toy_hare',clocklet:'care_time',disc:'f_dj',duck:'toy_duck',ball:'f_ball',cubeA:'toy_blocks',puffBalloon:'toy_balloon',cup:'care_water',laptop:'learn_type',book:'learn_mark',dumbbell:'mv_row',starlet:'w_star',cake:'w_cake',camera:'trip_camera',diary:'h_diary',board:'h_log'};
  for(const [cat,data] of Object.entries(objects))for(const [id,n] of Object.entries(data)){
    const set=({berryPot:'berry',shell:'rain',umbrella:'rain',starlet:'moon',locomotive:'moon',cake:'berry',tomato:'berry',duck:'rain'})[id]||({ingredient:'cheese',travel:'forest',plant:'forest',sleep:'cloud',event:'classic',memory:'moon'})[cat];
    add(cat,id,n,set,{model:id,sig:links[id],start:['camera','carrot','egg','rosePot','pillow','postcard','book'].includes(id),rank:['cake','starlet','cloudHug','teddy','shell'].includes(id)?'SR':'N'})
  }
  for(const [cat,id,n,set,hint] of [
   ['travel','islandGlobe','小藍星地球儀','forest','進入小屋的花園'],
   ['sleep','sproutLamp','晚安小芽燈','cloud','探索月光臥室'],
   ['event','cheeseMug','芝芝的牛奶杯','cheese','探索芝芝小廚房'],
   ['food','berryMacaron','三色馬卡龍','berry','在廚房收藏甜點食譜'],
   ['memory','cloudFrame','雲朵相框','moon','在攝影棚保存一張照片'],
   ['travel','rainBoots','小鴨雨靴','rain','讓小屋下起雨']
  ])add(cat,id,n,set,{model:id,rank:id==='islandGlobe'?'SR':'R',hint});
  for(const [id,n,clip,t] of [['sakura','春日賞花','sniffflower','forest'],['snow','初雪飄落','w_snow','winter'],['xmas','冬青節禮物','w_xmas','winter'],['party','小屋慶生會','w_cake','berry']]){
    add('festival','festival_'+id,n,t,{clip,art:'move_'+clip,rank:'SSR'})
  }
  add('friend','friend','芝芝與布嚕','cheese',{friend:true,posture:'sit',wear:{hat:'chefhat',coat:'chef'},sig:'sig_wave',rank:'SSR',desc:'芝芝戴上小廚師帽，和布嚕一起拍張合照。'});
  add('friend','chizhi','小廚師芝芝','cheese',{model:'chizhi',rank:'R',desc:'起司色的小老鼠，愛在廚房等新菜'});
  window.TableToys?.register(add,byId);
  for(const c of COURSE){
    const clip=c.mv.find(id=>/^(da_|yo_|mv_)/.test(id))||c.mv.find(id=>!['co_ready','tr_ready'].includes(id))||c.mv[0];
    add('course','course_'+c.id,c.n,['walk10','nature','beforewalk'].includes(c.id)?'forest':c.cat==='dance'?'berry':'classic',{course:c.id,clip,art:'move_'+clip,label:c.min+' 分鐘',desc:'這裡只看動作，完整課程請到運動教室'})
  }
  this.index={list,byId,cats,series};
  return this.index
 }
};
