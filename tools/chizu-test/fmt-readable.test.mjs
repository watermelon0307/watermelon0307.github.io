// 文章抽取：十二種不同版型的整頁網頁（都是自己寫的），看正文有沒有收齊、雜物有沒有混進來
import test from 'node:test';
import assert from 'node:assert/strict';
import { extractArticle, readDate, pageLang } from '../../chizu/fmt/readable.mjs';
import { blocksToText } from '../../chizu/fmt/blocks.mjs';

const P = (...list) => list.map((s) => `<p>${s}</p>`).join('\n');
const NAV = '<nav class="site-nav"><ul><li><a href="/">首頁</a></li><li><a href="/life">生活</a></li><li><a href="/tech">科技</a></li><li><a href="/food">美食</a></li></ul></nav>';
const FOOT = '<footer class="site-footer"><p>關於我們｜隱私權政策｜聯絡我們</p><p>© 2026 版權所有，未經同意不得轉載。</p></footer>';

export const PAGES = [
  {
    name: '新聞網站：麵包屑、分享列、中間插廣告、延伸閱讀、留言', url: 'https://news.example.com/life/20261221/991.html',
    html: `<!DOCTYPE html><html lang="zh-TW"><head><meta charset="utf-8"><title>寒流來了 北海岸漁民搶收白帶魚 | 每日新聞網</title>
<meta property="og:title" content="寒流來了 北海岸漁民搶收白帶魚"><meta property="og:site_name" content="每日新聞網"><meta property="article:published_time" content="2026-12-21T08:30:00+08:00"><meta property="og:image" content="/img/cover.jpg"><meta name="description" content="寒流前的海面特別熱鬧。"></head>
<body><header class="masthead"><a href="/">每日新聞網</a>${NAV}</header>
<div class="breadcrumb"><a href="/">首頁</a> &gt; <a href="/life">生活</a> &gt; 內文</div>
<div class="wrapper"><div class="article-wrap"><h1>寒流來了 北海岸漁民搶收白帶魚</h1>
<div class="info"><span class="author">記者王小明／台北報導</span> <span class="time">2026-12-21 08:30</span></div>
<div class="share-bar"><a href="https://www.facebook.com/sharer?u=1">分享到臉書</a><a href="https://line.me/x">分享到 LINE</a></div>
<div class="article-body"><figure><img src="/img/boat.jpg" alt="漁船"><figcaption>漁民清晨四點就出海。（資料照）</figcaption></figure>
<p>入冬以來最強的寒流明天報到，北海岸的漁民趁著風浪變大之前，摸黑出海搶收白帶魚，碼頭從清晨四點就亮起燈來。</p>
<div class="ad"><p>廣告</p><a href="https://ads.example.com/1">年終大特賣，全館五折起，點我搶購限量好禮</a></div>
<p>在地船長說，水溫只要掉到二十度以下，魚群就會往岸邊靠，<strong>一個晚上的漁獲抵得過平常三天</strong>，不過浪也會跟著變高，安全還是第一。</p>
<p>請繼續往下閱讀…</p>
<p>氣象單位提醒，週三晚上到週五清晨沿海可能出現九級以上的陣風，民眾如果要到海邊活動，記得先看過最新的<a href="/weather">天氣預報</a>。</p></div>
<div class="related-news"><h3>延伸閱讀</h3><ul><li><a href="/1">火鍋料價格上漲，主婦這樣買最划算</a></li><li><a href="/2">冬至吃湯圓，鹹甜哪一種熱量高</a></li></ul></div>
<div id="comments"><h3>留言</h3><p>路人甲：這個時間的白帶魚真的很肥，推薦大家去買，順便吹吹海風。</p></div></div>
<aside class="sidebar"><h3>熱門新聞</h3><ol><li><a href="/h1">樂透頭獎開出</a></li><li><a href="/h2">捷運末班車延長</a></li></ol></aside></div>${FOOT}</body></html>`,
    want: { title: '寒流來了 北海岸漁民搶收白帶魚', byline: '王小明', published: '2026-12-21T08:30:00+08:00', lang: 'zh-Hant', siteName: '每日新聞網', image: 'https://news.example.com/img/cover.jpg' },
    keep: ['入冬以來最強的寒流', '一個晚上的漁獲抵得過平常三天', '九級以上的陣風', '漁民清晨四點就出海'], drop: ['年終大特賣', '分享到', '延伸閱讀', '火鍋料價格', '路人甲', '樂透頭獎', '版權所有', '繼續往下閱讀', '首頁', '廣告'],
    types: ['image', 'paragraph', 'paragraph', 'paragraph'], links: ['https://news.example.com/weather'], images: ['https://news.example.com/img/boat.jpg']
  },
  {
    name: '部落格：文章頁、側欄小工具、上一篇下一篇、相關文章', url: 'https://blog.example.com/2026/cold-brew/',
    html: `<html lang="zh-Hant"><head><title>冷泡茶的四個小訣竅 – 小葉的茶几</title></head><body class="single single-post"><div id="page"><header id="masthead" class="site-header"><p class="site-title"><a href="/">小葉的茶几</a></p>${NAV}</header>
<div id="content" class="site-content"><main id="main"><article id="post-88" class="post type-post hentry"><header class="entry-header"><h1 class="entry-title">冷泡茶的四個小訣竅</h1><div class="entry-meta">發表於 <time class="entry-date published" datetime="2026-07-03T21:15:00+08:00">2026 年 7 月 3 日</time>，作者：<span class="author vcard"><a href="/author/leaf">小葉</a></span></div></header>
<div class="entry-content"><p>夏天最省事的飲料，大概就是冷泡茶。前一天晚上丟進冰箱，隔天早上就能喝，不必顧火，也不怕泡過頭變苦。</p><h2>一、水和茶葉的比例</h2><p>我習慣用 <strong>100 毫升的水配 1 公克的茶葉</strong>，想喝濃一點就多加兩成，先從這個比例開始調整就好。</p>
<h2>二、時間</h2><ul><li>綠茶：四小時</li><li>烏龍：八小時<ul><li>焙火重的可以再久一點</li></ul></li><li>紅茶：六小時</li></ul><blockquote><p>茶葉不會騙人，時間到了味道就會出來。</p></blockquote>
<h2>三、記錄</h2><pre><code class="language-python">ratio = 1 / 100
print(600 * ratio)</code></pre><p>把每次的份量記下來，兩三次之後就會找到自己喜歡的味道。</p><div class="sharedaddy sd-sharing-enabled"><h3 class="sd-title">分享此文：</h3><ul><li><a href="#">Twitter</a></li><li><a href="#">Facebook</a></li></ul></div><div id="jp-relatedposts" class="jp-relatedposts"><h3>相關</h3><p>手沖咖啡入門，第一次就上手的完整教學，附上器材清單。</p></div></div>
<footer class="entry-footer">分類：<a href="/c/tea">茶</a></footer></article><nav class="navigation post-navigation"><a href="/prev">上一篇：梅雨季的收納</a><a href="/next">下一篇：自己做檸檬糖漿</a></nav>
<div id="comments" class="comments-area"><h2>有 2 則留言</h2><p>謝謝分享，我照著做真的很好喝，已經推薦給同事了。</p></div></main><div id="secondary" class="widget-area"><section class="widget"><h2>近期文章</h2><ul><li><a href="/a">梅雨季的收納</a></li></ul></section></div></div>${FOOT}</div></body></html>`,
    want: { title: '冷泡茶的四個小訣竅', byline: '小葉', published: '2026-07-03T21:15:00+08:00', lang: 'zh-Hant' },
    keep: ['夏天最省事的飲料', '100 毫升的水配 1 公克的茶葉', '焙火重的可以再久一點', '茶葉不會騙人', 'print(600 * ratio)', '自己喜歡的味道'], drop: ['分享此文', '手沖咖啡入門', '梅雨季', '則留言', '近期文章', '分類', '版權所有', '發表於'],
    types: ['paragraph', 'heading', 'paragraph', 'heading', 'bullet', 'bullet', 'bullet', 'bullet', 'quote', 'heading', 'code', 'paragraph']
  },
  {
    name: '英文長文平台：class 全是亂碼、按讚列、More from', url: 'https://stories.example.com/@ana/walk-9f1',
    html: `<html lang="en"><head><title>Why I walk to work every day | by Ana Field | Stories</title><meta property="og:title" content="Why I walk to work every day"><meta name="author" content="Ana Field"><meta property="article:published_time" content="2026-03-14T09:12:44.120Z"><link rel="canonical" href="https://stories.example.com/@ana/why-i-walk-9f1"></head>
<body><div id="root"><div class="a b c"><div class="d e"><a href="/">Stories</a><a href="/signin">Sign in</a><button>Get started</button></div><article><div class="k l"><section><div><div class="m n"><h1 class="xq">Why I walk to work every day</h1><div class="ab cd"><a href="/@ana">Ana Field</a><span>·</span><span>6 min read</span><span>·</span><span>Mar 14, 2026</span></div><div class="pw"><button>120</button><button>Listen</button><button>Share</button></div>
<p class="zz" id="1">For three years I took the same crowded train, and for three years I arrived at the office already tired. Then the line closed for repairs, and I had no choice but to walk.</p>
<p class="zz">It takes fifty minutes. I pass <em>two bakeries</em>, a school, and a canal that smells different in every season. I know the names of four dogs now.</p>
<figure class="ff"><picture><source srcset="https://img.example.com/w1400/canal.webp 1400w" type="image/webp"><img src="https://img.example.com/w700/canal.jpg" alt="The canal at seven in the morning"></picture><figcaption>The canal at seven. Photo by the author.</figcaption></figure>
<h2 class="hh">What changed</h2><p class="zz">I sleep better, I argue less, and my best ideas arrive somewhere near the second bridge. None of this is science; it is just <a href="https://example.org/walking?utm_source=stories">what happened to me</a>.</p></div></div></section></div></article>
<div class="q r"><h2>More from Ana Field</h2><div><a href="/@ana/2"><h3>Ten small habits for winter</h3><p>A short list of things that kept me going through the dark months of the year.</p></a></div></div><div class="s"><a href="/help">Help</a><a href="/about">About</a><a href="/terms">Terms</a></div></div></div></body></html>`,
    want: { title: 'Why I walk to work every day', byline: 'Ana Field', published: '2026-03-14T09:12:44+00:00', lang: 'en', url: 'https://stories.example.com/@ana/why-i-walk-9f1' },
    keep: ['For three years I took the same crowded train', 'I know the names of four dogs now', 'The canal at seven. Photo by the author.', 'near the second bridge'], drop: ['Sign in', 'min read', 'Ten small habits', 'More from', 'Help', 'Listen'],
    types: ['paragraph', 'paragraph', 'image', 'heading', 'paragraph']
  },
  {
    name: '百科條目：資訊框、目錄、[編輯]、參考資料', url: 'https://wiki.example.org/wiki/Oolong',
    html: `<html lang="zh"><head><title>烏龍茶 - 自由的百科</title></head><body><div id="mw-navigation"><ul><li><a href="/wiki/Home">首頁</a></li><li><a href="/wiki/Random">隨機條目</a></li></ul></div><div id="content" class="mw-body" role="main"><h1 id="firstHeading">烏龍茶</h1><div id="siteSub">維護者：全體編輯</div>
<div id="mw-content-text"><div class="mw-parser-output"><table class="infobox"><tbody><tr><th colspan="2">烏龍茶</th></tr><tr><th>類型</th><td>部分發酵茶</td></tr><tr><th>產地</th><td>福建、臺灣</td></tr></tbody></table>
<p><b>烏龍茶</b>是一種部分發酵的茶葉，發酵程度介於綠茶與<a href="/wiki/Black_tea">紅茶</a>之間，香氣變化很大<sup id="cite_ref-1" class="reference"><a href="#cite_note-1">[1]</a></sup>。</p>
<div id="toc" class="toc" role="navigation"><h2>目次</h2><ul><li><a href="#h1">1 歷史</a></li><li><a href="#h2">2 製作</a></li></ul></div>
<h2><span class="mw-headline" id="h1">歷史</span><span class="mw-editsection">[<a href="/edit?s=1">編輯</a>]</span></h2><p>關於名稱的由來有好幾種說法，其中一種認為這個名字來自茶葉烘乾後烏黑捲曲、像龍一樣的外形，也有人說是人名的諧音。</p>
<h2><span class="mw-headline" id="h2">製作</span></h2><ol><li>萎凋：讓葉片散失水分</li><li>做青：搖動葉片，讓邊緣氧化</li><li>殺青：高溫停止發酵</li></ol><table class="wikitable"><tbody><tr><th>種類</th><th>發酵程度</th></tr><tr><td>包種</td><td>約 15%</td></tr><tr><td>白毫烏龍</td><td>約 60%</td></tr></tbody></table>
<h2><span class="mw-headline">參考資料</span></h2><ol class="references"><li id="cite_note-1"><b><a href="#cite_ref-1">^</a></b> 《茶葉手冊》，第 12 頁。</li></ol></div></div></div>
<div id="footer" role="contentinfo"><ul><li>本頁面最後修訂於 2026 年 5 月 1 日</li></ul></div></body></html>`,
    want: { title: '烏龍茶', lang: 'zh-Hant' }, keep: ['是一種部分發酵的茶葉', '烏黑捲曲、像龍一樣的外形', '做青：搖動葉片', '白毫烏龍', '《茶葉手冊》，第 12 頁'], drop: ['隨機條目', '目次', '編輯', '最後修訂'],
    check: (r) => { assert.ok(r.blocks.some((b) => b.type === 'table' && b.rows[1]?.[0] === '包種')); assert.ok(/\[\^1\]/.test(r.blocks.find((b) => /部分發酵的茶葉/.test(b.content)).content)); }
  },
  {
    name: '技術文件站：左側目錄、右側本頁目錄、上一頁下一頁', url: 'https://docs.example.dev/guide/install',
    html: `<html lang="en"><head><title>Installation | Kettle Docs</title><meta property="og:title" content="Installation | Kettle Docs"><meta property="og:site_name" content="Kettle Docs"></head><body><div id="__docs"><div role="region" class="skipToContent"><a href="#main">Skip to main content</a></div><nav class="navbar navbar--fixed-top"><a href="/">Kettle</a><a href="/blog">Blog</a></nav>
<div class="main-wrapper"><aside class="theme-doc-sidebar-container"><ul class="menu__list"><li><a href="/a">Introduction</a></li><li><a href="/b">Installation</a></li><li><a href="/c">Configuration</a></li></ul></aside><main class="docMainContainer"><div class="row"><div class="col docItemCol"><article><nav class="theme-doc-breadcrumbs breadcrumbs"><ul><li>Guide</li><li>Installation</li></ul></nav>
<div class="theme-doc-markdown markdown"><header><h1>Installation</h1></header><p>Kettle runs on Linux, macOS and Windows. You need Node 20 or newer before you start.</p><h2 class="anchor" id="install">Install the package<a href="#install" class="hash-link" aria-label="Direct link">\u200b</a></h2>
<div class="language-bash codeBlockContainer"><div class="codeBlockContent"><pre tabindex="0" class="prism-code language-bash"><code class="codeBlockLines"><span class="token-line" style="color:#393A34"><span class="token plain">npm install kettle</span><br></span><span class="token-line"><span class="token plain">npx kettle init</span><br></span></code></pre><div class="buttonGroup"><button type="button" aria-label="Copy">Copy</button></div></div></div>
<div class="theme-admonition theme-admonition-tip alert alert--success"><div class="admonitionHeading">tip</div><div class="admonitionContent"><p>Pin the version in production so that builds stay reproducible.</p></div></div>
<table><thead><tr><th>Option</th><th style="text-align:right">Default</th></tr></thead><tbody><tr><td><code>--port</code></td><td style="text-align:right">4000</td></tr></tbody></table></div><footer class="theme-doc-footer"><a href="https://git.example.dev/edit">Edit this page</a></footer></article><nav class="pagination-nav" aria-label="Docs pages"><a class="pagination-nav__link" href="/a">Previous Introduction</a><a class="pagination-nav__link" href="/c">Next Configuration</a></nav></div>
<div class="col col--3"><div class="tableOfContents"><ul class="table-of-contents"><li><a href="#install">Install the package</a></li></ul></div></div></div></main></div><footer class="footer"><p>Copyright 2026 Kettle.</p></footer></div></body></html>`,
    want: { title: 'Installation', lang: 'en' }, keep: ['Kettle runs on Linux', 'npm install kettle\nnpx kettle init', 'Pin the version in production', '--port'], drop: ['Skip to', 'Blog', 'Edit this page', 'Previous Introduction', 'Copyright', 'Copy'],
    types: ['paragraph', 'heading', 'code', 'callout', 'table']
  },
  {
    name: '留言板：純文字內文、用換行分段、推文一長串', url: 'https://bbs.example.tw/bbs/food/M.1.html',
    html: `<html><head><title>[心得] 冬天的羊肉爐 - 看板 food</title></head><body><div id="topbar-container"><div id="topbar" class="bbs-content"><a id="logo" href="/bbs/">批踢踢</a><a class="right small" href="/about.html">關於我們</a></div></div><div id="main-container"><div id="main-content" class="bbs-screen bbs-content"><div class="article-metaline"><span class="article-meta-tag">作者</span><span class="article-meta-value">hungry (餓餓)</span></div><div class="article-metaline"><span class="article-meta-tag">標題</span><span class="article-meta-value">[心得] 冬天的羊肉爐</span></div><div class="article-metaline"><span class="article-meta-tag">時間</span><span class="article-meta-value">Tue Dec 22 21:04:11 2026</span></div>
店名：巷口羊肉爐<br>地址：台中市某某路 12 號<br><br>上禮拜冷到不行，跟同事一起去吃這家開了三十年的老店，湯頭是中藥味比較淡的那種，不會搶走羊肉的甜。<br><br>兩個人點小鍋就很夠，青菜可以一直加，老闆還會問要不要幫你把肉先煮好，非常貼心。<br><br>圖片：<a href="https://i.example.com/a.jpg" target="_blank">https://i.example.com/a.jpg</a><br>
<span class="f2">※ 發信站: 批踢踢實業坊(ptt.cc)</span>
<div class="push"><span class="push-tag">推 </span><span class="push-userid">alice</span><span class="push-content">: 這家真的好吃，老闆人很好</span><span class="push-ipdatetime"> 12/22 21:10</span></div><div class="push"><span class="push-tag">噓 </span><span class="push-userid">bob</span><span class="push-content">: 太貴了吧，我家附近比較便宜</span><span class="push-ipdatetime"> 12/22 21:12</span></div></div></div></body></html>`,
    want: { title: '[心得] 冬天的羊肉爐', lang: 'zh-Hant' }, keep: ['店名：巷口羊肉爐', '開了三十年的老店', '非常貼心'], drop: ['老闆人很好', '太貴了吧', '關於我們', 'push']
  },
  {
    name: '公眾號文章：巢狀 section、圖片網址在 data-src、簡體', url: 'https://mp.example.cn/s/abc',
    html: `<html><head><title></title><meta property="og:title" content="周末去哪儿？三个小众目的地"><meta property="og:site_name" content="公众平台"></head><body><div id="js_article" class="rich_media"><div class="rich_media_inner"><div id="page-content" class="rich_media_area_primary"><h1 class="rich_media_title" id="activity-name">周末去哪儿？三个小众目的地</h1><div id="meta_content" class="rich_media_meta_list"><a href="javascript:void(0);" class="rich_media_meta" id="js_name">慢慢走</a><em id="publish_time" class="rich_media_meta">2026年11月08日 18:20</em></div>
<div class="rich_media_content" id="js_content" style="visibility: hidden;"><section><section style="text-align:center"><p><span style="font-size:15px">很多人问，不想去人挤人的景点，周末还能去哪里？这次我们整理了三个开车两小时以内就能到的地方。</span></p></section><section><p><img data-src="https://mmbiz.example.cn/1?wx_fmt=jpeg" data-ratio="0.66"></p></section><section><h2><span><strong>1. 山里的旧车站</strong></span></h2><p>这个车站已经不停车了，但是站长还会每天扫地。站前的柿子树到了十一月，整棵树都是红的，拍照特别好看。</p></section><section><p>门票不用钱，停车也不用钱。</p></section></section></div>
<div class="rich_media_tool"><a href="#">阅读原文</a><div class="like_btn">赞 12</div></div></div></div></div></body></html>`,
    want: { title: '周末去哪儿？三个小众目的地', byline: '慢慢走', published: '2026-11-08', lang: 'zh-Hans' }, keep: ['周末还能去哪里', '站长还会每天扫地', '停车也不用钱'], drop: ['阅读原文', '赞 12'], images: ['https://mmbiz.example.cn/1?wx_fmt=jpeg'],
    types: ['paragraph', 'image', 'heading', 'paragraph', 'paragraph']
  },
  {
    name: '二十年前的老網頁：表格排版、font 標籤、只用 br 分段', url: 'http://old.example.edu/~lin/essay.htm',
    html: `<HTML><HEAD><TITLE>我的外婆</TITLE><META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=big5"></HEAD><BODY BGCOLOR=#FFFFFF><TABLE WIDTH=780 BORDER=0><TR><TD COLSPAN=2><IMG SRC=banner.gif><FONT SIZE=2><A HREF=index.htm>回首頁</A> | <A HREF=guest.htm>留言版</A> | <A HREF=link.htm>好站連結</A></FONT></TD></TR><TR><TD WIDTH=150 VALIGN=TOP><A HREF=a.htm>散文</A><BR><A HREF=b.htm>小說</A><BR><A HREF=c.htm>照片</A></TD>
<TD VALIGN=TOP><CENTER><FONT SIZE=5><B>我的外婆</B></FONT></CENTER><BR>文／林小雨　民國 95 年 4 月 2 日<BR><BR><FONT SIZE=3>外婆家在小鎮的尾巴，門口有一口井，夏天的時候她會把西瓜吊下去，傍晚拉上來，切開來整個院子都是涼的。<BR><BR>她不識字，可是記得每一個孫子的生日，也記得誰不吃蔥、誰怕黑。<BR><BR>後來井填起來了，外婆也走了，我偶爾還是會想起那個<I>涼涼的傍晚</I>。</FONT></TD></TR><TR><TD COLSPAN=2 ALIGN=CENTER><FONT SIZE=1>最佳瀏覽解析度 800x600　您是第 12345 位訪客</FONT></TD></TR></TABLE></BODY></HTML>`,
    want: { title: '我的外婆', byline: '林小雨', published: '2006-04-02', lang: 'zh-Hant' }, keep: ['門口有一口井', '也記得誰不吃蔥、誰怕黑', '涼涼的傍晚'], drop: ['好站連結', '訪客', '散文'],
    check: (r) => assert.ok(r.blocks.filter((b) => b.type === 'paragraph').length >= 3, '三段文字要分開')
  },
  {
    name: '要跑程式才有內容的網頁：退回 JSON-LD 的全文', url: 'https://app.example.com/post/7',
    html: `<html lang="zh-Hant"><head><title>載入中</title><script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebSite","name":"好日子"},{"@type":"NewsArticle","headline":"老屋改造：花三萬塊讓廚房變好用","datePublished":"2026-09-30T10:00:00+0800","author":[{"@type":"Person","name":"陳大文"},{"@type":"Person","name":"李小花"}],"publisher":{"@type":"Organization","name":"好日子"},"articleBody":"這間四十年的老公寓，廚房只有一坪半，流理台還是舊的磨石子。屋主希望不要動格局，只花三萬塊讓它變好用。\\n第一步是把吊櫃拆掉，改成開放的層架，每天會用到的鍋子和碗盤伸手就拿得到，視線也跟著開闊起來。\\n第二步是燈光，在流理台前面加一條 LED 燈條，切菜的時候不會再被自己的影子擋住。最後把牆面漆成淺綠色，整個空間就亮了，屋主說現在每天都想下廚。"}]}</script></head><body><div id="app"><div class="loading">內容載入中，請稍候</div></div><noscript>請開啟 JavaScript</noscript></body></html>`,
    want: { title: '老屋改造：花三萬塊讓廚房變好用', byline: '陳大文、李小花', published: '2026-09-30T10:00:00+08:00', lang: 'zh-Hant', siteName: '好日子' }, keep: ['四十年的老公寓', '第一步是把吊櫃拆掉', '每天都想下廚'], drop: ['載入中'], types: ['paragraph', 'paragraph', 'paragraph']
  },
  {
    name: '食譜：內容幾乎都是清單', url: 'https://cook.example.com/r/tangyuan',
    html: `<html lang="zh-TW"><head><title>桂花酒釀湯圓｜家常菜</title><meta property="og:site_name" content="家常菜"></head><body>${NAV}<main class="recipe-page"><div class="recipe"><h1>桂花酒釀湯圓</h1><p class="recipe-date">發布日期：2026/12/18</p><img class="hero" src="//cdn.example.com/t.jpg" alt="一碗湯圓"><p class="intro">天冷的時候來一碗，從準備到上桌大概二十分鐘，酒釀最後再加才不會變酸。</p>
<h2>材料</h2><ul class="ingredients"><li>小湯圓 200 公克</li><li>酒釀 3 大匙</li><li>乾燥桂花 1 小匙</li><li>雞蛋 1 顆</li></ul><h2>步驟</h2><ol class="steps"><li>水滾之後放入湯圓，用湯勺輕輕推，避免黏在鍋底。</li><li>湯圓浮起來之後轉小火，淋上打散的蛋液。</li><li>關火，加入酒釀和桂花，攪拌均勻就完成了。</li></ol><div class="tips"><h3>小提醒</h3><p>想吃甜一點可以加一小塊冰糖，不過酒釀本身就有甜味，先試味道再決定。</p></div></div>
<section class="recommendations"><h2>猜你喜歡</h2><div class="card"><a href="/r/1"><img src="/1.jpg" alt="紅豆湯"><span>紅豆湯</span></a></div><div class="card"><a href="/r/2"><img src="/2.jpg" alt="芝麻糊"><span>芝麻糊</span></a></div></section></main>${FOOT}</body></html>`,
    want: { title: '桂花酒釀湯圓', published: '2026-12-18', lang: 'zh-Hant' }, keep: ['小湯圓 200 公克', '輕輕推，避免黏在鍋底', '加入酒釀和桂花', '先試味道再決定', '酒釀最後再加才不會變酸'], drop: ['猜你喜歡', '紅豆湯', '芝麻糊', '發布日期', '版權所有'], images: ['https://cdn.example.com/t.jpg'],
    check: (r) => { assert.equal(r.blocks.filter((b) => b.type === 'bullet').length, 4); assert.equal(r.blocks.filter((b) => b.type === 'numbered').length, 3); }
  },
  {
    name: '政府公告：全部用 div 和 span、沒有 p、附件連結', url: 'https://gov.example.gov.tw/news/content?id=5',
    html: `<html lang="zh-Hant-TW"><head><title>某某市政府-公告訊息</title></head><body><div class="header"><div class="top_link"><a href="#">網站導覽</a><a href="#">雙語詞彙</a><a href="#">English</a></div></div><div class="center"><div class="left_menu"><a href="#">最新消息</a><a href="#">公告訊息</a><a href="#">招標資訊</a></div><div class="ct"><div class="path">現在位置：<a href="#">首頁</a>&gt;<a href="#">公告訊息</a></div><h2 class="h2title">115 年度冬季流感疫苗接種時間公告</h2><div class="info"><span>發布日期：</span><span>115-10-01</span><span>發布單位：衛生局</span></div>
<div class="cp"><div>一、為了讓市民安心過冬，本市自十月一日起開放公費流感疫苗接種，請攜帶健保卡到合約院所施打。</div><div>&nbsp;</div><div>二、符合資格的對象包括：六十五歲以上長者、孕婦、國小到高中職學生，以及慢性病患者；其他民眾可以自費接種，費用依各院所規定。</div><div>&nbsp;</div><div>三、接種後請在現場休息三十分鐘，如有不舒服請立即告訴醫護人員。</div></div><div class="file_download"><div>相關檔案</div><ul><li><a href="/files/list.pdf">合約院所名單.pdf</a></li></ul></div><div class="page_function"><a href="#">回上一頁</a><a href="#">友善列印</a></div></div></div><div class="footer">地址：某某市某某路 1 號　電話：02-0000-0000</div></body></html>`,
    want: { title: '115 年度冬季流感疫苗接種時間公告', lang: 'zh-Hant' }, keep: ['本市自十月一日起開放公費流感疫苗接種', '慢性病患者', '休息三十分鐘'], drop: ['網站導覽', '招標資訊', '回上一頁', '02-0000-0000', '現在位置'], types: ['paragraph', 'paragraph', 'paragraph']
  },
  {
    name: '電子報：廣告夾在正文裡、付費提示、簡單的 HTML 錯誤', url: 'https://letter.example.com/p/12',
    html: `<html><head><title>第 12 期：把手機放在另一個房間 - 週日信箱</title><meta property="og:type" content="article"></head><body><div class="container"><div class="post-header"><h1 class="post-title">第 12 期：把手機放在另一個房間</h1><h3 class="subtitle">一個小實驗，還有三個沒想到的結果</h3><div class="byline-wrapper"><div class="profile"><a href="/@mia">米亞</a></div><div class="post-date">2026.11.29</div></div></div><div class="available-content"><div class="body markup"><p>上個月我做了一個小實驗：每天晚上九點，把手機放到另一個房間充電，早上起床以後才拿回來。<p>第一個禮拜很難熬，手會不自覺地去摸口袋，總覺得漏掉了什麼重要的訊息，其實什麼都沒有。</p>
<div class="subscription-widget-wrap"><div class="subscribe-widget"><p>喜歡這封信嗎？訂閱之後每個星期天都會寄到你的信箱。</p><form><input type="email"><button>訂閱</button></form></div></div><hr><p>到了第三個禮拜，我開始在睡前看書，<b>一個月看完了四本</b>，比去年下半年加起來還多。</p><ul><li><p>睡著的時間變早了四十分鐘</p></li><li><p>早餐吃得比較慢</p></li></ul><p>如果你也想試試看，先從一個禮拜兩天開始就好。</p></div></div><div class="post-footer"><a href="#">上一期</a></div></div><div class="footer-wrap"><p>© 2026 米亞</p></div></body></html>`,
    want: { title: '第 12 期：把手機放在另一個房間', byline: '米亞', published: '2026-11-29', lang: 'zh-Hant' }, keep: ['每天晚上九點', '其實什麼都沒有', '一個月看完了四本', '早餐吃得比較慢', '先從一個禮拜兩天開始'], drop: ['寄到你的信箱', '上一期', '© 2026'],
    types: ['paragraph', 'paragraph', 'divider', 'paragraph', 'bullet', 'bullet', 'paragraph']
  }
];

for (const p of PAGES) {
  test('版型：' + p.name, () => {
    const r = extractArticle(p.html, p.url);
    for (const [k, v] of Object.entries(p.want)) assert.equal(r[k], v, `${k} 不對`);
    const flat = r.text.replace(/[ \t]+/g, ' ');
    for (const s of p.keep) assert.ok(flat.includes(s), `少了「${s}」\n──\n${r.text}`);
    for (const s of p.drop) assert.ok(!flat.includes(s), `混進了「${s}」\n──\n${r.text}`);
    if (p.types) assert.deepEqual(r.blocks.map((b) => b.type), p.types);
    if (p.links) assert.deepEqual(r.links.map((x) => x.url), p.links);
    if (p.images) assert.deepEqual(r.images.map((x) => x.url), p.images);
    p.check?.(r);
  });
}

test('日期：各種寫法都整理成同一種', () => {
  for (const [s, v] of [['2026-12-21T08:30:00+08:00', '2026-12-21T08:30:00+08:00'], ['2026-12-21T00:30:00.123Z', '2026-12-21T00:30:00+00:00'], ['2026/3/5 下午 4:00', '2026-03-05'], ['二零二六', ''], ['民國 115 年 1 月 9 日', '2026-01-09'], ['March 14, 2026', '2026-03-14'], ['14 Sept 2026', '2026-09-14'], ['Tue, 03 Feb 2026 10:00:00 GMT', '2026-02-03'], ['2026.11.29', '2026-11-29'], ['20261221', '2026-12-21'], ['電話 02-1234-5678', ''], ['', ''], [null, '']]) assert.equal(readDate(s), v, String(s));
});

test('語言：看內容，不只看網頁自己寫的', () => {
  assert.equal(pageLang('en', '這是一篇寫錯語言標記的繁體中文網頁，內容其實都是中文，時間與關於我們'), 'zh-Hant');
  assert.equal(pageLang('', '这是一篇简体中文的网页，我们来说说这个时间问题，还有关于学习的经验'), 'zh-Hans');
  assert.equal(pageLang('', 'これは日本語のページです。漢字とひらがなとカタカナがまざっています。'), 'ja');
  assert.equal(pageLang('', '한국어로 쓴 글입니다. 오늘은 날씨가 좋습니다. 산책을 갑니다.'), 'ko');
  assert.equal(pageLang('fr', 'Ceci est une page en français avec assez de texte pour décider.'), 'fr');
  assert.equal(pageLang('', ''), '');
});

test('怪輸入不會丟例外', () => {
  for (const h of ['', null, undefined, '純文字而已', '<html></html>', '<p>短', '<div>'.repeat(3000) + '深' + '</div>'.repeat(3000), '<script type="application/ld+json">{壞掉</script><p>內容</p>']) {
    const r = extractArticle(h, 'https://a.example/');
    assert.ok(Array.isArray(r.blocks)); assert.equal(typeof r.text, 'string');
  }
  assert.equal(extractArticle('<title>只有標題</title><p>短短一句話。</p>', '').text, '短短一句話。');
});

test('重複段落、同名連結、表格和圖片都保留，換頁後依新網址重算', () => {
  const html = '<html><body><article>' +
    '<p>先確認帳單，再從<a href="/first">查看</a>比對相同欄位和日期。這一句有足夠的內容用來測試。</p>'.repeat(2) +
    '<p>同樣的文字也可以從<a href="/second" title="另一份文件">查看</a>開啟另一份說明，並保留<strong>粗體</strong>。</p>' +
    '<p>原樣寫下 [A1]、**重點**、50% 和 &lt;x&gt;，以及<a href="/first">再次開啟</a>。</p>' +
    '<table><tr><th>欄位</th><th>說明</th></tr><tr><td>日期</td><td><a href="day">查日期</a></td></tr></table>' +
    '<p><img src="card.png" alt="我的相片"></p><aside>廣告</aside>' +
    '<p>最後再看<a href="javascript:void(0)">普通文字</a>，核對完成後關閉頁面。</p>' +
    '<h2>延伸閱讀</h2><p><a href="/noise">其他文章</a></p></article></body></html>';
  for (const base of ['https://a.example', 'https://b.example']) {
    const r = extractArticle(html, base + '/docs/book');
    assert.deepEqual(r.links, [{ url: base + '/first', text: '查看' }, { url: base + '/second', text: '查看' }, { url: base + '/docs/day', text: '查日期' }]);
    assert.deepEqual(r.images, [{ url: base + '/docs/card.png', alt: '我的相片' }]);
    assert.equal(r.text.split('先確認帳單').length, 3);
    assert.equal(r.text, blocksToText(r.blocks));
    assert.ok(r.text.includes('[A1]、**重點**、50% 和 <x>'));
    assert.ok(r.text.includes('日期\t查日期'));
    assert.ok(r.blocks[2].content.includes('另一份文件') && r.blocks[2].content.includes('**粗體**'));
    assert.doesNotMatch(r.text, /廣告|延伸閱讀|其他文章/);
    assert.ok(r.text.includes('普通文字'));
  }
});

test('標示的日期優先取正文附近的，作者排除側欄，連結保留第一個名稱', () => {
  const html = `<html><head><title>晨讀 | 雜誌</title>
    <base href="https://example.com/path/"><link rel="canonical" href="note"></head>
    <body><div class="date">2023-01-01</div>
    <aside><span rel="author">另一位</span></aside>
    <section><p class="posted">2026-05-02</p>
    <span class="author"><b itemprop="name">林芝</b></span>
    <article><h1>晨讀</h1><p>這裡是本文，我們在午後下著雨的書房閱讀今天的課程，文章出處請參考<a href="../x">第一篇</a>和<a href="../x">同頁</a>。</p></article>
    </section></body></html>`;
  const page = extractArticle(html);
  assert.equal(page.title, '晨讀');
  assert.equal(page.byline, '林芝');
  assert.equal(page.published, '2026-05-02');
  assert.equal(page.url, 'https://example.com/path/note');
  assert.deepEqual(page.links, [{ url: 'https://example.com/x', text: '第一篇' }]);
  const revised = extractArticle(html.replace('<head>', '<head><meta name="author" content="阿晴"><meta name="date" content="2025-12-01">'));
  assert.equal(revised.byline, '阿晴');
  assert.equal(revised.published, '2025-12-01');
});

test('1 MB 以上的長網頁也很快', () => {
  const html = '<html><body>' + NAV + '<article>' + P('這是一段用來測速度的文字，裡面有標點，也有一點長度，才像真的文章內容。<a href="/x">連結</a>。').repeat(9000) + '</article></body></html>';
  const t = performance.now(), r = extractArticle(html, 'https://a.example/');
  assert.ok(Buffer.byteLength(html) > 1_000_000); assert.equal(r.blocks.length, 9000);
  assert.ok(performance.now() - t < 2500, `花了 ${Math.round(performance.now() - t)} 毫秒`);
});
