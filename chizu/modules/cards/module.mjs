import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

const id={type:'string',description:'先以 list_decks 取得卡組 id'};
const title={type:'string',minLength:1,maxLength:80}, perDay={type:'integer',minimum:0,maximum:500};
const question={front:{type:'string',minLength:1,maxLength:1000},back:{type:'string',minLength:1,maxLength:4000},hint:{type:'string',maxLength:400}};
const identity={id:{type:'string',description:'卡片 id'},version:{type:'integer',minimum:1}};
const item={type:'object',properties:question,required:['front','back']};
function tool(name,title,perm,desc,properties={},required=[],other={}){
  const call=fn=>async(a,ctx)=>(await import('./tools.mjs'))[fn](name,a,ctx);
  return {name,title,perm,desc,redactLog:true,icon:'cards-three',area:'know',params:{type:'object',properties,required},
    run:call('run'),...(perm!=='read'&&{preview:call('preview')}),...other};
}
export default defineModule({
  id: 'cards', name: '知識卡', en: 'Flashcards', icon: 'cards-three', tint: 'cheese', group: 'learn', order: 2, base: import.meta.url, desc: '閃卡、背單字、間隔複習', keywords: 'Anki 單字 背單字 複習 閃卡',
  area:'know',
  commands:[
    {id:'cards.new',title:'建立卡組',icon:'cards-three',keywords:'學習 背單字 知識卡',run:()=>go('#/cards?new=1')},
    {id:'cards.study',title:'開始複習',icon:'cards',keywords:'待複習 單字 學習',run:()=>go('#/cards?mode=review')}
  ],
  widgets:[{id:'cards.due',title:'今日複習',icon:'cards-three',desc:'每組到期的卡片與新卡',sizes:['s','m','l'],load:()=>import('./widget.mjs').then(m=>m.default)}],
  tools:[
    tool('list_decks','查詢卡組','read','列出卡組、每日新卡上限與複習進度。'),
    tool('study_queue','待複習的知識卡','read','查詢現在可以複習的單字和知識卡，依卡組每日額度加入新卡，保留答案到翻面時再看。',{deckId:id},[],{
      match:q=>/^(?:今天|現在|今日)?(?:有)?(?:哪些|幾張|多少)?(?:單字|知識卡|閃卡)(?:要|該|待)複習[？?]?$/.test(q.trim())?{score:0.96,args:{}}:null
    }),
    tool('find_flashcards','查找知識卡','read','以正面、背面或提示找卡片。',{deckId:id,query:{type:'string'}}),
    tool('create_deck','建立卡組','create','建立個人卡組，設定每日新卡上限，預設 20 張。',{title,perDay,desc:{type:'string'}},['title']),
    tool('add_flashcards','加入知識卡','create','將指定的問答加入卡組，正面、背面必填，提示可省略。',{deckId:id,cards:{type:'array',items:item,minItems:1,maxItems:100}},['deckId','cards'],{bulk:a=>a.cards?.length||1,always:true}),
    tool('edit_flashcard','編輯卡片','update','修改指定版本的知識卡，保留複習進度。',{...identity,...question},['id','version','front','back']),
    tool('pause_flashcard','暫停或恢復複習','update','調整單張卡片是否參加間隔複習。',{...identity,paused:{type:'boolean'}},['id','version','paused']),
    tool('delete_flashcard','移除知識卡','delete','將一張指定版本的知識卡移到垃圾桶。',identity,['id','version'],{always:true})
  ]
});
