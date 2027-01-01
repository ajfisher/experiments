"""Seconds, metres and radians. One-based frame numbers only at the Blender boundary."""

from math import sin, exp

FPS = 24
COUNT = 20 * FPS


def ease(t):
    v = min(1.0, max(0.0, t))
    return v * v * (3 - 2 * v)


def onset(i):
    if i <= 0:
        return 0.93
    if i == 1:
        return 9.27
    # Accelerate into the distance after the second exchange.
    return 12.65 + 4.7 * (1 - exp(-(i - 2) * 0.275)) + 0.045 * (i - 2)


def phrase(time, i, delay=0):
    t = time - onset(i) - delay
    if i > 1:
        t *= 1.6 + 0.27 * (i - 2)

    def press(start, attack, hold, decay):
        return ease((t - start) / attack) - ease((t - start - attack - hold) / decay)

    return press(0, 0.51, 0.54, 0.65) + 0.87 * press(1.87, 0.27, 0.18, 0.52)


def pose(t, i):
    p = phrase(t, i)
    q = phrase(t, i, 0.23)
    rest = [0.85, 0.855, 0.865, 0.88][(i + 1) % 4]
    breath = sin(1.63 * t + 0.65 * i)
    rise = 0.021 * p + 0.024 * q if i < 2 else 0.055 * p + 0.05 * q
    return (
        (
            i + 0.003 * breath + 0.012 * (p - q),
            0.015 * sin(t * 1.19 - i) + 0.015 * q,
            rest + 0.005 * breath + rise,
        ),
        (
            0.025 * sin(2 * t + i) + 0.085 * p,
            0.038 * sin(t * 1.2 + i) + 0.092 * p - 0.136 * q,
            0.057 * sin(t * 0.9) + 0.065 * q,
        ),
    )


def sample(keys, t):
    """Shape-preserving cubic interpolation. No overshoot at a rack focus or a stop."""

    def component(k):
        slopes = [(b[k] - a[k]) / (b[0] - a[0]) for a, b in zip(keys, keys[1:])]

        def rate(i):
            if i == 0:
                return slopes[0]
            if i == len(slopes):
                return slopes[-1]
            a, b = slopes[i - 1 : i + 1]
            return 2 * a * b / (a + b) if a * b > 0 else 0

        return (
            (1 - ease(u)) * keys[j][k]
            + ease(u) * keys[j + 1][k]
            + span * u * (1 - u) * ((1 - u) * rate(j) - u * rate(j + 1))
        )

    j = next((j for j in range(len(keys) - 1) if keys[j + 1][0] >= t), len(keys) - 2)
    span = keys[j + 1][0] - keys[j][0]
    u = min(1, max(0, (t - keys[j][0]) / span))
    return tuple(component(k) for k in range(1, len(keys[0])))


# Time, aim point, range, azimuth, elevation, lens, f-stop.
MARKS = [
    (0, -0.009, -0.020, 0.890, 0.434, -14, 14, 76, 10),
    (1.8, 0.003, -0.010, 0.883, 0.815, -6, 10, 70, 10),
    (3.2, 0.008, -0.009, 0.870, 0.858, 2, 6, 69, 9),
    (4.3, 0.026, 0.001, 0.860, 0.914, 6, 4, 68, 7),
    (5.35, 0.17, 0.00, 1.127, 1.216, 7, 3, 59, 4),
    (6.35, 0.443, -0.04, 1.571, 1.58, 0, 3, 53, 3),
    (7.05, 0.565, -0.04, 1.565, 1.55, -10, 3, 53, 3),
    (8.15, 0.822, 0.00, 1.124, 1.206, -10, 4, 55, 4),
    (9.15, 0.990, 0.00, 0.865, 0.903, -6, 7, 64, 7),
    (10.1, 1.00, -0.015, 0.887, 0.838, 0, 9, 69, 9),
    (11.5, 1.005, -0.012, 0.878, 0.856, 10, 7, 70, 9),
    (12.5, 1.021, 0.00, 0.864, 0.945, 15, 4, 58, 6),
    (13.65, 1.336, 0.01, 1.136, 2.74, 20, 1, 45, 5),
    (15, 1.97, 0.04, 1.178, 4.70, 25, 4, 38, 5.6),
    (17.2, 3.15, 0.10, 1.121, 8.80, 36, 5.1, 34, 7),
    (20, 5.45, 0.50, 1.12, 13.50, 47, 5.8, 32, 8),
]
