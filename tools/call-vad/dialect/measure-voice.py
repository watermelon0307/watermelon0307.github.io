"""Optional synthetic turn benchmark. Local CPU only, no driver or network.

The Node fixture owns both pipes. One process streams the test model's
tokens. A separate synchronous synthesizer returns WAV bytes in memory.
Neither process accepts connections or writes conversation data to disk.
"""

import base64
import ctypes as c
import io
import json
import sys
import wave
from pathlib import Path


def emit(**fields):
    print(json.dumps(fields, ensure_ascii=False), flush=True)


def create_synth():
    # The retrieval callback renders to a buffer, never a speaker.
    import espeakng_loader as loader

    speech = c.CDLL(loader.get_library_path())
    parent = str(Path(loader.get_data_path()).parent).encode()
    speech.espeak_Initialize.argtypes = [c.c_int, c.c_int, c.c_char_p, c.c_int]
    rate = speech.espeak_Initialize(2, 20, parent, 0)
    if not 8000 <= rate <= 96000:
        raise RuntimeError("voice initialization")
    callback = c.CFUNCTYPE(c.c_int, c.POINTER(c.c_int16), c.c_int, c.c_void_p)
    samples = bytearray()

    @callback
    def got(ptr, count, events):
        if ptr and count > 0:
            samples.extend(c.string_at(ptr, count * 2))
        return 0

    speech.espeak_SetSynthCallback.argtypes = [callback]
    speech.espeak_SetSynthCallback(got)
    speech.espeak_SetVoiceByName.argtypes = [c.c_char_p]
    speech.espeak_Synth.argtypes = [
        c.c_char_p,
        c.c_size_t,
        c.c_uint,
        c.c_int,
        c.c_uint,
        c.c_uint,
        c.POINTER(c.c_uint),
        c.c_void_p,
    ]
    voices = {"zh": b"cmn", "en": b"en-us", "ja": b"ja"}

    def render(text, lang, keep_callback=got):
        data = text.encode("utf8")
        samples.clear()
        if not 1 <= len(data) < 2500 or speech.espeak_SetVoiceByName(voices[lang]):
            raise ValueError("voice input")
        status = speech.espeak_Synth(data, len(data) + 1, 0, 1, 0, 1, None, None)
        if status or len(samples) < 200:
            raise RuntimeError("no audio")
        buf = io.BytesIO()
        with wave.open(buf, "wb") as out:
            out.setnchannels(1)
            out.setsampwidth(2)
            out.setframerate(rate)
            out.writeframes(samples)
        samples.clear()
        return base64.b64encode(buf.getvalue()).decode("ascii")

    render("你好。", "zh")
    return render


def create_chat(path):
    import ctranslate2
    from tokenizers import Tokenizer

    model = ctranslate2.Generator(
        str(path), device="cpu", compute_type="int8", inter_threads=1, intra_threads=2
    )
    lex = Tokenizer.from_file(str(path / "tokenizer.json"))
    prefix = lex.encode(
        "<|im_start|>system\n你是星野，是中文、日文、英文都會說的 AI。"
        "正在打電話。回答用簡短自然的口語，一句話即可。不使用表情符號。",
        add_special_tokens=False,
    ).tokens
    hints = {
        "zh": "用繁體中文回答。",
        "en": "Answer in English.",
        "ja": "日本語で答えてください。",
    }
    last = []

    def turn(text, lang):
        question = hints[lang] + "<|im_end|>\n"
        for user, bot in last:
            question += f"<|im_start|>user\n{user}<|im_end|>\n<|im_start|>assistant\n{bot}<|im_end|>\n"
        question += f"<|im_start|>user\n{text}<|im_end|>\n<|im_start|>assistant\n"
        ids, response = [], ""
        for step in model.generate_tokens(
            lex.encode(question, add_special_tokens=False).tokens,
            max_length=35,
            sampling_topk=1,
            static_prompt=prefix,
            cache_static_prompt=True,
            end_token=["<|im_end|>", "<|endoftext|>"],
            repetition_penalty=1.05,
        ):
            ids.append(step.token_id)
            output = lex.decode(ids)
            if "\ufffd" in output or output == response:
                continue
            yield output[len(response) :]
            response = output
        if not response.strip():
            raise RuntimeError("no tokens")
        last[:] = [(text, response)]

    list(turn("早安。", "zh"))
    last.clear()
    return turn


def main():
    voice = sys.argv[1] == "speak"
    run = create_synth() if voice else create_chat(Path(sys.argv[2]))
    emit(ready=True)
    for line in sys.stdin:
        msg = json.loads(line)
        key = msg["id"]
        try:
            result = run(msg["text"], msg["lang"])
            if voice:
                emit(id=key, wav=result)
            else:
                for delta in result:
                    emit(id=key, delta=delta)
            emit(id=key, done=True)
        except (ValueError, RuntimeError, KeyError, OSError) as exc:
            emit(id=key, error=type(exc).__name__)


if __name__ == "__main__":
    main()
