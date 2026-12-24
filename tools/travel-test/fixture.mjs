// 旅行頁的瀏覽器測試共用：拋棄式資料、只連本機、AI 換成固定回覆（記下每次送出去的提示詞）
import {withAngel} from '../check/angel-fixture.mjs';
export const GL=['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader'];
export async function withTravel(run,{size=[390,844],tone='mist',options={},ai=true,prepare}={}) {
  await withAngel(async(page,base)=>{
    await page.evaluate(({tone,ai})=>{
      localStorage.setItem('warmth.ui.tone',tone);
      const db=YWVecMemApp.db;db.setSetting('user',{...db.getSetting('user',{}),onboarded:true,nickname:'小滿'});
      angelAdd('shen',{persona:'地圖修復師，話不多，喜歡舊紙和雨天。',relation:'朋友'});angelAdd('tang',{persona:'花店老闆，愛笑。'});
      db.run("UPDATE characters SET name='沈硯',avatar='/avatars/shenyan.webp' WHERE id='shen'");db.run("UPDATE characters SET name='夏棠' WHERE id='tang'");
      const long=(s,i)=>s+'石階被雨洗得發亮，風裡有烤麵包和舊木頭的氣味。我把地圖折成四折收進口袋，跟著一隻橘貓走了一小段，牠在第三個路口停下來看我。'+(i?'對面有人在收攤，竹簾一格一格放下來。':'我站了一會兒，才想起還沒吃早餐。');
      window.asked=[];
      const plan={city:{name:'京都',en:'Kyoto',iso:'JP',lat:35,lng:135.7},old_name:'',order:'帶一本空白的筆記本就好。',sure:'high',unsure:'',
        stops:[{place:'鴨川邊',time:'清晨',do:'沿著河走',view:'霧氣浮在淺淺的河面上'},{place:'錦市場',time:'午後',do:'買一包茶',view:'成排的玻璃罐與木牌'},{place:'伏見稻荷大社',time:'夜裡',do:'走到半山腰',view:'石燈亮著，紅色鳥居往上延伸'}]};
      window.reply=q=>{
        const sys=String(q.system||q.messages?.map(m=>m.content).join('\n')||JSON.stringify(q)),all=JSON.stringify(q);window.asked.push(all);
        if (/正準備/.test(all)) {
          const p=structuredClone(plan);
          if (/穿越到/.test(all)) {p.old_name='平安京';p.sure='mid';p.unsure='市集的位置與開市時間沒有把握。';p.stops[2].place='東寺前的大路';}
          const want=/指定的城市\\*":\{\\*"名字\\*":\\*"([^"\\]+)/.exec(all);void want;return JSON.stringify(p);
        }
        if (/寫遊記/.test(all)&&/剛好/.test(all)) return JSON.stringify({stops:[long('天還沒全亮，河邊只有兩個跑步的人。',0),long('錦市場的木牌很好看，我買了一包焙茶。',1),long('夜裡的鳥居比白天安靜。',1)],card:'有些路要一個人走過，才捨得說給你聽。',end:'回到家，筆記本只寫了三頁。剩下的，等你問我。'});
        const n=+(/現在寫第 (\d) 站/.exec(all)||[])[1];if (n) return '```json\n'+JSON.stringify({text:long('你走在我左邊，傘往你那裡偏了一點。',n%2)+'你想先看哪一邊？',...(n===3?{card:'下一把傘，還是一起撐。'}:{})})+'\n```';
        return '好。';
      };
      if (ai) sim.model={name:'test-provider',model:'test-model',async stream(q){sim.calls++;return window.reply(q);}};
    },{tone,ai});
    const nav=async(map=true)=>{   // 旅行頁先開在「世界」；多數測試從地圖開始
      await page.evaluate(()=>WarmthOS.nav('Travel.html'));
      let f;for (let i=0;i<150&&!(f=page.frames().find(x=>x.url().includes('/Travel.html')));i++) await page.waitForTimeout(100);
      await f.waitForSelector('#tv-stage.on',{state:'attached',timeout:30000});if (map) await f.evaluate(()=>document.querySelector('#tab-map').click());return f;
    };
    await run({page,base,nav});
  },{width:size[0],height:size[1]},prepare,{...options});
}
