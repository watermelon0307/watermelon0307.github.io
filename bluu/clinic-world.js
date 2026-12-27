'use strict';
/* Public provenance, navigation and search names. Labels in Traditional
   Chinese help locate the original names without changing a facility's name. */
window.BluuClinicWorld=(()=>{
 const names={TW:'中國台灣',KR:'韓國',US:'美國',JP:'日本',CN:'中國'};
 const cc=Object.keys(names);
 // Older profiles stored the visible label; resolve codes before filtering or exporting.
 const aliases={TW:['台灣','臺灣','台湾','中國臺灣','中国台湾'],CN:['中國大陸','中国大陆','中国']};
 const country=s=>{
   const word=typeof s==='string'?s.trim():'';
   return word&&(cc.find(k=>names[k]===word||word.toUpperCase()===k||aliases[k]?.includes(word))||'')
 };
 const regionName=s=>names[country(s)]||s||'';
 const JPREF='北海道 青森県 岩手県 宮城県 秋田県 山形県 福島県 茨城県 栃木県 群馬県 埼玉県 千葉県 東京都 神奈川県 新潟県 富山県 石川県 福井県 山梨県 長野県 岐阜県 静岡県 愛知県 三重県 滋賀県 京都府 大阪府 兵庫県 奈良県 和歌山県 鳥取県 島根県 岡山県 広島県 山口県 徳島県 香川県 愛媛県 高知県 福岡県 佐賀県 長崎県 熊本県 大分県 宮崎県 鹿児島県 沖縄県'.split(' ');
 const JPZH='北海道 青森 岩手 宮城 秋田 山形 福島 茨城 栃木 群馬 埼玉 千葉 東京 神奈川 新潟 富山 石川 福井 山梨 長野 岐阜 靜岡 愛知 三重 滋賀 京都 大阪 兵庫 奈良 和歌山 鳥取 島根 岡山 廣島 山口 德島 香川 愛媛 高知 福岡 佐賀 長崎 熊本 大分 宮崎 鹿兒島 沖繩'.split(' ');
 const JPEN='Hokkaido Aomori Iwate Miyagi Akita Yamagata Fukushima Ibaraki Tochigi Gunma Saitama Chiba Tokyo Kanagawa Niigata Toyama Ishikawa Fukui Yamanashi Nagano Gifu Shizuoka Aichi Mie Shiga Kyoto Osaka Hyogo Nara Wakayama Tottori Shimane Okayama Hiroshima Yamaguchi Tokushima Kagawa Ehime Kochi Fukuoka Saga Nagasaki Kumamoto Oita Miyazaki Kagoshima Okinawa'.split(' ');
 const ko={
 서울:'首爾 Seoul',부산:'釜山 Busan',인천:'仁川 Incheon',대구:'大邱 Daegu',대전:'大田 Daejeon',울산:'蔚山 Ulsan',세종시:'世宗 Sejong',경기:'京畿 Gyeonggi',강원:'江原 Gangwon',충북:'忠清北道 Chungbuk',충남:'忠清南道 Chungnam',전북:'全羅北道 Jeonbuk',전남광주:'全羅南道・光州 Jeonnam Gwangju',경북:'慶尚北道 Gyeongbuk',경남:'慶尚南道 Gyeongnam',제주:'濟州 Jeju',광주:'光州 Gwangju',전남:'全羅南道 Jeonnam'};
 const types={병원:'醫院',종합병원:'綜合醫院',정신병원:'精神科醫院',요양병원:'療養醫院',한방병원:'韓醫醫院',치과병원:'牙科醫院',의원:'診所',한의원:'韓醫診所',치과의원:'牙科診所',보건지소:'保健分所',상급종합:'上級綜合醫院',보건진료소:'保健診療所',보건소:'保健所',조산원:'助產所',보건의료원:'保健醫療院',
 '病院':'醫院','歯科診療所':'牙科診所',医科:'醫科',診療所:'診所'};
 const depts={
 내과:'內科',피부과:'皮膚科',한방내과:'韓醫內科',치과보철과:'贋復牙科',치주과:'牙周科',치과보존과:'牙體保存科',소아청소년과:'小兒青少年科',침구과:'針灸科',한방부인과:'韓醫婦科',구강악안면외과:'口腔顎面外科',한방소아과:'韓醫兒科',소아치과:'兒童牙科','한방안·이비인후·피부과':'韓醫眼耳鼻喉皮膚科',예방치과:'預防牙科',한방신경정신과:'韓醫神經精神科',구강내과:'口腔內科',한방재활의학과:'韓醫復健科',이비인후과:'耳鼻喉科',정형외과:'骨科',영상치의학과:'牙科影像科',사상체질과:'四象體質科',치과교정과:'齒顎矯正科',가정의학과:'家庭醫學科',통합치의학과:'整合牙醫科',외과:'外科',마취통증의학과:'麻醉疼痛科',구강병리과:'口腔病理科',비뇨의학과:'泌尿科',신경외과:'神經外科',재활의학과:'復健科',신경과:'神經科',성형외과:'整形外科',안과:'眼科',산부인과:'婦產科',정신건강의학과:'精神健康醫學科',영상의학과:'醫學影像科',진단검사의학과:'檢驗醫學科',한방응급:'韓醫急診',심장혈관흉부외과:'心臟血管胸腔外科',응급의학과:'急診醫學科',병리과:'病理科',치과:'牙科',직업환경의학과:'職業環境醫學科',예방의학과:'預防醫學科',결핵과:'結核科',방사선종양학과:'放射腫瘤科',핵의학과:'核子醫學科',
 '歯科':'牙科','小児科':'小兒科','整形外科':'骨科','耳鼻いんこう科':'耳鼻喉科','耳鼻咽喉科':'耳鼻喉科','産婦人科':'婦產科','リハビリテーション科':'復健科','眼科':'眼科','矯正歯科':'牙齒矯正科','泌尿器科':'泌尿科','形成外科':'整形外科'};
 const us={AL:'阿拉巴馬 Alabama',AK:'阿拉斯加 Alaska',AZ:'亞利桑那 Arizona',AR:'阿肯色 Arkansas',CA:'加州 California',CO:'科羅拉多 Colorado',CT:'康乃狄克 Connecticut',DE:'德拉瓦 Delaware',DC:'華盛頓特區 District of Columbia',FL:'佛羅里達 Florida',GA:'喬治亞 Georgia',HI:'夏威夷 Hawaii',ID:'愛達荷 Idaho',IL:'伊利諾 Illinois',IN:'印第安納 Indiana',IA:'愛荷華 Iowa',KS:'堪薩斯 Kansas',KY:'肯塔基 Kentucky',LA:'路易斯安那 Louisiana',ME:'緬因 Maine',MD:'馬里蘭 Maryland',MA:'麻薩諸塞 Massachusetts',MI:'密西根 Michigan',MN:'明尼蘇達 Minnesota',MS:'密西西比 Mississippi',MO:'密蘇里 Missouri',MT:'蒙大拿 Montana',NE:'內布拉斯加 Nebraska',NV:'內華達 Nevada',NH:'新罕布夏 New Hampshire',NJ:'紐澤西 New Jersey',NM:'新墨西哥 New Mexico',NY:'紐約 New York',NC:'北卡羅來納 North Carolina',ND:'北達科他 North Dakota',OH:'俄亥俄 Ohio',OK:'奧克拉荷馬 Oklahoma',OR:'奧勒岡 Oregon',PA:'賓夕法尼亞 Pennsylvania',RI:'羅德島 Rhode Island',SC:'南卡羅來納 South Carolina',SD:'南達科他 South Dakota',TN:'田納西 Tennessee',TX:'德州 Texas',UT:'猶他 Utah',VT:'佛蒙特 Vermont',VA:'維吉尼亞 Virginia',WA:'華盛頓州 Washington',WV:'西維吉尼亞 West Virginia',WI:'威斯康辛 Wisconsin',WY:'懷俄明 Wyoming',PR:'波多黎各 Puerto Rico',AS:'美屬薩摩亞 American Samoa',GU:'關島 Guam',MP:'北馬里亞納群島 Northern Mariana Islands',VI:'美屬維京群島 US Virgin Islands'};
 const places={KR:ko,US:us,JP:Object.fromEntries(JPREF.map((k,i)=>[k,JPZH[i]+' '+JPEN[i]]))};
 const region=(c,z)=>places[c]?.[z]||z;
 const display=(c,z)=>c==='US'?z+' · '+region(c,z):c==='KR'||c==='JP'?region(c,z).split(' ')[0]+' · '+z:z;
 const caption=(k,d)=>d[k]&&d[k]!==k?d[k]+' · '+k:k;
 const bureau={hok:'北海道',toh:'東北',kanto:'關東信越',tokai:'東海北陸',kinki:'近畿',chu:'中國四國',shik:'四國',kyu:'九州'};
 const urls={
   "tokai": "https://kouseikyoku.mhlw.go.jp/tokaihokuriku/newpage_00287.html",
   "shik": "https://kouseikyoku.mhlw.go.jp/shikoku/gyomu/gyomu/hoken_kikan/shitei/index.html",
   "kinki": "https://kouseikyoku.mhlw.go.jp/kinki/tyousa/shinkishitei.html",
   "hok": "https://kouseikyoku.mhlw.go.jp/hokkaido/gyomu/gyomu/hoken_kikan/zentai_ichiran.html",
   "kanto": "https://kouseikyoku.mhlw.go.jp/kantoshinetsu/chousa/shitei.html",
   "chu": "https://kouseikyoku.mhlw.go.jp/chugokushikoku/chousaka/iryoukikanshitei.html",
   "kyu": "https://kouseikyoku.mhlw.go.jp/kyushu/gyomu/gyomu/hoken_kikan/index_00006.html",
   "toh": "https://kouseikyoku.mhlw.go.jp/tohoku/gyomu/gyomu/hoken_kikan/itiran.html"
};

 const links={
   TW:['https://info.nhi.gov.tw/INAE1000/INAE1000S01?formType=2','健保署 · 特約醫事機構查詢'],
   KR:['https://www.hira.or.kr/','HIRA · 건강보험심사평가원'],
   US:['https://www.medicare.gov/care-compare/','Medicare · Care Compare'],
   JP:['https://www.iryou.teikyouseido.mhlw.go.jp/znk-web/juminkanja/S2300/initialize','醫療情報網 · ナビイ'],
   CN:['https://www.gov.uk/government/publications/list-of-hospitals-in-china/list-of-medical-facilities-in-china','FCDO · 中國醫療院所選錄']
 };
 const source={mohw25:'TW',hira:'KR',cms:'US',hrsa:'US',mhlw:'JP',fcdo:'CN'};
 const sources={mohw25:'衛福部醫事司',hira:'韓國 HIRA',cms:'美國 CMS',hrsa:'美國 HRSA',mhlw:'日本厚生勞動省',fcdo:'英國 FCDO'};
 for(const k of Object.keys(bureau)){
    source[k]=source[k+'+']='JP';sources[k]=bureau[k]+(k==='shik'?'厚生支局':'厚生局');sources[k+'+']=sources[k]+'、醫療情報網'
 }
 const recordCode=x=>country(x.country)||(Object.hasOwn(source,x.src)?source[x.src]:'');
 const recordRegion=x=>regionName(x.country||recordCode(x));
 const title={TW:'縣市',KR:'市、道',US:'州、特區或領地',JP:'都道府縣',CN:'省級地區'};
 const ph={TW:'松山區 牙醫',KR:'江南 皮膚科 或 부산',US:'洛杉磯 或 94110',JP:'東京大學 或 新宿',CN:'北京 协和 或 廣州'};
 const date={TW:'2025.12.31',KR:'2026.09.30',US:'2026.10 – 12',JP:'2026.12.01',CN:'2026.12.21'};
 const hint={TW:'衛福部醫事司',KR:'健康保險審查評價院 HIRA',US:'CMS 醫院與 HRSA 健康中心',JP:'厚生勞動省及地方厚生局',CN:'英國 FCDO 院所選錄'};
 const tip={TW:'部分市話未列區碼，請先向院方確認。',KR:'請以原文院名與地址為準',US:'部分據點限特定對象',JP:'名冊有重疊，僅合併唯一配對的電話',CN:'31 個省級地區選錄，地址多為英文'};
 const label=(src)=>Object.hasOwn(sources,src)?sources[src]+' · '+({cms:'2026.10.26',hrsa:'2026.12.26'}[src]||date[source[src]]):'';
 return {names,cc,country,aliases,regionName,recordCode,recordRegion,places,region,display,caption,types,depts,bureau,urls,source,sources,links,title,ph,date,hint,tip,label}
})();
