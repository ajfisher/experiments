"""Fast timing checks plus an optional scan of the rendered frame sequence."""

from pathlib import Path
from math import isfinite
import json
import struct
import subprocess
import sys
import unittest

from beat import FPS, COUNT, MARKS, onset, phrase, pose, sample


class Timing(unittest.TestCase):
    def test_double_press(self):
        shapes = []
        for i in (0, 1):
            values = [phrase(onset(i) + j / FPS, i) for j in range(76)]
            high = [v > 0.5 for v in values]
            self.assertEqual(sum(b and not a for a, b in zip(high, high[1:])), 2)
            self.assertGreater(sum(high[:42]), sum(high[42:]))
            self.assertEqual(0, values[-1])
            shapes.append(high)
            self.assertGreater(phrase(onset(i) + 0.32, i), phrase(onset(i) + 0.32, i, 0.23))
        self.assertEqual(*shapes)
        self.assertGreater(onset(1) - onset(0), 3.0)

    def test_linked_motion(self):
        for i in range(2, 34):
            self.assertGreater(onset(i), onset(i - 1))
            self.assertLess(onset(i), 20)
        for f in range(COUNT):
            t = f / FPS
            for i in (0, 1):
                (x, y, z), _ = pose(t, i)
                self.assertLess(abs(i - x), 0.02)
                self.assertLess(abs(y), 0.04)
                self.assertTrue(0.84 < z < 0.94)

    def test_dolly(self):
        self.assertEqual(COUNT, 480)
        self.assertEqual(COUNT / FPS, 20)
        for t, *values in MARKS:
            self.assertEqual(tuple(values), sample(MARKS, t))
        for f in range(COUNT):
            p = sample(MARKS, f / FPS)
            self.assertTrue(all(map(isfinite, p)))
            self.assertGreater(p[3], 0.39)
            self.assertGreater(p[-1], 2.7)


def frames():
    base = Path("build/gesture/frames")
    for i in range(1, COUNT + 1):
        file = base / f"{i:04}.png"
        with file.open("rb") as image:
            header = image.read(24)
            if header[:8] != b"\x89PNG\r\n\x1a\n" or struct.unpack(">II", header[16:]) != (960, 408):
                raise ValueError(f"Bad frame {file}")
            image.seek(-12, 2)
            if image.read()[4:8] != b"IEND":
                raise ValueError(f"Truncated frame {file}")
    print(f"{COUNT} complete PNGs at 960 × 408")


def movie():
    file = Path("build/gesture/Squeeze.mp4")
    info = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-count_frames", "-show_streams", "-show_format", "-of", "json", file,
    ]))
    video, audio = info["streams"]
    actual = (video["codec_name"], video["width"], video["height"], video["avg_frame_rate"],
              int(video["nb_read_frames"]), audio["codec_name"], audio["channels"])
    expected = ("h264", 960, 408, "24/1", COUNT, "aac", 2)
    if actual != expected:
        raise ValueError(f"Unexpected stream parameters {actual}")
    for track in [video, audio, info["format"]]:
        if abs(float(track["duration"]) - COUNT / FPS) > 0.025:
            raise ValueError(f"Unexpected duration {track['duration']}")
    credit = info["format"]["tags"]["comment"]
    if not all(s in credit for s in ("Year Million", "Damien Broderick", "Atlas & Co.", "2008")):
        raise ValueError(credit)
    print(f"Decoded {COUNT} frames and stereo sound. {credit}")


if __name__ == "__main__":
    if sys.argv[1:] == ["--frames"]:
        frames()
    elif sys.argv[1:] == ["--movie"]:
        movie()
    else:
        unittest.main()
