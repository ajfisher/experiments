"""Prepare the Artec scan and LivePBR maps locally. No source data is committed."""

from pathlib import Path
from hashlib import sha256
from tempfile import NamedTemporaryFile
import subprocess
import sys

WORK = Path(__file__).resolve().parents[1] / "build" / "touch"
SKINS = ["weathered-aged-character-skin", "fair-natural-pore-human-skin"]
ASSETS = [
    (
        "hand-ply.7z",
        "https://prod-cdn.artec3d.com/content-hub-3dmodels/hand-ply.7z?VersionId=dpiGMk34fv5g.2GjC3Ug__Rwflh3B12W",
        "5ca94832cd2963f22e697401bff79d83384bcf93e6c585fff2e96aced0fb2a8f",
    ),
    *(
        (name + ".zip", f"https://cdn.livepbr.com/recipes/{name}/{name}_2k_pbr.zip", check)
        for name, check in zip(
            SKINS,
            [
                "da7b9d545d52b1c7998a2f0dfa94aad1be4c467301f4ff57a11120285cb8b570",
                "170fe9032275a7dbe23b725cef26a6d191f0e42d2ee78491a2e4e4cbe5bbafaa",
            ],
        )
    ),
]
PHOTOS = [
    (
        "OldSkin.jpg",
        "https://upload.wikimedia.org/wikipedia/commons/0/07/OldSkin.jpg",
        "8567aa7b61042f025489f57e4cd81a687cfd39f6e6a6f9b23f2e1bf20686999a",
    ),
    (
        "Hand_skin_closeup.jpg",
        "https://upload.wikimedia.org/wikipedia/commons/6/6b/Hand_skin_closeup.jpg",
        "07f78e4dd8a2933d406a7cebddeda0b32f38f538c53d1b94fc37311b2dd927ca",
    ),
]
CREDIT = """The Other Hand / The Reply
After the introduction to Year Million by Damien Broderick, editor (Atlas & Co., 2008).

Hand by Artec Group Inc. / Artec 3D
https://www.artec3d.com/3d-models/hand
Adapted from the Hand PLY scan. Both hands have been reshaped, posed, surfaced and animated.
The archive grants CC BY 3.0 https://creativecommons.org/licenses/by/3.0/
The current model page also offers CC BY 4.0 https://creativecommons.org/licenses/by/4.0/
Skin microdetail from LivePBR, CC0 1.0
https://livepbr.com/textures/weathered-aged-character-skin/
https://livepbr.com/textures/fair-natural-pore-human-skin/
Skin macro photographs from Wikimedia Commons, CC0 1.0
https://commons.wikimedia.org/wiki/File:OldSkin.jpg
https://commons.wikimedia.org/wiki/File:Hand_skin_closeup.jpg
Atmosphere from the original film, generated with OpenAI Sound.
"""


def collect(fetch):
    WORK.mkdir(parents=True, exist_ok=True)
    for i, (filename, url, digest) in enumerate(ASSETS + PHOTOS):
        file = WORK / filename
        if not file.exists() and fetch:
            with NamedTemporaryFile(dir=WORK, prefix=filename, delete=False) as temp:
                partial = Path(temp.name)
            try:
                subprocess.run(
                    [
                        "curl",
                        "-fsSL",
                        "--proto",
                        "=https",
                        "--proto-redir",
                        "=https",
                        "--max-time",
                        "90",
                        "--max-filesize",
                        "42000000",
                        url,
                        "-o",
                        str(partial),
                    ],
                    check=True,
                )
                if sha256(partial.read_bytes()).hexdigest() != digest:
                    raise SystemExit(f"Changed asset {filename}. Check the source and licence.")
                partial.replace(file)
            finally:
                partial.unlink(missing_ok=True)
        if not file.is_file() or sha256(file.read_bytes()).hexdigest() != digest:
            raise SystemExit(
                f"Missing or changed archive {filename}. Check the source and licence."
            )
        print("Verified", filename, flush=True)
        if i >= len(ASSETS):
            continue
        where = WORK / ["", "aged", "natural"][i]
        where.mkdir(exist_ok=True)
        files = (
            ["Hand.ply/Hand.ply", "Hand.ply/license.txt"]
            if not i
            else [f"{SKINS[i - 1]}_{k}.png" for k in ("BaseColor", "Height", "Roughness")]
            + ["LICENSE-CC0.txt"]
        )
        if not all((where / part).is_file() for part in files):
            subprocess.run(["tar", "-xf", str(file), "-C", str(where), *files], check=True)
    (WORK / "credits.txt").write_text(CREDIT)


if __name__ == "__main__":
    collect("--fetch" in sys.argv)
