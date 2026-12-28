/* 以食材本身為索引。別名只比對完整名稱，不從相似字串推斷庫存或過敏安全。 */
const Pantry = (()=>{
  const rows=window.BluuProduce,byId=new Map(),byName=new Map();
  const key=x=>String(x??'').normalize('NFKC').toLowerCase().replaceAll('臺','台').replace(/[ァ-ヶ]/g,x=>String.fromCharCode(x.charCodeAt(0)-96)).replace(/\s+/g,'').trim();
  const pick=(x,list)=>list.split(' ').includes(x);
  const storage={
    葉菜:['用乾淨的紙吸掉水氣，鬆裝保鮮袋放蔬果室。','汆燙後迅速冷卻瀝乾，分份包好供熟食用。','不宜常溫久放，避開日照和熱源。','切洗後瀝乾冷藏，儘早煮食。'],
    生鮮:['保持表面乾爽，蔬果袋分裝冷藏。','依料理切塊，汆燙熟化並迅速放涼再分裝。','只在備料時短暫取出，避免日曬。','切面包覆或放密封盒，冷藏並儘快用完。'],
    乾燥:['完整乾品留皮，切開或去皮後包好冷藏','煮熟後迅速冷卻，分份密封；質地會改變。','完整無傷，置於陰涼乾燥通風處','切開或去皮後冷藏，熟食與生食分裝。'],
    冷果:['完整果實不擠壓，放乾燥保鮮盒冷藏。','洗淨取果肉，切塊瀝乾，攤凍後分裝','避開曝曬與高溫，不宜放到出水或發軟。','切開即冷藏，食用前留意異味、變質。'],
    後熟:['略軟成熟時冷藏，避免堆疊擠壓。','熟果去皮去核，切塊分裝，退冰會變軟','未熟整果放陰涼通風處，留意熟度','切開後立即密封冷藏，別繼續在室溫放熟。'],
    乾貨:['已泡發或煮過才需要冷藏，和乾貨分開。','完整乾貨通常無須冷凍。','未開封放陰涼乾燥處，按包裝標示保存。','用乾淨乾燥的夾子取物，立即封袋隔絕水氣。'],
    鮮芽:['保持冷鏈，獨立裝入乾淨保鮮盒，避免積水。','生芽菜不建議冷凍，解凍後容易軟爛。','不宜在室溫存放。','依期限盡早煮熟。出現黏滑、異味時丟棄。'],
    藻類:['濕海藻或鹽漬品依標示密封冷藏','先看標示，分裝註日期，解凍口感會變','除明示可常溫保存的商品外，避免常溫久放。','泡水或脫鹽後密封冷藏，儘快煮食'],
    seagrape:['先看品種與標示，部分活藻不宜低溫。','不建議冷凍，珠狀囊泡會破裂。','僅依標示的溫度範圍保存，避免日曬。','按商品說明清洗或復水，當次用完。'],
    milk:['殺菌鮮乳持續冷藏，放在冰箱內層。','依標示，凍後可能分層，勿直接凍玻璃瓶','冷藏鮮乳不在室溫保存。','倒入淨杯即蓋緊冷藏，依開封期限用完'],
    egg:['保留原盒置冷藏室內層，與即食物分開。','去殼打散再分裝冷凍，解凍後充分加熱','冷藏蛋避免反覆回溫。','破裂或有異味就丟棄，蛋液儘快煮熟'],
    cheese:['切達用原包裝包好，放入密封盒冷藏。','可依標示刨絲分裝，解凍後適合加熱用。','勿長時間放在室溫。','用完包好，依包裝標示的開封期限食用'],
    bread:['生鮮餡依標示冷藏，白吐司易變乾','切片分隔封好，可直接烘烤復熱。','無餡麵包按包裝期限，陰涼密封防潮。','乾手或乾淨麵包夾取用，封緊袋口。'],
    salmon:['密封防漏容器放冷藏下層，儘快烹調。','分切包緊，及早冷凍，依標示冷藏解凍','生鮮魚不放在常溫保存或解凍。','開封後冷藏並儘早煮熟；用過器具立即清潔。'],
    shiitake:['乾爽紙袋或透氣容器冷藏，避免積水。','清理後切片分裝冷凍，直接加熱至熟透。','鮮香菇不適合常溫久放。','保持乾爽，有黏液、發霉或異味就丟棄']
  };
  function how(d){
    const x=d.id;
    if(storage[x])return x;
    if(pick(x,'nori kombu daylily'))return '乾貨';
    if(pick(x,'shallot onion garlic potato sweetpotato pumpkin wintermelon taro'))return '乾燥';
    if(pick(x,'mango papaya pear peach banana kiwi avocado tomato plum apricot'))return '後熟';
    if(d.cat==='水果')return '冷果';
    if(d.kind==='葉菜類'||pick(x,'mint scallion chive celery'))return '葉菜';
    if(d.kind==='芽菜類')return '鮮芽';
    if(d.cat==='藻類')return '藻類';
    return '生鮮';
  }
  const names=['粗蛋白','總碳水化合物','粗脂肪','膳食纖維','維生素 C','維生素 B1','維生素 B2','維生素 B6','葉酸','鈣','鐵','鉀','鈉','鎂','鋅'];
  const caution={
    soysprout:'含大豆。',mungsprout:'含綠豆，豆類過敏請留意黃豆芽混裝',mango:'含芒果，果皮與樹液也可能引起接觸反應。',milk:'含牛乳蛋白。乳糖不耐與牛奶蛋白過敏不同。',cheese:'含牛乳蛋白，部分配方也使用蛋類製品。',egg:'含雞蛋，蛋白和蛋黃均可能引起反應。',salmon:'含魚類，留意砧板上的蝦蟹和貝類殘留',bread:'含小麥與麩質。另查乳、蛋、大豆、芝麻和堅果',celery:'芹菜可致敏，調味粉與高湯也可能含有',daylily:'乾品可能含亞硫酸鹽，請核對標示',kiwi:'部分乳膠過敏者也會對奇異果過敏',coconut:'椰肉可能致敏，椰奶飲品另看配方',pineapple:'鳳梨可能致敏，果酸或酵素也會刺激',strawberry:'草莓可能致敏，另留意搭配的乳品',shiitake:'對菇類有過敏史者要確認品種，勿生食。'
  };
  const tags={mango:['芒果'],egg:['蛋'],milk:['奶'],cheese:['奶'],bread:['麩質'],salmon:['魚'],soysprout:['大豆']};
  const cross='核對包裝與共用設備。生熟分開，器具用前洗淨';
  const pantryCare={
    生肉:['用防漏盒放在冷藏最下層，和即食食品分隔。','按餐分裝包緊，及早冷凍，註明品名日期','不在室溫保存或解凍，改放在冷藏室解凍。','用乾淨夾子，餘量密封保冷，期限內煮熟'],
    禽肉:['生禽肉外加防漏盒，放冰箱下層','密封分裝，冷藏解凍時放底層托盤接汁','不放在流理台解凍，醃漬時也要冷藏。','勿沖洗生禽肉，生熟分開。用食品溫度計避開骨頭測量。最厚處至少 74°C'],
    海鮮:['依標示保冷，防漏盒置底層，隔開熟食','凍品持續冷凍，鮮品先確認可否凍存','勿放室溫，依標示冷藏解凍','生熟分開用器具，儘快煮熟，勿生食'],
    香料:['乾料通常免冷藏，冷藏品開蓋前防結露','通常不需冷凍，溫度反覆變化容易受潮。','放入有蓋容器，遠離日照、水槽及爐火。','每次使用乾燥器具取出，封緊蓋子或袋口。'],
    醬汁:['依標示冷藏，避免瓶口沾到生肉汁。','通常不建議，可能分層，玻璃瓶不直接冷凍。','未開封且可常溫保存者，放在陰涼乾燥處。','記開封日，依標示冷藏，倒出後勿回倒'],
    高湯:['自製湯分淺盒立即保冷，市售品看標示','用冷凍盒分裝，留膨脹空間並標日期','限標示可常溫保存的完整未開封品','用乾淨湯勺，餘湯密封冷藏，喝前煮透'],
    生薑:['擦乾後包紙裝袋，避免積水','可切成小片或磨泥分裝，供加熱料理。','整塊老薑短放陰涼處，嫩薑宜冷藏','切面擦乾，放乾淨密封盒冷藏，儘早用完。'],
    乾穀:['乾品密封低溫防蟲，泡發或煮熟即冷藏','乾品通常不必冷凍，熟品視質地分裝保冷。','乾貨放陰涼處，防潮、防蟲、隔絕異味','取用後封緊，乾料和已加水食材分開。'],
    蜂蜜:['純蜂蜜通常無須冷藏，冷藏可能加速結晶。','一般不需冷凍。','完整密封，放陰涼乾燥處，遠離熱源。','只用乾淨乾燥的匙取用，勿讓水滴流入瓶內。'],
    白芝麻:['以密封乾燥容器冷藏以減慢油脂氧化。','密封分裝冷凍，回溫再開封以防受潮','少量放在陰涼避光處，留意油耗味。','磨碎易氧化，少量現磨後密封冷藏'],
    米醋:['依產品標示決定，調味或鮮製產品特別留意。','一般不需要冷凍，不直接凍玻璃瓶。','未開封且可常溫保存者避光、遠離熱源。','蓋緊依標示保存，調過的醋汁勿倒回']
  };
  const cookingGroups={
    生肉:'porkbelly knuckle ribs lamb brisket tendon mince trotter soupbone',
    禽肉:'wings thigh duckmeat chicken',
    海鮮:'crab fishhead carp prawn scallop abalone',
    香料:'rockcandy anise blackpepper salt cornstarch',
    乾穀:'glassnoodles sticky',醬汁:'soysauce beanpaste',生薑:'ginger',高湯:'broth',
    蜂蜜:'honey',白芝麻:'sesame',米醋:'ricevinegar',葉菜:'rosemary welsh'
  };
  const byItem=Object.fromEntries(Object.entries(cookingGroups).flatMap(([group,ids])=>ids.split(' ').map(i=>[i,group])));
  Object.assign(tags,{soysauce:['大豆','麩質'],beanpaste:['大豆','麩質'],sesame:['芝麻'],crab:['甲殼類'],prawn:['甲殼類'],fishhead:['魚'],carp:['魚'],scallop:['軟體貝類'],abalone:['軟體貝類']});
  Object.assign(caution,{
    soysauce:'常含大豆和小麥，請核對過敏原標示',
    beanpaste:'含黃豆，可能含小麥或芝麻，請看成分表',
    sesame:'含芝麻，留意研磨器中花生與堅果殘留',
    honey:'蜂蜜可能含花粉，未滿一歲嬰兒禁止食用',
    broth:'查湯底是否含魚、蝦蟹、貝、大豆或小麥',
    glassnoodles:'核對澱粉、豆類配料及小麥共用產線',
    sticky:'黏性來自澱粉，混合製品另查小麥成分',
    cornstarch:'含玉米，避麩質者請核對共用產線',
    ricevinegar:'調味醋可能含小麥、大豆或其他穀物'
  });
  function detailCare(d){
    const g=byItem[d.id];if(!g)return;
    const red=g==='生肉'||g==='禽肉',sea=g==='海鮮',greens=g==='生薑'||g==='葉菜';
    d.keep=[...(pantryCare[g]||storage[g])];
    d.c=red?'肉類':sea?'海鮮':greens?'蔬果':g==='乾穀'?'主食':g==='白芝麻'||d.id==='cornstarch'?'乾貨':'調味';
    d.z=red||sea||greens||g==='高湯'||g==='白芝麻'?'冷藏':d.c==='調味'?'調味':'乾貨';
    d.unit=({chicken:'隻',sticky:'g',rosemary:'把',welsh:'根',broth:'mL',soysauce:'mL',ricevinegar:'mL',fishhead:'顆',crab:'隻',carp:'尾',abalone:'顆',scallop:'顆',wings:'支'})[d.id]||'g';
    if(greens){
      if(g==='葉菜')d.keep[1]='洗淨擦乾，切段或摘葉分裝，煮熟再吃';
      return
    }
    if(red)d.caution='此肉過敏請避開，絞肉可能混肉。醃料另查大豆、小麥和奶';
    if(sea)d.caution='含'+(d.a[0]==='魚'?'魚類':d.a[0])+'蛋白。冰床、刀具和砧板可能沾有魚蝦蟹貝';
  }
  for(const d of rows){
    byId.set(d.id,d);
    const k=how(d);
    d.a=tags[d.id]||[];
    d.c=({egg:'蛋豆乳',milk:'蛋豆乳',cheese:'蛋豆乳',bread:'主食',salmon:'海鮮',kombu:'乾貨',nori:'乾貨',daylily:'乾貨'})[d.id]||'蔬果';
    d.z=['乾貨','乾燥','bread','seagrape','後熟'].includes(k)?'乾貨':'冷藏';
    d.unit=({milk:'mL',egg:'顆',bread:'片',cheese:'片',salmon:'片',banana:'根',cucumber:'條',scallion:'把',carrot:'根',corn:'根'})[d.id]||(d.kind==='葉菜類'?'把':d.cat==='水果'&&d.kind!=='莓果類'||pick(d.id,'tomato pumpkin potato onion cabbage')?'顆':'g');
    d.keep=[...storage[k]];
    if(pick(d.id,'cucumber lettuce arugula'))d.keep[1]='不建議冷凍，退冰後容易失去清脆口感。';
    if(d.id==='tomato')d.keep[1]='去蒂切塊分裝，凍後適合燉煮或熬醬。';
    if(d.id==='garlic')d.keep[1]='去皮剁碎，分裝冷凍，加熱後食用';
    if(pick(d.id,'mint chive scallion'))d.keep[1]='洗淨擦乾，切碎分裝冷凍，適合拌入熟食。';
    if(d.id==='chili')d.keep[1]='洗淨擦乾，整條或切段分裝冷凍。';
    if(pick(d.id,'cantaloupe watermelon melon coconut'))d.keep[2]='整果可短放陰涼處，預切品需冷藏';
    d.caution=caution[d.id]||(d.cat==='藻類'?'留意混入魚蝦蟹貝，調味包另查大豆小麥':pick(d.id,'apple peach cherry plum apricot carrot pear asianpear')?'花粉過敏者生食時可能出現口腔過敏':pick(d.id,'banana avocado papaya')?'部分乳膠過敏者也會對這種水果有反應。':'仍可能引起過敏，曾過敏請依醫囑確認');
    detailCare(d);
    Object.defineProperty(d,'terms',{get:searchTerms,configurable:true,enumerable:true});
  }
  // Normalize multilingual terms only for a shopper who searches. Keep the
  // original insertion order for aliases that name more than one food.
  function searchTerms(){
    const d=this,text=key([d.n,d.no,d.id,d.en,d.ja,d.ko,...d.alias,d.cat,d.kind,d.aroma,...d.ways,d.origin,d.region,d.season,d.dish[0],d.partners,d.seasoning].join('•'));
    Object.defineProperty(d,'terms',{value:text,writable:true,configurable:true,enumerable:true});
    return text
  }
  const find=s=>{
    if(!byName.size){
      for(const d of rows)for(const n of [d.n,d.en,d.ja,d.ko,...d.alias]){
        if(n){const normalized=key(n);if(!byName.has(normalized))byName.set(normalized,d)}
      }
    }
    return byName.get(key(s))
  };
  const get=id=>byId.get(id);
  const source=d=>({Foods:['Peng 等人 · Foods（2023）表 1','https://doi.org/'+d.siteSource?.doi],'未收錄':['查閱食藥署食品營養成分資料集','https://data.gov.tw/dataset/8543'],TFDA:['食藥署・食品營養成分資料集','https://data.gov.tw/dataset/8543'],MEXT:['日本文部科學省・日本食品標準成分表（八訂）增補 2023 年','https://www.mext.go.jp/a_menu/syokuhinseibun/mext_00001.html'],USDA:['USDA FoodData Central · SR Legacy','https://fdc.nal.usda.gov/food-details/'+d.nutri[1]+'/nutrients']})[d.nutri[0]];
  return {rows,find,get,key,names,source,cross,match:n=>{const d=find(n);return d?{k:d.id,c:d.c,a:d.a,z:d.z,food:d.id}:null},picture:(id,real=false)=>'img/market/'+id+(real?'.jpg':'.webp')};
})();
window.BluuPantry=Pantry;

/* The ingredient guide is also used by text-only tools and the recipes.
   Keep labels and cutaway profiles independent of geometry and WebGL. */
window.BluuCutGuide=(()=>{
 const by=(x,items)=>items.split(' ').includes(x);
 const table={};
 function item(id,peel,flesh,inside,type,section,slice,hint,cut,values={}){
   table[id]={id,peel:'#'+peel,flesh:'#'+flesh,inside:'#'+inside,type,section,slice,hint,cut,...values}
 }
 // Cross section and suggested cut are for visual comparison only.
 item('tomato','dc2825','fc6350','ec3826','tomato','剖面','切丁','紅色果肉隔出籽室，果膠包住籽粒','方丁保留薄皮、果肉和小籽。',{h:.923,k:5,r:.033});
 item('strawberry','cd2342','f9515a','ffe8c3','strawberry','對切','切片','中央是偏白的果心。外皮上的小點是瘦果。','縱切能留下草莓的愛心輪廓。',{h:1.19,taper:.33,k:3,r:.025});
 item('carrot','e5641b','ff9b35','ffc652','root','剖面','切絲','中心柱較淺，外圍橙色肉層較厚','斜切成片再排成細條，橘色濃淡會略有差異。',{k:6,r:.019});
 item('daikon','dce1a2','fffbe8','e6e6c5','root','剖面','切塊','薄薄的外層下面是水分充足的白色根肉。','塊面潔白，靠近外緣的部分帶淡綠色。');
 item('potato','b38a53','ffedb0','ffdb88','root','對切','切丁','切面有澱粉顆粒，發綠發芽或變質就丟','呈現去皮後的馬鈴薯小方塊。',{h:.826,k:4,r:.029});
 item('sweetpotato','af5e59','febc42','ff9836','root','剖面','切塊','薄皮包住金黃薯肉，也有白肉或紫肉','保留紅皮的厚塊能看出皮肉的分界。',{k:5,r:.017});
 item('taro','84522f','ebe0d9','a77683','taro','剖面','切塊','乳白芋肉有紫紅細紋，生芋可能刺激皮膚','塊狀芋肉帶淡紫紋理，實際料理須徹底煮熟。');
 item('yam','c5996a','fffbef','ddd2b7','root','剖面','切片','淡棕色外皮和白色山藥肉間有清楚分界。','薄片的切面帶有黏液光澤。');
 item('burdock','8c5737','eddbab','b48652','root','剖面','切絲','褐皮下的米黃根肉有放射狀纖維','長條細絲帶少量棕色邊。');
 item('beet','682240','ae1742','ef6684','beet','剖面','切片','深淺紫紅色在切面上形成同心環。','薄片能看見一層一層的紋路。',{k:6,r:.02});
 item('eggplant','51265f','f4e8b8','dbbe77','seedbed','剖面','切塊','紫皮下的淡色果肉像海綿，藏著細籽','用不同角度分成帶皮的滾刀塊。');
 item('bell','cb251c','fb4f2f','ffb26e','bell','剖面','切條','紅色厚果壁內側有淺色筋膜，中央留有空腔。','去掉籽和筋，果壁自然彎成小弧。',{k:4,r:.096});
 item('greenpepper','257837','61b446','afe353','bell','剖面','切條','綠色果壁有稜角，淺色籽聚在蒂部附近。','青椒條皮面較深，內側偏淡綠。',{k:3,r:.084});
 item('okra','4b923b','91c743','d8eb91','okra','剖面','切片','橫切像星星，五個籽室裡藏著圓籽','切成厚薄相近的小星片。',{k:5,r:.133});
 item('chili','b91f23','f25434','ffac57','bell','剖面','切圈','辣椒圈內有淡色筋和扁圓小籽。','輪切成細圈，可以看見空心結構。',{k:3,r:.047});
 item('pumpkin','d97026','ffb63e','f1801b','pumpkin','剖面','切塊','表皮隆起，中心有金橙纖維和扁平種子','去除籽與瓜瓤，留下厚厚的南瓜肉。',{k:10,r:.074,h:.882});
 item('cucumber','236b39','c3e17e','e8efb1','cucumber','剖面','切片','連皮橫切可看見三瓣排列的柔嫩瓜籽。','薄片的翠綠外圈對比半透明的瓜肉。',{k:8,r:.03});
 item('wintermelon','3b7448','f5f5d9','dedeb6','pumpkin','剖面','切塊','厚實白肉包住中間的淡色籽瓤。','將瓜肉分成白色方塊，燉煮後會逐漸透亮。');
 item('luffa','4e963f','d8ed97','f7edc2','cucumber','剖面','切塊','淺綠色瓜肉裡有嫩籽和纖維。','厚塊的切面有海綿狀細紋。',{k:10,r:.058});
 item('bitter','55993b','a7d95b','edf7b9','bell','剖面','切圈','外皮凸起，瓜肉色淺，籽瓤集中在中間','去掉籽瓤後的圓環保留凹凸外皮。',{k:17,r:.062});
 item('zucchini','346a38','deec99','fff7d0','cucumber','剖面','切片','深綠皮下是細密的淺色肉和成列的嫩籽。','帶皮厚片有一圈深綠色的外緣。',{k:7,r:.024});
 item('chayote','91bf55','d9ec97','fdf6cd','pit','對切','切絲','佛手瓜中央通常有一顆扁長種子。','細絲保留清亮的淺綠色。',{taper:-.209,h:1.15,k:5,r:.057});
 item('celtuce','74a048','a5db67','d5efa0','root','剖面','切絲','莖的皮層下是透亮的淡綠色組織。','萵筍細絲的色澤由深到淺。');
 item('bamboo','ba7c39','ffecbf','e3c784','bamboo','剖面','切片','縱切能看到竹筍的層次與內部橫隔。','筍片像扇子，食用前須處理並煮透',{taper:-.426,h:1.38});
 item('waterbamboo','becb75','fff4d5','e2d6ad','root','剖面','切片','柔嫩的白色莖肉有細密纖維。','斜切薄片可看見細長的纖維排列。',{h:1.37});
 item('onion','d69549','ffeed0','ddb365','onion','剖面','切圈','一片一片肉質鱗葉包住中央的芽。','橫切再分開鱗葉，就是大小不一的洋蔥圈');
 item('shallot','923757','feedee','c85e78','onion','剖面','切圈','淡紫色細圈緊貼白色鱗葉。','小圈切片能看到紅紫色邊緣。',{h:1.15,taper:-.181});
 item('garlic','e5d6c4','ffe9c8','dec7a4','garlic','分瓣','切末','外皮裡的蒜瓣圍繞中央排列。','淺米色蒜末形狀不一，比蒜瓣小得多',{k:7,r:.093,h:.86});
 item('egg','f0c49a','fffced','ffad22','yolk','對切','切片','以煮熟的蛋呈現。蛋白包住圓圓的金黃蛋黃。','切片可以看到不同位置的蛋黃面積。',{h:1.27,taper:-.118});
 item('apple','d92436','fff2cb','efcf90','apple','對切','切丁','果心有五個籽室，褐色種子被薄膜包住。','帶一點紅色果皮的小方丁。',{k:5,r:.032,h:.97,taper:.08});
 item('pear','96b134','fff3cb','e1c398','apple','對切','切塊','西洋梨的果心集中在較圓的下半部。','果塊的皮較薄，果肉是米白色。',{taper:-.37,h:1.28});
 item('asianpear','c38935','fff7df','dec391','apple','對切','切絲','圓梨切面有白色果肉與淺褐色果心。','淺色梨絲帶細細的水分光澤。',{h:.93});
 item('persimmon','e26414','ff9d1f','ffcf67','persimmon','剖面','切片','橙色果肉中央有放射狀的淡色星紋。','以薄片顯出橙黃漸層。',{k:4,r:.061,h:.857});
 item('mango','f19d36','ffc12c','ffa013','pit','對切','切丁','果核扁長，果肉依品種呈黃色或橙色','芒果丁有飽滿的橙黃色與濕潤切面。',{h:1.211,taper:.157});
 item('pineapple','d49939','ffd641','fff4aa','pineapple','剖面','切塊','淡色圓果心周圍，許多小果連成鳳梨','鳳梨塊的側面有細直的纖維。',{k:13,r:.025});
 item('banana','edbc2b','ffecaa','f0cc74','banana','剖面','切片','中央有三瓣放射形紋路和幾個細小深色點。','淺黃色小圓片的外圈比較緊實。',{k:5,r:.042});
 item('cantaloupe','cab982','ffa344','e27221','pumpkin','剖面','切塊','網紋果皮和橘色果肉間有一層薄綠','去皮後的小口瓜塊，中心不帶籽。',{h:1.058});
 item('pomegranate','b12137','ffe9a8','f4c582','ruby','剖面','取籽','淡色隔膜把寶石般的紅色小籽分隔成數區。','每顆籽外面都有紅色多汁的假種皮。',{k:5,r:.035});
 item('mangosteen','612047','b15b82','fff8e3','mangosteen','剖面','分瓣','深紫色厚果殼裡有白色瓣狀果肉。','剝成瓣的果肉大小不一，有些瓣內含種子。');
 item('blueberry','404285','c5d781','edf4b5','berry','剖面','壓碎','深藍薄皮下是淡黃綠果肉與細籽','果皮壓破後果汁會帶上紫藍色。');
 item('cranberry','ba1435','ffdbcb','ec8e82','berry','剖面','切片','紅色外皮內有淺色果肉和數個氣室。','橫切的薄片能看到籽室。');
 item('grape','66216d','d9df91','b6c65e','berry','剖面','分顆','紫葡萄也有淡綠果肉，這串帶籽','拆離果梗的一顆顆葡萄，表皮帶一層果粉。',{h:1.099});
 for(const [id,skin,meat,stone] of [['peach','eb7255','ffe49a','9a3e21'],['cherry','a41529','da2443','f2b852'],['plum','732455','f6a433','c95c19'],['apricot','f98021','ffbc52','a54c23'],['lychee','d8424b','fff8ea','5e2b20'],['longan','bc8743','fff2cd','432021'],['rambutan','da3f2b','fff7e3','be9054']]){
   const white=by(id,'lychee longan rambutan');
   item(id,skin,meat,stone,'pit','剖面',white?'剝殼':'切塊',white?'薄亮的白色果肉包住中心種子。':'中心的硬核和周圍柔軟果肉顏色不同。',white?'剝去外殼，展示半透明果肉與果核。':'保留一側薄皮的果肉小塊。',{h:id==='plum'||id==='rambutan'?1.14:.99,k:2,r:.027})
 }
 for(const [id,coat,meat,hue] of [['orange','f69616','ffae1e','ff7408'],['mandarin','ed7c17','ff9c24','f2650b'],['lemon','ffcd20','ffe572','efbd21'],['grapefruit','ffb538','ff6a54','e8384c'],['pomelo','a9bf4c','f1e394','cfbb6c'],['kumquat','f4880c','ffb32a','f3740d']]){
   item(id,coat,meat,hue,'citrus','剖面',by(id,'lemon kumquat')?'切片':'分瓣','白色海綿層和瓣膜包住一顆一顆的汁囊。','順著瓣膜分開或橫切，可見細小汁囊',{h:id==='mandarin'?.831:id==='kumquat'?1.156:1})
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
 item('lotus','cf9453','ffebca','b96b3e','lotus','剖面','切片','孔道沿根莖延伸，橫切就能看見花紋','薄片保留整圈孔洞，轉到側面可以看清厚度。');
 for(const [id,p,f,i] of [['broccoli','267336','55a846','cae58d'],['cauliflower','b4b972','fff6d8','f9edbd']])
   item(id,p,f,i,'floret','花蕾','分朵','分枝的花梗上有一簇簇緊密的小花蕾。','順著花梗分開，帶著短莖的部分是單朵。');
 item('daylily','db7522','ffb427','fbc533','flower','花瓣','切段','構造示意可見花苞裡層疊的橙黃花瓣','鮮金針花不可生食，須依食安指引處理');
 item('artichoke','58823b','d9d872','faf0c3','artichoke','對切','取心','苞片圍住細毛狀小花和底部花托','去掉外苞與絨毛，淡色花托就是菜心');
 for (const [id,p,f,i,hint,cut] of [
  ['asparagus','759332','b4d84d','edf191','圓形嫩莖的外層有纖維，中心淡綠。','讓斜切面朝上，看得到細小的維管束。'],
  ['celery','78ad3a','b7db66','eaffaa','葉柄外側有凸稜，內側帶有深槽。','橫切短段會留下彎月形的輪廓。'],
  ['scallion','43853a','8dcc57','f4ffaa','蔥綠是中空的管狀葉，蔥白由葉鞘層層包裹。','蔥綠切成小圈，蔥白呈多層同心圓'],
  ['chive','245e35','4f9c3a','bade6a','細長扁葉呈深綠色，中間有一條淺摺。','切段後仍能看到扁平細長的葉面。']
 ])item(id,p,f,i,'stalk',id==='chive'?'葉面':'剖面',id==='scallion'?'切圈':id==='asparagus'?'斜切':'切段',hint,cut);
 for(const soy of [false,true])
  item(soy?'soysprout':'mungsprout','bda649',soy?'ffcb38':'c6dc70','fff6de','sprout','子葉','去根',soy?'黃色子葉包住嫩芽，下接白色胚軸':'淡黃綠子葉下，是細長彎曲的白色胚軸','去掉根鬚後，保留子葉與脆嫩的胚軸。');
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
 ])item(id,p,f,i,'drupe','對切','壓碎',hint,'輕壓後流出果汁，部分顆粒仍完整');


 // The catalogue's original model already presents these fruits opened.
 for(const [id,p,f,i,h,k,r,taper,slice,hint,cut] of [
  ['papaya','ffc239','ff832c','ffc764',1.617,5,.031,-.179,'切丁','熟果呈長橢圓或梨形，果皮由綠轉金黃','去皮去籽後，果肉切成柔軟橙色小丁。'],
  ['guava','95c947','f5edbf','dfc48d',1.057,4,.023,-.129,'切塊','綠色薄皮有細小凸起，蒂端略窄。','帶皮切塊，果心附近有淡黃小籽'],
  ['passion','782957','ffb820','52212a',1.11,3,.01,-.042,'取籽','紫紅色果殼表面有零星淺色小點。','取出的果瓤有晶亮的橙黃果汁與深色種子。'],
  ['pitaya','f2396b','fff8e8','2e2835',1.196,4,.017,-.044,'切丁','厚厚的紅色果皮上長著捲起的綠色苞片。','白肉品種的小方塊上散有許多黑色細籽。'],
  ['coconut','855031','fff8eb','612f26',1.083,3,.017,-.051,'刨片','去除外層纖維後，褐色硬殼一端有三孔','白色椰肉薄片的側邊有褐色的種皮。'],
  ['watermelon','71b742','fc4951','332134',1.043,10,.011,0,'切片','果皮常有不規則深綠條紋，也有單色品種','扇形果肉底部可見翠綠外皮和一層白色瓜皮。'],
  ['melon','b4ce62','e7ed95','e5c16d',1.072,10,.024,.011,'挖球','淡綠色果皮的縱溝從果梗向下延伸。','用半球形小匙舀出的淡綠色瓜球。'],
  ['kiwi','a37342','98ce34','f6f0bc',1.33,5,.009,0,'切片','褐色果皮上布滿細毛，兩端稍微收窄。','圓片有淺色果心，外圈黑籽排成放射狀。'],
  ['fig','7d3756','ffbd80','e03656',1.243,7,.021,-.379,'切瓣','梨形果實頂端有短柄，下面有一個小孔。','切開後，紅色的細小花果沿著內壁密集排列。'],
  ['avocado','31573b','cde65d','68ac36',1.397,6,.018,-.31,'切片','深綠色果皮有細密的凸點，一端較細。','沿果核切厚片，外層比中心的黃色更深']
 ])item(id,p,f,i,'fruit','全果',slice,hint,cut,{h,k,r,taper});
 item('milk','a7cfed','fffbee','e5e3d9','milk','倒入','奶泡','傾倒時，牛奶會形成乳白色的連續細流。','細泡集中在表面，靠杯緣的泡泡比較明顯。');
 item('cheese','ef9c33','ffce57','d7791a','cheese','切片','切丁','半硬質乳酪的孔洞分布因種類而異','金黃色乳酪小方丁適合放進沙拉。');
 item('bread','bc651f','ffe6b4','e0ac76','bread','斷面','切丁','焦糖色外皮下，麵包有不規則小氣孔','有些小丁保留一面金黃色外皮。');
 item('salmon','395260','fc8050','fff1ce','fish','切片','切塊','橘色肌肉束與淺色脂肪層交錯','魚塊紋路連續，生鮮須保冷煮熟');
 item('shiitake','824326','fff2c5','deae6b','mushroom','菌褶','切片','菇傘下方，淡色菌褶從中心向外放射','切片能看見深褐色菌蓋表層和淺色的菌肉。');
 const hints={
   porkbelly:['切面','切塊','外皮、乳白的脂肪和粉紅瘦肉一層層相間。','切成相近大小的方塊，轉到側面看皮層'],
   ginger:['剖面','切絲','根莖凸起是芽點，內芯淡黃，纖維細','先切片再順紋切絲，老薑纖維更明顯'],
   soysauce:['色澤','調醬','倒進白瓷碟後，薄薄的邊緣呈現紅棕色。','用乾淨小匙取醬油，生食器具勿沾瓶口'],
   rockcandy:['晶體','碎粒','大小不一，透明晶面與乳白糖芯反光不同','顆粒越小，在水裡溶得越快'],
   knuckle:['剖面','拆肉','帶皮厚肉包住一段關節骨，切面有環狀皮脂。','熟肉去骨切片，分食時留意骨屑'],
   beanpaste:['豆粒','拌開','豆粒壓扁後，粗細隨製法而異','少量加水拌開，取出後另外調味'],
   anise:['果莢','分瓣','木質果莢像星星，裂口藏著油亮棕籽','果瓣包住種子，選食用八角，勿自行採摘'],
   ribs:['剖面','切段','淡色骨穿過粉紅肋肉，筋膜厚薄不一','示意由肉攤分切的小段，備料前要檢查骨屑。'],
   ricevinegar:['色澤','調醋','米醋薄薄一層時接近透明，這組為淺色米醋。','先分裝小匙，調味醋與純米醋配方不同'],
   sesame:['特寫','磨碎','芝麻略扁，單粒有一端比較尖。','熟芝麻磨碎會出油，碎屑混著完整籽粒'],
   lamb:['肉眼','分切','瘦肉外圍有脂肪，長骨末端顏色較淡','帶骨羊排分切後，厚度影響加熱時間'],
   rosemary:['葉片','摘葉','葉片狹長，深綠正面和銀灰背面有明顯色差。','柔嫩的葉子可切細，堅硬的枝梗要另行取出。'],
   blackpepper:['剖面','粗磨','皺縮的深褐外皮包著淡色圓芯。','粗磨後可見黑色薄殼和淺褐碎粒'],
   brisket:['剖面','切塊','肌纖維間有細脂紋，肉塊外包白色脂肪','牛腩厚塊帶筋膜，適合與根菜同燉'],
   broth:['湯面','分裝','淺金湯面有一圈圈浮油，顏色會隨湯底改變。','用淺盒小份分裝，熟湯儘快冷藏並記下日期。'],
   tendon:['切面','切段','生筋乳白緊實，纖維沿著長邊排列。','熟牛筋柔軟透亮，切短段方便燴煮'],
   welsh:['剖面','切圈','粗白的葉鞘一層層包在一起，綠色蔥葉中空。','剖面有大小蔥圈，蔥白和蔥綠分開放'],
   mince:['肉絲','搓丸','放大後能看見擠出的長條與白色脂肪小點。','肉餡整成圓形供烹調，肉丸中心須徹底加熱。'],
   wings:['關節','分節','一隻三節翅由翅根、翅中和翅尖相連。','生雞不沖洗，處理後清潔器具'],
   honey:['蜜滴','淋蜜','透明蜜滴向下拉長，厚的地方顏色更深。','蜂蜜拉出琥珀絲，未滿一歲禁止食用'],
   thigh:['切面','切塊','去骨腿肉肌束深淺交錯，有帶皮和去皮款','切塊也要煮透中心，勿用生肉盤裝熟菜'],
   duckmeat:['切面','切片','鴨胸的深紅瘦肉和淡色皮脂對比明顯。','示意保留薄層皮脂的鴨肉切片。需徹底加熱。'],
   chicken:['分件','裝盤','胸、翅、腿厚薄不同，受熱也不同','烤雞造型供觀察，實際熟度用食品溫度計'],
   salt:['晶體','細粒','鹽晶近似立方體，加工會改變邊角','同體積的粗鹽和細鹽，重量可能不同'],
   crab:['背殼','取肉','背甲邊緣凸起，花紋與凹凸左右對稱','熟蟹肉絲白、邊橘紅，留意碎殼'],
   fishhead:['鰓蓋','鋪料','側面看鰓蓋和銀灰鱗片，轉到背後看切面','鋪薑絲剁椒，請店家處理，吃前仔細挑刺'],
   carp:['鱗片','切段','扇形鱗片一列列重疊，背面較深，腹部較亮。','銀灰魚皮內有中央骨節，吃前仔細去刺'],
   cornstarch:['特寫','調漿','乾粉鬆細，湯匙邊緣聚著小團粉末。','加冷水後乳白，靜置會沉澱，用前攪勻'],
   prawn:['剝殼','開背','灰青薄殼下是淺色蝦肉，可保留尾扇','去腸泥後煮透，勿只憑顏色判斷熟度'],
   scallop:['開殼','取柱','放射紋殼裡的乳白圓柱是閉殼肌','鮮貝柱有細直紋，口感與乾干貝不同'],
   glassnoodles:['特寫','泡發','乾粉絲細長，每根彎曲方向都不同','泡軟後微透光，泡發和烹煮時間依標示'],
   trotter:['切面','分塊','可以看見厚皮、筋膜和淺色的骨節。','帶皮熟豬腳切塊，吃前留意碎骨'],
   soupbone:['骨髓','分段','切面有米白硬環，內側是淡黃骨髓','請店家分切，熬湯濾掉碎骨，勿吃骨頭'],
   sticky:['米粒','蒸熟','生糯米乳白不透明，有圓短和細長兩種','蒸後飽滿黏合，配香菇和蔥花點綴'],
   abalone:['翻面','切片','單殼有一排小孔，內側泛珍珠色光澤','查明來源，去殼清理後足部可切片煮熟']
 };
 for(const [id,[section,slice,hint,cut]] of Object.entries(hints))table[id]={id,type:'pantry',section,slice,hint,cut};
 const has=id=>Object.hasOwn(hints,id);
 return {table,has}
})();
