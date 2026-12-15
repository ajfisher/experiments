# Wrongwave FM

Open [Wrongwave FM](https://experiments.ajf.io/wrongwave/) and press **Listen live**. For offline listening, run `make portable` here and open `../../exports/Wrongwave FM.html`.

## Hosting on experiments.ajf.io

Run `make dist` from this directory to build **dist/** with Node and Python 3. Only the contents of **dist/** go into the bucket. After building, upload them with the same command used for Overclock, pointed at the Wrongwave folder.

```sh
aws s3 sync dist/ s3://experiments.ajf.io/wrongwave/ --exclude '*.DS_Store'
```

The ajf.io origin handler maps both `/wrongwave` and `/wrongwave/` to `/wrongwave/index.html`. The page links to its script and stylesheet under `/wrongwave/` so either URL works. The station images, voices, fonts, licences, recorder module and 1200 × 630 share card all ship with the build. The tape box uses Web Audio to play recordings under the site's content security policy.

## Development

Edit the files in **src/**. Serve that folder with a local static server during development. Run `make portable` to rebuild the standalone `../../exports/Wrongwave FM.html` from the same sources.

Run `make check-dist` with Google Chrome and the Playwright Node package available. The check builds the site, starts a loopback server, checks all three URL forms, records a tape, listens for the three clues and downloads a postcard. It takes a little over a minute. By default the server rewrites directory URLs locally. To apply the ajf.io routing and response headers, point `AJF_HANDLERS` at the handlers directory. If Playwright is installed outside the project, set `NODE_PATH` as well.

```sh
NODE_PATH="$HOME/dev/tools/node_modules" AJF_HANDLERS="$HOME/dev/ajf.io/code/handlers" make check-dist
```

After uploading a fresh local `make dist` build, run `NODE_PATH="$HOME/dev/tools/node_modules" make check-live` from this Git checkout. It compares every public file from the build list in **dist/** with the public HTTPS response and runs the same playthrough in a fresh Chrome session. This check leaves the build and the bucket untouched.

## Listening

Listen for one clue from each of the three announcers. Once they’re all in your field notes, you can tune the return frequency. Drag across the band for a coarse sweep, or turn the fine-tuning dial for 0.1 MHz steps. The dial also supports a scroll wheel and arrow keys. **P** plays the current station’s instrument. **R** starts or finishes a stereo WAV recording. The tape box holds your recordings and the field notes remember the clues in the browser where you listened.

When you reach the caller, **Answer call** lets you send her a few words. The radio keys your message in Morse. Listen for two bells from the last tram, then open the caller’s postcard in your field notes. Radio operators call this confirmation of contact a QSL card.

The live score uses oscillators, sampled noise, filters, panning and feedback delays. AudioWorklet captures the line output before the speaker fader. The receiver has a ScriptProcessor fallback for browsers without worklet support. Art prompts are in [ARTWORK.md](ARTWORK.md), with the typeface licences in [the font directory](src/assets/fonts).

The conductor, tide forecaster, switchboard clerk and caller each have an original AI voice. Their parts were generated locally as continuous takes with Qwen3-TTS VoiceDesign. Captions follow the mastered recordings, and each frequency fragment appears once its number has been spoken. Only the finished audio ships in the receiver. [Voice model](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign)
