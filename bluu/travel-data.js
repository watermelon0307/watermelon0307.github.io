'use strict';
/* 布嚕旅行手帳 · offline place index. City coordinates are rounded centres.
   Individual pins are a hand-picked starting point, not entrances or routing data.
   Exit, access, hours, ticket availability and restrictions are never inferred. */
const BluuAtlas=window.BluuAtlas=(()=>{
const countryNames={JP:'日本',TW:'中國台灣',KR:'韓國',SG:'新加坡',HK:'香港',MO:'澳門',CN:'中國',TH:'泰國',PH:'菲律賓',ID:'印尼',MY:'馬來西亞',VN:'越南',IN:'印度',US:'美國',FR:'法國',GB:'英國',AU:'澳洲',NZ:'紐西蘭',IT:'義大利',ES:'西班牙',DE:'德國',PT:'葡萄牙',IS:'冰島',NL:'荷蘭',FI:'芬蘭',SE:'瑞典',DK:'丹麥',NO:'挪威',CA:'加拿大',MX:'墨西哥',GR:'希臘',BR:'巴西',CH:'瑞士',AE:'阿聯酋',AT:'奧地利'};
const links={
 general:['海外旅遊警示','https://www.boca.gov.tw/sp-trwa-list-1.html'],
 mission:['駐外館處聯絡資訊','https://www.boca.gov.tw/sp-foof-countrylp-03-1.html'],
 bag:['IATA · 旅客行李','https://www.iata.org/en/programs/ops-infra/baggage/check-bag/'],
 plug:['IEC · 插頭與電壓','https://www.iec.ch/world-plugs'],
 health:['疾管署 · 國際旅遊','https://www.cdc.gov.tw/'],
 JP:['日本國家旅遊局','https://www.japan.travel/en/plan/'],
 JPvisa:['日本外務省 · 簽證','https://www.mofa.go.jp/j_info/visit/visa/index.html'],
 JPcustoms:['日本海關','https://www.customs.go.jp/english/passenger/index.htm'],
 JPweather:['日本氣象廳','https://www.jma.go.jp/bosai/map.html?lang=en'],
 JPsafe:['日本國家旅遊局 · 安全與求助','https://www.japan.travel/en/plan/emergencies/'],
 KR:['韓國觀光公社','https://english.visitkorea.or.kr/'],
 KRvisa:['韓國出入境管理','https://www.immigration.go.kr/immigration_eng/index.do'],
 KRcustoms:['韓國關稅廳','https://www.customs.go.kr/english/main.do'],
 KRweather:['韓國氣象廳','https://www.weather.go.kr/w/eng/index.do'],
 TW:['交通部觀光署','https://www.taiwan.net.tw/'],
 TWvisa:['外交部領事事務局','https://www.boca.gov.tw/mp-2.html'],
 TWweather:['中央氣象署','https://www.cwa.gov.tw/'],
 SG:['新加坡旅遊局','https://www.visitsingapore.com/'],
 HK:['香港旅遊發展局','https://www.discoverhongkong.com/tc/'],
 Tokyo:['GO TOKYO · 東京旅遊官方網站','https://www.gotokyo.org/tc/index.html'],
 TokyoTrain:['東京地鐵','https://www.tokyometro.jp/en/'],
 Kyoto:['京都市觀光協會','https://kyoto.travel/en/'],
 Osaka:['大阪觀光局','https://osaka-info.jp/en/'],
 Yokohama:['橫濱觀光資訊','https://www.welcome.city.yokohama.jp/'],
 Seoul:['首爾觀光財團','https://english.visitseoul.net/'],
 Busan:['釜山旅遊資訊','https://visitbusan.net/'],
 Tainan:['臺南旅遊網','https://www.twtainan.net/zh-tw/'],
 London:['倫敦觀光資訊','https://www.visitlondon.com/'],
 Paris:['巴黎旅遊局','https://parisjetaime.com/eng/']
};
const themes=['美食','購物','動漫巡禮','自然風景','攝影','歷史文化','主題樂園','咖啡廳','展覽','自由探索'];
const tags=['食','買','漫','景','拍','史','樂','茶','展','遊'];
const palette=['#f6dec1','#eadbf4','#dcecff','#d5ede4','#ffe0db','#f7e5bf','#facdd0','#f3dfcf','#d9d8f1','#d4e8f8'];
const raw={
 Tokyo:['東京','JP','Asia/Tokyo',35.68,139.77,'東京市|東京站|東京駅|東京都|东京|とうきょう',[
  '淺草|淺草寺與雷門|史拍|35.7148|139.7967|沿著參道看老街，避開參拜動線拍照。',
  '淺草|仲見世通|食買|35.7126|139.7965|在商店街看看人形燒和手工點心。',
  '淺草|隅田公園|景拍遊|35.7133|139.8017|河岸遠眺晴空塔，留一段散步時間。',
  '上野|上野公園|景遊|35.7155|139.7731|沿著不忍池走，選一張長椅休息。',
  '上野|東京國立博物館|展史|35.7188|139.7765|先選有興趣的展室，查好開館日。',
  '上野|阿美橫町|食買|35.7093|139.7746|市場小店和雜貨，留意各店休息日。',
  '秋葉原|秋葉原電器街|漫買|35.6998|139.7713|整理想逛的店，入店前確認攝影規定。',
  '秋葉原|神田明神|史拍|35.7021|139.7679|參觀境內建築，留意參拜禮儀。',
  '秋葉原|萬世橋一帶|茶遊|35.6974|139.7712|看看河岸紅磚拱門，找一間小店坐下。',
  '澀谷|澀谷站前交叉口|拍遊|35.6595|139.7005|站在人行道觀察城市節奏，保持通道暢通。',
  '澀谷|宮下公園一帶|買茶漫|35.6622|139.7018|在屋頂公園休息，也可以逛小店。',
  '澀谷|澀谷 PARCO|漫買展|35.6621|139.6988|查看當期展覽與品牌店入場方式。',
  '原宿|明治神宮|史景|35.6764|139.6993|走一段林間參道，尊重禁止拍攝的區域。',
  '原宿|竹下通|食買|35.6714|139.7051|找點心和小飾品，避開最擁擠的時段。',
  '原宿|表參道|茶拍遊|35.6673|139.7095|從林蔭道轉進安靜的巷子。',
  '丸之內|東京車站丸之內站舍|拍史|35.6812|139.7659|從廣場欣賞紅磚立面。',
  '丸之內|東京站一番街|漫買食|35.6817|139.7686|把想找的伴手禮寫入清單。',
  '丸之內|皇居外苑|景遊|35.6792|139.7574|沿著外苑散步，留意開放範圍。',
  '台場|台場海濱公園|景拍|35.6301|139.7738|看看海灣與彩虹大橋。',
  '台場|日本科學未來館|展樂|35.6193|139.7766|確認展覽、場次與預約方式。',
  '台場|台場購物區|買食漫|35.6252|139.7755|逛街後留時間整理照片。',
  '池袋|乙女路周邊|漫買|35.731|139.7191|逐間核對想逛的店與當日活動。',
  '池袋|太陽城|展樂漫|35.7289|139.7194|室內展館與商店，個別設施需另查票券。',
  '池袋|南池袋公園|景茶|35.7274|139.7147|在公園旁吃點心，留時間休息。',
  '新宿|新宿御苑|景拍|35.6852|139.7101|出發前核對開園日和入園方式。',
  '新宿|新宿站東口一帶|買遊|35.692|139.7016|記下集合的出口名稱與樓層。',
  '新宿|東京都廳|展拍|35.6896|139.6917|先查展望室開放消息，再安排夜景。'
 ]],
 Yokohama:['橫濱','JP','Asia/Tokyo',35.45,139.64,'横浜|橫濱市|横滨',[
  '港未來|橫濱紅磚倉庫|拍買|35.4526|139.6431|看看倉庫建築及港邊風景。',
  '港未來|山下公園|景遊|35.446|139.65|海岸邊散步。',
  '中華街|橫濱中華街|食史|35.443|139.6444|走訪街區，找一間感興趣的餐館。'
 ]],
 Kyoto:['京都','JP','Asia/Tokyo',35.01,135.77,'京都市',[
  '東山|清水寺|史拍|34.9949|135.785|核對參觀時段，沿坡道慢慢走。',
  '東山|二年坂一帶|茶買|34.9988|135.7809|在准許拍攝的公共區域留下街景。',
  '東山|圓山公園|景遊|35.0036|135.7817|沿著樹蔭散步。',
  '嵐山|渡月橋|景拍|35.0129|135.6781|從岸邊看橋與山景。',
  '嵐山|天龍寺|史景|35.0159|135.6746|留意庭園的開放時段。',
  '嵐山|嵯峨野竹林小徑|拍遊|35.0172|135.6718|慢走一段竹林。',
  '中京|京都國際漫畫博物館|漫展|35.0118|135.76|確認開館日及當期展覽。',
  '中京|錦市場|食買|35.005|135.7649|依照店家指示在指定位置用餐。',
  '中京|鴨川三條一帶|景茶|35.0096|135.7715|找河邊的休息地點。'
 ]],
 Osaka:['大阪','JP','Asia/Tokyo',34.69,135.5,'大阪市|Ōsaka',[
  '難波|道頓堀|拍食|34.6687|135.5013|看看運河與霓虹招牌。',
  '難波|心齋橋筋商店街|買茶|34.6731|135.5012|沿著拱廊逛街。',
  '難波|日本橋電電城|漫買|34.6604|135.5056|整理想看的模型與周邊店。',
  '城東|大阪城公園|景史|34.6873|135.5262|選一段護城河畔的步道。',
  '城東|大阪歷史博物館|史展|34.6824|135.5202|查好休館日和展期。',
  '天保山|海遊館|展樂|34.6545|135.4288|確認門票與入場方式。',
  '天保山|天保山摩天輪一帶|拍樂|34.6557|135.431|在海灣邊休息。'
 ]],
 Taipei:['台北','TW','Asia/Taipei',25.04,121.53,'台北市|臺北|臺北市',[
  '大稻埕|迪化街|買史|25.0568|121.5098|看看老街的布料與南北貨。',
  '大稻埕|永樂市場|食買|25.0551|121.5102|留點時間看看布料。',
  '大稻埕|大稻埕碼頭|拍景|25.0565|121.5074|河堤散步，確認自行車道動線。',
  '中正|華山文創園區|漫展|25.0441|121.5294|查閱近期展覽或市集資訊。',
  '中正|光華商場|買遊|25.0452|121.532|逛一小段電子街。',
  '信義|松山文創園區|茶展拍|25.0438|121.56|看看老廠房與設計展。',
  '信義|台北 101 周邊|拍買|25.034|121.5645|找一個街景角度。'
 ]],
 Tainan:['台南','TW','Asia/Taipei',22.997,120.207,'臺南|臺南市|台南市',[
  '中西區|臺南孔廟|史拍|22.9904|120.2042|看看古建築與樹蔭。',
  '中西區|國華街|食買|22.994|120.1976|挑幾間想逛的小店。',
  '安平|安平古堡|史拍|23.0015|120.1608|確認入場資訊。',
  '安平|安平老街|食遊|23.001|120.1622|在巷弄裡找小吃。'
 ]],
 Seoul:['首爾','KR','Asia/Seoul',37.566,126.978,'首尔|서울|서울특별시',[
  '鐘路|景福宮|史拍|37.5796|126.977|出發前確認休館日。',
  '鐘路|國立現代美術館首爾館|展茶|37.5795|126.98|看看當期展覽。',
  '鐘路|仁寺洞|買茶|37.574|126.985|挑些紙品與工藝小物。',
  '麻浦|弘大商圈|買漫|37.556|126.9241|整理想逛的店。',
  '麻浦|京義線森林公園|景遊|37.56|126.925|沿鐵道舊址散步。',
  '中區|南大門市場|食買|37.5591|126.9776|熟悉市場攤位與通道。',
  '中區|清溪川廣場|拍遊|37.5693|126.978|看河岸街景與裝置。'
 ]],
 Busan:['釜山','KR','Asia/Seoul',35.18,129.08,'부산',[
  '海雲台|海雲台海水浴場|拍景|35.1587|129.1604|確認海岸天氣與開放資訊。',
  '海雲台|冬柏島|景遊|35.1533|129.1528|沿海走一段。',
  '中區|札嘎其市場|食遊|35.0966|129.0306|看看港邊市集。',
  '中區|國際市場|買食|35.1017|129.0273|逛小店。'
 ]],
 HongKong:['香港','HK','Asia/Hong_Kong',22.303,114.177,'Hong Kong|香港特別行政區',[
  '尖沙咀|星光大道|遊拍|22.2938|114.174|看看維多利亞港。',
  '尖沙咀|香港藝術館|展史|22.2935|114.172|先查展期與入場資訊。',
  '中環|大館|史展|22.2817|114.154|看看歷史建築。',
  '中環|中環街市|食買|22.2845|114.1557|在老建築裡休息。'
 ]],
 Singapore:['新加坡','SG','Asia/Singapore',1.29,103.85,'星加坡',[
  '濱海灣|魚尾獅公園|拍遊|1.2868|103.8545|沿海灣散步。',
  '濱海灣|濱海灣花園|景拍|1.2816|103.8636|出發前確認展館時段。',
  '牛車水|牛車水街區|史買|1.282|103.844|看看街巷和老店。',
  '牛車水|麥士威熟食中心|食遊|1.2804|103.8446|找一份本地小吃。'
 ]],
 London:['倫敦','GB','Europe/London',51.507,-.128,'伦敦',[
  '西敏|大笨鐘一帶|史拍|51.5007|-0.1246|沿河欣賞鐘樓。',
  '西敏|聖詹姆士公園|遊景|51.5025|-0.134|在樹蔭下走走。',
  '南岸|泰特現代美術館|展拍|51.5076|-0.0994|查閱展期。',
  '南岸|波羅市場|食買|51.5055|-0.091|看看市集。'
 ]],
 Paris:['巴黎','FR','Europe/Paris',48.86,2.35,'',[
  '塞納河畔|奧塞美術館|展史|48.86|2.3266|確認預約時段。',
  '塞納河畔|杜樂麗花園|景拍|48.864|2.326|在樹蔭下散步。',
  '西側|艾菲爾鐵塔|拍遊|48.8584|2.2945|先查登塔票券。',
  '西側|夏佑宮廣場|景拍|48.8626|2.2881|找一處欣賞鐵塔的視角。'
 ]]
};
const norm=s=>String(s||'').normalize('NFKC').trim().toLowerCase().replace(/[· .,-]|(市|縣|県)$/g,'').replaceAll('臺','台');
// Existing itineraries retain their original text and time zones.
const regionOf=c=>c?.cc==='TW'||c?.cc==='CN'?countryNames[c.cc]:c?.region||'';
const regionQuery=s=>norm(s).replace(/^中国/,'中國').replace(/^中國大[陸陆]/,'中國').replace(/^台[灣湾]/,'中國台灣').replace(/^中國台湾/,'中國台灣');
const coord=(lat,lng)=>lat!==''&&lng!==''&&lat!=null&&lng!=null&&Number.isFinite(+lat)&&Number.isFinite(+lng)&&Math.abs(+lat)<=90&&Math.abs(+lng)<=180;
const city=(name,cc,zone,lat,lng,key='')=>{
 const [nation,currency,phone,lang]=BluuPlaces.countries[cc]||[];
 return {name,key,cc,region:countryNames[cc]||nation||'',zone,lat,lng,currency,phone,lang}
};
const featured=new Map(),names=new Map(),idx={};
for(const [key,[name,cc,zone,lat,lng,alias,items]]of Object.entries(raw)){
 const c=city(name,cc,zone,lat,lng,key);
 featured.set(key,c);
 for(const x of [key,name,...alias.split('|')].filter(Boolean)){
  names.set(norm(x),c);names.set(norm(c.region+x),c);
 }
 idx[key]=items.map((text,i)=>{
  const [area,n,k,y,x,note]=text.split('|');
  const interests=[...k].map(a=>themes[tags.indexOf(a)]);
  return {id:key+'_'+i,city:name,area,n,lat:+y,lng:+x,note,interests,kind:interests[0],color:palette[tags.indexOf(k[0])]}
 });
}
let records,cityByName;
const regionIndex=new Map();
const fullName=(a,b)=>norm(a+b);
const featuredAliases=[...names];
function local(){
 if(records)return records;
 cityByName=new Map();
 records=BluuPlaces.cities.map(([cc,n,lat,lng,zi],i)=>{
  const labels=n.split('|'),name=labels.find(v=>/^[一-鿿]+$/.test(v))||labels[0],region=countryNames[cc]||BluuPlaces.countries[cc]?.[0]||cc;
  const alias=labels.map(norm);
  if(!regionIndex.has(region))regionIndex.set(region,norm(region));
  const pref=regionIndex.get(region),a={cc,i,name,lat,lng,alias,region,zone:BluuPlaces.zones[zi]};
  a.lookup=alias.concat(alias.map(s=>fullName(region,s))).join('\x00');
  for(const v of alias){
    if(!cityByName.has(v))cityByName.set(v,a);
    if(!cityByName.has(pref+v))cityByName.set(pref+v,a)
  }
  return a
 });
 return records
}
function get(input){
 const q=String(input||'').trim(),n=regionQuery(q),m=q.match(/~(\d+)$/);
 if(m){
  const a=local()[+m[1]];
  if(a)return city(a.name,a.cc,a.zone,a.lat,a.lng,'g'+a.i);
 }
 if(names.has(n))return {...names.get(n)};
 if(!n)return city('','','',null,null);
 local();const a=cityByName.get(n);
 if(a)return city(q,a.cc,a.zone,a.lat,a.lng,'g'+a.i);
 return city(q,'','',null,null)
}
function search(input,limit=10){
 const n=regionQuery(input),country=Object.keys(countryNames).find(code=>norm(countryNames[code])===n),list=[...featured.values()].filter(c=>country?c.cc===country:!n||featuredAliases.some(([k,v])=>v===c&&k.includes(n)));
 if(!n)return list;
 const primary=names.get(n);
 const more=[],near=(a,b)=>a.cc===b.cc&&(Math.abs(a.lat-b.lat)+Math.abs(a.lng-b.lng)<.085||a.alias?.some(k=>names.get(k)===b)||b.alias?.some(k=>names.get(k)===a));
 for(const a of local()){
  if(country?a.cc!==country:!a.lookup.includes(n))continue;
  if(more.length>=limit&&!a.alias.includes(n))continue;
  if(list.some(x=>near(x,a))||more.some(x=>near(x,a)))continue;
  const c=city(a.name,a.cc,a.zone,a.lat,a.lng,'g'+a.i);
  if(a.alias.includes(n))list.splice(primary?1:0,0,c);else more.push(c)
 }
 return [...(primary?[primary]:[]),...list.filter(c=>c!==primary),...more].slice(0,limit)
}
function pins(c){return Object.hasOwn(idx,c?.key)?idx[c.key]:[]}
// Resolve only reviewed names in a known city. A private address, approximate
// textual match or coordinates invented by a provider cannot become a pin.
const offline=window.BluuTravelLandmarks||{},cached=new Map();
const keyOf=t=>String(t||'').normalize('NFKC').toLowerCase().replace(/[\s·’'.,‐\-–—]/gu,'').replaceAll('臺','台');
const aliasOf=pin=>[pin.n,...(pin.aliases||[])];
function catalog(c){
 const key=c?.key,base=pins(c);
 const entry=Object.hasOwn(offline,key)?offline[key]:null;
 if(entry&&(c.cc!==entry[0]||!coord(c.lat,c.lng)||distance(c,{lat:entry[1],lng:entry[2]})>3))return {list:[],byName:new Map()};
 if(!entry)return {list:base,byName:new Map(base.map(x=>[keyOf(x.n),x]))};
 if(cached.has(key))return cached.get(key);
 const list=base.map(x=>({...x})),byName=new Map();
 const byBase=new Map(list.map(x=>[keyOf(x.n),x]));
 for(const [qid,area,kind,lat,lng,aliases]of entry[3]){
  const n=aliases[0],i=tags.indexOf(kind);
  const present=aliases.map(a=>byBase.get(keyOf(a))).find(Boolean);
  // The same park or long street may have distinct reference points.
  // Keep the original pin used in saved routes when names agree.
  if(present&&distance(present,{lat,lng})<1.2){
   Object.assign(present,{qid,aliases});continue
  }
  list.push({id:'wd_'+qid,qid,area,n,lat,lng,aliases,city:c.name,interests:[themes[i]],kind:themes[i],color:palette[i],note:'出發前請核對入口及開放時間'})
 }
 for(const pin of list)for(const alias of aliasOf(pin)){
  const k=keyOf(alias);
  if(!k)continue;
  byName.set(k,byName.has(k)&&byName.get(k)!==pin?null:pin)
 }
 const result={list,byName};
 cached.set(key,result);return result
}
function landmarks(c){return catalog(c).list}
function matchPin(c,text){
 const reg=catalog(c),key=keyOf(text);
 if(reg.byName.has(key))return reg.byName.get(key)||null;
 // Accept a second language in parentheses only if it confirms the same point.
 const both=String(text||'').normalize('NFKC').match(/^(.+?)\s*\(([^()]+)\)$/u);
 if(!both)return null;
 const left=reg.byName.get(keyOf(both[1]));
 return left&&left===reg.byName.get(keyOf(both[2]))?left:null
}
function source(c,x){
 if(!x?.pin||!coord(x.lat,x.lng))return '';
 const pt=landmarks(c).find(p=>p.id===x.pin);
 return pt?.qid&&/^Q\d+$/.test(pt.qid)&&distance(x,pt)<.05?'https://www.wikidata.org/wiki/'+pt.qid:''
}
function matches(pin,q){
 const s=keyOf(q);
 return !s||[...aliasOf(pin),pin.area,pin.kind].some(n=>keyOf(n).includes(s))
}
const coverage={cities:Object.keys(offline).length,points:Object.values(offline).reduce((s,x)=>s+x[3].length,0)};
function browse(c){return links[c?.key]||links[c?.cc]}
function ref(c,kind=''){return links[c?.key+kind]||links[c?.cc+kind]||links[kind]||browse(c)}
function distance(a,b){
 if(!a||!b||!coord(a.lat,a.lng)||!coord(b.lat,b.lng))return null;
 const r=Math.PI/180;
 return 12742*Math.asin(Math.min(1,Math.hypot(Math.sin((a.lat-b.lat)*r/2),Math.sqrt(Math.cos(a.lat*r)*Math.cos(b.lat*r))*Math.sin((a.lng-b.lng)*r/2))))
}
return {norm,regionOf,get,search,pins,landmarks,matchPin,source,matches,coverage,featured,ref,browse,links,coord,city,themes,palette,distance,countryNames,count:BluuPlaces.cities.length,pinCount:Object.values(idx).flat().length};
})();
