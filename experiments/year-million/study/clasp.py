"""One connected control cage per hand. All measurements here are in mm.

A cross section runs from the little finger side of the hand to the thumb,
over the thumb web, and back along the palm. Four edge loops grow out of
the distal section. The thumb grows from a window in the side.
"""

import bmesh
from math import sin, cos, pi, tau
from craft import V, mesh, join, loft, key_shape


def mm(points):
    return [p * 0.001 for p in points]


def hand(giving, bend):
    # x, depth, height, width radius, thickness radius
    stations = [
        (-144, 1, 145, 34, 32),
        (-100, 0, 96, 29, 23),
        (-77, -3, 69, 27, 19),
        (-68, -4, 59, 29, 19),
        (-57, -6, 48, 33, 20),
        (-48, -7, 37, 38, 20),
        (-40, -8, 23, 40, 18),
        (-33, -9, 12, 40, 16),
        (-28, -9, 5, 40, 14),
        (-24, -9, 0, 39, 12),
    ]
    sign = 1 if giving else -1
    along = V((0.69 * sign, 0, -0.724))
    wide = V((0.724 * sign, 0, 0.69))
    deep = V((0, 1, 0))
    points, faces = [], []

    def add(row):
        k = len(points)
        points.extend(row)
        return list(range(k, len(points)))

    def section(c, a, b):
        # Four 4-edge spans on each broad face and 4 edges per narrow end.
        ring = []
        for j in range(40):
            t = (j if j < 20 else 36 - j) / 16
            if 16 < j < 20 or 36 < j:
                w = 1 if j < 20 else -1
                ang = (j % 20 - 18) * pi / 4
                u, v = w * (0.90 + 0.10 * cos(ang)), w * 0.65 * sin(ang)
            else:
                u = (t * 2 - 1) * 0.90
                v = (-1 if j <= 16 else 1) * (1 - 0.35 * abs(2 * t - 1) ** 3)
                if j <= 16:
                    v += 0.042 * cos(8 * pi * t)
            ring.append(c + wide * (a * u) + deep * (b * v))
        return ring

    rows = []
    for i, (x, y, z, w, d) in enumerate(stations):
        # The receiving wrist rolls away to admit the other fingers.
        y = y if giving else [0, 2, 4, 6, 7, 8, 9, 10, 11, 12][i]
        r = add(section(V((x * sign, y, z)), w, d))
        if i:
            for j, q in enumerate(join(rows[-1], r)):
                if not (3 <= i <= 6 and 17 <= j <= 20):
                    faces.append(q)
        rows.append(r)
    faces.append(rows[0][::-1])
    thumb = rows[2][16:21] + [r[20] for r in rows[3:7]] + rows[6][19:15:-1] + [r[16] for r in rows[5:2:-1]]
    if giving:
        # Pad travels down and slightly away as the joint flexes.
        line = [
            (-24, -9, 57, 17, 16),
            (-14, -12, 58, 15, 14),
            (-4, -14, 58 - 4 * bend, 13, 13),
            (3, -15, 57 - 6 * bend, 13.4, 13),
            (8, -15, 57 - 9 * bend, 12.5, 12),
            (16, -14, 56 - 13 * bend, 11, 11),
            (23, -13, 55 - 16 * bend, 11, 10),
            (31, -12, 53 - 18 * bend, 10, 10),
            (36, -11, 52 - 19 * bend, 8, 8),
            (40, -11, 51 - 20 * bend, 5, 5),
            (41, -11, 51 - 20 * bend, 1, 1),
        ]
    else:
        line = [
            (24, 9, 58, 17, 16),
            (14, 15, 55, 14, 14),
            (5, 18, 50, 13, 12),
            (-4, 21, 47, 12, 12),
            (-14, 24, 42 - 3 * bend, 11, 11),
            (-27, 25, 34 - 6 * bend, 10, 10),
            (-34, 22, 30 - 6 * bend, 8, 8),
            (-39, 18, 28 - 6 * bend, 2, 2),
        ]
    for x, y, z, a, b in line:
        top = V((sign * (0.20 + 0.34 * bend), 0, 1)).normalized()
        r = add(
            [
                V((x, y, z)) + top * (a * cos((j - 2) * pi / 8)) + deep * (b * sin((j - 2) * pi / 8))
                for j in range(16)
            ]
        )
        faces.extend(join(thumb, r))
        thumb = r
    faces.append(thumb)

    last = rows[-1]
    dividers = [last[0:1] + last[39:35:-1]]
    for j in (4, 8, 12):
        a, b = last[j], last[36 - j]
        dividers.append(
            [a] + add([points[a].lerp(points[b], q) + along * 1.5 for q in (0.25, 0.50, 0.75)]) + [b]
        )
    dividers.append(last[16:21])
    band = None
    for f in range(4):
        a = 4 * f
        root = last[a : a + 4] + dividers[f + 1][:-1] + last[32 - a : 36 - a] + dividers[f][:0:-1]
        origin = sum((points[i] for i in root), V()) / 16
        # Broader at the joints, pinched at the distal folds.
        size = [8.1, 9.1, 9.55, 9.45][f]
        length = [0.73, 0.95, 1, 0.93][f]
        if giving:
            front = -22 - f * 3
            path = [
                (6, -14, 1.08),
                (14, front + 6, 1),
                (24, front + 2, 0.96),
                (29, front, 1.02),
                (31, front, 0.984),
                (32, front, 1.033),
                (34, front, 1.045),
                (36, front, 0.99),
                (38, front, 1.002),
                (45, front + 2, 0.90),
                (53, front + 5 - bend * 3, 0.88),
                (58, front + 9 - bend * 4, 0.91),
                (62, front + 16 - bend * 4, 0.88),
                (64, front + 24 - bend * 4, 0.83),
                (64, front + 29 - bend * 4, 0.65),
                (63, front + 33 - bend * 4, 0.34),
                (63, front + 34 - bend * 4, 0.13),
            ]
        else:
            path = [
                (5, 12, 1.05),
                (13, 17, 1),
                (25, 20, 1),
                (31, 20, 1.06),
                (35, 19, 1),
                (46, 17, 0.92),
                (52, 14, 0.95),
                (57, 8 - bend * 3, 0.88),
                (60, 0 - bend * 4, 0.82),
                (62, -5 - bend * 5, 0.7),
                (63, -9 - bend * 5, 0.35),
                (63, -10 - bend * 5, 0.12),
            ]
        centres = [origin]
        for run, y, _ in path:
            off = run * length
            c = origin + along * off + wide * ((f - 1.5) * 0.034 * off)
            c.y = y
            if giving:
                c.z -= (1 - bend) * 10 * (run / 64) ** 2
                c.x += (1 - bend) * 4 * (run / 64) ** 2
            else:
                c.z -= (3 + 4 * (1 - bend)) * (run / 64) ** 2
            centres.append(c)
        for k, (_, y, rad) in enumerate(path, 1):
            tangent = (centres[min(k + 1, len(path))] - centres[k - 1]).normalized()
            axis = wide.cross(tangent).normalized() * sign
            ring = add(
                [
                    centres[k] + size * rad * (wide * cos((j - 6) * pi / 8) + axis * sin((j - 6) * pi / 8))
                    for j in range(16)
                ]
            )
            faces.extend(join(root, ring))
            root = ring
        faces.append(root)
        if f == 1:
            band = (centres[2].lerp(centres[3], 0.35), wide, (centres[3] - centres[1]).normalized(), size)
    # Discard the nine unused interior points of the thumb opening.
    ids = sorted({idx for face in faces for idx in face})
    index = {v: i for i, v in enumerate(ids)}
    return mm([points[i] for i in ids]), [tuple(index[v] for v in face) for face in faces], band


def nail(bend):
    # A thin curved shell follows the thumb, including the pale free edge.
    top = V((0.20 + 0.34 * bend, 0, 1)).normalized()
    rows = []
    for x, z, w in [(19, 50, 2), (20, 50, 5), (23, 49, 7), (30, 47, 7), (35, 46, 6), (37, 45.5, 4)]:
        u = (x - 19) / 18
        c = V((x, -13 + 2 * u, z + 6 - bend * (x * 0.29 + 9.25)))
        row = []
        for j in range(12):
            theta = -0.68 + (j / 11 - 0.5) * w * 0.195
            r = 11.1 - 2.0 * u**3
            row.append(c + r * (cos(theta) * top + sin(theta) * V((0, 1, 0))))
        rows.append(row)
    return mm([p for row in rows for p in row])


def build(parent, skin_a, skin_b, keratin, gold, old):
    shapes = []
    for giving, skin in [(True, skin_a), (False, skin_b)]:
        p, f, band = hand(giving, 0)
        ob = mesh("Give" if giving else "Receive", p, f, skin, parent, 2)
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        assert all(e.is_manifold for e in bm.edges), "Unclosed hand surface"
        bm.to_mesh(ob.data)
        bm.free()
        poses = hand(giving, 1)[0]
        shapes.append(key_shape(ob, "Pressure", poses))
        if giving and old:
            c, w, t, r = band
            n = w.cross(t).normalized()
            rings = []
            for delta, radius in [
                (-2.9, 0.91),
                (-2.86, 1.035),
                (-2.6, 1.07),
                (0, 1.1),
                (2.6, 1.07),
                (2.86, 1.035),
                (2.9, 0.91),
            ]:
                rings.append(
                    mm(
                        [
                            c + t * delta + r * radius * (w * cos(j * tau / 36) + n * sin(j * tau / 36))
                            for j in range(36)
                        ]
                    )
                )
            loft("Worn gold", rings, gold, parent, 1, False)
    plate = mesh(
        "Thumbnail",
        nail(0),
        [(i, i + 1, i + 13, i + 12) for i in range(60) if i % 12 != 11],
        keratin,
        parent,
        2,
    )
    thick = plate.modifiers.new("Free edge", "SOLIDIFY")
    thick.thickness = 0.00045
    shapes.append(key_shape(plate, "Pressure", nail(1)))
    return shapes
