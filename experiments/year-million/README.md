# The Other Hand

A three-minute film about the distance between a parent and a child. Four metres give us a century. Forty kilometres take us back a million years. Follow the line to the left, past the last written words, to a pair of hands threading a shell. Then turn and follow it the other way.

The starting point is Damien Broderick’s introduction, especially pages x–xiii, to [*Year Million: Science at the Far Edge of Knowledge*](https://books.google.com/books/about/Year_Million.html?id=0vtXMQAACAAJ), edited by Damien Broderick (Atlas & Co., 2008). The film borrows his line of people holding hands. The screen text and imagined scenes are original. The photographed pages are not part of this project.

The walk starts at one metre and twenty-five years per generation. The camera lingers on selected groups of neighbours and skips the much longer intervals between them. The portraits bring several communities into one scene without claiming a single route of human ancestry. They end with a woman wearing a shell. The camera finds two people making the necklace together, then pulls away to show the full distance. The ancient parent and child appear across that distance. On the return journey the camera crosses the same landscape before it finds the linked hands again.

In the future the blue line contracts as we imagine a thousand years **between births** along one family line. This change is speculative, as are the portraits at either end of the road. The people, their clothes and the landscapes are imagined.

## Watch and build

The extended cut plays directly from either MP4. It has its own filenames, so exporting it leaves the [original two-minute edition](https://github.com/ajfisher/experiments/tree/5d6f9b34397d249448b374591d9887746c8e4a3c/experiments/year-million) intact. The hosted edition uses a native video player with a [descriptive transcript](src/transcript.txt). It works at both `/year-million` and `/year-million/`. The experiment is a draft.

Run these commands from the top of the repository.

- `make check NAME=year-million` runs the tests and builds the player in `dist/year-million/`.
- `make portable NAME=year-million` writes the high-bitrate `exports/The Other Hand - Extended.mp4` and the smaller `exports/The Other Hand - Extended Web.mp4`. Both use 1920 × 816 H.264 video at 24 fps and the same stereo AAC track.
- `make browser NAME=year-million` checks playback, seeking and the transcript locally on both URL forms.
- `make -C experiments/year-million test` checks the timeline, transcript and media without starting Chrome.
- `make -C experiments/year-million stills TIMES="14 41 65 97 112 143 147"` renders individual frames into the ignored project build folder. Omit TIMES for a sequence of proofs.
- `make -C experiments/year-million sample` exercises the encoder on short runs across the edit.

Building the video requires Google Chrome with WebGL 2, floating-point render targets and a WebCodecs H.264 encoder, Playwright on the Node module path, FFmpeg with libx264 and AAC, and ffprobe. The repository [setup notes](../../README.md#run-locally) cover the other tools. Playback needs only a video player. Draft tests use Node and ffprobe. The collection’s standard CI runner does not render this film.

## Production

[The edit](src/edit.js) times the cuts, dissolves and words. [The camera](src/camera.js) combines the exposures in linear light. The camera averages four exposures on each travelling frame, five on the aerial moves and fifteen on the rapid return to the present. [The encoder](render.cjs) renders each frame at its own timestamp, checks packet order and writes the stream before FFmpeg adds sound.

- [Line](src/line.js) places eleven groups in one continuous order. The two outermost complete handclasps mark the ends of each group. A neighbour shares each of those points. The camera follows the middle three portraits of each group, with a smooth change of speed at every camera mark. The woman in russet anchors both journeys.
- [Travelling](src/travelling.js) maps the portraits onto shallow relief surfaces built around the positions of faces, shoulders and hands. Their expressions are held still. The camera, breathing, light, depth of field, snow and suspended particles move. In the final tracking shot a pulse of light follows one sleeve to the next hand.
- [People](src/people.js) builds the figures out of cross sections. Neighbours share a hand position. Wind and breath move the figures above shadow masks projected from their resting poses.
- [Road](src/road.js) moves from forty figures to an aerial shot. At altitude each metre has one point of light. The blue line on the right goes from 40,000 points to 1,000.
- [Portraits](src/portraits.js) lights still tableaux with moving firelight, water reflections, a flock of birds, airborne particles and the exchange of light between two far descendants.
- [Strand](src/strand.js) carries the line through a field of luminous fibres, into the gap between two faces.

## One Metre

This 45-second cut follows a long squeeze and a short one along the line. The camera stays low for two clasps, looks up at the family and rises above forty people on the road. Their shadows measure out a thousand years. The camera finds a shell around a woman’s neck. The cord fills the frame and becomes a line running forty kilometres through the mountains. The same two touches travel its length before the camera returns to the present. The open palm leaves the future to the viewer.

The [camera moves](crossing/edit.js) visit selected groups from the extended film. The opening close-up uses the original still with timed light and camera movement. In the tracking shots the photographic figures have shallow relief. Adjacent wrists rise together and the shoulders follow. No finger joints or facial expressions are simulated. The first crane passes a [flock of terns](crossing/flock.js) on its way up. The [cord](crossing/cord.js) has three twisted plies and loose fibres, photographed through a simulated aperture. The second crane looks through [two layers of cloud](crossing/weather.js) to see the whole line. The [sound edit](crossing/mix.ffgraph) uses the existing OpenAI Sound score and ambience, with the sound of cloth returning as the music falls away.

Run these from the repository root with the same dependencies as the extended film.

- `make -C experiments/year-million -f crossing.mk test-rail test` checks the camera and the edit.
- `make -C experiments/year-million -f crossing.mk proofs TIMES="5.3 7.3 17 32.9 37 43"` renders individual frames. Add `sheet` after `proofs` to inspect them together using ImageMagick 7.
- `make -C experiments/year-million -f crossing.mk sample` exercises the encoder at 33 positions in the film.
- `make -C experiments/year-million -f crossing.mk metre without-captions` renders both versions, checks the frame count and audio, and writes `The Other Hand - One Metre.mp4` and `The Other Hand - One Metre (No captions).mp4` under `exports/`. Both contain the book credit, 1,080 frames at 1920 × 816 and 24 fps, and the same stereo mix. Neither replaces the hosted film.

## The Squeeze

In this separate 20-second Blender study, a woman in red receives two squeezes from her mother, turns and passes the same long and short presses to her daughter. The camera follows one sleeve up and the other down. A flock lifts over the water as the view widens to forty people on a causeway. At the scale of Broderick’s thought experiment, the forty generations represent a thousand years.

This is an original 3D scene made for the film. [The hand model](study/clasp.py) extends four fingers and a thumb from a single surface. The two foreground pairs use different materials, a shared grip position per pair and animated shape keys. The second hand responds 0.23 seconds after the first. A wedding band distinguishes the first clasp. [The gesture and camera curves](study/beat.py) control the timing. The [costumes](study/figures.py), [portraits](study/portraits.py) and [estuary](study/estuary.py) use procedural geometry. The cuffs and elbows follow the wrists. Farther down the line, linked copies of the hands lift in sequence and the figures use simpler clothes and hair. The hand contact is choreographed, with no collision or skin simulation.

From the root, run `make -C experiments/year-million -f study.mk study` to write `exports/The Other Hand - The Squeeze.mp4` and the editable `.blend` alongside it. The scene contains the camera, geometry, animation channels and timeline markers. It opens on the first long press at frame 43. [Finishing](study/finishing.ffgraph) adds colour, grain, credits and a mix of excerpts from the original OpenAI Sound tracks. There is no narration. The MP4 has 480 frames at 24 fps and a native frame size of 960 × 408. The longer editions and website are unchanged.

The study was rendered in Blender 5.3.1 with Cycles on CPU. Finishing uses ImageMagick 7, the system Georgia and Georgia Italic fonts on macOS, FFmpeg with libx264 and AAC, and ffprobe. Override `BLENDER` with the executable path and `fonts` with the directory containing those TTF files if needed. No font files are distributed.

With the same `make -C experiments/year-million -f study.mk` prefix, use these targets for individual steps.

- `test` checks the rhythm, camera and timing in standard Python.
- `hands FRAMES="20 43 65 77"` isolates the two grips in the landscape.
- `proofs FRAMES="43 157 241 357 465"` renders selected frames with the full cast in `build/gesture/`.
- `bake` writes the self-contained Blender file under `build/gesture/`. It needs no startup script or add-ons.
- `photograph` renders and checks the complete PNG sequence.
- `verify` finishes the movie and checks the decoded frame count, audio and video durations and book credit.

## The Reply

The six-second close-up follows a mother’s two squeezes and her daughter’s reply. At 24 fps the mother holds the first squeeze around frame 26 and the shorter one around frame 52. Watch the daughter’s thumb after frame 80. Her grip softens at the end without letting go.

The [pose code](touch/anatomy.py) starts with a single full hand scan, makes a second hand of opposite handedness and changes the posture, proportions and surface of each. It follows the thumb around the fingers with a series of oriented cross sections. [Contact](touch/contact.py) fits opposing surface heights in millimetres at rest and at the two peak poses. Shape keys interpolate those poses. The skin yields near the contact and its colour responds a little later. This is an approximation for this view. Other angles and more extreme poses may show intersections.

The [materials](touch/surface.py) combine rest-space skin detail, local age spots, veins and creases with subsurface scattering. The [scene](touch/set.py) uses a 100 mm macro lens, a slight change in focus and an out-of-focus background. A short passage of the original film’s atmosphere plays under the gesture. The book and material credits are in both film files, the Blender text block named Credits and a companion text file.

### Render locally

Use Blender 5.3.1 with Cycles on CPU, Python 3, curl, a 7z-capable bsdtar (the macOS system tar works), FFmpeg with libx264 and prores_ks, and ffprobe. The build uses the NumPy included with Blender. Set `BLENDER` to override the executable.

From the repository root, run these in order.

```sh
make -C experiments/year-million -f touch.mk fetch
make -C experiments/year-million -f touch.mk test-gesture test
make -C experiments/year-million -f touch.mk probe
make -C experiments/year-million -f touch.mk reply
```

The first target downloads and checks the five source files in `build/touch/`. The probe reopens the packed scene, checks the animation and renders the thumb at frame 99. Use `proof FRAMES="1 26 52 99 144"` with the same make prefix to see the full composition at 900 pixels wide. The final render uses two overlapping 680 × 640 camera regions to limit peak memory. The [finishing pass](touch/grade.ffgraph) blends the common 80 pixels and grades the 16-bit RGB frames.

The `reply` target exports *The Other Hand - The Reply* at 1280 × 640 under `exports/`. It includes a viewing MP4, a 10-bit ProRes 422 HQ MOV with PCM sound, a packed editable scene and a credit file. The MP4 has a little extra grain and edge falloff. The Blender file contains the animated shot before grading and sound.

### Scan and skin credits

- [Hand by Artec 3D](https://www.artec3d.com/3d-models/hand) from Artec Group Inc. Both meshes are adapted, posed, surfaced and animated. The PLY archive includes [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) terms. The current model page also offers [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- LivePBR [aged skin](https://livepbr.com/textures/weathered-aged-character-skin/) and [natural pores](https://livepbr.com/textures/fair-natural-pore-human-skin/) supply procedural material maps under [CC0](https://creativecommons.org/publicdomain/zero/1.0/).
- The macro photographs [OldSkin](https://commons.wikimedia.org/wiki/File:OldSkin.jpg) and [Hand skin closeup](https://commons.wikimedia.org/wiki/File:Hand_skin_closeup.jpg) on Wikimedia Commons supply additional surface variation under CC0.

## Media and credits

OpenAI’s built-in image generator made the original scene and terrain plates in [assets](assets/). OpenAI Sound generated the three-minute instrumental score in `passage.mp3` and the ambience in `air.mp3`. The [mix](mix.ffgraph) times the wind, fire and harbour to their scenes, leaves the turn quiet and brings the sound of cloth back under the newborn’s hand. The compressed plates and tracks are source assets. The masters, proofs and video encodes stay outside Git.

The offline renderer uses [Three.js 0.160.1](../evergreen/vendor/LICENSE) (MIT), [Cormorant Garamond](../evergreen/vendor/Cormorant-OFL.txt) and [Schibsted Grotesk](../../gallery/fonts/schibsted-grotesk-OFL.txt) (SIL Open Font Licence), already supplied in this repository.
