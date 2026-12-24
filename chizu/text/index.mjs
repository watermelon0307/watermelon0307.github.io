// 文字理解引擎的總入口。只需要其中一塊的畫面，直接 import 那個檔案會載得比較快（例如搜尋只要 search.mjs）。
// 全部是純函式：不連網、不碰畫面、不讀系統時間；要用到「今天」的都從參數 now 進來。
export { words, tokens, sentences, sentenceSpans, stats, language, useBuiltinSegmenter } from './seg.mjs';
export { fold } from './hans.mjs';
export { keywords } from './keywords.mjs';
export { suggestTags } from './tags.mjs';
export { suggestTitle } from './title.mjs';
export { summarize } from './summary.mjs';
export { extractTasks, extractEvents, extractFacts } from './extract.mjs';
export { classify } from './classify.mjs';
export { SearchIndex, parseSearchQuery } from './search.mjs';
export { simhash, hamming, duplicates } from './dedupe.mjs';
export { diffWords, diffLines, diffBlocks, summarizeDiff, blockText } from './diff.mjs';
export { merge3 } from './merge.mjs';
export { GRADES, DEFAULTS, newCard, review, preview, retention, dueCards, forecast, spanLabel } from './srs.mjs';
export { BLANK, clozeFrom, quizFrom } from './cards.mjs';
export { moodWords } from './mood.mjs';
export { amounts, dates, phones, urls, emails, parseReceipt, parseCard } from './numbers.mjs';
export { synonymsOf, isSynonym } from './synonyms.mjs';
