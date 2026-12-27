'use strict';
// Lookup snapshot only. The ingredient and product data have independent
// origins, lazy decoders, notices, exports and indexes.
const BluuINCI=window.BluuINCI=(()=>{
 const I=window.BluuInciData,P=window.BluuBeautyData;
 const editor={
 水相:'作為液體配方的基底或溶劑，幫助混合其他原料。',
 保濕:'這一類原料可吸引或留住水分，也可能同時用來溶解其他成分。',
 柔潤:'油脂、酯或矽質成分可調整產品的延展性和塗抹時的觸感。',
 乳化:'幫助油相和水相分散，避免乳液快速分層。',
 清潔:'界面活性劑協助水帶走油脂或髒污。使用感會隨配方、用量與沖洗方式變化。',
 質地:'調整稠度、分散性或凝膠結構。黏稠度無法用來推斷成分濃度。',
 防腐:'用於抑制配方中微生物的生長。期限、儲存與適用範圍仍以產品標示和當地規定為準。',
 調香:'使配方帶有香氣或遮蓋原料氣味。對特定香料有已知反應時，請對照原包裝與專業建議。',
 酸鹼:'可調整或穩定配方的酸鹼度。僅憑清單無法推算成品的 pH 值。',
 抗氧化:'協助減緩成分的氧化。這項原料用途不代表整瓶產品的作用或效果。',
 螯合:'可和金屬離子結合，減少它們對配方的影響。',
 調理:'可用於調整塗抹或清潔後的觸感。產品是否適合仍須結合完整配方與使用感受。',
 著色:'作為顏色或光澤來源，亦可能用於其他用途。請依產品標示確認使用部位。',
 光學:'可用於防曬或調整配方的光學性質。不能用單一成分或排列位置判斷標示防護能力。',
 口腔:'常見於口腔清潔配方，實際用途、適用年齡與用法請查閱包裝或詢問牙醫。',
 毛髮:'常見於護髮產品，調整髮絲表面觸感或幫助梳理。',
 成膜:'塗抹後可在表面形成薄膜，常見於造型、護理或彩妝配方。'
 };
 // Names and synonyms for ordinary label lookup, not safety grades.
 const words={
 水相:'AQUA|水|WATER|EAU|純水|精製水',
 保濕:`GLYCERIN|甘油|GLYCEROL|丙三醇
PROPYLENE GLYCOL|丙二醇
BUTYLENE GLYCOL|丁二醇
PENTYLENE GLYCOL|戊二醇
PROPANEDIOL|1,3-丙二醇
SODIUM HYALURONATE|玻尿酸鈉|透明質酸鈉
HYALURONIC ACID|玻尿酸|透明質酸
HYDROLYZED HYALURONIC ACID|水解玻尿酸|水解透明質酸
PANTHENOL|泛醇|維生素原 B5|維他命原 B5
SORBITOL|山梨糖醇|山梨醇
SODIUM PCA|吡咯烷酮羧酸鈉
UREA|尿素
TREHALOSE|海藻糖
BETAINE|甜菜鹼
XYLITOL|木糖醇
1,2-HEXANEDIOL|1,2-己二醇
CAPRYLYL GLYCOL|辛甘醇
GLUCOSE|葡萄糖
SODIUM LACTATE|乳酸鈉
INOSITOL|肌醇`,
 柔潤:`DIMETHICONE|聚二甲基矽氧烷|二甲矽油
DIMETHICONOL|聚二甲基矽氧烷醇
CYCLOPENTASILOXANE|環五聚二甲基矽氧烷
SQUALANE|角鯊烷
SQUALENE|角鯊烯
PETROLATUM|礦脂|凡士林
PARAFFINUM LIQUIDUM|液態石蠟|礦物油|MINERAL OIL
LANOLIN|羊毛脂
CAPRYLIC/CAPRIC TRIGLYCERIDE|辛酸／癸酸甘油三酯
C12-15 ALKYL BENZOATE|C12-15 醇苯甲酸酯
ISOPROPYL MYRISTATE|肉豆蔻酸異丙酯
ISOPROPYL PALMITATE|棕櫚酸異丙酯
OCTYLDODECANOL|辛基十二醇
ETHYLHEXYL PALMITATE|棕櫚酸乙基己酯
BUTYROSPERMUM PARKII BUTTER|乳木果油|乳油木果脂|SHEA BUTTER
SIMMONDSIA CHINENSIS SEED OIL|荷荷芭籽油|荷荷巴油|JOJOBA OIL
COCOS NUCIFERA OIL|椰子油|COCONUT OIL
HELIANTHUS ANNUUS SEED OIL|向日葵籽油|葵花籽油
OLEA EUROPAEA FRUIT OIL|橄欖果油|橄欖油
PRUNUS AMYGDALUS DULCIS OIL|甜杏仁油
PERSEA GRATISSIMA OIL|酪梨油|牛油果油
RICINUS COMMUNIS SEED OIL|蓖麻籽油
ARGANIA SPINOSA KERNEL OIL|摩洛哥堅果油|阿甘油
CERA ALBA|蜂蠟|BEESWAX`,
 乳化:`GLYCERYL STEARATE|硬脂酸甘油酯
GLYCERYL OLEATE|油酸甘油酯
PEG-100 STEARATE|PEG-100 硬脂酸酯
POLYSORBATE 20|聚山梨醇酯 20
POLYSORBATE 60|聚山梨醇酯 60
POLYSORBATE 80|聚山梨醇酯 80
CETEARYL GLUCOSIDE|鯨蠟硬脂基葡糖苷
LECITHIN|卵磷脂
HYDROGENATED LECITHIN|氫化卵磷脂
SORBITAN STEARATE|硬脂酸山梨坦
SORBITAN OLIVATE|山梨坦橄欖油酸酯`,
 清潔:`COCAMIDOPROPYL BETAINE|椰油醯胺丙基甜菜鹼
SODIUM LAURETH SULFATE|月桂醇聚醚硫酸酯鈉|SLES
SODIUM LAURYL SULFATE|月桂基硫酸鈉|十二烷基硫酸鈉|SLS
SODIUM COCOYL ISETHIONATE|椰油醯羥乙磺酸鈉
SODIUM COCOYL GLUTAMATE|椰油醯穀氨酸鈉
DECYL GLUCOSIDE|癸基葡糖苷
COCO-GLUCOSIDE|椰油基葡糖苷
LAURYL GLUCOSIDE|月桂基葡糖苷
SODIUM PALMATE|棕櫚油脂肪酸鈉
SODIUM COCOATE|椰油酸鈉
SODIUM LAUROYL SARCOSINATE|月桂醯肌氨酸鈉`,
 質地:`XANTHAN GUM|黃原膠|三仙膠
CARBOMER|卡波姆|卡波莫
SODIUM CHLORIDE|氯化鈉
CELLULOSE GUM|纖維素膠
HYDROXYETHYLCELLULOSE|羥乙基纖維素
CETEARYL ALCOHOL|鯨蠟硬脂醇
CETYL ALCOHOL|鯨蠟醇
STEARYL ALCOHOL|硬脂醇
STEARIC ACID|硬脂酸
PALMITIC ACID|棕櫚酸
SILICA|二氧化矽
GLYCOL DISTEARATE|乙二醇二硬脂酸酯
BENTONITE|膨潤土
KAOLIN|高嶺土`,
 防腐:`SODIUM BENZOATE|苯甲酸鈉
BENZOIC ACID|苯甲酸
PHENOXYETHANOL|苯氧乙醇
POTASSIUM SORBATE|山梨酸鉀
SORBIC ACID|山梨酸
METHYLPARABEN|羥苯甲酯
PROPYLPARABEN|羥苯丙酯
SODIUM DEHYDROACETATE|脫氫乙酸鈉
CHLORPHENESIN|氯苯甘醚
METHYLISOTHIAZOLINONE|甲基異噻唑啉酮
METHYLCHLOROISOTHIAZOLINONE|甲基氯異噻唑啉酮`,
 調香:`PARFUM|香精|FRAGRANCE
AROMA|香味劑
LIMONENE|檸檬烯
LINALOOL|芳樟醇
GERANIOL|香葉醇
CITRONELLOL|香茅醇
HEXYL CINNAMAL|己基肉桂醛
BENZYL SALICYLATE|水楊酸苄酯
BENZYL ALCOHOL|苯甲醇|苄醇
CITRAL|檸檬醛
COUMARIN|香豆素
EUGENOL|丁香酚
ALPHA-ISOMETHYL IONONE|α-異甲基紫羅蘭酮
MENTHOL|薄荷醇`,
 酸鹼:`CITRIC ACID|檸檬酸
SODIUM CITRATE|檸檬酸鈉
LACTIC ACID|乳酸
SODIUM HYDROXIDE|氫氧化鈉
POTASSIUM HYDROXIDE|氫氧化鉀
TRIETHANOLAMINE|三乙醇胺
ARGININE|精胺酸`,
 抗氧化:`TOCOPHEROL|生育酚|維生素 E
TOCOPHERYL ACETATE|醋酸生育酚
ASCORBIC ACID|抗壞血酸|維生素 C
ASCORBYL PALMITATE|棕櫚酸抗壞血酸酯
ASCORBYL GLUCOSIDE|抗壞血酸葡糖苷
SODIUM ASCORBYL PHOSPHATE|抗壞血酸磷酸鈉
BHT|二丁基羥基甲苯`,
 螯合:`DISODIUM EDTA|乙二胺四乙酸二鈉
TETRASODIUM EDTA|乙二胺四乙酸四鈉
SODIUM PHYTATE|植酸鈉`,
 調理:`NIACINAMIDE|菸鹼醯胺|煙醯胺|維生素 B3
ALLANTOIN|尿囊素
CERAMIDE NP|神經醯胺 NP|神經酰胺 NP
CERAMIDE AP|神經醯胺 AP
CERAMIDE EOP|神經醯胺 EOP
CHOLESTEROL|膽固醇
PHYTOSPHINGOSINE|植物鞘氨醇
CENTELLA ASIATICA EXTRACT|積雪草萃取
ALOE BARBADENSIS LEAF JUICE|蘆薈葉汁
CAMELLIA SINENSIS LEAF EXTRACT|茶葉萃取
AVENA SATIVA KERNEL EXTRACT|燕麥仁萃取
MADECASSOSIDE|羥基積雪草苷
CAFFEINE|咖啡因
ETHYLHEXYLGLYCERIN|乙基己基甘油
HYDROLYZED COLLAGEN|水解膠原蛋白
SODIUM ASCORBATE|抗壞血酸鈉
SALICYLIC ACID|水楊酸`,
 著色:`MICA|雲母
CI 19140|黃色 4 號
CI 42090|藍色 1 號
CI 77491|紅色氧化鐵
CI 77492|黃色氧化鐵
CI 77499|黑色氧化鐵
CI 77891|二氧化鈦色料`,
 光學:`TITANIUM DIOXIDE|二氧化鈦
ZINC OXIDE|氧化鋅
BUTYL METHOXYDIBENZOYLMETHANE|阿伏苯宗
OCTOCRYLENE|奧克立林
ETHYLHEXYL METHOXYCINNAMATE|甲氧基肉桂酸乙基己酯`,
 毛髮:`POLYQUATERNIUM-10|聚季銨鹽 10
POLYQUATERNIUM-7|聚季銨鹽 7
CETRIMONIUM CHLORIDE|氯化十六烷基三甲基銨
BEHENTRIMONIUM CHLORIDE|山嵛基三甲基氯化銨`,
 口腔:`SODIUM FLUORIDE|氟化鈉
HYDRATED SILICA|水合二氧化矽
SODIUM SACCHARIN|糖精鈉
SODIUM MONOFLUOROPHOSPHATE|單氟磷酸鈉`,
 成膜:`PVP|聚乙烯吡咯烷酮
ACRYLATES COPOLYMER|丙烯酸酯類共聚物
TRIMETHYLSILOXYSILICATE|三甲基矽烷氧基矽酸酯`
 };


 function inflate(src){
   if(typeof fflate==='undefined')throw Error('查詢資料載入中，請稍後再試。');
   const bytes=atob(src.packed),buf=new Uint8Array(bytes.length);
   for(let i=0;i<bytes.length;i++)buf[i]=bytes.charCodeAt(i);
   return JSON.parse(new TextDecoder().decode(fflate.inflateSync(buf)))
 }
 const eu='https://eur-lex.europa.eu/eli/dec_impl/2025/1175/oj/eng';
 const cosing='https://single-market-economy.ec.europa.eu/sectors/cosmetics/cosmetic-ingredient-database_en';
 const obf='https://world.openbeautyfacts.org',licence='https://opendatacommons.org/licenses/odbl/1-0/';
 const terms=Object.entries(words).flatMap(([use,list])=>list.split('\n').map(line=>{
    const [name,zh,...alias]=line.split('|');return {name,zh,use,alias}
 }));
 const norm=v=>String(v??'').normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g,'').replace(/[\s\u00ad\u200b\u2060]+/g,' ').trim().replace(/[‐‑–—]/g,'-');
 const key=v=>norm(v).replace(/\s/g,'');
 let inci,products;
 const byName=new Map(),byCode=new Map(),byExact=new Map();
 function index(){
    if(inci)return inci;
    const info=new Map(terms.map(t=>[t.name,t]));
    inci=inflate(I).map((name,i)=>{
      const entry=info.get(name),x={i,name,...entry};
      const prior=byExact.get(name);
      if(prior){prior.ids??=[prior.i+1];prior.ids.push(i+1);x.ids=prior.ids;x.canonical=prior.i}
      else byExact.set(name,x);
      const matches=[name,entry?.zh,...entry?.alias||[]].filter(Boolean);
      for(const w of matches){const k=key(w);if(!byName.has(k))byName.set(k,x)}
      x.hay=norm([i+1,...matches,x.use||''].join(' '));x.short=key(x.hay);
      return x
    });
    return inci
 }
 const read=i=>index()[+i];
 const specials=new Map([['WATER/AQUA/EAU','AQUA'],['AQUA/WATER','AQUA'],['WATER/AQUA','AQUA'],['WATER (EAU)','AQUA'],['AQUA (WATER/EAU)','AQUA'],['EAU (WATER)','AQUA'],['AQUA (WATER)','AQUA'],['AQUA/WATER/EAU','AQUA'],['WATER (AQUA)','AQUA'],['PARFUM (FRAGRANCE)','PARFUM'],['FRAGRANCE (PARFUM)','PARFUM']].map(([a,b])=>[key(a),b]));
 function resolve(name){
    index();const k=key(name);
    return byName.get(k)||byName.get(key(specials.get(k)))
 }
 function lookup(q='',use=''){
   const query=norm(q),a=query.split(/\s+/).filter(Boolean),all=index();
   const exact=resolve(query);
   const rows=all.filter(x=>(!use||x.use===use)&&a.every(k=>x.hay.includes(k)||x.short.includes(k)));
   const ranked=[],explained=[],rest=[],known=new Set();
   for(const hit of rows){
     const x=all[hit.canonical??hit.i];
     if(known.has(x.name))continue;
     known.add(x.name);
     if(x===exact||query&&(x.ids||[x.i+1]).some(n=>String(n)===query))ranked.push(x);
     else if(x.zh)explained.push(x);
     else rest.push(x)
   }
   return [...ranked,...explained,...rest]
 }
 function parse(label){
   // Do not split locants such as 1,2-HEXANEDIOL. Keep brackets and
   // hyphenated raw strings and mark everything unmatched for review.
   const value=String(label||'').slice(0,10000).normalize('NFKC').replace(/^\s*(?:全?成分(?:表)?|ingredients?|inci|成份)\s*[:：]\s*/i,'');
   let depth=0,word='',out=[];
   const add=()=>{
     const name=word.trim().replace(/^[·•*]+\s*/,'').trim();
     if(name)out.push({raw:name,t:resolve(name)});
     word=''
   };
   for(let i=0;i<value.length;i++){
     const c=value[i];
     if('(['.includes(c))depth++;
     else if(')]'.includes(c))depth=Math.max(0,depth-1);
     const locant=c===','&&/\d/.test(value[i-1])&&/\d/.test(value[i+1]);
     if(!locant&&!depth&&',;、\n•'.includes(c))add();else word+=c
   }
   add();return out.slice(0,420)
 }
 const normalizeCode=v=>String(v||'').normalize('NFKC').replace(/[\s-]+/g,'');
 function catalog(){
    if(products)return products;
    products=inflate(P).map(([barcode,n,brand,spec,kind,inci,modified],i)=>{
      const row={i,barcode,n,brand,spec,kind,inci,modified,hay:norm([barcode,n,brand,spec,kind].join(' '))};
      byCode.set(barcode,row);return row
    });return products
 }
 const find=code=>{catalog();const k=normalizeCode(code);return byCode.get(k)||(k.length===12&&byCode.get('0'+k))||(k.length===13&&k[0]==='0'&&byCode.get(k.slice(1)))||null};
 function search(q='',kind='',has=false,ingredient=''){
    const tokens=norm(q).split(/\s+/).filter(Boolean),ie=ingredient&&(resolve(ingredient)?.name||ingredient);
    return catalog().filter(p=>(!kind||kind===p.kind)&&(!has||!!p.inci)&&tokens.every(k=>p.hay.includes(k))&&(!ie||p.inci&&norm(p.inci).includes(norm(ie))))
 }
 const scoreProducts=(s,requireBrand=false)=>{
    const lines=String(s||'').slice(0,1300).split(/[\r\n,，；;|。]/g).map(norm).filter(Boolean);
    const words=new Set(lines.flatMap(x=>x.split(/[^\p{L}\d]+/u)).filter(s=>s.length>=3&&!/^\d+$/.test(s)));
    const likely=[];
    if(!words.size&&!lines.length)return [];
    const str=lines.join(' ');
    for(const p of catalog()){
       const code=str.includes(p.barcode),brand=norm(p.brand).split(',').some(k=>k.length>=2&&str.includes(k));
       if(requireBrand&&!code&&!brand)continue;
       const name=norm(p.n),exact=name.length>4&&str.includes(name);
       const tokens=name.split(/[^\p{L}\d]+/u).filter(s=>s.length>=3);
       const points=tokens.filter(k=>words.has(k)).length;
       if(code||exact||points>=(brand?1:2)){
          const score=Number(code)*100+Number(exact)*14+Number(brand)*9+points+points/Math.max(1,tokens.length);
          likely.push({p,score})
       }
    }
    return likely.sort((a,b)=>b.score-a.score).slice(0,20).map(v=>v.p)
 };
 const exportData=product=>{
   const source=product?P:I;
   const data={source:source.source,date:source.date,licence:product?licence:'https://eur-lex.europa.eu/content/legal-notice/legal-notice.html?locale=en',
    attribution:product?'Open Beauty Facts contributors. ODbL 1.0, Contents DbCL. Filtered and indexed by BLUU.':'© European Union, 2025. OJ L 2025/1175, Annex, in number order. Whitespace normalized.',
    fields:product?['code','name','brand','quantity','suggested_category','ingredients_text','modified']:['common_name'],
    rows:inflate(source)};
   saveLocal(product?'OpenBeautyFacts-BLUU.json':'EU-2025-1175-names.json',JSON.stringify(data),'application/json')
 };
 return {I,P,norm,key,editor,terms,eu,cosing,obf,licence,inflate,index,catalog,read,resolve,lookup,parse,find,search,scoreProducts,exportData}
})();
