-- 次元小窩一：我的坑單。每個人一份作品（在看、想看、看完……）、日記、整理好的清單，和「誰看得到」。
--
-- 規則只有一處：warmth_link__library_open（整份坑單誰看得到）、warmth_link__work_open（這一部）、warmth_link__list_open（這張清單）。
-- 「只有自己」的作品（private）在別人那邊完全不存在：數量、重合、卡片、清單、好友也在看，全部先排除再算。
-- 同步：每寫一部就把 libraries.rev 加一、記在那一列；裝置拿 works(上次的 rev) 只會收到之後變的，刪掉的留一筆 30 天。
begin;
set local lock_timeout = '5s';

/* ---------- 書名的比對 ---------- */
-- 同一部作品，每個人寫法不同：全形半形、繁簡、標點、「第二季」和 S2、の 和 的。比對一律用這支算出來的字，畫面上永遠顯示本人打的字。
-- 字表是 OpenCC（Apache-2.0）的繁→簡單字，和 yw-hans.js 同一份；後面接日文漢字。os/den/lib/key.mjs 是同一套規則，兩邊要一起改（library.sql.test.mjs 會比對）。
create or replace function public.warmth_link__title_key(p_text text) returns text
language plpgsql immutable security definer set search_path = '' as $$
declare
  c_from constant text := '㑯㑳㑶㓨㗲㘚㜄㜏㜢㠏㠣㥮㩜㩳㩵㺏䁪䁻䃮䊷䋙䋚䋹䋻䍦䎱䓣䙡䜀䝼䡵䥇䥑䥕䥱䦛䦟䧢䮄䯀䰾䱷䱽䲁䲘䴉丟並乾亂亙亞佇佈佔併來侖侶侷俁係俔俠俥俬倀倆倈倉個們倖倫倲偉偑側偵偽傌傑傖傘備傢傭傯傳傴債傷傾僂僅僉僑僕僞僤僥僨僱價儀儁儂億儈儉儎儐儔儕儘償優儲儷儸儺儻儼兇兌兒兗內兩冊冑冪凈凍凜凱別刪剄則剋剎剗剛剝剮剴創剷劃劄劇劉劊劌劍劏劑劚勁動務勛勝勞勢勣勩勱勳勵勸勻匭匯匱區協卹卻卽厙厠厤厭厲厴參叄叢吒吳吶呂咼員唄唸問啓啞啟啢喎喚喪喫喬單喲嗆嗇嗊嗎嗚嗩嗰嗶嘆嘍嘓嘔嘖嘗嘜嘩嘮嘯嘰嘵嘸嘽噁噓噚噝噠噥噦噯噲噴噸噹嚀嚇嚌嚐嚕嚙嚥嚦嚧嚨嚮嚲嚳嚴嚶囀囁囂囅囈囉囌囑囪圇國圍園圓圖團垻埡埨埰執堅堊堖堝堯報場塊塋塏塒塗塚塢塤塵塸塹塿墊墜墠墮墰墳墶墻墾壇壋壎壓壗壘壙壚壜壞壟壠壢壩壪壯壺壼壽夠夢夥夾奐奧奩奪奬奮奼妝姍姦娙娛婁婦婭媧媯媰媼媽嫋嫗嫵嫺嫻嫿嬀嬃嬈嬋嬌嬙嬡嬤嬪嬰嬸孃孋孌孫學孻孿宮寀寢實寧審寫寬寵寶將專尋對導尷屆屍屓屜屢層屨屬岡峯峴島峽崍崑崗崙崢崬嵐嵗嵽嵾嶁嶄嶇嶔嶗嶠嶢嶧嶨嶮嶸嶺嶼嶽巋巒巔巖巘巰巹帥師帳帶幀幃幓幗幘幟幣幫幬幷幹幾庫廁廂廄廈廎廕廚廝廞廟廠廡廢廣廩廬廳弒弔弳張強彄彆彈彌彎彔彙彠彥彫彲彿後徑從徠復徵徹恆恥悅悞悵悶悽惡惱惲惻愛愜愨愴愷愾慄態慍慘慚慟慣慤慪慫慮慳慶慺慼慾憂憊憐憑憒憖憚憤憫憮憲憶懇應懌懍懞懟懣懤懨懲懶懷懸懺懼懾戀戇戔戧戩戰戱戲戶扞拋拚挩挱挾捨捫捱捲掃掄掆掗掙掛採揀揚換揮揯損搖搗搧搵搶摑摜摟摯摳摶摺摻撈撏撐撓撝撟撣撥撫撲撳撻撾撿擁擄擇擊擋擓擔據擠擡擣擬擯擰擱擲擴擷擺擻擼擽擾攄攆攏攔攖攙攛攜攝攢攣攤攪攬敎敓敗敘敵數斂斃斆斕斬斷於旂旣昇時晉晛晝暈暉暐暘暢暫曄曆曇曉曏曖曠曥曨曬書會朥朧朮東枴柵柺査桱桿梔梘梜條梟梲棄棊棖棗棟棡棧棲棶椏椲楊楓楨業極榘榦榪榮榲榿構槍槓槤槧槨槮槳槶槼樁樂樅樑樓標樞樢樣樧樫樳樸樹樺樿橈橋機橢橫橯檁檉檔檜檟檢檣檮檯檳檸檻櫃櫍櫓櫚櫛櫝櫞櫟櫥櫧櫨櫪櫫櫬櫱櫳櫸櫻欄欅權欏欒欓欖欞欽歎歐歟歡歲歷歸歿殘殞殤殨殫殭殮殯殰殲殺殻殼毀毆毿氂氈氌氣氫氬氳氾汎汙決沒沖況泝洩洶浹浿涇涗涼淒淚淥淨淩淪淵淶淺渙減渢渦測渾湊湋湞湧湯溈準溝溫溮溳溼滄滅滌滎滙滬滯滲滷滸滻滾滿漁漊漍漚漢漣漬漲漵漸漿潀潁潑潔潕潙潚潛潤潯潰潷潿澀澆澇澐澗澠澤澦澩澫澮澱澾濁濃濄濆濕濘濚濛濜濟濤濧濫濰濱濺濼濾瀂瀅瀆瀇瀉瀋瀏瀕瀘瀝瀟瀠瀦瀧瀨瀰瀲瀾灃灄灑灒灕灘灙灝灡灣灤灧灩災為烏烴無煉煒煙煢煥煩煬煱熅熒熗熰熱熲熾燀燁燈燉燒燖燙燜營燦燬燭燴燶燻燼燾爍爐爛爭爲爺爾牀牆牘牴牽犖犛犢犧狀狹狽猙猶猻獁獃獄獅獎獨獪獫獮獰獱獲獵獷獸獺獻獼玀現琱琺琿瑋瑒瑣瑤瑩瑪瑲璉璊璕璗璡璣璦璫璯環璵璸璽璿瓅瓊瓏瓔瓚瓛甌甕產産畝畢畫異畵當疇疊痙痠痺痾瘂瘋瘍瘓瘞瘡瘧瘮瘲瘺瘻療癆癇癉癒癘癟癡癢癤癥癧癩癬癭癮癰癱癲發皁皚皰皸皺盃盜盞盡監盤盧盪眞眥眾睍睏睜睞睪瞘瞜瞞瞶瞼矇矓矚矯硃硜硤硨硯碕碩碭碸確碼碽磑磚磠磣磧磯磽磾礄礎礐礙礦礪礫礬礱祕祿禍禎禕禡禦禪禮禰禱禿秈稅稈稏稜稟種稱穀穇穌積穎穠穡穢穩穫穭窩窪窮窯窵窶窺竄竅竇竈竊竪競筆筍筧筴箇箋箏箚節範築篋篔篠篢篤篩篳篸簀簍簑簞簡簣簫簷簹簽簾籃籅籌籔籙籛籜籟籠籤籩籪籬籮籲粵糉糝糞糧糰糲糴糶糹糾紀紂紃約紅紆紇紈紉紋納紐紓純紕紖紗紘紙級紛紜紝紞紡紬紮細紱紲紳紵紹紺紼紿絀終絃組絅絆絎結絕絛絝絞絡絢給絨絪絰統絲絳絶絹絺綁綃綄綆綈綉綌綎綏綐綑經綖綜綝綞綠綡綢綣綧綪綫綬維綯綰綱網綳綴綵綸綹綺綻綽綾綿緄緇緊緋緑緒緓緔緗緘緙線緝緞締緡緣緦編緩緬緯緱緲練緶緹緻緼縈縉縊縋縐縑縕縗縛縝縞縟縣縧縫縭縮縯縱縲縳縴縵縶縷縹總績繃繅繆繒織繕繚繞繡繢繩繪繫繭繮繯繰繳繶繸繹繻繼繽繾繿纁纆纇纈纊續纍纏纓纔纕纖纘纜缽罃罈罌罎罰罵罷羅羆羈羋羣羥羨義羶習翫翬翹翽耬耮聖聞聯聰聲聳聵聶職聹聽聾肅脅脈脛脣脩脫脹腎腖腡腦腫腳腸膃膕膚膞膠膢膩膽膾膿臉臍臏臘臚臟臠臢臥臨臺與興舉舊舖舘艙艤艦艫艱艷芻茲荊莊莖莢莧華菴菸萇萊萬萴萵葉葒著葤葦葯葷蒍蒐蒓蒔蒕蒞蒼蓀蓆蓋蓮蓯蓴蓽蔄蔔蔘蔞蔣蔥蔦蔭蔯蔿蕁蕆蕎蕒蕓蕕蕘蕢蕩蕪蕭蕷薀薈薊薌薑薔薘薟薦薩薳薴薵薹薺藍藎藝藥藪藭藴藶藹藺蘀蘄蘆蘇蘊蘋蘚蘞蘟蘢蘭蘺蘿虆虉處虛虜號虧虯蛺蛻蜆蝀蝕蝟蝦蝨蝸螄螞螢螮螻螿蟄蟈蟎蟣蟬蟯蟲蟳蟶蟻蠁蠅蠆蠍蠐蠑蠔蠟蠣蠨蠱蠶蠻衆衊術衕衚衛衝袞袷裊裏補裝裡製複褌褘褲褳褸褻襀襇襉襏襖襝襠襤襪襬襯襲襴覈見覎規覓視覘覡覥覦親覬覯覲覷覺覽覿觀觴觶觸訁訂訃計訊訌討訏訐訒訓訕訖託記訛訝訟訢訣訥訩訪設許訴訶診註証詀詁詆詎詐詒詔評詖詗詘詛詝詞詠詡詢詣試詩詪詫詬詭詮詰話該詳詵詷詼詿誄誅誆誇誌認誑誒誕誘誚語誠誡誣誤誥誦誨說説誰課誶誹誼誾調諂諄談諉請諍諏諑諒諓論諗諛諜諝諞諟諡諢諤諦諧諫諭諮諱諲諳諴諶諷諸諺諼諾謀謁謂謄謅謊謎謏謐謔謖謗謙謚講謝謠謡謨謫謬謭謳謹謾譁證譎譏譓譖識譙譚譜譞譟譫譭譯議譴護譸譽譾讀讅變讋讌讎讒讓讕讖讚讜讞谿豈豎豐豔豬豶貍貓貙貝貞貟負財貢貧貨販貪貫責貯貰貲貳貴貶買貸貺費貼貽貿賀賁賂賃賄賅資賈賊賑賒賓賕賙賚賜賞賠賡賢賣賤賦賧質賫賬賭賰賴賵賺賻購賽賾贄贅贇贈贊贋贍贏贐贓贔贖贗贛贜赬趕趙趨趲跡踐踰踴蹌蹕蹟蹠蹣蹤蹺躂躉躊躋躍躎躑躒躓躕躚躡躥躦躪軀車軋軌軍軏軑軒軔軛軝軟軤軫軲軸軹軺軻軼軾較輄輅輇輈載輊輋輒輓輔輕輗輛輜輝輞輟輥輦輩輪輬輮輯輳輶輸輻輼輾輿轀轂轄轅轆轉轍轎轔轟轡轢轤辦辭辮辯農迴逕這連週進遊運過達違遙遜遞遠遡適遲遶遷選遺遼邁還邇邊邏邐郟郵鄆鄉鄒鄔鄖鄧鄩鄭鄰鄲鄳鄴鄶鄺酇酈醃醖醜醞醟醣醫醬醱醲釀釁釃釅釋釐釒釓釔釕釗釘釙針釣釤釦釧釩釴釵釷釹釺釾釿鈀鈁鈃鈄鈅鈇鈈鈉鈍鈎鈐鈑鈒鈔鈕鈞鈡鈣鈥鈦鈧鈮鈰鈳鈴鈷鈸鈹鈺鈽鈾鈿鉀鉅鉆鉈鉉鉊鉋鉍鉑鉕鉗鉚鉛鉝鉞鉢鉤鉥鉦鉧鉬鉭鉮鉳鉶鉷鉸鉺鉻鉿銀銃銅銈銍銑銓銖銘銚銛銜銠銣銥銦銨銩銪銫銬銱銳銶銷銹銻銼鋁鋃鋅鋇鋌鋏鋐鋒鋗鋙鋝鋟鋣鋤鋥鋦鋨鋩鋪鋭鋮鋯鋰鋱鋶鋸鋹鋼錀錁錄錆錇錈錏錐錒錕錘錙錚錛錞錟錠錡錢錤錦錨錩錫錮錯録錳錶錸錼鍀鍁鍃鍅鍆鍇鍈鍊鍋鍍鍔鍘鍚鍛鍠鍤鍥鍩鍬鍭鍰鍵鍶鍺鍼鍾鎂鎄鎇鎊鎌鎓鎔鎖鎘鎚鎛鎝鎡鎢鎣鎦鎧鎩鎪鎬鎭鎮鎰鎲鎳鎵鎶鎸鎿鏃鏇鏈鏌鏍鏏鏐鏑鏗鏘鏜鏝鏞鏟鏡鏢鏤鏨鏰鏵鏷鏹鏺鏻鏽鐃鐄鐇鐋鐍鐏鐐鐒鐓鐔鐘鐙鐝鐠鐥鐦鐧鐨鐩鐫鐮鐯鐲鐳鐵鐶鐸鐺鐽鐿鑄鑊鑌鑑鑒鑔鑕鑞鑠鑣鑥鑪鑭鑰鑱鑲鑷鑹鑼鑽鑾鑿钁钂長門閂閃閆閈閉開閌閎閏閑閒間閔閘閡閣閤閥閨閩閫閬閭閱閲閶閹閻閼閽閾閿闃闆闇闈闉闊闋闌闍闐闑闒闓闔闕闖關闞闠闡闢闤闥陘陝陞陣陰陳陸陽隉隊階隑隕際隤隨險隮隯隱隴隸隻雋雖雙雛雜雞離難雲電霑霢霧霽靂靄靆靈靉靚靜靝靦靨鞏鞝鞦鞽韁韃韆韉韋韌韍韓韙韜韝韞韻響頁頂頃項順頇須頊頌頍頎頏預頑頒頓頔頗領頜頠頡頤頦頫頭頮頰頲頴頵頷頸頹頻頽顆題額顎顏顒顓顔顗願顙顛類顢顥顧顫顬顯顰顱顳顴風颭颮颯颱颳颶颸颺颻颼飀飄飆飈飛飠飢飣飥飩飪飫飭飯飱飲飴飼飽飾飿餃餄餅餈餉養餌餎餏餑餒餓餕餖餗餘餚餛餜餞餡館餬餱餳餵餶餷餸餺餼餾餿饁饃饅饈饉饊饋饌饑饒饗饘饜饞饢馬馭馮馱馳馴馹馼駁駃駉駐駑駒駓駔駕駘駙駛駝駟駡駢駪駭駰駱駸駼駿騁騂騄騅騊騌騍騎騏騑騖騙騞騠騤騧騫騭騮騰騱騵騶騷騸騾驀驁驂驃驄驅驊驌驍驎驏驕驗驚驛驟驢驤驥驦驪驫骯髏髒體髕髖髮鬆鬍鬚鬢鬥鬧鬨鬩鬮鬱鬹魎魘魚魛魟魢魨魯魴魷魺鮀鮁鮃鮆鮈鮊鮋鮍鮎鮐鮑鮒鮓鮚鮜鮝鮞鮟鮠鮡鮣鮦鮪鮫鮭鮮鮳鮶鮸鮺鯀鯁鯇鯉鯊鯒鯔鯕鯖鯗鯛鯝鯡鯢鯤鯧鯨鯪鯫鯰鯴鯷鯻鯽鯿鰁鰂鰃鰆鰈鰉鰊鰌鰍鰏鰐鰒鰓鰛鰜鰟鰠鰣鰤鰥鰧鰨鰩鰭鰮鰱鰲鰳鰵鰶鰷鰹鰺鰻鰼鰾鱀鱂鱅鱇鱈鱉鱒鱔鱖鱗鱘鱚鱝鱟鱠鱣鱤鱧鱨鱭鱯鱲鱷鱸鱺鳥鳧鳩鳬鳲鳳鳴鳶鳾鴆鴇鴉鴒鴕鴛鴝鴞鴟鴣鴦鴨鴯鴰鴴鴷鴻鴿鵁鵂鵃鵏鵐鵑鵒鵓鵜鵝鵟鵠鵡鵪鵬鵮鵯鵰鵲鵷鵾鶄鶇鶉鶊鶓鶖鶘鶚鶠鶡鶥鶩鶪鶬鶯鶱鶲鶴鶹鶺鶻鶼鶿鷀鷁鷂鷄鷉鷊鷓鷖鷗鷙鷚鷟鷥鷦鷫鷭鷯鷲鷳鷴鷸鷹鷺鷽鸂鸇鸊鸌鸏鸑鸕鸘鸚鸛鸝鸞鹵鹹鹺鹼鹽麗麥麩麪麫麬麯麳麴麵麼麽黃黌點黨黲黴黶黷黽黿鼂鼉鼕鼴齊齋齎齏齒齔齕齗齘齙齜齟齠齡齣齦齧齪齬齮齯齲齶齷齼龍龎龐龑龔龕龜鿁鿓撃戦関黒剣竜帰転桜鉄駅経図気伝団対広応従徳恵悪戯抜択拠挙掲揺斎暁楽様権歩歳沢浄渋滝焼犠獣発砕稲穏総縄繊聴脳臓薬蔵覇覚観訳読譲辺遅郷醸釈錬険隠隣霊頼顕騒験髄鶏齢呪廻囲売変実寛専巌庁弾悩懐払拝斉暦検歯毎渓瀬猟畳県穂絵続縦舎芸荘蛍豊賛軽銭陥雑塩嬢亀両乗亜仏仮価児円処剰効勧単厳収営圧塁壊姫巣帯廃戸拡摂晩曽栄桟歓氷涙済渇焔痩窓粋粛継繍蝋蝿鉱闘隷麺黙'; -- lint-ok 字表
  c_to constant text := '㑔㑇㐹刾𠵾㘎㚯㛣𡞱㟆𫵷㤘㨫㧐擜𤠋𥇢䀥鿎䌶䌺䌻䌿䌾䍠䎬𬜯䙌䜧䞍𫟦䦂鿏𬭯䥾䦶䦷𨸟𫠊䯅鲃䲣䲝鳚鳤鹮丢并干乱亘亚伫布占并来仑侣局俣系伣侠伡私伥俩俫仓个们幸伦㑈伟㐽侧侦伪㐷杰伧伞备家佣偬传伛债伤倾偻仅佥侨仆伪𫢸侥偾雇价仪俊侬亿侩俭傤傧俦侪尽偿优储俪㑩傩傥俨凶兑儿兖内两册胄幂净冻凛凯别删刭则克刹刬刚剥剐剀创铲划札剧刘刽刿剑㓥剂㔉劲动务勋胜劳势𪟝勚劢勋励劝匀匦汇匮区协恤却即厍厕历厌厉厣参叁丛咤吴呐吕呙员呗念问启哑启唡㖞唤丧吃乔单哟呛啬唝吗呜唢𠮶哔叹喽啯呕啧尝唛哗唠啸叽哓呒啴恶嘘㖊咝哒哝哕嗳哙喷吨当咛吓哜尝噜啮咽呖𠰷咙向亸喾严嘤啭嗫嚣冁呓啰苏嘱囱囵国围园圆图团坝垭𫭢采执坚垩垴埚尧报场块茔垲埘涂冢坞埙尘𫭟堑𪣻垫坠𫮃堕坛坟垯墙垦坛垱埙压𡋤垒圹垆坛坏垄垅坜坝塆壮壶壸寿够梦伙夹奂奥奁夺奖奋姹妆姗奸𫰛娱娄妇娅娲妫㛀媪妈袅妪妩娴娴婳妫媭娆婵娇嫱嫒嬷嫔婴婶娘㛤娈孙学𡥧孪宫采寝实宁审写宽宠宝将专寻对导尴届尸屃屉屡层屦属冈峰岘岛峡崃昆岗仑峥岽岚岁𫶇㟥嵝崭岖嵚崂峤峣峄峃崄嵘岭屿岳岿峦巅岩𪩘巯卺帅师帐带帧帏㡎帼帻帜币帮帱并干几库厕厢厩厦庼荫厨厮𫷷庙厂庑废广廪庐厅弑吊弪张强𫸩别弹弥弯录汇彟彦雕彨佛后径从徕复征彻恒耻悦悮怅闷凄恶恼恽恻爱惬悫怆恺忾栗态愠惨惭恸惯悫怄怂虑悭庆㥪戚欲忧惫怜凭愦慭惮愤悯怃宪忆恳应怿懔蒙怼懑㤽恹惩懒怀悬忏惧慑恋戆戋戗戬战戏戏户捍抛拼捝挲挟舍扪挨卷扫抡㧏挜挣挂采拣扬换挥搄损摇捣扇揾抢掴掼搂挚抠抟折掺捞挦撑挠㧑挢掸拨抚扑揿挞挝捡拥掳择击挡㧟担据挤抬捣拟摈拧搁掷扩撷摆擞撸㧰扰摅撵拢拦撄搀撺携摄攒挛摊搅揽教敚败叙敌数敛毙敩斓斩断于旗既升时晋𬀪昼晕晖𬀩旸畅暂晔历昙晓向暧旷𣆐昽晒书会𦛨胧术东拐栅拐查𣐕杆栀枧𬂩条枭棁弃棋枨枣栋㭎栈栖梾桠㭏杨枫桢业极矩干杩荣榅桤构枪杠梿椠椁椮桨椢椝桩乐枞梁楼标枢㭤样榝㭴桪朴树桦椫桡桥机椭横𣓿檩柽档桧槚检樯梼台槟柠槛柜𬃊橹榈栉椟橼栎橱槠栌枥橥榇蘖栊榉樱栏榉权椤栾𣗋榄棂钦叹欧欤欢岁历归殁残殒殇㱮殚僵殓殡㱩歼杀壳壳毁殴毵牦毡氇气氢氩氲泛泛污决没冲况溯泄汹浃𬇙泾涚凉凄泪渌净凌沦渊涞浅涣减沨涡测浑凑𣲗浈涌汤沩准沟温浉涢湿沧灭涤荥汇沪滞渗卤浒浐滚满渔溇𬇹沤汉涟渍涨溆渐浆潨颍泼洁𣲘沩㴋潜润浔溃滗涠涩浇涝沄涧渑泽滪泶𬇕浍淀㳠浊浓㳡𣸣湿泞溁蒙浕济涛㳔滥潍滨溅泺滤澛滢渎㲿泻沈浏濒泸沥潇潆潴泷濑弥潋澜沣滠洒𪷽漓滩𣺼灏㳕湾滦滟滟灾为乌烃无炼炜烟茕焕烦炀㶽煴荧炝𬉼热颎炽𬊤烨灯炖烧𬊈烫焖营灿毁烛烩㶶熏烬焘烁炉烂争为爷尔床墙牍抵牵荦牦犊牺状狭狈狰犹狲犸呆狱狮奖独狯猃狝狞㺍获猎犷兽獭献猕猡现雕珐珲玮玚琐瑶莹玛玱琏𫞩𬍤𬍡琎玑瑷珰㻅环玙瑸玺璇𬍛琼珑璎瓒𤩽瓯瓮产产亩毕画异画当畴叠痉酸痹疴痖疯疡痪瘗疮疟瘆疭瘘瘘疗痨痫瘅愈疠瘪痴痒疖症疬癞癣瘿瘾痈瘫癫发皂皑疱皲皱杯盗盏尽监盘卢荡真眦众𪾢困睁睐睾眍䁖瞒瞆睑蒙眬瞩矫朱硁硖砗砚埼硕砀砜确码䂵硙砖硵碜碛矶硗䃅硚础𬒈碍矿砺砾矾砻秘禄祸祯祎祃御禅礼祢祷秃籼税秆䅉棱禀种称谷䅟稣积颖秾穑秽稳获穞窝洼穷窑窎窭窥窜窍窦灶窃竖竞笔笋笕䇲个笺筝札节范筑箧筼筿𬕂笃筛筚𥮾箦篓蓑箪简篑箫檐筜签帘篮𥫣筹䉤箓篯箨籁笼签笾簖篱箩吁粤粽糁粪粮团粝籴粜纟纠纪纣𬘓约红纡纥纨纫纹纳纽纾纯纰纼纱纮纸级纷纭纴𬘘纺䌷扎细绂绁绅纻绍绀绋绐绌终弦组䌹绊绗结绝绦绔绞络绚给绒𬘡绖统丝绛绝绢𫄨绑绡𬘫绠绨绣绤𬘩绥䌼捆经𫄧综𬘭缍绿𫟅绸绻𬘯𬘬线绶维绹绾纲网绷缀彩纶绺绮绽绰绫绵绲缁紧绯绿绪绬绱缃缄缂线缉缎缔缗缘缌编缓缅纬缑缈练缏缇致缊萦缙缢缒绉缣缊缞缚缜缟缛县绦缝缡缩𬙂纵缧䌸纤缦絷缕缥总绩绷缫缪缯织缮缭绕绣缋绳绘系茧缰缳缲缴𫄷䍁绎𦈡继缤缱䍀𫄸𬙊颣缬纩续累缠缨才𬙋纤缵缆钵䓨坛罂坛罚骂罢罗罴羁芈群羟羡义膻习玩翚翘翙耧耢圣闻联聪声耸聩聂职聍听聋肃胁脉胫唇修脱胀肾胨脶脑肿脚肠腽腘肤䏝胶𦝼腻胆脍脓脸脐膑腊胪脏脔臜卧临台与兴举旧铺馆舱舣舰舻艰艳刍兹荆庄茎荚苋华庵烟苌莱万荝莴叶荭着荮苇药荤𫇭搜莼莳蒀莅苍荪席盖莲苁莼荜𬜬卜参蒌蒋葱茑荫𫈟𫇭荨蒇荞荬艺莸荛蒉荡芜萧蓣蕰荟蓟芗姜蔷荙莶荐萨䓕苧䓓苔荠蓝荩艺药薮䓖蕴苈蔼蔺萚蕲芦苏蕴苹藓蔹𦻕茏兰蓠萝蔂𬟁处虚虏号亏虬蛱蜕蚬𬟽蚀猬虾虱蜗蛳蚂萤䗖蝼螀蛰蝈螨虮蝉蛲虫𫊻蛏蚁蚃蝇虿蝎蛴蝾蚝蜡蛎蟏蛊蚕蛮众蔑术同胡卫冲衮夹袅里补装里制复裈袆裤裢褛亵𫌀裥裥袯袄裣裆褴袜摆衬袭襕核见觃规觅视觇觋觍觎亲觊觏觐觑觉览觌观觞觯触讠订讣计讯讧讨𬣙讦讱训讪讫托记讹讶讼䜣诀讷讻访设许诉诃诊注证𧮪诂诋讵诈诒诏评诐诇诎诅𬣞词咏诩询诣试诗𬣳诧诟诡诠诘话该详诜𫍣诙诖诔诛诓夸志认诳诶诞诱诮语诚诫诬误诰诵诲说说谁课谇诽谊訚调谄谆谈诿请诤诹诼谅𬣡论谂谀谍谞谝𬤊谥诨谔谛谐谏谕咨讳𬤇谙𫍯谌讽诸谚谖诺谋谒谓誊诌谎谜𫍲谧谑谡谤谦谥讲谢谣谣谟谪谬谫讴谨谩哗证谲讥𬤝谮识谯谭谱𫍽噪谵毁译议谴护诪誉谫读谉变詟䜩雠谗让谰谶赞谠谳溪岂竖丰艳猪豮狸猫䝙贝贞贠负财贡贫货贩贪贯责贮贳赀贰贵贬买贷贶费贴贻贸贺贲赂赁贿赅资贾贼赈赊宾赇赒赉赐赏赔赓贤卖贱赋赕质赍账赌䞐赖赗赚赙购赛赜贽赘赟赠赞赝赡赢赆赃赑赎赝赣赃赪赶赵趋趱迹践逾踊跄跸迹跖蹒踪跷跶趸踌跻跃䟢踯跞踬蹰跹蹑蹿躜躏躯车轧轨军𫐄轪轩轫轭𬨂软轷轸轱轴轵轺轲轶轼较𨐈辂辁辀载轾𪨶辄挽辅轻𫐐辆辎辉辋辍辊辇辈轮辌𫐓辑辏𬨎输辐辒辗舆辒毂辖辕辘转辙轿辚轰辔轹轳办辞辫辩农回径这连周进游运过达违遥逊递远溯适迟绕迁选遗辽迈还迩边逻逦郏邮郓乡邹邬郧邓𬩽郑邻郸𫑡邺郐邝酂郦腌酝丑酝蒏糖医酱酦𬪩酿衅酾酽释厘钅钆钇钌钊钉钋针钓钐扣钏钒𬬩钗钍钕钎䥺𬬱钯钫钘钭钥𫓧钚钠钝钩钤钣钑钞钮钧钟钙钬钛钪铌铈钶铃钴钹铍钰钸铀钿钾巨钻铊铉𬬿铇铋铂钷钳铆铅𫟷钺钵钩𬬸钲𬭁钼钽𬬹锫铏𫟹铰铒铬铪银铳铜𫓯铚铣铨铢铭铫铦衔铑铷铱铟铵铥铕铯铐铞锐𨱇销锈锑锉铝锒锌钡铤铗𬭎锋𫓶铻锊锓铘锄锃锔锇铓铺锐铖锆锂铽锍锯𬬮钢𬬭锞录锖锫锩铔锥锕锟锤锱铮锛𬭚锬锭锜钱𫓹锦锚锠锡锢错录锰表铼镎锝锨锪钫钔锴锳炼锅镀锷铡钖锻锽锸锲锘锹𬭤锾键锶锗针钟镁锿镅镑镰𬭩镕锁镉锤镈𨱏镃钨蓥镏铠铩锼镐镇镇镒镋镍镓鿔镌镎镞旋链镆镙𬭬镠镝铿锵镗镘镛铲镜镖镂錾镚铧镤镪䥽𬭸锈铙𨱑𫔍铴𫔎𨱔镣铹镦镡钟镫镢镨䦅锎锏镄𬭼镌镰䦃镯镭铁镮铎铛𫟼镱铸镬镔鉴鉴镲锧镴铄镳镥𬬻镧钥镵镶镊镩锣钻銮凿镢镋长门闩闪闫闬闭开闶闳闰闲闲间闵闸阂阁合阀闺闽阃阆闾阅阅阊阉阎阏阍阈阌阒板暗闱𬮱阔阕阑阇阗𫔶阘闿阖阙闯关阚阓阐辟阛闼陉陕升阵阴陈陆阳陧队阶𬮿陨际𬯎随险𬯀陦隐陇隶只隽虽双雏杂鸡离难云电沾霡雾霁雳霭叇灵叆靓静靔腼靥巩绱秋鞒缰鞑千鞯韦韧韨韩韪韬鞲韫韵响页顶顷项顺顸须顼颂𫠆颀颃预顽颁顿𬱖颇领颌𬱟颉颐颏𫖯头颒颊颋颕𫖳颔颈颓频颓颗题额腭颜颙颛颜𫖮愿颡颠类颟颢顾颤颥显颦颅颞颧风飐飑飒台刮飓飔飏飖飕飗飘飙飚飞饣饥饤饦饨饪饫饬饭飧饮饴饲饱饰饳饺饸饼糍饷养饵饹饻饽馁饿馂饾𫗧余肴馄馃饯馅馆糊糇饧喂馉馇𩠌馎饩馏馊馌馍馒馐馑馓馈馔饥饶飨𫗴餍馋馕马驭冯驮驰驯驲𫘜驳𫘝𬳶驻驽驹𬳵驵驾骀驸驶驼驷骂骈𬳽骇骃骆骎𬳿骏骋骍𫘧骓𫘦骔骒骑骐𬴂骛骗𬴃𫘨骙䯄骞骘骝腾𫘬𫘪驺骚骟骡蓦骜骖骠骢驱骅骕骁𬴊骣骄验惊驿骤驴骧骥骦骊骉肮髅脏体髌髋发松胡须鬓斗闹哄阋阄郁鬶魉魇鱼鱽𫚉鱾鲀鲁鲂鱿鲄𬶍鲅鲆𫚖𬶋鲌鲉鲏鲇鲐鲍鲋鲊鲒鲘鲞鲕𩽾𬶏𬶐䲟鲖鲔鲛鲑鲜鲓鲪𩾃鲝鲧鲠鲩鲤鲨鲬鲻鲯鲭鲞鲷鲴鲱鲵鲲鲳鲸鲮鲰鲇鲺鳀𬶟鲫鳊鳈鲗鳂䲠鲽鳇𬶠䲡鳅鲾鳄鳆鳃鳁鳒鳑鳋鲥𫚕鳏䲢鳎鳐鳍鳁鲢鳌鳓鳘𬶭鲦鲣鲹鳗鳛鳔𬶨鳉鳙𩾌鳕鳖鳟鳝鳜鳞鲟𬶮鲼鲎鲙鳣鳡鳢鲿鲚鳠𫚭鳄鲈鲡鸟凫鸠凫鸤凤鸣鸢䴓鸩鸨鸦鸰鸵鸳鸲鸮鸱鸪鸯鸭鸸鸹鸻䴕鸿鸽䴔鸺鸼𬷕鹀鹃鹆鹁鹈鹅𫛭鹄鹉鹌鹏鹐鹎雕鹊鹓鹍䴖鸫鹑鹒鹋鹙鹕鹗𬸘鹖鹛鹜䴗鸧莺𬸣鹟鹤鹠鹡鹘鹣鹚鹚鹢鹞鸡䴘鹝鹧鹥鸥鸷鹨𬸦鸶鹪鹔𬸪鹩鹫鹇鹇鹬鹰鹭鸴㶉鹯䴙鹱鹲𬸚鸬鹴鹦鹳鹂鸾卤咸鹾碱盐丽麦麸面面𤿲曲𪎌曲面么么黄黉点党黪霉黡黩黾鼋鼌鼍冬鼹齐斋赍齑齿龀龁龂𬹼龅龇龃龆龄出龈啮龊龉𬺈𫠜龋腭龌𬺓龙厐庞䶮龚龛龟䜤鿒击战关黑剑龙归转樱铁驿经图气传团对广应从德惠恶戏拔择据举揭摇斋晓乐样权步岁泽净涩泷烧牺兽发碎稻稳总绳纤听脑脏药藏霸觉观译读让边迟乡酿释炼险隐邻灵赖显骚验髓鸡龄咒回围卖变实宽专岩厅弹恼怀拂拜齐历检齿每溪濑猎叠县穗绘续纵舍艺庄萤丰赞轻钱陷杂盐娘龟两乘亚佛假价儿圆处剩效劝单严收营压垒坏姬巢带废户扩摄晚曾荣栈欢冰泪济渴焰瘦窗粹肃继绣蜡蝇矿斗隶面默'; -- lint-ok 字表
  k text; m text[]; n text;
begin
  k := lower(normalize(regexp_replace(normalize(coalesce(p_text, ''), NFKD), '[\u0300-\u036F]', '', 'g'), NFKC));
  k := regexp_replace(translate(k, c_from, c_to), '[\u0001-\u002F\u003A-\u0040\u005B-\u0060\u007B-\u00BF\u00D7\u00F7\u02B0-\u036F\u2000-\u2BFF\u2E00-\u2E7F\u3000-\u3004\u3008-\u3020\u3030-\u3036\u303D-\u303F\u30FB\uE000-\uF8FF\uFE00-\uFE6F\uFF00-\uFF0F\uFF1A-\uFF20\uFF3B-\uFF40\uFF5B-\uFF65\U0001F000-\U0001FAFF\U000E0000-\U000E01EF]+', '', 'g');
  m := regexp_match(k, '^(.+?)(?:第([0-9]{1,2}|[一二三四五六七八九十])[季期部]|season([0-9]{1,2})|([0-9]{1,2})(?:st|nd|rd|th)season|([0-9]{1,2})期|s([2-9]|1[0-9]))$');
  if m is not null then
    n := coalesce(m[2], m[3], m[4], m[5], m[6]);
    n := coalesce(nullif(strpos('一二三四五六七八九十', n), 0)::text, n);
    k := m[1] || case when n::integer = 1 then '' else 's' || n::integer end;   -- 「第一季」和沒寫季數的算同一部
  end if;
  if char_length(k) > 2 then k := regexp_replace(k, '[の之的]', '', 'g'); end if;
  return left(coalesce(nullif(k, ''), btrim(lower(coalesce(p_text, '')))), 80);
end $$;
-- 名字加上別名（用 / 分開）全部的寫法，第一個是名字本身
create or replace function public.warmth_link__title_keys(p_title text, p_alt text) returns text[]
language sql immutable security definer set search_path = '' as $$
  select coalesce(array_agg(k order by i), '{}') from (
    select k, min(i) i from (
      select public.warmth_link__title_key(x) k, i from unnest(array[p_title] || regexp_split_to_array(   -- 英文裡的斜線（Fate/stay night）不切
        regexp_replace(regexp_replace(coalesce(p_alt, ''), '([^\x01-\x7F])/', '\1 / ', 'g'), '/([^\x01-\x7F])', ' / \1', 'g'), '\s+/\s+|\s*[／|｜]\s*')) with ordinality u(x, i) where btrim(coalesce(x, '')) <> '' limit 8) a
    where k <> '' group by k) b
$$;

/* ---------- 資料表 ---------- */
create table if not exists public.warmth_link_libraries (
  user_id uuid primary key references public.warmth_link_profiles(id) on delete cascade,
  rev bigint not null default 0,            -- 每寫一部加一
  floor bigint not null default 0,          -- 已經清掉的刪除紀錄裡最大的 rev：比它舊的裝置要整份重拿
  who text not null default 'friends' check (who in ('all', 'friends', 'tags', 'except', 'me')),
  tags uuid[] not null default '{}', people uuid[] not null default '{}',
  archive jsonb not null default '{}' check (octet_length(archive::text) <= 6000),   -- 興趣檔案：標題、開頭那句、收起來的段落、誰看得到
  updated_at timestamptz not null default now()
);
create table if not exists public.warmth_link_works (
  id uuid primary key,                      -- 手機先編好的編號：重送不會變兩部
  user_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  rev bigint not null,
  title text not null check (char_length(title) between 1 and 120),
  alt text not null default '' check (char_length(alt) <= 240),
  keys text[] not null default '{}',
  kind text not null default 'other' check (kind in ('anime', 'manga', 'novel', 'series', 'film', 'game', 'drama', 'music', 'other')),
  year smallint check (year between 1800 and 2200),
  creator text not null default '' check (char_length(creator) <= 80),
  state text not null default 'want' check (state in ('want', 'doing', 'done', 'hold', 'drop')),
  progress numeric(7,1) not null default 0 check (progress between 0 and 99999),
  total numeric(7,1) check (total > 0 and total <= 99999),
  unit text not null default 'ep' check (unit in ('ep', 'ch', 'vol', 'sec', 'page', 'hour', 'custom')),
  unit_name text not null default '' check (char_length(unit_name) <= 6),
  rating smallint check (rating between 0 and 10),          -- 半顆星一格，10＝五顆
  started text not null default '' check (started ~ '^$|^\d{4}(-\d{2}(-\d{2})?)?$'),    -- 記得多少寫多少：2024、2024-03、2024-03-12
  finished text not null default '' check (finished ~ '^$|^\d{4}(-\d{2}(-\d{2})?)?$'),
  again smallint not null default 0 check (again between 0 and 999),                    -- 重看了幾次
  tags text[] not null default '{}', roles jsonb not null default '[]' check (octet_length(roles::text) <= 4000),
  link text not null default '' check (char_length(link) <= 300),
  say text not null default '' check (char_length(say) <= 300),                          -- 一句短評
  cover uuid, art integer not null default 0 check (art between 0 and 4095),             -- 沒有照片時用哪一種排字封面；0＝依名字自動
  private boolean not null default false,
  batch uuid,                               -- 哪一次匯入帶進來的：整批復原用
  added_at timestamptz not null default now(), moved_at timestamptz not null default now(), gone_at timestamptz
);
create index if not exists warmth_link_works_rev on public.warmth_link_works (user_id, rev);
create index if not exists warmth_link_works_key on public.warmth_link_works (user_id, (keys[1])) where gone_at is null;
create index if not exists warmth_link_works_keys on public.warmth_link_works using gin (keys) where gone_at is null and not private;
create index if not exists warmth_link_works_batch on public.warmth_link_works (batch) where batch is not null;
create index if not exists warmth_link_works_gone on public.warmth_link_works (user_id, gone_at) where gone_at is not null;

create table if not exists public.warmth_link_work_notes (
  id uuid primary key,
  work uuid not null references public.warmth_link_works(id) on delete cascade,
  user_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  day date not null, n numeric(7,1),        -- 哪一天、那時候看到哪裡
  body text not null check (char_length(body) between 1 and 1000),
  spoiler boolean not null default false,
  open boolean not null default false,      -- 看得到這部作品的人也看得到這一筆；預設只有自己
  at timestamptz not null default now(), edited_at timestamptz
);
create index if not exists warmth_link_work_notes_work on public.warmth_link_work_notes (work, day desc, at desc);
create index if not exists warmth_link_work_notes_user on public.warmth_link_work_notes (user_id);

create table if not exists public.warmth_link_work_batches (
  id uuid primary key,
  user_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  source text not null default '' check (char_length(source) <= 40),
  before jsonb not null default '[]' check (octet_length(before::text) <= 3000000),       -- 併進去的那幾部原來的樣子
  at timestamptz not null default now()
);
create index if not exists warmth_link_work_batches_user on public.warmth_link_work_batches (user_id, at desc);

create table if not exists public.warmth_link_lists (
  id uuid primary key,
  user_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  code text unique check (code ~ '^[2-9A-HJ-NP-Z]{10}$'),                               -- 連結：拿到的人都打得開；null＝沒有開
  title text not null check (char_length(title) between 1 and 40),
  intro text not null default '' check (char_length(intro) <= 400),
  style smallint not null default 0 check (style between 0 and 5), ink smallint not null default 0 check (ink between 0 and 31),
  who text not null default 'friends' check (who in ('all', 'friends', 'tags', 'except', 'me')),
  tags uuid[] not null default '{}', people uuid[] not null default '{}',
  from_list uuid references public.warmth_link_lists(id) on delete set null, from_user uuid references public.warmth_link_profiles(id) on delete set null,
  ver integer not null default 1,
  hidden_at timestamptz,                    -- 被三個人檢舉，先收起來等人看
  gone_at timestamptz, at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists warmth_link_lists_user on public.warmth_link_lists (user_id, updated_at desc);
create table if not exists public.warmth_link_list_items (
  id uuid primary key,
  list uuid not null references public.warmth_link_lists(id) on delete cascade,
  pos integer not null,
  work uuid references public.warmth_link_works(id) on delete set null,                  -- 還在坑單裡：跟著它更新；刪掉之後用下面留的樣子
  hid boolean not null default false,                                                    -- 那部作品設成只有自己（刪掉以後也記得）
  title text not null check (char_length(title) between 1 and 120), alt text not null default '' check (char_length(alt) <= 240),
  keys text[] not null default '{}', kind text not null default 'other', year smallint, creator text not null default '' check (char_length(creator) <= 80),
  cover uuid, art integer not null default 0,
  line text not null default '' check (char_length(line) <= 140)
);
create index if not exists warmth_link_list_items_list on public.warmth_link_list_items (list, pos);
create index if not exists warmth_link_list_items_work on public.warmth_link_list_items (work) where work is not null;
create table if not exists public.warmth_link_list_likes (
  list uuid not null references public.warmth_link_lists(id) on delete cascade,
  user_id uuid not null references public.warmth_link_profiles(id) on delete cascade,
  at timestamptz not null default now(), primary key (list, user_id)
);
create index if not exists warmth_link_list_likes_user on public.warmth_link_list_likes (user_id);
-- 本人親手傳進某個聊天室的作品、清單：那個聊天室的成員點卡片打得開，不管坑單平常給誰看
create table if not exists public.warmth_link_library_shares (
  room_id uuid not null references public.warmth_link_rooms(id) on delete cascade,
  work uuid references public.warmth_link_works(id) on delete cascade, list uuid references public.warmth_link_lists(id) on delete cascade,
  at timestamptz not null default now(), check ((work is null) <> (list is null))
);
create unique index if not exists warmth_link_library_shares_work on public.warmth_link_library_shares (work, room_id) where work is not null;
create unique index if not exists warmth_link_library_shares_list on public.warmth_link_library_shares (list, room_id) where list is not null;

/* ---------- 小工具 ---------- */
create or replace function public.warmth_link__work_num(p jsonb, p_key text, p_min numeric, p_max numeric) returns numeric
language sql immutable security definer set search_path = '' as $$
  select case when jsonb_typeof(p -> p_key) = 'number' then (select case when x between p_min and p_max then x end from (select round((p ->> p_key)::numeric, 1) x) q) end
$$;
-- 只收真的有的日子：2024、2024-03、2024-03-12，其他當作沒寫
create or replace function public.warmth_link__work_day(p_text text) returns text
language plpgsql immutable security definer set search_path = '' as $$
begin
  if coalesce(p_text, '') !~ '^(1[89]|20|21)\d{2}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$' then return ''; end if;
  if char_length(p_text) = 10 then perform make_date(left(p_text, 4)::integer, substr(p_text, 6, 2)::integer, right(p_text, 2)::integer); end if;
  return p_text;
exception when others then return left(p_text, 7);   -- 2 月 30 日：留下年和月
end $$;
create or replace function public.warmth_link__library_ids(p jsonb, p_max integer) returns uuid[]
language sql immutable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct x::uuid), '{}') from (select x from jsonb_array_elements_text(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end) x where x ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' limit p_max) q
$$;
-- 我的坑單那一列（沒有就建一列）並且鎖住：同一個人兩台裝置同時寫，rev 還是一個接一個
create or replace function public.warmth_link__library_mine(p_me uuid) returns public.warmth_link_libraries
language plpgsql volatile security definer set search_path = '' as $$
declare l public.warmth_link_libraries;
begin
  insert into public.warmth_link_libraries(user_id) values (p_me) on conflict do nothing;
  select * into l from public.warmth_link_libraries where user_id = p_me for update;
  return l;
end $$;

/* ---------- 誰看得到 ---------- */
create or replace function public.warmth_link__library_open(p_me uuid, p_owner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.warmth_link__sees(p_me, p_owner, coalesce(l.who, 'friends'), l.tags, l.people) from (select 1) x left join public.warmth_link_libraries l on l.user_id = p_owner
$$;
-- 興趣檔案另外選給誰看（一開始只有自己）
create or replace function public.warmth_link__archive_open(p_me uuid, p_owner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_me = p_owner or coalesce((select public.warmth_link__sees(p_me, p_owner, coalesce(l.archive ->> 'who', 'me'), public.warmth_link__library_ids(l.archive -> 'tags', 50), public.warmth_link__library_ids(l.archive -> 'people', 300)) from public.warmth_link_libraries l where l.user_id = p_owner), false)
$$;
create or replace function public.warmth_link__work_open(p_me uuid, w public.warmth_link_works) returns boolean
language sql stable security definer set search_path = '' as $$
  select w.id is not null and w.gone_at is null and (w.user_id = p_me or (not w.private and (public.warmth_link__library_open(p_me, w.user_id)
    or (not public.warmth_link__is_blocked(p_me, w.user_id) and exists (select from public.warmth_link_library_shares s join public.warmth_link_members m on m.room_id = s.room_id and m.user_id = p_me where s.work = w.id)))))
$$;
-- 有連結的人都打得開；保護中的帳號，連結只對好友有用
create or replace function public.warmth_link__list_open(p_me uuid, l public.warmth_link_lists, p_code text default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select l.id is not null and l.gone_at is null and (l.user_id = p_me or (l.hidden_at is null and not public.warmth_link__is_blocked(p_me, l.user_id) and (
    public.warmth_link__sees(p_me, l.user_id, l.who, l.tags, l.people)
    or (l.code is not null and l.code = upper(p_code) and (not public.warmth_link__minor(l.user_id) or public.warmth_link__is_friend(l.user_id, p_me)))
    or exists (select from public.warmth_link_library_shares s join public.warmth_link_members m on m.room_id = s.room_id and m.user_id = p_me where s.list = l.id))))
$$;

/* ---------- 給畫面的樣子 ---------- */
-- 自己看的有全部欄位；給別人的不帶「只有自己」、匯入批次這些。空的欄位不送，一千部也不會太大
create or replace function public.warmth_link__work_json(w public.warmth_link_works, p_mine boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', w.id, 'title', w.title, 'alt', nullif(w.alt, ''), 'kind', w.kind, 'year', w.year, 'creator', nullif(w.creator, ''), 'state', w.state,
      'progress', nullif(w.progress, 0), 'total', w.total, 'unit', w.unit, 'unit_name', nullif(w.unit_name, ''), 'rating', w.rating, 'started', nullif(w.started, ''), 'finished', nullif(w.finished, ''),
      'again', nullif(w.again, 0), 'tags', nullif(to_jsonb(w.tags), '[]'::jsonb), 'roles', nullif(w.roles, '[]'::jsonb), 'link', nullif(w.link, ''), 'say', nullif(w.say, ''), 'cover', w.cover, 'art', nullif(w.art, 0), 'moved', w.moved_at, 'added', w.added_at)
    || case when p_mine then jsonb_build_object('rev', w.rev, 'private', nullif(w.private, false), 'notes', (select nullif(count(*), 0) from public.warmth_link_work_notes n where n.work = w.id)) else '{}'::jsonb end)
$$;
-- 一張小卡要的：封面、名字、進度
create or replace function public.warmth_link__work_brief(w public.warmth_link_works) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', w.id, 'title', w.title, 'kind', w.kind, 'year', w.year, 'creator', nullif(w.creator, ''), 'state', w.state, 'progress', nullif(w.progress, 0), 'total', w.total, 'unit', w.unit, 'unit_name', nullif(w.unit_name, ''),
    'rating', w.rating, 'again', nullif(w.again, 0), 'started', nullif(w.started, ''), 'finished', nullif(w.finished, ''), 'cover', w.cover, 'art', nullif(w.art, 0)))
$$;
create or replace function public.warmth_link__work_sub(w public.warmth_link_works) returns text
language sql stable security definer set search_path = '' as $$
  select left((select x from unnest(array['動畫', '漫畫', '小說', '影集', '電影', '遊戲', '廣播劇', '音樂', '作品'], array['anime', 'manga', 'novel', 'series', 'film', 'game', 'drama', 'music', 'other']) u(x, k) where k = w.kind)
    || case w.state
      when 'want' then '，' || case when w.kind = 'game' then '想玩' when w.kind in ('music', 'drama') then '想聽' else '想看' end
      when 'doing' then case when w.progress > 0 then '，' || case when w.unit in ('hour', 'custom') then '已經 ' else '到第 ' end || trim_scale(w.progress) || ' ' || u.n else '，' || case when w.kind = 'game' then '在玩' when w.kind in ('music', 'drama') then '在聽' else '在看' end end
      when 'done' then '，' || case when w.kind = 'game' then '玩完了' when w.kind in ('music', 'drama') then '聽完了' else '看完了' end || case when w.rating > 0 then '，' || trim_scale(w.rating / 2.0) || ' 顆星' else '' end
      when 'hold' then '，先放著' else '，沒有看完' end, 80)
  from (select case w.unit when 'ep' then '集' when 'ch' then '話' when 'vol' then '卷' when 'sec' then '章' when 'page' then '頁' when 'hour' then '小時' else coalesce(nullif(w.unit_name, ''), '格') end n) u
$$;
-- 清單的封面和前幾項；別人看的時候只算看得到的
create or replace function public.warmth_link__list_json(l public.warmth_link_lists, p_me uuid, p_first integer default 5) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', l.id, 'title', l.title, 'intro', nullif(l.intro, ''), 'style', l.style, 'ink', l.ink, 'ver', l.ver, 'updated', l.updated_at,
      'n', (select count(*) from public.warmth_link_list_items i left join public.warmth_link_works w on w.id = i.work and w.gone_at is null where i.list = l.id and (l.user_id = p_me or not coalesce(w.private, i.hid))),
      'likes', (select nullif(count(*), 0) from public.warmth_link_list_likes k where k.list = l.id and not public.warmth_link__is_blocked(k.user_id, l.user_id)),
      'first', (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('title', x.title, 'kind', x.kind, 'cover', x.cover, 'art', nullif(x.art, 0), 'line', nullif(x.line, ''))) order by x.pos) from (
        select i.pos, coalesce(w.title, i.title) title, coalesce(w.kind, i.kind) kind, coalesce(w.cover, i.cover) cover, coalesce(w.art, i.art) art, i.line
          from public.warmth_link_list_items i left join public.warmth_link_works w on w.id = i.work and w.gone_at is null
         where i.list = l.id and (l.user_id = p_me or not coalesce(w.private, i.hid)) order by i.pos limit p_first) x))
    || case when l.user_id = p_me then jsonb_build_object('who', l.who, 'tags', to_jsonb(l.tags), 'people', to_jsonb(l.people), 'code', l.code, 'hidden', nullif(l.hidden_at is not null, false)) else '{}'::jsonb end)
$$;

/* ---------- 存作品 ---------- */
-- 只改有給的欄位（給 null＝清掉）。數字、日期、分類寫錯的當作沒寫：匯入兩百部不會因為一格就整批失敗
create or replace function public.warmth_link__work_patch(w public.warmth_link_works, p jsonb) returns public.warmth_link_works
language plpgsql stable security definer set search_path = '' as $$
declare x text;
begin
  if p ? 'title' then x := public.warmth_link__line(p ->> 'title', 120); if x <> '' then w.title := x; end if; end if;
  if p ? 'alt' then w.alt := public.warmth_link__line(p ->> 'alt', 240); end if;
  if p ? 'title' or p ? 'alt' then w.keys := public.warmth_link__title_keys(w.title, w.alt); end if;
  if p ->> 'kind' in ('anime', 'manga', 'novel', 'series', 'film', 'game', 'drama', 'music', 'other') then w.kind := p ->> 'kind'; end if;
  if p ? 'year' then w.year := public.warmth_link__int(p, 'year', 1800, 2200); end if;
  if p ? 'creator' then w.creator := public.warmth_link__line(p ->> 'creator', 80); end if;
  if p ->> 'state' in ('want', 'doing', 'done', 'hold', 'drop') then w.state := p ->> 'state'; end if;
  if p ? 'progress' then w.progress := coalesce(public.warmth_link__work_num(p, 'progress', 0, 99999), 0); end if;
  if p ? 'total' then w.total := nullif(public.warmth_link__work_num(p, 'total', 0, 99999), 0); end if;
  if p ->> 'unit' in ('ep', 'ch', 'vol', 'sec', 'page', 'hour', 'custom') then w.unit := p ->> 'unit'; end if;
  if p ? 'unit_name' then w.unit_name := public.warmth_link__line(p ->> 'unit_name', 6); end if;
  if p ? 'rating' then w.rating := public.warmth_link__int(p, 'rating', 0, 10); end if;
  if p ? 'started' then w.started := public.warmth_link__work_day(p ->> 'started'); end if;
  if p ? 'finished' then w.finished := public.warmth_link__work_day(p ->> 'finished'); end if;
  if p ? 'again' then w.again := coalesce(public.warmth_link__int(p, 'again', 0, 999), 0); end if;
  if p ? 'tags' then
    select coalesce(array_agg(t order by i), '{}') into w.tags from (select t, min(i) i from (
      select public.warmth_link__line(ltrim(v, '#＃ '), 16) t, i from jsonb_array_elements_text(case when jsonb_typeof(p -> 'tags') = 'array' then p -> 'tags' else '[]'::jsonb end) with ordinality u(v, i)) a where t <> '' group by t order by min(i) limit 12) b;
  end if;
  if p ? 'roles' then   -- 推角：有編號的可以點進圖鑑，沒有的只是名字
    select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', case when v ->> 'id' ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$' then v ->> 'id' end, 'name', public.warmth_link__line(v ->> 'name', 24))) order by i), '[]'::jsonb) into w.roles
      from jsonb_array_elements(case when jsonb_typeof(p -> 'roles') = 'array' then p -> 'roles' else '[]'::jsonb end) with ordinality u(v, i) where i <= 12 and jsonb_typeof(v) = 'object' and public.warmth_link__line(v ->> 'name', 24) <> '';
  end if;
  if p ? 'link' then x := btrim(coalesce(p ->> 'link', '')); w.link := case when char_length(x) <= 300 and x ~* '^https?://[^\s<>"'']{3,}$' then x else '' end; end if;
  if p ? 'say' then w.say := public.warmth_link__line(p ->> 'say', 300); end if;
  if p ? 'cover' then w.cover := case when p ->> 'cover' ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$' then (p ->> 'cover')::uuid end; end if;
  if p ? 'art' then w.art := coalesce(public.warmth_link__int(p, 'art', 0, 4095), 0); end if;
  if p ? 'private' then w.private := coalesce(p ->> 'private' = 'true', false); end if;
  if w.total is not null and w.progress > w.total then w.progress := w.total; end if;
  return w;
end $$;
create or replace function public.warmth_link__work_store(w public.warmth_link_works) returns void
language sql volatile security definer set search_path = '' as $$
  insert into public.warmth_link_works select w.*
  on conflict (id) do update set rev = excluded.rev, title = excluded.title, alt = excluded.alt, keys = excluded.keys, kind = excluded.kind, year = excluded.year, creator = excluded.creator, state = excluded.state,
    progress = excluded.progress, total = excluded.total, unit = excluded.unit, unit_name = excluded.unit_name, rating = excluded.rating, started = excluded.started, finished = excluded.finished, again = excluded.again,
    tags = excluded.tags, roles = excluded.roles, link = excluded.link, say = excluded.say, cover = excluded.cover, art = excluded.art, private = excluded.private, batch = excluded.batch, moved_at = excluded.moved_at, gone_at = excluded.gone_at;
  -- 清單裡的那一項跟著記：改成只有自己，別人的畫面上馬上沒有它
  update public.warmth_link_list_items i set hid = w.private where i.work = w.id and i.hid <> w.private;
$$;
-- 刪掉超過 30 天的真的清掉（連同封面的使用紀錄），順手記下 floor
create or replace function public.warmth_link__library_sweep(p_me uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare x record; top bigint := 0;
begin
  for x in delete from public.warmth_link_works where user_id = p_me and gone_at < now() - interval '30 days' returning id, rev, cover loop
    top := greatest(top, x.rev); if x.cover is not null then perform public.warmth_link__media_use(p_me, 'work:' || x.id, '{}'); end if;
  end loop;
  if top > 0 then update public.warmth_link_libraries set floor = greatest(floor, top) where user_id = p_me; end if;
  delete from public.warmth_link_lists where user_id = p_me and gone_at < now() - interval '30 days';
end $$;

-- p_items：[{ id, …只放要改的欄位 }]，一次最多 200 部；沒有的編號就新增（要有 title）。
-- p_batch：匯入。同名同類的已經有了就不再加一部（回在 same 裡），除非那一項帶 dup:true；整批可以用 works_undo 復原
create or replace function public.warmth_link_works_put(p_items jsonb, p_batch uuid default null, p_source text default '') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); lib public.warmth_link_libraries; it jsonb; w public.warmth_link_works; old public.warmth_link_works; none public.warmth_link_works;
  vid uuid; twin uuid; n integer; fresh boolean; ids uuid[] := '{}'; same jsonb := '[]'; was jsonb; olds jsonb := '[]'; b public.warmth_link_work_batches; good uuid[];
begin
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'LINK_BAD: 沒有要存的作品'; end if;
  if jsonb_array_length(p_items) > 200 or octet_length(p_items::text) > 800000 then raise exception 'LINK_TOO_BIG: 一次最多存 200 部，分幾次加'; end if;
  perform public.warmth_link__hit(me, 'works', 1200, interval '1 hour', '記得太快了，休息幾分鐘再繼續');
  lib := public.warmth_link__library_mine(me);
  if p_batch is not null then
    insert into public.warmth_link_work_batches(id, user_id, source) values (p_batch, me, public.warmth_link__line(p_source, 40)) on conflict do nothing;
    select * into b from public.warmth_link_work_batches where id = p_batch for update; if b.user_id <> me then raise exception 'LINK_BAD: 匯入編號衝突，重新來一次'; end if;
    delete from public.warmth_link_work_batches where user_id = me and id not in (select id from public.warmth_link_work_batches where user_id = me order by at desc limit 20);
  end if;
  select count(*) into n from public.warmth_link_works where user_id = me and gone_at is null;
  for it in select x from jsonb_array_elements(p_items) x loop
    if jsonb_typeof(it) is distinct from 'object' or coalesce(it ->> 'id', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'LINK_BAD: 作品的編號不對，重新打開這一頁再試'; end if;
    vid := (it ->> 'id')::uuid; old := none; select * into old from public.warmth_link_works where id = vid for update; fresh := old.id is null;
    if not fresh and old.user_id <> me then raise exception 'LINK_BAD: 作品的編號不對，重新打開這一頁再試'; end if;
    if not fresh and old.gone_at is not null then ids := ids || vid; continue; end if;   -- 別台已經刪掉：不把它改活，回給這台知道
    if fresh then
      if public.warmth_link__line(it ->> 'title', 120) = '' then raise exception 'LINK_BAD: 還沒寫作品名'; end if;
      w := none; w.id := vid; w.user_id := me; w.alt := ''; w.keys := '{}'; w.kind := 'other'; w.creator := ''; w.state := 'want'; w.progress := 0; w.unit := 'ep'; w.unit_name := ''; w.started := ''; w.finished := ''; w.again := 0;
      w.tags := '{}'; w.roles := '[]'; w.link := ''; w.say := ''; w.art := 0; w.private := false; w.batch := p_batch; w.added_at := now(); w.moved_at := now();
    else w := old; end if;
    w := public.warmth_link__work_patch(w, it);
    if fresh then
      if p_batch is not null and it ->> 'dup' is distinct from 'true' then
        select x.id into twin from public.warmth_link_works x where x.user_id = me and x.gone_at is null and x.keys[1] = w.keys[1] and x.kind = w.kind limit 1;
        if twin is not null then same := same || jsonb_build_object('id', vid, 'as', twin); continue; end if;
      end if;
      n := n + 1; if n > 3000 then raise exception 'LINK_LIMIT: 坑單最多放 3000 部，先整理掉一些再加'; end if;
      if w.state = 'done' and w.total is not null and not it ? 'progress' then w.progress := w.total; end if;
      if char_length(w.finished) = 10 and w.finished::date <= current_date then w.moved_at := w.finished::date + interval '12 hours'; elsif w.state <> 'doing' and p_batch is not null then w.moved_at := now() - interval '1 day'; end if;   -- 匯入的舊紀錄不會擠到最前面
      if public.warmth_link__work_day(it ->> 'added') ~ '^\d{4}-\d{2}-\d{2}$' then w.added_at := least(now(), (it ->> 'added')::date + interval '12 hours'); end if;
    elsif w.state is distinct from old.state or w.progress is distinct from old.progress then w.moved_at := now(); end if;
    if w.cover is distinct from old.cover then
      good := public.warmth_link__media_use(me, 'work:' || vid, case when w.cover is null then '{}'::uuid[] else array[w.cover] end);
      if w.cover is not null and coalesce(cardinality(good), 0) = 0 then w.cover := null; end if;
    end if;
    if not fresh and p_batch is not null and not exists (select from jsonb_array_elements(b.before || olds) x where x ->> 'id' = vid::text) then
      select jsonb_object_agg(o.key, o.value) into was from jsonb_each(to_jsonb(old)) o where o.value is distinct from (to_jsonb(w) -> o.key);
      if was is not null then olds := olds || jsonb_build_object('id', vid, 'was', was); end if;
    end if;
    lib.rev := lib.rev + 1; w.rev := lib.rev; perform public.warmth_link__work_store(w); ids := ids || vid;
  end loop;
  if p_batch is not null and olds <> '[]' then update public.warmth_link_work_batches set before = before || olds where id = p_batch; end if;
  update public.warmth_link_libraries set rev = lib.rev, updated_at = now() where user_id = me;
  perform public.warmth_link__library_sweep(me); perform public.warmth_link__wake(array[me], 'home');
  return jsonb_build_object('rev', lib.rev, 'n', n, 'same', same, 'works', (select coalesce(jsonb_agg(case when x.gone_at is null then public.warmth_link__work_json(x, true) else jsonb_build_object('id', x.id, 'gone', true, 'rev', x.rev) end order by x.rev), '[]'::jsonb) from public.warmth_link_works x where x.id = any (ids)));
end $$;

-- 上次之後變的。第一次（0）拿全部，一頁 500 部；more＝還有，拿回傳的 rev 再叫一次並帶 p_all。reset＝太久沒來，這台的舊資料整份丟掉
create or replace function public.warmth_link_works(p_since bigint default 0, p_all boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); lib public.warmth_link_libraries; since bigint := greatest(coalesce(p_since, 0), 0); again boolean; out jsonb; n integer; last bigint;
begin
  select * into lib from public.warmth_link_libraries where user_id = me;
  again := since > 0 and not coalesce(p_all, false) and (since < coalesce(lib.floor, 0) or since > coalesce(lib.rev, 0)); if again then since := 0; end if;
  select coalesce(jsonb_agg(j order by r) filter (where i <= 500), '[]'::jsonb), count(*), max(r) filter (where i <= 500) into out, n, last from (
    select w.rev r, row_number() over (order by w.rev) i, case when w.gone_at is null then public.warmth_link__work_json(w, true) else jsonb_build_object('id', w.id, 'gone', true, 'rev', w.rev) end j
      from public.warmth_link_works w where w.user_id = me and w.rev > since and (since > 0 or w.gone_at is null) order by w.rev limit 501) x;
  return jsonb_build_object('rev', case when n > 500 then last else coalesce(lib.rev, 0) end, 'more', n > 500, 'reset', again, 'works', out,
    'shelf', jsonb_build_object('who', coalesce(lib.who, 'friends'), 'tags', to_jsonb(coalesce(lib.tags, '{}')), 'people', to_jsonb(coalesce(lib.people, '{}'))));
end $$;

-- 刪掉（p_undo＝放回來）。清單裡留著它最後的樣子；三十天內都放得回來
create or replace function public.warmth_link_work_drop(p_ids uuid[], p_undo boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); lib public.warmth_link_libraries; w public.warmth_link_works; n integer := 0; live integer;
begin
  if coalesce(cardinality(p_ids), 0) = 0 then raise exception 'LINK_BAD: 沒有選作品'; end if;
  if cardinality(p_ids) > 3000 then raise exception 'LINK_TOO_BIG: 一次選太多了'; end if;
  perform public.warmth_link__hit(me, 'work_drop', 120, interval '1 hour', '動得太快了，休息幾分鐘再繼續');
  lib := public.warmth_link__library_mine(me); select count(*) into live from public.warmth_link_works where user_id = me and gone_at is null;
  for w in select * from public.warmth_link_works where id = any (p_ids) and user_id = me and (gone_at is null) <> coalesce(p_undo, false) order by rev for update loop
    n := n + 1; lib.rev := lib.rev + 1;
    if coalesce(p_undo, false) then live := live + 1; if live > 3000 then raise exception 'LINK_LIMIT: 坑單最多放 3000 部，先整理掉一些再放回來'; end if;
    else update public.warmth_link_list_items i set title = w.title, alt = w.alt, keys = w.keys, kind = w.kind, year = w.year, creator = w.creator, cover = w.cover, art = w.art, hid = w.private where i.work = w.id; end if;
    update public.warmth_link_works set gone_at = case when coalesce(p_undo, false) then null else now() end, rev = lib.rev where id = w.id;
  end loop;
  update public.warmth_link_libraries set rev = lib.rev, updated_at = now() where user_id = me; perform public.warmth_link__wake(array[me], 'home');
  return jsonb_build_object('n', n, 'rev', lib.rev);
end $$;

-- 整批復原一次匯入：加進來的拿掉，併進去的改回原來的樣子
create or replace function public.warmth_link_works_undo(p_batch uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); lib public.warmth_link_libraries; b public.warmth_link_work_batches; it jsonb; w public.warmth_link_works; ids uuid[]; back integer := 0; gone integer := 0;
begin
  perform public.warmth_link__hit(me, 'work_drop', 120, interval '1 hour', '動得太快了，休息幾分鐘再繼續');
  lib := public.warmth_link__library_mine(me);   -- 和 works_put 同樣的順序上鎖
  select * into b from public.warmth_link_work_batches where id = p_batch and user_id = me for update; if b.id is null then raise exception 'LINK_NOT_FOUND: 這一次匯入已經復原過了'; end if;
  for it in select x from jsonb_array_elements(b.before) x loop
    select * into w from public.warmth_link_works where id = (it ->> 'id')::uuid and user_id = me and gone_at is null for update; if w.id is null then continue; end if;
    w := jsonb_populate_record(w, (it -> 'was') - 'id' - 'user_id' - 'rev'); lib.rev := lib.rev + 1; w.rev := lib.rev; perform public.warmth_link__work_store(w); back := back + 1;
    perform public.warmth_link__media_use(me, 'work:' || w.id, case when w.cover is null then '{}'::uuid[] else array[w.cover] end);
  end loop;
  select array_agg(id order by rev) into ids from public.warmth_link_works where batch = p_batch and user_id = me and gone_at is null;
  update public.warmth_link_works x set gone_at = now(), rev = lib.rev + u.i from unnest(coalesce(ids, '{}')) with ordinality u(id, i) where x.id = u.id;
  gone := coalesce(cardinality(ids), 0); update public.warmth_link_libraries set rev = lib.rev + gone, updated_at = now() where user_id = me;
  delete from public.warmth_link_work_batches where id = p_batch; perform public.warmth_link__wake(array[me], 'home');
  return jsonb_build_object('gone', gone, 'back', back, 'rev', lib.rev + gone);
end $$;
-- 最近幾次匯入：還可以整批復原的
create or replace function public.warmth_link_work_batches() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  return jsonb_build_object('batches', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'source', b.source, 'at', b.at, 'n', b.n, 'back', b.back) order by b.at desc), '[]'::jsonb) from (
    select x.id, x.source, x.at, jsonb_array_length(x.before) back, (select count(*) from public.warmth_link_works w where w.batch = x.id and w.gone_at is null) n
      from public.warmth_link_work_batches x where x.user_id = me and x.at > now() - interval '30 days' order by x.at desc limit 10) b where b.n + b.back > 0));
end $$;

/* ---------- 一部作品 ---------- */
-- 我的：全部、日記、放在哪些清單。別人的（看得到才有）：他的進度、公開的日記，和我自己有沒有這一部
create or replace function public.warmth_link_work(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); w public.warmth_link_works; mine_ boolean;
begin
  select * into w from public.warmth_link_works where id = p_id;
  if not coalesce(public.warmth_link__work_open(me, w), false) then raise exception 'LINK_NOT_FOUND: 找不到這部作品，可能已經刪掉或收起來了'; end if;
  mine_ := w.user_id = me;
  return jsonb_build_object('work', public.warmth_link__work_json(w, mine_), 'mine', mine_, 'owner', case when mine_ then null else public.warmth_link__pj(w.user_id) end,
    'notes', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', n.id, 'day', n.day, 'n', n.n, 'body', n.body, 'spoiler', n.spoiler, 'open', n.open, 'at', n.at)) order by n.day desc, n.at desc), '[]'::jsonb) from (
      select * from public.warmth_link_work_notes where work = w.id and (mine_ or open) order by day desc, at desc limit 300) n),
    'lists', case when mine_ then (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'title', l.title) order by l.updated_at desc), '[]'::jsonb) from public.warmth_link_lists l where l.user_id = me and l.gone_at is null and exists (select from public.warmth_link_list_items i where i.list = l.id and i.work = w.id)) else '[]'::jsonb end,
    'have', case when mine_ then null else (select public.warmth_link__work_json(x, true) from public.warmth_link_works x where x.user_id = me and x.gone_at is null and x.keys && w.keys order by x.kind = w.kind desc, x.moved_at desc limit 1) end,
    -- 朋友也有這部的：他的坑單給我看，而且那一部不是只有他自己
    'friends', (select coalesce(jsonb_agg(public.warmth_link__pj(f.uid) || jsonb_build_object('remark', f.remark, 'work', public.warmth_link__work_brief(f.x)) order by (f.x).state = 'doing' desc, (f.x).moved_at desc), '[]'::jsonb) from (
      select distinct on (x.user_id) x.user_id uid, fr.remark, x from public.warmth_link_friends fr join public.warmth_link_works x on x.user_id = fr.friend_id
       where fr.user_id = me and x.user_id <> w.user_id and x.gone_at is null and not x.private and x.keys && w.keys and public.warmth_link__library_open(me, x.user_id)
       order by x.user_id, x.kind = w.kind desc, x.moved_at desc limit 40) f));
end $$;
create or replace function public.warmth_link_work_note_put(p_work uuid, p_note jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); w public.warmth_link_works; lib public.warmth_link_libraries; vid uuid; txt text; v_day date; v_open boolean := coalesce(p_note ->> 'open' = 'true', false); x public.warmth_link_work_notes;
begin
  select * into w from public.warmth_link_works where id = p_work and user_id = me and gone_at is null; if w.id is null then raise exception 'LINK_NOT_FOUND: 找不到這部作品，可能已經刪掉了'; end if;
  if coalesce(p_note ->> 'id', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'LINK_BAD: 這一筆的編號不對，重新打開再試'; end if;
  vid := (p_note ->> 'id')::uuid; txt := btrim(regexp_replace(coalesce(p_note ->> 'body', ''), '[\x01-\x08\x0B-\x1F\x7F]+', ' ', 'g'));
  if txt = '' then raise exception 'LINK_BAD: 還沒寫字'; end if; if char_length(txt) > 1000 then raise exception 'LINK_TOO_BIG: 一筆最多 1000 字'; end if;
  if v_open then perform public.warmth_link__safe(txt); end if;
  perform public.warmth_link__hit(me, 'work_note', 200, interval '1 hour', '寫得太快了，休息一下再繼續');
  v_day := case when char_length(public.warmth_link__work_day(p_note ->> 'day')) = 10 then public.warmth_link__work_day(p_note ->> 'day')::date else current_date end;
  lib := public.warmth_link__library_mine(me);
  select * into x from public.warmth_link_work_notes where id = vid; if x.id is not null and (x.user_id <> me or x.work <> p_work) then raise exception 'LINK_BAD: 這一筆的編號不對，重新打開再試'; end if;
  if x.id is null and ((select count(*) from public.warmth_link_work_notes where work = p_work) >= 300 or (select count(*) from public.warmth_link_work_notes where user_id = me) >= 6000) then raise exception 'LINK_LIMIT: 日記已經寫滿了，刪掉幾筆再寫'; end if;
  insert into public.warmth_link_work_notes(id, work, user_id, day, n, body, spoiler, open) values (vid, p_work, me, v_day, public.warmth_link__work_num(p_note, 'n', 0, 99999), txt, coalesce(p_note ->> 'spoiler' = 'true', false), v_open)
    on conflict (id) do update set day = excluded.day, n = excluded.n, body = excluded.body, spoiler = excluded.spoiler, open = excluded.open, edited_at = now() returning * into x;
  update public.warmth_link_works set rev = lib.rev + 1 where id = p_work; update public.warmth_link_libraries set rev = lib.rev + 1, updated_at = now() where user_id = me;
  perform public.warmth_link__wake(array[me], 'home');
  return jsonb_strip_nulls(jsonb_build_object('id', x.id, 'day', x.day, 'n', x.n, 'body', x.body, 'spoiler', x.spoiler, 'open', x.open, 'at', x.at));
end $$;
create or replace function public.warmth_link_work_note_drop(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); v_work uuid; lib public.warmth_link_libraries;
begin
  lib := public.warmth_link__library_mine(me);
  delete from public.warmth_link_work_notes where id = p_id and user_id = me returning work into v_work;
  if v_work is not null then update public.warmth_link_works set rev = lib.rev + 1 where id = v_work; update public.warmth_link_libraries set rev = lib.rev + 1, updated_at = now() where user_id = me; perform public.warmth_link__wake(array[me], 'home'); end if;
  return jsonb_build_object('gone', v_work is not null);
end $$;

/* ---------- 整份坑單：設定、給別人看 ---------- */
-- p_set：{ who, tags, people } 整份坑單誰看得到；{ archive:{ title, line, off:[], paper, who, tags, people } } 興趣檔案
create or replace function public.warmth_link_library_set(p_set jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); l public.warmth_link_libraries; a jsonb := p_set -> 'archive'; o jsonb;
begin
  if jsonb_typeof(p_set) is distinct from 'object' then raise exception 'LINK_BAD: 沒有要改的設定'; end if;
  perform public.warmth_link__hit(me, 'library_set', 120, interval '1 hour', '改得太快了，等一下再試'); l := public.warmth_link__library_mine(me);
  if p_set ->> 'who' in ('all', 'friends', 'tags', 'except', 'me') then
    l.who := p_set ->> 'who'; l.tags := public.warmth_link__library_ids(p_set -> 'tags', 50); l.people := public.warmth_link__library_ids(p_set -> 'people', 300);
  end if;
  if jsonb_typeof(a) = 'object' then
    perform public.warmth_link__safe(coalesce(a ->> 'title', '') || ' ' || coalesce(a ->> 'line', '')); o := l.archive;
    if a ? 'title' then o := o || jsonb_build_object('title', public.warmth_link__line(a ->> 'title', 30)); end if;
    if a ? 'line' then o := o || jsonb_build_object('line', left(btrim(regexp_replace(coalesce(a ->> 'line', ''), '[\x01-\x08\x0B-\x1F\x7F]+', ' ', 'g')), 200)); end if;
    if a ? 'paper' then o := o || jsonb_build_object('paper', coalesce(public.warmth_link__int(a, 'paper', 0, 9), 0)); end if;
    if jsonb_typeof(a -> 'off') = 'array' then o := o || jsonb_build_object('off', (select coalesce(jsonb_agg(distinct x), '[]'::jsonb) from jsonb_array_elements_text(a -> 'off') x where x ~ '^[a-z]{3,10}$')); end if;
    if a ->> 'who' in ('all', 'friends', 'tags', 'except', 'me') then o := o || jsonb_build_object('who', a ->> 'who', 'tags', to_jsonb(public.warmth_link__library_ids(a -> 'tags', 50)), 'people', to_jsonb(public.warmth_link__library_ids(a -> 'people', 300))); end if;
    if octet_length(o::text) > 6000 and jsonb_array_length(coalesce(o -> 'people', '[]')) > 100 then raise exception 'LINK_TOO_BIG: 名單太長了，改用標籤選人'; end if; l.archive := o;
  end if;
  update public.warmth_link_libraries set who = l.who, tags = l.tags, people = l.people, archive = l.archive, updated_at = now() where user_id = me; perform public.warmth_link__wake(array[me], 'home');
  return jsonb_build_object('who', l.who, 'tags', to_jsonb(l.tags), 'people', to_jsonb(l.people), 'archive', l.archive);
end $$;

-- 某個人的坑單（看得到才有），新的在前面，一頁 500 部；p_before 給上一頁回傳的 next
create or replace function public.warmth_link_library(p_user uuid, p_before bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); out jsonb; n integer; last bigint;
begin
  perform public.warmth_link__hit(me, 'library', 240, interval '10 minutes', '看得太快了，等一下再繼續');
  if p_user is null or not coalesce(public.warmth_link__library_open(me, p_user), false) or not exists (select from public.warmth_link_profiles where id = p_user) then raise exception 'LINK_NOT_FOUND: 這份坑單沒有公開給你'; end if;
  select coalesce(jsonb_agg(j order by r desc) filter (where i <= 500), '[]'::jsonb), count(*), min(r) filter (where i <= 500) into out, n, last from (
    select w.rev r, row_number() over (order by w.rev desc) i, public.warmth_link__work_json(w, false) j from public.warmth_link_works w
     where w.user_id = p_user and w.gone_at is null and not w.private and (p_before is null or w.rev < p_before) order by w.rev desc limit 501) x;
  return jsonb_build_object('person', public.warmth_link__pj(p_user), 'works', out, 'next', case when n > 500 then last end, 'archive', p_before is null and n >= 3 and coalesce(public.warmth_link__archive_open(me, p_user), false),
    'lists', case when p_before is null then (select coalesce(jsonb_agg(public.warmth_link__list_json(l, me, 6) order by l.updated_at desc), '[]'::jsonb) from public.warmth_link_lists l where l.user_id = p_user and public.warmth_link__list_open(me, l)) else '[]'::jsonb end);
end $$;
-- 主頁上的那一塊：正在追的幾部，加一張清單。沒有東西是 null
create or replace function public.warmth_link_library_home(p_user uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); who_ uuid := coalesce(p_user, me); doing jsonb := '[]'; recent jsonb := '[]'; n integer := 0; l public.warmth_link_lists;
begin
  if coalesce(public.warmth_link__library_open(me, who_), false) then
    select coalesce(jsonb_agg(public.warmth_link__work_brief(x.w) order by (x.w).moved_at desc), '[]'::jsonb) into doing from (select w from public.warmth_link_works w where w.user_id = who_ and w.gone_at is null and w.state = 'doing' and (who_ = me or not w.private) order by w.moved_at desc limit 6) x;
    if doing = '[]'::jsonb then   -- 手上沒有正在看的：改擺最近看完的
      select coalesce(jsonb_agg(public.warmth_link__work_brief(x.w) order by (x.w).moved_at desc), '[]'::jsonb) into recent from (select w from public.warmth_link_works w where w.user_id = who_ and w.gone_at is null and w.state = 'done' and (who_ = me or not w.private) order by w.moved_at desc limit 6) x;
    end if;
    select count(*) into n from public.warmth_link_works w where w.user_id = who_ and w.gone_at is null and (who_ = me or not w.private);
  end if;
  select x.* into l from public.warmth_link_lists x where x.user_id = who_ and public.warmth_link__list_open(me, x) and exists (select from public.warmth_link_list_items i where i.list = x.id) order by x.updated_at desc limit 1;
  if n = 0 and l.id is null then return null; end if;
  return jsonb_build_object('n', n, 'doing', doing, 'recent', recent, 'list', case when l.id is not null then public.warmth_link__list_json(l, me, 6) end);
end $$;

/* ---------- 清單 ---------- */
create or replace function public.warmth_link_lists(p_user uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); who_ uuid := coalesce(p_user, me);
begin
  return jsonb_build_object('lists', (select coalesce(jsonb_agg(public.warmth_link__list_json(l, me, 6) order by l.updated_at desc), '[]'::jsonb) from public.warmth_link_lists l where l.user_id = who_ and l.gone_at is null and public.warmth_link__list_open(me, l)));
end $$;
create or replace function public.warmth_link_list(p_id uuid default null, p_code text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); l public.warmth_link_lists; mine_ boolean; near boolean;
begin
  if p_id is null then perform public.warmth_link__hit(me, 'list_code', 60, interval '10 minutes', '開得太頻繁了，等幾分鐘再試'); select * into l from public.warmth_link_lists where code = upper(btrim(coalesce(p_code, '')));
  else select * into l from public.warmth_link_lists where id = p_id; end if;
  if not coalesce(public.warmth_link__list_open(me, l, p_code), false) then raise exception 'LINK_NOT_FOUND: 找不到這張清單，可能已經收起來了'; end if;
  mine_ := l.user_id = me; near := public.warmth_link__library_open(me, l.user_id);
  return jsonb_build_object('list', public.warmth_link__list_json(l, me, 0), 'mine', mine_, 'owner', public.warmth_link__pj(l.user_id), 'liked', exists (select from public.warmth_link_list_likes where list = l.id and user_id = me),
    -- 收別人的來改：原本那張現在打不開（用代碼收的、後來不公開）就只寫是誰的，不給標題和連結
    'from', (select jsonb_build_object('name', public.warmth_link__name(s.user_id)) || case when public.warmth_link__list_open(me, s) then jsonb_build_object('id', s.id, 'title', s.title) else '{}'::jsonb end
      from public.warmth_link_lists s where s.id = l.from_list and s.gone_at is null and s.hidden_at is null and not public.warmth_link__is_blocked(me, s.user_id)),
    'items', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', i.id, 'work', case when mine_ or near then w.id end, 'title', coalesce(w.title, i.title), 'alt', nullif(coalesce(w.alt, i.alt), ''), 'kind', coalesce(w.kind, i.kind), 'year', coalesce(w.year, i.year), 'creator', nullif(coalesce(w.creator, i.creator), ''),
        'cover', coalesce(w.cover, i.cover), 'art', nullif(coalesce(w.art, i.art), 0), 'line', nullif(i.line, ''), 'hid', nullif(coalesce(w.private, i.hid), false),
        'theirs', case when not mine_ and near and w.id is not null then public.warmth_link__work_brief(w) - 'title' - 'cover' - 'art' - 'creator' - 'year' end,
        -- 我自己有沒有這一部：只有我看得到，所以連「只有自己」的也算
        'have', (select public.warmth_link__work_brief(x) - 'title' - 'cover' - 'art' - 'creator' - 'year' from public.warmth_link_works x where not mine_ and x.user_id = me and x.gone_at is null and x.keys && coalesce(w.keys, i.keys) order by x.kind = coalesce(w.kind, i.kind) desc, x.moved_at desc limit 1))) order by i.pos), '[]'::jsonb)
      from public.warmth_link_list_items i left join public.warmth_link_works w on w.id = i.work and w.gone_at is null where i.list = l.id and (mine_ or not coalesce(w.private, i.hid))));
end $$;

-- 新增或修改。p_list 只放要改的：title intro style ink who tags people；items＝整份順序（要就給全部）。ver 對不上＝別台改過，回 LINK_STALE
create or replace function public.warmth_link_list_save(p_id uuid, p_list jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); l public.warmth_link_lists; it jsonb; w public.warmth_link_works; none public.warmth_link_works; ids uuid[] := '{}'; vid uuid; i integer := 0; x text; fresh boolean;
begin
  if p_id is null or jsonb_typeof(p_list) is distinct from 'object' then raise exception 'LINK_BAD: 沒有要存的清單'; end if;
  if octet_length(p_list::text) > 400000 then raise exception 'LINK_TOO_BIG: 這張清單太長了，分成兩張'; end if;
  perform public.warmth_link__hit(me, 'list_save', 300, interval '1 hour', '改得太快了，等一下再存'); perform pg_advisory_xact_lock(hashtextextended(me::text, 1));
  select * into l from public.warmth_link_lists where id = p_id for update; fresh := l.id is null;
  if not fresh and (l.user_id <> me or l.gone_at is not null) then raise exception 'LINK_NOT_FOUND: 找不到這張清單，可能已經刪掉了'; end if;
  if not fresh and jsonb_typeof(p_list -> 'ver') = 'number' and (p_list ->> 'ver')::integer <> l.ver then raise exception 'LINK_STALE: 這張清單在別的地方改過了，重新打開再改'; end if;
  perform public.warmth_link__safe(coalesce(p_list ->> 'title', '') || ' ' || coalesce(p_list ->> 'intro', '') || ' ' || coalesce(left(p_list ->> 'items', 200000), ''));
  if fresh then
    if public.warmth_link__line(p_list ->> 'title', 40) = '' then raise exception 'LINK_BAD: 清單還沒取名字'; end if;
    if (select count(*) from public.warmth_link_lists where user_id = me and gone_at is null) >= 100 then raise exception 'LINK_LIMIT: 最多 100 張清單，刪掉一張再加'; end if;
    l.id := p_id; l.user_id := me; l.intro := ''; l.style := 0; l.ink := 0; l.who := 'friends'; l.tags := '{}'; l.people := '{}'; l.ver := 0; l.at := now();
  end if;
  x := public.warmth_link__line(p_list ->> 'title', 40); if x <> '' then l.title := x; end if;
  if p_list ? 'intro' then l.intro := left(btrim(regexp_replace(coalesce(p_list ->> 'intro', ''), '[\x01-\x08\x0B-\x1F\x7F]+', ' ', 'g')), 400); end if;
  l.style := coalesce(public.warmth_link__int(p_list, 'style', 0, 5), l.style); l.ink := coalesce(public.warmth_link__int(p_list, 'ink', 0, 31), l.ink);
  if p_list ->> 'who' in ('all', 'friends', 'tags', 'except', 'me') then l.who := p_list ->> 'who'; l.tags := public.warmth_link__library_ids(p_list -> 'tags', 50); l.people := public.warmth_link__library_ids(p_list -> 'people', 300); end if;
  l.ver := l.ver + 1; l.updated_at := now();
  insert into public.warmth_link_lists select l.* on conflict (id) do update set title = excluded.title, intro = excluded.intro, style = excluded.style, ink = excluded.ink, who = excluded.who, tags = excluded.tags, people = excluded.people, ver = excluded.ver, updated_at = excluded.updated_at;
  if jsonb_typeof(p_list -> 'items') = 'array' then
    if jsonb_array_length(p_list -> 'items') > 300 then raise exception 'LINK_LIMIT: 一張清單最多 300 部'; end if;
    for it in select v from jsonb_array_elements(p_list -> 'items') v loop
      if coalesce(it ->> 'id', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'LINK_BAD: 清單裡有一項的編號不對，重新打開再試'; end if;
      vid := (it ->> 'id')::uuid; if vid = any (ids) then continue; end if;
      if exists (select from public.warmth_link_list_items where id = vid and list <> p_id) then raise exception 'LINK_BAD: 清單裡有一項的編號不對，重新打開再試'; end if;
      w := none; if it ->> 'work' ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$' then select * into w from public.warmth_link_works where id = (it ->> 'work')::uuid and user_id = me; end if;
      x := public.warmth_link__line(coalesce(w.title, it ->> 'title'), 120); if x = '' then continue; end if;
      i := i + 1; ids := ids || vid;
      insert into public.warmth_link_list_items(id, list, pos, work, hid, title, alt, keys, kind, year, creator, cover, art, line)
        values (vid, p_id, i, w.id, coalesce(w.private, false), x, public.warmth_link__line(coalesce(w.alt, it ->> 'alt'), 240), coalesce(w.keys, public.warmth_link__title_keys(x, it ->> 'alt')),
          coalesce(w.kind, case when it ->> 'kind' in ('anime', 'manga', 'novel', 'series', 'film', 'game', 'drama', 'music', 'other') then it ->> 'kind' end, 'other'), coalesce(w.year, public.warmth_link__int(it, 'year', 1800, 2200)), public.warmth_link__line(coalesce(w.creator, it ->> 'creator'), 80),
          coalesce(w.cover, case when it ->> 'cover' ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$' then (it ->> 'cover')::uuid end), coalesce(w.art, public.warmth_link__int(it, 'art', 0, 4095), 0), public.warmth_link__line(it ->> 'line', 140))
        on conflict (id) do update set pos = excluded.pos, line = excluded.line, work = coalesce(excluded.work, public.warmth_link_list_items.work),
          hid = case when excluded.work is null then public.warmth_link_list_items.hid else excluded.hid end;
    end loop;
    delete from public.warmth_link_list_items where list = p_id and not id = any (ids);
  end if;
  perform public.warmth_link__wake(array[me], 'home');
  return public.warmth_link__list_json(l, me, 6);
end $$;
-- 把幾部作品放到一張清單的最後面；已經在裡面的不會重複
create or replace function public.warmth_link_list_add(p_id uuid, p_works uuid[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); l public.warmth_link_lists; n integer; top integer; made uuid[];
begin
  select * into l from public.warmth_link_lists where id = p_id and user_id = me and gone_at is null for update; if l.id is null then raise exception 'LINK_NOT_FOUND: 找不到這張清單，可能已經刪掉了'; end if;
  perform public.warmth_link__hit(me, 'list_save', 300, interval '1 hour', '改得太快了，等一下再存');
  select count(*), coalesce(max(pos), 0) into n, top from public.warmth_link_list_items where list = p_id;
  with put as (insert into public.warmth_link_list_items(id, list, pos, work, hid, title, alt, keys, kind, year, creator, cover, art)
    select gen_random_uuid(), p_id, top + row_number() over (order by u.i), w.id, w.private, w.title, w.alt, w.keys, w.kind, w.year, w.creator, w.cover, w.art
      from unnest(p_works[1:300]) with ordinality u(id, i) join public.warmth_link_works w on w.id = u.id and w.user_id = me and w.gone_at is null
     where not exists (select from public.warmth_link_list_items x where x.list = p_id and x.work = w.id) returning id) select array_agg(id) into made from put;
  if n + coalesce(cardinality(made), 0) > 300 then raise exception 'LINK_LIMIT: 一張清單最多 300 部'; end if;
  if made is not null then update public.warmth_link_lists set ver = ver + 1, updated_at = now() where id = p_id; perform public.warmth_link__wake(array[me], 'home'); end if;
  return jsonb_build_object('n', coalesce(cardinality(made), 0), 'made', to_jsonb(coalesce(made, '{}')));
end $$;
create or replace function public.warmth_link_list_drop(p_id uuid, p_undo boolean default false) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); n integer;
begin
  update public.warmth_link_lists set gone_at = case when coalesce(p_undo, false) then null else now() end, updated_at = case when coalesce(p_undo, false) then updated_at else updated_at end where id = p_id and user_id = me; get diagnostics n = row_count;
  if n = 0 then raise exception 'LINK_NOT_FOUND: 找不到這張清單'; end if; perform public.warmth_link__wake(array[me], 'home'); return jsonb_build_object('ok', true);
end $$;
-- 開連結（每次開都是新的）、收回連結
create or replace function public.warmth_link_list_link(p_id uuid, p_on boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); l public.warmth_link_lists; a constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; b bytea; s text;
begin
  select * into l from public.warmth_link_lists where id = p_id and user_id = me and gone_at is null for update; if l.id is null then raise exception 'LINK_NOT_FOUND: 找不到這張清單，可能已經刪掉了'; end if;
  if not coalesce(p_on, false) then s := null; elsif l.code is not null then s := l.code; else
    perform public.warmth_link__hit(me, 'list_link', 30, interval '1 hour', '換得太頻繁了，等一下再試');
    b := decode(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'hex');
    select string_agg(substr(a, get_byte(b, i) % 32 + 1, 1), '') into s from unnest(array[0, 1, 2, 3, 4, 5, 16, 17, 18, 19]) i;   -- 避開 uuid 裡固定的版本位元
  end if;
  update public.warmth_link_lists set code = s where id = p_id; return jsonb_build_object('code', s);
end $$;
create or replace function public.warmth_link_list_like(p_id uuid, p_on boolean, p_code text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); l public.warmth_link_lists;
begin
  select * into l from public.warmth_link_lists where id = p_id; if not coalesce(public.warmth_link__list_open(me, l, p_code), false) then raise exception 'LINK_NOT_FOUND: 找不到這張清單，可能已經收起來了'; end if;
  if l.user_id = me then raise exception 'LINK_BAD: 這是你自己的清單'; end if; perform public.warmth_link__hit(me, 'list_like', 200, interval '1 hour', '按得太快了，等一下再試');
  if coalesce(p_on, false) then insert into public.warmth_link_list_likes(list, user_id) values (p_id, me) on conflict do nothing; else delete from public.warmth_link_list_likes where list = p_id and user_id = me; end if;
  return jsonb_build_object('liked', coalesce(p_on, false), 'likes', (select count(*) from public.warmth_link_list_likes k where k.list = p_id and not public.warmth_link__is_blocked(k.user_id, l.user_id)));
end $$;
-- 整張收成自己的一份：我已經有的作品直接連過去，沒有的先只留名字
create or replace function public.warmth_link_list_copy(p_id uuid, p_code text default null, p_new uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); l public.warmth_link_lists; o public.warmth_link_lists; vid uuid := coalesce(p_new, gen_random_uuid());
begin
  select * into l from public.warmth_link_lists where id = p_id; if not coalesce(public.warmth_link__list_open(me, l, p_code), false) then raise exception 'LINK_NOT_FOUND: 找不到這張清單，可能已經收起來了'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 1)); select * into o from public.warmth_link_lists where id = vid; if o.id is not null then if o.user_id <> me then raise exception 'LINK_BAD: 重新按一次'; end if; return public.warmth_link__list_json(o, me, 6); end if;
  perform public.warmth_link__hit(me, 'list_copy', 30, interval '1 hour', '收得太快了，等一下再試');
  if (select count(*) from public.warmth_link_lists where user_id = me and gone_at is null) >= 100 then raise exception 'LINK_LIMIT: 最多 100 張清單，刪掉一張再加'; end if;
  insert into public.warmth_link_lists(id, user_id, title, intro, style, ink, who, from_list, from_user) values (vid, me, l.title, l.intro, l.style, l.ink, 'me', case when l.user_id <> me then l.id end, case when l.user_id <> me then l.user_id end) returning * into o;
  insert into public.warmth_link_list_items(id, list, pos, work, hid, title, alt, keys, kind, year, creator, cover, art, line)
    select gen_random_uuid(), vid, row_number() over (order by i.pos), m.id, coalesce(m.private, false), coalesce(w.title, i.title), coalesce(w.alt, i.alt), coalesce(w.keys, i.keys), coalesce(w.kind, i.kind), coalesce(w.year, i.year), coalesce(w.creator, i.creator), coalesce(w.cover, i.cover), coalesce(w.art, i.art), i.line
      from public.warmth_link_list_items i left join public.warmth_link_works w on w.id = i.work and w.gone_at is null
      left join lateral (select x.id, x.private from public.warmth_link_works x where x.user_id = me and x.gone_at is null and x.keys && coalesce(w.keys, i.keys) order by x.kind = coalesce(w.kind, i.kind) desc limit 1) m on true
     where i.list = p_id and (l.user_id = me or not coalesce(w.private, i.hid));
  perform public.warmth_link__wake(array[me], 'home'); return public.warmth_link__list_json(o, me, 6);
end $$;

/* ---------- 朋友之間 ---------- */
-- 兩個人都有的。兩邊都只算「對方看得到的」，所以兩個人看到的數字一定一樣，也不會從數字猜出藏起來的作品
create or replace function public.warmth_link__overlap(a uuid, b uuid, p_max integer default 60) returns jsonb
language sql stable security definer set search_path = '' as $$
  with ok as (select a is distinct from b and public.warmth_link__library_open(a, b) and public.warmth_link__library_open(b, a) y),
  x as (select w.id, w.keys, w.kind, w from public.warmth_link_works w, ok where ok.y and w.user_id = a and w.gone_at is null and not w.private),
  y as (select w.id, w.keys, w.kind, w.moved_at, w from public.warmth_link_works w, ok where ok.y and w.user_id = b and w.gone_at is null and not w.private),
  -- 同名的動畫和漫畫算同一個坑，先配同一類的；一部最多配一次
  p as (select distinct on (x.keys[1]) x.keys[1] k, x.id xi, y.id yi, x.kind = y.kind same from x join y on x.keys && y.keys order by x.keys[1], x.kind = y.kind desc, y.moved_at desc, y.id),
  q as (select distinct on (yi) * from p order by yi, same desc, k),
  r as (select q.k, x.w mine, y.w theirs from q join x on x.id = q.xi join y on y.id = q.yi)
  select jsonb_build_object('ok', (select y from ok), 'both', (select count(*) from r), 'doing', (select count(*) from r where (mine).state = 'doing' and (theirs).state = 'doing'),
    'done', (select count(*) from r where (mine).state = 'done' and (theirs).state = 'done'), 'mine', (select count(*) from x), 'theirs', (select count(*) from y),
    'works', (select coalesce(jsonb_agg(jsonb_build_object('key', z.k, 'title', (z.mine).title, 'kind', (z.mine).kind, 'mine', public.warmth_link__work_brief(z.mine) - 'title', 'theirs', public.warmth_link__work_brief(z.theirs) - 'title') order by z.o), '[]'::jsonb) from (
      select r.k, r.mine, r.theirs, row_number() over (order by ((mine).state = 'doing' and (theirs).state = 'doing') desc, coalesce((mine).rating, 5) + coalesce((theirs).rating, 5) desc, greatest((mine).moved_at, (theirs).moved_at) desc, k) o from r) z where z.o <= p_max))
$$;
create or replace function public.warmth_link_overlap(p_friend uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me();
begin
  perform public.warmth_link__hit(me, 'overlap', 200, interval '10 minutes', '看得太快了，等一下再繼續');
  return public.warmth_link__overlap(me, p_friend, 60);
end $$;

/* ---------- 數字：興趣檔案、年度回顧 ---------- */
-- 「只有自己」的不算進去：這兩頁都會被做成圖片傳出去
create or replace function public.warmth_link__library_stats(p_owner uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with w as (select x.*, nullif(left(coalesce(nullif(x.finished, ''), case when x.state = 'done' then nullif(x.started, '') end), 4), '')::integer fy from public.warmth_link_works x where x.user_id = p_owner and x.gone_at is null and not x.private),
  seen as (select * from w where state <> 'want')
  select jsonb_build_object('n', (select count(*) from w), 'seen', (select count(*) from seen),
    'states', (select coalesce(jsonb_object_agg(state, c), '{}'::jsonb) from (select state, count(*) c from w group by 1) q),
    'kinds', (select coalesce(jsonb_agg(jsonb_build_object('k', kind, 'n', c, 'done', d) order by c desc, kind), '[]'::jsonb) from (select kind, count(*) c, count(*) filter (where state = 'done') d from seen group by 1) q),
    'years', (select coalesce(jsonb_agg(jsonb_build_object('y', fy, 'n', c, 'k', ks) order by fy), '[]'::jsonb) from (select fy, sum(c) c, jsonb_object_agg(kind, c) ks from (select fy, kind, count(*) c from w where fy is not null and state = 'done' group by 1, 2) z group by 1) q),
    'decades', (select coalesce(jsonb_agg(jsonb_build_object('d', d, 'n', c) order by d), '[]'::jsonb) from (select (year / 10) * 10 d, count(*) c from seen where year is not null group by 1) q),
    'tags', (select coalesce(jsonb_agg(jsonb_build_object('t', t, 'n', c) order by c desc, t), '[]'::jsonb) from (select t, count(*) c from seen, unnest(tags) t group by 1 order by 2 desc, 1 limit 16) q),
    'creators', (select coalesce(jsonb_agg(jsonb_build_object('t', creator, 'n', c, 'works', ts) order by c desc, creator), '[]'::jsonb) from (select creator, count(*) c, (array_agg(title order by rating desc nulls last, moved_at desc))[1:3] ts from seen where creator <> '' group by 1 order by 2 desc, 1 limit 8) q),
    'stars', (select jsonb_agg(coalesce(c, 0) order by g) from generate_series(1, 10) g left join (select rating, count(*) c from seen where rating > 0 group by 1) q on q.rating = g),
    'rated', (select count(*) from seen where rating > 0), 'mean', (select round(avg(rating) / 2, 2) from seen where rating > 0),
    'best', (select coalesce(jsonb_agg(public.warmth_link__work_brief(q.z) order by (q.z).moved_at desc), '[]'::jsonb) from (select z from public.warmth_link_works z join seen s on s.id = z.id where z.rating = 10 order by z.moved_at desc limit 30) q),
    'amount', (select coalesce(jsonb_object_agg(unit, s), '{}'::jsonb) from (select unit, sum(progress * (1 + again)) s from seen where unit <> 'custom' and progress > 0 group by 1) q),
    'long', (select public.warmth_link__work_brief(z) from public.warmth_link_works z join seen s on s.id = z.id where z.unit in ('ep', 'ch') and z.progress > 0 order by z.progress desc, z.moved_at limit 1),
    'again', (select coalesce(jsonb_agg(public.warmth_link__work_brief(q.z) order by (q.z).again desc, (q.z).moved_at desc), '[]'::jsonb) from (select z from public.warmth_link_works z join seen s on s.id = z.id where z.again > 0 order by z.again desc, z.moved_at desc limit 5) q),
    'first', (select public.warmth_link__work_brief(z) from public.warmth_link_works z join seen s on s.id = z.id where coalesce(nullif(z.started, ''), z.finished) <> '' order by left(coalesce(nullif(z.started, ''), z.finished), 10), z.added_at limit 1),
    'oldest', (select public.warmth_link__work_brief(z) from public.warmth_link_works z join seen s on s.id = z.id where z.year is not null order by z.year, z.moved_at limit 1),
    'left', (select coalesce(jsonb_agg(public.warmth_link__work_brief(q.z) order by (q.z).moved_at desc), '[]'::jsonb) from (select z from public.warmth_link_works z join seen s on s.id = z.id where z.state in ('hold', 'drop') order by z.moved_at desc limit 12) q),
    'doing', (select coalesce(jsonb_agg(public.warmth_link__work_brief(q.z) order by (q.z).moved_at desc), '[]'::jsonb) from (select z from public.warmth_link_works z join seen s on s.id = z.id where z.state = 'doing' order by z.moved_at desc limit 6) q))
$$;
-- p_user 空的＝我的。別人的：他把興趣檔案設成給我看才有
create or replace function public.warmth_link_archive(p_user uuid default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); who_ uuid := coalesce(p_user, me); l public.warmth_link_libraries; a jsonb;
begin
  perform public.warmth_link__hit(me, 'archive', 120, interval '10 minutes', '看得太快了，等一下再繼續');
  select * into l from public.warmth_link_libraries where user_id = who_; a := coalesce(l.archive, '{}'::jsonb);
  if not coalesce(public.warmth_link__archive_open(me, who_), false) then raise exception 'LINK_NOT_FOUND: 這份興趣檔案沒有公開給你'; end if;
  return jsonb_build_object('person', public.warmth_link__pj(who_), 'mine', who_ = me, 'set', case when who_ = me then a else a - 'who' - 'tags' - 'people' end, 'open', public.warmth_link__library_open(me, who_), 'stats', public.warmth_link__library_stats(who_),
    'hidden', case when who_ = me then (select count(*) from public.warmth_link_works where user_id = me and gone_at is null and private) end);
end $$;
-- 年度回顧用：哪幾年有紀錄；給了年份就是那一年的數字和作品
create or replace function public.warmth_link_library_mine(p_year integer default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.warmth_link__me(); y text := lpad(coalesce(p_year, 0)::text, 4, '0');
begin
  return jsonb_build_object('total', (select count(*) from public.warmth_link_works where user_id = me and gone_at is null and not private),
    'years', (select coalesce(jsonb_agg(jsonb_build_object('year', q.fy, 'done', q.n, 'kinds', q.ks) order by q.fy desc), '[]'::jsonb) from (select fy, sum(c) n, jsonb_object_agg(kind, c) ks from (
      select left(finished, 4)::integer fy, kind, count(*) c from public.warmth_link_works where user_id = me and gone_at is null and not private and state = 'done' and finished <> '' group by 1, 2) z group by 1) q)) ||
  case when p_year is null then '{}'::jsonb else (with w as (select * from public.warmth_link_works where user_id = me and gone_at is null and not private), d as (select * from w where state = 'done' and left(finished, 4) = y)
    select jsonb_build_object('year', p_year, 'done', (select count(*) from d), 'added', (select count(*) from w where extract(year from added_at at time zone 'Asia/Taipei') = p_year),
      'kinds', (select coalesce(jsonb_agg(jsonb_build_object('k', kind, 'n', c) order by c desc, kind), '[]'::jsonb) from (select kind, count(*) c from d group by 1) q),
      'months', (select jsonb_agg(coalesce(c, 0) order by g) from generate_series(1, 12) g left join (select substr(finished, 6, 2)::integer m, count(*) c from d where char_length(finished) >= 7 group by 1) q on q.m = g),
      'amount', (select coalesce(jsonb_object_agg(unit, s), '{}'::jsonb) from (select unit, sum(progress) s from d where unit <> 'custom' and progress > 0 group by 1) q),
      'best', (select coalesce(jsonb_agg(public.warmth_link__work_brief(q.z) order by (q.z).rating desc nulls last, (q.z).moved_at desc), '[]'::jsonb) from (select z from public.warmth_link_works z join d on d.id = z.id where z.rating >= 8 order by z.rating desc, z.moved_at desc limit 6) q),
      'long', (select public.warmth_link__work_brief(z) from public.warmth_link_works z join d on d.id = z.id where z.unit in ('ep', 'ch') and z.progress > 0 order by z.progress desc limit 1),
      'notes', (select count(*) from public.warmth_link_work_notes n join w on w.id = n.work where extract(year from n.day) = p_year))) end;
end $$;

/* ---------- 傳出去的卡片、檢舉 ---------- */
create or replace function public.warmth_link__card_work(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare w public.warmth_link_works;
begin
  if coalesce(p_card ->> 'id', '') ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$' then select * into w from public.warmth_link_works where id = (p_card ->> 'id')::uuid; end if;
  if not coalesce(public.warmth_link__work_open(p_me, w), false) then raise exception 'LINK_NOT_FOUND: 找不到這部作品，可能已經刪掉或收起來了'; end if;
  if w.private then raise exception 'LINK_FORBIDDEN: 這部設成只有自己看得到，先改掉再傳'; end if;
  if p_room is not null and w.user_id = p_me then insert into public.warmth_link_library_shares(room_id, work) values (p_room, w.id) on conflict do nothing; end if;
  return jsonb_strip_nulls(jsonb_build_object('id', w.id, 'title', left(w.title, 60),    -- 轉傳別人的：只說是什麼作品，不說他看到哪裡
    'sub', case when w.user_id = p_me then public.warmth_link__work_sub(w) else split_part(public.warmth_link__work_sub(w), '，', 1) end, 'cover', w.cover, 'kind', w.kind, 'art', nullif(w.art, 0), 'body', left('[作品] ' || w.title, 80)));
end $$;
create or replace function public.warmth_link__card_list(p_me uuid, p_room uuid, p_card jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare l public.warmth_link_lists; n integer; cov uuid;
begin
  if coalesce(p_card ->> 'id', '') ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$' then select * into l from public.warmth_link_lists where id = (p_card ->> 'id')::uuid; end if;
  if not coalesce(public.warmth_link__list_open(p_me, l), false) then raise exception 'LINK_NOT_FOUND: 找不到這張清單，可能已經收起來了'; end if;
  if l.user_id <> p_me and l.who not in ('all', 'friends') and l.code is null then raise exception 'LINK_FORBIDDEN: 這張清單只給了部分的人看，不能轉傳'; end if;
  if l.who = 'me' and p_room is null then raise exception 'LINK_FORBIDDEN: 這張清單只有自己看得到，先改「誰看得到」再分享'; end if;
  select count(*), (array_agg(coalesce(w.cover, i.cover) order by i.pos) filter (where coalesce(w.cover, i.cover) is not null))[1] into n, cov
    from public.warmth_link_list_items i left join public.warmth_link_works w on w.id = i.work and w.gone_at is null where i.list = l.id and not coalesce(w.private, i.hid);
  if p_room is not null and l.user_id = p_me then insert into public.warmth_link_library_shares(room_id, list) values (p_room, l.id) on conflict do nothing; end if;
  return jsonb_strip_nulls(jsonb_build_object('id', l.id, 'title', left(l.title, 60), 'sub', public.warmth_link__name(l.user_id) || ' 的清單，' || n || ' 部', 'cover', cov, 'body', left('[坑單] ' || l.title, 80)));
end $$;
-- 連結打開的清單也可以檢舉：手上有編號，代表真的打開過
create or replace function public.warmth_link__evidence_list(p_me uuid, p_ref text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare l public.warmth_link_lists;
begin
  if coalesce(p_ref, '') ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$' then select * into l from public.warmth_link_lists where id = p_ref::uuid; end if;
  if not coalesce(public.warmth_link__list_open(p_me, l, l.code), false) then raise exception 'LINK_NOT_FOUND: 找不到這張清單，可能已經收起來了'; end if;
  return jsonb_build_object('target', l.user_id, 'evidence', jsonb_build_object('title', l.title, 'intro', l.intro, 'items', (select coalesce(jsonb_agg(left(x.t, 80)), '[]'::jsonb) from (
    select i.title || case when i.line <> '' then '：' || i.line else '' end t from public.warmth_link_list_items i where i.list = l.id and not i.hid order by i.line = '', i.pos limit 20) x)));
end $$;
create or replace function public.warmth_link__hide_list(p_ref text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if coalesce(p_ref, '') ~ '^[0-9a-f]{8}-[0-9a-f-]{27}$' then update public.warmth_link_lists set hidden_at = coalesce(hidden_at, now()) where id = p_ref::uuid; end if;
end $$;

/* ---------- 權限 ---------- */
do $$
declare t text; f record;
begin
  foreach t in array array['warmth_link_libraries', 'warmth_link_works', 'warmth_link_work_notes', 'warmth_link_work_batches', 'warmth_link_lists', 'warmth_link_list_items', 'warmth_link_list_likes', 'warmth_link_library_shares'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
  end loop;
  for f in select oid::regprocedure as sig, proname from pg_proc where pronamespace = 'public'::regnamespace and proname = any (array[
    'warmth_link__title_key', 'warmth_link__title_keys', 'warmth_link__work_num', 'warmth_link__work_day', 'warmth_link__library_ids', 'warmth_link__library_mine', 'warmth_link__library_open', 'warmth_link__archive_open', 'warmth_link__work_open', 'warmth_link__list_open',
    'warmth_link__work_json', 'warmth_link__work_brief', 'warmth_link__work_sub', 'warmth_link__list_json', 'warmth_link__work_patch', 'warmth_link__work_store', 'warmth_link__library_sweep', 'warmth_link__overlap', 'warmth_link__library_stats',
    'warmth_link__card_work', 'warmth_link__card_list', 'warmth_link__evidence_list', 'warmth_link__hide_list',
    'warmth_link_works_put', 'warmth_link_works', 'warmth_link_work_drop', 'warmth_link_works_undo', 'warmth_link_work_batches', 'warmth_link_work', 'warmth_link_work_note_put', 'warmth_link_work_note_drop',
    'warmth_link_library_set', 'warmth_link_library', 'warmth_link_library_home', 'warmth_link_library_mine', 'warmth_link_lists', 'warmth_link_list', 'warmth_link_list_save', 'warmth_link_list_add', 'warmth_link_list_drop', 'warmth_link_list_link',
    'warmth_link_list_like', 'warmth_link_list_copy', 'warmth_link_overlap', 'warmth_link_archive']) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if not starts_with(f.proname, 'warmth_link__') then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;
