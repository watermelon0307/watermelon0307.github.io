// Coordinates are in the 941 x 1672 art, not the viewport. Keep the target
// on the prop, even if the caption is offset or switched off.
const rooms={
  ocean:{
    alt:'深海拱窗下的水晶吊燈、收音機與珍珠茶席',
    lights:[[50,29,33],[60,38,14],[31,56,12],[69,55,15],[56,85,26]],
    spots:[
      [50,30,'水晶吊燈','Studio.dc','介面','Studio','above'],
      [64,40,'水母','Dream','夢境','Dreams','right'],
      [23,55,'收音機','Music.dc','音樂','Music','above'],
      [71,54,'點心架','Read','一起看書','Read','above'],
      [49,57,'茶壺','Main.dc','聊天','Chat','below']
    ]
  },
  vapor:{
    alt:'玻璃穹頂下的雲海、星球、唱機與水晶愛心',
    lights:[[50,38,24],[65,27,15],[10,51,13],[83,48,11],[50,62,22]],
    spots:[
      [66,27,'星環','Dream','夢境','Dreams','left'],
      [16,51,'電腦','Diary.dc','手帳','Journal','above'],
      [84,55,'唱機','Music.dc','音樂','Music','above'],
      [50,60,'水晶愛心','Main.dc','聊天','Chat','above'],
      [33,65,'書堆','Read','一起看書','Read','below'],
      [68,63,'相機','Album','相簿','Photos','below']
    ]
  },
  christmas:{
    alt:'雪松與群山前的搖椅、茶几、古董相機和聖誕樹',
    lights:[[50,14,36],[32,55,20],[9,58,16],[53,76,18]],
    spots:[
      [54,19,'水晶吊燈','Clock.dc','時鐘','Clock','right'],
      [34,36,'雪山','Dream','夢境','Dreams','right'],
      [35,56,'茶具','Read','一起看書','Read','above'],
      [69,56,'搖椅','Main.dc','聊天','Chat','above'],
      [53,74,'相機','Album','相簿','Photos','right']
    ]
  },
  valentine:{
    alt:'金色拱窗下的木製書桌、巧克力塔、粉色打字機和火漆信',
    lights:[[26,23,14],[73,23,14],[50,37,26],[71,45,12],[50,56,24]],
    spots:[
      [50,21,'古董鐘','Clock.dc','時鐘','Clock','below'],
      [24,55,'巧克力塔','Main.dc','聊天','Chat','above'],
      [50,54,'打字機','Diary.dc','手帳','Journal','above'],
      [76,56,'火漆信','Letters.dc','信箱','Letters','above'],
      [79,70,'緞帶禮盒','Favorites','收藏','Favorites','left']
    ]
  },
  gothic:{
    alt:'月光映照的薔薇花窗、燭台、三角鋼琴與玻璃花罩',
    lights:[[50,11,31],[56,30,19],[17,40,13],[82,42,12],[79,51,14],[48,59,22]],
    spots:[
      [56,30,'月光花窗','Dream','夢境','Dreams','left'],
      [42,51,'琴譜','Read','一起看書','Read','above'],
      [34,59,'鋼琴','Music.dc','音樂','Music','left'],
      [78,51,'玻璃薔薇','Main.dc','聊天','Chat','above'],
      [79,58,'信封','Letters.dc','信箱','Letters','below']
    ]
  }
};
export const portraitURL=house=>'manor/houses/'+house.dir+'.webp';
export function portrait(house){
  const {alt,spots,lights}=rooms[house.id];
  const url=portraitURL(house);
  const glints=lights.map(([x,y,r],i)=>'<i style="left:'+x+'%;top:'+y+'%;width:'+r*2+'%;animation-delay:-'+i*1.7+'s"></i>').join('');
  const links=spots.map(([x,y,object,app,name,en,align])=>
    '<a class="jewel '+align+'" style="left:'+x+'%;top:'+y+'%" href="'+app+'.html" aria-label="'+object+'，開啟'+name+'">'+
    '<i></i><span><em lang="en">'+en+'</em><b>'+name+'</b></span></a>').join('');
  return '<div class="salon" style="--art:url(houses/'+house.dir+'.webp)">'+
    '<div class="portrait"><img draggable="false" alt="'+alt+'" src="'+url+'" fetchpriority="high">'+
    '<div class="lighting" aria-hidden="true">'+glints+'</div>'+links+'</div></div>';
}
