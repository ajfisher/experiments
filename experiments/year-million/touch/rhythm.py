"""24 fps. Times below are measured from the first exposure, in seconds."""

FPS = 24
COUNT = 6 * FPS


def ramp(t, a, b):
    v = max(0.0, min(1.0, (t - a) / (b - a)))
    return v * v * (3 - 2 * v)


def pressure(t):
    # One deliberate squeeze, a second almost before the first lets go,
    # a silence, then the weight of a different hand.
    def push(a, b, c, d):
        return ramp(t, a, b) - ramp(t, c, d)

    mother = push(0.48, 1.04, 1.29, 1.96) + 0.82 * push(1.81, 2.14, 2.30, 2.86)
    daughter = push(3.28, 3.95, 4.41, 5.61) + 0.17 * ramp(t, 4.86, 5.95)
    return mother, daughter
