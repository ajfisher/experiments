# OVERCLOCK

One tiny phosphor grin, 68 bars in F-sharp minor and a flight over the Yarra. The second cut runs for 2 minutes and 7.5 seconds at 128 BPM.

Run `make portable` here, then open **../../exports/Overclock.html** in a WebGL 2 browser, turn on sound and press **Play**. Everything is embedded. Once the generated audio and bands are present, you can also open **index.html** directly alongside its assets. For a screening, use **../../exports/Overclock.mp4**. It starts on the first note and excludes the title menu and playback controls.

The lossless soundtrack is in **build/overclock.wav**. The first cut is archived locally in `../../exports/overclock-first-cut/`. Rendered films and archives are outside Git.

The performance has flashing lights, rapid movement and a substantial increase in volume after the quiet opening.

## Hosting on experiments.ajf.io

Run `make dist` from this directory after editing the player. The upload directory is **dist/**. It contains the page, one JavaScript bundle, CSS, artwork, music, fonts and licences. The films, masters and test captures stay outside it.

The ajf.io origin handler maps both `/overclock` and `/overclock/` to `/overclock/index.html`. The hosted player uses explicit `/overclock/` resource URLs so the browser can load the site at either address. Open **../../exports/Overclock.html** for offline viewing.

The share link is [experiments.ajf.io/overclock](https://experiments.ajf.io/overclock). The Open Graph and X card tags in **index.html** point to **assets/overclock-card.jpg**. After changing the title artwork, run `make card` to capture a new 1200 × 630 preview without the player controls. Run `make dist` to include it in the upload.

To exercise the hosted player locally with the site's routing and headers, run `AJF_HANDLERS="$HOME/dev/ajf.io/code/handlers" make check-dist`. The check intercepts browser requests and serves the files from **dist/**. Without that environment variable the check uses a local directory index rewrite.

To upload the contents of **dist/** into the Overclock folder, run this from the directory containing this README.

```sh
aws s3 sync dist/ s3://experiments.ajf.io/overclock/ --exclude '*.DS_Store'
```

## Playing it

Leave the controls alone for the composed camera moves, or toggle Auto with **P** to ignore all steering and boost input. Live mode adds an instrument you can play over the score. Hold boost to play along, steer up or down to change register and move horizontally to pan. The extra voice leaves the breaks and final chord clear. The notes follow the harmony, including the half-time change.

| Control | Action |
| --- | --- |
| Pointer, drag, WASD | Steer the current effect, ship or camera |
| Hold pointer, touch or Shift | Boost and play the extra synth |
| Space | Pause or resume |
| Left, right, Home | Previous scene, next scene, return to the first note |
| P | Toggle live input and autopilot |
| M, F | Mute, fullscreen |
| Esc | Back to the title after exiting browser fullscreen |

Move near the top or bottom edge or tap the picture to reveal the controls. The player follows the audio clock and adjusts resolution to suit the GPU. Playback pauses when you hide the tab. For phones, landscape gives the performance more room.

## Rebuilding

The editable site has no framework, network services or runtime packages. Run the Makefile from this directory with Node, Python 3 and `lame`. The hosted and portable builds encode the soundtrack with `lame` when available and fall back to FFmpeg with libmp3lame if it is missing.

`make movie` requires FFmpeg with AAC and the setts filter, plus ffprobe. Movie rendering and browser checks use the Playwright Node package and an installed Google Chrome with WebGL 2 and WebCodecs H.264. Install Playwright locally with `npm install --no-save --package-lock=false playwright` or point NODE_PATH at a node_modules directory containing it.

| Command | Output |
| --- | --- |
| `make portable` | Synthesises the score when needed, encodes MP3 and embeds scripts, fonts, licences, cover and music into ../../exports/Overclock.html |
| `make movie` | Renders 7,650 frames, then writes build/Overclock.mp4 and checks the stream counts |
| `make check` | Checks desktop and emulated touch playback from the packaged file |
| `make playthrough` | Plays the complete show with input and reports frame counts for each 15-second interval and the last 7.5 seconds |
| `make stills` | Saves inspection frames from the renderer to checks/ |

Make serialises the jobs. The guard follows process groups and children through exit, with a 4 GiB aggregate RSS limit. It requires access to ps. A new movie render needs roughly 1 GB of free space for the elementary stream, score and film. The rendering tool rejects out-of-sequence packets. Keep the original H.264 stream if you only want to change the mix.

## Inside

- **tools/score.mjs** synthesises the instruments, drum patterns, delay and room returns at 48 kHz. The film uses the stereo PCM master as the source for AAC. The interactive version uses MP3 with the optional live voice in **src/player.js**.
- **tools/bands.cjs** measures bass, overall level and treble in 800-sample windows and writes **src/bands.js**. The bass accents at 90 and 105 seconds also have explicit sixteenth-note cues.
- **src/show.js** runs the opening and coda, WebGL pipeline, multiscale bloom, lens effects and grain. Both editions use the same time-based scene functions. The movie samples them at exact 1/60-second intervals.
- **src/pixels.js** paints the copper bars, metal type, checkerboard, plasma, chrome balls and Melbourne flight at 480 × 270.
- **src/geometry.js** draws a valley of triangles and an exploding icosahedron. Its faces return as orbiting debris.
- **src/interceptor.js** rebuilds the pixel racer as a mesh with a hand-animated flight path, bank, steering and exhaust.
- **src/reactor.js**, **src/water.js** and **src/gravity.js** trace the accelerator, eclipse sea, bent light around the accretion disc and the repeating geometry of the final tunnel.

- **src/return.js** releases 53,120 stars at the last impact, bends their orbits into the original smile and shuts down the CRT.

## Music and picture

| Elapsed | Cue |
| --- | --- |
| 1:30 | Half-time bass in the gravity well |
| 1:41.25 | Low end drops out as the camera falls in |
| 1:44.30 | The score falls silent for 700 ms and the image contracts to a pinpoint |
| 1:45 | Two bars of syncopated bass and synth, then the opening tune returns at full volume |
| 1:56.25 | A final impact, then one long chord slides down an octave |
| 2:00 | Chimes pull the stars together |
| 2:03.75 | The last chime resolves to the face |
| 2:05.625 | A wink on C-sharp |
| 2:06.5625 | A single spot of light on F-sharp |

The title illustration was made with OpenAI image generation. The lettering is a custom bitmap alphabet in **src/title.js**. All performance imagery is rendered in code. The palette and display type draw on AJ’s AI Engineer Sydney and investor presentations and ajfisher.me. Schibsted Grotesk and IBM Plex Mono are bundled with their SIL Open Font Licences in **assets/**.
