"""Layered skin, worn metal. Texture coordinates stay attached to the rest mesh."""

import bpy
from source import WORK, SKINS


def surface(name, colour, rough, metal=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.diffuse_color = (*colour, 1)
    bs = mat.node_tree.nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value = (*colour, 1)
    bs.inputs["Roughness"].default_value = rough
    bs.inputs["Metallic"].default_value = metal
    bs.location = (850, 50)
    mat.node_tree.nodes.get("Material Output").location = (1190, 50)
    return mat, bs


class Network:
    def __init__(self, mat):
        self.tree = mat.node_tree

    def node(self, name, x, y, title=""):
        a = self.tree.nodes.new("ShaderNode" + name)
        a.location = (x, y)
        a.label = title
        return a

    def put(self, socket, value):
        if isinstance(value, bpy.types.NodeSocket):
            self.tree.links.new(value, socket)
        else:
            socket.default_value = value

    def attribute(self, name, y, output="Fac"):
        node = self.node("Attribute", -1130, y)
        node.attribute_name = name
        return node.outputs[output]

    def math(self, op, a, b, x, y):
        node = self.node("Math", x, y)
        node.operation = op
        self.put(node.inputs[0], a)
        self.put(node.inputs[1], b)
        return node.outputs[0]

    def mix(self, kind, factor, a, b, x, y):
        node = self.node("MixRGB", x, y)
        node.blend_type = kind
        for i, v in enumerate((factor, a, b)):
            self.put(node.inputs[i], v)
        return node.outputs[0]


def skin(older):
    mat, bs = surface("Folds and pigment" if older else "Thumb and nail", (0.46, 0.22, 0.15), 0.5)
    g = Network(mat)
    folder = WORK / ("aged" if older else "natural")
    tex = g.attribute("Rest", 0, "Vector")
    nail = g.attribute("Nail", -270)
    pigment = g.attribute("Pigment", 730, "Vector")
    mark = g.attribute("Contact", 490)
    pressure = g.node("Value", -870, 720, "Capillary response")
    maps = {}
    for i, k in enumerate(("BaseColor", "Height", "Roughness")):
        node = g.node("TexImage", -790, 460 - 330 * i, k)
        node.image = bpy.data.images.load(str(folder / f"{SKINS[int(not older)]}_{k}.png"))
        if i:
            node.image.colorspace_settings.name = "Non-Color"
        node.projection = "BOX"
        node.projection_blend = 0.34
        g.put(node.inputs[0], tex)
        maps[k] = node.outputs[0]
    # Real macro photos contribute small-scale variation only. The long
    # folds are sculpted on the scan. Mirror the tile at its boundaries.
    coord = g.node("VectorMath", -1070, -620)
    coord.operation = "MULTIPLY"
    g.put(coord.inputs[0], tex)
    g.put(coord.inputs[1], (2.46, 3.97, 3.36) if older else (3.4, 6.0, 4.35))
    warp = g.node("TexNoise", -858, -594)
    g.put(warp.inputs["Vector"], tex)
    warp.inputs["Scale"].default_value = 6.9
    warp.inputs["Detail"].default_value = 2.7
    jitter = g.node("VectorMath", -616, -607)
    jitter.operation = "SCALE"
    g.put(jitter.inputs[0], warp.outputs["Color"])
    jitter.inputs["Scale"].default_value = 0.26
    uv = g.node("VectorMath", -415, -684)
    uv.operation = "ADD"
    g.put(uv.inputs[0], coord.outputs[0])
    g.put(uv.inputs[1], jitter.outputs[0])
    patch = g.node("TexImage", -201, -736, "Photographed creases")
    patch.image = bpy.data.images.load(
        str(WORK / ("OldSkin.jpg" if older else "Hand_skin_closeup.jpg"))
    )
    patch.extension = "MIRROR"
    patch.projection = "BOX"
    patch.projection_blend = 0.52
    g.put(patch.inputs[0], uv.outputs[0])
    photo = g.node("RGBToBW", 112, -738)
    g.put(photo.inputs[0], patch.outputs[0])
    detail = photo.outputs[0]
    blend = g.math("MULTIPLY", mark, pressure.outputs[0], -480, 720)
    c = g.mix("OVERLAY", 0.28 if older else 0.15, pigment, maps["BaseColor"], -405, 427)
    coverage = g.math("SUBTRACT", 1, nail, -451, 902)
    fade = g.math("MULTIPLY", coverage, 0.214 if older else 0.101, -176, 907)
    c = g.mix("OVERLAY", fade, c, detail, -142, 510)
    c = g.mix("MIX", blend, c, (0.675, 0.428, 0.27, 1), 72, 527)
    g.put(bs.inputs["Base Color"], c)
    noise = g.node("TexNoise", -459, -119, "Fine break-up")
    noise.inputs["Scale"].default_value = 337
    noise.inputs["Detail"].default_value = 2.7
    g.put(noise.inputs["Vector"], tex)
    h = g.math("MULTIPLY_ADD", maps["Height"], 0.84, -135, 76)
    g.put(h.node.inputs[2], g.math("MULTIPLY", noise.outputs[0], 0.155, -165, -145))
    bump = g.node("Bump", 378, -180, "Pores and furrows")
    wrinkle = g.math("MULTIPLY_ADD", detail, 0.39 if older else 0.26, 344, -714)
    g.put(wrinkle.node.inputs[2], h)
    g.put(bump.inputs["Height"], wrinkle)
    g.put(
        bump.inputs["Strength"],
        g.math("SUBTRACT", 0.76, g.math("MULTIPLY", nail, 0.70, 28, -343), 228, -367),
    )
    bump.inputs["Distance"].default_value = 0.00036 if older else 0.00026
    g.put(bs.inputs["Normal"], bump.outputs[0])
    rough = g.math("MULTIPLY_ADD", maps["Roughness"], 0.46, 36, 20)
    g.put(rough.node.inputs[2], 0.31 if older else 0.253)
    g.put(
        bs.inputs["Roughness"],
        g.math("SUBTRACT", rough, g.math("MULTIPLY", nail, 0.086, 235, 70), 470, 54),
    )
    bs.inputs["IOR"].default_value = 1.386
    bs.subsurface_method = "BURLEY"
    bs.inputs["Subsurface Weight"].default_value = 0.322 if older else 0.37
    bs.inputs["Subsurface Radius"].default_value = (1, 0.45, 0.22)
    bs.inputs["Subsurface Scale"].default_value = 0.00189
    g.put(bs.inputs["Coat Weight"], g.math("MULTIPLY", nail, 0.144, 535, -410))
    bs.inputs["Coat Roughness"].default_value = 0.314
    return mat, pressure.outputs[0]


def gold():
    mat, bs = surface("Worn 18 carat gold", (0.91, 0.56, 0.265), 0.222, 1)
    g = Network(mat)
    t = g.node("TexCoord", -640, 260)
    q = g.node("VectorMath", -403, 240)
    q.operation = "MULTIPLY"
    g.put(q.inputs[0], t.outputs["Generated"])
    g.put(q.inputs[1], (4.3, 0.74, 0.74))
    n = g.node("TexNoise", -183, 220)
    g.put(n.inputs[0], q.outputs[0])
    n.inputs["Scale"].default_value = 47
    n.inputs["Detail"].default_value = 3.8
    rough = g.math("MULTIPLY_ADD", n.outputs[0], 0.35, 95, 240)
    g.put(rough.node.inputs[2], 0.081)
    g.put(bs.inputs["Roughness"], rough)
    bump = g.node("Bump", 370, -125)
    bump.inputs["Distance"].default_value = 0.000025
    bump.inputs["Strength"].default_value = 0.24
    g.put(bump.inputs["Height"], n.outputs[0])
    g.put(bs.inputs["Normal"], bump.outputs[0])
    return mat
