/* 以食材本身為索引。別名只比對完整名稱，不從相似字串推斷庫存或過敏安全。 */
const Pantry = (()=>{
  const rows=window.BluuProduce,byId=new Map(),byName=new Map();
  const key=x=>String(x??'').normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,x=>String.fromCharCode(x.charCodeAt(0)-96)).replace(/\s+/g,'').trim();
  const pick=(x,list)=>list.split(' ').includes(x);
  const storage={
    葉菜:['用乾淨的紙吸掉水氣，鬆裝保鮮袋放蔬果室。','汆燙後迅速冷卻瀝乾，分份包好供熟食用。','不宜常溫久放，避開日照和熱源。','切洗後瀝乾冷藏，儘早煮食。'],
    生鮮:['保持表面乾爽，蔬果袋分裝冷藏。','依料理切塊，汆燙熟化並迅速放涼再分裝。','只在備料時短暫取出，避免日曬。','切面包覆或放密封盒，冷藏並儘快用完。'],
    乾燥:['整顆乾燥品先保留外皮，切開或去皮後才包好冷藏。','煮熟後迅速冷卻，分份密封；質地會改變。','完整無傷的外皮放陰涼乾燥處，保持通風避光。','切開或去皮後冷藏，熟食與生食分裝。'],
    冷果:['完整果實不擠壓，放乾燥保鮮盒冷藏。','洗淨、去除不可食部位，切塊瀝乾，攤凍後分裝供果昔或熟食。','避開曝曬與高溫，不宜放到出水或發軟。','切開即冷藏，食用前留意異味、變質。'],
    後熟:['略軟成熟時冷藏，避免堆疊擠壓。','熟果去皮去核，切塊或壓泥分裝，解凍後較軟。','未熟整果置於陰涼通風處，按品種觀察成熟度。','切開後立即密封冷藏，別繼續在室溫放熟。'],
    乾貨:['已泡發或煮過才需要冷藏，和乾貨分開。','完整乾貨通常無須冷凍。','未開封放陰涼乾燥處，按包裝標示保存。','用乾淨乾燥的夾子取物，立即封袋隔絕水氣。'],
    鮮芽:['保持冷鏈，獨立裝入乾淨保鮮盒，避免積水。','生芽菜不建議冷凍，解凍後容易軟爛。','不宜在室溫存放。','依期限盡早煮熟。出現黏滑、異味時丟棄。'],
    藻類:['濕海藻及鹽漬包裝依標示冷藏，防止湯汁外漏。','依商品標示決定，分裝並標註日期，解凍後口感會改變。','除明示可常溫保存的商品外，避免常溫久放。','已泡水或脫鹽的海藻換乾淨密封盒冷藏，儘快煮食。'],
    seagrape:['先看品種與標示，部分活藻不宜低溫。','不建議冷凍，珠狀囊泡會破裂。','僅依標示的溫度範圍保存，避免日曬。','按商品說明清洗或復水，當次用完。'],
    milk:['殺菌鮮乳持續冷藏，放在冰箱內層。','依產品說明，凍後可能分層，勿直接凍玻璃瓶。','冷藏鮮乳不在室溫保存。','倒入乾淨杯中，隨即蓋緊冷藏，按開封期限用完。'],
    egg:['保留原盒置冷藏室內層，與即食物分開。','勿帶殼冷凍，需要冷凍時打散蛋液分裝，解凍後充分加熱。','冷藏蛋避免反覆回溫。','破裂或有異味的蛋棄用，打出蛋液後儘快煮熟。'],
    cheese:['切達用原包裝包好，放入密封盒冷藏。','可依標示刨絲分裝，解凍後適合加熱用。','勿長時間放在室溫。','取用後包回，注意開封期限，不同種類依標示處理。'],
    bread:['含生鮮餡料依包裝冷藏，白吐司冷藏較容易變乾。','切片分隔封好，可直接烘烤復熱。','無餡麵包按包裝期限，陰涼密封防潮。','乾手或乾淨麵包夾取用，封緊袋口。'],
    salmon:['密封防漏容器放冷藏下層，儘快烹調。','買回暫時不用時及早分切包緊冷凍，依包裝在冷藏解凍。','生鮮魚不放在常溫保存或解凍。','開封後冷藏並儘早煮熟；用過器具立即清潔。'],
    shiitake:['乾爽紙袋或透氣容器冷藏，避免積水。','清理後切片分裝冷凍，直接加熱至熟透。','鮮香菇不適合常溫久放。','未使用的鮮菇保持乾爽，出現黏液、霉斑或異味棄用。']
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
    soysprout:'含大豆。',mungsprout:'含綠豆，豆類過敏者須確認品種，留意是否與黃豆芽混裝。',mango:'含芒果，果皮與樹液也可能引起接觸反應。',milk:'含牛乳蛋白。乳糖不耐與牛奶蛋白過敏不同。',cheese:'含牛乳蛋白，部分配方也使用蛋類製品。',egg:'含雞蛋，蛋白和蛋黃均可能引起反應。',salmon:'含魚類蛋白，須留意魚市場及共用砧板上的甲殼類與貝類。',bread:'一般白麵包含小麥及麩質，也可能含牛奶、雞蛋、大豆、芝麻或堅果，請核對實際配方。',celery:'芹菜是已知過敏原，調味粉與高湯也可能含有。',daylily:'乾製品可能使用亞硫酸鹽，敏感者請先確認標示。',kiwi:'奇異果可引起食物過敏，部分乳膠過敏者也會有反應。',coconut:'椰肉本身也可能引起過敏，椰奶飲品另需看配方。',pineapple:'鳳梨可能引起過敏，果酸或鳳梨酵素也會造成刺激感。',strawberry:'草莓可能引發個人過敏反應，另留意搭配的乳品。',shiitake:'對菇類有過敏史者要確認品種，勿生食。'
  };
  const tags={mango:['芒果'],egg:['蛋'],milk:['奶'],cheese:['奶'],bread:['麩質'],salmon:['魚'],soysprout:['大豆']};
  const cross='散裝與加工品請確認共用設備及包裝標示。熟食與生食分開，器具使用前清洗。';
  const pantryCare={
    生肉:['用防漏盒放在冷藏最下層，和即食食品分隔。','依一餐用量包緊，盡早冷凍，標出品名和日期。','不在室溫保存或解凍，改放在冷藏室解凍。','以乾淨夾具取出，餘下密封保冷，在標示期限內儘快煮熟。'],
    禽肉:['包裝外再加防漏盒放在冰箱下層，留意生禽肉汁。','密封分裝冷凍，食用前在冰箱底層以托盤承接解凍液。','不放在流理台解凍，醃漬時也要冷藏。','不沖洗生禽肉，生熟分開，烹調後以食品溫度計避開骨頭確認最厚處至少 74°C。'],
    海鮮:['按標示保冷，生鮮以乾淨防漏盒放下層，與即食食物分隔。','購得時已冷凍的產品維持冷凍，生鮮若可凍存，先依品種妥善清理。','避免常溫保存，依包裝要求在冷藏室安全解凍。','生食用具與熟食用具分開，就近安排煮熟，不直接品嘗生鮮。'],
    香料:['乾料通常無須冷藏，若依標示低溫保存，開蓋前先避免結露。','通常不需冷凍，溫度反覆變化容易受潮。','放入有蓋容器，遠離日照、水槽及爐火。','每次使用乾燥器具取出，封緊蓋子或袋口。'],
    醬汁:['依標示冷藏，避免瓶口沾到生肉汁。','通常不建議，可能分層，玻璃瓶不直接冷凍。','未開封且可常溫保存者，放在陰涼乾燥處。','開封後依標示冷藏並記下日期，另用小碟盛裝，不回倒。'],
    高湯:['自製湯汁分裝淺盒後立即保冷，商用湯品依保存標示。','用可冷凍容器分份，預留液體膨脹空間，標上日期。','僅完整未開封且可常溫保存的商品能放在室溫。','用乾淨湯勺取出所需量，餘下立即密封冷藏，飲用前充分加熱。'],
    生薑:['表面乾爽，保鮮紙包裹後裝袋，留意是否積水。','可切成小片或磨泥分裝，供加熱料理。','完整老薑短暫置於陰涼通風處，嫩薑以冷藏為宜。','切面擦乾，放乾淨密封盒冷藏，儘早用完。'],
    乾穀:['乾品可密封低溫防蟲，泡發或煮熟後應盡快冷藏。','乾品通常不必冷凍，熟品視質地分裝保冷。','未泡發的乾貨放陰涼處，避免潮濕、蟲害及異味。','取用後封緊，乾料和已加水食材分開。'],
    蜂蜜:['純蜂蜜通常無須冷藏，冷藏可能加速結晶。','一般不需冷凍。','完整密封，放陰涼乾燥處，遠離熱源。','只用乾淨乾燥的匙取用，勿讓水滴流入瓶內。'],
    白芝麻:['以密封乾燥容器冷藏以減慢油脂氧化。','可小份密封冷凍，取出待回溫後再開封以減少水氣。','少量放在陰涼避光處，留意油耗味。','磨碎後更容易氧化，建議少量現磨，封好再冷藏。'],
    米醋:['依產品標示決定，調味或鮮製產品特別留意。','一般不需要冷凍，不直接凍玻璃瓶。','未開封且可常溫保存者避光、遠離熱源。','蓋緊瓶蓋，依標示保存，不把混合過的醋汁倒回原瓶。']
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
    soysauce:'常見醬油含大豆及小麥。不同配方原料有別，須核對過敏原標示。',
    beanpaste:'黃豆醬含大豆，有些配方含小麥、芝麻或其他原料。若需避開，先確認整份成分表。',
    sesame:'含芝麻，需留意散裝區與共用研磨器的花生和堅果殘留。',
    honey:'可能含微量花粉或蜂產品成分。未滿一歲的嬰兒不可食用。',
    broth:'可能含魚類、蝦蟹、貝類、大豆、小麥或其他過敏原。請確認實際湯底的全部食材。',
    glassnoodles:'請查核澱粉來源、豆類和混合配料，留意與小麥製品共用產線。',
    sticky:'糯米黏性來自澱粉。調味米製品或混裝穀物另須確認小麥等成分。',
    cornstarch:'含玉米，玉米過敏者須留意。需避開麩質時核對製程與共用產線。',
    ricevinegar:'調味醋可能另含小麥、大豆或其他穀類來源，須核對標示。'
  });
  function detailCare(d){
    const g=byItem[d.id];if(!g)return;
    const red=g==='生肉'||g==='禽肉',sea=g==='海鮮',greens=g==='生薑'||g==='葉菜';
    d.keep=[...(pantryCare[g]||storage[g])];
    d.c=red?'肉類':sea?'海鮮':greens?'蔬果':g==='乾穀'?'主食':g==='白芝麻'||d.id==='cornstarch'?'乾貨':'調味';
    d.z=red||sea||greens||g==='高湯'||g==='白芝麻'?'冷藏':d.c==='調味'?'調味':'乾貨';
    d.unit=({chicken:'隻',sticky:'g',rosemary:'把',welsh:'根',broth:'mL',soysauce:'mL',ricevinegar:'mL',fishhead:'顆',crab:'隻',carp:'尾',abalone:'顆',scallop:'顆',wings:'支'})[d.id]||'g';
    if(greens){
      if(g==='葉菜')d.keep[1]='清洗後擦乾，切段或摘葉分裝冷凍，供熟食用。';
      return
    }
    if(red)d.caution='如對此類肉品過敏請避開。絞肉可能混用其他肉類，醃味品也可能含大豆、小麥或奶。';
    if(sea)d.caution='含'+(d.a[0]==='魚'?'魚類':d.a[0])+'蛋白。水產攤位常與其他魚類、蝦蟹或貝類共用冰床、刀具及砧板。';
  }
  for(const d of rows){
    byId.set(d.id,d);
    for(let n of [d.n,d.en,d.ja,d.ko,...d.alias])if(n&&!byName.has(key(n)))byName.set(key(n),d);
    const k=how(d);
    d.a=tags[d.id]||[];
    d.c=({egg:'蛋豆乳',milk:'蛋豆乳',cheese:'蛋豆乳',bread:'主食',salmon:'海鮮',kombu:'乾貨',nori:'乾貨',daylily:'乾貨'})[d.id]||'蔬果';
    d.z=['乾貨','乾燥','bread','seagrape','後熟'].includes(k)?'乾貨':'冷藏';
    d.unit=({milk:'mL',egg:'顆',bread:'片',cheese:'片',salmon:'片',banana:'根',cucumber:'條',scallion:'把',carrot:'根',corn:'根'})[d.id]||(d.kind==='葉菜類'?'把':d.cat==='水果'&&d.kind!=='莓果類'||pick(d.id,'tomato pumpkin potato onion cabbage')?'顆':'g');
    d.keep=[...storage[k]];
    if(pick(d.id,'cucumber lettuce arugula'))d.keep[1]='不建議冷凍，退冰後容易失去清脆口感。';
    if(d.id==='tomato')d.keep[1]='去蒂切塊分裝，凍後適合燉煮或熬醬。';
    if(d.id==='garlic')d.keep[1]='去皮剁碎後按使用量直接分裝冷凍，供加熱使用。';
    if(pick(d.id,'mint chive scallion'))d.keep[1]='洗淨擦乾，切碎分裝冷凍，適合拌入熟食。';
    if(d.id==='chili')d.keep[1]='洗淨擦乾，整條或切段分裝冷凍。';
    if(pick(d.id,'cantaloupe watermelon melon coconut'))d.keep[2]='未剖開的完整果實可短暫放陰涼處，預切品保持冷藏。';
    d.caution=caution[d.id]||(d.cat==='藻類'?'海藻可能夾帶魚蝦、蟹或貝類，調味包也可能含有大豆和小麥。':pick(d.id,'apple peach cherry plum apricot carrot pear asianpear')?'部分花粉過敏者吃這類生鮮蔬果時，可能出現口腔過敏反應。':pick(d.id,'banana avocado papaya')?'部分乳膠過敏者也會對這種水果有反應。':'個別食物仍可能引起過敏。有已知過敏史請依個人醫囑確認。');
    detailCare(d);
    d.terms=key([d.n,d.no,d.id,d.en,d.ja,d.ko,...d.alias,d.cat,d.kind,d.aroma,...d.ways,d.origin,d.region,d.season,d.dish[0],d.partners,d.seasoning].join('•'));
  }
  const find=s=>byName.get(key(s));
  const get=id=>byId.get(id);
  const source=d=>({Foods:['Peng 等人 · Foods（2023）表 1','https://doi.org/'+d.siteSource?.doi],'未收錄':['查閱臺灣食藥署食品營養成分資料集','https://data.gov.tw/dataset/8543'],TFDA:['臺灣食藥署・食品營養成分資料集','https://data.gov.tw/dataset/8543'],MEXT:['日本文部科學省・日本食品標準成分表（八訂）增補 2023 年','https://www.mext.go.jp/a_menu/syokuhinseibun/mext_00001.html'],USDA:['USDA FoodData Central · SR Legacy','https://fdc.nal.usda.gov/food-details/'+d.nutri[1]+'/nutrients']})[d.nutri[0]];
  return {rows,find,get,key,names,source,cross,match:n=>{const d=find(n);return d?{k:d.id,c:d.c,a:d.a,z:d.z,food:d.id}:null},picture:(id,real=false)=>'img/market/'+id+(real?'.jpg':'.webp')};
})();
window.BluuPantry=Pantry;
