"""Fit the two scans in opposition. Use local contact patches on either
side of the top hand so even a held press changes both silhouettes.
"""

import numpy as np
from anatomy import soft, bell

SCALE = 1.5
SIZE = 384


def grid(points):
    x, y = (points[:, :2].T * SCALE + SIZE * 0.5).round().astype("i")
    return y.clip(0, SIZE - 1) * SIZE + x.clip(0, SIZE - 1)


def smooth(data, n):
    a = data.reshape(SIZE, SIZE)
    for _ in range(n):
        for axis in (0, 1):
            a = 0.5 * a + 0.25 * (np.roll(a, 1, axis) + np.roll(a, -1, axis))
    return a.ravel()


def envelope(p, cells, sign, subset):
    a = np.full(SIZE * SIZE, -1000, dtype="f")
    np.maximum.at(a, cells[subset], sign * p[subset, 2])
    a = a.reshape(SIZE, SIZE)
    for _ in range(2):
        near = [np.roll(a, i, axis) for i in (-1, 1) for axis in (0, 1)]
        a = np.where(a < -900, np.maximum.reduce(near), a)
    valid = a > -900
    a = smooth(np.where(valid, a, 0), 4) / np.maximum(0.00001, smooth(valid.astype("f"), 4))
    return np.where(valid.ravel(), sign * a, 1000 * (-sign))


def seat(mother, daughter, thumb, give, answer, trace=False):
    ia, ib = grid(mother), grid(daughter)
    not_thumb = thumb < 0.55
    all_a = slice(None)
    top = envelope(mother, ia, 1, all_a)
    bottom = envelope(mother, ia, -1, all_a)
    palm = envelope(daughter, ib, 1, not_thumb)
    pad = envelope(daughter, ib, -1, ~not_thumb)
    # Positive values are overlap. Pull only the underside of the pad
    # into the small preload. The thumbnail and back retain their contours.
    upper = top - pad
    lower = palm - bottom
    if trace:
        print("Measured upper and lower overlap", give, answer, flush=True)
        for i, gap in enumerate([upper, lower]):
            print(i, np.percentile(gap[gap > -200], [50, 90, 98, 100]).round(2), flush=True)
    upper = smooth(np.maximum(upper + 0.39, 0), 9)
    lower = smooth(np.maximum(lower + 0.5, 0), 15)
    za, zb = mother[:, 2].copy(), daughter[:, 2].copy()
    slope = soft(0, 9, za - bottom[ia])
    da = upper[ia] * soft(10, 0, top[ia] - za)
    db = lower[ia] * soft(14, 0, za - bottom[ia])
    mother[:, 2] += db * 0.20 * (1 - slope * 0.75) - da * 0.48 * slope
    cap = soft(0.53, 0.98, thumb)
    contact = upper[ib] * soft(14, 0, zb - pad[ib]) * cap
    under = lower[ib] * soft(25, 0, palm[ib] - zb) * (1 - cap)
    daughter[:, 2] += contact * 0.52 - under * 0.80
    # A soft ridge forms around the thumb pad as it sinks.
    strength = 0.4 + 0.6 * answer
    mother[:, 2] += (
        slope * strength * 0.42 * bell(np.maximum(0, da) - 0.86, 0.69) * soft(0, 0.4, da)
    )
    daughter[:, 0] -= strength * 0.36 * contact * soft(0, 4, zb - pad[ib])
    return np.clip(da / 3, 0, 1), np.clip(contact / 3, 0, 1)
