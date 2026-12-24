"""Macro lens and light. World coordinates in metres."""

import bpy
from mathutils import Vector
from math import sin, cos, radians
from rhythm import pressure, ramp, FPS, COUNT


def add(name, data=None):
    ob = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def point(ob, target=(0.03, 0.008, 0.002)):
    ob.rotation_euler = (Vector(target) - ob.location).to_track_quat("-Z", "Y").to_euler()


def panel(name, pos, colour, power, size, height):
    data = bpy.data.lights.new(name, "AREA")
    data.energy, data.color = power, colour
    data.shape, data.size, data.size_y = "RECTANGLE", size, height
    ob = add(name, data)
    ob.location = pos
    point(ob)


def setup(width, samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    r = sc.render
    r.engine = "CYCLES"
    r.resolution_x, r.resolution_y = width, width // 2
    r.resolution_percentage = 100
    r.image_settings.file_format = "PNG"
    r.image_settings.color_depth = "16"
    r.image_settings.color_mode = "RGB"
    r.image_settings.compression = 12
    r.fps = FPS
    sc.frame_start, sc.frame_end = 1, COUNT
    r.use_persistent_data = True
    c = sc.cycles
    c.device = "CPU"
    c.samples = samples
    c.use_auto_tile = True
    c.tile_size = 672
    c.max_bounces = 3
    c.diffuse_bounces = 2
    c.glossy_bounces = 2
    c.sample_clamp_indirect = 4
    c.use_denoising = True
    c.use_animated_seed = False
    c.caustics_reflective = c.caustics_refractive = False
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Medium High Contrast"
    world = sc.world = bpy.data.worlds.new("Marine layer")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.205, 0.294, 0.423, 1)
    bg.inputs[1].default_value = 0.35
    panel("Sun through window", (-0.205, 0.39, 0.128), (1.0, 0.665, 0.403), 4.8, 0.168, 0.096)
    panel("Sky through voile", (0.135, -0.23, 0.36), (0.687, 0.841, 1.0), 1.02, 0.32, 0.32)
    panel("Sill", (0.41, 0.11, 0.019), (1.0, 0.71, 0.41), 1.53, 0.22, 0.08)
    panel("Edge of the curtain", (-0.14, 0.038, 0.134), (1.0, 0.815, 0.63), 0.115, 0.011, 0.17)
    background()
    data = bpy.data.cameras.new("100 mm macro")
    data.lens, data.clip_start, data.clip_end = 100, 0.008, 25
    data.dof.use_dof = True
    data.dof.aperture_blades = 11
    data.dof.aperture_fstop = 9.6
    sc.camera = add("At her side", data)
    for i, label in [
        (1, "Rest"),
        (26, "Long"),
        (52, "Short"),
        (73, "Wait"),
        (99, "Answer"),
        (140, "Stay"),
    ]:
        sc.timeline_markers.new(label, frame=i)
    return sc


def expose(sc, root, hands, band, f):
    t = (f - 1) / FPS
    a, b = pressure(t)
    for key_a, key_b, flush in hands:
        key_a.value, key_b.value = a, b
        key_a.keyframe_insert("value", frame=f)
        key_b.keyframe_insert("value", frame=f)
        redness = pressure(t - 0.11)
        flush.default_value = 0.23 * redness[0] + 0.412 * redness[1]
        flush.keyframe_insert("default_value", frame=f)
    band.location = (
        0.0284 - 0.00032 * a,
        0.01086 - 0.00033 * a,
        -0.00078 - 0.00227 * a - 0.00085 * b,
    )
    band.rotation_euler = (0.016, 0.055 + 0.064 * a + 0.017 * b, -0.042 + 0.027 * a)
    root.location = (
        0.00044 * sin(t * 2.4) + 0.00084 * a - 0.0018 * b,
        0.00047 * cos(1.5 * t) - 0.00077 * b,
        0.00045 * sin(t * 1.31) + 0.0019 * a + 0.00121 * b,
    )
    root.rotation_euler = (
        0.013 * sin(t * 1.53) + 0.037 * a - 0.047 * b,
        0.008 * sin(t * 2.8) - 0.008 * b,
        0.012 * sin(t * 1.16) + 0.016 * a - 0.024 * b,
    )
    for obj in (band, root):
        obj.keyframe_insert("location", frame=f)
        obj.keyframe_insert("rotation_euler", frame=f)
    cam = sc.camera
    drift = ramp(t, 0, 6.6)
    focus = ramp(t, 2.47, 3.85)
    target = Vector((0.035 + drift * 0.008, 0.010 + 0.002 * drift, 0.004))
    distance = 0.326 - 0.024 * drift
    tilt = radians(47.5 - 3.8 * drift)
    yaw = radians(14 - 5 * drift)
    cam.location = target + distance * Vector(
        (sin(yaw) * cos(tilt), -cos(yaw) * cos(tilt), sin(tilt))
    )
    point(cam, target)
    cam.rotation_euler.rotate_axis("Z", radians(4.3))
    cam.data.dof.focus_distance = distance - 0.0033 - 0.0077 * focus + 0.0012 * a + 0.00072 * b
    cam.keyframe_insert("location", frame=f)
    cam.keyframe_insert("rotation_euler", frame=f)
    cam.data.dof.keyframe_insert("focus_distance", frame=f)


def background():
    """An out-of-focus far plane seen through the gap at the thumb."""
    import random
    from surface import Network

    bpy.ops.mesh.primitive_plane_add(size=2, location=(0, 0.56, -0.55))
    plane = bpy.context.object
    plane.name = "Defocused light through leaves"
    plane.rotation_euler = (radians(45), 0, 0)
    mat = bpy.data.materials.new("Estuary through the window")
    mat.use_nodes = True
    g = Network(mat)
    out = mat.node_tree.nodes.get("Material Output")
    emit = g.node("Emission", 60, 230)
    tex = g.node("TexCoord", -880, 230)
    noise = g.node("TexNoise", -670, 290)
    g.put(noise.inputs[0], tex.outputs["Generated"])
    noise.inputs["Scale"].default_value = 13
    noise.inputs["Detail"].default_value = 3.6
    noise.inputs["Distortion"].default_value = 0.62
    node = g.node("ValToRGB", -340, 250)
    palette = node.color_ramp
    palette.elements.remove(palette.elements[1])
    palette.elements[0].position = 0.26
    palette.elements[0].color = (0.004, 0.008, 0.011, 1)
    for pos, c in [
        (0.45, (0.018, 0.034, 0.037)),
        (0.61, (0.072, 0.092, 0.069)),
        (0.73, (0.35, 0.209, 0.10)),
        (0.86, (0.95, 0.684, 0.273)),
    ]:
        palette.elements.new(pos).color = (*c, 1)
    g.put(node.inputs[0], noise.outputs[0])
    g.put(emit.inputs[0], node.outputs[0])
    g.put(out.inputs["Surface"], emit.outputs[0])
    plane.data.materials.append(mat)
    for prop in ("diffuse", "shadow", "transmission", "volume_scatter"):
        setattr(plane, "visible_" + prop, False)
    rng = random.Random(466)
    for i in range(31):
        # A few highlights at different distances, softened by the lens.
        x = rng.uniform(-0.275, 0.145)
        y = rng.uniform(0.41, 0.55)
        z = -y + rng.uniform(0.045, 0.197)
        bpy.ops.mesh.primitive_circle_add(
            vertices=16,
            fill_type="NGON",
            radius=rng.uniform(0.0016, 0.0066),
            location=(x, y, z),
            rotation=(radians(45), 0, 0),
        )
        glint = bpy.context.object
        glint.name = "Shallows"
        mat = bpy.data.materials.new("Sun on water")
        mat.use_nodes = True
        g = Network(mat)
        e = g.node("Emission", 70, 217)
        e.inputs[0].default_value = (1.0, 0.73, 0.44, 1)
        e.inputs[1].default_value = rng.uniform(0.53, 2.9)
        g.put(mat.node_tree.nodes.get("Material Output").inputs[0], e.outputs[0])
        glint.data.materials.append(mat)
        for prop in ("diffuse", "shadow", "transmission", "volume_scatter"):
            setattr(glint, "visible_" + prop, False)
