// 原角色保留 ID、頭像、對話設定及既有標籤。故事只供角色頁試讀。
import fs from 'node:fs';
import assert from 'node:assert/strict';

export function extendCards({list,pack,series,chapters,book,images}){
  for(const [key,row] of Object.entries(pack.reviewed||{})){
    const c=list.find(c=>c.id===row.id);
    assert(c?.fan && c.name===row.name && c.source.work===pack.title,key);
    assert(c.avatar?.startsWith('/avatars/') && fs.existsSync('.'+c.avatar),key);
    const d=c.data, chapter=chapters.get(key);
    assert(chapter?.dialogue && row.intro && row.tags.length && row.stage,key);
    assert(row.url.startsWith('https://') && row.label,key);
    const still='/avatars/'+series+'-'+key+'.jpg';
    assert.equal(fs.readFileSync('.'+still).readUInt16BE(),0xffd8,key);
    images.push('| '+c.name+' | '+still+' | ['+row.label+']('+row.url+') |');
    d.tags.core=[...new Set([...d.tags.core,...row.tags])];
    const sc=c.showcase;
    Object.assign(sc,{still,...(row.stillNote?{stillNote:row.stillNote}:{}),chapter,selfIntro:row.intro,speaking:d.speech.notes,boundary:d.neverDo.join('。')+'。'});
    if(row.cast)sc.profile=[['日語配音',row.cast]];
    const facts=[d.gender,d.occupation,d.district,row.stage].filter(Boolean);
    const lines=['## '+c.name,'![動畫劇照](..'+still+')',
      (row.stillNote?'劇照選用'+row.stillNote+'的畫面。':'')+'原本的[角色頭像](..'+c.avatar+')仍保留。首次認識時可選動畫劇照或原圖。',
      d.tags.core.map(t=>'「'+t+'」').join(' ')+' · '+d.tags.contrast,
      facts.join(' · '),...(row.cast?['**日語配音**　'+row.cast]:[]),d.appearance,
      '### 故事背景',d.background,'### 人格與內心',d.persona,
      '偏好｜'+d.likes.join('、'),'介意｜'+d.dislikes.join('、'),
      '### 人物關係',d.circle.map(x=>'- **'+x.name+'**（'+x.role+'）　'+x.personaLine).join('\n'),
      '### 初遇與對話',d.relation,'**自我介紹**　'+sc.selfIntro,'**開場白**　'+d.opening,
      '**語言習慣**　'+sc.speaking,d.speech.catchphrases.map(t=>'「'+t+'」').join(' '),
      '### 〈'+chapter.heading+'〉｜二創故事',...chapter.paras,
      '### 三則對話試讀（二創）',...chapter.dialogue.map(([q,a])=>'**你**　'+q+'\n\n**'+c.name+'**　'+a),
      '### 世界觀詞條',sc.lexicon.map(([word,desc])=>'- **'+word+'**　'+desc).join('\n'),
      '**防 OOC**　'+sc.boundary];
    book.push(...lines);
  }
}
