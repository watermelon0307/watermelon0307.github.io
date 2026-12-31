"""Small pause model. Input = nearest lip of a VAD pause, not its duration."""

import argparse
import time
from pathlib import Path

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from torch.optim.swa_utils import AveragedModel, get_ema_multi_avg_fn

WIDTH = 192


class Examples:
    def __init__(self, files):
        xs = []
        rows = []
        langs = []
        for f in files:
            d = np.load(f)
            xs.append(d["x"])
            rows.append(d["data"])
            langs.append(d["langs"])
        self.x = np.concatenate(xs, 0)
        table = np.concatenate(rows, 0)
        self.synth, self.y, self.length = table.T
        self.end = np.cumsum(self.length).astype("i")
        self.langs = np.concatenate(langs)

    def items(self, ids, train=False, shift=0):
        end = self.end[ids, None]
        length = self.length[ids, None]
        b = len(ids)
        if train:
            endoff = np.rint(
                np.clip(np.random.normal(0, 3, size=(b, 1)), -9, 9)
            ).astype("i")
            rate = np.random.uniform(0.91, 1.09, size=(b, 1))
            start = np.random.randint(WIDTH // 2, WIDTH * 3, size=(b, 1))
        else:
            endoff = shift
            rate = 1
            start = WIDTH
        t = (
            np.rint(rate * np.arange(WIDTH, 0, -1, dtype="f")[None, :]).astype("i")
            + endoff
        )
        # Allow slightly early or late VAD endpoints. Repeat the edge if
        # late with a taper. Pad the oldest frames by repeating, not by
        # extending segment duration.
        ix = np.maximum(t, 1)
        ix = np.minimum(ix, np.minimum(start, length))
        z = self.x[end - ix].astype("f")
        z -= np.minimum(45, np.maximum(0, 1 - t) * 11)[:, :, None]
        if train:
            # Increase variation in the last 32 ms independently of target.
            z += np.random.normal(0, 0.8, z.shape).astype("f")
            z += np.random.normal(0, 4, (b, 1, 32)).astype("f")
            tilt = np.random.uniform(-10, 10, (b, 1, 1))
            z += tilt * np.linspace(-1, 1, 32, dtype="f")
            z = np.maximum(
                z,
                z.max((1, 2), keepdims=True)
                - np.random.uniform(48, 140, (b, 1, 1)).astype("f"),
            )
        x = torch.from_numpy(z)
        x = x.reshape(b, WIDTH // 2, 2, 32).mean(2)
        peak = x.amax((1, 2), keepdim=True)
        x = torch.clamp((x - peak + 50) / 25, -1.9, 2.0)
        if train:
            x *= torch.rand(b, 1, 1) * 0.28 + 0.86
            x += torch.randn(b, 1, 1) * 0.12
        return x.transpose(1, 2).contiguous(), torch.from_numpy(self.y[ids].astype("f"))


class Tiny(nn.Module):
    shape = ((32, 24, 3), (24, 24, 5), (24, 32, 3), (32, 32, 3), (32, 32, 3))

    def __init__(self):
        super().__init__()
        self.stack = nn.Sequential(
            *[
                nn.Sequential(
                    nn.Conv1d(a, b, k, stride=2, padding=k // 2, bias=False),
                    nn.BatchNorm1d(b),
                    nn.Hardswish(),
                    nn.Dropout(0.09),
                )
                for a, b, k in self.shape
            ]
        )
        self.out = nn.Sequential(
            nn.Flatten(),
            nn.Linear(96, 24),
            nn.Hardswish(),
            nn.Dropout(0.15),
            nn.Linear(24, 1),
        )

    def forward(self, x):
        return self.out(self.stack(x)).view(-1)


@torch.inference_mode()
def evaluate(model, dev, shift=0):
    model.eval()
    pred = []
    for j in range(0, len(dev.y), 128):
        x, _ = dev.items(np.arange(j, min(j + 128, len(dev.y))), False, shift)
        pred.append(model(x))
    logits = torch.cat(pred)
    prob = torch.sigmoid(logits)
    loss = F.binary_cross_entropy_with_logits(
        logits, torch.tensor(dev.y, dtype=torch.float)
    ).item()
    return loss, prob.numpy()


def report(y, p, subset=None):
    if subset is not None:
        y, p = y[subset], p[subset]
    hit = (p >= 0.5) == y
    return f"{np.mean(hit):.3f} n{len(y)} low {sum(y[p < 0.2] == 0)}/{sum(p < 0.2)} high {sum(y[p > 0.8])}/{sum(p > 0.8)}"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("train", nargs="+")
    parser.add_argument("--dev", default="train-00000-of-00077.npz")
    parser.add_argument("--out", default="tiny.pt")
    parser.add_argument("--steps", type=int, default=5500)
    parser.add_argument("--batch", type=int, default=64)
    a = parser.parse_args()
    t = time.monotonic()
    np.random.seed(906)
    torch.manual_seed(906)
    torch.set_num_threads(1)
    assert all(Path(f).resolve() != Path(a.dev).resolve() for f in a.train)
    train = Examples(a.train)
    dev = Examples([a.dev])
    model = Tiny()
    ema = AveragedModel(
        model, multi_avg_fn=get_ema_multi_avg_fn(0.986), use_buffers=True
    )
    opt = torch.optim.AdamW(model.parameters(), lr=0.003, weight_decay=0.005)
    sched = torch.optim.lr_scheduler.OneCycleLR(
        opt, 0.0036, a.steps, pct_start=0.14, final_div_factor=10
    )
    print(
        "ntrain",
        len(train.y),
        "dev",
        len(dev.y),
        "params",
        sum(p.numel() for p in model.parameters()),
    )
    top = 99
    for i in range(a.steps):
        opt.zero_grad(set_to_none=True)
        ids = np.random.randint(0, len(train.y), a.batch)
        x, y = train.items(ids, True)
        pred = model(x)
        loss = F.binary_cross_entropy_with_logits(pred, y * 0.98 + 0.01)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1)
        opt.step()
        sched.step()
        ema.update_parameters(model)
        if i == 0 or (i + 1) % 200 == 0 or i + 1 == a.steps:
            criterion, p = evaluate(ema, dev)
            print(
                i + 1,
                round(time.monotonic() - t, 1),
                round(loss.item(), 3),
                round(criterion, 3),
                report(dev.y, p),
                "eng",
                report(dev.y, p, dev.synth == 0),
                flush=True,
            )
            if criterion < top:
                top = criterion
                torch.save({"state": ema.module.state_dict(), "i": i + 1}, a.out)
    model.load_state_dict(torch.load(a.out, weights_only=True)["state"])
    for shift in [0, 5, -5]:
        _, p = evaluate(model, dev, shift)
        print(shift, report(dev.y, p))
        if shift == 0:
            for lang in ["zho", "eng", "jpn", "kor"]:
                print(lang, report(dev.y, p, dev.langs == lang))


if __name__ == "__main__":
    main()
