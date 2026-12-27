'use strict';
/* These are public phrases, separate from personal contact and medical cards.
   No location, document, appointment or patient data is read by this page. */
(()=>{
 const W=BluuClinicWorld,K=BluuKit;
 IC.hfVoice='<path d="M4 9H2v6h3l6 5V4L5 9z M15 8q4 4 0 8M18 5q7 7 0 14"/>';
 const {link,quiet,row,select}=K;
 const places={
   TW:{num:'119',lang:'zh-TW',name:'台灣 · 內政部消防署',url:'https://www.nfa.gov.tw/cht/?code=list&ids=66'},
   KR:{num:'119',lang:'ko-KR',name:'韓國 · 首爾市政府',url:'https://world.seoul.go.kr/service/living/medical-facilities/'},
   US:{num:'911',lang:'en-US',name:'美國 · National 911 Program',url:'https://www.911.gov/calling-911/'},
   JP:{num:'119',lang:'ja-JP',name:'日本 · 總務省消防廳（PDF）',url:'https://www.fdma.go.jp/publication/portal/items/portal001_pamphiet_english.pdf#page=2'},
   CN:{num:'120',lang:'zh-CN',name:'中國大陸 · 濟南市政府',url:'https://www.jinan.gov.cn/col/col118356/art/2026/art_0c3c7739bb5449858ae3354840994e9f.html'}
 };
 const routes=[
   ['求助','請幫我叫救護車。','구급차를 불러 주세요.','Please call an ambulance for me.','救急車を呼んでください。','请帮我叫救护车。'],
   ['求助','我需要緊急醫療協助。','응급 의료 지원이 필요해요.','I need emergency medical help.','緊急の診療が必要です。','我需要紧急医疗帮助。'],
   ['求助','請幫我向救護人員說明我們的位置。','구급대원에게 저희가 있는 곳을 설명해 주세요.','Please help me tell the emergency responders where we are.','救急隊に今いる場所を伝えてください。','请帮我向急救人员说明我们的位置。'],
   ['求助','請幫我聯絡家人。','가족에게 연락할 수 있게 도와주세요.','Please help me contact my family.','家族への連絡を手伝ってください。','请帮我联系家人。'],
   ['求助','請問哪裡可以看急診？','응급실이 어디에 있나요?','Where is the emergency department?','救急外来はどこですか。','请问急诊在哪里？'],
   ['溝通','可以請華語口譯員協助嗎？','중국어 통역을 부탁드릴 수 있을까요?','Could I have a Mandarin interpreter, please?','中国語の通訳をお願いできますか。','可以请普通话口译员协助吗？'],
   ['溝通','請說慢一點，謝謝。','조금 천천히 말씀해 주세요.','Please speak a little more slowly.','もう少しゆっくり話してください。','请说慢一点，谢谢。'],
   ['溝通','可以寫下來讓我核對嗎？','확인할 수 있게 적어 주시겠어요?','Could you write that down so I can check it?','確認できるように書いていただけますか。','可以写下来让我核对吗？'],
   ['溝通','我可以用文字和您溝通嗎？','글로 대화해도 될까요?','Can we communicate in writing?','筆談でもよろしいですか。','我可以用文字和您沟通吗？'],
   ['溝通','我想請信任的人陪我一起聽。','제가 신뢰하는 사람과 함께 설명을 듣고 싶어요.','I would like someone I trust to listen with me.','信頼できる人と一緒に説明を聞きたいです。','我想请信任的人陪我一起听。'],
   ['掛號','請問在哪裡掛號？','어디에서 접수하면 되나요?','Where do I register?','受付はどこですか。','请问在哪里挂号？'],
   ['掛號','請問今天還可以看診嗎？','오늘 진료를 받을 수 있을까요?','Can I see a clinician today?','今日、診ていただけますか。','请问今天还可以就诊吗？'],
   ['掛號','需要先預約嗎？','미리 예약해야 하나요?','Do I need an appointment?','予約が必要ですか。','需要提前预约吗？'],
   ['掛號','這是我的預約資料。','제 예약 정보입니다.','Here are my appointment details.','こちらが予約の内容です。','这是我的预约信息。'],
   ['掛號','請問要帶哪些證件？','어떤 서류나 신분증이 필요한가요?','Which documents or identification do I need?','どのような書類や身分証明書が必要ですか。','请问要带哪些证件？'],
   ['掛號','請問有無障礙出入口嗎？','휠체어로 이용할 수 있는 출입구가 있나요?','Is there an accessible entrance?','車いすで通れる出入口はありますか。','请问有无障碍出入口吗？'],
   ['看診','我這裡不舒服。','여기가 불편해요.','I feel discomfort here.','ここに違和感があります。','我这里不舒服。'],
   ['看診','這是我的症狀紀錄。','제가 기록한 증상입니다.','Here is my symptom diary.','こちらが症状の記録です。','这是我的症状记录。'],
   ['看診','請先和我核對過敏資訊。','먼저 알레르기 정보를 저와 함께 확인해 주세요.','Please check my allergy information with me first.','先にアレルギー情報を一緒に確認してください。','请先和我核对过敏信息。'],
   ['看診','這是我目前的用藥清單。','현재 사용 중인 약 목록입니다.','This is a list of my current medicines.','現在使っている薬の一覧です。','这是我目前的用药清单。'],
   ['看診','可以解釋一下這項檢查的目的嗎？','이 검사의 목적을 설명해 주시겠어요?','Could you explain what this test is for?','この検査の目的を説明していただけますか。','可以解释一下这项检查的目的吗？'],
   ['看診','請問何時可以拿到檢查結果？','검사 결과는 언제 받을 수 있나요?','When can I get my test results?','検査結果はいつ受け取れますか。','请问何时可以拿到检查结果？'],
   ['看診','我想請藥師核對處方與藥袋上的說明。','약사님과 처방전과 약 봉투의 설명을 확인하고 싶어요.','I would like a pharmacist to check the prescription and the instructions on the label.','薬剤師さんに処方箋と薬袋の説明を確認していただきたいです。','我想请药师核对处方和药袋上的说明。'],
   ['回診','請問什麼時候要回診？','다음 진료는 언제 받으면 되나요?','When should I come back for a follow-up?','次はいつ受診すればよいですか。','请问什么时候需要复诊？'],
   ['回診','請寫下下次的日期、時間和地點。','다음 진료 날짜와 시간, 장소를 적어 주세요.','Please write down the date, time and location of my next appointment.','次の受診日、時間、場所を書いてください。','请写下下次的日期、时间和地点。'],
   ['回診','可以給我費用明細和收據嗎？','진료비 세부 내역서와 영수증을 받을 수 있을까요?','Could I have an itemized bill and a receipt?','診療明細書と領収書をいただけますか。','可以给我费用明细和收据吗？'],
   ['回診','如果狀況有變化，我該聯絡誰？','상태가 달라지면 어디로 연락하면 되나요?','Who should I contact if my condition changes?','様子が変わったらどこに連絡すればよいですか。','如果情况有变化，我该联系谁？']
 ].map(([group,TW,KR,US,JP,CN])=>({group,TW,KR,US,JP,CN}));
 const topics=[...new Set(routes.map(x=>x.group))];
 const cc=Object.keys(places);
 let speaking=null;
 const stop=()=>{if(speaking){speaking=null;try{speechSynthesis.cancel()}catch{}}};
 const say=(x,c)=>{
    if(!x||!cc.includes(c))return;
    if(speaking){stop();return}
    if(DB.pref('quiet',false))return toast('已開啟安靜模式。');
    const lang=places[c].lang.toLowerCase();
    try{
       const local=speechSynthesis.getVoices().filter(v=>v.localService);
       const voice=local.find(v=>v.lang.toLowerCase().replaceAll('_','-')===lang)||local.find(v=>v.lang.toLowerCase().startsWith(lang.slice(0,2))&&!lang.startsWith('zh'));
       if(!voice)return toast('裝置沒有這個語言的本機語音。可以改用大字卡。');
       const u=new SpeechSynthesisUtterance(x[c]);u.voice=voice;u.lang=voice.lang;u.rate=.9;
       u.onend=()=>{if(speaking===u)speaking=null};
       u.onerror=()=>{if(speaking===u){speaking=null;toast('無法朗讀，可以改用大字卡。')}};
       Voice.stop();speaking=u;speechSynthesis.speak(u)
    }catch{speaking=null;toast('這台裝置沒有可使用的本機語音。')}
 };
 const mark=(c)=>h`<strong>${places[c].num}</strong>`;
 const aidTitle=c=>c?'當地救護車 · '+W.names[c]:'當地救護電話';
 function help(c=''){
    if(!cc.includes(c))c='';
    let cat=topics[0],sec=60;
    const redraw=()=>{stop();o.sc=0;Sheet.draw(false)};
    const words=(x,i)=>h`<article class="hfAidLine">
      <button type="button" data-a="hfAidText:${i}">
        <b lang="${places[c].lang}">${x[c]}</b>${c!=='TW'?h`<small>${x.TW}</small>`:''}<em>限時出示 ${ic('right')}</em></button>
      ${icoBtn('hfAidSpeak:'+i,'hfVoice','朗讀或停止')}
     </article>`;
    const o={title:'救護電話與就醫溝通',protected:true,
     body:()=>h`<section class="hfAid">
       ${c?h`
        <div class="hfAidHeader">${img('hf_call')}<div><small>${aidTitle(c)}</small>${mark(c)}</div>${btn('hfAidRegion','更換地區','s sm')}</div>
        <p>緊急時請直接用電話求助，說明所在位置與情況。這裡不會代為撥號或定位。</p>
        ${link(places[c].url,places[c].name+' · 官方說明')}
        <div class="hfAidIntro"><h3>就醫溝通卡</h3>${select('length','每次出示',[[30,'30 秒'],[60,'1 分鐘'],[180,'3 分鐘']],sec,'hfAidTime')}</div>
        ${BluuHomeUI.tabs(topics.map(n=>[n,n]),cat,'hfAidTab')}
        <div>${routes.map((x,i)=>x.group===cat?words(x,i):'')}</div>
        ${quiet('出示時只放大選定的句子。裝置有對應的本機聲音才能朗讀。就醫時請由專業口譯協助核對。','eye')}`:h`
        <h3>你人在哪裡？</h3><p>依目前所在地使用當地電話呼叫救護車。點選地區可看當地用語，不會撥號。</p>
        <div class="hfAidList">${cc.map(k=>h`<button type="button" data-a="hfAidRegion:${k}"><span>${W.names[k]}</span>${mark(k)}${ic('right')}</button>`)}</div>
        ${quiet('適用範圍為上列五地。緊急狀況請先向所在地的救護人員求助。','bell')}`}
      </section>`,
      region:k=>{c=cc.includes(k)?k:'';cat=topics[0];redraw()},
      topic:k=>{if(topics.includes(k)){cat=k;redraw();$('#modal .hfAid .hmTabs [aria-pressed=true]')?.scrollIntoView({inline:'nearest',block:'nearest'})}},
      time:v=>{if([30,60,180].includes(+v))sec=+v},
      speak:i=>{if(routes[i]?.group===cat)say(routes[i],c)},
      show:i=>{
        const x=routes[i];if(!x||x.group!==cat||!cc.includes(c))return;
        stop();
        BluuPresent.showText(c==='TW'?'':x[c],x.TW,sec)
        const line=$('dialog.svPresent .svScroll h2');if(line)line.lang=places[c].lang
      },onClose:stop};
    Sheet.open(o)
 }
 ACTS.hfAid=help;
 ACTS.hfAidRegion=k=>Sheet.top()?.region?.(k);
 ACTS.hfAidTab=k=>Sheet.top()?.topic?.(k);
 ACTS.hfAidText=i=>Sheet.top()?.show?.(i);
 ACTS.hfAidTime=v=>Sheet.top()?.time?.(v);
 ACTS.hfAidSpeak=i=>Sheet.top()?.speak?.(i);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
 addEventListener('pagehide',stop);
 BluuApps.add('clinicWords','就醫溝通卡','book','hfAid',3,'五地救護車電話、口譯、掛號、核對過敏、費用與回診','hf_call','就醫溝通');
 window.BluuAid={places,routes,topics,cc}
})();
