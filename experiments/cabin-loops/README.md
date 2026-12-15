# Cabin Loops

11 December 2026 · A pocket sequencer for flights. Adapted from the Cabin Loops v2
standalone instrument. All 22 voices use Web Audio synthesis. The sky, icons and
gallery art are original SVGs. No samples, remote fonts or external services are needed.

Press **Play** to start Orbit. Try changing the woodblock to seven steps, then
turn on chords and solo the pluck. Each loop has its own length. A tap cycles
through hit, accent and off. Swipe horizontally from an empty pad to draw a run
or from a lit pad to erase one. Undo reverses the whole gesture.
A white dash marks an accent. It plays at the full loop level instead of 72%.
The moving outline marks the current step.

Use **Length** above the phone pads or the step count at the right of a desktop
row. Each loop runs for 1–128 sixteenth notes. Set 32 steps for eight beats,
or 128 for 32 beats. Lengthening repeats the pattern including accents.
For loops over 32 steps, pick a range to edit. Playback keeps going across
all ranges and the underline tracks the one you hear.

## Try a groove

Eight of the ten grooves load a suggested key and progression. Orbit and Odd
time start with chords off. In **Chords**, select a suggestion to change just
the harmony. When stopped you hear a quick piano preview. During playback
the loops follow the new chords. Use **Key** to transpose the result.

| Groove | Idea | Key | Chords |
| --- | --- | --- | --- |
| Lo-fi | Lounge | F major | Gm · C · F · Dm |
| Dub | Island | G major | G · C · G · D |
| Lagoon | Dawn | D major | D · F♯m · G · D |
| Neon | Neon | E minor | Em · D · C · D |
| Clouds | Dusk | A minor | Am · F · C · G |
| House | Lift | C major | C · G · Am · F |
| Broken | Chase | B minor | Bm · G · Em · F♯m |
| Drift | Tide | D minor | Dm · Gm · C · F |

On phones, choose a loop above the pads. The sliders button opens tempo, swing
and master volume. **Sound** includes duplicate and remove on narrow screens.
**Scenes** holds four snapshots of the mix.

## Before a flight

- Open [Cabin Loops](https://experiments.ajf.io/cabin-loops/) online. Under
  **Project**, look for **Offline ready**. Bookmark the trailing-slash URL
  and test the bookmark in airplane mode in that browser. Browser caches can
  be evicted. Keep the app in the foreground while playing.
- On a laptop, **Download offline HTML** gives you a self-contained copy
  that opens directly in a browser. It contains the instrument and presets.
- **Save project** downloads the current session and scenes as v3 JSON. Use
  **Load project** to transfer them between browsers or restore a v2 project.
  Local saves depend on browser storage. **Export WAV** renders stereo audio
  with a three-second tail.

## Development

Run from the repository root with Node 24 and Python 3.

```sh
make check NAME=cabin-loops
make portable NAME=cabin-loops
make browser NAME=cabin-loops
```

The named build writes `dist/cabin-loops/`. The portable target writes
`exports/Cabin Loops.html`. The browser target uses Chrome and Playwright
with a temporary loopback server. Set `AJF_HANDLERS` as in the root README
to include the edge handlers. Set `CABIN_CAPTURE=1` for local layout previews.

The build joins the shared script sources in dependency order. The hosted
clock runs from the site's own origin. The offline file embeds its worker.
The service worker caches only the instrument under `/cabin-loops/` and
uses a content hash to refresh the shell when a build changes.
