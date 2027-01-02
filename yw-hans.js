/* 簡體中文：整個餘溫在畫面上轉成簡體（語言選「简体中文」時）
   - 字表：OpenCC（MIT／Apache-2.0）的繁→簡單字對照，逐字轉換；繁轉簡幾乎沒有歧義，裡／後／髮都會轉對。
   - 用語：台灣說法換成大陸說法（阿嬤→奶奶、便利商店→便利店、略過→跳过、螢幕→屏幕…），表在下面的 WORDS。
   - 主畫面與每個 App 視窗（bridge.js 會在簡體時載入這個檔）都會轉：文字、placeholder、title、aria-label、alt；
     之後新出現的內容（包含 AI 的回覆）也會跟著轉。輸入框裡你自己打的字不動。畫在 canvas 上的字（3D、部分遊戲）轉不到。
   - 登入畫面多一個「繁／简」切換；換語言會重新整理畫面。我的 → 帳號與安全 → 語言 也可以換。
   - 語言存在 localStorage 的 warmth.lang（和 os/i18n.js 同一個）。 */
(function () {
  'use strict';
  if (window.YWHans) return;
  var KEY = 'warmth.lang';
  var A = '㑯㑳㑶㓨㗲㘚㜄㜏㜢㠏㠣㥮㩜㩳㩵㺏䁪䁻䃮䊷䋙䋚䋹䋻䍦䎱䓣䙡䜀䝼䡵䥇䥑䥕䥱䦛䦟䧢䮄䯀䰾䱷䱽䲁䲘䴉丟並乾亂亙亞佇佈佔併來侖侶侷俁係俔俠俥俬倀倆倈倉個們倖倫倲偉偑側偵偽傌傑傖傘備傢傭傯傳傴債傷傾僂僅僉僑僕僞僤僥僨僱價儀儁儂億儈儉儎儐儔儕儘償優儲儷儸儺儻儼兇兌兒兗內兩冊冑冪凈凍凜凱別刪剄則剋剎剗剛剝剮剴創剷劃劄劇劉劊劌劍劏劑劚勁動務勛勝勞勢勣勩勱勳勵勸勻匭匯匱區協卹卻卽厙厠厤厭厲厴參叄叢吒吳吶呂咼員唄唸問啓啞啟啢喎喚喪喫喬單喲嗆嗇嗊嗎嗚嗩嗰嗶嘆嘍嘓嘔嘖嘗嘜嘩嘮嘯嘰嘵嘸嘽噁噓噚噝噠噥噦噯噲噴噸噹嚀嚇嚌嚐嚕嚙嚥嚦嚧嚨嚮嚲嚳嚴嚶囀囁囂囅囈囉囌囑囪圇國圍園圓圖團垻埡埨埰執堅堊堖堝堯報場塊塋塏塒塗塚塢塤塵塸塹塿墊墜墠墮墰墳墶墻墾壇壋壎壓壗壘壙壚壜壞壟壠壢壩壪壯壺壼壽夠夢夥夾奐奧奩奪奬奮奼妝姍姦娙娛婁婦婭媧媯媰媼媽嫋嫗嫵嫺嫻嫿嬀嬃嬈嬋嬌嬙嬡嬤嬪嬰嬸孃孋孌孫學孻孿宮寀寢實寧審寫寬寵寶將專尋對導尷屆屍屓屜屢層屨屬岡峯峴島峽崍崑崗崙崢崬嵐嵗嵽嵾嶁嶄嶇嶔嶗嶠嶢嶧嶨嶮嶸嶺嶼嶽巋巒巔巖巘巰巹帥師帳帶幀幃幓幗幘幟幣幫幬幷幹幾庫廁廂廄廈廎廕廚廝廞廟廠廡廢廣廩廬廳弒弔弳張強彄彆彈彌彎彔彙彠彥彫彲彿後徑從徠復徵徹恆恥悅悞悵悶悽惡惱惲惻愛愜愨愴愷愾慄態慍慘慚慟慣慤慪慫慮慳慶慺慼慾憂憊憐憑憒憖憚憤憫憮憲憶懇應懌懍懞懟懣懤懨懲懶懷懸懺懼懾戀戇戔戧戩戰戱戲戶扞拋拚挩挱挾捨捫捱捲掃掄掆掗掙掛採揀揚換揮揯損搖搗搧搵搶摑摜摟摯摳摶摺摻撈撏撐撓撝撟撣撥撫撲撳撻撾撿擁擄擇擊擋擓擔據擠擡擣擬擯擰擱擲擴擷擺擻擼擽擾攄攆攏攔攖攙攛攜攝攢攣攤攪攬敎敓敗敘敵數斂斃斆斕斬斷於旂旣昇時晉晛晝暈暉暐暘暢暫曄曆曇曉曏曖曠曥曨曬書會朥朧朮東枴柵柺査桱桿梔梘梜條梟梲棄棊棖棗棟棡棧棲棶椏椲楊楓楨業極榘榦榪榮榲榿構槍槓槤槧槨槮槳槶槼樁樂樅樑樓標樞樢樣樧樫樳樸樹樺樿橈橋機橢橫橯檁檉檔檜檟檢檣檮檯檳檸檻櫃櫍櫓櫚櫛櫝櫞櫟櫥櫧櫨櫪櫫櫬櫱櫳櫸櫻欄欅權欏欒欓欖欞欽歎歐歟歡歲歷歸歿殘殞殤殨殫殭殮殯殰殲殺殻殼毀毆毿氂氈氌氣氫氬氳氾汎汙決沒沖況泝洩洶浹浿涇涗涼淒淚淥淨淩淪淵淶淺渙減渢渦測渾湊湋湞湧湯溈準溝溫溮溳溼滄滅滌滎滙滬滯滲滷滸滻滾滿漁漊漍漚漢漣漬漲漵漸漿潀潁潑潔潕潙潚潛潤潯潰潷潿澀澆澇澐澗澠澤澦澩澫澮澱澾濁濃濄濆濕濘濚濛濜濟濤濧濫濰濱濺濼濾瀂瀅瀆瀇瀉瀋瀏瀕瀘瀝瀟瀠瀦瀧瀨瀰瀲瀾灃灄灑灒灕灘灙灝灡灣灤灧灩災為烏烴無煉煒煙煢煥煩煬煱熅熒熗熰熱熲熾燀燁燈燉燒燖燙燜營燦燬燭燴燶燻燼燾爍爐爛爭爲爺爾牀牆牘牴牽犖犛犢犧狀狹狽猙猶猻獁獃獄獅獎獨獪獫獮獰獱獲獵獷獸獺獻獼玀現琱琺琿瑋瑒瑣瑤瑩瑪瑲璉璊璕璗璡璣璦璫璯環璵璸璽璿瓅瓊瓏瓔瓚瓛甌甕產産畝畢畫異畵當疇疊痙痠痺痾瘂瘋瘍瘓瘞瘡瘧瘮瘲瘺瘻療癆癇癉癒癘癟癡癢癤癥癧癩癬癭癮癰癱癲發皁皚皰皸皺盃盜盞盡監盤盧盪眞眥眾睍睏睜睞睪瞘瞜瞞瞶瞼矇矓矚矯硃硜硤硨硯碕碩碭碸確碼碽磑磚磠磣磧磯磽磾礄礎礐礙礦礪礫礬礱祕祿禍禎禕禡禦禪禮禰禱禿秈稅稈稏稜稟種稱穀穇穌積穎穠穡穢穩穫穭窩窪窮窯窵窶窺竄竅竇竈竊竪競筆筍筧筴箇箋箏箚節範築篋篔篠篢篤篩篳篸簀簍簑簞簡簣簫簷簹簽簾籃籅籌籔籙籛籜籟籠籤籩籪籬籮籲粵糉糝糞糧糰糲糴糶糹糾紀紂紃約紅紆紇紈紉紋納紐紓純紕紖紗紘紙級紛紜紝紞紡紬紮細紱紲紳紵紹紺紼紿絀終絃組絅絆絎結絕絛絝絞絡絢給絨絪絰統絲絳絶絹絺綁綃綄綆綈綉綌綎綏綐綑經綖綜綝綞綠綡綢綣綧綪綫綬維綯綰綱網綳綴綵綸綹綺綻綽綾綿緄緇緊緋緑緒緓緔緗緘緙線緝緞締緡緣緦編緩緬緯緱緲練緶緹緻緼縈縉縊縋縐縑縕縗縛縝縞縟縣縧縫縭縮縯縱縲縳縴縵縶縷縹總績繃繅繆繒織繕繚繞繡繢繩繪繫繭繮繯繰繳繶繸繹繻繼繽繾繿纁纆纇纈纊續纍纏纓纔纕纖纘纜缽罃罈罌罎罰罵罷羅羆羈羋羣羥羨義羶習翫翬翹翽耬耮聖聞聯聰聲聳聵聶職聹聽聾肅脅脈脛脣脩脫脹腎腖腡腦腫腳腸膃膕膚膞膠膢膩膽膾膿臉臍臏臘臚臟臠臢臥臨臺與興舉舊舖舘艙艤艦艫艱艷芻茲荊莊莖莢莧華菴菸萇萊萬萴萵葉葒著葤葦葯葷蒍蒐蒓蒔蒕蒞蒼蓀蓆蓋蓮蓯蓴蓽蔄蔔蔘蔞蔣蔥蔦蔭蔯蔿蕁蕆蕎蕒蕓蕕蕘蕢蕩蕪蕭蕷薀薈薊薌薑薔薘薟薦薩薳薴薵薹薺藍藎藝藥藪藭藴藶藹藺蘀蘄蘆蘇蘊蘋蘚蘞蘟蘢蘭蘺蘿虆虉處虛虜號虧虯蛺蛻蜆蝀蝕蝟蝦蝨蝸螄螞螢螮螻螿蟄蟈蟎蟣蟬蟯蟲蟳蟶蟻蠁蠅蠆蠍蠐蠑蠔蠟蠣蠨蠱蠶蠻衆衊術衕衚衛衝袞袷裊裏補裝裡製複褌褘褲褳褸褻襀襇襉襏襖襝襠襤襪襬襯襲襴覈見覎規覓視覘覡覥覦親覬覯覲覷覺覽覿觀觴觶觸訁訂訃計訊訌討訏訐訒訓訕訖託記訛訝訟訢訣訥訩訪設許訴訶診註証詀詁詆詎詐詒詔評詖詗詘詛詝詞詠詡詢詣試詩詪詫詬詭詮詰話該詳詵詷詼詿誄誅誆誇誌認誑誒誕誘誚語誠誡誣誤誥誦誨說説誰課誶誹誼誾調諂諄談諉請諍諏諑諒諓論諗諛諜諝諞諟諡諢諤諦諧諫諭諮諱諲諳諴諶諷諸諺諼諾謀謁謂謄謅謊謎謏謐謔謖謗謙謚講謝謠謡謨謫謬謭謳謹謾譁證譎譏譓譖識譙譚譜譞譟譫譭譯議譴護譸譽譾讀讅變讋讌讎讒讓讕讖讚讜讞谿豈豎豐豔豬豶貍貓貙貝貞貟負財貢貧貨販貪貫責貯貰貲貳貴貶買貸貺費貼貽貿賀賁賂賃賄賅資賈賊賑賒賓賕賙賚賜賞賠賡賢賣賤賦賧質賫賬賭賰賴賵賺賻購賽賾贄贅贇贈贊贋贍贏贐贓贔贖贗贛贜赬趕趙趨趲跡踐踰踴蹌蹕蹟蹠蹣蹤蹺躂躉躊躋躍躎躑躒躓躕躚躡躥躦躪軀車軋軌軍軏軑軒軔軛軝軟軤軫軲軸軹軺軻軼軾較輄輅輇輈載輊輋輒輓輔輕輗輛輜輝輞輟輥輦輩輪輬輮輯輳輶輸輻輼輾輿轀轂轄轅轆轉轍轎轔轟轡轢轤辦辭辮辯農迴逕這連週進遊運過達違遙遜遞遠遡適遲遶遷選遺遼邁還邇邊邏邐郟郵鄆鄉鄒鄔鄖鄧鄩鄭鄰鄲鄳鄴鄶鄺酇酈醃醖醜醞醟醣醫醬醱醲釀釁釃釅釋釐釒釓釔釕釗釘釙針釣釤釦釧釩釴釵釷釹釺釾釿鈀鈁鈃鈄鈅鈇鈈鈉鈍鈎鈐鈑鈒鈔鈕鈞鈡鈣鈥鈦鈧鈮鈰鈳鈴鈷鈸鈹鈺鈽鈾鈿鉀鉅鉆鉈鉉鉊鉋鉍鉑鉕鉗鉚鉛鉝鉞鉢鉤鉥鉦鉧鉬鉭鉮鉳鉶鉷鉸鉺鉻鉿銀銃銅銈銍銑銓銖銘銚銛銜銠銣銥銦銨銩銪銫銬銱銳銶銷銹銻銼鋁鋃鋅鋇鋌鋏鋐鋒鋗鋙鋝鋟鋣鋤鋥鋦鋨鋩鋪鋭鋮鋯鋰鋱鋶鋸鋹鋼錀錁錄錆錇錈錏錐錒錕錘錙錚錛錞錟錠錡錢錤錦錨錩錫錮錯録錳錶錸錼鍀鍁鍃鍅鍆鍇鍈鍊鍋鍍鍔鍘鍚鍛鍠鍤鍥鍩鍬鍭鍰鍵鍶鍺鍼鍾鎂鎄鎇鎊鎌鎓鎔鎖鎘鎚鎛鎝鎡鎢鎣鎦鎧鎩鎪鎬鎭鎮鎰鎲鎳鎵鎶鎸鎿鏃鏇鏈鏌鏍鏏鏐鏑鏗鏘鏜鏝鏞鏟鏡鏢鏤鏨鏰鏵鏷鏹鏺鏻鏽鐃鐄鐇鐋鐍鐏鐐鐒鐓鐔鐘鐙鐝鐠鐥鐦鐧鐨鐩鐫鐮鐯鐲鐳鐵鐶鐸鐺鐽鐿鑄鑊鑌鑑鑒鑔鑕鑞鑠鑣鑥鑪鑭鑰鑱鑲鑷鑹鑼鑽鑾鑿钁钂長門閂閃閆閈閉開閌閎閏閑閒間閔閘閡閣閤閥閨閩閫閬閭閱閲閶閹閻閼閽閾閿闃闆闇闈闉闊闋闌闍闐闑闒闓闔闕闖關闞闠闡闢闤闥陘陝陞陣陰陳陸陽隉隊階隑隕際隤隨險隮隯隱隴隸隻雋雖雙雛雜雞離難雲電霑霢霧霽靂靄靆靈靉靚靜靝靦靨鞏鞝鞦鞽韁韃韆韉韋韌韍韓韙韜韝韞韻響頁頂頃項順頇須頊頌頍頎頏預頑頒頓頔頗領頜頠頡頤頦頫頭頮頰頲頴頵頷頸頹頻頽顆題額顎顏顒顓顔顗願顙顛類顢顥顧顫顬顯顰顱顳顴風颭颮颯颱颳颶颸颺颻颼飀飄飆飈飛飠飢飣飥飩飪飫飭飯飱飲飴飼飽飾飿餃餄餅餈餉養餌餎餏餑餒餓餕餖餗餘餚餛餜餞餡館餬餱餳餵餶餷餸餺餼餾餿饁饃饅饈饉饊饋饌饑饒饗饘饜饞饢馬馭馮馱馳馴馹馼駁駃駉駐駑駒駓駔駕駘駙駛駝駟駡駢駪駭駰駱駸駼駿騁騂騄騅騊騌騍騎騏騑騖騙騞騠騤騧騫騭騮騰騱騵騶騷騸騾驀驁驂驃驄驅驊驌驍驎驏驕驗驚驛驟驢驤驥驦驪驫骯髏髒體髕髖髮鬆鬍鬚鬢鬥鬧鬨鬩鬮鬱鬹魎魘魚魛魟魢魨魯魴魷魺鮀鮁鮃鮆鮈鮊鮋鮍鮎鮐鮑鮒鮓鮚鮜鮝鮞鮟鮠鮡鮣鮦鮪鮫鮭鮮鮳鮶鮸鮺鯀鯁鯇鯉鯊鯒鯔鯕鯖鯗鯛鯝鯡鯢鯤鯧鯨鯪鯫鯰鯴鯷鯻鯽鯿鰁鰂鰃鰆鰈鰉鰊鰌鰍鰏鰐鰒鰓鰛鰜鰟鰠鰣鰤鰥鰧鰨鰩鰭鰮鰱鰲鰳鰵鰶鰷鰹鰺鰻鰼鰾鱀鱂鱅鱇鱈鱉鱒鱔鱖鱗鱘鱚鱝鱟鱠鱣鱤鱧鱨鱭鱯鱲鱷鱸鱺鳥鳧鳩鳬鳲鳳鳴鳶鳾鴆鴇鴉鴒鴕鴛鴝鴞鴟鴣鴦鴨鴯鴰鴴鴷鴻鴿鵁鵂鵃鵏鵐鵑鵒鵓鵜鵝鵟鵠鵡鵪鵬鵮鵯鵰鵲鵷鵾鶄鶇鶉鶊鶓鶖鶘鶚鶠鶡鶥鶩鶪鶬鶯鶱鶲鶴鶹鶺鶻鶼鶿鷀鷁鷂鷄鷉鷊鷓鷖鷗鷙鷚鷟鷥鷦鷫鷭鷯鷲鷳鷴鷸鷹鷺鷽鸂鸇鸊鸌鸏鸑鸕鸘鸚鸛鸝鸞鹵鹹鹺鹼鹽麗麥麩麪麫麬麯麳麴麵麼麽黃黌點黨黲黴黶黷黽黿鼂鼉鼕鼴齊齋齎齏齒齔齕齗齘齙齜齟齠齡齣齦齧齪齬齮齯齲齶齷齼龍龎龐龑龔龕龜鿁鿓';
  var B = '㑔㑇㐹刾𠵾㘎㚯㛣𡞱㟆𫵷㤘㨫㧐擜𤠋𥇢䀥鿎䌶䌺䌻䌿䌾䍠䎬𬜯䙌䜧䞍𫟦䦂鿏𬭯䥾䦶䦷𨸟𫠊䯅鲃䲣䲝鳚鳤鹮丢并干乱亘亚伫布占并来仑侣局俣系伣侠伡私伥俩俫仓个们幸伦㑈伟㐽侧侦伪㐷杰伧伞备家佣偬传伛债伤倾偻仅佥侨仆伪𫢸侥偾雇价仪俊侬亿侩俭傤傧俦侪尽偿优储俪㑩傩傥俨凶兑儿兖内两册胄幂净冻凛凯别删刭则克刹刬刚剥剐剀创铲划札剧刘刽刿剑㓥剂㔉劲动务勋胜劳势𪟝勚劢勋励劝匀匦汇匮区协恤却即厍厕历厌厉厣参叁丛咤吴呐吕呙员呗念问启哑启唡㖞唤丧吃乔单哟呛啬唝吗呜唢𠮶哔叹喽啯呕啧尝唛哗唠啸叽哓呒啴恶嘘㖊咝哒哝哕嗳哙喷吨当咛吓哜尝噜啮咽呖𠰷咙向亸喾严嘤啭嗫嚣冁呓啰苏嘱囱囵国围园圆图团坝垭𫭢采执坚垩垴埚尧报场块茔垲埘涂冢坞埙尘𫭟堑𪣻垫坠𫮃堕坛坟垯墙垦坛垱埙压𡋤垒圹垆坛坏垄垅坜坝塆壮壶壸寿够梦伙夹奂奥奁夺奖奋姹妆姗奸𫰛娱娄妇娅娲妫㛀媪妈袅妪妩娴娴婳妫媭娆婵娇嫱嫒嬷嫔婴婶娘㛤娈孙学𡥧孪宫采寝实宁审写宽宠宝将专寻对导尴届尸屃屉屡层屦属冈峰岘岛峡崃昆岗仑峥岽岚岁𫶇㟥嵝崭岖嵚崂峤峣峄峃崄嵘岭屿岳岿峦巅岩𪩘巯卺帅师帐带帧帏㡎帼帻帜币帮帱并干几库厕厢厩厦庼荫厨厮𫷷庙厂庑废广廪庐厅弑吊弪张强𫸩别弹弥弯录汇彟彦雕彨佛后径从徕复征彻恒耻悦悮怅闷凄恶恼恽恻爱惬悫怆恺忾栗态愠惨惭恸惯悫怄怂虑悭庆㥪戚欲忧惫怜凭愦慭惮愤悯怃宪忆恳应怿懔蒙怼懑㤽恹惩懒怀悬忏惧慑恋戆戋戗戬战戯戏户捍抛拼捝挲挟舍扪挨卷扫抡㧏挜挣挂采拣扬换挥搄损摇捣扇揾抢掴掼搂挚抠抟折掺捞挦撑挠㧑挢掸拨抚扑揿挞挝捡拥掳择击挡㧟担据挤抬捣拟摈拧搁掷扩撷摆擞撸㧰扰摅撵拢拦撄搀撺携摄攒挛摊搅揽教敚败叙敌数敛毙敩斓斩断于旗既升时晋𬀪昼晕晖𬀩旸畅暂晔历昙晓向暧旷𣆐昽晒书会𦛨胧术东拐栅拐查𣐕杆栀枧𬂩条枭棁弃棋枨枣栋㭎栈栖梾桠㭏杨枫桢业极矩干杩荣榅桤构枪杠梿椠椁椮桨椢椝桩乐枞梁楼标枢㭤样榝㭴桪朴树桦椫桡桥机椭横𣓿檩柽档桧槚检樯梼台槟柠槛柜𬃊橹榈栉椟橼栎橱槠栌枥橥榇蘖栊榉樱栏榉权椤栾𣗋榄棂钦叹欧欤欢岁历归殁残殒殇㱮殚僵殓殡㱩歼杀壳壳毁殴毵牦毡氇气氢氩氲泛泛污决没冲况溯泄汹浃𬇙泾涚凉凄泪渌净凌沦渊涞浅涣减沨涡测浑凑𣲗浈涌汤沩准沟温浉涢湿沧灭涤荥汇沪滞渗卤浒浐滚满渔溇𬇹沤汉涟渍涨溆渐浆潨颍泼洁𣲘沩㴋潜润浔溃滗涠涩浇涝沄涧渑泽滪泶𬇕浍淀㳠浊浓㳡𣸣湿泞溁蒙浕济涛㳔滥潍滨溅泺滤澛滢渎㲿泻沈浏濒泸沥潇潆潴泷濑弥潋澜沣滠洒𪷽漓滩𣺼灏㳕湾滦滟滟灾为乌烃无炼炜烟茕焕烦炀㶽煴荧炝𬉼热颎炽𬊤烨灯炖烧𬊈烫焖营灿毁烛烩㶶熏烬焘烁炉烂争为爷尔床墙牍抵牵荦牦犊牺状狭狈狰犹狲犸呆狱狮奖独狯猃狝狞㺍获猎犷兽獭献猕猡现雕珐珲玮玚琐瑶莹玛玱琏𫞩𬍤𬍡琎玑瑷珰㻅环玙瑸玺璇𬍛琼珑璎瓒𤩽瓯瓮产产亩毕画异画当畴叠痉酸痹疴痖疯疡痪瘗疮疟瘆疭瘘瘘疗痨痫瘅愈疠瘪痴痒疖症疬癞癣瘿瘾痈瘫癫发皂皑疱皲皱杯盗盏尽监盘卢荡真眦众𪾢困睁睐睾眍䁖瞒瞆睑蒙眬瞩矫朱硁硖砗砚埼硕砀砜确码䂵硙砖硵碜碛矶硗䃅硚础𬒈碍矿砺砾矾砻秘禄祸祯祎祃御禅礼祢祷秃籼税秆䅉棱禀种称谷䅟稣积颖秾穑秽稳获穞窝洼穷窑窎窭窥窜窍窦灶窃竖竞笔笋笕䇲个笺筝札节范筑箧筼筿𬕂笃筛筚𥮾箦篓蓑箪简篑箫檐筜签帘篮𥫣筹䉤箓篯箨籁笼签笾簖篱箩吁粤粽糁粪粮团粝籴粜纟纠纪纣𬘓约红纡纥纨纫纹纳纽纾纯纰纼纱纮纸级纷纭纴𬘘纺䌷扎细绂绁绅纻绍绀绋绐绌终弦组䌹绊绗结绝绦绔绞络绚给绒𬘡绖统丝绛绝绢𫄨绑绡𬘫绠绨绣绤𬘩绥䌼捆经𫄧综𬘭缍绿𫟅绸绻𬘯𬘬线绶维绹绾纲网绷缀彩纶绺绮绽绰绫绵绲缁紧绯绿绪绬绱缃缄缂线缉缎缔缗缘缌编缓缅纬缑缈练缏缇致缊萦缙缢缒绉缣缊缞缚缜缟缛县绦缝缡缩𬙂纵缧䌸纤缦絷缕缥总绩绷缫缪缯织缮缭绕绣缋绳绘系茧缰缳缲缴𫄷䍁绎𦈡继缤缱䍀𫄸𬙊颣缬纩续累缠缨才𬙋纤缵缆钵䓨坛罂坛罚骂罢罗罴羁芈群羟羡义膻习玩翚翘翙耧耢圣闻联聪声耸聩聂职聍听聋肃胁脉胫唇修脱胀肾胨脶脑肿脚肠腽腘肤䏝胶𦝼腻胆脍脓脸脐膑腊胪脏脔臜卧临台与兴举旧铺馆舱舣舰舻艰艳刍兹荆庄茎荚苋华庵烟苌莱万荝莴叶荭着荮苇药荤𫇭搜莼莳蒀莅苍荪席盖莲苁莼荜𬜬卜参蒌蒋葱茑荫𫈟𫇭荨蒇荞荬芸莸荛蒉荡芜萧蓣蕰荟蓟芗姜蔷荙莶荐萨䓕苧䓓苔荠蓝荩艺药薮䓖蕴苈蔼蔺萚蕲芦苏蕴苹藓蔹𦻕茏兰蓠萝蔂𬟁处虚虏号亏虬蛱蜕蚬𬟽蚀猬虾虱蜗蛳蚂萤䗖蝼螀蛰蝈螨虮蝉蛲虫𫊻蛏蚁蚃蝇虿蝎蛴蝾蚝蜡蛎蟏蛊蚕蛮众蔑术同胡卫冲衮夹袅里补装里制复裈袆裤裢褛亵𫌀裥裥袯袄裣裆褴袜摆衬袭襕核见觃规觅视觇觋觍觎亲觊觏觐觑觉览觌观觞觯触讠订讣计讯讧讨𬣙讦讱训讪讫托记讹讶讼䜣诀讷讻访设许诉诃诊注证𧮪诂诋讵诈诒诏评诐诇诎诅𬣞词咏诩询诣试诗𬣳诧诟诡诠诘话该详诜𫍣诙诖诔诛诓夸志认诳诶诞诱诮语诚诫诬误诰诵诲说说谁课谇诽谊訚调谄谆谈诿请诤诹诼谅𬣡论谂谀谍谞谝𬤊谥诨谔谛谐谏谕咨讳𬤇谙𫍯谌讽诸谚谖诺谋谒谓誊诌谎谜𫍲谧谑谡谤谦谥讲谢谣谣谟谪谬谫讴谨谩哗证谲讥𬤝谮识谯谭谱𫍽噪谵毁译议谴护诪誉谫读谉变詟䜩雠谗让谰谶赞谠谳溪岂竖丰艳猪豮狸猫䝙贝贞贠负财贡贫货贩贪贯责贮贳赀贰贵贬买贷贶费贴贻贸贺贲赂赁贿赅资贾贼赈赊宾赇赒赉赐赏赔赓贤卖贱赋赕质赍账赌䞐赖赗赚赙购赛赜贽赘赟赠赞赝赡赢赆赃赑赎赝赣赃赪赶赵趋趱迹践逾踊跄跸迹跖蹒踪跷跶趸踌跻跃䟢踯跞踬蹰跹蹑蹿躜躏躯车轧轨军𫐄轪轩轫轭𬨂软轷轸轱轴轵轺轲轶轼较𨐈辂辁辀载轾𪨶辄挽辅轻𫐐辆辎辉辋辍辊辇辈轮辌𫐓辑辏𬨎输辐辒辗舆辒毂辖辕辘转辙轿辚轰辔轹轳办辞辫辩农回径这连周进游运过达违遥逊递远溯适迟绕迁选遗辽迈还迩边逻逦郏邮郓乡邹邬郧邓𬩽郑邻郸𫑡邺郐邝酂郦腌酝丑酝蒏糖医酱酦𬪩酿衅酾酽释厘钅钆钇钌钊钉钋针钓钐扣钏钒𬬩钗钍钕钎䥺𬬱钯钫钘钭钥𫓧钚钠钝钩钤钣钑钞钮钧钟钙钬钛钪铌铈钶铃钴钹铍钰钸铀钿钾巨钻铊铉𬬿铇铋铂钷钳铆铅𫟷钺钵钩𬬸钲𬭁钼钽𬬹锫铏𫟹铰铒铬铪银铳铜𫓯铚铣铨铢铭铫铦衔铑铷铱铟铵铥铕铯铐铞锐𨱇销锈锑锉铝锒锌钡铤铗𬭎锋𫓶铻锊锓铘锄锃锔锇铓铺锐铖锆锂铽锍锯𬬮钢𬬭锞录锖锫锩铔锥锕锟锤锱铮锛𬭚锬锭锜钱𫓹锦锚锠锡锢错录锰表铼镎锝锨锪钫钔锴锳炼锅镀锷铡钖锻锽锸锲锘锹𬭤锾键锶锗针钟镁锿镅镑镰𬭩镕锁镉锤镈𨱏镃钨蓥镏铠铩锼镐镇镇镒镋镍镓鿔镌镎镞旋链镆镙𬭬镠镝铿锵镗镘镛铲镜镖镂錾镚铧镤镪䥽𬭸锈铙𨱑𫔍铴𫔎𨱔镣铹镦镡钟镫镢镨䦅锎锏镄𬭼镌镰䦃镯镭铁镮铎铛𫟼镱铸镬镔鉴鉴镲锧镴铄镳镥𬬻镧钥镵镶镊镩锣钻銮凿镢镋长门闩闪闫闬闭开闶闳闰闲闲间闵闸阂阁合阀闺闽阃阆闾阅阅阊阉阎阏阍阈阌阒板暗闱𬮱阔阕阑阇阗𫔶阘闿阖阙闯关阚阓阐辟阛闼陉陕升阵阴陈陆阳陧队阶𬮿陨际𬯎随险𬯀陦隐陇隶只隽虽双雏杂鸡离难云电沾霡雾霁雳霭叇灵叆靓静靔腼靥巩绱秋鞒缰鞑千鞯韦韧韨韩韪韬鞲韫韵响页顶顷项顺顸须顼颂𫠆颀颃预顽颁顿𬱖颇领颌𬱟颉颐颏𫖯头颒颊颋颕𫖳颔颈颓频颓颗题额腭颜颙颛颜𫖮愿颡颠类颟颢顾颤颥显颦颅颞颧风飐飑飒台刮飓飔飏飖飕飗飘飙飚飞饣饥饤饦饨饪饫饬饭飧饮饴饲饱饰饳饺饸饼糍饷养饵饹饻饽馁饿馂饾𫗧余肴馄馃饯馅馆糊糇饧喂馉馇𩠌馎饩馏馊馌馍馒馐馑馓馈馔饥饶飨𫗴餍馋馕马驭冯驮驰驯驲𫘜驳𫘝𬳶驻驽驹𬳵驵驾骀驸驶驼驷骂骈𬳽骇骃骆骎𬳿骏骋骍𫘧骓𫘦骔骒骑骐𬴂骛骗𬴃𫘨骙䯄骞骘骝腾𫘬𫘪驺骚骟骡蓦骜骖骠骢驱骅骕骁𬴊骣骄验惊驿骤驴骧骥骦骊骉肮髅脏体髌髋发松胡须鬓斗闹哄阋阄郁鬶魉魇鱼鱽𫚉鱾鲀鲁鲂鱿鲄𬶍鲅鲆𫚖𬶋鲌鲉鲏鲇鲐鲍鲋鲊鲒鲘鲞鲕𩽾𬶏𬶐䲟鲖鲔鲛鲑鲜鲓鲪𩾃鲝鲧鲠鲩鲤鲨鲬鲻鲯鲭鲞鲷鲴鲱鲵鲲鲳鲸鲮鲰鲇鲺鳀𬶟鲫鳊鳈鲗鳂䲠鲽鳇𬶠䲡鳅鲾鳄鳆鳃鳁鳒鳑鳋鲥𫚕鳏䲢鳎鳐鳍鳁鲢鳌鳓鳘𬶭鲦鲣鲹鳗鳛鳔𬶨鳉鳙𩾌鳕鳖鳟鳝鳜鳞鲟𬶮鲼鲎鲙鳣鳡鳢鲿鲚鳠𫚭鳄鲈鲡鸟凫鸠凫鸤凤鸣鸢䴓鸩鸨鸦鸰鸵鸳鸲鸮鸱鸪鸯鸭鸸鸹鸻䴕鸿鸽䴔鸺鸼𬷕鹀鹃鹆鹁鹈鹅𫛭鹄鹉鹌鹏鹐鹎雕鹊鹓鹍䴖鸫鹑鹒鹋鹙鹕鹗𬸘鹖鹛鹜䴗鸧莺𬸣鹟鹤鹠鹡鹘鹣鹚鹚鹢鹞鸡䴘鹝鹧鹥鸥鸷鹨𬸦鸶鹪鹔𬸪鹩鹫鹇鹇鹬鹰鹭鸴㶉鹯䴙鹱鹲𬸚鸬鹴鹦鹳鹂鸾卤咸鹾碱盐丽麦麸面面𤿲曲𪎌曲面么么黄黉点党黪霉黡黩黾鼋鼌鼍冬鼹齐斋赍齑齿龀龁龂𬹼龅龇龃龆龄出龈啮龊龉𬺈𫠜龋腭龌𬺓龙厐庞䶮龚龛龟䜤鿒';
  var M = null;
  function map() { if (M) return M; M = new Map(); var a = Array.from(A), b = Array.from(B); for (var i = 0; i < a.length; i++) M.set(a[i], b[i]); return M; }
  // 詞：台灣用語換成大陸用語。逐字轉換換不到這些（阿嬤→阿嬷，大陸說「奶奶」）。
  //   寫法「詞=換成」，或「詞=換成=前面接到這些就不換=後面接到這些就不換」（多個用逗號分開）。
  //   左邊寫繁體：載入時先逐字轉成簡體再比對，所以頁面上本來就是簡體的字也換得到。右邊直接寫大陸的寫法。
  //   一個詞在不同地方意思不一樣的不放（檔案、預設、儲存、貼上、研究所、樂團、泡麵…）：寧可少換，也不要換錯。
  var WORDS = [
    // 稱呼
    '阿嬤=奶奶', '阿公=爷爷', '阿伯=大爷==拉', '阿北=大爷', '阿桑=大妈', '歐巴桑=大妈', '歐吉桑=大叔', '阿嬸=大婶', '阿叔=大叔', '阿母=妈妈', '阿爸=爸爸',
    '頭家娘=老板娘', '頭家=老板', '少年仔=小伙子', '少年欸=小伙子', '囝仔=孩子', '工讀生=兼职生', '護理師=护士', '護理站=护士站',
    '國小生=小学生=中', '國中生=初中生=中', '姊=姐', '妳=你', '牠=它',
    // 台語、語氣詞
    '歹勢=不好意思', '黑白講=胡说八道', '夭壽=要命', '做夥=一起', '呷飯=吃饭', '阿娘喂=我的妈呀', '揪團=组团', '好康=好处', '古錐=可爱',
    '喔=哦', '唷=哟', '齁=哦', '蛤？=啊？', '蛤?=啊?', '甚麼=什么',
    // 手機、電腦、網路
    '略過=跳过', '載入=加载', '登入=登录', '登出=退出登录', '搜尋=搜索', '點選=点击', '拖曳=拖动', '捲動=滚动', '選單=菜单', '圖示=图标', '字型=字体',
    '使用者=用户', '相簿=相册', '視窗=窗口', '螢幕=屏幕', '滑鼠=鼠标', '游標=光标', '介面=界面', '程式碼=代码', '應用程式=应用', '程式=程序=方',
    '軟體=软件', '硬體=硬件', '韌體=固件', '網路=网络', '網咖=网吧', '部落格=博客', '按讚=点赞', '直播主=主播==題', '資料夾=文件夹', '隨身碟=U盘', '硬碟=硬盘',
    '記憶體=内存', '伺服器=服务器', '演算法=算法', '資料庫=数据库', '人工智慧=人工智能', '智慧型=智能', '智慧手錶=智能手表', '數位相機=数码相机',
    '品質=质量', '不支援=不支持', '儲值=充值', '行動電源=充电宝', '簡訊=短信', '私訊=私信', '傳訊息=发消息', '訊息=消息', '訊號=信号', '資訊=信息=投,工,師,物,外,融,合,出,集,增,注,薪,天,獨,斥',
    '視訊通話=视频通话', '視訊電話=视频电话', '影片=视频=電,攝', '[貼圖]=[表情]', '列印=打印', '印表機=打印机', '影印=复印',
    '裝置=设备=安,改,組,包,假,偽,喬,盛=藝術', '預設值=默认值', '回覆=回复', '答覆=答复', '匯入=导入', '匯出=导出', '快取=缓存', '逾時=超时', '位址=地址',
    '解析度=分辨率', '相容=兼容=水火不', '推播=推送', '頻寬=带宽', '高畫質=高清', '音訊=音频=語,聲=息,號', '重新整理頁面=刷新页面', '重新整理畫面=刷新画面',
    '金鑰=密钥', '身分=身份', '擷取=截取', '辨識=识别==度', '專案=项目', '隱私權=隐私', '電子信箱=电子邮箱',
    '設定=设置=角色,人物,世界觀,世界,背景,遊戲,故事,劇情,人,官方,原作',
    '帳=账=蚊,營,床,紗=篷,棚,幕,子',
    // 交通、店家
    '捷運=地铁', '公車站=公交站', '公車=公交车=辦', '計程車=出租车', '機車=摩托车=很,好,超,真,太,夠,麼', '腳踏車=自行车', '月台=站台', '停車格=车位',
    '悠遊卡=交通卡', '地下道=地下通道', '電扶梯=扶梯', '便利商店=便利店', '超商=便利店', '量販店=大卖场', '傳統市場=菜市场', '藥局=药店', '健保=医保', '外送=外卖=額,另,再,向,往,對', '宅配=快递',
    // 吃的、用的
    '便當=盒饭', '鳳梨=菠萝==酥', '高麗菜=卷心菜', '花椰菜=西兰花', '芭樂=番石榴', '奇異果=猕猴桃', '酪梨=牛油果', '柳丁=橙子', '鮪魚=金枪鱼', '鮭魚=三文鱼',
    '洋芋片=薯片', '起司=芝士', '優格=酸奶', '優酪乳=酸奶', '美乃滋=蛋黄酱', '可頌=牛角包', '九層塔=罗勒', '地瓜=红薯', '義大利=意大利', '內用區=堂食区',
    '電鍋=电饭锅', '瓦斯爐=燃气灶', '瓦斯=煤气=格', '塑膠=塑料', '寶特瓶=塑料瓶', '保特瓶=塑料瓶', '洗髮精=洗发水', '沐浴乳=沐浴露', '洗面乳=洗面奶',
    '考卷=试卷', '原子筆=圆珠笔', '立可白=涂改液', '立可帶=修正带', '迴紋針=回形针', '釘書機=订书机',
    // 單位
    '公尺=米', '公分=厘米==母', '公升=升', '公克=克',
  ];
  // 逐字轉換轉錯的：著 → 着、乾 → 干，但這幾個詞要留原來的字。讀音也跟著這些字走，轉語音（say）時一樣要修
  var FIX = [
    '顯著=显著', '著名=著名=穿,戴,帶,掛,印,寫,刻,標,別,頂,打,喊,叫,念,唸,記,背,點,冒,借,用,拿,舉,留,繡,貼,簽=字,片,牌,單,冊,額,號,義,目,次', '卓著=卓著', '巨著=巨著', '專著=专著', '著稱=著称',
    '著作=著作=跟,隨,照,對,看,聽,拿,等,忙,趕,想,陪,試,寫,急,帶,為,學,幫,當,守,盯=者,業,文,畫,答,怪,樂,弄,為,主,對,戰,秀,飯,操,夢', '名著=名著', '原著=原著', '編著=编著', '論著=论著', '合著=合著', '譯著=译著', '土著=土著', '著述=著述',
    '乾坤=乾坤', '乾隆=乾隆', '瞭解=了解', '明瞭=明了'
  ];
  WORDS = WORDS.concat(FIX);
  var WR = null, WV = null;
  function chars(s) { var m = map(), out = ''; for (var ch of s) out += m.get(ch) || ch; return out; }
  function words() {
    if (WR) return WR; WV = Object.create(null); var keys = [];
    for (var i = 0; i < WORDS.length; i++) {
      var p = WORDS[i].split('='), k = chars(p[0]);
      WV[k] = { to: p[1], pre: p[2] ? chars(p[2]).split(',') : null, post: p[3] ? chars(p[3]).split(',') : null }; keys.push(k);
    }
    keys.sort(function (a, b) { return b.length - a.length; });                 // 長的詞先比（「公車站」先於「公車」）
    WR = new RegExp(keys.map(function (k) { return k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|'), 'g');
    return WR;
  }
  function keep(v, s, at, w) {
    var i;
    if (v.pre) for (i = 0; i < v.pre.length; i++) if (s.slice(Math.max(0, at - v.pre[i].length), at) === v.pre[i]) return true;
    if (v.post) for (i = 0; i < v.post.length; i++) if (s.substr(at + w.length, v.post[i].length) === v.post[i]) return true;
    return false;
  }
  function phrase(s) { return swap(s, words()); }
  function swap(s, re) {
    var out = '', last = 0, m;
    re.lastIndex = 0;
    while ((m = re.exec(s))) {
      var w = m[0], at = m.index, v = WV[w];
      // 這裡不換，就從下一個字再找（「語音訊息」：「音訊」不換，接著「訊息」照樣換成「消息」）
      if (keep(v, s, at, w)) { re.lastIndex = at + 1; continue; }
      out += s.slice(last, at) + v.to; last = at + w.length;
    }
    return last ? out + s.slice(last) : s;
  }
  /** 給語音合成用：只換字形，不換用語（捷運還是唸捷運）。國內的語音模型幾乎只學過簡體，送繁體常常唸錯。
      日文、韓文不動（漢字的寫法不一樣）。 */
  var FR = null;
  function say(s) {
    if (!s || typeof s !== 'string' || /[\u3040-\u30ff\uac00-\ud7af]/.test(s)) return s;
    words();
    if (!FR) FR = new RegExp(FIX.map(function (x) { return chars(x.split('=')[0]); }).sort(function (a, b) { return b.length - a.length; }).join('|'), 'g');
    return swap(chars(s), FR);
  }
  function conv(s) {
    if (!s || typeof s !== 'string') return s;
    var m = map(), out = '', hit = false;
    for (var ch of s) { var r = m.get(ch); if (r) { out += r; hit = true; } else out += ch; }
    if (!hit) out = s;
    var w = phrase(out);
    return w === s ? s : w;
  }
  function lang() { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } }
  // The shell runs before the iframe dictionaries. Follow the same locale
  // precedence as os/i18n.js even before the first explicit preference.
  function simplified() {
    if (window.WarmthI18n?.lang) return window.WarmthI18n.lang() === 'zh-Hans';
    const saved = lang();
    const list = window.navigator?.languages || [window.navigator?.language];
    for (const value of [saved, ...list]) {
      const code = String(value || '').trim();
      if (/^zh(?:[-_]?(?:hans|cn|sg)|$)/i.test(code)) return true;
      if (/^(?:zh[-_]?(?:hant|tw|hk|mo)|ja|ko|en)/i.test(code)) return false;
    }
    return false;
  }
  var on = simplified();
  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, NOSCRIPT: 1, TEMPLATE: 1 };
  var ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  function skip(el, included) {
    var p = el;
    for (; p && p.nodeType === 1; p = p.parentNode) {
      if (included?.has(p)) break;
      if (SKIP[p.tagName] || p.isContentEditable || p.hasAttribute?.('data-no-hans')) return true;
    }
    // Only share decisions within one synchronous pass. A node can move
    // into a private/editor subtree before the next batch of mutations.
    if (included) for (var q = el; q !== p; q = q.parentNode) included.add(q);
    return false;
  }
  // 保險絲：別的程式（某一頁自己的 MutationObserver）如果一直把同一塊字改回繁體，兩邊會在同一輪微任務裡互相改個不停，
  // 計時器永遠輪不到，整個分頁就卡死（開場頁曾經這樣：簡體時按不了「輕觸，進入夢境」）。
  // 所以：在「計時器還沒輪到」的這一輪裡，同一個元素被轉成同樣的字超過 LIMIT 次，就放過它（那一塊維持原樣），不再跟對方搶。
  // 正常的更新（AI 逐字回覆、倒數、重畫清單）每次都隔著計時器，或每次的字不一樣，不會被算進來。
  var LIMIT = 24, burst = null, lost = new WeakSet();
  function fighting(el, out) {
    if (!el) return false;
    if (lost.has(el)) return true;
    if (!burst) { burst = new Map(); setTimeout(function () { burst = null; }, 0); }
    var h = burst.get(el); if (!h) burst.set(el, (h = Object.create(null)));
    var n = h[out] = (h[out] || 0) + 1;
    if (n <= LIMIT) return false;
    lost.add(el);
    try { console.warn('[yw-hans] 有別的程式一直把這段字改回去，這一塊不再轉換：' + String(out).slice(0, 24)); } catch (e) { /* 沒有 console 就算了 */ }
    return true;
  }
  // Keep a reversible view, never a copy of the message store. Detached
  // virtual rows are collectible, and later edits win over an old translation.
  var originals = new WeakMap(), labels = new WeakMap(), observer, fontObserver, title;
  // Short labels often repeat across bubbles. Keep a small local table
  // until the current walk ends. Never retain drafts or long messages.
  function label(v, strings) {
    if (!strings || v.length > 64) return conv(v);
    if (strings.has(v)) return strings.get(v);
    var shown = conv(v);
    if (strings.size < 192) strings.set(v, shown);
    return shown;
  }
  function text(n, included, strings) {
    var p = n.parentNode, prev = originals.get(n);
    // Home and chat embed large templates as script text. Do not
    // materialize them, draft text or opted-out content just to skip
    // them later. Reverting only needs nodes this view actually changed.
    if ((!on && !prev) || skip(p, included)) return;
    var v = n.nodeValue;
    if (!on) {
      if (v === prev.shown) n.nodeValue = prev.raw;
      return;
    }
    if (prev && v === prev.shown) return;
    var c = label(v, strings);
    if (c === v || fighting(p, c)) return;
    originals.set(n, {raw:v, shown:c});
    n.nodeValue = c;
  }
  function attrs(el, strings) {
    var record = labels.get(el);
    if (!on && !record) return;
    // Respect app opt-outs for accessible labels and placeholders too.
    // A regular textarea may still translate its label, never its value.
    if (el.closest?.('[data-no-hans]')) return;
    for (var i = 0; i < ATTRS.length; i++) {
      var k = ATTRS[i], v = el.getAttribute(k), prev = record?.[k];
      if (!on) {
        if (prev && v === prev.shown) el.setAttribute(k,prev.raw);
        continue;
      }
      if (!v || v === prev?.shown) continue;
      var c = label(v, strings);
      if (v === c || fighting(el,k+'='+c)) continue;
      if (!record) { record = Object.create(null); labels.set(el,record); }
      record[k] = {raw:v,shown:c};
      el.setAttribute(k,c);
    }
  }
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { text(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    if (root.nodeType === 1) { if (SKIP[root.tagName]) return; attrs(root); }
    var tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), n;
    var included = root.firstElementChild ? new WeakSet() : null;
    var strings = on && included ? new Map() : null;
    while ((n = tw.nextNode())) text(n, included, strings);
    if (root.querySelectorAll) { var els = root.querySelectorAll('[placeholder],[title],[aria-label],[alt]'); for (var i = 0; i < els.length; i++) attrs(els[i], strings); }
  }
  function start() {
    if (!on || observer || !document.body) return;
    walk(document.body);
    title = {raw:document.title, shown:conv(document.title)};
    if (title.raw !== title.shown) document.title = title.shown;
    observer = new MutationObserver(function (list) {
      for (var i = 0; i < list.length; i++) {
        var r = list[i];
        if (r.type === 'childList') for (var j = 0; j < r.addedNodes.length; j++) walk(r.addedNodes[j]);
        else if (r.type === 'characterData') text(r.target);
        else if (r.type === 'attributes') attrs(r.target);
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  function setLang(code) {
    try { localStorage.setItem(KEY, code); } catch (e) { /* 存不了就算了 */ }
    var top = window; try { top = window.top || window; } catch (e) { top = window; }
    try { top.location.reload(); } catch (e) { location.reload(); }
  }
  // 登入畫面（yowen-id.js 的卡片）加一個「繁／简」切換
  // 開場的「輕觸，進入夢境」下面、登入卡（intro）、舊的 YOWEN ID 卡片：都放一個
  function loginToggle() {
    [['#gateHint', 'after'], ['#authCard', 'prepend'], ['#loginCard', 'prepend'], ['.yid-card .yid-brand', 'append']].forEach(function (t) {
      var el = document.querySelector(t[0]); if (!el) return;
      var host = t[1] === 'after' ? el.parentNode : el; if (!host || host.querySelector(':scope > .yw-lang')) return;
      var box = makeToggle();
      if (t[1] === 'after') host.insertBefore(box, el.nextSibling); else if (t[1] === 'prepend') host.insertBefore(box, host.firstChild); else host.appendChild(box);
    });
  }
  function makeToggle() {
    if (!document.getElementById('yw-lang-css')) { var st = document.createElement('style'); st.id = 'yw-lang-css'; st.textContent = '.yw-lang{position:relative;z-index:5;display:flex;width:max-content;gap:2px;margin:10px auto 0;padding:3px;border-radius:16px;background:rgba(255,255,255,.07);box-shadow:inset 0 0 0 1px rgba(255,255,255,.12)}.yw-lang button{min-width:44px;height:26px;padding:0 10px;border:0;border-radius:13px;font:600 12.5px/26px -apple-system,"PingFang TC","PingFang SC",sans-serif;color:rgba(232,237,246,.7);background:none;cursor:pointer}.yw-lang button[aria-pressed="true"]{color:#fff;background:linear-gradient(120deg,#4B9BFF,#1677FF);box-shadow:0 4px 12px -4px rgba(22,119,255,.8)}'; document.head.appendChild(st); }
    var box = document.createElement('div'); box.className = 'yw-lang'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', '語言'); box.setAttribute('data-no-hans', '');
    box.innerHTML = '<button type="button" data-l="zh-Hant" aria-pressed="' + !on + '">繁體</button><button type="button" data-l="zh-Hans" aria-pressed="' + on + '">简体</button>';
    box.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); var b = e.target.closest('[data-l]'); if (!b) return; var l = b.getAttribute('data-l'); if ((l === 'zh-Hans') !== on) setLang(l); });
    return box;
  }
  if (window === window.top) {
    var lt = 0; new MutationObserver(function () { if (!lt) lt = requestAnimationFrame(function () { lt = 0; loginToggle(); }); }).observe(document.documentElement, { childList: true, subtree: true });
  }
  // 簡體時字型也換成簡體字形。各頁的字體寫的是「Noto Sans TC／Noto Serif TC」，這兩套沒有「乐、这、门」這類簡體字，
  // 缺的字會掉到後面的字型，結果同一行出現兩種字體（「音乐」的音是明體、乐是黑體）。
  // 做法：把頁面上 Google Fonts 的 TC 樣式表換成同字重的 SC 版，但字型名字照樣叫 TC，所以每一頁的 font-family 都不用改。
  // 抓不到（離線、被擋）就維持原樣，不影響其他功能。
  var F_URL = /^https:\/\/fonts\.googleapis\.com\/css2?\?/, F_TC = /Noto\+(Sans|Serif)\+TC/, fCss = {};
  function scCss(url) {
    if (!fCss[url]) fCss[url] = fetch(url.replace(/Noto\+Sans\+TC/g, 'Noto+Sans+SC').replace(/Noto\+Serif\+TC/g, 'Noto+Serif+SC'))
      .then(function (r) { if (!r.ok) throw new Error('font css ' + r.status); return r.text(); })
      .then(function (t) { return t.replace(/'Noto Sans SC'/g, "'Noto Sans TC'").replace(/'Noto Serif SC'/g, "'Noto Serif TC'"); });
    return fCss[url];
  }
  function scFont(link) {
    if (!link || link.tagName !== 'LINK' || link.__ywSc) return;
    var href = link.href || '';
    if (!/stylesheet/i.test(link.rel || '') || !F_URL.test(href) || !F_TC.test(href)) return;
    var ticket = link.__ywSc = {disabled:link.disabled};
    scCss(href).then(function (css) {
      if (!on || link.__ywSc !== ticket || !link.isConnected) return;
      var st = document.createElement('style'); st.setAttribute('data-yw-sc-font', ''); st.textContent = css;
      if (link.parentNode) link.parentNode.insertBefore(st, link.nextSibling); else (document.head || document.documentElement).appendChild(st);
      link.disabled = true;   // 原本的 TC 樣式表停用（元素留著：有的頁面用 id 判斷載過沒）
    }).catch(function () { delete fCss[href]; if (link.__ywSc === ticket) link.__ywSc = null; });
  }
  function scFonts() {
    if (typeof fetch !== 'function') return;
    var ls = document.querySelectorAll('link[href*="fonts.googleapis.com"]');
    for (var i = 0; i < ls.length; i++) scFont(ls[i]);
    fontObserver = new MutationObserver(function (list) {
      for (var i = 0; i < list.length; i++) for (var j = 0; j < list[i].addedNodes.length; j++) {
        var n = list[i].addedNodes[j];
        if (n.nodeType !== 1) continue;
        if (n.tagName === 'LINK') scFont(n);
        else if (n.firstElementChild && n.querySelectorAll) { var k = n.querySelectorAll('link[href*="fonts.googleapis.com"]'); for (var m = 0; m < k.length; m++) scFont(k[m]); }
      }
    });
    fontObserver.observe(document.documentElement, { childList: true, subtree: true });
  }
  function enable() {
    try { scFonts(); } catch (e) { /* 字型換不成就算了 */ }
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start, {once:true});
  }
  function sync() {
    var next = simplified();
    if (next === on) return;
    on = window.YWHans.on = next;
    if (on) { enable(); return; }
    observer?.disconnect(); fontObserver?.disconnect();
    observer = fontObserver = null;
    walk(document.body);
    if (title && title.shown === document.title) document.title = title.raw;
    originals = new WeakMap(); labels = new WeakMap(); lost = new WeakSet();
    document.querySelectorAll('style[data-yw-sc-font]').forEach(function (el) { el.remove(); });
    document.querySelectorAll('link[href*="fonts.googleapis.com"]').forEach(function (link) {
      if (link.__ywSc) { link.disabled = link.__ywSc.disabled; link.__ywSc = null; }
    });
  }
  window.YWHans = { on: on, conv: conv, say: say, setLang: setLang };
  if (on) enable();
  document.addEventListener('warmth:lang', sync);
  window.addEventListener?.('storage', function (e) {
    if (e.key !== KEY || simplified() === on) return;
    // Preserve the login screen's existing language-switch flow. Switching
    // in Settings must not restart the whole OS or cancel an active chat.
    if (window === window.top && !window.WarmthOS?.visible) location.reload();
    else sync();
  });
})();
