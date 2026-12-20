"""把一種語言的課程原始檔（tools/academy/src/<語言>/）編成語伴學院讀的 os/academy/<語言>.json，並且逐行檢查。

  python3 -I tools/academy/build.py fr          # 檢查並輸出
  python3 -I tools/academy/build.py fr --check  # 只檢查
  python3 -I tools/academy/build.py en --available  # 僅發行已齊備的連續等級，保留原始等級與數量要求
  python3 -I tools/academy/build.py yue --review-json  # 只印出校對資料，不寫入網頁目錄

原始檔的寫法見 tools/academy/FORMAT.md。有任何一行不合格就列出來並停止（不輸出）。
意思選擇、看中文選字、例句填空這三種題目由 App 依單字與例句自動出題，不用寫在原始檔裡。
"""
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
# 常見的簡體專用字：教材的中文一律用繁體
SIMP = set('们这说时为国学会对发经过还进没关东车门问间见听语读书写买卖钱吗呢么样应该开现实当让给从两电话气场动种类总结种认识请谢谢简单难题习练课师长远边里头发觉观视亲爱妈爸个体与无业专个万亿云产亲亿价众优伤传儿册军农冲决况净减凤击划则刚创务劳势区医华单卫历压厅叶号叹吃团园围图圆处备复够夺奋妇孙宁宝审宪宫宽对导寻层岁岛币师带帮广庆库应废异归录忆态怀恶恼惯惊愿战戏户护报担择拥择挂挥损据换摄敌数断旧显晓暂术机杀杂权条来杨极构标样树桥检楼欢毕气汉汤沟没泪洁浅济浓涨润湿灭灯灵炼烦热爱爷牵犹独狮猎环现电画疗盐监盖着础确离积称穷窗竞笔筑简粮纪纸级纯线组细终绍经结绝统继绩续维绿缓编缩网罗罚职联肠脏脑脚脸腾舰艺节芦苏药虑虽蓝见规览觉计订认讨让训议讯记讲许论设访证评词译试诗话该详语误说请诸读课谁调谈谢谱财责贡败货质购贵费贸资赛赞赵跃践车转轮软载较达迁过运还这进远违连迟适选递逻遗邮释钟钢铁银错锻键镇长间闹闻阅队际陆陈险随隐难须顾顿颜额风飞饭饮馆马驾验鱼鸟鸡麦黄龙'.replace('着', ''))
# 這些字繁簡通用，不算簡體
SIMP -= set('里只干后面向回采台松系几云征表才出于只窗爸吃呢册冲愿划叶筑离泪')


def die(errs):
    print('✗ 有 %d 個地方要改：' % len(errs))
    for e in errs[:80]:
        print('  ' + e)
    if len(errs) > 80:
        print('  …還有 %d 個' % (len(errs) - 80))
    raise SystemExit(1)


def main():
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    lang = sys.argv[1]
    if not re.fullmatch('[a-z]{2,3}', lang):
        die(['無效的語言代碼'])
    check_only = '--check' in sys.argv
    review_json = '--review-json' in sys.argv
    src = os.path.join(HERE, 'src', lang)
    cfg = json.load(open(os.path.join(src, 'course.json'), encoding='utf-8'))
    if cfg.get('release') == 'review' and not (review_json or check_only):
        die(['審校稿不可寫入正式課程，請改用 --check 或 --review-json'])
    zh_only = bool(cfg.get('zhOnly'))          # 中文課：例句翻譯可以空白、不查簡體以外的規則
    errs, warns = [], []
    vocab, qs, grammar, alpha, reading, dialogs = [], [], [], [], [], []
    seen_w = {}
    files = [('intro', cfg.get('intro'))] + [(lv['id'], lv) for lv in cfg['levels']]

    # Explicit opt-in. Only a missing suffix is allowed. Never skip an
    # incomplete file or move the course's free/paid boundary.
    missing = []
    if '--available' in sys.argv:
        for lv, info in files:
            if info is None:
                continue
            if not os.path.isfile(os.path.join(src, lv + '.txt')):
                missing.append(lv)
            elif missing:
                die(['教材等級不連續，請先完成 ' + missing[0]])
        files = [(lv, info) for lv, info in files if lv not in missing]
        if not any(info is not None for _, info in files):
            die(['還沒有可發行的教材'])
        cfg['levels'] = [level for level in cfg['levels'] if level['id'] not in missing]
        if 'intro' in missing:
            cfg['intro'] = None

    def zh_ok(s, where):
        bad = sorted(set(c for c in s if c in SIMP))
        if bad:
            errs.append('%s：中文要用繁體，出現簡體字「%s」' % (where, ''.join(bad)))

    for lv, info in files:
        if info is None:
            continue
        path = os.path.join(src, lv + '.txt')
        if not os.path.exists(path):
            errs.append('少了檔案 src/%s/%s.txt' % (lang, lv))
            continue
        sec, cur_g, cur_r, cur_d = '', None, None, None
        n = {'VOCAB': 0, 'GRAMMAR': 0, 'READING': 0, 'DIALOG': 0, 'ALPHA': 0, 'GQ': 0, 'RQ': 0}
        for no, raw in enumerate(open(path, encoding='utf-8').read().split('\n'), 1):
            line = raw.strip()
            where = '%s.txt 第 %d 行' % (lv, no)
            if not line or line.startswith('//'):
                continue
            if line.startswith('#'):
                sec = line.lstrip('#').strip().upper()
                if sec not in ('VOCAB', 'GRAMMAR', 'READING', 'DIALOG', 'ALPHA'):
                    errs.append('%s：不認得的段落「%s」' % (where, sec))
                cur_g = cur_r = cur_d = None
                continue
            f = [x.strip() for x in line.split(' | ')]
            f = ['' if x == '-' else x for x in f]
            if '|' in ''.join(f):
                errs.append('%s：欄位要用「空白|空白」分開，內容裡不能有 |' % where)
                continue
            if sec == 'VOCAB':
                if len(f) != 7:
                    errs.append('%s：單字要 7 欄（單字 | 讀音 | 詞性 | 中文 | 例句 | 例句中文 | 主題），現在 %d 欄' % (where, len(f)))
                    continue
                w, r, p, m, ex, exz, t = f
                if not w or not m or not ex or not p or not t:
                    errs.append('%s：單字、詞性、中文、例句、主題都不能空白' % where)
                    continue
                if not exz and not zh_only:
                    errs.append('%s：例句要有中文翻譯' % where)
                br = re.findall(r'\[([^\[\]]+)\]', ex)
                if len(br) != 1:
                    errs.append('%s：例句裡要剛好用一組 [ ] 標出這個單字在句中的樣子，現在有 %d 組' % (where, len(br)))
                    continue
                if w in seen_w:
                    errs.append('%s：單字「%s」重複了（%s 已經有）' % (where, w, seen_w[w]))
                    continue
                seen_w[w] = where
                zh_ok(m + exz + t + p, where)
                n['VOCAB'] += 1
                vocab.append({'id': '%s-%s-v%03d' % (lang, lv, n['VOCAB']), 'lv': lv, 'w': w, 'r': r, 'p': p, 'm': m, 'ex': ex, 'exz': exz, 't': t})
            elif sec == 'ALPHA':
                if len(f) != 5:
                    errs.append('%s：字母要 5 欄（字母 | 發音 | 說明 | 例字 | 例字意思），現在 %d 欄' % (where, len(f)))
                    continue
                if not f[0] or not f[2]:
                    errs.append('%s：字母和說明不能空白' % where)
                    continue
                zh_ok(f[2] + f[4], where)
                n['ALPHA'] += 1
                alpha.append({'id': '%s-a%03d' % (lang, len(alpha) + 1), 'w': f[0], 'r': f[1], 'm': f[2], 'ex': f[3], 'exz': f[4]})
            elif sec in ('GRAMMAR', 'READING') and f[0] == 'Q':
                host = cur_g if sec == 'GRAMMAR' else cur_r
                if host is None:
                    errs.append('%s：Q 要寫在 G 或 R 的下面' % where)
                    continue
                if len(f) != 8:
                    errs.append('%s：題目要 8 欄（Q | 題目 | A | B | C | D | 答案字母 | 解析），現在 %d 欄' % (where, len(f)))
                    continue
                _, qq, a, b, c, d, ans, e = f
                opts = [a, b, c, d]
                if not qq or not all(opts) or not e:
                    errs.append('%s：題目、四個選項、解析都不能空白' % where)
                    continue
                if len(set(opts)) != 4:
                    errs.append('%s：四個選項不能重複' % where)
                    continue
                if ans not in ('A', 'B', 'C', 'D'):
                    errs.append('%s：答案要寫 A、B、C 或 D，現在是「%s」' % (where, ans))
                    continue
                zh_ok(e, where)
                q = {'id': '%s-%s-q%03d' % (lang, lv, len([x for x in qs if x['lv'] == lv]) + 1), 'lv': lv,
                     'c': ('alpha' if lv == 'intro' else 'grammar') if sec == 'GRAMMAR' else 'reading', 'q': qq, 'o': opts, 'a': 'ABCD'.index(ans), 'e': e}
                if sec == 'GRAMMAR':
                    q['g'] = host['id']; q['t'] = host['pat']; n['GQ'] += 1; host['_q'] += 1
                else:
                    q['rd'] = host['id']; q['t'] = host['t']; n['RQ'] += 1; host['_q'] += 1
                qs.append(q)
            elif sec == 'GRAMMAR':
                if f[0] != 'G' or len(f) != 5:
                    errs.append('%s：文法要 5 欄（G | 標題 | 說明 | 例句 | 例句中文）或 Q 開頭的題目' % where)
                    continue
                if not f[1] or not f[2] or not f[3]:
                    errs.append('%s：標題、說明、例句不能空白' % where)
                    continue
                zh_ok(f[2] + f[4], where)
                n['GRAMMAR'] += 1
                cur_g = {'id': '%s-%s-g%02d' % (lang, lv, n['GRAMMAR']), 'lv': lv, 'pat': f[1], 'e': f[2], 'ex': f[3], 'exz': f[4], '_q': 0, '_w': where}
                grammar.append(cur_g)
            elif sec == 'READING':
                if f[0] != 'R' or len(f) != 4:
                    errs.append('%s：閱讀要 4 欄（R | 標題 | 短文 | 中文翻譯）或 Q 開頭的題目' % where)
                    continue
                if not f[1] or not f[2] or (not f[3] and not zh_only):
                    errs.append('%s：標題、短文、翻譯不能空白' % where)
                    continue
                zh_ok(f[1] + f[3], where)
                n['READING'] += 1
                cur_r = {'id': '%s-%s-r%02d' % (lang, lv, n['READING']), 'lv': lv, 't': f[1], 'ps': f[2], 'pz': f[3], '_q': 0, '_w': where}
                reading.append(cur_r)
            elif sec == 'DIALOG':
                if f[0] == 'D':
                    if len(f) != 2 or not f[1]:
                        errs.append('%s：會話標題要 2 欄（D | 情境標題）' % where)
                        continue
                    zh_ok(f[1], where)
                    n['DIALOG'] += 1
                    cur_d = {'id': '%s-%s-d%02d' % (lang, lv, n['DIALOG']), 'lv': lv, 't': f[1], 'lines': [], '_w': where}
                    dialogs.append(cur_d)
                elif f[0] == '':
                    # 「- | 說話者 | 句子 | 中文」：開頭的 - 被當成空白
                    if cur_d is None or len(f) != 4 or not f[1] or not f[2] or (not f[3] and not zh_only):
                        errs.append('%s：會話的句子要 4 欄（- | 說話者 | 句子 | 中文），而且要在 D 的下面' % where)
                        continue
                    zh_ok(f[3], where)
                    cur_d['lines'].append([f[1], f[2], f[3]])
                else:
                    errs.append('%s：會話段落只能有 D 或 - 開頭的行' % where)
            else:
                errs.append('%s：這一行不在任何段落裡（前面要有 # VOCAB 之類的段落標題）' % where)
        # 每個等級的最低數量
        need = (cfg.get('introMin') if lv == 'intro' else info.get('min') or cfg.get('min')) or {}
        for k, label in (('vocab', 'VOCAB'), ('grammar', 'GRAMMAR'), ('reading', 'READING'), ('dialog', 'DIALOG'), ('alpha', 'ALPHA'), ('gq', 'GQ')):
            if n[label] < need.get(k, 0):
                errs.append('%s.txt：%s 至少要 %d 個，現在 %d 個' % (lv, {'GQ': '文法題（Q）'}.get(label, label), need[k], n[label]))
    for g in grammar:
        if g['_q'] < 1:
            errs.append('%s：這個文法點下面至少要 1 題 Q' % g['_w'])
    for r in reading:
        if r['_q'] < 2:
            errs.append('%s：這篇閱讀下面至少要 2 題 Q' % r['_w'])
    for d in dialogs:
        if len(d['lines']) < 4:
            errs.append('%s：這段會話至少要 4 句' % d['_w'])
    if errs:
        die(errs)
    for x in grammar + reading + dialogs:
        x.pop('_q', None); x.pop('_w', None)
    levels = [{'id': lv['id'], 'n': lv['n'], 'sub': lv.get('sub', ''), 'free': i == 0} for i, lv in enumerate(cfg['levels'])]
    auto = sum(3 for v in vocab)
    out = {'meta': {'kind': 'course', 'lang': lang, 'version': cfg.get('version', '1.0'), 'title': cfg['title'], 'notice': cfg['notice'], 'review': 'not_externally_reviewed',
                    'intro': cfg.get('intro'), 'levels': levels, 'zhOnly': zh_only,
                    'counts': {'vocab': len(vocab), 'q': len(qs) + auto, 'authored': len(qs), 'grammar': len(grammar), 'reading': len(reading), 'dialog': len(dialogs), 'alpha': len(alpha)}},
           'vocab': vocab, 'q': qs, 'grammar': grammar, 'extra': {'alphabet': alpha, 'reading': reading, 'dialogs': dialogs}}
    if missing:
        out['meta']['developing'] = missing
        out['meta']['notice'] += '　開發中：' + '、'.join(missing) + '。'
    if review_json:
        out['meta']['release'] = 'review'
        print(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
        return
    c = out['meta']['counts']
    print('✓ %s：%d 單字、%d 文法點、%d 題（手寫 %d＋自動出題 %d）、%d 篇閱讀、%d 段會話、%d 個字母/發音' % (lang, c['vocab'], c['grammar'], c['q'], c['authored'], auto, c['reading'], c['dialog'], c['alpha']))
    if not check_only:
        dst = os.path.join(ROOT, 'os', 'academy', lang + '.json')
        json.dump(out, open(dst, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
        print('  → os/academy/%s.json（%d KB）' % (lang, os.path.getsize(dst) // 1024))


main()
