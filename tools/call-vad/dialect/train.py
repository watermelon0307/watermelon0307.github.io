"""Small optional language cues trained on public reading clips only."""

import argparse
import time

import numpy as np
import torch
import torch.nn.functional as F
from extract import LANGS, PREVIEW
from torch import nn

torch.set_num_threads(1)
torch.set_num_interop_threads(1)
torch.manual_seed(812011)
rng = np.random.default_rng(89196)


class Samples:
    def __init__(self, split, names):
        self.data = []
        self.table = []
        offset = 0
        for i, name in enumerate(names):
            with np.load(f"{split}-{name}.npz") as raw:
                values = raw["spec"]
                self.data.append(values)
                ends = raw["ends"]
            starts = np.r_[0, ends[:-1]]
            if len(names) > 2 and split == "train":
                # Keep natural breath and mid-phrase pauses but do not let
                # microphones' leading/trailing silence predict the language.
                for j, (a, b) in enumerate(zip(starts.copy(), ends.copy())):
                    volume = values[a:b].max(axis=1)
                    voiced = np.where(volume > volume.max() - 3150)[0]
                    if len(voiced) > 120:
                        starts[j] = max(a, a + voiced[0] - 10)
                        ends[j] = min(b, a + voiced[-1] + 11)
            self.table.append(
                np.column_stack([starts + offset, ends - starts, starts * 0 + i])
            )
            offset += len(values)
        self.data = np.vstack(self.data).astype(np.int16)
        self.table = np.vstack(self.table)
        self.active = np.repeat(
            np.arange(len(self.table)),
            np.maximum(1, np.round(self.table[:, 1] / 256).astype(int)),
        )
        if len(names) > 2 and split == "train":
            # Compensate for imbalanced durations of usable speech.
            counts = np.bincount(self.table[self.active, 2])
            self.active = np.concatenate(
                [
                    rng.choice(
                        self.active[self.table[self.active, 2] == i],
                        int(max(counts) * boost),
                    )
                    for i, boost in enumerate([1, 1, 1.3, 1, 1, 1.1])
                ]
            )
        print(split, self.table.shape, self.data.shape)

    def take(self, rows, width, offset=None):
        start, size, lab = rows.T
        if offset is None:
            at = rng.random(len(size))
        else:
            at = np.full(len(size), offset)
        first = np.floor(np.maximum(0, size - width) * at).astype(int)
        ix = (first[:, None] + np.arange(width)) % size[:, None] + start[:, None]
        x = torch.from_numpy(self.data[ix]).float().transpose(1, 2).contiguous() * 0.01
        return x, torch.from_numpy(lab)

    def batch(self, N, width=256):
        rows = self.table[rng.choice(self.active, size=N)]
        return self.take(rows, width)

    def evalset(self, width=256, offset=0.5):
        for s in range(0, len(self.table), 64):
            yield self.take(self.table[s : s + 64], width, offset)


def prep(x, aug=False, extended=False):
    n, b, t = x.shape
    x = x - x.amax((1, 2), keepdim=True)
    if aug:
        # mild time stretch and frequency warp; erase narrow drift signatures
        wp = torch.rand(n, 1, 1) * 0.18 + 0.91
        tp = torch.rand(n, 1, 1) * 0.185 + 0.87
        tm = (torch.linspace(-1, 1, t).view(1, 1, -1) * tp).expand(n, b, t)
        fq = ((torch.linspace(-1, 1, b).view(1, -1, 1) + 0.78) * wp - 0.78).expand(
            n, b, t
        )
        x = F.grid_sample(
            x[:, None],
            torch.stack((tm, fq), -1),
            align_corners=True,
            padding_mode="reflection",
        )[:, 0]
        if extended:
            # Domain randomization for bandwidth, microphone colour,
            # frequency-dependent compression and recording level.
            tilt = torch.linspace(-1, 1, b).view(1, b, 1)
            cutoff = 0.47 + 0.9 * torch.rand(n, 1, 1)
            change = (torch.rand(n, 1, 1) - 0.5) * 17 * tilt
            lowpass = (tilt - cutoff).clamp(min=0) * torch.rand(n, 1, 1) * 88
            colour = F.interpolate(
                torch.randn(n, 1, 6), b, mode="linear", align_corners=True
            ).transpose(1, 2)
            x = (
                x * (0.83 + torch.rand(n, 1, 1) * 0.35)
                + change
                - lowpass
                + colour * 2.1
            )
            x = x - x.amax((1, 2), keepdim=True)
        floor = -30 - torch.rand(n, 1, 1) * 26 + torch.randn(n, b, 1) * 1.5
        x = x.maximum(floor)
        x = x + torch.randn_like(x) * (torch.rand(n, 1, 1) * 1.8 + 0.15)
    else:
        x = x.clamp(min=-46.0)
    x = x - x.mean(2, keepdim=True)
    x = x / torch.sqrt(x.square().mean(2, keepdim=True) + 13.0)
    if aug:
        x = x * (0.87 + 0.26 * torch.rand(n, b, 1))
        ix = torch.arange(32)[None, :, None]
        channel = (ix - torch.randint(0, 32, (n, 1, 1))).abs() >= torch.randint(
            0, 3, (n, 1, 1)
        )
        k = torch.arange(t)[None, None, :]
        erase = (k - torch.randint(0, t, (n, 1, 1))).abs() >= torch.randint(
            0, 15, (n, 1, 1)
        )
        x = x * channel * erase
    return x


class LangID(nn.Module):
    def __init__(self, n):
        super().__init__()
        self.layers = nn.Sequential()
        channels = 32
        for i, (features, k, stride, d) in enumerate(
            [
                (64, 5, 2, 1),
                (64, 3, 2, 1),
                (80, 3, 1, 1),
                (96, 3, 1, 2),
                (96, 3, 1, 3),
                (96, 1, 1, 1),
            ]
        ):
            self.layers.extend(
                [
                    nn.Conv1d(
                        channels,
                        features,
                        k,
                        stride,
                        d * (k // 2),
                        dilation=d,
                        bias=False,
                    ),
                    nn.BatchNorm1d(features),
                    nn.ReLU(),
                ]
            )
            if i in [1, 3]:
                self.layers.append(nn.Dropout(0.14))
            channels = features
        self.head = nn.Sequential(
            nn.BatchNorm1d(2 * channels),
            nn.Linear(2 * channels, 96, bias=False),
            nn.BatchNorm1d(96),
            nn.ReLU(),
            nn.Dropout(0.2),
            nn.Linear(96, n),
        )

    def forward(self, x):
        x = self.layers(x)
        pool = torch.cat([x.mean(2), x.std(2, unbiased=False)], 1)
        return self.head(pool)


@torch.inference_mode()
def evaluate(model, data, width=256, offset=0.5):
    model.eval()
    output = []
    expected = []
    for x, y in data.evalset(width, offset):
        output.append(model(prep(x)))
        expected.append(y)
    out = torch.cat(output)
    y = torch.cat(expected)
    stats = report(out, y)
    return stats, out, y


def report(out, y):
    n = out.shape[-1]
    loss = F.cross_entropy(out, y)
    score, guess = F.softmax(out, -1).max(-1)
    cm = torch.bincount(y * n + guess, minlength=n * n).view(n, n)
    acc = (guess == y).float().mean()
    print(
        round(loss.item(), 4),
        "accuracy",
        round(acc.item(), 3),
        "per language",
        [round(v, 2) for v in (cm.diag() / cm.sum(-1)).tolist()],
        end=" ",
    )
    for t in [0.68, 0.88, 0.94]:
        m = score >= t
        print(t, int((guess[m] == y[m]).sum()), "/", int(m.sum()), end=" ")
    print()
    return {"loss": loss.item(), "accuracy": acc.item(), "matrix": cm.tolist()}


def train(data, dev, args):
    n = len(args.names)
    model = LangID(n)
    print("size", sum(p.numel() for p in model.parameters()))
    opt = torch.optim.AdamW(model.parameters(), lr=0.002, weight_decay=0.02)
    schedule = torch.optim.lr_scheduler.OneCycleLR(
        opt, 0.0032, total_steps=args.steps, pct_start=0.12, final_div_factor=10
    )
    last = 0.0
    tracked = []
    start = time.perf_counter()
    for it in range(args.steps):
        model.train()
        x, y = data.batch(
            args.batch,
            rng.choice(
                [112, 160, 208, 256, 320, 384, 384]
                if n == 6
                else [160, 200, 248, 304, 368]
            ),
        )
        logits = model(prep(x, True, n > 2))
        loss = F.cross_entropy(logits, y, label_smoothing=0.025)
        opt.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 3.0)
        opt.step()
        schedule.step()
        tracked.append(float((logits.detach().argmax(1) == y).float().mean()))
        if it in [0, 15] or (it + 1) % 100 == 0 or it == args.steps - 1:
            print(
                it + 1,
                round(time.perf_counter() - start, 1),
                "train",
                round(np.mean(tracked), 3),
                end=" ",
            )
            tracked = []
            stats, _out, _labels = evaluate(model, dev, 384)
            metric = stats["accuracy"] - 0.15 * stats["loss"]
            if n > 2:
                cm = np.array(stats["matrix"])
                recall = cm.diagonal() / cm.sum(axis=1)
                metric += 0.12 * recall.mean() + 0.08 * recall.min()
            if metric > last or it == 0:
                last = metric
                torch.save(
                    {
                        "weights": model.state_dict(),
                        "langs": args.names,
                        "iteration": it + 1,
                    },
                    args.dest,
                )
    return model


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--dest", default="reading.th")
    ap.add_argument(
        "--preview", action="store_true", help="Fit the early candidate model"
    )
    args = ap.parse_args()
    if args.preview:
        args.names = list(PREVIEW) + ["other"]
        args.batch = 40
        args.steps = 10400
    else:
        args.names = list(LANGS)
        args.batch = 36
        args.steps = 2900
    train(Samples("train", args.names), Samples("dev", args.names), args)
