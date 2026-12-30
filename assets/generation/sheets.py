"""Measure whitespace independently in each row and flag cuts through paint."""

import subprocess

import numpy as np
from PIL import Image


def breaks(mask, axis):
    ink = mask.sum(axis=axis)
    side = len(ink) / 4
    profile = np.convolve(ink, np.ones(5), "same")
    result = [0]
    for n in (1, 2, 3):
        middle = int(n * side)
        candidates = np.arange(round(middle - 0.23 * side), round(middle + 0.23 * side))
        cost = profile[candidates] + 0.0004 * (candidates - middle) ** 2
        # cwebp aligns crop origins to even pixels.
        result.append(2 * round(int(candidates[cost.argmin()]) / 2))
    return result + [len(ink)]


def inspect(path, rows):
    with Image.open(path) as image:
        if image.format != "PNG" or image.width != image.height or image.width < 920:
            raise ValueError(f"{path.name} must be a square PNG at least 920 px wide")
        mask = np.asarray(image.convert("L")) < 230
    ys = breaks(mask, 1)
    for r in range(rows):
        y, Y = ys[r : r + 2]
        xs = breaks(mask[y:Y], 0)
        boxes, flags = [], []
        for c in range(4):
            x, X = xs[c : c + 2]
            cell = mask[y:Y, x:X]
            if cell.mean() < 0.01:
                raise ValueError(f"{path.name} row {r + 1} pose {c + 1} is empty")
            if min(cell.shape) < 230 or any(
                edge.sum() > 3 for edge in (cell[0], cell[-1], cell[:, 0], cell[:, -1])
            ):
                flags.append(f"check edges of pose {c + 1}")
            boxes.append([x, y, X - x, Y - y])
        yield boxes, flags


def webp(path, box=None):
    crop = ["-crop", *map(str, box)] if box else []
    return subprocess.check_output(["cwebp", "-quiet", "-q", "92", *crop, str(path), "-o", "-"])
