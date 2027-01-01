"""Costumes and the two-link sleeve rigs, seen from the back of the line."""

from random import Random
from math import sin, cos, tau, pi, radians, sqrt
from mathutils import Euler
from craft import V, link, empty, loft, threads, material, mesh, key_shape
from beat import FPS, pose, sample
import portraits


def oval(z, xr, yr, n=24, x=0, y=0, fold=0, phase=0):
    ring = []
    for j in range(n):
        a = j * tau / n
        r = 1 + fold * (
            0.6 * cos(a * 9 + phase) + 0.27 * sin(a * 13 + 2 * phase) + 0.13 * sin(a * 6 - phase)
        )
        ring.append((x + xr * r * cos(a), y + yr * r * sin(a), z))
    return ring


def egg(name, centre, radii, mat, parent, n=12):
    x, y, z = centre
    a, b, c = radii
    rows = []
    for i in range(9):
        h = pi * (i / 8 - 0.5) * 0.989
        rows.append(oval(z + c * sin(h), a * cos(h), b * cos(h), n, x, y))
    return loft(name, rows, mat, parent, 0)


def stitch(cuff, thread, welt):
    # A running double chevron close to the cuff edge.
    paths = []
    for h in [0.007, 0.011, 0.042, 0.044]:
        paths.append([(0.0443 * cos(a), 0.0443 * sin(a), h) for a in (i * tau / 144 for i in range(145))])
    threads("Cuff • piping", paths, 0.00072, welt, cuff)
    paths = []
    for i in range(36):
        for d in [-1, 1]:
            a = (i + 0.5) * tau / 36
            paths.append(
                [
                    (
                        0.0448 * cos(a + d * q * 0.076),
                        0.0448 * sin(a + d * q * 0.076),
                        0.016 + q * 0.017,
                        0.65 + 0.42 * sin(q * pi),
                    )
                    for q in [0, 0.25, 0.5, 0.75, 1]
                ]
            )
    threads("Cuff • ears of wheat", paths, 0.00072, thread, cuff)


def braid(anchor, rows, yarn):
    # Stitch down the two sides of the curved arm without changing its profile.
    paths = []
    for j in [9, 10, 29, 30]:
        strip = []
        for row in rows[2:-2]:
            x, y, z = row[j]
            strip.append((x * 1.003, y * 1.003, z))
        paths.append(strip)
    threads("Passementerie", paths, 0.0013, yarn, anchor)


def sleeve(fabric, edge, lining, hero, upper):
    # The local Z axis lies along the sleeve. The forearm begins at the cuff.
    anchor = empty("Upper arm" if upper else "Forearm")
    if upper:
        pattern = [
            (-0.052, 0.023),
            (-0.035, 0.060),
            (-0.008, 0.064),
            (0.022, 0.068),
            (0.043, 0.074),
            (0.089, 0.073),
            (0.19, 0.075),
            (0.254, 0.084),
            (0.287, 0.078),
            (0.321, 0.060),
            (0.36, 0.01),
        ]
    else:
        pattern = [
            (0.019, 0.034),
            (0.046, 0.043),
            (0.050, 0.061),
            (0.057, 0.067),
            (0.071, 0.070),
            (0.077, 0.063),
            (0.090, 0.069),
            (0.117, 0.071),
            (0.131, 0.067),
            (0.182, 0.070),
            (0.203, 0.073),
            (0.215, 0.068),
            (0.233, 0.078),
            (0.247, 0.073),
            (0.254, 0.069),
            (0.262, 0.067),
            (0.278, 0.061),
            (0.304, 0.038),
            (0.32, 0.01),
        ]
    if not hero:
        pattern = pattern[::2] + ([pattern[-1]] if len(pattern) % 2 == 0 else [])
    rows = []
    for z, r in pattern:
        points = oval(z, r, r * 0.96, 40 if hero else 12, fold=0.092 if hero else 0.04, phase=z * 10)
        if hero:
            points = [
                (x, y, z + 0.006 * sin(2 * tau * j / 40 + z * 28) + 0.003 * sin(tau * j * 5 / 40 - z * 21))
                for j, (x, y, z) in enumerate(points)
            ]
        rows.append(points)
    loft("Gathered wool", rows, fabric, anchor, int(hero))
    if hero and fabric.name.endswith("A23620"):
        braid(anchor, rows, lining)
    if not upper:
        rows = []
        for z, r in [
            (-0.006, 0.029),
            (-0.006, 0.042),
            (-0.003, 0.044),
            (0.008, 0.044),
            (0.046, 0.044),
            (0.052, 0.046),
            (0.058, 0.043),
        ]:
            rows.append(oval(z, r, r, 48 if hero else 12))
        loft("Ribbed cuff", rows, edge, anchor, int(hero))
        if hero:
            stitch(anchor, lining, fabric)
            ribs = []
            for i in range(108):
                a = tau * i / 108
                ribs.append(
                    [
                        (0.044 * cos(a), 0.044 * sin(a), 0.0),
                        (0.044 * cos(a + 0.014), 0.044 * sin(a + 0.014), 0.048),
                    ]
                )
            threads("Ribs", ribs, 0.00049, edge, anchor)
    return anchor


def dress(body, fabric, edge, lining, i, broad, coat, hero):
    depth = 1.05 if broad else 1
    # The unscaled shoulder pivot sits at 1.43 m.
    n = 56 if hero else 16
    drape = [
        (0.22 + 0.08 * sin(i) if coat else 0.62, 0.222, 0.177, 0.13),
        (0.26 + 0.08 * sin(i) if coat else 0.64, 0.225, 0.176, 0.13),
        (0.69, 0.201, 0.154, 0.10),
        (0.86, 0.181, 0.137, 0.09),
        (0.975, 0.163, 0.118, 0.06),
        (1.036, 0.152, 0.114, 0.05),
        (1.14, 0.164, 0.112, 0.06),
        (1.245, 0.181, 0.121, 0.055),
        (1.326, 0.196, 0.112, 0.05),
        (1.37, 0.213, 0.104, 0.038),
        (1.403, 0.201, 0.094, 0.03),
        (1.43, 0.13, 0.081, 0.025),
        (1.457, 0.058, 0.052, 0.018),
    ]
    rows = []
    for z, w, d, f in drape:
        row = oval(z, w * depth, d, n, x=(0.7 - z) * 0.06 if z < 0.7 else 0, fold=f, phase=z * 2 + i)
        rows.append(
            [
                (x, y + 0.011 * cos(z * 6), z + 0.009 * sin(tau * j / n * 3 + z * 8))
                for j, (x, y, z) in enumerate(row)
            ]
        )
    loft("Coat", rows, fabric, body, int(hero))
    collar = [
        (1.36, 0.105, 0.108),
        (1.374, 0.118, 0.113),
        (1.426, 0.126, 0.12),
        (1.45, 0.11, 0.10),
        (1.477, 0.106, 0.098),
        (1.495, 0.087, 0.085),
        (1.483, 0.055, 0.05),
    ]
    rows = [oval(h, w, d, n, fold=0.055, phase=h * 22) for h, w, d in collar]
    loft("Woven collar", rows, edge, body, int(hero))
    if hero:
        paths = []
        for z, w, d in [(1.42, 0.124, 0.121), (1.428, 0.124, 0.121), (1.461, 0.11, 0.102)]:
            row = oval(z, w, d, 72, fold=0.055, phase=z * 22)
            paths.append(row + [row[0]])
        threads("Selvedge", paths, 0.0015, lining, body)
        piping = []
        for x0 in [-0.008, 0.008]:
            seam = []
            for row in rows_for_seam(drape, n, i):
                seam.append((x0 + row[0], row[1] - 0.001, row[2]))
            piping.append(seam)
        threads("Centre seam", piping, 0.0012, edge, body)
    boot = material("Leather", "2C2322", 0.63)
    for k in [-1, 1]:
        x = (0.081 + 0.012 * sin(3.3 * i)) * k
        leg = []
        for h, r in [
            (0.03, 0.042),
            (0.1, 0.048),
            (0.135, 0.06),
            (0.23, 0.06),
            (0.44, 0.068),
            (0.49, 0.062),
            (0.7, 0.066),
            (0.82, 0.065),
        ]:
            leg.append(oval(h, r, r * 1.08, 12, x, 0.009 * k + (0.04 if h < 0.25 else 0), 0.07, h * 11))
        loft("Trousers", leg, boot, body, int(hero))
        egg("Boot", (x, 0.067 + 0.016 * k, 0.049), (0.059, 0.123, 0.056), boot, body)


def rows_for_seam(drape, n, i):
    for z, w, d, f in drape:
        _, y, _ = oval(z, w, d, n, fold=f, phase=z * 2 + i)[n * 3 // 4]
        yield ((0.7 - z) * 0.06 if z < 0.7 else 0, y + 0.011 * cos(z * 6), z)


def times(i):
    # The first two clasps carry full-resolution finger poses.
    if i in (-1, 0, 1, 2):
        return range(1, 482, 2)
    return range(277, 482, 4 if i < 15 else 6)


def key(ob, frame, paths):
    for path in paths:
        ob.keyframe_insert(data_path=path, frame=frame)


def orient(anchor, base, end, length, frame):
    axis = end - base
    anchor.location = base
    anchor.rotation_mode = "QUATERNION"
    anchor.rotation_quaternion = axis.to_track_quat("Z", "Y")
    anchor.scale.z = axis.length / length
    key(anchor, frame, ("location", "rotation_quaternion", "scale"))


def arm(i, side, shoulder, cloth, edge, lining, hero):
    index = i + (side == 1)
    upper = sleeve(cloth, edge, lining, hero, True)
    lower = sleeve(cloth, edge, lining, hero, False)
    for f in times(index):
        t = (f - 1) / FPS
        centre, angles = pose(t, index)
        cuff = V(centre) + Euler(angles).to_matrix() @ V((-0.092 * side, 0, 0.087))
        # The elbow hinges towards the lens as linked wrists rise. The fabric
        # takes up the remaining few centimetres at the two gathers.
        delta = cuff - shoulder
        arm_length = max(0.537, (V((index, 0, 0.96)) - shoulder).length - 0.035)
        fold = sqrt(max(0.0064, 0.25 * (arm_length**2 - delta.length_squared)))
        elbow = shoulder + delta * 0.54 + V((-side * 0.015, -fold, 0.01))
        orient(lower, cuff, elbow, 0.26, f)
        orient(upper, elbow, shoulder, 0.277, f)


def cast(skins, gold, example):
    random = Random(501)
    palette = [
        "263339",
        "A23620",
        "CDA369",
        "3C5255",
        "5F4944",
        "434149",
        "80523B",
        "4A4B3D",
        "C09F7D",
        "293542",
    ]
    fabrics = [
        material("Loom • " + colour, colour, 0.7, 0, "wool" if j < 3 else "plain")
        for j, colour in enumerate(palette)
    ]
    edges = [material("Welt • " + c, c, 0.68, 0, "wool") for c in ("344248", "782316", "91643E")]
    stitch_yarn = material("Flax", "EBBB72", 0.52, 0.12)
    hair = [material("Hair", m) for m in ("221D21", "463831", "B5AA96", "382922")]
    palm_meshes = [part for part in example.children if part.name.startswith(("Give", "Receive"))]
    assert len(palm_meshes) == 2
    heads = []
    for i in range(-6, 34):
        hero = -1 <= i <= 1
        if hero:
            h = [1.37, 1.43, 1.385][i + 1]
            coat = True
            broad = False
            cloth, edge, skin = fabrics[i + 1], edges[i + 1], skins[i + 1]
        else:
            h = random.uniform(1.33, 1.493)
            coat = random.random() < 0.55
            broad = random.random() < 0.46
            cloth = random.choice(fabrics[3:])
            edge = random.choice([cloth, cloth, fabrics[6]])
            skin = random.choice(skins)
        body = empty("Generation %+d" % i)
        body.location = (i + 0.5, 0, 0)
        body.scale.z = h / 1.43
        dress(body, cloth, edge, stitch_yarn, i, broad, coat, hero)
        head = empty("Glance %+d" % i)
        head.location = (i + 0.5, 0, h)
        if hero:
            portraits.build(head, i, skin, gold)
            heads.append(head)
            for f in range(1, 482, 4):
                t = (f - 1) / FPS
                turns = {
                    -1: [(0, -44), (3, -52), (6, -49), (13, -31), (18, -18), (20, -17)],
                    0: [
                        (0, 26),
                        (4, 47),
                        (5.9, 69),
                        (6.27, 68),
                        (6.72, 3),
                        (7.3, -66),
                        (7.7, -68),
                        (12, -42),
                        (15, -34),
                        (19, -16),
                        (20, -15),
                    ],
                    1: [(0, 9), (9, 18), (11, 50), (12, 54), (13.8, -37), (16, -46), (20, -12)],
                }
                yaw = sample(turns[i], t)[0]
                head.rotation_euler = (
                    radians(-5 - 0.145 * abs(yaw) + sin(t * 2)),
                    radians(-0.095 * yaw),
                    radians(yaw),
                )
                head.location.z = h + 0.0035 * sin(2.25 * t + i)
                key(head, f, ("rotation_euler", "location"))
        elif 2 <= i <= 6:
            # Reuse the finer strand geometry within the near field.
            for source in heads[{2: 2, 3: 1, 4: 0, 5: 2, 6: 0}[i]].children:
                instance = link(source.copy(), head)
                if source.data.materials[0].name.startswith(("Pewter", "Copper", "Chestnut")):
                    instance.material_slots[0].link = "OBJECT"
                    instance.material_slots[0].material = hair[(i - 1) % 4]
            if i in (2, 5):
                egg("Wrap", (0, -0.012, 0.228), (0.102, 0.115, 0.089), edge, head, 18)
                rim = [
                    oval(z, r, r * 1.10, 24, 0, -0.013)
                    for z, r in [(0.185, 0.091), (0.189, 0.106), (0.21, 0.107), (0.22, 0.101)]
                ]
                loft("Fold", rim, cloth, head, 1, False)
            head.scale = (1.08, 1.04, 1.03) if broad else (0.96, 1.0, 1.0)
            head.rotation_euler.z = random.uniform(-0.64, 0.64)
        else:
            egg("Neck", (0, 0, 0.056), (0.052, 0.054, 0.116), skin, head)
            egg("Face", (0, 0.007, 0.168), (0.078, 0.094, 0.112), skin, head)
            colour = random.choice(hair)
            egg("Hair", (0, -0.025, 0.211), (0.089, 0.094, 0.095), colour, head)
            if random.random() > 0.46:
                egg("Knot", (0, -0.086, 0.158), (0.068, 0.071, 0.075), colour, head)
            head.rotation_euler.z = random.uniform(-0.72, 0.72)
        for side in (-1, 1):
            shoulder = V((i + 0.5 + 0.179 * side, 0, h - 0.064))
            arm(i, side, shoulder, cloth, edge, stitch_yarn, hero)
        if i not in (0, 1):
            hand = empty("Clasp %+d" % i)
            for source in palm_meshes:
                palm = link(source.copy(), hand)
                palm.name = "Clasp • linked study"
                palm.modifiers.clear()
                palm.material_slots[0].link = "OBJECT"
                palm.material_slots[0].material = skin
            for f in times(i):
                hand.location, hand.rotation_euler = pose((f - 1) / FPS, i)
                key(hand, f, ("location", "rotation_euler"))
        if i % 10 == 0:
            print("Dressed generation", i, flush=True)


def wind():
    """Scattered seed husks in the foreground and a small flock over the flats."""
    rng = Random(1099)
    seed = material("Seed silk", "E9B674", 0.61)
    node = seed.node_tree.nodes.get("Principled BSDF")
    node.inputs["Emission Color"].default_value = (1.0, 0.53, 0.15, 1.0)
    node.inputs["Emission Strength"].default_value = 1.9
    for i in range(3):
        carrier = empty("Crosswind")
        paths = []
        for _ in range(340):
            x, y, z = rng.uniform(-2.4, 2.5), rng.uniform(-0.5, 2.0), rng.uniform(0.28, 2.45)
            r = rng.uniform(0.00022, 0.00086)
            paths.append([(x - r, y, z, 0.08), (x, y, z + r, 0.6), (x + r, y, z + 1.4 * r, 0.1)])
        flecks = threads("Seed silk", paths, 0.00068, seed, carrier)
        flecks.visible_shadow = False
        for frame in range(1, 482, 10):
            t = (frame - 1) / FPS
            carrier.location = (t * (0.096 + i * 0.022), 0.1 * cos(t + i), 0.065 * sin(1.15 * t + i * 5))
            key(carrier, frame, ("location",))
    feather = material("Wings", "282532", 0.72)
    flock = empty("Over the flats")
    for i in range(11):
        x, y, z = rng.uniform(-6, 6), rng.uniform(-3, 4), rng.uniform(-0.85, 1.15)
        bird = empty("Flight", flock)
        bird.location = (x, y, z + 0.14 * abs(x))
        bird.rotation_euler = (0, 0.22 * sin(i * 2.2), -0.49 + sin(i) * 0.08)
        egg("Breast", (0, 0, 0), (0.154, 0.036, 0.044), feather, bird, 7)
        egg("Head", (0.125, 0, 0.015), (0.06, 0.038, 0.042), feather, bird, 7)

        def wings(dip):
            points = []
            for side in [-1, 1]:
                for chord, span, rise in [
                    (0.08, 0, 0),
                    (0.064, 0.18, 0.086 - 0.16 * dip),
                    (-0.039, 0.36, 0.13 - 0.285 * dip),
                    (-0.18, 0.49, 0.10 - 0.365 * dip),
                ]:
                    points.extend(
                        [
                            (chord, side * span, rise),
                            (chord - 0.168 * (1 - span / 0.5), side * span, rise - 0.022),
                        ]
                    )
            return points

        wing = mesh(
            "Primaries",
            wings(0),
            [(j, j + 1, j + 3, j + 2) for j in (0, 2, 4, 8, 10, 12)],
            feather,
            bird,
            1,
        )
        down = key_shape(wing, "Downstroke", wings(1))
        for f in range(301, 482, 3):
            t = f / FPS
            down.value = 0.13 + 0.86 * (0.5 + 0.5 * sin(11.3 * t + i)) * (
                0.5 + 0.5 * sin(1.48 * t + 0.93 * i)
            )
            key(down, f, ("value",))
    for f in (1, 276, 481):
        t = (f - 1) / FPS
        flock.location = (22 + (t - 17) * 3.35, 19.0 - (t - 17) * 1.5, 4.96 + 0.15 * (t - 17))
        key(flock, f, ("location",))
