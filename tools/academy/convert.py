"""把教材原始檔轉成語伴學院讀的格式（os/academy/<語言>.json）。

  python3 -I tools/academy/convert.py ja 原始/warmth_japanese_v0.1.json os/academy/ja.json
  python3 -I tools/academy/convert.py ko 原始/warmth_korean_bank_v1.json os/academy/ko.json

輸出（每種語言一份，App 用到才下載）：
  meta    { lang, version, title, notice, review, counts }
  vocab   [{ id, lv, w 單字, r 讀音, p 詞性, m 中文, ex 例句, exz 例句翻譯, t 主題 }]
  q       [{ id, lv, c 類別, t 主題, q 題目, o 選項, a 正解索引(從 0), e 解析, ej 日文解析, tr 翻譯, full 完整句, ps 文章, pz 文章翻譯, v 詞條 id, g 文法 id, s 情境 id }]
  grammar [{ id, lv, pat, e, ex, exz }]（韓文）
  extra   字母、音變、閱讀、情境、寫作等原樣保留
每一題都檢查：選項不重複、正解索引在範圍內、（日文）answer 等於正解選項；有問題就停下來。"""
import json, sys

def need(ok, msg):
    if not ok:
        raise SystemExit('資料有問題：' + msg)

def ja(src):
    d = json.load(open(src, encoding='utf-8'))
    m = d['meta']
    vocab = [{'id': v['id'], 'lv': v['level'], 'w': v['word'], 'r': v['reading'], 'p': v['part_of_speech'], 'm': v['meaning_zh_tw'],
              'ex': v.get('example_ja') or '', 'exz': v.get('example_zh_tw') or ''} for v in d['vocabulary']]
    C = {'pronunciation': 'kana', 'grammar': 'grammar', 'reading': 'reading', 'vocabulary_reading': 'vocab', 'special_course': 'special'}
    q = []
    for x in d['questions']:
        need(x['options'][x['correct_index']] == x['answer'], x['id'] + ' 的 answer 跟正解選項不一樣')
        o = {'id': x['id'], 'lv': x['level'], 'c': C[x['category']], 'q': x['prompt'], 'o': x['options'], 'a': x['correct_index'], 'e': x.get('explanation_zh_tw', '')}
        for k, n in (('topic', 't'), ('explanation_ja', 'ej'), ('translation_zh_tw', 'tr'), ('completed_sentence', 'full'), ('passage_ja', 'ps'), ('passage_zh_tw', 'pz'), ('vocab_id', 'v')):
            if x.get(k): o[n] = x[k]
        q.append(o)
    meta = {'lang': 'ja', 'version': m['dataset_version'], 'title': '餘溫日語資料庫 v' + m['dataset_version'], 'notice': m['level_note'] + '尚未由教師逐題校訂；音高重音與真人音檔尚未提供。',
            'review': m['review_status'], 'missing': m.get('missing_features', [])}
    return {'meta': meta, 'vocab': vocab, 'q': q, 'grammar': [], 'extra': {}}

def ko(src):
    d = json.load(open(src, encoding='utf-8'))
    vocab = [{'id': v['id'], 'lv': v['level'], 'w': v['ko'], 'r': '', 'p': v['pos'], 'm': v['zhHant'], 'ex': '', 'exz': '', 't': v['topic']} for v in d['vocabulary']]
    C = {'vocab_ko_to_zh': 'vocab', 'vocab_zh_to_ko': 'vocab2', 'grammar': 'grammar', 'alphabet': 'alpha', 'phonology_rule': 'phon', 'batchim': 'batchim', 'specialty_dialogue': 'special', 'reading': 'reading'}
    q = []
    for x in d['questions']:
        need(x['type'] in C, x['id'] + ' 是沒看過的題型 ' + x['type'])
        o = {'id': x['id'], 'lv': x['level'], 'c': C[x['type']], 'q': x['prompt'], 'o': x['options'], 'a': x['answerIndex'], 'e': x.get('explanationZh', '')}
        for k, n in (('topic', 't'), ('translationZh', 'tr'), ('passageKo', 'ps'), ('vocabId', 'v'), ('grammarId', 'g'), ('specialtyId', 's')):
            if x.get(k): o[n] = x[k]
        q.append(o)
    grammar = [{'id': g['id'], 'lv': g['level'], 'pat': g['pattern'], 'e': g['explanationZh'], 'ex': g.get('exampleKo', ''), 'exz': g.get('exampleZh', '')} for g in d['grammar']]
    meta = {'lang': 'ko', 'version': d.get('schemaVersion', '1.0'), 'title': d.get('title', ''), 'notice': d.get('notice', ''), 'review': 'not_externally_reviewed', 'missing': ['audio']}
    extra = {k: d[k] for k in ('alphabet', 'phonology', 'reading', 'specialty', 'writing')}
    return {'meta': meta, 'vocab': vocab, 'q': q, 'grammar': grammar, 'extra': extra}

lang, src, out = sys.argv[1], sys.argv[2], sys.argv[3]
r = {'ja': ja, 'ko': ko}[lang](src)
for x in r['q']:
    need(0 <= x['a'] < len(x['o']), x['id'] + ' 的正解索引超出範圍')
    need(len(set(x['o'])) == len(x['o']), x['id'] + ' 有重複的選項')
ids = [x['id'] for x in r['q']] + [x['id'] for x in r['vocab']]
need(len(ids) == len(set(ids)), '有重複的 id')
r['meta']['counts'] = {'vocab': len(r['vocab']), 'q': len(r['q']), 'grammar': len(r['grammar'])}
json.dump(r, open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(lang, r['meta']['counts'])
