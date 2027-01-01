"""Build and photograph The Other Hand / two pulses. Run with study.mk."""

import bpy
import sys
from pathlib import Path
from math import sin, cos, radians

sys.path.insert(0, str(Path(__file__).parent.resolve()))
from craft import V, link, empty, material
from beat import pose, phrase, sample, MARKS, FPS, COUNT
import clasp, estuary, figures


def light(name, kind, location, colour, watts, size):
    data = bpy.data.lights.new(name, kind)
    data.energy = watts
    data.color = colour
    if kind == "AREA":
        data.shape = "DISK"
        data.size = size
    else:
        data.angle = radians(size)
    obj = link(bpy.data.objects.new(name, data))
    obj.location = location
    obj.rotation_euler = (V((0.5, 0, 1)) - V(location)).to_track_quat("-Z", "Y").to_euler()


def setup(width, samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    c = scene.cycles
    c.samples = samples
    c.use_denoising = True
    c.use_animated_seed = False
    c.max_bounces = 2
    c.diffuse_bounces = 1
    c.glossy_bounces = 1
    c.sample_clamp_indirect = 3.0
    c.caustics_reflective = False
    c.caustics_refractive = False
    r = scene.render
    r.resolution_x = width
    r.resolution_y = round(width * 17 / 40)
    r.resolution_percentage = 100
    r.use_persistent_data = True
    r.use_motion_blur = False
    r.fps = FPS
    r.image_settings.file_format = "PNG"
    r.image_settings.compression = 16
    scene.frame_start = 1
    scene.frame_end = COUNT
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    w = scene.world = bpy.data.worlds.new("Cold sky")
    w.use_nodes = True
    bg = w.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.25, 0.42, 0.76, 1)
    bg.inputs[1].default_value = 0.42
    light("Low sun", "SUN", (75, 67, 10), (1, 0.53, 0.21), 7.2, 3.5)
    light("Sand bounce", "AREA", (-1.5, -2, 2.6), (1, 0.75, 0.52), 69, 1.65)
    light("Silver edge", "AREA", (-0.9, 1.6, 2.5), (1, 0.76, 0.50), 375, 1.2)
    data = bpy.data.cameras.new("Scope")
    data.clip_start = 0.012
    data.clip_end = 1000
    data.dof.use_dof = True
    data.dof.aperture_blades = 9
    data.dof.aperture_ratio = 1.22
    cam = scene.camera = link(bpy.data.objects.new("From one hand to the other", data))
    return scene


def camera(cam, t):
    x, y, z, d, pan, tilt, lens, stop = sample(MARKS, t)
    # A partial follow keeps the tips and the moving wrist within the gate.
    for i in (0, 1):
        z += 0.012 * phrase(t, i) + 0.009 * phrase(t, i, 0.23)
    a, b = radians(pan), radians(tilt)
    look = V((sin(a) * cos(b), cos(a) * cos(b), -sin(b)))
    cam.location = V((x, y, z)) - look * d
    cam.rotation_euler = look.to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = lens
    cam.data.dof.aperture_fstop = stop
    cam.data.dof.focus_distance = d - 0.010


def palette():
    return (
        [
            material("Clay • " + name, c, 0.49, 0.11, "clay")
            for name, c in zip(("Elder", "Middle", "Young"), ("975336", "C47C57", "E0A079"))
        ],
        material("Polished horn", "E4A47D", 0.4, 0.13, "clay"),
        material("Gold leaf", "F8BE60", 0.27, 0.92),
    )


def animate_hand(root, keys, t, i):
    root.location, root.rotation_euler = pose(t, i)
    keys[0].value = keys[2].value = phrase(t, i)
    keys[1].value = phrase(t, i, 0.23)


def main():
    mode, width, samples, *frames = sys.argv[sys.argv.index("--") + 1 :]
    scene = setup(int(width), int(samples))
    estuary.build(scene)
    skins, nail, gold = palette()
    hands = []
    for i in range(2):
        root = empty(["First clasp", "Second clasp"][i])
        hands.append((root, clasp.build(root, skins[i], skins[i + 1], nail, gold, i == 0)))
    if mode == "hands":
        for frame in map(int, frames):
            t = (frame - 1) / FPS
            for i, (root, keys) in enumerate(hands):
                animate_hand(root, keys, t, i)
            camera(scene.camera, t)
            scene.render.filepath = str(Path("build/gesture", f"hands-{frame:04}.png").resolve())
            bpy.ops.render.render(write_still=True)
        return

    figures.cast(skins, gold, hands[1][0])
    figures.wind()
    cam = scene.camera
    for frame in range(1, COUNT + 1):
        t = (frame - 1) / FPS
        for i, (root, keys) in enumerate(hands):
            animate_hand(root, keys, t, i)
            figures.key(root, frame, ("location", "rotation_euler"))
            for k in keys:
                figures.key(k, frame, ("value",))
        camera(cam, t)
        figures.key(cam, frame, ("location", "rotation_euler"))
        figures.key(cam.data, frame, ("lens",))
        figures.key(cam.data.dof, frame, ("aperture_fstop", "focus_distance"))
    for name, time in [
        ("The first press", 0.93),
        ("Reply", 1.16),
        ("Turn", 6.33),
        ("Pass it on", 9.27),
        ("Forty metres", 17.5),
    ]:
        scene.timeline_markers.new(name, frame=round(time * FPS) + 1)
    print("Scene ready", len(scene.objects), "objects", flush=True)
    if mode == "bake":
        scene.frame_set(43)
        scene.render.filepath = "//frames/"
        # Store a scene with actual animation channels, no runtime frame handlers.
        bpy.context.preferences.filepaths.save_version = 0
        for screen in bpy.data.screens:
            for area in screen.areas:
                if area.type == "VIEW_3D":
                    view = area.spaces.active
                    view.region_3d.view_perspective = "CAMERA"
                    view.overlay.show_overlays = False
                    view.shading.color_type = "MATERIAL"
        scene["Credit"] = (
            "After the introduction by Damien Broderick to Year Million, edited by Damien Broderick (Atlas & Co., 2008)"
        )
        bpy.ops.wm.save_as_mainfile(
            filepath=str(Path("build/gesture/Squeeze.blend").resolve()), compress=True
        )
        return
    if mode == "proofs":
        for frame in map(int, frames):
            scene.frame_set(frame)
            scene.render.filepath = str(Path("build/gesture", f"proof-{frame:04}.png").resolve())
            bpy.ops.render.render(write_still=True)
        return


main()
