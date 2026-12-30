// 僅在展開讀音時讀取本站輸入法詞典。多音詞不以輸入法排名猜讀音。
(function () {
  'use strict';
  let loading;
  async function dictionary() {
    // The chat inbox doesn't use the keyboard engine. Group and Messages
    // may have already installed it by the time the reading panel opens.
    if (typeof WarmthIME === 'undefined') {
      const ok = await window.WOS?.loadScript?.('ime/ime.js');
      if (!ok || typeof WarmthIME === 'undefined') {
        // loadScript deduplicates by DOM node, including failed transfers.
        document.querySelector('script[data-wos-src="ime/ime.js"]')?.remove();
        throw new Error('無法載入讀音工具');
      }
    }
    if (!loading) loading = Promise.all([
      WarmthIME.loadScript('Ja','ja'), WarmthIME.fetchData('ja')
    ]).then(([ja,data]) => {
      const dict = ja.open(data), words = new Map(), roman = new Map();
      let longest = 1;
      for (let i=0; i<dict.keys.length; i++) {
        for (let j=dict.kstart[i]; j<dict.kstart[i+1]; j++) {
          const word = dict.surf[j];
          if (!/\p{Script=Han}/u.test(word)) continue;
          const reading = dict.keys[i];
          words.set(word, words.has(word) && words.get(word)!==reading ? '' : reading);
          longest = Math.max(longest,word.length);
        }
      }
      for (const [key,kana] of Object.entries(ja.TABLE)) {
        if (!roman.has(kana)) roman.set(kana,key);
      }
      for (const [kana,key] of Object.entries({
        ん:'n',し:'shi',ち:'chi',つ:'tsu',ふ:'fu',じ:'ji',ぢ:'ji',づ:'zu',
        しゃ:'sha',しゅ:'shu',しょ:'sho',ちゃ:'cha',ちゅ:'chu',ちょ:'cho',
        じゃ:'ja',じゅ:'ju',じょ:'jo'
      })) roman.set(kana,key);
      return {ja,words,roman,longest};
    }).catch(error => { loading = null; throw error; });
    return loading;
  }
  function romanize(text,{ja,roman}) {
    const kana = ja.toHira(text);
    let out = '';
    for (let i=0;i<kana.length;i++) {
      const c = kana[i], next = kana[i+1];
      if (c==='ー' && /[aeiou]$/.test(out)) { out+=out.slice(-1); continue; }
      if (c==='っ') {
        const following = roman.get(next) || '';
        out += following.startsWith('ch') ? 't' : /^[bcdfghjkmprstz]/.test(following) ? following[0] : c;
        continue;
      }
      if (c==='ん' && /^[あいうえおやゆよ]/.test(next || '')) { out+="n'"; continue; }
      const pair = next && roman.get(c+next);
      if (pair) { out+=pair; i++; }
      else out+=roman.get(c) || c;
    }
    return out;
  }
  function draw(node,text,dict) {
    const line=document.createElement('div');
    line.lang='ja';
    line.style.lineHeight='2.2';
    const parts=[];
    for (let i=0;i<text.length;) {
      let word='';
      if (/\p{Script=Han}/u.test(String.fromCodePoint(text.codePointAt(i)))) {
        for (let n=Math.min(dict.longest,text.length-i);n>0;n--) {
          const candidate=text.slice(i,i+n);
          if (dict.words.has(candidate)) { word=candidate; break; }
        }
      }
      word ||= String.fromCodePoint(text.codePointAt(i));
      const reading=dict.words.get(word);
      if (reading) {
        const ruby=document.createElement('ruby'), rt=document.createElement('rt');
        rt.textContent=reading;
        ruby.append(word,rt);
        line.append(ruby);
      } else line.append(word);
      parts.push(reading || word);
      i+=word.length;
    }
    line.normalize();
    const extra=document.createElement('details'), title=document.createElement('summary');
    title.textContent='羅馬拼音（依假名轉寫）';
    extra.append(title,romanize(parts.join(''),dict));
    node.replaceChildren(line,extra);
  }
  window.WarmthReading = function (box,text,mounted) {
    if (!box || !/[ぁ-ヿ一-鿿]/.test(text)) return;
    const panel=mounted || document.createElement('details');
    const title=panel.querySelector('summary') || document.createElement('summary');
    const body=panel.querySelector('div') || document.createElement('div');
    panel.style.cssText='margin:8px 0;overflow-wrap:anywhere;white-space:pre-wrap;max-height:25vh;overflow:auto';
    title.textContent='日文振假名 · 詞典參考';
    if (!mounted) {
      panel.append(title,body);
      box.after(panel);
    }
    let busy=false;
    panel.ontoggle=async () => {
      if (!panel.open || busy || body.querySelector('details')) return;
      busy=true;
      body.textContent='讀取日文詞典…';
      try {
        const dict=await dictionary();
        if (panel.isConnected) draw(body,text,dict);
      } catch { body.textContent='詞典無法載入，收合後可重試。'; }
      finally { busy=false; }
    };
    if (panel.open) panel.ontoggle();
    return panel;
  };
})();
