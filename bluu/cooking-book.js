'use strict';
/* Direction sheets. The clock is a film timebase in seconds, never the timer
   in a recipe. Sub-shots have independent lenses and choreography. */
const BluuTheaterBook=(()=>{
 const stages=['食材準備','食材處理','料理演出','等待料理','完成擺盤','享用美食'];
 const styles={
   jiangnan:['江南小廚房','#a4d6df','#498a94','#eef7ed','#53828c'],
   cottage:['木窗暖廚','#ecc79f','#c47859','#fff1d9','#53708d'],
   peach:['蜜桃食堂','#f2bbac','#bf645c','#fff1d6','#d88b44'],
   meadow:['晨光小院','#bdd8aa','#57876d','#f9efcb','#618b6d'],
   cloud:['雲邊小屋','#9ec8e9','#4878aa','#fff4dc','#6598cd'],
   pond:['荷塘茶屋','#a7d5bf','#35897a','#fff0cd','#37828a'],
   coast:['海風食堂','#92cbdc','#2978a0','#fff4e2','#467cb2'],
   dusk:['暮色小館','#d2c2e6','#80679f','#fff0d3','#715b91']
 };
 const pots={clay:'砂鍋',wok:'炒鍋',stew:'燉鍋',bake:'烤箱',steam:'蒸籠',serve:'拌料碗'};
 const tools={spoon:'木匙',shovel:'鍋鏟',ladle:'湯勺',brush:'料理刷',mitt:'隔熱手套',small:'小湯匙',chop:'長筷'};
 const plateNames={jade:'青瓷碟',white:'白瓷盤',bowl:'深湯碗',long:'長形魚盤',tray:'橢圓托盤',blue:'青花瓷盤',deep:'深瓷盤'};
 const list=[];
 function dish(title,en,sec,cuts,region,pan,tool,plate,main,tint,food,highlight,seq,mix=null){
   const i=mix?.ordinal||list.length+1,id=mix?.key||String(i).padStart(3,'0');
   const rows=seq.split('|').map(v=>v.split('/').map(item=>{
     const [motion,n]=item.split(' ');if(!motion||!n)throw Error(title+' '+item);
     return {motion,n}
   }));
   if(rows.length!==6)throw Error(title);
   const items=food.split(' '),beats=rows.flat(),pace=[.136,.176,.268,.158,.168,.094];
   // Allocate every indivisible cut to its own phase before placing inserts.
   const unit=rows.map((r,j)=>Math.max(r.length,Math.floor(cuts*pace[j])));
   for(let k=0;unit.reduce((a,b)=>a+b,0)<cuts;k++)unit[[2,1,4,0,3,5][k%6]]++;
   for(let k=0;unit.reduce((a,b)=>a+b,0)>cuts;k++){const j=k%6;if(unit[j]>rows[j].length)unit[j]--}
   const shots=[],segments=[];let off=0;
   const lengths=pace.map((l,j)=>l*(1+.075*Math.sin(i*3+j*5))+(rows[j].length-1)*.012);
   const sum=lengths.reduce((a,b)=>a+b,0);
   for(let j=0;j<6;j++){
     const count=unit[j],lines=rows[j],start=off,end=j===5?sec:start+sec*lengths[j]/sum;
     const order=[[0,2,1,3,4],[1,3,2,4,0],[2,4,0,3,1],[0,2,3,1,4],[3,1,4,0,2],[1,0,2,3,4]][j];
     const sizes=Array.from({length:count},(_,u)=>1+.155*Math.sin((i+j*5+u)*2.83));
     const S=sizes.reduce((a,b)=>a+b,0);
     segments.push({j,start,end,n:stages[j],lines,first:shots.length,count});
     let prev=-1;
     for(let k=0;k<count;k++){
       const n=Math.floor(k*lines.length/count),cur=lines[n],b=k===count-1?end:off+(end-start)*sizes[k]/S;
       const lens=k===0?(j===0?0:j===4?3:j===5?1:order[(i+j)%5]):order[(k+i+2*j)%5];
       if(prev!==n){cur.start=off;cur.first=shots.length;cur.j=j}
       cur.end=b;
       shots.push({index:shots.length,j,k,start:off,end:b,beat:cur,cut:k===0||prev!==n,lens:lens===shots.at(-1)?.lens?(lens+2)%5:lens});
       off=b;prev=n
     }
   }
   const movie={i,id,code:mix?'MIX_'+id:'CN_'+id,title,en,sec,cuts,region,pan,tool,plate,main,tint,items,highlight,shots,beats,segments,
     room:styles[region][0],equipment:[pots[pan],tools[tool],plateNames[plate]],name:title};
   if(mix)return {...movie,mix};
   list.push(movie)
 }
 dish('東坡肉','Dongpo pork',180,40,'jiangnan','clay','spoon','white','pork','#a23e1c',
  '五花肉 青蔥 薑 醬油 冰糖','琥珀醬汁與層層分明的方肉',
  'cap 戴上廚師帽、撫平藍圍裙/fridge 打開冰箱，兩爪抱出五花肉|line 把蔥薑與五花肉排好/cube 方塊切配，肉皮朝上|leaf 鋪好蔥段和薑片/row 方肉一塊塊坐進砂鍋/amber 淋入琥珀色無酒精醬汁|cover 蓋好砂鍋，坐下來等一會兒/lapse 肉色慢慢轉成紅棕色|glaze 醬汁濃亮，在肉皮上留下一層光/stack 方肉疊上白瓷盤|proud 撒上蔥花，叉腰微笑');
 dish('醬燒肘子','Braised pork knuckle',150,32,'cottage','stew','ladle','tray','knuckle','#94391b',
  '豬肘 黃豆醬 八角 青蔥 薑','搖晃搬運與整隻醬色肘子',
  'carry 兩爪抱住沉甸甸的肘子/walk 搖搖晃晃走到木工作台|spice 黃豆醬、八角與蔥薑排成一列|heavy 扶好大鍋，把肘子放進去/sauce 紅棕醬湯沿著鍋邊繞圈|peek 踮起腳，探頭看看湯面/lapse 肘子表面漸漸染上深紅|tray 雙爪托住瓷盤，端上整隻肘子/glaze 淋醬，蔥花輕輕落下|turn 拍拍小爪，開心轉一圈');
 dish('糖醋排骨','Sweet and sour ribs',120,28,'peach','wok','shovel','blue','ribs','#b6321a',
  '豬小排 冰糖 米醋 青蔥 白芝麻','糖醋亮面、白芝麻與酸甜驚喜臉',
  'line 讓排骨整整齊齊排好|spice 看看冰糖和調味碗/cut 分成短短的帶骨小塊|toss 翻動鍋鏟，排骨輕輕跳起/sweet 酸甜醬汁在鍋中流動/coat 讓每一塊排骨裹上糖醋亮光|bubble 仔細聽糖醋汁的啵啵聲|stack 排骨堆成一座小山/sesame 撒一把白芝麻和蔥花|sour 先酸後甜，耳朵彈了起來');
 dish('蒜香烤羊排','Garlic roasted lamb chops',140,30,'meadow','bake','mitt','tray','lamb','#b65324',
  '羊排 蒜頭 迷迭香 黑胡椒','奶油白隔熱手套與扇形羊排',
  'basket 從食材籃拿出長骨羊排|garlic 把蒜香碎粒撒滿表面/rack 把長骨朝外，羊排排上烤盤|mitt 穿好兩隻隔熱手套/oven 把烤盤推入烤箱|glass 趴近玻璃，好奇看著爐裡/golden 表面從粉紅變成金棕/ring 叮一聲，耳尖跟著彈起|fan 羊排向外展開，排成小扇子|photo 擺好姿勢，留下蒜香紀念照');
 dish('蘿蔔燉牛腩','Beef and daikon stew',150,32,'cloud','stew','ladle','bowl','beef','#92502b',
  '牛腩 白蘿蔔 青蔥 薑 高湯','半透明白蘿蔔與牛腩清湯',
  'carry 抱來白蘿蔔和一盤牛腩|cube 蘿蔔和牛腩分成兩種方塊|leaf 牛腩和蔥薑先入鍋/broth 淺棕湯汁慢慢升起/float 放入一塊塊白蘿蔔/stir 湯勺沿著鍋邊緩緩繞圈|lapse 鍋邊冒出小蒸氣/clear 蘿蔔邊緣變得透亮|ladle 把湯與方塊一起盛進深碗|smell 閉上眼睛，聞一聞湯香');
 dish('蔥燒牛蹄筋','Scallion braised beef tendon',110,26,'jiangnan','wok','shovel','jade','tendon','#bb6024',
  '牛蹄筋 大蔥 青蔥 薑 醬油','微彎的大蔥與柔軟彈動的蹄筋',
  'walk 抱著一大把蔥走到爐前|slice 長蔥變成一截一截/leaf 蔥段在鍋底輕晃|jelly 蹄筋滑進蔥段中間/stirfry 鍋鏟順著鍋弧翻動/coat 濃稠醬汁包住蹄筋|wiggle 停下鍋鏟，看蹄筋顫動|slide 蔥段和蹄筋滑進青瓷盤|smell 閉眼聞到蔥香/proud 小爪叉腰，展示晶亮成品');
 dish('砂鍋獅子頭','Lion’s head meatballs',160,36,'pond','clay','spoon','bowl','ball','#a44a25',
  '豬絞肉 大白菜 青蔥 薑 高湯','兩爪搓丸子與翠綠白菜襯底',
  'line 準備大白菜和一碗肉餡|mix 攪拌碗裡的肉餡/roll 用兩爪把肉餡輕輕搓圓/row 一顆、兩顆，排好小丸子|caramel 丸子外層漸漸變金黃/leaf 大白菜鋪在砂鍋底/stew 圓圓的肉丸慢慢入湯|bubble 砂鍋邊緣冒出一串氣泡|ladle 白菜圍成圈，肉丸盛在中央|hug 雙爪捧著小餐碗微笑');
 dish('蜜汁烤雞翅','Honey glazed wings',130,30,'peach','bake','brush','white','wing','#c45a18',
  '雞翅 蜂蜜 白芝麻 蒜頭','蜂蜜拉絲與金黃色刷紋',
  'fridge 打開冰箱，拿出雞翅|mix 轉動調味碗，拌出金色蜜汁/rack 雞翅排滿小烤盤|oven 烤盤滑進溫暖的烤箱/brush 料理刷落下晶亮蜜絲|chin 托著臉頰，等一陣甜香/golden 雞翅表面出現烤紋|stack 雞翅一層層堆上圓盤/sesame 白芝麻輕輕落下|stars 亮晶晶的眼神，開心點頭');
 dish('黃燜雞塊','Braised chicken with mushrooms',140,32,'cottage','stew','shovel','deep','chicken','#b66323',
  '雞腿肉 香菇 甜椒 青椒 黃豆醬','香菇切花、彩椒與醬香雞塊',
  'basket 抱出一籃香菇和彩椒|cut 彩椒切塊，香菇浮出小花/cube 雞腿肉變成一口小塊|sauce 黃豆醬沿著雞塊流下/mushroom 香菇傘一朵朵落入鍋/stew 湯汁轉成暖暖的醬色|cover 蓋上鍋蓋，等候香菇入味|pepper 撒上紅黃綠彩椒/ladle 把食材移到深瓷盤中央|tray 兩爪端起香噴噴的雞塊');
 dish('啤酒鴨','Braised duck in broth',150,32,'dusk','stew','spoon','deep','duck','#974322',
  '鴨肉 薑 高湯 青蔥 八角','無酒精版本，全程以高湯燜鴨',
  'fridge 抱出鴨肉與一壺無酒精高湯|line 把鴨塊排列整齊/slice 薑片一片片扇開|mix 拌勻醬汁和薑片/broth 只加入無酒精高湯|cover 蓋起鍋蓋，輕輕哼一聲/lapse 鴨肉慢慢變成琥珀色/thick 濃醬繞著木匙緩緩滑動|slide 鴨塊與薑片裝盤|proud 展示高湯燜鴨，搖搖尾巴');
 dish('鹽焗雞','Salt baked chicken',140,30,'cloud','bake','mitt','white','wholehen','#dc9033',
  '全雞 薑 青蔥 鹽','烘焙紙摺疊與打開紙包的蒸氣',
  'carry 雙爪小心捧出整雞|spice 擺好薑片、蔥段與調味罐/wrap 用烘焙紙包住整雞/fold 摺起兩邊，壓一壓紙角|oven 紙包推進小烤箱|yawn 等待的時候打一個哈欠/open 打開紙包，熱氣蓬鬆冒出/golden 金色外皮在燈下發亮|carve 整雞變成排好的小塊|proud 白瓷盤轉到正面，布嚕點點頭');
 dish('薑蔥焗蟹','Ginger scallion crab',120,28,'coast','wok','shovel','blue','crab','#db4721',
  '螃蟹 薑 青蔥 蒜頭','藍灰蟹殼轉橘紅，蟹螯展開',
  'basket 掀開食材籃，看看兩隻大螯|line 薑絲和蔥段分兩邊/split 蟹殼、蟹腳與雙螯分開|wok 薑蔥在炒鍋中翻動/red 甲殼從灰藍色轉成橘紅/toss 揮動鍋鏟，蟹腳翻面/coat 醬汁在薄殼上發亮|steam 蒸氣繞過廚師帽|shell 把兩隻蟹螯擺回蟹殼兩側|tilt 驚喜歪頭，看看這對大鉗子');
 dish('剁椒蒸魚頭','Steamed fish head with chili',110,26,'pond','steam','small','long','fishhead','#df6039',
  '魚頭 辣椒 薑 青蔥 蒜頭','鮮紅剁椒覆蓋、薑絲與蔥花',
  'tray 托出長盤上的魚頭|slice 薑片在盤底鋪開/chop 小紅椒變成一把細丁|pepper 剁椒慢慢鋪滿魚頭/steam 竹蒸籠合上蓋子|puff 縷縷蒸氣越過籠沿/peek 布嚕踮腳看看進度/white 魚肉由粉色轉成奶白|leaf 夾一撮蔥花放在椒丁上|spin 瓷盤緩緩旋轉，展示兩面');
 dish('糖醋鯉魚','Sweet and sour carp',150,34,'coast','wok','shovel','long','carp','#ca441b',
  '鯉魚 番茄 米醋 冰糖 玉米澱粉','金鱗弧線與糖醋醬汁瀑布',
  'tray 雙爪抱來長形托盤/fish 魚尾往上一翹|score 魚身浮出交錯的斜紋/dust 白白的粉末附在魚身|wok 魚身沿著鍋子彎起/golden 魚鱗轉成金黃色|mix 轉動糖醋調味碗|waterfall 糖醋醬像小瀑布一樣滑落/long 把魚尾高高架在長盤上|openarms 張開兩爪，展示糖醋鯉魚');
 dish('油燜大蝦','Braised prawns',110,26,'peach','wok','shovel','white','prawn','#f05522',
  '白蝦 青蔥 薑 蒜頭','蝦身彎曲、變色與放射狀擺盤',
  'basket 看看籃裡一對對長鬚|line 整理蝦身和尾扇/slice 薑片蔥段分開擺|wok 大蝦滑入鍋裡/curl 蝦身從長條彎成弧線/red 灰色蝦殼轉成亮橘/coat 醬汁包住蝦背|bubble 鍋邊冒泡，布嚕聞聞香味|wheel 蝦頭朝外，圍成一朵小花|stars 眼睛一亮，尾巴跟著轉圈');
 dish('蒜蓉蒸扇貝','Garlic steamed scallops',120,28,'coast','steam','small','blue','shell','#f4ae59',
  '扇貝 粉絲 蒜頭 青蔥 辣椒','扇形貝殼、半透明粉絲與蒜蓉',
  'shell 扇形貝殼一字排開|noodle 粉絲像線團柔柔展開/nest 扭成小圈，鋪在貝殼上|place 放上一顆圓圓貝柱/garlic 小湯匙舀起蒜蓉醬/steam 整齊排入竹蒸籠|puff 籠蓋輕顫，蒸氣飄起|wheel 貝殼逐一向外放射排列/pepper 蔥花和彩椒點亮盤面|photo 眨一隻眼，記住這片小海岸');
 dish('紅燒豬蹄','Red braised pork trotters',160,34,'dusk','stew','ladle','deep','trotter','#9a3920',
  '豬蹄 薑 冰糖 青蔥 八角','冰糖融化、醬色漸深與膠質光澤',
  'carry 搬來小籃子裡的豬蹄|split 大塊豬蹄分成幾段/spice 擺好晶瑩冰糖和薑片|stew 食材和薑片進入燉鍋/caramel 冰糖融開，湯色漸深/stir 慢慢轉動大湯勺|lapse 窗外光線流動，鍋蓋微動/gloss 表面亮起一圈柔和光澤|tray 盛入深瓷盤，擺好八角|proud 閉眼微笑，得意地挺挺胸');
 dish('番茄燜豬大骨','Tomato braised pork bones',150,32,'meadow','stew','spoon','bowl','bones','#d94c20',
  '豬大骨 番茄 洋蔥 青蔥 薑','多汁番茄軟化成橘紅色濃湯',
  'hug 抱著一顆圓滾滾的番茄|wedge 番茄打開成紅色小瓣/slice 洋蔥一層層分開|soft 番茄角慢慢變軟/redbroth 鍋底變成橘紅色湯汁/heavy 布嚕用兩爪放入大骨|bubble 湯泡一個接一個冒出/chin 托著臉頰，看看窗外|ladle 舀起一勺濃郁番茄湯|smell 靠近湯碗，滿足地聞一聞');
 dish('香菇糯米蒸排骨','Steamed sticky rice ribs',140,30,'jiangnan','steam','chop','bowl','rice','#af6b38',
  '豬小排 糯米 香菇 青蔥 醬油','米粒附著、膨脹與花菇點綴',
  'basket 拿出糯米和一籃香菇|line 排骨排成一列/mix 在攪拌碗裡拌勻醬汁|rice 糯米一粒粒附在排骨上/mushroom 插入一朵朵小香菇/steam 排好蒸碗，蓋上竹籠|peek 觀察蒸氣從哪裡跑出來/swell 糯米慢慢變得飽滿|nest 蒸好的排骨盛入小瓷碗|leaf 撒上蔥花，幸福瞇眼');
 dish('鮑魚燒雞','Braised abalone with chicken',150,34,'coast','wok','shovel','jade','abalone','#b9551d',
  '鮑魚 雞腿肉 薑 青蔥 蒜頭','交叉花紋的鮑魚與焦糖色雞塊',
  'basket 打開海鮮籃/shell 近看鮑魚殼的藍綠珠光|cube 排好雞腿肉小方塊/slice 薑片滑到醬汁碗旁|wok 鍋鏟翻動一口雞塊/place 輕輕放入有格紋的鮑魚/caramel 鮑魚與雞塊都染上醬色|steam 蒸氣飄向暖色窗邊|alternate 鮑魚與雞塊交錯擺好|proud 轉身亮相，像位小小大廚');
 const get=id=>typeof id==='string'&&id.startsWith('mix_')?globalThis.BluuCounter?.resolve(id):list.find(d=>d.id===String(id).padStart(3,'0')||d.main===id||d.title===id);
 const at=(d,time)=>{
   const t=clamp(time,0,d.sec),shot=d.shots.find(x=>x.end>t)||d.shots.at(-1),stage=d.segments[shot.j],beat=shot.beat;
   return {time:t,j:shot.j,beat,shot,stage,phase:clamp((t-beat.start)/(beat.end-beat.start)),progress:(t-stage.start)/(stage.end-stage.start),shotTime:(t-shot.start)/(shot.end-shot.start),kind:beat.motion};
 };
 const match=r=>{
   const n=(r?.n||r?.title||'').normalize('NFKC').replace(/[ ·「」]/g,'');
   const exact=list.find(d=>n.includes(d.title)||n.includes('高湯燜鴨')&&d.i===10);
   if(exact)return exact;
   const words=(r?.ing||r?.ingredients||r?.ins||[]);
   const parts=Array.isArray(words)?words.map(x=>x.n||x[0]||x):[];
   const ranked=list.map(d=>[d,d.items.reduce((a,x,i)=>a+Number(n.includes(x)||parts.includes(x))*(i===0?5:1),0)]).sort((a,b)=>b[1]-a[1]);
   return ranked[0][1]>=5?ranked[0][0]:null
 };
 return {list,styles,stages,pots,tools,plateNames,get,at,match,compose:(data,mix)=>mix?dish(...data,mix):null}
})();
window.BluuTheaterBook=BluuTheaterBook;

// The shared object also owns the recipe clock, buttons and 2D fallback.
// Attach the world-space director to this same identity on a theater visit.
const BluuCooking=window.BluuCooking={
 active:false,customGesture:true,mode:'film',time:0,rate:1,playing:false,
 friend:false,assets:new Map(),frames:0,targets:[]
};
