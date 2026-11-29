window.NC = window.NC || {};
// 區域與地點：open = [開門時, 關門時]，[0, 24] 代表全天；lock 是旗標名稱，旗標成立才會顯示（隱藏地點）
NC.DISTRICTS = [
  { id: 'cbd', name: '霓虹中心商務區', tag: '金融·商務·高端消費', places: [
    { id: 'tower', name: '環球金融中心寫字樓', open: [8, 20], desc: '投簡歷、上班、摸魚、同事八卦' },
    { id: 'exchange', name: '證券交易所', open: [9, 15], desc: '開戶、看行情、買賣股票' },
    { id: 'mall', name: '星耀百貨', open: [10, 22], desc: '買衣服、禮物、高端餐廳約會' },
    { id: 'plaza', name: '中央廣場', open: [0, 24], desc: '街頭表演、發傳單、偶遇路人' }
  ] },
  { id: 'old', name: '舊巷市集生活區', tag: '市井·煙火·底層生活', places: [
    { id: 'night_market', name: '夜市步行街', open: [17, 24], desc: '擺攤、打零工、吃路邊攤' },
    { id: 'rental', name: '老社區出租屋', open: [0, 24], desc: '睡覺、煮飯、和鄰居打招呼' },
    { id: 'noodle', name: '舊巷麵館', open: [11, 23], desc: '吃飯、聊天、兼職服務員' },
    { id: 'flea', name: '舊貨市場', open: [9, 18], desc: '淘二手、賣閒置、撿帶秘密的舊物' }
  ] },
  { id: 'star', name: '星港娛樂演藝區', tag: '追星·出道·娛樂產業', places: [
    { id: 'media', name: '星曜傳媒大樓', open: [9, 21], desc: '報名選秀、試鏡、練習生訓練' },
    { id: 'studio', name: '錄音棚／攝影棚', open: [10, 22], desc: '錄歌、拍雜誌、趕通告' },
    { id: 'arena', name: '霓虹體育館', open: [18, 24], desc: '看演唱會、走紅毯、領獎' },
    { id: 'bar', name: '酒吧／俱樂部', open: [20, 24], desc: '放鬆、應酬、認識圈內人' }
  ] },
  { id: 'tech', name: '瀾核科技園區', tag: '高科技·義體·科研·真相', places: [
    { id: 'lancore', name: '瀾核總部大廈', open: [9, 19], desc: '應聘研究員、上班、產品發布會' },
    { id: 'cyborg', name: '義體改造中心', open: [10, 20], desc: '檢查身體、安裝義體、諮詢風險' },
    { id: 'expo', name: '科技展覽館', open: [10, 18], desc: '看新技術、體驗全息設備' },
    { id: 'backdoor', name: '數據機房後門', open: [0, 24], desc: '駭客入侵、竊取數據、接觸真相', lock: 'found_backdoor' }
  ] },
  { id: 'gray', name: '地下灰線網絡', tag: '黑市·情報·灰色產業', lock: 'found_underground', places: [
    { id: 'blackmarket', name: '黑市市集', open: [18, 24], desc: '買內幕、稀有義體件、禁品' },
    { id: 'intel', name: '情報站', open: [18, 24], desc: '買股市內幕、藝人黑料、公司機密' },
    { id: 'pit', name: '地下拳場／賭場', open: [20, 24], desc: '打黑拳、賭博、借高利貸' },
    { id: 'syndicate', name: '灰線總部', open: [0, 24], desc: '接灰色委託、和瀾核對抗', lock: 'joined_syndicate' }
  ] },
  { id: 'care', name: '市民健康服務區', tag: '醫療·心理·療癒', places: [
    { id: 'counsel', name: '心理諮商所', open: [10, 20], desc: '和心理師談談，紓解壓力' },
    { id: 'hospital', name: '市立醫院', open: [0, 24], desc: '看病、慢性病回診，也有高端私立特需門診' },
    { id: 'clinic', name: '社區診所', open: [8, 21], desc: '感冒與小毛病，掛號快、價格適中' }
  ] },
  { id: 'coast', name: '海堤濱海度假區', tag: '休閒·約會·海景·放鬆', places: [
    { id: 'beach', name: '濱海沙灘', open: [0, 24], desc: '散步、看日出日落、撿貝殼' },
    { id: 'pier', name: '海邊碼頭', open: [6, 22], desc: '釣魚、海鮮大排檔、看貨船' },
    { id: 'cafe', name: '濱海小店', open: [9, 22], desc: '喝咖啡、吃甜點、寫明信片' },
    { id: 'villa', name: '海景別墅區', open: [0, 24], desc: '參觀豪宅、高端社區聚會' }
  ] }
];

// 天氣：w 是抽中的權重，之後新聞與地點事件會依天氣調整
NC.WEATHERS = [
  { id: 'sunny', name: '晴', w: 34 },
  { id: 'cloudy', name: '陰', w: 22 },
  { id: 'rain', name: '雨', w: 20 },
  { id: 'fog', name: '大霧', w: 10 },
  { id: 'haze', name: '灰霧', w: 9 },
  { id: 'meteor', name: '流星雨', w: 5 }
];
