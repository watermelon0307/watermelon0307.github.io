"""Generate locally scripted Kokoro fixtures only. No downloads or recordings.

Pinned Apache-2.0 model by hexgrad. ONNX export by onnx-community.
See the adjacent README for local dependencies, attribution and layout.
"""

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
import onnxruntime as ort
from misaki.cutlet import Cutlet
from misaki.zh import ZHG2P
from scipy.io.wavfile import write
from scipy.signal import resample_poly

# Each line is a new input, never passed to the ASR or the language engine.
# e.g. 'en' expects one English response. '-' expects no response.
# Phoneme strings in English are for Kokoro v1.0. Never loaded from a person.
cases = [
    ("zh", "明天去公園走走好嗎？"),
    ("ja", "ja:今日は何を話そうか？"),
    ("ja", "en:OK."),
    ("en", "en:What kind of movies do you recommend?"),
    ("zh", "我們繼續講中文吧。"),
    ("zh", "我想去|en:convenience store|買點東西。"),
    ("zh", "ja:ありがとう|是什麼意思？"),
    ("zh", "這個|ja:ゲーム|真的|ja:めっちゃ|難。"),
    ("zh", "明天還有|en:meeting|要開，真想休息。"),
    ("zh", "我今天|en:really|好累，|ja:もう無理。"),
    ("en", "接下來用英文回答我。"),
    ("en", "你喜歡哪一種電影？"),
    ("en", "ja:今日の天気はどうですか？"),
    ("zh", "不用了，恢復自動跟隨。"),
    ("ja", "ja:今日めっちゃ疲れた。"),
    ("-", "我今天想去"),
    ("zh", "公園散步。"),
    ("-", "嗯，我想一下。"),
    ("zh", "你覺得怎麼樣？"),
    ("-", "等一下，我還沒說完。"),
    ("-", "今天想聊音樂。"),
    ("zh", "繼續說。"),
    ("-", "媽，我等一下就去吃飯。"),
    ("zh", "不是星期三，是星期五。"),
    ("-", "ja:ちょっと待って。"),
    ("-", "ja:もう少し考えたい。"),
    ("ja", "ja:続けて。"),
    ("zh", "那你覺得怎麼樣？"),
    ("-", "奇怪，我手機放哪去了。"),
    ("zh", "餘溫，你幫我看一下。"),
    ("en", "en:I just want to relax now."),
    ("ja", "en:Please answer in Japanese."),
    ("ja", "這次想聽一個故事。"),
    ("zh", "恢復自動跟隨。"),
    ("zh", "我今天想去|600|海邊散步，你覺得呢？"),
    ("ja", "ja:今日は|530|ja:どこに行こうかな？"),
    ("zh", "今天除了畫畫，|275|還想去看展覽。"),
    ("-", "noise:typing"),
    ("-", "noise:fan"),
    ("zh", "小川和我明天想去咖啡店。"),
]
# Held-out colloquial turns. "-" also covers cases where a speaker is
# still holding the floor. Keep the following release or completion in order.
conversation = [
    ("zh", "今天真的累壞了，你呢？"),
    ("zh", "等一下我要去搭車喔。"),
    ("-", "先聽我講完。"),
    ("-", "這段話我想講清楚一點。"),
    ("zh", "我講完了，換你。"),
    ("zh", "我剛剛叫他等一下。"),
    ("zh", "你覺得這樣做對嗎？"),
    ("-", "我本來想說的是"),
    ("zh", "我們可以看別部電影。"),
    ("zh", "不是今天，|315|是明天晚上。"),
    ("zh", "我說等一下就回來。"),
    ("-", "那個，讓我想一下。"),
    ("zh", "你最想去哪裡玩？"),
    ("-", "媽，先幫我關一下門。"),
    ("zh", "你可以說慢一點嗎？"),
    ("zh", "如果明天有空，|500|要不要去海邊？"),
    ("-", "我還沒講完啦。"),
    ("-", "我先把最後一件事情說完。"),
    ("zh", "好，你繼續說吧。"),
    ("zh", "你剛剛說到哪裡了？"),
    ("ja", "ja:今日はどんな一日だった？"),
    ("-", "ja:えっと、ちょっと待って。"),
    ("-", "ja:もうちょっと時間が必要です。"),
    ("ja", "ja:じゃあ、続けてください。"),
    ("ja", "ja:今日じゃなくて、|320|ja:明日にしよう。"),
    ("en", "en:I just want to relax now."),
    ("zh", "我明天要去|en:convenience store|買早餐。"),
    ("zh", "要是今天沒有|en:meeting|就好了。"),
    ("zh", "剛剛說的|ja:ありがとう|是哪個意思？"),
    ("zh", "你今天想聊什麼？"),
    ("-", "突然想到一件事，就是"),
    ("zh", "我們好久沒在一起看星星了。"),
    ("zh", "等一下，我是說下個星期。"),
    ("zh", "那然後呢？"),
    ("-", "我想要的是"),
    ("zh", "一個可以安靜看書的地方。"),
    ("zh", "我們是不是該出門了？"),
    ("zh", "我剛才跟你說，|480|我想去，|360|不對，我想留在家。"),
    ("zh", "你覺得明天要帶傘嗎？"),
    ("zh", "謝謝你今天聽我講了這麼多。"),
]
english = {
    "OK.": "ˌOkˈA.",
    "What kind of movies do you recommend?": "wˌʌt kˈInd əv mˈuviz dʊ jʊ ɹˌɛkəmˈɛnd?",
    "convenience store": "kənvˈiniəns stˌɔɹ",
    "meeting": "mˈiɾɪŋ",
    "really": "ɹˈili",
    "I just want to relax now.": "I ʤəst wˈɑnt tə ɹilˈæks nˈW.",
    "Please answer in Japanese.": "plˈiz ˈænsɚ ɪn ʤˌæpənˈiz.",
}
# Alternate explicit control, held speech, ordinary utterances and short
# follow-ups. Keep the order so an accidental sticky pause is observable.
exchange = [
    ("zh", "你覺得今天可以聊點什麼？"),
    ("-", "先不要接話。"),
    ("-", "我把兩個想法都講給你聽。"),
    ("zh", "好了，你可以繼續說了。"),
    ("zh", "你可以再說慢一點嗎？"),
    ("-", "我都還沒說完。"),
    ("-", "其實我還想再找找別的店。"),
    ("zh", "好啦，換你講了。"),
    ("zh", "我跟她說等我一下。"),
    ("-", "你先等等喔。"),
    ("-", "我想補充一個細節。"),
    ("zh", "可以了，接著講下去。"),
    ("zh", "不是那天，|470|是星期六才對。"),
    ("-", "嗯，等我想一下下。"),
    ("zh", "這附近有海邊嗎？"),
    ("-", "我的意思是說"),
    ("zh", "其實我想搭火車去。"),
    ("zh", "等一下出門記得帶傘。"),
    ("-", "先別插話好不好？"),
    ("-", "我想把這本書看完。"),
    ("zh", "現在可以講了。"),
    ("zh", "等我一下，這句話用英文怎麼說？"),
    ("-", "我還在想。"),
    ("zh", "要是下雨，|370|我們改去室內好嗎？"),
    ("-", "欸，先暫停一下。"),
    ("-", "我去把門關起來。"),
    ("zh", "好，繼續說吧。"),
    ("zh", "我今天好開心。"),
    ("ja", "ja:今日は何を話そうか？"),
    ("-", "ja:最後まで聞いて。"),
    ("-", "ja:今日は映画を見に行きたいな。"),
    ("ja", "ja:続きを聞かせて。"),
    ("ja", "ja:もう少しゆっくり話して。"),
    ("-", "ja:なんていうか。"),
    ("ja", "ja:新しい靴を買ったよ。"),
    ("-", "ja:ちょっと待ってください。"),
    ("-", "ja:まだ決めてないよ。"),
    ("ja", "ja:いいよ、続けて。"),
    ("zh", "我們繼續講中文吧。"),
    ("zh", "你有沒有想推薦的電影？"),
]

# Continuous colloquial Mandarin. |number| inserts silence in ms.
colloquial = [
    ("zh", "我剛到家，今天真的超累的。"),
    ("zh", "你平常怎麼放鬆？"),
    ("-", "我今天本來想說"),
    ("zh", "去散個步，你要一起嗎？"),
    ("-", "然後、然後就是"),
    ("zh", "我發現那家店已經搬走了。"),
    ("-", "你先聽我說完。"),
    ("-", "昨天來找我的其實是我同學。"),
    ("zh", "好了，換你講。"),
    ("zh", "等一下我們去吃麵。"),
    ("-", "嗯，讓我想一想。"),
    ("zh", "啊，我想到了！"),
    ("zh", "剛剛說錯了，|360|是禮拜天下午兩點半。"),
    ("zh", "不是喔，|470|其實是下禮拜。"),
    ("zh", "我等一下就回來，英文要怎麼講？"),
    ("-", "先不要回我。"),
    ("-", "我要補充一下剛剛那件事。"),
    ("zh", "我講完了，你可以回答了。"),
    ("zh", "今天趕報告趕到一半，|600|電腦突然關機了。"),
    ("zh", "你覺得我該怎麼辦？"),
    ("zh", "可以不要講那麼快嗎？"),
    ("zh", "你可以說得自然一點嗎？"),
    ("-", "欸，先等一下啦。"),
    ("-", "我這邊有點吵。"),
    ("zh", "沒事了，你繼續。"),
    ("zh", "可是我不知道，|470|該從哪裡講起。"),
    ("-", "爸，我馬上過去。"),
    ("zh", "你剛才講到哪裡了？"),
    ("-", "我還沒講完啦。"),
    ("-", "我想說的是他也會晚點到。"),
    ("zh", "現在換你說了。"),
    ("zh", "聽到他說先不要回答，我傻眼了。"),
    ("zh", "我們那天去喝咖啡吧。"),
    ("-", "我在想，該怎麼說呢。"),
    ("zh", "我其實不太喜歡人太多的地方。"),
    ("zh", "這次不是我的問題，|370|是他記錯時間。"),
    ("zh", "事情做完了，真的好開心！"),
    ("zh", "今天有什麼有趣的事嗎？"),
    ("zh", "等一下再做也沒關係。"),
    ("zh", "就先聊到這裡吧。"),
]

# Conversational Mandarin, including spoken feedback on the voice.
followup = [
    ("zh", "你可以用輕鬆一點的語氣嗎？"),
    ("zh", "我剛剛把桌子整理好了。"),
    ("zh", "昨天熬夜，今天開會差點睡着。"),
    ("-", "我想一下喔。"),
    ("zh", "你覺得下午要不要去走走？"),
    ("-", "先聽我講完。"),
    ("-", "今天還有另外兩件事。"),
    ("zh", "現在你可以講了。"),
    ("zh", "我才剛出門就遇到大雨。"),
    ("zh", "今天出門到一半，|570|發現鑰匙還在桌上。"),
    ("zh", "音樂會改到星期幾？"),
    ("zh", "我剛講錯了，|460|音樂會是今天晚上才對。"),
    ("zh", "不要說得那麼快。"),
    ("zh", "你說得太快了，我有點跟不上。"),
    ("zh", "你可以再說慢一點嗎？"),
    ("-", "我想跟你說的是"),
    ("zh", "每次看到這張照片我都會想起那天。"),
    ("zh", "我現在真的有點煩。"),
    ("zh", "我想放鬆一下。"),
    ("zh", "我不知道為什麼大家都不喜歡那部電影。"),
    ("zh", "我們先去吃午餐，|480|再去逛書店，你覺得呢？"),
    ("zh", "我畫完了，終於完成了！"),
    ("-", "給我幾秒鐘。"),
    ("-", "我要找一下筆記本。"),
    ("zh", "我說完了。"),
    ("zh", "語氣可不可以自然一點？"),
    ("zh", "如果下午放晴，|560|要去河邊嗎？"),
    ("zh", "你剛講的笑話也太冷了吧。"),
    ("-", "我在想要怎麼說。"),
    ("zh", "其實啊，我今天不是故意遲到的。"),
    ("zh", "我先回家換衣服，你先幫我想想。"),
    ("-", "媽，我馬上就來。"),
    ("zh", "我們剛才聊到什麼？"),
    ("zh", "等一下我去買個麵包。"),
    ("zh", "下次能不能快一點講完？"),
    ("-", "這個，我想一下。"),
    ("zh", "不然來學幾個日文單字好了。"),
    ("zh", "這週末我想去海邊，|420|不知道天氣怎麼樣。"),
    ("zh", "你聲音聽起來有點僵硬。"),
    ("zh", "最後我還想再問一個小問題。"),
]

shas = {
    "af_heart.bin": "d583ccff3cdca2f7fae535cb998ac07e9fcb90f09737b9a41fa2734ec44a8f0b",
    "jf_alpha.bin": "56b479360aad9f367aeb8cef908f9201cf48b4555e488c5f4590c9dfcd978bb6",
    "zf_xiaobei.bin": "5dde6e1c9c4f12c8b327bc29c0cee361a23b52b952c04636858ba637ec66e640",
    "model_quantized.onnx": "fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478",
    "tokenizer.json": "77a02c8e164413299b4b4c403b14f8e0e1c1b727db4d46a09d6327b861060a34",
}
ap = argparse.ArgumentParser()
ap.add_argument("--assets", type=Path, default=Path("."))
ap.add_argument("--output", type=Path, default=Path("generated"))
ap.add_argument("--tempo", type=float, default=1.0)
ap.add_argument("--voice", choices=("native", "zh", "en", "ja"), default="native")
ap.add_argument(
    "--count", type=int, choices=range(1, len(cases) + 1), default=len(cases)
)
select = ap.add_mutually_exclusive_group()
select.add_argument("--exchange", action="store_true", help="Use the pause and release set.")
select.add_argument("--followup", action="store_true", help="Use the conversational follow-up set.")
select.add_argument("--colloquial", action="store_true", help="Use the Taiwanese Mandarin set.")
select.add_argument("--conversation", action="store_true", help="Use the colloquial turn-taking set.")
ap.add_argument(
    "--unmodified-zhe", action="store_true",
    help="Keep the traditional 著, pronounced zhù by some G2P versions.",
)
args = ap.parse_args()
if args.exchange:
    assert len(exchange) == len(cases)
    # Use neutral zhe in 接著講. Preserve the original input as a harder
    # pronunciation variant and retain all expected decisions for both.
    cases = exchange if args.unmodified_zhe else [
        (language, text.replace("接著講", "接着讲")) for language, text in exchange
    ]
elif args.unmodified_zhe:
    ap.error("--unmodified-zhe requires --exchange")
elif args.conversation:
    assert len(conversation) == len(cases)
    cases = conversation
elif args.colloquial:
    assert len(colloquial) == len(cases)
    cases = colloquial
elif args.followup:
    assert len(followup) == len(cases)
    cases = followup
if not (0.75 <= args.tempo <= 1.25):
    ap.error("Choose a tempo from 0.75 to 1.25.")
if args.output.exists() and any(args.output.iterdir()):
    ap.error("Use an empty output directory.")
for f, s in shas.items():
    if hashlib.sha256((args.assets / f).read_bytes()).hexdigest() != s:
        raise ValueError(f)
zh = ZHG2P()
ja = Cutlet()
speakers = {
    k: np.fromfile(args.assets / (v + ".bin"), dtype=np.float32).reshape(-1, 256)
    for k, v in {"zh": "zf_xiaobei", "ja": "jf_alpha", "en": "af_heart"}.items()
}
lex = json.loads((args.assets / "tokenizer.json").read_text())["model"]["vocab"]
opt = ort.SessionOptions()
opt.inter_op_num_threads = 1
opt.intra_op_num_threads = 1
opt.log_severity_level = 3
engine = ort.InferenceSession(
    str(args.assets / "model_quantized.onnx"),
    sess_options=opt,
    providers=["CPUExecutionProvider"],
)
print("Kokoro v1.0, ONNX Runtime", ort.__version__)
gen = np.random.default_rng(12815)


def wave(value, voice):
    if value.isdigit():
        return np.zeros(int(value) * 16)
    if value.startswith("noise:"):
        x = gen.standard_normal(32000)
        if value == "noise:fan":
            return (
                np.convolve(x, np.ones(22) / 22, mode="same")
                + np.sin(np.arange(len(x)) * 0.018) * 0.25
            ) * 0.035
        y = np.zeros_like(x)
        for k in range(550, 30000, 4100):
            y[k : k + 1090] = x[k : k + 1090] * np.exp(-np.arange(1090) * 0.006) * 0.19
        return y
    if value.startswith("ja:"):
        lang, p = "ja", ja(value[3:])[0]
    elif value.startswith("en:"):
        lang, p = "en", english[value[3:]]
    else:
        lang, p = "zh", zh(value)[0]
    ids = [lex[x] for x in p if x in lex]
    assert ids, (value, p)
    arr = np.array([[0, *ids, 0]], dtype=np.int64)
    chosen = lang if voice == "native" else voice
    style = speakers[chosen][len(ids)].reshape(1, 256)
    speech = engine.run(
        None,
        {
            "input_ids": arr,
            "style": style,
            "speed": np.array([args.tempo], dtype=np.float32),
        },
    )[0].reshape(-1)
    x = resample_poly(speech, 2, 3)
    v = np.where(np.abs(x) > 0.006)[0]
    assert len(v) > 5
    x = x[max(0, v[0] - 300) : min(v[-1] + 600, len(x))]
    return x * (0.62 / max(0.15, np.abs(x).max()))


args.output.mkdir(parents=True, exist_ok=True)
rows = []
for i, (expected, text) in enumerate(cases[: args.count]):
    tokens = text.split("|")
    langs = {
        x[:2] if x.startswith(("ja:", "en:")) else "zh"
        for x in tokens
        if not x.isdigit()
    }
    voice = "zh" if len(langs) > 1 else args.voice
    data = [wave(s, voice) for s in tokens]
    x = np.concatenate(data).astype("float32")
    assert len(x) < 220000 and np.isfinite(x).all()
    write(args.output / f"{i}.wav", 16000, x)
    rows.append(
        {
            "i": i,
            "expect": expected,
            "mixed": len(langs) > 1,
            "ms": len(x) / 16,
            "sha256": hashlib.sha256(
                (args.output / f"{i}.wav").read_bytes()
            ).hexdigest(),
        }
    )
    print(i, len(x) / 16, expected, text)
(args.output / "turns.json").write_text(json.dumps(rows))
