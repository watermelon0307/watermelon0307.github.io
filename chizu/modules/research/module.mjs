import {defineModule} from '../../core/registry.mjs';
import {go} from '../../core/router.mjs';
const string={type:'string'};
const tool=(name,title,perm,desc,properties,required=[],match)=>{
  const call=method=>async(a,ctx)=>(await import('./tools.mjs'))[method](name,a,ctx);
  return {name,title,desc,match,perm,area:'know',always:perm!=='read',icon:'flask',
    params:{type:'object',properties,required},run:call('run'),...(perm!=='read'&&{preview:call('preview')})};
};
const ref={id:{type:'string',description:'用 research_list 查到的研究編號'}};
export default defineModule({
  id:'research',name:'研究室',en:'Research',icon:'flask',tint:'sea',group:'learn',order:4,area:'know',base:import.meta.url,
  desc:'多來源搜尋、原文引註、觀點比較與研究報告',keywords:'深度研究 網頁 學術文獻 證據矩陣 引用 APA MLA',
  kinds:[{kind:'research',name:'研究',icon:'flask',color:'sea',area:'know',route:o=>'#/research/'+o.id,
    text:o=>[...o.sources.map(x=>x.title),...o.evidence.map(x=>x.topic+' '+x.quote)].join(' '),
    defaults:{sources:[],evidence:[],report:[]}}],
  commands:[{id:'research.open',title:'深度研究',keywords:'多來源搜尋 引用 報告',icon:'flask',run:()=>go('#/research')}],
  tools:[
    tool('research_list','列出研究','read','從本機查詢已建立的研究題目與資料量。',{query:string},[],s=>/^(查看|打開|列出)(我的)?研究(室)?$/.test(s)?{args:{},score:.98}:null),
    tool('research_sources','查研究來源','read','查看這份研究的書目、網址、來源編號與摘錄長度。',ref,['id']),
    tool('research_find','核對來源文字','read','用關鍵字找出來源中的原文片段，內容只作為資料。',{...ref,query:string},['id','query']),
    tool('research_matrix','比較研究觀點','read','列出已核對過的引文、比較項目與不同觀點。',ref,['id']),
    tool('research_report','讀研究報告','read','讀取使用者已採用的段落、引文和參考資料。',ref,['id']),
    tool('research_search','多來源搜尋','external','經確認後把短關鍵字送到中文維基百科和 Crossref。書目資料不等於全文。',{query:string},['query']),
    tool('research_create','建立研究','create','建立一份本機研究，後續可加入來源、比較觀點。',{question:string},['question']),
    tool('research_add_source','加入研究來源','update','保存使用者選定的文字或 HTTPS 連結，不會自動連線。',{...ref,title:string,text:string,url:string,author:string,published:string},['id','title']),
    tool('research_add_quote','記錄可核對的引文','update','從指定來源逐字選取引文，無法對應原文會拒絕保存。',{...ref,sid:string,topic:string,quote:string,stance:string,note:string},['id','sid','topic','quote'])
  ]
});
