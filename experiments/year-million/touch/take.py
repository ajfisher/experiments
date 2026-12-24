"""Build the self-contained animation, or render selected study frames."""

from pathlib import Path
import sys
import bpy
import numpy as np
from math import cos, sin, pi

sys.path.insert(0, str(Path(__file__).resolve().parent))
from anatomy import read_scan, digit_fields, dermis, bend
from contact import seat
from source import WORK, CREDIT
from surface import skin, gold, surface
from set import setup, add, expose
from rhythm import COUNT, FPS, pressure


def shape(name, verts, faces, root, material):
    mesh = bpy.data.meshes.new(name)
    mesh.vertices.add(len(verts))
    mesh.vertices.foreach_set("co", (verts.astype("f") * 0.001).ravel())
    mesh.loops.add(faces.size)
    mesh.loops.foreach_set("vertex_index", faces.astype("i", copy=False).ravel())
    mesh.polygons.add(len(faces))
    mesh.polygons.foreach_set("loop_start", np.arange(0, faces.size, faces.shape[1], dtype="i"))
    mesh.polygons.foreach_set("use_smooth", np.ones(len(faces), dtype=bool))
    mesh.update()
    ob = add(name, mesh)
    ob.parent = root
    ob.data.materials.append(material)
    return ob


def band_mesh(root):
    # Slightly uneven, shallow D section with softened rims.
    prof = [
        (-1.52, -0.43),
        (-1.72, -0.12),
        (-1.71, 0.16),
        (-1.55, 0.44),
        (-1.27, 0.63),
        (-0.74, 0.72),
        (0, 0.76),
        (0.74, 0.72),
        (1.23, 0.63),
        (1.51, 0.47),
        (1.68, 0.2),
        (1.73, -0.17),
        (1.57, -0.39),
        (1.23, -0.49),
        (-1.24, -0.49),
    ]
    n, l = 168, len(prof)
    verts, faces = [], []
    for j in range(n):
        t = 2 * pi * j / n
        for k, (axial, r) in enumerate(prof):
            a = j * l + k
            b = j * l + (k + 1) % l
            r += 0.046 * sin(3 * t) + 0.012 * sin(t * 13 + k * 0.27)
            verts.append((axial + 0.072 * sin(t * 1.4), (8.41 + r) * cos(t), (8.32 + r) * sin(t)))
            faces.append((a, (a + l) % (n * l), (b + l) % (n * l), b))
    return shape("Wedding band", np.asarray(verts), np.asarray(faces), root, gold())


def field(mesh, name, values):
    vector = values.ndim == 2
    dest = mesh.attributes.new(name, "FLOAT_VECTOR" if vector else "FLOAT", "POINT")
    dest.data.foreach_set("vector" if vector else "value", values.astype("f", copy=False).ravel())


def down(p, positions, root):
    """Sparse tapered vellus hairs rooted on the moving knuckles."""
    rng = np.random.default_rng(203)
    u, v, z = p.T
    choice = np.where((u > -38) & (u < 32) & (v < 23) & (v > -40) & (z > 7.2))[0]
    anchors = rng.choice(choice, 295, replace=False)
    fibres = []
    faces = []
    for k, idx in enumerate(anchors):
        length = rng.uniform(0.42, 2.45)
        aim = rng.uniform(-1.14, 1.14)
        r = rng.uniform(0.008, 0.022)
        for j in range(5):
            progress = j / 4.0
            tip = np.array(
                [
                    length * progress * cos(aim),
                    length * progress * sin(aim),
                    length * (0.65 * progress - 0.47 * progress**2) - 0.047,
                ]
            )
            for q in range(3):
                t = q * 2 * pi / 3
                fibres.append(
                    tip
                    + r
                    * (1 - 0.91 * progress)
                    * np.array([-sin(aim) * cos(t), cos(aim) * cos(t), sin(t)])
                )
                if j:
                    a = k * 15 + j * 3 + q
                    b = k * 15 + j * 3 + (q + 1) % 3
                    faces.append((a - 3, b - 3, b, a))
    loc = [c[anchors].repeat(15, axis=0) + np.array(fibres) for c in positions]
    mat, bs = surface("Fine hair", (0.295, 0.155, 0.062), 0.53)
    bs.inputs["Sheen Weight"].default_value = 0.46
    obj = shape("Down", loc[0], np.asarray(faces), root, mat)
    obj.shape_key_add(name="Rest")
    for i in range(2):
        key = obj.shape_key_add(name=("Give", "Receive")[i], from_mix=False)
        key.data.foreach_set("co", (loc[i + 1] * 0.001).astype("f").ravel())
        for frame in range(1, COUNT + 1):
            key.value = pressure((frame - 1) / FPS)[i]
            key.keyframe_insert("value", frame=frame)


def make_hands(root):
    p, triangles = read_scan()
    features = digit_fields(p)
    details = [dermis(p, features, old) for old in (True, False)]
    meshes, keys, anchors = [], [], []
    for group, (a, b) in enumerate([(0, 0), (1, 0), (0, 1)]):
        posed = [bend(p, features, data, old, a, b) for old, data in zip((True, False), details)]
        masks = seat(*posed, features[-1], a, b, trace=True)
        anchors.append(posed[0])
        for i, coords in enumerate(posed):
            if not group:
                mat, flush = skin(i == 0)
                obj = shape(
                    ["Mother", "Daughter"][i],
                    coords,
                    triangles[:, ::-1] if i else triangles,
                    root,
                    mat,
                )
                mesh = obj.data
                field(mesh, "Pigment", details[i][0])
                field(mesh, "Rest", p / (66.0 if not i else 52.0))
                field(mesh, "Nail", details[i][2])
                obj.shape_key_add(name="Rest")
                keys.append([None, None, flush])
                meshes.append(obj)
            else:
                obj = meshes[i]
                key = obj.shape_key_add(
                    name=["Mother closes", "Daughter replies"][group - 1], from_mix=False
                )
                key.data.foreach_set("co", (coords * 0.001).ravel())
                keys[i][group - 1] = key
                if group == 2:
                    field(obj.data, "Contact", masks[i])
    down(p, anchors, root)
    return keys


def main():
    mode, width, samples, *frames = sys.argv[sys.argv.index("--") + 1 :]
    sc = setup(int(width), int(samples))
    root = add("Breath")
    keys = make_hands(root)
    band = band_mesh(root)
    for f in range(1, COUNT + 1):
        expose(sc, root, keys, band, f)
    bpy.data.texts.new("Credits").write(CREDIT)
    sc.frame_set(26)
    sc.render.filepath = "//frames/####"
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                area.spaces.active.region_3d.view_perspective = "CAMERA"
                area.spaces.active.overlay.show_overlays = False
    if mode == "bake":
        bpy.ops.file.pack_all()
        bpy.ops.wm.save_as_mainfile(filepath=str(WORK / "Reply.blend"), compress=True)
    else:
        for f in map(int, frames):
            sc.frame_set(f)
            sc.render.filepath = str(WORK / f"proof-{f:03d}.png")
            bpy.ops.render.render(write_still=True)


main()
