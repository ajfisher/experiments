# The Other Hand

A two-minute film about the distance between a parent and a child. Four metres give us a century. Forty kilometres take us back a million years. We turn around at the halfway point of the film.

The starting point is Damien Broderick’s introduction, especially pages x–xiii, to [*Year Million: Science at the Far Edge of Knowledge*](https://books.google.com/books/about/Year_Million.html?id=0vtXMQAACAAJ), edited by Damien Broderick (Atlas & Co., 2008). The film borrows his line of people holding hands. The screen text and imagined scenes are original. The photographed pages are not part of this project.

The first half takes one metre and twenty-five years per generation. In the second, the blue line contracts as we imagine a thousand years **between births** along one family line. This change is speculative, as are the portraits at either end of the road. Neither the group on the road nor the aerial landscape represents a particular family or place.

## Watch and build

Open either MP4 directly. The hosted edition uses a native video player with a [descriptive transcript](src/transcript.txt). It works at both `/year-million` and `/year-million/`. The experiment is a draft.

Run these commands from the top of the repository.

- `make check NAME=year-million` runs the tests and builds the player in `dist/year-million/`.
- `make portable NAME=year-million` writes the high-bitrate `exports/The Other Hand.mp4` and the smaller `exports/The Other Hand - Web.mp4`. Both use 1920 × 816 H.264 video at 24 fps and the same stereo AAC track.
- `make browser NAME=year-million` checks playback, seeking and the transcript locally on both URL forms.
- `make -C experiments/year-million test` checks the timeline, transcript and media without starting Chrome.
- `make -C experiments/year-million stills TIMES="11 21 53 80 96"` renders individual frames into the ignored project build folder. Omit TIMES for a sequence of proofs.
- `make -C experiments/year-million sample` exercises the encoder on short runs across the edit.

Building the video requires Google Chrome with WebGL 2, floating-point render targets and a WebCodecs H.264 encoder, Playwright on the Node module path, FFmpeg with libx264 and AAC, and ffprobe. The repository [setup notes](../../README.md#run-locally) cover the other tools. Playback needs only a video player. Draft tests use Node and ffprobe. The collection’s standard CI runner does not render this film.

## Production

[The edit](src/edit.js) times the cuts, dissolves and words. [The camera](src/camera.js) combines the exposures in linear light. The two rapid changes in camera height use five samples across half a frame of exposure. [The encoder](render.cjs) renders each frame at its own timestamp, checks packet order and writes the stream before FFmpeg adds sound.

- [People](src/people.js) builds the figures out of cross sections. Neighbours share a hand position. Wind and breath move the figures above shadow masks projected from their resting poses.
- [Road](src/road.js) moves from forty figures to an aerial shot. At altitude each metre has one point of light. The blue line on the right goes from 40,000 points to 1,000.
- [Portraits](src/portraits.js) lights still tableaux with moving firelight, water reflections, a flock of birds, airborne particles and the exchange of light between two far descendants.
- [Strand](src/strand.js) carries the line through a field of luminous fibres, into the gap between two faces.

## Media and credits

OpenAI’s built-in image generator made the original scene and terrain plates in [assets](assets/). OpenAI Sound generated the instrumental score and ambient track for the film. The mix fades out a patch of crowd noise and brings the sound of cloth back under the newborn’s hand. The compressed plates and tracks are source assets. The masters, proofs and video encodes stay outside Git.

The offline renderer uses [Three.js 0.160.1](../evergreen/vendor/LICENSE) (MIT), [Cormorant Garamond](../evergreen/vendor/Cormorant-OFL.txt) and [Schibsted Grotesk](../../gallery/fonts/schibsted-grotesk-OFL.txt) (SIL Open Font Licence), already supplied in this repository.
