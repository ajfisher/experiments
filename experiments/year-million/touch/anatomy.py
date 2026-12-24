"""Pose two differently shaped hands from one closed, life-size Artec Spider scan.

All sculpt and fitting measurements are in millimetres. Finger coordinates run
distally along u. The thumb has its own transported cross sections.
"""

import numpy as np
from source import WORK


def unit(v):
    return v / np.maximum(1e-7, np.linalg.norm(v, axis=-1, keepdims=True))


def soft(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def bell(x, width):
    return np.exp(-((x / width) ** 2))


def read_scan():
    with (WORK / "Hand.ply/Hand.ply").open("rb") as f:
        head = []
        while line := f.readline():
            if line.strip() == b"end_header":
                break
            head.append(line.strip())
        assert b"element vertex 400002" in head and b"element face 800000" in head
        points = np.fromfile(f, dtype="<f4", count=400002 * 3).reshape(-1, 3)
        triangles = np.fromfile(f, dtype=[("count", "u1"), ("indices", "<i4", 3)])
    assert len(triangles) == 800000 and np.all(triangles["count"] == 3)
    # Resolve the sign ambiguity of the principal axes on different BLAS builds.
    axes = np.linalg.eigh(np.cov(points.T))[1][:, ::-1]
    axes[:, 0] *= -np.sign(axes[1, 0])
    axes[:, 1] *= -np.sign(axes[0, 1])
    axes[:, 2] = np.cross(axes[:, 0], axes[:, 1])
    return ((points - points.mean(0)) @ axes).astype("f"), triangles["indices"].copy()


def crease_field(ax, side, origin, size, seed):
    """An irregular fan of folds at a finger joint, with raised rims."""
    wave = 0.16 * np.sin(side * 0.79 + seed) + 0.10 * np.sin(side * 2.6 - ax)
    a = (ax - origin + wave + 0.036 * side**2) / size
    fold = np.zeros_like(a)
    for i, offset in enumerate((-4.3, -2.5, -0.55, 0.53, 2.45, 3.86)):
        width = 0.295 + 0.135 * np.sin(seed + 8 * i)
        d = a - offset - 0.14 * np.sin(0.85 * side + i * 0.43) - (0.04 * i - 0.11) * side
        fade = bell(side - 2.8 * np.sin(seed + i * 1.43), 4.4)
        fold += (bell(d, width) - 0.28 * bell(d - 0.58, 0.48)) * fade
    return fold


def aging(x, y, z):
    """Project fine dorsal veins and sun spots onto the rest mesh."""
    rng = np.random.default_rng(1979)
    spots = np.zeros_like(x)
    vein = np.zeros_like(x)
    for i in range(185):
        cx, cy = rng.uniform(-28, 78), rng.uniform(-41, 41)
        dx, dy = x - cx, y - cy
        sz = rng.uniform(0.29, 1.57)
        near = (abs(dx) < 5) & (abs(dy) < 5)
        d, e = dx[near], dy[near]
        r = np.hypot(d * rng.uniform(0.75, 1.42), e + 0.29 * d) / sz
        spots[near] += soft(1.2, 0.37, r + 0.095 * np.sin(6 * d + np.cos(e * 4))) * rng.uniform(
            0.09, 0.39
        )
    for x0, x1, ys, w in [
        (-46, 12, [-2, 2, 7, 7, 15, 17, 20], 1.48),
        (-38, 4, [3, 9, 13, 17, 21, 20, 23], 0.84),
        (-41, 21, [-14, -12, -7, -10, -5, 1, 0], 1.11),
        (-30, 0, [20, 25, 20, 15, 14, 17, 21], 1.15),
        (-29, 36, [24, 20, 19, 15, 14, 11, 7], 0.58),
        (-40, 21, [-20, -22, -22, -17, -21, -17], 0.82),
    ]:
        path = np.interp(x, np.linspace(x0, x1, len(ys)), ys)
        path += 0.41 * np.sin(x * 0.62 + ys[0]) + 0.15 * np.sin(x * 1.8)
        vein += bell(y - path, w + 0.2) * soft(x0, x0 + 7, x) * soft(x1, x1 - 8, x) * w
    dorsal = soft(-1, 6, z)
    return np.clip(spots, 0, 0.48) * dorsal, np.minimum(vein, 1.4) * dorsal


def digit_fields(p):
    x, y, z = p.T
    u = -x
    # Boundaries run through the interdigital webs. Apply motion on both
    # sides of a web gradually so it stays connected as the fingers adduct.
    lateral = -y - 9
    split = np.clip((u - 22) / 65, 0, 1)
    f = np.stack(
        [soft(a - 2, a + 2, lateral) for a in (-22 - 10 * split, -2 - 4 * split, 23 + 4 * split)],
        axis=1,
    )
    weights = np.column_stack((np.ones_like(x), f)) - np.column_stack((f, np.zeros_like(x)))
    # Measured centre lines in the splayed scan.
    nodes = [0, 18, 26, 35, 45, 55, 65, 75, 85, 93, 99]
    centres = [
        [-28, -31, -34, -37.5, -40.8, -43.4, -45.3, -46.2, -46, -46, -46],
        [-8, -11, -11.8, -12.7, -15.2, -16.8, -18.2, -19.4, -20.2, -20.2, -20.2],
        [10, 11.4, 11.8, 12.7, 13.5, 13, 12.8, 11.5, 10.4, 9, 9],
        [30, 34, 36, 38, 39.6, 40.5, 41, 41, 41, 41, 41],
    ]
    mid = sum(weights[:, i] * np.interp(u, nodes, c) for i, c in enumerate(centres))
    side = lateral - mid
    thumb = soft(19, 42, y) * soft(0, 15, x)
    return u, lateral, weights.astype("f"), mid.astype("f"), side.astype("f"), thumb


def nail_mask(length, side, top, end, wide, long):
    # Oval cuticle, straighter clipped free edge and a narrow lunula.
    s = (side + 0.11 * np.sin(length * 1.53)) / wide
    t = (length - (end - long * 0.55)) / (long * 0.5)
    r = np.abs(s) ** 2.75 + np.abs(t) ** 3.3
    m = soft(1.32, 0.76, r) * soft(0.6, 4.6, top)
    ivory = soft(0.55, 0.72, t - 0.115 * s * s) + 0.37 * soft(-0.59, -0.9, t - 0.18 * s * s)
    return m, ivory * m, bell(r - 1.15, 0.28) * soft(0.6, 4.6, top)


def dermis(p, fields, older):
    x, y, z = p.T
    u, lateral, weights, mid, side, thumb = fields
    pip = weights @ np.array([37, 44, 42, 28], "f")
    dip = weights @ np.array([64, 71, 67, 49], "f")
    tip = weights @ np.array([86.5, 98, 91.8, 68], "f")
    top = soft(0.3, 6.2, z + weights[:, 3] * 4)
    knuckle = (bell(u - pip, 7) + 0.61 * bell(u - dip, 5) + 0.56 * bell(u, 10)) * top
    fold = (
        crease_field(u, side, pip, 1.14 + 0.20 * weights[:, 2], 3.7 + weights[:, 1] * 2.3)
        + crease_field(u, side, dip, 0.87, 1.1)
        + 0.38 * crease_field(u, side, 0, 1.52, 2.2)
    ) * top
    nail, edge, bed = nail_mask(u, side, z - 1.1, tip - 1, 5.36 - weights[:, 3] * 1.2, 13)
    along = np.interp(
        y,
        [15, 25, 35, 41, 47, 53, 59, 65, 71, 77, 83, 89],
        [42, 41, 37, 36, 33, 29, 25, 22, 20, 18, 16.7, 16.8],
    )
    cross = (x - along).astype("f")
    centre = np.interp(y, [15, 35, 55, 70, 80, 90], [-1, -3, -3.5, -5, -2, 0])
    height = (z - centre).astype("f")
    # The nail on the thumb rotates with the distal phalanx.
    na, ed, be = nail_mask(y, cross, height, 89.8, 6.66, 15.4)
    nail += thumb * na
    edge += thumb * ed
    bed += thumb * be
    fold += thumb * crease_field(y, cross, 65.2, 1.04, 4.8) * soft(0, 5, height)
    knuckle += thumb * bell(y - 64, 6)
    spots, vein = aging(u, lateral, z) if older else (0.0, 0.0)
    base = np.array([0.375, 0.173, 0.113] if older else [0.47, 0.235, 0.161], "f")
    red = 0.70 * knuckle + 0.21 * bell(u - (tip - 8), 8) + 0.27 * bell(y - 72, 13) * thumb
    variation = 0.48 * np.sin(3.21 * x + 0.66 * np.cos(z * 6.0)) * np.cos(
        2.61 * y + 0.78 * np.cos(x)
    ) + np.sin(u * 0.23 + np.sin(lateral * 0.28)) * np.cos(lateral * 0.35 + z * 0.75)
    rgb = base + red[:, None] * [0.029, -0.041, -0.024] + variation[:, None] * [0.013, 0.007, 0.004]
    if older:
        rgb -= spots[:, None] * [0.48, 0.247, 0.13] + vein[:, None] * [0.088, 0.006, -0.004]
    rgb *= 1 - (0.123 * fold + 0.094 * bed)[:, None]
    rgb += (soft(1, -8, z) * 0.03)[:, None]
    rgb = (
        rgb * (1 - nail[:, None])
        + nail[:, None] * [0.537, 0.245, 0.183]
        + edge[:, None] * [0.191, 0.227, 0.177]
    )
    relief = -(0.138 if older else 0.092) * fold + vein * 0.49 + 0.18 * nail - 0.098 * bed
    if older:
        relief += 0.72 * bell(side, 2.08) * soft(26, -4, u) * top
    # Nail striations are very shallow and follow the long axis of each plate.
    grain = np.sin(11.1 * (side * (1 - thumb) + cross * thumb) + u * 0.11)
    relief += grain * 0.022 * nail
    rgb += (grain * 0.014 * nail)[:, None]
    return rgb.astype("f"), relief.astype("f"), nail, cross, height


def thumb_arc(y, dx, dz, reply):
    """Carry the thumb up, round the little finger and over the knuckles."""
    nodes = np.array([13, 23, 34, 44, 55, 65, 76, 86, 94], "f")
    path = np.array(
        [
            [88, 22, -21],
            [88, 32, -18],
            [85, 41, -9],
            [79, 46, 0.8],
            [72, 44, 8.7],
            [64, 37, 13.9],
            [55, 27, 15.3],
            [48, 18, 14.9],
            [43, 11, 14.1],
        ],
        "f",
    )
    path[4:] += reply * np.array(
        [
            [-0.6, -0.1, -0.2],
            [-1, -0.7, -0.9],
            [-1.4, -2.2, -2.2],
            [-2.6, -4.9, -3.8],
            [-2.3, -5.2, -4.2],
        ]
    )
    t = np.clip(y, nodes[0], nodes[-1] - 0.001)
    idx = np.searchsorted(nodes, t, side="right") - 1
    dt = (nodes[idx + 1] - nodes[idx])[:, None]
    h = (t - nodes[idx])[:, None] / dt
    slopes = np.gradient(path, nodes, axis=0)
    a, b = path[idx], path[idx + 1]
    m, n = slopes[idx] * dt, slopes[idx + 1] * dt
    curve = a + (b - a) * h * h * (3 - 2 * h) + h * (1 - h) * ((1 - h) * m - h * n)
    tangent = unit(6 * h * (1 - h) * (b - a) + (1 - h) * (1 - 3 * h) * m + h * (3 * h - 2) * n)
    up = np.column_stack(
        [
            np.interp(t, nodes, vals)
            for vals in (
                [0, 0.5, 1, 1, 0.9, 0.76, 0.48, 0.33, 0.24],
                [0, 0.4, 0.56, 0.66, 0.45, 0.1, -0.12, -0.18, -0.17],
                [-1, -1, -0.63, 0, 0.64, 0.88, 1, 1, 1],
            )
        ]
    ).astype("f")
    right = unit(np.cross(up, tangent))
    normal = unit(np.cross(tangent, right))
    return curve + 0.97 * right * dx[:, None] + normal * dz[:, None]


def bend(points, fields, detail, older, give, reply):
    x, y, z = points.T
    u, lateral, weights, mid, side, thumb = fields
    _, relief, _, dx, dz = detail
    # Adduction with the pads rounded in the resting pose.
    target = weights @ np.array([-28.5, -8.9, 10.3, 27.7], "f")
    index = weights @ np.arange(4, dtype="f")
    straight = soft(1, 44, u)
    v = lateral + (target - mid) * straight
    v += (1.4 - index) * soft(38, 92, u) * 2.32
    w = z + relief
    if older:
        pipe = weights @ np.array([39, 45, 43, 29], "f")
        close = give + 0.13 * reply
        # Flex at the knuckles, followed by the interphalangeal joints.
        hinge = (
            np.maximum(u + 1, 0) * (0.042 + 0.081 * close)
            + np.maximum(u - pipe, 0) * (0.16 + 0.115 * close)
            + np.maximum(u - pipe - 24, 0) * (0.07 + 0.10 * close)
        )
        at = (
            u
            - soft(12, 85, u) * (1.4 + close * 4.6)
            + (w - 1) * (0.072 + 0.092 * close) * soft(0, 50, u)
        )
        v = v - straight * (index - 1.5) * close * 0.64
        w = w - hinge - 0.85 * reply * soft(6, 46, u)
        # The thumb crosses underneath and out of focus on the near side.
        v = v + thumb * soft(35, 94, y) * 27
        at = at + thumb * soft(24, 91, y) * (42 + 5 * give)
        w = w - thumb * (soft(24, 84, y) * (20 + 4.6 * give))
        out = np.column_stack((at, v, w))
    else:
        grip = 0.26 * give + reply
        # The younger palm acts as a cradle. Its thumb has independent timing.
        out = np.column_stack((47 - u, -v, -27.4 - w))
        out[:, 2] += (
            soft(8, 92, u) * (6.8 + 4.1 * grip)
            - soft(0, 65, x) * 4.5
            + 0.9 * reply
            - give * soft(-9, 42, x) * 3.5
        )
        out[:, 0] += soft(36, 96, u) * (2 + 4 * grip)
        pick = thumb > 0
        arc = thumb_arc(y[pick], dx[pick], dz[pick] + relief[pick], reply)
        arc[:, 2] -= soft(24, 71, y[pick]) * (3.64 + 5.36 * give - 2.24 * reply)
        out[pick] += thumb[pick, None] * (arc - out[pick])
    return out.astype("f")
