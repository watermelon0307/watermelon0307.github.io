"""Evaluate held-out features. Train only with train.py on the training shards."""

import argparse

import torch
from train import Examples, Tiny, evaluate

parser = argparse.ArgumentParser()
parser.add_argument("checkpoint")
parser.add_argument("features")
args = parser.parse_args()
torch.set_num_threads(1)
model = Tiny()
model.load_state_dict(
    torch.load(args.checkpoint, weights_only=True, map_location="cpu")["state"]
)
data = Examples([args.features])
for shift in (0, 5, -5):
    _, p = evaluate(model, data, shift)
    for section, keep in (("all", data.y >= 0), ("real", data.synth == 0)):
        waiting = p <= 0.05
        open_turn = keep & (data.y == 0)
        closed = keep & (data.y == 1)
        print(
            shift,
            section,
            "accuracy",
            round(((p[keep] >= 0.5) == data.y[keep]).mean(), 4),
            "saved",
            sum(open_turn & waiting),
            "/",
            sum(open_turn),
            "unnecessary",
            sum(closed & waiting),
            "/",
            sum(closed),
        )
