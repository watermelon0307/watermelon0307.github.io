'use strict';
/* Only static public links. Never append a contact's name, address, phone or a
   user's search term. See HEALTH-DATA.md for provenance and geographic scope. */
(()=>{
 const A=window.BluuClinics,W=A.W,M=BluuHealthIndex,K=BluuKit;
 const regional={
    '安徽':[["六安市政府","市直醫院地址與聯絡電話","https://www.luan.gov.cn/mslyfw/ylws/yljg/ddyljg/10185375.html"]],
    '北京':[["北京市衛健委","三級醫療機構地圖","https://wjw.beijing.gov.cn/bmfw_20143/ylfw/yljgdzdt/"]],
    '重慶':[["重慶市衛健委","公立醫院查詢","https://wsjkw.cq.gov.cn/zwgk_242/wsjklymsxx/ylws_266434/yzgl_266435/ymjzd/zzb.html"]],
    '福建':[["福建省衛健委","下屬機構，含省級機關醫院","https://wjw.fujian.gov.cn/jggk/jbyfkzj/zsdwgk/"]],
    '甘肅':[["甘肅政務服務網","醫療機構執業登記查詢辦理指南","https://zwfw.gansu.gov.cn/szgs/bszn/index.do?taskCode=11620000013897961A2622023036000&taskHandleItem=11620000013897961A262202303600001"]],
    '廣東':[["深圳市衛健委","全市醫療機構名稱查詢","https://wjw.sz.gov.cn/bmfw/wycx/qsyljgmccx/index.html"],["廣州市衛健委","醫療衛生機構檢索平台","https://wjw.gz.gov.cn/fwcx/yycx/"]],
    '廣西':[["廣西自治區衛健委","官方首頁與政務服務","https://wsjkw.gxzf.gov.cn/"]],
    '貴州':[["貴州省人社廳","協議機構清單（2023 年 PDF）","https://rst.guizhou.gov.cn/zwgk/zdlyxx/sbxx/202310/P020231026563981843219.pdf#page=1"]],
    '海南':[["海南省衛健委","分市醫療衛生機構資料，部分為 2022 年","https://wst.hainan.gov.cn/swjw/ggfw/ylwsjg/index.html"]],
    '河北':[["河北省衛健委","直屬機構，含兒童醫院","https://wsjkw.hebei.gov.cn/zsjg/305.jhtml"]],
    '黑龍江':[["黑龍江政務服務網","綜合醫衛服務專區，選「機構查詢」","https://www.zwfw.hlj.gov.cn/tsfw/zhywfwzq/index.html"]],
    '河南':[["河南省政務服務網","醫療機構查詢","https://app.gjzwfw.gov.cn/jmopen/webapp/html5/hnyljgcxpcd/index.html"]],
    '湖北':[["湖北省衛健委","醫療機構查詢","https://wjw.hubei.gov.cn/bsfw/bmcxfw/snyljgcx/"]],
    '湖南':[["湖南省衛健委","省本級發證醫療機構查詢，院名至少四個字","https://wjw.hunan.gov.cn/wjw/bsfw/ggfw/yljgcx/list_yljgcxy.html"]],
    '內蒙古':[["內蒙古自治區衛健委","三級醫療機構","https://wjw.nmg.gov.cn/dataservice/wjw/query.action?code=10001"]],
    '江蘇':[["江蘇省衛健委","全省三級中醫院名單（2023 年）","https://wjw.jiangsu.gov.cn/art/2023/5/16/art_57228_10893867.html"]],
    '江西':[["南昌市政府","市本級醫療機構分佈及地址（2021 年）","https://www.nc.gov.cn/ncszf/ylwsa/202104/2818fa0880804ede82634d0aaafeec15.shtml"]],
    '吉林':[["吉林省衛健委","直屬單位，含省人民醫院及省腫瘤醫院","https://wsjkw.jl.gov.cn/xglj/wzgdw/"]],
    '遼寧':[["遼寧省衛健委","省直公立醫療機構名錄","https://wsjk.ln.gov.cn/wsjk/index/syxwxx/sjdwdt/08D1335CD2044677BDB0CA1674BDE1F2/index.shtml"]],
    '寧夏':[["銀川市政府","醫保機構名單與地址（2026 年 PDF）","https://www.yinchuan.gov.cn/xxgk/bmxxgkml/ycsylbzj/xxgkml_38315/bmwj_38322/202602/W020260212617708641178.pdf#page=1"]],
    '青海':[["青海省醫保局","2026 年度省本級定點醫療機構公告","https://ybj.qinghai.gov.cn/20260319/e9822156573d404a81b5b31a610a574e/c.html"]],
    '陝西':[["陝西政務服務網","便民服務，選「定點醫藥機構查詢」","https://zwfw.shaanxi.gov.cn/sx/convenience/convenientService"]],
    '山東':[["濟南市衛健委","醫療機構查詢及執業有效期","https://jnmhc.jinan.gov.cn/col/col27958/index.html"]],
    '上海':[["上海市政府","醫院資訊，英文版 Hospitals","https://english.shanghai.gov.cn/en-Hospitals/index.html"],["上海市政府","國際醫療服務，英文版 International Medical Services","https://english.shanghai.gov.cn/en-IntlMedicalServices/"]],
    '山西':[["山西省衛健委","委直機構公開資訊","https://wjw.shanxi.gov.cn/ztzl/yljgxxgk/xxbjfwzs/"]],
    '四川':[["四川省衛健委","官方首頁與政務服務","https://wsjkw.sc.gov.cn/"]],
    '天津':[["天津市政府","公共企事業單位醫院名錄","https://www.tj.gov.cn/zwgk/ggqsydwxxgk/ylws/yy/"]],
    '西藏':[["西藏自治區衛健委","機構、醫師與護士查詢入口","https://wjw.xizang.gov.cn/ztzl/informations/"]],
    '新疆':[["新疆自治區衛健委","機構登記與人員執業查詢","https://wjw.xinjiang.gov.cn/hfpc/ylyshscx/nav_list.shtml"]],
    '雲南':[["玉溪市政府","定點機構統計（2024 年 PDF）","https://m.yuxi.gov.cn/u/cms/yxszfxxgk/202402/07155142u4in.pdf#page=1"]],
    '浙江':[["浙江省政府雲","跨區就醫直接結算門診住院雙開通機構（2024 年底 PDF）","https://zjjcmspublic.oss-cn-hangzhou-zwynet-d01-a.internet.cloud.zj.gov.cn/jcms_files/jcms1/web3190/site/attach/0/ed0f3641f16d42f5bd7a71dad7f46b73.pdf#page=1"]]
 };
 const guides={
    TW:['可用院所名稱查特約狀態。查執業資訊時，請在醫事查詢系統分開選擇機構或人員。',[
      ['健保署','查詢健保特約院所、科別和服務項目',W.links.TW[0]],
      ['衛生福利部','醫事查詢系統 · 醫事機構與醫事人員','https://ma.mohw.gov.tw/masearch/']]],
    KR:['建議用韓文院名或地址核對。地圖標示不代表此刻能接診，請先詢問醫療機構。',[
      ['健康保險審查評價院 HIRA','병원 · 약국찾기 · 醫院、診所及藥局地圖','https://www.hira.or.kr/ra/hosp/getHealthMap.do?pgmid=HIRAA030002010000'],
      ['中央急救醫療中心 E-GEN','응급실 찾기 · 急診室查詢','https://www.e-gen.or.kr/egen/search_emergency_room.do'],
      ['E-GEN 院所地圖','병원 찾기 · 院所位置與診療資訊','https://www.e-gen.or.kr/egen/search_hospital.do']]],
    US:['建議先用郵遞區號定位，再核對英文名稱與分院。NPI 識別碼不能用來證明執業資格或保險給付。',[
      ['Medicare · Care Compare','搜尋及比較醫療服務提供者',W.links.US[0]],
      ['HRSA · Find a Health Center','依所在城市、州或郵遞區號尋找健康中心','https://findahealthcenter.hrsa.gov/'],
      ['CMS · NPI Registry','查看醫療機構或人員登記資料','https://npiregistry.cms.hhs.gov/']]],
    JP:['查詢時可對照日本地名及原文院名。可用語言、當日初診和夜間門診請先向院方確認。',[
      ['厚生勞動省 · ナビイ','醫療情報網 · 依都道府縣、診療科及條件查詢',W.links.JP[0]],
      ['日本政府觀光局 JNTO','身體不適之時 · 訪日旅客應急指南，繁體中文','https://www.jnto.go.jp/emergency/chc/mi_guide.html']]],
    CN:['內建名冊只收錄部分院所。可在下方選擇地區，或用簡體院名查執業登記。醫保定點與實際可用服務需另行確認。',[
      ['國家衛健委','醫療機構執業證照資訊查詢','https://app.gjzwfw.gov.cn/jmopen/webapp/html5/zwfwunitsearch/index.html'],
      ['國家醫保局','異地定點醫療機構查詢','https://app.gjzwfw.gov.cn/jmopen/webapp/html5/ydddyljgcx/index.html']]]
 };
 function sources(items){
    return items.map(([n,scope,url])=>h`<a class="hfOfficialLink" href="${K.validLink(url)}" target="_blank" rel="noreferrer noopener">
       <span><b>${n}</b><span>${scope}</span><small>${new URL(url).hostname}</small></span>${ic('right')}</a>`)
 }
 ACTS.hfVerify=(region,province)=>{
    let c=W.country(region)||'TW',z=Object.hasOwn(regional,province)?province:'';
    if(!z&&c==='CN'){const focus=Sheet.top()?.province?.();if(Object.hasOwn(regional,focus))z=focus}
    const o={title:'官方院所查詢',protected:true,body:()=>h`
       <section class="hfDirectory hfOfficial">
       ${M.chooseCountry('hfVerifyRegion',c)}
       <p>${guides[c][0]}</p>
       ${c==='CN'?h`${K.select('localRegion','地方查詢',[['','選擇省、直轄市或自治區'],...Object.keys(regional)],z,'hfVerifyZone')}
        <div id="hfLocalSources" aria-live="polite">${z?sources(regional[z]):''}</div>`:''}
       <h3>${W.names[c]}${c==='CN'?' · 全國查詢':' · 院所資訊'}</h3>${sources(guides[c][1])}
       ${K.quiet('點選才會開啟外部網站。布嚕不附上姓名、位置、查詢內容或病歷。部分網站需登入或驗證，也可能限制跨區存取。')}
       <p class="hfCredit">2026.12.27 整理入口。地方清冊僅供查找線索，資料日期與收錄範圍各異。請與院方核對院區、地址、電話和門診時間。</p>
       </section>`,
       switchRegion:k=>{if(k!==c&&W.cc.includes(k)){c=k;o.sc=0;Sheet.draw(false)}},
       zone:v=>{if(c!=='CN')return;z=Object.hasOwn(regional,v)?v:'';
          const el=$('#hfLocalSources');if(el)el.innerHTML=z?val(h`${sources(regional[z])}`):''}
    };
    Sheet.open(o)
 };
 ACTS.hfVerifyRegion=c=>Sheet.top()?.switchRegion?.(c);
 ACTS.hfVerifyZone=z=>Sheet.top()?.zone?.(z);
})();
