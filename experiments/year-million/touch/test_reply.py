"""Gesture, frame integrity and delivery tests."""

from itertools import groupby
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
import source
import json
import struct
import subprocess
import sys
import unittest

from rhythm import FPS, COUNT, pressure
from source import WORK


class Timing(unittest.TestCase):
    def test_timing(self):
        beats = [pressure(f / FPS) for f in range(COUNT)]

        def lengths(phase):
            return [len(list(g)) for on, g in groupby(phase, lambda x: x > 0.5) if on]

        a, b = zip(*beats)
        first, second = lengths(a)
        (answer,) = lengths(b)
        self.assertGreater(first, second)
        self.assertGreater(answer, first)
        self.assertTrue(all(0 <= x + y <= 1.001 for x, y in beats))
        self.assertGreater(
            min(i for i, n in enumerate(b) if n > 0) - max(i for i, n in enumerate(a) if n > 0), 8
        )

    def test_rest(self):
        self.assertEqual(COUNT, 144)
        self.assertEqual(pressure(0), (0, 0))
        self.assertGreater(pressure(5.95)[1], 0.1)
        for s in range(COUNT - 1):
            self.assertLess(
                max(abs(a - b) for a, b in zip(pressure(s / FPS), pressure((s + 1) / FPS))), 0.17
            )


class Assets(unittest.TestCase):
    def test_unverified_file_stays_out_of_cache(self):
        with (
            TemporaryDirectory() as tmp,
            patch.object(source, "WORK", Path(tmp)),
            patch.object(source.subprocess, "run"),
        ):
            with self.assertRaisesRegex(SystemExit, "Changed asset"):
                source.collect(True)
            self.assertFalse(list(Path(tmp).iterdir()))


def check(seq, numbers):
    for i in numbers:
        path = WORK / seq / f"{i:04}.png"
        with path.open("rb") as f:
            header = f.read(26)
            assert header[:8] == b"\x89PNG\r\n\x1a\n" and struct.unpack(">IIBB", header[16:]) == (
                680,
                640,
                16,
                2,
            ), (path, header)
            f.seek(-12, 2)
            assert f.read()[4:8] == b"IEND", path
    print("Verified", len(numbers), "16-bit camera regions", seq)


def movie():
    for suffix, codec, fmt, audio in [
        ("mp4", "h264", "yuv420p", "aac"),
        ("mov", "prores", "yuv422p10le", "pcm_s24le"),
    ]:
        data = json.loads(
            subprocess.check_output(
                [
                    "ffprobe",
                    "-v",
                    "error",
                    "-count_frames",
                    "-show_streams",
                    "-show_format",
                    "-of",
                    "json",
                    WORK / f"Reply.{suffix}",
                ]
            )
        )
        v, a = data["streams"]
        assert (
            v["codec_name"],
            v["pix_fmt"],
            v["width"],
            v["height"],
            v["avg_frame_rate"],
            int(v["nb_read_frames"]),
        ) == (codec, fmt, 1280, 640, "24/1", 144)
        assert (a["codec_name"], a["sample_rate"], a["channels"]) == (audio, "48000", 2)
        assert all(abs(float(t["duration"]) - 6) < 0.001 for t in (v, a, data["format"]))
        credit = data["format"]["tags"]["comment"]
        assert all(
            s in credit
            for s in (
                "Year Million",
                "Broderick",
                "Atlas & Co.",
                "Artec",
                "creativecommons.org",
                "artec3d.com",
            )
        )
        print(suffix, "Decoded 144 frames and checked stereo sound, duration and embedded credits.")


if __name__ == "__main__":
    if sys.argv[1:2] == ["--frames"]:
        for name in sys.argv[2:]:
            check(name, range(1, COUNT + 1))
    elif sys.argv[1:] == ["--probe"]:
        check("probe", [99])
    elif sys.argv[1:] == ["--movie"]:
        movie()
    else:
        unittest.main()
