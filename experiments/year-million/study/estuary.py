"""Salt marsh at last light. The camera's far plane must be at least 900 m."""

from math import cos, exp, pi, radians, sin, sqrt
from random import Random

import bpy

AZ = radians(48)
S, C = sin(AZ), cos(AZ)


def tint(c, strength):
    return tuple(x * strength for x in c)


def mix(a, b, f):
    f = min(1.0, max(0.0, f))
    return tuple(x * (1 - f) + y * f for x, y in zip(a, b))


def material(name, luminous=True):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    if luminous and hasattr(getattr(mat, "cycles", None), "emission_sampling"):
        mat.cycles.emission_sampling = "NONE"
    tree = mat.node_tree
    tree.nodes.clear()

    def add(kind, *inputs):
        node = tree.nodes.new("ShaderNode" + kind)
        for i, value in enumerate(inputs):
            if isinstance(value, bpy.types.NodeSocket):
                tree.links.new(value, node.inputs[i])
            elif value is not None:
                node.inputs[i].default_value = value
        return node

    colour = add("Attribute")
    colour.attribute_name = "Pigment"
    bsdf = add("Emission" if luminous else "BsdfDiffuse", colour.outputs["Color"])
    add("OutputMaterial", bsdf.outputs[0])
    return mat, add, bsdf


def water():
    """Soft reflected sky and foreshortened, wind-cut bands of sunlight."""
    mat, add, surface = material("Tide  /  broken reflections")
    geo = add("NewGeometry")
    view, pos = geo.outputs["Incoming"], geo.outputs["Position"]

    def op(kind, a, b):
        node = add("Math", a, b)
        node.operation = kind
        return node.outputs[0]

    def vec(kind, a, b):
        node = add("VectorMath", a, b)
        node.operation = kind
        return node.outputs[1 if kind == "DOT_PRODUCT" else 0]

    def blend(f, a, b):
        return add("MixRGB", f, a, b).outputs[0]

    def ramp(value, lo, hi):
        return add("MapRange", value, lo, hi, 0.0, 1.0).outputs[0]

    def scale(col, f):
        return vec("MULTIPLY", col, add("CombineXYZ", f, f, f).outputs[0])

    def noise(coord, size):
        n = add("TexNoise", coord)
        n.inputs["Scale"].default_value = size
        n.inputs["Detail"].default_value = 1.5
        return n.outputs["Fac"]

    tangent, along = (C, -S, 0.0), (S, C, 0.0)
    x = vec("DOT_PRODUCT", pos, tangent)
    y = vec("DOT_PRODUCT", pos, along)
    band = add("CombineXYZ", x, op("MULTIPLY", y, 11.0), 0.0).outputs[0]
    ripples = noise(band, 1.4)
    waves = noise(band, 0.26)
    height = vec("DOT_PRODUCT", view, (0.0, 0.0, 1.0))
    horizon = ramp(height, 0.43, 0.015)
    wave = blend(ramp(height, 0.005, 0.085), waves, ripples)
    # Convert the first channel explicitly before using it as a scalar.
    wave = add("RGBToBW", wave).outputs[0]
    lateral = vec("DOT_PRODUCT", view, tangent)
    distance = op("MULTIPLY", lateral, lateral)
    daylight = ramp(vec("DOT_PRODUCT", view, along), -0.36, -1.0)
    halo = op("MULTIPLY", daylight, op("DIVIDE", 1.0, op("ADD", 1.0, op("MULTIPLY", distance, 26.0))))
    blue = blend(horizon, (0.022, 0.040, 0.069, 1.0), (0.27, 0.22, 0.235, 1.0))
    peach = blend(op("MULTIPLY", halo, horizon), blue, (1.05, 0.41, 0.17, 1.0))
    base = scale(peach, op("ADD", 0.25, op("MULTIPLY", 1.55, wave)))
    core = op("DIVIDE", 1.0, op("ADD", 1.0, op("MULTIPLY", distance, 530.0)))
    crest = ramp(op("ADD", wave, op("MULTIPLY", 0.21, core)), 0.69, 0.89)
    beam = op("MULTIPLY", op("MULTIPLY", halo, horizon), op("MULTIPLY", crest, crest))
    light = vec("ADD", base, scale((11.0, 6.0, 2.4), beam))
    mat.node_tree.links.new(light, surface.inputs[0])
    return mat


def build(scene):
    rng = Random(815)
    rand = rng.uniform
    collection = bpy.data.collections.new("Estuary")
    scene.collection.children.link(collection)
    haze = material("Afterglow  /  aerial perspective")[0]
    earth, add, surface = material("Causeway  /  damp shingle", False)
    pebble = add("TexNoise", add("NewGeometry").outputs["Position"])
    pebble.inputs["Scale"].default_value = 57
    pebble.inputs["Detail"].default_value = 2.0
    bump = add("Bump")
    bump.inputs["Strength"].default_value = 0.62
    bump.inputs["Distance"].default_value = 0.016
    earth.node_tree.links.new(pebble.outputs["Fac"], bump.inputs["Height"])
    earth.node_tree.links.new(bump.outputs[0], surface.inputs["Normal"])
    straw = material("Salt grass  /  ochre", False)[0]
    water_mat = water()

    def mesh(name, verts, faces, colors, mat=haze):
        data = bpy.data.meshes.new(name)
        data.from_pydata(verts, [], faces)
        if colors:
            pigment = data.color_attributes.new(name="Pigment", type="FLOAT_COLOR", domain="POINT")
            pigment.data.foreach_set("color", [v for rgb in colors for v in (*rgb, 1.0)])
        data.materials.append(mat)
        data.update()
        obj = bpy.data.objects.new(name, data)
        collection.objects.link(obj)
        if mat in (haze, water_mat):
            obj.visible_diffuse = obj.visible_glossy = obj.visible_shadow = False
            obj.visible_transmission = obj.visible_volume_scatter = False
        return obj

    def ribbon(n, rows, flip=False):
        faces = []
        for i in range(n - 1):
            for j in range(rows - 1):
                k = i * rows + j
                f = (k, k + rows, k + rows + 1, k + 1)
                faces.append(f[::-1] if flip else f)
        return faces

    # A cyclorama painted in linear radiance. Concentrate samples low in
    # the warm band of thin clouds. The world still lights the figures.
    verts, colors = [], []
    levels = (
        [-0.08, -0.004] + [0.004 * j for j in range(48)] + [0.22, 0.28, 0.37, 0.52, 0.71, 1.0, 1.4, pi / 2]
    )
    n = 183
    for i in range(n):
        a = AZ + (i / (n - 1) - 0.5) * 2 * pi
        d = a - AZ
        for h in levels:
            verts.append((810 * sin(a) * cos(h), 810 * cos(a) * cos(h), 810 * sin(h)))
            # Broad mauve and navy bands with a warm break in the cloud.
            sky = mix((1.32, 0.64, 0.41), (0.39, 0.33, 0.43), h / 0.21)
            if h > 0.21:
                sky = mix(sky, (0.035, 0.083, 0.17), (h - 0.21) / 0.41)
            p = 198 * h + 2 * sin(3 * a) + 2 * a + 0.55 * sin(8 * a)
            wisp = max(
                0.0,
                0.43 * sin(p)
                + 0.19 * cos(2.34 * p + 5 * a)
                + 0.12 * sin(4 * p + 11 * a)
                + 0.25 * cos(7 * a),
            )
            sky = mix(sky, (0.82, 0.51, 0.34), wisp * exp(-(((h - 0.145) / 0.072) ** 2)))
            glow = 1.1 * exp(-4 * d * d - 47 * (h - 0.075) ** 2) + 3.4 * exp(
                -167 * (d * d + (h - 0.087) ** 2)
            )
            colors.append(tuple(x + y for x, y in zip(sky, tint((1.0, 0.535, 0.195), glow))))
    mesh("Last light", verts, ribbon(n, len(levels)), colors)

    h, r = radians(5), 770.0
    verts = [(S * r * cos(h), C * r * cos(h), r * sin(h))]
    colors = [(30.0, 18.0, 7.0)]
    for i in range(72):
        x, y = 13 * cos(i * pi / 36), 13 * sin(i * pi / 36)
        verts.append((verts[0][0] + C * x, verts[0][1] - S * x, verts[0][2] + y))
        colors.append((22.0, 13.0, 5.0))
    mesh("Sun", verts, [(0, i + 1, (i + 1) % 72 + 1) for i in range(72)], colors)

    # Ridgelines cut by the estuary, receding into bands of scattered light.
    for layer, (radius, elevation, base) in enumerate(
        [
            (342, 0.078, (0.49, 0.285, 0.26)),
            (186, 0.058, (0.29, 0.18, 0.193)),
            (104, 0.036, (0.135, 0.102, 0.142)),
            (60, 0.014, (0.059, 0.058, 0.083)),
        ]
    ):
        verts, colors = [], []
        n = 385
        for i in range(n):
            a = (i / (n - 1) - 0.5) * 2 * pi
            f = a + 2.93 * layer
            relief = (
                1
                + 0.39 * sin(5 * f)
                + 0.26 * sin(12 * f)
                + 0.10 * cos(31 * f)
                + 0.06 * sin(76 * f)
                + rand(-0.035, 0.035)
            )
            valley = 1 - 0.65 * exp(-19 * (a - AZ) ** 2)
            top = radius * elevation * relief * valley
            haze_strength = exp(-6 * (a - AZ) ** 2)
            tone = mix(base, (1.05, 0.457, 0.208), haze_strength * (0.61 - layer * 0.154))
            for j, (v, bright) in enumerate([(-5.0, 1.0), (-0.25, 1.18), (top * 0.71, 0.83), (top, 1.0)]):
                rad = radius + (j - 3) * 0.72 + 0.54 * sin(25 * a)
                verts.append((rad * sin(a), rad * cos(a), v))
                colors.append(tint(tone, bright * (1 + 0.047 * cos(14 * f + 0.29 * j))))
        mesh("Headland %d" % (layer + 1), verts, ribbon(n, 4), colors)

    mesh(
        "Tidal basin",
        [(-440, -440, -0.24), (440, -440, -0.24), (440, 440, -0.24), (-440, 440, -0.24)],
        [(0, 1, 2, 3)],
        None,
        water_mat,
    )
    verts, colors = [], []
    profile = [
        (-1.66, -0.32),
        (-1.28, -0.047),
        (-1.09, 0.015),
        (-0.84, 0.002),
        (-0.48, 0.0),
        (0.0, 0.0),
        (0.48, 0.0),
        (0.84, 0.002),
        (1.09, 0.015),
        (1.28, -0.047),
        (1.66, -0.32),
    ]
    for i in range(721):
        x = (i - 360) * 0.15
        for y, z in profile:
            edge = abs(y) > 0.7
            if edge:
                y += 0.06 * sin(0.9 * x) + rand(-0.03, 0.03)
                z += rand(-0.018, 0.013)
            verts.append((x, y, z))
            colors.append(tint((0.072, 0.051, 0.042), rand(0.53, 1.3) * (0.69 if edge else 1.0)))
    mesh("Mud and shell", verts, ribbon(721, len(profile)), colors, earth)

    # Wind combs clumps of individual blade ribbons towards the east.
    verts, colors, faces = [], [], []
    for side in [-1, 1]:
        for clump in range(350):
            x0 = rand(-17.0, 24.0) if clump < 295 else rand(-48.0, 48.0)
            y0 = side * rand(0.96, 1.25)
            size = rand(0.047, 0.28) * (0.77 + 0.29 * cos(1.36 * x0 + side))
            for blade in range(10):
                x, y = x0 + rand(-0.092, 0.092), y0 + rand(-0.052, 0.052)
                length = size * rand(0.41, 1.19)
                a, w = rand(-1.15, 1.15), rand(0.0014, 0.005)
                dx, dy = length * rand(-0.52, 0.95), length * rand(-0.61, 0.61)
                gold = tint((0.6, 0.284, 0.074), rand(0.65, 1.4))
                k = len(verts)
                for h, width in [(0.0, w), (0.5, w), (1.0, 0.0)]:
                    xx, yy = x + h * dx + 0.48 * length * h * h, y + h * dy
                    for s in [0] if h == 1 else [-1, 1]:
                        verts.append(
                            (xx + s * width * cos(a), yy + s * width * sin(a), -0.035 + length * h)
                        )
                        colors.append(tint(gold, 0.13 + h * 0.97))
                faces.extend([(k, k + 1, k + 3, k + 2), (k + 2, k + 3, k + 4)])
    mesh("Bent grasses", verts, faces, colors, straw)

    # Low, fractured shingle collects just inside the grass at high tide.
    verts, colors, faces = [], [], []
    for i in range(950):
        x = rand(-14.0, 20.0)
        side = rng.choice((-1, 1))
        y = side * rand(0.59, 1.22)
        z = -0.018 if abs(y) > 1.11 else -0.004
        w = rand(0.009, 0.057)
        depth, height = w * rand(0.56, 1.1), w * rand(0.31, 0.91)
        color = tint(
            rng.choice([(0.16, 0.134, 0.135), (0.063, 0.048, 0.045), (0.24, 0.173, 0.11)]), rand(0.63, 1.08)
        )
        a0 = rand(-pi, pi)
        k = len(verts)
        for j in range(5):
            a = a0 + 2 * pi * j / 5
            xx, yy = w * cos(a), depth * sin(a)
            verts.extend(
                [(x + xx, y + yy, z - 0.012), (x + 0.72 * xx, y + 0.65 * yy, z + height * rand(0.47, 0.86))]
            )
            colors.extend([tint(color, 0.52), color])
        verts.append((x + 0.17 * w, y, z + height))
        colors.append(tint(color, 1.18))
        for j in range(5):
            a, b = k + 2 * j, k + 2 * ((j + 1) % 5)
            faces.extend([(a, b, b + 1, a + 1), (a + 1, b + 1, k + 10)])
    mesh("Shingle", verts, faces, colors, earth)
