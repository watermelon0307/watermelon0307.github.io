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
english = {
    "OK.": "ˌOkˈA.",
    "What kind of movies do you recommend?": "wˌʌt kˈInd əv mˈuviz dʊ jʊ ɹˌɛkəmˈɛnd?",
    "convenience store": "kənvˈiniəns stˌɔɹ",
    "meeting": "mˈiɾɪŋ",
    "really": "ɹˈili",
    "I just want to relax now.": "I ʤəst wˈɑnt tə ɹilˈæks nˈW.",
    "Please answer in Japanese.": "plˈiz ˈænsɚ ɪn ʤˌæpənˈiz.",
}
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
args = ap.parse_args()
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
