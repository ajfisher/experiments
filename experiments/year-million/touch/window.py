"""Read the packed .blend, check the channels and select one camera region.
The overlap is 80 pixels, leaving space for the denoising filter on both edges.
"""

from pathlib import Path
import sys
import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from rhythm import COUNT, FPS, pressure

sc = bpy.context.scene
r = sc.render
side = sys.argv[sys.argv.index("--") + 1]
assert side in ("left", "right")
assert sc.frame_end == COUNT and r.fps == FPS and (r.resolution_x, r.resolution_y) == (1280, 640)
assert len([im for im in bpy.data.images if im.packed_file]) >= 8
assert "Artec" in bpy.data.texts["Credits"].as_string()
for f in (1, 26, 52, 74, 99, 144):
    sc.frame_set(f)
    for who in ("Mother", "Daughter"):
        ob = bpy.data.objects[who]
        assert len(ob.data.vertices) == 400002
        keys = ob.data.shape_keys.key_blocks
        a, b = pressure((f - 1) / FPS)
        assert abs(keys[1].value - a) < 1e-4 and abs(keys[2].value - b) < 1e-4
sc.frame_set(1)
r.use_border = r.use_crop_to_border = True
r.border_min_x, r.border_max_x = (0, 17 / 32) if side == "left" else (15 / 32, 1)
r.border_min_y, r.border_max_y = 0, 1
print("Checked scene, eight packed textures and animated grips.", side, flush=True)
