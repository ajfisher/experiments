"""Small modelling helpers. Geometry is in metres, colour swatches in sRGB."""

import bpy
from math import sin, cos, pi, tau
from mathutils import Vector as V


def link(obj, parent=None):
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    return obj


def empty(name, parent=None):
    ob = link(bpy.data.objects.new(name, None), parent)
    ob.empty_display_size = 0.025
    return ob


def mesh(name, points, faces, mat, parent=None, subdiv=0):
    data = bpy.data.meshes.new(name)
    data.from_pydata(points, [], faces)
    data.materials.append(mat)
    data.polygons.foreach_set("use_smooth", [True] * len(faces))
    data.update()
    ob = link(bpy.data.objects.new(name, data), parent)
    if subdiv:
        mod = ob.modifiers.new("Polish", "SUBSURF")
        mod.levels = mod.render_levels = subdiv
    return ob


def join(a, b):
    return [(a[i - 1], a[i], b[i], b[i - 1]) for i in range(len(a))]


def loft(name, rows, mat, parent=None, sub=1, cap=True):
    n = len(rows[0])
    ids = [list(range(i * n, (i + 1) * n)) for i in range(len(rows))]
    faces = [quad for a, b in zip(ids, ids[1:]) for quad in join(a, b)]
    if cap:
        faces.extend([ids[0][::-1], ids[-1]])
    return mesh(name, [p for row in rows for p in row], faces, mat, parent, sub)


def key_shape(ob, name, points):
    if ob.data.shape_keys is None:
        ob.shape_key_add(name="Rest")
    k = ob.shape_key_add(name=name, from_mix=False)
    assert len(k.data) == len(points)
    k.data.foreach_set("co", [v for p in points for v in p])
    return k


def swatch(code):
    return tuple((c / 255) ** 2.2 for c in bytes.fromhex(code)) + (1.0,)


def material(name, colour, rough=0.52, metal=0.0, kind="plain"):
    m = bpy.data.materials.new(name)
    m.diffuse_color = swatch(colour)
    m.use_nodes = True
    nodes = m.node_tree.nodes
    wire = m.node_tree.links.new
    bs = nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value = m.diffuse_color
    bs.inputs["Roughness"].default_value = rough
    bs.inputs["Metallic"].default_value = metal
    if kind == "plain":
        return m

    def node(which, x, y):
        o = nodes.new("ShaderNode" + which)
        o.location = (x, y)
        return o

    cloth = kind == "wool"
    bs.inputs["Sheen Weight"].default_value = 0.24 if cloth else 0.04
    tex = node("TexCoord", -1160, 0)

    def grain(scale, detail, y):
        n = node("TexNoise", -920, y)
        wire(tex.outputs["Object"], n.inputs["Vector"])
        n.inputs["Scale"].default_value = scale
        n.inputs["Detail"].default_value = detail
        return n.outputs["Fac"]

    mottling = grain(55 if cloth else 65, 4, 220)
    tooth = grain(1230 if cloth else 710, 2.5, -140)
    mix = node("MixRGB", -660, 190)
    mix.inputs[0].default_value = 0.43
    wire(mottling, mix.inputs[1])
    wire(tooth, mix.inputs[2])
    ramp = node("ValToRGB", -445, 220)
    for end, where, power in zip(
        ramp.color_ramp.elements, [0.30, 0.70], [0.40, 1.46] if cloth else [0.52, 1.32]
    ):
        end.position = where
        end.color = tuple(v * power for v in m.diffuse_color[:3]) + (1.0,)
    wire(mix.outputs[0], ramp.inputs[0])
    wire(ramp.outputs[0], bs.inputs["Base Color"])
    relief = node("Bump", -420, -90)
    relief.inputs["Strength"].default_value = 0.46 if cloth else 0.29
    relief.inputs["Distance"].default_value = 0.00055 if cloth else 0.00018
    wire(tooth, relief.inputs["Height"])
    wire(relief.outputs[0], bs.inputs["Normal"])
    return m


def threads(name, paths, radius, mat, parent):
    curves = bpy.data.curves.new(name, "CURVE")
    curves.dimensions = "3D"
    curves.bevel_depth = radius
    curves.bevel_resolution = 1
    curves.materials.append(mat)
    for path in paths:
        s = curves.splines.new("POLY")
        s.points.add(len(path) - 1)
        for p, co in zip(s.points, path):
            p.co = (*co[:3], 1)
            if len(co) > 3:
                p.radius = co[3]
    return link(bpy.data.objects.new(name, curves), parent)
