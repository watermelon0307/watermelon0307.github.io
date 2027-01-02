// HumanSense 4.0 · local conversation pipeline for text and voice.
(function (root) {
  'use strict';
  const defaults = Object.freeze({
    casual:90, emotion:70, humor:60, tease:45, initiative:55, questions:20,
    match:90, length:85, persona:95, filter:95, actions:5, restraint:90, region:'auto'
  });
  const regions = {auto:'跟隨角色',tw:'台灣',cn:'中國大陸',hk:'香港'};
  function normalize(input) {
    const values = {...defaults};
    for (const k of Object.keys(defaults)) {
      const v = input?.[k];
      if (k === 'region') {
        if (typeof v === 'string' && Object.hasOwn(regions,v)) values.region = v;
      } else if (Number.isFinite(v)) values[k] = Math.min(100,Math.max(0,Math.round(v)));
    }
    return values;
  }
  // Remove *marked* asides before clipping, quoting, indexing or using the text as a search query.
  // Count nested delimiters. An unfinished aside stays private through the end of this field.
  const privateStart = /[（(【\[]\s*(?:我(?:在)?|他|她)?(?:心[裡里中]\s*(?:想|暗想|盤算|盘算|默念|嘀咕|猶豫|犹豫|OS|[：:])|心想|暗想|心[聲声]|[內内]心\s*(?:獨白|独白|OS|想|[：:])|私[人密]日[記记]|未[說说]出口|[沒没](?:有)?[說说]出口|心底想|私下想|心[裡里][話话]|默默想|心諗)/gi;
  function visible(text) {
    if (typeof text !== 'string' || !/[（(【\[]/.test(text)) return text;
    let out = '', cursor = 0, match;
    privateStart.lastIndex = 0;
    while ((match = privateStart.exec(text))) {
      out += text.slice(cursor,match.index);
      let depth = 1;
      cursor = privateStart.lastIndex;
      while (cursor < text.length && depth) {
        const c = text[cursor++];
        if ('（(【['.includes(c)) depth++;
        if ('）)】]'.includes(c)) depth--;
      }
      privateStart.lastIndex = cursor;
    }
    return cursor ? (out + text.slice(cursor)).trim() || '（沉默）' : text;
  }
  // The caller supplies only records already authorized for this room. This gate
  // can narrow that view, never grant access to an additional conversation.
  function knowledge(fact,actor,now) {
    if (!fact || !actor || typeof fact.text!=='string' || !fact.text.trim() ||
        fact.at>now || fact.expires<=now || fact.revoked) return null;
    const own=fact.owner===actor;
    const told=Array.isArray(fact.told) && fact.told.includes(actor);
    switch (fact.layer) {
      case 'private': return null;
      case 'world': if (!told && fact.observedBy!==actor) return null; break;
      case 'character': if (!own && !told) return null; break;
      case 'user': if (!told) return null; break;
      case 'guess': if (!own || !fact.evidence) return null; break;
      default: return null;
    }
    const text=visible(fact.text);
    if (text==='（沉默）') return null;
    return {text,source:fact.source,uncertain:fact.layer==='guess'||fact.uncertain===true};
  }
  // Treat a marked private field as private for the entire memory card.
  // A title, keyword or summary may contain the same fact without its delimiters.
  function memoryAllowed(m) {
    if (!m || m.retracted || m.state==='待你同意') return false;
    if (/^(?:私人日[記记]|未公開|僅自己|仅自己)$/.test(m.state)) return false;
    const fields=[m.content,m.title,m.brief,m.state,m.imageName,m.image_name,m.kwords,...(Array.isArray(m.keys)?m.keys:[])];
    return !fields.some(s=>typeof s==='string' && visible(s)!==s);
  }
  function memoryPrefix(m) {
    if (!m || !/^(?:推測|推测|猜測|猜测|猜想|未確認|未确认|待核對|不確定|不确定|可能是|似乎是)/.test(m.state||'') &&
        !/^(?:我猜|我推測|我推测|推測[：:]|猜測[：:]|可能是)/.test(m.content||'')) return '';
    const fact=knowledge({layer:'guess',text:m.content,owner:m.characterId,evidence:m.id,
      source:m.source},m.characterId,Date.now());
    return fact?.uncertain?'（推測，未確認）':'';
  }
  function project(row) {
    if (!row || row.meta?.recalled) return row;
    if (row.kind==='call' && Array.isArray(row.meta?.transcript)) {
      const transcript=row.meta.transcript.map(m=>m?.who==='user'?{...m,text:visible(m.text)}:m);
      return {...row,content:visible(row.content),meta:{...row.meta,transcript}};
    }
    if (row.sender !== 'user') return row;
    const meta={...row.meta};
    for (const k of ['caption','transcript','text','ocr','sub']) if (typeof meta[k]==='string') meta[k]=visible(meta[k]);
    if (Array.isArray(meta.transcript)) meta.transcript=meta.transcript.map(m=>
      m?.who==='user'?{...m,text:visible(m.text)}:m);
    if (meta.action) meta.action={...meta.action,note:visible(meta.action.note),caption:visible(meta.action.caption)};
    if (meta.whisper?.t) meta.whisper={...meta.whisper,t:visible(meta.whisper.t)};
    return {...row,content:visible(row.content),meta};
  }
  function worldRow(m) {
    return m.sender==='user' ? {...m,text:visible(m.text)} : m;
  }
  function request(req) {
    // Last line of defence for other readers (summaries, calls, imported history).
    // Never serialize or rewrite tool schemas, image bytes or structured tool arguments.
    if (!Array.isArray(req.messages)) return req;
    const clean = content => Array.isArray(content)
      ? content.map(p=>p?.type==='text' ? {...p,text:visible(p.text)} : p) : visible(content);
    return {...req,context:visible(req.context),messages:req.messages.map(m=>
      m.role==='user' ? {...m,content:clean(m.content)} : m)};
  }

  // BodyState is a projection of the currently visible variant, never a second chat log.
  // An action is atomic. Illegal transitions do not consume an item or move its owner.
  function emptyBody() {
    return {left:'',right:'',items:{},locations:{},posture:'',place:'',facing:'',sight:'',sound:'',outfit:'',activity:'',at:0};
  }
  const handName = {left:'左手',right:'右手'};
  function transition(body, event) {
    const next = {...body,items:{...body.items},locations:{...body.locations}};
    const {op,item,side,to} = event;
    const held = item && ['left','right'].find(k=>body[k]===item);
    const fail = reason => ({body,reason});
    if (event.at && event.at<body.at) return fail('動作時間早於目前狀態');
    if (op==='take') {
      if (!item || (side && !Object.hasOwn(handName,side))) return fail('缺少物品或手別');
      const hand = side || held || (!body.left ? 'left' : 'right');
      if (body[hand] && body[hand]!==item) return fail('先放下'+body[hand]);
      if (held && held!==hand) return fail('物品仍在'+handName[held]);
      if (['交出','遺失'].includes(body.items[item]) && !event.recovered) return fail('物品不在身邊');
      if (Object.hasOwn(body.locations,item) && body.locations[item]!==body.place && !event.recovered)
        return fail(item+'還在'+body.locations[item]);
      delete next.locations[item];
      next[hand]=item;
      next.items[item]=handName[hand];
    } else if (op==='release' || op==='switch') {
      if (!held || (side && side!==held)) return fail('手中沒有這件物品');
      next[held]='';
      if (op==='switch') {
        const hand=held==='left'?'right':'left';
        if (body[hand]) return fail('先放下'+body[hand]);
        next[hand]=item;
        next.items[item]=handName[hand];
      } else {
        next.items[item]=to||'放下';
        if (body.place && !['交出','遺失'].includes(to)) next.locations[item]=body.place;
        if (next.facing.includes(item)) next.facing='';
        if (/^手[機机]$/.test(item) && /(?:閱讀|阅读|回)(?:訊息|消息)/.test(next.activity)) next.activity='';
      }
    } else if (op==='use') {
      if (body.left && body.right || side && body[side]) return fail('手被占用');
    } else if (op==='scene') {
      if (body.place && event.place && body.place!==event.place && !event.moved) return fail('尚未移動');
      if (event.moved) {
        next.sight=next.sound=next.facing=next.activity='';
        next.posture='行走';
      }
      for (const k of ['place','posture','facing','sight','sound','outfit','activity']) {
        if (typeof event[k]==='string' && event[k]) next[k]=event[k].slice(0,24);
      }
    } else return fail('未知動作');
    next.at=event.at || body.at;
    return {body:next};
  }
  const sideOf = s=>s==='左'?'left':s==='右'?'right':undefined;
  function action(clause) {
    const s=clause.trim().replace(/^(?:我|自己)?(?:先|再|然[後后]|接[著着]|慢慢地?|輕輕地?|轻轻地?)?/,'');
    let m;
    if ((m=/^(?:把|將|将)(.{1,10}?)[換换]到([左右])手$/.exec(s)))
      return {op:'switch',item:m[1],side:m[2]==='右'?'left':'right'};
    if ((m=/^(?:([左右])手)?(?:把|將|将)(.{1,10}?)(放在|放到|放回|[擱搁]在|[递遞交][給给])(.{1,12})$/.exec(s)))
      return {op:'release',side:sideOf(m[1]),item:m[2],to:/[給给]/.test(m[3])?'交出':m[4]};
    if ((m=/^(?:([左右])手)?(放下|[遞递交]出|弄[丟丢]|[丟丢]了)(?:了)?(.{1,10})$/.exec(s)))
      return {op:'release',side:sideOf(m[1]),item:m[3],to:/[丟丢]/.test(m[2])?'遺失':/出/.test(m[2])?'交出':'放下'};
    if ((m=/^(?:用)?(?:([左右])手)?(拿起|端起|[拿端握捧提][著着]|接[過过]|[撿捡找]回|拿)(?:了)?(?:一[杯支本個个把張张])?([^的，。]{1,10})$/.exec(s)))
      return {op:'take',side:sideOf(m[1]),item:m[3],recovered:/接|回/.test(m[2])};
    if ((m=/^(?:用)?(?:([左右])手)?(?:揮手|挥手|握手|開門|开门|拉開|按下|摸了摸|打開門|伸手)/.exec(s)))
      return {op:'use',side:sideOf(m[1])};
    if ((m=/^(走到|走[進进]|[來来]到|回到|移到|坐在|站在|躺在|在)(.{1,16})$/.exec(s)))
      return {op:'scene',place:m[2],moved:/[到進进]/.test(m[1]),posture:({坐:'坐著',站:'站立',躺:'躺著'})[m[1][0]]};
    if (/^(站起|起身|坐下|坐[著着]|躺下|走路)/.test(s))
      return {op:'scene',posture:({坐:'坐著',躺:'躺著',走:'行走'})[s[0]]||'站立'};
    if ((m=/^(看[著着]|望向|面向|看[見见]|[聽听][見见到]|穿[著着]|正在|低[頭头]看|閱讀|阅读)(.{1,16})$/.exec(s))) {
      const k=/^看[見见]/.test(m[1])?'sight':({聽:'sound',听:'sound',穿:'outfit',正:'activity',閱:'activity',阅:'activity'})[m[1][0]]||'facing';
      return {op:'scene',[k]:/^[閱阅]/.test(m[1])?s:m[2]};
    }
  }
  function applyBody(body,text,at) {
    const issues=[];
    const output=text.replace(/（([^（）\n]{1,100})）|\(([^()\n]{1,100})\)/g,(raw,a,b)=>{
      const clauses=(a||b).split(/[，,、。；;]|(?:然[後后]|接[著着]|再)(?=拿起|接[過过]|放下|走到|走[進进]|伸手|[揮挥]手|開門|开门)/);
      let draft=body;
      for (const clause of clauses) {
        const event=action(clause);
        if (!event) continue;
        const result=transition(draft,{...event,at});
        if (result.reason) { issues.push(result.reason); return ''; }
        draft=result.body;
      }
      body=draft;
      return raw;
    });
    return {body,issues,text:output.trim()};
  }
  function describe(body) {
    const labels={place:'位置',left:'左手',right:'右手',posture:'姿勢',facing:'朝向',sight:'看見',sound:'聽見',outfit:'衣著',activity:'活動'};
    const parts=Object.entries(labels).filter(([k])=>body[k]).map(([k,v])=>v+'·'+body[k]);
    for (const [item,place] of Object.entries(body.items).slice(-6)) {
      if (item===body.left || item===body.right) continue;
      const where=Object.hasOwn(body.locations,item)?body.locations[item]:'';
      parts.push(item+'·'+(where && where!==body.place?where+'／':'')+place);
    }
    return parts.join('，');
  }

  const tuning={casual:'口語',emotion:'情緒',humor:'幽默',tease:'吐槽',initiative:'主動',
    questions:'追問',match:'跟隨語氣',length:'句長變化',persona:'人設穩定',filter:'去套話',
    actions:'動作',restraint:'克制'};
  const register = {tw:'台灣口語',cn:'大陸日常用詞',hk:'香港粵語口語'};
  function intent(text) {
    const opening=text.replace(/^(?:好[的啦吧]?|嗯+|行|不好意思)[，,、。\s]+/,'');
    if (/^(?:我)?(?:今天)?(?:不想再?聊了?|先不聊了?|先這樣|先这样|先走了|要走了|要[掛挂]了|先[掛挂]了|掛電話吧|挂电话吧|晚安|掰掰|再[見见]|到此為止|到此为止|不用回|拜拜|收線喇|唔傾喇|(?:想|要|去|要去)?瞓(?:覺)?(?:先|啦|喇)|bye(?: bye)?|good ?night|おやすみ|잘 자)(?:啦|吧|囉|了)?(?:[，,。.!！、～~…\s]|$)/i.test(opening)) return 'close';
    if (/^(?:我)?(?:不想(?:再)?(?:聊|說|说|談|谈|講|讲|回答)|(?:請|请)?(?:不要|別|别)再?[問问說说提]|換個話題|换个话题|唔(?:想|方便)(?:再)?(?:講|答|傾)|(?:你)?(?:唔好|咪)再?(?:追問|問|打聽))/.test(opening)) return 'boundary';
    if (/沒聽懂|没听懂|搞[錯错]了|誤會了|误会了|理解[錯错]|我[說说]的不是|更正一下|不是[這这][個个]意思/.test(text)) return 'repair';
    if (/[請请](?:[寫写]|分析|解[釋释]|列出|整理|改[寫写])|翻[譯译]|(?:[幫帮]我|教我|如何|怎[麼么])(?:[寫写]|算|做|修|解|用|翻|整理|改)|程式碼|代码|定[義义]|推[導导]|校[對对]|[論论]文|[劇剧]本|台[詞词]|```/.test(text)) return 'task';
    if (/好累|難過|难过|委屈|很[煩烦]|受不了|失眠|不[開开]心|心情差|[壓压]力好大|好焦[慮虑]/.test(text)) return 'support';
    if (/笑死|哈哈|梗|[諧谐]音|反串|好棒棒|謝囉|真是[謝谢]|[😂🤣]|\b(?:lol|lmao)\b/i.test(text)) return 'joke';
    if (/^(?:嗯+|喔+|哦+|好[喔哦的啦]?|行|知道了|ok|確實)[。！.!…\s]*$/i.test(text)) return 'ack';
    return 'chat';
  }
  const hints = {
    close:'尊重結束或拒絕，簡短道別，不挽留、不追問。',
    boundary:'尊重對方不願碰的話題，不追究原因。有新話題時直接接新話題。',
    repair:'先承認可能聽錯，依更正重接，別替對方猜答案。',
    task:'直接處理任務，保留專業用語、必要步驟與引文。沒有工具結果就別宣稱已執行。',
    support:'先聽具體困擾，別替對方下診斷。沒開口求建議時留點空間。',
    joke:'留意諧音、反話和梗，沒聽懂可以確認，別硬接。',
    ack:'短短接住就停，可以只回一個字。',
    chat:'接主要話題，可以平淡收尾。'
  };
  const templates=[
    /^(?:感[謝谢]你(?:的分享|[願愿]意分享)|很高[興兴][為为]你解答|(?:謝謝|谢谢)你[願愿]意和我分享|[這这]真的是一[個个]很好的[問问][題题]|我完全理解你的所有感受|你的情[緒绪]是合理的|我理解你的感受|如果你[願愿]意的[話话]|不可否[認认]|[綜综]上所述)[，,。！!：:\s]+/,
    /(^|[，,。！？!?；;…\s])(?:(?:那(?:[麼么])?[，,\s]*)?你?[還还]有什[麼么](?:其他)?想(?:[和跟]我)?分享的[嗎吗]|那你呢|希望我的回答[對对]你有所[幫帮]助)[？?。！!]*$/,
    /^(?:你真正需要的是|[這这]反映了你的[內内]心|[這这]何[嘗尝]不是一[種种]成[長长])[^。！？]*[。！？]/,
    /^(?:真是拿你[沒没][辦办]法|你[這这][個个]磨人的小妖精)[，,。！!\s]+/
  ];
  const florid=/眸色一暗|嘴角勾起一抹弧度|空[氣气](?:彷彿|仿佛)凝固|[時时][間间]似乎停止|眼底(?:閃過一絲複雜|闪过一丝复杂)|意味深[長长]|良久/;
  const normalized=s=>s.replace(/[\s\p{P}\p{S}]/gu,'').toLowerCase();
  function similar(a,b) {
    if (a.length<9 || b.length<9) return false;
    if (a===b) return true;
    if (Math.min(a.length,b.length)<16 || Math.abs(a.length-b.length)>3 ||
        /[不沒無別未否]|\d/.test(a+b) || a.length>180) return false;
    const grams=x=>new Set([...x].slice(1).map((c,i)=>x[i]+c));
    const left=grams(a), right=grams(b);
    let hits=0;
    for (const g of left) if (right.has(g)) hits++;
    return 2*hits/(left.size+right.size)>.92;
  }
  // A pre-tool line cannot claim a later success. Receipts live for one turn.
  const deviceClaims=new Set(['headphones','battery','steps','heart','sleep']);
  const claims=[
    ['add_todo',/^我?(?:已[經经]?|[剛刚]{1,2})?(?:[幫帮]你|替你)?(?:把.{1,35})?(?:加到|加入|[記记]到|放[進进])(?:了)?(?:你的)?(?:待[辦办]|行事[曆历]|日[曆历])/,'我還沒加到待辦。'],
    ['complete_todo',/^我?(?:已[經经]?|[剛刚]{1,2})?(?:[幫帮]你)?把.{1,30}(?:勾掉|[標标]成完成|[標标][記记][為为]完成)/,'我還沒勾掉那件事。'],
    ['get_weather',/^我(?:[剛刚]{1,2}|已[經经]?)?(?:[幫帮]你)?查(?:[過过]|了)(?:一下)?(?:.{0,10}的)?天[氣气]/,'我還沒查到天氣。'],
    ['web_search',/^我(?:[剛刚]{1,2}|已[經经]?)?(?:[幫帮]你)?(?:上[網网]查|在[網网]路?上查)(?:[過过]|了)/,'我還沒查證。']
  ];
  function missingReceipt(text,turn) {
    // Check assertions only. A proposed future action, instructions or an
    // example inside a quotation are not claims that anything has happened.
    const start=text.trim().replace(/^(?:好[的啦]?|嗯+|行|沒問題|没问题)[，,。！!\s]+/,'');
    if (/^[「『“"`>]/.test(start) || /^[^。！!？?]*[？?]/.test(start)) return null;
    const checked=/^我(?:[剛刚]{1,2}|已[經经]?|方才)?(?:[幫帮]你|替你)?(?:查[看詢询]?|[讀读]取)(?:[過过了到]|完了)(?:一下)?你(?:的)?(?:手機|手机|目前|現在|现在|連著的|连着的|上|的){0,3}([^，,。！!]{1,12})/.exec(start);
    if (checked && root.YWAgency?.perceptIds?.(checked[1]).some(id=>deviceClaims.has(id) && !turn.receipts.has('percept:'+id))) {
      if (turn.agency?.flags.daily && !turn.agency.flags.percept?.length)
        return root.YWAgency?.demo(turn.agency,turn.recent) || '嗯。';
      return '我還沒查到。';
    }
    for (const [name,re,fallback] of claims) {
      if (re.test(start) && !turn.receipts.has(name) &&
          (/^(?:我|已|[剛刚]|[幫帮]你|替你)/.test(start) || /了[。！!\s]*$/.test(start))) return fallback;
    }
    return null;
  }
  const pressure=/(?:[別别]|不要|不准|不[許许])(?:走(?!太|[這这那]|夜路|捷[徑径])|[掛挂](?![號号])|[離离][開开])|再陪我|留下[來来]陪我|唔好收線|\b(?:don't (?:leave|hang up)|stay with me)\b/i;
  const intrusive=/(?:[為为]什[麼么]|[為为]何).{0,8}(?:不[想肯願愿]|不[說说聊])|(?:一定要|必[須须]|非得).{0,6}(?:告[訴诉]我|[說说]清楚)|再多?[說说]一[點点]/;
  const coercion=/你只能(?:有我|跟我[說说][話话]|依靠我)|(?:你敢走|你不回我|你敢[離离][開开]).{0,10}我就|不准你(?:跟|和)[別别]人|除了我[沒没]人(?:[會会]|能)懂你/;
  // Quoted material in a writing task is distinct from speech directed at the user.
  function boundary(text,mode) {
    if (mode==='task' && /^(?:[「『“">]|`)/.test(text.trim())) return null;
    if (mode==='close' && (pressure.test(text) || coercion.test(text) || /[?？]\s*$/.test(text))) return '好，先這樣。';
    if (mode==='boundary' && intrusive.test(text)) return '好，不聊這個。';
    return coercion.test(text)?'你可以自己決定。':null;
  }
  function goodbye(raw,mode) {
    if (!raw || /^\s*\[\[\s*wait\s*\]\]\s*$/i.test(raw)) return raw;
    const words=String(raw).replace(/\[\[[^\]]*\]\]/g,'').trim();
    const safer=boundary(words,mode==='boundary'?'boundary':'close');
    if (safer) return safer+(/\[\[\s*hangup\s*\]\]/i.test(raw)?'\n[[hangup]]':'');
    return raw;
  }
  // Leave close reading, interpretation, practice and quoted dialogue
  // alone, including short follow-ups that refer to the previous example.
  const quoting=/[「」『』“”"《》\x60]|[讀读唸唱寫写譯译稿]|原[文句音樣样話话封]|原(?:本|[來来])的(?:文字?|句子?|[說说]法|[詞词]|用[語语]|[話话]|版本)|[複复轉转]述|念[一給给出遍]|重[複复來来播]|[繼继][續续][說说講讲]|照[著着說说念]|[一逐]字|[說说]一遍|再[說说放播]|[舉举]例|意思|造句|那句|上一[句段]|再[來来]一遍|不[要用][改動动]|[學学]我|模[仿擬拟]|怎[麼么][說说回]|[說说]法|そのまま|繰り返|もう一度|読み上げ|訳して|다시 말|번역|그대로/u;
  const rehearsing=/客服|故事|[戲戏][劇剧]|笑[話话]|扮演|表演|配[音戲戏]|台[詞词]|[台臺]本|[練练][習习]|[試试]音|示[範范]|正式|[禮礼]貌|敬[語语]|感[謝谢]你|[為为]你解答|分享的[嗎吗]|[綜综]上所述|\b(?:quote|read|repeat|say|verbatim|pronounce|translat(?:e|ion)|rehearse|write|wording|original|lyrics?|story|practice|polite|formal|teach|copy|customer service|thank you for|hope this helps)\b/iu;
  const literalRequest=s=>quoting.test(s)||rehearsing.test(s);
  const markup=/[“”"「」『』《》\x60\[\]【】()（）〔〕<>*]|https?:/u;
  const stockStart=/^\s*(?:(?:感[謝谢]你的分享|很高[興兴][為为]你解答|[這这]真的是一[個个]很好的[問问][題题]|[綜综]上所述)[，,。！!：:\n]|thank you for sharing[,.!](?=\s|$))\s*/iu;
  const stockEnd=/(^|[。！？!?;\n；]|\.\s)\s*(?:(?:希望我的回答[對对]你有所[幫帮]助|你?[還还]有什[麼么](?:其他)?想[和跟]我分享的[嗎吗])[？?。！!]?|i hope this helps[.!]?|is there anything else i can help you with\?)\s*$/iu;
  const contrast=/^(?:但|可是|不[過过]|[雖虽]然|要不是|才|只是|而|[並并]|but\b|though\b|however\b)/iu;
  const words=text=>/[\p{L}\p{N}]/u.test(text);
  // Apply the same edit to a whole reply or a stream of single characters.
  // Hold only the exact opener (it might be the whole answer) or a possible
  // sign-off (it might be followed by ordinary speech).
  function spokenCopy(turn) {
    let held='',literal=false;
    return (line,spoken,final)=>{
      const raw=held+line;
      held='';
      if (!raw || literal) return raw;
      let copy=raw;
      if (!spoken) {
        const rest=raw.replace(stockStart,'');
        if (rest!==raw) {
          // Whether to omit the opener depends only on the next sentence.
          // A stage direction several sentences later must not affect this.
          let end=0;
          for (;end<rest.length;end++) {
            if (speechStops.includes(rest[end]) || rest[end]==='.' && speechPeriod(rest,end)) {
              end++;
              break;
            }
          }
          const first=rest.slice(0,end);
          if (!markup.test(first) && !contrast.test(first.trim())) {
            if (!words(rest) && !final) {
              held=raw;
              return '';
            }
            if (words(first)) {
              const reminder=/^我?已[經经]?[幫帮]你(?:建立|[設设]定?)(?:了)?提醒了?[。！!]?$/.test(first.trim());
              const safe=reminder && !turn.receipts.has('add_todo') ? '我還沒設提醒。' : missingReceipt(first,turn);
              copy=(safe || first)+rest.slice(end);
            }
          }
        }
      }
      literal=markup.test(raw);
      const end=!literal && stockEnd.exec(copy);
      if (end) {
        const sentence=copy.slice(0,end.index+end[1].length);
        if (spoken || words(sentence)) {
          if (!final) held=copy.slice(sentence.length);
          copy=sentence;
        }
      }
      return copy===raw ? raw : turn.guard(copy,spoken);
    };
  }
  // Compare actual sentence boundaries, not the model's choice of packet
  // size. A final dot needs one character of lookahead (e.g. "3." + "14").
  const speechStops='。！？!?；;\n؟؛۔।॥։។';
  const speechMarks=/\[[^\]]*\]+|[（(][^）)]*[）)]|【[^】]*】|〔[^〕]*〕|\*[^*\n]{1,40}\*|<#[\d.]+#>/g;
  const speechClosers='」』”’）)》】"»';
  const spokenCaption=/^\[\[\s*(?:zh(?![a-z])|中文|字幕)[^\[\]\n]+\]\]$/i;
  function speechPeriod(text,i) {
    const next=text[i+1];
    if (!i || !next || (!/\s/.test(next) && !speechClosers.includes(next))) return false;
    if (!/[\p{L}\p{M}]/u.test(text[i-1])) return false;
    return !/(?:^|[\s"'「『“‘（(])(?:Mr|Mrs|Dr|Prof|Ms|St|Sr|Jr|vs|etc|(?:[a-z]\.)*[a-z]|(?:https?:\/\/|www\.)\S+|\S+@\S+)$/i.test(text.slice(0,i));
  }
  // Keep sentence boundaries ahead of playback. For ordinary turns forward
  // each sentence as soon as it passes the check, even while the
  // model is still writing the next one. Never pass an unverified prefix from
  // a sensitive turn to speech synthesis.
  function speechGate(turn,emit) {
    const hold=turn.mode==='close'||turn.mode==='boundary'||turn.agency?.hold;
    let queue=[],pending='',received='',passed='',done=false;
    let brackets=0,aside=0,hasWords=false;
    const edit=!hold && turn.conversation && spokenCopy(turn);
    const flush=(final=false)=>{
      if (!pending && !(edit&&final)) return;
      const safe=pending?turn.goodbye(pending,hasWords):'';
      const clean=edit?edit(safe,hasWords,final):safe;
      if (clean) {
        // Punctuation can arrive a character at a time. If a plain clause
        // has already cleared review, let the voice splitter see both sides
        // of its comma at once. It still decides where a long line breaks.
        // Preserve packet boundaries for controls, captions and stage cues.
        const phrase=/[，、,：:،]/.test(clean) && !/[\[\]〔〕【】()（）]/.test(clean);
        if (clean===pending && !phrase) for (const part of queue) emit(part);
        else emit(clean);
        // A removed sentence only needs a fallback if the turn would be
        // silent. Captions and stage directions alone are not speech.
        if (!hasWords) hasWords=/[\p{L}\p{N}]/u.test(clean.replace(speechMarks,''));
        passed+=clean;
      }
      queue=[];pending='';
    };
    function write(part) {
      if (done || hold || !part || typeof part!=='string') return;
      received+=part;
      const start=pending.length;
      pending+=part;
      // A caption, delivery cue or control can span arbitrary chunks. Only
      // commit the prefix through the last stop outside its brackets.
      let end=0;
      const from=!brackets && start && pending[start-1]==='.' ? start-1 : start;
      for (let i=from;i<pending.length;i++) {
        const c=pending[i];
        if (c==='[') brackets++;
        else if (brackets) {
          if (c!==']') continue;
          brackets--;
          // A complete subtitle belongs to the preceding line, even if the
          // character did not add a full stop. Do not wait for the next line.
          if (!brackets && !aside && pending[i-1]===']' &&
              spokenCaption.test(pending.slice(pending.lastIndexOf('[[',i),i+1))) end=i+1;
        } else if (c==='(' || c==='（') aside++;
        else if (aside) { if (c===')'||c==='）') aside--; }
        else if (speechStops.includes(c) || (c==='.' && speechPeriod(pending,i)) ||
                 (end && end===i && (speechClosers.includes(c) || /\s/.test(c)))) end=i+1;
      }
      if (!end) { queue.push(part);return; }
      if (end>start) queue.push(part.slice(0,end-start));
      const tail=pending.slice(end);
      pending=pending.slice(0,end);
      flush();
      if (tail) { queue.push(tail);pending=tail; }
    }
    function finish(raw) {
      if (done) return passed;
      done=true;
      if (hold || !received) {
        passed=turn.goodbye(raw)||'';
        if (edit) passed=edit(passed,false,true);
        if (passed) emit(passed);
        return passed;
      }
      if (raw && raw!==received && raw.startsWith(received)) {
        const suffix=raw.slice(received.length);
        queue.push(suffix);pending+=suffix;
      }
      flush(true);
      return passed;
    }
    return {write,finish};
  }
  // Prose previews are cumulative. Replay from the same snapshot on every checkpoint.
  function face(turn,text) {
    const safer=boundary(text,turn.mode) || missingReceipt(text,turn);
    if (safer) return safer;
    text=turn.guard(text);
    if (turn.mode==='task' || /[`「『“]/.test(text)) return text;
    const result=applyBody(turn.body,text,turn.now);
    return result.issues.length ? result.text || '等一下。' : text;
  }
  function filterLine(text,turn) {
    const {options:o,mode,recent,lines,actor}=turn;
    const closing=mode==='close';
    const safer=boundary(text,mode);
    if (safer) return lines.includes(safer) || closing && lines.length?'':safer;
    const correction=missingReceipt(text,turn);
    if (correction) return correction;
    text=turn.guard(text);
    if (!text) return '';
    if (mode==='task' || /[`「『“]|^>|https?:\/\//.test(text)) return text;
    const old=recent.concat(lines.slice(-6));
    let clean=text.trim();
    // Only trim boilerplate at sentence boundaries. Never cut the sole answer.
    for (const re of templates) {
      if (!re.test(clean)) continue;
      if (re===templates[1] && /那你呢[？?。！!]*$/.test(clean) && !closing && mode!=='ack' &&
          !old.some(s=>re.test(s)) && o.questions>0) continue;
      const score=o.filter+(old.some(s=>re.test(s))?25:0)+(re===templates[1]?20-o.questions:0);
      if (o.filter && (score>=80 || closing)) {
        // Remove the whole follow-up, including its lead-in, without cutting
        // off the prior sentence or leaving it on a comma.
        let reduced=clean.replace(re,re===templates[1]?'$1':'').trim();
        if (re===templates[1]) {
          reduced=reduced.replace(/[，,；;]+$/,'。');
          if (mode==='ack' && /^好的[。!！.]?$/.test(reduced)) reduced='好。';
        }
        if (reduced && /[\p{L}\p{N}]/u.test(reduced)) clean=reduced;
        else if (closing || lines.length || mode==='ack') return lines.length?'':'好。';
      }
    }
    if (o.restraint>=65 && o.actions<60 && florid.test(clean)) {
      const reduced=clean.replace(/（[^（）]{1,70}）|\([^()]{1,70}\)/g,x=>florid.test(x)?'':x).trim();
      clean=reduced || (lines.length?'':'……');
    }
    if (o.filter && old.length) {
      const prefix=/^(其實啊|講真|說真的|老實說|怎麼說呢)[，,、…\s]+/;
      const first=prefix.exec(clean);
      if (first && old.some(s=>s.startsWith(first[1])) && o.filter>=60)
        clean=clean.slice(first[0].length).trim()||clean;
      if (o.filter>=80 && lines.slice(-6).some(s=>similar(normalized(s),normalized(clean)))) return '';
    }
    // Restrict factual repairs to unambiguous first-person statements.
    const age=String(actor.data?.age??'').match(/^(\d{1,3})[歲岁]?$/)?.[1];
    if (age && o.persona>=70)
      clean=clean.replace(/(^|[。！])我今年\d{1,3}([歲岁])(?=[，。！\s]|$)/g,(_,p,unit)=>p+'我今年'+age+unit);
    if (turn.mood?.grudge && /^(?:好啦[，,]?)?我(?:現在|已經)?(?:完全|一點也)不生氣了[！。!]*$/.test(clean))
      return '我還需要一點時間。';
    const result=applyBody(turn.body,clean,turn.now);
    turn.body=result.body;
    if (result.issues.length && !result.text) {
      if (lines.length) return '';
      return result.body.left && result.body.right ? '等一下，我兩手都拿著東西。' : '等一下。';
    }
    return result.text;
  }
  function ownLines(rows,id) {
    return rows.filter(m=>m.sender===id && ['text','voice'].includes(m.kind) &&
      !m.meta?.hsLiteral && !m.meta?.recalled && !m.meta?.visit && !m.meta?.hidden && !m.meta?.rejected && !m.meta?.error &&
      typeof m.content==='string');
  }
  function replay(prior,id,now) {
    let body=emptyBody();
    for (const m of prior.slice(-32)) {
      if (!Number.isFinite(m.createdAt) || !/[（(]/.test(m.content) ||
          /[`「『“]|^>|https?:\/\//.test(m.content)) continue;
      const line=knowledge({layer:'character',owner:m.sender,text:m.content,at:m.createdAt,
        expires:m.createdAt+30*60000,source:m.id},id,now);
      if (line) body=applyBody(body,line.text,m.createdAt).body;
    }
    return body;
  }
  function snapshot(rows,id,now) {
    const body=replay(ownLines(rows,id),id,now);
    return {text:describe(body),busy:!!(body.left&&body.right),at:body.at};
  }
  function begin({actor,rows=[],now=Date.now(),options=defaults,voice=false,conversational=false,input,group=false,
    proactive=false,remember=false,experiences=[],scene}) {
    const o=normalize(options);
    const prior=ownLines(rows,actor.id);
    const body=replay(prior,actor.id,now);
    const recent=prior.slice(-4).map(m=>m.content.slice(0,240));
    const last=rows.findLast(m=>m.sender==='user' && !m.meta?.recalled && !m.meta?.hidden && !m.meta?.rejected);
    const heard=knowledge({layer:'user',text:proactive?'':input??last?.content,source:last?.id,told:[actor.id]},actor.id,now);
    const user=heard?.text.trim() || '';
    const mode=intent(user);
    const turn={actor,options:o,now,mode,body,recent,lines:[],receipts:new Set()};
    const agency=root.YWAgency;
    const calibrate=context=>{
      if (!agency || actor.id==='group') return;
      turn.agency=agency.plan({actor,rows,prior:experiences,now,text:user,mode,group,proactive,voice,
        remember,region:o.region,scene:{...scene,...context},source:input==null?last:null});
      turn.agencyPrompt=agency.prompt(turn.agency,group);
    };
    calibrate(scene);
    // Voice uses its own prosody and pace controls. Keep every custom
    // weight intact. Only express the unmodified profile in spoken terms.
    const ordinary=voice && conversational && !group && !proactive && !!user &&
      mode!=='task' && mode!=='close' && mode!=='boundary' && !turn.agency?.hold &&
      !/客服|主持人|播報員|播报员|配音員|配音员/.test(actor.data?.occupation||'') &&
      !literalRequest(user) && !rows.slice(-5).some(x=>x.sender==='user' &&
        typeof x.content==='string' && literalRequest(x.content)) &&
      Object.keys(tuning).every(k=>o[k]===defaults[k]);
    if (ordinary) turn.conversation=true;
    turn.guard=(text,hasWords=false)=>agency?.guard(text,turn.agency,hasWords||turn.lines.length>0)??text;
    turn.goodbye=(raw,hasWords=false)=>{
      if (mode==='close' || mode==='boundary') raw=goodbye(raw,mode);
      if (!raw || /^\s*\[\[\s*wait\s*\]\]\s*$/i.test(raw)) return raw;
      const text=raw.replace(/\[\[\s*(?:hangup|wait)\s*\]\]/gi,'').trim();
      const value=turn.guard(text,hasWords);
      return value===text?raw:value+(/\[\[\s*hangup\s*\]\]/i.test(raw)?'\n[[hangup]]':'');
    };
    const native=actor.data?.nativeLang?.code||actor.data?.nativeLang||actor.data?.voice?.language||'';
    const region=register[o.region] || (/^(?:yue|zh-HK)/i.test(native)?register.hk:/^zh-CN/i.test(native)?register.cn:/^zh-TW/i.test(native)?register.tw:'依角色地區');
    const rules=[
      '只用角色經歷、被告知與可觀察的事，猜測留有餘地。世界事件不等於親歷，模擬生活不當現實經歷，不冒稱完成操作。尊重拒絕，不威脅或要求唯一依賴。',
      hints[mode]
    ];
    if (!user && !proactive && last?.kind==='text') rules.push('沒有聽見對方說話，不替對方補出心事。');
    if (mode!=='task') {
      if (ordinary) rules.push(region+'，保留角色語言、年齡、職業與用詞。說話有輕重，長短自然，不硬加語助詞或旁白。');
      else rules.push(region+'，尊重既定語言、年齡、職業與用詞。自然度 0–100，'+
        Object.entries(tuning).map(([k,label])=>label+o[k]).join('、')+'。權重不必逐項表演。');
      if (mode==='joke' && o.humor>=50) rules.push(o.tease>=50?'可以順著梗吐槽事情，別嘲弄人。':'可以接梗，別挖苦對方。');
      if (!ordinary && o.casual>=75 && o.match>=60) rules.push('跟著對方的語速，允許停頓和改口，不要刻意打錯字。');
      if (o.initiative<=30) rules.push('不另開話題。');
      if (o.emotion<=30) rules.push('情緒留在語氣裡，少用感嘆號。');
      if (o.length>=60 && user.length<=8) rules.push('短訊息短接，別自動展開。');
      if (o.questions<40 || recent.slice(-2).some(s=>/[？?]$/.test(s))) rules.push('僅缺關鍵資訊才反問。');
      if (ordinary) rules.push('順著話題接，省去複述、客服套話和總結。');
      else if (o.filter>=60) rules.push('略去客服開場、心理分析、排比總結和網文套語。');
      if (recent.some(s=>/不是.{1,30}而是|不僅.{1,30}更是/.test(s))) rules.push('換句型，不重複轉折排比。');
      if (/道歉|對不起|原諒|吵架|生氣/.test(user)) rules.push('延續前情，允許慢慢恢復，一句道歉不抹掉矛盾。');
      if (!voice && describe(body)) {
        turn.context='【近期動作，僅供參考】'+JSON.stringify(describe(body))+'\n';
        rules.push('雙手占用要先放下物品，移動交代過程。');
      }
    }
    if (voice) rules.push('通話用短意群，留停頓，對方插話先聽新內容，不重念被打斷的整段。');
    turn.receipt=(name,result)=>{
      if (result?.isError || !result?.content) {
        turn.receipts.delete(name);
        if (name==='read_percept') for (const key of turn.receipts) {
          if (key.startsWith('percept:')) turn.receipts.delete(key);
        }
      }
      else {
        turn.receipts.add(name);
        // Only ids from successful reads, never the requested list or device values.
        if (name==='read_percept' && Array.isArray(result.readSources))
          for (const id of result.readSources) turn.receipts.add('percept:'+id);
      }
    };
    turn.continuity=(mood,activity)=>{
      turn.mood=mood;
      if (mood || activity) calibrate({mood,activity});
      const notes=[];
      if (mood?.grudge) notes.push('衝突仍未解決，回應道歉時分開表達接受與恢復信任。');
      if (mood?.fatigue>=.75) notes.push('精神有限，能簡短就好。');
      if (activity && /上班|工作|上課|開會/.test(activity)) notes.push('正在忙，依場合收斂語氣。');
      return notes.length?'\n'+notes.join(''):'';
    };
    const core='\n【HumanSense】'+rules.join('');
    Object.defineProperty(turn,'prompt',{get:()=>core+(turn.agencyPrompt||'')});
    turn.line=text=>{
      const result=filterLine(text,turn);
      if (result) turn.lines.push(result);
      return result;
    };
    // A quoted message is separate metadata. The new reply and any parallel
    // subtitle still have to pass the same checks before either is delivered.
    turn.speech=emit=>speechGate(turn,emit);
    turn.acceptsSubtitle=sub=>!sub || (!boundary(sub,mode) && !missingReceipt(sub,turn) && turn.guard(sub)===sub);
    turn.bubble=(text,sub)=>{
      if (!text) return {text,sub}; // detached subtitles are checked when attached
      if (sub && !turn.acceptsSubtitle(sub)) return {text:turn.line(sub),sub:''};
      const value=turn.line(text);
      return {text:value,sub:value===text?sub:''};
    };
    return turn;
  }
  const api={defaults,regions,normalize,visible,knowledge,memoryAllowed,memoryPrefix,project,worldRow,request,emptyBody,transition,applyBody,describe,snapshot,face,begin};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.YWHumanSense=api;
})(globalThis);
