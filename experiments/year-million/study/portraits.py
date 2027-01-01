"""Three portraits, built in millimetres in the moving frame of the neck.

The coiffures are combed from the hairline towards an individual whorl.
Subordinate strands follow the same surface as the broader locks, with
a few allowed to break away at the nape, temple and rim of each knot.
"""

from collections import defaultdict
from math import cos, exp, pi, sin, sqrt, tau
from random import Random

import bpy
from mathutils import Quaternion, Vector


def _finish(name, rgb, roughness=0.55):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1)
    mat.use_nodes = True
    surface = mat.node_tree.nodes.get("Principled BSDF")
    surface.inputs["Base Color"].default_value = mat.diffuse_color
    surface.inputs["Roughness"].default_value = roughness
    return mat


class _Sculpture:
    """Batch disconnected surfaces by finish, retaining smooth normals."""

    def __init__(self):
        self.parts = defaultdict(lambda: ([], []))

    def strip(self, mat, rings, closed=True):
        vertices, faces = self.parts[mat]
        for i, ring in enumerate(rings):
            start = len(vertices)
            vertices.extend(tuple(v * 0.001 for v in p) for p in ring)
            if not i:
                continue
            n = len(ring)
            for j in range(n if closed else n - 1):
                a, b = start + j, start + (j + 1) % n
                faces.append((a - n, a, b, b - n))

    def bead(self, mat, centre, radii, n=14, m=9):
        def ring(a):
            return [
                (
                    centre[0] + radii[0] * cos(a) * sin(tau * j / n),
                    centre[1] + radii[1] * cos(a) * cos(tau * j / n),
                    centre[2] + radii[2] * sin(a),
                )
                for j in range(n)
            ]

        self.strip(mat, (ring((i / m - 0.5) * pi) for i in range(m + 1)))

    def strand(self, mat, path, radius, n=5, taper=0.7):
        points = list(map(Vector, path))
        u = Vector((0, 0, 1))
        rings = []
        for i, p in enumerate(points):
            tangent = (points[min(i + 1, len(points) - 1)] - points[max(0, i - 1)]).normalized()
            u -= tangent * u.dot(tangent)
            if u.length < 0.001:
                u = tangent.orthogonal()
            u.normalize()
            v = u.cross(tangent)
            r = radius * (1 - taper * abs(2 * i / (len(points) - 1) - 1) ** 3)
            rings.append([p + u * (r * cos(tau * j / n)) + v * (r * sin(tau * j / n)) for j in range(n)])
        self.strip(mat, rings)

    def link(self, parent):
        for mat, (vertices, faces) in self.parts.items():
            name = parent.name + " • " + mat.name
            mesh = bpy.data.meshes.new(name)
            mesh.from_pydata(vertices, [], faces)
            mesh.materials.append(mat)
            mesh.polygons.foreach_set("use_smooth", [True] * len(faces))
            mesh.update()
            obj = bpy.data.objects.new(name, mesh)
            collection = parent.users_collection[0] if parent.users_collection else bpy.context.collection
            collection.objects.link(obj)
            obj.parent = parent


def _face(model, generation, skin, gold, ink):
    # (height, half width, front, back). The jaw curls under the chin.
    def loft(profile, n, details=False):
        rings = []
        for z, w, front, back in profile:
            ring = []
            for j in range(n):
                a = tau * j / n
                x = w * sin(a)
                y = (front + back + (front - back) * cos(a)) * 0.5
                if details and cos(a) > 0:
                    # Orbital sockets, malar pads and bridge of the nose.
                    cheek = exp(-(((abs(x) - 38) / 22) ** 2))
                    y += (5 * exp(-(((z - 148) / 14) ** 2)) - 4 * exp(-(((z - 170) / 10) ** 2))) * cheek
                    y += (
                        17 * exp(-(((z - 145) / 8) ** 2))
                        + 10 * exp(-(((z - 157) / 17) ** 2))
                        + 3 * exp(-(((z - 183) / 10) ** 2))
                    ) * exp(-((x / 10) ** 2))
                    y += 4 * exp(-(((z - 141) / 5) ** 2) - ((abs(x) - 10) / 5) ** 2)
                ring.append((x, y, z))
            rings.append(ring)
        model.strip(skin, rings)

    loft(
        [
            (-36, 54, 53, -53),
            (10, 48, 47, -49),
            (40, 43, 43, -45),
            (68, 41, 44, -44),
            (91, 43, 47, -48),
            (121, 48, 52, -54),
            (150, 53, 53, -62),
        ],
        32,
    )
    loft(
        [
            (63, 2, 59, 54),
            (65, 17, 73, 37),
            (70, 26, 79, 12),
            (78, 39, 81, -25),
            (88, 51, 80, -53),
            (98, 59, 81, -65),
            (106, 63, 84, -71),
            (113, 66, 84, -75),
            (122, 69, 84, -80),
            (132, 73, 85, -85),
            (137, 75, 86, -88),
            (141, 76, 86, -90),
            (144, 76, 87, -92),
            (147, 77, 87, -93),
            (151, 77, 87, -95),
            (156, 77, 87, -96),
            (161, 77, 87, -96),
            (166, 77, 87, -96),
            (171, 77, 87, -96),
            (176, 77, 88, -96),
            (182, 77, 90, -96),
            (190, 77, 91, -96),
            (199, 77, 91, -94),
            (208, 76, 90, -91),
            (220, 74, 86, -87),
            (232, 70, 80, -81),
            (249, 60, 69, -70),
            (262, 47, 54, -57),
            (275, 27, 34, -34),
            (280, 1, 1, -1),
        ],
        72,
        True,
    )

    lip = _finish("Rosewood", (0.235, 0.065, 0.044))
    model.bead(lip, (0, 83, 109), (16, 3.2, 3.5))
    for side in (-1, 1):
        model.bead(lip, (side * 6, 83, 114), (10, 3.5, 3))
        times = [i / 16 for i in range(17)]
        model.strand(
            ink,
            [(side * (14 + 34 * t), 88 - 20 * t - 8 * t * t, 166 - 2 * sin(pi * t) + 3 * t) for t in times],
            1.45,
        )
        model.strand(
            ink,
            [
                (side * (13 + 39 * t), 91 - 11 * t - 13 * t * t, 182 + 5 * sin(pi * t) - 2 * t)
                for t in times
            ],
            2.2,
        )

        # Ear bowl and folded helix, turned slightly outwards at the top.
        def ear(a, r, bump):
            return (
                side * (78 + 6 * r + bump + 3 * cos(a)),
                -1 + r * (15 * sin(a) - 4 * cos(a)),
                157 + r * (27 * cos(a) - 1.8 * sin(2 * a)),
            )

        model.bead(skin, (side * 76, -1, 157), (10, 15, 27))
        model.strand(skin, [ear(tau * i / 28, 0.87, 3) for i in range(29)], 4.4, 8, 0)
        model.strand(skin, [ear(-2.7 + i * 0.23, 0.54, 6) for i in range(18)], 2.7, 6)
        model.bead(skin, (side * 83, 4, 136), (6, 8, 8))
        model.bead(gold, (side * 89, 4, 135), (3.4, 3.8, 3.8))
        if generation != -1:
            r = 7 if generation == 0 else 10
            hoop = [
                (side * (87 + 3 * cos(t)), 4 + r * sin(t), 135 - r + r * cos(t))
                for t in (tau * i / 24 for i in range(25))
            ]
            model.strand(gold, hoop, 1.55, 7, 0)


def _comb(model, generation, pigments, rng):
    old, bob = generation == -1, generation == 1
    focus = Vector(
        (-0.12, -0.98, -0.15) if old else (0.25, -0.13, 1) if bob else (0.09, -0.69, 0.82)
    ).normalized()

    def start(a):
        c = cos(a)
        # Lower at the nape. Rise above the ear in a scallop.
        edge = 0.18 + 0.56 * c - 0.22 * c * c + 0.06 * sin(3 * a + 0.6)
        if bob:
            edge -= 0.3 * (1 - c) + 0.1 * sin(7 * a)
        else:
            edge += 0.08 * exp(-((c / 0.23) ** 2))
        return Vector((sin(a) * cos(edge), c * cos(edge), sin(edge)))

    def comb(a, t, h=0):
        d = start(a)
        q = d.slerp(focus, t)
        q.rotate(
            Quaternion(
                focus,
                (0.18 if old else 0.25) * sin(pi * t)
                + (0.025 if old else 0.06) * sin(3 * pi * t + 2 * a) * sin(pi * t),
            )
        )
        # Lift the bob off the nape and soften the temple line.
        lower = max(-q.z, 0)
        swell = lower**2 * (82 if bob else 4)
        b = 0.9 * sin(21 * a + 0.75 * sin(t * 9)) * sin(t * pi)
        return Vector(
            ((87 + h + b + swell) * q.x, -6 + (107 + h + b + swell) * q.y, 177 + (115 + h + b) * q.z)
        )

    # A continuous dark underlayer prevents gaps between successive locks.
    model.strip(pigments[0], ([comb(tau * i / 96, j / 19) for i in range(96)] for j in range(20)))
    locks = 27 if old else 23
    for i in range(locks):
        ang = tau * i / locks
        width = pi / locks
        height = rng.uniform(3, 6) if old else rng.uniform(5, 10)
        phase = rng.uniform(0, tau)

        def lock(t, x, lift=0):
            taper = min(1, 0.35 + 5 * t)
            h = height * taper * cos(x * pi / 2) + 0.65 * sin(phase + t * 9)
            return comb(ang + x * width, t, h + lift)

        times = [j / 24 for j in range(25)]
        model.strip(
            rng.choice(pigments[1:4]), ([lock(t, j / 4 - 1) for j in range(9)] for t in times), False
        )
        for x in (-0.66, -0.28, 0.17, 0.52):
            offset = x + rng.uniform(-0.075, 0.075)
            model.strand(
                rng.choice(pigments), [lock(t, offset, 0.24) for t in times], rng.uniform(0.38, 0.8), 4
            )
        # Tapered loose ends curl away from the hairline.
        length = rng.uniform(8, 28 if not bob else 40)
        for k in range(2):
            x = rng.uniform(-0.9, 0.9)
            path = []
            for j in range(18):
                t = j / 17
                s = max(0, 0.5 - 0.72 * t)
                p = lock(s, x, (3 + 2 * k) * sin(t * pi) ** 2)
                fall = max(0, (t - 0.6) * 2.5) ** 1.5
                p += Vector((10 * sin(phase + 4 * t), -8 - 4 * k, -length)) * fall
                path.append(p)
            model.strand(rng.choice(pigments[1:]), path, 0.43 if k else 1.05, 4, 0.96)

    # Small side locks tracing the cheek beside each ear.
    for side in (-1, 1):
        for i in range(4):
            path = []
            for j in range(22):
                t = j / 21
                p = comb(side * (1.21 + 0.04 * i), 0.23 * (1 - t) ** 3, 1.4)
                p += Vector((side * (2 + 4 * sin(5 * t)), 7 * sin(8 * t), -t * t * (66 + i * 4)))
                path.append(p)
            model.strand(pigments[i + 1], path, 2.3 / (i + 1), 5, 0.98)


def _knot(model, old, pigments, gold, rng):
    centre = Vector((-8, -97, 150) if old else (9, -83, 254))
    scale = (51, 38, 38) if old else (55, 48, 48)
    tilt = Quaternion(Vector((0, 1, 0)), -0.22 if old else 0.26)

    def whorl(a, t, lift):
        phi = (0.5 - t) * pi
        theta = -a + t * 2.3 + 0.12 * sin(7 * t + a)
        q = Vector((cos(phi) * sin(theta), -sin(phi), cos(phi) * cos(theta)))
        return centre + tilt @ Vector(tuple((s + lift) * v for s, v in zip(scale, q)))

    model.bead(pigments[0], centre, (scale[0] - 3, scale[1] - 2, scale[2] - 3), 36, 20)
    count = 14
    for i in range(count):
        angle = tau * i / count
        rise = rng.uniform(3, 7 if old else 11)
        times = [j / 32 for j in range(33)]

        def ridge(t, x, lift=0):
            return whorl(angle + x * pi / count, t, rise * sin(pi * t) ** 0.5 * cos(pi * x * 0.5) + lift)

        model.strip(
            rng.choice(pigments[1:4]), ([ridge(t, j / 4 - 1) for j in range(9)] for t in times), False
        )
        for x in (-0.67, -0.26, 0.19, 0.54):
            model.strand(
                rng.choice(pigments), [ridge(t, x, 0.36) for t in times], rng.uniform(0.42, 0.82), 4
            )
        if not old:
            for k in range(2):
                step = rng.uniform(0.29, 0.64)
                drift = rng.uniform(9, 23)
                path = [
                    whorl(angle + k * 0.19 + 0.4 * t, 0.15 + t * step, 3 + drift * sin(t * pi))
                    for t in times
                ]
                model.strand(rng.choice(pigments[2:]), path, 0.48, 4, 0.95)
    if old:
        model.strand(gold, [(-59, -105, 129), (-10, -122, 150), (42, -106, 175)], 1.8, 8, 0.38)
        model.bead(gold, (42, -106, 175), (4, 4, 4))


def build(parent, generation, skin, gold):
    """Attach a complete portrait to an animated neck pivot."""
    rng = Random(461 + generation)
    model = _Sculpture()
    colors = {
        -1: ((0.335, 0.315, 0.29), "Pewter"),
        0: ((0.060, 0.021, 0.012), "Chestnut"),
        1: ((0.143, 0.045, 0.021), "Copper"),
    }
    pigment, name = colors[generation]
    hair = [
        _finish(f"{name} {i}", tuple(v * k for v in pigment), 0.48)
        for i, k in enumerate((0.47, 0.74, 0.92, 1.12, 1.46))
    ]
    _face(model, generation, skin, gold, hair[0])
    _comb(model, generation, hair, rng)
    if generation != 1:
        _knot(model, generation == -1, hair, gold, rng)
    model.link(parent)
